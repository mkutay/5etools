import {CharSheetCreatures} from "./charsheet-creatures.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";
import {CharSheetUiModals} from "./charsheet-ui-modals.js";

export class CharSheetUiCreatures {
	constructor ({parent}) { this._parent = parent; }
	get _state () { return this._parent._state; }

	async _pAdd () {
		const data = this._parent.getData();
		const [selection] = await data.pGetModalSelection({modalFilter: await data.pGetModalFilterCreatures()});
		if (!selection) return;
		const mon = await CharSheetCreatures.pGetMonster({name: selection.name, source: selection.values.sourceJson});
		if (!mon) return JqueryUtil.doToast({type: "warning", content: "This creature is unavailable."});
		const role = await InputUiUtil.pGetUserEnum({
			title: `Add ${mon.name}`,
			values: Object.keys(CharSheetCreatures.ROLES),
			fnDisplay: key => CharSheetCreatures.ROLES[key],
			default: "companion",
			isResolveItem: true,
			buttonText: "Add Creature",
		});
		if (!role) return;
		const {patch, error} = CharSheetCreatures.getAddPatch({state: this._state, mon, role});
		if (error) return JqueryUtil.doToast({type: "warning", content: error});
		this._state.creatures = patch.creatures;
	}

	async _pShow (creature) {
		const mon = await CharSheetCreatures.pGetMonster(creature);
		if (!mon) return JqueryUtil.doToast({type: "warning", content: "The original bestiary entry is unavailable."});
		const {eleModalInner} = UiUtil.getShowModal({title: mon.name, isMinHeight0: true, isMaxWidth640p: true, zIndex: Renderer.hover.MIN_Z_INDEX - 1});
		eleModalInner.vee.appends(veT`<table class="ve-stats ve-w-100">${Renderer.monster.getCompactRenderedString(mon)}</table>`);
	}

	async _pTransform (form) {
		const res = CharSheetCreatures.getWildShapeResource(this._parent._derived);
		const warning = CharSheetCreatures.getFormWarning({form, state: this._state});
		const isLimited = res && res.max !== Infinity;
		const value = await CharSheetUiModals.pGetEditedEntry({
			title: `Wild Shape — ${form.name}`,
			htmlDescription: `${warning ? `<div class="ve-charsheet__banner">${warning}</div>` : ""}Use ${form.hpMax} form HP and AC ${form.ac}. Equipment merges into the form. At zero form HP you revert and excess damage carries over.`,
			fields: isLimited ? [{prop: "isSpend", kind: "bool", label: `Spend one Wild Shape use (${res.remaining} left)`}] : [],
			entry: {isSpend: !!isLimited},
			fnValidate: it => it.isSpend && !res.remaining ? "No Wild Shape uses left. Uncheck to track the cost manually." : null,
			textConfirm: "Transform",
		});
		if (value && !this._parent.doWildShape(form.id, value)) JqueryUtil.doToast({type: "warning", content: "Check current hit points and Wild Shape uses."});
	}

	_getBtnView (creature, label) {
		return veT`<button class="ve-btn ve-btn-xs ve-btn-default no-print" aria-label="View ${creature.name.qq()} stat block">${label}</button>`
			.vee.onn("click", () => this._pShow(creature));
	}

	renderActive () {
		const wrp = veT`<div class="ve-charsheet__concentration ve-charsheet__status-row"></div>`;
		const hk = () => {
			const form = CharSheetCreatures.getForm(this._state);
			wrp.vee.empty().vee.toggle(!!form);
			if (!form) return;
			const revert = veT`<button class="ve-btn ve-btn-xs ve-btn-primary no-print">Revert</button>`.vee.onn("click", () => this._parent.revertWildShape());
			wrp.append(veT`<b>Wild Shape</b>`, form.name, this._getBtnView(form, "Actions"), revert);
		};
		this._parent._addHookBase("wildShape", hk);
		this._parent._addHookBase("creatures", hk);
		hk();
		return wrp;
	}

	_renderRow (it) {
		const isActive = this._state.wildShape?.id === it.id;
		const hp = it.role === "form" || !it.hpMax ? null : veT`<input class="ve-form-control ve-input-xs ve-charsheet__creature-hp" inputmode="numeric" aria-label="${it.name.qq()} hit points">`;
		if (hp) {
			hp.value = it.hpCurrent;
			hp.vee.onn("change", () => {
				const n = Math.round(Number(hp.value));
				if (!Number.isFinite(n)) return hp.value = it.hpCurrent;
				this._state.creatures = this._state.creatures.map(other => other.id === it.id ? {...other, hpCurrent: Math.max(0, Math.min(n, it.hpMax))} : other);
			});
		}
		const remove = isActive ? null : CharSheetUiUtil.getBtnRemove(`Remove ${it.name}`)
			.vee.onn("click", () => this._state.creatures = this._state.creatures.filter(other => other.id !== it.id));
		const transform = this._state.wildShape || it.role !== "form" ? null
			: veT`<button class="ve-btn ve-btn-xs ve-btn-default no-print">Transform</button>`.vee.onn("click", () => this._pTransform(it));
		const href = `${UrlUtil.PG_BESTIARY}#${UrlUtil.URL_TO_HASH_BUILDER[UrlUtil.PG_BESTIARY](it)}`;
		const hpDisplay = isActive
			? veT`<div class="ve-no-wrap">${this._parent._derived.hp.current}/${this._parent._derived.hp.max} HP</div>`
			: it.hpMax ? veT`<div class="ve-flex-v-center ve-no-wrap">${hp}${hp ? "/" : ""}${it.hpMax} HP</div>` : null;
		return veT`<div class="ve-charsheet__creature">
			<div><a href="${href.qq()}" target="_blank" rel="noopener">${it.name.qq()}</a>
				<div class="ve-small ve-muted">${CharSheetCreatures.ROLES[it.role]}${it.ac == null ? "" : ` · AC ${it.ac}`}</div></div>
			${hpDisplay}
			${isActive ? veT`<b>Active</b>` : transform}
			${this._getBtnView(it, "View")}${remove}
		</div>`;
	}

	render () {
		const rows = veT`<div></div>`;
		const btn = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-plus", title: "Add a companion, familiar or Wild Shape form", text: "Creature"})
			.vee.onn("click", () => this._pAdd());
		const box = CharSheetUiUtil.getBox({label: "Creatures", isLabelTop: true, eleControls: btn, body: rows});
		const hk = () => {
			rows.replaceChildren(...this._state.creatures.map(it => this._renderRow(it)));
			box.vee.toggleClass("no-print", !this._state.creatures.length);
		};
		this._parent._addHookBase("creatures", hk);
		this._parent._addHookBase("wildShape", hk);
		hk();
		return box;
	}
}
