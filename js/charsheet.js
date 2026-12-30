import {CharSheetConsts} from "./charsheet/charsheet-consts.js";
import {CharSheetData} from "./charsheet/charsheet-data.js";
import {CharSheetUi} from "./charsheet/charsheet-ui.js";
import {CharSheetStore} from "./charsheet/charsheet-store.js";

/**
 * The character sheet page. Handles the list of saved characters (stored in the browser), switching between them,
 *   and importing/exporting/printing; the sheet itself is `CharSheetUi`.
 */
class CharSheetPage {
	constructor () {
		this._data = null;
		this._ui = null;

		this._characters = []; // `[{id, state}]`
		this._activeId = null;
		this._pendingSave = null;
		this._lastRead = [];
		this._isRefreshing = false;

		this._selCharacter = null;
	}

	async pInit () {
		await Promise.all([
			PrereleaseUtil.pInit(),
			BrewUtil2.pInit(),
		]);
		await ExcludeUtil.pInitialise();

		this._data = new CharSheetData();
		await this._data.pInit();

		this._ui = new CharSheetUi({data: this._data});

		await this._pLoadCharacters();
		this._ui.setStateFrom(this._getActiveCharacter());

		const pSaveThrottled = MiscUtil.throttle(this._pDoSave.bind(this), 250);
		this._ui.addHookAll("state", () => {
			if (this._isRefreshing) return;
			this._doSyncActiveCharacter();
			pSaveThrottled();
		});
		if (globalThis.BroadcastChannel) {
			this._channel = new BroadcastChannel(CharSheetStore.CHANNEL);
			this._channel.onmessage = () => this._pReconcileCharacters({isSave: false});
		}

		const wrp = veEs(`#charsheet-main`);
		wrp.vee.empty();
		veT`<div class="ve-flex-col ve-w-100">
			${this._render_toolbar()}
			<div class="ve-charsheet__wrp-ui"></div>
		</div>`.vee.appendTo(wrp);
		this._ui.render(wrp.vee.find(".ve-charsheet__wrp-ui"));

		// Mobile keyboards and autofill can edit text without a keyup. Flush delayed edits before leaving.
		const commitText = () => {
			if (wrp.contains(document.activeElement)) document.activeElement.vee.trigger("instantKeyup");
		};
		wrp.addEventListener("input", MiscUtil.debounce(commitText, UiUtil.TYPE_TIMEOUT_MS));
		document.addEventListener("visibilitychange", () => {
			if (!document.hidden) return;
			commitText();
			pSaveThrottled.flush();
		});
		window.addEventListener("beforeunload", evt => {
			if (wrp.contains(document.activeElement)) document.activeElement.blur();
			// An idle tab must not overwrite newer characters saved in another tab.
			pSaveThrottled.flush();
			if (!this._pendingSave) return;
			// IndexedDB writes may not finish during navigation. Keep only the active character for recovery.
			try {
				StorageUtil.syncSetForPage(CharSheetConsts.STORAGE_KEY_PENDING_CHARACTER, this._getActiveCharacter());
			} catch {
				// If the backup exceeds the browser quota, allow the user to wait for the async save.
				evt.preventDefault();
				evt.returnValue = true;
			}
		});

		window.dispatchEvent(new Event("toolsLoaded"));
	}

	/* -------------------------------------------- */

	// region Storage

	async _pLoadCharacters () {
		const roster = await CharSheetStore.pWithLock(async () => {
			const loaded = await CharSheetStore.pGetRoster();
			if (loaded.pending) await CharSheetStore.pWrite(loaded);
			return loaded;
		});
		this._characters = roster.characters;
		this._lastRead = MiscUtil.copyFast(this._characters);
		if (!this._characters.length) this._characters.push(this._getNewCharacter());
		this._activeId = this._characters.some(it => it.id === roster.activeId) ? roster.activeId : this._characters[0].id;
	}

	async _pDoSave () {
		this._doSyncActiveCharacter();
		const save = this._pendingSave = this._pReconcileCharacters({isSave: true});
		try {
			await save;
		} finally {
			if (this._pendingSave === save) this._pendingSave = null;
		}
	}

	async _pReconcileCharacters ({isSave}) {
		await CharSheetStore.pWithLock(async () => {
			const {characters: stored, pending} = await CharSheetStore.pGetRoster();
			const prev = this._getActiveCharacter();
			this._characters = CharSheetStore.merge({before: this._lastRead, local: this._characters, stored});
			if (!this._characters.length) this._characters.push(this._getNewCharacter());
			if (!this._getActiveCharacter()) this._activeId = this._characters[0].id;
			const active = this._getActiveCharacter();
			if (!CollectionUtil.deepEquals(prev, active)) {
				this._isRefreshing = true;
				try {
					this._ui.setStateFrom(active, true);
				} finally {
					this._isRefreshing = false;
				}
			}
			this._doUpdateCharacterSelect();
			const snapshot = MiscUtil.copyFast(isSave ? this._characters : stored);
			if (isSave) await CharSheetStore.pWrite({characters: snapshot, activeId: this._activeId, pending});
			this._lastRead = snapshot;
		});
	}

	_getNewCharacter () {
		return {id: CryptUtil.uid(), ...this._ui.getDefaultSaveableState()};
	}

	_getActiveCharacter () { return this._characters.find(it => it.id === this._activeId); }

	_doSyncActiveCharacter () {
		const character = this._getActiveCharacter();
		if (!character) return;
		character.state = this._ui.getSaveableState().state;
		this._doUpdateCharacterSelect();
	}

