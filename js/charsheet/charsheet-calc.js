import {CharSheetConsts} from "./charsheet-consts.js";
import {CharSheetChoiceUtil} from "./charsheet-choices.js";
import {CharSheetHomebrew} from "./charsheet-homebrew.js";
import {CharSheetResources} from "./charsheet-resources.js";
import {CharSheetCombat} from "./charsheet-combat.js";
import {CharSheetCreatures} from "./charsheet-creatures.js";

/**
 * Computes everything on the sheet which can be derived from the character's state and the 5etools data.
 *
 * This class is intentionally free of any UI code, so the rules can be read (and tested) in one place.
 *   `CharSheetCalc.getDerived({state, data})` returns a plain object, which the UI renders.
 *
 * `data` is a `CharSheetData` (or anything with the same lookup methods; see the unit tests).
 */
export class CharSheetCalc {
	static getDerived ({state, data, ignoredFeatKey = null}) {
		return new _CharSheetDerivedBuilder({state, data, ignoredFeatKey}).build();
	}

	/* -------------------------------------------- */

	static getAbilityMod (score) { return Parser.getAbilityModNumber(score); }

	static getLevelFromXp (xp) {
		const ix = Parser.LEVEL_XP_REQUIRED.findLastIndex(it => (xp || 0) >= it);
		return Math.max(1, ix + 1);
	}

	/** Average hit points gained per level after the first, as per the PHB "fixed value". */
	static getHpAverage (faces) { return Math.floor(faces / 2) + 1; }

	/**
	 * Evaluate a 5etools "prepared spells" formula, e.g. `"<$level$> / 2 + <$cha_mod$>"`.
	 * Division rounds down, and the result is at least 1.
	 */
	static getPreparedSpellCount ({formula, level, abilityMods}) {
		if (!formula) return null;
		const expr = formula
			.replace(/<\$level\$>/g, `${level}`)
			.replace(/<\$(\w+)_mod\$>/g, (...m) => `(${abilityMods[m[1]] ?? 0})`);
		const terms = expr.split("+").map(it => it.trim());
		const total = terms
			.map(term => {
				const [num, den] = term.split("/").map(it => Number(it.replace(/[()\s]/g, "")));
				if (isNaN(num)) return 0;
				return den ? Math.floor(num / den) : num;
			})
			.sum();
		return Math.max(1, total);
	}

	/** Caster level contributed by a class toward the multiclass spell slot table (PHB p. 164; TCE p. 9). */
	static getCasterLevelContribution ({casterProgression, level}) {
		switch (casterProgression) {
			case "full": return level;
			case "1/2": return Math.floor(level / 2);
			case "1/3": return Math.floor(level / 3);
			case "artificer": return Math.ceil(level / 2);
			default: return 0;
		}
	}

	static getSpellSlotsForCasterLevel (casterLevel) {
		if (!casterLevel) return [0, 0, 0, 0, 0, 0, 0, 0, 0];
		return [...CharSheetConsts.SPELL_SLOTS_BY_CASTER_LEVEL[Math.min(casterLevel, CharSheetConsts.LEVEL_MAX) - 1]];
	}

	/** Pact Magic slot count and slot level for a warlock-style class, read from the class table. */
	static getPactSlots ({cls, level}) {
		for (const group of (cls.classTableGroups || [])) {
			const ixCount = group.colLabels?.findIndex(it => Renderer.stripTags(it).toLowerCase() === "spell slots");
			const ixLevel = group.colLabels?.findIndex(it => Renderer.stripTags(it).toLowerCase() === "slot level");
			if (ixCount == null || !~ixCount || !~ixLevel) continue;
			const row = group.rows?.[level - 1];
			if (!row) continue;
			const count = Number(row[ixCount]) || 0;
			const slotLevel = Number(`${Renderer.stripTags(`${row[ixLevel]}`)}`.replace(/\D/g, "")) || 0;
			return {count, level: slotLevel};
		}
		return null;
	}

	/** Spell slots for a single class, read from its own table (used when it is the only spellcasting class). */
	static getClassTableSpellSlots ({clsOrSc, level}) {
		const groups = clsOrSc.classTableGroups || clsOrSc.subclassTableGroups || [];
		for (const group of groups) {
			const row = group.rowsSpellProgression?.[level - 1];
			if (row) return [...row, ...new Array(9 - row.length).fill(0)];
		}
		return null;
	}

	static getMartialArtsDie (monkLevel) {
		if (monkLevel >= 17) return "1d10";
		if (monkLevel >= 11) return "1d8";
		if (monkLevel >= 5) return "1d6";
		return "1d4";
	}

	static getUnarmoredMovementBonus (monkLevel) {
		if (monkLevel >= 18) return 30;
		if (monkLevel >= 14) return 25;
		if (monkLevel >= 10) return 20;
		if (monkLevel >= 6) return 15;
		if (monkLevel >= 2) return 10;
		return 0;
	}

	/** Cantrip damage dice, scaled by character level (e.g. Fire Bolt's 1d10 -> 2d10 at 5th level). */
	static getScaledCantripDice ({spell, characterLevel}) {
		const scaling = [spell.scalingLevelDice].flat().filter(Boolean)[0];
		if (!scaling?.scaling) return null;
		const lvl = Object.keys(scaling.scaling)
			.map(Number)
			.filter(it => it <= characterLevel)
			.sort(SortUtil.ascSort)
			.last();
		if (lvl == null) return null;
		return {dice: scaling.scaling[lvl], label: scaling.label};
	}

	static getItemTypeAbv (item) {
		if (!item?.type) return null;
		return DataUtil.itemType.unpackUid(item.type).abbreviation;
	}

	static getItemPropertyAbvs (item) {
		return (item?.property || [])
			.map(p => DataUtil.itemProperty.unpackUid(p?.uid || p).abbreviation);
	}

	static getBonusNumber (bonus) {
		if (bonus == null) return 0;
		const num = Number(`${bonus}`.replace(/\s+/g, ""));
		return isNaN(num) ? 0 : num;
	}

	/**
	 * What changes between two versions of a character, e.g. before and after gaining a level.
	 * @param cur Derived values (from `getDerived`) before.
	 * @param nxt Derived values after.
	 * @return {Array<{type: string, text: string, tag?: string}>}
	 */
	static getLevelUpChanges ({cur, nxt}) {
		const out = [];
		const getChange = (a, b, fmt = it => it) => `${fmt(a)} \u2192 ${fmt(b)}`;

		if (nxt.hp.max !== cur.hp.max) out.push({type: "hp", text: `Hit point maximum ${getChange(cur.hp.max, nxt.hp.max)} (${UiUtil.intToBonus(nxt.hp.max - cur.hp.max)})`});
		if (nxt.pb !== cur.pb) out.push({type: "pb", text: `Proficiency bonus ${getChange(cur.pb, nxt.pb, UiUtil.intToBonus)}`});

		// Features
		const getFeatureKey = f => `${f.name}|${f.sourceLabel}`;
		const curFeatures = new Set(cur.features.map(getFeatureKey));
		nxt.features
			.filter(f => !curFeatures.has(getFeatureKey(f)))
			.forEach(f => out.push({type: "feature", text: f.name, tag: f.tag, entry: f.entry, sourceLabel: f.sourceLabel}));

		// Choices to make
		const curSlots = new Map(cur.choiceSlots.map(it => [it.key, it.count]));
		nxt.choiceSlots.forEach(slot => {
			const previous = curSlots.get(slot.key) || 0;
			const added = slot.count - previous;
			if (added <= 0) return;
			const typeName = slot.label || CharSheetConsts.CHOICE_TYPE_TO_FULL[slot.type] || "Choice";
			const detail = previous ? ` (choose ${added} more)` : added > 1 ? ` (choose ${added})` : "";
			out.push({type: "choice", text: `${typeName}${detail}`, sourceLabel: slot.sourceLabel});
		});

		// Spellcasting
		const slotsCur = cur.spellcasting.slots;
		nxt.spellcasting.slots.forEach((n, i) => {
			if (n !== slotsCur[i]) out.push({type: "spellSlots", text: `${Parser.getOrdinalForm(i + 1)}-level spell slots ${getChange(slotsCur[i], n)}`});
		});
		const pactCur = cur.spellcasting.pact;
		const pactNxt = nxt.spellcasting.pact;
		if (pactNxt && (pactNxt.count !== pactCur?.count || pactNxt.level !== pactCur?.level)) {
			out.push({type: "spellSlots", text: `Pact Magic: ${pactNxt.count} ${Parser.getOrdinalForm(pactNxt.level)}-level slot${pactNxt.count === 1 ? "" : "s"}`});
		}
		nxt.spellcasting.casters.forEach(casterNxt => {
			const casterCur = cur.spellcasting.casters.find(it => it.classId === casterNxt.classId);
			const pushIfChanged = (prop, label) => {
				const a = casterCur?.[prop] ?? 0;
				const b = casterNxt[prop] ?? 0;
				if (a !== b) out.push({type: "spells", text: `${casterNxt.name}: ${label} ${getChange(a, b)}`});
			};
			pushIfChanged("cantripsKnown", "cantrips known");
			pushIfChanged(casterNxt.preparedCount != null ? "preparedCount" : "spellsKnown", casterNxt.preparedCount != null ? "spells prepared" : "spells known");
			if ((casterNxt.maxSpellLevel || 0) > (casterCur?.maxSpellLevel || 0)) out.push({type: "spells", text: `${casterNxt.name}: can learn ${Parser.getOrdinalForm(casterNxt.maxSpellLevel)}-level spells`});
		});

		// Limited-use features
		(nxt.resources || []).forEach(resNxt => {
			const resCur = (cur.resources || []).find(it => it.id === resNxt.id);
			const fmt = it => it === Infinity ? "unlimited" : it;
			if (!resCur) return out.push({type: "resource", text: `${resNxt.name}: ${fmt(resNxt.max)}${resNxt.die ? ` (${resNxt.die})` : ""}`});
			if (resCur.max !== resNxt.max) out.push({type: "resource", text: `${resNxt.name} ${getChange(resCur.max, resNxt.max, fmt)}`});
			if (resCur.die !== resNxt.die) out.push({type: "resource", text: `${resNxt.name} die ${getChange(resCur.die, resNxt.die)}`});
		});

		return out;
	}

	/** A stand-in for a homebrew item typed in by the player, so it can be weighed and valued like any other item. */
	static getCustomItem (itemState) {
		return {
			name: itemState.name || "Custom item",
			source: "",
			weight: Number(itemState.weight) || 0,
			value: Math.round((Number(itemState.valueGp) || 0) * 100),
			_isCustom: true,
		};
	}

	/** Items which are "active", i.e. equipped, and attuned if the item requires attunement. */
	static isItemActive (itemState, item) {
		if (!itemState.isEquipped || (itemState.quantity ?? 1) <= 0) return false;
		if (item?.reqAttune && !itemState.isAttuned) return false;
		return true;
	}
}

