# Boundless PWA — Project Reference

> **Purpose:** Technical encyclopedia for agents and collaborators — architecture, data model, file tree, tests, and how Flutter features map to the web version.
>
> **Status and roadmap:** [`AGENTS.md`](AGENTS.md) · **User guide:** [`README.md`](README.md)
>
> **Last updated:** 2026-12-01 · **Version:** `0.1.0` (Phase 1) · **Tests:** 51

---

## 1. Overview

| Field | Value |
|-------|-------|
| Name | Boundless PWA |
| Purpose | Personal offline-first reader for imported EPUB / TXT / PDF books |
| Stack | React 19, TypeScript 7, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), `vite-plugin-pwa` 2, Dexie 4 (+ `dexie-react-hooks`), React Router 7, Vitest 5, `fake-indexeddb` (tests), oxlint |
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
| Reader defaults (font 12–32, line height 1.2–2.4, light/sepia/dark) | `AppSettings.reader`, Settings screen | 1 | ✅ stored + editable (applied by Phase 2 reader) |
| Library browse (cards, progress, tags, series) | `LibraryScreen` | 1 (basic) / 3 (full) | 🟡 basic list |
| Local persistence (Hive `books_box`, `settings_box`) | Dexie tables | 1 | ✅ done |
| Metadata export / backup (was Flutter "next" item #3) | JSON export/import, merge/replace | 1 | ✅ done |
| Cloud sync (Google Drive AppData) | **Replaced** by Cloudflare R2 adapter | 4 | ⬜ |
| Paginated TXT/EPUB reader, PDF, immersive fullscreen reader, chapter nav | New reader engine | 2 | ⬜ |
| EPUB parsing: spine order, TOC titles, entity decode, image inlining, CSS stripped | Port of parsing rules (`html_content_utils`, `book_parser_service`) | 2 | ⬜ |
| Typography + reader themes | Same ranges; add font family + margins | 2 | ⬜ |
| Bookmarks | Character-offset bookmarks (richer than Flutter's chapter-only) | 2 | ⬜ |
| In-book search with snippets + jump | Search across chapters | 2 | ⬜ |
| Batch import (files / folder, `Author/Series/Title` paths, Calibre series, duplicate skip, progress UI) | File picker + folder picker + drag-drop; content-hash ids | 3 | ⬜ |
| Library search, sort (recent/title/author/progress), tags/collections, view modes (grid/compact/list/bookshelf) | Same behaviours | 3 | ⬜ |
| Author → Series bookshelf with `#N` badges, series ordering | Same | 3 | ⬜ |
| Currently reading shelf, mark unread, delete | Same | 3 | ⬜ |
| Cover thumbnails | Extract from EPUB at import; store Blob in `covers` | 3 | ⬜ |
| Offline dictionary (select → Look up, nested lookups, typed lookup) | Dictionary pack in IndexedDB | 3 | ⬜ |
| Series glossaries (Tolkien, ASOIAF, Cosmere, WoT bundled `.json.gz`; custom JSON import; checked before dictionary) | Decode gzip in-browser, store terms in IndexedDB | 3 | ⬜ |
| Windows keyboard shortcuts (Flutter roadmap #5) | Keyboard shortcuts | 5 | ⬜ |
| Custom fonts (Flutter roadmap #4) | Font family choices in reader; imported fonts optional | 2 / 5 | ⬜ |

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
                                             └─ /read/:bookId          ReaderScreen (placeholder; fullscreen, outside shell)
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
               reader: { fontSize 12–32, lineHeight 1.2–2.4, theme: light|sepia|dark } }
```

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

## 5. File tree (Phase 1)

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
    ├── library/   snapshot.ts · merge.ts           # LibrarySnapshot read/apply, mergeSnapshots, summarizeChange
    ├── backup/    backupFormat.ts · backup.ts · fileIo.ts  # parse/validate, build/restore, browser download
    ├── hooks/     useSettings.ts · useTheme.ts
    ├── components/ Layout.tsx · ui.tsx
    ├── screens/   LibraryScreen · SettingsScreen · BackupRestoreScreen · ReaderScreen (placeholder)
    ├── dev/       demoData.ts                      # dev-only sample books
    └── test/      setup.ts (fake-indexeddb) · helpers.ts
```

---

## 6. Theming

CSS variables in `src/index.css` (`:root[data-theme='light'|'dark']`) mapped to Tailwind tokens with `@theme inline` — use `bg-bg`, `bg-surface`, `bg-panel`, `border-border`, `text-text`, `text-muted`, `text-accent`, `text-danger`. `useTheme` sets `data-theme` (resolving "system" via `prefers-color-scheme`) and mirrors the choice to `localStorage['boundless-theme']` so the inline script in `index.html` applies it before first paint. Reader themes (light/sepia/dark) are separate and arrive with the reader in Phase 2.

## 7. PWA configuration

`vite.config.ts` → `VitePWA`: `registerType: 'autoUpdate'`, manifest (standalone, `#17120a` theme colour, 192/512 + maskable icons), Workbox precache of built assets with `navigateFallback: '/index.html'`. The dev service worker is **off**; test installability/offline with `npm run build && npm run preview` (Phase 5 will verify on real devices).

## 8. Tests (51)

| File | Covers |
|------|--------|
| `src/models/models.test.ts` | `normalizeTags`, `clampProgress`, `normalizeSettings` (defaults, clamping, bad enums) |
| `src/db/repo.test.ts` | Schema tables, tag multi-entry query, upsert/delete (+tombstone, attachments), tombstone clearing, reading position clamping, settings patching |
| `src/library/merge.test.ts` | Every merge rule, idempotency, `summarizeChange` counts |
| `src/backup/backupFormat.test.ts` | Envelope rejection (bad JSON/format/version/newer version/no data), record repair/skip, unknown-field stripping, duplicate handling, orphan progress |
| `src/backup/backup.test.ts` | Export envelope + file name; **no files/covers/secrets in export**; full round trip; idempotent restore; deletions survive merge; merge vs replace (files kept/removed); preview == actual; contradictory file |

Run: `npm test`. Tests use `fake-indexeddb` and a fresh uniquely-named database per test (`freshDb()`).

## 9. Dependencies (installed)

Runtime: `react`, `react-dom`, `react-router-dom`, `dexie`, `dexie-react-hooks`.
Dev: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa`, `typescript`, `vitest`, `fake-indexeddb`, `oxlint`, `@types/*`.
Planned (add when needed, lazy-loaded): an EPUB/ZIP library (`jszip` or `epubjs`) and `pdfjs-dist` (Phase 2/3).

---

## 10. Changelog

| Date | Change |
|------|--------|
| 2026-12-01 | Project created. Flutter docs moved to `docs/flutter-reference/`; new `AGENTS.md` / `PROJECT_REFERENCE.md` / `README.md` with 5-phase roadmap |
| 2026-12-01 | **Phase 1:** Vite + React + TS + Tailwind + PWA + Dexie + Vitest scaffold; app shell + theming; Dexie schema v1; `LibrarySnapshot` merge/apply; JSON backup export/import (merge/replace/preview/validation); 51 tests |
