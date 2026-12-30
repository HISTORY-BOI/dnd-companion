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

- [x] **17. Print / PDF view** — print CSS laid out like the official 2024 sheet. *(2026-12-30)*
  *Shipped:* header menu "🖨 Print / Save as PDF" (the browser's own Print works too). Two pages like the official
  sheet: name block, AC, HP and Hit Dice with blank boxes for what changes, death saves, abilities with saves and
  skills, initiative / speed / size / passive Perception, weapons & damage cantrips, class features / species
  traits / feats in one line each, training; then spellcasting, slots, the spell list, languages, equipment with
  attunement, coins, notes. Black on white; iOS / macOS "Save as PDF" from the print dialog.
- [x] **18. Share by link / QR** — compressed JSON in the URL fragment, no server. *(2026-12-30, link; no QR)*
  *Shipped:* header menu "🔗 Share character as a link" → Share… (phone share sheet) or Copy link. The character
  rides in `#import=…` (deflate, ~2.5–6 KB for our sheets; a warning above 8 KB), without portrait, Log and map
  pictures; "Include the journal" is a checkbox, off by default. Opening the link asks first: Add as a new
  character, or Replace the same character (↶ undoes it), or Cancel. From `file://` the link only works on that
  device — the dialog says so. QR left out: a 3–6 KB link is too dense for a phone camera.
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
  - Seen in the Claude-artifact fork (section H): hosted as a Claude artifact, the app saves to the
    Claude account and so syncs between devices: saves batched 0.4 s after a change, an offline
    outbox in localStorage sent on the next start, a save dot in the header, and "use this browser's
    copy instead" if the account can't be reached. Ties the app to claude.ai, so only a reference
    for the sync UX.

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
- [x] **31. Edit-in-place lock** *(2026-12-30)* — unlock the sheet to edit ability scores, AC, max HP, coins where
  they are; the Edit tab stays for building (Tidy 5e).
  *Shipped:* a floating "🔒 Edit" pill above the tab bar (bottom right on a computer). Unlocked, the sheet
  is tinted and an "Editing the sheet · Done" bar replaces the pill: name, portrait (📷), Size, ability
  scores, base Speed and base max HP become fields where they stand; a tap on a skill cycles ○ → ● → ★,
  on a save switches its proficiency; languages get × and an add box. Taps edit instead of rolling; AC,
  Initiative and Passive Perception open their breakdown with "Where to change it" (the worn armor, the
  score box, an option in Edit → Options, an item's ⚙, the Conditions card). Each change is one undo
  step; coins and HP stay as they were. The lock lasts for the session.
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
- Party Companion fork, published as a Claude artifact (ideas in section H): https://claude.ai/artifact/C3UQg11N93tzP9BMx5Un5J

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

## H. From the Party Companion fork (Claude artifact)

Source of inspiration: https://claude.ai/artifact/C3UQg11N93tzP9BMx5Un5J (looked at 2026-12-30), a
fork of this app published as a Claude artifact. It split off before the item hub (v10) and the
Journal (#45), then grew its own Spells, Backpack and Notes tabs. These are options, not decisions.
Already covered here, so not listed: Weapon Mastery picks, level-up, item charges, people with a
status, "mentioned in sessions", spell rows that open the Use dialog.

Spells

- [x] **48. Prepare spells from the class list** *(2026-12-30)* — a Spells view lists every spell the class can
  prepare, up to the highest slot level, with a checkbox per spell, level chips and a search. The
  "Prepared n / m" limit stops a tick past it. Unticking keeps the action (`unprepared`), so its
  edits survive a swap. Always-prepared spells get a pill and don't count. Today a swap means
  deleting the action and adding it again, but Cleric, Druid and Wizard may change the whole list
  after every Long Rest (PHB pp. 69, 79, 166).
  *Shipped:* "Prepare spells…" in the Spell Slots card (and Edit → Actions, and the rest dialog when
  the class may change spells then) opens a dialog per casting class with the class's rule line.
  Domain / oath spells count as always prepared (one tap puts them on the sheet). A Wizard picks
  from the spellbook and can copy library spells into it; new Wizards and level-ups keep the extra
  spellbook spells unprepared.

Inventory

- [~] **49. Backpack for loot and keepsakes** — a second list beside Equipment for what isn't gear:
  letters, curios, valuables, materials, food. Quick add reads a count ("3 lamps", "potion x2") and
  merges it with a row of the same name. Rows sort into categories by keyword, and you can change
  the category. Each row has a note: where it came from, what it's worth. Related: #15.
  *Shipped (2026-12-30), the quick add only:* the Equipment field reads "3 torches" / "torch x3" /
  "2× potion" and adds to the row you have (plural, case and apostrophes don't matter; a row in Gone
  comes back); a library weapon's count is its quantity on the one row. Notes already existed (item
  panel ⚙ → Notes, shown under the name). Not built: a second list and keyword categories.
- [x] **50. "Gone" history** — × moves an item to a folded Gone list instead of deleting it, with a
  reason: used up, sold, lost, given away or broken. Counting down to 0 means used up, and
  "↩ Back" puts it back. A running session could log it. *(2026-12-30)*
  *Shipped:* a gone item is inactive like an unequipped one (attacks greyed out with the reason, no
  AC, doesn't count as attuned); ↩ Back re-wears / re-attunes it only if that still fits; 🗑 there
  deletes it with its parts. Logged, and a running session lists it ("gone: Rope (sold)").
- [ ] **51. Rations counter** — days of food with − / +, on the inventory card. *(2026-12-30: not
  built — with the #49 quick add, "10 rations" makes a row whose − / + is that counter.)*
- [x] **52. Stats line on inventory rows** — weapons show to-hit, damage, properties and
  "Mastery ✓"; armor shows its AC, Dex cap, STR need and Stealth DIS. Today the attack numbers are
  only in the Weapons card. *(2026-12-30)* *Shipped:* weapon numbers as when it's in your hand
  (default-on options and the magic +N included), "not mastered" once masteries are chosen; armor
  also says when you lack the training or the STR; the Shield shows +0 without Shield training.
- [ ] **53. Equipment slots view** — Armor / Main hand / Off hand / Ring / Neck / Other pickers that
  only offer items that fit. Our `equipped` flags already drive the rules, so this would only
  summarize what you wear and hold. Low priority.

Journal (adds to #45 / #47)

- [x] **54. "Where things stand"** *(2026-12-30)* — one pinned summary at the top of the Journal: where the party
  is, the big threats, what's still open. You rewrite it after each session.
  *Shipped:* a foldable "📌 Where things stand" card on top of the Sessions tab, formatted with name links, tap or
  ✎ to edit (list help). Once a session has ended since it was written, the card offers "✎ Update?" or "It's
  still right" (a link, no dialog). The write-up (#62) can rewrite it.
- [x] **55. Open threads** *(2026-12-30)* — a quick checklist of questions and leads, lighter than quests. Enter
  adds one and ticking marks it solved, with the answer added to its text. Solved threads fold
  away.
  *Shipped:* a Threads tab (the open count on the tab): Enter adds and keeps the focus; ticking opens an answer
  field right there, Enter files it under "Solved (n)" with the answer under the question; tap to edit or
  delete; unticking reopens. Quick add has a "Thread" kind; a running session notes added / solved threads in
  its timeline and summary; the search finds them; an "Open threads" card on the sheet (the newest three).
- [ ] **56. Factions** — a fourth journal list beside people, places and quests: name, what you
  know, where they appear. People can link to a faction.
- [x] **57. Status filter for people** — All / Alive / Dead / Unknown chips with counts above the
  people list. *(2026-12-30)* *Shipped:* All / Alive / Dead / Missing / Unknown chips (shown once two
  statuses are in use), counts follow the group filter; on the People tab they also narrow the search.
- [x] **68. People groups** *(user request, not from the fork; 2026-12-30)* — one optional group per
  person ("Group" field + quick-pick chips of the groups in use; case and spaces ignored, the first
  spelling kept), a muted tag in the summary line, group chips beside the status chips (status, group
  and search apply together), foldable sections per group once two groups exist ("No group" last).
  ＋ Person and quick add join the group being shown. Covers much of #56: a group works as a light faction.
- [ ] **58. Party page** — the other party members as cards, cover names (alias → who uses it) and
  tally counters: the fork's "Book of Grudges", a name with strokes and − / +.
- [x] **59. Session notepad while playing** — a large text field that saves as you type and shows a
  word count, with a "• Bullet" button. Enter continues a "- " list, and Enter on an empty bullet
  ends it. "Finish session" files the notes as the next numbered story part and clears the page.
  *(2026-12-30)* *Shipped (the list part, on our model):* every journal text continues "- " lists on
  Enter (empty bullet ends it, Shift+Enter = plain line) and saves as you type; the running session's
  recap has "• Bullet". No word count, no story parts — the session recap is the notepad.
- [x] **60. Quick add during a session** — one input with a kind picker: person, place, thread or
  backpack item. "Name: who they are" splits into name and text, and the new entry is marked as
  appearing in this session. *(2026-12-30)* *Shipped:* Person / Place / Quest on the running session;
  a known name gets the text as a new notes line; the session lists them ("Noted:"), the entries list the
  session ("In:"), the timeline has a line; focus stays for the next one.
- [x] **61. Light formatting in journal texts** — a blank line starts a paragraph, "- " makes a
  bullet, "### " a heading, `**bold**` bold text. The fork's `mdLite` does this in about 20 lines,
  escaping the text first. *(2026-12-30)* *Shipped:* recaps, notes and pages read formatted (tap or
  ✎ Edit to change them); names of people, places and quests in them are links.
- [x] **62. Write up a session with Claude** — the fork sends the raw session notes (often German)
  and the known lists to Claude and gets JSON back. The answer holds a story chapter in the previous
  chapter's style; new people, places and factions; new facts and status changes for known ones;
  new and solved threads; loot gained and items gone; and a rewritten "Where things stand". The raw
  notes stay beside the chapter. "✨ Find new names" does only the names, mid-session. **This needs
  the claude.ai artifact runtime** (`window.claude`), which the GitHub Pages / `file://` app doesn't
  have. A version without a server: the app builds the prompt, you paste it into any Claude chat
  and paste the JSON answer back, and the app shows the changes before it applies them.
  *Shipped (2026-12-30), the copy-and-paste version:* "✨ Write up with Claude" on every session. Step 1 copies
  the prompt (the session's recap / next time / quick adds / timeline, the known people, places, quests, open
  threads, inventory, "Where things stand", the previous chapter for style; the JSON schema and rules);
  step 2 is any Claude chat; step 3 takes the answer (code fences and text around it are fine) and shows
  every change as a ticked checklist — chapter, new people / places / quests, facts and status changes,
  threads new and solved, items gained (merged like quick add) and gone, the overview. Apply = one ↶ step;
  the chapter shows above the raw recap, which stays. Anything about an unknown entry is listed as left out.

Robustness & look

- [x] **63. Keep the field you're typing in when the page goes away** *(2026-12-30)* — on `pagehide`,
  `beforeunload`, `blur` or a hidden `visibilitychange`, fire `change` on the focused input, so
  closing the Home Screen app mid-edit doesn't lose it. The fork's `flushEdits` is about 10 lines.
  Quick win. *Shipped:* only when the text changed since focus (nothing saves twice), the cursor goes back
  into the redrawn field, and a pending automatic backup file is written at once.
- [x] **64. In-app dialogs instead of alert / confirm / prompt** *(2026-12-30)* — a small promise-based `dialog()`
  with a title, text, an optional input and a danger button, plus Esc / Enter. The app still has 25
  native calls. They look out of place in the Home Screen app, and embedded frames block them.
  *Shipped:* all 25 replaced. Questions are iOS-style cards above the open sheet (the verb on the
  button, Delete in red with Enter on Cancel); short notices are toasts, summaries and errors a card.
  Cancel on "Character name?" now cancels instead of creating "New Hero".
- [x] **65. Copy box when a file can't be saved** *(2026-12-30)* — where a download doesn't work, export shows the
  JSON in a text box with a Copy button. *Shipped:* also on request (menu "📋 Copy character as text",
  Backups "Copy as text") with "📋 Import pasted text" as the way back; the iPhone Home Screen app saves
  files through the share sheet (Save to Files, AirDrop), and a cancelled share doesn't count as a backup.
- [x] **66. Theme switch** *(2026-12-30)* — Light / Dark / System in the menu (`data-theme` on `<html>`). Today the
  app only follows the system setting. *Shipped:* ☰ → Appearance: System / Light / Dark (System is the default and
  follows the phone). Set before the first paint, so no flash; the browser bar colour follows; one set of dark
  styles serves both Dark and System-at-night.
- [x] **67. Portraits out of localStorage** *(2026-12-30)* — the fork keeps portraits as separate files. Here,
  IndexedDB (like map pictures) would keep characters small and leave room in the ~5 MB
  localStorage limit. *Shipped:* portraits move into the browser's picture store (IndexedDB) after the next save;
  the character keeps a reference. Exports, backups and "copy as text" still carry the picture inline (older app
  versions can read them); a browser without IndexedDB keeps it inline as before. Transparent pictures stay
  transparent (WebP / PNG instead of JPEG). Backups → Storage says how much of the ~5 MB the characters use.