class _CharSheetDerivedBuilder {
	constructor ({state, data, ignoredFeatKey}) {
		this._state = state;
		this._data = data;
		this._ignoredFeatKey = ignoredFeatKey;

		this._choices = state.choices || {};

		this._slots = [];
		this._grants = {
			[CharSheetConsts.CHOICE_TYPE_SKILL]: new Map(),
			[CharSheetConsts.CHOICE_TYPE_EXPERTISE]: new Map(),
			[CharSheetConsts.CHOICE_TYPE_SAVE]: new Map(),
			[CharSheetConsts.CHOICE_TYPE_LANGUAGE]: new Map(),
			[CharSheetConsts.CHOICE_TYPE_TOOL]: new Map(),
			[CharSheetConsts.CHOICE_TYPE_WEAPON]: new Map(),
			[CharSheetConsts.CHOICE_TYPE_ARMOR]: new Map(),
		};
		this._abilityBonuses = {
			race: {},
			asi: {},
			feat: {},
		};
		this._feats = []; // {uid, feat, sourceLabel, keyBase}
		this._spellsGranted = [];
		this._spellcastingAbilitiesGranted = [];
		this._features = []; // {name, tag, entry, sourceLabel, level}
		this._featureNames = new Set();
		this._optionalFeatures = []; // {uid, ent, sourceLabel}
		this._modifiers = CharSheetHomebrew.getActiveModifiers(state);
		for (const effect of state.activeEffects || []) {
			if (effect.type === "custom") this._modifiers.push({label: effect.source, target: effect.target, value: effect.value});
		}
	}

	/* -------------------------------------------- */

	build () {
		this._buildEntities();
		this._form = CharSheetCreatures.getForm(this._state);
		if (this._form) this._itemMetasActive = [];
		this._combat = new CharSheetCombat({
			state: this._state,
			armorType: CharSheetCalc.getItemTypeAbv(this._getArmorMeta().armor),
			barbarianLevel: this._getClassLevel("barbarian"),
		});

		this._buildRace();
		this._buildBackground();
		this._buildClasses();
		this._buildFeats();
		this._buildOptionalFeatures();
		this._buildHomebrew();

		const abilities = this._getAbilities();
		if (this._form) {
			for (const ab of CharSheetCreatures.PHYSICAL) {
				const total = this._form[ab];
				abilities[ab] = {...abilities[ab], total, mod: CharSheetCalc.getAbilityMod(total), breakdown: [`Wild Shape (${this._form.name}) ${total}`]};
			}
		}
		const abilityMods = Object.fromEntries(Parser.ABIL_ABVS.map(ab => [ab, abilities[ab].mod]));

		const pb = Parser.levelToPb(this._totalLevel);

		const ctx = {abilities, abilityMods, pb};

		const saves = this._getSaves(ctx);
		const skills = this._getSkills(ctx);
		const ac = this._getAc(ctx);
		const hp = this._getHp(ctx);
		const spellcastingBase = this._getSpellcasting(ctx);
		const spells = this._getSpells({spellcasting: spellcastingBase});
		const spellcasting = this._getSpellcastingWithCounts({spellcasting: spellcastingBase, spells});
		const attacks = this._form ? [] : this._getAttacks({...ctx, spellcasting, spells});
		const inventory = this._getInventory(ctx);
		const initiative = this._getInitiative(ctx);
		for (const ab of Parser.ABIL_ABVS) {
			abilities[ab].roll = this._combat.getRoll("check", ab);
			saves[ab].roll = this._combat.getRoll("save", ab);
			saves[ab].breakdown.push(...saves[ab].roll.breakdown);
		}
		Object.values(skills).forEach(skill => {
			skill.roll = this._combat.getRoll("check", skill.ability);
			skill.breakdown.push(...skill.roll.breakdown);
		});
		initiative.roll = abilities.dex.roll;
		initiative.breakdown.push(...initiative.roll.breakdown);
		attacks.filter(it => it.attackBonus != null).forEach(atk => {
			atk.roll = this._combat.getRoll("attack");
			atk.attackBreakdown = [...(atk.attackBreakdown || []), ...atk.roll.breakdown];
		});

		return {
			totalLevel: this._totalLevel,
			pb,
			classSummary: this._getClassSummary(),
			levelFromXp: CharSheetCalc.getLevelFromXp(this._state.xp),

			raceName: this._race?.name || null,
			backgroundName: this._background?.name || null,
			size: this._getSize(),

			abilities,
			saves,
			skills,
			passives: this._getPassives({skills}),
			initiative,
			deathSaveRoll: this._getDeathSaveRoll(),
			speed: this._getSpeed({abilities}),
			ac,
			hp,
			hitDice: this._getHitDice(),
			senses: this._getSenses(),
			resources: this._getResources(ctx),
			defenses: this._getDefenses(),

			proficiencies: this._getProficiencyLists(),

			features: this._features,
			feats: this._feats.map(({feat, keyBase, sourceLabel}) => ({name: feat.name, source: feat.source, keyBase, sourceLabel})),
			choiceSlots: this._slots,
			pendingChoices: this._getPendingChoices(),

			spellcasting,
			spells,

			attacks,
			inventory,
			castBlockReason: this._form && !this._hasFeature("beast spells")
				? "Revert from Wild Shape before casting."
				: CharSheetCombat.getCastBlockReason({state: this._state, hp, inventory}),
		};
	}

	/* -------------------------------------------- */

	// region Entities

	_buildEntities () {
		this._race = this._state.race ? this._data.getRace(this._state.race) : null;
		this._background = this._state.background ? this._data.getBackground(this._state.background) : null;

		this._classMetas = (this._state.classes || [])
			.map((clsState, ix) => {
				const cls = this._data.getClass(clsState);
				if (!cls) return null;
				const level = Math.max(1, Math.min(CharSheetConsts.LEVEL_MAX, clsState.level || 1));
				const subclass = clsState.subclass ? this._data.getSubclass(cls, clsState.subclass) : null;
				return {
					ix,
					id: clsState.id,
					state: clsState,
					cls,
					subclass,
					level,
					keyBase: `class:${clsState.id}`,
					isPrimary: ix === 0,
				};
			})
			.filter(Boolean);

		this._totalLevel = Math.min(CharSheetConsts.LEVEL_MAX, this._classMetas.map(it => it.level).sum()) || 1;

		this._itemMetas = (this._state.items || [])
			.filter(itemState => (itemState.quantity ?? 1) > 0)
			.map(itemState => {
				const item = itemState.isCustom ? CharSheetCalc.getCustomItem(itemState) : this._data.getItem(itemState);
				return {state: itemState, item, isActive: CharSheetCalc.isItemActive(itemState, item)};
			});
		this._itemMetasActive = this._itemMetas.filter(it => it.item && it.isActive);
	}

	// endregion

	/* -------------------------------------------- */

	// region Grants and choices

	_addGrant (type, value, sourceLabel) {
		if (!value) return;
		const map = this._grants[type];
		if (!map) return;
		if (!map.has(value)) map.set(value, []);
		map.get(value).push(sourceLabel);
	}

	_getPicks (slot) { return this._getPicksRaw(slot).filter(it => it != null); }

	/** Picks, keeping empty positions; for slots where the position matters (e.g. "+2 to one score, +1 to another"). */
	_getPicksRaw (slot) { return (this._choices[slot.key] || []).slice(0, slot.count); }

	_addProficiencyMeta ({profs, type, keyBase, sourceLabel}) {
		const meta = CharSheetChoiceUtil.getProficiencyMeta({profs, type, keyBase, sourceLabel});
		meta.grants.forEach(it => this._addGrant(type, it, sourceLabel));
		meta.slots.forEach(slot => this._addSlot(slot));
	}

	_addSlot (slot) {
		this._slots.push(slot);

		const picks = this._getPicks(slot);
		switch (slot.type) {
			case CharSheetConsts.CHOICE_TYPE_SKILL:
			case CharSheetConsts.CHOICE_TYPE_EXPERTISE:
			case CharSheetConsts.CHOICE_TYPE_SAVE:
			case CharSheetConsts.CHOICE_TYPE_LANGUAGE:
			case CharSheetConsts.CHOICE_TYPE_TOOL:
			case CharSheetConsts.CHOICE_TYPE_WEAPON:
			case CharSheetConsts.CHOICE_TYPE_ARMOR:
				picks.forEach(it => this._addGrant(slot.type, it, slot.sourceLabel));
				break;
			case CharSheetConsts.CHOICE_TYPE_SKILL_TOOL_LANGUAGE:
				picks.forEach(it => {
					const [kind, ...rest] = it.split(":");
					this._addGrant(kind, rest.join(":"), slot.sourceLabel);
				});
				break;
		}
	}

	_addAdditionalSpells ({additionalSpells, keyBase, sourceLabel, level, classId = null}) {
		const meta = CharSheetChoiceUtil.getAdditionalSpellsMeta({additionalSpells, keyBase, sourceLabel, level, choices: this._choices});
		meta.slots.forEach(slot => this._addSlot(slot));
		this._spellsGranted.push(...meta.spells.map(it => ({...it, ability: meta.ability, classId})));
		if (meta.ability && meta.spells.length) this._spellcastingAbilitiesGranted.push({ability: meta.ability, sourceLabel});
	}

	_addFeature ({name, tag = null, entry = null, sourceLabel, level = null, isSub = false, classId = null, customId = null}) {
		if (!name) return;
		// A player-written feature is descriptive. Its name must not activate built-in rules.
		if (!customId) this._featureNames.add(name.toLowerCase());
		this._features.push({name, tag, entry, sourceLabel, level, isSub, classId, customId});
	}

	_hasFeature (name) { return this._featureNames.has(name.toLowerCase()); }

	// endregion

	/* -------------------------------------------- */

	// region Race

	_buildRace () {
		if (!this._race) return;

		const race = this._race;
		const keyBase = "race";
		const sourceLabel = `Race: ${race.name}`;

		const abilityMeta = CharSheetChoiceUtil.getAbilityMeta({
			abilitySets: race.ability,
			ixSet: this._state.raceAbilitySetIx || 0,
			keyBase,
			sourceLabel,
			isTashas: !!this._state.isTashasOrigin,
		});
		Object.entries(abilityMeta.bonuses).forEach(([ab, n]) => this._abilityBonuses.race[ab] = (this._abilityBonuses.race[ab] || 0) + n);
		abilityMeta.slots.forEach(slot => {
			this._addSlot(slot);
			Object.entries(CharSheetChoiceUtil.getAbilityBonusesFromSlot(slot, this._getPicksRaw(slot)))
				.forEach(([ab, n]) => this._abilityBonuses.race[ab] = (this._abilityBonuses.race[ab] || 0) + n);
		});

		this._addProficiencyMeta({profs: race.skillProficiencies, type: CharSheetConsts.CHOICE_TYPE_SKILL, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: race.languageProficiencies, type: CharSheetConsts.CHOICE_TYPE_LANGUAGE, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: race.toolProficiencies, type: CharSheetConsts.CHOICE_TYPE_TOOL, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: race.weaponProficiencies, type: CharSheetConsts.CHOICE_TYPE_WEAPON, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: race.armorProficiencies, type: CharSheetConsts.CHOICE_TYPE_ARMOR, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: race.skillToolLanguageProficiencies, type: CharSheetConsts.CHOICE_TYPE_SKILL_TOOL_LANGUAGE, keyBase, sourceLabel});

		this._addFeatMeta({feats: race.feats, keyBase, sourceLabel});

		this._addAdditionalSpells({additionalSpells: race.additionalSpells, keyBase, sourceLabel, level: this._totalLevel});

		(race.entries || [])
			.filter(ent => ent?.name && !_CharSheetDerivedBuilder._RACE_ENTRY_NAMES_IGNORED.has(ent.name.toLowerCase()))
			.forEach(ent => this._addFeature({name: ent.name, entry: ent, sourceLabel}));
	}

