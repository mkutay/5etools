import {CharSheetConsts} from "./charsheet-consts.js";
import {CharSheetUiUtil} from "./charsheet-ui-util.js";
import {CharSheetUiModals} from "./charsheet-ui-modals.js";
import {CharSheetHomebrew} from "./charsheet-homebrew.js";
import {CharSheetResources} from "./charsheet-resources.js";
import {CharSheetCombat} from "./charsheet-combat.js";
import {CharSheetUiCreatures} from "./charsheet-ui-creatures.js";

/**
 * The "Character" page; the first page of the printed character sheet.
 * Layout after the 5e character sheet by Daryl Buckle (https://github.com/DarylBuckle/dnd-character-sheets, MIT).
 */
export class CharSheetUiStats {
	constructor ({parent, spells}) {
		this._parent = parent;
		this._spells = spells;
		this._creatures = new CharSheetUiCreatures({parent});
	}

	get _state () { return this._parent._state; }
	get _derived () { return this._parent._derived; }
	get _data () { return this._parent._data; }

	_addHookDerived (prop, hk) { this._parent._addHook("derived", prop, hk); }
	_getRollerName () { return CharSheetUiUtil.getRollerName(this._state); }

	render (wrp) {
		veT`<div class="ve-charsheet__sheet">
			${this._render_pendingBanner()}
			${this._render_header()}
			<div class="ve-charsheet__cols ve-charsheet__cols--character">
				<div class="ve-charsheet__col">
					<div class="ve-charsheet__abilities-and-skills">
						${this._render_abilities()}
						<div class="ve-charsheet__col-saves-skills">
							${this._render_inspirationAndPb()}
							${this._render_saves()}
							${this._render_skills()}
						</div>
					</div>
					${this._render_passives()}
					${this._render_proficiencies()}
				</div>
				<div class="ve-charsheet__col ve-charsheet__col--combat">
					${this._render_combat()}
					${this._render_resources()}
					${this._render_attacks()}
					${this._render_equipment()}
				</div>
				<div class="ve-charsheet__col ve-charsheet__col--traits">
					${this._render_pins()}
					${this._render_personality()}
					${this._creatures.render()}
					${this._render_features()}
				</div>
			</div>
		</div>`.vee.appendTo(wrp);
	}

	/* -------------------------------------------- */

	_render_pendingBanner () {
		const btnBuild = veT`<button class="ve-btn ve-btn-xs ve-btn-default">Review Choices</button>`
			.vee.onn("click", () => this._parent.setActiveTab("build", {focus: "pending"}));
		const dispText = veT`<span></span>`;
		const wrp = veT`<div class="ve-charsheet__banner no-print">${dispText}${btnBuild}</div>`;

		const hk = () => {
			const cnt = this._derived.pendingChoices.length;
			const isEmpty = !this._state.classes.length;
			dispText.vee.txt(isEmpty ? "Your class sets your level and hit points." : `${cnt} choice${cnt === 1 ? "" : "s"} remaining`);
			btnBuild.vee.txt(isEmpty ? "Choose Class" : "Review Choices");
			wrp.vee.toggle(isEmpty || !!cnt);
		};
		this._addHookDerived("pendingChoices", hk);
		this._parent._addHookBase("classes", hk);
		hk();

		return wrp;
	}

	/* -------------------------------------------- */

	// region Header

	_render_header () {
		const name = veT`<strong class="ve-charsheet__identity-name"></strong>`;
		const hkName = () => name.vee.txt(this._state.name.trim() || "Unnamed character");
		this._parent._addHookBase("name", hkName);
		hkName();

		const summaryClass = veT`<span></span>`;
		const summaryRace = veT`<span></span>`;
		const summaryBackground = veT`<span></span>`;
		const summaryXp = veT`<span class="ve-charsheet__identity-xp"></span>`;

		const iptName = ComponentUiUtil.getIptStr(this._parent, "name", {html: `<input class="ve-form-control ve-charsheet__ipt-name" aria-label="Character name" placeholder="Unnamed character">`});
		const iptPlayer = ComponentUiUtil.getIptStr(this._parent, "playerName", {html: `<input class="ve-form-control ve-charsheet__ipt-line" aria-label="Player name">`});
		const iptAlignment = ComponentUiUtil.getIptStr(this._parent, "alignment", {html: `<input class="ve-form-control ve-charsheet__ipt-line" aria-label="Alignment">`, autocomplete: CharSheetConsts.ALIGNMENTS});
		const iptXp = ComponentUiUtil.getIptInt(this._parent, "xp", 0, {html: `<input class="ve-form-control ve-charsheet__ipt-line" aria-label="Experience points" inputmode="numeric">`, min: 0});

		const dispClass = veT`<div class="ve-charsheet__attr-val"></div>`;
		const dispBackground = veT`<div class="ve-charsheet__attr-val"></div>`;
		const dispRace = veT`<div class="ve-charsheet__attr-val"></div>`;
		const dispXpHint = veT`<div class="ve-charsheet__attr-hint no-print"></div>`;

		const getBtnEdit = (title, fn) => CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-pencil", title, clazz: "ve-btn-default ve-btn-xxs ve-ml-1"})
			.vee.onn("click", () => fn());

		const btnLevelUp = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-arrow-up", title: "Level up", clazz: "ve-btn-primary ve-btn-xxs ve-ml-1"})
			.vee.onn("click", () => CharSheetUiModals.pDoLevelUp({ui: this._parent}));
		const hkClass = () => {
			const classes = this._state.classes.map(clsState => {
				const cls = this._data.getClass(clsState);
				if (!cls) return clsState.name.qq();
				const subclass = this._data.getSubclass(cls, clsState.subclass);
				return `${CharSheetUiUtil.getClassNameHtml(cls, subclass)} ${Number(clsState.level) || 1}`;
			});
			btnLevelUp.disabled = this._derived.totalLevel >= CharSheetConsts.LEVEL_MAX && !!this._state.classes.length;
			btnLevelUp.title = this._state.classes.length ? "Level up" : "Choose a class";
			summaryClass.vee.html(classes.join(" / "));
			dispClass.vee.empty().vee.appends(veT`<div class="ve-flex-v-center ve-w-100">
				<span class="ve-charsheet__attr-text">${classes.join(" / ") || `<span class="ve-muted">\u2014</span>`}</span>
				${getBtnEdit("Change class/level (Build tab)", () => this._parent.setActiveTab("build", {focus: "class"}))}
				${btnLevelUp}
			</div>`);
		};
		this._parent._addHookBase("classes", hkClass);
		this._addHookDerived("totalLevel", hkClass);
		hkClass();

		const getEntityHtml = (prop, tag, getter) => {
			const ent = this._state[prop] ? getter(this._state[prop]) : null;
			return ent ? CharSheetUiUtil.getEntityLinkHtml({tag, name: ent.name, source: ent.source}) : `<span class="ve-muted">\u2014</span>`;
		};

		const hkBackground = () => {
			const html = getEntityHtml("background", "background", ref => this._data.getBackground(ref));
			summaryBackground.vee.html(this._state.background ? html : "");
			dispBackground.vee.empty().vee.appends(veT`<div class="ve-flex-v-center ve-w-100">
				<span class="ve-charsheet__attr-text">${html}</span>
				${getBtnEdit("Choose background", () => this._parent.pPickBackground())}
			</div>`);
		};
		this._parent._addHookBase("background", hkBackground);
		hkBackground();

		const hkRace = () => {
			const html = getEntityHtml("race", "race", ref => this._data.getRace(ref));
			summaryRace.vee.html(this._state.race ? html : "");
			dispRace.vee.empty().vee.appends(veT`<div class="ve-flex-v-center ve-w-100">
				<span class="ve-charsheet__attr-text">${html}</span>
				${getBtnEdit("Choose race", () => this._parent.pPickRace())}
			</div>`);
		};
		this._parent._addHookBase("race", hkRace);
		hkRace();

		const hkXp = () => {
			if (!this._state.classes.length) {
				summaryXp.vee.txt("");
				return dispXpHint.vee.txt("");
			}
			const lvlXp = this._derived.levelFromXp;
			const lvl = this._derived.totalLevel;
			const xpNext = Parser.LEVEL_XP_REQUIRED[lvl];
			const xp = this._state.xp.toLocaleString();
			summaryXp.vee.toggleClass("ve-charsheet__text-success", lvlXp > lvl);
			if (lvlXp > lvl) {
				summaryXp.vee.txt(`${xp} XP · Level ${lvlXp} available`);
				return dispXpHint.vee.html(`<span class="ve-charsheet__text-success">Enough XP for level ${lvlXp}!</span>`);
			}
			summaryXp.vee.txt(xpNext == null ? `${xp} XP` : `${xp} / ${xpNext.toLocaleString()} XP`);
			dispXpHint.vee.txt(xpNext != null ? `Level ${lvl + 1} at ${xpNext.toLocaleString()} XP` : "");
		};
		this._parent._addHookBase("classes", hkXp);
		this._parent._addHookBase("xp", hkXp);
		this._addHookDerived("levelFromXp", hkXp);
		this._addHookDerived("totalLevel", hkXp);
		hkXp();

		const getAttr = (label, ele, eleHint = null) => veT`<div class="ve-charsheet__attr">
			${ele}
			<div class="ve-charsheet__attr-label">${label}${eleHint}</div>
		</div>`;

		const fields = veT`<div class="ve-charsheet__header ve-charsheet__collapsed" id="charsheet-identity-fields">
			<div class="ve-charsheet__header-name">
				${iptName}
				<div class="ve-charsheet__attr-label">Character Name</div>
			</div>
			<div class="ve-charsheet__header-attrs">
				${getAttr("Class &amp; Level", dispClass)}
				${getAttr("Background", dispBackground)}
				${getAttr("Player Name", iptPlayer)}
				${getAttr("Race", dispRace)}
				${getAttr("Alignment", iptAlignment)}
				${getAttr("XP", iptXp, dispXpHint)}
			</div>
		</div>`;

		const summary = veT`<div class="ve-charsheet__identity-summary">
			${name}
			<div class="ve-charsheet__identity-meta">${summaryClass}${summaryRace}${summaryBackground}</div>
			${summaryXp}
		</div>`;
		const editTitle = veT`<strong class="ve-hidden">Character Details</strong>`;
		const editLabel = `<span aria-hidden="true" class="glyphicon glyphicon-pencil"></span> Edit`;
		const btnEdit = veT`<button class="ve-btn ve-btn-xs ve-btn-default" aria-expanded="false" aria-controls="charsheet-identity-fields" title="Edit character details and level up">${editLabel}</button>`
			.vee.onn("click", () => {
				const isEditing = !fields.classList.toggle("ve-charsheet__collapsed");
				btnEdit.vee.attr("aria-expanded", `${isEditing}`).vee.html(isEditing ? "Done" : editLabel);
				summary.vee.toggle(!isEditing);
				editTitle.vee.toggle(isEditing);
				if (isEditing) iptName.focus();
			});
		return veT`<div>
			<div class="ve-charsheet__identity no-print">
				${summary}
				${editTitle}
				${btnEdit}
			</div>
			${fields}
		</div>`;
	}

