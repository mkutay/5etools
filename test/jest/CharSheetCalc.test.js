import "../../js/parser.js";
import "../../js/utils.js";
import "../../js/render.js";
import "../../js/utils-config.js";
import "../../js/utils-ui.js";
import {CharSheetCalc} from "../../js/charsheet/charsheet-calc.js";
import {CharSheetChoiceUtil} from "../../js/charsheet/charsheet-choices.js";
import {CharSheetConsts} from "../../js/charsheet/charsheet-consts.js";
import {CharSheetUi} from "../../js/charsheet/charsheet-ui.js";
import {CharSheetUiSpells} from "../../js/charsheet/charsheet-ui-spells.js";

/* -------------------------------------------- */

// A minimal stand-in for `CharSheetData`, with just enough content for the tests

const RACE_ELF_HIGH = {
	name: "Elf (High)",
	source: "PHB",
	size: ["M"],
	speed: 30,
	darkvision: 60,
	ability: [{dex: 2, int: 1}],
	skillProficiencies: [{perception: true}],
	languageProficiencies: [{common: true, elvish: true, anyStandard: 1}],
	weaponProficiencies: [{"longsword|phb": true, "shortbow|phb": true}],
	entries: [
		{type: "entries", name: "Age", entries: ["..."]},
		{type: "entries", name: "Keen Senses", entries: ["..."]},
	],
};

const RACE_HALF_ELF = {
	name: "Half-Elf",
	source: "PHB",
	size: ["M"],
	speed: 30,
	ability: [{cha: 2, choose: {from: ["str", "dex", "con", "int", "wis"], count: 2}}],
	skillProficiencies: [{any: 2}],
	entries: [],
};

const getFeature = (name, level, className = "Fighter") => ({name, level, className, classSource: "PHB", source: "PHB"});

const CLS_FIGHTER = {
	name: "Fighter",
	source: "PHB",
	hd: {number: 1, faces: 10},
	proficiency: ["str", "con"],
	startingProficiencies: {
		armor: ["light", "medium", "heavy", "{@item shield|phb|shields}"],
		weapons: ["simple", "martial"],
		skills: [{choose: {from: ["acrobatics", "animal handling", "athletics", "history", "insight", "intimidation", "perception", "survival"], count: 2}}],
	},
	classFeatures: [
		[getFeature("Fighting Style", 1), getFeature("Second Wind", 1)],
		[getFeature("Action Surge", 2)],
		[{...getFeature("Martial Archetype", 3), gainSubclassFeature: true}],
		[getFeature("Ability Score Improvement", 4), {...getFeature("Martial Versatility", 4), source: "TCE", isClassFeatureVariant: true}],
	],
	subclassTitle: "Martial Archetype",
	subclasses: [],
};

const CLS_WIZARD = {
	name: "Wizard",
	source: "PHB",
	hd: {number: 1, faces: 6},
	proficiency: ["int", "wis"],
	spellcastingAbility: "int",
	casterProgression: "full",
	preparedSpells: "<$level$> + <$int_mod$>",
	cantripProgression: [3, 3, 3, 4],
	startingProficiencies: {weapons: ["daggers"]},
	multiclassing: {requirements: {int: 13}},
	classFeatures: [[getFeature("Spellcasting", 1, "Wizard")]],
	classTableGroups: [
		{
			colLabels: ["{@filter 1st|spells|level=1|class=Wizard}"],
			rowsSpellProgression: [[2], [3], [4, 2], [4, 3]],
		},
	],
	subclasses: [],
};

const CLS_SORCERER = {
	name: "Sorcerer",
	source: "PHB",
	hd: {number: 1, faces: 6},
	proficiency: ["con", "cha"],
	spellcastingAbility: "cha",
	casterProgression: "full",
	cantripProgression: [4, 4, 4],
	spellsKnownProgression: [2, 3, 4],
	classFeatures: [[getFeature("Spellcasting", 1, "Sorcerer")]],
	classTableGroups: [
		{
			colLabels: ["{@filter 1st|spells|level=1|class=Sorcerer}"],
			rowsSpellProgression: [[2], [3], [4, 2]],
		},
	],
	subclasses: [],
};

