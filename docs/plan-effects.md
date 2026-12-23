# Plan: generic modifiers (#32) and explicit sources (#33)

Status: **phases 1–3 done** (2026-12-22, commits 00ba248, db1b907, d86129d); **complete** — phase 4: all 15 conditions (#3) and the number breakdown (#22) done · Roadmap: #32, #33 (foundation for #3 Conditions & Exhaustion and
#22 "where does this number come from") · Schema: v6 → v7

## Why

Today every always-on bonus has its own field and its own reader:

| Field on an option | Read by | Shown in |
|---|---|---|
| `effects.acBonus` | `acBonus()` | AC tile |
| `effects.saveBonus` | `saveBonusFx()` | Saving Throws |
| `effects.skills[{skill, roll, bonus}]` | `skillEffects()` | Skills, Passive Perception, skill rolls |

Each new kind of bonus (Aura of Protection +CHA to saves, Exhaustion −2 on d20 tests and −5 ft
Speed, Poisoned = Disadvantage on checks) would need another field, another reader and another
form row. And where an item came from is guessed in three places (`fromClass`, `tags`, name
suffixes like " (Elf)" in `featureGroup()` / `classOfFeature()` / `classItems()`).

## Goals / non-goals

- **Goal:** one list of modifiers, one function that computes every sheet number and remembers
  its parts; one explicit `source` on every action and option.
- **Goal:** every existing character shows exactly the same numbers after the migration.
- **Non-goal (this plan):** roll-time combo effects stay as they are: `dice`, `advantage`,
  `autoCrit`, `attackBonus`, `slotCost`, `time`, `speedZero`, `setFlags`, `note` on options
  still only apply when toggled for an action. Only the *always-on sheet* modifiers move.
- **Non-goal:** no new UI beyond the replaced "Sheet modifiers" form. Conditions (#3) and the
  breakdown popover (#22) are follow-ups that use this.

## Model

### Modifier

Stored on an option as `option.modifiers[]` (always active while the option exists — same rule
as the current sheet modifiers):

```js
{ target: "save.all", op: "add", value: "CHA" }   // value: number or flat dice-language expr
{ target: "skill.Stealth", op: "advantage" }
{ target: "ac", op: "add", value: 1 }
{ target: "speed", op: "add", value: -5 }
```

**Targets** (fixed list, validated in the form):

| Target | Meaning |
|---|---|
| `ac` | Armor Class |
| `speed` | Speed (ft) |
| `init` | Initiative |
| `save.all`, `save.str` … `save.cha` | saving throws |
| `check.all`, `check.str` … `check.cha` | ability checks (incl. skills of that ability) |
| `skill.<Name>` (e.g. `skill.Stealth`) | one skill |
| `d20.all` | every d20 test: attacks, saves, checks (Exhaustion) — read by phase 2 |
| `attack.all` | attack rolls (always-on, e.g. a condition) — read by phase 2 |

A skill roll collects `skill.<Name>` + `check.<its ability>` + `check.all` (+ `d20.all`).
A save collects `save.<ab>` + `save.all` (+ `d20.all`).

**Ops:** `add` (numbers add up), `advantage`, `disadvantage` (any of each → they cancel like
today), `set` (Speed 0; highest-priority, last one wins — rare), `min` (reserved for Reliable
Talent-style floors; not used in phase 1).

`value` goes through the existing dice-language parser in flat mode, so `"CHA"`, `"PB"`,
`"ceil(L/2)"` work (Aura of Protection = `{save.all, add, "CHA"}`, min 1 handled by `max(1,CHA)`).

### One reader

```js
computeStat(ch, target) →
  { total, base, parts: [{ label, value, source }], roll: -1|0|1, from: [names] }
```

`skillMod`, `saveMod`, `acBonus`, `passivePerception`, `rollSkill` etc. keep their names and
signatures but become thin wrappers around it, so callers and tests don't change. `parts` is
exactly what #22 needs later.

### Source (#33)

Every action and option gets `source: { type, name, via? }`:

| type | name | set by |
|---|---|---|
| `class` | `"Rogue"` (+ `sub: "Assassin"` for subclass features) | `addClassFeatures`, `grantsSpells` |
| `species` | `"Elf"` | `addSpecies` |
| `feat` | `"Sharpshooter"`; `via: "Acolyte"` if a background gave it | `featOption`, `featFeature`, `addBackground` |
| `item` | item name | `ITEM_TEMPLATES` |
| `spell` | spell list or `""` | `spellFromLibrary` |
| `custom` | `""` | "＋ New action / option" |
| `condition` | `"Poisoned"`… | phase 2 (#3) |

`featureGroup()`, `classItems()` and the level-up preview read `source` directly;
`classOfFeature()` / name-suffix matching are only used once, by the migration.
`fromClass` is replaced by `source` (`type: "class"`).

## Migration v7 (`migrateCharacterV7`, also run on JSON import)

Per option:
1. `effects.acBonus = n` → `{ target: "ac", op: "add", value: n }`
2. `effects.saveBonus = n` → `{ target: "save.all", op: "add", value: n }`
3. `effects.skills[{skill, roll, bonus}]` → `skill.<skill>` `add` (if bonus) + `advantage` /
   `disadvantage` (if roll)
4. delete the three old fields; `modifiers` defaults to `[]`

Per action/option: `source` from `fromClass` → else today's heuristics (`classOfFeature`, tags,
" (Species)" suffix, `findFeat`) → else `{ type: "custom" }`; delete `fromClass`.

Idempotent (skips items that already have `modifiers` / `source`), like v5/v6.

## UI change (Edit → Options)

The "Sheet modifiers" fieldset becomes one row type: **Target** (grouped select) · **Op** ·
**Value** (hidden for advantage/disadvantage) · remove — plus "＋ Modifier". The AC bonus,
save bonus and skill rows go away. `ITEM_TEMPLATES` (cloak, protection) are rewritten as
modifiers.

## Tests — "nothing changed" first

1. **Before touching the code:** a script computes every displayed number for all four seed
   characters plus a test character with the cloak, a protection item and Elf/Human traits
   (AC, init, speed, 6 saves, 18 skills, passive Perception, ADV/DIS tags, Features groups)
   and writes `tests/fixtures/sheet-v6.json`.
2. After the change: the same numbers from v7 must match the fixture exactly — both for
   freshly seeded characters and for v6 data migrated on load and via JSON import.
3. New unit tests: stacking (two `add`s, ADV + DIS cancel, `set` beats `add`), flat
   expressions (`CHA`, `PB`), `check.dex` reaching Stealth, migration idempotence, `source`
   on every library-created item.

## Phases (each its own commit, app usable after each)

1. **Fixture** — record `sheet-v6.json` (no app change).
2. **Modifiers** — `computeStat`, wrappers, migration of the three fields, new form row,
   templates. Fixture must match.
3. **Sources** — `source` everywhere, migration, `featureGroup` / `classItems` read it.
   Fixture (incl. Features groups) must match.
4. **Follow-ups** (separate roadmap items): #3 conditions as `source.type = "condition"`
   options toggled from the sheet, `d20.all` / `attack.all` read by `resolveSelection`;
   #22 breakdown popover from `parts`.

## Risks

- **Old app on another device:** a v7 JSON export imported into an un-updated app loses the
  sheet modifiers. GitHub Pages updates everyone on reload — tell the party to reload once.
- **Hidden readers:** grep for `acBonus`, `saveBonus`, `.skills`, `fromClass` must come back
  empty (outside the migration) before phase 2/3 is committed.

## Open questions

1. Phase 4 for conditions: **decided — Exhaustion first** (done), the other conditions next.
2. Should actions (not just options) be able to carry modifiers (e.g. a stance feature)?
   **Decided: no** — an always-on bonus is an option with `applies: none`.

## As built (differences to the plan)

- One schema bump (v7) covers both modifiers and sources — v7 was never released in between.
- Dice language gained `max(a,b)` / `min(a,b)` for values like `max(1,CHA)`.
- `attack.all` exists as a target in the form (labelled "not applied yet"); `resolveSelection`
  reads neither it nor `d20.all` until phase 4.
- Feat sources use the plain name ("Sharpshooter", not "Sharpshooter (feat)").
- Conditions are **not** options (as first planned) but come from character state:
  `conditionModifiers(ch)` turns `state.exhaustion` into `d20.all` / `speed` modifiers, and
  `activeModifiers(ch)` = option modifiers + condition modifiers is what `computeStat` reads.
  A leveled condition fits state better than an option per level.
- Attack rolls now read `attack.all` + `d20.all` (`computeStat(ch, "attack")`) in
  `resolveSelection`, with a note listing the parts. Death saves read `save.death`
  (= `save.all` + `d20.all`), so a Ring of Protection now helps them too.
- Passive scores skip `d20.all` (`computeStat(…, { skipD20: true })`): not d20 Tests.
- All 15 conditions are data in `CONDITIONS` (§1) with `mods`, `implies` and `notes`; toggled
  names live in `state.conditions`, `activeConditions()` adds the implied ones. New op `fail`
  (auto-fail) for saves. Attacker-side effects (attacks *against* you) are notes only.
- #22: `statBreakdown(ch, target)` (pure) = `statBaseParts()` + `computeStat` parts / ADV / DIS /
  fail; a test asserts the rows add up to the sheet's number for every stat of every seed.
