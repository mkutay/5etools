import {CharSheetCalc} from "./charsheet-calc.js";
import {CharSheetReference} from "./charsheet-reference.js";
import {CharSheetStore} from "./charsheet-store.js";

/** Copy only player-facing tracker values. No sheet state or storage IDs go into an encounter. */
export class CharSheetInitiative {
	static getPlayer ({state, derived, ix, isInvertWoundDirection}) {
		const stats = {
			armorClass: derived.ac.total,
			passivePerception: derived.passives.perception.total,
			speed: derived.speed.walk,
			initiative: derived.initiative.total,
			spellDc: derived.spellcasting.casters[0]?.saveDc,
		};
		for (const ab of Parser.ABIL_ABVS) {
			stats[`${ab}Score`] = derived.abilities[ab].total;
			stats[`${ab}Bonus`] = derived.abilities[ab].mod;
			stats[`${ab}Save`] = derived.saves[ab].total;
		}
		for (const [skill, meta] of Object.entries(derived.skills)) stats[skill.toCamelCase()] = meta.total;
		return {
			name: state.name?.trim() || `Unnamed ${ix + 1}`,
			hpMax: derived.hp.max,
			hpCurrent: isInvertWoundDirection ? derived.hp.max - derived.hp.current : derived.hp.current,
			initiativeModifier: derived.initiative.total,
			advantage: derived.initiative.roll.advantage,
			stats,
		};
	}

	static async pSelect ({isInvertWoundDirection, isRollInit}) {
		const {characters} = await CharSheetStore.pGetRoster();
		if (!characters.length) {
			await CharSheetReference.pShowEmpty();
			return [];
		}
		const selected = await InputUiUtil.pGetUserMultipleChoice({
			title: "Add Saved Characters",
			htmlDescription: `<div class="ve-mb-2">Add copies to this encounter. Changes here stay on the DM Screen. ${isRollInit ? "Initiative will be rolled." : "Enter initiative manually."}</div>`,
			values: characters,
			fnDisplay: (it, ix) => CharSheetStore.getLabel(it, ix).qq(),
			min: 1,
			isSearchable: characters.length > 8,
			searchLabel: "Search saved characters",
			modalOpts: {isMaxWidth640p: true},
			buttonText: "Add to Tracker",
		});
		if (!selected?.length) return [];
		const data = await CharSheetReference.pGetData();
		return selected.map(ix => {
			const {state} = characters[ix];
			return this.getPlayer({state, ix, isInvertWoundDirection, derived: CharSheetCalc.getDerived({state, data})});
		});
	}
}
