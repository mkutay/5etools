import "../../js/parser.js";
import "../../js/utils.js";
import "../../js/render.js";
import "../../js/utils-config.js";
import "../../js/utils-ui.js";
import "../../js/filter.js";
import "../../js/filter-classes.js";
import {CharSheetData} from "../../js/charsheet/charsheet-data.js";
import {CharSheetUi} from "../../js/charsheet/charsheet-ui.js";

const fighter = {
	name: "Fighter",
	source: "PHB",
	subclasses: [
		{name: "Battle Master", source: "PHB"},
		{name: "Rune Knight", source: "TCE"},
	],
};

describe("Character sheet pickers", () => {
	it("Should clear stale searches on open and discard canceled picks", async () => {
		const data = new CharSheetData();
		const picked = [];
		const modalFilter = {
			search: "Mage Hand",
			resetSearch () { this.search = ""; },
			resetSelection () { picked.length = 0; },
			async pGetUserSelection () {
				expect(this.search).toBe("");
				picked.push("Fire Bolt");
				return [];
			},
		};
		await data.pGetModalSelection({modalFilter});
		expect(picked).toEqual([]);
	});

	it("Should preserve the index of a feat chosen before an earlier slot", () => {
		const data = new CharSheetData();
		const race = {name: "Custom", source: "HB", feats: [{any: 2}]};
		data._lookups = {
			race: data._getLookup([race]),
			feat: data._getLookup([{name: "Skilled", source: "PHB", skillProficiencies: [{any: 3}]}]),
		};
		const ui = new CharSheetUi({data});
		const choices = {
			"race|feat|0": [null, "skilled|phb"],
			"race|feat|0|1|feat:skilled|phb|skill|0": ["athletics", "stealth", "survival"],
		};
		ui.setStateFrom({state: {race, choices}});
		expect(ui.getDerivedCopy().skills.stealth.profLevel).toBe(1);
	});

	it("Should offer enabled subclasses of an existing class without enabling that class for new picks", () => {
		const data = new CharSheetData();
		data._classes = [fighter];
		const sources = ["TCE"];
		expect(data.getModalFilterClasses({sources}).allData).toEqual([]);
		expect(data.getModalFilterClasses({sources, selectedClass: fighter}).allData).toEqual([
			{...fighter, subclasses: [fighter.subclasses[1]]},
		]);
		expect(data.getModalFilterClasses({sources}).allData).toEqual([]);
	});

	it("Should retain dependent choices when confirming the same race, background, and subclass", async () => {
		const race = {name: "Half-Elf", source: "PHB"};
		const background = {name: "Acolyte", source: "PHB"};
		const data = new CharSheetData();
		data._lookups = {
			race: data._getLookup([race, {name: "Human", source: "PHB"}]),
			background: data._getLookup([background]),
			class: data._getLookup([fighter]),
		};
		const getPick = name => [{name, values: {sourceJson: "PHB"}}];
		data.getModalFilterRaces = () => getPick(race.name);
		data.getModalFilterBackgrounds = () => getPick(background.name);
		data.pGetModalSelection = async ({modalFilter, selectedSubclass}) => selectedSubclass ? {subclass: selectedSubclass} : modalFilter;
		const ui = new CharSheetUi({data});
		const choices = {
			"race|ability|0": ["dex", "str"],
			"background|language|0": ["elvish", null],
			"class:f|subclass|optfeature|0": ["riposte|phb"],
		};
		ui.setStateFrom({state: {race, background, classes: [{id: "f", name: "Fighter", source: "PHB", level: 3, subclass: fighter.subclasses[0]}], choices}});
		await ui.pPickRace();
		await ui.pPickBackground();
		await ui.pPickSubclass("f");
		expect(ui.getStateCopy().choices).toEqual(choices);

		data.getModalFilterRaces = () => getPick("Human");
		await ui.pPickRace();
		expect(ui.getChoice("race|ability|0")).toEqual([]);
		expect(ui.getChoice("background|language|0")).toEqual(["elvish", null]);
	});
});
