import {CharSheetConsts} from "./charsheet-consts.js";
import {CharSheetCalc} from "./charsheet-calc.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";
import {CharSheetUiBuild} from "./charsheet-ui-build.js";
import {CharSheetUiStats} from "./charsheet-ui-stats.js";
import {CharSheetUiSpells} from "./charsheet-ui-spells.js";
import {CharSheetUiDetails} from "./charsheet-ui-details.js";

/**
 * A single character. The character's choices live in `_state` (which is what gets saved); everything which can be
 *   worked out from those choices lives in `_derived`, which is recomputed by `CharSheetCalc` whenever the state
 *   changes.
 *
 * The pages of the sheet (`CharSheetUi*`) render from `_state`/`_derived`, and use the public methods on this class to
 *   make changes.
 */
export class CharSheetUi extends BaseComponent {
	/** State props which never affect derived values; changing these skips the recalculation. */
	static _PROPS_NOT_DERIVED = new Set([
		"name",
		"playerName",
		"alignment",
		"isInspired",
		"deathSaveSuccesses",
		"deathSaveFailures",
		"spellSlotsSpent",
		"pactSlotsSpent",
		"arcanumSpent",
		"personalityTraits",
		"ideals",
		"bonds",
		"flaws",
		"notesFeatures",
		"notesProficiencies",
		"notesEquipment",
		"notesAttacks",
		"age",
		"height",
		"weight",
		"eyes",
		"skin",
		"hair",
		"appearanceUrl",
		"backstory",
		"allies",
		"factionName",
		"factionImageUrl",
		"additionalFeatures",
		"treasure",
	]);

	constructor ({data}) {
		super();
		TabUiUtil.decorate(this, {isInitMeta: true});

		this._data = data;

		this.__derived = {};
		this._derived = this._getProxy("derived", this.__derived);
		this._isSuppressDerived = false;

		this._addHookAllBase(prop => {
			if (this._isSuppressDerived || this.constructor._PROPS_NOT_DERIVED.has(prop)) return;
			this._doUpdateDerived();
		});
		this._doUpdateDerived();

		this._tabMetas = null;

		this._pageBuild = new CharSheetUiBuild({parent: this});
		this._pageStats = new CharSheetUiStats({parent: this});
		this._pageSpells = new CharSheetUiSpells({parent: this});
		this._pageDetails = new CharSheetUiDetails({parent: this});
	}

	_getDefaultState () {
		return {
			name: "",
			playerName: "",
			alignment: "",
			xp: 0,
			isInspired: false,

			sources: [...CharSheetConsts.SOURCES_DEFAULT],

			race: null,
			raceAbilitySetIx: 0,
			isTashasOrigin: false,
			background: null,
			classes: [],

			abilityMethod: CharSheetConsts.ABILITY_METHOD_MANUAL,
			abilityBase: Object.fromEntries(Parser.ABIL_ABVS.map(ab => [ab, CharSheetConsts.ABILITY_SCORE_DEFAULT])),
			abilityRolls: [],
			abilityBonusMisc: {},

			choices: {},
			featsCustom: [],

			saveOverrides: {},
			skillOverrides: {},

			hpMethod: CharSheetConsts.HP_METHOD_AVERAGE,
			hpCurrent: null,
			hpTemp: 0,
			hpMaxBonus: 0,
			hpMaxOverride: null,
			hitDiceSpent: {},
			deathSaveSuccesses: 0,
			deathSaveFailures: 0,

			acBonusMisc: 0,
			initiativeBonusMisc: 0,
			speedBonusMisc: 0,

			items: [],
			currency: Object.fromEntries(Parser.COIN_ABVS.map(it => [it, 0])),

			spells: [],
			spellSlotsSpent: {},
			pactSlotsSpent: 0,
			arcanumSpent: {},

			personalityTraits: "",
			ideals: "",
			bonds: "",
			flaws: "",
			notesFeatures: "",
			notesProficiencies: "",
			notesEquipment: "",
			notesAttacks: "",

			age: "",
			height: "",
			weight: "",
			eyes: "",
			skin: "",
			hair: "",
			appearanceUrl: "",
			backstory: "",
			allies: "",
			factionName: "",
			factionImageUrl: "",
			additionalFeatures: "",
			treasure: "",
		};
	}

