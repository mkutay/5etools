import "../../js/parser.js";
import "../../js/utils.js";
import "../../js/render.js";
import "../../js/utils-config.js";
import "../../js/utils-ui.js";
import {CharSheetCalc} from "../../js/charsheet/charsheet-calc.js";
import {CharSheetEquipmentUtil} from "../../js/charsheet/charsheet-equipment.js";
import {CharSheetHomebrew} from "../../js/charsheet/charsheet-homebrew.js";
import {CharSheetResources} from "../../js/charsheet/charsheet-resources.js";
import {CharSheetUi} from "../../js/charsheet/charsheet-ui.js";
import {CharSheetUiUtil} from "../../js/charsheet/charsheet-ui-util.js";

/* -------------------------------------------- */

const getFeature = (name, level, className) => ({name, level, className, classSource: "PHB", source: "PHB"});

const CLS_BARBARIAN = {
	name: "Barbarian",
	source: "PHB",
	hd: {number: 1, faces: 12},
	proficiency: ["str", "con"],
	startingProficiencies: {armor: ["light", "medium", "{@item shield|phb|shields}"], weapons: ["simple", "martial"]},
	classFeatures: [
		[getFeature("Rage", 1, "Barbarian"), getFeature("Unarmored Defense", 1, "Barbarian")],
		[getFeature("Reckless Attack", 2, "Barbarian")],
		[{...getFeature("Primal Path", 3, "Barbarian"), gainSubclassFeature: true}],
		[getFeature("Ability Score Improvement", 4, "Barbarian")],
	],
	classTableGroups: [
		{
			colLabels: ["Rages", "Rage Damage"],
			rows: [...new Array(20)].map((_, i) => [i >= 19 ? "Unlimited" : `${i < 2 ? 2 : i < 5 ? 3 : 4}`, {type: "bonus", value: 2}]),
		},
	],
	subclasses: [],
};

const CLS_BARD = {
	name: "Bard",
	source: "PHB",
	hd: {number: 1, faces: 8},
	proficiency: ["dex", "cha"],
	classFeatures: [
		[getFeature("Bardic Inspiration", 1, "Bard")],
		[],
		[],
		[],
		[getFeature("Font of Inspiration", 5, "Bard")],
	],
	subclasses: [],
};

const RACE_TIEFLING = {
	name: "Tiefling",
	source: "PHB",
	size: ["M"],
	speed: 30,
	additionalSpells: [
		{
			ability: "cha",
			known: {1: ["thaumaturgy#c"]},
			innate: {3: {daily: {1: ["hellish rebuke#2"]}}},
		},
	],
	entries: [],
};

const ITEMS = [
	{name: "Chain Mail", source: "PHB", type: "HA", ac: 16, rarity: "none", weight: 55},
	{name: "Leather Armor", source: "PHB", type: "LA", ac: 11, rarity: "none", weight: 10},
	{name: "Longsword", source: "PHB", type: "M", weapon: true, weaponCategory: "martial", dmg1: "1d8", rarity: "none", weight: 3},
	{name: "Handaxe", source: "PHB", type: "M", weapon: true, weaponCategory: "simple", rarity: "none", weight: 2},
	{name: "+1 Longsword", source: "DMG", type: "M", weapon: true, weaponCategory: "martial", rarity: "uncommon", bonusWeapon: "+1"},
	{name: "Lute", source: "PHB", type: "INS", rarity: "none", weight: 2},
	{name: "Backpack", source: "PHB", type: "G", rarity: "none", weight: 5},
	{name: "Torch", source: "PHB", type: "G", rarity: "none", weight: 1},
	{name: "Explorer's Pack", source: "PHB", type: "G", rarity: "none", packContents: ["backpack|phb", {item: "torch|phb", quantity: 10}]},
	{name: "Amulet", source: "PHB", type: "SCF", scfType: "holy", rarity: "none"},
	{name: "Holy Symbol", source: "PHB", _isItemGroup: true, items: ["Amulet|phb"]},
	{name: "Pouch", source: "PHB", type: "G", rarity: "none", weight: 1},
];

