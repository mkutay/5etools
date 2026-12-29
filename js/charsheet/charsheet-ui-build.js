import {CharSheetConsts} from "./charsheet-consts.js";
import {CharSheetCalc} from "./charsheet-calc.js";
import {CharSheetChoiceUtil} from "./charsheet-choices.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";
import {CharSheetUiModals} from "./charsheet-ui-modals.js";
import {CharSheetHomebrew} from "./charsheet-homebrew.js";

/**
 * The "Build" page: sources, race, class(es), background, ability scores, feats, and every choice those grant.
 * Choices which still need to be made are highlighted.
 */
export class CharSheetUiBuild {
	static _TYPE_TO_NAME = {
		[CharSheetConsts.CHOICE_TYPE_ABILITY]: ["ability score", "ability scores"],
		[CharSheetConsts.CHOICE_TYPE_SKILL]: ["skill proficiency", "skill proficiencies"],
		[CharSheetConsts.CHOICE_TYPE_EXPERTISE]: ["skill for expertise", "skills for expertise"],
		[CharSheetConsts.CHOICE_TYPE_SAVE]: ["saving throw proficiency", "saving throw proficiencies"],
		[CharSheetConsts.CHOICE_TYPE_LANGUAGE]: ["language", "languages"],
		[CharSheetConsts.CHOICE_TYPE_TOOL]: ["tool proficiency", "tool proficiencies"],
		[CharSheetConsts.CHOICE_TYPE_SKILL_TOOL_LANGUAGE]: ["skill, tool, or language proficiency", "skill, tool, or language proficiencies"],
		[CharSheetConsts.CHOICE_TYPE_WEAPON]: ["weapon proficiency", "weapon proficiencies"],
		[CharSheetConsts.CHOICE_TYPE_ARMOR]: ["armor proficiency", "armor proficiencies"],
		[CharSheetConsts.CHOICE_TYPE_FEAT]: ["feat", "feats"],
		[CharSheetConsts.CHOICE_TYPE_SPELL]: ["spell", "spells"],
		[CharSheetConsts.CHOICE_TYPE_SPELLCASTING_ABILITY]: ["spellcasting ability", "spellcasting abilities"],
	};

	static _GROUP_RACE = "race";
	static _GROUP_BACKGROUND = "background";
	static _GROUP_CLASSES = "classes";
	static _GROUP_FEATS = "feats";

	/** The section of the page a choice slot is shown in. */
	static getSlotGroup (slot) {
		const key = slot.key;
		if (key.includes("|feat:") || key.startsWith("custom:")) return this._GROUP_FEATS;
		if (key.startsWith("race|")) return this._GROUP_RACE;
		if (key.startsWith("background|")) return this._GROUP_BACKGROUND;
		if (key.startsWith("class:") || key.startsWith("asi:") || key.startsWith("optfeature:")) return this._GROUP_CLASSES;
		return this._GROUP_FEATS;
	}

	static _getSlotClassId (slot) {
		const m = /^(?:class:|asi:)([^|:]+)/.exec(slot.key);
		return m ? m[1] : null;
	}

	constructor ({parent}) {
		this._parent = parent;
		this._btnPickClass = null;
	}

	get _state () { return this._parent._state; }
	get _derived () { return this._parent._derived; }
	get _data () { return this._parent._data; }

	_addHookDerived (prop, hk) { this._parent._addHook("derived", prop, hk); }

	render (wrp) {
		const iptName = ComponentUiUtil.getIptStr(this._parent, "name", {html: `<input class="ve-form-control ve-input-xs" placeholder="Character name">`});
		const btnSheet = veT`<button class="ve-btn ve-btn-sm ve-btn-primary">View Sheet <span aria-hidden="true" class="glyphicon glyphicon-arrow-right"></span></button>`
			.vee.onn("click", () => this._parent.setActiveTab("character"));

		veT`<div class="ve-charsheet__build">
			<section>
				<div class="ve-charsheet__build-head">
					<h3>Basics</h3>
					${this._render_sources()}
				</div>
				<label class="ve-charsheet__build-row"><span>Name</span>${iptName}</label>
				${this._render_race()}
				${this._render_classes()}
				${this._render_background()}
				${this._render_startingEquipment()}
				${this._render_feats()}
			</section>
			<section>
				${this._render_abilities()}
				${this._render_homebrew()}
				${this._render_adjustments()}
				${this._render_summary()}
				<div class="ve-flex-h-right ve-mt-3">${btnSheet}</div>
			</section>
		</div>`.vee.appendTo(wrp);
	}

	getFocusTarget (wrp, focus) {
		if (focus === "class" || (focus === "pending" && !this._state.classes.length)) {
			return wrp.querySelector(".ve-charsheet__ipt-level") || this._btnPickClass;
		}
		if (focus === "pending") return wrp.querySelector(".ve-charsheet__slot--pending :is(select:has(option[value='']:checked), button:not(.ve-charsheet__remove))");
		return wrp.querySelector(`[data-ability="${focus}"] :is(input, select, button:enabled)`);
	}

	_getSection ({title, body, group}) {
		return veT`<div class="ve-charsheet__build-section">
			<div class="ve-charsheet__build-row">
				<span>${title}</span>
				${body}
			</div>
			${this._renderSlotList({group, isGroupByClass: group === this.constructor._GROUP_CLASSES})}
		</div>`;
	}

	_getBtnPick ({label, isChosen = false, isCompact = false, fnClick}) {
		const verb = isChosen ? "Change" : "Choose";
		const title = `${verb} ${label}`.qq();
		return veT`<button class="ve-btn ve-btn-xs ve-btn-default" aria-label="${title}">
			<span aria-hidden="true" class="glyphicon ${isChosen ? "glyphicon-pencil" : "glyphicon-search"}"></span> ${isChosen || isCompact ? verb : title}
		</button>`
			.vee.onn("click", () => fnClick());
	}

	_getEntityPicker ({entity, tag, label, fnClick}) {
		const btn = this._getBtnPick({label, isChosen: !!entity, isCompact: true, fnClick});
		return veT`<div class="ve-charsheet__controls">
			${entity ? `<span>${CharSheetUiUtil.getEntityLinkHtml({tag, name: entity.name, source: entity.source})} ${CharSheetUiUtil.getSourceDisplay(entity.source)}</span>` : null}
			${btn}
		</div>`;
	}

	/* -------------------------------------------- */