const CLS_WARLOCK = {
	name: "Warlock",
	source: "PHB",
	hd: {number: 1, faces: 8},
	proficiency: ["wis", "cha"],
	spellcastingAbility: "cha",
	casterProgression: "pact",
	cantripProgression: [...new Array(20)].map(() => 2),
	spellsKnownProgression: [...new Array(20)].map((_, i) => Math.min(15, i + 2)),
	classFeatures: [...new Array(20)].map((_, i) => {
		const level = i + 1;
		const arcanumLevel = {11: 6, 13: 7, 15: 8, 17: 9}[level];
		return arcanumLevel ? [getFeature(`Mystic Arcanum (${Parser.getOrdinalForm(arcanumLevel)} level)`, level, "Warlock")] : [];
	}),
	classTableGroups: [
		{
			colLabels: ["Spell Slots", "Slot Level"],
			rows: [...new Array(20)].map((_, i) => [i < 1 ? 1 : i < 10 ? 2 : i < 16 ? 3 : 4, `{@filter ${Parser.getOrdinalForm(Math.min(5, Math.ceil((i + 1) / 2)))}|spells|level=1}`]),
		},
	],
	subclasses: [],
};

const SPELLS = [
	{name: "Fire Bolt", source: "PHB", level: 0, spellAttack: ["R"], damageInflict: ["fire"], scalingLevelDice: {label: "fire damage", scaling: {1: "1d10", 5: "2d10", 11: "3d10", 17: "4d10"}}},
	{name: "Mage Hand", source: "PHB", level: 0},
	{name: "Magic Missile", source: "PHB", level: 1},
	{name: "Shield", source: "PHB", level: 1},
	{name: "Bless", source: "PHB", level: 1, time: [{unit: "action", number: 1}], duration: [{type: "timed", duration: {type: "minute", amount: 1}, concentration: true}]},
	{name: "Detect Magic", source: "PHB", level: 1, meta: {ritual: true}, duration: [{type: "timed", duration: {type: "minute", amount: 10}, concentration: true}]},
];

const ITEMS = [
	{name: "Chain Mail", source: "PHB", type: "HA", ac: 16, strength: "13", weight: 55},
	{name: "Shield", source: "PHB", type: "S", ac: 2, weight: 6},
	{name: "Longsword", source: "PHB", type: "M", weapon: true, weaponCategory: "martial", dmg1: "1d8", dmg2: "1d10", dmgType: "S", property: ["V"], weight: 3},
	{name: "Ring of Protection", source: "DMG", type: "RG", reqAttune: true, bonusAc: "+1", bonusSavingThrow: "+1"},
];

const getKey = (name, source) => `${name}|${source}`.toLowerCase();

const DATA = {
	_get (arr, ref) {
		if (typeof ref === "string") {
			const [name, source] = ref.split("|");
			ref = {name, source};
		}
		return arr.find(it => getKey(it.name, it.source) === getKey(ref.name, ref.source)) || null;
	},
	getRace (ref) { return this._get([RACE_ELF_HIGH, RACE_HALF_ELF], ref); },
	getBackground () { return null; },
	getFeat () { return null; },
	getOptionalFeature () { return null; },
	getClass (ref) { return this._get([CLS_FIGHTER, CLS_WIZARD, CLS_SORCERER, CLS_WARLOCK], ref); },
	getSubclass () { return null; },
	getSpell (ref) { return this._get(SPELLS, ref); },
	getItem (ref) { return this._get(ITEMS, ref); },
};

const getState = (overrides = {}) => ({
	abilityBase: {str: 15, dex: 14, con: 13, int: 12, wis: 10, cha: 8},
	classes: [],
	choices: {},
	items: [],
	...overrides,
});