const SPELLS = [
	{name: "Thaumaturgy", source: "PHB", level: 0},
	{name: "Hellish Rebuke", source: "PHB", level: 1},
	{name: "Fire Bolt", source: "PHB", level: 0, spellAttack: ["R"], scalingLevelDice: {scaling: {1: "1d10", 5: "2d10"}}},
];

const getKey = (name, source) => `${name}|${source}`.toLowerCase();

const DATA = {
	_get (arr, ref) {
		if (typeof ref === "string") {
			const [name, source = "phb"] = ref.split("|");
			ref = {name, source};
		}
		return arr.find(it => getKey(it.name, it.source) === getKey(ref.name, ref.source)) || null;
	},
	getRace (ref) { return this._get([RACE_TIEFLING], ref); },
	getBackground () { return null; },
	getFeat () { return null; },
	getOptionalFeature () { return null; },
	getClass (ref) { return this._get([CLS_BARBARIAN, CLS_BARD], ref); },
	getSubclass () { return null; },
	getSpell (ref) { return this._get(SPELLS, ref); },
	getItem (ref) { return this._get(ITEMS, ref); },
};

const getDerived = (state = {}) => CharSheetCalc.getDerived({
	state: {
		abilityBase: {str: 15, dex: 14, con: 13, int: 10, wis: 10, cha: 16},
		classes: [],
		choices: {},
		items: [],
		...state,
	},
	data: DATA,
});

/* -------------------------------------------- */

describe("Starting equipment", () => {
	const defaultData = [
		{a: ["chain mail|phb"], b: ["leather armor|phb", {item: "handaxe|phb", quantity: 2}]},
		{a: [{equipmentType: "weaponMartial"}], b: [{equipmentType: "instrumentMusical"}]},
		{_: ["explorer's pack|phb", {special: "insignia of rank"}, {item: "pouch|phb", containsValue: 1000}, "holy symbol|phb"]},
	];
	const groups = CharSheetEquipmentUtil.getGroups(defaultData);

	it("Should parse groups and their options", () => {
		expect(groups.length).toBe(3);
		expect(groups[0].isChoice).toBe(true);
		expect(groups[0].options.map(it => it.key)).toEqual(["a", "b"]);
		expect(groups[2].isChoice).toBe(false);
		expect(groups[2].options[0].entries.map(it => it.kind)).toEqual(["item", "special", "item", "item"]);
	});

	it("Should resolve the default options, unpacking packs", () => {
		const picks = {
			[CharSheetEquipmentUtil.getPickKey({groupIx: 1, optionKey: "a", entryIx: 0, n: 0})]: "longsword|phb",
			[CharSheetEquipmentUtil.getPickKey({groupIx: 2, optionKey: "_", entryIx: 3, n: 0})]: "amulet|phb",
		};
		const resolved = CharSheetEquipmentUtil.getResolved({groups, picks, data: DATA});
		expect(resolved.items.map(({item, quantity}) => `${item.name} x${quantity}`)).toEqual(["Chain Mail x1", "Longsword x1", "Backpack x1", "Torch x10", "Pouch x1", "Amulet x1"]);
		expect(resolved.customItems).toEqual([{name: "Insignia of rank", quantity: 1, valueCp: 0}]);
		expect(resolved.currencyCp).toBe(1000);
		expect(resolved.missing).toEqual([]);
		expect(CharSheetEquipmentUtil.getUnpickedCount({groups, picks, data: DATA})).toBe(0);
	});

	it("Should resolve chosen options, and report items still to pick", () => {
		const picks = {0: "b", 1: "b"};
		expect(CharSheetEquipmentUtil.getUnpickedCount({groups, picks, data: DATA})).toBe(2);

		const resolved = CharSheetEquipmentUtil.getResolved({groups, picks, data: DATA, isUnpackPacks: false});
		const names = resolved.items.map(({item, quantity}) => `${item.name} x${quantity}`);
		expect(names).toContain("Leather Armor x1");
		expect(names).toContain("Handaxe x2");
		expect(names).toContain("Explorer's Pack x1");
		expect(resolved.missing).toEqual(["musical instrument", "Holy Symbol"]);
	});

	it("Should only match mundane items to an equipment type", () => {
		const martial = ITEMS.filter(it => CharSheetEquipmentUtil.isEquipmentTypeMatch("weaponMartial", it)).map(it => it.name);
		expect(martial).toEqual(["Longsword"]);
		expect(CharSheetEquipmentUtil.isEquipmentTypeMatch("focusSpellcastingHoly", ITEMS.find(it => it.name === "Amulet"))).toBe(true);
	});

	it("Should parse starting gold", () => {
		expect(CharSheetEquipmentUtil.getGoldAlternative("{@dice 5d4 \u00D7 10|5d4 \u00D7 10|Starting Gold}")).toEqual({dice: "5d4", multiplier: 10});
		expect(CharSheetEquipmentUtil.getGoldAlternative("{@dice 5d4|5d4|Starting Gold}")).toEqual({dice: "5d4", multiplier: 1});
		expect(CharSheetEquipmentUtil.getCoinsFromCp(1234)).toEqual({gp: 12, sp: 3, cp: 4});
	});
});

