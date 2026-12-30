/** Keep small, numeric snapshots for play and fetch the full stat block only on demand. */
export class CharSheetCreatures {
	static ROLES = {companion: "Companion", familiar: "Familiar", form: "Wild Shape"};
	static PHYSICAL = ["str", "dex", "con"];

	static getAddPatch ({state, mon, role}) {
		const creatures = state.creatures || [];
		if (role === "form" && creatures.some(it => it.name === mon.name && it.source === mon.source && it.role === role)) return {error: "This character already has that form."};
		const creature = this.getCreature({mon, role});
		if (!this.isValidCreature(creature)) return {error: "Choose a creature with numeric ability scores, armor class and hit points."};
		return {patch: {creatures: [...creatures, creature]}};
	}

	static getCreature ({mon, role}) {
		const ac = mon.ac?.[0]?.ac ?? mon.ac?.[0];
		const hpMax = Number.isFinite(mon.hp?.average) ? mon.hp.average : null;
		const creature = {
			id: CryptUtil.uid(),
			name: mon.name,
			source: mon.source,
			role,
			hpMax,
			hpCurrent: hpMax,
			ac: Number.isFinite(ac) ? ac : null,
		};
		if (role !== "form") return creature;
		const speed = typeof mon.speed === "number" ? {walk: mon.speed} : mon.speed || {};
		const bonuses = (keys, obj) => Object.fromEntries(keys.filter(k => Number.isFinite(Number(obj?.[k]))).map(k => [k, Number(obj[k])]));
		return {
			...creature,
			type: mon.type?.type || mon.type || "",
			cr: Parser.crToNumber(mon.cr?.cr || mon.cr),
			...Object.fromEntries(this.PHYSICAL.map(ab => [ab, mon[ab]])),
			speed: Object.fromEntries(Parser.SPEED_MODES
				.map(k => [k, speed[k]?.number ?? speed[k]])
				.filter(([, n]) => Number.isFinite(n))),
			save: bonuses(Parser.ABIL_ABVS, mon.save),
			skill: bonuses(Object.keys(Parser.SKILL_TO_ATB_ABV), mon.skill),
		};
	}

	static isValidCreature (it) {
		if (!it || typeof it.id !== "string" || !it.id || typeof it.name !== "string" || typeof it.source !== "string") return false;
		if (typeof it.role !== "string" || !Object.hasOwn(this.ROLES, it.role)) return false;
		if (![it.ac, it.hpMax, it.hpCurrent].every(n => n == null || (Number.isSafeInteger(n) && n >= 0))) return false;
		if ((it.hpCurrent == null) !== (it.hpMax == null) || it.hpCurrent > it.hpMax) return false;
		if (it.role !== "form") return true;
		const isMap = (obj, keys) => obj && typeof obj === "object" && !Array.isArray(obj) && Object.entries(obj).every(([k, n]) => keys.includes(k) && Number.isFinite(n));
		return it.hpMax > 0 && it.ac != null && typeof it.type === "string" && Number.isFinite(it.cr)
			&& this.PHYSICAL.every(ab => Number.isSafeInteger(it[ab]))
			&& isMap(it.speed, Parser.SPEED_MODES) && isMap(it.save, Parser.ABIL_ABVS) && isMap(it.skill, Object.keys(Parser.SKILL_TO_ATB_ABV));
	}

	static isValidState ({creatures, wildShape}) {
		if (!creatures.every(it => this.isValidCreature(it)) || new Set(creatures.map(it => it.id)).size !== creatures.length) return false;
		if (wildShape == null) return true;
		const form = creatures.find(it => it.id === wildShape.id && it.role === "form");
		return !!form && Number.isSafeInteger(wildShape.hpCurrent) && wildShape.hpCurrent > 0 && wildShape.hpCurrent <= form.hpMax;
	}

	static getForm (state) {
		return state.wildShape && state.creatures?.find(it => it.role === "form" && it.id === state.wildShape.id);
	}

	static getFormWarning ({form, state}) {
		const druid = state.classes.find(it => it.name === "Druid");
		const level = druid?.level || 0;
		if (level < 2) return "Wild Shape normally requires two druid levels.";
		const isMoon = (druid.subclass?.shortName || druid.subclass?.name || "").includes("Moon");
		const maxCr = isMoon ? Math.max(1, Math.floor(level / 3)) : level >= 8 ? 1 : level >= 4 ? 0.5 : 0.25;
		if (form.type !== "beast") return "Wild Shape normally requires a beast. Check your feature and its cost.";
		if (form.cr > maxCr) return "This beast exceeds your normal challenge rating limit.";
		if (level < 8 && form.speed.fly) return "Flying forms normally require druid level 8.";
		if (level < 4 && form.speed.swim) return "Swimming forms normally require druid level 4.";
		return null;
	}

	static getWildShapeResource (derived) {
		return derived.resources.find(it => it.id.startsWith("class:") && it.id.endsWith(":wildShape"));
	}

	static getTransformation ({state, derived, id, isSpend}) {
		const form = state.creatures.find(it => it.id === id && it.role === "form");
		if (!form || state.wildShape || derived.hp.current <= 0) return null;
		const patch = {wildShape: {id, hpCurrent: form.hpMax}};
		if (isSpend) {
			const res = this.getWildShapeResource(derived);
			if (!res?.remaining) return null;
			if (res.max !== Infinity) patch.resourcesSpent = {...state.resourcesSpent, [res.id]: res.spent + 1};
		}
		return patch;
	}

	static async pGetMonster ({name, source}) {
		const hash = UrlUtil.URL_TO_HASH_BUILDER[UrlUtil.PG_BESTIARY]({name, source});
		if (ExcludeUtil.isExcluded(hash, "monster", source, {isNoCount: true})) return null;
		return DataLoader.pCacheAndGet(UrlUtil.PG_BESTIARY, source, hash);
	}
}
