/** Combat rules for the sheet's 2014 PHB ruleset. Never infer a spell or feature from a player-written name. */
export class CharSheetCombat {
	static EFFECTS = {
		bless: {name: "Bless", duration: "1 minute", description: "+1d4 on attack rolls and saving throws"},
		haste: {name: "Haste", duration: "1 minute", description: "Double speed, +2 AC, advantage on Dexterity saves and one limited extra action"},
		mageArmor: {name: "Mage Armor", duration: "8 hours", description: "Unarmored AC option of 13 + Dexterity"},
		rage: {name: "Rage", duration: "1 minute", description: "No casting or concentration. Without heavy armor, gain Strength benefits and physical resistances."},
		custom: {name: "Custom", duration: "Until removed", description: "Temporary modifier"},
	};

	static CUSTOM_TARGETS = ["ac", "speed", "initiative", "attack", "damage", "save:all", "skill:all"];

	static getEffectKey (effect) {
		return effect.type === "custom" ? JSON.stringify([effect.source, effect.target]) : effect.type;
	}

	static TIMINGS = {
		action: "Actions",
		bonus: "Bonus Actions",
		reaction: "Reactions",
		passive: "Passive",
		other: "Other",
	};

	// Features have no structured activation time. Keep ambiguous uses (e.g. Channel Divinity) editable.
	static _FEATURE_TIMINGS = {
		action: ["lay on hands", "divine sense", "breath weapon", "divine intervention", "wild shape", "channel divinity: preserve life"],
		bonus: ["rage", "second wind", "bardic inspiration", "cunning action", "flurry of blows", "patient defense", "step of the wind"],
		reaction: ["uncanny dodge", "deflect missiles", "slow fall", "warding flare", "wrath of the storm", "hellish rebuke"],
		passive: ["unarmored defense", "unarmored movement", "fast movement", "evasion", "extra attack", "darkvision", "jack of all trades", "danger sense"],
	};

	static getTiming ({spell, attack, feature}, data) {
		if (spell && !spell.isCustom) {
			const unit = data.getSpell(spell)?.time?.[0]?.unit;
			return ["action", "bonus", "reaction"].includes(unit) ? unit : "other";
		}
		if (attack) return "action";
		if (feature && !feature.customId) {
			return Object.entries(this._FEATURE_TIMINGS).find(([, names]) => names.includes(feature.name.toLowerCase()))?.[0] || "other";
		}
		return "other";
	}

	static getSpellEffect (spell) {
		if (spell.isCustom || spell.source !== Parser.SRC_PHB) return null;
		return ["bless", "haste", "mageArmor"].find(key => this.EFFECTS[key].name === spell.name);
	}

	static isIncapacitated (conditions) {
		return conditions.some(it => ["incapacitated", "paralyzed", "petrified", "stunned", "unconscious"].includes(it));
	}

	static isValidState (state) {
		const {conditions, exhaustion, concentration, activeEffects, actionTimings} = state;
		if (!conditions.every(it => it !== "exhaustion" && Parser.CONDITIONS.includes(it)) || new Set(conditions).size !== conditions.length) return false;
		if (!Number.isInteger(exhaustion) || exhaustion < 0 || exhaustion > 6) return false;
		if (!Object.values(actionTimings).every(it => typeof it === "string" && Object.hasOwn(this.TIMINGS, it))) return false;
		if (concentration != null) {
			if (typeof concentration.spellId !== "string" || typeof concentration.name !== "string" || typeof concentration.duration !== "string") return false;
			if (!Array.isArray(concentration.dcs) || !concentration.dcs.every(it => Number.isInteger(it) && it >= 10)) return false;
		}
		if (!activeEffects.every(it => typeof it?.type === "string" && Object.hasOwn(this.EFFECTS, it.type)
			&& typeof it.source === "string" && typeof it.duration === "string" && typeof it.isLinked === "boolean"
			&& (it.type !== "custom" || (this.CUSTOM_TARGETS.includes(it.target) && Number.isSafeInteger(it.value) && it.value !== 0))
			&& (!it.isLinked || (concentration != null && ["bless", "haste"].includes(it.type) && this.EFFECTS[it.type].name === concentration.name)))) return false;
		return new Set(activeEffects.map(it => this.getEffectKey(it))).size === activeEffects.length;
	}

	static getEndConcentrationPatch (state) {
		return {
			concentration: null,
			...(state.activeEffects.some(it => it.isLinked) ? {activeEffects: state.activeEffects.filter(it => !it.isLinked)} : {}),
		};
	}

	static getDamagePatch (state, amount, hpAfter) {
		if (hpAfter <= 0) {
			return {
				...this.getEndConcentrationPatch(state),
				activeEffects: state.activeEffects.filter(it => !it.isLinked && it.type !== "rage"),
			};
		}
		const c = state.concentration;
		if (!c || amount <= 0) return {};
		return {concentration: {...c, dcs: [...c.dcs, Math.max(10, Math.floor(amount / 2))]}};
	}

	static getCastBlockReason ({state, hp, inventory}) {
		if (state.exhaustion === 6) return "Cannot cast at exhaustion level 6.";
		if (hp.max > 0 && hp.current === 0) return "Cannot cast at zero hit points.";
		if (this.isIncapacitated(state.conditions || [])) return "Cannot cast while incapacitated.";
		if (state.activeEffects?.some(it => it.type === "rage")) return "End Rage before casting.";
		if (inventory.nonProficientArmor.length) return `Missing armor proficiency for ${inventory.nonProficientArmor.join(", ")}.`;
		return null;
	}

