import {StatGenUiCompAsi} from "./statgen-ui-comp-asi.js";
import {StatGenUiRenderLevelOneBackground} from "./statgen-ui-comp-levelone-background.js";
import {StatGenUiRenderLevelOneRace} from "./statgen-ui-comp-levelone-race.js";
import {StatGenUiRenderableCollectionPbRules} from "./statgen-ui-comp-pbrules.js";
import {MAX_CUSTOM_FEATS, MODE_NONE} from "./statgen-ui-consts.js";

export class StatGenUi extends BaseComponent {
	static _STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];
	static _PROP_PREFIX_COMMON = "common_";
	static _PROP_PREFIX_ROLLED = "rolled_";
	static _PROP_PREFIX_ARRAY = "array_";
	static _PROP_PREFIX_MANUAL = "manual_";
	static _MODES = [
		"rolled",
		"array",
		"pointbuy",
		"manual",
	];
	static _MODES_FVTT = [
		MODE_NONE,
		...this._MODES,
	];

	static _PROPS_CUSTOM = [
		"rolled_formula",
		"rolled_rollCount",

		"pb_rules",
		"pb_budget",
		"pb_isCustom",
	];

	/**
	 * @param opts
	 * @param opts.races
	 * @param opts.backgrounds
	 * @param opts.feats
	 * @param [opts.tabMetasAdditional]
	 * @param [opts.isCharacterMode] Disables some functionality (e.g. changing number of ability scores)
	 * @param [opts.isScoresOnly] Compact editor for a host which supplies its own character bonuses.
	 * @param [opts.isFvttMode]
	 * @param [opts.modalFilterRaces]
	 * @param [opts.modalFilterBackgrounds]
	 * @param [opts.modalFilterFeats]
	 * @param [opts.existingScores]
	 */
	constructor (opts) {
		super();
		opts = opts || {};

		this._isScoresOnly = !!opts.isScoresOnly;
		const tabs = this._isScoresOnly ? TabUiUtil : TabUiUtilSide;
		tabs.decorate(this, {isInitMeta: true});

		this._races = opts.races;
		this._backgrounds = opts.backgrounds;
		this._feats = opts.feats;
		this._tabMetasAdditional = opts.tabMetasAdditional;
		this._isCharacterMode = opts.isCharacterMode;
		this._isFvttMode = opts.isFvttMode;

		this._MODES = this._isFvttMode ? StatGenUi._MODES_FVTT : StatGenUi._MODES;
		if (this._isFvttMode) {
			let cnt = 0;
			this._IX_TAB_NONE = cnt++;
			this._IX_TAB_ROLLED = cnt++;
			this._IX_TAB_ARRAY = cnt++;
			this._IX_TAB_PB = cnt++;
			this._IX_TAB_MANUAL = cnt;
		} else {
			this._IX_TAB_NONE = -1;
			let cnt = 0;
			this._IX_TAB_ROLLED = cnt++;
			this._IX_TAB_ARRAY = cnt++;
			this._IX_TAB_PB = cnt++;
			this._IX_TAB_MANUAL = cnt;
		}

		if (!this._isScoresOnly) {
			this._modalFilterRaces = opts.modalFilterRaces || new ModalFilterRaces({namespace: "statgen.races", isRadio: true, allData: this._races});
			this._modalFilterBackgrounds = opts.modalFilterBackgrounds || new ModalFilterBackgrounds({namespace: "statgen.backgrounds", isRadio: true, allData: this._backgrounds});
			this._modalFilterFeats = opts.modalFilterFeats || new ModalFilterFeats({namespace: "statgen.feats", isRadio: true, allData: this._feats});
		}

		this._isLevelUp = !!opts.existingScores;
		this._existingScores = opts.existingScores;

		// region Rolled
		this._rollIptFormula = null;
		// endregion

		// region Point buy
		this._compAsi = new StatGenUiCompAsi({parent: this});
		// endregion

		this._isSettingStateFromOverwrite = false;

		this._addHookBase("pb_isCustom", () => {
			// A non-custom budget is read-only, so restore it along with the costs.
			if (!this._state.pb_isCustom) this._proxyAssignSimple("state", this._getDefaultStatePointBuyCosts());
		});
	}

	get MODES () { return this._MODES; }

	get ixActiveTab () { return this._getIxActiveTab(); }
	set ixActiveTab (ix) { this._setIxActiveTab({ixActiveTab: ix}); }

	// region Expose for external use
	addHookCustom (hook) { this.constructor._PROPS_CUSTOM.forEach(prop => this._addHookBase(prop, hook)); }

	addHookAbilityScores (hook) { Parser.ABIL_ABVS.forEach(ab => this._addHookBase(`common_export_${ab}`, hook)); }
	addHookPulseAsi (hook) { this._addHookBase("common_pulseAsi", hook); }
	getFormDataAsi () { return this._compAsi.getFormData(); }

	getMode (ix, namespace) {
		const {propMode} = this.getPropsAsi(ix, namespace);
		return this._state[propMode];
	}

	setIxFeat (ix, namespace, ixFeat) {
		const {propMode, propIxFeat} = this.getPropsAsi(ix, namespace);

		if (ixFeat == null && (this._state[propMode] === "asi" || this._state[propMode] == null)) {
			this._state[propIxFeat] = null;
			return;
		}

		this._state[propMode] = "feat";
		this._state[propIxFeat] = ixFeat;
	}

	setIxFeatSet (namespace, ixSet) {
		const {propIxSel} = this.getPropsAdditionalFeats_(namespace);
		this._state[propIxSel] = ixSet;
	}

	setIxFeatSetIxFeats (namespace, featsAdditionType, metaFeats) {
		const nxtState = {};
		metaFeats.forEach(({ix, ixFeat}) => {
			const {propIxFeat} = this.getPropsAdditionalFeatsFeatSet_(namespace, featsAdditionType, ix);
			nxtState[propIxFeat] = ixFeat;
		});
		this._proxyAssignSimple("state", nxtState);
	}

	set common_cntAsi (val) { this._state.common_cntAsi = val; }

	addHookIxRace (hook) { this._addHookBase("common_ixRace", hook); }
	get ixRace () { return this._state.common_ixRace; }
	set ixRace (ixRace) { this._state.common_ixRace = ixRace; }

	addHookIxBackground (hook) { this._addHookBase("common_ixBackground", hook); }
	get ixBackground () { return this._state.common_ixBackground; }
	set ixBackground (ixBackground) { this._state.common_ixBackground = ixBackground; }

	addCustomFeat () { this._state.common_cntFeatsCustom = Math.min(MAX_CUSTOM_FEATS, (this._state.common_cntFeatsCustom || 0) + 1); }
	setCntCustomFeats (val) { this._state.common_cntFeatsCustom = Math.min(MAX_CUSTOM_FEATS, val || 0); }
	// endregion

	// region Expose for ASI component
	get isCharacterMode () { return this._isCharacterMode; }
	get state () { return this._state; }
	get modalFilterFeats () { return this._modalFilterFeats; }
	get feats () { return this._feats; }
	addHookBase (prop, hook) { return this._addHookBase(prop, hook); }
	removeHookBase (prop, hook) { return this._removeHookBase(prop, hook); }
	proxyAssignSimple (hookProp, toObj, isOverwrite) { return this._proxyAssignSimple(hookProp, toObj, isOverwrite); }
	get race () { return this._races[this._state.common_ixRace]; }
	get background () { return this._backgrounds[this._state.common_ixBackground]; }
	get isLevelUp () { return this._isLevelUp; }
	isSettingStateFromOverwrite () { return this._isSettingStateFromOverwrite; }
	// endregion

	getTotals () {
		if (this._isLevelUp) {
			return {
				mode: "levelUp",
				totals: {
					levelUp: this._getTotals_levelUp(),
				},
			};
		}

		return {
			mode: this._MODES[this.ixActiveTab || 0],
			totals: Object.fromEntries(StatGenUi._MODES.map(mode => [mode, this._getTotals(mode)])),
		};
	}

	_getTotals (mode) {
		return Object.fromEntries(Parser.ABIL_ABVS.map(ab => [ab, this._getTotalScore(ab, mode)]));
	}

	_getTotals_levelUp () { return Parser.ABIL_ABVS.mergeMap(ab => ({[ab]: this._levelUp_getTotalScore(ab)})); }

	addHook (hookProp, prop, hook) { return this._addHook(hookProp, prop, hook); }
	addHookAll (hookProp, hook) {
		this._addHookAll(hookProp, hook);
		this._compAsi._addHookAll(hookProp, hook);
	}

	addHookActiveTag (hook) { this._addHookActiveTab(hook); }

	async pInit () {
		if (this._isScoresOnly) return;
		await this._modalFilterRaces.pPopulateHiddenWrapper();
		await this._modalFilterBackgrounds.pPopulateHiddenWrapper();
		await this._modalFilterFeats.pPopulateHiddenWrapper();
	}

	getPropsAsi (ix, namespace) {
		return {
			prefix: `common_asi_${namespace}_${ix}_`,
			propMode: `common_asi_${namespace}_${ix}_mode`,
			propIxAsiPointOne: `common_asi_${namespace}_${ix}_asiPointOne`,
			propIxAsiPointTwo: `common_asi_${namespace}_${ix}_asiPointTwo`,
			propIxFeat: `common_asi_${namespace}_${ix}_ixFeat`,
			propIxFeatAbility: `common_asi_${namespace}_${ix}_ixFeatAbility`,
			propFeatAbilityChooseFrom: `common_asi_${namespace}_${ix}_featAbilityChooseFrom`,

			// region Serialization/deserialization
			propSaveLoadFeatHash: `_common_asi_${namespace}_${ix}_hash`,
			// endregion
		};
	}

	getPropsAdditionalFeats_ (namespace) {
		return {
			propPrefix: `common_additionalFeats_${namespace}_`,
			propIxSel: `common_additionalFeats_${namespace}_ixSel`,
		};
	}

	getPropsAdditionalFeatsFeatSet_ (namespace, featsAdditionType, ix) {
		return {
			propIxFeat: `common_additionalFeats_${namespace}_${featsAdditionType}_${ix}_ixFeat`,
			propIxFeatAbility: `common_additionalFeats_${namespace}_${featsAdditionType}_${ix}_ixFeatAbility`,
			propFeatAbilityChooseFrom: `common_additionalFeats_${namespace}_${featsAdditionType}_${ix}_featAbilityChooseFrom`,
		};
	}

	async _roll_pGetRolledStats () {
		const wrpTree = Renderer.dice.lang.getTree3(this._state.rolled_formula);
		if (!wrpTree) {
			this._rollIptFormula.vee.addClass("form-control--error");
			return;
		}

		const rolls = [];
		for (let i = 0; i < this._state.rolled_rollCount; i++) {
			const meta = {};
			meta.total = wrpTree.tree.evl(meta);
			if (!Number.isFinite(meta.total) || (this._isScoresOnly && !Number.isInteger(meta.total))) {
				this._rollIptFormula.vee.addClass("form-control--error");
				return;
			}
			rolls.push(meta);
		}
		rolls.sort((a, b) => SortUtil.ascSort(b.total, a.total));

		return rolls.map(r => ({total: r.total, txt: (r.text || []).join("")}));
	}

	render (parent) {
		parent.vee.empty().vee.addClass("ve-statgen");

		const iptTabMetas = this._isLevelUp
			? [
				new TabUiUtil.TabMeta({name: "Existing", icon: this._isFvttMode ? `fas fa-fw fa-user` : `far fa-fw fa-user`, hasBorder: true}),
				...this._tabMetasAdditional || [],
			]
			: [
				this._isFvttMode ? new TabUiUtil.TabMeta({name: "Select...", icon: this._isFvttMode ? `fas fa-fw fa-square` : `far fa-fw fa-square`, hasBorder: true, isNoPadding: this._isFvttMode}) : null,
				new TabUiUtil.TabMeta({name: "Roll", icon: this._isFvttMode ? `fas fa-fw fa-dice` : `far fa-fw fa-dice`, hasBorder: true, isNoPadding: this._isFvttMode}),
				new TabUiUtil.TabMeta({name: "Standard Array", icon: this._isFvttMode ? `fas fa-fw fa-signal` : `far fa-fw fa-signal-bars`, hasBorder: true, isNoPadding: this._isFvttMode}),
				new TabUiUtil.TabMeta({name: "Point Buy", icon: this._isFvttMode ? `fas fa-fw fa-chart-bar` : `far fa-fw fa-chart-bar`, hasBorder: true, isNoPadding: this._isFvttMode}),
				new TabUiUtil.TabMeta({name: "Manual", icon: this._isFvttMode ? `fas fa-fw fa-screwdriver-wrench` : `far fa-fw fa-screwdriver-wrench`, hasBorder: true, isNoPadding: this._isFvttMode}),
				...this._tabMetasAdditional || [],
			].filter(Boolean);

		const tabMetas = this._renderTabs(iptTabMetas, {eleParent: this._isFvttMode ? null : parent});
		if (this._isFvttMode) {
			if (!this._isLevelUp) {
				const {propActive: propActiveTab, propProxy: propProxyTabs} = this._getTabProps();
				const selMode = ComponentUiUtil.getSelEnum(
					this,
					propActiveTab,
					{
						values: iptTabMetas.map((_, ix) => ix),
						fnDisplay: ix => iptTabMetas[ix].name,
						propProxy: propProxyTabs,
					},
				)
					.vee.addClass("ve-max-w-200p");
				veT`<div class="ve-flex-v-center ve-statgen-shared__wrp-header">
					<div class="ve-mr-2"><b>Mode</b></div>
					${selMode}
				</div>`
					.vee.appendTo(parent);
				veT`<hr class="ve-hr-2">`
					.vee.appendTo(parent);
			}

			tabMetas.forEach(it => it.wrpTab.vee.appendTo(parent));
		}

		const wrpAll = veT`<div class="ve-flex-col ve-w-100 ve-h-100"></div>`;
		this._render_all(wrpAll);

		const hkTab = () => {
			tabMetas[this.ixActiveTab || 0].wrpTab.vee.appends(wrpAll);
		};
		this._addHookActiveTab(hkTab);
		hkTab();

		this._addHookBase("common_cntAsi", () => this._state.common_pulseAsi = !this._state.common_pulseAsi);
		this._addHookBase("common_cntFeatsCustom", () => this._state.common_pulseAsi = !this._state.common_pulseAsi);
	}

	_setRolls (rolls) { this._state.rolled_rolls = rolls; }

	_assignScore (ab, ix, mode) {
		const prop = this.constructor._getBaseProp(ab, mode);
		const prev = Parser.ABIL_ABVS.map(it => this.constructor._getBaseProp(it, mode)).find(it => this._state[it] === ix);
		// On a character sheet all six abilities have scores, so swap the two assignments.
		this._proxyAssignSimple("state", {
			...(prev ? {[prev]: this._isScoresOnly ? this._state[prop] : null} : {}),
			[prop]: ~ix ? ix : null,
		});
	}

	_randomlyAssign (mode) {
		const abs = [...Parser.ABIL_ABVS].shuffle();
		const count = mode === "rolled" ? this._state.rolled_rolls.length : StatGenUi._STANDARD_ARRAY.length;
		this._proxyAssignSimple("state", Object.fromEntries(abs.map((ab, i) => [this.constructor._getBaseProp(ab, mode), i < count ? i : null])));
	}

	_render_getStgRolledHeader () {
		this._rollIptFormula = ComponentUiUtil.getIptStr(this, "rolled_formula")
			.vee.addClass("ve-text-center")
			.vee.addClass("ve-max-w-100p")
			.vee.onn("keydown", evt => {
				if (evt.key === "Enter") setTimeout(() => btnRoll.vee.trigger("click")); // Defer to allow `.change` to fire first
			})
			.vee.onn("change", () => this._rollIptFormula.vee.removeClass("form-control--error"));

		const iptRollCount = this._isCharacterMode ? null : ComponentUiUtil.getIptInt(this, "rolled_rollCount", 1, {min: 1, fallbackOnNaN: 1, html: `<input type="text" class="ve-form-control ve-input-xs form-control--minimal ve-text-center ve-max-w-100p">`})
			.vee.onn("keydown", evt => {
				if (evt.key === "Enter") setTimeout(() => btnRoll.vee.trigger("click")); // Defer to allow `.change` to fire first
			})
			.vee.onn("change", () => this._rollIptFormula.vee.removeClass("form-control--error"));

		const lockRoll = new VeLock();
		const btnRoll = veT`<button class="ve-btn ve-btn-primary ve-bold" title="Roll ability scores">Roll</button>`
			.vee.onn("click", async () => {
				try {
					await lockRoll.pLock();
					const rolls = await this._roll_pGetRolledStats();
					if (rolls) this._setRolls(rolls);
				} finally {
					lockRoll.unlock();
				}
			});

		const btnRandom = veT`<button class="ve-btn ve-btn-xs ve-btn-default ve-mt-2">Randomly Assign</button>`
			.vee.hide()
			.vee.onn("click", () => this._randomlyAssign("rolled"));

		const wrpRolled = veT`<div class="ve-flex-v-center ve-mr-auto ve-statgen-rolled__wrp-results ve-py-1"></div>`;
		const wrpTotal = veT`<div class="ve-muted ve-small ve-italic ve-text-right ve-pr-1 ve-help-subtle" title="The sum total of the above rolls."></div>`;
		const wrpRolledOuter = veT`<div class="ve-flex-col">
			<div class="ve-flex-v-center ve-mb-1"><div class="ve-mr-2">=</div>${wrpRolled}</div>
			${wrpTotal}
		</div>`;

		const hkRolled = () => {
			wrpRolledOuter.vee.toggle(this._state.rolled_rolls.length);
			btnRandom.vee.toggle(this._state.rolled_rolls.length);

			wrpRolled.vee.html(this._state.rolled_rolls.map((it, i) => {
				const cntPrevRolls = this._state.rolled_rolls.slice(0, i).filter(r => r.total === it.total).length;
				return `<div class="ve-px-3 ve-py-1 ve-help-subtle ve-flex-vh-center" title="${(it.txt || "").qq()}"><div class="ve-muted">[</div><div class="ve-flex-vh-center ve-statgen-rolled__disp-result">${it.total}${cntPrevRolls ? Parser.numberToSubscript(cntPrevRolls) : ""}</div><div class="ve-muted">]</div></div>`;
			}).join(""));
			wrpTotal.vee.txt(`Total: ${this._state.rolled_rolls.map(roll => roll.total).sum()}`);
		};
		this._addHookBase("rolled_rolls", hkRolled);
		hkRolled();

		return veT`<div class="ve-flex-col ve-mb-3 ve-mr-auto">
			<div class="ve-flex ve-mb-2">
				<div class="ve-flex-col ve-flex-h-center ve-mr-3">
					<label class="ve-flex-v-center"><div class="ve-mr-2 ve-no-shrink ve-w-100p">Formula:</div>${this._rollIptFormula}</label>

					${this._isCharacterMode ? null : veT`<label class="ve-flex-v-center ve-mt-2"><div class="ve-mr-2 ve-no-shrink ve-w-100p">Number of rolls:</div>${iptRollCount}</label>`}
				</div>
				${btnRoll}
			</div>

			${wrpRolledOuter}

			<div class="ve-flex-v-center">${btnRandom}</div>
		</div>`;
	}

	_render_getStgArrayHeader () {
		const btnRandom = veT`<button class="ve-btn ve-btn-xs ve-btn-default">Randomly Assign</button>`
			.vee.onn("click", () => this._randomlyAssign("array"));

		return veT`<div class="ve-flex-col ve-mb-3 ve-mr-auto">
			<div class="ve-mb-2">Assign these numbers to your abilities as desired:</div>
			<div class="ve-bold ve-mb-2">${StatGenUi._STANDARD_ARRAY.join(", ")}</div>
			<div class="ve-flex">${btnRandom}</div>
		</div>`;
	}

	_render_getStgManualHeader () {
		return veT`<div class="ve-flex-col ve-mb-3 ve-mr-auto">
			<div>Enter your desired ability scores in the &quot;Base&quot; column below.</div>
		</div>`;
	}

	_doReset () {
		if (this._isLevelUp) return; // Should never occur

		const nxtState = this._isScoresOnly ? {} : this._getDefaultStateCommonResettable();

		switch (this.ixActiveTab) {
			case this._IX_TAB_NONE: Object.assign(nxtState, this._getDefaultStateNoneResettable()); break;
			case this._IX_TAB_ROLLED: Object.assign(nxtState, this._getDefaultStateRolledResettable()); break;
			case this._IX_TAB_ARRAY: Object.assign(nxtState, this._getDefaultStateArrayResettable()); break;
			case this._IX_TAB_PB: Object.assign(nxtState, this._getDefaultStatePointBuyResettable()); break;
			case this._IX_TAB_MANUAL: Object.assign(nxtState, this._getDefaultStateManualResettable()); break;
		}

		this._proxyAssignSimple("state", nxtState);
	}

	doResetAll () {
		this._proxyAssignSimple("state", this._getDefaultState(), true);
	}

	_render_getStgPbHeader () {
		const iptBudget = ComponentUiUtil.getIptInt(
			this,
			"pb_budget",
			0,
			{
				html: `<input type="text" class="ve-form-control ve-statgen-pb__ipt-budget ve-text-center ve-statgen-shared__ipt">`,
				min: 0,
				fallbackOnNaN: 0,
			},
		);
		const hkIsCustom = () => {
			iptBudget.vee.attr("readonly", !this._state.pb_isCustom);
		};
		this._addHookBase("pb_isCustom", hkIsCustom);
		hkIsCustom();

		const iptRemaining = ComponentUiUtil.getIptInt(
			this,
			"pb_points",
			0,
			{
				html: `<input type="text" class="ve-form-control ve-statgen-pb__ipt-budget ve-text-center ve-statgen-shared__ipt">`,
				min: 0,
				fallbackOnNaN: 0,
			},
		).vee.attr("readonly", true);

		const hkPoints = () => {
			this._state.pb_points = this._pb_getPointsRemaining(this._state);
			iptRemaining.vee.toggleClass(`ve-statgen-pb__ipt-budget--error`, this._state.pb_points < 0);
		};
		this._addHookAll("state", hkPoints);
		hkPoints();

		const btnReset = veT`<button class="ve-btn ve-btn-default">Reset</button>`
			.vee.onn("click", () => this._doReset());

		const btnRandom = veT`<button class="ve-btn ve-btn-default">Random</button>`
			.vee.onn("click", () => {
				this._doReset();

				let canIncrease = Parser.ABIL_ABVS.map(it => `pb_${it}`);
				const cpyBaseState = canIncrease.mergeMap(it => ({[it]: this._state[it]}));
				const cntRemaining = this._pb_getPointsRemaining(cpyBaseState);
				if (cntRemaining <= 0) return;

				for (let step = 0; step < 10000; ++step) {
					if (!canIncrease.length) break;

					const prop = RollerUtil.rollOnArray(canIncrease);
					if (!this._state.pb_rules.some(rule => rule.entity.score === cpyBaseState[prop] + 1)) {
						canIncrease = canIncrease.filter(it => it !== prop);
						continue;
					}

					const draftCpyBaseState = MiscUtil.copy(cpyBaseState);
					draftCpyBaseState[prop]++;

					const cntRemaining = this._pb_getPointsRemaining(draftCpyBaseState);

					if (cntRemaining > 0) {
						Object.assign(cpyBaseState, draftCpyBaseState);
					} else if (cntRemaining === 0) {
						this._proxyAssignSimple("state", draftCpyBaseState);
						break;
					} else {
						canIncrease = canIncrease.filter(it => it !== prop);
					}
				}
			});

		return veT`<div class="ve-flex ve-mobile-sm__flex-col ve-mb-2">
			<div class="ve-flex-v-center">
				<div class="ve-statgen-pb__cell ve-mr-4 ve-mobile-sm__hidden"></div>

				<label class="ve-flex-col ve-mr-2">
					<div class="ve-mb-1 ve-text-center">Budget</div>
					${iptBudget}
				</label>

				<label class="ve-flex-col ve-mr-2">
					<div class="ve-mb-1 ve-text-center">Remain</div>
					${iptRemaining}
				</label>
			</div>

			<div class="ve-flex-v-center ve-mobile-sm__mt-2">
				<div class="ve-flex-col ve-mr-2">
					<div class="ve-mb-1 ve-text-center ve-mobile-sm__hidden">&nbsp;</div>
					${btnReset}
				</div>

				<div class="ve-flex-col">
					<div class="ve-mb-1 ve-text-center ve-mobile-sm__hidden">&nbsp;</div>
					${btnRandom}
				</div>
			</div>
		</div>`;
	}

	_render_getStgPbCustom () {
		const btnAddLower = veT`<button class="ve-btn ve-btn-default ve-btn-xs">Add Lower Score</button>`
			.vee.onn("click", () => {
				const prevSecondLowest = this._state.pb_rules[1];
				const prevLowest = this._state.pb_rules[0];
				const score = prevLowest.entity.score - 1;
				const deltaCostEstimate = prevSecondLowest ? prevLowest.entity.cost - prevSecondLowest.entity.cost : null;
				const deltaCost = deltaCostEstimate != null && deltaCostEstimate <= 0 ? deltaCostEstimate : 0;
				const cost = Math.max(prevLowest.entity.cost + deltaCost, 0);
				this._state.pb_rules = [this._getDefaultState_pb_rule(score, cost), ...this._state.pb_rules];
			});

		const btnAddHigher = veT`<button class="ve-btn ve-btn-default ve-btn-xs">Add Higher Score</button>`
			.vee.onn("click", () => {
				const prevSecondHighest = this._state.pb_rules.at(-2);
				const prevHighest = this._state.pb_rules.at(-1);
				const score = prevHighest.entity.score + 1;
				const deltaCostEstimate = prevSecondHighest ? prevHighest.entity.cost - prevSecondHighest.entity.cost : null;
				const deltaCost = deltaCostEstimate != null && deltaCostEstimate >= 0 ? deltaCostEstimate : 1;
				const cost = prevHighest.entity.cost + deltaCost;
				this._state.pb_rules = [...this._state.pb_rules, this._getDefaultState_pb_rule(score, cost)];
			});

		const btnResetRules = veT`<button class="ve-btn ve-btn-danger ve-btn-xs ve-mr-2">Reset</button>`
			.vee.onn("click", () => {
				this._proxyAssignSimple("state", this._getDefaultStatePointBuyCosts());
			});

		const menuCustom = ContextUtil.getMenu([
			new ContextUtil.Action(
				"Export as Code",
				async () => {
					await MiscUtil.pCopyTextToClipboard(JSON.stringify(this._getPointBuyRules()));
					JqueryUtil.showCopiedEffect(btnContext);
				},
			),
			new ContextUtil.Action(
				"Import from Code",
				async () => {
					const raw = await InputUiUtil.pGetUserString({title: "Enter Code", isCode: true});
					if (raw == null) return;
					const parsed = this._deserialize_pb_rules(raw);
					if (parsed == null) return;

					this._proxyAssignSimple("state", parsed);
					JqueryUtil.doToast("Imported!");
				},
			),
		]);

		const btnContext = veT`<button class="ve-btn ve-btn-default ve-btn-xs" title="Menu"><span class="glyphicon glyphicon-option-vertical"></span></button>`
			.vee.onn("click", evt => ContextUtil.pOpenMenu(evt, menuCustom));

		const stgCustomCostControls = veT`<div class="ve-flex-col ve-mb-auto ve-ml-2 ve-mobile-sm__ml-0 ve-mobile-sm__mt-3">
			<div class="ve-btn-group-vertical ve-flex-col ve-mb-2">${btnAddLower}${btnAddHigher}</div>
			<div class="ve-flex-v-center">
				${btnResetRules}
				${btnContext}
			</div>
		</div>`;

		const stgCostRows = veT`<div class="ve-flex-col"></div>`;

		const renderableCollectionRules = new StatGenUiRenderableCollectionPbRules(
			this,
			stgCostRows,
		);
		const hkRules = () => {
			renderableCollectionRules.render();

			// region Clamp values between new min/max scores
			const {min: minScore, max: maxScore} = this._pb_getMinMaxScores();
			Parser.ABIL_ABVS.forEach(it => {
				const prop = `pb_${it}`;
				this._state[prop] = Math.min(maxScore, Math.max(minScore, this._state[prop]));
			});
			// endregion
		};
		this._addHookBase("pb_rules", hkRules);
		hkRules();

		const hkCustomControls = () => stgCustomCostControls.vee.toggle(this._state.pb_isCustom);
		this._addHookBase("pb_isCustom", hkCustomControls);
		hkCustomControls();

		return veT`<div class="ve-flex-col">
			<h4>Ability Score Point Cost</h4>

			<div class="ve-flex-col">
				<div class="ve-flex ve-mobile-sm__flex-col">
					<div class="ve-flex-col ve-mr-3 ve-mobile-sm__mr-0">
						<div class="ve-flex-v-center ve-mb-1">
							<div class="ve-statgen-pb__col-cost ve-flex-vh-center ve-bold">Score</div>
							<div class="ve-statgen-pb__col-cost ve-flex-vh-center ve-bold">Modifier</div>
							<div class="ve-statgen-pb__col-cost ve-flex-vh-center ve-bold">Point Cost</div>
							<div class="ve-statgen-pb__col-cost-delete"></div>
						</div>

						${stgCostRows}
					</div>

					${stgCustomCostControls}
				</div>
			</div>

			<hr class="ve-hr-4 ve-mb-2">

			<label class="ve-flex-v-center">
				<div class="ve-mr-2">Custom Rules</div>
				${ComponentUiUtil.getCbBool(this, "pb_isCustom")}
			</label>
		</div>`;
	}

	_getPointBuyRules () {
		return [this._state.pb_budget, ...this._state.pb_rules.map(({entity}) => [entity.score, entity.cost])];
	}

	static isValidPointBuyRules (data) {
		if (!Array.isArray(data) || data.length < 2) return false;
		const [budget, ...rules] = data;
		return Number.isInteger(budget) && budget >= 0
			&& rules.every(it => Array.isArray(it) && it.length === 2 && it.every(Number.isInteger));
	}

	_getPointBuyState ([budget, ...rules]) {
		return {
			pb_budget: budget,
			pb_rules: rules.map(([score, cost]) => this._getDefaultState_pb_rule(score, cost)),
			pb_isCustom: true,
		};
	}

	static _DESERIALIZE_MSG_INVALID = "Code was not valid!";

	_deserialize_pb_rules (raw) {
		let json;
		try {
			json = JSON.parse(raw);
		} catch (e) {
			JqueryUtil.doToast({type: "danger", content: `Failed to decode JSON! ${e.message}`});
			return null;
		}

		if (!this.constructor.isValidPointBuyRules(json)) return void JqueryUtil.doToast({type: "danger", content: this.constructor._DESERIALIZE_MSG_INVALID});
		return this._getPointBuyState(json);
	}

	_render_all (wrpTab) {
		if (this._isLevelUp) return this._render_isLevelUp(wrpTab);
		this._render_isLevelOne(wrpTab);
	}

	_render_isLevelOne (wrpTab) {
		let stgNone;
		let stgMain;
		const elesRolled = [];
		const elesArray = [];
		const elesPb = [];
		const elesManual = [];

		// region Rolled header
		const stgRolledHeader = this._render_getStgRolledHeader();
		const hkStgRolled = () => stgRolledHeader.vee.toggle(this.ixActiveTab === this._IX_TAB_ROLLED);
		this._addHookActiveTab(hkStgRolled);
		hkStgRolled();
		// endregion

		// region Point Buy stages
		// Toggle a wrapper so the mobile flex layout cannot override the hidden state.
		const stgPbHeader = veT`<div>${this._render_getStgPbHeader()}</div>`;
		const rules = this._render_getStgPbCustom();
		const stgPbCustom = this._isScoresOnly
			? veT`<details class="ve-statgen-pb__rules ve-mt-2"><summary>Point costs and custom rules</summary>${rules}</details>`
			: rules;
		const vrPbCustom = veT`<div class="ve-vr-5 ve-mobile-lg__hidden"></div>`;
		const hrPbCustom = veT`<hr class="ve-hr-5 ve-mobile-lg__visible">`;
		const hkStgPb = () => {
			stgPbHeader.vee.toggle(this.ixActiveTab === this._IX_TAB_PB);
			stgPbCustom.vee.toggle(this.ixActiveTab === this._IX_TAB_PB);
			vrPbCustom.vee.toggle(!this._isScoresOnly && this.ixActiveTab === this._IX_TAB_PB);
			hrPbCustom.vee.toggle(!this._isScoresOnly && this.ixActiveTab === this._IX_TAB_PB);
		};
		this._addHookActiveTab(hkStgPb);
		hkStgPb();
		// endregion

		// region Array header
		const stgArrayHeader = this._render_getStgArrayHeader();
		const hkStgArray = () => stgArrayHeader.vee.toggle(this.ixActiveTab === this._IX_TAB_ARRAY);
		this._addHookActiveTab(hkStgArray);
		hkStgArray();
		// endregion

		// region Manual header
		const stgManualHeader = this._render_getStgManualHeader();
		const hkStgManual = () => stgManualHeader.vee.toggle(this.ixActiveTab === this._IX_TAB_MANUAL);
		this._addHookActiveTab(hkStgManual);
		hkStgManual();
		// endregion

		// region Other elements
		const hkElesMode = () => {
			stgNone.vee.toggle(this.ixActiveTab === this._IX_TAB_NONE);
			stgMain.vee.toggle(this.ixActiveTab !== this._IX_TAB_NONE);

			const toggleInputs = (inputs, ixTab) => inputs.forEach((ele, i) => {
				const isActive = this.ixActiveTab === ixTab;
				ele.vee.toggle(isActive);
				if (isActive) ele.setAttribute("aria-label", `Base ${Parser.attAbvToFull(Parser.ABIL_ABVS[i])}`);
				else ele.removeAttribute("aria-label");
			});
			toggleInputs(elesRolled, this._IX_TAB_ROLLED);
			toggleInputs(elesArray, this._IX_TAB_ARRAY);
			toggleInputs(elesPb, this._IX_TAB_PB);
			toggleInputs(elesManual, this._IX_TAB_MANUAL);
		};
		this._addHookActiveTab(hkElesMode);
		// endregion

		const btnResetRolledOrArrayOrManual = veT`<button class="ve-btn ve-btn-default ve-btn-xxs ve-relative ve-statgen-shared__btn-reset" title="Reset" aria-label="Reset ability scores"><span aria-hidden="true" class="glyphicon glyphicon-refresh"></span></button>`
			.vee.onn("click", () => this._doReset());
		const hkRolledOrArray = () => btnResetRolledOrArrayOrManual.vee.toggle(this.ixActiveTab === this._IX_TAB_ROLLED || this.ixActiveTab === this._IX_TAB_ARRAY || this.ixActiveTab === this._IX_TAB_MANUAL);
		this._addHookActiveTab(hkRolledOrArray);
		hkRolledOrArray();

		const wrpsBase = Parser.ABIL_ABVS.map(ab => {
			// region Rolled
			const propAbilSelectedRollIx = this.constructor._getBaseProp(ab, "rolled");

			const selRolled = veT`<select class="ve-form-control ve-input-xs form-control--minimal ve-statgen-shared__ipt ve-statgen-shared__ipt--sel"></select>`
				.vee.onn("change", () => this._assignScore(ab, Number(selRolled.vee.val()), "rolled"));
			const optEmpty = veE({tag: "option", value: -1, txt: "\u2014"}).vee.appendTo(selRolled);
			optEmpty.disabled = this._isScoresOnly;

			const optionsRolled = [];
			const hkRolls = () => {
				optionsRolled.splice(0).forEach(opt => opt.remove());

				this._state.rolled_rolls.forEach((it, i) => {
					const cntPrevRolls = this._state.rolled_rolls.slice(0, i).filter(r => r.total === it.total).length;
					const opt = veE({tag: "option", value: i, txt: `${it.total}${cntPrevRolls ? Parser.numberToSubscript(cntPrevRolls) : ""}`}).vee.appendTo(selRolled);
					optionsRolled.push(opt);
				});

				let nxtSelIx = this._state[propAbilSelectedRollIx];
				if (nxtSelIx >= this._state.rolled_rolls.length) nxtSelIx = null;
				selRolled.vee.val(`${nxtSelIx == null ? -1 : nxtSelIx}`);
				if ((nxtSelIx) !== this._state[propAbilSelectedRollIx]) this._state[propAbilSelectedRollIx] = nxtSelIx;
			};
			this._addHookBase("rolled_rolls", hkRolls);
			hkRolls();

			const hookIxRolled = () => {
				const ix = this._state[propAbilSelectedRollIx] == null ? -1 : this._state[propAbilSelectedRollIx];
				selRolled.vee.val(`${ix}`);
			};
			this._addHookBase(propAbilSelectedRollIx, hookIxRolled);
			hookIxRolled();

			elesRolled.push(selRolled);
			// endregion

			// region Array
			const propAbilSelectedScoreIx = this.constructor._getBaseProp(ab, "array");

			const selArray = veT`<select class="ve-form-control ve-input-xs form-control--minimal ve-statgen-shared__ipt ve-statgen-shared__ipt--sel"></select>`
				.vee.onn("change", () => this._assignScore(ab, Number(selArray.vee.val()), "array"));
			if (!this._isScoresOnly) veE({tag: "option", value: -1, txt: "\u2014"}).vee.appendTo(selArray);

			StatGenUi._STANDARD_ARRAY.forEach((it, i) => veE({tag: "option", value: i, txt: it}).vee.appendTo(selArray));

			const hookIxArray = () => {
				const ix = this._state[propAbilSelectedScoreIx] == null ? -1 : this._state[propAbilSelectedScoreIx];
				selArray.vee.val(`${ix}`);
			};
			this._addHookBase(propAbilSelectedScoreIx, hookIxArray);
			hookIxArray();

			elesArray.push(selArray);
			// endregion

			// region Point buy
			const propPb = this.constructor._getBaseProp(ab, "pointbuy");
			const iptPb = ComponentUiUtil.getIptInt(
				this,
				propPb,
				0,
				{
					fallbackOnNaN: 0,
					min: 0,
					html: `<input class="ve-form-control form-control--minimal ve-statgen-shared__ipt ve-text-right" type="number">`,
				},
			);

			const hkPb = () => {
				const {min: minScore, max: maxScore} = this._pb_getMinMaxScores();
				this._state[propPb] = Math.min(maxScore, Math.max(minScore, this._state[propPb]));
			};
			this._addHookBase(propPb, hkPb);
			hkPb();

			elesPb.push(iptPb);
			// endregion

			// region Manual
			const propAbilValue = this.constructor._getBaseProp(ab, "manual");
			const iptManual = ComponentUiUtil.getIptInt(
				this,
				propAbilValue,
				0,
				{
					...(this._isScoresOnly ? {min: 1, max: 30} : {}),
					fallbackOnNaN: 0,
					html: `<input class="ve-form-control form-control--minimal ve-statgen-shared__ipt ve-text-right" type="number">`,
				},
			);

			elesManual.push(iptManual);
			// endregion

			return veT`<div class="ve-my-1 ve-statgen-pb__cell" data-ability="${ab}">
				${selRolled}
				${selArray}
				${iptPb}
				${iptManual}
			</div>`;
		});

		const wrpsUser = this._render_getWrpsUser();

		const metasTotalAndMod = this._render_getMetasTotalAndMod();
		const {columns, selectors, footer} = this._render_getLevelOneExtras();

		stgNone = veT`<div class="ve-flex-col ve-w-100 ve-h-100">
			<div class="ve-flex-v-center"><i>Please select a mode.</i></div>
		</div>`;

		stgMain = veT`<div class="ve-flex-col ve-w-100 ve-h-100">
			${stgRolledHeader}
			${stgArrayHeader}
			${stgManualHeader}

			<div class="${this._isScoresOnly ? "ve-flex-col" : "ve-flex ve-mobile-lg__flex-col ve-px-3"} ve-w-100">
				<div class="ve-flex-col">
					${stgPbHeader}

					<div class="ve-flex ve-statgen-shared__scores">
						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-statgen-pb__header"></div>
							<div class="ve-my-1 ve-statgen-pb__header ve-flex-h-right">${btnResetRolledOrArrayOrManual}</div>

							${Parser.ABIL_ABVS.map(it => `<div class="ve-my-1 ve-bold ve-statgen-pb__cell ve-flex-v-center ve-flex-h-right" title="${Parser.attAbvToFull(it)}">${this._getAbilityLabel(it)}</div>`)}
						</div>

						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-statgen-pb__header"></div>
							<div class="ve-my-1 ve-bold ve-statgen-pb__header ve-flex-vh-center">Base</div>
							${wrpsBase}
						</div>

						${columns}

						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-statgen-pb__header"></div>
							<div class="ve-my-1 ve-statgen-pb__header ve-flex-vh-center ve-help ve-muted" title="Input any additional/custom bonuses here">User</div>
							${wrpsUser}
						</div>

						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-statgen-pb__header"></div>
							<div class="ve-my-1 ve-statgen-pb__header ve-flex-vh-center">Total</div>
							${metasTotalAndMod.map(it => it.wrpIptTotal)}
						</div>

						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-statgen-pb__header"></div>
							<div class="ve-my-1 ve-statgen-pb__header ve-flex-vh-center" title="Modifier">Mod.</div>
							${metasTotalAndMod.map(it => it.wrpIptMod)}
						</div>
					</div>

					${selectors}
				</div>

				${vrPbCustom}
				${hrPbCustom}

				${stgPbCustom}
			</div>

			${footer}
		</div>`;

		hkElesMode();

		wrpTab
			.vee.appends(stgMain)
			.vee.appends(stgNone);
	}

	_getAbilityLabel (ab) { return ab.toUpperCase(); }

	_render_getLevelOneExtras () {
		if (this._isScoresOnly) return {};
		const {
			wrpOuter: wrpRaceOuter,
			stgSel: stgRaceSel,
			dispPreview: dispPreviewRace,
			hrPreview: hrPreviewRaceTashas,
			dispTashas,
		} = this._renderLevelOneRace.render();

		const {
			wrpOuter: wrpBackgroundOuter,
			stgSel: stgBackgroundSel,
			dispPreview: dispPreviewBackground,
			hrPreview: hrPreviewBackground,
		} = this._renderLevelOneBackground.render();

		const wrpAsi = this._render_getWrpAsi();

		return {
			columns: [wrpRaceOuter, wrpBackgroundOuter],
			selectors: [stgRaceSel, stgBackgroundSel],
			footer: [veT`<hr class="ve-hr-3">`, dispPreviewRace, hrPreviewRaceTashas, dispTashas, dispPreviewBackground, hrPreviewBackground, wrpAsi],
		};
	}

	_renderLevelOneRace = new StatGenUiRenderLevelOneRace({parent: this});

	_renderLevelOneBackground = new StatGenUiRenderLevelOneBackground({parent: this});

	_render_isLevelUp (wrpTab) {
		const wrpsExisting = Parser.ABIL_ABVS.map(ab => {
			const iptExisting = veT`<input class="ve-form-control form-control--minimal ve-statgen-shared__ipt ve-text-right" type="number" readonly>`
				.vee.val(this._existingScores[ab]);

			return veT`<label class="ve-my-1 ve-statgen-pb__cell">
				${iptExisting}
			</label>`;
		});

		const wrpsUser = this._render_getWrpsUser();

		const metasTotalAndMod = this._render_getMetasTotalAndMod();

		const wrpAsi = this._render_getWrpAsi();

		veT(wrpTab)`
			<div class="ve-flex ve-mobile-lg__flex-col ve-w-100 ve-px-3">
				<div class="ve-flex-col">
					<div class="ve-flex">
						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-statgen-pb__header"></div>

							${Parser.ABIL_ABVS.map(it => `<div class="ve-my-1 ve-bold ve-statgen-pb__cell ve-flex-v-center ve-flex-h-right" title="${Parser.attAbvToFull(it)}">${it.toUpperCase()}</div>`)}
						</div>

						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-bold ve-statgen-pb__header ve-flex-vh-center" title="Current">Curr.</div>
							${wrpsExisting}
						</div>

						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-statgen-pb__header ve-flex-vh-center ve-help ve-muted" title="Input any additional/custom bonuses here">User</div>
							${wrpsUser}
						</div>

						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-statgen-pb__header ve-flex-vh-center">Total</div>
							${metasTotalAndMod.map(it => it.wrpIptTotal)}
						</div>

						<div class="ve-flex-col ve-mr-3">
							<div class="ve-my-1 ve-statgen-pb__header ve-flex-vh-center" title="Modifier">Mod.</div>
							${metasTotalAndMod.map(it => it.wrpIptMod)}
						</div>
					</div>
				</div>
			</div>

			<hr class="ve-hr-3">

			${wrpAsi}
		`;
	}

	_render_getWrpsUser () {
		return Parser.ABIL_ABVS.map(ab => {
			const propUserBonus = this.constructor._getUserBonusProp(ab);
			const ipt = ComponentUiUtil.getIptInt(
				this,
				propUserBonus,
				0,
				{
					fallbackOnNaN: 0,
					html: `<input class="ve-form-control form-control--minimal ve-statgen-shared__ipt ve-text-right" type="number">`,
				},
			);
			ipt.vee.attr("aria-label", `Extra ${Parser.attAbvToFull(ab)} bonus`);
			return veT`<label class="ve-my-1 ve-statgen-pb__cell">${ipt}</label>`;
		});
	}

	_render_getMetasTotalAndMod () {
		return Parser.ABIL_ABVS.map(ab => {
			const iptTotal = veT`<input class="ve-form-control form-control--minimal ve-statgen-shared__ipt ve-text-center" type="text" readonly>`;
			const iptMod = veT`<input class="ve-form-control form-control--minimal ve-statgen-shared__ipt ve-text-center" type="text" readonly>`;

			const wrpIptTotal = veT`<label class="ve-my-1 ve-statgen-pb__cell">${iptTotal}</label>`;
			const wrpIptMod = veT`<label class="ve-my-1 ve-statgen-pb__cell">${iptMod}</label>`;

			iptTotal.vee.attr("aria-label", `Total ${Parser.attAbvToFull(ab)}`);
			iptMod.vee.attr("aria-label", `${Parser.attAbvToFull(ab)} modifier`);
			this._render_bindTotalAndMod({ab, iptTotal, iptMod});
			return {wrpIptTotal, wrpIptMod};
		});
	}

	_render_bindTotalAndMod ({ab, iptTotal, iptMod}) {
		const exportedStateProp = `common_export_${ab}`;

		const hk = () => {
			const totalScore = this._isLevelUp ? this._levelUp_getTotalScore(ab) : this._getTotalScore(ab, this._MODES[this.ixActiveTab]);

			const isOverLimit = totalScore > 20;
			iptTotal
				.vee.val(totalScore)
				.vee.toggleClass("form-control--error", isOverLimit)
				.vee.tooltip(isOverLimit ? `In general, you can't increase an ability score above 20.` : "");
			iptMod.vee.val(Parser.getAbilityModifier(totalScore));

			this._state[exportedStateProp] = totalScore;
		};
		this._addHookAll("state", hk);
		this._addHookActiveTab(hk);
		hk();
	}

	_render_getWrpAsi () {
		const wrpAsi = veT`<div class="ve-flex-col ve-w-100"></div>`;
		this._compAsi.render(wrpAsi);
		return wrpAsi;
	}

	static _getUserBonusProp (ab) { return `${StatGenUi._PROP_PREFIX_COMMON}${ab}_user`; }

	/** The pool methods store an index so equal rolls can be assigned independently. */
	static _getBaseProp (ab, mode) {
		switch (mode) {
			case "rolled": return `${StatGenUi._PROP_PREFIX_ROLLED}${ab}_abilSelectedRollIx`;
			case "array": return `${StatGenUi._PROP_PREFIX_ARRAY}${ab}_abilSelectedScoreIx`;
			case "pointbuy": return `pb_${ab}`;
			case "manual": return `${StatGenUi._PROP_PREFIX_MANUAL}${ab}_abilValue`;
			default: throw new Error(`Unknown ability score mode "${mode}"`);
		}
	}

	_pb_getRaceAbilityList () {
		const race = this.race;
		if (!race?.ability?.length) return null;

		return race.ability
			.map(fromRace => {
				if (this._state.common_isTashas) {
					const weights = [];

					if (fromRace.choose && fromRace.choose.weighted && fromRace.choose.weighted.weights) {
						weights.push(...fromRace.choose.weighted.weights);
					}

					Parser.ABIL_ABVS.forEach(it => {
						if (fromRace[it]) weights.push(fromRace[it]);
					});

					if (fromRace.choose && fromRace.choose.from) {
						const count = fromRace.choose.count || 1;
						const amount = fromRace.choose.amount || 1;
						for (let i = 0; i < count; ++i) weights.push(amount);
					}

					weights.sort((a, b) => SortUtil.ascSort(b, a));

					fromRace = {
						choose: {
							weighted: {
								from: [...Parser.ABIL_ABVS],
								weights,
							},
						},
					};
				}

				return fromRace;
			});
	}

	_pb_getBackgroundAbilityList () {
		const background = this.background;
		if (!background?.ability?.length) return null;
		return background.ability;
	}

	_pb_getRaceAbility () {
		return this._pb_getRaceAbilityList()?.[this._state.common_ixAbilityScoreSetRace || 0];
	}

	_pb_getBackgroundAbility () {
		return this._pb_getBackgroundAbilityList()?.[this._state.common_ixAbilityScoreSetBackground || 0];
	}

	_pb_getPointsRemaining (baseState) {
		const spent = Parser.ABIL_ABVS.map(it => {
			const prop = `pb_${it}`;
			const score = baseState[prop];
			const rule = this._state.pb_rules.find(it => it.entity.score === score);
			if (!rule) return 0;
			return rule.entity.cost;
		}).reduce((a, b) => a + b, 0);

		return this._state.pb_budget - spent;
	}

	_getBaseScore (ab, mode) {
		const value = this._state[this.constructor._getBaseProp(ab, mode)];
		if (mode === "rolled") return this._state.rolled_rolls[value]?.total;
		if (mode === "array") return StatGenUi._STANDARD_ARRAY[value];
		return value;
	}

	_getTotalScore (ab, mode) {
		if (mode === MODE_NONE) return 0;
		const propUserBonus = this.constructor._getUserBonusProp(ab);
		return (this._getBaseScore(ab, mode) ?? 0) + this._state[propUserBonus] + this._getTotalScore_getBonuses(ab);
	}

	_levelUp_getTotalScore (ab) {
		const propUserBonus = this.constructor._getUserBonusProp(ab);
		return (this._existingScores[ab] || 0) + this._state[propUserBonus] + this._getTotalScore_getBonuses(ab);
	}

	_getTotalScore_getBonuses (ab) {
		if (this._isScoresOnly) return 0;
		let total = 0;

		if (!this._isLevelUp) {
			const handleEntityAbility = ({fromEntity, propChoiceMetasFrom, propChoiceWeighted}) => {
				if (fromEntity) {
					if (fromEntity[ab]) total += fromEntity[ab];

					if (fromEntity.choose && fromEntity.choose.from) {
						total += this._state[propChoiceMetasFrom]
							.filter(it => it.ability === ab)
							.map(it => it.amount)
							.reduce((a, b) => a + b, 0);
					}

					if (fromEntity.choose && fromEntity.choose.weighted && fromEntity.choose.weighted.weights) {
						total += this._state[propChoiceWeighted]
							.filter(it => it.ability === ab)
							.map(it => it.amount)
							.reduce((a, b) => a + b, 0);
					}
				}
			};

			handleEntityAbility({
				fromEntity: this._pb_getRaceAbility(),
				propChoiceMetasFrom: "common_raceChoiceMetasFrom",
				propChoiceWeighted: "common_raceChoiceMetasWeighted",
			});

			handleEntityAbility({
				fromEntity: this._pb_getBackgroundAbility(),
				propChoiceMetasFrom: "common_backgroundChoiceMetasFrom",
				propChoiceWeighted: "common_backgroundChoiceMetasWeighted",
			});
		}

		const formDataAsi = this._compAsi.getFormData();
		if (formDataAsi) total += formDataAsi.data[ab] || 0;

		return total;
	}

	getSaveableState () {
		const out = super.getSaveableState();

		const handleEntity = ({propIxEntity, page, propData, propHash}) => {
			if (out.state[propIxEntity] == null || !~this._state[propIxEntity]) return;

			out.state[propHash] = UrlUtil.URL_TO_HASH_BUILDER[page](this[propData][out.state[propIxEntity]]);
			delete out.state[propIxEntity];
		};

		handleEntity({
			propIxEntity: "common_ixRace",
			page: UrlUtil.PG_RACES,
			propData: "_races",
			propHash: "_pb_raceHash",
		});

		handleEntity({
			propIxEntity: "common_ixBackground",
			page: UrlUtil.PG_BACKGROUNDS,
			propData: "_backgrounds",
			propHash: "_pb_backgroundHash",
		});

		for (let i = 0; i < (out.state.common_cntFeatsCustom || 0); ++i) {
			const {propIxFeat, propSaveLoadFeatHash} = this.getPropsAsi(i, "custom");

			if (out.state[propIxFeat] == null || !~this._state[propIxFeat]) continue;

			out.state[propSaveLoadFeatHash] = UrlUtil.URL_TO_HASH_BUILDER[UrlUtil.PG_FEATS](this._feats[out.state[propIxFeat]]);
			delete out.state[propIxFeat];
		}

		return out;
	}

	// region External use
	getSaveableStateCustom () {
		const base = this.getSaveableState();
		return {
			state: Object.fromEntries(
				this.constructor._PROPS_CUSTOM
					.map(k => [k, base.state[k]]),
			),
		};
	}
	// endregion

	setStateFrom (saved, isOverwrite = false) {
		saved = MiscUtil.copy(saved);

		MiscUtil.getOrSet(saved, "state", {});

		saved.state.common_isAllowTashasRules = true;

		const handleEntityHash = ({propHash, page, propData, propIxEntity}) => {
			if (!saved.state?.[propHash]) return;

			const ixEntity = this[propData].findIndex(ent => {
				const hash = UrlUtil.URL_TO_HASH_BUILDER[page](ent);
				return hash === saved.state[propHash];
			});
			if (~ixEntity) saved.state[propIxEntity] = ixEntity;
		};

		handleEntityHash({
			propHash: "_pb_raceHash",
			page: UrlUtil.PG_RACES,
			propData: "_races",
			propIxEntity: "common_ixRace",
		});

		handleEntityHash({
			propHash: "_pb_backgroundHash",
			page: UrlUtil.PG_BACKGROUNDS,
			propData: "_backgrounds",
			propIxEntity: "common_ixBackground",
		});

		for (let i = 0; i < (saved.state.common_cntFeatsCustom || 0); ++i) {
			const {propIxFeat, propSaveLoadFeatHash} = this.getPropsAsi(i, "custom");

			if (!saved.state?.[propSaveLoadFeatHash]) continue;

			const ixEntity = this._feats.findIndex(ent => {
				const hash = UrlUtil.URL_TO_HASH_BUILDER[UrlUtil.PG_FEATS](ent);
				return hash === saved.state[propSaveLoadFeatHash];
			});
			if (~ixEntity) saved.state[propIxFeat] = ixEntity;
		}

		const validKeys = new Set(Object.keys(this._getDefaultState()));
		const validKeyPrefixes = [
			StatGenUi._PROP_PREFIX_COMMON,
			StatGenUi._PROP_PREFIX_ROLLED,
			StatGenUi._PROP_PREFIX_ARRAY,
			StatGenUi._PROP_PREFIX_MANUAL,
		];

		Object.keys(saved.state).filter(k => !validKeys.has(k) && !validKeyPrefixes.some(it => k.startsWith(it))).forEach(k => delete saved.state[k]);

		// region Trim the ASI/feat state to the max count of ASIs/feats
		for (let i = saved.state.common_cntAsi || 0; i < 1000; ++i) {
			const {propMode, prefix} = this.getPropsAsi(i, "ability");
			if (saved.state[propMode]) Object.keys(saved.state).filter(k => k.startsWith(prefix)).forEach(k => delete saved.state[k]);
		}

		for (let i = saved.state.common_cntFeatsCustom || 0; i < 1000; ++i) {
			const {propMode, prefix} = this.getPropsAsi(i, "custom");
			if (saved.state[propMode]) Object.keys(saved.state).filter(k => k.startsWith(prefix)).forEach(k => delete saved.state[k]);
		}
		// endregion

		this._isSettingStateFromOverwrite = isOverwrite;
		try {
			super.setStateFrom(saved, isOverwrite);
		} finally {
			this._isSettingStateFromOverwrite = false;
		}
	}

	_pb_getMinMaxScores () {
		return {
			min: Math.min(...this._state.pb_rules.map(it => it.entity.score)),
			max: Math.max(...this._state.pb_rules.map(it => it.entity.score)),
		};
	}

	_getDefaultStateCommonResettable () {
		return {
			...Parser.ABIL_ABVS.mergeMap(ab => ({[this.constructor._getUserBonusProp(ab)]: 0})),

			common_raceChoiceMetasFrom: [],
			common_raceChoiceMetasWeighted: [],

			common_backgroundChoiceMetasFrom: [],
			common_backgroundChoiceMetasWeighted: [],
		};
	}

	_getDefaultStateNoneResettable () { return {}; }

	_getDefaultStateRolledResettable () {
		return {
			...Parser.ABIL_ABVS.mergeMap(ab => ({[this.constructor._getBaseProp(ab, "rolled")]: null})),
		};
	}

	_getDefaultStateArrayResettable () {
		return {
			...Parser.ABIL_ABVS.mergeMap(ab => ({[this.constructor._getBaseProp(ab, "array")]: null})),
		};
	}

	_getDefaultStatePointBuyResettable () {
		return {
			pb_str: 8,
			pb_dex: 8,
			pb_con: 8,
			pb_int: 8,
			pb_wis: 8,
			pb_cha: 8,
		};
	}

	_getDefaultStatePointBuyCosts () {
		return {
			pb_budget: 27,
			pb_rules: [
				{score: 8, cost: 0},
				{score: 9, cost: 1},
				{score: 10, cost: 2},
				{score: 11, cost: 3},
				{score: 12, cost: 4},
				{score: 13, cost: 5},
				{score: 14, cost: 7},
				{score: 15, cost: 9},
			].map(({score, cost}) => this._getDefaultState_pb_rule(score, cost)),
		};
	}

	_getDefaultState_pb_rule (score, cost) {
		return {
			id: CryptUtil.uid(),
			entity: {
				score,
				cost,
			},
		};
	}

	_getDefaultStateManualResettable () {
		return {
			...Parser.ABIL_ABVS.mergeMap(ab => ({[this.constructor._getBaseProp(ab, "manual")]: null})),
		};
	}

	_getDefaultState () {
		return {
			// region Common
			common_isPreviewRace: false,
			common_isAllowTashasRules: true,
			common_isTashas: false,
			common_isShowTashasRules: false,
			common_ixRace: null,
			common_ixAbilityScoreSetRace: 0,

			common_isPreviewBackground: false,
			common_ixBackground: null,
			common_ixAbilityScoreSetBackground: 0,

			common_pulseAsi: false, // Used as a general pulse for all changes in form data
			common_cntAsi: 0,
			common_cntFeatsCustom: 0,

			// region Used to allow external components to hook onto score changes
			common_export_str: null,
			common_export_dex: null,
			common_export_con: null,
			common_export_int: null,
			common_export_wis: null,
			common_export_cha: null,
			// endregion

			...this._getDefaultStateCommonResettable(),
			// endregion

			// region Rolled stats
			rolled_formula: "4d6dl1",
			rolled_rollCount: 6,
			rolled_rolls: [],
			...this._getDefaultStateRolledResettable(),
			// endregion

			// region Standard array
			...this._getDefaultStateArrayResettable(),
			// endregion

			// region Point buy
			...this._getDefaultStatePointBuyResettable(),
			...this._getDefaultStatePointBuyCosts(),

			pb_points: 27,

			pb_isCustom: false,
			// endregion

			// region Manual
			...this._getDefaultStateManualResettable(),
			// endregion
		};
	}
}
