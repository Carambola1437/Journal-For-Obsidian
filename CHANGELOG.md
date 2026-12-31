# Changelog

## 2.1.0 — Map view

- New **Map** mode alongside Timeline and Calendar: every entry with stored coordinates appears as a pin; entries sharing a place are grouped with a count badge.
- Pins use the first entry's photo as a circular thumbnail when available; clicking a pin opens a preview card listing the entries there, and clicking a row opens it in the configured editor.
- Map controls: zoom in / out, **fit all places**, and the map automatically frames all located entries the first time it opens.
- Badges show how many places are on the map and how many entries still have no location.
- Extracted `MapSurface` (tile grid, drag pan, wheel zoom, markers, fit-bounds, WGS-84 ⇄ GCJ-02 conversion) shared by the new map view and the location picker modal; the modal's duplicated tile code was removed.
- Works with all three providers (OpenStreetMap, Mapbox, Amap); switching provider in settings rebuilds the map and re-attaches markers.
- Map view strings added for all 11 locales (161 keys).

## 2.0.0 — Refactor & interface redesign

### Interface
- New warm‑paper design system (`src/styles/app.css`) driven by `--aj-*` tokens for light and dark themes.
- Home: centred reading column, serif editorial title, pill **Timeline / Calendar** segmented control, terracotta **New Entry** button, soft rounded cards, metadata chips, quiet footer.
- Calendar: compact rounded day tiles instead of full‑width square cells.
- Editor: large serif title, pill date / weather / location fields, friendly empty‑photo area, card‑like Markdown Live Preview surface with icon toolbar and a subtle save indicator.
- Pane‑aware `@container` rules (plus viewport fallbacks) for narrow side‑by‑side leaves.
- “On This Day” strip now has a visible heading.
- Card menu uses real buttons with ARIA roles and shared outside‑click handling.

### Refactoring
- `JournalEntryEditor` split into `useJournalDraft` (state, debounced **serialized** autosave, flush on switch/close), `EntryMetaFields`, `EntryGallery` and a small composition component.
- One `openEntry(app, file, settings)` helper used by cards, calendar days, memories and new entries — removed four copies of open/tab logic.
- Map modal: reusable tile elements instead of rebuilding the DOM on every pointer move; in‑flight geocode/search requests are aborted on clear/close.
- `refresh()` now bumps a revision token so `useJournalEntries` actually reloads; stale loads are ignored via a generation counter.
- Settings tab rewritten from 640 lines to focused render methods with shared vault helpers; date‑field custom input logic deduplicated.
- Shared `Icon` component, `useClickOutside` hook, `imageLinks` utilities; stats strip no longer uses `dangerouslySetInnerHTML`.
- Styles split into `src/styles/base.css` + `src/styles/app.css`, combined by `scripts/build-css.mjs` (`npm run build` runs everything).

### Fixes
- Frontmatter fallback regex no longer lets `\s*` cross a newline, which made an empty `weather:` pick up the next `location:` line. Cache version bumped so stale entries re‑extract.
- Card memo comparison now accounts for weather, location and image paths.
- Autosave writes can no longer race each other or overwrite a file that failed to load.

## 1.x
- Apple Journal–style plugin based on Journal‑For‑Obsidian: timeline, calendar, On This Day, photo grids, Markdown previews and Live Preview editor, encrypted per‑provider map keys (OSM / Mapbox / Amap), worldwide place search, reverse‑geocoded place names, 11 locales.
