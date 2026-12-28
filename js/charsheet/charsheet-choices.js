import {CharSheetConsts} from "./charsheet-consts.js";

/**
 * Converts the proficiency, ability score, feat, and spell structures found in 5etools data (races, classes,
 *   backgrounds, feats) into:
 *   - "grants", i.e. things the character always gets (e.g. an elf's Perception proficiency), and
 *   - "choice slots", i.e. things the player picks (e.g. "choose two skills").
 *
 * Every slot has a stable `key`; the player's picks are stored under that key in the character's `choices` state,
 *   as an array of values.
 *
 * Choice slot shape:
 *   {
 *     key: "race|skill|0",
 *     type: CharSheetConsts.CHOICE_TYPE_*,
 *     count: 2, // number of picks
 *     from: ["athletics", ...] | null, // allowed values; `null` means "any value of this type"
 *     sourceLabel: "Race: Half-Elf",
 *     label: "Skill Versatility", // optional
 *     amount: 1, // optional; ability score choices; bonus per pick
 *     weights: [2, 1], // optional; ability score choices; bonus for each pick, in order
 *     filterExpression: "level=0|class=Wizard", // optional; spell/feat/optional feature choices
 *     options: [{value, name}], // optional; explicit options (e.g. spell lists)
 *   }
 */
export class CharSheetChoiceUtil {
	static _getLanguagesAny () { return [...Parser.LANGUAGES_STANDARD, ...Parser.LANGUAGES_EXOTIC].map(it => it.toLowerCase()); }

	static getAllValues (type) {
		switch (type) {
			case CharSheetConsts.CHOICE_TYPE_ABILITY:
			case CharSheetConsts.CHOICE_TYPE_SAVE:
				return [...Parser.ABIL_ABVS];
			case CharSheetConsts.CHOICE_TYPE_SKILL:
			case CharSheetConsts.CHOICE_TYPE_EXPERTISE:
				return [...CharSheetConsts.SKILLS];
			case CharSheetConsts.CHOICE_TYPE_LANGUAGE:
				return this._getLanguagesAny();
			case CharSheetConsts.CHOICE_TYPE_TOOL:
				return [...CharSheetConsts.TOOLS_ALL];
			case CharSheetConsts.CHOICE_TYPE_WEAPON:
				return [...CharSheetConsts.WEAPON_PROFS];
			case CharSheetConsts.CHOICE_TYPE_ARMOR:
				return [...CharSheetConsts.ARMOR_PROFS];
			case CharSheetConsts.CHOICE_TYPE_SKILL_TOOL_LANGUAGE:
				return [
					...this._getPrefixed("skill", CharSheetConsts.SKILLS),
					...this._getPrefixed("tool", CharSheetConsts.TOOLS_ALL),
					...this._getPrefixed("language", this._getLanguagesAny()),
				];
			default: return [];
		}
	}

	static _getPrefixed (prefix, arr) { return arr.map(it => `${prefix}:${it}`); }

	static getDisplayValue (type, value) {
		if (value == null) return "";
		switch (type) {
			case CharSheetConsts.CHOICE_TYPE_ABILITY:
			case CharSheetConsts.CHOICE_TYPE_SAVE:
				return Parser.attAbvToFull(value);
			case CharSheetConsts.CHOICE_TYPE_SKILL_TOOL_LANGUAGE: {
				const [kind, ...rest] = value.split(":");
				return `${rest.join(":").toTitleCase()} (${kind})`;
			}
			case CharSheetConsts.CHOICE_TYPE_WEAPON:
				return value.split("|")[0].toTitleCase();
			case CharSheetConsts.CHOICE_TYPE_SPELL:
			case CharSheetConsts.CHOICE_TYPE_FEAT:
			case CharSheetConsts.CHOICE_TYPE_OPTIONAL_FEATURE:
				return value.split("|")[0].toTitleCase();
			default:
				return `${value}`.toTitleCase();
		}
	}

