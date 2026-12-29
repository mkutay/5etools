import {ModalFilterClasses} from "../filter-classes-raw.js";

/**
 * Loads (and indexes) all the content a character sheet can reference, using the same loaders as the rest of the
 *   site. Prerelease content, homebrew, and the content blocklist are all respected.
 *
 * Lookups (`getRace`, `getSpell`, ...) work for any loaded content, so a saved character keeps working even if
 *   a source is later disabled for it. The pickers (`getModalFilter*`) only offer content from the sources enabled
 *   for the character.
 */
export class CharSheetData {
	constructor () {
		this._races = [];
		this._backgrounds = [];
		this._feats = [];
		this._optionalFeatures = [];
		this._classes = [];
		this._spells = [];
		this._items = [];
		this._itemGroups = [];

		this._lookups = {};

		this._modalFilterCache = {};
	}

	/* -------------------------------------------- */

	async pInit () {
		const [races, backgrounds, feats, optionalFeatures, classes, spells, items] = await Promise.all([
			this._pLoadGeneric({page: UrlUtil.PG_RACES, category: "race"}),
			this._pLoadGeneric({page: UrlUtil.PG_BACKGROUNDS, category: "background"}),
			this._pLoadGeneric({page: UrlUtil.PG_FEATS, category: "feat"}),
			this._pLoadGeneric({page: UrlUtil.PG_OPT_FEATURES, category: "optionalfeature"}),
			this._pLoadClasses(),
			this._pLoadSpells(),
			this._pLoadItems(),
		]);

		this._races = races;
		this._backgrounds = backgrounds;
		this._feats = feats;
		this._optionalFeatures = optionalFeatures;
		this._classes = classes;
		this._spells = spells;
		this._items = items;

		this._lookups = {
			race: this._getLookup(races),
			background: this._getLookup(backgrounds),
			feat: this._getLookup(feats),
			optionalfeature: this._getLookup(optionalFeatures),
			class: this._getLookup(classes),
			spell: this._getLookup(spells),
			item: this._getLookup([...items, ...(this._itemGroups || [])]),
		};
	}

	async _pLoadGeneric ({page, category}) {
		const all = [
			...(await DataLoader.pCacheAndGetAllSite(page)),
			...(await DataLoader.pCacheAndGetAllPrerelease(page)),
			...(await DataLoader.pCacheAndGetAllBrew(page)),
		];
		return all.filter(ent => !this._isExcluded({ent, page, category}));
	}

	_isExcluded ({ent, page, category}) {
		const hash = UrlUtil.URL_TO_HASH_BUILDER[page](ent);
		return ExcludeUtil.isExcluded(hash, category, ent.source, {isNoCount: true});
	}

	async _pLoadClasses () {
		const [classesSite, subclassesSite, prerelease, brew] = await Promise.all([
			DataLoader.pCacheAndGetAllSite("class"),
			DataLoader.pCacheAndGetAllSite("subclass"),
			DataUtil.class.loadPrerelease(),
			DataUtil.class.loadBrew(),
		]);

		const classes = [...classesSite, ...(prerelease.class || []), ...(brew.class || [])]
			.filter(cls => !this._isExcluded({ent: cls, page: UrlUtil.PG_CLASSES, category: "class"}))
			.map(cls => ({...cls, subclasses: []}));

		[...subclassesSite, ...(prerelease.subclass || []), ...(brew.subclass || [])]
			.forEach(sc => {
				const cls = classes.find(it => it.name.toLowerCase() === (sc.className || "").toLowerCase() && it.source.toLowerCase() === (sc.classSource || Parser.SRC_PHB).toLowerCase());
				if (!cls) return;
				const hash = UrlUtil.URL_TO_HASH_BUILDER["subclass"](sc);
				if (ExcludeUtil.isExcluded(hash, "subclass", sc.source, {isNoCount: true})) return;
				cls.subclasses.push(sc);
			});

		return classes;
	}

