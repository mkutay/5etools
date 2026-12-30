import {CharSheetHomebrew} from "./charsheet-homebrew.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";
import {CharSheetUiModals} from "./charsheet-ui-modals.js";

/**
 * The "Spells" page; the spellcasting page of the printed character sheet.
 * Layout after the 5e character sheet by Daryl Buckle (https://github.com/DarylBuckle/dnd-character-sheets, MIT).
 */
export class CharSheetUiSpells {
	constructor ({parent}) {
		this._parent = parent;
	}

	get _state () { return this._parent._state; }
	get _derived () { return this._parent._derived; }

	_addHookDerived (prop, hk) { this._parent._addHook("derived", prop, hk); }

	render (wrp) {
		const wrpHeader = veT`<div class="ve-flex-col"></div>`;
		const wrpLevels = veT`<div class="ve-charsheet__spell-levels"></div>`;

		const hk = () => {
			this._render_header(wrpHeader);
			this._render_levels(wrpLevels);
		};
		this._addHookDerived("spellcasting", hk);
		this._addHookDerived("spells", hk);
		this._addHookDerived("totalLevel", hk);
		this._parent._addHookBase("spellSlotsSpent", hk);
		this._parent._addHookBase("pactSlotsSpent", hk);
		this._parent._addHookBase("arcanumSpent", hk);
		this._addHookDerived("castBlockReason", hk);
		this._addHookDerived("resources", hk);
		hk();

		veT`<div class="ve-charsheet__sheet">
			${wrpHeader}
			${this._parent.combat.renderStatus()}
			${wrpLevels}
		</div>`.vee.appendTo(wrp);
	}

	/* -------------------------------------------- */

	_getCasterFilterExpression (caster) {
		const list = caster.castingSubclass
			? `subclass=${caster.className}: ${caster.castingSubclass.name}`
			: `class=${caster.className}`;
		const levels = Array.from({length: caster.maxSpellLevel + 1}, (_, i) => i)
			.filter(level => level || caster.cantripsKnown);
		return `${list}|level=${levels.join(";")}`;
	}

