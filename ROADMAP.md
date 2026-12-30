# Roadmap — D&D Party Companion

Ideas collected from other character-sheet tools (D&D Beyond, Roll20's 2024 sheet, Foundry VTT
dnd5e + Tidy 5e Sheets, DiceCloud, Fight Club 5e) and player wish lists, filtered for what fits
this app: one HTML file, at the table, 2024 rules, no class resources except spell slots.

Status: `[ ]` open · `[~]` in progress · `[x]` done (with date). Keep numbers stable so we can
refer back to them; add new ideas at the end of their section with the next free number.

## A. Rules gaps

- [x] **1. Saving throws on the sheet** — six saves with proficiency dots; proficiencies from the
  first class (multiclassing adds none); option bonuses apply. *(2026-12-22)*
- [x] **2. Death saves** — 3 ✓ / 3 ✗ pips at 0 HP; nat 20 = back at 1 HP, nat 1 = two failures;
  healing above 0 or a Long Rest resets. *(2026-12-22)*
- [x] **3. Conditions & Exhaustion** *(2026-12-22)* — Exhaustion levels 1–6 (−2 × level on d20
  Tests, −5 ft Speed per level, death at 6, Long Rest −1) and the other 14 conditions as toggles:
  ADV/DIS on attacks/checks/saves/Initiative, Speed 0, auto-failed STR/DEX saves, included
  conditions (Paralyzed → Incapacitated), Incapacitated breaks Concentration and warns on actions,
  0 HP → Unconscious (healing leaves you Prone). Attacker-side effects are notes.
- [x] **4. Concentration helper** — taking damage while concentrating prompts a CON save vs.
  DC max(10, half the damage, capped at 30); casting a second Concentration spell replaces the first. *(2026-12-22)*
- [x] **5. Attunement** — mark items attuned, max 3 ("2/3"). *(v10: items that need it count only while attuned)*
- [x] **6. Prepared-spell count** — "prepared 6 / 6" from the class tables; always-prepared don't count.
  *Done:* `SPELL_COUNTS` (8 casting classes, from the Features tables) → a "Prepared n / m · Cantrips n / m" line in the Spell Slots card; spells from class features, species or feats don't count.

## B. Quality of life

- [x] **7. Tap-to-roll** — skills, ability checks, saves, initiative and death saves roll a d20
  (ADV/DIS from options applied) and write the result to the Log. *(2026-12-22)*
- [x] **8. Undo** — one-step undo of the last Use / rest / new turn / HP change. *(2026-12-22)*
- [x] **9. Damage / healing input** — type "-12"; Temp HP absorbs first.
- [x] **10. Spend Hit Dice on a Short Rest** — rolls the die + CON and heals.
- [x] **11. Grey out ineligible actions** — no slot left, bonus action already used, once-per-turn spent.
- [x] **12. Collapsible / reorderable sheet cards** (like the Features groups). *(tap a title to fold; header menu "⇅ Arrange the sheet" moves cards up/down and between columns)*
- [x] **38. Grouped, searchable Edit lists** — Edit → Actions / Options in foldable groups
  (Weapons, Spells, per class, species, Feats, Items, Custom) with a find box; your manual order
  is kept inside each group. *(2026-12-22)*
- [x] **13. Rest summary** — "Long rest: +12 HP, 3 slots, 2 HD, Inspiration".
- [x] **36. Free casts without a slot** — species spells (Elven Lineage), Magic Initiate,
  Favored Enemy's Hunter's Mark: N × per Long/Short Rest, chosen in the Use dialog, pips on
  the sheet. *(2026-12-22 — found in the Finarfin coherency check)*
