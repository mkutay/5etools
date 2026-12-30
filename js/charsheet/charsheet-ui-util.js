import {CharSheetConsts} from "./charsheet-consts.js";

/** Small rendering/rolling helpers shared by the character sheet's pages. */
export class CharSheetUiUtil {
	static getRollerName (state) { return state.name?.trim() || "Character"; }

	static getTitle (lines) { return (lines || []).filter(Boolean).join("\n"); }

	/* -------------------------------------------- */

	// region Dice

	/** Roll a d20 test. SHIFT/CTRL roll with advantage/disadvantage, as elsewhere on the site. */
	static async pRollD20 ({evt, rollerName, label, bonus, roll, isResultUsed = false}) {
		const mod = UiUtil.intToBonus(bonus || 0) + (roll?.isBlessed ? "+1d4" : "");
		const entry = {type: "dice", toRoll: `1d20${mod}`, subType: "d20", d20mod: mod};
		const modifiers = evt?.altKey ? {} : evt && (evt.shiftKey || EventUtil.isCtrlMetaKey(evt))
			? evt
			: {shiftKey: roll?.advantage === 1, ctrlKey: roll?.advantage === -1};
		const {rollCount, entry: entryRoll} = Renderer.dice.getEventModifiedRollMeta(modifiers, entry);
		return Renderer.dice.pRollEntry(entryRoll, {isUser: false, name: rollerName, label}, {rollCount, isResultUsed});
	}

	/** Roll damage. SHIFT rolls a critical hit, CTRL halves the result, as elsewhere on the site. */
	static async pRollDamage ({evt, rollerName, label, dice}) {
		const entry = {type: "dice", toRoll: `${dice}`, subType: "damage"};
		const {rollCount, entry: entryRoll} = Renderer.dice.getEventModifiedRollMeta(evt || {}, entry);
		return Renderer.dice.pRollEntry(entryRoll, {isUser: false, name: rollerName, label}, {rollCount});
	}

	static async pRoll ({rollerName, label, toRoll, isResultUsed = false}) {
		return Renderer.dice.pRollEntry({type: "dice", toRoll}, {isUser: false, name: rollerName, label}, {isResultUsed});
	}

	static getRollHint ({isDamage = false} = {}) {
		return isDamage
			? "Click to roll. SHIFT-click to roll a critical hit; CTRL-click to halve the damage."
			: "Click to roll. SHIFT for advantage, CTRL for disadvantage, ALT for a straight roll.";
	}

	// endregion

	/* -------------------------------------------- */

	// region Rendering

	static getEntityLinkHtml ({tag, name, source, displayText = null, ixChapter = null}) {
		if (tag === "quickref") return Renderer.get().render(`{@quickref ${name}||${ixChapter}||${displayText || name}}`);
		return Renderer.get().render(`{@${tag} ${name}|${source}${displayText ? `|${displayText}` : ""}}`);
	}

	static getClassLinkHtml (cls, subclass = null) {
		const name = subclass?.shortName || subclass?.name;
		const suffix = subclass ? `|${name}|${name}|${subclass.source}` : "";
		return Renderer.get().render(`{@class ${cls.name}|${cls.source}${suffix}}`);
	}

	static getClassNameHtml (cls, subclass) {
		const name = this.getClassLinkHtml(cls);
		return subclass ? `${name} (${this.getClassLinkHtml(cls, subclass)})` : name;
	}

	/** Only link known choices. Free-form proficiencies can contain arbitrary names. */
	static getChoiceReference ({type, value, data}) {
		if (!value) return null;
		switch (type) {
			case CharSheetConsts.CHOICE_TYPE_SKILL_TOOL_LANGUAGE: {
				const [kind, ...rest] = value.split(":");
				return this.getChoiceReference({type: kind, value: rest.join(":"), data});
			}
			case CharSheetConsts.CHOICE_TYPE_SKILL:
			case CharSheetConsts.CHOICE_TYPE_EXPERTISE:
				return CharSheetConsts.SKILLS.includes(value) ? {tag: "skill", name: value.toTitleCase(), source: Parser.SRC_PHB} : null;
			case CharSheetConsts.CHOICE_TYPE_LANGUAGE: {
				const name = Parser.LANGUAGES_ALL.find(it => it.toLowerCase() === value);
				if (!name) return null;
				const isDialect = ["Aquan", "Auran", "Ignan", "Terran"].includes(name);
				return {tag: "language", name: isDialect ? "Primordial" : name, source: Parser.SRC_PHB, displayText: name.toTitleCase()};
			}
			case CharSheetConsts.CHOICE_TYPE_ARMOR:
			case CharSheetConsts.CHOICE_TYPE_WEAPON:
			case CharSheetConsts.CHOICE_TYPE_TOOL: {
				if (type === CharSheetConsts.CHOICE_TYPE_ARMOR && CharSheetConsts.ARMOR_PROFS.includes(value)) {
					if (value === "shield") return {tag: "item", name: "Shield", source: Parser.SRC_PHB, displayText: "Shields"};
					return {tag: "quickref", name: "Armor and Shields", ixChapter: 1, displayText: `${value.toTitleCase()} Armor`};
				}
				if (type === CharSheetConsts.CHOICE_TYPE_WEAPON && CharSheetConsts.WEAPON_PROFS.includes(value)) {
					return {tag: "quickref", name: "Weapon Proficiency", ixChapter: 1, displayText: `${value.toTitleCase()} Weapons`};
				}
				const item = data.getItem(value.includes("|") ? value : {name: value, source: Parser.SRC_PHB});
				return item ? {tag: "item", name: item.name, source: item.source} : null;
			}
			case CharSheetConsts.CHOICE_TYPE_SPELL: {
				const spell = data.getSpell(value);
				return spell ? {tag: "spell", name: spell.name, source: spell.source} : null;
			}
			default: return null;
		}
	}

	/** Keep the native select independent of the link, including on touch devices. */
	static getSelectWithPreview (sel, fnGetReference) {
		const wrp = veT`<span class="ve-charsheet__select-preview">${sel}</span>`;
		const update = () => {
			wrp.querySelector(".ve-charsheet__preview")?.remove();
			const ref = fnGetReference(sel.value);
			if (!ref) return;
			const link = veT`${this.getEntityLinkHtml(ref)}`;
			link.classList.add("ve-charsheet__preview");
			link.setAttribute("aria-label", `Preview ${ref.displayText || ref.name}`);
			link.innerHTML = `<span aria-hidden="true" class="glyphicon glyphicon-eye-open"></span>`;
			// Skills use a clickable hover span instead of a page link.
			if (link.hasAttribute("data-vet-is-faux-page")) {
				link.setAttribute("role", "button");
				link.tabIndex = 0;
				link.addEventListener("keydown", evt => {
					if (evt.key !== "Enter" && evt.key !== " ") return;
					evt.preventDefault();
					link.click();
				});
			}
			wrp.append(link);
		};
		sel.addEventListener("change", update);
		update();
		return wrp;
	}

	static getHomebrewButton ({name, entry, fnEdit, isShowTag = false}) {
		return veT`<button class="ve-charsheet__link-btn" aria-label="Edit ${name.qq()}" ${Renderer.hover.getInlineHover(entry).html}>
			${name.qq()}${isShowTag ? ` <span class="ve-charsheet__tag-homebrew" aria-label="Homebrew">HB</span>` : ""}
		</button>`
			.vee.onn("click", fnEdit);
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