const getDerived = (state, data = DATA) => CharSheetCalc.getDerived({state: getState(state), data});

/* -------------------------------------------- */

describe("CharSheetCalc helpers", () => {
	it("Should calculate ability modifiers", () => {
		expect(CharSheetCalc.getAbilityMod(1)).toBe(-5);
		expect(CharSheetCalc.getAbilityMod(10)).toBe(0);
		expect(CharSheetCalc.getAbilityMod(11)).toBe(0);
		expect(CharSheetCalc.getAbilityMod(15)).toBe(2);
		expect(CharSheetCalc.getAbilityMod(20)).toBe(5);
	});

	it("Should find the level for an amount of XP", () => {
		expect(CharSheetCalc.getLevelFromXp(0)).toBe(1);
		expect(CharSheetCalc.getLevelFromXp(299)).toBe(1);
		expect(CharSheetCalc.getLevelFromXp(300)).toBe(2);
		expect(CharSheetCalc.getLevelFromXp(355000)).toBe(20);
	});

	it("Should evaluate prepared spell formulae", () => {
		expect(CharSheetCalc.getPreparedSpellCount({formula: "<$level$> + <$wis_mod$>", level: 5, abilityMods: {wis: 3}})).toBe(8);
		expect(CharSheetCalc.getPreparedSpellCount({formula: "<$level$> / 2 + <$cha_mod$>", level: 5, abilityMods: {cha: 2}})).toBe(4);
		// Never fewer than one
		expect(CharSheetCalc.getPreparedSpellCount({formula: "<$level$> + <$int_mod$>", level: 1, abilityMods: {int: -2}})).toBe(1);
	});

	it("Should calculate caster levels for multiclassing", () => {
		expect(CharSheetCalc.getCasterLevelContribution({casterProgression: "full", level: 5})).toBe(5);
		expect(CharSheetCalc.getCasterLevelContribution({casterProgression: "1/2", level: 5})).toBe(2);
		expect(CharSheetCalc.getCasterLevelContribution({casterProgression: "1/3", level: 5})).toBe(1);
		expect(CharSheetCalc.getCasterLevelContribution({casterProgression: "artificer", level: 5})).toBe(3);
		expect(CharSheetCalc.getCasterLevelContribution({casterProgression: "pact", level: 5})).toBe(0);
		expect(CharSheetCalc.getSpellSlotsForCasterLevel(7)).toEqual([4, 3, 3, 1, 0, 0, 0, 0, 0]);
	});
});

describe("CharSheetChoiceUtil", () => {
	it("Should split proficiencies into grants and choices", () => {
		const meta = CharSheetChoiceUtil.getProficiencyMeta({
			profs: RACE_ELF_HIGH.languageProficiencies,
			type: CharSheetConsts.CHOICE_TYPE_LANGUAGE,
			keyBase: "race",
			sourceLabel: "Race",
		});
		expect(meta.grants).toEqual(["common", "elvish"]);
		expect(meta.slots.length).toBe(1);
		expect(meta.slots[0].count).toBe(1);
		expect(meta.slots[0].from).toContain("dwarvish");
	});

	it("Should merge alternatives into a single choice", () => {
		const meta = CharSheetChoiceUtil.getProficiencyMeta({
			profs: [{anyArtisansTool: 1}, {anyMusicalInstrument: 1}],
			type: CharSheetConsts.CHOICE_TYPE_TOOL,
			keyBase: "class",
			sourceLabel: "Class",
		});
		expect(meta.grants).toEqual([]);
		expect(meta.slots.length).toBe(1);
		expect(meta.slots[0].from).toContain("smith's tools");
		expect(meta.slots[0].from).toContain("lute");
	});

	it("Should apply weighted ability score picks by position", () => {
		const slot = {key: "k", count: 2, weights: [2, 1]};
		expect(CharSheetChoiceUtil.getAbilityBonusesFromSlot(slot, ["str", "dex"])).toEqual({str: 2, dex: 1});
		// An empty first pick must not shift the second pick's bonus
		expect(CharSheetChoiceUtil.getAbilityBonusesFromSlot(slot, [null, "dex"])).toEqual({dex: 1});
	});
});