	// endregion

	/* -------------------------------------------- */

	// region Abilities, saves, skills

	_render_abilities () {
		const eles = Parser.ABIL_ABVS.map(ab => {
			const btnMod = veT`<button class="ve-charsheet__ability-mod ve-charsheet__rollable"></button>`
				.vee.onn("click", evt => CharSheetUiUtil.pRollD20({evt, rollerName: this._getRollerName(), label: `${Parser.attAbvToFull(ab)} Check`, bonus: this._derived.abilities[ab].mod, roll: this._derived.abilities[ab].roll}));
			const dispScore = veT`<button class="ve-charsheet__ability-score ve-clickable" aria-label="Edit ${Parser.attAbvToFull(ab)}"></button>`
				.vee.onn("click", () => this._parent.setActiveTab("build", {focus: ab}));

			const hk = () => {
				const meta = this._derived.abilities[ab];
				btnMod.vee.txt(UiUtil.intToBonus(meta.mod)).vee.attr("title", CharSheetUiUtil.getTitle([`${Parser.attAbvToFull(ab)} check`, ...meta.roll.breakdown, CharSheetUiUtil.getRollHint()]));
				dispScore.vee.txt(meta.total).vee.attr("title", CharSheetUiUtil.getTitle([...meta.breakdown, "", "Click to edit ability scores (Build tab)"]));
			};
			this._addHookDerived("abilities", hk);
			hk();

			return veT`<div class="ve-charsheet__ability">
				<div class="ve-charsheet__ability-label">${Renderer.get().render(`{@quickref ${Parser.attAbvToFull(ab)}||2}`)}</div>
				${btnMod}
				${dispScore}
			</div>`;
		});

		return veT`<div class="ve-charsheet__abilities ve-charsheet__box--gray">${eles}</div>`;
	}

	_render_inspirationAndPb () {
		const btnInspiration = veT`<button class="ve-charsheet__statrow-val ve-charsheet__inspiration" title="Click to toggle inspiration"></button>`
			.vee.onn("click", () => this._state.isInspired = !this._state.isInspired);
		const hkInspiration = () => btnInspiration.vee.attr("aria-pressed", `${this._state.isInspired}`).vee.html(this._state.isInspired ? `<span class="glyphicon glyphicon-star"></span>` : `<span class="glyphicon glyphicon-star-empty no-print"></span>`);
		this._parent._addHookBase("isInspired", hkInspiration);
		hkInspiration();

		const dispPb = veT`<div class="ve-charsheet__statrow-val"></div>`;
		const hkPb = () => dispPb.vee.txt(UiUtil.intToBonus(this._derived.pb));
		this._addHookDerived("pb", hkPb);
		hkPb();

		return veT`<div class="ve-flex-col">
			<div class="ve-charsheet__statrow">${btnInspiration}<div class="ve-charsheet__statrow-label">Inspiration</div></div>
			<div class="ve-charsheet__statrow">${dispPb}<div class="ve-charsheet__statrow-label">${Renderer.get().render("{@quickref Proficiency Bonus||2}")}</div></div>
		</div>`;
	}

	_getProfRow ({label, labelHint = "", fnRoll, fnClickBubble, fnContextBubble}) {
		const bubble = CharSheetUiUtil.getBubble({clazz: "ve-clickable"})
			.vee.attr("aria-label", `${label} ${labelHint ? "skill" : "save"} proficiency`)
			.vee.onn("click", () => fnClickBubble())
			.vee.onn("contextmenu", evt => {
				evt.preventDefault();
				fnContextBubble();
			});
		const btnVal = veT`<button class="ve-charsheet__prof-val ve-charsheet__rollable"></button>`
			.vee.onn("click", evt => fnRoll(evt));
		const ele = veT`<div class="ve-charsheet__prof-row">
			${bubble}
			${btnVal}
			<div class="ve-charsheet__prof-label">${labelHint ? Renderer.get().render(`{@skill ${label}}`) : label}${labelHint ? ` <span class="ve-charsheet__prof-label-hint">(${labelHint})</span>` : ""}</div>
		</div>`;
		return {ele, bubble, btnVal};
	}

	static _BUBBLE_HINT = "Click the circle to change proficiency; right-click to reset it to what your choices give you.";

