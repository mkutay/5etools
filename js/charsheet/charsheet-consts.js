export class CharSheetConsts {
	static STORAGE_KEY_CHARACTERS = "characters";
	static STORAGE_KEY_ACTIVE_ID = "activeId";
	static STORAGE_KEY_PENDING_CHARACTER = "pendingCharacter";

	static FILE_TYPE = "charsheet";

	/** Sources enabled for a fresh character. More books can be enabled per-character from the sheet. */
	static SOURCES_DEFAULT = [Parser.SRC_PHB];

	static LEVEL_MAX = 20;
	static ABILITY_SCORE_MAX = 20;
	static ABILITY_SCORE_DEFAULT = 10;
	static ATTUNEMENT_MAX = 3;

	static STANDARD_ARRAY = [15, 14, 13, 12, 10, 8];

	static POINT_BUY_BUDGET = 27;
	static POINT_BUY_COSTS = {
		8: 0,
		9: 1,
		10: 2,
		11: 3,
		12: 4,
		13: 5,
		14: 7,
		15: 9,
	};

	static ABILITY_METHOD_MANUAL = "manual";
	static ABILITY_METHOD_ARRAY = "array";
	static ABILITY_METHOD_POINT_BUY = "pointbuy";
	static ABILITY_METHOD_ROLLED = "rolled";
	static ABILITY_METHODS = [
		this.ABILITY_METHOD_MANUAL,
		this.ABILITY_METHOD_ARRAY,
		this.ABILITY_METHOD_POINT_BUY,
		this.ABILITY_METHOD_ROLLED,
	];
	static ABILITY_METHOD_TO_FULL = {
		[this.ABILITY_METHOD_MANUAL]: "Manual",
		[this.ABILITY_METHOD_ARRAY]: "Standard Array",
		[this.ABILITY_METHOD_POINT_BUY]: "Point Buy",
		[this.ABILITY_METHOD_ROLLED]: "Roll (4d6, drop lowest)",
	};

	static HP_METHOD_AVERAGE = "average";
	static HP_METHOD_ROLLED = "rolled";

	/** Skills, ordered as on the printed character sheet. */
	static SKILLS = Object.keys(Parser.SKILL_TO_ATB_ABV).sort(SortUtil.ascSortLower);

	static PROF_NONE = 0;
	static PROF_HALF = 0.5;
	static PROF_FULL = 1;
	static PROF_EXPERTISE = 2;

	/** "Multiclass Spellcaster: Spell Slots per Spell Level" (PHB p. 165), indexed by caster level - 1. */
	static SPELL_SLOTS_BY_CASTER_LEVEL = [
		[2, 0, 0, 0, 0, 0, 0, 0, 0],
		[3, 0, 0, 0, 0, 0, 0, 0, 0],
		[4, 2, 0, 0, 0, 0, 0, 0, 0],
		[4, 3, 0, 0, 0, 0, 0, 0, 0],
		[4, 3, 2, 0, 0, 0, 0, 0, 0],
		[4, 3, 3, 0, 0, 0, 0, 0, 0],
		[4, 3, 3, 1, 0, 0, 0, 0, 0],
		[4, 3, 3, 2, 0, 0, 0, 0, 0],
		[4, 3, 3, 3, 1, 0, 0, 0, 0],
		[4, 3, 3, 3, 2, 0, 0, 0, 0],
		[4, 3, 3, 3, 2, 1, 0, 0, 0],
		[4, 3, 3, 3, 2, 1, 0, 0, 0],
		[4, 3, 3, 3, 2, 1, 1, 0, 0],
		[4, 3, 3, 3, 2, 1, 1, 0, 0],
		[4, 3, 3, 3, 2, 1, 1, 1, 0],
		[4, 3, 3, 3, 2, 1, 1, 1, 0],
		[4, 3, 3, 3, 2, 1, 1, 1, 1],
		[4, 3, 3, 3, 3, 1, 1, 1, 1],
		[4, 3, 3, 3, 3, 2, 1, 1, 1],
		[4, 3, 3, 3, 3, 2, 2, 1, 1],
	];

	static CASTER_PROGRESSION_PACT = "pact";

	/** Tool groups used by "any X" tool proficiency choices. */
	static TOOLS_ARTISAN = [
		"alchemist's supplies",
		"brewer's supplies",
		"calligrapher's supplies",
		"carpenter's tools",
		"cartographer's tools",
		"cobbler's tools",
		"cook's utensils",
		"glassblower's tools",
		"jeweler's tools",
		"leatherworker's tools",
		"mason's tools",
		"painter's supplies",
		"potter's tools",
		"smith's tools",
		"tinker's tools",
		"weaver's tools",
		"woodcarver's tools",
	];
	static TOOLS_GAMING_SET = [
		"dice set",
		"dragonchess set",
		"playing card set",
		"three-dragon ante set",
	];
	static TOOLS_MUSICAL_INSTRUMENT = [
		"bagpipes",
		"drum",
		"dulcimer",
		"flute",
		"horn",
		"lute",
		"lyre",
		"pan flute",
		"shawm",
		"viol",
	];
	static TOOLS_OTHER = [
		"disguise kit",
		"forgery kit",
		"herbalism kit",
		"navigator's tools",
		"poisoner's kit",
		"thieves' tools",
		"vehicles (land)",
		"vehicles (water)",
	];
	static TOOLS_ALL = [
		...this.TOOLS_ARTISAN,
		...this.TOOLS_GAMING_SET,
		...this.TOOLS_MUSICAL_INSTRUMENT,
		...this.TOOLS_OTHER,
	].sort(SortUtil.ascSortLower);

	static ARMOR_PROFS = ["light", "medium", "heavy", "shield"];
	static WEAPON_PROFS = ["simple", "martial"];

	static ALIGNMENTS = [
		"Lawful Good",
		"Neutral Good",
		"Chaotic Good",
		"Lawful Neutral",
		"Neutral",
		"Chaotic Neutral",
		"Lawful Evil",
		"Neutral Evil",
		"Chaotic Evil",
	];

	static CHOICE_TYPE_ABILITY = "ability";
	static CHOICE_TYPE_SKILL = "skill";
	static CHOICE_TYPE_EXPERTISE = "expertise";
	static CHOICE_TYPE_SAVE = "save";
	static CHOICE_TYPE_LANGUAGE = "language";
	static CHOICE_TYPE_TOOL = "tool";
	static CHOICE_TYPE_SKILL_TOOL_LANGUAGE = "skillToolLanguage";
	static CHOICE_TYPE_WEAPON = "weapon";
	static CHOICE_TYPE_ARMOR = "armor";
	static CHOICE_TYPE_FEAT = "feat";
	static CHOICE_TYPE_SPELL = "spell";
	static CHOICE_TYPE_SPELL_SET = "spellSet";
	static CHOICE_TYPE_SPELLCASTING_ABILITY = "spellcastingAbility";
	static CHOICE_TYPE_ASI = "asi";
	static CHOICE_TYPE_OPTIONAL_FEATURE = "optionalFeature";
	static CHOICE_TYPE_SUBCLASS = "subclass";

	static CHOICE_TYPE_TO_FULL = {
		[this.CHOICE_TYPE_ABILITY]: "Ability Score",
		[this.CHOICE_TYPE_SKILL]: "Skill",
		[this.CHOICE_TYPE_EXPERTISE]: "Expertise",
		[this.CHOICE_TYPE_SAVE]: "Saving Throw",
		[this.CHOICE_TYPE_LANGUAGE]: "Language",
		[this.CHOICE_TYPE_TOOL]: "Tool",
		[this.CHOICE_TYPE_SKILL_TOOL_LANGUAGE]: "Skill, Tool, or Language",
		[this.CHOICE_TYPE_WEAPON]: "Weapon",
		[this.CHOICE_TYPE_ARMOR]: "Armor",
		[this.CHOICE_TYPE_FEAT]: "Feat",
		[this.CHOICE_TYPE_SPELL]: "Spell",
		[this.CHOICE_TYPE_SPELL_SET]: "Spell List",
		[this.CHOICE_TYPE_SPELLCASTING_ABILITY]: "Spellcasting Ability",
		[this.CHOICE_TYPE_ASI]: "Ability Score Improvement",
		[this.CHOICE_TYPE_OPTIONAL_FEATURE]: "Option",
		[this.CHOICE_TYPE_SUBCLASS]: "Subclass",
	};

	static ASI_MODE_ASI = "asi";
	static ASI_MODE_FEAT = "feat";
}
