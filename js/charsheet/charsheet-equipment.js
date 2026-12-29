import {CharSheetCalc} from "./charsheet-calc.js";

/**
 * Starting equipment, from a class' or background's `startingEquipment` data.
 *
 * The data is a list of groups. Each group either always applies (`_`), or offers alternatives (`a`, `b`, ...):
 *   `[{_: ["common clothes|phb"]}, {a: ["chain mail|phb"], b: ["leather armor|phb", "longbow|phb"]}]`
 * Entries are item UIDs, or objects for quantities (`{item, quantity}`), "any item of a type" (`{equipmentType}`),
 *   items which are not in the data (`{special}`), or money (`{value}`, `{item, containsValue}`), all in copper.
 */
export class CharSheetEquipmentUtil {
	static ENTRY_ITEM = "item";
	static ENTRY_EQUIPMENT_TYPE = "equipmentType";
	static ENTRY_SPECIAL = "special";
	static ENTRY_VALUE = "value";

	static EQUIPMENT_TYPE_TO_NAME = {
		weaponSimple: ["simple weapon", "simple weapons"],
		weaponMartial: ["martial weapon", "martial weapons"],
		weaponSimpleMelee: ["simple melee weapon", "simple melee weapons"],
		weaponMartialMelee: ["martial melee weapon", "martial melee weapons"],
		weaponSimpleRanged: ["simple ranged weapon", "simple ranged weapons"],
		weaponMartialRanged: ["martial ranged weapon", "martial ranged weapons"],
		instrumentMusical: ["musical instrument", "musical instruments"],
		toolArtisan: ["set of artisan's tools", "sets of artisan's tools"],
		setGaming: ["gaming set", "gaming sets"],
		focusSpellcastingArcane: ["arcane focus", "arcane foci"],
		focusSpellcastingDruidic: ["druidic focus", "druidic foci"],
		focusSpellcastingHoly: ["holy symbol", "holy symbols"],
	};

	/* -------------------------------------------- */

	/**
	 * @param {?Array} defaultData `startingEquipment.defaultData` (classes) or `startingEquipment` (backgrounds).
	 * @return {Array<{ix: number, isChoice: boolean, options: Array<{key: string, entries: Array<object>}>}>}
	 */
	static getGroups (defaultData) {
		return (defaultData || [])
			.map((group, ix) => {
				const options = Object.entries(group)
					.sort(([a], [b]) => SortUtil.ascSort(a, b))
					.map(([key, entries]) => ({key, entries: (entries || []).map(ent => this._getEntry(ent)).filter(Boolean)}));
				return {ix, isChoice: !options.some(it => it.key === "_"), options};
			})
			.filter(group => group.options.length);
	}

	static _getEntry (ent) {
		if (typeof ent === "string") return {kind: this.ENTRY_ITEM, uid: ent.toLowerCase(), quantity: 1};
		if (!ent || typeof ent !== "object") return null;

		const quantity = ent.quantity || 1;
		if (ent.item) return {kind: this.ENTRY_ITEM, uid: ent.item.toLowerCase(), quantity, displayName: ent.displayName || null, containsValue: ent.containsValue || 0};
		if (ent.equipmentType) return {kind: this.ENTRY_EQUIPMENT_TYPE, equipmentType: ent.equipmentType, quantity, displayName: ent.displayName || null};
		if (ent.special) return {kind: this.ENTRY_SPECIAL, name: ent.special, quantity, containsValue: ent.containsValue || 0, worthValue: ent.worthValue || 0};
		if (ent.value) return {kind: this.ENTRY_VALUE, value: ent.value};
		return null;
	}

	/* -------------------------------------------- */

	/** Whether an item counts as "any <equipment type>", e.g. a longsword is a "martial weapon". */
	static isEquipmentTypeMatch (equipmentType, item) {
		if (!item) return false;
		// Only mundane items; "a martial weapon" never means a +1 longsword
		if (item.rarity && item.rarity !== "none") return false;
		if (item.reqAttune) return false;

		const typeAbv = CharSheetCalc.getItemTypeAbv(item);
		const isWeapon = !!item.weapon || ["M", "R"].includes(typeAbv);
		switch (equipmentType) {
			case "weaponSimple": return isWeapon && item.weaponCategory === "simple";
			case "weaponMartial": return isWeapon && item.weaponCategory === "martial";
			case "weaponSimpleMelee": return isWeapon && item.weaponCategory === "simple" && typeAbv === "M";
			case "weaponMartialMelee": return isWeapon && item.weaponCategory === "martial" && typeAbv === "M";
			case "weaponSimpleRanged": return isWeapon && item.weaponCategory === "simple" && typeAbv === "R";
			case "weaponMartialRanged": return isWeapon && item.weaponCategory === "martial" && typeAbv === "R";
			case "instrumentMusical": return typeAbv === "INS";
			case "toolArtisan": return typeAbv === "AT";
			case "setGaming": return typeAbv === "GS";
			case "focusSpellcastingArcane": return typeAbv === "SCF" && item.scfType === "arcane";
			case "focusSpellcastingDruidic": return typeAbv === "SCF" && item.scfType === "druid";
			case "focusSpellcastingHoly": return typeAbv === "SCF" && item.scfType === "holy";
			default: return false;
		}
	}

	static getEquipmentTypeName (equipmentType, quantity = 1) {
		const [singular, plural] = this.EQUIPMENT_TYPE_TO_NAME[equipmentType] || [equipmentType, equipmentType];
		return quantity === 1 ? singular : plural;
	}