	_render_saves () {
		const rows = Parser.ABIL_ABVS.map(ab => {
			const {ele, bubble, btnVal} = this._getProfRow({
				label: Parser.attAbvToFull(ab),
				fnRoll: evt => CharSheetUiUtil.pRollD20({evt, rollerName: this._getRollerName(), label: `${Parser.attAbvToFull(ab)} Save`, bonus: this._derived.saves[ab].total, roll: this._derived.saves[ab].roll}),
				fnClickBubble: () => this._parent.toggleSaveProficiency(ab),
				fnContextBubble: () => this._parent.resetSaveProficiency(ab),
			});
			const hk = () => {
				const meta = this._derived.saves[ab];
				bubble
					.vee.attr("aria-pressed", `${meta.isProf}`)
					.vee.toggleClass("ve-charsheet__bubble--active", meta.isProf)
					.vee.toggleClass("ve-charsheet__bubble--override", meta.isOverride)
					.vee.attr("title", CharSheetUiUtil.getTitle([meta.isProf ? "Proficient" : "Not proficient", meta.isOverride ? "(set manually)" : null, "", this.constructor._BUBBLE_HINT]));
				btnVal.vee.txt(UiUtil.intToBonus(meta.total)).vee.attr("title", CharSheetUiUtil.getTitle([...meta.breakdown, "", CharSheetUiUtil.getRollHint()]));
			};
			this._addHookDerived("saves", hk);
			hk();
			return ele;
		});

		return CharSheetUiUtil.getBox({label: Renderer.get().render("{@quickref Saving Throws||2|1}"), body: veT`<div class="ve-flex-col">${rows}</div>`, clazz: "ve-charsheet__box--list"});
	}

	_render_skills () {
		const rows = CharSheetConsts.SKILLS.map(skill => {
			const ab = Parser.skillToAbilityAbv(skill);
			const {ele, bubble, btnVal} = this._getProfRow({
				label: skill.toTitleCase(),
				labelHint: ab.uppercaseFirst(),
				fnRoll: evt => CharSheetUiUtil.pRollD20({evt, rollerName: this._getRollerName(), label: skill.toTitleCase(), bonus: this._derived.skills[skill].total, roll: this._derived.skills[skill].roll}),
				fnClickBubble: () => this._parent.cycleSkillProficiency(skill),
				fnContextBubble: () => this._parent.resetSkillProficiency(skill),
			});
			const hk = () => {
				const meta = this._derived.skills[skill];
				bubble
					.vee.attr("aria-pressed", `${meta.profLevel >= CharSheetConsts.PROF_FULL}`)
					.vee.toggleClass("ve-charsheet__bubble--active", meta.profLevel >= CharSheetConsts.PROF_FULL)
					.vee.toggleClass("ve-charsheet__bubble--expertise", meta.profLevel === CharSheetConsts.PROF_EXPERTISE)
					.vee.toggleClass("ve-charsheet__bubble--half", meta.isHalfProf)
					.vee.toggleClass("ve-charsheet__bubble--override", meta.isOverride)
					.vee.attr("title", CharSheetUiUtil.getTitle([
						meta.profLevel === CharSheetConsts.PROF_EXPERTISE ? "Expertise" : meta.profLevel ? "Proficient" : meta.isHalfProf ? "Half proficiency" : "Not proficient",
						meta.isOverride ? "(set manually)" : null,
						"",
						this.constructor._BUBBLE_HINT,
					]));
				btnVal.vee.txt(UiUtil.intToBonus(meta.total)).vee.attr("title", CharSheetUiUtil.getTitle([...meta.breakdown, "", CharSheetUiUtil.getRollHint()]));
			};
			this._addHookDerived("skills", hk);
			hk();
			return ele;
		});

		return CharSheetUiUtil.getBox({label: Renderer.get().render("{@quickref Skills||2}"), body: veT`<div class="ve-flex-col">${rows}</div>`, clazz: "ve-charsheet__box--list"});
	}

	_render_passives () {
		const getRow = prop => {
			const ability = Parser.attAbvToFull(Parser.skillToAbilityAbv(prop));
			const disp = veT`<div class="ve-charsheet__statrow-val ve-help-subtle"></div>`;
			const hk = () => {
				const meta = this._derived.passives[prop];
				disp.vee.txt(meta.total).vee.attr("title", CharSheetUiUtil.getTitle(meta.breakdown));
			};
			this._addHookDerived("passives", hk);
			hk();
			return veT`<div class="ve-charsheet__statrow ve-charsheet__statrow--wide">${disp}<div class="ve-charsheet__statrow-label">Passive ${ability} (${Renderer.get().render(`{@skill ${prop.toTitleCase()}}`)})</div></div>`;
		};

		return veT`<div class="ve-flex-col">
			${getRow("perception")}
			${getRow("investigation")}
			${getRow("insight")}
		</div>`;
	}

	_render_proficiencies () {
		const dispAuto = veT`<div class="ve-charsheet__prof-list"></div>`;

		const hk = () => {
			const {armor, weapons, tools, languages} = this._derived.proficiencies;
			const getList = (arr, type) => arr.length
				? arr.map(({value, name, sources}) => {
					const ref = CharSheetUiUtil.getChoiceReference({type, value, data: this._data});
					const html = ref ? CharSheetUiUtil.getEntityLinkHtml(ref) : name.qq();
					return `<span title="${sources.join("\n").qq()}">${html}</span>`;
				}).join(", ")
				: `<span class="ve-muted">\u2014</span>`;

			const getSense = str => {
				const [name] = str.split(" ");
				const sense = Parser.getSenses().find(it => it.name === name.toLowerCase());
				return sense ? CharSheetUiUtil.getEntityLinkHtml({tag: "sense", name, source: sense.source}) + str.slice(name.length).qq() : str.qq();
			};
			const getCondition = str => Parser.CONDITIONS.includes(str.toLowerCase())
				? CharSheetUiUtil.getEntityLinkHtml({tag: "condition", name: str.toTitleCase(), source: Parser.SRC_PHB})
				: str.toTitleCase().qq();

			const {senses, defenses} = this._derived;
			const lines = [
				`<div><b>Armor:</b> ${getList(armor, CharSheetConsts.CHOICE_TYPE_ARMOR)}</div>`,
				`<div><b>Weapons:</b> ${getList(weapons, CharSheetConsts.CHOICE_TYPE_WEAPON)}</div>`,
				`<div><b>Tools:</b> ${getList(tools, CharSheetConsts.CHOICE_TYPE_TOOL)}</div>`,
				`<div><b>Languages:</b> ${getList(languages, CharSheetConsts.CHOICE_TYPE_LANGUAGE)}</div>`,
				senses.length ? `<div><b>Senses:</b> ${senses.map(getSense).join(", ")}</div>` : null,
				defenses.resist.length ? `<div><b>Resistances:</b> ${defenses.resist.map(it => it.toTitleCase()).join(", ").qq()}</div>` : null,
				defenses.vulnerable?.length ? `<div><b>Vulnerabilities:</b> ${defenses.vulnerable.map(it => it.toTitleCase()).join(", ").qq()}</div>` : null,
				defenses.immune.length ? `<div><b>Immunities:</b> ${defenses.immune.map(it => it.toTitleCase()).join(", ").qq()}</div>` : null,
				defenses.conditionImmune.length ? `<div><b>Condition Immunities:</b> ${defenses.conditionImmune.map(getCondition).join(", ")}</div>` : null,
			];
			dispAuto.vee.html(lines.filter(Boolean).join(""));
		};
		["proficiencies", "senses", "defenses"].forEach(prop => this._addHookDerived(prop, hk));
		hk();

		return CharSheetUiUtil.getBox({
			label: "Other Proficiencies &amp; Languages",
			body: veT`<div class="ve-flex-col">
				${dispAuto}
				${CharSheetUiUtil.getTextarea(this._parent, "notesProficiencies", {placeholder: "Other proficiencies"})}
			</div>`,
			clazz: "ve-charsheet__box--grow",
		});
	}

	// endregion

	/* -------------------------------------------- */

	// region Combat

