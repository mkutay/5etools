import {ModalFilterClasses} from "../filter-classes-raw.js";
import {CharSheetDataBase} from "./charsheet-data-base.js";

/** Picker dependencies are only available on the character sheet page. */
export class CharSheetData extends CharSheetDataBase {
	_modalFilterCache = {};

	// region Pickers

	async pGetModalFilterCreatures () {
		if (!this._modalFilterCache.creatures) {
			await import("../filter-bestiary.js");
			const allData = await this._pLoadGeneric({page: UrlUtil.PG_BESTIARY, category: "monster"});
			this._modalFilterCache.creatures = new ModalFilterBestiary({namespace: "charsheet.creatures", isRadio: true, allData});
		}
		return this._modalFilterCache.creatures;
	}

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
