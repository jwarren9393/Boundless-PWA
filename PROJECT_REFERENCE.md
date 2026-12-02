# Boundless PWA — Project Reference

> **Purpose:** Technical encyclopedia for agents and collaborators — architecture, data model, file tree, tests, and how Flutter features map to the web version.
>
> **Status and roadmap:** [`AGENTS.md`](AGENTS.md) · **User guide:** [`README.md`](README.md)
>
> **Last updated:** 2026-12-02 · **Version:** `0.2.0` (Phase 2) · **Tests:** 171

---

## 1. Overview

| Field | Value |
|-------|-------|
| Name | Boundless PWA |
| Purpose | Personal offline-first reader for imported EPUB / TXT / PDF books |
| Stack | React 19, TypeScript 7, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), `vite-plugin-pwa` 2, Dexie 4 (+ `dexie-react-hooks`), React Router 7, `jszip` (EPUB), `pdfjs-dist` (PDF, lazy), Vitest 5, `fake-indexeddb` + `happy-dom` + Testing Library (tests), oxlint |
| Source of behaviour | The Flutter app docs in [`docs/flutter-reference/`](docs/flutter-reference/) (read-only) |
| Persistence | IndexedDB via Dexie (database `boundless_pwa`). No server. |
| Sync | JSON backup (done) · Cloudflare R2 via owner-deployed Worker (Phase 4, dormant) |
| Dev / preview ports | 5174 / 4174 |

---

## 2. Feature carry-over matrix (Flutter → PWA)

Source: `docs/flutter-reference/{AGENTS,PROJECT_REFERENCE,README}.md`.

### Keep (rebuilt for the web)