	_render_combat () {
		return veT`<div class="ve-charsheet__box--gray ve-charsheet__combat">
			${this._creatures.renderActive()}
			<div class="ve-charsheet__combat-row">
				${this._render_combat_ac()}
				${this._render_combat_initiative()}
				${this._render_combat_speed()}
			</div>
			${this._render_combat_hp()}
			<div class="ve-charsheet__combat-row">
				${this._render_combat_hitDice()}
				${this._render_combat_deathSaves()}
			</div>
			${this._parent.combat.renderStatus({rests: this._render_combat_rests()})}
		</div>`;
	}

	_render_combat_ac () {
		const disp = veT`<div class="ve-charsheet__statbox-val ve-help-subtle"></div>`;
		const dispWarn = veT`<div class="ve-charsheet__statbox-warn ve-hidden" title=""><span class="glyphicon glyphicon-warning-sign"></span></div>`;
		const hk = () => {
			const {ac, inventory} = this._derived;
			disp.vee.txt(ac.total).vee.attr("title", CharSheetUiUtil.getTitle(ac.breakdown));
			const warnings = [
				inventory.nonProficientArmor.length ? `Not proficient with ${inventory.nonProficientArmor.join(", ")}: disadvantage on Strength/Dexterity rolls, and no spellcasting.` : null,
				inventory.isArmorTooHeavy ? `Strength ${inventory.armorStrengthRequirement} needed for this armor: speed reduced by 10 ft.` : null,
			].filter(Boolean);
			dispWarn.vee.attr("title", warnings.join("\n")).vee.toggle(!!warnings.length);
		};
		this._addHookDerived("ac", hk);
		this._addHookDerived("inventory", hk);
		hk();
		return veT`<div class="ve-charsheet__statbox ve-charsheet__statbox--shield">${dispWarn}${disp}<div class="ve-charsheet__statbox-label">${Renderer.get().render("{@quickref Armor Class||0}")}</div></div>`;
	}

	_render_combat_initiative () {
		const btn = veT`<button class="ve-charsheet__statbox-val ve-charsheet__rollable"></button>`
			.vee.onn("click", evt => CharSheetUiUtil.pRollD20({evt, rollerName: this._getRollerName(), label: "Initiative", bonus: this._derived.initiative.total, roll: this._derived.initiative.roll}));
		const hk = () => btn.vee.txt(UiUtil.intToBonus(this._derived.initiative.total)).vee.attr("title", CharSheetUiUtil.getTitle([...this._derived.initiative.breakdown, "", CharSheetUiUtil.getRollHint()]));
		this._addHookDerived("initiative", hk);
		hk();
		return veT`<div class="ve-charsheet__statbox">${btn}<div class="ve-charsheet__statbox-label">${Renderer.get().render("{@quickref Initiative||3}")}</div></div>`;
	}

	_render_combat_speed () {
		const disp = veT`<div class="ve-charsheet__statbox-val ve-help-subtle"></div>`;
		const dispOther = veT`<div class="ve-charsheet__statbox-sub"></div>`;
		const hk = () => {
			const {speed} = this._derived;
			disp.vee.txt(`${speed.walk} ft.`).vee.attr("title", CharSheetUiUtil.getTitle(speed.breakdown));
			dispOther.vee.txt(speed.other.map(it => `${it.mode} ${it.speed} ft.`).join(", "));
		};
		this._addHookDerived("speed", hk);
		hk();
		return veT`<div class="ve-charsheet__statbox">${disp}${dispOther}<div class="ve-charsheet__statbox-label">${Renderer.get().render("{@quickref Movement and Position||3||Speed}")}</div></div>`;
	}

	_render_combat_hp () {
		const dispMax = veT`<span class="ve-help-subtle ve-bold"></span>`;

		const iptCurrent = veT`<input class="ve-form-control ve-charsheet__ipt-hp" inputmode="numeric" title="Current hit points">`
			.vee.onn("change", () => {
				const n = Math.round(Number(iptCurrent.vee.val()));
				if (isNaN(n)) return hkHp();
				this._parent.setHpCurrent(n);
				hkHp();
			});
		const hkHp = () => {
			const {hp} = this._derived;
			dispMax.vee.txt(hp.max).vee.attr("title", CharSheetUiUtil.getTitle(hp.breakdown));
			iptCurrent.vee.val(hp.current);
			iptCurrent.vee.toggleClass("ve-charsheet__ipt-hp--low", hp.max > 0 && hp.current <= hp.max / 2);
			iptCurrent.vee.toggleClass("ve-charsheet__ipt-hp--down", hp.max > 0 && hp.current === 0);
		};
		this._addHookDerived("hp", hkHp);
		hkHp();

		const iptAmount = veT`<input class="ve-form-control ve-input-xs ve-text-center ve-charsheet__ipt-hp-amount" inputmode="numeric" placeholder="#" title="Amount of damage or healing">`;
		const getAmount = () => {
			const n = Math.round(Number(iptAmount.vee.val()));
			iptAmount.vee.val("");
			return isNaN(n) || n <= 0 ? 0 : n;
		};
		const btnHeal = veT`<button class="ve-btn ve-btn-xs ve-btn-success" title="Regain hit points">Heal</button>`
			.vee.onn("click", () => this._parent.doApplyHealing(getAmount()));
		const btnDamage = veT`<button class="ve-btn ve-btn-xs ve-btn-danger" title="Take damage (temporary hit points are lost first)">Damage</button>`
			.vee.onn("click", () => this._parent.doApplyDamage(getAmount()));

		const iptTemp = ComponentUiUtil.getIptInt(this._parent, "hpTemp", 0, {html: `<input class="ve-form-control ve-charsheet__ipt-hp ve-charsheet__ipt-hp--temp" title="Temporary hit points">`, min: 0});

		return veT`<div class="ve-charsheet__hp-group">
			<div class="ve-charsheet__box ve-charsheet__hp">
				<div class="ve-charsheet__hp-values">
					<div class="ve-charsheet__hp-max"><span class="ve-charsheet__print-only">Hit Point Maximum</span><span class="no-print">/</span> ${dispMax}</div>
					${iptCurrent}
				</div>
				<div class="ve-charsheet__box-label">${Renderer.get().render("{@quickref Hit Points||3||Current HP}")}</div>
			</div>
			<div class="ve-charsheet__box ve-charsheet__hp">
				${iptTemp}
				<div class="ve-charsheet__box-label">${Renderer.get().render("{@quickref Temporary Hit Points||3||Temporary HP}")}</div>
			</div>
			<div class="ve-flex-vh-center ve-btn-group no-print">${btnDamage}${iptAmount}${btnHeal}</div>
		</div>`;
	}

	_render_combat_hitDice () {
		const wrp = veT`<div class="ve-flex-col ve-charsheet__hit-dice"></div>`;
		const hk = () => {
			wrp.vee.empty();
			const {hitDice} = this._derived;
			if (this._state.wildShape) return wrp.vee.appends(veT`<div class="ve-small ve-muted">See form stat block</div>`);
			if (!hitDice.length) return wrp.vee.appends(veT`<div class="ve-muted ve-text-center">\u2014</div>`);
			hitDice.forEach(({faces, total, remaining}) => {
				const btnSpend = veT`<button class="ve-btn ve-btn-xxs ve-btn-default no-print" title="Spend a hit die: roll it, add your Constitution modifier, and regain that many hit points" ${remaining ? "" : "disabled"}>Spend</button>`
					.vee.onn("click", () => this._parent.pSpendHitDie(faces));
				wrp.vee.appends(veT`<div class="ve-flex-v-center ve-charsheet__hit-dice-row">
					<span><b>${remaining}</b>/${total}d${faces}</span>
					<span class="ve-ml-auto">${btnSpend}</span>
				</div>`);
			});
		};
		this._addHookDerived("hitDice", hk);
		this._parent._addHookBase("wildShape", hk);
		hk();
		return CharSheetUiUtil.getBox({label: "Hit Dice", body: wrp, clazz: "ve-charsheet__box--half"});
	}

