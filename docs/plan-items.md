# Plan: items as hubs (#34, #16, #5) and attack modes

Status: done (A, C, charges, Weapon Mastery) · Decided 2026-12-23: **hub model** (A), unequipped weapons stay **greyed out**,
**attunement** and **attack modes** (C) in the same round; item panel opens from the Equipment card;
item charges included (a second attack like Flame Burst usually costs one).

## The problem

A Fire Spear is today three unrelated things: an inventory row "Spear", a weapon action "Spear",
and an option "+1d6 fire" ticked onto that action — a second attack (Flame Burst) would be a
fourth. Unequipping, selling or owning two spears breaks the connection, and Versatile / Thrown
are only tags: the damage never switches.

## A. The inventory row is the hub

- **Link:** actions and options carry `source: { type: "item", name, itemId }`; the equipment row
  is the owner. Nothing moves — the Use dialog, options, effects, free casts all keep working.
- **Item fields** (all optional): `equipped` (worn / wielded — `WORN` for armor, `EQUIPPED` for the
  rest), `attunement` (requires it), `attuned`, `base` (the library weapon/armor it is, when the
  name differs: "Fire Spear" → Spear), `charges: { max, reset: "long"|"short"|"dawn", regain }`
  (spent in `state.charges[itemId]`).
- **Active item** = equipped, and attuned if it requires attunement. An inactive item's attacks
  stay in the Actions list **greyed out** ("not equipped" / "not attuned"); using one warns. Its
  options don't apply and its sheet modifiers (a ring's +1 AC) don't count.
- **Attunement (#5):** at most 3 attuned items (2024); the Equipment card shows `ATTUNED 2/3`.
- **Item panel** (⚙ on a row, "＋ Magic item" in the card): name, base, quantity, attunement,
  charges, and the item's parts with "＋" buttons — its attack (from the base weapon), extra damage
  on its attacks, a +1/+2/+3 bonus, another action (Flame Burst, a wand's spell), a sheet bonus
  (ring, cloak). Deleting an item asks whether to remove its parts too.
- **New weapons** (inventory "＋ Add" with a library weapon name, Edit → "Add weapon", the
  creation dialog) create the row and its linked attack together, equipped.
- **Migration v10:** every weapon action gets an inventory row (matched by name, or by its library
  weapon for renamed ones like "Shortbow (very nice)"; created if missing), linked and equipped, so
  nothing greys out. An item option ticked onto actions of one item links to that item.

## C. Attack modes

- A weapon attack offers its ways to attack as a choice in the Use dialog:
  - **derived from the library**: Versatile → "Two-handed (1d8)", Thrown → "Thrown (20/60)";
  - **custom modes** on any action: a mode overrides any of `damage`, `attack` (attack/save),
    `saveAbility`, `saveHalf`, `dcFixed`, `time`, adds a `note` and may cost `charges`.
- The Use dialog builds the *effective action* (action + mode) and everything downstream —
  options that apply, to-hit or save DC, damage, costs — reads that. An option that `requires`
  an attack roll (the spear's +1d6 fire) drops out by itself in a save mode.
- **Fixed save DC** (`dcFixed`): magic items say "DC 15", not "your spell DC" (also what Blinding
  Shot's DC 12 needed).

The Fire Spear:

```
Fire Spear (Spear)   EQUIPPED · ATTUNED 1/3 · ⚡ 3/3                         ⚙
  ⚔ Fire Spear    modes: One-handed 1d6 · Two-handed 1d8 · Thrown 20/60 ·
                         Flame Burst (DEX save DC 15, 3d6 fire, half; 1 charge)
  ✦ Flames        +1d6 fire on its attack rolls (not on Flame Burst), on by default
  charges: 3, regain 1d3 at dawn
```

## Not now

Saving an item as a reusable template ("send Mira my Fire Spear"), item rarity (#23).

## As built

- **A (`3dd2e02`):** as designed. Migration v10 links Finarfin's Dagger, Rapier and
  "Shortbow (very nice)" (base Shortbow) to rows of their own. Options got `applies.mode: "item"`
  (every attack of that item), so "extra damage" also reaches attacks added later.
- **C + charges:** derived modes appear only when the action's first damage die is still the
  library one (a hand-edited 2d6 gets no Versatile mode). Picking a mode re-ticks the default
  options for it, so a hit-only bonus drops out of a save mode. The item panel's "＋ Second way to
  attack" adds a save mode (DC 15, 3d6 fire, 1 charge if the item has charges) to its attack;
  "＋ Another attack or power" stays for powers that aren't a way of swinging the weapon.
- **Weapon Mastery** (asked for mid-round): `CLASS_CORE[cls].mastery` holds the kinds per level,
  read off the Barbarian (p. 52: 2/3/4 at 1/4/10, melee only) and Fighter (p. 92: 3/4/5/6 at
  1/4/10/16) tables; Paladin, Ranger and Rogue stay at 2; the Weapon Master feat adds one.
  `ch.masteries` holds the chosen weapon kinds (Edit → Character, creation Class step, level-up when
  the count grows — multiclassing adds the new class's kinds, they don't merge). The Use dialog
  shows the property only for mastered weapons and only on attack-roll modes, with Topple's DC and
  Graze's damage worked out; the old "Mastery (…)" procedure text of library weapons is suppressed.
  Sheets that never chose show every property with a reminder, and the audit asks to choose.

## One place per thing (v11, after the Finarfin sanity check)

The hub model left three ways to give a weapon +1 (the attack's `attackExtra` plus a damage row,
a "+1" option from the item panel, the old "+1 Weapon" template in Edit → Options) and two for a
cloak's bonus (a free option, or a part of the item). Now:

| Thing | Its one place |
|---|---|
| magic +1/+2/+3 weapon, armor, shield | the item's **Magic bonus** (`item.bonus`) |
| extra damage on a weapon (flame tongue) | an item part ("＋ Extra damage on its attacks") |
| a ring / cloak bonus | an item part ("＋ Bonus while equipped" presets) or an option attached via "Belongs to item" |
| ammunition options (Silver Arrows) | parts of the bow (migration v11 attaches them) |
| non-magic to-hit adjustments | the attack's "Other to-hit bonus" |
| temporary buffs | effects (`state.effects`) |

Finarfin, before and after v11: Rapier +7 5–12, Dagger +7 5–8, Shortbow (very nice) +8 6–11 — identical;
the bow's +1 moved to the item, Blinding Shot and the three arrows became parts of the bow, and the
audit points at Stealth-Cloak (a bonus without an item).