	/** A cast option describes exactly one payment. The patch is rebuilt from current state on confirmation. */
	static getCastOptions ({spell, state, derived}) {
		if (!spell || derived.castBlockReason) return [];
		const {slots, pact, mysticArcanum, casters} = derived.spellcasting;
		const caster = casters.find(it => it.classId === spell.classId);
		const out = [];
		const add = (id, label, patch = {}) => out.push({id, label, patch});

		const resource = spell.resourceId && derived.resources.find(it => it.id === spell.resourceId);
		if (resource?.remaining) {
			const level = spell.castAtLevel || spell.level;
			add("grant", `${level ? `Level ${level} · ` : ""}1 granted use (${resource.remaining} left)`, {
				resourcesSpent: {...state.resourcesSpent, [resource.id]: resource.spent + 1},
			});
		}
		if (spell.recharge === "at will") add("will", "At will · no slot");
		if (spell.recharge?.endsWith("resource")) add("manual", `${spell.recharge} · spend manually`);
		const canCastRitual = caster?.className === "Wizard" || (spell.isPrepared && ["Bard", "Cleric", "Druid", "Artificer"].includes(caster?.className));
		if (spell.recharge === "ritual" || (spell.isRitual && canCastRitual)) {
			add("ritual", "Ritual · no slot, +10 minutes");
		}
		if (!spell.isPrepared || spell.recharge) return out;
		if (!spell.level) return [{id: "cantrip", label: "Cantrip · no slot", patch: {}}];

		if (caster?.isPact && mysticArcanum.includes(spell.level)) {
			if (!state.arcanumSpent[spell.level]) add("arcanum", `Mystic Arcanum · level ${spell.level}`, {arcanumSpent: {...state.arcanumSpent, [spell.level]: true}});
			return out;
		}

		slots.forEach((count, i) => {
			const level = i + 1;
			const spent = Math.max(0, state.spellSlotsSpent[level] || 0);
			if (level < spell.level || count <= spent) return;
			add(`slot:${level}`, `Level ${level} slot (${count - spent} left)`, {spellSlotsSpent: {...state.spellSlotsSpent, [level]: spent + 1}});
		});
		if (pact && pact.level >= spell.level && pact.count > state.pactSlotsSpent) {
			add("pact", `Pact Magic · level ${pact.level} (${pact.count - state.pactSlotsSpent} left)`, {pactSlotsSpent: state.pactSlotsSpent + 1});
		}
		return out;
	}

	static getCastPatch ({spell, state, derived, optionId, isSelf, duration}) {
		const option = this.getCastOptions({spell, state, derived}).find(it => it.id === optionId);
		if (!option) return null;
		const patch = {...option.patch};
		if (spell.isConcentration) {
			Object.assign(patch, this.getEndConcentrationPatch(state));
			patch.concentration = {spellId: spell.id, name: spell.name, duration, dcs: []};
		}
		const type = isSelf && this.getSpellEffect(spell);
		if (type) {
			const effect = {type, source: "Self", duration: this.EFFECTS[type].duration, isLinked: spell.isConcentration};
			patch.activeEffects = [...(patch.activeEffects || state.activeEffects).filter(it => it.type !== type), effect];
		}
		return {patch, label: option.label};
	}

	constructor ({state, armorType, barbarianLevel}) {
		this.conditions = new Set(state.conditions || []);
		this.exhaustion = state.exhaustion || 0;
		const effects = new Set((state.activeEffects || []).map(it => it.type));
		this.bless = effects.has("bless");
		this.haste = effects.has("haste");
		this.mageArmor = effects.has("mageArmor");
		this.rage = effects.has("rage") && armorType !== "HA";
		this.rageDamage = this.rage ? (barbarianLevel >= 16 ? 4 : barbarianLevel >= 9 ? 3 : 2) : 0;
	}

	/** Multiple sources of advantage or disadvantage do not stack. */
	getRoll (kind, ab = null) {
		const adv = [];
		const dis = [];
		const isBlessed = this.bless && kind !== "check";
		if (this.exhaustion >= (kind === "check" ? 1 : 3)) dis.push("Exhaustion");
		if (kind !== "save" && this.conditions.has("poisoned")) dis.push("Poisoned");
		if (kind === "attack") {
			for (const it of ["prone", "restrained", "blinded"]) if (this.conditions.has(it)) dis.push(it.toTitleCase());
			if (this.conditions.has("invisible")) adv.push("Invisible");
		}
		if (kind === "save" && ab === "dex") {
			if (this.haste) adv.push("Haste");
			if (this.conditions.has("restrained")) dis.push("Restrained");
		}
		if (kind !== "attack" && ab === "str" && this.rage) adv.push("Rage");

		return {
			advantage: Number(!!adv.length) - Number(!!dis.length),
			isBlessed,
			breakdown: [
				...adv.map(it => `${it}: advantage`),
				...dis.map(it => `${it}: disadvantage`),
				...(isBlessed ? ["Bless +1d4"] : []),
			],
		};
	}
}
