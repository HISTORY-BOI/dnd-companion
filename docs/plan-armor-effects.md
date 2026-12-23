# Plan: armor in the inventory (#40) and temporary effects (#41)

Status: #40 and #41 done · Rules: PHB 2024 p. 219 (Armor Training, Shield), p. 361
(rules glossary: Armor Training), the spell descriptions in chapter 7.

Both follow the rule we adopted with the Initiative bonus (v8): **every bonus is a named effect**.
A number on the sheet is a base computed from the rules plus effects you can see and remove — no
hand-typed totals that hide where they come from.

## #40 Armor in the inventory (schema v9) — as built

- **Where:** armor is an ordinary equipment row whose name is in `ARMOR_LIBRARY` (or "Shield").
  `equipped: true` = worn. One body armor at a time (wearing another takes the first off); the
  Shield is separate. The sheet's Equipment card shows a **WORN / wear** tag on those rows, an
  "＋ Armor or Shield…" quick-add, and an AC line with the armor's notes.
- **AC is computed, never typed:** `computeAC()` = the best base calculation the character
  qualifies for — worn armor (base + DEX, capped), Unarmored Defense (Barbarian 10 + DEX + CON,
  Monk 10 + DEX + WIS without a Shield) or 10 + DEX — plus the Shield. Only one base applies
  (2024 rule), so the highest wins.
- **Training (p. 219):** worn armor without training → Disadvantage on every D20 Test with STR
  or DEX (and no spellcasting); a Shield without training gives no AC. Training comes from the
  first class, multiclass proficiencies, Divine Order Protector / Primal Order Warden and the armor
  feats. A Cleric/Druid sheet that doesn't record its order gets the benefit of the doubt.
- **Magic and house rules** are Options with an `ac` modifier (`add`, or the new op `base` for
  "AC becomes 13 + DEX" effects). `base` never applies while armor is worn (Mage Armor).
- **Migration v9:** `armorName`/`shield` become worn rows; `ac` is dropped. If the typed AC
  differed from what the armor computes, the difference becomes a sheet-only Option
  "AC adjustment" — no number changes; the audit suggests renaming it to what it stands for.
- Edit → Character no longer has AC / Armor / Shield fields.

## #41 Temporary effects — design (built as described)

Use case: cast Longstrider on yourself → Speed shows +10 ft until you end it.

- **State, not options:** active effects live in `state.effects[{ id, name, modifiers[], note,
  until, conc, from }]`, like conditions. `activeModifiers()` adds them, so every number,
  breakdown and roll already includes them ("Longstrider +10 ft").
- **Where they come from:**
  1. An action can carry `effect: { name, modifiers, until, note }` (library spells get one:
     Longstrider, Shield of Faith, Shield, Mage Armor, Pass without Trace, Haste…). The Use dialog
     shows "Apply to me" (on by default; untick when you cast it on an ally). Committing adds the
     effect.
  2. "＋ Effect" on the sheet: pick a library effect or make a custom one (name, target, value).
- **Ending:** every effect has an ✕ (the "field where I could cancel it"). Automatically:
  - linked to Concentration (the spell's concentration flag): ends when Concentration ends — a new
    concentration spell, 0 HP, Incapacitated, a failed save or ✕ on the concentration tag;
  - `until: "turn"` (Shield: until the start of your next turn) ends with **New turn**;
  - a Long Rest ends all effects (none of the PHB's self-buffs outlast 8 hours; Mage Armor's 8 h
    ends with the rest too).
- **Display:** a chip per effect in the combat bar ("⏳ Longstrider ✕") and an "Effects" section
  in the Conditions card with the description and ✕.
- Not modelled: dice bonuses (Bless +1d4) — they become a note on the effect; Haste's doubled
  Speed — a note too, for now.

*As built (#41):* exactly the design above; the effect editor sits in Edit → Actions ("Effect on me
when used": modifier rows, note, ends at next turn or manually), so any action — a potion, a class
feature — can carry one. Spell actions added before this change pick up the library spell's effect
by name. Also in this round: the level-up dialog got a "DM rules" switch (bonus feat at any level,
Apply despite ⚠ after a confirmation).

