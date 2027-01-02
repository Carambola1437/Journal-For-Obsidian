# Apple Journal for Obsidian

An **Apple Journal–style diary** for Obsidian. It turns a folder of Markdown notes into a warm, book-like journal with a daily writing feed, a month calendar, "On This Day" memories, photo grids, and small weather/location details — all stored locally in your vault.

> Based on the excellent [Journal-For-Obsidian](https://github.com/Lam-L/ObJournal) project.

**Read in your language:** [English](README.md) · [简体中文](README-zh_cn.md) · [日本語](README-ja.md) · [繁體中文](README-zh_tw.md)

[![Install via BRAT](https://img.shields.io/badge/BRAT-Install%20Apple%20Journal-8A2BE2?style=for-the-badge)](obsidian://brat?plugin=Carambola1437/Journal-For-Obsidian)
[![GitHub release](https://img.shields.io/github/v/release/Carambola1437/Journal-For-Obsidian)](https://github.com/Carambola1437/Journal-For-Obsidian/releases)
[![Fork of ObJournal](https://img.shields.io/badge/fork%20of-Lam--L%2FObJournal-181717)](https://github.com/Lam-L/ObJournal)

> **0.1.0 — first public beta.** This repository is a GitHub fork of [Lam-L/ObJournal](https://github.com/Lam-L/ObJournal) (MIT); upstream history is preserved.

![Journal timeline](docs/screenshots/home.png)
![Calendar](docs/screenshots/calendar.png)
![Entry editor](docs/screenshots/editor.png)

---

## Features

### Journal feed
- Entries grouped as **Today**, **Yesterday**, then by month, in descending order.
- Each entry card shows its title, a text preview, a date, optional **weather** and **location**, and an Apple-style photo grid.
- Click a card to open the note; use the card menu to move it to trash.

### Journal groups
- Notes are organised as **default folder → group → notes**: every group is a custom-named folder inside the default folder (at the vault root when the default folder is “scan entire vault”). The first time the plugin is used a group named **手记** is created automatically.
- Settings → **Journal groups** lets you switch the **current group**, rename a group (its folder is renamed too), remove a group from the list (folder and notes are kept) and add a new group (its folder is created).
- The Apple Journal ribbon icon always opens the **current group**; new entries are saved in the current group's folder.

### Analysis & calendar
- The feed opens with an **Analysis** card: the exact total word count on the left, entries written this year and total days with entries on the right. Click the card to open the **Analysis** view.
- The Analysis view shows eight detailed statistics — total words, words this year, entries this year, total days, current streak, longest streak, photos and average words per entry — followed by the **month calendar** with entry dots and cover thumbnails (moved out of the header tabs) and the entry list below it.
- Click a day in the calendar to open that day's entry; the back button at the top-left (or the Timeline tab) returns to the feed.

### Map view
- The **Map** tab shows every entry that has coordinates as a pin; entries at the same place are grouped with a count badge.
- Pins show the first entry's photo (or an accent dot); click a pin to preview the entries there and open one.
- Drag to pan, scroll or use the buttons to zoom, and use the fit-all button to frame every place. Badges count located places and entries without a location.
- Uses the configured map provider (OpenStreetMap / Mapbox / Amap) and the shared `MapSurface` renderer.

### On This Day
- A horizontal strip of entries written on the same month/day in previous years, with a "N years ago" label.

### Daily writing
- A **New Entry** button creates a dated note (`YYYY-MM-DD.md`) with frontmatter:
  ```yaml
  ---
  date: 2026-12-20
  weather:
  location:
  ---
  ```
- You can supply your own template in Settings; `{{date}}`, `{{year}}`, `{{month}}`, `{{day}}`, `{{title}}` and `{{time}}` are replaced automatically.

### Journal entry editor
- Clicking an entry opens a dedicated editor where **photos are grouped at the top and prose is written below** — images never sit in the middle of your text.
- Add photos with the icon-only **Add photos** button in the Photos header: choose **From album** (phone album / camera roll, or the desktop file picker) or **From vault** (existing images). Imported photos are copied into your Obsidian attachment folder and embedded in the note; you can remove or reorder them with the controls on each thumbnail.
- **Audio**: the icon-only mic button (left of Add photos) opens an audio menu — **Record audio** opens a recorder dialog with start / stop, a timer, in-dialog playback, retake and confirm; **Import audio** copies audio files from the device into the vault; **From vault** lets you pick existing audio files in the vault. Recordings are saved into the same attachment folder as `recording-YYYYMMDD-HHmmss.<ext>` and embedded in the note as audio attachments after the photos; the editor lists them with play / pause, a progress line, duration and a remove button.
- Photos with EXIF metadata are scanned for capture time, place name and GPS. Nothing is auto-filled: open the date picker to pick a **photo thumbnail** from “Use a photo’s time”, or open the location picker to pick a **thumbnail** from “Use a photo’s location”. The location comes from the photo’s own metadata — EXIF GPS when present, otherwise the place name in the photo’s `ImageDescription` (geocoded to coordinates on pick; the name is kept as text if geocoding fails). Apple Journal map-card images are not photos and are never offered as photo locations. The location field always shows a place name — never the raw coordinate pair; if the lookup fails you get a notice asking you to check the map provider or API key.
- **Default image save location**: in Settings → Photos you can choose the vault root or any folder inside the vault (or create a new folder such as `attachments/Photos`). Photos imported from the album are saved there; missing folders are created automatically. Existing images are not moved.
- **Full-screen image preview**: click any photo or image (editor photos, timeline cards, Markdown preview images, map popup thumbnails) to view it full screen; click anywhere or press Escape to close. No extra buttons are shown. Zoom with the mouse wheel / trackpad scroll (around the pointer) or a trackpad / two-finger touch pinch (1×–8×), and drag to pan while zoomed.
- **Compact home feed**: tight header, analysis card and card spacing, with home photo galleries capped at 220px and shown as equal-width tiles (1 / 2 / 3 / 4 / 5+ photos) so more entries fit on screen.
- **Two interface styles**: Settings → Appearance → **Interface style** lets you switch between **Lucian (new)** — built on the Lucian UX/UI tokens and ported elements (sliding segmented control, gradient analysis card with rolling numbers, floating-label fields, thumbnail-to-lightbox zoom) — and **Classic (original)**, the warm-paper Apple Journal design. Both are bundled; switching is instant.
- The title and a compact **three-dot** button share one row. Clicking the dots opens a **floating panel** with the editable date / weather / location fields (date picker with photo-time shortcuts, weather options, place name + map picker). The panel overlays the content below rather than pushing it down; the note is saved automatically.
- The writing area is a single-area **Markdown Live Preview editor** with a formatting toolbar: markers are hidden in place while you type, so there is no split pane. Home-page cards render their excerpts as Markdown using Obsidian's own renderer.
- The underlying Markdown file keeps the same order (frontmatter → image links → text), so the layout also holds when opened in Obsidian's Markdown editor.
- Disable **Use the journal entry editor** in Settings if you prefer Obsidian's native Markdown editor.
- Optionally enable **journal-style image layout in Live Preview** so embedded images use the same 1–5+ grid as entry cards.

### Details
- **Multi-language (11 locales)**: English, 简体中文, 繁體中文, 日本語, Français, Deutsch, Español, 한국어, Português, Русский, Italiano — automatically follows Obsidian's language setting, including localized date formatting, weather options and map/place search results.
- Virtualized list for smooth scrolling, with file watchers for create/edit/delete/rename.
- Local-only IndexedDB cache for entries and thumbnails (200 MB thumbnail quota, LRU eviction). No network requests.

### Not included
- **Suggestions / prompts / "moments to write about" are intentionally not implemented.** This plugin is a quiet, private place to write — it never analyzes your photos, location, or calendar to recommend topics.

---

## Installation

### BRAT (one-click beta install)

1. Install [BRAT](https://github.com/TfTHacker/obsidian42-brat) from Obsidian's Community plugins.
2. Click **[Install via BRAT](obsidian://brat?plugin=Carambola1437/Journal-For-Obsidian)**, or open BRAT settings → **Add beta plugin** and enter `Carambola1437/Journal-For-Obsidian`.
3. Pick version `0.1.0`, confirm, and enable **Apple Journal**.

### Manual install

Download `main.js`, `manifest.json` and `styles.css` from the [0.1.0 release](https://github.com/Carambola1437/Journal-For-Obsidian/releases/tag/0.1.0), copy them into `{vault}/.obsidian/plugins/apple-journal/`, reload Obsidian and enable **Apple Journal** in Community Plugins.

## Usage

1. Open Settings → **Apple Journal** and choose a journal folder (or "Scan entire vault").
2. `Ctrl/Cmd + P` → **"Open Apple Journal"**.
3. Click **New Entry** to write today's journal entry.

## Settings

| Setting | Description |
|---|---|
| Default folder | Journal folder. Required before opening the view. |
| Date field | Frontmatter field for dates, or "No selection" to use file creation time. |
| Template folder / file | Optional `.md` template for new entries. |
| Use the journal entry editor | Open entries with photos above and writing below (on by default). |
| Editor image layout | Apply the journal photo grid in Live Preview notes in the journal folder. |
| Map provider / API key | OpenStreetMap (free, no key; automatic tile mirrors + Photon search/reverse geocoding), Mapbox (`pk....` token) or Amap / 高德地图 (Web服务 API key). All localized to Obsidian's language. |
| How to open notes | New tab or current tab. |
| Statistics bar | Show consecutive days, word count and days with entries. |
| Maintenance | IndexedDB usage and cache clearing. |

## Build from source

```bash
npm install
npm run build
```

`npm run build` type-checks, combines the two CSS layers into `styles.css`, and bundles the plugin. Use `npm run build:css` when you only change styles.

Stack: React 18, TypeScript, esbuild, @tanstack/react-virtual, CodeMirror 6.

## Interface (v2)

- **Home** — centred reading column, serif editorial title, pill segmented control for *Timeline / Calendar*, terracotta **New Entry** button, soft rounded cards with photo grids, metadata chips and a quiet footer.
- **Calendar** — compact rounded day tiles with accent tint for days with entries and an accent circle for today.
- **Editor** — centred writing measure, large serif title, pill date / weather / location fields, photo drop area, and a card-like Markdown Live Preview surface with an icon toolbar and unobtrusive save indicator.
- **Design tokens** — light and dark palettes are driven by `--aj-*` variables in `src/styles/app.css`; pane-aware `@container` rules keep side-by-side narrow leaves usable.

## Code structure

| Path | Responsibility |
|---|---|
| `src/main.ts` | Plugin lifecycle, views, commands, ribbon button, encrypted settings storage |
| `src/view/` | Obsidian `ItemView` hosts for the journal and the entry editor |
| `src/components/JournalViewContainer.tsx` | Home data loading, providers and view composition |
| `src/components/JournalHeader.tsx` · `JournalCard.tsx` · `JournalCalendar.tsx` · `OnThisDaySection.tsx` | Home sections |
| `src/components/JournalEntryEditor.tsx` | Editor composition; draft logic lives in `src/hooks/useJournalDraft.ts` |
| `src/components/JournalMap.tsx` | Map view: place clusters, photo pins, preview popup |
| `src/components/entry/` | `EntryMetaFields` (title/date/weather/place) and `EntryGallery` (photos) |
| `src/components/ui/Icon.tsx` | Shared SVG icon set |
| `src/hooks/` | Data loading, calendar month, scroll virtualizer, thumbnails, place-name display |
| `src/utils/openEntry.ts` · `createEntry.ts` · `noteFormat.ts` · `imageLinks.ts` | Entry navigation/creation and the note format (frontmatter → images → text) |
| `src/utils/geocoding.ts` · `placeNames.ts` · `coordinates.ts` · `LocationMapModal.ts` | Provider-aware maps, worldwide place search, WGS-84 ⇄ GCJ-02 conversion, place-name cache |
| `src/utils/MapSurface.ts` | Reusable tile map surface: pan/zoom, markers, fit-bounds (shared with the location picker) |
| `src/storage/` | IndexedDB entry + thumbnail cache |
| `src/settings/` | Settings tab and vault helpers |
| `src/i18n/locales/` | 11 locale dictionaries |
| `src/styles/base.css` + `src/styles/app.css` | Component foundations and the v2 design layer, combined by `scripts/build-css.mjs` |

## License

MIT