	/** The key a pick for an "any <equipment type>" entry is stored under. */
	static getPickKey ({groupIx, optionKey, entryIx, n}) { return `${groupIx}|${optionKey}|${entryIx}|${n}`; }

	/**
	 * Work out what a set of choices adds to the character.
	 * @param groups From `getGroups`.
	 * @param {object} picks `{[groupIx]: optionKey}`, plus item UIDs for each "any <equipment type>" (see `getPickKey`).
	 * @param data Item lookups (`getItem`).
	 * @param {boolean} [isUnpackPacks] Add the contents of equipment packs (e.g. an explorer's pack) instead of the pack.
	 * @return {{items: Array<{item: object, quantity: number}>, customItems: Array<{name: string, quantity: number, valueCp: number}>, currencyCp: number, missing: Array<string>}}
	 */
	static getResolved ({groups, picks, data, isUnpackPacks = true}) {
		const out = {items: [], customItems: [], currencyCp: 0, missing: []};

		const addItem = (item, quantity) => {
			if (isUnpackPacks && item.packContents?.length) {
				item.packContents.forEach(sub => {
					const entry = this._getEntry(sub);
					if (entry?.kind !== this.ENTRY_ITEM) return;
					const subItem = data.getItem(entry.uid);
					if (subItem) addItem(subItem, entry.quantity * quantity);
					else out.missing.push(entry.uid);
				});
				return;
			}
			const existing = out.items.find(it => it.item === item);
			if (existing) existing.quantity += quantity;
			else out.items.push({item, quantity});
		};

		groups.forEach(group => {
			const optionKey = group.isChoice ? (picks[group.ix] ?? group.options[0].key) : "_";
			const option = group.options.find(it => it.key === optionKey);
			if (!option) return;

			option.entries.forEach((entry, entryIx) => {
				switch (entry.kind) {
					case this.ENTRY_ITEM: {
						const item = data.getItem(entry.uid);
						if (item?._isItemGroup) {
							// e.g. a "holy symbol" is an amulet, emblem, or reliquary
							const uid = picks[this.getPickKey({groupIx: group.ix, optionKey, entryIx, n: 0})];
							const itemPicked = uid ? data.getItem(uid) : null;
							if (itemPicked) addItem(itemPicked, entry.quantity);
							else out.missing.push(item.name);
						} else if (item) {
							addItem(item, entry.quantity);
						} else {
							out.missing.push(entry.uid);
						}
						out.currencyCp += entry.containsValue || 0;
						break;
					}
					case this.ENTRY_EQUIPMENT_TYPE: {
						for (let n = 0; n < entry.quantity; ++n) {
							const uid = picks[this.getPickKey({groupIx: group.ix, optionKey, entryIx, n})];
							const item = uid ? data.getItem(uid) : null;
							if (item) addItem(item, 1);
							else out.missing.push(this.getEquipmentTypeName(entry.equipmentType));
						}
						break;
					}
					case this.ENTRY_SPECIAL: {
						out.customItems.push({name: entry.name.uppercaseFirst(), quantity: entry.quantity, valueCp: entry.worthValue || 0});
						out.currencyCp += entry.containsValue || 0;
						break;
					}
					case this.ENTRY_VALUE: {
						out.currencyCp += entry.value;
						break;
					}
				}
			});
		});

		return out;
	}

	/** The items of an item group (e.g. "Holy Symbol"), for a starting equipment entry which refers to one. */
	static getItemGroupItems ({entry, data}) {
		if (entry.kind !== this.ENTRY_ITEM) return null;
		const item = data.getItem(entry.uid);
		if (!item?._isItemGroup) return null;
		return (item.items || []).map(uid => data.getItem(uid)).filter(Boolean);
	}

	/** The "choices" for the "any <equipment type>" entries (and item groups) which still need an item picking. */
	static getUnpickedCount ({groups, picks, data = null}) {
		let cnt = 0;
		groups.forEach(group => {
			const optionKey = group.isChoice ? (picks[group.ix] ?? group.options[0].key) : "_";
			const option = group.options.find(it => it.key === optionKey);
			option?.entries.forEach((entry, entryIx) => {
				if (data && this.getItemGroupItems({entry, data})?.length) {
					if (!picks[this.getPickKey({groupIx: group.ix, optionKey, entryIx, n: 0})]) cnt++;
					return;
				}
				if (entry.kind !== this.ENTRY_EQUIPMENT_TYPE) return;
				for (let n = 0; n < entry.quantity; ++n) {
					if (!picks[this.getPickKey({groupIx: group.ix, optionKey, entryIx, n})]) cnt++;
				}
			});
		});
		return cnt;
	}

	/**
	 * A class' "or take gold instead" amount, e.g. "{@dice 5d4 × 10|...}" -> `{dice: "5d4", multiplier: 10}`.
	 * @return {?{dice: string, multiplier: number}}
	 */
	static getGoldAlternative (goldAlternative) {
		if (!goldAlternative) return null;
		const m = /(\d+d\d+)(?:\s*[×x*]\s*(\d+))?/.exec(Renderer.stripTags(goldAlternative));
		if (!m) return null;
		return {dice: m[1], multiplier: Number(m[2] || 1)};
	}

	/** Split a copper amount into coins (gp/sp/cp), as starting money is usually given in gold. */
	static getCoinsFromCp (cp) {
		const gp = Math.floor(cp / 100);
		const sp = Math.floor((cp % 100) / 10);
		return {gp, sp, cp: cp % 10};
	}
}
