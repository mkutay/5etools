import {CharSheetUiUtil} from "./charsheet-ui-util.js";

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
		hk();

		veT`<div class="ve-charsheet__sheet">
			${wrpHeader}
			${wrpLevels}
		</div>`.vee.appendTo(wrp);
	}

	/* -------------------------------------------- */

	_getCasterFilterExpression (caster) {
		const maxLevel = Math.max(this._derived.spellcasting.maxSpellLevel, 0);
		return `class=${caster.className}|level=${[...new Array(maxLevel + 1)].map((_, i) => i).join(";")}`;
	}

	_render_header (wrp) {
		wrp.vee.empty();

		const {casters, otherAbilities} = this._derived.spellcasting;
		const spells = this._derived.spells;

		const cntCantrips = spells.filter(it => it.level === 0 && !it.isGranted).length;
		const cntLeveled = spells.filter(it => it.level > 0 && !it.isGranted).length;
		const cntPrepared = spells.filter(it => it.level > 0 && !it.isGranted && it.isPrepared).length;

		const getStat = (label, value, title = "") => `<div class="ve-charsheet__spell-stat" ${title ? `title="${title.qq()}"` : ""}><div class="ve-charsheet__spell-stat-val">${value}</div><div class="ve-charsheet__attr-label">${label}</div></div>`;

		const rows = casters.map(caster => {
			const btnAdd = veT`<button class="ve-btn ve-btn-xs ve-btn-primary no-print" title="Add spells from the ${caster.className.qq()} spell list"><span class="glyphicon glyphicon-plus"></span> Add ${caster.className.qq()} Spells</button>`
				.vee.onn("click", () => this._parent.pAddSpells({filterExpression: this._getCasterFilterExpression(caster)}));

			const counts = [
				caster.cantripsKnown != null ? getStat("Cantrips Known", `${cntCantrips}/${caster.cantripsKnown}`, "Cantrips on the sheet / cantrips known at this level") : null,
				caster.spellsKnown != null ? getStat("Spells Known", `${cntLeveled}/${caster.spellsKnown}`, "Spells on the sheet / spells known at this level") : null,
				caster.preparedCount != null ? getStat("Prepared", `${cntPrepared}/${caster.preparedCount}`, "Prepared spells / spells you can prepare after a long rest") : null,
			].filter(Boolean).join("");

			return veT`<div class="ve-charsheet__spell-header">
				<div class="ve-charsheet__spell-header-name">
					<div class="ve-charsheet__spell-stat-val">${caster.name.qq()}</div>
					<div class="ve-charsheet__attr-label">Spellcasting Class</div>
				</div>
				<div class="ve-charsheet__spell-header-stats">
					${getStat("Spellcasting Ability", Parser.attAbvToFull(caster.ability))}
					${getStat("Spell Save DC", caster.saveDc)}
					${getStat("Spell Attack Bonus", UiUtil.intToBonus(caster.attackBonus))}
					${counts}
				</div>
				<div class="ve-flex-v-center">${btnAdd}</div>
			</div>`;
		});

		const htmlOther = otherAbilities.length
			? `<div class="ve-small ve-mb-1">${otherAbilities.map(it => `<b>${Parser.attAbvToFull(it.ability)}</b> spellcasting (${it.sourceLabel.qq()}): save DC ${it.saveDc}, attack ${UiUtil.intToBonus(it.attackBonus)}`).join("<br>")}</div>`
			: null;

		const btnAddAny = veT`<button class="ve-btn ve-btn-xs ve-btn-default no-print"><span class="glyphicon glyphicon-plus"></span> Add Any Spell</button>`
			.vee.onn("click", () => this._parent.pAddSpells());

		wrp.vee.appends(veT`<div class="ve-flex-col">
			${rows}
			${!casters.length ? `<div class="ve-charsheet__banner ve-charsheet__banner--info no-print">This character has no spellcasting class. Spells granted by your race, feats, or class features appear here automatically, and you can add others by hand.</div>` : null}
			${htmlOther}
			<div class="ve-flex-v-center ve-mb-2 no-print">${btnAddAny}<span class="ve-small ve-muted ve-ml-2">Click a spell's circle to prepare it. Granted spells (e.g. domain spells) are always prepared.</span></div>
		</div>`);
	}

	_render_levels (wrp) {
		wrp.vee.empty();

		const {slots, pact, maxSpellLevel} = this._derived.spellcasting;
		const spells = this._derived.spells;
		const isAnyPreparer = this._derived.spellcasting.casters.some(it => it.preparedCount != null);

		for (let level = 0; level <= 9; ++level) {
			const spellsAtLevel = spells.filter(it => it.level === level);
			const slotCount = level ? slots[level - 1] : 0;
			const isPactLevel = pact && pact.level === level;
			if (level > Math.max(maxSpellLevel, 1) && !spellsAtLevel.length) continue;

			wrp.vee.appends(this._render_level({level, spellsAtLevel, slotCount, isPactLevel, pact, isAnyPreparer}));
		}
	}

	_render_level ({level, spellsAtLevel, slotCount, isPactLevel, pact, isAnyPreparer}) {
		const spent = Math.min(slotCount, this._state.spellSlotsSpent?.[level] || 0);

		const bubblesSlots = [...new Array(slotCount)].map((_, i) => CharSheetUiUtil.getBubble({
			isActive: i < spent,
			clazz: "ve-clickable",
			title: "Expended spell slot (click to toggle)",
		})
			.vee.onn("click", () => this._parent.setSpellSlotsSpent(level, i < spent ? i : i + 1)));

		let elePact = null;
		if (isPactLevel) {
			const pactSpent = Math.min(pact.count, this._state.pactSlotsSpent || 0);
			const bubblesPact = [...new Array(pact.count)].map((_, i) => CharSheetUiUtil.getBubble({
				isActive: i < pactSpent,
				clazz: "ve-clickable ve-charsheet__bubble--pact",
				title: "Expended Pact Magic slot (click to toggle; restored on a short rest)",
			})
				.vee.onn("click", () => this._state.pactSlotsSpent = i < pactSpent ? i : i + 1));
			elePact = veT`<div class="ve-flex-v-center ve-charsheet__spell-slots"><span class="ve-small ve-mr-1">Pact ${pact.count}</span>${bubblesPact}</div>`;
		}

		const rows = spellsAtLevel.map(sp => {
			const isPrepareable = level > 0 && isAnyPreparer && !sp.isGranted;
			const bubble = level === 0 || !isAnyPreparer
				? null
				: CharSheetUiUtil.getBubble({
					isActive: sp.isPrepared,
					clazz: isPrepareable ? "ve-clickable" : "ve-charsheet__bubble--locked",
					title: isPrepareable ? "Prepared (click to toggle)" : "Always prepared",
				});
			if (bubble && isPrepareable) bubble.vee.onn("click", () => this._parent.toggleSpellPrepared(sp.id));

			const btnRemove = sp.isGranted
				? null
				: veT`<button class="ve-btn ve-btn-xxs ve-btn-danger no-print ve-ml-auto" title="Remove"><span class="glyphicon glyphicon-trash"></span></button>`
					.vee.onn("click", () => this._parent.removeSpell(sp.id));

			const tags = [
				sp.isConcentration ? `<span class="ve-charsheet__spell-tag" title="Concentration">C</span>` : "",
				sp.isRitual ? `<span class="ve-charsheet__spell-tag" title="Ritual">R</span>` : "",
			].join("");

			return veT`<div class="ve-charsheet__spell-row">
				${bubble}
				<span class="ve-charsheet__spell-name">${CharSheetUiUtil.getEntityLinkHtml({tag: "spell", name: sp.name, source: sp.source})}${tags}</span>
				${sp.grantLabel ? `<span class="ve-muted ve-small ve-ml-1 ve-charsheet__spell-grant">${sp.grantLabel.qq()}</span>` : null}
				${btnRemove}
			</div>`;
		});

		return veT`<div class="ve-charsheet__box ve-charsheet__spell-level">
			<div class="ve-charsheet__spell-level-head">
				<div class="ve-charsheet__spell-level-num">${level}</div>
				${level === 0
		? `<div class="ve-charsheet__spell-level-title">Cantrips</div>`
		: veT`<div class="ve-flex-col ve-w-100">
					${slotCount ? veT`<div class="ve-flex-v-center ve-charsheet__spell-slots"><span class="ve-small ve-mr-1">Slots ${slotCount}</span>${bubblesSlots}</div>` : null}
					${elePact}
					${!slotCount && !elePact ? `<div class="ve-small ve-muted">No slots</div>` : null}
				</div>`}
			</div>
			<div class="ve-flex-col">
				${rows.length ? rows : `<div class="ve-muted ve-small ve-text-center">\u2014</div>`}
			</div>
		</div>`;
	}
}