describe("CharSheetCalc.getDerived", () => {
	it("Should build a level 1 high elf fighter", () => {
		const d = getDerived({
			race: {name: "Elf (High)", source: "PHB"},
			classes: [{id: "f", name: "Fighter", source: "PHB", level: 1}],
			choices: {"class:f|skill|0": ["athletics", "intimidation"]},
		});

		expect(d.totalLevel).toBe(1);
		expect(d.pb).toBe(2);
		expect(d.abilities.dex.total).toBe(16);
		expect(d.abilities.int.total).toBe(13);

		expect(d.saves.str.isProf).toBe(true);
		expect(d.saves.str.total).toBe(4);
		expect(d.saves.dex.isProf).toBe(false);

		expect(d.skills.perception.profLevel).toBe(CharSheetConsts.PROF_FULL); // Keen Senses
		expect(d.skills.athletics.total).toBe(4);
		expect(d.passives.perception.total).toBe(12);

		expect(d.hp.max).toBe(11);
		expect(d.hitDice).toEqual([{faces: 10, total: 1, spent: 0, remaining: 1}]);
		expect(d.ac.total).toBe(13);
		expect(d.initiative.total).toBe(3);
		expect(d.senses).toEqual(["Darkvision 60 ft."]);

		// The race's "any standard language" is still to be chosen
		expect(d.pendingChoices).toEqual(["race|language|0"]);
		expect(d.features.map(it => it.name)).toEqual(expect.arrayContaining(["Keen Senses", "Fighting Style", "Second Wind"]));
		expect(d.features.map(it => it.name)).not.toContain("Age");
	});

	it("Should apply ability score improvements, capped at 20", () => {
		const d = getDerived({
			abilityBase: {str: 19, dex: 10, con: 10, int: 10, wis: 10, cha: 10},
			classes: [{id: "f", name: "Fighter", source: "PHB", level: 4}],
			choices: {"asi:f:4|abilities": ["str", "str"]},
		});
		expect(d.abilities.str.total).toBe(20);
		expect(d.hp.max).toBe(10 + 3 * 6);
		expect(d.choiceSlots.some(it => it.type === CharSheetConsts.CHOICE_TYPE_SUBCLASS)).toBe(true);
	});

	it("Should only include optional class features from enabled sources", () => {
		const state = {classes: [{id: "f", name: "Fighter", source: "PHB", level: 4}]};
		expect(getDerived({...state, sources: ["PHB"]}).features.map(it => it.name)).not.toContain("Martial Versatility");
		expect(getDerived({...state, sources: ["PHB", "TCE"]}).features.map(it => it.name)).toContain("Martial Versatility");
	});

	it("Should apply racial ability score choices", () => {
		const d = getDerived({
			race: {name: "Half-Elf", source: "PHB"},
			choices: {"race|ability|0": ["str", "con"], "race|skill|0": ["stealth", "arcana"]},
		});
		expect(d.abilities.cha.total).toBe(10);
		expect(d.abilities.str.total).toBe(16);
		expect(d.abilities.con.total).toBe(14);
		expect(d.skills.stealth.profLevel).toBe(CharSheetConsts.PROF_FULL);
	});

	it("Should support moving racial bonuses (Tasha's Customizing Your Origin)", () => {
		const d = getDerived({
			race: {name: "Elf (High)", source: "PHB"},
			isTashasOrigin: true,
			choices: {"race|ability|tashas": ["str", "con"]},
		});
		expect(d.abilities.str.total).toBe(17);
		expect(d.abilities.con.total).toBe(14);
		expect(d.abilities.dex.total).toBe(14);
	});

	it("Should calculate armor class, attacks, and carrying weight from equipment", () => {
		const d = getDerived({
			race: {name: "Elf (High)", source: "PHB"},
			classes: [{id: "f", name: "Fighter", source: "PHB", level: 1}],
			items: [
				{id: "1", name: "Chain Mail", source: "PHB", quantity: 1, isEquipped: true},
				{id: "2", name: "Shield", source: "PHB", quantity: 1, isEquipped: true},
				{id: "3", name: "Longsword", source: "PHB", quantity: 1, isEquipped: true},
				{id: "4", name: "Ring of Protection", source: "DMG", quantity: 1, isEquipped: true, isAttuned: true},
			],
		});

		expect(d.ac.total).toBe(16 + 2 + 1);
		expect(d.saves.dex.total).toBe(3 + 1);

		const longsword = d.attacks.find(it => it.name === "Longsword");
		expect(longsword.attackBonus).toBe(2 + 2);
		expect(longsword.damage).toBe("1d8+2");
		expect(longsword.damageAlt).toBe("1d10+2");

		expect(d.inventory.weightItems).toBe(64);
		expect(d.inventory.capacity).toBe(15 * 15);
		expect(d.inventory.attunedCount).toBe(1);
		expect(d.inventory.isArmorTooHeavy).toBe(false);
	});

	it("Should not apply items which need attunement until attuned", () => {
		const d = getDerived({items: [{id: "4", name: "Ring of Protection", source: "DMG", quantity: 1, isEquipped: true, isAttuned: false}]});
		expect(d.ac.total).toBe(12);
	});

	it("Should ignore negative Dexterity in heavy armor and respect dwarven speed", () => {
		const state = {
			abilityBase: {str: 8, dex: 8},
			items: [{name: "Chain Mail", source: "PHB", isEquipped: true}],
		};
		const d = getDerived(state);
		expect(d.ac.total).toBe(16);
		expect(d.speed.walk).toBe(20);
		expect(d.inventory.isArmorTooHeavy).toBe(true);

		const race = {name: "Dwarf (Hill)", _baseName: "Dwarf", _baseSource: "PHB", speed: 25};
		const dwarf = getDerived({...state, race}, {...DATA, getRace: () => race});
		expect(dwarf.speed.walk).toBe(25);
		expect(dwarf.inventory.isArmorTooHeavy).toBe(false);
	});

	it("Should ignore depleted items even if an older save still marks them as equipped", () => {
		const items = ITEMS.map(it => ({...it, quantity: 0, isEquipped: true, isAttuned: true}));
		const d = getDerived({items});
		const empty = getDerived({});
		expect(d.inventory).toEqual(empty.inventory);
		expect(d.attacks).toEqual(empty.attacks);
		expect(d.ac).toEqual(empty.ac);
		expect(d.saves).toEqual(empty.saves);
	});

	it("Should only apply Dueling to the one-handed damage of versatile weapons", () => {
		const fighter = {...CLS_FIGHTER, optionalfeatureProgression: [{name: "Fighting Style", progression: {1: 1}, featureType: ["FS:F"]}]};
		const d = getDerived({
			classes: [{id: "f", name: "Fighter", source: "PHB", level: 1}],
			choices: {"class:f|optfeature|0": ["dueling|phb"]},
			items: [{name: "Longsword", source: "PHB", isEquipped: true}],
		}, {...DATA, getClass: () => fighter, getOptionalFeature: () => ({name: "Dueling", source: "PHB"})});
		expect(d.attacks.find(it => it.name === "Longsword")).toMatchObject({damage: "1d8+4", damageAlt: "1d10+2"});
	});

	it("Should disable Martial Arts with armor or a shield", () => {
		const monk = {name: "Monk", source: "PHB", classFeatures: [[getFeature("Martial Arts", 1, "Monk")]]};
		const getStrike = items => getDerived({
			classes: [{id: "m", name: "Monk", source: "PHB", level: 1}],
			abilityBase: {str: 10, dex: 16},
			items,
		}, {...DATA, getClass: () => monk}).attacks.find(it => it.name === "Unarmed Strike");
		expect(getStrike([]).damage).toBe("1d4+3");
		for (const name of ["Chain Mail", "Shield"]) expect(getStrike([{name, source: "PHB", isEquipped: true}]).damage).toBe("1");
	});

	it("Should use only active spellcasting classes and the subclass spell list", () => {
		const paladin = {name: "Paladin", source: "PHB", spellcastingAbility: "cha", casterProgression: "1/2", classTableGroups: [{rowsSpellProgression: [[], [2], [3]]}]};
		const knight = {name: "Eldritch Knight", source: "PHB", spellcastingAbility: "int", casterProgression: "1/3", cantripProgression: [0, 0, 2]};
		const data = {...DATA, getClass: ref => ref.name === "Paladin" ? paladin : CLS_FIGHTER, getSubclass: () => knight};
		const getCasting = level => getDerived({
			classes: [
				{id: "p", name: "Paladin", source: "PHB", level: 3},
				{id: "f", name: "Fighter", source: "PHB", level, subclass: knight},
			],
		}, data).spellcasting;
		const early = getCasting(2);
		expect(early.casters).toHaveLength(1);
		expect(early.slots[0]).toBe(3);
		const spellsUi = new CharSheetUiSpells({parent: null});
		expect(spellsUi._getCasterFilterExpression(early.casters[0])).toBe("class=Paladin|level=1");
		expect(spellsUi._getCasterFilterExpression(getCasting(3).casters[1])).toBe("subclass=Fighter: Eldritch Knight|level=0;1");
	});

	it("Should calculate multiclass spellcasting", () => {
		const d = getDerived({
			abilityBase: {str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 10},
			classes: [
				{id: "f", name: "Fighter", source: "PHB", level: 1},
				{id: "w", name: "Wizard", source: "PHB", level: 3},
			],
		});
		const wizard = d.spellcasting.casters.find(it => it.className === "Wizard");
		expect(wizard.saveDc).toBe(8 + 2 + 3);
		expect(wizard.attackBonus).toBe(2 + 3);
		expect(wizard.preparedCount).toBe(3 + 3);
		expect(wizard.cantripsKnown).toBe(3);
		// The only spellcasting class uses its own table
		expect(d.spellcasting.slots).toEqual([4, 2, 0, 0, 0, 0, 0, 0, 0]);
		// Saving throw proficiencies only come from the first class
		expect(d.saves.int.isProf).toBe(false);
		expect(d.hp.max).toBe(10 + 3 * 4);
	});

	it("Should count spells per class, and limit each class to its own spell levels", () => {
		const d = getDerived({
			abilityBase: {str: 10, dex: 10, con: 10, int: 16, wis: 10, cha: 14},
			classes: [
				{id: "w", name: "Wizard", source: "PHB", level: 3},
				{id: "s", name: "Sorcerer", source: "PHB", level: 1},
			],
			spells: [
				{id: "1", name: "Fire Bolt", source: "PHB", classId: "s"},
				{id: "2", name: "Mage Hand", source: "PHB", classId: "w"},
				{id: "3", name: "Magic Missile", source: "PHB", classId: "w", isPrepared: true},
				{id: "4", name: "Shield", source: "PHB", classId: "s"},
			],
		});

		const wizard = d.spellcasting.casters.find(it => it.classId === "w");
		const sorcerer = d.spellcasting.casters.find(it => it.classId === "s");

		expect(wizard.maxSpellLevel).toBe(2);
		expect(sorcerer.maxSpellLevel).toBe(1);
		// Combined caster level 4 for slots
		expect(d.spellcasting.slots).toEqual([4, 3, 0, 0, 0, 0, 0, 0, 0]);

		expect([wizard.cntCantrips, wizard.cntLeveled, wizard.cntPrepared]).toEqual([1, 1, 1]);
		expect([sorcerer.cntCantrips, sorcerer.cntLeveled]).toEqual([1, 1]);

		// Sorcerers know their spells, so they are always ready
		const shield = d.spells.find(it => it.name === "Shield");
		expect(shield.isAlwaysPrepared).toBe(true);
		expect(shield.isPrepared).toBe(true);
		expect(d.spells.find(it => it.name === "Magic Missile").isAlwaysPrepared).toBe(false);

		// Fire Bolt uses the sorcerer's Charisma
		expect(d.attacks.find(it => it.name === "Fire Bolt").attackBonus).toBe(2 + 2);
	});

	it("Should give warlocks Mystic Arcanum spell levels", () => {
		const getWarlock = level => getDerived({classes: [{id: "k", name: "Warlock", source: "PHB", level}]}).spellcasting;

		expect(getWarlock(9).pact).toEqual({count: 2, level: 5});
		expect(getWarlock(9).mysticArcanum).toEqual([]);
		expect(getWarlock(9).casters[0].maxSpellLevel).toBe(5);

		expect(getWarlock(13).mysticArcanum).toEqual([6, 7]);
		expect(getWarlock(13).casters[0].maxSpellLevel).toBe(7);
		expect(getWarlock(13).maxSpellLevel).toBe(7);
		expect(getWarlock(17).casters[0].maxSpellLevel).toBe(9);
	});

	it("Should link spells without a class to the only spellcasting class", () => {
		const d = getDerived({
			classes: [{id: "w", name: "Wizard", source: "PHB", level: 1}],
			spells: [{id: "1", name: "Magic Missile", source: "PHB"}],
		});
		expect(d.spells[0].classId).toBe("w");
		expect(d.spellcasting.casters[0].cntLeveled).toBe(1);
	});

	it("Should respect manual proficiency overrides", () => {
		const d = getDerived({
			classes: [{id: "f", name: "Fighter", source: "PHB", level: 1}],
			saveOverrides: {str: 0},
			skillOverrides: {stealth: CharSheetConsts.PROF_EXPERTISE},
		});
		expect(d.saves.str.isProf).toBe(false);
		expect(d.saves.str.isProfAuto).toBe(true);
		expect(d.skills.stealth.total).toBe(2 + 4);
		expect(d.skills.stealth.profLevelAuto).toBe(CharSheetConsts.PROF_NONE);
	});
});

