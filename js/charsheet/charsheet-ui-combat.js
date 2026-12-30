import {CharSheetCombat} from "./charsheet-combat.js";
import {CharSheetHomebrew} from "./charsheet-homebrew.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";
import {CharSheetUiModals} from "./charsheet-ui-modals.js";

/** Shared casting, concentration and effects controls. Only the last-cast undo belongs to the view. */
export class CharSheetUiCombat extends BaseComponent {
	constructor ({parent}) {
		super();
		this._parent = parent;
		parent._addHookAllBase(prop => {
			// Don't let an undo overwrite subsequent edits, e.g. manually restoring a slot.
			if (this._state.lastCast && Object.hasOwn(this._state.lastCast.before, prop)) this.clearUndo();
		});
	}

	_getDefaultState () { return {lastCast: null}; }
	get _char () { return this._parent._state; }
	get _derived () { return this._parent._derived; }
	_apply (patch) { this._parent._proxyAssignSimple("state", patch); }

	clearUndo () { this._state.lastCast = null; }

	undoCast () {
		if (!this._state.lastCast) return;
		const {before} = this._state.lastCast;
		this.clearUndo();
		this._apply(before);
	}

	getCastOptions (spell) {
		return CharSheetCombat.getCastOptions({spell, state: this._char, derived: this._derived});
	}

	doCast (spellId, {optionId, isSelf = false}) {
		const spell = this._derived.spells.find(it => it.id === spellId);
		if (!spell) return false;
		const durations = !spell.isCustom && this._parent.getData().getSpell(spell)?.duration;
		const duration = durations?.length ? Parser.spDurationToFull(durations, {isPlainText: true}).replace(/^Concentration, /, "") : "Manual duration";
		const cast = CharSheetCombat.getCastPatch({spell, state: this._char, derived: this._derived, optionId, isSelf, duration});
		if (!cast) return false;
		const before = Object.fromEntries(Object.keys(cast.patch).map(prop => [prop, this._char[prop]]));
		this._apply(cast.patch);
		this._state.lastCast = {name: spell.name, cost: cast.label.split(" (")[0], before};
		return true;
	}

	getCastButton (spell) {
		const btn = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-charsheet__cast no-print" aria-label="Cast ${spell.name.qq()}">Cast</button>`
			.vee.onn("click", () => this._pCast(spell));
		const options = this.getCastOptions(spell);
		btn.disabled = !options.length;
		if (options.length) btn.title = `Cast ${spell.name} · ${options.map(it => it.label).join(" / ")}`;
		else if (this._derived.castBlockReason) btn.title = this._derived.castBlockReason;
		else btn.title = spell.isPrepared ? "No eligible slots or uses remaining." : "Prepare this spell first.";
		return btn;
	}

	async _pCast (spell) {
		const options = this.getCastOptions(spell);
		if (!options.length) return;
		const replacement = spell.isConcentration && this._char.concentration;
		const effect = CharSheetCombat.getSpellEffect(spell);
		const result = await CharSheetUiModals.pGetEditedEntry({
			title: `Cast ${spell.name}`,
			textConfirm: replacement ? "Replace and Cast" : "Cast",
			htmlDescription: replacement
				? `This will end concentration on <b>${replacement.name.qq()}</b> and any linked effect.`
				: spell.isConcentration ? "This spell requires concentration." : null,
			entry: {optionId: options[0].id, isSelf: false},
			fields: [
				{prop: "optionId", label: "Cast using", kind: "select", values: options.map(it => it.id), fnDisplay: id => options.find(it => it.id === id).label},
				...(effect ? [{prop: "isSelf", label: `Apply ${CharSheetCombat.EFFECTS[effect].name} to my character`, kind: "bool"}] : []),
			],
		});
		if (!result) return;
		if (!this.doCast(spell.id, result)) JqueryUtil.doToast({type: "warning", content: "This casting option is no longer available."});
	}

	/* -------------------------------------------- */

	endConcentration () {
		this._apply(CharSheetCombat.getEndConcentrationPatch(this._char));
	}

	resolveSave (isSuccess) {
		const c = this._char.concentration;
		if (!c?.dcs.length) return;
		if (!isSuccess) return this.endConcentration();
		this._char.concentration = {...c, dcs: c.dcs.slice(1)};
	}

