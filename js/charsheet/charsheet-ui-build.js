import {CharSheetConsts} from "./charsheet-consts.js";
import {CharSheetCalc} from "./charsheet-calc.js";
import {CharSheetChoiceUtil} from "./charsheet-choices.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";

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
	}

	get _state () { return this._parent._state; }
	get _derived () { return this._parent._derived; }
	get _data () { return this._parent._data; }

	_addHookDerived (prop, hk) { this._parent._addHook("derived", prop, hk); }

	render (wrp) {
		veT`<div class="ve-charsheet__build">
			<div class="ve-charsheet__build-intro">
				Work through the steps below; everything else on the sheet (modifiers, saving throws, skills, hit points, armor class, attacks, spell slots, ...) is worked out automatically.
				Choices which still need to be made are <span class="ve-charsheet__slot--pending ve-charsheet__build-intro-pending">highlighted</span>.
				When you are done, open the <b>Character</b> tab.
			</div>
			<div class="ve-charsheet__build-grid">
				${this._render_sources()}
				${this._render_race()}
				${this._render_classes()}
				${this._render_background()}
				${this._render_abilities()}
				${this._render_feats()}
				${this._render_adjustments()}
			</div>
		</div>`.vee.appendTo(wrp);
	}

	/* -------------------------------------------- */

	_getSection ({num, title, help, body, group = null}) {
		const dispPending = veT`<span class="ve-charsheet__badge ve-hidden"></span>`;
		if (group) {
			const hk = () => {
				const pending = new Set(this._derived.pendingChoices || []);
				const cnt = (this._derived.choiceSlots || [])
					.filter(slot => this.constructor.getSlotGroup(slot) === group && pending.has(slot.key))
					.length;
				dispPending.vee.txt(`${cnt} to choose`).vee.toggle(!!cnt);
			};
			this._addHookDerived("pendingChoices", hk);
			hk();
		}

		return veT`<section class="ve-charsheet__build-section">
			<div class="ve-charsheet__build-head ve-split-v-center">
				<h4 class="ve-charsheet__build-title">${num}. ${title}</h4>
				${dispPending}
			</div>
			${help ? `<div class="ve-charsheet__build-help">${help}</div>` : null}
			${body}
		</section>`;
	}

	_getBtnPick ({isChosen, textChoose, textChange, fnClick}) {
		return veT`<button class="ve-btn ve-btn-xs ${isChosen ? "ve-btn-default" : "ve-btn-primary"}">
			<span class="glyphicon ${isChosen ? "glyphicon-pencil" : "glyphicon-plus"}"></span> ${isChosen ? textChange : textChoose}
		</button>`
			.vee.onn("click", () => fnClick());
	}

	/* -------------------------------------------- */

	// region Sources

	_render_sources () {
		const dispSources = veT`<div class="ve-flex ve-flex-wrap"></div>`;
		const hk = () => {
			dispSources.vee.html(
				[...(this._state.sources || [])]
					.sort((a, b) => SortUtil.ascSortLower(Parser.sourceJsonToFull(a), Parser.sourceJsonToFull(b)))
					.map(src => `<span class="ve-charsheet__pill" title="${Parser.sourceJsonToAbv(src).qq()}">${Parser.sourceJsonToFull(src).qq()}</span>`)
					.join(""),
			);
		};
		this._parent._addHookBase("sources", hk);
		hk();

		const btnChoose = veT`<button class="ve-btn ve-btn-xs ve-btn-default"><span class="glyphicon glyphicon-book"></span> Choose Sources</button>`
			.vee.onn("click", () => this._parent.pChooseSources());

		return this._getSection({
			num: 1,
			title: "Sources",
			help: "The books your options are picked from. The Player's Handbook is enabled by default; add other books (including any homebrew you have loaded) at any time.",
			body: veT`<div class="ve-flex-col">${dispSources}<div class="ve-mt-2">${btnChoose}</div></div>`,
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Race

	_render_race () {
		const wrpEntity = veT`<div class="ve-flex-col"></div>`;

		const cbTashas = ComponentUiUtil.getCbBool(this._parent, "isTashasOrigin");

		const hk = () => {
			const race = this._state.race ? this._data.getRace(this._state.race) : null;

			const btnPick = this._getBtnPick({isChosen: !!race, textChoose: "Choose Race", textChange: "Change Race", fnClick: () => this._parent.pPickRace()});

			let selAbilitySet = null;
			if (race?.ability?.length > 1 && !this._state.isTashasOrigin) {
				selAbilitySet = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-charsheet__sel-inline"});
				selAbilitySet.innerHTML = race.ability.map((set, i) => `<option value="${i}">${Renderer.getAbilityData([set]).asText.qq()}</option>`).join("");
				selAbilitySet.value = `${this._state.raceAbilitySetIx || 0}`;
				selAbilitySet.addEventListener("change", () => this._parent.setRaceAbilitySetIx(Number(selAbilitySet.value)));
			}

			wrpEntity.vee.empty().vee.appends(veT`<div class="ve-flex-col">
				<div class="ve-flex-v-center ve-flex-wrap">
					${btnPick}
					<span class="ve-ml-2 ve-charsheet__build-entity">${race ? `${CharSheetUiUtil.getEntityLinkHtml({tag: "race", name: race.name, source: race.source})} ${CharSheetUiUtil.getSourceDisplay(race.source)}` : `<span class="ve-muted">No race chosen</span>`}</span>
				</div>
				${race && !this._state.isTashasOrigin ? `<div class="ve-small ve-mt-1">Ability scores: ${Renderer.getAbilityData(race.ability).asText.qq() || "\u2014"}</div>` : null}
				${selAbilitySet ? veT`<label class="ve-flex-v-center ve-mt-1"><span class="ve-mr-2 ve-small">Ability score option:</span>${selAbilitySet}</label>` : null}
			</div>`);
		};
		this._parent._addHookBase("race", hk);
		this._parent._addHookBase("raceAbilitySetIx", hk);
		this._parent._addHookBase("isTashasOrigin", hk);
		hk();

		return this._getSection({
			num: 2,
			title: "Race",
			group: this.constructor._GROUP_RACE,
			body: veT`<div class="ve-flex-col">
				${wrpEntity}
				<label class="ve-flex-v-center ve-mt-1 ve-small" title="Tasha's Cauldron of Everything, p. 7: assign your race's ability score increases to any ability scores you like.">
					${cbTashas}<span class="ve-ml-1">Customize your origin (move racial ability score increases)</span>
				</label>
				${this._renderSlotList({group: this.constructor._GROUP_RACE})}
			</div>`,
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Background

	_render_background () {
		const wrpEntity = veT`<div class="ve-flex-v-center ve-flex-wrap"></div>`;

		const hk = () => {
			const bg = this._state.background ? this._data.getBackground(this._state.background) : null;
			const btnPick = this._getBtnPick({isChosen: !!bg, textChoose: "Choose Background", textChange: "Change Background", fnClick: () => this._parent.pPickBackground()});
			wrpEntity.vee.empty().vee.appends(veT`<div class="ve-flex-v-center ve-flex-wrap">
				${btnPick}
				<span class="ve-ml-2 ve-charsheet__build-entity">${bg ? `${CharSheetUiUtil.getEntityLinkHtml({tag: "background", name: bg.name, source: bg.source})} ${CharSheetUiUtil.getSourceDisplay(bg.source)}` : `<span class="ve-muted">No background chosen</span>`}</span>
			</div>`);
		};
		this._parent._addHookBase("background", hk);
		hk();

		return this._getSection({
			num: 4,
			title: "Background",
			group: this.constructor._GROUP_BACKGROUND,
			body: veT`<div class="ve-flex-col">
				${wrpEntity}
				${this._renderSlotList({group: this.constructor._GROUP_BACKGROUND})}
			</div>`,
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Classes

	_render_classes () {
		const wrpRows = veT`<div class="ve-flex-col"></div>`;
		const wrpBtnAdd = veT`<div class="ve-mt-1"></div>`;
		const dispSummary = veT`<div class="ve-small ve-mt-1"></div>`;
		const dispWarnings = veT`<div class="ve-charsheet__warning ve-hidden"></div>`;

		const selHpMethod = ComponentUiUtil.getSelEnum(
			this._parent,
			"hpMethod",
			{
				values: [CharSheetConsts.HP_METHOD_AVERAGE, CharSheetConsts.HP_METHOD_ROLLED],
				fnDisplay: it => it === CharSheetConsts.HP_METHOD_AVERAGE ? "Take the average (fixed) hit points" : "Roll hit points each level",
				html: `<select class="ve-form-control ve-input-xs ve-charsheet__sel-inline"></select>`,
			},
		);

		const hkRows = () => {
			wrpRows.vee.empty();
			(this._state.classes || []).forEach((clsState, ix) => wrpRows.vee.appends(this._render_classRow({clsState, ix})));

			const isAny = !!this._state.classes?.length;
			wrpBtnAdd.vee.empty().vee.appends(
				this._getBtnPick({isChosen: false, textChoose: isAny ? "Add Another Class (Multiclass)" : "Choose Class", textChange: "", fnClick: () => this._parent.pAddClass()})
					.vee.toggleClass("ve-btn-primary", !isAny)
					.vee.toggleClass("ve-btn-default", isAny),
			);
		};
		this._parent._addHookBase("classes", hkRows);
		this._parent._addHookBase("hpMethod", hkRows);
		hkRows();

		const hkSummary = () => {
			const d = this._derived;
			dispSummary.vee.html(this._state.classes?.length
				? `Character level <b>${d.totalLevel}</b> &middot; Proficiency bonus <b>${UiUtil.intToBonus(d.pb)}</b> &middot; Hit points <b class="ve-help-subtle" title="${CharSheetUiUtil.getTitle(d.hp.breakdown).qq()}">${d.hp.max}</b>`
				: `<span class="ve-muted">No class chosen</span>`);

			const warnings = this._parent.getMulticlassWarnings();
			dispWarnings
				.vee.html(warnings.length ? `<span class="glyphicon glyphicon-warning-sign"></span> Multiclassing prerequisites not met: ${warnings.map(it => it.qq()).join("; ")}.` : "")
				.vee.toggle(!!warnings.length);
		};
		this._addHookDerived("totalLevel", hkSummary);
		this._addHookDerived("hp", hkSummary);
		this._addHookDerived("abilities", hkSummary);
		this._parent._addHookBase("classes", hkSummary);
		hkSummary();

		return this._getSection({
			num: 3,
			title: "Class",
			group: this.constructor._GROUP_CLASSES,
			help: "Choose your class and level. To multiclass, add another class; your first class is the one you started with.",
			body: veT`<div class="ve-flex-col">
				${wrpRows}
				${wrpBtnAdd}
				${dispSummary}
				${dispWarnings}
				<label class="ve-flex-v-center ve-mt-1"><span class="ve-mr-2 ve-small">Hit points:</span>${selHpMethod}</label>
				${this._renderSlotList({group: this.constructor._GROUP_CLASSES, isGroupByClass: true})}
			</div>`,
		});
	}

	_render_classRow ({clsState, ix}) {
		const cls = this._data.getClass(clsState);
		const subclass = cls && clsState.subclass ? this._data.getSubclass(cls, clsState.subclass) : null;

		const btnDown = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Level down">\u2212</button>`
			.vee.onn("click", () => this._parent.setClassLevel(clsState.id, clsState.level - 1));
		const btnUp = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Level up">+</button>`
			.vee.onn("click", () => this._parent.setClassLevel(clsState.id, clsState.level + 1));
		const iptLevel = veT`<input class="ve-form-control ve-input-xs ve-text-center ve-charsheet__ipt-level" title="Class level">`;
		iptLevel.vee.val(clsState.level);
		iptLevel.vee.onn("change", () => {
			const n = Math.round(Number(iptLevel.vee.val()));
			if (isNaN(n)) return iptLevel.vee.val(clsState.level);
			this._parent.setClassLevel(clsState.id, n);
		});

		const btnRemove = veT`<button class="ve-btn ve-btn-xs ve-btn-danger" title="Remove class"><span class="glyphicon glyphicon-trash"></span></button>`
			.vee.onn("click", () => this._parent.pRemoveClass(clsState.id));

		const btnSubclass = cls?.subclasses?.length
			? veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Choose ${(cls.subclassTitle || "subclass").qq()}"><span class="glyphicon glyphicon-pencil"></span></button>`
				.vee.onn("click", () => this._parent.pPickSubclass(clsState.id))
			: null;

		const htmlName = cls
			? `${CharSheetUiUtil.getEntityLinkHtml({tag: "class", name: cls.name, source: cls.source})} ${CharSheetUiUtil.getSourceDisplay(cls.source)}`
			: `${clsState.name.qq()} <span class="ve-muted">(not found; is its source loaded?)</span>`;
		const htmlSubclass = subclass
			? Renderer.get().render(`{@class ${cls.name}|${cls.source}|${subclass.shortName || subclass.name}|${subclass.shortName || subclass.name}|${subclass.source}}`)
			: `<span class="ve-muted">${(cls?.subclassTitle || "Subclass").qq()}: none</span>`;

		return veT`<div class="ve-charsheet__class-row">
			<div class="ve-flex-v-center ve-flex-wrap">
				<span class="ve-charsheet__class-row-name">${htmlName}${ix === 0 && this._state.classes.length > 1 ? ` <span class="ve-muted ve-small">(starting class)</span>` : ""}</span>
				<div class="ve-btn-group ve-flex-v-center ve-ml-2">${btnDown}${iptLevel}${btnUp}</div>
				<span class="ve-ml-2">${htmlSubclass}</span>
				${btnSubclass ? veT`<span class="ve-ml-1">${btnSubclass}</span>` : null}
				<span class="ve-ml-auto">${btnRemove}</span>
			</div>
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

		const btnRoll = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-ml-1" title="Roll hit points for every level which has no value yet"><span class="glyphicon glyphicon-random"></span> Roll</button>`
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
		const selMethod = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-charsheet__sel-inline"});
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

		const dispInfo = veT`<div class="ve-flex-v-center ve-flex-wrap ve-small ve-mt-1"></div>`;
		const wrpTable = veT`<div class="ve-charsheet__ability-table ve-mt-1"></div>`;

		const hk = () => {
			this._render_abilities_info(dispInfo);
			this._render_abilities_table(wrpTable);
		};
		["abilityMethod", "abilityBase", "abilityRolls", "abilityBonusMisc"].forEach(prop => this._parent._addHookBase(prop, hk));
		this._addHookDerived("abilities", hk);
		hk();

		return this._getSection({
			num: 5,
			title: "Ability Scores",
			help: "Set your base scores; bonuses from your race, ability score improvements, feats, and items are added automatically.",
			body: veT`<div class="ve-flex-col">
				<label class="ve-flex-v-center"><span class="ve-mr-2 ve-small">Method:</span>${selMethod}</label>
				${dispInfo}
				${wrpTable}
			</div>`,
		});
	}

	_render_abilities_info (dispInfo) {
		dispInfo.vee.empty();
		switch (this._state.abilityMethod) {
			case CharSheetConsts.ABILITY_METHOD_ARRAY: {
				dispInfo.vee.html(`Assign each of ${CharSheetConsts.STANDARD_ARRAY.join(", ")} to one ability.`);
				break;
			}
			case CharSheetConsts.ABILITY_METHOD_POINT_BUY: {
				const spent = CharSheetCalc.getPointBuySpent(this._state.abilityBase);
				const isOver = spent > CharSheetConsts.POINT_BUY_BUDGET;
				dispInfo.vee.html(`Points spent: <b class="${isOver ? "ve-charsheet__text-warning" : ""}">${spent}</b>&nbsp;/ ${CharSheetConsts.POINT_BUY_BUDGET}. Scores range from 8 to 15.`);
				break;
			}
			case CharSheetConsts.ABILITY_METHOD_ROLLED: {
				const btnReroll = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-ml-2"><span class="glyphicon glyphicon-random"></span> Reroll</button>`
					.vee.onn("click", () => this._parent.pRerollAbilities());
				dispInfo.vee.appends(veT`<span>Rolled: <b>${(this._state.abilityRolls || []).join(", ") || "\u2014"}</b>. Assign each roll to one ability.</span>`);
				dispInfo.vee.appends(btnReroll);
				break;
			}
			default: dispInfo.vee.html("Enter your scores.");
		}
	}

	_render_abilities_table (wrpTable) {
		const d = this._derived;
		const method = this._state.abilityMethod;
		const fmt = n => n ? UiUtil.intToBonus(n) : `<span class="ve-muted">\u2014</span>`;

		const rows = Parser.ABIL_ABVS.map(ab => {
			const meta = d.abilities[ab];

			const iptMisc = veT`<input class="ve-form-control ve-input-xs ve-text-center" title="Any other bonus, e.g. from a magic tome">`;
			iptMisc.vee.val(this._state.abilityBonusMisc?.[ab] || "");
			iptMisc.vee.onn("change", () => {
				const n = Math.round(Number(iptMisc.vee.val() || 0));
				this._parent.setAbilityBonusMisc(ab, isNaN(n) ? 0 : n);
			});

			return veT`<div class="ve-charsheet__ability-table-row">
				<div class="ve-bold">${Parser.attAbvToFull(ab)}</div>
				<div>${this._render_abilities_baseInput({ab, method})}</div>
				<div class="ve-text-center">${fmt(meta.race)}</div>
				<div class="ve-text-center">${fmt(meta.asi)}</div>
				<div class="ve-text-center">${fmt(meta.feat)}</div>
				<div>${iptMisc}</div>
				<div class="ve-text-center ve-bold ve-help-subtle" title="${CharSheetUiUtil.getTitle(meta.breakdown).qq()}">${meta.total}</div>
				<div class="ve-text-center">${UiUtil.intToBonus(meta.mod)}</div>
			</div>`;
		});

		wrpTable.vee.empty().vee.appends(veT`<div class="ve-flex-col">
			<div class="ve-charsheet__ability-table-row ve-charsheet__ability-table-head">
				<div>Ability</div><div class="ve-text-center">Base</div><div class="ve-text-center">Race</div><div class="ve-text-center" title="Ability Score Improvements">ASI</div><div class="ve-text-center">Feat</div><div class="ve-text-center">Misc.</div><div class="ve-text-center">Score</div><div class="ve-text-center">Mod.</div>
			</div>
			${rows}
		</div>`);
	}

	_render_abilities_baseInput ({ab, method}) {
		const cur = this._state.abilityBase?.[ab] ?? CharSheetConsts.ABILITY_SCORE_DEFAULT;

		switch (method) {
			case CharSheetConsts.ABILITY_METHOD_ARRAY:
			case CharSheetConsts.ABILITY_METHOD_ROLLED: {
				const pool = method === CharSheetConsts.ABILITY_METHOD_ARRAY ? CharSheetConsts.STANDARD_ARRAY : (this._state.abilityRolls || []);
				const sel = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-text-center", title: "Picking a value another ability already has swaps the two"});
				sel.innerHTML = pool.unique().map(n => `<option value="${n}">${n}</option>`).join("");
				sel.value = `${cur}`;
				sel.addEventListener("change", () => this._parent.setAbilityBaseFromPool(ab, Number(sel.value)));
				return sel;
			}

			case CharSheetConsts.ABILITY_METHOD_POINT_BUY: {
				const btnDown = veT`<button class="ve-btn ve-btn-xs ve-btn-default" ${cur <= 8 ? "disabled" : ""}>\u2212</button>`
					.vee.onn("click", () => this._parent.setAbilityBase(ab, cur - 1));
				const btnUp = veT`<button class="ve-btn ve-btn-xs ve-btn-default" ${cur >= 15 ? "disabled" : ""}>+</button>`
					.vee.onn("click", () => this._parent.setAbilityBase(ab, cur + 1));
				return veT`<div class="ve-flex-vh-center" title="Costs ${CharSheetCalc.getPointBuyCost(cur) ?? "?"} points">${btnDown}<span class="ve-charsheet__point-buy-val">${cur}</span>${btnUp}</div>`;
			}

			default: {
				const ipt = veT`<input class="ve-form-control ve-input-xs ve-text-center" type="number" min="1" max="30">`;
				ipt.vee.val(cur);
				ipt.vee.onn("change", () => {
					const n = Math.round(Number(ipt.vee.val()));
					if (isNaN(n)) return ipt.vee.val(cur);
					this._parent.setAbilityBase(ab, Math.max(1, Math.min(30, n)));
				});
				return ipt;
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
			if (!feats.length) wrpList.vee.appends(veT`<div class="ve-muted ve-small">No feats.</div>`);
			feats.forEach(({name, source, keyBase, sourceLabel}) => {
				const idCustom = keyBase.startsWith("custom:") ? keyBase.split("|")[0].slice("custom:".length) : null;
				const btnRemove = idCustom
					? veT`<button class="ve-btn ve-btn-xs ve-btn-danger ve-ml-auto" title="Remove feat"><span class="glyphicon glyphicon-trash"></span></button>`
						.vee.onn("click", () => this._parent.removeFeatCustom(idCustom))
					: null;
				wrpList.vee.appends(veT`<div class="ve-flex-v-center ve-charsheet__list-row">
					<span>${CharSheetUiUtil.getEntityLinkHtml({tag: "feat", name, source})}</span>
					<span class="ve-muted ve-small ve-ml-2">${idCustom ? "Added manually" : sourceLabel.qq()}</span>
					${btnRemove}
				</div>`);
			});
		};
		this._addHookDerived("feats", hk);
		hk();

		const btnAdd = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-mt-1"><span class="glyphicon glyphicon-plus"></span> Add Feat</button>`
			.vee.onn("click", () => this._parent.pAddFeat());

		return this._getSection({
			num: 6,
			title: "Feats",
			group: this.constructor._GROUP_FEATS,
			help: "Feats from your race, background, and ability score improvements appear here automatically. Add any other feats (e.g. ones granted by your DM) with the button.",
			body: veT`<div class="ve-flex-col">
				${wrpList}
				<div>${btnAdd}</div>
				${this._renderSlotList({group: this.constructor._GROUP_FEATS})}
			</div>`,
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Adjustments

	_render_adjustments () {
		const getRow = (label, ipt, title) => veT`<label class="ve-charsheet__adjust-row" title="${title.qq()}"><span>${label}</span>${ipt}</label>`;
		const getIpt = (prop, opts = {}) => ComponentUiUtil.getIptInt(this._parent, prop, 0, {html: `<input class="ve-form-control ve-input-xs ve-text-center">`, ...opts});

		return this._getSection({
			num: 7,
			title: "Adjustments",
			help: "For anything the sheet does not handle by itself, such as an unusual magic item or a ruling from your DM. Saving throw and skill proficiencies can be changed by clicking their circles on the Character tab.",
			body: veT`<div class="ve-charsheet__adjust-grid">
				${getRow("Armor Class bonus", getIpt("acBonusMisc"), "Added to your Armor Class")}
				${getRow("Initiative bonus", getIpt("initiativeBonusMisc"), "Added to your initiative")}
				${getRow("Speed bonus (ft.)", getIpt("speedBonusMisc"), "Added to your walking speed")}
				${getRow("Hit point maximum bonus", getIpt("hpMaxBonus"), "Added to your hit point maximum")}
				${getRow("Hit point maximum override", getIpt("hpMaxOverride", {isAllowNull: true}), "Replaces the calculated hit point maximum. Leave blank to use the calculated value.")}
			</div>`,
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Choice slots

	_renderSlotList ({group, isGroupByClass = false}) {
		const wrp = veT`<div class="ve-charsheet__slots"></div>`;

		const hk = () => {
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
			<div class="ve-charsheet__slot-head">${this._getSlotLabelHtml(slot)}</div>
			${this._renderSlotBody(slot)}
		</div>`;
	}

	_getSlotLabelHtml (slot) {
		const htmlSource = `<span class="ve-muted ve-small">${(slot.sourceLabel || "").qq()}</span>`;
		switch (slot.type) {
			case CharSheetConsts.CHOICE_TYPE_ASI: return `${slot.label.qq()} ${htmlSource}`;
			case CharSheetConsts.CHOICE_TYPE_SUBCLASS: return `Choose a ${slot.label.qq()} ${htmlSource}`;
			case CharSheetConsts.CHOICE_TYPE_OPTIONAL_FEATURE: return `${(slot.label || "Options").qq()}: choose ${Parser.numberToText(slot.count)} ${htmlSource}`;
			case CharSheetConsts.CHOICE_TYPE_SPELL_SET: return `Choose an option ${htmlSource}`;
		}

		const isCantrip = slot.type === CharSheetConsts.CHOICE_TYPE_SPELL && /(^|\|)level=0(\||$)/i.test(slot.filterExpression || "");
		const [singular, plural] = isCantrip ? ["cantrip", "cantrips"] : (this.constructor._TYPE_TO_NAME[slot.type] || ["option", "options"]);
		const parts = [];
		if (slot.label) parts.push(`${slot.label.qq()}:`);
		parts.push(`Choose ${Parser.numberToText(slot.count)} ${slot.count === 1 ? singular : plural}`);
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
			sel.innerHTML = [
				`<option value="">\u2014 Choose \u2014</option>`,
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
		return veT`<div>${this._getBtnPick({isChosen: false, textChoose: `Choose ${slot.label}`, textChange: "", fnClick: () => this._parent.pPickSubclass(slot.classId)})}</div>`;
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
			textChoose: "Choose Feat",
			textChange: "Change",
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
			const btnRemove = veT`<button class="ve-btn ve-btn-xxs ve-btn-danger" title="Remove"><span class="glyphicon glyphicon-trash"></span></button>`
				.vee.onn("click", () => this._parent.setChoice(slot.key, picks.filter(it => it !== uid)));
			return veT`<div class="ve-flex-v-center ve-charsheet__list-row">
				${btnRemove}
				<span class="ve-ml-2">${ent ? CharSheetUiUtil.getEntityLinkHtml({tag, name: ent.name, source: ent.source}) : uid.qq()}</span>
			</div>`;
		});

		const isFull = picks.length >= slot.count;
		const btnAdd = veT`<button class="ve-btn ve-btn-xs ${isFull ? "ve-btn-default" : "ve-btn-primary"}" ${isFull ? "disabled" : ""}><span class="glyphicon glyphicon-plus"></span> Choose</button>`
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

		return veT`<div class="ve-flex-col">${rows}<div class="ve-mt-1">${btnAdd}</div></div>`;
	}

	_renderSlotBody_asi (slot) {
		const keyMode = `${slot.key}|mode`;
		const keyAbilities = `${slot.key}|abilities`;
		const keyFeat = `${slot.key}|feat`;
		const mode = this._parent.getChoice(keyMode)[0] || CharSheetConsts.ASI_MODE_ASI;

		const selMode = veE({tag: "select", clazz: "ve-form-control ve-input-xs ve-charsheet__sel-inline"});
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
				sel.innerHTML = [
					`<option value="">\u2014 Choose \u2014</option>`,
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
				<div class="ve-muted ve-small">Pick the same ability twice for +2. Scores cannot be raised above ${CharSheetConsts.ABILITY_SCORE_MAX}.</div>
			</div>`;
		}

		return veT`<div class="ve-flex-col">
			<div>${selMode}</div>
			<div class="ve-mt-1">${body}</div>
		</div>`;
	}

	// endregion
}