describe("Limited-use features", () => {
	it("Should read uses from the class table", () => {
		const getRage = level => getDerived({classes: [{id: "b", name: "Barbarian", source: "PHB", level}]}).resources.find(it => it.name === "Rage");
		expect(getRage(1)).toMatchObject({id: "class:b:rage", max: 2, remaining: 2, recharge: CharSheetResources.RECHARGE_LONG});
		expect(getRage(3).max).toBe(3);
		expect(getRage(20).max).toBe(Infinity);
	});

	it("Should work out uses, dice, and recharge from the character", () => {
		const getInspiration = level => getDerived({classes: [{id: "d", name: "Bard", source: "PHB", level}]}).resources.find(it => it.name === "Bardic Inspiration");
		expect(getInspiration(1)).toMatchObject({max: 3, die: "d6", recharge: CharSheetResources.RECHARGE_LONG});
		expect(getInspiration(5)).toMatchObject({max: 3, die: "d8", recharge: CharSheetResources.RECHARGE_SHORT});
	});

	it("Should track spent uses", () => {
		const res = getDerived({classes: [{id: "b", name: "Barbarian", source: "PHB", level: 1}], resourcesSpent: {"class:b:rage": 5}}).resources[0];
		expect(res.spent).toBe(2);
		expect(res.remaining).toBe(0);
	});

	it("Should add spells cast a number of times per day", () => {
		const d = getDerived({race: {name: "Tiefling", source: "PHB"}, classes: [{id: "b", name: "Barbarian", source: "PHB", level: 3}]});
		expect(d.resources.find(it => it.name === "Hellish Rebuke")).toMatchObject({max: 1, recharge: CharSheetResources.RECHARGE_LONG});
		expect(d.resources.some(it => it.name === "Thaumaturgy")).toBe(false);
	});

	it("Should parse spell recharge labels", () => {
		expect(CharSheetResources.getSpellRechargeMeta("1/day")).toEqual({uses: 1, recharge: CharSheetResources.RECHARGE_LONG});
		expect(CharSheetResources.getSpellRechargeMeta("2e/rest")).toEqual({uses: 2, recharge: CharSheetResources.RECHARGE_SHORT});
		expect(CharSheetResources.getSpellRechargeMeta("at will")).toBe(null);
	});
});

