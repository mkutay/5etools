import {StatGenUi} from "../statgen/statgen-ui.js";
import {CharSheetConsts} from "./charsheet-consts.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";

/** The generator owns score entry. The sheet owns character choices, caps, equipment, and final totals. */
export class CharSheetStatGen extends StatGenUi {
	constructor ({parent}) {
		super({isCharacterMode: true, isScoresOnly: true});
		this._parent = parent;
		this.loadCharacter();

		const hk = () => {
			if (!this._isLoading) this._parent.setAbilityScores(this._getCharacterScores());
		};
		this._addHookAllBase(prop => {
			if (prop !== "pb_points") hk();
		});
		this._addHookActiveTab(hk);
	}

	_getDefaultStateManualResettable () {
		return Object.fromEntries(Parser.ABIL_ABVS.map(ab => [this.constructor._getBaseProp(ab, "manual"), CharSheetConsts.ABILITY_SCORE_DEFAULT]));
	}

	_getDefaultStateArrayResettable () {
		return Object.fromEntries(Parser.ABIL_ABVS.map((ab, i) => [this.constructor._getBaseProp(ab, "array"), i]));
	}

	_getDefaultStateRolledResettable () {
		return Object.fromEntries(Parser.ABIL_ABVS.map((ab, i) => [this.constructor._getBaseProp(ab, "rolled"), i]));
	}

	async _roll_pGetRolledStats () {
		const rolls = await super._roll_pGetRolledStats();
		if (!rolls || !this._state.rolled_rolls.length) return rolls;
		const isConfirmed = await InputUiUtil.pGetUserBoolean({
			title: "Reroll Ability Scores",
			htmlDescription: "Replace the current rolls and their assignments?",
			textYes: "Reroll",
			textNo: "Cancel",
		});
		return isConfirmed ? rolls : null;
	}

	_setRolls (rolls) {
		this._proxyAssignSimple("state", {rolled_rolls: rolls, ...this._getDefaultStateRolledResettable()});
	}

	/** Older sheets saved assigned scores by value. Each occurrence of a repeated roll has its own index. */
	static _getOrder (pool, scores) {
		const available = pool.map((_, i) => i);
		return Parser.ABIL_ABVS.map(ab => {
			const ix = available.findIndex(i => pool[i] === scores?.[ab]);
			return available.splice(~ix ? ix : 0, 1)[0] ?? null;
		});
	}

	loadCharacter () {
		const {abilityMethod, abilityBase, abilityBonusMisc, abilityRolls, abilityGenerator: saved} = this._parent._state;
		const getScores = mode => mode === abilityMethod ? abilityBase : saved[mode];
		const arrayOrder = this.constructor._getOrder(this.constructor._STANDARD_ARRAY, getScores("array"));
		const rollOrder = saved.rollOrder || this.constructor._getOrder(abilityRolls, getScores("rolled"));
		const state = this._getDefaultState();
		state.rolled_rolls = abilityRolls.map(total => ({total}));
		state.rolled_formula = saved.formula ?? state.rolled_formula;
		if (saved.rules) Object.assign(state, this._getPointBuyState(saved.rules));

		Parser.ABIL_ABVS.forEach((ab, i) => {
			for (const mode of ["manual", "pointbuy"]) {
				const prop = this.constructor._getBaseProp(ab, mode);
				state[prop] = getScores(mode)?.[ab] ?? state[prop];
			}
			state[this.constructor._getBaseProp(ab, "array")] = arrayOrder[i];
			state[this.constructor._getBaseProp(ab, "rolled")] = rollOrder[i];
			state[this.constructor._getUserBonusProp(ab)] = abilityBonusMisc[ab] ?? 0;
		});

		this._isLoading = true;
		try {
			this._proxyAssignSimple("state", state, true);
			this.ixActiveTab = this.MODES.includes(abilityMethod) ? this.MODES.indexOf(abilityMethod) : this._IX_TAB_MANUAL;
			this._rollIptFormula?.vee.removeClass("form-control--error");
		} finally {
			this._isLoading = false;
		}
	}

	_getCharacterScores () {
		const abilityMethod = this.MODES[this.ixActiveTab];
		const getScores = mode => Object.fromEntries(Parser.ABIL_ABVS.map(ab => [ab, this._getBaseScore(ab, mode) ?? CharSheetConsts.ABILITY_SCORE_DEFAULT]));
		const abilityBonusMisc = {};
		for (const ab of Parser.ABIL_ABVS) {
			const bonus = this._state[this.constructor._getUserBonusProp(ab)];
			if (bonus) abilityBonusMisc[ab] = bonus;
		}

		// Keep the active scores in the existing save fields and remember other tabs separately.
		const abilityGenerator = {formula: this._state.rolled_formula};
		for (const mode of ["manual", "array", "pointbuy"]) {
			if (mode !== abilityMethod) abilityGenerator[mode] = getScores(mode);
		}
		if (this._state.pb_isCustom) abilityGenerator.rules = this._getPointBuyRules();
		const abilityRolls = this._state.rolled_rolls.map(it => it.total);
		if (abilityRolls.length) abilityGenerator.rollOrder = Parser.ABIL_ABVS.map(ab => this._state[this.constructor._getBaseProp(ab, "rolled")]);
		return {abilityMethod, abilityBase: getScores(abilityMethod), abilityBonusMisc, abilityRolls, abilityGenerator};
	}

	_getAbilityLabel (ab) {
		return CharSheetUiUtil.getEntityLinkHtml({tag: "quickref", name: Parser.attAbvToFull(ab), ixChapter: 2, displayText: ab.toUpperCase()});
	}

	_render_getStgRolledHeader () {
		const header = super._render_getStgRolledHeader();
		const hint = veT`<div class="ve-small ve-muted ve-mt-1">Base scores default to ${CharSheetConsts.ABILITY_SCORE_DEFAULT} until you roll.</div>`.vee.appendTo(header);
		const hk = () => hint.vee.toggle(!this._state.rolled_rolls.length);
		this._addHookBase("rolled_rolls", hk);
		hk();
		return header;
	}

	_render_getLevelOneExtras () {
		const cells = Parser.ABIL_ABVS.map(ab => {
			const cell = veT`<div class="ve-my-1 ve-statgen-pb__cell ve-flex-vh-center ve-help-subtle"></div>`;
			const hk = () => {
				const {base, total, misc, breakdown} = this._parent._derived.abilities[ab];
				const bonus = total - base - misc;
				cell.vee.txt(bonus ? UiUtil.intToBonus(bonus) : "\u2014").vee.attr("title", CharSheetUiUtil.getTitle(breakdown));
			};
			this._parent._addHook("derived", "abilities", hk);
			hk();
			return cell;
		});
		return {
			columns: veT`<div class="ve-flex-col ve-mr-3">
				<div class="ve-my-1 ve-statgen-pb__header"></div>
				<div class="ve-my-1 ve-statgen-pb__header ve-flex-vh-center ve-help-subtle" title="Bonuses from character choices, equipment, and homebrew">Bonus</div>
				${cells}
			</div>`,
		};
	}

	_render_bindTotalAndMod ({ab, iptTotal, iptMod}) {
		const hk = () => {
			const {total, mod, breakdown} = this._parent._derived.abilities[ab];
			iptTotal.vee.val(total).vee.attr("title", CharSheetUiUtil.getTitle(breakdown));
			iptMod.vee.val(UiUtil.intToBonus(mod));
		};
		this._parent._addHook("derived", "abilities", hk);
		hk();
	}
}
