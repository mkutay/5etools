import "../../js/parser.js";
import "../../js/utils.js";
import "../../js/render.js";
import "../../js/utils-config.js";
import "../../js/utils-ui.js";
import {CharSheetCreatures} from "../../js/charsheet/charsheet-creatures.js";
import {CharSheetCalc} from "../../js/charsheet/charsheet-calc.js";
import {CharSheetInitiative} from "../../js/charsheet/charsheet-initiative.js";
import {CharSheetPrerequisites} from "../../js/charsheet/charsheet-prerequisites.js";
import {CharSheetReference} from "../../js/charsheet/charsheet-reference.js";
import {CharSheetStore} from "../../js/charsheet/charsheet-store.js";
import {CharSheetUi} from "../../js/charsheet/charsheet-ui.js";

const wolf = {
	name: "Wolf",
	source: "MM",
	type: "beast",
	cr: "1/4",
	hp: {average: 11},
	ac: [{ac: 13}],
	str: 12,
	dex: 15,
	con: 12,
	speed: {walk: 40},
	skill: {stealth: "+4"},
};
const longsword = {name: "Longsword", source: "PHB", type: "M", weapon: true, dmg1: "1d8"};
const getUi = (overrides = {}) => {
	const data = {
		getClass: () => ({
			name: "Druid",
			source: "PHB",
			hd: {number: 1, faces: 8},
			classFeatures: [[], [{name: "Wild Shape", className: "Druid", classSource: "PHB", source: "PHB", level: 2}]],
			spellcastingAbility: "wis",
			casterProgression: "full",
			proficiency: ["wis", "int"],
		}),
		getItem: () => longsword,
		getRace: () => ({name: "Elf (Wood)", source: "PHB", speed: 35}),
	};
	const ui = new CharSheetUi({data});
	ui.setStateFrom({state: {
		name: "Moss",
		classes: [{id: "d", name: "Druid", source: "PHB", level: 5}],
		abilityBase: {str: 10, dex: 12, con: 14, int: 10, wis: 16, cha: 12},
		race: {name: "Elf (Wood)", source: "PHB"},
		items: [{id: "s", name: "Longsword", source: "PHB", quantity: 1, isEquipped: true}],
		hpCurrent: 27,
		creatures: [CharSheetCreatures.getCreature({mon: wolf, role: "form"})],
		...overrides,
	}});
	return ui;
};

describe("Reference page transfers", () => {
	it("Increments inventory without disturbing equipment or other copies", () => {
		const state = getUi().getStateCopy();
		const {patch} = CharSheetReference.getPatch({state, kind: "item", ent: longsword});
		expect(patch.items).toEqual([{...state.items[0], quantity: 2}]);
		expect(state.items[0].quantity).toBe(1);
		expect(CharSheetReference.getPatch({state, kind: "item", ent: {...longsword, _isItemGroup: true}}).error).toBeTruthy();
	});

	it("Saves a reference and selected class and prevents a second copy of a learned spell", () => {
		const state = getUi().getStateCopy();
		const ent = {name: "Goodberry", source: "PHB", entries: ["Spell text"]};
		const {patch} = CharSheetReference.getPatch({state, kind: "spell", ent, classId: "d"});
		expect(patch.spells).toEqual([{id: expect.any(String), name: "Goodberry", source: "PHB", isPrepared: false, classId: "d"}]);
		expect(CharSheetReference.getPatch({state: {...state, ...patch}, kind: "spell", ent}).error).toBeTruthy();
	});

	it("Keeps remote additions when a sheet tab changes another entry or switches characters", () => {
		const before = [{id: "a", state: {name: "A", spells: []}}, {id: "b", state: {name: "B"}}];
		const local = [{id: "a", state: {name: "Edited", spells: [{id: "a1"}]}}, before[1]];
		const stored = [{id: "a", state: {name: "A", spells: [{id: "a2"}]}}, {id: "b", state: {name: "B", items: [{id: "b1"}]}}];
		const merged = CharSheetStore.merge({before, local, stored});
		expect(merged[0].state).toEqual({name: "Edited", spells: [{id: "a1"}, {id: "a2"}]});
		expect(merged[1]).toEqual(stored[1]);
		expect(CharSheetStore.merge({before, local: [local[0]], stored: [stored[1]]})).toEqual([]);
	});

	it("Keeps an incoming item when the player equips the same stack in another tab", () => {
		const roster = (quantity, isEquipped) => [{id: "a", state: {items: [{id: "s", quantity, isEquipped}]}}];
		expect(CharSheetStore.merge({before: roster(1, false), local: roster(1, true), stored: roster(2, false)})).toEqual(roster(2, true));
	});
});