	_render_sources () {
		const dispSources = veT`<span></span>`;
		const btnChoose = veT`<button class="ve-btn ve-btn-xs ve-btn-default" aria-label="Choose sources"><span aria-hidden="true" class="glyphicon glyphicon-book"></span> Sources · ${dispSources}</button>`
			.vee.onn("click", () => this._parent.pChooseSources());
		const hk = () => {
			const sources = this._state.sources || [];
			dispSources.vee.txt(sources.length === 1 ? Parser.sourceJsonToAbv(sources[0]) : sources.length);
			btnChoose.vee.attr("title", sources.map(src => Parser.sourceJsonToFull(src)).join("\n"));
		};
		this._parent._addHookBase("sources", hk);
		hk();
		return btnChoose;
	}

	_render_race () {
		const wrpEntity = veT`<div></div>`;
		const cbTashas = ComponentUiUtil.getCbBool(this._parent, "isTashasOrigin");
		const lblTashas = veT`<label class="ve-flex-v-center ve-mt-1 ve-small" title="Customize your origin (Tasha's Cauldron of Everything, p. 7)">
			${cbTashas}<span class="ve-ml-1">Reassign racial ability bonuses</span>
		</label>`;

		const hk = () => {
			const race = this._state.race ? this._data.getRace(this._state.race) : null;
			const picker = this._getEntityPicker({entity: race, tag: "race", label: "Race", fnClick: () => this._parent.pPickRace()});
			wrpEntity.vee.empty().vee.appends(picker);
			lblTashas.vee.toggle(!!race);
			if (!race || this._state.isTashasOrigin || !race.ability?.length) return;

			if (race.ability.length > 1) {
				const selAbilitySet = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-mt-1", title: "Racial ability bonuses"});
				selAbilitySet.innerHTML = race.ability.map((set, i) => `<option value="${i}">${Renderer.getAbilityData([set]).asText.qq()}</option>`).join("");
				selAbilitySet.value = `${this._state.raceAbilitySetIx || 0}`;
				selAbilitySet.addEventListener("change", () => this._parent.setRaceAbilitySetIx(Number(selAbilitySet.value)));
				wrpEntity.vee.appends(selAbilitySet);
			} else {
				const fixed = Parser.ABIL_ABVS.filter(ab => race.ability[0]?.[ab])
					.map(ab => `${Parser.attAbvToFull(ab)} ${UiUtil.intToBonus(race.ability[0][ab])}`);
				if (fixed.length) wrpEntity.vee.appends(veT`<div class="ve-small ve-mt-1">${fixed.join(", ")}</div>`);
			}
		};
		["race", "raceAbilitySetIx", "isTashasOrigin"].forEach(prop => this._parent._addHookBase(prop, hk));
		hk();

		return this._getSection({
			title: "Race",
			group: this.constructor._GROUP_RACE,
			body: veT`<div>${wrpEntity}${lblTashas}</div>`,
		});
	}

	_render_background () {
		const wrpEntity = veT`<div></div>`;
		const hk = () => {
			const bg = this._state.background ? this._data.getBackground(this._state.background) : null;
			wrpEntity.vee.empty().vee.appends(this._getEntityPicker({entity: bg, tag: "background", label: "Background", fnClick: () => this._parent.pPickBackground()}));
		};
		this._parent._addHookBase("background", hk);
		hk();

		return this._getSection({title: "Background", group: this.constructor._GROUP_BACKGROUND, body: wrpEntity});
	}

	_render_startingEquipment () {
		const dispStatus = veT`<span class="ve-small"></span>`;
		const btn = veT`<button class="ve-btn ve-btn-xs ve-btn-default"><span aria-hidden="true" class="glyphicon glyphicon-briefcase"></span> Starting Equipment</button>`
			.vee.onn("click", () => CharSheetUiModals.pDoStartingEquipment({ui: this._parent}));

		const hk = () => {
			const sources = this._parent.getStartingEquipmentSources();
			const isAny = !!(sources.class || sources.background);
			const isAvailable = this._parent.isStartingEquipmentAvailable();
			btn.disabled = !isAny;
			btn.vee.toggleClass("ve-btn-primary", isAvailable).vee.toggleClass("ve-btn-default", !isAvailable);
			dispStatus
				.vee.txt(!isAny ? "Choose a class or background first" : isAvailable ? "Not added yet" : "Added")
				.vee.toggleClass("ve-muted", !isAvailable);
		};
		["classes", "background", "startingEquipmentAdded"].forEach(prop => this._parent._addHookBase(prop, hk));
		hk();

		return veT`<div class="ve-charsheet__build-section">
			<div class="ve-charsheet__build-row">
				<span>Equipment</span>
				<div class="ve-charsheet__controls">${btn}${dispStatus}</div>
			</div>
		</div>`;
	}

	/* -------------------------------------------- */

	// region Classes

	_render_classes () {
		const wrpRows = veT`<div></div>`;
		const dispWarnings = veT`<div class="ve-charsheet__warning"></div>`;

		const selHpMethod = ComponentUiUtil.getSelEnum(
			this._parent,
			"hpMethod",
			{
				values: [CharSheetConsts.HP_METHOD_AVERAGE, CharSheetConsts.HP_METHOD_ROLLED],
				fnDisplay: it => it === CharSheetConsts.HP_METHOD_AVERAGE ? "Fixed (average)" : "Roll per level",
				html: `<select class="ve-form-control ve-input-xs ve-charsheet__sel-inline"></select>`,
			},
		);
		this._btnPickClass = this._getBtnPick({label: "Class", isCompact: true, fnClick: () => this._parent.pAddClass()});
		const btnAdd = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Add another class"><span aria-hidden="true" class="glyphicon glyphicon-plus"></span> Multiclass</button>`
			.vee.onn("click", () => this._parent.pAddClass());
		const btnLevelUp = veT`<button class="ve-btn ve-btn-xs ve-btn-primary" title="Gain a level, and see what it gives you"><span aria-hidden="true" class="glyphicon glyphicon-arrow-up"></span> Level Up</button>`
			.vee.onn("click", () => CharSheetUiModals.pDoLevelUp({ui: this._parent}));
		const controls = veT`<div class="ve-charsheet__controls">
			<label class="ve-flex-v-center ve-small"><span class="ve-mr-1">Hit points</span>${selHpMethod}</label>
			${btnLevelUp}
			${btnAdd}
		</div>`;

		const hkRows = () => {
			wrpRows.vee.empty();
			this._state.classes.forEach((clsState, ix) => wrpRows.vee.appends(this._render_classRow({clsState, ix})));
			const isAny = !!this._state.classes.length;
			this._btnPickClass.vee.toggle(!isAny);
			btnAdd.disabled = this._derived.totalLevel >= CharSheetConsts.LEVEL_MAX;
			btnLevelUp.disabled = this._derived.totalLevel >= CharSheetConsts.LEVEL_MAX;
			controls.vee.toggle(isAny);
		};
		this._parent._addHookBase("classes", hkRows);
		this._parent._addHookBase("hpMethod", hkRows);
		this._addHookDerived("choiceSlots", hkRows);
		this._addHookDerived("totalLevel", hkRows);
		hkRows();

		const hkWarnings = () => {
			const warnings = this._parent.getMulticlassWarnings();
			dispWarnings.vee.txt(warnings.join(". ")).vee.toggle(!!warnings.length);
		};
		this._addHookDerived("abilities", hkWarnings);
		this._parent._addHookBase("classes", hkWarnings);
		hkWarnings();

		return this._getSection({
			title: "Class",
			group: this.constructor._GROUP_CLASSES,
			body: veT`<div>
				${this._btnPickClass}
				${wrpRows}
				${controls}
				${dispWarnings}
			</div>`,
		});
	}