	_doUpdateDerived () {
		this._proxyAssignSimple("derived", CharSheetCalc.getDerived({state: this.__state, data: this._data}));
	}

	/* -------------------------------------------- */

	// region Public API, used by the page

	addHookAll (hookProp, hook) { return this._addHookAll(hookProp, hook); }

	getSaveableState () { return {state: MiscUtil.copyFast(this.__state)}; }

	/** Load a character. Missing props (e.g. from a character saved by an older version of the sheet) are defaulted. */
	setStateFrom (toLoad, isOverwrite = false) {
		const state = {...this._getDefaultState(), ...MiscUtil.copyFast(toLoad?.state || {})};
		this._isSuppressDerived = true;
		try {
			this._proxyAssignSimple("state", state, isOverwrite);
		} finally {
			this._isSuppressDerived = false;
		}
		this._doUpdateDerived();
	}

	getDefaultSaveableState () { return {state: this._getDefaultState()}; }

	getCharacterName () { return this._state.name; }

	render (parent) {
		parent.vee.empty();

		const tabMetas = this._renderTabs(
			[
				new TabUiUtil.TabMeta({name: "Build", title: "Choose your race, class, background, and ability scores", hasBorder: true}),
				new TabUiUtil.TabMeta({name: "Character", title: "The character sheet", hasBorder: true}),
				new TabUiUtil.TabMeta({name: "Spells", title: "Spellcasting", hasBorder: true}),
				new TabUiUtil.TabMeta({name: "Details", title: "Appearance, backstory, allies, and treasure", hasBorder: true}),
			],
			{
				eleParent: parent,
				additionalClassesWrpHeads: "ve-charsheet__tabs no-print",
			},
		);
		const [tabBuild, tabCharacter, tabSpells, tabDetails] = tabMetas;
		this._tabMetas = {build: tabBuild, character: tabCharacter, spells: tabSpells, details: tabDetails};

		tabMetas.forEach(it => it.wrpTab.vee.addClass("ve-charsheet__wrp-tab"));
		tabBuild.wrpTab.vee.addClass("no-print");
		[tabSpells, tabDetails].forEach(it => it.wrpTab.vee.addClass("ve-charsheet__wrp-tab--page-break"));

		this._pageBuild.render(tabBuild.wrpTab);
		this._pageStats.render(tabCharacter.wrpTab);
		this._pageSpells.render(tabSpells.wrpTab);
		this._pageDetails.render(tabDetails.wrpTab);

		// Show how many choices are left to make on the "Build" tab button
		const hkPending = () => {
			const cnt = this._derived.pendingChoices?.length || 0;
			tabBuild.btnTab.vee.html(`Build${cnt ? ` <span class="ve-charsheet__badge" title="${cnt} choice${cnt === 1 ? "" : "s"} left to make">${cnt}</span>` : ""}`);
		};
		this._addHook("derived", "pendingChoices", hkPending);
		hkPending();

		this.setActiveTabDefault();
	}

	/** Open the "Build" tab for characters which have not been built yet; otherwise, open the sheet. */
	setActiveTabDefault () {
		this.setActiveTab(this._state.classes?.length ? "character" : "build");
	}

	setActiveTab (tabName, {focus = null} = {}) {
		const tab = this._tabMetas?.[tabName];
		if (!tab) return;
		this._setActiveTab({tab});
		const target = tabName === "build" && focus ? this._pageBuild.getFocusTarget(tab.wrpTab, focus) : null;
		if (target) {
			target.scrollIntoView({block: "nearest"});
			target.focus({preventScroll: true});
			return;
		}
		window.scrollTo({top: 0});
	}

