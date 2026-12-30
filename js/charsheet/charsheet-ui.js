import {CharSheetConsts} from "./charsheet-consts.js";
import {CharSheetCalc} from "./charsheet-calc.js";
import {CharSheetPrerequisites} from "./charsheet-prerequisites.js";
import {CharSheetCreatures} from "./charsheet-creatures.js";
import {CharSheetCombat} from "./charsheet-combat.js";
import {CharSheetUiCombat} from "./charsheet-ui-combat.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";
import {CharSheetEquipmentUtil} from "./charsheet-equipment.js";
import {CharSheetHomebrew} from "./charsheet-homebrew.js";
import {CharSheetResources} from "./charsheet-resources.js";
import {CharSheetStatGen} from "./charsheet-statgen.js";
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
		"pinnedActions",
		"actionTimings",
		"concentration",
		"abilityMethod",
		"abilityRolls",
		"abilityGenerator",
		"deathSaveSuccesses",
		"deathSaveFailures",
		"spellSlotsSpent",
		"pactSlotsSpent",
		"arcanumSpent",
		"startingEquipmentAdded",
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

		this._statGen = null;
		this.combat = new CharSheetUiCombat({parent: this});
		this._pageBuild = new CharSheetUiBuild({parent: this});
		this._pageSpells = new CharSheetUiSpells({parent: this});
		this._pageStats = new CharSheetUiStats({parent: this, spells: this._pageSpells});
		this._pageDetails = new CharSheetUiDetails({parent: this});
	}

	_getDefaultState () {
		return {
			name: "",
			playerName: "",
			alignment: "",
			xp: 0,
			isInspired: false,
			pinnedActions: [],
			actionTimings: {},
			conditions: [],
			exhaustion: 0,
			concentration: null,
			activeEffects: [],
			creatures: [],
			wildShape: null,

			sources: [...CharSheetConsts.SOURCES_DEFAULT],

			race: null,
			raceAbilitySetIx: 0,
			isTashasOrigin: false,
			background: null,
			classes: [],

			abilityMethod: CharSheetConsts.ABILITY_METHOD_MANUAL,
			abilityBase: Object.fromEntries(Parser.ABIL_ABVS.map(ab => [ab, CharSheetConsts.ABILITY_SCORE_DEFAULT])),
			abilityRolls: [],
			abilityGenerator: {},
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

			customModifiers: [],
			customFeatures: [],
			customAttacks: [],

			resourcesSpent: {},

			items: [],
			// The class/background ("name|source") whose starting equipment has been added, to avoid adding it twice
			startingEquipmentAdded: {class: null, background: null},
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

	/** Check the file before it can affect the character selector, live sheet, or autosave. */
	getImportState (raw) {
		const isRecord = it => it != null && typeof it === "object" && !Array.isArray(it);
		const isString = it => typeof it === "string";
		const isRef = it => isRecord(it) && isString(it.name) && isString(it.source);
		const isNumberMap = it => isRecord(it) && Object.values(it).every(Number.isFinite);
		if (!isRecord(raw)) return null;

		// Only load known properties. Older exports may omit newer fields.
		const state = this._getDefaultState();
		if (!Object.keys(state).some(k => Object.hasOwn(raw, k))) return null;
		for (const [key, def] of Object.entries(state)) {
			if (!Object.hasOwn(raw, key)) continue;
			const val = raw[key];
			if (Array.isArray(def)) {
				if (!Array.isArray(val)) return null;
			} else if (isRecord(def)) {
				if (!isRecord(val)) return null;
			} else if (def != null && typeof val !== typeof def) return null;
			state[key] = val;
		}

		if (![state.race, state.background].every(it => it == null || isRef(it))) return null;
		if (!state.pinnedActions.every(it => isString(it) && it) || new Set(state.pinnedActions).size !== state.pinnedActions.length) return null;
		if (!CharSheetCombat.isValidState(state)) return null;
		if (!CharSheetCreatures.isValidState(state)) return null;
		if (!state.sources.every(isString) || !state.abilityRolls.every(Number.isInteger)) return null;
		if (state.abilityRolls.length && state.abilityRolls.length !== Parser.ABIL_ABVS.length) return null;
		const {formula, rules, rollOrder, manual, pointbuy, array} = state.abilityGenerator;
		if (formula != null && !isString(formula)) return null;
		if (rules != null && !CharSheetStatGen.isValidPointBuyRules(rules)) return null;
		if (rollOrder != null) {
			if (!Array.isArray(rollOrder) || rollOrder.length !== Parser.ABIL_ABVS.length) return null;
			if (new Set(rollOrder).size !== rollOrder.length || !rollOrder.every(i => Number.isInteger(i) && i >= 0 && i < state.abilityRolls.length)) return null;
		}
		if (![manual, pointbuy, array].every(it => it == null || isNumberMap(it))) return null;
		if (![state.hpCurrent, state.hpMaxOverride].every(it => it == null || Number.isFinite(it))) return null;
		if (![state.abilityBase, state.abilityBonusMisc, state.currency, state.hitDiceSpent, state.resourcesSpent, state.spellSlotsSpent, state.skillOverrides, state.saveOverrides].every(isNumberMap)) return null;
		if (!Object.values(state.choices).every(picks => Array.isArray(picks) && picks.every(it => it == null || isString(it)))) return null;

		for (const list of [state.classes, state.featsCustom, state.items, state.spells, state.customFeatures, state.customAttacks, state.customModifiers]) {
			if (!list.every(it => isRecord(it) && isString(it.id) && it.id)) return null;
			if (new Set(list.map(it => it.id)).size !== list.length) return null;
		}
		for (const cls of state.classes) {
			if (!isRef(cls) || !Number.isInteger(cls.level) || cls.level < 1) return null;
			if (cls.hpRolls != null && !isNumberMap(cls.hpRolls)) return null;
			if (cls.subclass != null && !isRef(cls.subclass)) return null;
			if (cls.subclass?.shortName != null && !isString(cls.subclass.shortName)) return null;
		}
		if (state.classes.map(it => it.level).sum() > CharSheetConsts.LEVEL_MAX) return null;
		if (!state.featsCustom.every(isRef)) return null;
		if (![...state.items, ...state.spells].every(isRef)) return null;
		if (!state.items.every(it => it.quantity == null || (Number.isInteger(it.quantity) && it.quantity >= 0))) return null;
		if (![...state.customFeatures, ...state.customAttacks].every(it => isString(it.name))) return null;
		if (!state.customAttacks.every(it => it.damageType == null || isString(it.damageType))) return null;
		for (const mod of state.customModifiers) {
			if (!isString(mod.target) || (mod.label != null && !isString(mod.label))) return null;
			const target = CharSheetHomebrew.getModifierTarget(mod.target);
			if (!target || (target.kind === CharSheetHomebrew.KIND_NUMBER ? !Number.isFinite(mod.value) : !isString(mod.value))) return null;
			if (target.values && !target.values.includes(mod.value)) return null;
		}
		return state;
	}

	/** Load a character. Missing props (e.g. from a character saved by an older version of the sheet) are defaulted. */
	setStateFrom (toLoad, isOverwrite = false) {
		this.combat.clearUndo();
		const state = {...this._getDefaultState(), ...MiscUtil.copyFast(toLoad?.state || {})};
		this._isSuppressDerived = true;
		try {
			this._proxyAssignSimple("state", state, isOverwrite);
		} finally {
			this._isSuppressDerived = false;
		}
		this._doUpdateDerived();
		this._statGen?.loadCharacter();
	}

	getDefaultSaveableState () { return {state: this._getDefaultState()}; }

	getCharacterName () { return this._state.name; }

	/** A copy of the character's state, e.g. to preview a change with `CharSheetCalc` before making it. */
	getStateCopy () { return MiscUtil.copyFast(this.__state); }

	getDerivedCopy () { return MiscUtil.copyFast(this.__derived); }

	getData () { return this._data; }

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

	// region Pins

	/** Resolve only against live sheet entries. Never render keys from a save as rules tags. */
	getPinOptions () {
		const out = new Map();
		const {attacks, spells, features, resources} = this._derived;

		// A weapon keeps its pin when unequipped. A damaging cantrip is also just one choice.
		attacks.filter(it => !it.isSpell).forEach(attack => {
			const key = attack.isItem ? `item:${attack.itemId}` : attack.isCustom ? `attack:${attack.customId}` : "unarmed";
			out.set(key, {name: attack.name, detail: "Attack", attack});
		});
		spells.forEach(spell => {
			const detail = [spell.level ? `Level ${spell.level} spell` : "Cantrip", spell.grantLabel || spell.className].filter(Boolean).join(" · ");
			const attack = attacks.find(it => it.spellId === spell.id);
			const resource = spell.resourceId ? resources.find(it => it.id === spell.resourceId) : null;
			out.set(`spell:${spell.id}`, {name: spell.name, detail, spell, attack, resource});
		});
		features.forEach(feature => {
			const key = feature.customId ? `custom:${feature.customId}` : feature.tag || `${feature.sourceLabel}|${feature.name}`;
			const resource = resources.find(it => {
				if (feature.customId) return it.customId === feature.customId;
				if (feature.tag) return it.tag === feature.tag;
				return it.sourceLabel === feature.sourceLabel && it.name === feature.name;
			});
			out.set(`feature:${key}`, {name: feature.name, detail: feature.sourceLabel || "Feature", feature, resource});
		});
		this._state.items.forEach(item => {
			const key = `item:${item.id}`;
			if (!out.has(key)) out.set(key, {name: item.name, detail: "Item", item});
		});
		for (const [key, action] of out) {
			action.key = key;
			action.timing = this._state.actionTimings[key] || CharSheetCombat.getTiming(action, this._data);
		}
		return out;
	}

	getPinnedActions ({isAll = false} = {}) {
		if (!isAll && !this._state.pinnedActions.length) return [];
		const options = this.getPinOptions();
		if (isAll) return [...options.values()];
		return this._state.pinnedActions.map(key => options.get(key)).filter(Boolean);
	}

	async pEditPins () {
		const options = this.getPinOptions();
		const values = [...options.keys()];
		const current = new Set(this._state.pinnedActions);
		const picked = await InputUiUtil.pGetUserMultipleChoice({
			title: "Edit Pinned Actions",
			htmlDescription: `<div class="ve-mb-2">Choose shortcuts for the Character tab. Uncheck an action to unpin it.</div>`,
			values,
			defaults: values.map((key, ix) => current.has(key) ? ix : null).filter(it => it != null),
			fnDisplay: key => {
				const {name, detail} = options.get(key);
				return `<span class="ve-charsheet__pin-option">${name.qq()} <span class="ve-muted ve-small">${detail.qq()}</span></span>`;
			},
			fnGetSearchText: key => `${options.get(key).name} ${options.get(key).detail}`,
			isSearchable: true,
			searchLabel: "Search attacks, spells, features and items",
			isResolveItems: true,
			modalOpts: {isMaxWidth640p: true},
			min: 0,
		});
		if (picked != null) this._state.pinnedActions = picked;
	}

	// endregion

	/* -------------------------------------------- */

	// region Sources

	async pChooseSources () {
		const values = this._data.getAvailableSources();
		const current = new Set((this._state.sources || []).map(it => it.toLowerCase()));

		const picked = await InputUiUtil.pGetUserMultipleChoice({
			title: "Choose Sources",
			htmlDescription: `<div class="ve-mb-2">Choose books and homebrew for new options. Existing choices stay on your sheet.</div>`,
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
		if (!race || (this._state.race && race === this._data.getRace(this._state.race))) return;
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
		if (!background || (this._state.background && background === this._data.getBackground(this._state.background))) return;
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

		const current = clsState.subclass ? this._data.getSubclass(cls, clsState.subclass) : null;
		const selected = await this._data.pGetModalSelection({
			modalFilter: this._data.getModalFilterClasses({sources: this._state.sources, selectedClass: cls}),
			selectedClass: cls,
			selectedSubclass: current,
			isClassDisabled: true,
		});
		if (!selected?.subclass) return;

		const subclass = this._data.getSubclass(cls, selected.subclass);
		if (!subclass || subclass === current) return;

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

	getStatGen () { return this._statGen ||= new CharSheetStatGen({parent: this}); }

	setAbilityScores ({abilityMethod, abilityBase, abilityBonusMisc, abilityRolls, abilityGenerator}) {
		this._proxyAssignSimple("state", {abilityMethod, abilityBase, abilityBonusMisc, abilityRolls, abilityGenerator});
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

	async pConfirmFeat (feat) {
		if (!feat) return false;
		const derived = this._state.wildShape ? CharSheetCalc.getDerived({state: {...this._state, wildShape: null}, data: this._data}) : this._derived;
		return CharSheetPrerequisites.pConfirm({feat, state: this._state, derived});
	}

	async pAddFeat () {
		const [selected] = await this._data.pGetModalSelection({modalFilter: this._data.getModalFilterFeats({sources: this._state.sources})});
		if (!selected) return;
		const feat = this._data.getFeat({name: selected.name, source: selected.values.sourceJson});
		if (!await this.pConfirmFeat(feat)) return;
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

			const equipped = items.filter(it => it.isEquipped && (it.quantity ?? 1) > 0);
			const isWornArmor = equipped.some(it => this.constructor._isArmor(this._data.getItem(it)));
			const isWornShield = equipped.some(it => this.constructor._isShield(this._data.getItem(it)));
			const isEquipped = this.constructor._isWeapon(item)
				|| (this.constructor._isArmor(item) && !isWornArmor)
				|| (this.constructor._isShield(item) && !isWornShield);

			items.push({id: CryptUtil.uid(), ...CharSheetUiUtil.getEntityRef(item), quantity, isEquipped, isAttuned: false});
		});

		this._state.items = items;
	}

	setItemQuantity (id, quantity) {
		if (!Number.isFinite(quantity)) return;
		quantity = Math.max(0, Math.round(quantity));
		this._state.items = this._state.items.map(it => it.id === id
			? {...it, quantity, ...(!quantity ? {isEquipped: false, isAttuned: false} : {})}
			: it);
	}

	/** Equip/unequip an item. Only one suit of armor and one shield can be worn at a time. */
	toggleItemEquipped (id) {
		const itemState = this._state.items.find(it => it.id === id);
		if (!itemState || itemState.quantity === 0) return;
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
		this._state.items = this._state.items.map(it => it.id === id && it.quantity !== 0 ? {...it, isAttuned: !it.isAttuned} : it);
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

	doWildShape (id, {isSpend = true} = {}) {
		const patch = CharSheetCreatures.getTransformation({id, state: this._state, derived: this._derived, isSpend});
		if (!patch) return false;
		this._proxyAssignSimple("state", patch);
		return true;
	}

	revertWildShape () { this._state.wildShape = null; }

	/** Form HP is independent of character HP. Resolve one concentration save for the entire hit. */
	_applyFormDamage ({amount, absorbed}) {
		const remaining = this._derived.hp.current - (amount - absorbed);
		const patch = {hpTemp: this._state.hpTemp - absorbed};
		let hpAfter = remaining;
		if (remaining > 0) patch.wildShape = {...this._state.wildShape, hpCurrent: remaining};
		else {
			patch.wildShape = null;
			const original = CharSheetCalc.getDerived({state: {...this._state, wildShape: null}, data: this._data});
			hpAfter = Math.max(0, original.hp.current + remaining);
			if (remaining < 0) patch.hpCurrent = hpAfter;
		}
		this._proxyAssignSimple("state", {...patch, ...CharSheetCombat.getDamagePatch(this._state, amount, hpAfter)});
	}

	setHpCurrent (hp) {
		const {current, max} = this._derived.hp;
		const nxt = Math.max(0, Math.min(max, hp));
		if (this._state.wildShape) {
			if (nxt < current) return this._applyFormDamage({amount: current - nxt, absorbed: 0});
			this._state.wildShape = {...this._state.wildShape, hpCurrent: nxt};
			return;
		}
		this._proxyAssignSimple("state", {
			hpCurrent: nxt >= max ? null : nxt,
			...(nxt < current ? CharSheetCombat.getDamagePatch(this._state, current - nxt, nxt) : {}),
			...(current === 0 && nxt > 0 ? {deathSaveSuccesses: 0, deathSaveFailures: 0} : {}),
		});
	}

	/** Damage is taken from temporary hit points first (PHB p. 198). */
	doApplyDamage (amount) {
		if (!Number.isFinite(amount) || amount <= 0) return;
		const temp = this._state.hpTemp || 0;
		const absorbed = Math.min(temp, amount);
		if (this._state.wildShape) return this._applyFormDamage({amount, absorbed});
		const hpAfter = Math.max(0, this._derived.hp.current - (amount - absorbed));
		this._proxyAssignSimple("state", {
			...CharSheetCombat.getDamagePatch(this._state, amount, hpAfter),
			hpTemp: temp - absorbed,
			// Keep full HP tracking the maximum if temporary HP absorbed all damage.
			...(amount > absorbed ? {hpCurrent: hpAfter} : {}),
		});
	}

	doApplyHealing (amount) {
		if (!Number.isFinite(amount) || amount <= 0) return;
		this.setHpCurrent(this._derived.hp.current + amount);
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

	canRollDeathSave () {
		const {current, max} = this._derived.hp;
		return max > 0 && current === 0 && this._state.deathSaveSuccesses < 3 && this._state.deathSaveFailures < 3;
	}

	async pRollDeathSave (evt) {
		if (!this.canRollDeathSave()) return;
		const roll = this._derived.deathSaveRoll;
		const natural = await CharSheetUiUtil.pRollD20({
			evt,
			rollerName: CharSheetUiUtil.getRollerName(this._state),
			label: "Death Saving Throw",
			bonus: 0,
			roll: {advantage: roll.advantage},
			isResultUsed: true,
		});
		if (natural == null || !this.canRollDeathSave()) return;

		// A 20 regains 1 hit point; a 1 counts as two failures (PHB p. 197)
		if (natural >= 20) {
			this.setHpCurrent(1);
			JqueryUtil.doToast({type: "success", content: "Natural 20! You regain 1 hit point."});
			return;
		}

		const bonus = roll.isBlessed && natural > 1 ? await CharSheetUiUtil.pRoll({rollerName: CharSheetUiUtil.getRollerName(this._state), label: "Bless", toRoll: "1d4", isResultUsed: true}) : 0;
		if (bonus == null || !this.canRollDeathSave()) return;
		const isSuccess = natural > 1 && natural + bonus + roll.bonus >= 10;
		const successes = Math.min(3, this._state.deathSaveSuccesses + (isSuccess ? 1 : 0));
		const failures = Math.min(3, this._state.deathSaveFailures + (isSuccess ? 0 : natural <= 1 ? 2 : 1));
		this._proxyAssignSimple("state", {deathSaveSuccesses: successes, deathSaveFailures: failures});

		if (failures >= 3) JqueryUtil.doToast({type: "danger", content: "Three failed death saving throws. The character dies."});
		else if (successes >= 3) JqueryUtil.doToast({type: "success", content: "Three successful death saving throws. The character is stable."});
	}

	setResourceSpent (id, spent) {
		this._state.resourcesSpent = {...this._state.resourcesSpent, [id]: Math.max(0, Math.round(spent))};
	}

	/** Spent resources which are restored by a rest of the given kind. */
	_getResourcesSpentAfterRest ({isLong}) {
		const recharged = new Set(
			(this._derived.resources || [])
				.filter(it => it.recharge === CharSheetResources.RECHARGE_SHORT || (isLong && it.recharge === CharSheetResources.RECHARGE_LONG))
				.map(it => it.id),
		);
		return Object.fromEntries(Object.entries(this._state.resourcesSpent || {}).filter(([id]) => !recharged.has(id)));
	}

	/** A short rest restores pact magic slots and short-rest features. Hit dice are spent separately, from the "Hit Dice" box. */
	doShortRest () {
		this.combat.clearUndo();
		const cntResources = (this._derived.resources || []).filter(it => it.recharge === CharSheetResources.RECHARGE_SHORT && it.spent).length;
		this._proxyAssignSimple("state", {
			pactSlotsSpent: 0,
			...this.combat.getRestPatch({isLong: false}),
			resourcesSpent: this._getResourcesSpentAfterRest({isLong: false}),
		});
		const restored = [
			this._derived.spellcasting?.pact ? "Pact Magic slots" : null,
			cntResources ? "short-rest features" : null,
		].filter(Boolean);
		JqueryUtil.doToast({
			type: "success",
			content: `Short rest taken.${restored.length ? ` ${restored.join(" and ").uppercaseFirst()} restored.` : ""} Spend hit dice from the Hit Dice box to heal.`,
		});
	}

	/** A long rest restores hit points, spell slots, and up to half of the character's total hit dice (PHB p. 186). */
	async pDoLongRest () {
		if (!await InputUiUtil.pGetUserBoolean({
			title: "Long Rest",
			htmlDescription: "Regain all hit points, spell slots, and limited-use features, and up to half of your total hit dice? This ends concentration and temporary effects. Adjust exhaustion separately after resting.",
			textYes: "Take a Long Rest",
			textNo: "Cancel",
		})) return;

		this.combat.clearUndo();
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
			wildShape: null,
			...this.combat.getRestPatch({isLong: true}),
			spellSlotsSpent: {},
			pactSlotsSpent: 0,
			arcanumSpent: {},
			resourcesSpent: this._getResourcesSpentAfterRest({isLong: true}),
			deathSaveSuccesses: 0,
			deathSaveFailures: 0,
		});
		JqueryUtil.doToast({type: "success", content: "Long rest taken. Hit points, spell slots, hit dice, and features restored."});
	}

	// endregion

	/* -------------------------------------------- */

	// region Level up

	/**
	 * The state after gaining a level in a class.
	 * @param classId
	 * @param [hpRoll] The hit die roll for the new level, if hit points are rolled.
	 */
	getStateLevelledUp ({classId, hpRoll = null}) {
		const state = this.getStateCopy();
		const levelTotal = state.classes.map(it => it.level).sum();
		if (levelTotal >= CharSheetConsts.LEVEL_MAX) return state;
		state.classes = state.classes.map(it => {
			if (it.id !== classId) return it;
			const level = it.level + 1;
			const hpRolls = {...(it.hpRolls || {})};
			if (hpRoll != null) hpRolls[level] = hpRoll;
			return {...it, level, hpRolls};
		});
		return state;
	}

	doLevelUp ({classId, hpRoll = null}) {
		const nxt = this.getStateLevelledUp({classId, hpRoll});
		this._proxyAssignSimple("state", {classes: nxt.classes});
	}

	// endregion

	/* -------------------------------------------- */

	// region Homebrew

	static _CUSTOM_PROPS = new Set(["customModifiers", "customFeatures", "customAttacks"]);

	/** Add or replace (by `id`) a homebrew modifier/feature/attack. */
	setCustomEntry (prop, entry) {
		if (!this.constructor._CUSTOM_PROPS.has(prop)) throw new Error(`Unknown homebrew prop "${prop}"`);
		const list = [...(this._state[prop] || [])];
		const ix = list.findIndex(it => it.id === entry.id);
		if (~ix) list[ix] = entry;
		else list.push(entry);
		this._state[prop] = list;
	}

	removeCustomEntry (prop, id) {
		if (!this.constructor._CUSTOM_PROPS.has(prop)) throw new Error(`Unknown homebrew prop "${prop}"`);
		this._proxyAssignSimple("state", {
			[prop]: (this._state[prop] || []).filter(it => it.id !== id),
			// A homebrew feature's uses go with it
			...(prop === "customFeatures" ? {resourcesSpent: Object.fromEntries(Object.entries(this._state.resourcesSpent || {}).filter(([k]) => k !== `custom:${id}`))} : {}),
		});
	}

	toggleCustomModifier (id) {
		this._state.customModifiers = (this._state.customModifiers || []).map(it => it.id === id ? {...it, isEnabled: it.isEnabled === false} : it);
	}

	getCustomEntry (prop, id) { return MiscUtil.copyFast((this._state[prop] || []).find(it => it.id === id) || null); }

	/** Add or replace (by `id`) a homebrew item, which lives in the inventory alongside other items. */
	setCustomItem (itemState) {
		const items = [...this._state.items];
		const ix = items.findIndex(it => it.id === itemState.id);
		if (~ix) items[ix] = {...items[ix], ...itemState};
		else items.push(itemState);
		this._state.items = items;
	}

	getItemState (id) { return MiscUtil.copyFast(this._state.items.find(it => it.id === id) || null); }

	/** Add or replace (by `id`) a homebrew spell. */
	setCustomSpell (spellState) {
		const spells = [...this._state.spells];
		const ix = spells.findIndex(it => it.id === spellState.id);
		if (~ix) spells[ix] = {...spells[ix], ...spellState};
		else spells.push(spellState);
		this._state.spells = spells;
	}

	getSpellState (id) { return MiscUtil.copyFast(this._state.spells.find(it => it.id === id) || null); }

	// endregion

	/* -------------------------------------------- */

	// region Starting equipment

	/** The starting class (only the first class gets starting equipment; PHB p. 164) and background, with their keys. */
	getStartingEquipmentSources () {
		const clsState = this._state.classes[0];
		const cls = clsState ? this._data.getClass(clsState) : null;
		const bg = this._state.background ? this._data.getBackground(this._state.background) : null;
		const getKey = ent => `${ent.name}|${ent.source}`.toLowerCase();
		return {
			class: cls?.startingEquipment?.defaultData?.length ? {ent: cls, key: getKey(cls), defaultData: cls.startingEquipment.defaultData, goldAlternative: cls.startingEquipment.goldAlternative} : null,
			background: bg?.startingEquipment?.length ? {ent: bg, key: getKey(bg), defaultData: bg.startingEquipment} : null,
		};
	}

	/** Whether there is starting equipment which has not been added yet. */
	isStartingEquipmentAvailable () {
		const sources = this.getStartingEquipmentSources();
		return ["class", "background"].some(kind => sources[kind] && this._state.startingEquipmentAdded?.[kind] !== sources[kind].key);
	}

	/**
	 * @param {Array<object>} resolveds From `CharSheetEquipmentUtil.getResolved`.
	 * @param {object} added `{class: key, background: key}` for the sources which were added.
	 * @param {number} [goldCp] Starting gold taken instead of the class' equipment.
	 */
	applyStartingEquipment ({resolveds, added, goldCp = 0}) {
		const itemsBefore = this._state.items;
		this.addItems(resolveds.flatMap(it => it.items));
		const items = [...this._state.items];
		resolveds
			.flatMap(it => it.customItems)
			.forEach(({name, quantity, valueCp}) => items.push({id: CryptUtil.uid(), isCustom: true, name, source: "", quantity, weight: 0, valueGp: valueCp / 100, notes: "", isEquipped: false, isAttuned: false}));

		const currencyCp = resolveds.map(it => it.currencyCp).sum() + goldCp;
		const coins = CharSheetEquipmentUtil.getCoinsFromCp(currencyCp);
		const currency = {...this._state.currency};
		Object.entries(coins).forEach(([coin, n]) => currency[coin] = (currency[coin] || 0) + n);

		this._proxyAssignSimple("state", {
			items,
			currency,
			startingEquipmentAdded: {...this._state.startingEquipmentAdded, ...added},
		});
		return {cntItems: items.length - itemsBefore.length, currencyCp};
	}

	// endregion
}