describe("Homebrew", () => {
	const base = {classes: [{id: "b", name: "Barbarian", source: "PHB", level: 1}]};

	it("Should not activate rules or duplicate uses for homebrew features with built-in names", () => {
		const d = getDerived({
			...base,
			customFeatures: [{id: "a", name: "Dwarven Toughness"}, {id: "b", name: "Breath Weapon", uses: 3}],
		});
		expect(d.hp).toEqual(getDerived(base).hp);
		expect(d.resources.filter(it => it.name === "Breath Weapon")).toEqual([expect.objectContaining({id: "custom:b", max: 3})]);
	});

	it("Should apply numeric bonuses everywhere", () => {
		const cur = getDerived(base);
		const d = getDerived({
			...base,
			customModifiers: [
				{id: "1", target: "ac", value: 1, label: "Cloak"},
				{id: "2", target: "ability:str", value: 2},
				{id: "3", target: "save:all", value: 1},
				{id: "4", target: "skill:stealth", value: 3},
				{id: "5", target: "speed", value: 10},
				{id: "6", target: "hpPerLevel", value: 1},
				{id: "7", target: "initiative", value: 2},
				{id: "8", target: "attack", value: 1},
				{id: "9", target: "ac", value: 5, isEnabled: false},
			],
		});

		expect(d.ac.total).toBe(cur.ac.total + 1);
		expect(d.ac.breakdown).toContain("Cloak +1");
		expect(d.abilities.str.total).toBe(cur.abilities.str.total + 2);
		expect(d.saves.dex.total).toBe(cur.saves.dex.total + 1);
		expect(d.skills.stealth.total).toBe(cur.skills.stealth.total + 3);
		expect(d.speed.walk).toBe(cur.speed.walk + 10);
		expect(d.hp.max).toBe(cur.hp.max + 1);
		expect(d.initiative.total).toBe(cur.initiative.total + 2);
		// Strength 15 + 2 = 17 (+3), proficiency +2, homebrew +1
		expect(d.attacks.find(it => it.name === "Unarmed Strike").attackBonus).toBe(3 + 2 + 1);
	});

	it("Should grant proficiencies, defenses, and senses", () => {
		const d = getDerived({
			...base,
			customModifiers: [
				{id: "1", target: "prof:skill", value: "stealth"},
				{id: "2", target: "prof:tool", value: "Thieves' Tools"},
				{id: "3", target: "resist", value: "fire"},
				{id: "4", target: "sense", value: "Darkvision 60 ft."},
				{id: "5", target: "prof:save", value: "wis"},
			],
		});
		expect(d.skills.stealth.profLevel).toBe(1);
		expect(d.proficiencies.tools.map(it => it.value)).toContain("thieves' tools");
		expect(d.defenses.resist).toContain("fire");
		expect(d.senses).toContain("Darkvision 60 ft.");
		expect(d.saves.wis.isProf).toBe(true);
	});

	it("Should add homebrew features, with limited uses", () => {
		const d = getDerived({...base, customFeatures: [{id: "x", name: "Raven's Blessing", text: "Reroll a save.", uses: 2, recharge: CharSheetResources.RECHARGE_SHORT}]});
		const feature = d.features.find(it => it.customId === "x");
		expect(feature.name).toBe("Raven's Blessing");
		expect(d.resources.find(it => it.id === "custom:x")).toMatchObject({customId: "x", max: 2, recharge: CharSheetResources.RECHARGE_SHORT, entry: feature.entry});
		expect(feature.entry.entries[0]).toContain("2 uses · Short or long rest");
	});

	it("Should allow explicit references in previews and keep other player text literal", () => {
		const entry = CharSheetHomebrew.getFeatureEntry({
			name: "<Charm> & {@spell Aid}",
			text: "Cast {@spell Misty Step} with {@item Thieves' Tools|PHB}.\n<b>Once</b> {@link example|https://example.com}",
		});
		expect(entry.name).toBe("&lt;Charm&gt; &amp; &#123;@spell Aid&#125;");
		expect(entry.entries).toEqual([
			"{@i Homebrew feature}",
			"Cast {@spell Misty Step} with {@item Thieves' Tools|PHB}.",
			"&lt;b&gt;Once&lt;/b&gt; &#123;@link example|https://example.com&#125;",
		]);
	});

	it("Should work out homebrew attacks", () => {
		const d = getDerived({
			...base,
			customAttacks: [{id: "a", name: "Claws", ability: "finesse", isProficient: true, attackBonus: 1, damage: "1d6", isAddAbilityToDamage: true, damageType: "slashing"}],
		});
		const atk = d.attacks.find(it => it.customId === "a");
		// Strength 15 (+2) vs. Dexterity 14 (+2): +2, proficiency +2, bonus +1
		expect(atk.attackBonus).toBe(5);
		expect(atk.damage).toBe("1d6+2");
	});

	it("Should weigh homebrew items, and list homebrew spells", () => {
		const d = getDerived({
			...base,
			items: [{id: "i", isCustom: true, name: "Anvil", quantity: 2, weight: 50, valueGp: 20}],
			spells: [{id: "s", isCustom: true, name: "Arcane Lance", level: 2, notes: "Pew"}],
		});
		expect(d.inventory.weightItems).toBe(100);
		expect(d.spells.find(it => it.id === "s")).toMatchObject({name: "Arcane Lance", level: 2, isCustom: true});
	});

	it("Should describe modifiers", () => {
		expect(CharSheetHomebrew.getModifierDescription({target: "ac", value: 1})).toBe("+1 Armor Class");
		expect(CharSheetHomebrew.getModifierDescription({target: "resist", value: "fire"})).toBe("Damage resistance: Fire");
	});
});

