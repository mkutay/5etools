import {CharSheetConsts} from "./charsheet-consts.js";
import {CharSheetCalc} from "./charsheet-calc.js";
import {CharSheetEquipmentUtil} from "./charsheet-equipment.js";
import {CharSheetHomebrew} from "./charsheet-homebrew.js";
import {CharSheetResources} from "./charsheet-resources.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";

/**
 * Dialogs: level up, starting equipment, and the editors for homebrew content.
 * Each takes the character (`CharSheetUi`) as `ui`, and makes its changes through `ui`'s public methods.
 */
export class CharSheetUiModals {
	static _getModal ({title, isWide = false}) {
		return UiUtil.getShowModal({
			title,
			isMinHeight0: true,
			isHeaderBorder: true,
			hasFooter: true,
			isUncappedHeight: true,
			isMaxWidth640p: !isWide,
		});
	}

	static _getFooter ({doClose, textConfirm, fnOnConfirm, eleLeft = null}) {
		const btnCancel = veT`<button class="ve-btn ve-btn-default ve-btn-sm ve-mr-2">Cancel</button>`
			.vee.onn("click", () => doClose(false));
		const btnConfirm = veT`<button class="ve-btn ve-btn-primary ve-btn-sm">${textConfirm}</button>`
			.vee.onn("click", () => fnOnConfirm());
		return {
			btnConfirm,
			ele: veT`<div class="ve-flex-v-center ve-w-100 ve-py-2">
				${eleLeft}
				<div class="ve-flex-v-center ve-ml-auto">${btnCancel}${btnConfirm}</div>
			</div>`,
		};
	}

	/* -------------------------------------------- */

	// region Forms

	/**
	 * Edit a plain object in a dialog.
	 * @param title
	 * @param entry The object to edit; a copy is edited, and returned if the user saves.
	 * @param fields `[{prop, label, kind, ...}]`; `kind` is one of `text`, `textarea`, `int`, `number`, `select`,
	 *   `groupedSelect`, `bool`. `fnGetField(value)` can override a field's options based on the other values;
	 *   `isHidden(value)` hides it; `isRerender` redraws the form when it changes.
	 * @param [fnValidate] Return an error message to stop the dialog from closing.
	 * @param [fnOnChange] Called with `(value, prop)` after a change, e.g. to reset a dependent value.
	 */
	static async pGetEditedEntry ({title, entry, fields, fnValidate = null, fnOnChange = null, textConfirm = "Save"}) {
		const value = MiscUtil.copyFast(entry);
		const {eleModalInner, eleModalFooter, doClose, pGetResolved} = this._getModal({title});

		const wrpForm = veT`<div class="ve-charsheet__form"></div>`;
		const doConfirm = () => {
			const err = fnValidate?.(value);
			if (err) return JqueryUtil.doToast({type: "warning", content: err});
			doClose(true);
		};
		const render = () => {
			wrpForm.vee.empty();
			fields
				.filter(field => !field.isHidden?.(value))
				.forEach(field => wrpForm.vee.appends(this._getFormRow({
					field: field.fnGetField ? {...field, ...field.fnGetField(value)} : field,
					value,
					fnOnChange: (prop, isRerender) => {
						fnOnChange?.(value, prop);
						if (isRerender) render();
					},
					fnOnEnter: doConfirm,
				})));
		};
		render();

		eleModalInner.vee.appends(wrpForm);
		eleModalFooter.vee.appends(this._getFooter({doClose, textConfirm, fnOnConfirm: doConfirm}).ele);
		wrpForm.querySelector("input, select, textarea")?.focus();

		const [isDataEntered] = await pGetResolved();
		return isDataEntered ? value : null;
	}