	_doSetActiveCharacter (id) {
		this._doSyncActiveCharacter();
		this._activeId = id;
		this._ui.setStateFrom(this._getActiveCharacter(), true);
		this._ui.setActiveTabDefault();
		this._doUpdateCharacterSelect();
		this._pDoSave().then(null);
	}

	// endregion

	/* -------------------------------------------- */

	// region Toolbar

	_doUpdateCharacterSelect () {
		if (!this._selCharacter) return;
		const html = this._characters
			.map((it, ix) => `<option value="${it.id.qq()}">${CharSheetStore.getLabel(it, ix).qq()}</option>`)
			.join("");
		if (this._selCharacter.innerHTML !== html) this._selCharacter.innerHTML = html;
		this._selCharacter.value = this._activeId;
	}

	_render_toolbar () {
		this._selCharacter = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-charsheet__sel-character", title: "Switch character"});
		this._selCharacter.addEventListener("change", () => this._doSetActiveCharacter(this._selCharacter.value));
		this._doUpdateCharacterSelect();

		const btnNew = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="New character"><span aria-hidden="true" class="glyphicon glyphicon-plus"></span> New</button>`
			.vee.onn("click", () => this._pDoNew());
		const menu = ContextUtil.getMenu([
			new ContextUtil.Action("Duplicate Character", () => this._pDoDuplicate()),
			new ContextUtil.Action("Import from File", () => this._pDoImport()),
			new ContextUtil.Action("Export to File", () => this._doExport()),
			new ContextUtil.Action("Homebrew Files", () => this._pDoManageBrew()),
			null,
			new ContextUtil.Action("Delete Character", () => this._pDoDelete(), {style: "text-danger"}),
		]);
		const btnManage = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Manage characters and homebrew files" aria-expanded="false">Manage <span class="ve-caret"></span></button>`
			.vee.onn("click", evt => {
				if (menu.isOpen()) return menu.close();
				const {bottom, right} = btnManage.getBoundingClientRect();
				ContextUtil.pOpenMenu(evt, menu, {xPos: window.innerWidth - right, isFromRight: true, yPos: window.scrollY + bottom});
			});
		menu.on("open", () => btnManage.vee.attr("aria-expanded", "true"));
		menu.on("close", () => btnManage.vee.attr("aria-expanded", "false"));
		const btnPrint = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Print or save as PDF" aria-label="Print or save as PDF"><span aria-hidden="true" class="glyphicon glyphicon-print"></span><span class="ve-mobile-xs__hidden"> Print</span></button>`
			.vee.onn("click", () => window.print());

		return veT`<div class="ve-charsheet__toolbar no-print">
			${this._selCharacter}
			<div class="ve-btn-group">${btnNew}${btnManage}</div>
			<span class="ve-ml-auto ve-small ve-muted ve-mobile-sm__hidden">Autosaves in this browser</span>
			${btnPrint}
		</div>`;
	}

	/** Open the site's homebrew manager. Adding or removing homebrew reloads the page, so save first. */
	async _pDoManageBrew () {
		await this._pDoSave();
		const {ManageBrewUi} = await import("./utils-brew/utils-brew-ui-manage.js");
		await ManageBrewUi.pDoManageBrew({brewUtil: BrewUtil2});
	}

	async _pDoNew () {
		const character = this._getNewCharacter();
		this._characters.push(character);
		this._doSetActiveCharacter(character.id);
	}

	async _pDoDuplicate () {
		this._doSyncActiveCharacter();
		const active = this._getActiveCharacter();
		const character = {id: CryptUtil.uid(), state: MiscUtil.copyFast(active.state)};
		character.state.name = `${active.state.name || "Unnamed Character"} (Copy)`;
		this._characters.push(character);
		this._doSetActiveCharacter(character.id);
	}

	async _pDoDelete () {
		const active = this._getActiveCharacter();
		if (!await InputUiUtil.pGetUserBoolean({
			title: "Delete Character",
			htmlDescription: `Delete "${(active.state.name || "Unnamed Character").qq()}"? This cannot be undone. Export first to keep a copy.`,
			textYes: "Delete",
			textNo: "Cancel",
		})) return;

		this._characters = this._characters.filter(it => it.id !== active.id);
		if (!this._characters.length) this._characters.push(this._getNewCharacter());
		this._activeId = this._characters[0].id;
		this._ui.setStateFrom(this._getActiveCharacter(), true);
		this._ui.setActiveTabDefault();
		this._doUpdateCharacterSelect();
		await this._pDoSave();
	}

	async _pDoImport () {
		const {jsons, errors} = await InputUiUtil.pGetUserUploadJson({expectedFileTypes: [CharSheetConsts.FILE_TYPE]});
		DataUtil.doHandleFileLoadErrorsGeneric(errors);
		if (!jsons?.length) return;

		const imported = jsons
			.map(json => this._ui.getImportState(json?.state))
			.filter(Boolean)
			.map(state => ({id: CryptUtil.uid(), state}));
		if (!imported.length) return JqueryUtil.doToast({type: "warning", content: "No valid character found. Choose a character sheet JSON export."});

		this._characters.push(...imported);
		this._doSetActiveCharacter(imported.last().id);
		JqueryUtil.doToast({type: "success", content: `Loaded ${imported.length === 1 ? "1 character" : `${imported.length} characters`}.`});
	}

	_doExport () {
		const name = (this._ui.getCharacterName() || "character").trim().replace(/[^\w-]+/g, "-").toLowerCase();
		DataUtil.userDownload(`charsheet-${name}`, this._ui.getSaveableState(), {fileType: CharSheetConsts.FILE_TYPE});
	}

	// endregion
}

const charSheetPage = new CharSheetPage();
window.addEventListener("load", () => charSheetPage.pInit());