describe("Character sheet links", () => {
	it("Should only link known choices and respect explicit sources", () => {
		const getRef = (type, value) => CharSheetUiUtil.getChoiceReference({type, value, data: DATA});
		expect(getRef("skillToolLanguage", "skill:arcana")).toEqual({tag: "skill", name: "Arcana", source: "PHB"});
		expect(getRef("language", "auran")).toMatchObject({tag: "language", name: "Primordial", displayText: "Auran"});
		expect(getRef("weapon", "+1 longsword|dmg")).toEqual({tag: "item", name: "+1 Longsword", source: "DMG"});
		expect(getRef("spell", "thaumaturgy|phb")).toEqual({tag: "spell", name: "Thaumaturgy", source: "PHB"});
		expect(getRef("language", "secret code")).toBeNull();
		expect(getRef("tool", "unlisted tool")).toBeNull();
		expect(getRef("skill", "")).toBeNull();
	});
});

describe("Level up", () => {
	it("Should preview extra picks for existing choices", () => {
		const cur = getDerived();
		const slot = {key: "class:w|optfeature|0", label: "Eldritch Invocations", count: 2};
		const changes = CharSheetCalc.getLevelUpChanges({
			cur: {...cur, choiceSlots: [slot]},
			nxt: {...cur, choiceSlots: [{...slot, count: 3}]},
		});
		expect(changes).toEqual([expect.objectContaining({type: "choice", text: "Eldritch Invocations (choose 1 more)"})]);
	});

	it("Should list what a new level gives", () => {
		const cur = getDerived({classes: [{id: "b", name: "Barbarian", source: "PHB", level: 3}]});
		const nxt = getDerived({classes: [{id: "b", name: "Barbarian", source: "PHB", level: 4}]});
		const changes = CharSheetCalc.getLevelUpChanges({cur, nxt});

		expect(changes.find(it => it.type === "hp").text).toMatch(/Hit point maximum \d+ \u2192 \d+ \(\+8\)/);
		expect(changes.some(it => it.type === "choice" && /Ability Score Improvement/.test(it.text))).toBe(true);
	});

	it("Should list new and improved limited-use features", () => {
		const cur = getDerived({classes: [{id: "b", name: "Barbarian", source: "PHB", level: 2}]});
		const nxt = getDerived({classes: [{id: "b", name: "Barbarian", source: "PHB", level: 3}]});
		const changes = CharSheetCalc.getLevelUpChanges({cur, nxt});
		expect(changes.find(it => it.type === "resource").text).toBe("Rage 2 \u2192 3");
	});
});