	static _getFormRow ({field, value, fnOnChange, fnOnEnter}) {
		const {prop, label, kind, placeholder = "", hint = null, isRerender = false} = field;
		const onChange = () => fnOnChange(prop, isRerender || field.kind === "select" || field.kind === "groupedSelect");
		const onKeydown = evt => {
			if (evt.key === "Enter" && !evt.shiftKey && kind !== "textarea") {
				evt.preventDefault();
				fnOnEnter();
			}
		};

		let ipt;
		switch (kind) {
			case "textarea": {
				ipt = veT`<textarea class="ve-form-control ve-input-xs ve-charsheet__form-textarea" placeholder="${placeholder.qq()}"></textarea>`;
				ipt.value = value[prop] ?? "";
				ipt.addEventListener("input", () => value[prop] = ipt.value);
				break;
			}
			case "int":
			case "number": {
				ipt = veT`<input class="ve-form-control ve-input-xs ve-text-center ve-charsheet__form-ipt-num" inputmode="${kind === "int" ? "numeric" : "decimal"}" placeholder="${placeholder.qq()}">`;
				ipt.value = value[prop] ?? "";
				ipt.addEventListener("change", () => {
					const raw = ipt.value.trim();
					if (!raw && field.isAllowNull) {
						value[prop] = null;
						return onChange();
					}
					const n = kind === "int" ? Math.round(Number(raw)) : Number(raw);
					if (!Number.isFinite(n)) {
						ipt.value = value[prop] ?? "";
						return;
					}
					value[prop] = field.min != null ? Math.max(field.min, n) : n;
					ipt.value = value[prop];
					onChange();
				});
				ipt.addEventListener("keydown", onKeydown);
				break;
			}
			case "select": {
				ipt = veE({tag: "select", clazz: "ve-form-control ve-input-xs"});
				ipt.innerHTML = field.values.map(v => `<option value="${`${v}`.qq()}">${`${field.fnDisplay ? field.fnDisplay(v) : v}`.qq()}</option>`).join("");
				ipt.value = `${value[prop] ?? field.values[0]}`;
				ipt.addEventListener("change", () => {
					const v = field.values.find(it => `${it}` === ipt.value);
					value[prop] = v;
					onChange();
				});
				break;
			}
			case "groupedSelect": {
				ipt = veE({tag: "select", clazz: "ve-form-control ve-input-xs"});
				ipt.innerHTML = field.groups
					.map(group => `<optgroup label="${group.name.qq()}">${group.options.map(opt => `<option value="${`${opt.value}`.qq()}">${opt.name.qq()}</option>`).join("")}</optgroup>`)
					.join("");
				ipt.value = value[prop] ?? "";
				ipt.addEventListener("change", () => {
					value[prop] = ipt.value;
					onChange();
				});
				break;
			}
			case "bool": {
				const cb = veT`<input type="checkbox">`;
				cb.checked = !!value[prop];
				cb.addEventListener("change", () => {
					value[prop] = cb.checked;
					onChange();
				});
				return veT`<label class="ve-charsheet__form-row ve-charsheet__form-row--bool">
					${cb}<span>${label}</span>
					${hint ? `<span class="ve-muted ve-small">${hint}</span>` : null}
				</label>`;
			}
			default: {
				ipt = veT`<input class="ve-form-control ve-input-xs" placeholder="${placeholder.qq()}">`;
				ipt.value = value[prop] ?? "";
				ipt.addEventListener("input", () => value[prop] = ipt.value);
				ipt.addEventListener("keydown", onKeydown);
				if (field.datalist) {
					const id = `charsheet-datalist-${CryptUtil.uid()}`;
					ipt.setAttribute("list", id);
					return veT`<label class="ve-charsheet__form-row">
						<span>${label}</span>
						<div class="ve-flex-col">${ipt}<datalist id="${id}">${field.datalist.map(it => `<option value="${`${it}`.qq()}">`).join("")}</datalist></div>
						${hint ? `<span></span><span class="ve-muted ve-small">${hint}</span>` : null}
					</label>`;
				}
			}
		}

		return veT`<label class="ve-charsheet__form-row">
			<span>${label}</span>
			${ipt}
			${hint ? `<span></span><span class="ve-muted ve-small">${hint}</span>` : null}
		</label>`;
	}

	// endregion

	/* -------------------------------------------- */

	// region Homebrew editors

	static _getTargetDefaultValue (target) {
		switch (target?.kind) {
			case CharSheetHomebrew.KIND_NUMBER: return 1;
			case CharSheetHomebrew.KIND_SELECT: return target.values[0];
			default: return "";
		}
	}