	_render_header (wrp) {
		wrp.vee.empty();

		const {casters, otherAbilities} = this._derived.spellcasting;
		const spells = this._derived.spells;

		const cntUnassigned = casters.length > 1 ? spells.filter(it => !it.isGranted && it.classId == null).length : 0;

		const getStat = (label, value, title = "") => `<div class="ve-charsheet__spell-stat" ${title ? `title="${title.qq()}"` : ""}><div class="ve-charsheet__spell-stat-val">${value}</div><div class="ve-charsheet__attr-label">${label}</div></div>`;

		const rows = casters.map(caster => {
			// e.g. "Way of the Four Elements" monks cast set spells, and have no spell list of their own
			const hasSpellList = !!(caster.casterProgression || caster.cantripsKnown);
			const cls = {name: caster.className, source: caster.classSource};

			const btnAdd = !hasSpellList ? null : veT`<button class="ve-btn ve-btn-xs ve-btn-primary no-print" title="Add spells from the ${caster.className.qq()} spell list"><span aria-hidden="true" class="glyphicon glyphicon-plus"></span> Add ${caster.className.qq()} Spells</button>`
				.vee.onn("click", () => this._parent.pAddSpells({filterExpression: this._getCasterFilterExpression(caster), classId: caster.classId}));

			const getCount = (label, cnt, max, title) => getStat(
				label,
				`<span class="${cnt > max ? "ve-charsheet__spell-stat-over" : ""}">${cnt}/${max}</span>`,
				cnt > max ? `${title}. Over the limit for this level.` : title,
			);

			const counts = [
				caster.cantripsKnown != null ? getCount("Cantrips", caster.cntCantrips, caster.cantripsKnown, `${caster.className} cantrips on the sheet / cantrips known at this level`) : null,
				caster.spellsKnown != null ? getCount(caster.preparedCount != null ? "Spellbook" : "Spells Known", caster.cntLeveled, caster.spellsKnown, `${caster.className} spells on the sheet / spells known at this level`) : null,
				caster.preparedCount != null ? getCount("Prepared", caster.cntPrepared, caster.preparedCount, `Prepared ${caster.className} spells / spells you can prepare after a long rest`) : null,
				hasSpellList ? getStat("Max Level", caster.maxSpellLevel ? Parser.getOrdinalForm(caster.maxSpellLevel) : "\u2014", `The highest level of ${caster.className} spell you can learn`) : null,
			].filter(Boolean).join("");

			return veT`<div class="ve-charsheet__spell-header">
				<div class="ve-charsheet__spell-header-name">
					<div class="ve-charsheet__spell-stat-val">${CharSheetUiUtil.getClassNameHtml(cls, caster.castingSubclass)}</div>
					<div class="ve-charsheet__attr-label">Class</div>
				</div>
				<div class="ve-charsheet__spell-header-stats">
					${getStat("Ability", Parser.attAbvToFull(caster.ability))}
					${getStat("Spell Save DC", caster.saveDc)}
					${getStat("Attack Bonus", UiUtil.intToBonus(caster.attackBonus))}
					${counts}
				</div>
				${btnAdd ? veT`<div class="ve-flex-v-center">${btnAdd}</div>` : null}
			</div>`;
		});

		const htmlOther = otherAbilities.length
			? `<div class="ve-small ve-mb-1">${otherAbilities.map(it => `<b>${Parser.attAbvToFull(it.ability)}</b> spellcasting (${it.sourceLabel.qq()}): save DC ${it.saveDc}, attack ${UiUtil.intToBonus(it.attackBonus)}`).join("<br>")}</div>`
			: null;

		const btnAddAny = veT`<button class="ve-btn ve-btn-xs ve-btn-default no-print"><span aria-hidden="true" class="glyphicon glyphicon-plus"></span> ${casters.length ? "Add Any Spell" : "Add Spells"}</button>`
			.vee.onn("click", () => this._parent.pAddSpells());
		const btnAddCustom = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-plus", title: "Add a homebrew spell", text: "Custom Spell"})
			.vee.onn("click", () => this._pEditCustomSpell(null));

		wrp.vee.appends(veT`<div class="ve-flex-col">
			${rows}
			${htmlOther}
			${cntUnassigned ? `<div class="ve-charsheet__banner no-print">Choose a class for ${cntUnassigned === 1 ? "the unlinked spell" : `${cntUnassigned} unlinked spells`} to update class totals.</div>` : null}
			<div class="ve-charsheet__controls ve-mb-2 no-print">
				<div class="ve-btn-group">${btnAddAny}${btnAddCustom}</div>
				${casters.some(it => it.preparedCount != null) ? `<span class="ve-small ve-muted">Click a spell's circle to prepare it.</span>` : null}
				${!casters.length && !spells.length ? `<span class="ve-small ve-muted">Spells granted by character features appear here automatically.</span>` : null}
			</div>
		</div>`);
	}

	_render_levels (wrp) {
		wrp.vee.empty();

		const {maxSpellLevel, casters} = this._derived.spellcasting;
		const spells = this._derived.spells;
		const isAnyPreparer = casters.some(it => it.preparedCount != null);

		for (let level = 0; level <= 9; ++level) {
			const spellsAtLevel = spells.filter(it => it.level === level);
			if (level > Math.max(maxSpellLevel, 1) && !spellsAtLevel.length) continue;

			const ele = this._render_level({level, spellsAtLevel, isAnyPreparer, casters});
			if (!casters.length && !spellsAtLevel.length) ele.vee.addClass("ve-charsheet__print-only");
			wrp.vee.appends(ele);
		}
	}

	/** With several spellcasting classes, pick which class a spell was learned by. */
	_getSelSpellClass ({sp, casters}) {
		if (sp.isGranted || casters.length < 2) return null;

		const sel = veT`<select class="ve-form-control ve-input-xs ve-charsheet__sel-spell-class no-print" title="The class this spell was learned by"></select>`;
		sel.vee.appends(veT`<option value="">Choose class</option>`);
		casters.forEach(caster => sel.vee.appends(veT`<option value="${caster.classId.qq()}">${caster.name.qq()}</option>`));
		sel.value = sp.classId || "";
		if (!sp.classId) sel.classList.add("ve-charsheet__sel-spell-class--unset");
		sel.vee.onn("change", () => this._parent.setSpellClass(sp.id, sel.value));
		return sel;
	}

	getSpellName (sp) {
		const tags = [
			sp.isConcentration ? `<span class="ve-charsheet__spell-tag" title="Concentration">C</span>` : "",
			sp.isRitual ? `<span class="ve-charsheet__spell-tag" title="Ritual">R</span>` : "",
		].join("");

		return veT`<span class="ve-charsheet__spell-name">${sp.isCustom ? this._getCustomSpellName(sp) : CharSheetUiUtil.getEntityLinkHtml({tag: "spell", name: sp.name, source: sp.source})}${tags}</span>`;
	}

	_getCustomSpellName (sp) {
		const entry = CharSheetHomebrew.getPreviewEntry({
			name: sp.name,
			kind: sp.level ? "spell" : "cantrip",
			details: [sp.level ? `Level ${sp.level}` : null, sp.className, sp.isConcentration ? "Concentration" : null, sp.isRitual ? "Ritual" : null],
			text: sp.notes,
		});
		return CharSheetUiUtil.getHomebrewButton({name: sp.name, entry, fnEdit: () => this._pEditCustomSpell(sp.id), isShowTag: true});
	}

	async _pEditCustomSpell (id) {
		const spellState = id ? this._parent.getSpellState(id) : null;
		const edited = await CharSheetUiModals.pEditSpell({spellState});
		if (edited) this._parent.setCustomSpell(edited);
	}

	/** Use the same manual counters on the spellbook and the compact Character view. */
	getSlotTrackers (level, {isCompact = false} = {}) {
		const {slots, pact, mysticArcanum} = this._derived.spellcasting;
		const slotCount = slots[level - 1];
		const ordinal = Parser.getOrdinalForm(level);
		const trackers = [];
		const add = (label, bubbles, title = "") => trackers.push(veT`<div class="ve-flex-v-center ve-charsheet__spell-slots">
			<span class="ve-small ve-mr-1" title="${title}">${label}</span>${bubbles}
		</div>`);

		if (slotCount) {
			const spent = Math.min(slotCount, this._state.spellSlotsSpent?.[level] || 0);
			const bubbles = [...new Array(slotCount)].map((_, i) => CharSheetUiUtil.getBubble({
				isActive: i < spent,
				clazz: "ve-clickable",
				title: `Level ${level} slot ${i + 1} (click to ${i < spent ? "restore" : "spend"})`,
			})
				.vee.onn("click", () => this._parent.setSpellSlotsSpent(level, i < spent ? i : i + 1)));
			add(isCompact ? ordinal : `${slotCount} slot${slotCount === 1 ? "" : "s"}`, bubbles);
		}

		if (pact?.level === level) {
			const pactSpent = Math.min(pact.count, this._state.pactSlotsSpent || 0);
			const bubblesPact = [...new Array(pact.count)].map((_, i) => CharSheetUiUtil.getBubble({
				isActive: i < pactSpent,
				clazz: "ve-clickable ve-charsheet__bubble--pact",
				title: `Level ${level} Pact Magic slot ${i + 1} (click to ${i < pactSpent ? "restore" : "spend"}; restored on a short rest)`,
			})
				.vee.onn("click", () => this._state.pactSlotsSpent = i < pactSpent ? i : i + 1));
			add(`Pact ${isCompact ? ordinal : pact.count}`, bubblesPact);
		}

		if (mysticArcanum?.includes(level)) {
			const isSpent = !!this._state.arcanumSpent?.[level];
			const bubble = CharSheetUiUtil.getBubble({
				isActive: isSpent,
				clazz: "ve-clickable ve-charsheet__bubble--pact",
				title: `Level ${level} Mystic Arcanum (click to ${isSpent ? "restore" : "spend"}; restored on a long rest)`,
			})
				.vee.onn("click", () => this._parent.toggleArcanumSpent(level));
			add(isCompact ? `Arcanum ${ordinal}` : "Mystic Arcanum", bubble, `Cast one ${ordinal}-level spell once per long rest, without a slot`);
		}
		return trackers;
	}

	_render_level ({level, spellsAtLevel, isAnyPreparer, casters}) {
		const {pact} = this._derived.spellcasting;
		const trackers = level ? this.getSlotTrackers(level) : [];
		const rows = spellsAtLevel.map(sp => {
			const isPrepareable = level > 0 && isAnyPreparer && !sp.isAlwaysPrepared;
			const bubble = level === 0 || !isAnyPreparer
				? null
				: CharSheetUiUtil.getBubble({
					isActive: sp.isPrepared,
					clazz: isPrepareable ? "ve-clickable" : "ve-charsheet__bubble--locked",
					title: isPrepareable ? `Prepare ${sp.name}` : `${sp.name} is always prepared`,
				});
			if (bubble && !isPrepareable) bubble.disabled = true;
			if (bubble && isPrepareable) bubble.vee.onn("click", () => this._parent.toggleSpellPrepared(sp.id));

			const btnRemove = sp.isGranted
				? null
				: CharSheetUiUtil.getBtnRemove(`Remove ${sp.name}`)
					.vee.onn("click", () => this._parent.removeSpell(sp.id));

			const selClass = this._getSelSpellClass({sp, casters});

			return veT`<div class="ve-charsheet__spell-row">
				${bubble}
				${this.getSpellName(sp)}
				${sp.grantLabel ? `<span class="ve-muted ve-small ve-ml-1 ve-charsheet__spell-grant">${sp.grantLabel.qq()}</span>` : null}
				${selClass}
				<div class="ve-charsheet__spell-controls no-print">${this._parent.combat.getCastButton(sp)}${btnRemove}</div>
			</div>`;
		});

		return veT`<div class="ve-charsheet__box ve-charsheet__spell-level">
			<div class="ve-charsheet__spell-level-head">
				<div class="ve-charsheet__spell-level-num ${level === 0 ? "ve-charsheet__print-only" : ""}"><span class="no-print">Level </span>${level}</div>
				${level === 0
		? `<div class="ve-charsheet__spell-level-title">Cantrips</div>`
		: veT`<div class="ve-flex-col ve-w-100">
					${trackers}
					${!trackers.length && pact && level < pact.level ? `<div class="ve-small ve-muted" title="Pact Magic slots are always cast at their own level">Cast with Pact slots (${Parser.getOrdinalForm(pact.level)} level)</div>` : null}
					${!trackers.length && !(pact && level < pact.level) ? `<div class="ve-small ve-muted">No slots</div>` : null}
				</div>`}
			</div>
			<div class="ve-flex-col">
				${rows.length ? rows : `<div class="ve-muted ve-small ve-text-center">\u2014</div>`}
			</div>
		</div>`;
	}
}
