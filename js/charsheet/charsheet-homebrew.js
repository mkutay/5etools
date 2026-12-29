import {CharSheetConsts} from "./charsheet-consts.js";
import {CharSheetChoiceUtil} from "./charsheet-choices.js";
import {CharSheetResources} from "./charsheet-resources.js";

/**
 * Homebrew/custom content which the player types in themselves, for anything not in the loaded data:
 * - modifiers: "+1 to AC", "resistance to fire", "proficiency in Stealth", ... applied everywhere on the sheet.
 * - features: named features, optionally with limited uses.
 * - attacks: weapons/abilities which are not items in the data, with a worked-out attack bonus.
 * - items (in `state.items`, with `isCustom`) and spells (in `state.spells`, with `isCustom`).
 *
 * (Homebrew *files*, as used across the site, are loaded through the site's homebrew manager instead, and work like
 *   any other source.)
 */
export class CharSheetHomebrew {
	static KIND_NUMBER = "number";
	static KIND_SELECT = "select";
	static KIND_TEXT = "text";

	/**
	 * What a modifier can change. `id` is stored on the modifier as `target`; `kind` is the type of its `value`.
	 * For `select` targets, `values`/`fnDisplay` give the options.
	 */
	static getModifierGroups () {
		const getValueName = (type, value) => CharSheetChoiceUtil.getDisplayValue(type, value);
		return [
			{
				name: "Ability Scores",
				targets: Parser.ABIL_ABVS.map(ab => ({id: `ability:${ab}`, name: Parser.attAbvToFull(ab), kind: this.KIND_NUMBER})),
			},
			{
				name: "Combat",
				targets: [
					{id: "ac", name: "Armor Class", kind: this.KIND_NUMBER},
					{id: "initiative", name: "Initiative", kind: this.KIND_NUMBER},
					{id: "speed", name: "Speed (ft.)", kind: this.KIND_NUMBER},
					{id: "hpMax", name: "Hit point maximum", kind: this.KIND_NUMBER},
					{id: "hpPerLevel", name: "Hit points per level", kind: this.KIND_NUMBER},
					{id: "attack", name: "Weapon attack rolls", kind: this.KIND_NUMBER},
					{id: "damage", name: "Weapon damage rolls", kind: this.KIND_NUMBER},
					{id: "spellAttack", name: "Spell attack rolls", kind: this.KIND_NUMBER},
					{id: "spellDc", name: "Spell save DC", kind: this.KIND_NUMBER},
				],
			},
			{
				name: "Saving Throws",
				targets: [
					{id: "save:all", name: "All saving throws", kind: this.KIND_NUMBER},
					...Parser.ABIL_ABVS.map(ab => ({id: `save:${ab}`, name: `${Parser.attAbvToFull(ab)} saving throws`, kind: this.KIND_NUMBER})),
				],
			},
			{
				name: "Skills",
				targets: [
					{id: "skill:all", name: "All ability checks (skills)", kind: this.KIND_NUMBER},
					...CharSheetConsts.SKILLS.map(skill => ({id: `skill:${skill}`, name: skill.toTitleCase(), kind: this.KIND_NUMBER})),
					{id: "passive:perception", name: "Passive Perception", kind: this.KIND_NUMBER},
				],
			},
			{
				name: "Proficiencies",
				targets: [
					{id: "prof:save", name: "Saving throw proficiency", kind: this.KIND_SELECT, values: [...Parser.ABIL_ABVS], fnDisplay: ab => Parser.attAbvToFull(ab)},
					{id: "prof:skill", name: "Skill proficiency", kind: this.KIND_SELECT, values: [...CharSheetConsts.SKILLS], fnDisplay: it => it.toTitleCase()},
					{id: "prof:expertise", name: "Skill expertise", kind: this.KIND_SELECT, values: [...CharSheetConsts.SKILLS], fnDisplay: it => it.toTitleCase()},
					{id: "prof:armor", name: "Armor proficiency", kind: this.KIND_SELECT, values: [...CharSheetConsts.ARMOR_PROFS], fnDisplay: it => getValueName(CharSheetConsts.CHOICE_TYPE_ARMOR, it)},
					{id: "prof:weapon", name: "Weapon proficiency", kind: this.KIND_TEXT, placeholder: "simple, martial, or a weapon name"},
					{id: "prof:tool", name: "Tool proficiency", kind: this.KIND_TEXT, placeholder: "e.g. thieves' tools"},
					{id: "prof:language", name: "Language", kind: this.KIND_TEXT, placeholder: "e.g. Elvish"},
				],
			},
			{
				name: "Defenses & Senses",
				targets: [
					{id: "resist", name: "Damage resistance", kind: this.KIND_SELECT, values: [...Parser.DMG_TYPES], fnDisplay: it => it.toTitleCase()},
					{id: "immune", name: "Damage immunity", kind: this.KIND_SELECT, values: [...Parser.DMG_TYPES], fnDisplay: it => it.toTitleCase()},
					{id: "vulnerable", name: "Damage vulnerability", kind: this.KIND_SELECT, values: [...Parser.DMG_TYPES], fnDisplay: it => it.toTitleCase()},
					{id: "conditionImmune", name: "Condition immunity", kind: this.KIND_SELECT, values: [...Parser.CONDITIONS], fnDisplay: it => it.toTitleCase()},
					{id: "sense", name: "Sense", kind: this.KIND_TEXT, placeholder: "e.g. Darkvision 60 ft."},
				],
			},
		];
	}