	_render_combat_deathSaves () {
		const getBubbles = (prop, clazz) => {
			const bubbles = [0, 1, 2].map(i => CharSheetUiUtil.getBubble({clazz: `ve-clickable ${clazz}`, title: `Death save ${prop === "deathSaveSuccesses" ? "success" : "failure"} ${i + 1}`})
				.vee.onn("click", () => this._state[prop] = this._state[prop] > i ? i : i + 1));
			const hk = () => bubbles.forEach((b, i) => b.vee.attr("aria-pressed", `${this._state[prop] > i}`).vee.toggleClass("ve-charsheet__bubble--active", this._state[prop] > i));
			this._parent._addHookBase(prop, hk);
			hk();
			return bubbles;
		};

		const btnRoll = veT`<button class="ve-btn ve-btn-xxs ve-btn-default no-print">Roll</button>`
			.vee.onn("click", evt => this._parent.pRollDeathSave(evt));
		const hkRoll = () => {
			btnRoll.disabled = !this._parent.canRollDeathSave();
			btnRoll.title = CharSheetUiUtil.getTitle(["Roll a death saving throw. 10 or higher succeeds. A natural 1 counts as two failures. A natural 20 restores 1 hit point.", ...this._derived.deathSaveRoll.breakdown, CharSheetUiUtil.getRollHint()]);
		};
		this._addHookDerived("hp", hkRoll);
		this._addHookDerived("deathSaveRoll", hkRoll);
		this._parent._addHookBase("deathSaveSuccesses", hkRoll);
		this._parent._addHookBase("deathSaveFailures", hkRoll);
		hkRoll();

		return CharSheetUiUtil.getBox({
			label: Renderer.get().render("{@quickref Death Saving Throws||3||Death Saves}"),
			clazz: "ve-charsheet__box--half",
			eleControls: btnRoll,
			body: veT`<div class="ve-flex-col ve-charsheet__death-saves">
				<div class="ve-flex-v-center"><span class="ve-charsheet__death-saves-label">Successes</span>${getBubbles("deathSaveSuccesses", "ve-charsheet__bubble--success")}</div>
				<div class="ve-flex-v-center"><span class="ve-charsheet__death-saves-label">Failures</span>${getBubbles("deathSaveFailures", "ve-charsheet__bubble--failure")}</div>
			</div>`,
		});
	}

	_render_combat_rests () {
		const btnShort = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Restore short-rest uses and Pact Magic slots"><span aria-hidden="true" class="glyphicon glyphicon-hourglass"></span> Short Rest</button>`
			.vee.onn("click", () => this._parent.doShortRest());
		const btnLong = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Restore hit points, spell slots, limited uses, and half your hit dice"><span aria-hidden="true" class="glyphicon glyphicon-bed"></span> Long Rest</button>`
			.vee.onn("click", () => this._parent.pDoLongRest());
		return veT`<div class="ve-btn-group">${btnShort}${btnLong}</div>`;
	}

	// endregion

	/* -------------------------------------------- */

	// region Attacks

	_getAttackName (atk, {isPinned}) {
		if (atk.isItem || atk.isSpell) return CharSheetUiUtil.getEntityLinkHtml({tag: atk.isItem ? "item" : "spell", name: atk.name, source: atk.source});
		if (!atk.isCustom) {
			if (atk.name === "Unarmed Strike") return Renderer.get().render("{@quickref Making an Attack||3||Unarmed Strike}");
			return atk.name.qq();
		}

		const entry = CharSheetHomebrew.getPreviewEntry({
			name: atk.name,
			kind: "attack",
			details: [
				`${UiUtil.intToBonus(atk.attackBonus)} to hit`,
				atk.damage ? [atk.damage, atk.damageType].filter(Boolean).join(" ") : null,
				atk.range,
			],
			text: atk.notes,
		});
		const btn = CharSheetUiUtil.getHomebrewButton({name: atk.name, entry, fnEdit: () => this._pEditCustomAttack(atk.customId), isShowTag: true});
		if (isPinned) return btn;
		const btnRemove = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-trash", title: `Remove ${atk.name}`, clazz: "ve-charsheet__remove ve-btn-xxs ve-ml-auto"})
			.vee.onn("click", () => this._parent.removeCustomEntry("customAttacks", atk.customId));
		return veT`<span class="ve-flex-v-center">${btn}${btnRemove}</span>`;
	}

	_render_attackRow (atk, {isPinned = false} = {}) {
		const eleName = this._getAttackName(atk, {isPinned});
		const eleAttack = atk.attackBonus != null
			? veT`<button class="ve-charsheet__rollable ve-charsheet__attack-btn" title="${CharSheetUiUtil.getTitle([...(atk.attackBreakdown || []), atk.range ? `Range ${atk.range}${atk.isCustom ? "" : " ft."}` : null, "", CharSheetUiUtil.getRollHint()]).qq()}">${UiUtil.intToBonus(atk.attackBonus)}</button>`
				.vee.onn("click", evt => CharSheetUiUtil.pRollD20({evt, rollerName: this._getRollerName(), label: `${atk.name} Attack`, bonus: atk.attackBonus, roll: atk.roll}))
			: veT`<span class="ve-small">${(atk.saveText || "\u2014").qq()}</span>`;

		const getBtnDamage = (dice, label) => veT`<button class="ve-charsheet__rollable ve-charsheet__attack-btn" title="${CharSheetUiUtil.getTitle([label, ...(atk.damageBreakdown || []), CharSheetUiUtil.getRollHint({isDamage: true})]).qq()}">${dice.qq()}</button>`
			.vee.onn("click", evt => CharSheetUiUtil.pRollDamage({evt, rollerName: this._getRollerName(), label: `${atk.name} Damage`, dice}));

		return veT`<div class="ve-charsheet__attack-row">
			<div class="ve-charsheet__attack-name">${eleName}</div>
			<div class="ve-text-center">${eleAttack}</div>
			<div class="ve-flex-v-center ve-flex-wrap">
				${atk.damage ? getBtnDamage(atk.damage) : `<span class="ve-muted">\u2014</span>`}
				${atk.damageAlt ? veT`<span class="ve-muted ve-mx-1">/</span>` : null}
				${atk.damageAlt ? getBtnDamage(atk.damageAlt, "Two-handed (versatile)") : null}
				<span class="ve-ml-1 ve-small">${(atk.damageType || "").qq()}</span>
			</div>
		</div>`;
	}

	_render_attacks () {
		const wrpRows = veT`<div class="ve-flex-col"></div>`;

		const hk = () => {
			wrpRows.vee.empty();
			this._derived.attacks.forEach(atk => wrpRows.vee.appends(this._render_attackRow(atk)));
		};
		this._addHookDerived("attacks", hk);
		hk();

		const btnAddCustom = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-plus", title: "Add a homebrew attack", clazz: "ve-btn-default ve-btn-xxs", text: "Attack"})
			.vee.onn("click", () => this._pEditCustomAttack(null));

		const box = CharSheetUiUtil.getBox({
			label: "Attacks &amp; Spellcasting",
			clazz: "ve-charsheet__attacks",
			eleControls: btnAddCustom,
			body: veT`<div class="ve-flex-col">
				<div class="ve-charsheet__attack-row ve-charsheet__attack-head"><div>Name</div><div class="ve-text-center">To Hit</div><div>Damage / Type</div></div>
				${wrpRows}
				${CharSheetUiUtil.getTextarea(this._parent, "notesAttacks", {placeholder: "Attack notes", clazz: "ve-charsheet__textarea--short"})}
			</div>`,
		});
		const hkForm = () => box.vee.toggle(!this._state.wildShape);
		this._parent._addHookBase("wildShape", hkForm);
		hkForm();
		return box;
	}

