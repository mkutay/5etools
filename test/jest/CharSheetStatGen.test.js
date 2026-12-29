import "../../js/parser.js";
import "../../js/utils.js";
import "../../js/render.js";
import "../../js/utils-config.js";
import "../../js/utils-ui.js";
import {CharSheetUi} from "../../js/charsheet/charsheet-ui.js";
import {StatGenUi} from "../../js/statgen/statgen-ui.js";

const getEditor = (state = {}, data = {}) => {
	const sheet = new CharSheetUi({data});
	sheet.setStateFrom({state});
	const editor = sheet.getStatGen();
	const setMode = mode => editor.ixActiveTab = editor.MODES.indexOf(mode);
	return {editor, sheet, setMode};
};

describe("Character sheet stat generator", () => {
	it("Should use the generator's point costs and keep manual scores when changing methods", () => {
		const {editor, sheet, setMode} = getEditor({abilityBase: {str: 17}, abilityBonusMisc: {str: 1}});
		setMode("pointbuy");
		expect(editor._pb_getPointsRemaining(editor.state)).toBe(27);
		editor.proxyAssignSimple("state", {pb_str: 15, pb_dex: 15, pb_con: 15});
		expect(editor._pb_getPointsRemaining(editor.state)).toBe(0);
		expect(sheet.getDerivedCopy().abilities.str).toMatchObject({base: 15, misc: 1, total: 16});
		setMode("manual");
		expect(sheet.getDerivedCopy().abilities.str).toMatchObject({base: 17, misc: 1, total: 18});
		setMode("pointbuy");
		expect(sheet.getStateCopy().abilityBase.dex).toBe(15);
		editor._doReset();
		expect(sheet.getStateCopy().abilityBase.dex).toBe(8);
		expect(sheet.getStateCopy().abilityBonusMisc.str).toBe(1);
	});

	it("Should keep sheet bonuses separate from the generated base and user bonus", () => {
		const race = {name: "Human", source: "PHB", ability: [{str: 1}]};
		const {editor, sheet} = getEditor({
			race,
			customModifiers: [{id: "x", target: "ability:str", value: 2}],
		}, {getRace: () => race});
		editor.state.manual_str_abilValue = 14;
		editor.state.common_str_user = -1;
		expect(sheet.getDerivedCopy().abilities.str).toMatchObject({base: 14, race: 1, misc: -1, total: 16, mod: 3});
		expect(sheet.getStateCopy().abilityBase.str).toBe(14);
	});

	it("Should swap array scores and recover an older sheet with reassigned scores", () => {
		const abilityBase = {str: 8, dex: 14, con: 13, int: 12, wis: 10, cha: 15};
		const {sheet, editor} = getEditor({abilityMethod: "array", abilityBase});
		expect(editor.getTotals().totals.array).toEqual(abilityBase);
		editor._assignScore("str", 1, "array");
		expect(sheet.getStateCopy().abilityBase).toEqual({...abilityBase, str: 14, dex: 8});
	});

	it("Should keep equal rolls distinct when restoring older sheets and saving new assignments", () => {
		const abilityRolls = [17, 15, 15, 12, 11, 11];
		const abilityBase = {str: 11, dex: 15, con: 11, int: 17, wis: 15, cha: 12};
		const {sheet, editor} = getEditor({abilityMethod: "rolled", abilityBase, abilityRolls});
		expect(editor.getTotals().totals.rolled).toEqual(abilityBase);
		editor._assignScore("str", 5, "rolled");
		const state = sheet.getStateCopy();
		expect(state.abilityGenerator.rollOrder).toEqual([5, 1, 4, 0, 2, 3]);
		const restored = getEditor(sheet.getImportState(state));
		expect(restored.editor.state.rolled_str_abilSelectedRollIx).toBe(5);
		expect(restored.editor.getTotals().totals.rolled).toEqual(abilityBase);
	});

	it("Should restore custom rules, rolls and drafts per character without writing during load", () => {
		const {editor, sheet, setMode} = getEditor();
		setMode("rolled");
		editor.state.rolled_formula = "3d6";
		editor._setRolls([16, 14, 14, 11, 9, 7].map(total => ({total})));
		expect(sheet.getStateCopy().abilityBase).toMatchObject({str: 16, cha: 7});
		setMode("pointbuy");
		editor.proxyAssignSimple("state", {pb_isCustom: true, pb_budget: 30, pb_str: 15});
		const first = sheet.getStateCopy();
		expect(sheet.getImportState(first)).toEqual(first);

		sheet.setStateFrom(sheet.getDefaultSaveableState(), true);
		expect(sheet.getSaveableState()).toEqual(sheet.getDefaultSaveableState());
		expect(editor.state).toMatchObject({pb_isCustom: false, pb_str: 8, pb_budget: 27, rolled_rolls: [], rolled_formula: "4d6dl1"});

		sheet.setStateFrom({state: first}, true);
		expect(sheet.getStateCopy()).toEqual(first);
		expect(editor.state).toMatchObject({pb_isCustom: true, pb_str: 15, pb_budget: 30, rolled_formula: "3d6"});
		editor.state.pb_isCustom = false;
		expect(editor.state.pb_budget).toBe(27);
		expect(sheet.getStateCopy().abilityGenerator.rules).toBeUndefined();
		setMode("rolled");
		expect(sheet.getStateCopy().abilityBase.str).toBe(16);
	});

	it("Should reject broken generator settings before loading the character", () => {
		const {sheet} = getEditor();
		for (const abilityGenerator of [{formula: 123}, {rules: []}, {rules: [[8, "free"]]}, {rollOrder: [0, 0, 1, 2, 3, 4]}, {manual: "scores"}]) {
			expect(sheet.getImportState({abilityGenerator})).toBeNull();
		}
	});

	it("Should keep standalone selections and bonuses independent of the sheet", () => {
		const editor = new StatGenUi({
			races: [{name: "Human", ability: [{str: 1}]}],
			backgrounds: [],
			feats: [],
			modalFilterRaces: {},
			modalFilterBackgrounds: {},
			modalFilterFeats: {},
		});
		editor.ixRace = 0;
		editor.state.common_str_user = 2;
		editor._assignScore("dex", 0, "array");
		editor._assignScore("str", 0, "array");
		expect(editor.getTotals().totals.array).toMatchObject({str: 18, dex: 0});
		expect(editor.state.array_dex_abilSelectedScoreIx).toBeNull();
	});
});