describe("Character sheet casting", () => {
	const getUi = (state = {}) => {
		const ui = new CharSheetUi({data: DATA});
		ui.setStateFrom({state: {
			classes: [{id: "w", name: "Wizard", source: "PHB", level: 3}],
			hpMaxOverride: 50,
			spells: [
				{id: "a", name: "Bless", source: "PHB", isPrepared: true, classId: "w"},
				{id: "b", name: "Detect Magic", source: "PHB", classId: "w"},
				{id: "c", name: "Fire Bolt", source: "PHB", classId: "w"},
			],
			...state,
		}});
		return ui;
	};
	const getCosts = (ui, id) => ui.combat.getCastOptions(ui.getDerivedCopy().spells.find(it => it.id === id)).map(it => it.id);

	it("Only spends the selected available slot and rechecks the cost on confirmation", () => {
		const ui = getUi({spellSlotsSpent: {1: 4, 2: 1}});
		expect(getCosts(ui, "a")).toEqual(["slot:2"]);
		expect(getCosts(ui, "c")).toEqual(["cantrip"]);
		expect(ui.combat.doCast("a", {optionId: "slot:2"})).toBe(true);
		expect(ui.getStateCopy()).toMatchObject({activeEffects: [], concentration: {spellId: "a"}, spellSlotsSpent: {1: 4, 2: 2}});
		expect(ui.combat.doCast("a", {optionId: "slot:2", isSelf: true})).toBe(false);
		expect(ui.getStateCopy().activeEffects).toEqual([]);
		ui.setSpellSlotsSpent(2, 0);
		ui.combat.undoCast();
		expect(ui.getStateCopy().spellSlotsSpent[2]).toBe(0);
	});

	it("Can replace concentration with a wizard ritual and undo without removing an ally's effect", () => {
		const ui = getUi();
		ui.combat.setEffect({type: "haste", source: "Ally", duration: ""});
		ui.combat.doCast("a", {optionId: "slot:1", isSelf: true});
		const before = ui.getStateCopy();
		expect(ui.getDerivedCopy().saves.con.roll.isBlessed).toBe(true);
		expect(getCosts(ui, "b")).toEqual(["ritual"]);
		ui.combat.doCast("b", {optionId: "ritual"});
		expect(ui.getStateCopy()).toMatchObject({concentration: {spellId: "b"}, activeEffects: [{type: "haste"}], spellSlotsSpent: {1: 1}});
		ui.combat.undoCast();
		expect(ui.getStateCopy()).toEqual(before);
		ui.combat.endConcentration();
		expect(ui.getStateCopy().activeEffects.map(it => it.type)).toEqual(["haste"]);
	});

	it("Queues a save for each hit including damage absorbed by temporary HP and persists unresolved saves", () => {
		const ui = getUi({hpTemp: 24});
		ui.combat.doCast("a", {optionId: "slot:1", isSelf: true});
		ui.doApplyDamage(23);
		ui.doApplyDamage(4);
		ui.doApplyHealing(3);
		const state = ui.getImportState(JSON.parse(JSON.stringify(ui.getStateCopy())));
		expect(state.concentration.dcs).toEqual([11, 10]);
		expect(state.hpTemp).toBe(0);
		ui.setStateFrom({state});
		ui.combat.undoCast();
		ui.combat.resolveSave(true);
		expect(ui.getStateCopy().concentration.dcs).toEqual([10]);
		ui.combat.resolveSave(false);
		expect(ui.getStateCopy()).toMatchObject({concentration: null, activeEffects: []});
	});

	it("Ends concentration on incapacitation or zero HP and blocks further casting", () => {
		const ui = getUi();
		ui.combat.doCast("a", {optionId: "slot:1", isSelf: true});
		ui.combat.setConditions(["stunned"], 0);
		expect(ui.getStateCopy()).toMatchObject({concentration: null, activeEffects: []});
		expect(getCosts(ui, "c")).toEqual([]);
		ui.combat.setConditions([], 0);
		ui.combat.doCast("a", {optionId: "slot:1", isSelf: true});
		ui.setHpCurrent(0);
		expect(ui.getStateCopy()).toMatchObject({concentration: null, activeEffects: []});
		expect(getCosts(ui, "c")).toEqual([]);
	});

	it("Keeps pact slots, class slots and Mystic Arcanum independent", () => {
		const ui = getUi({
			classes: [{id: "w", name: "Wizard", source: "PHB", level: 3}, {id: "p", name: "Warlock", source: "PHB", level: 11}],
			spells: [
				{id: "a", name: "Magic Missile", source: "PHB", classId: "w", isPrepared: true},
				{id: "b", name: "Arcanum", source: "", isCustom: true, classId: "p", level: 6},
			],
		});
		expect(getCosts(ui, "a")).toEqual(["slot:1", "slot:2", "pact"]);
		expect(getCosts(ui, "b")).toEqual(["arcanum"]);
		ui.combat.doCast("a", {optionId: "pact"});
		ui.combat.doCast("b", {optionId: "arcanum"});
		expect(getCosts(ui, "b")).toEqual([]);
		expect(ui.getStateCopy()).toMatchObject({arcanumSpent: {6: true}, pactSlotsSpent: 1, spellSlotsSpent: {}});
	});

	it("Uses the live action timing and keeps manual overrides separate from pins", () => {
		const ui = getUi({pinnedActions: ["spell:a"], actionTimings: {"spell:b": "passive"}});
		expect(ui.getPinnedActions().map(it => it.timing)).toEqual(["action"]);
		expect(ui.getPinnedActions({isAll: true}).find(it => it.key === "spell:b").timing).toBe("passive");
	});
});
