# Places, locations and maps (Journal, after #45)

Status: building on branch `places-maps` · Asked 2026-12-30: "connect the places notes with the
locations for character locations" + "a place to add maps".

## Model (all optional on old journals)

- `places[{ id, name, notes, parentId?, map?: { id, w, h }, pins?: [{ id, x, y, placeId }] }]`
  - `parentId`: the place it lies in (Sword Coast › Waterdeep › Yawning Portal). Cycles are refused.
  - `map`: one picture per place. The image itself is **not** in the character: it lives in IndexedDB
    under `map:<id>` (localStorage holds ≈5 MB for everything, a map alone can be 1 MB) and in
    `MAPS.cache` while the app runs. Backups and "Export all" carry `maps: {id: dataURL}`; a single
    character export carries `mapImages` — import and restore put them back into the store.
  - `pins`: x / y are fractions of the picture (0–1), so they stay put at any zoom. Every pin is a
    place (`placeId`) — "one place per thing"; a new pin can create the place, as part of this one.
- `people[].placeId`, `quests[].placeId`: where they are / where it happens. Typing a known place
  name links it; an unknown name stays text (`where`) with "＋ Make it a place". Old `where` texts
  that match a place link up by themselves (`linkWhere`).
- `journal.here`: the place the party is at now. Setting it logs "📍 Now at …" (so a running session's
  timeline has it) and adds the place to `session.places`.

## Behaviour

- Places tab: a strip of maps on top, then the places as a tree (children under their parent).
- A place shows its path, "Places here", "People here", "Quests here", the sessions it was visited in
  or mentioned, its map (thumbnail → viewer) and **📍 We're here**.
- The Journal page shows "📍 <here>" on every tab.
- Map viewer (a wide sheet): pan with one finger / the mouse, pinch or wheel to zoom, double-tap to
  zoom in, + / − / Fit. **Edit pins**: tap the map to drop a pin (pick a place or name a new one),
  drag a pin to move it. Tapping a pin shows the place: open it, open its own map (drill down),
  "We're here", remove the pin. The pin of the party's place — or of the place that contains it —
  is highlighted. A place whose parent has a map gets a "‹ <parent> map" button.
- Deleting a place: people and quests keep its name as text, its children move up to its parent,
  pins pointing at it go, `here` is cleared. Map pictures nobody refers to any more (not even a
  snapshot) are swept from IndexedDB at start.
