/**
 * Limited-use features ("resources"), e.g. a barbarian's rages, or a fighter's Second Wind.
 *
 * 5etools data describes what a feature does, but not how many times it can be used, so the common ones are listed
 *   here. Each is recognised by the name of the feature (and the class, for class features) which grants it.
 *   Resources for spells cast "1/day" etc. (e.g. a tiefling's Hellish Rebuke) and for homebrew features are added by
 *   `CharSheetCalc`.
 */
export class CharSheetResources {
	static RECHARGE_SHORT = "short";
	static RECHARGE_LONG = "long";
	static RECHARGE_NONE = "none";

	static RECHARGE_TO_FULL = {
		[this.RECHARGE_SHORT]: "Short or long rest",
		[this.RECHARGE_LONG]: "Long rest",
		[this.RECHARGE_NONE]: "Does not recharge",
	};
	static RECHARGE_TO_LABEL = {
		[this.RECHARGE_SHORT]: "Short rest",
		[this.RECHARGE_LONG]: "Long rest",
		[this.RECHARGE_NONE]: "",
	};

	/** Resources at or below this many uses are shown as checkboxes; larger pools get a counter. */
	static BUBBLE_MAX = 10;

	static _getDieByLevel (level, steps) {
		return steps.filter(([lvl]) => level >= lvl).last()?.[1] || null;
	}

	/**
	 * Each definition:
	 * - `feature`: the feature name which grants it.
	 * - `className`: (class features) the class the feature must come from.
	 * - `featName`: (feats) the feat which grants it, instead of `feature`.
	 * - `tableCol`: read the number of uses from this column of the class table, e.g. "Rages".
	 * - `uses`/`die`/`recharge`: a value, or a function of `{classLevel, totalLevel, abilityMods, pb, hasFeature, raceSource}`.
	 * - `isPool`: the number is a pool of points (e.g. Lay on Hands) rather than uses.
	 */
	static DEFINITIONS = [
		// region Classes
		{id: "rage", name: "Rage", className: "Barbarian", feature: "Rage", tableCol: "Rages", recharge: this.RECHARGE_LONG},
		{
			id: "bardicInspiration",
			name: "Bardic Inspiration",
			className: "Bard",
			feature: "Bardic Inspiration",
			uses: ({abilityMods}) => Math.max(1, abilityMods.cha),
			die: ({classLevel}) => this._getDieByLevel(classLevel, [[1, "d6"], [5, "d8"], [10, "d10"], [15, "d12"]]),
			recharge: ({hasFeature}) => hasFeature("font of inspiration") ? this.RECHARGE_SHORT : this.RECHARGE_LONG,
		},
		{id: "channelDivinityCleric", name: "Channel Divinity", className: "Cleric", feature: "Channel Divinity", uses: ({classLevel}) => classLevel >= 18 ? 3 : classLevel >= 6 ? 2 : 1, recharge: this.RECHARGE_SHORT},
		{id: "divineIntervention", name: "Divine Intervention", className: "Cleric", feature: "Divine Intervention", uses: 1, recharge: this.RECHARGE_LONG},
		{id: "wardingFlare", name: "Warding Flare", className: "Cleric", feature: "Warding Flare", uses: ({abilityMods}) => Math.max(1, abilityMods.wis), recharge: this.RECHARGE_LONG},
		{id: "wrathOfTheStorm", name: "Wrath of the Storm", className: "Cleric", feature: "Wrath of the Storm", uses: ({abilityMods}) => Math.max(1, abilityMods.wis), recharge: this.RECHARGE_LONG},
		{id: "wildShape", name: "Wild Shape", className: "Druid", feature: "Wild Shape", uses: ({classLevel}) => classLevel >= 20 ? Infinity : 2, recharge: this.RECHARGE_SHORT},
		{id: "naturalRecovery", name: "Natural Recovery", className: "Druid", feature: "Natural Recovery", uses: 1, recharge: this.RECHARGE_LONG},
		{id: "secondWind", name: "Second Wind", className: "Fighter", feature: "Second Wind", uses: 1, recharge: this.RECHARGE_SHORT},
		{id: "actionSurge", name: "Action Surge", className: "Fighter", feature: "Action Surge", uses: ({classLevel}) => classLevel >= 17 ? 2 : 1, recharge: this.RECHARGE_SHORT},
		{id: "indomitable", name: "Indomitable", className: "Fighter", feature: "Indomitable", uses: ({classLevel}) => classLevel >= 17 ? 3 : classLevel >= 13 ? 2 : 1, recharge: this.RECHARGE_LONG},
		{
			id: "superiorityDice",
			name: "Superiority Dice",
			className: "Fighter",
			feature: "Combat Superiority",
			uses: ({classLevel}) => classLevel >= 15 ? 6 : classLevel >= 7 ? 5 : 4,
			die: ({classLevel}) => this._getDieByLevel(classLevel, [[1, "d8"], [10, "d10"], [18, "d12"]]),
			recharge: this.RECHARGE_SHORT,
		},
		{id: "ki", name: "Ki Points", className: "Monk", feature: "Ki", tableCol: "Ki Points", recharge: this.RECHARGE_SHORT},
		{id: "wholenessOfBody", name: "Wholeness of Body", className: "Monk", feature: "Wholeness of Body", uses: 1, recharge: this.RECHARGE_LONG},
		{id: "divineSense", name: "Divine Sense", className: "Paladin", feature: "Divine Sense", uses: ({abilityMods}) => Math.max(1, 1 + abilityMods.cha), recharge: this.RECHARGE_LONG},
		{id: "layOnHands", name: "Lay on Hands", className: "Paladin", feature: "Lay on Hands", uses: ({classLevel}) => 5 * classLevel, recharge: this.RECHARGE_LONG, isPool: true},
		{id: "channelDivinityPaladin", name: "Channel Divinity", className: "Paladin", feature: "Channel Divinity", uses: 1, recharge: this.RECHARGE_SHORT},
		{id: "cleansingTouch", name: "Cleansing Touch", className: "Paladin", feature: "Cleansing Touch", uses: ({abilityMods}) => Math.max(1, abilityMods.cha), recharge: this.RECHARGE_LONG},
		{id: "strokeOfLuck", name: "Stroke of Luck", className: "Rogue", feature: "Stroke of Luck", uses: 1, recharge: this.RECHARGE_SHORT},
		{id: "sorceryPoints", name: "Sorcery Points", className: "Sorcerer", feature: "Font of Magic", tableCol: "Sorcery Points", recharge: this.RECHARGE_LONG, isPool: true},
		{id: "tidesOfChaos", name: "Tides of Chaos", className: "Sorcerer", feature: "Tides of Chaos", uses: 1, recharge: this.RECHARGE_LONG},
		{id: "feyPresence", name: "Fey Presence", className: "Warlock", feature: "Fey Presence", uses: 1, recharge: this.RECHARGE_SHORT},
		{id: "darkOnesOwnLuck", name: "Dark One's Own Luck", className: "Warlock", feature: "Dark One's Own Luck", uses: 1, recharge: this.RECHARGE_SHORT},
		{id: "entropicWard", name: "Entropic Ward", className: "Warlock", feature: "Entropic Ward", uses: 1, recharge: this.RECHARGE_SHORT},
		{id: "arcaneRecovery", name: "Arcane Recovery", className: "Wizard", feature: "Arcane Recovery", uses: 1, recharge: this.RECHARGE_LONG},
		{id: "arcaneWard", name: "Arcane Ward (HP)", className: "Wizard", feature: "Arcane Ward", uses: ({classLevel, abilityMods}) => Math.max(1, 2 * classLevel + abilityMods.int), recharge: this.RECHARGE_LONG, isPool: true},
		{id: "portent", name: "Portent", className: "Wizard", feature: "Portent", uses: ({hasFeature}) => hasFeature("greater portent") ? 3 : 2, die: "d20", recharge: this.RECHARGE_LONG},
		// endregion

		// region Races
		{
			id: "breathWeapon",
			name: "Breath Weapon",
			feature: "Breath Weapon",
			// Once per short rest in the PHB; later books use proficiency bonus uses per long rest
			uses: ({raceSource, pb}) => raceSource === Parser.SRC_PHB ? 1 : pb,
			recharge: ({raceSource}) => raceSource === Parser.SRC_PHB ? this.RECHARGE_SHORT : this.RECHARGE_LONG,
		},
		{id: "relentlessEndurance", name: "Relentless Endurance", feature: "Relentless Endurance", uses: 1, recharge: this.RECHARGE_LONG},
		{id: "healingHands", name: "Healing Hands", feature: "Healing Hands", uses: 1, recharge: this.RECHARGE_LONG},
		{id: "stonesEndurance", name: "Stone's Endurance", feature: "Stone's Endurance", uses: ({raceSource, pb}) => raceSource === Parser.SRC_VGM ? 1 : pb, recharge: ({raceSource}) => raceSource === Parser.SRC_VGM ? this.RECHARGE_SHORT : this.RECHARGE_LONG},
		// endregion

		// region Feats
		{id: "featLucky", name: "Luck Points", featName: "Lucky", uses: 3, recharge: this.RECHARGE_LONG},
		// endregion
	];