	static _RACE_ENTRY_NAMES_IGNORED = new Set(["age", "size", "speed", "languages", "alignment"]);

	// endregion

	/* -------------------------------------------- */

	// region Background

	_buildBackground () {
		if (!this._background) return;

		const bg = this._background;
		const keyBase = "background";
		const sourceLabel = `Background: ${bg.name}`;

		this._addProficiencyMeta({profs: bg.skillProficiencies, type: CharSheetConsts.CHOICE_TYPE_SKILL, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: bg.languageProficiencies, type: CharSheetConsts.CHOICE_TYPE_LANGUAGE, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: bg.toolProficiencies, type: CharSheetConsts.CHOICE_TYPE_TOOL, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: bg.weaponProficiencies, type: CharSheetConsts.CHOICE_TYPE_WEAPON, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: bg.armorProficiencies, type: CharSheetConsts.CHOICE_TYPE_ARMOR, keyBase, sourceLabel});
		this._addProficiencyMeta({profs: bg.skillToolLanguageProficiencies, type: CharSheetConsts.CHOICE_TYPE_SKILL_TOOL_LANGUAGE, keyBase, sourceLabel});

		this._addFeatMeta({feats: bg.feats, keyBase, sourceLabel});

		this._addAdditionalSpells({additionalSpells: bg.additionalSpells, keyBase, sourceLabel, level: this._totalLevel});

		const entFeature = this._getBackgroundFeatureEntry(bg);
		if (entFeature) this._addFeature({name: entFeature.name.replace(/^Feature:\s*/i, ""), entry: entFeature, sourceLabel});
	}

	_getBackgroundFeatureEntry (bg) {
		let out = null;
		const walk = arr => (arr || []).forEach(ent => {
			if (out || !ent || typeof ent !== "object") return;
			if (ent.name && /^Feature:/i.test(ent.name)) return out = ent;
			if (ent.entries) walk(ent.entries);
		});
		walk(bg.entries);
		return out;
	}

	// endregion

	/* -------------------------------------------- */

	// region Classes

	_buildClasses () {
		this._classMetas.forEach(meta => this._buildClass(meta));
	}

	_buildClass (meta) {
		const {cls, subclass, level, keyBase, isPrimary} = meta;
		const sourceLabel = `Class: ${cls.name}`;

		// region Proficiencies
		// Saving throws and the full proficiency list only come from the first class (PHB p. 164)
		const profs = isPrimary ? (cls.startingProficiencies || {}) : (cls.multiclassing?.proficienciesGained || {});

		if (isPrimary) (cls.proficiency || []).forEach(ab => this._addGrant(CharSheetConsts.CHOICE_TYPE_SAVE, ab, sourceLabel));

		this._addProficiencyMeta({profs: profs.skills, type: CharSheetConsts.CHOICE_TYPE_SKILL, keyBase, sourceLabel});

		if (profs.toolProficiencies) this._addProficiencyMeta({profs: profs.toolProficiencies, type: CharSheetConsts.CHOICE_TYPE_TOOL, keyBase, sourceLabel});
		else CharSheetChoiceUtil.getProficiencyGrantsFromStrings({strs: profs.tools, type: CharSheetConsts.CHOICE_TYPE_TOOL}).forEach(it => this._addGrant(CharSheetConsts.CHOICE_TYPE_TOOL, it, sourceLabel));

		if (profs.armorProficiencies) this._addProficiencyMeta({profs: profs.armorProficiencies, type: CharSheetConsts.CHOICE_TYPE_ARMOR, keyBase, sourceLabel});
		else CharSheetChoiceUtil.getProficiencyGrantsFromStrings({strs: profs.armor, type: CharSheetConsts.CHOICE_TYPE_ARMOR}).forEach(it => this._addGrant(CharSheetConsts.CHOICE_TYPE_ARMOR, it, sourceLabel));

		if (profs.weaponProficiencies) this._addProficiencyMeta({profs: profs.weaponProficiencies, type: CharSheetConsts.CHOICE_TYPE_WEAPON, keyBase, sourceLabel});
		else CharSheetChoiceUtil.getProficiencyGrantsFromStrings({strs: profs.weapons, type: CharSheetConsts.CHOICE_TYPE_WEAPON}).forEach(it => this._addGrant(CharSheetConsts.CHOICE_TYPE_WEAPON, it, sourceLabel));
		// endregion

		// region Features, ASIs, and subclass
		let levelSubclass = null;
		(cls.classFeatures || []).forEach((featuresAtLevel, ixLevel) => {
			const featureLevel = ixLevel + 1;
			[featuresAtLevel].flat().forEach(feature => {
				if (!feature || typeof feature !== "object") return;

				if (feature.gainSubclassFeature && levelSubclass == null) levelSubclass = featureLevel;
				if (featureLevel > level) return;

				if (feature.gainSubclassFeature) return; // Placeholder; the subclass features themselves are listed below
				// Optional/variant features from books not enabled for this character, e.g. TCE's "Martial Versatility"
				if (!this._isFeatureSourceAllowed({feature, parentSource: cls.source})) return;

				if (/^ability score improvement$/i.test(feature.name)) {
					this._addAsiSlot({meta, featureLevel});
					return;
				}

				this._addFeature({
					name: feature._displayName || feature.name,
					tag: `{@classFeature ${DataUtil.class.packUidClassFeature(feature, {isMaintainCase: true})}}`,
					sourceLabel: `${cls.name} ${featureLevel}`,
					level: featureLevel,
					classId: meta.id,
				});
			});
		});

		if (levelSubclass != null && level >= levelSubclass && !subclass) {
			this._slots.push({
				key: `${keyBase}|subclass`,
				type: CharSheetConsts.CHOICE_TYPE_SUBCLASS,
				count: 1,
				from: null,
				sourceLabel,
				label: cls.subclassTitle || "Subclass",
				classId: meta.id,
				isPending: true,
			});
		}

		meta.isSubclassActive = !!subclass && (levelSubclass == null || level >= levelSubclass);
		if (meta.isSubclassActive) this._buildSubclass(meta);
		// endregion

		this._addOptionalFeatureSlots({optionalfeatureProgression: cls.optionalfeatureProgression, level, keyBase, sourceLabel});

		this._addAdditionalSpells({additionalSpells: cls.additionalSpells, keyBase, sourceLabel, level, classId: meta.id});
	}

	_buildSubclass (meta) {
		const {subclass, level, keyBase} = meta;
		const sourceLabel = `Subclass: ${subclass.name}`;

		(subclass.subclassFeatures || []).forEach(featuresAtLevel => {
			[featuresAtLevel].flat().forEach(feature => {
				if (!feature || typeof feature !== "object") return;
				if ((feature.level || 1) > level) return;
				if (!this._isFeatureSourceAllowed({feature, parentSource: subclass.source})) return;

				this._addFeature({
					name: feature._displayName || feature.name,
					tag: `{@subclassFeature ${DataUtil.class.packUidSubclassFeature(feature, {isMaintainCase: true})}}`,
					sourceLabel: `${subclass.shortName || subclass.name} ${feature.level}`,
					level: feature.level,
					classId: meta.id,
				});

				// Features nested inside a "header" feature, e.g. "Arcane Ward" inside "School of Abjuration"
				(feature.entries || [])
					.filter(ent => ent && typeof ent === "object" && ent.name && ent.className && ent.level != null)
					.forEach(ent => {
						if (ent.level > level) return;
						if (!this._isFeatureSourceAllowed({feature: ent, parentSource: subclass.source})) return;
						this._addFeature({
							name: ent.name,
							tag: `{@subclassFeature ${DataUtil.class.packUidSubclassFeature(ent, {isMaintainCase: true})}}`,
							sourceLabel: `${subclass.shortName || subclass.name} ${ent.level}`,
							level: ent.level,
							isSub: true,
							classId: meta.id,
						});
					});
			});
		});

		this._addOptionalFeatureSlots({optionalfeatureProgression: subclass.optionalfeatureProgression, level, keyBase: `${keyBase}|subclass`, sourceLabel});

		this._addAdditionalSpells({additionalSpells: subclass.additionalSpells, keyBase: `${keyBase}|subclass`, sourceLabel, level, classId: meta.id});
	}

	/** Features from the class' own book are always included; others only if their book is enabled. */
	_isFeatureSourceAllowed ({feature, parentSource}) {
		const sources = this._state.sources;
		if (!sources?.length || !feature.source) return true;
		const source = feature.source.toLowerCase();
		if (source === `${parentSource}`.toLowerCase()) return true;
		return sources.some(it => it.toLowerCase() === source);
	}

	_addAsiSlot ({meta, featureLevel}) {
		const keyBase = `asi:${meta.id}:${featureLevel}`;
		const slot = {
			key: keyBase,
			type: CharSheetConsts.CHOICE_TYPE_ASI,
			count: 1,
			from: null,
			sourceLabel: `${meta.cls.name} ${featureLevel}`,
			label: "Ability Score Improvement",
		};
		this._slots.push(slot);

		const mode = this._choices[`${keyBase}|mode`]?.[0] || CharSheetConsts.ASI_MODE_ASI;
		if (mode === CharSheetConsts.ASI_MODE_FEAT) {
			const featUid = this._choices[`${keyBase}|feat`]?.[0];
			if (featUid) this._addFeat({uid: featUid, keyBase: `${keyBase}|feat`, sourceLabel: slot.sourceLabel});
			return;
		}

		(this._choices[`${keyBase}|abilities`] || [])
			.slice(0, 2)
			.filter(Boolean)
			.forEach(ab => this._abilityBonuses.asi[ab] = (this._abilityBonuses.asi[ab] || 0) + 1);
	}

	_addOptionalFeatureSlots ({optionalfeatureProgression, level, keyBase, sourceLabel}) {
		CharSheetChoiceUtil.getOptionalFeatureSlots({optionalfeatureProgression, level, keyBase, sourceLabel})
			.forEach(slot => {
				this._slots.push(slot);
				this._getPicks(slot).forEach(uid => {
					const ent = this._data.getOptionalFeature(uid);
					if (ent) this._optionalFeatures.push({uid, ent, sourceLabel: slot.label || sourceLabel});
				});
			});
	}

	// endregion

	/* -------------------------------------------- */

	// region Feats

	_addFeatMeta ({feats, keyBase, sourceLabel}) {
		const meta = CharSheetChoiceUtil.getFeatMeta({feats, keyBase, sourceLabel});
		meta.grants.forEach(uid => this._addFeat({uid, keyBase: `${keyBase}|featGrant`, sourceLabel}));
		meta.slots.forEach(slot => {
			this._slots.push(slot);
			this._getPicksRaw(slot).forEach((uid, i) => {
				if (uid) this._addFeat({uid, keyBase: `${slot.key}|${i}`, sourceLabel});
			});
		});
	}

