/** Each prerequisite block is an alternative. Within a block all requirements must hold.
 * A null result leaves a table-specific or unrecognized requirement for the player to check.
 */
export class CharSheetPrerequisites {
	static _all (results) { return results.includes(false) ? false : results.includes(null) ? null : true; }
	static _any (results) { return results.includes(true) ? true : results.includes(null) ? null : false; }
	static _equals (a, b) { return a?.toLowerCase() === b?.toLowerCase(); }

	static getResult ({feat, state, derived}) {
		if (!feat?.prerequisite?.length) return true;
		return this._any(feat.prerequisite.map(group => this._all(
			Object.entries(group).map(([key, value]) => this._check({key, value, derived, state})),
		)));
	}

	static _check ({key, value, derived, state}) {
		switch (key) {
			case "level": {
				if (!value.class) return derived.totalLevel >= (value.level ?? value);
				return (state.classes || []).some(it => this._equals(it.name, value.class.name) && it.level >= value.level);
			}
			case "ability": return value.some(option => Object.entries(option).every(([ab, min]) => derived.abilities[ab]?.total >= min));
			case "race": return value.some(({name, subrace}) => {
				if (name === "small race") return derived.size === Parser.SZ_SMALL;
				const race = derived.raceName || "";
				if (subrace) return this._equals(race, `${name} (${subrace})`) || this._equals(race, `${subrace} ${name}`);
				return this._equals(name, race) || this._equals(name, race.split(" (")[0]);
			});
			case "background": return value.some(it => this._equals(derived.backgroundName, it.name));
			case "spellcastingFeature": return !!derived.spellcasting.casters.length;
			case "spellcasting":
			case "spellcasting2020": return !!derived.spellcasting.casters.length || derived.spells.some(it => it.isGranted);
			case "proficiency": return this._any(value.map(option => this._all(Object.entries(option).map(([type, requirement]) => {
				if (type === "armor") return derived.proficiencies.armor.some(it => this._equals(it.value, requirement));
				if (type === "weapon" || type === "weaponGroup") {
					const weapons = derived.proficiencies.weapons;
					if (weapons.some(it => this._equals(it.value, requirement))) return true;
					// Individual weapon grants do not necessarily cover the whole category.
					return type === "weapon" && weapons.some(it => !["simple", "martial"].includes(it.value)) ? null : false;
				}
				return null;
			}))));
			case "feat": return this._any(value.map(uid => {
				const [name, source, variant] = uid.split("|");
				const found = derived.feats.some(it => this._equals(name, it.name) && (!source || this._equals(source, it.source)));
				return found && variant ? null : found;
			}));
			default: return null;
		}
	}

	static getLabel (result) {
		return result == null ? "Check prerequisites" : result ? "Prerequisites met" : "Prerequisites unmet";
	}

	static async pConfirm ({feat, state, derived, isPreview = false}) {
		const result = this.getResult({feat, state, derived});
		if (result && !isPreview) return true;
		const rules = Renderer.utils.prerequisite.getHtml(feat.prerequisite);
		const status = rules ? this.getLabel(result) : "No prerequisites";
		return InputUiUtil.pGetUserBoolean({
			title: `${feat.name} — ${status}`,
			htmlDescription: `<div class="ve-mb-2">${rules}</div>${isPreview ? `Add this as an extra feat for ${(state.name || "this character").qq()}? This leaves level-up choices unchanged.` : "Use this feat anyway if your table allows it."}`,
			textYes: result ? "Add Feat" : "Add Anyway",
			textNo: "Cancel",
		});
	}
}