	async _pRollConcentration (evt) {
		const c = this._char.concentration;
		const save = this._derived.saves.con;
		const total = await CharSheetUiUtil.pRollD20({
			evt,
			rollerName: CharSheetUiUtil.getRollerName(this._char),
			label: `Concentration (DC ${c.dcs[0]})`,
			bonus: save.total,
			roll: save.roll,
			isResultUsed: true,
		});
		if (total == null || this._char.concentration !== c) return;
		const isSuccess = total >= c.dcs[0];
		this.resolveSave(isSuccess);
		JqueryUtil.doToast({type: isSuccess ? "success" : "warning", content: `${total} vs. DC ${c.dcs[0]}. Concentration ${isSuccess ? "maintained" : "ended"}.`});
	}

	setConditions (conditions, exhaustion) {
		const patch = {conditions, exhaustion};
		if (CharSheetCombat.isIncapacitated(conditions) || exhaustion === 6) Object.assign(patch, CharSheetCombat.getEndConcentrationPatch(this._char));
		if (conditions.includes("unconscious")) patch.activeEffects = this._char.activeEffects.filter(it => !it.isLinked && it.type !== "rage");
		// Restoring the HP maximum does not heal damage or restore HP lost to the reduced maximum.
		if (exhaustion < 4 && this._char.exhaustion >= 4) {
			if (this._char.wildShape) patch.wildShape = {...this._char.wildShape, hpCurrent: this._derived.hp.current};
			else patch.hpCurrent = this._derived.hp.current;
		}
		if (conditions.includes("unconscious") || exhaustion === 6) patch.wildShape = null;
		this._apply(patch);
	}

	_getConditionLink (name) {
		return CharSheetUiUtil.getEntityLinkHtml({tag: "condition", name: name.toTitleCase(), source: Parser.SRC_PHB});
	}

	async _pConditions () {
		const names = Parser.CONDITIONS.filter(it => it !== "exhaustion");
		const result = await CharSheetUiModals.pGetEditedEntry({
			title: "Conditions",
			hasPreviews: true,
			entry: {exhaustion: this._char.exhaustion, ...Object.fromEntries(names.map(it => [it, this._char.conditions.includes(it)]))},
			htmlDescription: "Hover over a condition for its rules. Incapacitation ends concentration. Adjust exhaustion after a qualifying rest.",
			fields: [
				{prop: "exhaustion", label: this._getConditionLink("exhaustion"), kind: "select", values: [0, 1, 2, 3, 4, 5, 6], fnDisplay: it => ["None", "1 · Checks at disadvantage", "2 · Half speed", "3 · Attacks and saves at disadvantage", "4 · Half maximum HP", "5 · No movement", "6 · Death"][it]},
				...names.map(name => ({prop: name, label: this._getConditionLink(name), kind: "bool"})),
			],
		});
		if (result) this.setConditions(names.filter(it => result[it]), result.exhaustion);
	}

	setEffect ({type, source, duration, spendRage = false, target, value}) {
		const def = CharSheetCombat.EFFECTS[type];
		const patch = {};
		if (type === "rage") {
			Object.assign(patch, CharSheetCombat.getEndConcentrationPatch(this._char));
			if (spendRage) {
				const rage = this._getRageResource();
				if (!rage?.remaining) return false;
				if (rage.max !== Infinity) patch.resourcesSpent = {...this._char.resourcesSpent, [rage.id]: rage.spent + 1};
			}
		}
		const effect = {type, source: source.trim() || (type === "rage" ? "Self" : "Ally"), duration: duration.trim() || def.duration, isLinked: false};
		if (type === "custom") Object.assign(effect, {target, value});
		const key = CharSheetCombat.getEffectKey(effect);
		patch.activeEffects = [...(patch.activeEffects || this._char.activeEffects).filter(it => CharSheetCombat.getEffectKey(it) !== key), effect];
		this._apply(patch);
		return true;
	}

	_getRageResource () { return this._derived.resources.find(it => it.id.startsWith("class:") && it.id.endsWith(":rage")); }