describe("Character sheet state", () => {
	const getUi = (state = {}) => {
		const ui = new CharSheetUi({data: DATA});
		ui.setStateFrom({state: {classes: [{id: "b", name: "Barbarian", source: "PHB", level: 1}], ...state}});
		return ui;
	};

	it("Should keep full HP after temporary HP absorbs all damage", () => {
		const ui = getUi({hpTemp: 5});
		ui.doApplyDamage(5);
		ui.doLevelUp({classId: "b"});
		expect(ui.getDerivedCopy().hp).toMatchObject({temp: 0, current: 19, max: 19});
	});

	it("Should clear death saves when healed by either HP control", () => {
		for (const method of ["setHpCurrent", "doApplyHealing"]) {
			const ui = getUi({hpCurrent: 0, deathSaveFailures: 2, deathSaveSuccesses: 1});
			ui[method](3);
			expect(ui.getStateCopy()).toMatchObject({hpCurrent: 3, deathSaveFailures: 0, deathSaveSuccesses: 0});
		}
	});

	it("Should only roll death saves at zero HP before the third success or failure", () => {
		const ui = getUi();
		expect(ui.canRollDeathSave()).toBe(false);
		ui.doApplyDamage(12);
		expect(ui.canRollDeathSave()).toBe(true);
		expect(getUi({hpCurrent: 0, deathSaveSuccesses: 3}).canRollDeathSave()).toBe(false);
		expect(getUi({hpCurrent: 0, deathSaveFailures: 3}).canRollDeathSave()).toBe(false);
	});

	it("Should unequip and end attunement when the last item is removed", () => {
		const ui = getUi({items: [{id: "i", name: "Chain Mail", source: "PHB", quantity: 1, isEquipped: true, isAttuned: true}]});
		ui.setItemQuantity("i", 0);
		ui.toggleItemEquipped("i");
		ui.toggleItemAttuned("i");
		expect(ui.getItemState("i")).toMatchObject({quantity: 0, isEquipped: false, isAttuned: false});
	});

	it("Should keep one pin for a weapon as equipment and attack bonuses change", () => {
		const ui = getUi({
			items: [{id: "sword", name: "Longsword", source: "PHB", quantity: 1, isEquipped: true}],
			pinnedActions: ["item:sword"],
		});
		expect([...ui.getPinOptions().values()].filter(it => it.name === "Longsword")).toHaveLength(1);
		expect(ui.getPinnedActions()[0].attack.attackBonus).toBe(2);
		ui.setCustomEntry("customModifiers", {id: "bonus", target: "attack", value: 2});
		expect(ui.getPinnedActions()[0].attack.attackBonus).toBe(4);
		ui.toggleItemEquipped("sword");
		expect(ui.getPinnedActions()[0].item.isEquipped).toBe(false);
		ui.toggleItemEquipped("sword");
		expect(ui.getPinnedActions()[0].attack.itemId).toBe("sword");
		ui.removeItem("sword");
		expect(ui.getPinnedActions()).toEqual([]);
	});

	it("Should resolve spell attacks, granted uses and features from the current character", () => {
		const ui = getUi({
			classes: [{id: "b", name: "Barbarian", source: "PHB", level: 4}],
			race: {name: "Tiefling", source: "PHB"},
			spells: [{id: "fire", name: "Fire Bolt", source: "PHB"}],
			customFeatures: [{id: "r", name: "Rage", uses: 5}],
		});
		const pins = [...ui.getPinOptions()].filter(([, it]) => it.name === "Rage" || it.spell?.name === "Hellish Rebuke" || it.name === "Fire Bolt");
		expect(pins).toHaveLength(4);
		ui.setStateFrom({state: {...ui.getStateCopy(), pinnedActions: pins.map(([key]) => key)}});
		const getPin = id => ui.getPinnedActions().find(it => it.resource?.id === id);
		expect(getPin("custom:r").resource.remaining).toBe(5);
		ui.setResourceSpent("class:b:rage", 1);
		expect(getPin("class:b:rage").resource.remaining).toBe(2);
		expect(ui.getPinnedActions().find(it => it.spell?.isGranted).resource.max).toBe(1);
		expect(ui.getPinnedActions().find(it => it.attack).attack.damage).toBe("1d10");
		ui.doLevelUp({classId: "b"});
		expect(ui.getPinnedActions().find(it => it.attack).attack.damage).toBe("2d10");
		ui.setStateFrom({state: {name: "Another character"}}, true);
		expect(ui.getPinnedActions()).toEqual([]);
	});

	it("Spends a granted spell use at the specified level and allows undo", () => {
		const ui = getUi({classes: [{id: "b", name: "Barbarian", source: "PHB", level: 3}], race: {name: "Tiefling", source: "PHB"}});
		const spell = ui.getDerivedCopy().spells.find(it => it.name === "Hellish Rebuke");
		expect(ui.combat.getCastOptions(spell)).toMatchObject([{id: "grant", label: expect.stringContaining("Level 2")}]);
		expect(ui.combat.doCast(spell.id, {optionId: "grant"})).toBe(true);
		expect(ui.combat.getCastOptions(spell)).toEqual([]);
		expect(ui.getStateCopy().resourcesSpent[spell.resourceId]).toBe(1);
		ui.combat.undoCast();
		expect(ui.getStateCopy().resourcesSpent).toEqual({});
	});

	it("Applies Rage to Strength melee damage, checks, saves and defenses until unconscious", () => {
		const ui = getUi({items: [{id: "s", name: "Longsword", source: "PHB", isEquipped: true, quantity: 1}]});
		const rage = {type: "rage", source: "", duration: "", spendRage: true};
		expect(ui.combat.setEffect(rage)).toBe(true);
		const d = ui.getDerivedCopy();
		expect(d.resources.find(it => it.name === "Rage").remaining).toBe(1);
		expect(d.attacks.find(it => it.name === "Longsword")).toMatchObject({damage: "1d8+2", damageBreakdown: ["Rage +2"]});
		expect(d.saves.str.roll.advantage).toBe(1);
		expect(d.skills.athletics.roll.advantage).toBe(1);
		expect(d.defenses.resist).toEqual(expect.arrayContaining(["piercing", "slashing", "bludgeoning"]));
		expect(d.castBlockReason).toMatch(/Rage/);
		ui.setResourceSpent("class:b:rage", 2);
		expect(ui.combat.setEffect(rage)).toBe(false);
		ui.combat.setConditions(["unconscious"], 0);
		expect(ui.getStateCopy().activeEffects).toEqual([]);
		expect(ui.getDerivedCopy().saves.str.roll.advantage).toBe(0);
	});

	it("Combines temporary modifiers by source and shows the active AC calculation", () => {
		const ui = getUi({items: [{id: "a", name: "Chain Mail", source: "PHB", quantity: 1}]});
		const apply = type => ui.combat.setEffect({type, source: "Ally", duration: ""});
		apply("mageArmor");
		apply("haste");
		apply("haste");
		const cover = {type: "custom", source: "Cover", target: "ac", duration: "1 round"};
		ui.combat.setEffect({...cover, value: 5});
		ui.combat.setEffect({...cover, value: 2});
		expect(ui.getDerivedCopy().ac).toMatchObject({total: 17, breakdown: expect.arrayContaining(["Mage Armor 13", "Haste +2", "Cover +2"])});
		expect(ui.getDerivedCopy().saves.dex.roll.advantage).toBe(1);
		ui.toggleItemEquipped("a");
		expect(ui.getDerivedCopy().ac.total).toBe(20);
		expect(ui.getDerivedCopy().castBlockReason).toMatch(/Chain Mail/);
		expect(ui.combat.getRestPatch({isLong: false}).activeEffects.map(it => it.type)).toEqual(["mageArmor", "custom"]);
		expect(ui.combat.getRestPatch({isLong: true})).toEqual({concentration: null, activeEffects: []});
	});

	it("Combines roll modifiers and applies exhaustion without healing when the maximum rises", () => {
		const ui = getUi({race: {name: "Tiefling", source: "PHB"}, hpMaxOverride: 41});
		for (const type of ["bless", "haste"]) ui.combat.setEffect({type, source: "Ally", duration: ""});
		ui.combat.setConditions(["poisoned"], 4);
		const d = ui.getDerivedCopy();
		expect(d.speed.walk).toBe(30);
		expect(d.hp).toMatchObject({max: 20, current: 20});
		expect(d.saves.dex.roll).toMatchObject({advantage: 0, isBlessed: true});
		expect(d.saves.con.roll).toMatchObject({advantage: -1, isBlessed: true});
		expect(d.skills.perception.roll).toMatchObject({advantage: -1, isBlessed: false});
		expect(d.passives.perception.total).toBe(5);
		expect(d.attacks[0].roll).toMatchObject({advantage: -1, isBlessed: true});
		ui.combat.setConditions(["grappled"], 0);
		expect(ui.getDerivedCopy().speed.walk).toBe(0);
		expect(ui.getDerivedCopy().hp).toMatchObject({max: 41, current: 20});
	});

	it("Rejects invalid combat fields and orphaned concentration effects on import", () => {
		const ui = getUi();
		ui.combat.setEffect({type: "custom", target: "speed", value: -5, source: "Terrain", duration: "1 round"});
		const state = ui.getStateCopy();
		expect(ui.getImportState(state)).toEqual(state);
		const [effect] = state.activeEffects;
		for (const raw of [
			{exhaustion: 7}, {conditions: ["burning"]}, {conditions: ["prone", "prone"]},
			{actionTimings: {unarmed: "unknown"}}, {concentration: {spellId: "x", name: "Bless", duration: "", dcs: [2]}},
			{activeEffects: [null]}, {activeEffects: [effect, effect]}, {activeEffects: [{...effect, target: "invalid"}]},
			{activeEffects: [{...effect, type: "bless", isLinked: true}]},
		]) expect(ui.getImportState(raw)).toBeNull();
	});

	it("Should ignore unavailable pins and reject malformed pin lists", () => {
		const ui = getUi({pinnedActions: ["feature:missing", "unarmed"]});
		expect(ui.getPinnedActions().map(it => it.name)).toEqual(["Unarmed Strike"]);
		for (const pinnedActions of ["unarmed", [""], [null], [{}], ["unarmed", "unarmed"]]) {
			expect(ui.getImportState({pinnedActions})).toBeNull();
		}
	});

	it("Should accept exports and default missing fields from older versions", () => {
		const ui = getUi({
			name: "A & B",
			pinnedActions: ["feature:custom:x", "unarmed"],
			customFeatures: [{id: "x", name: "Second Chance", uses: 2}],
			customModifiers: [{id: "y", target: "ac", value: 1}, {id: "z", target: "prof:skill", value: "stealth"}],
		});
		const {state} = ui.getSaveableState();
		expect(ui.getImportState(state)).toEqual(state);
		expect(ui.getImportState({name: "Old sheet"})).toMatchObject({name: "Old sheet", classes: [], customFeatures: [], pinnedActions: []});
	});

	it("Should reject malformed imports before changing the active character", () => {
		const ui = getUi();
		const before = ui.getStateCopy();
		for (const raw of [null, [], {}, {name: 123}, {classes: "Fighter"}, {classes: [null]}, {items: [1]}, {choices: {skill: "history"}}, {sources: [null]}]) {
			expect(ui.getImportState(raw)).toBeNull();
		}
		expect(ui.getStateCopy()).toEqual(before);
	});
});