	/* -------------------------------------------- */

	// region Proficiencies

	/** Keys which represent "pick N from a pool", mapped to that pool (`null` meaning "resolve at pick time"). */
	static _getPoolForAnyKey (type, key) {
		switch (key) {
			case "any": {
				if (type === CharSheetConsts.CHOICE_TYPE_EXPERTISE) return null;
				return this.getAllValues(type);
			}
			case "anyStandard": return Parser.LANGUAGES_STANDARD.map(it => it.toLowerCase());
			case "anyExotic": return Parser.LANGUAGES_EXOTIC.map(it => it.toLowerCase());
			case "anyArtisansTool": return [...CharSheetConsts.TOOLS_ARTISAN];
			case "anyGamingSet": return [...CharSheetConsts.TOOLS_GAMING_SET];
			case "anyMusicalInstrument": return [...CharSheetConsts.TOOLS_MUSICAL_INSTRUMENT];
			case "anyProficientSkill": return null;
			case "anySkill": return this._getPrefixed("skill", CharSheetConsts.SKILLS);
			case "anyTool": return this._getPrefixed("tool", CharSheetConsts.TOOLS_ALL);
			case "anyLanguage": return this._getPrefixed("language", this._getLanguagesAny());
			default: return undefined;
		}
	}

	static normalizeProficiencyValue (type, value) {
		if (value == null) return null;
		if (typeof value === "object") {
			if (value.optional) return null;
			value = value.proficiency;
			if (value == null) return null;
		}
		value = `${value}`.trim();

		// e.g. `"{@item longsword|phb|longswords}"`
		const mTag = /^{@item ([^|}]+)(?:\|([^|}]*))?[^}]*}$/i.exec(value);
		if (mTag) {
			const name = mTag[1].toLowerCase();
			if (type === CharSheetConsts.CHOICE_TYPE_ARMOR && name === "shield") return "shield";
			if (type === CharSheetConsts.CHOICE_TYPE_WEAPON) return `${name}|${(mTag[2] || Parser.SRC_PHB).toLowerCase()}`;
			return name;
		}

		// Free text, e.g. "three musical instruments of your choice"; these are handled by the structured data instead
		if (value.includes("{@") || value.split(" ").length > 4) return null;

		value = value.toLowerCase();
		if (type === CharSheetConsts.CHOICE_TYPE_WEAPON && !CharSheetConsts.WEAPON_PROFS.includes(value) && !value.includes("|")) return `${value}|${Parser.SRC_PHB.toLowerCase()}`;
		return value;
	}

	/**
	 * @param {?Array} profs A 5etools proficiency array, e.g. `race.skillProficiencies`.
	 *   Multiple entries are alternatives ("X or Y"), which are merged into a single choice.
	 * @param {string} type
	 * @param {string} keyBase
	 * @param {string} sourceLabel
	 * @return {{grants: Array<string>, slots: Array<object>}}
	 */
	static getProficiencyMeta ({profs, type, keyBase, sourceLabel}) {
		const out = {grants: [], slots: []};
		if (!profs?.length) return out;

		const sets = profs.filter(it => it && typeof it === "object" && !it.optional);
		if (!sets.length) return out;

		if (sets.length === 1) {
			this._getProficiencyMeta_mutSet({out, set: sets[0], type, keyBase, sourceLabel});
			return out;
		}

		// Alternatives, e.g. a monk's "artisan's tools or musical instrument": a single pick from everything on offer
		const pool = new Set();
		let count = 1;
		sets.forEach(set => {
			const tmp = {grants: [], slots: []};
			this._getProficiencyMeta_mutSet({out: tmp, set, type, keyBase, sourceLabel});
			tmp.grants.forEach(it => pool.add(it));
			tmp.slots.forEach(slot => (slot.from || this.getAllValues(type)).forEach(it => pool.add(it)));
			count = Math.max(count, tmp.grants.length + tmp.slots.map(it => it.count).sum());
		});
		out.slots.push({
			key: `${keyBase}|${type}|alt`,
			type,
			count,
			from: [...pool],
			sourceLabel,
		});
		return out;
	}

	static _getProficiencyMeta_mutSet ({out, set, type, keyBase, sourceLabel}) {
		let ixSlot = 0;
		const getKey = () => `${keyBase}|${type}|${ixSlot++}`;

		Object.entries(set)
			.forEach(([k, v]) => {
				if (k === "other" || v === false || v == null) return;

				if (k === "choose") {
					[v].flat().forEach(choose => {
						const from = (choose.from || [])
							.map(it => {
								const pool = this._getPoolForAnyKey(type, it);
								if (pool) return pool;
								return this.normalizeProficiencyValue(type, it);
							})
							.flat()
							.filter(Boolean);
						if (!from.length) return;
						out.slots.push({key: getKey(), type, count: choose.count || 1, from: from.unique(), sourceLabel});
					});
					return;
				}

				const pool = this._getPoolForAnyKey(type, k);
				if (pool !== undefined) {
					out.slots.push({key: getKey(), type, count: typeof v === "number" ? v : 1, from: pool, sourceLabel});
					return;
				}

				const norm = this.normalizeProficiencyValue(type, k);
				if (norm) out.grants.push(norm);
			});
	}

	/** Parse string-array style proficiencies, as found in e.g. `class.startingProficiencies.weapons`. */
	static getProficiencyGrantsFromStrings ({strs, type}) {
		return (strs || [])
			.map(it => this.normalizeProficiencyValue(type, it))
			.filter(Boolean);
	}

	// endregion

	/* -------------------------------------------- */

	// region Ability scores

	/**
	 * @param {?Array} abilitySets e.g. `race.ability`. Multiple entries are alternatives.
	 * @param {number} ixSet Index of the chosen alternative.
	 * @param {string} keyBase
	 * @param {string} sourceLabel
	 * @param {boolean} isTashas If "Customizing Your Origin" (TCE) is in use; all bonuses become free picks.
	 * @return {{bonuses: Object<string, number>, slots: Array<object>}}
	 */
	static getAbilityMeta ({abilitySets, ixSet = 0, keyBase, sourceLabel, isTashas = false}) {
		const out = {bonuses: {}, slots: []};
		const set = abilitySets?.[ixSet] || abilitySets?.[0];
		if (!set) return out;

		if (isTashas) {
			const weights = [];
			Parser.ABIL_ABVS.forEach(ab => { if (set[ab]) weights.push(set[ab]); });
			if (set.choose?.weighted) weights.push(...set.choose.weighted.weights);
			else if (set.choose) weights.push(...[...new Array(set.choose.count || 1)].map(() => set.choose.amount || 1));
			if (!weights.length) return out;

			out.slots.push({
				key: `${keyBase}|ability|tashas`,
				type: CharSheetConsts.CHOICE_TYPE_ABILITY,
				count: weights.length,
				weights: weights.sort(SortUtil.ascSort).reverse(),
				from: [...Parser.ABIL_ABVS],
				sourceLabel,
				label: "Customizing Your Origin",
			});
			return out;
		}

		Parser.ABIL_ABVS.forEach(ab => { if (set[ab]) out.bonuses[ab] = set[ab]; });

		if (set.choose?.weighted) {
			out.slots.push({
				key: `${keyBase}|ability|0`,
				type: CharSheetConsts.CHOICE_TYPE_ABILITY,
				count: set.choose.weighted.weights.length,
				weights: [...set.choose.weighted.weights],
				from: [...set.choose.weighted.from],
				sourceLabel,
			});
		} else if (set.choose) {
			out.slots.push({
				key: `${keyBase}|ability|0`,
				type: CharSheetConsts.CHOICE_TYPE_ABILITY,
				count: set.choose.count || 1,
				amount: set.choose.amount || 1,
				from: [...set.choose.from],
				sourceLabel,
			});
		}

		return out;
	}

	/** Apply the picks made for an ability score choice slot. */
	static getAbilityBonusesFromSlot (slot, picks) {
		const out = {};
		(picks || []).slice(0, slot.count).forEach((ab, i) => {
			if (!ab) return;
			const amount = slot.weights ? slot.weights[i] : (slot.amount || 1);
			out[ab] = (out[ab] || 0) + amount;
		});
		return out;
	}

	// endregion

	/* -------------------------------------------- */

	// region Feats

	/**
	 * @param {?Array} feats e.g. `race.feats` (`[{"any": 1}]` for a variant human).
	 * @return {{grants: Array<string>, slots: Array<object>}}
	 */
	static getFeatMeta ({feats, keyBase, sourceLabel}) {
		const out = {grants: [], slots: []};
		if (!feats?.length) return out;

		let ixSlot = 0;
		const set = feats[0];
		Object.entries(set)
			.forEach(([k, v]) => {
				if (!v) return;
				if (k === "any") {
					out.slots.push({key: `${keyBase}|feat|${ixSlot++}`, type: CharSheetConsts.CHOICE_TYPE_FEAT, count: v, from: null, sourceLabel});
					return;
				}
				if (k === "anyFromCategory") {
					out.slots.push({
						key: `${keyBase}|feat|${ixSlot++}`,
						type: CharSheetConsts.CHOICE_TYPE_FEAT,
						count: v.count || 1,
						from: null,
						filterExpression: `category=${[v.category].flat().join(";")}`,
						sourceLabel,
					});
					return;
				}
				out.grants.push(k.toLowerCase());
			});

		return out;
	}

	// endregion

	/* -------------------------------------------- */

	// region Spells

	static _getRechargeLabel (path) {
		const [type, amount] = path;
		switch (type) {
			case "daily": return `${amount}/day`;
			case "rest": return `${amount}/rest`;
			case "restLong": return `${amount}/long rest`;
			case "will": return "at will";
			case "ritual": return "ritual";
			case "resource": return amount ? `${amount} resource` : "resource";
			default: return null;
		}
	}

	/**
	 * @param {?Array} additionalSpells 5etools `additionalSpells`. Multiple entries are alternatives (e.g. Magic Initiate).
	 * @param {number} level Level used to unlock spells; character level for races/backgrounds/feats, otherwise class level.
	 * @param {object} choices The character's choices state, used to resolve the chosen alternative.
	 * @return {{spells: Array<object>, slots: Array<object>, ability: ?string}}
	 */
	static getAdditionalSpellsMeta ({additionalSpells, keyBase, sourceLabel, level, choices}) {
		const out = {spells: [], slots: [], ability: null};
		if (!additionalSpells?.length) return out;

		let ixSet = 0;
		if (additionalSpells.length > 1) {
			const keySet = `${keyBase}|spellSet`;
			out.slots.push({
				key: keySet,
				type: CharSheetConsts.CHOICE_TYPE_SPELL_SET,
				count: 1,
				from: additionalSpells.map((_, i) => `${i}`),
				options: additionalSpells.map((it, i) => ({value: `${i}`, name: it.name || `Option ${i + 1}`})),
				sourceLabel,
			});
			const picked = choices?.[keySet]?.[0];
			if (picked == null) return out;
			ixSet = Number(picked);
		}

		const set = additionalSpells[ixSet];
		if (!set) return out;

		if (typeof set.ability === "string") out.ability = set.ability;
		else if (set.ability?.choose?.length) {
			// e.g. "Intelligence, Wisdom, or Charisma is your spellcasting ability for these spells (choose when you select this race)"
			const key = `${keyBase}|spellAbility`;
			out.slots.push({
				key,
				type: CharSheetConsts.CHOICE_TYPE_SPELLCASTING_ABILITY,
				count: 1,
				from: [...set.ability.choose],
				options: set.ability.choose.map(ab => ({value: ab, name: Parser.attAbvToFull(ab)})),
				sourceLabel,
			});
			out.ability = choices?.[key]?.[0] || null;
		}

		let ixSlot = 0;
		["known", "prepared", "innate"].forEach(prop => {
			Object.entries(set[prop] || {})
				.forEach(([lvlKey, val]) => {
					if (lvlKey !== "_") {
						const lvlRequired = Number(lvlKey);
						if (isNaN(lvlRequired) || lvlRequired > level) return;
					}
					this._getAdditionalSpellsMeta_walk({
						out,
						val,
						path: [],
						onSpell: (str, path) => {
							const [uid, suffix] = str.split("#");
							const castAtLevel = suffix && !isNaN(Number(suffix)) ? Number(suffix) : null;
							// Granted spells are always available; they never need to be prepared
							out.spells.push({
								uid: uid.trim().toLowerCase(),
								grantType: prop,
								recharge: this._getRechargeLabel(path),
								castAtLevel,
								sourceLabel,
							});
						},
						onChoose: (choose, path) => {
							const slot = {
								key: `${keyBase}|spell|${prop}|${lvlKey}|${ixSlot++}`,
								type: CharSheetConsts.CHOICE_TYPE_SPELL,
								count: choose.count || 1,
								from: null,
								sourceLabel,
								recharge: this._getRechargeLabel(path),
							};
							if (typeof choose.choose === "string") slot.filterExpression = choose.choose;
							else if (choose.choose?.from) slot.from = choose.choose.from.map(it => it.split("#")[0].toLowerCase());
							out.slots.push(slot);
						},
					});
				});
		});

		// Make chosen spells available, as per fixed spells
		out.slots
			.filter(slot => slot.type === CharSheetConsts.CHOICE_TYPE_SPELL)
			.forEach(slot => {
				(choices?.[slot.key] || []).forEach(uid => {
					out.spells.push({uid, grantType: "chosen", recharge: slot.recharge, castAtLevel: null, sourceLabel});
				});
			});

		return out;
	}

	static _getAdditionalSpellsMeta_walk ({out, val, path, onSpell, onChoose}) {
		if (val == null) return;
		if (typeof val === "string") return onSpell(val, path);
		if (val instanceof Array) return val.forEach(it => this._getAdditionalSpellsMeta_walk({out, val: it, path, onSpell, onChoose}));
		if (typeof val !== "object") return;
		if (val.all) return; // "Expanded" spell lists do not grant spells
		if (val.choose) return onChoose(val, path);
		Object.entries(val)
			.forEach(([k, v]) => this._getAdditionalSpellsMeta_walk({out, val: v, path: [...path, k], onSpell, onChoose}));
	}

	// endregion

	/* -------------------------------------------- */

	// region Optional features (fighting styles, invocations, metamagic, ...)

	/** Number of options available at a class level, from an `optionalfeatureProgression` entry. */
	static getOptionalFeatureCount (progression, level) {
		if (progression instanceof Array) return progression[Math.min(level, progression.length) - 1] || 0;
		const lvl = Object.keys(progression || {})
			.map(Number)
			.filter(it => it <= level)
			.sort(SortUtil.ascSort)
			.last();
		return lvl ? progression[lvl] : 0;
	}

	static getOptionalFeatureSlots ({optionalfeatureProgression, level, keyBase, sourceLabel}) {
		return (optionalfeatureProgression || [])
			.map((prog, i) => {
				const count = this.getOptionalFeatureCount(prog.progression, level);
				if (!count) return null;
				return {
					key: `${keyBase}|optfeature|${i}`,
					type: CharSheetConsts.CHOICE_TYPE_OPTIONAL_FEATURE,
					count,
					from: null,
					filterExpression: `feature type=${prog.featureType.join(";")}`,
					featureTypes: [...prog.featureType],
					sourceLabel,
					label: prog.name,
				};
			})
			.filter(Boolean);
	}

	// endregion
}
