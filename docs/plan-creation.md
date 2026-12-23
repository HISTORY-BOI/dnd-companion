# Plan: character creation dialog (#37)

Status: done (phases 1–6) · Roadmap: #37 · Rules: PHB 2024 chapter 2 (pp. 34–43), class "Core
Traits" boxes in chapter 3, species and backgrounds in chapter 4.

## Why

Today a new character is a blank sheet plus four buttons (Add species traits, Apply background,
Add class features, item quick-picks). Everything else — ability scores, skill choices,
languages, HP, AC, starting equipment — is typed by hand, and nothing checks it against the
rules. The Finarfin coherency check showed what slips through (missing proficiencies, a missing
language, Alert's bonus off by one, no record of the background). A guided dialog that follows
the book's five steps fills every field and checks each choice as it is made.

## Goals / non-goals

- **Goal:** create a rules-complete character in one flow, for level 1 and (phase 4) higher
  starting levels; every number on the finished sheet traceable to a choice.
- **Goal:** the builder is a pure function `buildCharacter(draft) → character`, so it is testable
  without the UI — and Finarfin can be rebuilt from his choices as a coherency test.
- **Goal:** nothing is stored until **Create**; Cancel leaves no trace. "Blank character" stays
  available for homebrew.
- **Non-goal:** class *features* for the seven classes that aren't in `CLASS_LIBRARY` yet
  (Barbarian, Bard, Druid, Fighter, Monk, Sorcerer, Warlock). Their core traits work; the
  dialog says the features must be added by hand (roadmap #24).
- **Non-goal:** DM-side tools (XP tracking, magic-item rolls). The "Starting Equipment at Higher
  Levels" table (p. 43) is shown as guidance, not rolled.

## The flow (one sheet, steps with Back / Next, progress at the top)

| # | Step | Choices | Checked against |
|---|---|---|---|
| 0 | **Start** | name, starting level (1–20) | — |
| 1 | **Class** (p. 34) | class; subclass if level ≥ 3; *N* skills from the class list; starting equipment A or B (gold) | exact skill count; skills from the list |
| 2 | **Background** (p. 36) | background; equipment A or 50 GP; the Origin feat's own choice (e.g. Magic Initiate's spell list) | — |
| 3 | **Species** (p. 37) | species; size where offered; lineage/ancestry (Elf, Gnome, Tiefling, Dragonborn, Goliath); Human: Skillful skill + Versatile Origin feat | one lineage |
| 4 | **Languages** (p. 37) | Common + 2 Standard; class extras (Rogue: Thieves' Cant + 1 more) | count, no duplicates |
| 5 | **Ability scores** (p. 38) | method: Standard Array (with the book's per-class suggestion), Point Cost (27 points), or 4d6 drop lowest (app dice, logged); then the background's +2/+1 or +1/+1/+1 | array used once; points ≤ 27, scores 8–15; bonus only on the background's three abilities; max 20 |
| 6 | **Higher levels** (phase 4) | per level from 2: HP average or rolled, subclass at 3, ASI (+2 / +1+1) or a feat at 4/8/12/16/19, class choices (e.g. Rogue Expertise at 6) | via `levelUpPreview()`; feat prerequisites |
| 7 | **Alignment & details** (pp. 39–40) | alignment (9 + unaligned), portrait, backstory prompts into Notes | — |
| 8 | **Review** | read-only preview of the finished sheet: HP (max die + CON at level 1), AC from the chosen armor, Initiative, saves, skills, attacks from the starting weapons, spell slots, languages, coins; warnings | everything above, once more |

The draft lives in `UI.creation` while the dialog is open; Back keeps all choices. Changing an
earlier step that invalidates a later one (another class → different skill list) clears only
the affected choices and marks that step again.

## Data to add (phase 1)

Nothing below exists yet in machine-readable form; each gets a `page` and goes through
`tools/find-pages.py` / `tests/dump-data.js` like the other libraries.

- **`CLASS_CORE`** — all 12 classes' Core Traits boxes: skill count + list, weapon and armor
  training, tool proficiencies, starting equipment A / B (items + GP, mapped to
  `WEAPON_LIBRARY` / `ARMOR_LIBRARY` names where possible), Level 1 Hit Points, plus the
  level-1 spellcasting numbers (cantrips, prepared spells). `CLASS_INFO` (hit die, saves,
  primary) is reused, not duplicated.
- **`STANDARD_ARRAY_BY_CLASS`** (p. 38) and **`POINT_COSTS`** (8→0 … 13→5, 14→7, 15→9).
- **Lineage choices** for species — structured versions of what the trait text says today
  (e.g. Wood Elf: Speed 35, Druidcraft; Longstrider at 3, Pass without Trace at 5, each a
  free cast 1/Long Rest — exactly Finarfin's setup). Missing lineage spells get added to
  `SPELL_LIBRARY`.
- **`ALIGNMENTS`**.

Transcription follows CLAUDE.md: `pdftotext` per page, then every table checked against the
page image.

## Code structure

- **Pure helpers first (phase 2):** `addSpecies`, `addBackground`, `addClassFeatures` currently
  use `currentChar()`, `renderEdit()` and `alert()`. Split each into a pure
  `applyX(ch, …, choices)` used by both the Edit buttons and the builder.
- **`buildCharacter(draft)`** → a complete v7 character (`source` on everything, `saveProfs`
  from the class, `equipment` with `prof` on trained tools, `languages`, `coins`, `armorName`
  + `ac` via `computeAC`, starting weapons via `weaponAction`, `maxHp`, `state.hp`).
- **`validateDraft(draft)`** → per-step `{ ok, problems[] }`; drives the step badges and the
  Next button.
- **UI (phase 3):** one `renderCreation()` in the existing sheet modal (`showModal`), steps as
  sections; **＋ New character** opens it, with "Blank character" as the second option.

## Tests

- Unit: standard array / point cost / 4d6 validation; background bonus rules; skill count and
  list; language count; AC/HP at level 1 for every class with option A equipment.
- **Finarfin rebuild:** feed his choices (Rogue 5 Assassin, his background, Wood Elf, his
  languages and scores) into `buildCharacter` and compare against his export — every
  difference is either a choice he changed by hand or a bug.
- UI smoke: walk all steps for one class, Back keeps choices, Cancel leaves `DB` unchanged.
- The sheet fixture stays green (no existing number may change).

## Phases (each its own commit)

1. **Data** ✅ — `CLASS_CORE` (12 classes), array / point tables, lineage choices, alignments;
   page refs; dump.
   *As built:* all 12 Core Traits boxes and the Elf/Tiefling/Dragonborn tables read off the page
   images. Lineage choices live in their own `SPECIES_CHOICES` map (the trait cards in
   `SPECIES_LIBRARY` stay untouched). Level-1 class choices (Divine/Primal Order, Fighting Style,
   an Invocation) are text options for now. Added Faerie Fire and Hellish Rebuke (lineage
   spells); the spell picker's class filter now comes from the library, so Bard/Warlock appear.
   No "Unaligned": the PHB lists nine alignments for characters.
2. **Pure builder** ✅ — `applyX` refactor, `buildCharacter`, `validateDraft`, unit tests, the
   Finarfin rebuild.
   *As built:* the draft also carries `levels` (ASI/feat per ASI level, so a level-5 character
   can be built now — phase 4 only adds the UI) and `hp` (average or rolls). `CLASS_CORE` gained
   `asi`, `expertise` and `extraLanguages` level maps (Fighter 6/14, Rogue 10 ASIs; Bard/Ranger/
   Rogue/Wizard Expertise; Ranger's Deft Explorer languages). Fixes found on the way: Alert now adds
   PB to Initiative (it was a text card), Assassin's Tools now adds the two kits as proficient,
   a background taken as 50 GP keeps its tool proficiency without the tool (qty 0).
   The Finarfin rebuild (`tests/rebuild-compare.js`, run locally) matches abilities, Speed, AC,
   saves and skills exactly; the differences left are hand edits or play: HP 29 rolled vs 33
   average, Initiative +4 typed vs Alert's +3, a missing language (Thieves' Cant gives one more),
   Thieves' Tools without PROF, coins and gear changed in play. Spell counts are checked at
   level 1 only (higher levels: phase 4).
3. **Dialog for level 1** ✅ — steps 0–5, 7, 8; "New character" opens it.
   *As built:* a separate Spells step (cantrips / prepared / Wizard spellbook from the app's
   spell library — fewer picks are allowed where the library doesn't cover a class's list yet).
   Standard Array and rolled scores use swap-selects, so the six scores always stay a permutation;
   Point Cost uses steppers that refuse to overspend. Picking a background drops class skills it
   already grants (disabled with the reason). Rolls use 4d6-drop-lowest and show every die.
   Also in this round: the "Initiative bonus (extra)" field became an option modifier (schema v8),
   following the same "every bonus is an effect" rule.
4. **Higher starting levels** ✅ — step 6 on top of `levelUpPreview()`; ASI/feat choice.
   *As built:* not on `levelUpPreview()` after all — `buildCharacter` already builds any level in
   one go, so the Levels step only collects choices: HP fixed or rolled per level, the features
   gained (from `CLASS_LIBRARY`), and a feat at each ASI level with the score(s) it raises.
   New data: every General and Epic Boon feat's prerequisite and Ability Score Increase, read off
   pp. 202–211 (the text layer had ~8 wrong; the page images are the source). Found on the way:
   Epic Boons raise scores to 30, not 20. Rules checked: level, ability 13+, armor training
   (class, Divine/Primal Order, earlier armor feats), Spellcasting/Pact Magic, no repeats (except
   ASI and Elemental Adept), Resilient only on a save you lack (and it adds the save), Boon of
   Fortitude +40 HP, rolled HP within the die, subclass from level 3 (free text for classes without
   library subclasses), spell level ≤ what the class can cast. The p. 43 equipment table is shown
   as guidance on the Start step. Not checked yet: spell *counts* above level 1, feats' own
   skill/Expertise choices (Skill Expert, Keen Mind…), Speedy / Boon of Speed on the Speed number.
5. **Polish** ✅ — roll animation for 4d6, prepared-spell count (roadmap #6) on the review.
   *As built:* `SPELL_COUNTS` — cantrips and prepared spells per level for the 8 casting classes,
   read off the Features tables (pp. 60, 70, 80, 110, 120, 140, 154, 166); the validator checks
   counts at every level now (more than the table = a problem, fewer is fine while the library is
   partial). The sheet's Spell Slots card shows "Prepared n / m · Cantrips n / m" (roadmap #6).
   4d6 dice tumble in once per roll (not on re-renders; off with Reduce Motion), the dropped die
   struck through. The audit (decision 5) shipped as `auditCharacter(ch)` + header menu
   "✓ Check against the rules": saves, skill and Expertise counts, languages, HP (fixed value and
   the rolled range), AC from the armor, armor training, tool PROF, feats vs ASI levels, the old
   Alert card, prepared spells, class features missing from the sheet. A character built by the
   dialog audits without warnings (a test).

## Phase 6 ✅: a level-up dialog on the same pieces

The current "Preview level-up" sheet (`levelUpPreview` / `applyLevelUp`) shows HP, slots and the
new features and applies them, but asks for nothing: no subclass, no feat, no rolled HP, no new
spells. Everything those choices need now exists for the creation dialog, and works on one level
as well as on twenty:

| Need at level-up | Reused from creation |
|---|---|
| HP fixed or rolled | the Levels step's HP control (`crHpMode` / `crRollHp`) |
| subclass at 3 | the subclass chips (`CLASS_LIBRARY[cls].subclasses`) |
| ASI or feat at an ASI level | the feat picker row + `featProblems` / `featAsiChoices` (scores and taken feats read from the sheet instead of the draft) |
| Expertise (Rogue 6, Bard 2/9, Ranger 2/9…), Deft Explorer languages | `countUpTo(CLASS_CORE[cls].expertise / extraLanguages)` + the toggle grids |
| new spells | `spellCounts` + `draftMaxSpellLevel` + the spell grid |
| lineage spells at character level 3 / 5 | `SPECIES_CHOICES` (needs `ch.origin.lineage`, or a one-time "which lineage?" for old sheets) |
| new class features | `applyClassFeatures(ch, cls, sub, level, true)` (already used) |
| multiclass | `levelUpPreview` stays the engine for slots, Hit Dice and the 13+ prerequisites |

Shape: a small *level-up draft* `{ cls, hp, subclass, feat, abilities, expertise, languages,
spells }` validated by a `validateLevelUp(ch, draft)` that calls the same helpers, and an
`applyLevelUpDraft(ch, draft)` that extends today's `applyLevelUp` (snapshot first, so ↶ undoes it).
The step UI is the Levels-step markup for one level. Biggest open question: old sheets don't know
their background/lineage/past feats (`ch.origin` exists only on dialog-built characters), so the
dialog reads what it can from the sheet (feats by `source`, skills, languages) and asks once for
the rest.


## Decisions (2026-12-23, the proposals were accepted)

1. **Classes:** Core Traits for all 12 classes; features only where `CLASS_LIBRARY` has them —
   the dialog says so for the other seven.
2. **Ability scores:** all three methods, Standard Array preselected.
3. **Starting level:** phase 4 after phase 3 as planned (no urgent need named).
4. **Skill overlap:** no rule found; the class step greys out skills the background already
   gives. Check with the DM.
5. **Audit existing characters:** yes, as a button running `validateDraft` against a sheet
   (after phase 3).

*As built:* the "Preview level-up" sheet became the level-up dialog (Edit → "⬆ Level up…"); the
table at its top is unchanged, the choices sit below it and Apply unlocks when `validateLevelUp`
has nothing left. Shared with creation: the feat row (`featRowHtml`, now with handler names), the
toggle grids (`crChecks` with a `src`), `featProblems`/`featAsiChoices` (they take a feat context
with extra armor training, the sheet's saves and "any casting class", so multiclass sheets work),
`spellCounts`, `draftMaxSpellLevel`. New: `MULTICLASS_PICKS` (Bard skill + instrument, Ranger /
Rogue skill, Rogue Thieves' Tools), `grantedSpellNames` (Hunter's Mark from Favored Enemy is never
a pick — fixed in the creation dialog too), HP with the 2024 rule that a CON modifier change
applies to every earlier level. Found on the way: the builder kept a subclass on a level-1/2
draft (now only from 3); Finarfin's lineage spells, added by hand without free casts, counted as
prepared Ranger spells — species/lineage spells and anything with free casts never count now, and
the audit asks to tick the free cast on lineage spells.

