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
- [~] **3. Conditions & Exhaustion** — **Exhaustion done** *(2026-12-22)*: levels 1–6 on the
  sheet, −2 × level on every d20 Test (checks, saves incl. death saves, attack rolls) and −5 ft
  Speed per level, death at 6, a Long Rest removes 1 level; passive scores unaffected.
  Still open: the other 14 conditions (Blinded, Poisoned, Prone …) as toggles feeding ADV/DIS.
- [x] **4. Concentration helper** — taking damage while concentrating prompts a CON save vs.
  DC max(10, half the damage, capped at 30); casting a second Concentration spell replaces the first. *(2026-12-22)*
- [ ] **5. Attunement** — mark items attuned, max 3 ("2/3").
- [ ] **6. Prepared-spell count** — "prepared 6 / 6" from the class tables; always-prepared don't count.

## B. Quality of life

- [x] **7. Tap-to-roll** — skills, ability checks, saves, initiative and death saves roll a d20
  (ADV/DIS from options applied) and write the result to the Log. *(2026-12-22)*
- [x] **8. Undo** — one-step undo of the last Use / rest / new turn / HP change. *(2026-12-22)*
- [ ] **9. Damage / healing input** — type "-12"; Temp HP absorbs first.
- [ ] **10. Spend Hit Dice on a Short Rest** — rolls the die + CON and heals.
- [ ] **11. Grey out ineligible actions** — no slot left, bonus action already used, once-per-turn spent.
- [ ] **12. Collapsible / reorderable sheet cards** (like the Features groups).
- [ ] **13. Rest summary** — "Long rest: +12 HP, 3 slots, 2 HD, Inspiration".
- [x] **36. Free casts without a slot** — species spells (Elven Lineage), Magic Initiate,
  Favored Enemy's Hunter's Mark: N × per Long/Short Rest, chosen in the Use dialog, pips on
  the sheet. *(2026-12-22 — found in the Finarfin coherency check)*
- [ ] **20. Favorites** — pin the 3–5 most-used actions to the top of the sheet (Tidy 5e "Favorites").
- [ ] **21. Free-form dice roller** — "4d6kh3", "2d20+5" from a small input, into the Log.
- [ ] **22. "Where does this number come from?"** — tap a total (AC, skill, to-hit) to see its parts (DiceCloud).

## C. Inventory

- [ ] **14. Weight & carrying capacity** — STR × 15 lb; optional weight per item.
- [ ] **15. Containers & give-to-character** — backpack, Bag of Holding; move loot between characters.
- [ ] **16. Equipped flag** — equipping armor/weapons updates AC / actions.
- [ ] **23. Item rarity** — common…legendary colour tag on magic items (Tidy 5e).

## D. Sharing & safety

- [ ] **17. Print / PDF view** — print CSS laid out like the official 2024 sheet.
- [ ] **18. Share by link / QR** — compressed JSON in the URL fragment, no server.
- [ ] **19. Automatic backups** — keep the last N snapshots in localStorage, "restore yesterday".

## E. Bigger

- [ ] **24. Ranger subclasses** (Finarfin first), then the other seven classes and spells above level 3.
- [ ] **25. DM party overview** — read-only HP / AC / passive Perception / conditions from imported JSON.
- [ ] **26. Wild Shape / transformed stat blocks** — only once a Druid joins.

## F. Structure (layout & logic)

Structural differences to the other tools rather than single features. Agreed order:
**32 + 33 first** (the foundation for #3 and #22), then **27 + 28**, then **30**.

- [ ] **27. Sticky combat header** — HP ±, Temp, AC, Concentration / death-save status and the
  Action / Bonus / Reaction chips stay visible while scrolling (D&D Beyond, Roll20).
- [ ] **28. Group actions by action economy** — Action / Bonus Action / Reaction / Other as an
  alternative to weapons / cantrips / spell levels / features (D&D Beyond Actions tab).
- [ ] **29. Slot pips in the spell-level headings** of the Actions list ("Level 1 ●●○○").
- [ ] **30. Two-column layout on wide screens** — abilities / saves / skills left, the rest right
  (Tidy 5e, D&D Beyond desktop). CSS only.
- [ ] **31. Edit-in-place lock** — unlock the sheet to edit ability scores, AC, max HP, coins where
  they are; the Edit tab stays for building (Tidy 5e).
- [x] **32. Generic effects model** *(2026-12-22, schema v7 — see docs/plan-effects.md)* — replace `acBonus` / `saveBonus` / `skills[]` with one list of
  `{target, op, value}` (add / advantage / disadvantage / set / min), read by one function
  (Foundry Active Effects, DiceCloud). Conditions, Exhaustion, Aura of Protection and
  "where does this number come from" build on it. Needs a v7 migration.
- [x] **33. Explicit `source` on every action / option** *(2026-12-22, schema v7)* — `{type: class|species|background|feat|item,
  name}` instead of inferring from tags and name suffixes (DiceCloud's tree).
- [ ] **34. Weapons as inventory items** — an inventory weapon carries its attack action; "equipped"
  turns it on (Foundry, D&D Beyond). Pairs with #16.
- [ ] **35. Rest dialog** — Short Rest: choose Hit Dice to spend and see what resets; Long Rest:
  summary. Merges #10 and #13.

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