| Flutter feature | PWA plan | Phase | Status |
|-----------------|----------|-------|--------|
| App shell, light/dark/system theme | Responsive shell + CSS-variable themes | 1 | ✅ done |
| Reader defaults (font 12–32, line height 1.2–2.4, light/sepia/dark) | `AppSettings.reader`, Settings screen | 1 | ✅ stored + editable; applied by the reader (+ font family, margins) |
| Library browse (cards, progress, tags, series) | `LibraryScreen` | 1 (basic) / 3 (full) | 🟡 basic list |
| Local persistence (Hive `books_box`, `settings_box`) | Dexie tables | 1 | ✅ done |
| Metadata export / backup (was Flutter "next" item #3) | JSON export/import, merge/replace | 1 | ✅ done |
| Cloud sync (Google Drive AppData) | **Replaced** by Cloudflare R2 adapter | 4 | ⬜ |
| Paginated TXT/EPUB reader, PDF, immersive fullscreen reader, chapter nav | New reader engine | 2 | ✅ done |
| EPUB parsing: spine order, TOC titles, entity decode, image inlining, CSS stripped | Port of parsing rules (`html_content_utils`, `book_parser_service`) | 2 | ✅ done (plain text + images) |
| Typography + reader themes | Same ranges; add font family + margins | 2 | ✅ done |
| Bookmarks | Character-offset bookmarks (richer than Flutter's chapter-only) | 2 | ✅ done |
| In-book search with snippets + jump | Search across chapters | 2 | ✅ done |
| Batch import (files / folder, `Author/Series/Title` paths, Calibre series, duplicate skip, progress UI) | File picker + folder picker + drag-drop; content-hash ids | 3 | ⬜ |
| Library search, sort (recent/title/author/progress), tags/collections, view modes (grid/compact/list/bookshelf) | Same behaviours | 3 | ⬜ |
| Author → Series bookshelf with `#N` badges, series ordering | Same | 3 | ⬜ |
| Currently reading shelf, mark unread, delete | Same | 3 | ⬜ |
| Cover thumbnails | Extract from EPUB at import; store Blob in `covers` | 3 | ⬜ |
| Offline dictionary (select → Look up, nested lookups, typed lookup) | Dictionary pack in IndexedDB | 3 | ⬜ |
| Series glossaries (Tolkien, ASOIAF, Cosmere, WoT bundled `.json.gz`; custom JSON import; checked before dictionary) | Decode gzip in-browser, store terms in IndexedDB | 3 | ⬜ |
| Windows keyboard shortcuts (Flutter roadmap #5) | Keyboard shortcuts | 5 | ⬜ |
| Custom fonts (Flutter roadmap #4) | Font family choices in reader (serif / book / sans / mono); imported fonts optional | 2 / 5 | 🟡 built-in choices done |

### Dropped (do not port)

| Flutter feature | Why |
|-----------------|-----|
| CBZ comics (`ComicArchiveService`, `ComicReaderView`, manga RTL mode) | Imported book files only |
| Online manga: MangaDex, `sources/` feature, streaming cache, saved-online comics | Imported book files only |
| Google Drive AppData + Drive library folder sync, Windows OAuth loopback | Replaced by JSON backup + R2 |
| Portable `userdata/` folder, `AppPaths`, Android SAF folder import, migrator, Android signing/Gradle | Not applicable to a PWA |
| Hive adapters / Riverpod providers | Replaced by Dexie + React hooks |
| MOBI (listed but never really supported) | Out of scope |

### Behaviour worth copying exactly (from the Flutter docs)

- EPUB plain text: walk the DOM, drop `<style>`/CSS, keep paragraph/block breaks, decode entities, use **spine** order (not NCX-only), merge title-only stub chapters into the next chapter, take chapter titles from NCX/HTML (don't invent "Chapter N"), in-book TOC links jump to chapters
- Tags: trim, de-duplicate case-insensitively, sort (implemented as `normalizeTags`)
- Library "recent" sort uses `lastOpenedAt`; Currently-reading = has progress, newest first
- Glossary JSON format: `{ "id", "name", "terms": { "Word": "definition" | { "definition", "partOfSpeech" } } }`; bundled packs are `.json.gz`; glossary lookups run **before** the English dictionary
- Dictionary sheet: fixed height, internal scroll, close button, back-stack for nested lookups

---

## 3. Architecture

```
index.html ─ main.tsx ─ BrowserRouter ─ App
                                         ├─ useSettings()  ← live Dexie query on kv['app-settings']
                                         ├─ useTheme()     → <html data-theme>
                                         └─ Routes
                                             ├─ Layout (shell: side rail / bottom tabs)
                                             │    ├─ /                 LibraryScreen
                                             │    ├─ /settings         SettingsScreen
                                             │    └─ /settings/backup  BackupRestoreScreen
                                             └─ /read/:bookId          ReaderScreen (fullscreen, outside shell)
                                                  ├─ TextReader   (EPUB / TXT, lazy chunk)
                                                  └─ PdfReader    (PDF, lazy chunk; pdf.js loads on demand)
```

**State:** no global store. Dexie is the source of truth; screens read with `useLiveQuery` (auto-updates when the DB changes, including after a restore) and write through `src/db/repo.ts`.

**Data flow for backup:**

```
Export:  Dexie ──readSnapshot──▶ LibrarySnapshot ──buildBackup──▶ BackupFile ──JSON.stringify──▶ file
Import:  file ──parseBackup (validate + sanitize)──▶ BackupFile
              ──previewRestore──▶ ChangeSummary (shown to user, DB untouched)
              ──restoreBackup(mode)──▶ merge or replace ──applySnapshot──▶ Dexie
```

`mergeSnapshots` and `applySnapshot` are the same pieces Phase 4's R2 sync will use.

### Reader engine (Phase 2)

```
Blob (bookFiles) ─ openBook ─┬─ openTxt  → TextBookSource ┐
  (dynamic imports)          ├─ openEpub → TextBookSource ┼─▶ TextReader (paginated)
                             └─ openPdf  → PdfBookSource ──▶ PdfReader (canvas per page)
```

- **Parsers** (`src/reader/*Parser.ts`, `htmlToBlocks.ts`) turn a book into **chapters** made of **blocks** (`p`, `quote`, `heading`, `image`, `rule`). Chapters are parsed lazily and kept in an 8-entry LRU cache. A chapter's text is its blocks' text joined with `\n`; every block records its start offset, so a `{chapter, offset}` position maps to a block and back.
- **EPUB:** JSZip → `container.xml` → OPF manifest/spine → TOC from NCX or EPUB3 nav → one chapter per spine item. Titles come from the TOC (never invented). Title-only stubs (≤120 chars, no media) merge into the next chapter. Entities decoded, CSS dropped, block breaks kept. Images become path-based blocks; blob URLs are created only when a chapter is shown. In-book links resolve to chapter + anchor. Series from Calibre `calibre:series` / EPUB3 `belongs-to-collection`.
- **TXT:** encoding sniff (UTF-8 / UTF-16 BOM / fallback), newline normalisation, hard-wrap detection, chapter splitting on headings (`CHAPTER IV`, `Part 2`, `Prologue`, numbered headings…). A file with no headings is a single chapter.
- **Pagination:** the page frame is sized by CSS only. A chapter is cut into ~24k-character **sections** at block boundaries; only one section is in the DOM. The section is a CSS multi-column box (`column-width` = page width, fixed height, `column-fill: auto`), and a page turn just changes `translate3d(-page × width)`. Range rects measure which page an offset is on (`pageOfOffset`) and which offset starts a page (`offsetAtPageStart`) by binary search.
- **Anchor model:** the first character of the visible page is the *anchor*. It only changes on a page turn or jump — never on resize or typography change — so re-layout lands you back on the same text.
- **Overlay:** `ReaderChrome` bars are `position: fixed`, animate only `transform`/`opacity`, and are `inert` when hidden. The text frame does not depend on them (a test reads `index.css` to guard this).
- **Progress:** `useBookIndex` measures chapter lengths in the background (idle-yielding) so the slider/percentage become exact; until then progress is estimated.
- **Search:** literal, case-insensitive, whitespace-flexible; chapter by chapter with yields; abortable; results carry snippets. Jump highlights the hit with the CSS Custom Highlight API.
- **PDF:** pdf.js renders one page at a time to a canvas; outline → page index; text extracted per page for search. Dark theme uses a CSS filter on the canvas.

---

## 4. Data model

### Dexie database `boundless_pwa` (schema version 1)

| Table | Primary key | Other indexes | Contents | In backup? |
|-------|-------------|---------------|----------|------------|
| `books` | `id` | `title, author, series, format, addedAt, updatedAt, *tags` | `BookRecord` metadata | ✅ |
| `readingState` | `bookId` | `lastOpenedAt, updatedAt` | `ReadingState`: position, progress, bookmarks | ✅ |
| `tombstones` | `bookId` | `deletedAt` | "deleted at" markers so merges don't resurrect books | ✅ |
| `kv` | `key` | — | Settings rows. `app-settings` ✅ · `sync-config` 🔒 never exported | partly |
| `bookFiles` | `bookId` | — | Imported file as a `Blob` | ❌ local-only |
| `covers` | `bookId` | — | Cover thumbnail `Blob` | ❌ local-only |

`*tags` is a multi-entry index: `db.books.where('tags').equals('Fantasy')` finds every book with that tag.

### Types (`src/models`)

```ts
BookRecord   { id, title, author?, series?, seriesIndex?, format: 'epub'|'txt'|'pdf',
               fileName, fileSize, tags[], addedAt, updatedAt }
ReadingState { bookId, chapterIndex, charOffset, progress 0..1, lastOpenedAt?, bookmarks[], updatedAt }
Bookmark     { id, chapterIndex, charOffset, label?, createdAt }
Tombstone    { bookId, deletedAt }
AppSettings  { themeMode: system|light|dark, libraryViewMode, librarySortMode,
               reader: { fontSize 12–32, lineHeight 1.2–2.4, theme: light|sepia|dark,
                         fontFamily: serif|palatino|sans|mono, margin: narrow|normal|wide } }
```

**Reading position:** `chapterIndex` + `charOffset` for EPUB/TXT (offset into the chapter's text, where blocks are joined by `\n`). For PDF, `chapterIndex` is the 0-based page and `charOffset` is 0. Bookmarks use the same pair (`addBookmark` / `removeBookmark` in `repo.ts` are single transactions; `saveReadingPosition` is a transaction too so a save can't race a bookmark add).

`updatedAt` (epoch ms) on every synced row is what merges compare.

### Backup file format (`boundless-pwa-backup`, version 1)

```json
{
  "format": "boundless-pwa-backup",
  "version": 1,
  "exportedAt": "2026-12-01T12:00:00.000Z",
  "appVersion": "0.1.0",
  "data": {
    "books": [ /* BookRecord */ ],
    "readingState": [ /* ReadingState */ ],
    "tombstones": [ /* Tombstone */ ],
    "settings": { "value": { /* AppSettings */ }, "updatedAt": 0 }
  }
}
```

- Tags and bookmarks are inside `books[].tags` and `readingState[].bookmarks`.
- **Never included:** book files, covers, sync credentials, dictionary/glossary packs (re-installable data).
- `parseBackup` is strict about the envelope (wrong `format`, missing/newer `version`, no `data` → error) and forgiving about records (bad book → skipped with a warning; unknown fields dropped; numbers clamped; duplicate ids → newest kept; progress for unknown books dropped).

### Merge rules (`mergeSnapshots`)

1. Book: later `updatedAt` wins (tie → local).
2. Reading state: later `updatedAt` wins as a whole row.
3. Deletion: tombstone wins if `deletedAt >= book.updatedAt`; a book edited *after* its deletion survives and its tombstone is dropped.
4. Settings: later `updatedAt` wins as a whole.
5. Reading state for books that don't exist is dropped.

**Replace** = `applySnapshot(merge(empty, backup))` (also cleans contradictions inside the file). Books not in the backup are deleted along with their `bookFiles`/`covers`; files for books that *are* in the backup are kept so re-attachment works. Replace never wipes local settings if the backup has none.

---

## 5. File tree (through Phase 2)

```
Boundless-PWA/
├── AGENTS.md  PROJECT_REFERENCE.md  README.md
├── docs/flutter-reference/        # read-only copy of the Flutter app's docs
├── index.html                     # theme-before-paint script, manifest meta
├── vite.config.ts                 # React, Tailwind, PWA manifest/workbox, Vitest config
├── tsconfig*.json  .oxlintrc.json  package.json
├── public/
│   ├── favicon.png
│   └── icons/ boundless-icon.png (512) · boundless-icon-192.png · boundless-maskable-512.png
└── src/
    ├── main.tsx  App.tsx  index.css  appInfo.ts
    ├── models/    book.ts · settings.ts            # types, normalizeTags, normalizeSettings
    ├── db/        boundlessDb.ts · schema.ts · repo.ts   # Dexie class, row types + kv keys, DB operations
    ├── library/   snapshot.ts · merge.ts · quickImport.ts  # snapshot read/apply, merge, minimal single-file import (SHA-256 id)
    ├── reader/    types · chapter · entities · htmlToBlocks · zipPaths · lru   # model + helpers
    │              txtParser · epubParser · pdfSource · openBook                # parsers (EPUB/PDF lazy)
    │              search · progress · contents · layoutDom · typography         # pure-ish logic
    │              TextReader · PdfReader · ReaderChrome · Sheet · ContentsSheet · SearchSheet · TypographySheet
    │              usePageGestures · useBookIndex                                # hooks
    ├── backup/    backupFormat.ts · backup.ts · fileIo.ts  # parse/validate, build/restore, browser download
    ├── hooks/     useSettings.ts · useTheme.ts
    ├── components/ Layout.tsx · ui.tsx
    ├── screens/   LibraryScreen · SettingsScreen · BackupRestoreScreen · ReaderScreen
    ├── dev/       demoData.ts                      # dev-only sample books
    └── test/      setup.ts (fake-indexeddb) · helpers.ts · epubFixture.ts (builds EPUBs in memory) · dom.ts (stubLayout)
```

---

## 6. Theming

CSS variables in `src/index.css` (`:root[data-theme='light'|'dark']`) mapped to Tailwind tokens with `@theme inline` — use `bg-bg`, `bg-surface`, `bg-panel`, `border-border`, `text-text`, `text-muted`, `text-accent`, `text-danger`. `useTheme` sets `data-theme` (resolving "system" via `prefers-color-scheme`) and mirrors the choice to `localStorage['boundless-theme']` so the inline script in `index.html` applies it before first paint. Reader themes (light/sepia/dark) are separate: `.reader-root[data-reader-theme]` re-declares the same colour tokens, so everything inside the reader (including its sheets) follows the reader theme. Typography reaches the reader as CSS variables (`--reader-fs`, `--reader-lh`, `--reader-ff`, `--reader-pad-x`, `--reader-max-em`).

## 7. PWA configuration

`vite.config.ts` → `VitePWA`: `registerType: 'autoUpdate'`, manifest (standalone, `#17120a` theme colour, 192/512 + maskable icons), Workbox precache of built assets with `navigateFallback: '/index.html'`. Precache includes `.mjs` (the pdf.js worker) and allows files up to 3 MB, so PDFs work offline. The dev service worker is **off**; test installability/offline with `npm run build && npm run preview` (Phase 5 will verify on real devices).

## 8. Tests (171)

| File | Covers |
|------|--------|
| `src/models/models.test.ts` | `normalizeTags`, `clampProgress`, `normalizeSettings` (defaults, clamping, bad enums) |
| `src/db/repo.test.ts` | Schema tables, tag multi-entry query, upsert/delete (+tombstone, attachments), tombstone clearing, reading position clamping, settings patching |
| `src/library/merge.test.ts` | Every merge rule, idempotency, `summarizeChange` counts |
| `src/backup/backupFormat.test.ts` | Envelope rejection (bad JSON/format/version/newer version/no data), record repair/skip, unknown-field stripping, duplicate handling, orphan progress |
| `src/backup/backup.test.ts` | Export envelope + file name; **no files/covers/secrets in export**; full round trip; idempotent restore; deletions survive merge; merge vs replace (files kept/removed); preview == actual; contradictory file |

| `src/db/bookmarks.test.ts` (10) | Add/remove bookmarks, label trimming/cap, ordering, no race with position saves |
| `src/library/quickImport.test.ts` (8) | Hashing, add / re-attach / duplicate / unsupported / error statuses, title from file name |
| `src/reader/chapter.test.ts` (14) | Offsets, block lookup, long-block splitting, section building |
| `src/reader/htmlToBlocks.test.ts` (14) | DOM → blocks: entities, CSS dropped, block breaks, images, anchors, self-closing tags |
| `src/reader/txtParser.test.ts` (12) | Encodings, hard-wrap, chapter heading rules (and non-headings), scene breaks |
| `src/reader/epubParser.test.ts` (15) | Spine order, NCX/nav TOC, stub merging, title de-dupe, images, links, series metadata, bad files |
| `src/reader/search.test.ts` (13) | Case/whitespace-flexible matching, snippets, abort, progress maths |
| `src/reader/ReaderChrome.test.tsx` (9) | Overlay states, `inert`, slider commit, **CSS guarantee that bars are `position: fixed` and never resize the page** |
| `src/reader/sheets.test.tsx` (13) | Contents/bookmarks sheet, search sheet (incl. "Searching…" vs "No matches"), appearance sheet |
| `src/reader/TextReader.test.tsx` (12) | Page turns, section crossing (incl. going back), resize keeps anchor, jump, link navigation (happy-dom with stubbed layout) |

Run: `npm test`. Tests use `fake-indexeddb` and a fresh uniquely-named database per test (`freshDb()`). happy-dom cannot do real layout, so column pagination was verified by hand in Chrome.

## 9. Dependencies (installed)

Runtime: `react`, `react-dom`, `react-router-dom`, `dexie`, `dexie-react-hooks`, `jszip` (EPUB; lazy chunk), `pdfjs-dist` (PDF; lazy chunk + worker).
Dev: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa`, `typescript`, `vitest`, `fake-indexeddb`, `happy-dom`, `@testing-library/react`, `@testing-library/dom`, `oxlint`, `@types/*`.

---

## 10. Changelog

| Date | Change |
|------|--------|
| 2026-12-01 | Project created. Flutter docs moved to `docs/flutter-reference/`; new `AGENTS.md` / `PROJECT_REFERENCE.md` / `README.md` with 5-phase roadmap |
| 2026-12-01 | **Phase 1:** Vite + React + TS + Tailwind + PWA + Dexie + Vitest scaffold; app shell + theming; Dexie schema v1; `LibrarySnapshot` merge/apply; JSON backup export/import (merge/replace/preview/validation); 51 tests |
| 2026-12-02 | Git initialised; private GitHub repo `jwarren9393/Boundless-PWA` created and Phase 1 pushed |
| 2026-12-02 | **Phase 2:** reader engine — TXT/EPUB/PDF parsers, section-based CSS-column pagination, typography + light/sepia/dark reader themes, fixed overlay menu, bookmarks, in-book search, contents sheet, minimal "Add books" picker, font family + margin settings; 171 tests |