	// endregion

	/* -------------------------------------------- */

	// region Equipment

	_render_equipment () {
		const wrpCurrency = veT`<div class="ve-charsheet__currency"></div>`;
		Parser.COIN_ABVS.forEach(coin => {
			const ipt = veT`<input class="ve-form-control ve-charsheet__currency-ipt" title="${Parser.coinAbvToFull(coin).toTitleCase().qq()}">`;
			ipt.vee.onn("change", () => {
				const n = Math.round(Number(ipt.vee.val() || 0));
				if (isNaN(n)) return hk();
				this._parent.setCurrency(coin, n);
			});
			const hk = () => ipt.vee.val(this._state.currency?.[coin] || 0);
			this._parent._addHookBase("currency", hk);
			hk();
			wrpCurrency.vee.appends(veT`<div class="ve-charsheet__currency-row"><div class="ve-charsheet__currency-label">${coin.toUpperCase()}</div>${ipt}</div>`);
		});

		const wrpItems = veT`<div class="ve-flex-col ve-charsheet__items"></div>`;
		const dispSummary = veT`<div class="ve-charsheet__items-summary"></div>`;

		const hkItems = () => {
			wrpItems.vee.empty();
			(this._state.items || []).forEach(itemState => wrpItems.vee.appends(this._render_equipment_row(itemState)));
			if (!this._state.items?.length) wrpItems.vee.appends(veT`<div class="ve-muted ve-small ve-py-1">No equipment</div>`);

			const inv = this._derived.inventory;
			dispSummary.vee.html([
				`<span class="${inv.isOverCapacity ? "ve-charsheet__text-warning" : ""}" title="Items ${inv.weightItems} lb. + coins ${inv.weightCoins} lb.; carrying capacity is 15 \u00D7 Strength">Weight: ${inv.weightTotal}/${inv.capacity} lb.</span>`,
				`<span class="${inv.isOverAttuned ? "ve-charsheet__text-warning" : ""}">Attuned: ${inv.attunedCount}/${CharSheetConsts.ATTUNEMENT_MAX}</span>`,
				`<span title="Total value of coins">${inv.currencyTotalGp.toLocaleString()} gp</span>`,
			].join(""));
		};
		this._parent._addHookBase("items", hkItems);
		this._addHookDerived("inventory", hkItems);
		hkItems();

		const btnAdd = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-plus", title: "Choose items", clazz: "ve-btn-default ve-btn-xxs", text: "Items"})
			.vee.onn("click", () => this._parent.pAddItems());
		const btnAddCustom = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-plus", title: "Add a homebrew item", clazz: "ve-btn-default ve-btn-xxs", text: "Custom"})
			.vee.onn("click", () => this._pEditCustomItem(null));
		const btnStarting = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-briefcase", title: "Choose starting equipment from your class and background", clazz: "ve-btn-default ve-btn-xxs", text: "Starting Gear"})
			.vee.onn("click", () => CharSheetUiModals.pDoStartingEquipment({ui: this._parent}));
		const hkStarting = () => btnStarting.vee.toggle(this._parent.isStartingEquipmentAvailable());
		["classes", "background", "startingEquipmentAdded"].forEach(prop => this._parent._addHookBase(prop, hkStarting));
		hkStarting();

		return CharSheetUiUtil.getBox({
			label: "Equipment",
			eleControls: veT`<div class="ve-btn-group no-print">${btnStarting}${btnAdd}${btnAddCustom}</div>`,
			body: veT`<div class="ve-flex-col">
				<div class="ve-charsheet__inventory">
					${wrpCurrency}
					<div class="ve-flex-col ve-w-100 ve-min-w-0">${wrpItems}</div>
				</div>
				${dispSummary}
				${CharSheetUiUtil.getTextarea(this._parent, "notesEquipment", {placeholder: "Other equipment", clazz: "ve-charsheet__textarea--short"})}
			</div>`,
		});
	}

	_render_equipment_row (itemState, {isPinned = false} = {}) {
		const item = itemState.isCustom ? null : this._data.getItem(itemState);
		const iptQty = veT`<input class="ve-form-control ve-input-xs ve-text-center ve-charsheet__ipt-qty" title="Quantity" aria-label="${itemState.name.qq()} quantity">`;
		iptQty.vee.val(itemState.quantity ?? 1);
		iptQty.vee.onn("change", () => {
			const n = Math.round(Number(iptQty.vee.val()));
			if (!Number.isFinite(n)) return iptQty.vee.val(itemState.quantity ?? 1);
			this._parent.setItemQuantity(itemState.id, n);
		});
		const btnRemove = isPinned ? null : CharSheetUiUtil.getBtnRemove(`Remove ${itemState.name}`)
			.vee.onn("click", () => this._parent.removeItem(itemState.id));

		return veT`<div class="ve-charsheet__item-row ${itemState.isEquipped && itemState.quantity !== 0 ? "ve-charsheet__item-row--equipped" : ""}">
			<div class="ve-flex-v-center no-print">${this._getItemControls(itemState, item)}</div>
			<div class="ve-charsheet__item-name">${this._getItemName(itemState, item)}</div>
			${iptQty}
			${btnRemove}
		</div>`;
	}

	_getItemControls (itemState, item) {
		if (itemState.isCustom || itemState.quantity === 0) return `<span class="ve-charsheet__item-toggle-spacer"></span><span class="ve-charsheet__item-toggle-spacer"></span>`;
		const isEquippable = item && (item.weapon || item.armor || ["LA", "MA", "HA", "S", "M", "R"].includes(item.type?.split("|")[0]) || item.reqAttune || item.bonusAc || item.ability);
		const btnEquip = veT`<button class="ve-btn ve-btn-xxs ve-btn-default ve-charsheet__item-toggle ${itemState.isEquipped ? "ve-active" : ""}" title="${itemState.isEquipped ? "Equipped (click to unequip)" : "Not equipped (click to equip)"}" ${isEquippable ? "" : "disabled"}><span class="glyphicon glyphicon-hand-up"></span></button>`
			.vee.onn("click", () => this._parent.toggleItemEquipped(itemState.id));

		const btnAttune = item?.reqAttune
			? veT`<button class="ve-btn ve-btn-xxs ve-btn-default ve-charsheet__item-toggle ${itemState.isAttuned ? "ve-active" : ""}" title="${itemState.isAttuned ? "Attuned (click to end attunement)" : "Requires attunement (click to attune)"}"><span class="glyphicon glyphicon-link"></span></button>`
				.vee.onn("click", () => this._parent.toggleItemAttuned(itemState.id))
			: veT`<span class="ve-charsheet__item-toggle-spacer"></span>`;

		return [btnEquip, btnAttune];
	}

	_getItemName (itemState, item) {
		if (item) return CharSheetUiUtil.getEntityLinkHtml({tag: "item", name: item.name, source: item.source});
		if (!itemState.isCustom) return `${itemState.name.qq()} <span class="ve-muted">(not found)</span>`;

		const name = itemState.name || "Custom item";
		const entry = CharSheetHomebrew.getPreviewEntry({
			name,
			kind: "item",
			details: [itemState.weight ? `${itemState.weight} lb.` : null, itemState.valueGp ? `${itemState.valueGp} gp` : null],
			text: itemState.notes,
		});
		return CharSheetUiUtil.getHomebrewButton({name, entry, fnEdit: () => this._pEditCustomItem(itemState.id), isShowTag: true});
	}

	// endregion

	/* -------------------------------------------- */

	// region Homebrew

	async _pEditCustomAttack (id) {
		const attack = id ? this._parent.getCustomEntry("customAttacks", id) : null;
		const edited = await CharSheetUiModals.pEditAttack({attack});
		if (edited) this._parent.setCustomEntry("customAttacks", edited);
	}