	static async pEditModifier ({modifier = null} = {}) {
		const isNew = !modifier;
		const groups = CharSheetHomebrew.getModifierGroups();
		return this.pGetEditedEntry({
			title: isNew ? "Add Homebrew Bonus" : "Edit Homebrew Bonus",
			textConfirm: isNew ? "Add" : "Save",
			entry: modifier || CharSheetHomebrew.getNewModifier(),
			fields: [
				{
					prop: "target",
					label: "Applies to",
					kind: "groupedSelect",
					groups: groups.map(group => ({name: group.name, options: group.targets.map(t => ({value: t.id, name: t.name}))})),
				},
				{
					prop: "value",
					label: "Value",
					fnGetField: value => {
						const target = CharSheetHomebrew.getModifierTarget(value.target);
						switch (target?.kind) {
							case CharSheetHomebrew.KIND_NUMBER: return {kind: "int", placeholder: "e.g. 1 or -2", hint: "Use a negative number for a penalty."};
							case CharSheetHomebrew.KIND_SELECT: return {kind: "select", values: target.values, fnDisplay: target.fnDisplay};
							default: return {kind: "text", placeholder: target?.placeholder || ""};
						}
					},
				},
				{prop: "label", label: "Source", kind: "text", placeholder: "e.g. Cloak of the Bat, DM's blessing", hint: "Shown when you hover over the value it changes."},
			],
			fnOnChange: (value, prop) => {
				if (prop === "target") value.value = this._getTargetDefaultValue(CharSheetHomebrew.getModifierTarget(value.target));
			},
			fnValidate: value => {
				const target = CharSheetHomebrew.getModifierTarget(value.target);
				if (!target) return "Choose what the bonus applies to.";
				if (target.kind === CharSheetHomebrew.KIND_NUMBER && !Number(value.value)) return "Enter a non-zero number.";
				if (target.kind !== CharSheetHomebrew.KIND_NUMBER && !`${value.value ?? ""}`.trim()) return "Enter a value.";
				return null;
			},
		});
	}

	static async pEditFeature ({feature = null} = {}) {
		const isNew = !feature;
		return this.pGetEditedEntry({
			title: isNew ? "Add Homebrew Feature" : "Edit Homebrew Feature",
			textConfirm: isNew ? "Add" : "Save",
			entry: feature || CharSheetHomebrew.getNewFeature(),
			fields: [
				{prop: "name", label: "Name", kind: "text", placeholder: "e.g. Blessing of the Raven Queen"},
				{prop: "text", label: "Description", kind: "textarea", placeholder: "What the feature does"},
				{prop: "uses", label: "Uses", kind: "int", isAllowNull: true, min: 1, isRerender: true, placeholder: "Unlimited", hint: "For features which can only be used a number of times."},
				{
					prop: "recharge",
					label: "Recharge",
					kind: "select",
					values: CharSheetHomebrew.getRechargeOptions(),
					fnDisplay: it => CharSheetResources.RECHARGE_TO_FULL[it],
					isHidden: value => !(value.uses > 0),
				},
			],
			fnValidate: value => value.name?.trim() ? null : "Enter a name.",
		});
	}

	static _isValidDice (str) {
		return /^\s*(\d*d\d+|\d+)(\s*[+-]\s*(\d*d\d+|\d+))*\s*$/i.test(str);
	}

	static async pEditAttack ({attack = null} = {}) {
		const isNew = !attack;
		return this.pGetEditedEntry({
			title: isNew ? "Add Homebrew Attack" : "Edit Homebrew Attack",
			textConfirm: isNew ? "Add" : "Save",
			entry: attack || CharSheetHomebrew.getNewAttack(),
			fields: [
				{prop: "name", label: "Name", kind: "text", placeholder: "e.g. Claws, Sun Blade"},
				{prop: "ability", label: "Ability", kind: "select", values: CharSheetHomebrew.getAttackAbilityOptions(), fnDisplay: it => CharSheetHomebrew.getAttackAbilityName(it)},
				{prop: "isProficient", label: "Add proficiency bonus to the attack roll", kind: "bool"},
				{prop: "attackBonus", label: "Extra attack bonus", kind: "int", placeholder: "0", hint: "e.g. 1 for a +1 weapon."},
				{prop: "damage", label: "Damage dice", kind: "text", placeholder: "e.g. 1d8 or 2d6+1"},
				{prop: "isAddAbilityToDamage", label: "Add the ability modifier to damage", kind: "bool"},
				{prop: "damageType", label: "Damage type", kind: "text", placeholder: "e.g. slashing", datalist: Parser.DMG_TYPES},
				{prop: "range", label: "Range/reach", kind: "text", placeholder: "e.g. 5 ft. or 80/320 ft."},
				{prop: "notes", label: "Notes", kind: "textarea", placeholder: "Properties, special effects, ..."},
			],
			fnValidate: value => {
				if (!value.name?.trim()) return "Enter a name.";
				if (value.damage?.trim() && !this._isValidDice(value.damage)) return `"${value.damage}" is not a dice expression, e.g. 1d8 or 2d6+1.`;
				return null;
			},
		});
	}