describe("Feat requirements", () => {
	const check = prerequisite => {
		const ui = getUi();
		return CharSheetPrerequisites.getResult({feat: {prerequisite}, state: ui.getStateCopy(), derived: ui.getDerivedCopy()});
	};

	it("Checks every requirement in an alternative and accepts any matching alternative", () => {
		expect(check([{level: 6}, {ability: [{wis: 13}, {int: 13}], spellcasting: true}])).toBe(true);
		expect(check([{level: 6}, {ability: [{str: 13}], spellcasting: true}])).toBe(false);
		expect(check([{level: {level: 4, class: {name: "Druid"}}, race: [{name: "elf", subrace: "wood"}]}])).toBe(true);
		expect(check([{race: [{name: "elf", subrace: "drow"}]}])).toBe(false);
		expect(check([{proficiency: [{armor: "heavy"}]}])).toBe(false);
	});

	it("Leaves campaign restrictions to the player", () => {
		expect(check([{campaign: ["Dragonlance"], level: 4}])).toBeNull();
		expect(check([{campaign: ["Dragonlance"], level: 10}])).toBe(false);
		expect(check([{campaign: ["Dragonlance"]}, {level: 3}])).toBe(true);
	});

	it("Can recheck an existing feat without counting its own benefits", () => {
		const ui = getUi();
		const feat = {name: "Power", source: "HB", ability: [{str: 3}], prerequisite: [{ability: [{str: 13}]}]};
		const data = {...ui.getData(), getFeat: () => feat};
		const state = {...ui.getStateCopy(), featsCustom: [{id: "x", name: feat.name, source: feat.source}]};
		const chosen = CharSheetCalc.getDerived({state, data});
		expect(chosen.abilities.str.total).toBe(13);
		const derived = CharSheetCalc.getDerived({state, data, ignoredFeatKey: chosen.feats[0].keyBase});
		expect(CharSheetPrerequisites.getResult({feat, state, derived})).toBe(false);
	});
});

describe("Bestiary and initiative", () => {
	it("Keeps companion and familiar hit points independent and rejects broken saves", () => {
		const ui = getUi();
		const state = ui.getStateCopy();
		const {patch} = CharSheetReference.getPatch({state, kind: "monster", ent: wolf, role: "familiar"});
		const [form, familiar] = patch.creatures;
		expect(familiar).toMatchObject({name: "Wolf", hpCurrent: 11, role: "familiar"});
		expect(ui.getImportState({...patch, wildShape: {id: familiar.id, hpCurrent: 1}})).toBeNull();
		expect(ui.getImportState({...patch, wildShape: {id: form.id, hpCurrent: 12}})).toBeNull();
		expect(ui.getImportState({creatures: [form, form]})).toBeNull();
		expect(ui.getImportState({creatures: [{...form, speed: {walk: "fast"}}]})).toBeNull();
		expect(ui.getImportState({name: "Old sheet"})).toMatchObject({creatures: [], wildShape: null});
	});

	it("Uses form abilities, AC, speed, HP and better skills, then restores the character", () => {
		const ui = getUi();
		const before = ui.getStateCopy();
		const {id} = before.creatures[0];
		expect(ui.doWildShape(id)).toBe(true);
		const d = ui.getDerivedCopy();
		expect(d.hp).toMatchObject({max: 11, current: 11});
		expect(d.abilities.str.total).toBe(12);
		expect(d.abilities.wis.total).toBe(16);
		expect(d.skills.stealth.total).toBe(4);
		expect(d.ac.total).toBe(13);
		expect(d.speed.walk).toBe(40);
		expect(d.castBlockReason).toContain("Wild Shape");
		expect(ui.doWildShape(id)).toBe(false);
		ui.doApplyDamage(5);
		ui.doApplyHealing(2);
		const restored = ui.getImportState(JSON.parse(JSON.stringify(ui.getStateCopy())));
		expect(restored.wildShape.hpCurrent).toBe(8);
		ui.setStateFrom({state: restored});
		ui.revertWildShape();
		expect(ui.getStateCopy()).toEqual({...before, resourcesSpent: {"class:d:wildShape": 1}});
		expect(ui.getDerivedCopy().hp.current).toBe(27);
		expect(ui.getDerivedCopy().abilities.str.total).toBe(10);
		expect(ui.getDerivedCopy().attacks.some(it => it.name === "Longsword")).toBe(true);
	});

	it("Absorbs temporary HP first, carries only excess damage over and prompts for one save", () => {
		const ui = getUi({hpTemp: 3, concentration: {spellId: "x", name: "Entangle", duration: "1 minute", dcs: []}});
		ui.doWildShape(ui.getStateCopy().creatures[0].id);
		ui.doApplyDamage(23);
		expect(ui.getStateCopy()).toMatchObject({wildShape: null, hpCurrent: 18, hpTemp: 0, concentration: {dcs: [11]}});
	});

	it("Respects limited uses and lets the player track the cost manually", () => {
		const ui = getUi({resourcesSpent: {"class:d:wildShape": 2}});
		const {id} = ui.getStateCopy().creatures[0];
		expect(ui.doWildShape(id)).toBe(false);
		expect(ui.doWildShape(id, {isSpend: false})).toBe(true);
		ui.setHpCurrent(0);
		expect(ui.getStateCopy()).toMatchObject({wildShape: null, hpCurrent: 27, resourcesSpent: {"class:d:wildShape": 2}});
	});

	it("Imports a tracker snapshot using the active form and the tracker's wound direction", () => {
		const ui = getUi({backstory: "Private notes"});
		ui.doWildShape(ui.getStateCopy().creatures[0].id);
		ui.doApplyDamage(4);
		const state = ui.getStateCopy();
		const derived = ui.getDerivedCopy();
		const player = CharSheetInitiative.getPlayer({state, derived, ix: 0, isInvertWoundDirection: true});
		expect(player).toMatchObject({name: "Moss", hpMax: 11, hpCurrent: 4, initiativeModifier: 2, stats: {armorClass: 13, dexScore: 15, stealth: 4}});
		expect(CharSheetInitiative.getPlayer({state, derived, ix: 0}).hpCurrent).toBe(7);
		expect(JSON.stringify(player)).not.toContain("Private notes");
		player.hpCurrent = 0;
		expect(ui.getDerivedCopy().hp.current).toBe(7);
	});
});