	async _pLoadSpells () {
		if (typeof PrereleaseUtil !== "undefined") Renderer.spell.populatePrereleaseLookup(await PrereleaseUtil.pGetBrewProcessed());
		if (typeof BrewUtil2 !== "undefined") Renderer.spell.populateBrewLookup(await BrewUtil2.pGetBrewProcessed());

		const all = [
			...(await DataLoader.pCacheAndGetAllSite(UrlUtil.PG_SPELLS)),
			...((await PrereleaseUtil.pGetBrewProcessed()).spell || []),
			...((await BrewUtil2.pGetBrewProcessed()).spell || []),
		];
		return all.filter(ent => !this._isExcluded({ent, page: UrlUtil.PG_SPELLS, category: "spell"}));
	}

	async _pLoadItems () {
		await Renderer.item.pPopulatePropertyAndTypeReference();
		const all = [
			...(await Renderer.item.pBuildList()),
			...(await Renderer.item.pGetItemsFromPrerelease()),
			...(await Renderer.item.pGetItemsFromBrew()),
		];
		const allowed = all.filter(ent => !ent.inherits && !this._isExcluded({ent, page: UrlUtil.PG_ITEMS, category: ent._isItemGroup ? "itemGroup" : "item"}));
		// Groups (e.g. "Holy Symbol": an amulet, emblem, or reliquary) are kept for lookups, as starting equipment
		//   refers to them; they are not items which can be carried.
		this._itemGroups = allowed.filter(ent => ent._isItemGroup);
		// Generic variants (e.g. "+1 Weapon") are templates rather than items which can be carried
		return allowed.filter(ent => !ent._isItemGroup);
	}

	/* -------------------------------------------- */

	// region Lookups

	static _getKey (name, source) { return `${name}|${source}`.toLowerCase(); }

	_getLookup (ents) {
		const out = {};
		ents.forEach(ent => out[this.constructor._getKey(ent.name, ent.source)] ||= ent);
		return out;
	}

	_getRef ({prop, tag, refOrUid}) {
		if (refOrUid == null) return null;
		if (typeof refOrUid === "string") return DataUtil.proxy.unpackUid(prop, refOrUid, tag, {isLower: true});
		return refOrUid;
	}

	_get ({lookupProp, prop = lookupProp, tag = prop, refOrUid}) {
		const ref = this._getRef({prop, tag, refOrUid});
		if (!ref?.name || !ref?.source) return null;
		return this._lookups[lookupProp]?.[this.constructor._getKey(ref.name, ref.source)] || null;
	}

	getRace (ref) { return this._get({lookupProp: "race", refOrUid: ref}); }
	getBackground (ref) { return this._get({lookupProp: "background", refOrUid: ref}); }
	getFeat (refOrUid) { return this._get({lookupProp: "feat", refOrUid}); }
	getOptionalFeature (refOrUid) { return this._get({lookupProp: "optionalfeature", tag: "optfeature", refOrUid}); }
	getClass (ref) { return this._get({lookupProp: "class", refOrUid: ref}); }
	getSpell (refOrUid) { return this._get({lookupProp: "spell", refOrUid}); }
	getItem (ref) { return this._get({lookupProp: "item", refOrUid: ref}); }

	/** All loaded items, e.g. to list the choices for "any martial weapon". */
	getAllItems () { return this._items; }

	getSubclass (cls, ref) {
		if (!cls || !ref) return null;
		const name = (ref.shortName || ref.name || "").toLowerCase();
		const source = (ref.source || "").toLowerCase();
		return cls.subclasses.find(sc => sc.source.toLowerCase() === source && ((sc.shortName || sc.name).toLowerCase() === name || sc.name.toLowerCase() === name)) || null;
	}

	/** All sources which have character-relevant content, for the per-character source selection. */
	getAvailableSources () {
		const sources = new Set();
		[
			this._races,
			this._backgrounds,
			this._feats,
			this._classes,
			this._classes.map(it => it.subclasses).flat(),
			this._spells,
			this._optionalFeatures,
		]
			.forEach(arr => arr.forEach(ent => sources.add(ent.source)));
		return [...sources]
			.sort((a, b) => SortUtil.ascSortLower(Parser.sourceJsonToFull(a), Parser.sourceJsonToFull(b)));
	}

	// endregion