	_render_classRow ({clsState, ix}) {
		const cls = this._data.getClass(clsState);
		const subclass = cls && clsState.subclass ? this._data.getSubclass(cls, clsState.subclass) : null;

		const btnDown = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Level down" ${clsState.level <= 1 ? "disabled" : ""}>\u2212</button>`
			.vee.onn("click", () => this._parent.setClassLevel(clsState.id, clsState.level - 1));
		const btnUp = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Level up" ${this._derived.totalLevel >= CharSheetConsts.LEVEL_MAX ? "disabled" : ""}>+</button>`
			.vee.onn("click", () => this._parent.setClassLevel(clsState.id, clsState.level + 1));
		const iptLevel = veT`<input class="ve-form-control ve-input-xs ve-text-center ve-charsheet__ipt-level" title="Class level" inputmode="numeric">`;
		iptLevel.vee.val(clsState.level);
		iptLevel.vee.onn("change", () => {
			const n = Math.round(Number(iptLevel.vee.val()));
			if (isNaN(n)) return iptLevel.vee.val(clsState.level);
			this._parent.setClassLevel(clsState.id, n);
		});

		const btnRemove = CharSheetUiUtil.getBtnRemove(`Remove ${clsState.name} class`)
			.vee.onn("click", () => this._parent.pRemoveClass(clsState.id));

		// Once required, the subclass picker appears with the other pending choices below.
		const isPending = this._derived.choiceSlots.some(slot => slot.type === CharSheetConsts.CHOICE_TYPE_SUBCLASS && slot.classId === clsState.id);
		const btnSubclass = cls?.subclasses?.length && !isPending
			? this._getBtnPick({isChosen: !!subclass, label: cls.subclassTitle || "Subclass", fnClick: () => this._parent.pPickSubclass(clsState.id)})
			: null;

		const htmlName = cls
			? `${CharSheetUiUtil.getEntityLinkHtml({tag: "class", name: cls.name, source: cls.source})} ${CharSheetUiUtil.getSourceDisplay(cls.source)}`
			: `${clsState.name.qq()} <span class="ve-muted">(not found; is its source loaded?)</span>`;
		const htmlSubclass = subclass
			? Renderer.get().render(`{@class ${cls.name}|${cls.source}|${subclass.shortName || subclass.name}|${subclass.shortName || subclass.name}|${subclass.source}}`)
			: null;

		return veT`<div class="ve-charsheet__class-row">
			<div class="ve-charsheet__controls">
				<span>${htmlName}${ix === 0 && this._state.classes.length > 1 ? ` <span class="ve-muted ve-small">(starting)</span>` : ""}</span>
				<div class="ve-flex-v-center ve-small">
					<span class="ve-mr-1">Level</span>
					<div class="ve-btn-group ve-flex-v-center">${btnDown}${iptLevel}${btnUp}</div>
				</div>
				<span class="ve-ml-auto">${btnRemove}</span>
			</div>
			${btnSubclass ? veT`<div class="ve-charsheet__controls ve-mt-1">${htmlSubclass}${btnSubclass}</div>` : null}
			${this._state.hpMethod === CharSheetConsts.HP_METHOD_ROLLED && cls ? this._render_classRowHpRolls({clsState, cls, ix}) : null}
		</div>`;
	}

	_render_classRowHpRolls ({clsState, cls, ix}) {
		const faces = cls.hd?.faces || 8;
		// The very first level always takes the maximum (PHB p. 15)
		const lvlStart = ix === 0 ? 2 : 1;
		if (clsState.level < lvlStart) return null;

		const ipts = [];
		for (let lvl = lvlStart; lvl <= clsState.level; ++lvl) {
			const cur = clsState.hpRolls?.[lvl];
			const ipt = veT`<input class="ve-form-control ve-input-xs ve-text-center ve-charsheet__ipt-hp-roll" placeholder="${CharSheetCalc.getHpAverage(faces)}" title="Hit point roll at ${cls.name.qq()} level ${lvl} (1d${faces}, before your Constitution modifier). Leave blank to take the average.">`;
			if (cur != null) ipt.vee.val(cur);
			ipt.vee.onn("change", () => {
				const raw = ipt.vee.val().trim();
				if (!raw) return this._parent.setClassHpRoll(clsState.id, lvl, null);
				const n = Math.round(Number(raw));
				if (isNaN(n)) return ipt.vee.val(cur ?? "");
				this._parent.setClassHpRoll(clsState.id, lvl, Math.max(1, Math.min(faces, n)));
			});
			ipts.push(ipt);
		}

		const btnRoll = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-ml-1" title="Roll hit points for every level which has no value yet"><span aria-hidden="true" class="glyphicon glyphicon-random"></span> Roll</button>`
			.vee.onn("click", () => {
				const hpRolls = {...(clsState.hpRolls || {})};
				for (let lvl = lvlStart; lvl <= clsState.level; ++lvl) {
					if (hpRolls[lvl] == null) hpRolls[lvl] = Renderer.dice.parseRandomise2(`1d${faces}`);
				}
				this._parent.setClassHpRolls(clsState.id, hpRolls);
			});

		return veT`<div class="ve-flex-v-center ve-flex-wrap ve-mt-1">
			<span class="ve-small ve-muted ve-mr-1">HP rolls (d${faces}):</span>
			${ipts}
			${btnRoll}
		</div>`;
	}

	// endregion

	/* -------------------------------------------- */

	// region Ability scores