	async _pEditCustomItem (id) {
		const itemState = id ? this._parent.getItemState(id) : null;
		const edited = await CharSheetUiModals.pEditItem({itemState});
		if (edited) this._parent.setCustomItem(edited);
	}

	async _pEditCustomFeature (id) {
		const feature = id ? this._parent.getCustomEntry("customFeatures", id) : null;
		const edited = await CharSheetUiModals.pEditFeature({feature});
		if (edited) this._parent.setCustomEntry("customFeatures", edited);
	}

	// endregion

	/* -------------------------------------------- */

	// region Resources

	_render_resources () {
		const wrpRows = veT`<div class="ve-flex-col"></div>`;
		const box = CharSheetUiUtil.getBox({label: "Limited Uses", body: wrpRows, clazz: "ve-charsheet__resources"});

		const hk = () => {
			const resources = this._derived.resources || [];
			wrpRows.vee.empty();
			resources.forEach(res => wrpRows.vee.appends(this._render_resourceRow(res)));
			box.vee.toggle(!!resources.length);
		};
		this._addHookDerived("resources", hk);
		hk();

		return box;
	}

	_render_resourceRow (res) {
		// Keep the feature UID intact when a resource has a different display name.
		const eleName = res.customId
			? CharSheetUiUtil.getHomebrewButton({name: res.name, entry: res.entry, fnEdit: () => this._pEditCustomFeature(res.customId)})
			: res.tag ? veT`${Renderer.get().render(res.tag)}`.vee.txt(res.name) : CharSheetUiUtil.getFeatureHtml(res);
		const rest = CharSheetResources.RECHARGE_TO_LABEL[res.recharge];
		const rechargeFull = CharSheetResources.RECHARGE_TO_FULL[res.recharge];
		const title = CharSheetUiUtil.getTitle([res.sourceLabel, rechargeFull]);

		let eleUses;
		if (res.max === Infinity) {
			eleUses = veT`<span class="ve-charsheet__resource-unlimited" title="Unlimited">\u221E</span>`;
		} else if (res.max <= CharSheetResources.BUBBLE_MAX && !res.isPool) {
			// Filled bubbles are the uses remaining
			const bubbles = [...new Array(res.max)].map((_, i) => {
				const isAvailable = i < res.remaining;
				return CharSheetUiUtil.getBubble({isActive: isAvailable, clazz: "ve-clickable ve-charsheet__bubble--resource", title: `${isAvailable ? "Available" : "Used"} (click to ${isAvailable ? "use" : "regain"})`})
					.vee.attr("aria-label", `${res.name} use ${i + 1} of ${res.max}`)
					.vee.onn("click", () => this._parent.setResourceSpent(res.id, isAvailable ? res.max - i : res.max - i - 1));
			});
			eleUses = veT`<div class="ve-flex-v-center ve-flex-wrap">${bubbles}</div>`;
		} else {
			const btnDown = veT`<button class="ve-btn ve-btn-xxs ve-btn-default no-print" title="Use one" aria-label="Use one ${res.name.qq()}" ${res.remaining > 0 ? "" : "disabled"}>\u2212</button>`
				.vee.onn("click", () => this._parent.setResourceSpent(res.id, res.spent + 1));
			const btnUp = veT`<button class="ve-btn ve-btn-xxs ve-btn-default no-print" title="Regain one" aria-label="Regain one ${res.name.qq()}" ${res.spent > 0 ? "" : "disabled"}>+</button>`
				.vee.onn("click", () => this._parent.setResourceSpent(res.id, res.spent - 1));
			const ipt = veT`<input class="ve-form-control ve-input-xs ve-text-center ve-charsheet__resource-ipt" inputmode="numeric" title="Remaining" aria-label="${res.name.qq()} remaining">`;
			ipt.value = res.remaining;
			ipt.addEventListener("change", () => {
				const n = Math.round(Number(ipt.value));
				if (!Number.isFinite(n)) return ipt.value = res.remaining;
				this._parent.setResourceSpent(res.id, res.max - Math.max(0, Math.min(res.max, n)));
			});
			eleUses = veT`<div class="ve-flex-v-center">${btnDown}${ipt}<span class="ve-small ve-mx-1">/ ${res.max}</span>${btnUp}</div>`;
		}

		const btnDie = res.die
			? veT`<button class="ve-charsheet__rollable ve-charsheet__resource-die" title="Roll ${res.die}">${res.die}</button>`
				.vee.onn("click", () => CharSheetUiUtil.pRoll({rollerName: this._getRollerName(), label: res.name, toRoll: `1${res.die}`}))
			: null;

		return veT`<div class="ve-charsheet__resource-row">
			<div class="ve-charsheet__resource-name">${eleName}</div>
			${btnDie}
			<div class="ve-charsheet__resource-uses">${eleUses}</div>
			<span class="ve-charsheet__resource-recharge" title="${title.qq()}">${rest ? Renderer.get().render(`{@quickref ${rest}||2}`) : "—"}</span>
		</div>`;
	}

	// endregion

	/* -------------------------------------------- */

	// region Pinned actions

	_render_pins () {
		let isAll = false;
		const btnAll = veT`<button class="ve-btn ve-btn-xs ve-btn-default" aria-pressed="false" title="Show all actions and features">All</button>`
			.vee.onn("click", () => {
				isAll = !isAll;
				btnAll.vee.attr("aria-pressed", `${isAll}`).vee.txt(isAll ? "Pinned" : "All");
				btnAll.title = isAll ? "Show only pinned actions" : "Show all actions and features";
				label.vee.txt(isAll ? "All Actions" : "Pinned Actions");
				hkRows();
			});
		const btnTiming = veT`<button class="ve-btn ve-btn-xs ve-btn-default" title="Change action timing">Timing</button>`
			.vee.onn("click", () => this._parent.combat.pEditTiming(this._parent.getPinnedActions({isAll})));
		const btnEdit = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-pushpin", title: "Choose pinned actions", text: "Edit Pins"})
			.vee.onn("click", async () => {
				await this._parent.pEditPins();
				btnEdit.focus({preventScroll: true});
			});
		const wrpRows = veT`<div class="ve-charsheet__pin-rows"></div>`;
		const wrpSlots = veT`<div class="ve-charsheet__pin-slots"></div>`;

		let hasSpell;
		const hkSlots = () => {
			const ixFocus = [...wrpSlots.querySelectorAll("button")].indexOf(document.activeElement);
			wrpSlots.vee.empty();
			if (!hasSpell) return;
			const trackers = Array.from({length: 9}, (_, i) => this._spells.getSlotTrackers(i + 1, {isCompact: true})).flat();
			if (!trackers.length) return;
			wrpSlots.append(veT`<b>Spell Slots</b>`, ...trackers);
			if (~ixFocus) wrpSlots.querySelectorAll("button")[ixFocus]?.focus({preventScroll: true});
		};
		const hkRows = () => {
			const pins = this._parent.getPinnedActions({isAll});
			btnTiming.vee.toggle(!!pins.length);
			hasSpell = pins.some(it => it.spell);
			wrpRows.vee.empty();
			if (!pins.length) wrpRows.vee.appends(veT`<span class="ve-muted ve-small">Pin attacks, spells, items or features here.</span>`);
			for (const [timing, title] of Object.entries(CharSheetCombat.TIMINGS)) {
				const group = pins.filter(it => it.timing === timing);
				if (!group.length) continue;
				wrpRows.append(veT`<h4 class="ve-charsheet__pin-timing">${title}</h4>`);
				for (const pin of group) {
					const row = this._render_pin(pin);
					wrpRows.append(pin.spell ? veT`<div class="ve-charsheet__pin-cast">${row}${this._parent.combat.getCastButton(pin.spell)}</div>` : row);
				}
			}
			hkSlots();
		};
		["attacks", "spells", "resources", "features", "spellcasting", "castBlockReason"].forEach(prop => this._addHookDerived(prop, hkRows));
		["items", "pinnedActions", "actionTimings", "spellSlotsSpent", "pactSlotsSpent", "arcanumSpent"].forEach(prop => this._parent._addHookBase(prop, hkRows));
		hkRows();

		const box = CharSheetUiUtil.getBox({
			label: "Pinned Actions",
			isLabelTop: true,
			eleControls: veT`<div class="ve-btn-group">${btnAll}${btnTiming}${btnEdit}</div>`,
			body: veT`<div>${wrpRows}${wrpSlots}</div>`,
			clazz: "ve-charsheet__pins no-print",
		});
		const label = box.vee.find(".ve-charsheet__box-label-text");
		return box;
	}

