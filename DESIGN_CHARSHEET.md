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

### Playing a turn

Use **All** in Pinned Actions to find entries outside the current selection. **Timing** changes a row's group for this character. **Auto** restores the casting time from the spell data or the default for the attack or feature. Features without a clear timing appear under Other.

Choose **Cast** on either tab. The dialog lists the available ways to pay and rechecks the selected cost on confirmation. Eligible rituals, cantrips and at-will spells can be cast without a slot. A grant with its own counter spends a use. Grants that refer to an unspecified resource ask the player to spend it manually. Manual slot and use controls remain available. **Undo** restores the previous cost, concentration and linked effects of the last cast. Editing an affected counter or effect, resting, switching characters or reloading clears that undo.

Concentration belongs to the caster. Effects belong to the recipient. Casting Haste on an ally starts concentration. Checking **Apply Haste to my character** also changes this sheet's AC, speed and Dexterity saves. Replacing concentration requires confirmation and removes any linked effect. To receive Haste from someone else, use **Effect** and enter the caster's name.

Damage queues one Constitution save per hit, including hits absorbed by temporary HP. The DC is 10 or half the damage rounded down, whichever is higher. Use **Roll CON**, **Pass** or **Fail**. A failed save, incapacitation or dropping to zero HP ends concentration. **End** dismisses it voluntarily.

### Rules and manual adjustments

Use the fork's 2014 rules. **Conditions** links to rule previews and tracks exhaustion. Apply predictable changes such as reduced movement, disadvantage from poison and the reduced HP maximum. Cancel opposing sources of advantage and disadvantage. Shift, Ctrl and Alt request advantage, disadvantage and a straight roll respectively. Leave situational decisions such as line of sight, target selection and damage resistance to the player.

| Effect | Changes on this sheet |
| --- | --- |
| Bless | Add 1d4 to attacks and saving throws, including concentration and death saves. |
| Mage Armor | Consider 13 + Dexterity as a base AC option while unarmored. |
| Haste | Double speed, add 2 AC and grant advantage on Dexterity saves. The player tracks the extra action and the turn after Haste ends. |
| Rage | Offer to spend a use. End concentration and prevent casting. Outside heavy armor, grant advantage on Strength checks and saves, add damage to eligible melee attacks and list physical resistances. |
| Custom | Apply a signed adjustment to AC, speed, initiative, weapon attacks or damage, skills or saving throws. Reapplying the same source and target updates the value. |

Durations are reminders. The player removes expired effects during play. A short rest clears the standard one-minute effects and known short concentration spells. A long rest clears concentration and temporary effects. Adjust exhaustion after a qualifying rest. Printed stats include active bonuses and a short summary of their sources.

Store conditions, exhaustion, effects, the concentration spell with pending saves and timing overrides on each character. Default missing fields for older saves. Keep undo in memory. `CharSheetCombat` defines the rules, `CharSheetCalc` computes the resulting stats and roll modifiers, and `CharSheetUiCombat` connects both tabs to the same state.

### Acceptance checks

1. Cast Bless on yourself using a higher-level slot. Cancel a replacement, then confirm it and undo. Verify the original spell, effect and counters on both tabs.
2. Take two hits, reload, pass the first save and fail the second. Check that an ally's effect survives. Repeat with temporary HP and with a hit that drops the character to zero.
3. Use Pact Magic, Mystic Arcanum and a daily grant on a multiclass character. Check both rest types and verify that a depleted option disappears.
4. Combine Haste and exhaustion, then remove each. Verify the breakdowns, roll modifiers and printed summary. Change a custom action's timing and round-trip the character through JSON.

## Step 3 — Connect the rest of 5etools

Let the player send a spell or item from its reference page to a chosen character, check feat prerequisites, and load saved characters into the DM Screen initiative tracker. Use the bestiary for companions, familiars and Wild Shape. Transformations must preserve the original character and offer a way to revert.

### Reference pages

Use the person icon beside the existing stat block controls. The picker lists saved characters in this browser and starts with the active character. Choosing another recipient leaves the open sheet on its current character.

| Page | What happens on confirmation |
| --- | --- |
| Spells | Add a spellbook entry. Choose the class when several classes can cast. Keep the existing preparation rules and skip duplicate learned spells. |
| Items | Add one to the existing stack or create an unequipped, unattuned item. Pick a specific variant when the page describes a group or template. |
| Feats | Review prerequisites before adding an extra feat. Preserve ability score improvement choices. |
| Bestiary | Save the original creature as a companion, familiar or Wild Shape form. Scaling applied in the bestiary stays on that page. |

The Build tab checks feat prerequisites when choosing a feat and offers **Check** on existing feats. Rechecking uses the character's normal form and excludes the feat's own benefits. The checker evaluates alternatives, ability thresholds, levels, classes, races, backgrounds, spellcasting, proficiencies and prior feats. The player decides campaign restrictions, variants and unfamiliar requirements. **Add Anyway** supports table rulings.

### Creatures and Wild Shape

On Character, **+ Creature** opens a searchable bestiary. **View** shows the stat block with rollable actions. A familiar or companion has its own HP field. Forms keep a small snapshot of the creature's combat stats so a saved transformation can resume after a reload.

**Transform** previews HP, AC, common druid level and movement restrictions, and the cost when Wild Shape uses are available. The player confirms the form and can track its cost manually. While transformed, use the creature's physical scores, movement, AC and HP. Keep the character's mental scores, compare skill and save bonuses, and access the creature's actions above the combat boxes. Assume equipment merges into the form. Adjudicate special traits, form eligibility, alternate equipment choices and duration at the table.

**Revert** restores the normal sheet. Damage consumes temporary HP first, then form HP. At zero form HP, revert and carry any excess damage to the character. A single hit prompts at most one concentration save. Unconsciousness and a long rest also end the form.

### DM Screen and storage

In the initiative tracker, **Add Saved Characters** appends the selected players. Copy current and maximum HP and fill matching configured stat columns. Respect the tracker's wound direction and initiative roll setting. An active form contributes its current stats. Tracker edits stay in the encounter. The tracker receives no character notes, backstory or save IDs.

Reference pages and the tracker use the existing browser-local character list. Reference writes read the latest saved version and notify open sheet tabs. The sheet merges unrelated edits and newly received entries when saving. Use browser locks where available. Avoid editing the same field simultaneously in multiple tabs.

### Acceptance checks

1. Keep a sheet open and send a spell to the active character and an item to a second character. Edit HP, switch and reload. Check that both transfers survive. Repeat an item, cancel another transfer and try adding a duplicate spell.
2. Check an unmet ability requirement. Cancel, then override it and recheck on Build. Test a feat with alternative requirements and one that depends on a campaign ruling.
3. Give a familiar its own HP. Transform into a wolf, open its actions, take damage, reload and revert. Repeat with excess damage and confirm that the original scores, gear, HP and resource counts are correct.
4. Import two saved characters into the tracker. Change a player's HP there and reload the character sheet. Verify its HP is unchanged.

## Further work

| Area | Direction |
| --- | --- |
| Build | Explain missing choices and equipment conflicts, preview prerequisites and keep reversible level-up history. |
| Inventory | Add a dedicated tab when containers and nested weight calculations justify it. Keep equipped items and a summary on Character. |
| Spells | Keep full spellbook management, preparation, casting and slot tracking together. |
| Details | Retain appearance, backstory and allies. Consider campaign notes for quests, NPCs, locations and sessions. |
| Sharing | Explore read-only snapshots with explicit control over included notes. Keep local saves private by default. |
