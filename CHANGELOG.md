# Changelog

## 0.3.0 — Journal groups

- New **Journal groups**: notes now live in `<default folder>/<group>/<notes>` — every group is a custom-named folder directly inside the default folder (at the vault root when the default folder is “scan entire vault”).
- The first time the plugin is used it creates a group named **手记** (folder `<default folder>/手记`) and makes it the current group.
- Settings → **Journal groups**: switch the **current group** (dropdown), rename a group (its folder is renamed too and per-folder settings follow), remove a group from the list (its folder and notes are kept) and add a new group (its folder is created). The open journal view switches to the current group's folder immediately.
- Clicking the Apple Journal ribbon icon (or opening the view) always opens the **current group**; the new-entry button, the empty-state button and the view itself use the current group's folder. Changing the default folder moves the group folders along when the destination does not exist yet.
- A group folder's date-field setting falls back to the default folder's (then the vault-wide) setting; file-system watchers match folder paths segment-safely; the Live Preview journal image layout now also applies to notes inside group folders.

## 0.2.2 — Photo locations from photo metadata & zoomable image preview

- The location picker's **Use a photo's location** shortcuts now list the entry's real photos (their thumbnails) and read each photo's own location metadata: EXIF GPS when the photo has it, otherwise the place name stored in the photo's EXIF `ImageDescription` (UTF-8, e.g. “京南一品”, “Cangzhou, Hebei”). A place-name-only photo is geocoded to coordinates when picked; if geocoding is unavailable the place name is kept as the location text. The option caption shows the place name (falling back to the file name for GPS-only photos).
- Apple Journal **map-card images** (`multiPinMap` thumbnails, which carry GPS but no capture date) are no longer offered as photo locations — `loadPhotoMetadataCandidates` skips them. The imported notes no longer embed the map cards, and the vault's import script skips `multiPinMap` assets.
- Photo metadata parsing (`exif.ts`) now reads IFD0 `ImageDescription` as the photo's place name and decodes UTF-8 text correctly.
- The full-screen image lightbox now supports **zoom**: the mouse wheel / trackpad scroll zooms around the pointer, a trackpad pinch (`ctrlKey` wheel) or two-finger touch pinch zooms around the fingers (1×–8×), and the zoomed image can be dragged to pan (clamped to the viewport edges). There are still no visible buttons — a clean click / tap or Escape closes the preview; a drag or pinch does not count as a click.
- `src/utils/imageZoom.ts` holds the pure zoom / pan math (zoom around a point, pinch, pan clamp, wheel factor); the lightbox uses `translate(tx, ty) scale(scale)` on the image and restores the CSS transform at 1×. The preview prototype (`design/preview`) mirrors the same behaviour.

## 0.2.1 — Analysis card: detailed stats & calendar

- Home stats are now a single **Analysis** card styled like a burgundy gradient banner: the title “分析” sits top-left, the exact total word count is the large number on the left with the “个字 - 总数” label, and two compact rows on the right show **entries this year** (book icon) and **total days** (calendar icon). Numbers are exact integers (no k / w abbreviation); the big total keeps the Lucian rolling count-up.
- Clicking the card opens a new **Analysis** view: a back button + “分析” heading, a **Detailed stats** grid of eight tiles (total words, words this year, entries this year, total days, current streak, longest streak, photos, average words per entry), then the **month calendar** with the entry list below it (plus On This Day).
- The standalone **Calendar** tab was removed from the header — the calendar now lives inside the Analysis view, reachable from the card. The header keeps Timeline and Map; no tab is highlighted while the Analysis view is open, and the back button (or the Timeline tab) returns to the feed. The Analysis card is always shown on the timeline (the old `showJournalStats` gate is no longer used) and is hidden in Map mode.
- The Analysis card explicitly stretches its content and keeps it left-aligned, so Obsidian's global `button` rule (`align-items: center; justify-content: center`) no longer collapses it into a centred block: the total words stay on the left edge and the entries-this-year / total-days rows sit on the right edge.
- `StatisticsCalculator` gains year-scoped entry / word counts, longest streak (DST-safe) and average words per entry.
- Localization: 12 new stats strings across all 11 locales (223 keys each); the Chinese typo “连续纪录天数” is corrected.

## 0.2.0 — UI refactor: compact feed, Lucian & classic themes, voice recordings & audio import

