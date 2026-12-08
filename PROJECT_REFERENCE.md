# Boundless PWA — Project Reference

> **Purpose:** Technical encyclopedia for agents and collaborators — architecture, data model, file tree, tests, and how Flutter features map to the web version.
>
> **Status and roadmap:** [`AGENTS.md`](AGENTS.md) · **User guide:** [`README.md`](README.md)
>
> **Last updated:** 2026-12-07 · **Version:** `1.2.0` (1.0.0 = baseline after Phase 5; 1.1.0 = mass delete / remove files; 1.2.0 = themes, fonts, sorts) · **Tests:** 702

---

## 1. Overview

| Field | Value |
|-------|-------|
| Name | Boundless PWA |
| Purpose | Personal offline-first reader for imported EPUB / TXT / PDF books |
| Stack | React 19, TypeScript 7, Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), `vite-plugin-pwa` 2, Dexie 4 (+ `dexie-react-hooks`), React Router 7, `jszip` (EPUB), `pdfjs-dist` (PDF, lazy), Vitest 5, `fake-indexeddb` + `happy-dom` + Testing Library (tests), oxlint |
| Source of behaviour | Feature matrix below (the old Flutter app is archived locally outside this repo) |
| Persistence | IndexedDB via Dexie (database `boundless_pwa`). No server. |
| Sync | JSON backup · Cloudflare R2 via an owner-deployed Worker (Phase 4, built; dormant until configured) |
| GitHub | [`jwarren9393/Boundless`](https://github.com/jwarren9393/Boundless) (public) |
| Dev / preview ports | 5174 / 4174 |

---

## 2. Feature carry-over matrix (Flutter → PWA)

The matrix records what the archived Flutter app did and how the PWA covers it.

### Keep (rebuilt for the web)

| Flutter feature | PWA plan | Phase | Status |
|-----------------|----------|-------|--------|
| App shell, light/dark/system theme | Responsive shell + CSS-variable themes | 1 | ✅ done (post-1.1: 9 colour schemes + System) |
| Reader defaults (font 12–32, line height 1.2–2.4, 11 reader themes, 15 fonts) | `AppSettings.reader`, Settings screen | 1 | ✅ stored + editable; applied by the reader (+ font family, margins) |
| Library browse (cards, progress, tags, series) | `LibraryScreen` | 1 (basic) / 3 (full) | ✅ done |
| Local persistence (Hive `books_box`, `settings_box`) | Dexie tables | 1 | ✅ done |
| Metadata export / backup (was Flutter "next" item #3) | JSON export/import, merge/replace | 1 | ✅ done |
| Cloud sync (Google Drive AppData) | **Replaced** by Cloudflare R2 adapter (Worker + token, optional client-side encryption) | 4 | ✅ built; live on Cloudflare since 2026-12-03 (first sync from the deployed app to confirm) |
| Paginated TXT/EPUB reader, PDF, immersive fullscreen reader, chapter nav | New reader engine | 2 | ✅ done |
| EPUB parsing: spine order, TOC titles, entity decode, image inlining, CSS stripped | Port of parsing rules (`html_content_utils`, `book_parser_service`) | 2 | ✅ done (plain text + images) |
| Typography + reader themes | Same ranges; add font family + margins | 2 | ✅ done |
| Bookmarks | Character-offset bookmarks (richer than Flutter's chapter-only) | 2 | ✅ done |
| In-book search with snippets + jump | Search across chapters | 2 | ✅ done |
| Batch import (files / folder, `Author/Series/Title` paths, Calibre series, duplicate skip, progress UI) | File picker + folder picker + drag-drop; content-hash ids | 3 | ✅ done |
| Library search, 15 sort orders (activity, progress, names, files, shuffle), tags/collections, view modes (grid/compact/list/bookshelf) | Same behaviours | 3 | ✅ done |
| Author → Series bookshelf with `#N` badges, series ordering | Same | 3 | ✅ done |
| Currently reading shelf, mark unread, delete | Same | 3 | ✅ done |
| Delete many books (select mode, per-author/series select, confirm + progress) | `LibraryScreen` + `BulkDeleteDialog` | post-1.0 | ✅ done (new in the web app) |
| Free up space: remove book files only, keep progress (select mode) | `LibraryScreen` + `RemoveFilesDialog` + `removeBookFiles` | post-1.0 | ✅ done (new in the web app) |
| Cover thumbnails | Extract from EPUB (and PDF page 1) at import; store Blob in `covers` | 3 | ✅ done |
| Offline dictionary (select → Look up, nested lookups, typed lookup) | Installable NDJSON pack in IndexedDB (converted from the Flutter SQLite file) | 3 | ✅ done |
| Series glossaries (Tolkien, ASOIAF, Cosmere, WoT bundled `.json.gz`; custom JSON import; checked before dictionary) | Decode gzip in-browser, store terms in IndexedDB | 3 | ✅ done |
| Windows keyboard shortcuts (Flutter roadmap #5) | Keyboard shortcuts | 5 | ⬜ |
| Custom fonts (Flutter roadmap #4) | Font family choices in reader (serif / book / sans / mono); imported fonts optional | 2 / 5 | ✅ 4 system + 11 bundled fonts done; importing your own font files not built |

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
                                             │    ├─ /settings/backup  BackupRestoreScreen
                                             │    ├─ /settings/dictionary  DictionarySettingsScreen
                                             │    └─ /settings/sync        SyncSettingsScreen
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

`mergeSnapshots` and `applySnapshot` are the same pieces the R2 sync (Phase 4, below) uses.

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
- **PDF:** pdf.js renders one page at a time to a canvas; outline → page index; text extracted per page for search. Dark reader themes (`data-reader-kind="dark"`) invert the canvas with a CSS filter; tinted "paper" themes (sepia, sage, mist, blush) multiply it with the paper colour.

### Library import & views (Phase 3)

```
picker / folder / drop ─▶ folderImport.ts ─▶ ImportCandidate[] {file, relativePath?}   (relative to the picked folder)
                                               │
                         importer.importBooks (one file at a time, cancellable, progress callback)
                                               │  importBookFile:
                                               │   hash (SHA-256) → exists? → openBook (validates + metadata + getCover)
                                               │   → resolveImportMetadata → addImportedBook (book + file + cover, one transaction)
                                               ▼
                       LibraryScreen ◀─ useLiveQuery(books + readingState + bookFiles keys) ─▶ shelves.ts (search/tag/sort/group) ─▶ BookViews
```

- **Statuses per file:** `added`, `reattached` (book existed from a backup but had no file → file + cover added, progress/tags/bookmarks untouched), `exists` (duplicate; skipped), `unsupported`, `error`.
- **Metadata (`library/metadata.ts`):** embedded (EPUB OPF incl. Calibre series / PDF info) ?? folder path (`Author/Series/Title`, `Standalone` folders = no series) ?? file name (`Title - Author`, `01 - Title - Author`, `01 - Title`, `2.5 - Title`). A trailing "author" in the file name that doesn't match a known author stays in the title.
- **Folder sources:** File System Access API (`showDirectoryPicker`, recursive, hidden names skipped) where available; `<input webkitdirectory>` fallback (`webkitRelativePath` minus the first segment); drag-and-drop uses `webkitGetAsEntry` (must be read synchronously in the `drop` handler; `readEntries` is looped until empty).
- **Covers:** EPUB cover search order: `cover-image` property → `<meta name="cover">` → `<guide>` cover → an image named "cover" → first picture on the first page. PDF: page 1 rendered to a JPEG. `makeCoverThumbnail` shrinks to ≤ 360 px wide and never throws (falls back to the original).
- **Library logic (`shelves.ts`, pure):** search needs every typed word to match title/author/series; 15 sorts (`LIBRARY_SORT_MODES`; labels + menu sections in `sortModes.ts`): recent (last opened, then newest added), stale (never opened first, then longest ago), added / added-oldest, progress (most read first) / unread (least first), title / title-desc (natural order, **ignoring a leading The/A/An**), author (as typed, none last) / surname (`surnameSortKey`: first author, Last-First kept, Jr./III ignored), series (name, then book order, no series last), size / size-asc, format, random (seeded shuffle; `seed` is a Library-screen state with a "Shuffle again" button); ties by title; Currently reading = 0 < progress < 1; bookshelf = Author A→Z (unknown last) → Series A→Z (`Standalone` last) → books by `seriesIndex` (numbered before unnumbered).
- **Actions (`BookActionsDialog`):** open, edit details (`updateBookDetails`), collections (`setBookTags` / `normalizeTags`), mark unread (`markBookUnread`: resets position/progress/last-opened, keeps bookmarks), delete (`deleteBook`: tombstone + removes file/cover/state).
- **Select mode / mass delete:** `LibraryScreen` holds `selecting` + a `Set` of ticked ids; `BookViews` take an optional `selection` (`SelectionControls`) — tapping a book toggles it (links become `role="checkbox"`), the ⋯ menu is replaced by a tick, and the Shelves view adds per-author / per-series "Select all". The sticky toolbar offers *Select all N* (everything `arranged` by the current search/collection, not only the rendered page), *Clear*, *Delete…*, *Done*; Esc also leaves select mode. `BulkDeleteDialog` gets a snapshot of the ticked books, lists the first six, warns when `isSyncReady(config)` (the deletion is carried to other devices by tombstones), asks for an "I understand" tick from 10 books up, then calls `deleteBooks` (batches of 25 in one transaction each, pause between batches, progress callback). Ticked books hidden by a later search are still counted ("N hidden by the search or filter").
- **Remove files only:** the same toolbar's *Remove files…* opens `RemoveFilesDialog` (snapshot of the ticked books; only those with `hasFile` are counted, the rest are skipped and mentioned; no extra tick because it is reversible). It calls `removeBookFiles` (`repo.ts`): per batch of 25, `bulkGet` the file rows to add up `blob.size`, then `bulkDelete` them — **only** `bookFiles`, so the book, cover, reading state and tags stay, no tombstone is written and `updatedAt` is not bumped (nothing syncs; other devices are untouched). The notice after says how many files and how much space were freed. Re-adding the same file goes through the importer's "reattached" path. `formatBytes` is shared with Settings.

### Dictionary & glossaries (Phase 3)

```
App start ─▶ seeding.startSeeding ─▶ bundled.ensureBundledGlossaries ─ fetch /glossaries/*.json.gz ─ gunzip (DecompressionStream)
                                                     └▶ glossaries.installGlossary ─▶ glossaryPacks + glossaryTerms
Settings  ─▶ DictionarySettingsScreen ─▶ custom glossary import · enable/remove/restore · dictionaryPack.installDictionaryPack ─▶ dictionaryWords
Reader    ─▶ selection chip / D / toolbar ─▶ DictionarySheet ─▶ lookup.lookupWord ─▶ glossaries (enabled packs) first, then dictionary
```

- **Glossary format** (same as Flutter): `{ id, name, terms }`, `terms` = map (`word → "text"` or `{definition, partOfSpeech}`) or list (`{word, definition, partOfSpeech?}`). Keys are `normalizePhrase(word)`; on a key collision the longer definition wins. Terms are inserted in 2000-row batches.
- **Seeding:** installs each bundled pack that is neither installed nor opted out; one failed pack doesn't block the others and is retried next launch. Removing a bundled pack writes `kv['glossary-optouts']`; "Restore built-in glossaries" clears it. The service worker precaches the four `.json.gz` files (≈ 8 MB).
- **Dictionary pack format** (`boundless-dictionary-pack`, NDJSON, optionally gzipped): line 1 header `{format, version: 1, name?, source?}`; then `{"w":"run","i":"/ɹʌn/","m":[{"pos","definition","example?","synonyms?"}]}` and redirects `{"w":"ran","p":"run"}`. Installed as a stream in 4000-word batches; the header is validated *before* the old dictionary is cleared; a failure or cancel leaves no partial dictionary. Metadata in `kv['dictionary-meta']`.
- **Making a pack:** `node scripts/convert-dictionary.mjs <boundless-dictionary.db[.gz]> [out]` (Node 22+, built-in `node:sqlite`) reads the Flutter file (`words(word, ipa, points_to, meanings)`, format `boundless_json_v1`). The real database converts to 940,825 words / 26 MB gzipped in about 20 s.
- **Look-up (`lookup.ts`):** `lookupCandidates` = phrase → non-possessive → first word → its non-possessive. The first candidate any enabled glossary knows wins (multiple packs are listed A→Z); the dictionary is then searched with the same candidates and redirects (`pointsTo`, max 2 hops, reported as `resolvedFrom`). Result `primary` is `glossary`, `dictionary` or `none`.
- **Reader UI:** `useReaderSelection` watches the selection (debounced, only inside `.reader-cols`, ≤ 80 chars) → fixed "Look up" chip. `DictionarySheet` is the existing fixed-height `Sheet`; definition text carries `data-lookup`, and a click resolves the word via `wordFromPoint` (caret APIs) or the current selection → pushes onto a back-stack (`← previous word`).

### Cloud sync (Phase 4)

```
                        ┌──────────────── this device ────────────────┐            ┌──── your Cloudflare ────┐
syncNow (single-flight, │ runSync                                      │            │                         │
 navigator.locks,       │  1 transport.pull() ───── GET /library ──────┼──token────▶│ Worker ─▶ R2 object     │
 dormant unless on)     │  2 decodeRemote (decrypt + parseBackup)      │◀─ETag+body─┤  (boundless-library.json)│
                        │  3 mergeIntoLocal: ONE Dexie transaction     │            │                         │
                        │      read local → mergeSnapshots → apply     │            │                         │
                        │  4 if merged ≠ remote: encodeRemote          │            │                         │
                        │      transport.push(If-Match: etag) ── PUT ──┼───────────▶│ onlyIf etagMatches      │
                        │  412 → back to 1 (max 4 rounds)              │◀── 200/412 ┤                         │
                        └──────────────────────────────────────────────┘            └─────────────────────────┘
```

- **Worker (`worker/sync-worker.js`, plain JS; deployed with `npm run deploy:sync` or pasted into the dashboard):** `GET /ping` (`{ok, hasLibrary, size}`), `GET /library` (file + `ETag`; 404 `{empty:true}` if nothing yet), `PUT /library` (needs `If-Match` or `If-None-Match: *` else 428; JSON only; ≤ 25 MB; R2 `onlyIf` → 412 on conflict). Every request needs `Authorization: Bearer <SYNC_TOKEN>` (compared as SHA-256 digests in constant time); CORS from `ALLOWED_ORIGIN` (injected at deploy from gitignored `worker/allowed-origins.local`; preflight needs no token); `ETag` is exposed to the browser. Bindings/vars: `BUCKET` (R2), `SYNC_TOKEN` (secret), optional `ALLOWED_ORIGIN`, `OBJECT_KEY`.
- **What is stored:** one object. No passphrase → an ordinary `boundless-pwa-backup` JSON file (restorable by hand). With a passphrase → envelope `{format:'boundless-pwa-sync-encrypted', version:1, kdf:'PBKDF2-SHA256', iterations, salt, iv, ciphertext}` (AES-256-GCM over the backup JSON; fresh salt+iv per upload; iterations validated 1k–5M on read).
- **Merge/upload decision:** `mergeIntoLocal` reads local, merges with the cloud snapshot using `mergeSnapshots` (newest `updatedAt` per book / reading-state row / settings; tombstones win unless the book was edited after deletion), writes only if something changed, all in one transaction over `books, readingState, tombstones, kv, bookFiles, covers` (so a deletion also removes that book''s file/cover). Upload happens only if the merged snapshot differs from what was downloaded (`snapshotsEqual`); a brand-new empty device never creates an empty cloud object.
- **Errors (`SyncError.code`):** `network`, `auth`, `not-found`, `server`, `too-large`, `bad-remote`, `needs-passphrase`, `wrong-passphrase`, `conflict`. Messages are written for the owner. Failures never modify the local library or the cloud object. `syncNow` records `lastSyncedAt / lastError / lastSummary` in the config row and never throws.
- **Config (`kv[''sync-config'']`, via `loadSyncConfig` / `saveSyncConfig` (patch, one transaction) / `clearSyncConfig`):** `{enabled, workerUrl, token, passphrase, lastSyncedAt, lastError, lastSummary}`. `isSyncReady` = enabled + token + valid URL (https, or http on localhost). Never in snapshots/backups (tested) and never uploaded (tested).
- **Triggers (`useAutoSync`, mounted in `App`):** launch; tab visible again (≥ 2 min since last); `online`; leaving `/read/…` (15 s minimum gap, 1.5 s delay so the reader can save). Manual: Settings → Cloud sync → Sync now. All no-ops while dormant.
- **UI (`SyncSettingsScreen`):** address / token / passphrase fields (masked, "show" toggle), "Turn sync on", Save (validates address, requires address+token to enable), Test connection (`/ping`: says whether the cloud is empty), Forget settings (two-step; cloud untouched), Status card (last synced, what changed, last error, Sync now).
- **Try it locally:** `node scripts/dev-sync-server.mjs` runs the real Worker over `worker/fake-r2.js` (in-memory) on `http://localhost:8787`, token `dev-token`. Owner setup guide: [`docs/cloudflare-sync-setup.md`](docs/cloudflare-sync-setup.md).
---

### PWA, polish & accessibility (Phase 5)

- **Service worker = "prompt" mode** (`registerType: 'prompt'`, `src/pwa/updates.ts`). A new version downloads in the background and *waits*; `UpdateBanner` says "A new version is ready" and **Restart now** calls `applyUpdate()` (skip-waiting + reload). Hidden on `/read/*`. `clientsClaim` + `cleanupOutdatedCaches` are on. Registration happens only in production builds, and checks for a newer version hourly and when the app returns to the foreground (≥ 10 min apart). The first install shows "ready to work offline".
- **Install** (`src/pwa/install.ts`): `startInstallCapture()` runs in `main.tsx` *before* React renders (the browser fires `beforeinstallprompt` once, early); the event is kept until Settings → App → **Install** is pressed. `appinstalled` and `display-mode: standalone` mark "installed". When no prompt is available, `installHelp(userAgent)` explains where the browser keeps its Install command.
- **Storage nudge** (`StorageNudge`): once there are books and `navigator.storage.persisted()` is false, a dismissible bar offers `persist()`. A refusal is explained; "Not now" is remembered in `localStorage['boundless-storage-nudge-dismissed']`.
- **Error boundaries** (`components/ErrorBoundary.tsx`): `scope="app"` (whole page, wraps the router in `main.tsx` and the reader route) and `RouteBoundary` (inside `Layout`, so the nav keeps working; clears itself when the route changes). The fallback logs to the console only, offers *Try again* / *Back to library* / *Reload*, and adds a hint for a failed code-chunk download (typical after an update).
- **Big libraries** (`library/useProgressiveCount.ts`, `shelves.leadingAuthors`): the library renders 96 items at a time; an `IntersectionObserver` sentinel (re-created after every page) plus a "Show more" button add the next page. The Shelves view pages by *whole authors* so "N books" counts stay true. Changing the search/tag/sort/view resets to page 1. Measured with 3,000 books: DOM nodes 46k → ~3k.
- **Keyboard shortcuts** (`src/shortcuts.ts` is the single list, shown in Settings and the reader's `?` sheet). Reader additions: `]` `[` chapters, `+` `-` text size, `F` fullscreen, `?`. Library: `/` focuses search, `Esc` clears it.
- **Accessibility**: skip link, `<nav aria-label="Main">`, `main#main` (focused on route change), per-route `document.title`, `Sheet` moves focus inside when opened (`Modal` already did), `prefers-reduced-motion` respected, and `src/theme/contrast.test.ts` reads `index.css` and requires ≥ 4.5:1 for the text/background/accent pairs in all 19 palettes (9 app + 11 reader themes, minus the shared names) (this caught and fixed four low-contrast tokens: light `--muted`, light `--accent`, reader-light `--accent`, sepia `--muted`).
- **Hosting**: the live app is served by the GitHub-linked Worker `boundless` (`https://boundless.<your-account>.workers.dev`). `public/_headers` holds the Cloudflare Pages cache rules; confirm they apply on the Worker host. Guide: `docs/deploy-cloudflare-pages.md`. `public/_headers` = no-cache for `index.html`, `sw.js`, the manifest; immutable for `/assets/*`. Owner checklist: `docs/testing-checklist.md`. Sync CORS origins stay in gitignored `worker/allowed-origins.local` and are applied with `npm run deploy:sync`.
- **Verified by hand (Chrome, production build, `npm run preview`)**: service worker registered/active/controlling; 26 precache entries all present in Cache Storage; `Page.getInstallabilityErrors` empty and manifest has no errors; with the preview server **stopped**, a hard load of `/settings/sync` rendered from cache (offline start); rebuilt as a new version → banner appeared → *Restart now* → new version active, banner gone. **Not verifiable here:** the Android install flow and the real `beforeinstallprompt` UI (this PC's embedded browser doesn't fire it).

## 4. Data model

### Dexie database `boundless_pwa` (schema version 2)

Version 1 = the first six tables; version 2 (Phase 3) adds the three dictionary/glossary tables. Both versions stay in `boundlessDb.ts`.

| Table | Primary key | Other indexes | Contents | In backup? |
|-------|-------------|---------------|----------|------------|
| `books` | `id` | `title, author, series, format, addedAt, updatedAt, *tags` | `BookRecord` metadata | ✅ |
| `readingState` | `bookId` | `lastOpenedAt, updatedAt` | `ReadingState`: position, progress, bookmarks | ✅ |
| `tombstones` | `bookId` | `deletedAt` | "deleted at" markers so merges don't resurrect books | ✅ |
| `kv` | `key` | — | Settings rows. `app-settings` ✅ · `sync-config` 🔒 never exported | partly |
| `bookFiles` | `bookId` | — | Imported file as a `Blob` | ❌ local-only |
| `covers` | `bookId` | — | Cover thumbnail `Blob` | ❌ local-only |
| `glossaryPacks` | `id` | — | `GlossaryPackRow {id, name, bundled, enabled, termCount, installedAt}` | ❌ local-only |
| `glossaryTerms` | `[packId+key]` | `key`, `packId` | `GlossaryTermRow {packId, key, word, definition, partOfSpeech?}` (`key` = normalised phrase) | ❌ local-only |
| `dictionaryWords` | `word` | — | `DictionaryWordRow {word, ipa?, pointsTo?, meanings (JSON text)}` | ❌ local-only |

Other `kv` keys added in Phase 3: `dictionary-meta` (`{name, source?, wordCount, installedAt}`) and `glossary-optouts` (string ids) — both local-only. `readSnapshot` only reads `app-settings`, so none of this can leak into a backup (tested).

`*tags` is a multi-entry index: `db.books.where('tags').equals('Fantasy')` finds every book with that tag.

### Types (`src/models`)

```ts
BookRecord   { id, title, author?, series?, seriesIndex?, format: 'epub'|'txt'|'pdf',
               fileName, fileSize, tags[], addedAt, updatedAt }
ReadingState { bookId, chapterIndex, charOffset, progress 0..1, lastOpenedAt?, bookmarks[], updatedAt }
Bookmark     { id, chapterIndex, charOffset, label?, createdAt }
Tombstone    { bookId, deletedAt }
AppSettings  { themeMode: system|light|dark|mist|sakura|midnight|forest|slate|plum|amoled, libraryViewMode, librarySortMode (15 values, see §Library logic),
               reader: { fontSize 12–32, lineHeight 1.2–2.4, theme: light|sepia|sage|mist|blush|dark|dusk|midnight|forest|amoled|terminal,
                         fontFamily: serif|palatino|sans|mono (system) | literata|merriweather|lora|garamond|sourceserif|crimson|inter|courier|atkinson|lexend|dyslexic (bundled), margin: narrow|normal|wide } }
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
- **Never included:** book files, covers, sync credentials, dictionary/glossary packs and their settings (re-installable data). `libraryViewMode` / `librarySortMode` *are* part of `AppSettings` and travel with the backup.
- `parseBackup` is strict about the envelope (wrong `format`, missing/newer `version`, no `data` → error) and forgiving about records (bad book → skipped with a warning; unknown fields dropped; numbers clamped; duplicate ids → newest kept; progress for unknown books dropped).

### Merge rules (`mergeSnapshots`)

1. Book: later `updatedAt` wins (tie → local).
2. Reading state: later `updatedAt` wins as a whole row.
3. Deletion: tombstone wins if `deletedAt >= book.updatedAt`; a book edited *after* its deletion survives and its tombstone is dropped.
4. Settings: later `updatedAt` wins as a whole.
5. Reading state for books that don't exist is dropped.

**Replace** = `applySnapshot(merge(empty, backup))` (also cleans contradictions inside the file). Books not in the backup are deleted along with their `bookFiles`/`covers`; files for books that *are* in the backup are kept so re-attachment works. Replace never wipes local settings if the backup has none.

---

## 5. File tree (through Phase 5)

```
Boundless/
├── AGENTS.md  PROJECT_REFERENCE.md  README.md
├── index.html                     # theme-before-paint script, manifest meta
├── vite.config.ts                 # React, Tailwind, PWA manifest/workbox, Vitest config
├── tsconfig*.json  .oxlintrc.json  package.json
├── scripts/convert-dictionary.mjs # dictionary SQLite → installable .ndjson.gz pack (Node 22+)
├── scripts/dev-sync-server.mjs    # real Worker + fake in-memory R2 on http://localhost:8787 (dev only)
├── worker/                        # the deployable Cloudflare Worker (plain JS, no build)
│   ├── sync-worker.js (+ .d.ts)   #   paste-into-dashboard sync Worker
│   ├── fake-r2.js (+ .d.ts)       #   in-memory bucket for tests / dev server (NOT deployed)
│   ├── deploy-sync.mjs            #   npm run deploy:sync — injects ALLOWED_ORIGIN from local file
│   ├── allowed-origins.local.example  # template for the gitignored local allow-list
│   ├── wrangler.toml              #   live Wrangler config (no secrets / no personal hostnames)
│   └── wrangler.toml.example      #   template for the same config
├── docs/cloudflare-sync-setup.md  # beginner setup guide for the owner
├── docs/deploy-cloudflare-pages.md · docs/testing-checklist.md   # Phase 5: hosting guide + owner's test list
├── public/  (+ _headers: Cloudflare Pages cache rules)
│   ├── favicon.png
│   ├── icons/ boundless-icon.png (512) · boundless-icon-192.png · boundless-maskable-512.png
│   └── glossaries/ tolkien · asoiaf · cosmere · wheel-of-time (.json.gz, from the Flutter app) · silmarillion.sample.json
└── src/
    ├── main.tsx  App.tsx  index.css  appInfo.ts  shortcuts.ts
    ├── pwa/       updates · install · UpdateBanner · StorageNudge · AppCard    # Phase 5 install / update / storage
    ├── theme/     themes.ts                             # theme names + reader theme kinds (colours live in index.css)
    │              contrast.test.ts                      # colour-contrast guard for every palette
    ├── models/    book.ts · settings.ts            # types, normalizeTags, normalizeSettings
    ├── db/        boundlessDb.ts · schema.ts · repo.ts   # Dexie class, row types + kv keys, DB operations
    ├── library/   snapshot.ts · merge.ts                         # snapshot read/apply, merge
    │              importer.ts · metadata.ts · covers.ts · folderImport.ts   # batch import (SHA-256 id), metadata rules, thumbnails, picker/folder/drop collection
    │              shelves.ts                                    # search / sort / tag filter / Currently reading / Author→Series grouping (pure)
    │              BookViews · BookCover · BookActionsDialog · BulkDeleteDialog · RemoveFilesDialog · formatBytes · ImportPanel   # UI pieces of the library
    │              useImporter · useFileDrop · useCoverUrl · useProgressiveCount   # hooks
    ├── dictionary/ normalize · gzip · glossaries · bundled · seeding · dictionary · dictionaryPack · lookup   # logic
    │              DictionarySheet · wordFromPoint                          # reader look-up UI
    ├── reader/ …  also SelectionLookup · useReaderSelection                # "Look up" chip + selection hook
    ├── reader/    types · chapter · entities · htmlToBlocks · zipPaths · lru   # model + helpers
    │              txtParser · epubParser · pdfSource · openBook                # parsers (EPUB/PDF lazy)
    │              search · progress · contents · layoutDom · typography         # pure-ish logic
    │              TextReader · PdfReader · ReaderChrome · Sheet · ContentsSheet · SearchSheet · TypographySheet
    │              usePageGestures · useBookIndex · ShortcutsSheet            # hooks + shortcuts sheet
    ├── sync/      config · errors · envelope · httpTransport · syncEngine · syncService · useAutoSync · describe   # Phase 4 cloud sync
    ├── backup/    backupFormat.ts · backup.ts · fileIo.ts  # parse/validate, build/restore, browser download
    ├── hooks/     useSettings.ts · useTheme.ts
    ├── components/ Layout.tsx · ui.tsx · Modal.tsx · ErrorBoundary.tsx · ShortcutList.tsx
    ├── screens/   LibraryScreen · SettingsScreen · BackupRestoreScreen · DictionarySettingsScreen · SyncSettingsScreen · ReaderScreen
    ├── dev/       demoData.ts                      # dev-only sample books
    └── test/      setup.ts (fake-indexeddb) · helpers.ts · syncHarness.ts (real Worker + fake bucket, in-process) · epubFixture.ts (builds EPUBs in memory) · dom.ts (stubLayout)
```

---

## 6. Theming

CSS variables in `src/index.css` (one `[data-theme='…']` block per app theme: light, dark, mist, sakura, midnight, forest, slate, plum, amoled; `:root` = light) mapped to Tailwind tokens with `@theme inline` — use `bg-bg`, `bg-surface`, `bg-panel`, `border-border`, `text-text`, `text-muted`, `text-accent`, `text-danger`. `useTheme` sets `data-theme` (resolving "system" via `prefers-color-scheme`) and mirrors the choice to `localStorage['boundless-theme']` so the inline script in `index.html` applies it before first paint. The selectors deliberately have no `:root` in front, so `ThemePicker` swatches carry the same attribute and show the real colours. `useTheme` also sets the `theme-color` meta from the theme's own `--bg`. Reader themes (11: light, sepia, sage, mist, blush, dark, dusk, midnight, forest, amoled, terminal) are separate: `[data-reader-theme]` re-declares the same colour tokens (the reader root also gets `data-reader-kind` = `light`/`tinted`/`dark` for PDF pages), so everything inside the reader (including its sheets) follows the reader theme. **Fonts:** `reader/typography.ts` lists 15 fonts (4 system stacks + 11 bundled `@fontsource/*` families, Latin 400/700); `reader/fonts.ts` loads a bundled font on demand (dynamic import of its stylesheet + `document.fonts.load`), `FontPicker` and Settings show them, and the reader waits for the font before first draw / before saving a font change. Typography reaches the reader as CSS variables (`--reader-fs`, `--reader-lh`, `--reader-ff`, `--reader-pad-x`, `--reader-max-em`).

## 7. PWA configuration

`vite.config.ts` → `VitePWA`: `registerType: 'prompt'` (new versions wait for the owner — see Phase 5 above), `clientsClaim`, `cleanupOutdatedCaches`, manifest `lang: 'en'`, manifest (standalone, `#17120a` theme colour, 192/512 + maskable icons), Workbox precache of built assets with `navigateFallback: '/index.html'`. Precache (70 entries: the bundled font files and their tiny stylesheets are in it, ≈ 0.7 MB) includes `.mjs` (the pdf.js worker) and allows files up to 3 MB, so PDFs work offline. It also precaches `glossaries/*.json.gz` (≈ 8 MB, the built-in series glossaries) so they can be installed offline. The dev service worker is **off**; test installability/offline/updates with `npm run build && npm run preview` (Phase 5 verified this in Chrome; real Android still to be tried by the owner).

## 8. Tests (702)

| File | Covers |
|------|--------|
| `src/models/models.test.ts` | `normalizeTags`, `clampProgress`, `normalizeSettings` (defaults, clamping, bad enums) |
| `src/db/repo.test.ts` (14) | Schema tables, tag multi-entry query, upsert/delete (+tombstone, attachments), tombstone clearing, reading position clamping, settings patching, `addImportedBook` / `attachBookFile` / `updateBookDetails` / `markBookUnread` |
| `src/library/merge.test.ts` | Every merge rule, idempotency, `summarizeChange` counts |
| `src/backup/backupFormat.test.ts` | Envelope rejection (bad JSON/format/version/newer version/no data), record repair/skip, unknown-field stripping, duplicate handling, orphan progress |
| `src/backup/backup.test.ts` | Export envelope + file name; **no files/covers/secrets in export**; full round trip; idempotent restore; deletions survive merge; merge vs replace (files kept/removed); preview == actual; contradictory file; **glossaries/dictionary never in a backup and untouched by Replace**; library view/sort round-trip |

| `src/sync/config.test.ts` (11) | Worker-address cleanup/validation (https rule, localhost exception), config normalisation, dormant by default, `isSyncReady`, status text |
| `src/sync/envelope.test.ts` (9) | Plain vs encrypted cloud file, nothing readable when encrypted, fresh salt/iv, wrong/missing passphrase, tampering, bounded KDF settings, junk files, 3000-book library |
| `src/db/deleteBooks.test.ts` (4) | `deleteBooks`: removes books + state + file + cover and writes tombstones, batches and progress (60 books), repeated ids, ids already gone, other books untouched |
| `src/library/selection.test.tsx` (11) | Select mode in grid / compact / list / shelves (toggle instead of open, ticks, no ⋯ menu, unchanged outside select mode); shelves per-author / per-series Select all / Unselect all |
| `src/db/removeBookFiles.test.ts` (6) | `removeBookFiles`: only files go (count + bytes freed), book/cover/progress/tags kept and no tombstone or `updatedAt` change, books without a file and unknown ids skipped, batches + progress (60 books), empty list / repeated ids, re-attaching the file later keeps the progress |
| `src/library/RemoveFilesDialog.test.tsx` (6) | Explains "this device only", removes only files and reports the result, singular wording, counts only books that have a file (and says how many are skipped), "Nothing to remove" when none do, title preview, Cancel |
| `src/library/BulkDeleteDialog.test.tsx` (8) | Titles preview and "…and N more", singular wording, the "I understand" gate from 10 books, "your whole library", sync warning only when sync is on, Cancel, actual deletion |
| `src/screens/LibraryScreen.select.test.tsx` (5) | End to end on the real screen: tick → confirm → gone and the rest kept; Select all follows the search; hidden-by-search count; clearing the whole library; Done / Esc |
| `src/library/useImporter.test.ts` (2), `src/library/ImportPanel.test.tsx` (2) | Shared import state (survives remount, ignores a second start, reports step + start time); the live step label in the progress panel |
| `src/sync/httpTransport.test.ts` (3) | Wrong address detection: the app's own web page answering 200 is refused by `ping` and `pull` with a message naming the address; the Worker's JSON reply is accepted |
| `src/sync/worker.test.ts` (18) | The real Worker: token checks (incl. near-miss tokens), unconfigured Worker, ping, empty 404, first upload, conflicts (412), `If-Match`, weak ETags, 428, bad/huge uploads, routes, `OBJECT_KEY`, CORS |
| `src/sync/syncEngine.test.ts` (23) | Two devices through the real Worker: first upload, receiving books/progress (no files), newest-wins both ways, concurrent edits on different books, deletions (+file cleanup, no resurrection, re-add wins), settings, no redundant uploads, no empty cloud file, local-only data untouched, secrets never uploaded, encryption cases, mid-sync race recovery, giving up, auth/network/not-found/ETag/damaged-file errors, `mergeIntoLocal` |
| `src/sync/syncService.test.ts` (7) | Config storage (partial saves, no clobbering), **dormant = no transport created**, success/failure bookkeeping, single-flight, passphrase use |
| `src/screens/SyncSettingsScreen.test.tsx` (7) | Off by default, masked fields, address validation, enable guard, saving a full setup, status display, two-step forget |
| `src/db/bookmarks.test.ts` (10) | Add/remove bookmarks, label trimming/cap, ordering, no race with position saves |
| `src/library/importer.test.ts` (16) | Hashing, add / re-attach / duplicate / unsupported / error statuses, folder metadata, **cover stored + restored on re-attach**, batches (counts, progress, duplicates across folders, cancel) |
| `src/library/metadata.test.ts` (19) | Supported formats, file-name patterns (`01 - Title - Author`, decimals, years), path metadata, resolve precedence, `Dune - Messiah` subtitle rule, `#N` formatting |
| `src/library/folderImport.test.ts` (8) | File inputs, `webkitdirectory` paths, hidden files, File System Access walk, chunked `readEntries` drag-drop |
| `src/library/shelves.test.ts` (27) | Search, tags, all 15 sorts (articles ignored in titles, surname keys, series, size, format, stale, unread, seeded shuffle), arrange pipeline, Currently reading, series ordering, Author→Series grouping |
| `src/library/sortModes.test.ts` (2) | Every sort mode has a distinct label and sits in exactly one menu section |
| `src/models/settingsChoices.test.ts` (4) | Every theme / reader theme / font / sort id survives `normalizeSettings`, unknown names fall back to defaults, old ids still valid, no duplicates |
| `src/reader/fonts.test.tsx` (7) | Font list covers every `ReaderFont` once, bundled stacks keep a fallback, system fonts ready at once, every bundled font's files load (import paths exist), initial-font gate is sticky |
| `src/reader/pickers.test.tsx` (7) | `ThemePicker` (swatch attributes, system option, clicks), `FontPicker` (groups, own-font names, notes), Appearance sheet offers all themes/fonts |
| `src/hooks/useTheme.test.tsx` (3) | Each theme lands on `<html data-theme>` and in localStorage, `system` follows the device, browser bar colour from `--bg` |
| `src/screens/LibraryScreen.sort.test.tsx` (3) | Sort menu lists all modes in sections, re-sorting and remembering, Shuffle + "Shuffle again" |
| `src/screens/SettingsScreen.appearance.test.tsx` (2) | Swatches for all themes and fonts; choices are saved and the preview follows |
| `src/db/updateSettings.test.ts` (2) | Concurrent settings changes all stick (transaction), reader fields merge one level deep |
| `src/library/BookViews.test.tsx` (7) | Grid / compact / list / bookshelf rendering, `#N` badges, missing-file label, menu + mark-unread callbacks |
| `src/dictionary/normalize.test.ts` (10) | Phrase/word normalisation, look-up candidates, word-at-offset |
| `src/dictionary/glossaries.test.ts` (17) | Pack parsing, gzip helper, install/enable/remove/opt-out, **auto-seeding rules**, and the four real bundled `.json.gz` files decode + parse |
| `src/dictionary/lookup.test.ts` (16) | Dictionary pack install (header-first validation, gzip, cancel, bad lines), redirects, **glossary-before-dictionary priority**, phrases, possessives, disabled packs |
| `src/dictionary/DictionarySheet.test.tsx` (9) | Glossary above entry, typed look-up + back-stack, tap-a-word nested look-up, "install a dictionary" hint, close, failure |
| `src/reader/chapter.test.ts` (14) | Offsets, block lookup, long-block splitting, section building |
| `src/reader/htmlToBlocks.test.ts` (14) | DOM → blocks: entities, CSS dropped, block breaks, images, anchors, self-closing tags |
| `src/reader/txtParser.test.ts` (12) | Encodings, hard-wrap, chapter heading rules (and non-headings), scene breaks |
| `src/reader/epubParser.test.ts` (19) | Spine order, NCX/nav TOC, stub merging, title de-dupe, images, links, series metadata, bad files, cover extraction fallbacks |
| `src/reader/search.test.ts` (13) | Case/whitespace-flexible matching, snippets, abort, progress maths |
| `src/reader/ReaderChrome.test.tsx` (9) | Overlay states, `inert`, slider commit, **CSS guarantee that bars are `position: fixed` and never resize the page** |
| `src/reader/sheets.test.tsx` (13) | Contents/bookmarks sheet, search sheet (incl. "Searching…" vs "No matches"), appearance sheet |
| `src/reader/TextReader.test.tsx` (12) | Page turns, section crossing (incl. going back), resize keeps anchor, jump, link navigation (happy-dom with stubbed layout) |

| `src/theme/contrast.test.ts` (204) | WCAG contrast (≥ 4.5:1) of the real `index.css` tokens in all 9 app themes and all 11 reader themes; every theme has a name; palettes are distinct; reader "dark" kind matches a dark page |
| `src/library/progressive.test.tsx` (10) | `useProgressiveCount` (page size, show more, reset on a new search but not on list changes), `leadingAuthors`, 5,000-book search/sort/group speed guard |
| `src/dev/demoData.test.ts` (2) | Bulk test-book generator; add/remove leaves the demo books alone |
| `src/components/ErrorBoundary.test.tsx` (6) | Fallback UI, Try again, chunk-load hint, `resetKey`, route change clears a crash while the nav keeps working |
| `src/pwa/pwa.test.tsx` (12) | `installHelp`, install-prompt capture (once only, dismissed, `appinstalled`), update store + `UpdateBanner` (hidden while reading), `StorageNudge` (all branches) |
| `src/shortcuts.test.tsx` (5) | Shortcut data sanity, `ShortcutList`, `ShortcutsSheet` focus + Esc, `Sheet` focus rules |
| `src/App.test.tsx` (5) | Routes render (titles, skip link, nav landmark, Settings App + shortcuts cards), unknown address → library, missing book doesn't crash, library `/` shortcut |

Run: ``npm test``. Tests use `fake-indexeddb` and a fresh uniquely-named database per test (`freshDb()`). happy-dom cannot do real layout, so column pagination was verified by hand in Chrome.

## 9. Dependencies (installed)

Runtime: `react`, `react-dom`, `react-router-dom`, `dexie`, `dexie-react-hooks`, `jszip` (EPUB; lazy chunk), `pdfjs-dist` (PDF; lazy chunk + worker).
Dev: `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `vite-plugin-pwa`, `typescript`, `vitest`, `fake-indexeddb`, `happy-dom`, `@testing-library/react`, `@testing-library/dom`, `oxlint`, `@types/*`.

---

## 10. Changelog

| Date | Change |
|------|--------|
| 2026-12-01 | Project created. New `AGENTS.md` / `PROJECT_REFERENCE.md` / `README.md` with 5-phase roadmap |
| 2026-12-01 | **Phase 1:** Vite + React + TS + Tailwind + PWA + Dexie + Vitest scaffold; app shell + theming; Dexie schema v1; `LibrarySnapshot` merge/apply; JSON backup export/import (merge/replace/preview/validation); 51 tests |
| 2026-12-02 | Git initialised; GitHub repo created (later renamed to public `jwarren9393/Boundless`) and Phase 1 pushed |
| 2026-12-07 | **Public-repo hygiene:** scrubbed personal `workers.dev` hostnames; `npm run deploy:sync` + gitignored `worker/allowed-origins.local`; removed `.vitest` output and `docs/flutter-reference/`; hardened `.gitignore` |
| 2026-12-02 | **Phase 2:** reader engine — TXT/EPUB/PDF parsers, section-based CSS-column pagination, typography + light/sepia/dark reader themes, fixed overlay menu, bookmarks, in-book search, contents sheet, minimal "Add books" picker, font family + margin settings; 171 tests |
| 2026-12-02 | **Phase 3:** `quickImport` → `importer` (batch, folder, drag-drop, metadata, covers, progress/cancel); Grid/Compact/List/Shelves views, Currently reading, search, sort, collections, edit details, mark unread, delete; Dexie schema v2; bundled series glossaries (auto-seeded, opt-out, custom import); installable English dictionary pack + `scripts/convert-dictionary.mjs`; reader look-up sheet (selection chip, `D`, nested taps, back-stack, typed look-up); 292 tests; version 0.3.0 |
| 2026-12-03 | **Phase 5:** prompt-style service-worker updates + update bar, install capture + Settings → App card, persistent-storage nudge, error boundaries, progressive library rendering (3,000-book check), keyboard-shortcut pass (? sheet, [ ] + - F, library /), accessibility pass (skip link, landmarks, titles, focus, contrast fixes + test), _headers, deploy + testing guides; verified install/offline/update in Chrome; 455 tests; version 0.5.0 |
| 2026-12-03 | **Phase 4:** cloud sync — `worker/sync-worker.js` (R2 + bearer token + ETag preconditions + CORS), `src/sync/*` (config, AES-GCM envelope, HTTP transport, pull→merge→push engine, single-flight service, auto-sync triggers), Settings → Cloud sync screen, `docs/cloudflare-sync-setup.md`, `scripts/dev-sync-server.mjs`; 367 tests; version 0.4.0 |
| 2026-12-03 | **Cloudflare go-live:** `worker/wrangler.toml` added; sync Worker `boundless-sync` and R2 bucket `boundless-sync` deployed with Wrangler; token set as a secret; `ALLOWED_ORIGIN` extended to the deployed app (fixed a CORS block); sync and deploy guides rewritten to match; owner workflow documented in AGENTS.md |
| 2026-12-03 | **Import timing + sync check:** the import summary shows a *Timing details* block (total, time the page was in the background, average per step, slowest book) to find why one phone imported ~100x slower than the PC; importBooks now reports totalMs and hiddenMs; 459 tests |
| 2026-12-04 | **Mass delete:** Library **Select** mode (tick books, *Select all N* for the current search/collection, per-author and per-series *Select all* in Shelves), `BulkDeleteDialog` (preview, sync warning, "I understand" tick from 10 books, progress), `deleteBooks` in `repo.ts` (batches of 25, tombstones); 28 tests added (495 total). Checked in Chrome on a throwaway origin: 3,004 test books cleared in ~19 s, database left with 0 books/files/covers/state and 3,004 tombstones | Owner could only delete one book at a time |
| 2026-12-04 | **Import visibility:** the import progress panel shows the current step (reading / checking / opening + cover / saving) with a live seconds counter (`ImportStep`, `onStep`, `ImportProgress.step/startedAt`); import state moved from the Library screen into a shared store in `useImporter.ts` (progress survives leaving the screen; a second import cannot start on top; an unexpected throw ends "running"); 5 tests added (467 total) | Phone import stalled on a fresh Chrome install and the Library went blank; the step readout pins the stall next time |
| 2026-12-04 | **Post-1.0 tweak: Android install help:** Brave on Android only creates a home-screen shortcut (no WebAPK minting), so `installHelp` now tells Android users to use Chrome for an app-drawer install; 1 assertion added | Owner's Brave phone/tablet install. Browser limitation, documented in brave-browser#7357 |
| 2026-12-04 | **Version 1.2.0 — themes, fonts, sorts:** 9 app themes + System and 11 reader themes (palettes only in `index.css`, `ThemePicker` swatches, `themes.ts` names); 11 bundled fonts + `FontPicker` + `fonts.ts` loader (reader waits for the font; `TextReader` re-measures on late font loads); Settings gets theme/font pickers and a live preview; 15 library sorts (`sortModes.ts`, `shelves.ts`) incl. shuffle, surname, series, file size, stale, unread; title sorts ignore The/A/An; `updateSettings` made atomic; 194 tests added (702 total). Checked in Chrome on a throwaway origin: all swatches paint with their palettes, all 22 font files load, a TXT book re-flows when the font and theme change (place kept), the sort menu and shuffle work | Owner asked for more themes, fonts and sorting |
| 2026-12-04 | **Version 1.1.0:** adds **Remove files…** (free space on this device, keep books/progress/bookmarks, nothing synced) via `removeBookFiles` + `RemoveFilesDialog`; shared `formatBytes`; the reader's "file not on this device" message mentions it; 13 tests (508 total); bundles the earlier mass delete and the live import step readout (shared import store). Checked in Chrome on a throwaway origin: 2 of 4 books' files removed, notice "freed 4.0 MB", 2 books show "File missing", books/tombstones unchanged | Owner asked for it after mass delete |
| 2026-12-04 | **Version 1.0.0:** baseline after the owner's testing (phone, desktop, tablet; sync across all three). `package.json` and `package-lock.json` bumped; `APP_VERSION` flows to Settings and backups | Owner's request: a stable starting point before tweaks |
| 2026-12-03 | **Sync wrong-address check:** a Worker address that is really the app's own address (its web page answers 200) was shown as "Connected" and then failed with an ETag error. `ping` now requires the Worker's JSON reply and both messages name the address problem; 3 tests added (462 total) |

### Attribution

Series glossaries are adapted from Fictionaries StarDict packs (GFDL 1.3), themselves derived from fan wiki content (Tolkien Gateway, A Wiki of Ice and Fire, Coppermind, Encyclopaedia WoT, etc.). Not affiliated with those wikis or the original authors. The text is also shown in Settings → Dictionary & glossaries. The English dictionary data is OpenLeaf-derived (as in the Flutter app) and is not bundled in this repo; the owner converts it with the script.