	// endregion

	/* -------------------------------------------- */

	// region Choices

	getChoice (key) { return this._state.choices?.[key] || []; }

	/**
	 * @param key
	 * @param picks
	 * @param [prefixesPrune] Choices to clear, e.g. those made for a feat which is no longer chosen.
	 */
	setChoice (key, picks, {prefixesPrune = []} = {}) {
		const choices = this._getChoicesWithoutPrefixes(prefixesPrune);
		choices[key] = picks;
		this._state.choices = choices;
	}

	_getChoicesWithoutPrefixes (prefixes) {
		return Object.fromEntries(
			Object.entries(this._state.choices || {})
				.filter(([k]) => !prefixes.some(pre => k.startsWith(pre))),
		);
	}

	// endregion

	/* -------------------------------------------- */

	// region Sources

	async pChooseSources () {
		const values = this._data.getAvailableSources();
		const current = new Set((this._state.sources || []).map(it => it.toLowerCase()));

		const picked = await InputUiUtil.pGetUserMultipleChoice({
			title: "Choose Sources",
			htmlDescription: `<div class="ve-mb-2">Choose which books to use for new options. Existing choices stay on your sheet.</div>`,
			values,
			defaults: values.map((src, ix) => current.has(src.toLowerCase()) ? ix : null).filter(it => it != null),
			fnDisplay: src => `${Parser.sourceJsonToFull(src)} (${Parser.sourceJsonToAbv(src)})`,
			fnGetSearchText: src => `${Parser.sourceJsonToFull(src)} ${Parser.sourceJsonToAbv(src)}`,
			isSearchable: true,
			isSelectAll: true,
			isResolveItems: true,
			min: 1,
		});
		if (picked == null) return;
		this._state.sources = picked;
	}

	// endregion

	/* -------------------------------------------- */

	// region Race and background

	async pPickRace () {
		const [selected] = await this._data.pGetModalSelection({modalFilter: this._data.getModalFilterRaces({sources: this._state.sources})});
		if (!selected) return;
		const race = this._data.getRace({name: selected.name, source: selected.values.sourceJson});
		if (!race) return;
		this._proxyAssignSimple("state", {
			race: CharSheetUiUtil.getEntityRef(race),
			raceAbilitySetIx: 0,
			choices: this._getChoicesWithoutPrefixes(["race|"]),
		});
	}

	setRaceAbilitySetIx (ix) {
		this._proxyAssignSimple("state", {
			raceAbilitySetIx: ix,
			choices: this._getChoicesWithoutPrefixes(["race|ability|"]),
		});
	}