	_render_abilities () {
		const selMethod = veE({tag: "select", title: "Ability score method", clazz: "ve-form-control ve-input-xs ve-charsheet__sel-inline"});
		selMethod.innerHTML = CharSheetConsts.ABILITY_METHODS
			.map(it => `<option value="${it}">${CharSheetConsts.ABILITY_METHOD_TO_FULL[it].qq()}</option>`)
			.join("");
		selMethod.addEventListener("change", async () => {
			const isChanged = await this._parent.pSetAbilityMethod(selMethod.value);
			if (!isChanged) selMethod.value = this._state.abilityMethod;
		});
		const hkMethod = () => selMethod.value = this._state.abilityMethod;
		this._parent._addHookBase("abilityMethod", hkMethod);
		hkMethod();

		const dispInfo = veT`<div class="ve-charsheet__controls ve-small ve-mt-2"></div>`;
		const hkInfo = () => this._render_abilities_info(dispInfo);
		["abilityMethod", "abilityBase", "abilityRolls"].forEach(prop => this._parent._addHookBase(prop, hkInfo));
		hkInfo();

		return veT`<div>
			<div class="ve-charsheet__build-head">
				<h3>Ability Scores</h3>
				${selMethod}
			</div>
			<table class="ve-charsheet__ability-table" aria-label="Ability scores">
				<thead><tr>
					<th>Ability</th>
					<th>Base</th>
					<th title="Bonuses from race, class, feats, and items">Bonus</th>
					<th title="Manual adjustments">Extra</th>
					<th>Total</th>
					<th title="Modifier">Mod.</th>
				</tr></thead>
				<tbody>${Parser.ABIL_ABVS.map(ab => this._render_abilities_row(ab))}</tbody>
			</table>
			${dispInfo}
		</div>`;
	}

	_render_abilities_info (dispInfo) {
		dispInfo.vee.empty();
		switch (this._state.abilityMethod) {
			case CharSheetConsts.ABILITY_METHOD_ARRAY: {
				dispInfo.vee.txt("Choose a score to swap it with another ability.");
				break;
			}
			case CharSheetConsts.ABILITY_METHOD_POINT_BUY: {
				const spent = CharSheetCalc.getPointBuySpent(this._state.abilityBase);
				const isOver = spent > CharSheetConsts.POINT_BUY_BUDGET;
				dispInfo.vee.html(`<span class="${isOver ? "ve-charsheet__text-warning" : ""}"><b>${spent} / ${CharSheetConsts.POINT_BUY_BUDGET}</b> points spent${isOver ? " (over budget)" : ""}</span>`);
				break;
			}
			case CharSheetConsts.ABILITY_METHOD_ROLLED: {
				const btnReroll = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-ml-2"><span aria-hidden="true" class="glyphicon glyphicon-random"></span> Reroll</button>`
					.vee.onn("click", () => this._parent.pRerollAbilities());
				dispInfo.vee.appends(veT`<span>Rolled: <b>${(this._state.abilityRolls || []).join(", ") || "\u2014"}</b></span>`);
				dispInfo.vee.appends(btnReroll);
				break;
			}
			default: dispInfo.vee.txt("Enter base scores. Bonuses apply automatically.");
		}
	}

	_render_abilities_row (ab) {
		const name = Parser.attAbvToFull(ab);
		const cellBase = veT`<td data-ability="${ab}"></td>`;
		const cellBonus = veT`<td class="ve-help-subtle"></td>`;
		const iptMisc = veT`<input class="ve-form-control ve-input-xs ve-text-center" aria-label="Extra ${name} bonus" title="Any additional ${name} bonus">`
			.vee.onn("change", () => {
				const n = Math.round(Number(iptMisc.vee.val()));
				if (!Number.isFinite(n)) return iptMisc.vee.val(this._derived.abilities[ab].misc || "");
				iptMisc.vee.val(n || "");
				this._parent.setAbilityBonusMisc(ab, n);
			});
		const cellTotal = veT`<td class="ve-bold ve-help-subtle"></td>`;
		const cellMod = veT`<td></td>`;

		// Keep inputs mounted between edits so tabbing through the scores retains focus.
		let syncBase;
		const hkMethod = () => {
			syncBase = this._render_abilities_baseInput({ab, name, cellBase});
			syncBase();
		};
		this._parent._addHookBase("abilityMethod", hkMethod);
		this._parent._addHookBase("abilityRolls", hkMethod);
		hkMethod();
		this._parent._addHookBase("abilityBase", () => syncBase());

		const hk = () => {
			const {base, misc, total, mod, breakdown} = this._derived.abilities[ab];
			const bonus = total - base - misc;
			const title = CharSheetUiUtil.getTitle(breakdown);
			iptMisc.vee.val(misc || "");
			cellBonus.vee.txt(bonus ? UiUtil.intToBonus(bonus) : "\u2014").vee.attr("title", title);
			cellTotal.vee.txt(total).vee.attr("title", title);
			cellMod.vee.txt(UiUtil.intToBonus(mod));
		};
		this._addHookDerived("abilities", hk);
		hk();

		return veT`<tr>
			<th scope="row"><span class="ve-mobile-xs__hidden">${name}</span><span class="ve-mobile-xs__visible" title="${name}">${ab.toUpperCase()}</span></th>
			${cellBase}
			${cellBonus}
			<td>${iptMisc}</td>
			${cellTotal}
			${cellMod}
		</tr>`;
	}