	_addFeat ({uid, keyBase, sourceLabel}) {
		const feat = this._data.getFeat(uid);
		if (!feat) return;
		const key = `${keyBase}|feat:${uid}`;
		if (key === this._ignoredFeatKey) return;
		this._feats.push({uid, feat, keyBase: key, sourceLabel});
	}

	_buildFeats () {
		(this._state.featsCustom || []).forEach(featState => {
			const uid = DataUtil.proxy.getUid("feat", featState, {isMaintainCase: true}).toLowerCase();
			this._addFeat({uid, keyBase: `custom:${featState.id}`, sourceLabel: "Feat"});
		});

		this._feats.forEach(({feat, keyBase, sourceLabel}) => {
			const label = `Feat: ${feat.name}`;

			const abilityMeta = CharSheetChoiceUtil.getAbilityMeta({abilitySets: feat.ability, keyBase, sourceLabel: label});
			Object.entries(abilityMeta.bonuses).forEach(([ab, n]) => this._abilityBonuses.feat[ab] = (this._abilityBonuses.feat[ab] || 0) + n);
			abilityMeta.slots.forEach(slot => {
				this._addSlot(slot);
				Object.entries(CharSheetChoiceUtil.getAbilityBonusesFromSlot(slot, this._getPicksRaw(slot)))
					.forEach(([ab, n]) => this._abilityBonuses.feat[ab] = (this._abilityBonuses.feat[ab] || 0) + n);
			});

			this._addProficiencyMeta({profs: feat.skillProficiencies, type: CharSheetConsts.CHOICE_TYPE_SKILL, keyBase, sourceLabel: label});
			this._addProficiencyMeta({profs: feat.languageProficiencies, type: CharSheetConsts.CHOICE_TYPE_LANGUAGE, keyBase, sourceLabel: label});
			this._addProficiencyMeta({profs: feat.toolProficiencies, type: CharSheetConsts.CHOICE_TYPE_TOOL, keyBase, sourceLabel: label});
			this._addProficiencyMeta({profs: feat.weaponProficiencies, type: CharSheetConsts.CHOICE_TYPE_WEAPON, keyBase, sourceLabel: label});
			this._addProficiencyMeta({profs: feat.armorProficiencies, type: CharSheetConsts.CHOICE_TYPE_ARMOR, keyBase, sourceLabel: label});
			this._addProficiencyMeta({profs: feat.savingThrowProficiencies, type: CharSheetConsts.CHOICE_TYPE_SAVE, keyBase, sourceLabel: label});
			this._addProficiencyMeta({profs: feat.expertise, type: CharSheetConsts.CHOICE_TYPE_EXPERTISE, keyBase, sourceLabel: label});
			this._addProficiencyMeta({profs: feat.skillToolLanguageProficiencies, type: CharSheetConsts.CHOICE_TYPE_SKILL_TOOL_LANGUAGE, keyBase, sourceLabel: label});

			this._addAdditionalSpells({additionalSpells: feat.additionalSpells, keyBase, sourceLabel: label, level: this._totalLevel});

			this._addFeature({
				name: feat.name,
				tag: `{@feat ${feat.name}|${feat.source}}`,
				sourceLabel,
			});
		});
	}

