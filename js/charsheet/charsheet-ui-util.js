/** Small rendering/rolling helpers shared by the character sheet's pages. */
export class CharSheetUiUtil {
	static getRollerName (state) { return state.name?.trim() || "Character"; }

	static getTitle (lines) { return (lines || []).filter(Boolean).join("\n"); }

	/* -------------------------------------------- */

	// region Dice

	/** Roll a d20 test. SHIFT/CTRL roll with advantage/disadvantage, as elsewhere on the site. */
	static async pRollD20 ({evt, rollerName, label, bonus}) {
		const mod = UiUtil.intToBonus(bonus || 0);
		const entry = {type: "dice", toRoll: `1d20${mod}`, subType: "d20", d20mod: mod};
		const {rollCount, entry: entryRoll} = Renderer.dice.getEventModifiedRollMeta(evt || {}, entry);
		return Renderer.dice.pRollEntry(entryRoll, {isUser: false, name: rollerName, label}, {rollCount});
	}

	/** Roll damage. SHIFT rolls a critical hit, CTRL halves the result, as elsewhere on the site. */
	static async pRollDamage ({evt, rollerName, label, dice}) {
		const entry = {type: "dice", toRoll: `${dice}`, subType: "damage"};
		const {rollCount, entry: entryRoll} = Renderer.dice.getEventModifiedRollMeta(evt || {}, entry);
		return Renderer.dice.pRollEntry(entryRoll, {isUser: false, name: rollerName, label}, {rollCount});
	}

	static async pRoll ({rollerName, label, toRoll}) {
		return Renderer.dice.pRollEntry({type: "dice", toRoll}, {isUser: false, name: rollerName, label});
	}

	static getRollHint ({isDamage = false} = {}) {
		return isDamage
			? "Click to roll. SHIFT-click to roll a critical hit; CTRL-click to halve the damage."
			: "Click to roll. SHIFT-click to roll with advantage; CTRL-click to roll with disadvantage.";
	}

	// endregion

	/* -------------------------------------------- */

	// region Rendering

	static getEntityLinkHtml ({tag, name, source, displayText = null}) {
		return Renderer.get().render(`{@${tag} ${name}|${source}${displayText ? `|${displayText}` : ""}}`);
	}

	/** Render a feature from `CharSheetCalc` as a hoverable link. */
	static getFeatureHtml ({name, tag, entry}) {
		if (tag) return Renderer.get().render(tag);
		if (entry) return `<span class="ve-help-subtle ve-charsheet__hover-inline" ${Renderer.hover.getInlineHover(entry).html}>${name.qq()}</span>`;
		return name.qq();
	}

	/**
	 * A labelled box, as found on the printed sheet.
	 * @param {string} label
	 * @param {HTMLElement|string} body
	 * @param {string} [clazz]
	 * @param {boolean} [isLabelTop] Labels are below the content on the printed sheet, unless the box is a list.
	 * @param {?HTMLElement} [eleControls] Extra controls (buttons) to show next to the label.
	 */
	static getBox ({label, body, clazz = "", isLabelTop = false, eleControls = null}) {
		const eleLabel = veT`<div class="ve-charsheet__box-label ve-split-v-center">
			<span class="ve-charsheet__box-label-text">${label}</span>
			${eleControls}
		</div>`;
		// Each notes box has one textarea, with its label outside the control.
		const textarea = body instanceof HTMLElement ? (body.matches("textarea") ? body : body.querySelector("textarea")) : null;
		if (textarea) textarea.setAttribute("aria-label", eleLabel.querySelector(".ve-charsheet__box-label-text").textContent);

		return veT`<div class="ve-charsheet__box ${clazz}">
			${isLabelTop ? eleLabel : null}
			${body}
			${isLabelTop ? null : eleLabel}
		</div>`;
	}

	static getTextarea (comp, prop, {placeholder = "", clazz = ""} = {}) {
		return ComponentUiUtil.getIptStr(
			comp,
			prop,
			{
				html: `<textarea class="ve-form-control ve-charsheet__textarea ${clazz}" ${placeholder ? `placeholder="${placeholder.qq()}"` : ""}></textarea>`,
			},
		);
	}

	/** A circle "bubble", as used for proficiencies, death saves and spell slots on the printed sheet. */
	static getBubble ({isActive = false, clazz = "", title = ""} = {}) {
		return veT`<button class="ve-charsheet__bubble ${isActive ? "ve-charsheet__bubble--active" : ""} ${clazz}" aria-pressed="${isActive}" ${title ? `title="${title.qq()}"` : ""}></button>`;
	}

	static getBtnRemove (title) {
		return this.getBtnIcon({icon: "glyphicon glyphicon-trash", title, clazz: "ve-charsheet__remove ve-ml-auto"});
	}

	static getBtnIcon ({icon, title, clazz = "ve-btn-default", text = ""}) {
		return veT`<button class="ve-btn ve-btn-xs ${clazz} no-print" title="${title.qq()}"><span class="${icon}" aria-hidden="true"></span>${text ? ` ${text}` : ""}</button>`;
	}

	// endregion

	/* -------------------------------------------- */

	static getSourceDisplay (source) {
		return `<span class="${Parser.sourceJsonToSourceClassname(source)}" title="${Parser.sourceJsonToFull(source).qq()}">${Parser.sourceJsonToAbv(source).qq()}</span>`;
	}

	static getEntityRef (ent) {
		if (!ent) return null;
		return {name: ent.name, source: ent.source};
	}
}
