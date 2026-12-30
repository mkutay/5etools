import {CharSheetStore} from "./charsheet-store.js";
import {CharSheetCreatures} from "./charsheet-creatures.js";
import {CharSheetPrerequisites} from "./charsheet-prerequisites.js";

/** A reference page sends a small sheet entry. Never store a rendered stat block or HTML. */
export class CharSheetReference {
	static getPatch ({state, kind, ent, role, classId}) {
		const same = it => !it.isCustom && it.name.toLowerCase() === ent.name.toLowerCase() && it.source.toLowerCase() === ent.source.toLowerCase();
		const ref = {name: ent.name, source: ent.source};
		const duplicate = {error: "This character already has that entry."};
		switch (kind) {
			case "spell": {
				const spells = state.spells || [];
				if (spells.some(same)) return duplicate;
				const cls = state.classes?.find(it => it.id === classId);
				return {patch: {spells: [...spells, {id: CryptUtil.uid(), ...ref, isPrepared: false, classId: cls?.id || null}]}};
			}
			case "item": {
				if (ent._isItemGroup || ent.inherits) return {error: "Choose a specific item to carry."};
				const items = state.items || [];
				const ix = items.findIndex(same);
				if (~ix) return {patch: {items: items.map((it, i) => i === ix ? {...it, quantity: (it.quantity ?? 1) + 1} : it)}};
				return {patch: {items: [...items, {id: CryptUtil.uid(), ...ref, quantity: 1, isEquipped: false, isAttuned: false}]}};
			}
			case "feat": {
				const feats = state.featsCustom || [];
				if (feats.some(same) && !ent.repeatable) return duplicate;
				return {patch: {featsCustom: [...feats, {id: CryptUtil.uid(), ...ref}]}};
			}
			case "monster": return CharSheetCreatures.getAddPatch({state, mon: ent, role});
			default: throw new Error("Unsupported reference");
		}
	}

	static async pGetData () {
		const {CharSheetDataBase} = await import("./charsheet-data-base.js");
		const data = new CharSheetDataBase();
		await data.pInit();
		return data;
	}

	static async pSend ({kind, ent}) {
		if (!ent) return JqueryUtil.doToast({type: "warning", content: "Select an entry first."});
		if (ExcludeUtil.isExcluded(UrlUtil.autoEncodeHash(ent), kind, ent.source, {isNoCount: true})) return JqueryUtil.doToast({type: "warning", content: "This entry is blocklisted."});
		if (kind === "item" && (ent.inherits || ent._isItemGroup)) return JqueryUtil.doToast({type: "warning", content: "Choose a specific item to carry."});
		const {characters, activeId} = await CharSheetStore.pGetRoster();
		if (!characters.length) return this.pShowEmpty();
		const role = kind === "monster" ? this.getRoleSelect() : null;
		const note = {
			item: "Add one to inventory. You can equip it on the Character tab.",
			spell: "Add to the spellbook. Prepare spells on the Spells tab.",
			feat: "Check the selected character’s prerequisites before adding an extra feat.",
			monster: "Save the original bestiary entry. Activate forms from the Character tab.",
		}[kind];
		const character = await InputUiUtil.pGetUserEnum({
			title: `${ent.name} — Choose Character`,
			values: characters,
			isResolveItem: true,
			default: characters.find(it => it.id === activeId) || characters[0],
			fnDisplay: (it, i) => CharSheetStore.getLabel(it, i),
			buttonText: kind === "feat" ? "Check Prerequisites" : "Add to Character",
			elePost: veT`<div class="ve-mb-2">${role ? veT`<label class="ve-w-100">Role ${role}</label>` : null}<div class="ve-muted ve-small">${note}</div></div>`,
		});
		if (!character) return;
		const {id, state} = character;
		let classId = null;
		if (kind === "feat" || (kind === "spell" && state.classes?.length > 1)) {
			const {CharSheetCalc} = await import("./charsheet-calc.js");
			const data = await this.pGetData();
			const derived = CharSheetCalc.getDerived({data, state: {...state, wildShape: null}});
			if (kind === "feat" && !await CharSheetPrerequisites.pConfirm({feat: ent, state, derived, isPreview: true})) return;
			if (kind === "spell" && derived.spellcasting.casters.length > 1) {
				const caster = await InputUiUtil.pGetUserEnum({
					title: "Choose Spellcasting Class",
					values: derived.spellcasting.casters,
					isResolveItem: true,
					fnDisplay: it => it.name,
					buttonText: "Add Spell",
				});
				if (!caster) return;
				classId = caster.classId;
			}
		}
		const error = await CharSheetStore.pUpdateCharacter(id, latest => this.getPatch({state: latest, kind, ent, role: role?.value, classId}));
		if (error) return JqueryUtil.doToast({type: "warning", content: error});
		JqueryUtil.doToast({type: "success", content: `Added ${ent.name.qq()} to ${(state.name || "character").qq()}.`});
	}

	static getRoleSelect () {
		const sel = veT`<select class="ve-form-control ve-input-sm" aria-label="Creature role"></select>`;
		for (const [key, name] of Object.entries(CharSheetCreatures.ROLES)) sel.add(new Option(name, key));
		return sel;
	}

	static async pShowEmpty () {
		if (await InputUiUtil.pGetUserBoolean({
			title: "No Saved Characters",
			htmlDescription: "Create a character in this browser first.",
			textYes: "Open Character Sheet",
			textNo: "Cancel",
		})) window.location.href = UrlUtil.PG_CHAR_SHEET;
	}
}