	static _TARGETS_BY_ID = null;

	static getModifierTarget (id) {
		this._TARGETS_BY_ID ||= Object.fromEntries(this.getModifierGroups().flatMap(group => group.targets.map(target => [target.id, target])));
		return this._TARGETS_BY_ID[id] || null;
	}

	/** e.g. "+1 Armor Class", "Damage resistance: Fire". */
	static getModifierDescription (modifier) {
		const target = this.getModifierTarget(modifier.target);
		if (!target) return modifier.target;
		if (target.kind === this.KIND_NUMBER) return `${UiUtil.intToBonus(Number(modifier.value) || 0)} ${target.name}`;
		const valueName = target.fnDisplay ? target.fnDisplay(modifier.value) : `${modifier.value ?? ""}`;
		return `${target.name}: ${valueName}`;
	}

	/** Enabled modifiers, with valid values. */
	static getActiveModifiers (state) {
		return (state.customModifiers || [])
			.filter(it => it && it.isEnabled !== false && this.getModifierTarget(it.target))
			.filter(it => {
				const target = this.getModifierTarget(it.target);
				if (target.kind === this.KIND_NUMBER) return Number.isFinite(Number(it.value)) && Number(it.value) !== 0;
				return `${it.value ?? ""}`.trim() !== "";
			});
	}

	/* -------------------------------------------- */

	static ATTACK_ABILITY_NONE = "none";
	static ATTACK_ABILITY_SPELL = "spell";
	static ATTACK_ABILITY_FINESSE = "finesse";

	static getAttackAbilityOptions () {
		return [
			...Parser.ABIL_ABVS,
			this.ATTACK_ABILITY_FINESSE,
			this.ATTACK_ABILITY_SPELL,
			this.ATTACK_ABILITY_NONE,
		];
	}

	static getAttackAbilityName (ab) {
		switch (ab) {
			case this.ATTACK_ABILITY_FINESSE: return "Strength or Dexterity (higher)";
			case this.ATTACK_ABILITY_SPELL: return "Spellcasting ability";
			case this.ATTACK_ABILITY_NONE: return "None";
			default: return Parser.attAbvToFull(ab);
		}
	}

	/* -------------------------------------------- */

	static getRechargeOptions () {
		return [CharSheetResources.RECHARGE_SHORT, CharSheetResources.RECHARGE_LONG, CharSheetResources.RECHARGE_NONE];
	}

	static _RE_PREVIEW_REFERENCE = /^\{@(?:spell|item|feat|condition|skill|language|sense|race|class|background|action) [\p{L}\d .'’(),:+/&-]+(?:\|[\w-]+)?\}$/u;

	/** Keep player text literal in the renderer, except for explicit 5etools references in descriptions. */
	static _getPreviewText (str, {isDescription = false} = {}) {
		const escape = part => part.qq().replaceAll("{", "&#123;").replaceAll("}", "&#125;");
		if (!isDescription) return escape(`${str}`);

		return Renderer.splitByTags(str)
			.map(part => this._RE_PREVIEW_REFERENCE.test(part) ? part : escape(part))
			.join("");
	}

	static getPreviewEntry ({name, kind, details = [], text = ""}) {
		const summary = [`Homebrew ${kind}`, ...details].filter(Boolean).join(" · ");
		return {
			type: "entries",
			name: this._getPreviewText(name),
			entries: [
				`{@i ${this._getPreviewText(summary)}}`,
				...`${text ?? ""}`.split(/\r?\n/).filter(Boolean).map(line => this._getPreviewText(line, {isDescription: true})),
			],
		};
	}

	static getFeatureEntry (feature) {
		const uses = Math.round(Number(feature.uses));
		const recharge = CharSheetResources.RECHARGE_TO_FULL[feature.recharge || CharSheetResources.RECHARGE_LONG];
		return this.getPreviewEntry({
			name: feature.name || "Custom feature",
			kind: "feature",
			details: uses > 0 ? [`${uses} use${uses === 1 ? "" : "s"}`, recharge] : [],
			text: feature.text || "",
		});
	}

	/** Blank entries for the custom content editors. */
	static getNewModifier () { return {id: CryptUtil.uid(), label: "", target: "ac", value: 1, isEnabled: true}; }
	static getNewFeature () { return {id: CryptUtil.uid(), name: "", text: "", uses: null, recharge: CharSheetResources.RECHARGE_LONG}; }
	static getNewAttack () {
		return {id: CryptUtil.uid(), name: "", ability: "str", isProficient: true, attackBonus: 0, damage: "1d6", isAddAbilityToDamage: true, damageType: "", range: "", notes: ""};
	}
	static getNewItem () { return {id: CryptUtil.uid(), isCustom: true, name: "", source: "", quantity: 1, weight: 0, valueGp: 0, notes: "", isEquipped: false, isAttuned: false}; }
	static getNewSpell () { return {id: CryptUtil.uid(), isCustom: true, name: "", source: "", level: 0, notes: "", isPrepared: false, isConcentration: false, isRitual: false, classId: null}; }
}