	_buildOptionalFeatures () {
		this._optionalFeatures.forEach(({ent, sourceLabel}) => {
			this._addFeature({
				name: ent.name,
				tag: `{@optfeature ${ent.name}|${ent.source}}`,
				sourceLabel,
			});
			this._addAdditionalSpells({additionalSpells: ent.additionalSpells, keyBase: `optfeature:${ent.name}|${ent.source}`, sourceLabel: ent.name, level: this._totalLevel});
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Homebrew

	_buildHomebrew () {
		const targetToGrantType = {
			"prof:save": CharSheetConsts.CHOICE_TYPE_SAVE,
			"prof:skill": CharSheetConsts.CHOICE_TYPE_SKILL,
			"prof:expertise": CharSheetConsts.CHOICE_TYPE_EXPERTISE,
			"prof:armor": CharSheetConsts.CHOICE_TYPE_ARMOR,
			"prof:weapon": CharSheetConsts.CHOICE_TYPE_WEAPON,
			"prof:tool": CharSheetConsts.CHOICE_TYPE_TOOL,
			"prof:language": CharSheetConsts.CHOICE_TYPE_LANGUAGE,
		};
		this._modifiers.forEach(mod => {
			const type = targetToGrantType[mod.target];
			if (!type) return;
			this._addGrant(type, `${mod.value}`.trim().toLowerCase(), this._getModifierLabel(mod));
		});

		(this._state.customFeatures || []).forEach(feature => {
			if (!feature?.name) return;
			this._addFeature({
				name: feature.name,
				entry: CharSheetHomebrew.getFeatureEntry(feature),
				sourceLabel: "Homebrew",
				customId: feature.id,
			});
		});
	}

	_getModifierLabel (mod) { return mod.label?.trim() || "Homebrew"; }

	/**
	 * The total of the numeric homebrew modifiers for any of the given targets, e.g. `["save:all", "save:dex"]`.
	 * @return {{total: number, breakdown: Array<string>}}
	 */
	_getModifierMeta (targets, {unit = ""} = {}) {
		const mods = this._modifiers.filter(mod => targets.includes(mod.target) && CharSheetHomebrew.getModifierTarget(mod.target)?.kind === CharSheetHomebrew.KIND_NUMBER);
		return {
			total: mods.map(mod => Number(mod.value)).sum(),
			breakdown: mods.map(mod => `${this._getModifierLabel(mod)} ${UiUtil.intToBonus(Number(mod.value))}${unit}`),
		};
	}

	_getModifierValues (target) {
		return this._modifiers.filter(mod => mod.target === target).map(mod => `${mod.value}`.trim());
	}

	// endregion

	/* -------------------------------------------- */

	// region Abilities

	_getAbilities () {
		const out = {};
		Parser.ABIL_ABVS.forEach(ab => {
			const base = Number(this._state.abilityBase?.[ab] ?? CharSheetConsts.ABILITY_SCORE_DEFAULT);
			const race = this._abilityBonuses.race[ab] || 0;
			const asi = this._abilityBonuses.asi[ab] || 0;
			const feat = this._abilityBonuses.feat[ab] || 0;
			const misc = Number(this._state.abilityBonusMisc?.[ab] || 0);

			// Improvements from ASIs and feats cannot raise a score above 20
			const atCreation = base + race;
			let total = Math.min(Math.max(CharSheetConsts.ABILITY_SCORE_MAX, atCreation), atCreation + asi + feat);

			const breakdown = [`Base ${base}`];
			if (race) breakdown.push(`Race ${UiUtil.intToBonus(race)}`);
			if (asi) breakdown.push(`Ability Score Improvements ${UiUtil.intToBonus(asi)}`);
			if (feat) breakdown.push(`Feats ${UiUtil.intToBonus(feat)}`);
			if (atCreation + asi + feat > total) breakdown.push(`(capped at ${CharSheetConsts.ABILITY_SCORE_MAX})`);

			// Items, e.g. "Gauntlets of Ogre Power" (set to 19) or an "Ioun Stone of Fortitude" (+2)
			this._itemMetasActive.forEach(({item}) => {
				const ability = item.ability;
				if (!ability) return;
				if (ability.static?.[ab] != null && ability.static[ab] > total) {
					total = ability.static[ab];
					breakdown.push(`${item.name} (set to ${ability.static[ab]})`);
				}
				if (typeof ability[ab] === "number") {
					total += ability[ab];
					breakdown.push(`${item.name} ${UiUtil.intToBonus(ability[ab])}`);
				}
			});

			const homebrew = this._getModifierMeta([`ability:${ab}`]);
			total += homebrew.total;
			breakdown.push(...homebrew.breakdown);

			if (misc) {
				total += misc;
				breakdown.push(`Misc. ${UiUtil.intToBonus(misc)}`);
			}

			out[ab] = {
				base,
				race,
				asi,
				feat,
				misc,
				total,
				mod: CharSheetCalc.getAbilityMod(total),
				breakdown,
			};
		});
		return out;
	}

	// endregion

	/* -------------------------------------------- */

	// region Saves and skills

	_getItemSavingThrowBonus () {
		return this._itemMetasActive
			.map(({item}) => CharSheetCalc.getBonusNumber(item.bonusSavingThrow))
			.sum();
	}

	_getSaves ({abilityMods, pb}) {
		const itemBonus = this._getItemSavingThrowBonus();
		const out = {};
		Parser.ABIL_ABVS.forEach(ab => {
			const override = this._state.saveOverrides?.[ab];
			const sourcesProf = this._grants[CharSheetConsts.CHOICE_TYPE_SAVE].get(ab) || [];
			const isProf = override != null ? !!override : !!sourcesProf.length;

			const breakdown = [`${Parser.attAbvToFull(ab)} ${UiUtil.intToBonus(abilityMods[ab])}`];
			let total = abilityMods[ab];
			if (isProf) {
				total += pb;
				breakdown.push(`Proficiency ${UiUtil.intToBonus(pb)}${override != null ? " (set manually)" : ` (${sourcesProf.join(", ")})`}`);
			}
			if (itemBonus) {
				total += itemBonus;
				breakdown.push(`Items ${UiUtil.intToBonus(itemBonus)}`);
			}

			if (this._form?.save[ab] > total) {
				total = this._form.save[ab];
				breakdown.splice(0, breakdown.length, `${this._form.name} save ${UiUtil.intToBonus(total)}`);
			}
			const homebrew = this._getModifierMeta(["save:all", `save:${ab}`]);
			total += homebrew.total;
			breakdown.push(...homebrew.breakdown);

			out[ab] = {isProf, isProfAuto: !!sourcesProf.length, isOverride: override != null, total, breakdown};
		});
		return out;
	}

	_getHalfProfMeta ({ab, pb}) {
		if (this._hasFeature("remarkable athlete") && ["str", "dex", "con"].includes(ab)) {
			return {bonus: Math.ceil(pb / 2), label: "Remarkable Athlete"};
		}
		if (this._hasFeature("jack of all trades")) {
			return {bonus: Math.floor(pb / 2), label: "Jack of All Trades"};
		}
		return null;
	}

	_getSkills ({abilityMods, pb}) {
		const out = {};
		CharSheetConsts.SKILLS.forEach(skill => {
			const ab = Parser.skillToAbilityAbv(skill);

			const sourcesProf = this._grants[CharSheetConsts.CHOICE_TYPE_SKILL].get(skill) || [];
			const sourcesExpertise = this._grants[CharSheetConsts.CHOICE_TYPE_EXPERTISE].get(skill) || [];

			const override = this._state.skillOverrides?.[skill];
			const profLevelAuto = sourcesExpertise.length ? CharSheetConsts.PROF_EXPERTISE : sourcesProf.length ? CharSheetConsts.PROF_FULL : CharSheetConsts.PROF_NONE;
			const profLevel = override != null ? override : profLevelAuto;

			const breakdown = [`${Parser.attAbvToFull(ab)} ${UiUtil.intToBonus(abilityMods[ab])}`];
			let total = abilityMods[ab];

			if (profLevel) {
				const bonus = pb * profLevel;
				total += bonus;
				const label = profLevel === CharSheetConsts.PROF_EXPERTISE ? "Expertise" : "Proficiency";
				const sources = override != null ? ["set manually"] : (profLevel === CharSheetConsts.PROF_EXPERTISE ? sourcesExpertise : sourcesProf);
				breakdown.push(`${label} ${UiUtil.intToBonus(bonus)} (${sources.join(", ")})`);
			} else {
				const halfMeta = this._getHalfProfMeta({ab, pb});
				if (halfMeta) {
					total += halfMeta.bonus;
					breakdown.push(`${halfMeta.label} ${UiUtil.intToBonus(halfMeta.bonus)}`);
				}
			}

			if (this._form?.skill[skill] > total) {
				total = this._form.skill[skill];
				breakdown.splice(0, breakdown.length, `${this._form.name} skill ${UiUtil.intToBonus(total)}`);
			}
			const homebrew = this._getModifierMeta(["skill:all", `skill:${skill}`]);
			total += homebrew.total;
			breakdown.push(...homebrew.breakdown);

			out[skill] = {
				ability: ab,
				profLevel,
				profLevelAuto,
				isHalfProf: !profLevel && !!this._getHalfProfMeta({ab, pb}),
				isOverride: override != null,
				total,
				breakdown,
			};
		});
		return out;
	}

	_getDeathSaveRoll () {
		const roll = this._combat.getRoll("save");
		const modifiers = this._getModifierMeta(["save:all"]);
		return {...roll, bonus: modifiers.total, breakdown: [...roll.breakdown, ...modifiers.breakdown]};
	}

	_getPassives ({skills}) {
		const isObservant = this._feats.some(it => it.feat.name.toLowerCase() === "observant");
		const get = skill => {
			const bonusObservant = isObservant && ["perception", "investigation"].includes(skill) ? 5 : 0;
			const breakdown = [`10 + ${skill.toTitleCase()} ${UiUtil.intToBonus(skills[skill].total)}`];
			if (bonusObservant) breakdown.push(`Observant +5`);
			const homebrew = this._getModifierMeta([`passive:${skill}`]);
			breakdown.push(...homebrew.breakdown);
			const adjustment = 5 * skills[skill].roll.advantage;
			if (adjustment) breakdown.push(`${adjustment > 0 ? "Advantage" : "Disadvantage"} ${UiUtil.intToBonus(adjustment)}`);
			return {total: 10 + skills[skill].total + bonusObservant + homebrew.total + adjustment, breakdown};
		};
		return {
			perception: get("perception"),
			investigation: get("investigation"),
			insight: get("insight"),
		};
	}

	// endregion

	/* -------------------------------------------- */

	// region Combat

	_getInitiative ({abilityMods, pb}) {
		let total = abilityMods.dex;
		const breakdown = [`Dexterity ${UiUtil.intToBonus(abilityMods.dex)}`];

		const halfMeta = this._getHalfProfMeta({ab: "dex", pb});
		if (halfMeta) {
			total += halfMeta.bonus;
			breakdown.push(`${halfMeta.label} ${UiUtil.intToBonus(halfMeta.bonus)}`);
		}

		if (this._feats.some(it => it.feat.name.toLowerCase() === "alert")) {
			total += 5;
			breakdown.push("Alert +5");
		}

		const homebrew = this._getModifierMeta(["initiative"]);
		total += homebrew.total;
		breakdown.push(...homebrew.breakdown);

		const misc = Number(this._state.initiativeBonusMisc || 0);
		if (misc) {
			total += misc;
			breakdown.push(`Misc. ${UiUtil.intToBonus(misc)}`);
		}

		return {total, breakdown};
	}

	_getSize () {
		const sizes = this._race?.size || [Parser.SZ_MEDIUM];
		return sizes[0];
	}

	_getArmorMeta () {
		if (this._form) return {armor: null, shield: null};
		const armor = this._itemMetas.find(({state, item}) => state.isEquipped && item && ["LA", "MA", "HA"].includes(CharSheetCalc.getItemTypeAbv(item)));
		const shield = this._itemMetas.find(({state, item}) => state.isEquipped && item && CharSheetCalc.getItemTypeAbv(item) === "S");
		return {armor: armor?.item || null, shield: shield?.item || null};
	}

	_isArmorTooHeavy (armor, abilities) {
		if (!armor?.strength || abilities.str.total >= Number(armor.strength)) return false;
		// PHB dwarves retain their walking speed in heavy armor, including subraces.
		return (this._race?._baseName || this._race?.name) !== "Dwarf"
			|| (this._race?._baseSource || this._race?.source) !== Parser.SRC_PHB;
	}

	_getClassLevel (className) {
		return this._classMetas
			.filter(it => it.cls.name.toLowerCase() === className.toLowerCase())
			.map(it => it.level)
			.sum();
	}

	_getAc ({abilityMods}) {
		const {armor, shield} = this._getArmorMeta();

		const options = [];
		if (armor) {
			const typeAbv = CharSheetCalc.getItemTypeAbv(armor);
			const base = armor.ac || 10;
			const dexCap = typeAbv === "HA"
				? 0
				: typeAbv === "MA"
					? (this._feats.some(it => it.feat.name.toLowerCase() === "medium armor master") ? 3 : 2)
					: Infinity;
			const dex = typeAbv === "HA" ? 0 : Math.min(abilityMods.dex, dexCap);
			options.push({
				total: base + dex,
				breakdown: [`${armor.name} ${base}`, ...(dexCap ? [`Dexterity ${UiUtil.intToBonus(dex)}${dexCap !== Infinity ? ` (max ${dexCap})` : ""}`] : [])],
			});
		} else {
			if (this._form) options.push({total: this._form.ac, breakdown: [`${this._form.name} ${this._form.ac}`]});
			else options.push({total: 10 + abilityMods.dex, breakdown: ["Unarmored 10", `Dexterity ${UiUtil.intToBonus(abilityMods.dex)}`]});
			if (this._combat.mageArmor) options.push({total: 13 + abilityMods.dex, breakdown: ["Mage Armor 13", `Dexterity ${UiUtil.intToBonus(abilityMods.dex)}`]});

			// Class/subclass features which replace the unarmored AC calculation
			if (this._hasFeature("unarmored defense")) {
				if (this._getClassLevel("barbarian")) options.push({total: 10 + abilityMods.dex + abilityMods.con, breakdown: ["Unarmored Defense 10", `Dexterity ${UiUtil.intToBonus(abilityMods.dex)}`, `Constitution ${UiUtil.intToBonus(abilityMods.con)}`]});
				if (this._getClassLevel("monk") && !shield) options.push({total: 10 + abilityMods.dex + abilityMods.wis, breakdown: ["Unarmored Defense 10", `Dexterity ${UiUtil.intToBonus(abilityMods.dex)}`, `Wisdom ${UiUtil.intToBonus(abilityMods.wis)}`]});
			}
			if (this._hasFeature("draconic resilience")) options.push({total: 13 + abilityMods.dex, breakdown: ["Draconic Resilience 13", `Dexterity ${UiUtil.intToBonus(abilityMods.dex)}`]});
		}

		const best = options.sort((a, b) => b.total - a.total)[0];
		let total = best.total;
		const breakdown = [...best.breakdown];
		if (this._combat.mageArmor && armor) breakdown.push("Mage Armor inactive while armored");
		if (this._combat.haste) {
			total += 2;
			breakdown.push("Haste +2");
		}

		if (shield) {
			const shieldAc = shield.ac || 2;
			total += shieldAc;
			breakdown.push(`${shield.name} +${shieldAc}`);
		}

		// Magic bonuses, e.g. "+1 Chain Mail", "Ring of Protection"
		this._itemMetasActive.forEach(({item}) => {
			const bonus = CharSheetCalc.getBonusNumber(item.bonusAc);
			if (!bonus) return;
			total += bonus;
			breakdown.push(`${item.name} ${UiUtil.intToBonus(bonus)}`);
		});

		if (armor && this._optionalFeatures.some(it => it.ent.name.toLowerCase() === "defense")) {
			total += 1;
			breakdown.push("Fighting Style: Defense +1");
		}

		const homebrew = this._getModifierMeta(["ac"]);
		total += homebrew.total;
		breakdown.push(...homebrew.breakdown);

		const misc = Number(this._state.acBonusMisc || 0);
		if (misc) {
			total += misc;
			breakdown.push(`Misc. ${UiUtil.intToBonus(misc)}`);
		}

		return {total, breakdown, armorName: armor?.name || null, shieldName: shield?.name || null};
	}

	_getSpeed ({abilities}) {
		const raceSpeed = this._form?.speed ?? this._race?.speed ?? 30;
		const speeds = typeof raceSpeed === "number" ? {walk: raceSpeed} : {...raceSpeed};
		Object.keys(speeds).forEach(k => {
			if (speeds[k] === true) speeds[k] = speeds.walk;
			if (typeof speeds[k] === "object") speeds[k] = speeds[k]?.number ?? 0;
		});

		let walk = speeds.walk ?? 30;
		const breakdown = [`${this._form?.name || this._race?.name || "Base"} ${walk} ft.`];

		const {armor, shield} = this._getArmorMeta();

		const lvlBarbarian = this._getClassLevel("barbarian");
		if (lvlBarbarian && this._hasFeature("fast movement") && CharSheetCalc.getItemTypeAbv(armor) !== "HA") {
			walk += 10;
			breakdown.push("Fast Movement +10 ft.");
		}

		const lvlMonk = this._getClassLevel("monk");
		if (lvlMonk && this._hasFeature("unarmored movement") && !armor && !shield) {
			const bonus = CharSheetCalc.getUnarmoredMovementBonus(lvlMonk);
			walk += bonus;
			breakdown.push(`Unarmored Movement +${bonus} ft.`);
		}

		if (this._feats.some(it => it.feat.name.toLowerCase() === "mobile")) {
			walk += 10;
			breakdown.push("Mobile +10 ft.");
		}

		// Heavy armor without the required Strength reduces speed by 10 feet (PHB p. 144)
		if (this._isArmorTooHeavy(armor, abilities)) {
			walk -= 10;
			breakdown.push(`${armor.name} (Strength ${armor.strength} required) -10 ft.`);
		}

		const homebrew = this._getModifierMeta(["speed"], {unit: " ft."});
		walk += homebrew.total;
		breakdown.push(...homebrew.breakdown);

		const misc = Number(this._state.speedBonusMisc || 0);
		if (misc) {
			walk += misc;
			breakdown.push(`Misc. ${UiUtil.intToBonus(misc)} ft.`);
		}

		let multiplier = 1;
		if (this._combat.haste) {
			multiplier *= 2;
			breakdown.push("Haste ×2");
		}
		if (this._combat.exhaustion >= 2) {
			multiplier *= this._combat.exhaustion >= 5 ? 0 : 0.5;
			breakdown.push(this._combat.exhaustion >= 5 ? "Exhaustion: speed 0" : "Exhaustion ÷2");
		}
		for (const condition of ["grappled", "restrained", "paralyzed", "petrified", "stunned", "unconscious"]) {
			if (!this._combat.conditions.has(condition)) continue;
			multiplier = 0;
			breakdown.push(`${condition.toTitleCase()}: speed 0`);
		}
		const scale = speed => Math.max(0, Math.floor(speed * multiplier));
		const other = Object.entries(speeds)
			.filter(([k, v]) => k !== "walk" && Parser.SPEED_MODES.includes(k) && v)
			.map(([k, v]) => ({mode: k, speed: scale(v)}));

		return {walk: scale(walk), other, breakdown};
	}

	_getHp ({abilityMods}) {
		if (this._form) {
			const max = this._combat.exhaustion >= 4 ? Math.floor(this._form.hpMax / 2) : this._form.hpMax;
			const current = Math.min(max, this._state.wildShape.hpCurrent);
			return {max, current, temp: this._state.hpTemp || 0, breakdown: [`Wild Shape (${this._form.name}) ${this._form.hpMax}`, ...(max === this._form.hpMax ? [] : ["Exhaustion ÷2"])]};
		}
		const hpMethod = this._state.hpMethod || CharSheetConsts.HP_METHOD_AVERAGE;
		const breakdown = [];
		let total = 0;
		let isFirstLevel = true;

		this._classMetas.forEach(meta => {
			const faces = meta.cls.hd?.faces || 8;
			let subtotal = 0;
			for (let lvl = 1; lvl <= meta.level; ++lvl) {
				let rolled;
				if (isFirstLevel) {
					rolled = faces;
					isFirstLevel = false;
				} else if (hpMethod === CharSheetConsts.HP_METHOD_ROLLED && meta.state.hpRolls?.[lvl] != null) {
					rolled = meta.state.hpRolls[lvl];
				} else {
					rolled = CharSheetCalc.getHpAverage(faces);
				}
				subtotal += Math.max(1, rolled + abilityMods.con);
			}
			total += subtotal;
			breakdown.push(`${meta.cls.name} ${meta.level} (d${faces}, Con ${UiUtil.intToBonus(abilityMods.con)}/level) ${subtotal}`);
		});

		const bonusPerLevel = [];
		if (this._hasFeature("dwarven toughness")) bonusPerLevel.push({name: "Dwarven Toughness", amount: this._totalLevel});
		if (this._feats.some(it => it.feat.name.toLowerCase() === "tough")) bonusPerLevel.push({name: "Tough", amount: 2 * this._totalLevel});
		if (this._hasFeature("draconic resilience")) bonusPerLevel.push({name: "Draconic Resilience", amount: this._getClassLevel("sorcerer")});
		bonusPerLevel.forEach(({name, amount}) => {
			if (!amount) return;
			total += amount;
			breakdown.push(`${name} +${amount}`);
		});

		const homebrewPerLevel = this._getModifierMeta(["hpPerLevel"]);
		if (homebrewPerLevel.total) {
			total += homebrewPerLevel.total * this._totalLevel;
			breakdown.push(...homebrewPerLevel.breakdown.map(it => `${it} per level`));
		}
		const homebrew = this._getModifierMeta(["hpMax"]);
		total += homebrew.total;
		breakdown.push(...homebrew.breakdown);

		const misc = Number(this._state.hpMaxBonus || 0);
		if (misc) {
			total += misc;
			breakdown.push(`Misc. ${UiUtil.intToBonus(misc)}`);
		}

		let max = this._state.hpMaxOverride != null ? this._state.hpMaxOverride : Math.max(total, this._classMetas.length ? 1 : 0);
		if (this._state.hpMaxOverride != null) breakdown.push(`(set manually to ${this._state.hpMaxOverride})`);
		if (this._combat.exhaustion >= 4) {
			max = Math.floor(max / 2);
			breakdown.push("Exhaustion ÷2");
		}

		const current = this._state.hpCurrent != null ? Math.min(this._state.hpCurrent, max) : max;

		return {max, current, temp: Number(this._state.hpTemp || 0), breakdown};
	}

	_getHitDice () {
		const byFaces = {};
		this._classMetas.forEach(meta => {
			const faces = meta.cls.hd?.faces || 8;
			byFaces[faces] = (byFaces[faces] || 0) + meta.level;
		});
		return Object.entries(byFaces)
			.map(([faces, total]) => {
				faces = Number(faces);
				const spent = Math.min(total, Number(this._state.hitDiceSpent?.[faces] || 0));
				return {faces, total, spent, remaining: total - spent};
			})
			.sort((a, b) => b.faces - a.faces);
	}

	_getSenses () {
		const out = [];
		if (this._race?.darkvision) out.push(`Darkvision ${this._race.darkvision} ft.`);
		if (this._race?.blindsight) out.push(`Blindsight ${this._race.blindsight} ft.`);
		out.push(...this._getModifierValues("sense"));
		return out;
	}

	_getDefenses () {
		const getNames = arr => (arr || [])
			.map(it => typeof it === "string" ? it : null)
			.filter(Boolean);
		const getWithHomebrew = (arr, target) => [...getNames(arr), ...this._getModifierValues(target)].unique();
		return {
			resist: [...getWithHomebrew(this._race?.resist, "resist"), ...(this._combat.rage ? ["bludgeoning", "piercing", "slashing"] : [])].unique(),
			immune: getWithHomebrew(this._race?.immune, "immune"),
			vulnerable: getWithHomebrew(this._race?.vulnerable, "vulnerable"),
			conditionImmune: getWithHomebrew(this._race?.conditionImmune, "conditionImmune"),
		};
	}

	// endregion

	/* -------------------------------------------- */

	// region Proficiency lists

	_getProficiencyLists () {
		const getList = type => [...this._grants[type].entries()]
			.map(([value, sources]) => ({value, name: CharSheetChoiceUtil.getDisplayValue(type, value), sources}))
			.sort((a, b) => SortUtil.ascSortLower(a.name, b.name));

		return {
			armor: getList(CharSheetConsts.CHOICE_TYPE_ARMOR),
			weapons: getList(CharSheetConsts.CHOICE_TYPE_WEAPON),
			tools: getList(CharSheetConsts.CHOICE_TYPE_TOOL),
			languages: getList(CharSheetConsts.CHOICE_TYPE_LANGUAGE),
		};
	}

	_isWeaponProficient (item) {
		const profs = this._grants[CharSheetConsts.CHOICE_TYPE_WEAPON];
		if (item.weaponCategory && profs.has(item.weaponCategory.toLowerCase())) return true;

		const uids = [
			`${item.name}|${item.source}`.toLowerCase(),
			// Homebrew proficiencies are typed in by name, e.g. "longsword"
			item.name.toLowerCase(),
			item.baseItem ? item.baseItem.split("|")[0].toLowerCase() : null,
			item.baseItem ? (item.baseItem.includes("|") ? item.baseItem : `${item.baseItem}|${Parser.SRC_PHB}`).toLowerCase() : null,
		].filter(Boolean);
		return uids.some(uid => profs.has(uid));
	}

	isArmorProficient (item) {
		const typeAbv = CharSheetCalc.getItemTypeAbv(item);
		const profs = this._grants[CharSheetConsts.CHOICE_TYPE_ARMOR];
		switch (typeAbv) {
			case "LA": return profs.has("light");
			case "MA": return profs.has("medium");
			case "HA": return profs.has("heavy");
			case "S": return profs.has("shield");
			default: return true;
		}
	}

	// endregion

	/* -------------------------------------------- */

	// region Spellcasting

	_getSpellcasting ({abilityMods, pb}) {
		const itemSpellAttack = this._itemMetasActive.map(({item}) => CharSheetCalc.getBonusNumber(item.bonusSpellAttack)).sum()
			+ this._getModifierMeta(["spellAttack"]).total;
		const itemSpellDc = this._itemMetasActive.map(({item}) => CharSheetCalc.getBonusNumber(item.bonusSpellSaveDc)).sum()
			+ this._getModifierMeta(["spellDc"]).total;

		const casters = [];
		this._classMetas.forEach(meta => {
			const {cls, subclass, level} = meta;

			// Classes (e.g. wizard) or subclasses (e.g. eldritch knight) may grant spellcasting
			const src = cls.spellcastingAbility ? cls : meta.isSubclassActive && subclass.spellcastingAbility ? subclass : null;
			if (!src) return;

			const ability = src.spellcastingAbility;
			const casterProgression = src.casterProgression;
			const maxSpellLevel = this._getCasterMaxSpellLevel({cls, src, level, casterProgression});
			// A future spellcasting class must not switch another caster to the multiclass slot table.
			if (casterProgression && !maxSpellLevel && !src.cantripProgression?.[level - 1]) return;
			const mod = abilityMods[ability];

			casters.push({
				classId: meta.id,
				className: cls.name,
				classSource: cls.source,
				castingSubclass: src === subclass ? {name: subclass.shortName || subclass.name, source: subclass.source} : null,
				name: src === subclass ? `${cls.name} (${subclass.shortName || subclass.name})` : cls.name,
				level,
				ability,
				casterProgression,
				saveDc: 8 + pb + mod + itemSpellDc,
				attackBonus: pb + mod + itemSpellAttack,
				cantripsKnown: src.cantripProgression?.[level - 1] ?? null,
				spellsKnown: src.spellsKnownProgression?.[level - 1] ?? src.spellsKnownProgressionFixed?.slice(0, level).sum() ?? null,
				preparedCount: CharSheetCalc.getPreparedSpellCount({formula: src.preparedSpells, level, abilityMods}),
				isPact: casterProgression === CharSheetConsts.CASTER_PROGRESSION_PACT,
				// Each class learns spells as if single-classed (PHB p. 164), so use the class' own highest spell level
				maxSpellLevel: Math.max(maxSpellLevel, ...this._getMysticArcanumLevels({classId: meta.id})),
				src,
			});
		});

		// region Spell slots
		const casterSlots = casters.filter(it => !it.isPact && it.casterProgression);
		let slots = [0, 0, 0, 0, 0, 0, 0, 0, 0];
		if (casterSlots.length === 1) {
			// A single spellcasting class uses its own table
			const caster = casterSlots[0];
			slots = CharSheetCalc.getClassTableSpellSlots({clsOrSc: caster.src, level: caster.level})
				|| CharSheetCalc.getSpellSlotsForCasterLevel(CharSheetCalc.getCasterLevelContribution(caster));
		} else if (casterSlots.length > 1) {
			const casterLevel = casterSlots.map(it => CharSheetCalc.getCasterLevelContribution(it)).sum();
			slots = CharSheetCalc.getSpellSlotsForCasterLevel(casterLevel);
		}

		const pactCasters = casters.filter(it => it.isPact);
		const pact = pactCasters.length
			? (() => {
				const caster = pactCasters[0];
				const cls = this._classMetas.find(it => it.id === caster.classId).cls;
				return CharSheetCalc.getPactSlots({cls, level: caster.level});
			})()
			: null;
		// endregion

		// Spellcasting granted by race/feats, e.g. a tiefling's Charisma for "Hellish Rebuke"
		const otherAbilities = this._spellcastingAbilitiesGranted
			.filter(it => !casters.some(c => c.ability === it.ability))
			.map(it => ({...it, saveDc: 8 + pb + abilityMods[it.ability] + itemSpellDc, attackBonus: pb + abilityMods[it.ability] + itemSpellAttack}))
			.filter((it, i, arr) => arr.findIndex(other => other.ability === it.ability) === i);

		const mysticArcanum = pactCasters.length ? this._getMysticArcanumLevels({classId: pactCasters[0].classId}) : [];

		const maxSpellLevel = Math.max(
			slots.findLastIndex(it => it > 0) + 1,
			pact?.level || 0,
			...mysticArcanum,
		);

		return {
			casters: casters.map(({src, ...rest}) => rest),
			otherAbilities,
			slots,
			pact,
			mysticArcanum,
			maxSpellLevel,
		};
	}

	/** A warlock's "Mystic Arcanum": one spell each of 6th-9th level, cast once per long rest without a slot. */
	_getMysticArcanumLevels ({classId}) {
		return this._features
			.filter(it => it.classId === classId)
			.map(it => /^mystic arcanum \((\d)(?:st|nd|rd|th) level\)$/i.exec(it.name)?.[1])
			.filter(Boolean)
			.map(Number);
	}

	_getCasterMaxSpellLevel ({cls, src, level, casterProgression}) {
		if (casterProgression === CharSheetConsts.CASTER_PROGRESSION_PACT) return CharSheetCalc.getPactSlots({cls, level})?.level || 0;
		const slots = CharSheetCalc.getClassTableSpellSlots({clsOrSc: src, level})
			|| CharSheetCalc.getSpellSlotsForCasterLevel(CharSheetCalc.getCasterLevelContribution({casterProgression, level}));
		return slots.findLastIndex(it => it > 0) + 1;
	}

	/**
	 * The spellcasting class a spell on the sheet belongs to.
	 * Spells added without a class (or from before classes were tracked) belong to the only spellcasting class, if
	 * there is exactly one.
	 */
	_getSpellCaster ({spellState, casters}) {
		if (spellState.classId) {
			const caster = casters.find(it => it.classId === spellState.classId);
			if (caster) return caster;
		}
		return casters.length === 1 ? casters[0] : null;
	}

	/** Per-class counts of the spells on the sheet, to compare against cantrips/spells known and prepared. */
	/** A homebrew spell typed in by the player. */
	_getCustomSpell ({spellState, spellcasting}) {
		const level = Math.max(0, Math.min(9, Math.round(Number(spellState.level) || 0)));
		const caster = this._getSpellCaster({spellState, casters: spellcasting.casters});
		const isAlwaysPrepared = level === 0 || (caster != null && caster.preparedCount == null);
		return {
			id: spellState.id,
			name: spellState.name || "Custom spell",
			source: "",
			level,
			classId: caster?.classId ?? null,
			className: caster?.name ?? null,
			isCustom: true,
			notes: spellState.notes || "",
			isGranted: false,
			isAlwaysPrepared,
			isPrepared: isAlwaysPrepared || !!spellState.isPrepared,
			isRitual: !!spellState.isRitual,
			isConcentration: !!spellState.isConcentration,
		};
	}

	_getSpellcastingWithCounts ({spellcasting, spells}) {
		return {
			...spellcasting,
			casters: spellcasting.casters.map(caster => {
				const own = spells.filter(it => !it.isGranted && it.classId === caster.classId);
				return {
					...caster,
					cntCantrips: own.filter(it => it.level === 0).length,
					cntLeveled: own.filter(it => it.level > 0).length,
					cntPrepared: own.filter(it => it.level > 0 && it.isPrepared).length,
				};
			}),
		};
	}

	_getGrantedSpellResourceId (granted) { return `spell:${granted.uid}:${granted.sourceLabel}`; }

	_getSpells ({spellcasting}) {
		const out = [];

		// Granted spells first, e.g. a cleric's domain spells, or a tiefling's racial spells
		this._spellsGranted.forEach(granted => {
			const spell = this._data.getSpell(granted.uid);
			if (!spell) return;
			// Grants from different sources can have separate costs and recharge schedules.
			const id = `granted:${granted.uid}:${granted.sourceLabel}`;
			if (out.some(it => it.id === id)) return;
			out.push({
				id,
				resourceId: this._getGrantedSpellResourceId(granted),
				recharge: granted.recharge,
				castAtLevel: granted.castAtLevel,
				name: spell.name,
				source: spell.source,
				level: spell.level,
				classId: granted.classId,
				className: null,
				ability: granted.ability || null,
				isGranted: true,
				isAlwaysPrepared: true,
				isPrepared: true,
				grantLabel: [granted.sourceLabel, granted.recharge, granted.castAtLevel ? `cast at ${Parser.getOrdinalForm(granted.castAtLevel)} level` : null].filter(Boolean).join("; "),
				isRitual: !!spell.meta?.ritual,
				isConcentration: !!spell.duration?.some(it => it.concentration),
			});
		});

		(this._state.spells || []).forEach(spellState => {
			if (spellState.isCustom) return out.push(this._getCustomSpell({spellState, spellcasting}));

			const spell = this._data.getSpell(spellState);
			if (!spell) return;
			const caster = this._getSpellCaster({spellState, casters: spellcasting.casters});
			// Spells of classes which know (rather than prepare) their spells are always ready to cast
			const isAlwaysPrepared = spell.level === 0 || (caster != null && caster.preparedCount == null);
			out.push({
				id: spellState.id,
				name: spell.name,
				source: spell.source,
				level: spell.level,
				classId: caster?.classId ?? null,
				className: caster?.name ?? null,
				isGranted: false,
				isAlwaysPrepared,
				isPrepared: isAlwaysPrepared || !!spellState.isPrepared,
				isRitual: !!spell.meta?.ritual,
				isConcentration: !!spell.duration?.some(it => it.concentration),
			});
		});

		return out.sort((a, b) => SortUtil.ascSort(a.level, b.level) || SortUtil.ascSortLower(a.name, b.name));
	}

	// endregion

	/* -------------------------------------------- */

	// region Attacks

	_getAttacks ({abilityMods, pb, spellcasting, spells}) {
		const out = [];

		const lvlMonk = this._getClassLevel("monk");
		const {armor, shield} = this._getArmorMeta();
		const isMartialArts = lvlMonk && this._hasFeature("martial arts") && !armor && !shield;
		const isArchery = this._optionalFeatures.some(it => it.ent.name.toLowerCase() === "archery");
		const isDueling = this._optionalFeatures.some(it => it.ent.name.toLowerCase() === "dueling");
		const homebrewAttack = this._getModifierMeta(["attack"]);
		const homebrewDamage = this._getModifierMeta(["damage"]);

		this._itemMetas
			.filter(({state, item}) => state.isEquipped && item && (item.weapon || ["M", "R"].includes(CharSheetCalc.getItemTypeAbv(item))))
			.forEach(({state, item}) => {
				const typeAbv = CharSheetCalc.getItemTypeAbv(item);
				const props = CharSheetCalc.getItemPropertyAbvs(item);
				const isRanged = typeAbv === "R";
				const isFinesse = props.includes("F");

				// Monk weapons: shortswords, and simple melee weapons without the two-handed or heavy property
				const isMonkWeapon = isMartialArts && !isRanged && (
					/shortsword/i.test(item.baseItem || item.name)
					|| (item.weaponCategory === "simple" && !props.includes("2H") && !props.includes("H"))
				);

				let ab = isRanged ? "dex" : "str";
				if (isFinesse || isMonkWeapon) ab = abilityMods.dex > abilityMods.str ? "dex" : "str";

				const isProf = this._isWeaponProficient(item);
				const bonusMagicAttack = CharSheetCalc.getBonusNumber(item.bonusWeapon) + CharSheetCalc.getBonusNumber(item.bonusWeaponAttack);
				const bonusMagicDamage = CharSheetCalc.getBonusNumber(item.bonusWeapon) + CharSheetCalc.getBonusNumber(item.bonusWeaponDamage);

				const bonusStyleAttack = isArchery && isRanged ? 2 : 0;
				const bonusStyleDamage = isDueling && !isRanged && !props.includes("2H") ? 2 : 0;

				const attackBonus = abilityMods[ab] + (isProf ? pb : 0) + bonusMagicAttack + bonusStyleAttack + homebrewAttack.total;
				const rageBonus = !isRanged && ab === "str" ? this._combat.rageDamage : 0;
				const damageBonus = abilityMods[ab] + bonusMagicDamage + bonusStyleDamage + homebrewDamage.total + rageBonus;

				let dmgDice = item.dmg1 || "1";
				if (isMonkWeapon) {
					const martialArtsDie = CharSheetCalc.getMartialArtsDie(lvlMonk);
					if (this._getDieAverage(martialArtsDie) > this._getDieAverage(dmgDice)) dmgDice = martialArtsDie;
				}

				const attackBreakdown = [
					`${Parser.attAbvToFull(ab)} ${UiUtil.intToBonus(abilityMods[ab])}`,
					isProf ? `Proficiency ${UiUtil.intToBonus(pb)}` : "Not proficient",
					bonusMagicAttack ? `Magic ${UiUtil.intToBonus(bonusMagicAttack)}` : null,
					bonusStyleAttack ? `Archery ${UiUtil.intToBonus(bonusStyleAttack)}` : null,
					...homebrewAttack.breakdown,
				].filter(Boolean);

				out.push({
					name: item.name,
					source: item.source,
					isItem: true,
					itemId: state.id,
					damageBreakdown: [...homebrewDamage.breakdown, rageBonus ? `Rage +${rageBonus}` : null],
					attackBonus,
					attackBreakdown,
					damage: this._getDamageString(dmgDice, damageBonus),
					damageAlt: props.includes("V") && item.dmg2 ? this._getDamageString(item.dmg2, damageBonus - bonusStyleDamage) : null,
					damageType: item.dmgType ? Parser.dmgTypeToFull(item.dmgType) : null,
					range: item.range || null,
				});
			});

		// Unarmed strike; everyone is proficient with it
		{
			const ab = isMartialArts && abilityMods.dex > abilityMods.str ? "dex" : "str";
			const dice = isMartialArts ? CharSheetCalc.getMartialArtsDie(lvlMonk) : "1";
			const rageBonus = ab === "str" ? this._combat.rageDamage : 0;
			out.push({
				name: "Unarmed Strike",
				damageBreakdown: [...homebrewDamage.breakdown, rageBonus ? `Rage +${rageBonus}` : null],
				isItem: false,
				attackBonus: abilityMods[ab] + pb + homebrewAttack.total,
				attackBreakdown: [`${Parser.attAbvToFull(ab)} ${UiUtil.intToBonus(abilityMods[ab])}`, `Proficiency ${UiUtil.intToBonus(pb)}`, ...homebrewAttack.breakdown],
				damage: this._getDamageString(dice, abilityMods[ab] + homebrewDamage.total + rageBonus),
				damageType: "bludgeoning",
			});
		}

		// Damaging cantrips, scaled by character level
		// Use the class the cantrip was learned by, or the ability a race/feat grants it with
		const getCastingMeta = ({classId, ability}) => (classId && spellcasting.casters.find(it => it.classId === classId))
			|| (ability && (spellcasting.casters.find(it => it.ability === ability) || spellcasting.otherAbilities.find(it => it.ability === ability)))
			|| spellcasting.casters[0]
			|| spellcasting.otherAbilities[0];
		spells
			.filter(it => it.level === 0)
			.forEach(({id, name, source, classId, ability}) => {
				const castingMeta = getCastingMeta({classId, ability});
				const spellAttack = castingMeta?.attackBonus ?? null;
				const spellDc = castingMeta?.saveDc ?? null;
				const spell = this._data.getSpell({name, source});
				if (!spell) return;
				const scaled = CharSheetCalc.getScaledCantripDice({spell, characterLevel: this._totalLevel});
				if (!scaled) return;
				const isAttack = !!spell.spellAttack?.length;
				const save = spell.savingThrow?.[0];
				if (!isAttack && !save) return;
				out.push({
					name: spell.name,
					source: spell.source,
					isSpell: true,
					spellId: id,
					attackBonus: isAttack ? spellAttack : null,
					saveText: !isAttack && save ? `DC ${spellDc ?? "\u2014"} ${save.slice(0, 3).toUpperCase()}` : null,
					damage: scaled.dice,
					damageType: (spell.damageInflict || []).join("/") || scaled.label || null,
				});
			});

		out.push(...this._getCustomAttacks({abilityMods, pb, spellcasting, homebrewAttack, homebrewDamage}));

		return out;
	}

	/** Homebrew attacks typed in by the player, e.g. a natural weapon or a signature move. */
	_getCustomAttacks ({abilityMods, pb, spellcasting, homebrewAttack, homebrewDamage}) {
		return (this._state.customAttacks || [])
			.filter(Boolean)
			.map(atk => {
				let ab = atk.ability;
				if (ab === CharSheetHomebrew.ATTACK_ABILITY_FINESSE) ab = abilityMods.dex > abilityMods.str ? "dex" : "str";
				const isSpell = ab === CharSheetHomebrew.ATTACK_ABILITY_SPELL;
				if (isSpell) ab = spellcasting.casters[0]?.ability || spellcasting.otherAbilities[0]?.ability || null;
				const abMod = Parser.ABIL_ABVS.includes(ab) ? abilityMods[ab] : 0;

				const bonusMisc = Number(atk.attackBonus) || 0;
				// Spell attacks get spell attack bonuses (from items and homebrew) rather than weapon ones
				const bonusOther = isSpell
					? (spellcasting.casters[0]?.attackBonus ?? spellcasting.otherAbilities[0]?.attackBonus ?? (pb + abMod)) - pb - abMod
					: homebrewAttack.total;

				const attackBreakdown = [
					Parser.ABIL_ABVS.includes(ab) ? `${Parser.attAbvToFull(ab)} ${UiUtil.intToBonus(abMod)}` : null,
					atk.isProficient ? `Proficiency ${UiUtil.intToBonus(pb)}` : null,
					bonusMisc ? `Bonus ${UiUtil.intToBonus(bonusMisc)}` : null,
					...(isSpell ? (bonusOther ? [`Other ${UiUtil.intToBonus(bonusOther)}`] : []) : homebrewAttack.breakdown),
				].filter(Boolean);

				const damageBonus = (atk.isAddAbilityToDamage ? abMod : 0) + (isSpell ? 0 : homebrewDamage.total);
				const dice = `${atk.damage || ""}`.trim();

				return {
					name: atk.name || "Custom attack",
					customId: atk.id,
					isCustom: true,
					attackBonus: abMod + (atk.isProficient ? pb : 0) + bonusMisc + bonusOther,
					attackBreakdown,
					damageBreakdown: isSpell ? [] : homebrewDamage.breakdown,
					damage: dice ? this._getDamageString(dice, damageBonus) : (damageBonus ? `${damageBonus}` : null),
					damageType: atk.damageType || null,
					range: atk.range || null,
					notes: atk.notes || "",
				};
			});
	}

	_getDieAverage (dice) {
		const m = /^(\d+)d(\d+)$/.exec(`${dice}`.trim());
		if (!m) return Number(dice) || 0;
		return Number(m[1]) * (Number(m[2]) + 1) / 2;
	}

	_getDamageString (dice, bonus) {
		if (!bonus) return `${dice}`;
		if (`${dice}` === "1") return `${Math.max(1, 1 + bonus)}`;
		return `${dice}${UiUtil.intToBonus(bonus)}`;
	}

	// endregion

	/* -------------------------------------------- */

	// region Resources

	_getResources ({abilityMods, pb}) {
		const out = [];
		const raceSource = this._race?.source || null;
		const featNames = new Set(this._feats.map(it => it.feat.name.toLowerCase()));
		const hasFeature = name => this._hasFeature(name);
		const getValue = CharSheetResources.getValue.bind(CharSheetResources);

		CharSheetResources.DEFINITIONS.forEach(def => {
			let metas;
			if (def.featName) {
				if (!featNames.has(def.featName.toLowerCase())) return;
				const feat = this._feats.find(it => it.feat.name.toLowerCase() === def.featName.toLowerCase()).feat;
				metas = [{classMeta: null, tag: `{@feat ${feat.name}|${feat.source}}`, sourceLabel: "Feat"}];
			} else {
				const features = this._features.filter(f => !f.customId && f.name.toLowerCase() === def.feature.toLowerCase());
				if (!features.length) return;
				if (def.className) {
					metas = features
						.map(f => ({f, classMeta: this._classMetas.find(m => m.id === f.classId)}))
						.filter(({classMeta}) => classMeta?.cls.name.toLowerCase() === def.className.toLowerCase())
						.filter(({classMeta}, i, arr) => arr.findIndex(it => it.classMeta === classMeta) === i)
						.map(({f, classMeta}) => ({classMeta, tag: f.tag, entry: f.entry, sourceLabel: `${classMeta.cls.name} ${classMeta.level}`}));
				} else {
					const f = features[0];
					metas = [{classMeta: null, tag: f.tag, entry: f.entry, sourceLabel: f.sourceLabel}];
				}
			}

			metas.forEach(({classMeta, tag, entry, sourceLabel}) => {
				const ctx = {classLevel: classMeta?.level ?? this._totalLevel, totalLevel: this._totalLevel, abilityMods, pb, hasFeature, raceSource};
				const max = def.tableCol
					? CharSheetResources.getClassTableNumber({cls: classMeta?.cls, level: ctx.classLevel, colLabel: def.tableCol})
					: getValue(def.uses, ctx);
				if (!max) return;
				out.push(this._getResourceMeta({
					id: classMeta ? `class:${classMeta.id}:${def.id}` : def.id,
					name: def.name,
					max,
					recharge: getValue(def.recharge, ctx),
					die: getValue(def.die, ctx) || null,
					isPool: !!def.isPool,
					tag,
					entry,
					sourceLabel,
				}));
			});
		});

		// Spells which can be cast a number of times per day, e.g. a tiefling's Hellish Rebuke
		this._spellsGranted.forEach(granted => {
			const meta = CharSheetResources.getSpellRechargeMeta(granted.recharge);
			if (!meta) return;
			const spell = this._data.getSpell(granted.uid);
			if (!spell) return;
			const id = this._getGrantedSpellResourceId(granted);
			if (out.some(it => it.id === id)) return;
			out.push(this._getResourceMeta({id, name: spell.name, max: meta.uses, recharge: meta.recharge, tag: `{@spell ${spell.name}|${spell.source}}`, sourceLabel: granted.sourceLabel}));
		});

		(this._state.customFeatures || []).forEach(feature => {
			const max = Math.round(Number(feature?.uses));
			if (!(max > 0)) return;
			out.push(this._getResourceMeta({
				id: `custom:${feature.id}`,
				customId: feature.id,
				name: feature.name || "Custom feature",
				max,
				recharge: feature.recharge || CharSheetResources.RECHARGE_LONG,
				entry: CharSheetHomebrew.getFeatureEntry(feature),
				sourceLabel: "Homebrew",
			}));
		});

		return out;
	}

	_getResourceMeta ({id, max, ...rest}) {
		const spent = max === Infinity ? 0 : Math.max(0, Math.min(max, Math.round(Number(this._state.resourcesSpent?.[id] || 0))));
		return {id, max, spent, remaining: max - spent, ...rest};
	}

	// endregion

	/* -------------------------------------------- */

	// region Inventory

	_getInventory ({abilities}) {
		const weightTotal = this._itemMetas
			.map(({state, item}) => (Number(item?.weight) || 0) * (state.quantity ?? 1))
			.sum();
		const coinWeight = Parser.COIN_ABVS.map(it => Number(this._state.currency?.[it] || 0)).sum() / 50;

		const sizeMult = this._getSize() === Parser.SZ_TINY ? 0.5 : [Parser.SZ_LARGE, Parser.SZ_HUGE, Parser.SZ_GARGANTUAN].includes(this._getSize()) ? 2 : 1;
		const capacity = abilities.str.total * 15 * sizeMult;

		const {armor} = this._getArmorMeta();
		const armorStrReq = Number(armor?.strength || 0);

		const attunedCount = this._itemMetas.filter(({state, item}) => item?.reqAttune && state.isAttuned).length;

		const nonProfArmor = this._form ? [] : this._itemMetas
			.filter(({state, item}) => state.isEquipped && item && ["LA", "MA", "HA", "S"].includes(CharSheetCalc.getItemTypeAbv(item)) && !this.isArmorProficient(item))
			.map(({item}) => item.name);

		return {
			weightItems: Math.round(weightTotal * 100) / 100,
			weightCoins: Math.round(coinWeight * 100) / 100,
			weightTotal: Math.round((weightTotal + coinWeight) * 100) / 100,
			capacity,
			isOverCapacity: weightTotal + coinWeight > capacity,
			attunedCount,
			isOverAttuned: attunedCount > CharSheetConsts.ATTUNEMENT_MAX,
			isArmorTooHeavy: this._isArmorTooHeavy(armor, abilities),
			armorStrengthRequirement: armorStrReq || null,
			nonProficientArmor: nonProfArmor,
			currencyTotalGp: Math.round(CurrencyUtil.getAsCopper(this._state.currency || {})) / 100,
		};
	}

	// endregion

	/* -------------------------------------------- */

	_getClassSummary () {
		if (!this._classMetas.length) return "";
		return this._classMetas
			.map(({cls, subclass, level}) => `${cls.name}${subclass ? ` (${subclass.shortName || subclass.name})` : ""} ${level}`)
			.join(" / ");
	}

	_getPendingChoices () {
		return this._slots
			.filter(slot => {
				switch (slot.type) {
					case CharSheetConsts.CHOICE_TYPE_SUBCLASS: return true;
					case CharSheetConsts.CHOICE_TYPE_ASI: {
						const mode = this._choices[`${slot.key}|mode`]?.[0] || CharSheetConsts.ASI_MODE_ASI;
						if (mode === CharSheetConsts.ASI_MODE_FEAT) return !this._choices[`${slot.key}|feat`]?.[0];
						return (this._choices[`${slot.key}|abilities`] || []).filter(Boolean).length < 2;
					}
					default: return this._getPicks(slot).length < slot.count;
				}
			})
			.map(slot => slot.key);
	}
}