- Clicking a photo in the entry editor, a photo on a timeline card, an image in a card’s Markdown preview, a map popup thumbnail, or an image in the Live Preview / reading-mode journal layout now opens a **full-screen preview**.
- No zoom buttons, close buttons, or captions are added: click the image to open it, then click anywhere or press Escape to close.
- The preview uses the original image (not the cached thumbnail), fits the screen on desktop and mobile, locks background scrolling, and restores focus when closed.
- Compact home feed: the header, stats boxes, cards, metadata, preview and footer spacing are all tighter, so several entries fit on one screen. Home photo galleries are capped at 220px tall and use equal-width tiles (1 photo = banner, 2 photos = two tiles, 3 / 4 / 5+ photos = 3 / 4 / 5 equal tiles, the last tile keeping the +N overlay); editor and reading-view galleries are unchanged. Timeline / Calendar / Map tabs and the New entry button are now icon-only (tooltips and accessible labels preserved), using custom-drawn SVG icons including a timeline and book-plus icon.
- **Lucian UI refactor (optional)** — a new interface style built on the Lucian UX/UI design tokens (`--ux-*`, from [lucian-uxui-prompt](https://github.com/Seokwoooo/lucian-uxui-prompt), MIT © Seokwoooo) and ported elements: sliding segmented control (047), layered editorial card hover (049), thumbnail-to-lightbox zoom (061), hairline stats card with count-up numbers (426), notched floating-label fields (025) and the Lucian-styled delete dialog (436). Neutral surfaces, violet accent, soft layered shadows, gradient primary buttons and spring motion.
- **Settings → Appearance → Interface style**: switch between **Lucian (new)** and **Classic (original)** at any time. Classic keeps its warm-paper palette, orange accent and serif headings in `src/styles/app.css` (now with the 12px meta text and compact home layout); the Lucian layer lives in `src/styles/lucian.css` and is scoped to `body.aj-ui-lucian`. Default is Lucian.
- Classic interface readability: header date, stats labels, entry meta chips and card dates now use the new `--aj-font-xs` token (12px) instead of 10–10.5px.
- Lucian readability pass: secondary text (header date, stats labels, entry meta, card dates, field labels, photo count and writing label) is at least 12px, and the muted ink token now clears 4.5:1 contrast on both light and dark surfaces.
- Calendar view: more compact month grid (56px cells, tighter section padding), weekday labels at 12px with full muted-ink contrast.
- Map view: the pin count badge is no longer clipped by the marker's rounded frame, and the popup header, entry meta, pin count and map attribution are all at least 12px.
- Lucian entry editor: the date / weather / location fields are flatter (42px tall instead of 56px) with tighter padding and label line-height, while the inputs keep a 24px click target.
- Entry editor photos: **From album** and **From vault** are merged into one icon-only import button (image-plus icon, title “Add photos”); clicking it opens a small menu with the two import choices. The empty-photo state keeps its two entry points.
- Entry editor: the “Photos” label was removed from the attachment section heading, leaving only the right-aligned audio and photo buttons — room for videos and other attachments as well as images.
- Entry editor meta: date, weather and location are collapsed into a **three-dot button** on the same row as the title — the row never wraps, at any width. Clicking the dots opens a **floating panel** with the three editable fields; the panel overlays the content below (photos, writing area) instead of pushing it down. The date calendar (incl. photo-time shortcuts), weather options and location map picker all work inside the panel, with Escape closing the inner picker first and then the panel.
- Entry editor **audio**: the icon-only mic button to the left of the Add photos button opens an audio menu with **Record audio**, **Import audio** and **From vault**. Record audio opens a recorder dialog (start / stop, timer, in-dialog playback, retake, cancel, confirm); Import audio copies audio files from the device into the vault’s attachment folder; From vault lets you multi-select existing audio files in the vault. Recordings are saved as `recording-YYYYMMDD-HHmmss.<ext>` (`.webm` on Chromium, `.m4a` / `.ogg` where that is what the platform records); all audio is embedded in the note as audio attachments after the photos and listed in the editor with a compact play / pause player, progress line, duration and remove button. Audio embeds are parsed separately from images (`noteFormat`), so existing photo notes are unchanged and audio-only entries work too. The attachment heading row stays available when an entry has no photos yet.
- Entry editor: the attachment **count badge was removed** — the heading row now only holds the right-aligned audio and photo buttons.
- Recorder dialog guards: the big button is inert while the microphone prompt is open or a take awaits confirmation, retry is disabled when recording is unsupported, and an empty take is rejected instead of being saved as a 0-byte file.
- The weather picker inside the floating date / weather / location panel anchors to its field’s right edge, so it stays inside the viewport at every panel width (including 481–624px).
- Lucian date picker: the selected day in the calendar popover uses the accent-ink token, so it stays readable on the light-violet dark-theme accent (9:1 instead of 2.15:1).
- Calendar title in the date picker paints in its final ink colour immediately (no colour transition), removing a transient black frame while the view opens.
- Localization: all 11 locales carry the new strings for the interface style switch, the date / weather / location button, the audio recorder and audio import (211 keys each).

## 0.1.7 — OSM mirrors & China-friendly geocoding

- OpenStreetMap tiles now automatically fall back across keyless mirrors: OSM Japan → OSM Germany → OSM France HOT → official OSM. The official server can be unreachable in some regions (e.g. mainland China).
- OSM place search and reverse geocoding now use **Photon** (`photon.komoot.io`, OpenStreetMap data, no key), which is reachable from mainland China; Nominatim is no longer required.
- Attribution remains “© OpenStreetMap contributors”; Mapbox and Amap are unchanged.

## 0.1.6 — Keyless OpenStreetMap tiles

- Fixed the OpenStreetMap provider showing “API KEY REQUIRED” tiles: CARTO’s basemap service now requires an API key, so OSM mode now uses standard `tile.openstreetmap.org` tiles, which need no key.
- Map attribution in OSM mode is now “© OpenStreetMap contributors”.
- Mapbox and Amap providers are unchanged and still use their configured API keys.

## 0.1.5 — Choose where album photos are saved

- New **Photos → Default image save location** setting: choose the vault root or any folder inside the vault (nested folders supported).
- A **New folder** field creates a folder inside the vault (e.g. `attachments/Photos`) and sets it as the default in one step.
- Album imports now save into the configured folder (created automatically if missing); duplicate filenames still get numeric suffixes, and existing images are not moved.
- This setting applies to album imports and overrides Obsidian’s global attachment location for those imports. Paths are validated: relative paths only, no `..`, and no hidden folders.
- Plugin metadata now lists **Carambola1437** as the author.
- 13 new localized strings for all 11 locales (184 keys).

## 0.1.4 — Photo places always resolve to a place name

- Selecting a photo’s location now **resolves the map place name before applying it**. The editor never shows the raw coordinate pair as the place name: the field displays “Looking up place name…” while the lookup runs, then the resolved name.
- If the lookup fails, a clear notice asks you to check the map provider or API key, and the name field stays blank instead of showing coordinates. The coordinates themselves are still stored in the note’s frontmatter.
- Amap reverse geocoding now requests POIs (`extensions=all`) and uses the nearest POI at the point (within 80 m) or a concise formatted address — e.g. “琨阳购物广场” or “肃宁县肃宁镇市场小区12号楼” — instead of only the province/city/district/township. It also handles `city: []` for municipalities.
- Reverse-geocoding requests are de-duplicated, time out after 6–12 s, retry transient network failures, and are only serialized for Nominatim; Amap/Mapbox no longer wait behind the 1.1 s Nominatim queue.
- Cache entries that contain raw coordinates are ignored, and home/map cards no longer fall back to coordinates when a name is unavailable.
- Two new localized strings for all 11 locales (171 keys).

## 0.1.3 — Photo time & place options as thumbnails

- The photo shortcuts inside the date picker are now a **thumbnail grid** (photo preview + detected date) under the title “Use a photo’s time”, instead of filename-only text rows.
- The location picker shows a **horizontally scrollable row of photo thumbnails** with a pin badge and a small filename caption under the title “Use a photo’s location”.
- Thumbnails use Obsidian resource URLs (`app://…`) so they work on mobile; if a thumbnail cannot be produced the UI falls back to an image/pin icon.
- Filenames remain available as hover titles and accessible labels (“Use <photo>’s time/location”).
- Two new localized titles for all 11 locales (169 keys).

## 0.1.2 — Photo time & place as optional shortcuts

- Photos imported into a journal entry are now scanned for **EXIF capture time and GPS coordinates** (pure TypeScript parser for JPEG, PNG `eXIf`, WebP `EXIF` and HEIC/HEIF/AVIF `Exif` items).
- Detected metadata is **never filled in automatically**. Instead:
  - the date picker lists **“Use <photo>'s time”** shortcuts with the detected date;
  - the location picker lists **“Use <photo>'s location”** shortcuts that drop a pin at the photo's GPS position (stored as WGS-84 coordinates, place name reverse-geocoded in the background).
- EXIF is extracted from the original file before HEIC → JPEG conversion, and cached locally keyed by `path@mtime`, so converted iPhone photos keep their metadata; replacing a photo invalidates its cache entry.
- Coordinates from photos are treated as WGS-84 and converted for Amap tiles like any other location.
- New strings for all 11 locales (167 keys).

## 0.1.1 — Import photos directly from the phone album

- The entry editor's photo section now has **From album** (primary) and **From vault** (secondary) actions.
- “From album” opens the system photo picker on mobile (and the file picker on desktop) via `<input type="file" accept="image/*" multiple>`; selected photos are copied into the vault's attachment folder and embedded in the journal note.
- Attachment location follows Obsidian's *Default location for new attachments* setting (`FileManager.getAvailablePathForAttachment`, Obsidian 1.5.7+); older versions fall back to an `attachments/` folder next to the note.
- Safe filenames (illegal characters removed, length limited), automatic name de-duplication, sequential import with progress indicator, and a clear failure notice for unsupported files.
- HEIC/HEIF photos from iPhones are converted to JPEG when the WebView can decode them (max 4096 px), so they also display on desktop; other formats keep their original bytes.
- New strings in all 11 locales (165 keys).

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
