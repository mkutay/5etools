# Character sheet design

The [character sheet](charsheet.html) should work for both character creation and play. A player should be able to roll an attack, check a rule, spend a resource and take damage without leaving the Character tab. Borrow the convenient actions from D&D Beyond, keep the visual language of 5etools and preserve the familiar order of a paper sheet.

## Starting point

The builder already supports multiple characters, multiclassing, ability generation, starting equipment, homebrew, leveling and unfinished choices. The sheet calculates stats, rolls dice, tracks rests, counts limited uses and manages spells by class. The main friction during play is finding a few frequently used actions across long lists and separate tabs.

For example, a Life cleric might repeatedly check Bless, Healing Word and Channel Divinity. Those entries should fit beside hit points, with the same rules previews and counters as their full lists. A fighter should be able to use the same space for a weapon, Second Wind and a potion.

## Step 1 — Compact sheet and pinned actions

Use the site's small buttons, linked names, hover previews, thin dividers and tabular numbers. Keep the existing four tabs. The default Character view should look like this on a desktop.

| Left | Center | Right |
| --- | --- | --- |
| Abilities, inspiration and proficiency | Armor class, initiative and speed | Pinned actions and relevant spell slots |
| Saving throws and skills | HP, hit dice, death saves and rests | Personality, ideals, bonds and flaws |
| Passive scores, proficiencies and languages | Limited uses, attacks and equipment | Features and traits |

- **Identity.** Put name, classes and levels, race, background and XP in a compact header. Edit expands the existing fields, including player name, alignment, XP and level-up controls. Keep the reminder for unfinished choices.
- **Personality.** Collapse the four writing areas together by default. Expanding them restores the text and background suggestion buttons. Keep all four fields on paper.
- **Pins.** Offer a searchable Edit Pins picker for the active character's attacks, spells, items and features. Allow an empty selection. Show roll buttons for attacks, casting times and levels for spells, and existing item and limited-use controls where applicable. A damaging cantrip or equipped weapon should only need one pin. A pin is a shortcut to a live entry.
- **Slots.** When a spell is pinned, expose the existing manual trackers, including Pact Magic and Mystic Arcanum when available. Keep the same spent/available conventions as the Spells tab. Casting, automatic spending and concentration belong to step 2.
- **Responsive layout.** Use two columns at tablet widths. On phones put combat and pins first, with room to tap controls and wrap long names. Keep editing and rolling accessible by keyboard and support night mode.
- **Print.** Print the full identity, personality fields and original lists even when collapsed. Exclude pins and other screen controls. Preserve the Character, Spells and Details page breaks.

### Data and behavior

Keep character choices in `CharSheetUi` and calculations in `CharSheetCalc`. Store only a list of pin keys per character. Reuse item, spell and custom entry IDs, and stable rules references for built-in features. Resolve keys against the current sheet. Ignore unavailable entries and never render a saved key as markup. Reuse the original roll, inventory, slot and resource handlers so edits, rests and recalculations stay synchronized.

Existing saves start with no pins. Browser autosave, duplication and JSON import/export carry the selection. Opening a disclosure is a display preference and should never change a character's game statistics.

### Acceptance checks

1. Open an older save. Edit the identity and personality, collapse both, switch characters and return. Verify the values and print with both sections closed.
2. Pin a weapon and a cantrip. Change a relevant ability, unequip the weapon and re-equip it. Confirm the rows and rolls reflect the character's current stats.
3. Pin a prepared spell, a granted spell and a limited-use feature. Mark slots and uses from either view and verify the corresponding tracker and rest behavior. Check a noncaster and a multiclass caster.
4. Cancel a pin edit, clear the selection, reload, duplicate and round-trip a JSON export. Check that missing content leaves no broken control.
5. Check phone, tablet and desktop widths in both themes. Verify that long names wrap, keyboard controls work and the page has no horizontal scrolling.

## Step 2 — Combat automation

- Let the player cast from a pinned row or the spellbook. Offer eligible slot levels, Pact Magic and applicable free uses. Show the cost before committing and support correcting a misclick.
- Track the active concentration spell, confirm replacements, offer an End action and prompt for a concentration save after damage.
- Track conditions and exhaustion with rule previews. Add temporary effects such as Bless, Mage Armor, Haste and Rage with a visible source, duration and removal control. Include each effect in the relevant calculation breakdown.
- Group actions, bonus actions and reactions by timing. Keep passive features available. Allow manual corrections for homebrew and effects the rules engine cannot determine.

## Step 3 — Connect the rest of 5etools

Let the player send a spell or item from its reference page to a chosen character, check feat prerequisites, and load saved characters into the DM Screen initiative tracker. Use the bestiary for companions, familiars and Wild Shape. Transformations must preserve the original character and offer a way to revert.

## Further work

| Area | Direction |
| --- | --- |
| Build | Explain missing choices and equipment conflicts, preview prerequisites and keep reversible level-up history. |
| Inventory | Add a dedicated tab when containers and nested weight calculations justify it. Keep equipped items and a summary on Character. |
| Spells | Keep full spellbook management, preparation, casting and slot tracking together. |
| Details | Retain appearance, backstory and allies. Consider campaign notes for quests, NPCs, locations and sessions. |
| Sharing | Explore read-only snapshots with explicit control over included notes. Keep local saves private by default. |
