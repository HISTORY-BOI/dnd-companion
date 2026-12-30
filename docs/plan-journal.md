# Journal (#45)

Status: built · Decided 2026-12-23: the Journal is its own page in the bottom bar; sessions are
started/ended in the app and collect what happens; tabs Sessions / People / Quests / Places plus free
pages; **the sheet keeps its small Notes card** (copy and paste between the two).

Inspiration: D&D Beyond's fixed note sections (Allies, Enemies, Backstory, Other) and the many requests
for custom tabs; Tidy 5e's Journal tab (free entries); player note guides (a short session log, separate
NPC / quest / loot lists, "what do I care about next session?"); Obsidian's Session Log plugin (the
recap writes itself while you play) and campaign vaults (an NPC page lists the sessions it appears in).

## Model

`ch.journal` (created on first use, travels with the character's JSON export):

- `sessions[{ id, n, title, date, started, ended, recap, next, events[{t, msg}], stats{}, noted?[ids] }]`, `active`
  (`noted`: people / places / quests added or noted with quick add while it ran)
- `people[{ id, name, role, where, attitude: ally|neutral|foe|unknown, status, notes, group? }]` (one group per person, #68)
- `quests[{ id, title, giver, status: open|done|failed, reward, notes }]`
- `places[{ id, name, notes }]`, `pages[{ id, title, text }]` (Backstory first, ＋ Page for more)
- `overview` + `overviewAt` ("Where things stand", #54), `threads[{ id, text, done, answer?, sessionId?, solvedIn? }]` (#55)
- a session's `chapter` / `chapterTitle`: the write-up (#62), kept beside the raw `recap`

## Behaviour

- **▶ Start session N** (Journal, Sessions tab): while it runs, every Log line goes into the session
  (up to 1000 — the Log itself keeps 25), and `track()` counts actions used, damage taken, healing,
  drops to 0 HP, natural 20s / 1s, rests, level-ups, new items. A "● Session N" chip sits in the
  combat bar. **■ End session** opens it for the recap; "From the app" lists the counts and a timeline.
- **Links:** names of people, places and quests in a recap / "next time" / notes become chips that
  jump to them; people and places list the sessions that mention them (whole words, any case).
- **Sheet:** an "Open quests" card (only when there are open quests) next to the Notes card.
- **Search** across sessions (incl. their timelines and chapters), people, quests, threads, places, pages and
  "Where things stand".
- **Where things stand** (#54): a pinned card on top of the Sessions tab; after a session ends it offers an
  update (a link, never a dialog).
- **Threads** (#55): its own tab, a checklist; ticking asks for the answer in place; solved ones fold away;
  quick add "Thread"; the sheet shows the newest three open ones.
- **Write up with Claude** (#62), by copy and paste only (the app makes no network calls): copy the prompt →
  any Claude chat → paste the JSON answer → a checklist of the changes → Apply (one undo step). The prompt
  asks for English, "you" = the character, names kept as written (notes are often German).