	_render_abilities_baseInput ({ab, name, cellBase}) {
		const method = this._state.abilityMethod;
		const getBase = () => this._state.abilityBase?.[ab] ?? CharSheetConsts.ABILITY_SCORE_DEFAULT;
		cellBase.vee.empty();

		switch (method) {
			case CharSheetConsts.ABILITY_METHOD_ARRAY:
			case CharSheetConsts.ABILITY_METHOD_ROLLED: {
				const pool = method === CharSheetConsts.ABILITY_METHOD_ARRAY ? CharSheetConsts.STANDARD_ARRAY : (this._state.abilityRolls || []);
				const sel = veT`<select class="ve-form-control ve-input-xs ve-text-center" aria-label="Base ${name}" title="Choose a score to swap it with another ability"></select>`;
				sel.innerHTML = pool.unique().map(n => `<option value="${n}">${n}</option>`).join("");
				sel.addEventListener("change", () => this._parent.setAbilityBaseFromPool(ab, Number(sel.value)));
				cellBase.vee.appends(sel);
				return () => sel.value = `${getBase()}`;
			}

			case CharSheetConsts.ABILITY_METHOD_POINT_BUY: {
				const btnDown = veT`<button class="ve-btn ve-btn-xs ve-btn-default" aria-label="Decrease ${name}">\u2212</button>`
					.vee.onn("click", () => this._parent.setAbilityBase(ab, getBase() - 1));
				const btnUp = veT`<button class="ve-btn ve-btn-xs ve-btn-default" aria-label="Increase ${name}">+</button>`
					.vee.onn("click", () => this._parent.setAbilityBase(ab, getBase() + 1));
				const disp = veT`<span class="ve-charsheet__point-buy-val"></span>`;
				cellBase.vee.appends(veT`<div class="ve-flex-vh-center">${btnDown}${disp}${btnUp}</div>`);
				return () => {
					const cur = getBase();
					btnDown.disabled = cur <= 8;
					btnUp.disabled = cur >= 15;
					disp.vee.txt(cur).vee.attr("title", `Costs ${CharSheetCalc.getPointBuyCost(cur) ?? "?"} points`);
				};
			}

			default: {
				const ipt = veT`<input class="ve-form-control ve-input-xs ve-text-center" aria-label="Base ${name}" type="number" min="1" max="30">`;
				ipt.vee.onn("change", () => {
					const n = Math.round(Number(ipt.vee.val()));
					if (isNaN(n)) return ipt.vee.val(getBase());
					this._parent.setAbilityBase(ab, Math.max(1, Math.min(30, n)));
				});
				cellBase.vee.appends(ipt);
				return () => ipt.vee.val(getBase());
			}
		}
	}

	// endregion

	/* -------------------------------------------- */

	// region Feats

