import {CharSheetConsts} from "./charsheet-consts.js";

/** Keep reference pages and the DM Screen in the sheet's existing, browser-local storage namespace. */
export class CharSheetStore {
	static CHANNEL = "5etools.charsheet";
	static _getPage () { return {page: UrlUtil.PG_CHAR_SHEET}; }

	static getLabel ({state}, ix) {
		const name = state.name?.trim() || `Unnamed ${ix + 1}`;
		const classes = (state.classes || []).map(it => `${it.name} ${it.level}`).join("/");
		return classes ? `${name} (${classes})` : name;
	}

	static async pGetRoster () {
		const [stored, activeId] = await Promise.all([
			StorageUtil.pGetForPage(CharSheetConsts.STORAGE_KEY_CHARACTERS, this._getPage()),
			StorageUtil.pGetForPage(CharSheetConsts.STORAGE_KEY_ACTIVE_ID, this._getPage()),
		]);
		const characters = (stored || []).filter(it => it?.id && it.state);
		const pending = StorageUtil.syncGet(StorageUtil.getPageKey(CharSheetConsts.STORAGE_KEY_PENDING_CHARACTER, UrlUtil.PG_CHAR_SHEET));
		if (!pending?.id || !pending.state) return {characters, activeId};
		const ix = characters.findIndex(it => it.id === pending.id);
		if (~ix) characters[ix] = pending;
		else characters.push(pending);
		return {characters, activeId: pending.id, pending};
	}

	static async pWithLock (fn) {
		return globalThis.navigator?.locks ? navigator.locks.request(this.CHANNEL, fn) : fn();
	}

	static async pWrite ({characters, activeId, pending}) {
		await StorageUtil.pSetForPage(CharSheetConsts.STORAGE_KEY_CHARACTERS, characters, this._getPage());
		if (activeId) await StorageUtil.pSetForPage(CharSheetConsts.STORAGE_KEY_ACTIVE_ID, activeId, this._getPage());
		if (!pending) return;
		const key = StorageUtil.getPageKey(CharSheetConsts.STORAGE_KEY_PENDING_CHARACTER, UrlUtil.PG_CHAR_SHEET);
		if (CollectionUtil.deepEquals(pending, StorageUtil.syncGet(key))) StorageUtil.syncRemove(key);
	}

	static _mergeEntries ({base, local, remote, isItems}) {
		const previous = new Map(base.map(it => [it.id, it]));
		const incoming = new Map(remote.map(it => [it.id, it]));
		const entries = local.map(it => {
			const old = previous.get(it.id);
			const latest = incoming.get(it.id);
			if (!old || !latest) return it;
			if (CollectionUtil.deepEquals(it, old)) return latest;
			// Adding another copy from Items can coincide with equipping an existing stack.
			if (isItems && latest.quantity !== old.quantity && it.quantity === old.quantity) return {...it, quantity: latest.quantity};
			return it;
		});
		const known = new Set([...previous.keys(), ...local.map(it => it.id)]);
		return [...entries, ...remote.filter(it => !known.has(it.id))];
	}

	/** Apply just the local edits since the last read. Preserve additions from a reference page while this tab was idle. */
	static merge ({before, local, stored}) {
		if (CollectionUtil.deepEquals(before, stored)) return local;
		const previous = new Map(before.map(it => [it.id, it.state]));
		const changes = new Map(local.map(it => [it.id, it.state]));
		const out = stored.filter(it => !previous.has(it.id) || changes.has(it.id)).map(character => {
			const base = previous.get(character.id);
			const edited = changes.get(character.id);
			if (!base || !edited) return character;
			const state = {...character.state};
			for (const [prop, value] of Object.entries(edited)) {
				if (CollectionUtil.deepEquals(value, base[prop])) continue;
				if (["items", "spells", "creatures", "featsCustom"].includes(prop) && state[prop]?.length) {
					state[prop] = this._mergeEntries({base: base[prop] || [], local: value, remote: state[prop], isItems: prop === "items"});
				} else state[prop] = value;
			}
			return {id: character.id, state};
		});
		return [...out, ...local.filter(it => !previous.has(it.id) && !stored.some(other => other.id === it.id))];
	}

	static async pUpdateCharacter (id, fnGetPatch) {
		return this.pWithLock(async () => {
			const {characters, pending} = await this.pGetRoster();
			const character = characters.find(it => it.id === id);
			if (!character) return "That character is no longer available.";
			const {patch, error} = fnGetPatch(character.state);
			if (error) return error;
			// The target may also be the pending recovery copy checked by pWrite.
			const updated = characters.map(it => it === character ? {id, state: {...character.state, ...patch}} : it);
			await this.pWrite({characters: updated, pending, activeId: pending?.id});
			if (globalThis.BroadcastChannel) {
				const channel = new BroadcastChannel(this.CHANNEL);
				channel.postMessage(id);
				channel.close();
			}
			return null;
		});
	}
}