	_render_pin ({attack, item, resource, spell, feature}) {
		if (attack) return this._render_attackRow(attack, {isPinned: true});
		if (item) return this._render_equipment_row(item, {isPinned: true});
		if (resource) return this._render_resourceRow(resource);
		if (spell) {
			const times = spell.isCustom ? [] : this._data.getSpell(spell)?.time || [];
			const time = times.filter(it => !["action", "bonus", "reaction"].includes(it.unit)).map(it => Parser.spTimeToShort(it)).join(" / ");
			return veT`<div class="ve-charsheet__pin-spell">
				<div>
					${this._spells.getSpellName(spell)}
					${time ? `<span class="ve-small ve-muted">${time.qq()}</span>` : null}
					${spell.isPrepared ? null : `<span class="ve-small ve-muted">Unprepared</span>`}
				</div>
				<span>${spell.level ? Parser.getOrdinalForm(spell.level) : "Cantrip"}</span>
			</div>`;
		}

		const name = feature.customId
			? CharSheetUiUtil.getHomebrewButton({name: feature.name, entry: feature.entry, fnEdit: () => this._pEditCustomFeature(feature.customId)})
			: CharSheetUiUtil.getFeatureHtml(feature);
		return veT`<div class="ve-split-v-center">
			<span>${name}</span>
			<span class="ve-muted ve-small ve-ml-1">${(feature.sourceLabel || "").qq()}</span>
		</div>`;
	}

	// endregion

	/* -------------------------------------------- */

	// region Personality and features

	static _PERSONALITY_META = [
		{prop: "personalityTraits", label: "Personality Traits", re: /personality trait/i},
		{prop: "ideals", label: "Ideals", re: /ideal/i},
		{prop: "bonds", label: "Bonds", re: /bond/i},
		{prop: "flaws", label: "Flaws", re: /flaw/i},
	];

	/** Rows of a background's "Suggested Characteristics" table, e.g. its d8 personality traits. */
	_getBackgroundCharacteristics (re) {
		const bg = this._state.background ? this._data.getBackground(this._state.background) : null;
		if (!bg) return [];

		let out = [];
		const walk = ent => {
			if (!ent || typeof ent !== "object" || out.length) return;
			if (ent instanceof Array) return ent.forEach(walk);
			if (ent.type === "table" && ent.colLabels?.length >= 2 && re.test(Renderer.stripTags(`${ent.colLabels[1]}`))) {
				out = (ent.rows || []).map(row => Renderer.stripTags(`${row[1] ?? ""}`)).filter(Boolean);
				return;
			}
			if (ent.entries) walk(ent.entries);
		};
		walk(bg.entries);
		return out;
	}

	_render_personality () {
		const boxes = this.constructor._PERSONALITY_META.map(({prop, label, re}) => {
			const btnRoll = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-random", title: `Roll a suggestion from your background`, clazz: "ve-btn-default ve-btn-xxs"})
				.vee.onn("click", () => {
					const rows = this._getBackgroundCharacteristics(re);
					if (!rows.length) return JqueryUtil.doToast({type: "warning", content: "Your background has no suggestions for this. Choose a background first."});
					const row = rows[RollerUtil.randomise(rows.length) - 1];
					this._state[prop] = [this._state[prop], row].filter(Boolean).join("\n");
				});
			const hk = () => btnRoll.vee.toggle(!!this._getBackgroundCharacteristics(re).length);
			this._parent._addHookBase("background", hk);
			hk();

			return CharSheetUiUtil.getBox({
				label,
				eleControls: btnRoll,
				body: CharSheetUiUtil.getTextarea(this._parent, prop, {clazz: "ve-charsheet__textarea--short"}),
				clazz: "ve-charsheet__box--white",
			});
		});
		const fields = veT`<div class="ve-charsheet__box--gray ve-charsheet__collapsed" id="charsheet-personality-fields">${boxes}</div>`;
		const btn = veT`<button class="ve-charsheet__fold no-print" aria-expanded="false" aria-controls="charsheet-personality-fields">
			<span class="ve-caret" aria-hidden="true"></span> Personality, Ideals, Bonds &amp; Flaws
		</button>`.vee.onn("click", () => btn.vee.attr("aria-expanded", `${!fields.classList.toggle("ve-charsheet__collapsed")}`));
		return veT`<div class="ve-charsheet__personality">${btn}${fields}</div>`;
	}

	_render_features () {
		const wrpList = veT`<div class="ve-flex-col ve-charsheet__features"></div>`;

		const hk = () => {
			const groups = [
				{name: "Racial Traits", source: this._derived.raceName, features: []},
				{name: "Class Features", features: []},
				{name: "Background", source: this._derived.backgroundName, features: []},
				{name: "Feats", features: []},
				{name: "Homebrew", features: []},
			];
			this._derived.features.forEach(f => {
				if (f.customId) return groups[4].features.push(f);
				if (f.tag?.startsWith("{@feat ")) return groups[3].features.push(f);
				if (f.tag) return groups[1].features.push(f);
				if (f.sourceLabel?.startsWith("Background:")) return groups[2].features.push(f);
				groups[0].features.push(f);
			});

			wrpList.vee.empty();
			groups
				.filter(it => it.features.length)
				.forEach(({name, source, features}) => {
					const rows = features.map(f => {
						if (!f.customId) {
							const label = source || f.sourceLabel === "Feat" ? null : f.sourceLabel;
							return veT`<div class="ve-charsheet__feature ${f.isSub ? "ve-charsheet__feature--sub" : ""}">
								${CharSheetUiUtil.getFeatureHtml(f)}
								${label ? `<span class="ve-muted ve-small">${label.qq()}</span>` : null}
							</div>`;
						}

						const btnEdit = CharSheetUiUtil.getHomebrewButton({name: f.name, entry: f.entry, fnEdit: () => this._pEditCustomFeature(f.customId)});
						const btnRemove = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-trash", title: `Remove ${f.name}`, clazz: "ve-charsheet__remove ve-btn-xxs ve-ml-auto"})
							.vee.onn("click", () => this._parent.removeCustomEntry("customFeatures", f.customId));
						return veT`<div class="ve-charsheet__feature ve-flex-v-center">${btnEdit}${btnRemove}</div>`;
					});
					wrpList.vee.appends(veT`<div class="ve-charsheet__features-group">
						<div class="ve-charsheet__features-head">${name}${source ? ` · ${source.qq()}` : ""}</div>
						${rows}
					</div>`);
				});
		};
		this._addHookDerived("features", hk);
		hk();

		const btnAddCustom = CharSheetUiUtil.getBtnIcon({icon: "glyphicon glyphicon-plus", title: "Add a homebrew feature", clazz: "ve-btn-default ve-btn-xxs", text: "Feature"})
			.vee.onn("click", () => this._pEditCustomFeature(null));

		return CharSheetUiUtil.getBox({
			label: "Features &amp; Traits",
			eleControls: btnAddCustom,
			body: veT`<div class="ve-flex-col">
				${wrpList}
				${CharSheetUiUtil.getTextarea(this._parent, "notesFeatures", {placeholder: "Other features"})}
			</div>`,
			clazz: "ve-charsheet__box--grow",
		});
	}

	// endregion
}