	async pPickBackground () {
		const [selected] = await this._data.pGetModalSelection({modalFilter: this._data.getModalFilterBackgrounds({sources: this._state.sources})});
		if (!selected) return;
		const background = this._data.getBackground({name: selected.name, source: selected.values.sourceJson});
		if (!background) return;
		this._proxyAssignSimple("state", {
			background: CharSheetUiUtil.getEntityRef(background),
			choices: this._getChoicesWithoutPrefixes(["background|"]),
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Classes

	_getTotalLevel () { return (this._state.classes || []).map(it => it.level).sum(); }

	async pAddClass () {
		if (this._getTotalLevel() >= CharSheetConsts.LEVEL_MAX) {
			JqueryUtil.doToast({type: "warning", content: `Characters cannot go above level ${CharSheetConsts.LEVEL_MAX}.`});
			return;
		}

		const selected = await this._data.pGetModalSelection({modalFilter: this._data.getModalFilterClasses({sources: this._state.sources})});
		if (!selected?.class) return;

		const cls = this._data.getClass({name: selected.class.name, source: selected.class.source});
		if (!cls) return;

		const existing = this._state.classes.find(it => it.name.toLowerCase() === cls.name.toLowerCase() && it.source.toLowerCase() === cls.source.toLowerCase());
		if (existing) {
			JqueryUtil.doToast({type: "warning", content: `This character already has levels in ${cls.name}. Use the level buttons to level up instead.`});
			return;
		}

		const subclass = selected.subclass ? this._data.getSubclass(cls, selected.subclass) : null;

		this._state.classes = [
			...this._state.classes,
			{
				id: CryptUtil.uid(),
				name: cls.name,
				source: cls.source,
				level: 1,
				subclass: subclass ? this._getSubclassRef(subclass) : null,
				hpRolls: {},
			},
		];
	}

	_getSubclassRef (subclass) {
		return {name: subclass.name, shortName: subclass.shortName || subclass.name, source: subclass.source};
	}

	setClassLevel (classId, level) {
		const levelOthers = this._state.classes.filter(it => it.id !== classId).map(it => it.level).sum();
		const levelNxt = Math.max(1, Math.min(CharSheetConsts.LEVEL_MAX - levelOthers, level));
		this._state.classes = this._state.classes.map(it => it.id === classId ? {...it, level: levelNxt} : it);
	}

	setClassHpRoll (classId, level, roll) {
		this._state.classes = this._state.classes.map(it => {
			if (it.id !== classId) return it;
			const hpRolls = {...(it.hpRolls || {})};
			if (roll == null) delete hpRolls[level];
			else hpRolls[level] = roll;
			return {...it, hpRolls};
		});
	}

	setClassHpRolls (classId, hpRolls) {
		this._state.classes = this._state.classes.map(it => it.id === classId ? {...it, hpRolls} : it);
	}

	async pRemoveClass (classId) {
		const clsState = this._state.classes.find(it => it.id === classId);
		if (!clsState) return;

		if (!await InputUiUtil.pGetUserBoolean({
			title: "Remove Class",
			htmlDescription: `Remove ${clsState.name.qq()}, and any choices made for it?`,
			textYes: "Remove",
			textNo: "Cancel",
		})) return;

		this._proxyAssignSimple("state", {
			classes: this._state.classes.filter(it => it.id !== classId),
			choices: this._getChoicesWithoutPrefixes([`class:${classId}|`, `asi:${classId}:`]),
		});
	}

	async pPickSubclass (classId) {
		const clsState = this._state.classes.find(it => it.id === classId);
		const cls = clsState ? this._data.getClass(clsState) : null;
		if (!cls) return;

		const selected = await this._data.pGetModalSelection({
			modalFilter: this._data.getModalFilterClasses({sources: this._state.sources}),
			selectedClass: cls,
			selectedSubclass: clsState.subclass ? this._data.getSubclass(cls, clsState.subclass) : null,
			isClassDisabled: true,
		});
		if (!selected?.subclass) return;

		const subclass = this._data.getSubclass(cls, selected.subclass);
		if (!subclass) return;

		this._proxyAssignSimple("state", {
			classes: this._state.classes.map(it => it.id === classId ? {...it, subclass: this._getSubclassRef(subclass)} : it),
			choices: this._getChoicesWithoutPrefixes([`class:${classId}|subclass`]),
		});
	}

	/** Multiclassing prerequisites (PHB p. 163) which the character's ability scores do not meet. */
	getMulticlassWarnings () {
		if ((this._state.classes || []).length < 2) return [];

		return this._state.classes
			.map(clsState => {
				const cls = this._data.getClass(clsState);
				const reqs = cls?.multiclassing?.requirements;
				if (!reqs) return null;

				const isMet = req => Object.entries(req).every(([ab, score]) => (this._derived.abilities?.[ab]?.total ?? 0) >= score);
				const getText = req => Object.entries(req).map(([ab, score]) => `${Parser.attAbvToFull(ab)} ${score}`).join(" and ");

				if (reqs.or) {
					if (reqs.or.some(isMet)) return null;
					return `${cls.name} requires ${reqs.or.map(getText).join(" or ")}`;
				}

				if (isMet(reqs)) return null;
				return `${cls.name} requires ${getText(reqs)}`;
			})
			.filter(Boolean);
	}

	// endregion

	/* -------------------------------------------- */

	// region Ability scores

	setAbilityBase (ab, score) {
		this._state.abilityBase = {...this._state.abilityBase, [ab]: score};
	}

	setAbilityBonusMisc (ab, bonus) {
		this._state.abilityBonusMisc = {...this._state.abilityBonusMisc, [ab]: bonus};
	}

	/** Assign a value from the standard array/rolled pool to an ability, swapping with whichever ability had it. */
	setAbilityBaseFromPool (ab, score) {
		const abilityBase = {...this._state.abilityBase};
		const abOther = Parser.ABIL_ABVS.find(it => it !== ab && abilityBase[it] === score);
		if (abOther) abilityBase[abOther] = abilityBase[ab];
		abilityBase[ab] = score;
		this._state.abilityBase = abilityBase;
	}

	async pSetAbilityMethod (method) {
		if (method === this._state.abilityMethod) return;

		const isDefault = Parser.ABIL_ABVS.every(ab => this._state.abilityBase[ab] === CharSheetConsts.ABILITY_SCORE_DEFAULT);
		if (!isDefault && !await InputUiUtil.pGetUserBoolean({
			title: "Change Method",
			htmlDescription: "Changing the method resets the base ability scores. Continue?",
			textYes: "Continue",
			textNo: "Cancel",
		})) return false;

		const getFromArray = arr => Object.fromEntries(Parser.ABIL_ABVS.map((ab, i) => [ab, arr[i] ?? CharSheetConsts.ABILITY_SCORE_DEFAULT]));

		switch (method) {
			case CharSheetConsts.ABILITY_METHOD_ARRAY: {
				this._proxyAssignSimple("state", {abilityMethod: method, abilityBase: getFromArray(CharSheetConsts.STANDARD_ARRAY)});
				break;
			}
			case CharSheetConsts.ABILITY_METHOD_POINT_BUY: {
				this._proxyAssignSimple("state", {abilityMethod: method, abilityBase: getFromArray([8, 8, 8, 8, 8, 8])});
				break;
			}
			case CharSheetConsts.ABILITY_METHOD_ROLLED: {
				const abilityRolls = this._getAbilityRolls();
				this._proxyAssignSimple("state", {abilityMethod: method, abilityRolls, abilityBase: getFromArray(abilityRolls)});
				break;
			}
			default: {
				this._proxyAssignSimple("state", {abilityMethod: method, abilityBase: getFromArray([])});
			}
		}
		return true;
	}

	/** Roll 4d6, dropping the lowest die, six times (PHB p. 13). Sorted high to low. */
	_getAbilityRolls () {
		return [...new Array(6)]
			.map(() => Renderer.dice.parseRandomise2("4d6dl1"))
			.sort(SortUtil.ascSort)
			.reverse();
	}

	async pRerollAbilities () {
		if (!await InputUiUtil.pGetUserBoolean({
			title: "Reroll Ability Scores",
			htmlDescription: "Roll a new set of ability scores?",
			textYes: "Roll",
			textNo: "Cancel",
		})) return;

		const abilityRolls = this._getAbilityRolls();
		this._proxyAssignSimple("state", {
			abilityRolls,
			abilityBase: Object.fromEntries(Parser.ABIL_ABVS.map((ab, i) => [ab, abilityRolls[i]])),
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Proficiency overrides

	/** Toggle a saving throw proficiency; toggling it back to what the rules say removes the override. */
	toggleSaveProficiency (ab) {
		const save = this._derived.saves[ab];
		const saveOverrides = {...this._state.saveOverrides};
		const nxt = !save.isProf;
		if (nxt === save.isProfAuto) delete saveOverrides[ab];
		else saveOverrides[ab] = nxt ? 1 : 0;
		this._state.saveOverrides = saveOverrides;
	}

	/** Cycle a skill through none -> proficient -> expertise. */
	cycleSkillProficiency (skill) {
		const meta = this._derived.skills[skill];
		const skillOverrides = {...this._state.skillOverrides};
		const nxt = meta.profLevel === CharSheetConsts.PROF_NONE
			? CharSheetConsts.PROF_FULL
			: meta.profLevel === CharSheetConsts.PROF_FULL ? CharSheetConsts.PROF_EXPERTISE : CharSheetConsts.PROF_NONE;
		if (nxt === meta.profLevelAuto) delete skillOverrides[skill];
		else skillOverrides[skill] = nxt;
		this._state.skillOverrides = skillOverrides;
	}

	resetSaveProficiency (ab) {
		const saveOverrides = {...this._state.saveOverrides};
		delete saveOverrides[ab];
		this._state.saveOverrides = saveOverrides;
	}

	resetSkillProficiency (skill) {
		const skillOverrides = {...this._state.skillOverrides};
		delete skillOverrides[skill];
		this._state.skillOverrides = skillOverrides;
	}

	// endregion

	/* -------------------------------------------- */

	// region Feats

	async pAddFeat () {
		const [selected] = await this._data.pGetModalSelection({modalFilter: this._data.getModalFilterFeats({sources: this._state.sources})});
		if (!selected) return;
		const feat = this._data.getFeat({name: selected.name, source: selected.values.sourceJson});
		if (!feat) return;
		this._state.featsCustom = [...this._state.featsCustom, {id: CryptUtil.uid(), ...CharSheetUiUtil.getEntityRef(feat)}];
	}

	removeFeatCustom (id) {
		this._proxyAssignSimple("state", {
			featsCustom: this._state.featsCustom.filter(it => it.id !== id),
			choices: this._getChoicesWithoutPrefixes([`custom:${id}|`]),
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Spells

	/**
	 * @param [opts]
	 * @param [opts.filterExpression] Initial filter for the spell picker.
	 * @param [opts.classId] The spellcasting class (from `state.classes`) the spells are learned by.
	 */
	async pAddSpells ({filterExpression = null, classId = null} = {}) {
		const selected = await this._data.pGetModalSelection({modalFilter: this._data.getModalFilterSpells({sources: this._state.sources}), filterExpression});
		if (!selected?.length) return;

		const existing = new Set(this._state.spells.map(it => `${it.name}|${it.source}`.toLowerCase()));
		const toAdd = selected
			.map(li => this._data.getSpell({name: li.name, source: li.values.sourceJson}))
			.filter(spell => spell && !existing.has(`${spell.name}|${spell.source}`.toLowerCase()))
			.map(spell => ({id: CryptUtil.uid(), ...CharSheetUiUtil.getEntityRef(spell), classId, isPrepared: false}));
		if (!toAdd.length) return;

		this._state.spells = [...this._state.spells, ...toAdd];
	}

	removeSpell (id) {
		this._state.spells = this._state.spells.filter(it => it.id !== id);
	}

	setSpellClass (id, classId) {
		this._state.spells = this._state.spells.map(it => it.id === id ? {...it, classId: classId || null} : it);
	}

	toggleSpellPrepared (id) {
		this._state.spells = this._state.spells.map(it => it.id === id ? {...it, isPrepared: !it.isPrepared} : it);
	}

	toggleArcanumSpent (level) {
		this._state.arcanumSpent = {...this._state.arcanumSpent, [level]: !this._state.arcanumSpent?.[level]};
	}

	setSpellSlotsSpent (level, count) {
		this._state.spellSlotsSpent = {...this._state.spellSlotsSpent, [level]: Math.max(0, count)};
	}

	// endregion

	/* -------------------------------------------- */

	// region Items

	async pAddItems () {
		const selected = await this._data.pGetModalSelection({modalFilter: this._data.getModalFilterItems()});
		if (!selected?.length) return;

		this.addItems(
			selected
				.map(li => this._data.getItem({name: li.name, source: li.values.sourceJson}))
				.filter(Boolean)
				.map(item => ({item, quantity: 1})),
		);
	}

	static _isArmor (item) { return ["LA", "MA", "HA"].includes(CharSheetCalc.getItemTypeAbv(item)); }
	static _isShield (item) { return CharSheetCalc.getItemTypeAbv(item) === "S"; }
	static _isWeapon (item) { return !!item?.weapon || ["M", "R"].includes(CharSheetCalc.getItemTypeAbv(item)); }

	/**
	 * Add items, stacking them with any copies already carried.
	 * Weapons, and armor/a shield (if none is worn yet), are equipped automatically.
	 */
	addItems (metas) {
		const items = [...this._state.items];

		metas.forEach(({item, quantity}) => {
			const ix = items.findIndex(it => it.name.toLowerCase() === item.name.toLowerCase() && it.source.toLowerCase() === item.source.toLowerCase());
			if (~ix) {
				items[ix] = {...items[ix], quantity: (items[ix].quantity || 0) + quantity};
				return;
			}

			const isWornArmor = items.some(it => it.isEquipped && this.constructor._isArmor(this._data.getItem(it)));
			const isWornShield = items.some(it => it.isEquipped && this.constructor._isShield(this._data.getItem(it)));
			const isEquipped = this.constructor._isWeapon(item)
				|| (this.constructor._isArmor(item) && !isWornArmor)
				|| (this.constructor._isShield(item) && !isWornShield);

			items.push({id: CryptUtil.uid(), ...CharSheetUiUtil.getEntityRef(item), quantity, isEquipped, isAttuned: false});
		});

		this._state.items = items;
	}

	setItemQuantity (id, quantity) {
		this._state.items = this._state.items.map(it => it.id === id ? {...it, quantity: Math.max(0, quantity)} : it);
	}

	/** Equip/unequip an item. Only one suit of armor and one shield can be worn at a time. */
	toggleItemEquipped (id) {
		const itemState = this._state.items.find(it => it.id === id);
		if (!itemState) return;
		const item = this._data.getItem(itemState);
		const isEquipped = !itemState.isEquipped;

		this._state.items = this._state.items.map(it => {
			if (it.id === id) return {...it, isEquipped};
			if (!isEquipped || !it.isEquipped) return it;
			const other = this._data.getItem(it);
			if (this.constructor._isArmor(item) && this.constructor._isArmor(other)) return {...it, isEquipped: false};
			if (this.constructor._isShield(item) && this.constructor._isShield(other)) return {...it, isEquipped: false};
			return it;
		});
	}

	toggleItemAttuned (id) {
		this._state.items = this._state.items.map(it => it.id === id ? {...it, isAttuned: !it.isAttuned} : it);
	}

	removeItem (id) {
		this._state.items = this._state.items.filter(it => it.id !== id);
	}

	setCurrency (coin, amount) {
		this._state.currency = {...this._state.currency, [coin]: Math.max(0, amount)};
	}

	// endregion

	/* -------------------------------------------- */

	// region Hit points and rests

	setHpCurrent (hp) {
		const {max} = this._derived.hp;
		const nxt = Math.max(0, Math.min(max, hp));
		this._state.hpCurrent = nxt >= max ? null : nxt;
	}

	/** Damage is taken from temporary hit points first (PHB p. 198). */
	doApplyDamage (amount) {
		if (!amount) return;
		const temp = this._state.hpTemp || 0;
		const absorbed = Math.min(temp, amount);
		const hpNxt = Math.max(0, this._derived.hp.current - (amount - absorbed));
		this._proxyAssignSimple("state", {hpTemp: temp - absorbed, hpCurrent: hpNxt});
	}

	doApplyHealing (amount) {
		if (!amount) return;
		const {current, max} = this._derived.hp;
		const hpNxt = Math.min(max, current + amount);
		this._proxyAssignSimple("state", {
			hpCurrent: hpNxt >= max ? null : hpNxt,
			// Regaining any hit points ends the need for death saving throws
			...(current === 0 ? {deathSaveSuccesses: 0, deathSaveFailures: 0} : {}),
		});
	}

	async pSpendHitDie (faces) {
		const meta = this._derived.hitDice.find(it => it.faces === faces);
		if (!meta?.remaining) return;

		const conMod = this._derived.abilities.con.mod;
		const total = await CharSheetUiUtil.pRoll({
			rollerName: CharSheetUiUtil.getRollerName(this._state),
			label: `Hit Die (d${faces})`,
			toRoll: `1d${faces}${conMod ? UiUtil.intToBonus(conMod) : ""}`,
		});
		if (total == null) return;

		this._state.hitDiceSpent = {...this._state.hitDiceSpent, [faces]: (this._state.hitDiceSpent?.[faces] || 0) + 1};
		this.doApplyHealing(Math.max(0, total));
	}

	async pRollDeathSave (evt) {
		const total = await CharSheetUiUtil.pRollD20({
			evt,
			rollerName: CharSheetUiUtil.getRollerName(this._state),
			label: "Death Saving Throw",
			bonus: 0,
		});
		if (total == null) return;

		// A 20 regains 1 hit point; a 1 counts as two failures (PHB p. 197)
		if (total >= 20) {
			this._proxyAssignSimple("state", {hpCurrent: 1, deathSaveSuccesses: 0, deathSaveFailures: 0});
			JqueryUtil.doToast({type: "success", content: "Natural 20! You regain 1 hit point."});
			return;
		}

		const successes = Math.min(3, this._state.deathSaveSuccesses + (total >= 10 ? 1 : 0));
		const failures = Math.min(3, this._state.deathSaveFailures + (total >= 10 ? 0 : total <= 1 ? 2 : 1));
		this._proxyAssignSimple("state", {deathSaveSuccesses: successes, deathSaveFailures: failures});

		if (failures >= 3) JqueryUtil.doToast({type: "danger", content: "Three failed death saving throws. The character dies."});
		else if (successes >= 3) JqueryUtil.doToast({type: "success", content: "Three successful death saving throws. The character is stable."});
	}

	/** A short rest restores pact magic slots. Hit dice are spent separately, from the "Hit Dice" box. */
	doShortRest () {
		this._state.pactSlotsSpent = 0;
		JqueryUtil.doToast({
			type: "success",
			content: this._derived.spellcasting?.pact
				? "Short rest taken. Pact Magic slots restored. Spend hit dice from the Hit Dice box to heal."
				: "Short rest taken. Spend hit dice from the Hit Dice box to heal.",
		});
	}

	/** A long rest restores hit points, spell slots, and up to half of the character's total hit dice (PHB p. 186). */
	async pDoLongRest () {
		if (!await InputUiUtil.pGetUserBoolean({
			title: "Long Rest",
			htmlDescription: "Regain all hit points, all spell slots, and up to half of your total hit dice?",
			textYes: "Take a Long Rest",
			textNo: "Cancel",
		})) return;

		let toRegain = Math.max(1, Math.floor(this._derived.totalLevel / 2));
		const hitDiceSpent = {};
		this._derived.hitDice.forEach(({faces, spent}) => {
			const regained = Math.min(spent, toRegain);
			toRegain -= regained;
			hitDiceSpent[faces] = spent - regained;
		});

		this._proxyAssignSimple("state", {
			hpCurrent: null,
			hpTemp: 0,
			hitDiceSpent,
			spellSlotsSpent: {},
			pactSlotsSpent: 0,
			arcanumSpent: {},
			deathSaveSuccesses: 0,
			deathSaveFailures: 0,
		});
		JqueryUtil.doToast({type: "success", content: "Long rest taken. Hit points, spell slots, and hit dice restored."});
	}

	// endregion
}