	/* -------------------------------------------- */

	// region Pickers

	static _isSourceAllowed (sources, source) {
		if (!sources?.length) return true;
		return sources.some(it => it.toLowerCase() === `${source}`.toLowerCase());
	}

	_getFiltered (arr, sources) { return arr.filter(ent => this.constructor._isSourceAllowed(sources, ent.source)); }

	_getCachedModalFilter ({ident, sources, fnCreate}) {
		const key = `${ident}__${(sources || []).map(it => it.toLowerCase()).sort().join(",")}`;
		return (this._modalFilterCache[key] ||= fnCreate());
	}

	/**
	 * Show a picker. The pickers are re-used, so a filter applied for one choice (e.g. "1st-level wizard spells") is
	 *   cleared again for the next, unfiltered, use.
	 */
	async pGetModalSelection ({modalFilter, filterExpression = null, ...opts}) {
		this._modalFiltersFiltered ||= new Set();
		if (!filterExpression && this._modalFiltersFiltered.has(modalFilter)) {
			await modalFilter.pPreloadHidden();
			modalFilter.pageFilter.filterBox.reset();
		}
		if (filterExpression) this._modalFiltersFiltered.add(modalFilter);
		else this._modalFiltersFiltered.delete(modalFilter);
		modalFilter.resetSearch();
		const selection = await modalFilter.pGetUserSelection({filterExpression, ...opts});
		// The same picker can be opened for another choice or character after cancellation.
		if (Array.isArray(selection) && !selection.length) modalFilter.resetSelection();
		return selection;
	}

	getModalFilterRaces ({sources}) {
		return this._getCachedModalFilter({
			ident: "races",
			sources,
			fnCreate: () => new ModalFilterRaces({namespace: "charsheet.races", isRadio: true, allData: this._getFiltered(this._races, sources)}),
		});
	}

	getModalFilterBackgrounds ({sources}) {
		return this._getCachedModalFilter({
			ident: "backgrounds",
			sources,
			fnCreate: () => new ModalFilterBackgrounds({namespace: "charsheet.backgrounds", isRadio: true, allData: this._getFiltered(this._backgrounds, sources)}),
		});
	}

	getModalFilterFeats ({sources}) {
		return this._getCachedModalFilter({
			ident: "feats",
			sources,
			fnCreate: () => new ModalFilterFeats({namespace: "charsheet.feats", isRadio: true, allData: this._getFiltered(this._feats, sources)}),
		});
	}

	getModalFilterOptionalFeatures ({sources}) {
		return this._getCachedModalFilter({
			ident: "optionalfeatures",
			sources,
			fnCreate: () => new ModalFilterOptionalFeatures({namespace: "charsheet.optionalfeatures", allData: this._getFiltered(this._optionalFeatures, sources)}),
		});
	}

	getModalFilterSpells ({sources}) {
		return this._getCachedModalFilter({
			ident: "spells",
			sources,
			fnCreate: () => new ModalFilterSpells({namespace: "charsheet.spells", allData: this._getFiltered(this._spells, sources)}),
		});
	}

	/** Items are not limited by the character's sources, as equipment is usually found rather than chosen. */
	getModalFilterItems () {
		return this._getCachedModalFilter({
			ident: "items",
			sources: [],
			fnCreate: () => new ModalFilterItems({namespace: "charsheet.items", allData: this._items}),
		});
	}

	getModalFilterClasses ({sources, selectedClass = null}) {
		// An existing class may come from a disabled book. Keep its row for the subclass picker only.
		const extra = selectedClass && !this.constructor._isSourceAllowed(sources, selectedClass.source) ? selectedClass : null;
		return this._getCachedModalFilter({
			ident: extra ? `classes__${this.constructor._getKey(extra.name, extra.source)}` : "classes",
			sources,
			fnCreate: () => {
				const allData = (extra ? [extra] : this._getFiltered(this._classes, sources))
					.map(cls => ({...cls, subclasses: this._getFiltered(cls.subclasses, sources)}));
				return new ModalFilterClasses({namespace: "charsheet.classes", allData});
			},
		});
	}

	// endregion
}