	/* -------------------------------------------- */

	static getValue (valOrFn, ctx) {
		return typeof valOrFn === "function" ? valOrFn(ctx) : valOrFn;
	}

	/**
	 * Read a number from a class table column, e.g. "Rages" at 20th level -> `Infinity` ("Unlimited").
	 * @return {?number}
	 */
	static getClassTableNumber ({cls, level, colLabel}) {
		for (const group of (cls?.classTableGroups || [])) {
			const ix = (group.colLabels || []).findIndex(it => Renderer.stripTags(`${it}`).toLowerCase() === colLabel.toLowerCase());
			if (!~ix) continue;
			const cell = group.rows?.[level - 1]?.[ix];
			if (cell == null) return null;
			const val = typeof cell === "object" ? cell.value : cell;
			if (/unlimited|\u221E/i.test(`${val}`)) return Infinity;
			const num = Number(`${val}`.replace(/[^\d-]/g, ""));
			return isNaN(num) ? null : num;
		}
		return null;
	}

	/**
	 * Uses of a spell cast through a racial trait or feat, from its recharge label (see `CharSheetChoiceUtil`).
	 * @return {?{uses: number, recharge: string}}
	 */
	static getSpellRechargeMeta (recharge) {
		const m = /^(\d+)e?\/(day|rest|long rest)$/.exec(recharge || "");
		if (!m) return null;
		return {
			uses: Number(m[1]),
			recharge: m[2] === "rest" ? this.RECHARGE_SHORT : this.RECHARGE_LONG,
		};
	}
}