	_render_feats () {
		const wrpList = veT`<div class="ve-flex-col"></div>`;

		const hk = () => {
			wrpList.vee.empty();
			const feats = this._derived.feats || [];
			feats.forEach(({name, source, keyBase, sourceLabel}) => {
				const idCustom = keyBase.startsWith("custom:") ? keyBase.split("|")[0].slice("custom:".length) : null;
				const btnRemove = idCustom
					? CharSheetUiUtil.getBtnRemove(`Remove ${name} feat`)
						.vee.onn("click", () => this._parent.removeFeatCustom(idCustom))
					: null;
				wrpList.vee.appends(veT`<div class="ve-flex-v-center ve-charsheet__list-row">
					<span>${CharSheetUiUtil.getEntityLinkHtml({tag: "feat", name, source})}</span>
					<span class="ve-muted ve-small ve-ml-2">${idCustom ? "" : sourceLabel.qq()}</span>
					${btnRemove}
				</div>`);
			});
		};
		this._addHookDerived("feats", hk);
		hk();

		const btnAdd = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Add a feat in addition to those granted by your choices"><span aria-hidden="true" class="glyphicon glyphicon-plus"></span> Add Feat</button>`
			.vee.onn("click", () => this._parent.pAddFeat());

		return this._getSection({
			title: "Feats",
			group: this.constructor._GROUP_FEATS,
			body: veT`<div>${wrpList}${btnAdd}</div>`,
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Homebrew

	_render_homebrew () {
		const wrpModifiers = veT`<div class="ve-flex-col"></div>`;
		const wrpFeatures = veT`<div class="ve-flex-col"></div>`;

		const hkModifiers = () => {
			wrpModifiers.vee.empty();
			const modifiers = this._state.customModifiers || [];
			if (!modifiers.length) wrpModifiers.vee.appends(veT`<div class="ve-muted ve-small">e.g. "+1 Armor Class" from a magic cloak, or proficiency with thieves' tools from your DM.</div>`);
			modifiers.forEach(mod => {
				const cb = veT`<input type="checkbox" title="Enabled (untick to turn the bonus off without removing it)">`;
				cb.checked = mod.isEnabled !== false;
				cb.addEventListener("change", () => this._parent.toggleCustomModifier(mod.id));
				const btnEdit = veT`<button class="ve-charsheet__link-btn ve-ml-1" title="Edit">${CharSheetHomebrew.getModifierDescription(mod).qq()}</button>`
					.vee.onn("click", async () => {
						const edited = await CharSheetUiModals.pEditModifier({modifier: this._parent.getCustomEntry("customModifiers", mod.id)});
						if (edited) this._parent.setCustomEntry("customModifiers", edited);
					});
				const btnRemove = CharSheetUiUtil.getBtnRemove("Remove bonus")
					.vee.onn("click", () => this._parent.removeCustomEntry("customModifiers", mod.id));
				wrpModifiers.vee.appends(veT`<div class="ve-flex-v-center ve-charsheet__list-row ${mod.isEnabled === false ? "ve-muted" : ""}">
					${cb}${btnEdit}
					${mod.label ? `<span class="ve-muted ve-small ve-ml-2">${mod.label.qq()}</span>` : ""}
					${btnRemove}
				</div>`);
			});
		};
		this._parent._addHookBase("customModifiers", hkModifiers);
		hkModifiers();

		const hkFeatures = () => {
			wrpFeatures.vee.empty();
			(this._state.customFeatures || []).forEach(feature => {
				const btnEdit = veT`<button class="ve-charsheet__link-btn" title="Edit">${(feature.name || "Unnamed feature").qq()}</button>`
					.vee.onn("click", async () => {
						const edited = await CharSheetUiModals.pEditFeature({feature: this._parent.getCustomEntry("customFeatures", feature.id)});
						if (edited) this._parent.setCustomEntry("customFeatures", edited);
					});
				const btnRemove = CharSheetUiUtil.getBtnRemove(`Remove ${feature.name}`)
					.vee.onn("click", () => this._parent.removeCustomEntry("customFeatures", feature.id));
				wrpFeatures.vee.appends(veT`<div class="ve-flex-v-center ve-charsheet__list-row">
					${btnEdit}
					${feature.uses > 0 ? `<span class="ve-muted ve-small ve-ml-2">${feature.uses} use${feature.uses === 1 ? "" : "s"}</span>` : ""}
					${btnRemove}
				</div>`);
			});
		};
		this._parent._addHookBase("customFeatures", hkFeatures);
		hkFeatures();

		const btnAddModifier = veT`<button class="ve-btn ve-btn-xs ve-btn-default"><span aria-hidden="true" class="glyphicon glyphicon-plus"></span> Bonus</button>`
			.vee.onn("click", async () => {
				const created = await CharSheetUiModals.pEditModifier();
				if (created) this._parent.setCustomEntry("customModifiers", created);
			});
		const btnAddFeature = veT`<button class="ve-btn ve-btn-xs ve-btn-default"><span aria-hidden="true" class="glyphicon glyphicon-plus"></span> Feature</button>`
			.vee.onn("click", async () => {
				const created = await CharSheetUiModals.pEditFeature();
				if (created) this._parent.setCustomEntry("customFeatures", created);
			});

		return veT`<div class="ve-charsheet__homebrew">
			<div class="ve-charsheet__build-head">
				<h3>Homebrew</h3>
				<div class="ve-flex-v-center ve-charsheet__box-controls">${btnAddModifier}${btnAddFeature}</div>
			</div>
			<div class="ve-small ve-muted ve-mb-1">Bonuses and features which are not in the books. They apply everywhere on the sheet. Add homebrew attacks, items, and spells from the sheet pages.</div>
			${wrpModifiers}
			${wrpFeatures}
		</div>`;
	}

	// endregion

	/* -------------------------------------------- */

	// region Adjustments

	_render_adjustments () {
		const getRow = (label, ipt, title) => veT`<label class="ve-charsheet__adjust-row" title="${title.qq()}"><span>${label}</span>${ipt}</label>`;
		const getIpt = (prop, opts = {}) => ComponentUiUtil.getIptInt(this._parent, prop, 0, {html: `<input class="ve-form-control ve-input-xs ve-text-center">`, ...opts});

		const dispCount = veT`<span class="ve-muted"></span>`;
		const props = ["acBonusMisc", "initiativeBonusMisc", "speedBonusMisc", "hpMaxBonus", "hpMaxOverride"];
		const hk = () => {
			const count = props.filter(prop => prop === "hpMaxOverride" ? this._state[prop] != null : !!this._state[prop]).length;
			dispCount.vee.txt(count ? `(${count})` : "");
		};
		props.forEach(prop => this._parent._addHookBase(prop, hk));
		hk();

		return veT`<details class="ve-charsheet__adjust">
			<summary>Manual Adjustments ${dispCount}</summary>
			<div class="ve-charsheet__adjust-grid">
				${getRow("Armor Class bonus", getIpt("acBonusMisc"), "Added to your Armor Class")}
				${getRow("Initiative bonus", getIpt("initiativeBonusMisc"), "Added to your initiative")}
				${getRow("Speed bonus (ft.)", getIpt("speedBonusMisc"), "Added to your walking speed")}
				${getRow("Max HP bonus", getIpt("hpMaxBonus"), "Added to your hit point maximum")}
				${getRow("Max HP override", getIpt("hpMaxOverride", {isAllowNull: true}), "Replaces the calculated hit point maximum. Leave blank to use the calculated value.")}
			</div>
		</details>`;
	}

	_render_summary () {
		const getStat = (label, prop, fnDisplay) => {
			const value = veT`<b></b>`;
			const hk = () => {
				const meta = this._derived[prop];
				value.vee.txt(fnDisplay(meta)).vee.attr("title", CharSheetUiUtil.getTitle(meta.breakdown));
			};
			this._addHookDerived(prop, hk);
			hk();
			return veT`<div>${value}<span>${label}</span></div>`;
		};

		const wrp = veT`<div class="ve-charsheet__summary">
			${getStat("Level", "totalLevel", level => level)}
			${getStat("Proficiency", "pb", pb => UiUtil.intToBonus(pb))}
			${getStat("Max HP", "hp", hp => hp.max)}
			${getStat("AC", "ac", ac => ac.total)}
			${getStat("Initiative", "initiative", initiative => UiUtil.intToBonus(initiative.total))}
			${getStat("Speed", "speed", speed => `${speed.walk} ft.`)}
		</div>`;
		const hk = () => wrp.vee.toggle(!!this._derived.classSummary);
		this._addHookDerived("classSummary", hk);
		hk();
		return wrp;
	}

	// endregion

	/* -------------------------------------------- */

	// region Choice slots

	_renderSlotList ({group, isGroupByClass = false}) {
		const wrp = veT`<div class="ve-charsheet__slots"></div>`;

		const hk = () => {
			// A choice can change the available options. Restore keyboard focus after rebuilding the list.
			const focusedSelect = wrp.contains(document.activeElement) ? document.activeElement : null;
			const ixFocus = focusedSelect?.matches("select") ? [...wrp.querySelectorAll("select")].indexOf(focusedSelect) : -1;
			wrp.vee.empty();
			const slots = (this._derived.choiceSlots || []).filter(slot => this.constructor.getSlotGroup(slot) === group);

			if (!isGroupByClass) {
				slots.forEach(slot => wrp.vee.appends(this._renderSlot(slot)));
			} else {
				const isMulti = (this._state.classes || []).length > 1;
				(this._state.classes || []).forEach(clsState => {
					const slotsClass = slots.filter(slot => this.constructor._getSlotClassId(slot) === clsState.id);
					if (!slotsClass.length) return;
					if (isMulti) wrp.vee.appends(veT`<div class="ve-charsheet__slots-head">${clsState.name.qq()}</div>`);
					slotsClass.forEach(slot => wrp.vee.appends(this._renderSlot(slot)));
				});
				slots
					.filter(slot => this.constructor._getSlotClassId(slot) == null)
					.forEach(slot => wrp.vee.appends(this._renderSlot(slot)));
			}

			wrp.vee.toggle(!!slots.length);
			if (ixFocus >= 0) wrp.querySelectorAll("select")[ixFocus]?.focus({preventScroll: true});
		};
		this._addHookDerived("choiceSlots", hk);
		this._addHookDerived("pendingChoices", hk);
		this._parent._addHookBase("choices", hk);
		hk();

		return wrp;
	}

	_renderSlot (slot) {
		const isPending = (this._derived.pendingChoices || []).includes(slot.key);
		return veT`<div class="ve-charsheet__slot ${isPending ? "ve-charsheet__slot--pending" : ""}">
			${slot.type === CharSheetConsts.CHOICE_TYPE_SUBCLASS ? null : `<div class="ve-charsheet__slot-head">${this._getSlotLabelHtml(slot)}</div>`}
			${this._renderSlotBody(slot)}
		</div>`;
	}

	_getSlotLabelHtml (slot) {
		const htmlSource = slot.sourceLabel && !/^(Race|Class|Background): /.test(slot.sourceLabel)
			? `<span class="ve-muted ve-small">${slot.sourceLabel.qq()}</span>`
			: "";
		switch (slot.type) {
			case CharSheetConsts.CHOICE_TYPE_ASI: return `${slot.label.qq()} ${htmlSource}`;
			case CharSheetConsts.CHOICE_TYPE_OPTIONAL_FEATURE: return `${(slot.label || "Options").qq()}: choose ${Parser.numberToText(slot.count)} ${htmlSource}`;
			case CharSheetConsts.CHOICE_TYPE_SPELL_SET: return `Choose an option ${htmlSource}`;
		}

		const isCantrip = slot.type === CharSheetConsts.CHOICE_TYPE_SPELL && /(^|\|)level=0(\||$)/i.test(slot.filterExpression || "");
		const [singular, plural] = isCantrip ? ["cantrip", "cantrips"] : (this.constructor._TYPE_TO_NAME[slot.type] || ["option", "options"]);
		const typeName = slot.count === 1 ? singular : plural;
		const parts = [];
		if (slot.label) parts.push(`${slot.label.qq()}:`);
		if (slot.type === CharSheetConsts.CHOICE_TYPE_SPELL && !slot.from) parts.push(`Choose ${Parser.numberToText(slot.count)} ${typeName}`);
		else parts.push(typeName.uppercaseFirst());
		if (slot.recharge) parts.push(`(${slot.recharge.qq()})`);
		return `${parts.join(" ")} ${htmlSource}`;
	}

	_renderSlotBody (slot) {
		switch (slot.type) {
			case CharSheetConsts.CHOICE_TYPE_ASI: return this._renderSlotBody_asi(slot);
			case CharSheetConsts.CHOICE_TYPE_SUBCLASS: return this._renderSlotBody_subclass(slot);
			case CharSheetConsts.CHOICE_TYPE_FEAT: return this._renderSlotBody_feat(slot);
			case CharSheetConsts.CHOICE_TYPE_OPTIONAL_FEATURE: {
				return this._renderSlotBody_entityList({
					slot,
					tag: "optfeature",
					fnGetEntity: uid => this._data.getOptionalFeature(uid),
					fnGetModal: () => this._data.getModalFilterOptionalFeatures({sources: this._state.sources}),
				});
			}
			case CharSheetConsts.CHOICE_TYPE_SPELL: {
				if (slot.from) return this._renderSlotBody_selects(slot);
				return this._renderSlotBody_entityList({
					slot,
					tag: "spell",
					fnGetEntity: uid => this._data.getSpell(uid),
					fnGetModal: () => this._data.getModalFilterSpells({sources: this._state.sources}),
				});
			}
			default: return this._renderSlotBody_selects(slot);
		}
	}

	_getPicksPadded (key, count) {
		const picks = this._parent.getChoice(key);
		return [...new Array(count)].map((_, i) => picks[i] ?? null);
	}

	/** Choices which must be cleared when a slot's value changes, as they depend on it. */
	_getSlotPrunePrefixes (slot) {
		if (slot.type === CharSheetConsts.CHOICE_TYPE_SPELL_SET) {
			const keyBase = slot.key.replace(/\|spellSet$/, "");
			return [`${keyBase}|spell|`, `${keyBase}|spellAbility`];
		}
		return [];
	}

	_renderSlotBody_selects (slot) {
		const picks = this._getPicksPadded(slot.key, slot.count);
		const options = this._getSlotOptions(slot);

		const sels = picks.map((valCur, i) => {
			const sel = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-charsheet__slot-sel"});
			sel.setAttribute("aria-label", `${slot.label || CharSheetConsts.CHOICE_TYPE_TO_FULL[slot.type]} ${i + 1} (${slot.sourceLabel})`);
			sel.innerHTML = [
				`<option value="">Select…</option>`,
				...options.map(opt => {
					const isTaken = opt.value !== valCur && picks.some((p, j) => j !== i && p === opt.value);
					const suffix = opt.isAlready && opt.value !== valCur ? " (already have)" : "";
					return `<option value="${`${opt.value}`.qq()}" ${isTaken ? "disabled" : ""}>${`${opt.name}${suffix}`.qq()}</option>`;
				}),
			].join("");
			sel.value = valCur ?? "";
			sel.addEventListener("change", () => {
				const nxt = [...picks];
				nxt[i] = sel.value || null;
				this._parent.setChoice(slot.key, nxt, {prefixesPrune: this._getSlotPrunePrefixes(slot)});
			});

			const amount = slot.weights ? slot.weights[i] : slot.type === CharSheetConsts.CHOICE_TYPE_ABILITY ? (slot.amount || 1) : null;
			if (amount == null) return sel;
			return veT`<div class="ve-flex-v-center"><span class="ve-charsheet__slot-amount">${UiUtil.intToBonus(amount)}</span>${sel}</div>`;
		});

		return veT`<div class="ve-charsheet__slot-sels">${sels}</div>`;
	}

	_getSlotOptions (slot) {
		if (slot.options) return slot.options.map(it => ({...it, isAlready: false}));

		const values = slot.from
			|| (slot.type === CharSheetConsts.CHOICE_TYPE_EXPERTISE
				? CharSheetConsts.SKILLS.filter(skill => (this._derived.skills?.[skill]?.profLevel || 0) >= CharSheetConsts.PROF_FULL)
				: CharSheetChoiceUtil.getAllValues(slot.type));

		const out = values.map(value => ({
			value,
			name: this._getSlotValueName(slot, value),
			isAlready: this._isAlreadyHave(slot.type, value),
		}));

		if ([CharSheetConsts.CHOICE_TYPE_ABILITY, CharSheetConsts.CHOICE_TYPE_SAVE].includes(slot.type)) return out;
		// Options the character already has are listed last, as picking them again is usually a mistake
		return out.sort((a, b) => SortUtil.ascSort(Number(a.isAlready), Number(b.isAlready)) || SortUtil.ascSortLower(a.name, b.name));
	}

	_getSlotValueName (slot, value) {
		if (slot.type === CharSheetConsts.CHOICE_TYPE_SPELL) return this._data.getSpell(value)?.name || CharSheetChoiceUtil.getDisplayValue(slot.type, value);
		return CharSheetChoiceUtil.getDisplayValue(slot.type, value);
	}

	_isAlreadyHave (type, value) {
		const d = this._derived;
		switch (type) {
			case CharSheetConsts.CHOICE_TYPE_SKILL: return (d.skills?.[value]?.profLevel || 0) >= CharSheetConsts.PROF_FULL;
			case CharSheetConsts.CHOICE_TYPE_EXPERTISE: return d.skills?.[value]?.profLevel === CharSheetConsts.PROF_EXPERTISE;
			case CharSheetConsts.CHOICE_TYPE_SAVE: return !!d.saves?.[value]?.isProf;
			case CharSheetConsts.CHOICE_TYPE_LANGUAGE: return !!d.proficiencies?.languages?.some(it => it.value === value);
			case CharSheetConsts.CHOICE_TYPE_TOOL: return !!d.proficiencies?.tools?.some(it => it.value === value);
			case CharSheetConsts.CHOICE_TYPE_WEAPON: return !!d.proficiencies?.weapons?.some(it => it.value === value);
			case CharSheetConsts.CHOICE_TYPE_ARMOR: return !!d.proficiencies?.armor?.some(it => it.value === value);
			case CharSheetConsts.CHOICE_TYPE_SKILL_TOOL_LANGUAGE: {
				const [kind, ...rest] = value.split(":");
				return this._isAlreadyHave(kind, rest.join(":"));
			}
			default: return false;
		}
	}

	_renderSlotBody_subclass (slot) {
		return veT`<div>${this._getBtnPick({label: slot.label, fnClick: () => this._parent.pPickSubclass(slot.classId)})}</div>`;
	}

	_renderSlotBody_feat (slot) {
		const picks = this._getPicksPadded(slot.key, slot.count);
		const rows = picks.map((uidCur, i) => this._getPickFeatRow({
			uidCur,
			filterExpression: slot.filterExpression,
			fnSet: uid => {
				const nxt = [...picks];
				nxt[i] = uid;
				// Clear any choices made for the previously-chosen feat
				this._parent.setChoice(slot.key, nxt, {prefixesPrune: [`${slot.key}|`]});
			},
		}));
		return veT`<div class="ve-flex-col">${rows}</div>`;
	}

	_getPickFeatRow ({uidCur, filterExpression = null, fnSet}) {
		const feat = uidCur ? this._data.getFeat(uidCur) : null;
		const btn = this._getBtnPick({
			isChosen: !!feat,
			label: "Feat",
			fnClick: async () => {
				const [selected] = await this._data.pGetModalSelection({
					modalFilter: this._data.getModalFilterFeats({sources: this._state.sources}),
					filterExpression,
				});
				if (!selected) return;
				fnSet(`${selected.name}|${selected.values.sourceJson}`.toLowerCase());
			},
		});
		return veT`<div class="ve-flex-v-center ve-charsheet__list-row">
			${btn}
			${feat ? `<span class="ve-ml-2">${CharSheetUiUtil.getEntityLinkHtml({tag: "feat", name: feat.name, source: feat.source})}</span>` : null}
		</div>`;
	}

	_renderSlotBody_entityList ({slot, tag, fnGetEntity, fnGetModal}) {
		const picks = this._parent.getChoice(slot.key).filter(Boolean);

		const rows = picks.map(uid => {
			const ent = fnGetEntity(uid);
			const btnRemove = CharSheetUiUtil.getBtnRemove(`Remove ${ent?.name || uid}`)
				.vee.onn("click", () => this._parent.setChoice(slot.key, picks.filter(it => it !== uid)));
			return veT`<div class="ve-flex-v-center ve-charsheet__list-row">
				<span>${ent ? CharSheetUiUtil.getEntityLinkHtml({tag, name: ent.name, source: ent.source}) : uid.qq()}</span>
				${btnRemove}
			</div>`;
		});

		const isFull = picks.length >= slot.count;
		const btnAdd = veT`<button class="ve-btn ve-btn-xs ve-btn-default"><span aria-hidden="true" class="glyphicon glyphicon-plus"></span> Choose</button>`
			.vee.onn("click", async () => {
				const selected = await this._data.pGetModalSelection({modalFilter: fnGetModal(), filterExpression: slot.filterExpression});
				if (!selected?.length) return;

				const uidsNew = selected
					.map(li => `${li.name}|${li.values.sourceJson}`.toLowerCase())
					.filter(uid => !picks.includes(uid));
				const nxt = [...picks, ...uidsNew];
				if (nxt.length > slot.count) JqueryUtil.doToast({type: "warning", content: `Only ${slot.count} can be chosen here; the first ${slot.count} were kept.`});
				this._parent.setChoice(slot.key, nxt.slice(0, slot.count));
			});

		return veT`<div class="ve-flex-col">${rows}${isFull ? null : veT`<div>${btnAdd}</div>`}</div>`;
	}

	_renderSlotBody_asi (slot) {
		const keyMode = `${slot.key}|mode`;
		const keyAbilities = `${slot.key}|abilities`;
		const keyFeat = `${slot.key}|feat`;
		const mode = this._parent.getChoice(keyMode)[0] || CharSheetConsts.ASI_MODE_ASI;

		const selMode = veE({tag: "select", title: "Ability score improvement or feat", clazz: "ve-form-control ve-input-xs ve-charsheet__sel-inline"});
		selMode.innerHTML = `<option value="${CharSheetConsts.ASI_MODE_ASI}">Increase ability scores</option><option value="${CharSheetConsts.ASI_MODE_FEAT}">Take a feat instead</option>`;
		selMode.value = mode;
		selMode.addEventListener("change", () => this._parent.setChoice(keyMode, [selMode.value]));

		let body;
		if (mode === CharSheetConsts.ASI_MODE_FEAT) {
			body = this._getPickFeatRow({
				uidCur: this._parent.getChoice(keyFeat)[0],
				fnSet: uid => this._parent.setChoice(keyFeat, [uid], {prefixesPrune: [`${keyFeat}|`]}),
			});
		} else {
			const picks = this._getPicksPadded(keyAbilities, 2);
			const sels = picks.map((valCur, i) => {
				const sel = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-charsheet__slot-sel"});
				sel.setAttribute("aria-label", `Ability increase ${i + 1} (${slot.sourceLabel})`);
				sel.innerHTML = [
					`<option value="">Select…</option>`,
					...Parser.ABIL_ABVS.map(ab => `<option value="${ab}">${Parser.attAbvToFull(ab)} (${this._derived.abilities[ab].total})</option>`),
				].join("");
				sel.value = valCur ?? "";
				sel.addEventListener("change", () => {
					const nxt = [...picks];
					nxt[i] = sel.value || null;
					this._parent.setChoice(keyAbilities, nxt);
				});
				return veT`<div class="ve-flex-v-center"><span class="ve-charsheet__slot-amount">+1</span>${sel}</div>`;
			});
			body = veT`<div class="ve-flex-col">
				<div class="ve-charsheet__slot-sels">${sels}</div>
				<div class="ve-muted ve-small">Choose the same ability twice for +2 (max ${CharSheetConsts.ABILITY_SCORE_MAX}).</div>
			</div>`;
		}

		return veT`<div class="ve-flex-col">
			<div>${selMode}</div>
			<div class="ve-mt-1">${body}</div>
		</div>`;
	}

	// endregion
}