	static async pEditItem ({itemState = null} = {}) {
		const isNew = !itemState;
		return this.pGetEditedEntry({
			title: isNew ? "Add Homebrew Item" : "Edit Homebrew Item",
			textConfirm: isNew ? "Add" : "Save",
			entry: itemState || CharSheetHomebrew.getNewItem(),
			fields: [
				{prop: "name", label: "Name", kind: "text", placeholder: "e.g. Locket with a portrait"},
				{prop: "quantity", label: "Quantity", kind: "int", min: 0},
				{prop: "weight", label: "Weight (lb.)", kind: "number", min: 0},
				{prop: "valueGp", label: "Value (gp)", kind: "number", min: 0},
				{prop: "notes", label: "Notes", kind: "textarea", placeholder: "What it does"},
			],
			fnValidate: value => value.name?.trim() ? null : "Enter a name.",
		});
	}

	static async pEditSpell ({spellState = null} = {}) {
		const isNew = !spellState;
		return this.pGetEditedEntry({
			title: isNew ? "Add Homebrew Spell" : "Edit Homebrew Spell",
			textConfirm: isNew ? "Add" : "Save",
			entry: spellState || CharSheetHomebrew.getNewSpell(),
			fields: [
				{prop: "name", label: "Name", kind: "text", placeholder: "e.g. Arcane Lance"},
				{prop: "level", label: "Level", kind: "select", values: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], fnDisplay: it => it === 0 ? "Cantrip" : `${Parser.getOrdinalForm(it)} level`},
				{prop: "isConcentration", label: "Concentration", kind: "bool"},
				{prop: "isRitual", label: "Ritual", kind: "bool"},
				{prop: "notes", label: "Description", kind: "textarea", placeholder: "Casting time, range, components, duration, and effect"},
			],
			fnValidate: value => value.name?.trim() ? null : "Enter a name.",
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Level up

	static async pDoLevelUp ({ui, classIdDefault = null}) {
		const stateCur = ui.getStateCopy();
		if (!stateCur.classes.length) return ui.pAddClass();

		const derivedCur = ui.getDerivedCopy();
		if (derivedCur.totalLevel >= CharSheetConsts.LEVEL_MAX) {
			JqueryUtil.doToast({type: "warning", content: `Characters cannot go above level ${CharSheetConsts.LEVEL_MAX}.`});
			return;
		}

		const data = ui.getData();
		let classId = classIdDefault && stateCur.classes.some(it => it.id === classIdDefault) ? classIdDefault : stateCur.classes[0].id;
		let hpRoll = null;
		const isRolledHp = stateCur.hpMethod === CharSheetConsts.HP_METHOD_ROLLED;

		const {eleModalInner, eleModalFooter, doClose, pGetResolved} = this._getModal({title: `Level Up: Level ${derivedCur.totalLevel} \u2192 ${derivedCur.totalLevel + 1}`});

		const wrpClasses = veT`<div class="ve-charsheet__levelup-classes"></div>`;
		const wrpHp = veT`<div class="ve-charsheet__levelup-hp"></div>`;
		const wrpChanges = veT`<div class="ve-charsheet__levelup-changes"></div>`;

		const btnMulticlass = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Take your new level in a class you do not have yet"><span aria-hidden="true" class="glyphicon glyphicon-plus"></span> New Class</button>`
			.vee.onn("click", async () => {
				await doClose(false);
				const cntBefore = ui.getStateCopy().classes.length;
				await ui.pAddClass();
				if (ui.getStateCopy().classes.length > cntBefore) {
					ui.setActiveTab("build", {focus: "pending"});
					JqueryUtil.doToast({type: "success", content: "New class added. Make any new choices it gives you (highlighted)."});
				}
			});

		const getFaces = () => {
			const cls = data.getClass(stateCur.classes.find(it => it.id === classId));
			return cls?.hd?.faces || 8;
		};

		const render = () => {
			// Classes
			wrpClasses.vee.empty();
			stateCur.classes.forEach(clsState => {
				const btn = veT`<button class="ve-btn ve-btn-sm ${clsState.id === classId ? "ve-btn-primary" : "ve-btn-default"}" aria-pressed="${clsState.id === classId}">
					${clsState.name.qq()} ${clsState.level} \u2192 ${clsState.level + 1}
				</button>`
					.vee.onn("click", () => {
						if (classId === clsState.id) return;
						classId = clsState.id;
						hpRoll = null;
						render();
					});
				wrpClasses.vee.appends(btn);
			});
			wrpClasses.vee.appends(btnMulticlass);

			// Hit points
			wrpHp.vee.empty();
			const faces = getFaces();
			if (isRolledHp) {
				const ipt = veT`<input class="ve-form-control ve-input-xs ve-text-center ve-charsheet__ipt-hp-roll" placeholder="${CharSheetCalc.getHpAverage(faces)}" title="Leave blank to take the average">`;
				if (hpRoll != null) ipt.value = hpRoll;
				ipt.addEventListener("change", () => {
					const n = Math.round(Number(ipt.value));
					hpRoll = ipt.value.trim() && Number.isFinite(n) ? Math.max(1, Math.min(faces, n)) : null;
					render();
				});
				const btnRoll = veT`<button class="ve-btn ve-btn-xs ve-btn-default"><span aria-hidden="true" class="glyphicon glyphicon-random"></span> Roll 1d${faces}</button>`
					.vee.onn("click", async () => {
						const total = await CharSheetUiUtil.pRoll({rollerName: CharSheetUiUtil.getRollerName(stateCur), label: "Hit Points", toRoll: `1d${faces}`});
						if (total == null) return;
						hpRoll = total;
						render();
					});
				wrpHp.vee.appends(veT`<div class="ve-flex-v-center ve-charsheet__controls"><span>Hit die roll (d${faces}):</span>${ipt}${btnRoll}<span class="ve-muted ve-small">Your Constitution modifier is added.</span></div>`);
			} else {
				wrpHp.vee.appends(veT`<div class="ve-muted ve-small">Hit points use the fixed value (${CharSheetCalc.getHpAverage(faces)} + Constitution modifier). Change this in Build \u2192 Class.</div>`);
			}

			// What changes
			const stateNxt = ui.getStateLevelledUp({classId, hpRoll});
			const derivedNxt = CharSheetCalc.getDerived({state: stateNxt, data});
			wrpChanges.vee.html(this._getLevelUpChangesHtml(CharSheetCalc.getLevelUpChanges({cur: derivedCur, nxt: derivedNxt})));
		};
		render();

		eleModalInner.vee.appends(veT`<div class="ve-flex-col">
			<div class="ve-charsheet__modal-label">Class</div>
			${wrpClasses}
			<div class="ve-charsheet__modal-label">Hit Points</div>
			${wrpHp}
			<div class="ve-charsheet__modal-label">What You Gain</div>
			${wrpChanges}
		</div>`);
		eleModalFooter.vee.appends(this._getFooter({doClose, textConfirm: "Level Up", fnOnConfirm: () => doClose(true)}).ele);

		const [isDataEntered] = await pGetResolved();
		if (!isDataEntered) return;

		const stateNxt = ui.getStateLevelledUp({classId, hpRoll});
		const changes = CharSheetCalc.getLevelUpChanges({cur: derivedCur, nxt: CharSheetCalc.getDerived({state: stateNxt, data})});
		ui.doLevelUp({classId, hpRoll});

		const cntChoices = changes.filter(it => it.type === "choice").length;
		if (cntChoices) {
			ui.setActiveTab("build", {focus: "pending"});
			JqueryUtil.doToast({type: "success", content: `Level ${derivedCur.totalLevel + 1}! You have ${cntChoices} new choice${cntChoices === 1 ? "" : "s"} to make (highlighted).`});
		} else {
			JqueryUtil.doToast({type: "success", content: `Level ${derivedCur.totalLevel + 1}!`});
		}
	}

	static _getLevelUpChangesHtml (changes) {
		if (!changes.length) return `<div class="ve-muted">Nothing changes on your sheet.</div>`;

		const getItemHtml = change => {
			switch (change.type) {
				case "feature": return `<li>${CharSheetUiUtil.getFeatureHtml({name: change.text, tag: change.tag, entry: change.entry})} <span class="ve-muted ve-small">${(change.sourceLabel || "").qq()}</span></li>`;
				case "choice": return `<li class="ve-charsheet__levelup-choice">${change.text.qq()} <span class="ve-muted ve-small">${(change.sourceLabel || "").qq()}</span></li>`;
				default: return `<li>${change.text.qq()}</li>`;
			}
		};

		const sections = [
			{name: "Features", types: ["feature"]},
			{name: "Choices to make", types: ["choice"]},
			{name: "Statistics", types: ["hp", "pb", "resource"]},
			{name: "Spellcasting", types: ["spellSlots", "spells"]},
		];
		return sections
			.map(({name, types}) => {
				const items = changes.filter(it => types.includes(it.type));
				if (!items.length) return "";
				return `<div class="ve-charsheet__levelup-section"><b>${name}</b><ul>${items.map(getItemHtml).join("")}</ul></div>`;
			})
			.join("");
	}

	// endregion

	/* -------------------------------------------- */

	// region Starting equipment

	static async pDoStartingEquipment ({ui}) {
		const sources = ui.getStartingEquipmentSources();
		if (!sources.class && !sources.background) {
			JqueryUtil.doToast({type: "warning", content: "Choose a class or background first; starting equipment comes from them."});
			return;
		}

		const state = ui.getStateCopy();
		const data = ui.getData();

		const metas = ["class", "background"]
			.filter(kind => sources[kind])
			.map(kind => {
				const isAddedBefore = state.startingEquipmentAdded?.[kind] === sources[kind].key;
				return {
					kind,
					...sources[kind],
					groups: CharSheetEquipmentUtil.getGroups(sources[kind].defaultData),
					picks: {},
					isInclude: !isAddedBefore,
					isAddedBefore,
					gold: kind === "class" ? CharSheetEquipmentUtil.getGoldAlternative(sources[kind].goldAlternative) : null,
					isGold: false,
					goldGp: null,
				};
			});
		let isUnpack = true;

		const {eleModalInner, eleModalFooter, doClose, pGetResolved} = this._getModal({title: "Starting Equipment", isWide: true});
		const wrpSections = veT`<div class="ve-flex-col"></div>`;

		const render = () => {
			wrpSections.vee.empty();
			metas.forEach(meta => wrpSections.vee.appends(this._render_startingEquipmentSection({meta, data, state, render})));
		};
		render();

		const cbUnpack = veT`<input type="checkbox" checked>`;
		cbUnpack.addEventListener("change", () => isUnpack = cbUnpack.checked);
		const lblUnpack = veT`<label class="ve-flex-v-center ve-small" title="e.g. an explorer's pack becomes a backpack, a bedroll, rations, ...">${cbUnpack}<span class="ve-ml-1">Unpack equipment packs</span></label>`;

		const doConfirm = () => {
			const included = metas.filter(it => it.isInclude);
			if (!included.length) return JqueryUtil.doToast({type: "warning", content: "Nothing to add. Tick the equipment you want to add."});
			const metaGold = included.find(it => it.isGold);
			if (metaGold && !(metaGold.goldGp > 0)) return JqueryUtil.doToast({type: "warning", content: "Roll or enter your starting gold."});
			const cntUnpicked = included
				.filter(it => !it.isGold)
				.map(it => CharSheetEquipmentUtil.getUnpickedCount({groups: it.groups, picks: it.picks, data}))
				.sum();
			if (cntUnpicked) return JqueryUtil.doToast({type: "warning", content: `Choose an item for each "any ..." option (${cntUnpicked} left).`});
			doClose(true);
		};

		eleModalInner.vee.appends(wrpSections);
		eleModalFooter.vee.appends(this._getFooter({doClose, textConfirm: "Add to Equipment", fnOnConfirm: doConfirm, eleLeft: lblUnpack}).ele);

		const [isDataEntered] = await pGetResolved();
		if (!isDataEntered) return;

		const included = metas.filter(it => it.isInclude);
		const resolveds = included
			.filter(it => !it.isGold)
			.map(it => CharSheetEquipmentUtil.getResolved({groups: it.groups, picks: it.picks, data, isUnpackPacks: isUnpack}));
		const goldCp = Math.round((included.find(it => it.isGold)?.goldGp || 0) * 100);
		const added = Object.fromEntries(included.map(it => [it.kind, it.key]));

		const {cntItems, currencyCp} = ui.applyStartingEquipment({resolveds, added, goldCp});
		const missing = resolveds.flatMap(it => it.missing);

		JqueryUtil.doToast({
			type: missing.length ? "warning" : "success",
			content: [
				`Added ${cntItems} item${cntItems === 1 ? "" : "s"}${currencyCp ? ` and ${(currencyCp / 100).toLocaleString()} gp` : ""}.`,
				missing.length ? ` Not found (is the source loaded?): ${missing.join(", ")}.` : "",
			].join(""),
		});
	}

	static _render_startingEquipmentSection ({meta, data, state, render}) {
		const cbInclude = veT`<input type="checkbox">`;
		cbInclude.checked = meta.isInclude;
		cbInclude.addEventListener("change", () => {
			meta.isInclude = cbInclude.checked;
			render();
		});

		const htmlName = CharSheetUiUtil.getEntityLinkHtml({tag: meta.kind === "class" ? "class" : "background", name: meta.ent.name, source: meta.ent.source});

		const eleGold = meta.gold ? this._render_startingEquipmentGold({meta, state, render}) : null;

		const wrpGroups = veT`<div class="ve-flex-col ve-charsheet__equip-groups"></div>`;
		if (!meta.isGold) meta.groups.forEach(group => wrpGroups.vee.appends(this._render_startingEquipmentGroup({meta, group, data, state, render})));

		return veT`<div class="ve-charsheet__equip-section ${meta.isInclude ? "" : "ve-charsheet__equip-section--excluded"}">
			<label class="ve-charsheet__equip-section-head">
				${cbInclude}
				<span class="ve-bold">${meta.kind === "class" ? "Class" : "Background"}: ${htmlName}</span>
				${meta.isAddedBefore ? `<span class="ve-muted ve-small">(already added)</span>` : ""}
			</label>
			${meta.isInclude ? veT`<div class="ve-flex-col">${eleGold}${wrpGroups}</div>` : null}
		</div>`;
	}

	static _render_startingEquipmentGold ({meta, state, render}) {
		const cbGold = veT`<input type="checkbox">`;
		cbGold.checked = meta.isGold;
		cbGold.addEventListener("change", () => {
			meta.isGold = cbGold.checked;
			render();
		});

		const textGold = `${meta.gold.dice}${meta.gold.multiplier !== 1 ? ` \u00D7 ${meta.gold.multiplier}` : ""} gp`;
		if (!meta.isGold) {
			return veT`<label class="ve-flex-v-center ve-small ve-mb-1">${cbGold}<span class="ve-ml-1">Take starting gold instead (${textGold})</span></label>`;
		}

		const ipt = veT`<input class="ve-form-control ve-input-xs ve-text-center ve-charsheet__form-ipt-num" placeholder="gp">`;
		if (meta.goldGp != null) ipt.value = meta.goldGp;
		ipt.addEventListener("change", () => {
			const n = Number(ipt.value);
			meta.goldGp = Number.isFinite(n) && n > 0 ? n : null;
		});
		const btnRoll = veT`<button class="ve-btn ve-btn-xs ve-btn-default"><span aria-hidden="true" class="glyphicon glyphicon-random"></span> Roll ${meta.gold.dice}</button>`
			.vee.onn("click", async () => {
				const total = await CharSheetUiUtil.pRoll({rollerName: CharSheetUiUtil.getRollerName(state), label: "Starting Gold", toRoll: meta.gold.dice});
				if (total == null) return;
				meta.goldGp = total * meta.gold.multiplier;
				render();
			});
		return veT`<div class="ve-flex-col ve-mb-1">
			<label class="ve-flex-v-center ve-small">${cbGold}<span class="ve-ml-1">Take starting gold instead (${textGold})</span></label>
			<div class="ve-charsheet__controls ve-mt-1">${btnRoll}${ipt}<span class="ve-small">gp</span></div>
		</div>`;
	}

	static _render_startingEquipmentGroup ({meta, group, data, state, render}) {
		const optionKeyActive = group.isChoice ? (meta.picks[group.ix] ?? group.options[0].key) : "_";

		const rows = group.options.map(option => {
			const isActive = option.key === optionKeyActive;
			const htmlEntries = option.entries
				.map((entry, entryIx) => this._render_startingEquipmentEntry({meta, group, option, entry, entryIx, isActive, data, state}))
				.filter(Boolean);
			const body = veT`<div class="ve-charsheet__equip-entries">${this._getListWithAnd(htmlEntries)}</div>`;

			if (!group.isChoice) return veT`<div class="ve-charsheet__equip-option">${body}</div>`;

			const radio = veT`<input type="radio" name="charsheet-equip-${meta.kind}-${group.ix}">`;
			radio.checked = isActive;
			radio.addEventListener("change", () => {
				meta.picks[group.ix] = option.key;
				render();
			});
			return veT`<label class="ve-charsheet__equip-option ${isActive ? "" : "ve-charsheet__equip-option--inactive"}">
				${radio}<span class="ve-charsheet__equip-option-key">(${option.key})</span>${body}
			</label>`;
		});

		return veT`<div class="ve-charsheet__equip-group">${rows}</div>`;
	}

	/** Join elements as "a, b, and c", keeping them as elements. */
	static _getListWithAnd (eles) {
		const out = [];
		eles.forEach((ele, i) => {
			if (i) out.push(i === eles.length - 1 ? (eles.length > 2 ? ", and " : " and ") : ", ");
			out.push(ele);
		});
		return out;
	}

	static _render_startingEquipmentEntry ({meta, group, option, entry, entryIx, isActive, data, state}) {
		const getQty = qty => qty > 1 ? `${qty} \u00D7 ` : "";
		switch (entry.kind) {
			case CharSheetEquipmentUtil.ENTRY_ITEM: {
				const itemsGroup = CharSheetEquipmentUtil.getItemGroupItems({entry, data});
				if (itemsGroup?.length && isActive) {
					const key = CharSheetEquipmentUtil.getPickKey({groupIx: group.ix, optionKey: option.key, entryIx, n: 0});
					const nameGroup = data.getItem(entry.uid).name;
					const sel = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-charsheet__equip-sel"});
					sel.setAttribute("aria-label", `Choose ${nameGroup}`);
					sel.innerHTML = [
						`<option value="">${(entry.displayName || nameGroup).toTitleCase().qq()}\u2026</option>`,
						...itemsGroup.map(it => `<option value="${`${it.name}|${it.source}`.toLowerCase().qq()}">${it.name.qq()}</option>`),
					].join("");
					sel.value = meta.picks[key] || "";
					sel.classList.toggle("ve-charsheet__equip-sel--unset", !sel.value);
					sel.addEventListener("change", () => {
						meta.picks[key] = sel.value || null;
						sel.classList.toggle("ve-charsheet__equip-sel--unset", !sel.value);
					});
					return veT`<span class="ve-charsheet__equip-sels">${entry.quantity > 1 ? `${entry.quantity} \u00D7 ` : ""}${sel}</span>`;
				}

				const item = data.getItem(entry.uid);
				const htmlName = item
					? CharSheetUiUtil.getEntityLinkHtml({tag: "item", name: item.name, source: item.source, displayText: entry.displayName})
					: `${entry.uid.split("|")[0].toTitleCase().qq()} <span class="ve-muted">(not found)</span>`;
				const htmlContains = entry.containsValue ? ` (containing ${(entry.containsValue / 100).toLocaleString()} gp)` : "";
				return veT`<span>${getQty(entry.quantity)}${htmlName}${htmlContains}</span>`;
			}
			case CharSheetEquipmentUtil.ENTRY_SPECIAL: {
				const htmlContains = entry.containsValue ? ` (containing ${(entry.containsValue / 100).toLocaleString()} gp)` : "";
				return veT`<span>${getQty(entry.quantity)}${entry.name.qq()}${htmlContains}</span>`;
			}
			case CharSheetEquipmentUtil.ENTRY_VALUE: {
				return veT`<span>${(entry.value / 100).toLocaleString()} gp</span>`;
			}
			case CharSheetEquipmentUtil.ENTRY_EQUIPMENT_TYPE: {
				const name = entry.displayName || CharSheetEquipmentUtil.getEquipmentTypeName(entry.equipmentType, entry.quantity);
				if (!isActive) return veT`<span>${entry.quantity > 1 ? `${Parser.numberToText(entry.quantity)} ` : "any "}${name.qq()}</span>`;

				const items = this._getEquipmentTypeItems({equipmentType: entry.equipmentType, data, state});
				const sels = [...new Array(entry.quantity)].map((_, n) => {
					const key = CharSheetEquipmentUtil.getPickKey({groupIx: group.ix, optionKey: option.key, entryIx, n});
					const sel = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-charsheet__equip-sel"});
					sel.setAttribute("aria-label", `Choose ${CharSheetEquipmentUtil.getEquipmentTypeName(entry.equipmentType)}`);
					sel.innerHTML = [
						`<option value="">Any ${CharSheetEquipmentUtil.getEquipmentTypeName(entry.equipmentType).qq()}\u2026</option>`,
						...items.map(it => `<option value="${`${it.name}|${it.source}`.toLowerCase().qq()}">${it.name.qq()}</option>`),
					].join("");
					sel.value = meta.picks[key] || "";
					sel.classList.toggle("ve-charsheet__equip-sel--unset", !sel.value);
					sel.addEventListener("change", () => {
						meta.picks[key] = sel.value || null;
						sel.classList.toggle("ve-charsheet__equip-sel--unset", !sel.value);
					});
					return sel;
				});
				return veT`<span class="ve-charsheet__equip-sels">${sels}</span>`;
			}
		}
		return null;
	}

	/** Mundane items of a type, preferring the character's sources; one per name. */
	static _getEquipmentTypeItems ({equipmentType, data, state}) {
		const all = data.getAllItems().filter(it => CharSheetEquipmentUtil.isEquipmentTypeMatch(equipmentType, it));
		const sources = new Set((state.sources || []).map(it => it.toLowerCase()));
		const fromSources = all.filter(it => sources.has(it.source.toLowerCase()));
		return (fromSources.length ? fromSources : all)
			.filter((it, i, arr) => arr.findIndex(other => other.name.toLowerCase() === it.name.toLowerCase()) === i)
			.sort((a, b) => SortUtil.ascSortLower(a.name, b.name));
	}

	// endregion
}