- [x] **20. Favorites** — pin the 3–5 most-used actions to the top of the sheet (Tidy 5e "Favorites").
- [x] **21. Free-form dice roller** — "4d6kh3", "2d20+5" from a small input, into the Log. *(plus quick dice d4–d100 at the right end of the sheet's combat bar: tap to roll, tap again within 2 s to add a die; the d20 follows ADV/DIS)*
- [x] **22. "Where does this number come from?"** *(2026-12-22)* — hold any number on the sheet (right-click on a computer; tap AC / Speed / Passive) for its parts; hover shows it as a tooltip.

## C. Inventory

- [ ] **14. Weight & carrying capacity** — STR × 15 lb; optional weight per item.
- [ ] **15. Containers & give-to-character** — backpack, Bag of Holding; move loot between characters.
- [x] **16. Equipped flag** — equipping armor/weapons updates AC / actions. *(v9 armor, v10 weapons and items)*
- [ ] **23. Item rarity** — common…legendary colour tag on magic items (Tidy 5e).

## D. Sharing & safety

- [ ] **17. Print / PDF view** — print CSS laid out like the official 2024 sheet.
- [ ] **18. Share by link / QR** — compressed JSON in the URL fragment, no server.
- [x] **19. Automatic backups** — keep the last N snapshots in localStorage, "restore yesterday".
  *Shipped:* header menu "💾 Backups". A dated backup file (all characters, journals, settings) with
  a reminder on the sheet after 7 days or once a session has ended since; restore adds the missing
  characters or replaces them all. Chrome/Edge on a computer can keep one file up to date by itself
  (File System Access). Inside the browser: one snapshot a day, the last 10, in IndexedDB (this
  undoes mistakes; it doesn't survive clearing site data), and the browser is asked to keep storage
  persistent.
- [ ] **46. Sync across devices (and the party) via Cloudflare Workers** — the same characters on phone
  and laptop, later shared with the party. *(Researched 2026-12-23.)*
  - **Backend:** a tiny Cloudflare Worker (~50–100 lines, free `*.workers.dev` address) in front of
    **D1** (SQLite; free: 5 M rows read / 100 k rows written per day, 5 GB) — or KV (free: 100 k reads /
    1 k writes per day, 1 GB; needs batched saves). A party of 4–6 stays far inside the free tier
    (a few hundred writes on a game day); the paid Workers plan (~$5/month) only if ever outgrown.
    No pausing (unlike Supabase's free tier, which pauses after a week of inactivity), no credit card.
  - **Access:** a party key — a long random passphrase entered once per device; proper logins later
    if needed.
  - **In the app (opt-in, off by default):** the app keeps working fully offline and from `file://`;
    each character gets an `updatedAt`; upload a few seconds after a change (batched), fetch on open /
    on returning to the tab; per character the newer copy wins, and when both sides changed since the
    last sync the app asks which to keep; an offline queue; a ✓ synced / ↻ syncing / ⚠ offline
    indicator; a device on an older cached app version must not overwrite newer data (schema check).
  - **Changes a ground rule:** CLAUDE.md says no server and no remote calls — sync would be the one
    opt-in exception.
  - **Enables later:** a shared party journal, the DM party overview (#25), handing characters over.
  - Alternatives considered: better manual file sync (newer-wins merge), share link (#18, one-way),
    GitHub Gist sync (own devices only, secret = unlisted, token per device), Supabase, Firebase.

## E. Bigger

- [ ] **24. Ranger subclasses** (Finarfin first), then the other seven classes and spells above level 3.
- [ ] **25. DM party overview** — read-only HP / AC / passive Perception / conditions from imported JSON.
- [ ] **26. Wild Shape / transformed stat blocks** — only once a Druid joins.

## F. Structure (layout & logic)

Structural differences to the other tools rather than single features. Agreed order:
**32 + 33 first** (the foundation for #3 and #22), then **27 + 28**, then **30**.

- [x] **27. Sticky combat header** *(2026-12-22)* — HP ±, Temp, AC, Concentration / death-save status and the
  Action / Bonus / Reaction chips stay visible while scrolling (D&D Beyond, Roll20).
- [x] **28. Group actions by action economy** *(2026-12-22)* — Action / Bonus Action / Reaction / Other as an
  alternative to weapons / cantrips / spell levels / features (D&D Beyond Actions tab).
- [x] **29. Slot pips in the spell-level headings** *(2026-12-22)* of the Actions list ("Level 1 ●●○○").
- [x] **30. Two-column layout on wide screens** *(2026-12-22)* — abilities / saves / skills left, the rest right
  (Tidy 5e, D&D Beyond desktop). CSS only.
- [ ] **31. Edit-in-place lock** — unlock the sheet to edit ability scores, AC, max HP, coins where
  they are; the Edit tab stays for building (Tidy 5e).
- [x] **32. Generic effects model** *(2026-12-22, schema v7 — see docs/plan-effects.md)* — replace `acBonus` / `saveBonus` / `skills[]` with one list of
  `{target, op, value}` (add / advantage / disadvantage / set / min), read by one function
  (Foundry Active Effects, DiceCloud). Conditions, Exhaustion, Aura of Protection and
  "where does this number come from" build on it. Needs a v7 migration.
- [x] **33. Explicit `source` on every action / option** *(2026-12-22, schema v7)* — `{type: class|species|background|feat|item,
  name}` instead of inferring from tags and name suffixes (DiceCloud's tree).
- [x] **34. Weapons as inventory items** *(v10, docs/plan-items.md: the row is a hub for its attacks and options)* — an inventory weapon carries its attack action; "equipped"
  turns it on (Foundry, D&D Beyond). Pairs with #16.
- [x] **35. Rest dialog** — Short Rest: choose Hit Dice to spend and see what resets; Long Rest:
  summary. Merges #10 and #13.

## G. Character creation

- [x] **37. Character creation dialog** *(done: all 5 phases; plus "✓ Check against the rules" for existing sheets)* — a step-by-step wizard following PHB ch. 2 (pp. 34–43),
  filling every field by the rules instead of editing a blank character:
  1. *Choose a class* (p. 34) — class, level 1 features, skill choices from the class list,
     weapon/armor/tool proficiencies, saving throws, starting equipment option A/B or gold.
  2. *Determine origin* (p. 36) — background (2 skills, tool, Origin feat, equipment or 50 GP),
     species (traits, size, speed, lineage choices like Elven Lineage → free-cast spells #36),
     languages: Common + 2 standard (+ class extras like Thieves' Cant).
  3. *Determine ability scores* (p. 38) — standard array / point buy / 4d6-drop-lowest, then the
     background's +2/+1 or +1/+1/+1 (only the three listed abilities).
  4. *Alignment* (p. 39) and 5. *Details* (p. 40) — HP at level 1 (max die + CON), AC from the
     chosen armor, Initiative, Passive Perception, spell slots / prepared spells, name, portrait.
  Builds on the libraries (`CLASS_LIBRARY`, `BACKGROUND_LIBRARY`, `SPECIES_LIBRARY`, `FEAT_LIBRARY`),
  `levelUpPreview()` for levels above 1. **Plan: `docs/plan-creation.md`** (draft, 5 phases).

## Sources

- Roll20 2024 sheet: https://help.roll20.net/hc/en-us/articles/30748164251287-Dungeons-Dragons-2024-Character-Sheet
- Roll20 blog, 2024 sheet features: https://blog.roll20.net/posts/game-changing-features-on-roll20s-2024-dd-character-sheets
- D&D Beyond wish-list megathread: https://www.dndbeyond.com/forums/d-d-beyond-general/d-d-beyond-feedback/1520-mega-thread-upcoming-character-sheet-wish-list?page=14
- D&D Beyond "what do you want most": https://www.dndbeyond.com/forums/d-d-beyond-general/d-d-beyond-feedback/9452-what-do-you-want-most-in-d-d-beyond?page=60
- D&D Beyond exhaustion thread: https://www.dndbeyond.com/forums/d-d-beyond-general/d-d-beyond-feedback/238294-exhaustion-levels
- Foundry dnd5e (concentration automation, 3.1): https://github.com/foundryvtt/dnd5e
- Tidy 5e Sheets: https://github.com/kgar/foundry-vtt-tidy-5e-sheets
- DiceCloud: https://github.com/ThaumRystra/DiceCloud
- Foundry Automated Conditions 5e: https://foundryvtt-hub.com/package/automated-conditions-5e

- [x] **39. Level-up dialog on the creation pieces** — replace the "Preview level-up" sheet with a
  guided dialog that reuses the Levels step: HP fixed or rolled, subclass at 3, the ASI/feat picker
  with its prerequisite checks, Expertise / language picks, new spells against the class table,
  lineage spells at character levels 3 and 5. Plan: `docs/plan-creation.md` → phase 6.

- [x] **40. Armor in the inventory** — worn armor/Shield are inventory rows with a WORN tag (one armor
  at a time); AC is computed from them (Unarmored Defense included), training penalties applied,
  magic bonuses via Options. Schema v9. Plan: `docs/plan-armor-effects.md`.
- [x] **41. Temporary effects** — cast Longstrider on yourself → Speed +10 ft with an ✕ to end it;
  concentration, New turn and Long Rest end them automatically. Plan: `docs/plan-armor-effects.md`.

- [x] **42. Attack modes and item charges** — Versatile / Thrown from the weapon table plus custom modes
  (a Fire Spear's Flame Burst) chosen in the Use dialog; items with charges (rest or "1d3 at dawn").
- [x] **43. Weapon Mastery** — choose the mastered weapon kinds (class tables + Weapon Master); the Use
  dialog shows the property with its numbers only for mastered weapons.

- [x] **44. Sortable inventory** — drag the ≡ handle on an Equipment row (finger or mouse; the other rows
  slide aside). The Edit lists (Actions, Options) use the same sorter now, so they sort by touch too.

- [x] **45. Journal** — a page of its own: sessions that collect what happens while you play (recap,
  "next time", the app's summary and timeline), people, quests (open ones on the sheet), places, free
  pages, search, name links. Plan: `docs/plan-journal.md`.
- [x] **47. Places, locations and maps** — people and quests have a "Where" that links to a place; places
  lie inside places (a tree); "📍 We're here" marks the party's place (logged, remembered per session);
  a place can hold a map with pins to the places in it (pan, pinch / wheel zoom, edit pins, drill down
  into a pinned place's own map). Plan: `docs/plan-places.md`.