	async _pEffect () {
		const defs = CharSheetCombat.EFFECTS;
		const rage = this._getRageResource();
		const type = rage ? "rage" : "bless";
		const result = await CharSheetUiModals.pGetEditedEntry({
			title: "Add Effect",
			htmlDescription: "Apply an effect to this character. Reapplying a preset replaces it. Remove it when it expires. Rage ends concentration.",
			entry: {type, source: "", duration: "", target: "ac", value: 1, spendRage: !!rage && !this._char.activeEffects.some(it => it.type === "rage")},
			fields: [
				{prop: "type", label: "Effect", kind: "select", values: Object.keys(defs), fnDisplay: key => defs[key].name},
				{prop: "source", label: "Source", kind: "text", dependsOn: "type", fnGetField: value => ({placeholder: value.type === "rage" ? "Self" : value.type === "custom" ? "e.g. Half Cover" : "Ally"})},
				{prop: "target", label: "Applies to", kind: "select", values: CharSheetCombat.CUSTOM_TARGETS, fnDisplay: key => CharSheetHomebrew.getModifierTarget(key).name, dependsOn: "type", isHidden: value => value.type !== "custom"},
				{prop: "value", label: "Modifier", kind: "int", dependsOn: "type", isHidden: value => value.type !== "custom"},
				{prop: "duration", label: "Duration", kind: "text", dependsOn: "type", fnGetField: value => ({placeholder: defs[value.type].duration})},
				...(rage && rage.max !== Infinity ? [{prop: "spendRage", kind: "bool", label: `Spend a Rage use (${rage.remaining} remaining)`, dependsOn: "type", isHidden: value => value.type !== "rage"}] : []),
			],
			fnValidate: value => {
				if (value.type === "rage" && value.spendRage && !rage?.remaining) return "No Rage uses remaining.";
				if (value.type !== "custom") return null;
				if (!value.source.trim()) return "Name the source of this modifier.";
				if (!Number.isSafeInteger(value.value) || !value.value) return "Enter a non-zero modifier.";
			},
			textConfirm: "Apply",
		});
		if (result) this.setEffect(result);
	}

	getRestPatch ({isLong}) {
		if (isLong) return {concentration: null, activeEffects: []};
		const c = this._char.concentration;
		const spell = c && this._derived.spells.find(it => it.id === c.spellId);
		const durations = spell && !spell.isCustom && this._parent.getData().getSpell(spell)?.duration;
		const ends = durations?.length && durations.every(it => {
			const d = it.duration;
			return d && (["turn", "round", "minute"].includes(d.type) || (d.type === "hour" && d.amount <= 1));
		});
		return {
			...(ends ? {concentration: null} : {}),
			activeEffects: this._char.activeEffects.filter(it => {
				if (it.isLinked && ends) return false;
				return !["bless", "haste", "rage"].includes(it.type) || it.duration !== CharSheetCombat.EFFECTS[it.type].duration;
			}),
		};
	}

	/* -------------------------------------------- */

	async pEditTiming (actions) {
		const timings = CharSheetCombat.TIMINGS;
		const result = await CharSheetUiModals.pGetEditedEntry({
			title: "Action Timing",
			entry: Object.fromEntries(actions.map((it, i) => [i, this._char.actionTimings[it.key] || "auto"])),
			fields: actions.map((action, i) => ({
				prop: i,
				label: action.name.qq(),
				kind: "select",
				values: ["auto", ...Object.keys(timings)],
				fnDisplay: key => key === "auto" ? `Auto · ${timings[CharSheetCombat.getTiming(action, this._parent.getData())]}` : timings[key],
			})),
		});
		if (!result) return;
		const next = {...this._char.actionTimings};
		actions.forEach(({key}, i) => {
			if (result[i] === "auto") delete next[key];
			else next[key] = result[i];
		});
		this._char.actionTimings = next;
	}

	_renderConcentration (c) {
		const btnEnd = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-ml-auto" title="End concentration">End</button>`
			.vee.onn("click", () => this.endConcentration());
		const dc = c.dcs[0];
		const save = this._derived.saves.con;
		const btnRoll = veT`<button class="ve-btn ve-btn-xs ve-btn-primary" title="${CharSheetUiUtil.getTitle([...save.breakdown, CharSheetUiUtil.getRollHint()]).qq()}">Roll CON ${UiUtil.intToBonus(save.total)}${save.roll.isBlessed ? " +1d4" : ""}</button>`
			.vee.onn("click", evt => this._pRollConcentration(evt));
		const btnPass = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Mark a successful save">Pass</button>`
			.vee.onn("click", () => this.resolveSave(true));
		const btnFail = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Mark a failed save and end concentration">Fail</button>`
			.vee.onn("click", () => this.resolveSave(false));
		return veT`<div class="ve-charsheet__concentration">
			<div class="ve-charsheet__status-row"><b>Concentration</b> ${c.name.qq()} <span class="ve-small ve-muted">${c.duration.qq()}</span> ${btnEnd}</div>
			${dc ? veT`<div class="ve-charsheet__status-row ve-mt-1" role="status">
				<b>DC ${dc}${c.dcs.length > 1 ? ` (${c.dcs.length} saves)` : ""}</b> ${btnRoll} ${btnPass} ${btnFail}
			</div>` : null}
		</div>`;
	}

	renderStatus ({rests = null} = {}) {
		const wrp = veT`<div class="ve-charsheet__status no-print"></div>`;
		// Printed numbers include temporary bonuses. Identify their sources on the Character page.
		const print = rests ? veT`<div class="ve-charsheet__print-only ve-small"></div>` : null;
		const btnConditions = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-list-alt", title: "Manage conditions and exhaustion", text: "Conditions"})
			.vee.onn("click", () => this._pConditions());
		const btnEffect = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-plus", title: "Add a temporary effect", text: "Effect"})
			.vee.onn("click", () => this._pEffect());
		const btnUndo = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-ml-auto" title="Undo last cast">Undo</button>`
			.vee.onn("click", () => this.undoCast());
		const hk = () => {
			const {conditions, exhaustion, activeEffects, concentration} = this._char;
			const {lastCast} = this._state;
			const links = conditions.map(it => this._getConditionLink(it));
			if (exhaustion) links.push(`${this._getConditionLink("exhaustion")} ${exhaustion}${exhaustion === 6 ? " (Death)" : ""}`);
			if (print) {
				const summary = [
					...conditions.map(it => it.toTitleCase()),
					exhaustion ? `Exhaustion ${exhaustion}` : null,
					...activeEffects.map(it => it.type === "custom" ? `${it.source} (${CharSheetHomebrew.getModifierDescription(it)})` : CharSheetCombat.EFFECTS[it.type].name),
					concentration ? `Concentrating on ${concentration.name}` : null,
				].filter(Boolean);
				print.vee.txt(summary.join(" · ")).vee.toggle(!!summary.length);
			}
			const effects = activeEffects.map(effect => {
				const def = CharSheetCombat.EFFECTS[effect.type];
				const name = effect.type === "custom" ? CharSheetHomebrew.getModifierDescription(effect) : def.name;
				const remove = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-ml-auto" aria-label="Remove ${name.qq()} effect">Remove</button>`
					.vee.onn("click", () => this._char.activeEffects = this._char.activeEffects.filter(it => it !== effect));
				return veT`<div class="ve-charsheet__status-row" title="${def.description.qq()}">
					<b>${name.qq()}</b> <span class="ve-small">${effect.source.qq()} · ${effect.duration.qq()}</span> ${remove}
				</div>`;
			});
			wrp.replaceChildren(veT`<div class="ve-charsheet__status-row ${rests ? "ve-flex-h-center" : ""}">
				${rests}
				<div class="ve-btn-group">${btnConditions}${btnEffect}</div>
			</div>`, ...effects);
			if (links.length) wrp.append(veT`<div class="ve-charsheet__status-row">${links.join(", ")}</div>`);
			if (concentration) wrp.append(this._renderConcentration(concentration));
			if (lastCast) {
				wrp.append(veT`<div class="ve-charsheet__status-row" role="status">
				<span>Cast ${lastCast.name.qq()} · ${lastCast.cost.qq()}</span>${Object.keys(lastCast.before).length ? btnUndo : null}
			</div>`);
			}
		};
		["conditions", "exhaustion", "activeEffects", "concentration"].forEach(prop => this._parent._addHookBase(prop, hk));
		this._parent._addHook("derived", "saves", hk);
		this._addHookBase("lastCast", hk);
		hk();
		return print ? veT`<div>${wrp}${print}</div>` : wrp;
	}
}
