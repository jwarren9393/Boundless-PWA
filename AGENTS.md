# Boundless PWA — Agent Living Document

> **Mandatory for every agent session:** Read this file fully at the start.
> Update it before you finish any meaningful phase of work.
>
> **Three living documents** must stay current after meaningful work:
>
> 1. **`AGENTS.md`** (this file) — protocol, status, roadmap, machine notes
> 2. **`PROJECT_REFERENCE.md`** — technical encyclopedia (architecture, data model, file tree, tests, changelog)
> 3. **`README.md`** — user-facing feature catalog and how to run it
>
> Keep language clear enough that a coding beginner (the project owner) can follow it.
> Pause and summarize for the owner after each numbered phase before starting the next.

---

## What this is

**Boundless PWA** is the web rewrite of **Boundless**, the owner's private book reader. The Flutter app lives in a separate repo/folder (`../Boundless`) — **never modify it**.

| Item | Value |
|------|--------|
| Owner use | Personal only — not published anywhere |
| Stack | React 19 + TypeScript + Vite + Tailwind CSS v4 + `vite-plugin-pwa` + Dexie (IndexedDB) + Vitest |
| Same stack pattern as | Anima PWA (`../Anima/web_pwa`) |
| Platforms | Any modern browser; installable to desktop / Android home screen |
| Version | `1.2.0` (1.0.0 = first baseline, all 5 phases owner-tested on phone, desktop and tablet with sync confirmed across all three on 2026-12-04; 1.1.0 = mass delete, remove-files-only, live import step readout; 1.2.0 = themes, fonts, sorts) |
| GitHub | `https://github.com/jwarren9393/Boundless-PWA` (**private**) |
| Hosting plan | Cloudflare Workers: the app is served by the GitHub-linked `boundless` Worker (`https://boundless.jakwanwwarren.workers.dev`); sync = Worker `boundless-sync` + R2 bucket `boundless-sync` (live since 2026-12-03) |

**Core value:** one offline-first reader for **books the owner imports** — EPUB, TXT, PDF — with a fast, smooth reader, a well-organised library, an offline dictionary with series glossaries, and backup/sync that never needs a Boundless server.

### Product rules

1. **Stack is fixed**: React + TS + Vite + Tailwind + vite-plugin-pwa + Dexie + Vitest. Keep architecture simple; no heavy frameworks (no Redux, no UI kit) unless the owner asks.
2. **Imported book files only.** Comics (CBZ), online manga / MangaDex, and any online source are **out of scope — do not add them**.
3. **Local-first and private.** No telemetry, no mandatory accounts, no Boundless backend. Nothing leaves the device unless the owner configures sync.
4. **No native build toolchains.** No Flutter SDK, Gradle, keystores, or C++ — `npm` only.
5. **No Google OAuth sync.** Sync = local JSON import/export (done) + optional Cloudflare R2 (Phase 4, **dormant until configured**).
6. **Secrets never go in git or backups.** Sync token/passphrase live only in IndexedDB (`kv['sync-config']`) and are excluded from export (there is a test for this).
7. **Reader performance is a headline feature.** No synchronous full-book layout on the UI thread; no work that depends on viewport resize while an overlay opens/closes (see Phase 2).
8. Update the three living documents after meaningful work (table below).
9. `docs/flutter-reference/` is a **read-only snapshot** of the Flutter app's docs. Mine it for behaviour; do not edit it and do not treat this project as Flutter.

---

## Living document upkeep

| Document | Update when |
|----------|-------------|
| **`AGENTS.md`** | Status, roadmap checkboxes, decisions, machine notes, conventions |
| **`PROJECT_REFERENCE.md`** | Architecture, data model, screens, file tree, tests, changelog |
| **`README.md`** | Anything user-visible: features, install/run notes, limits |

Header hygiene: bump **Last updated** (and test count) on documents you touch.

---

## Current status

**Phase:** all 5 phases done — **version 1.2.0** (2026-12-04; 1.0.0 was the baseline). Owner tested phone, desktop and tablet; sync works across all three. Future work is owner-directed tweaks.
**Last updated:** 2026-12-04
**Tests:** 702 passing (`npm test`) · `npm run build` and `npm run lint` clean

**Last agent action:** Built and hand-verified Phase 5. **Updates:** the service worker now runs in "prompt" mode — a new version downloads and waits; a bar says "A new version of Boundless is ready" and **Restart now** switches (hidden inside the reader). **Install:** the browser's install prompt is captured at start-up; Settings → App has an Install button (or per-browser instructions) and the version. **Storage nudge** for unprotected libraries. **Error boundaries** (whole app, plus per screen so the nav survives). **Big libraries:** the library renders 96 books at a time (IntersectionObserver + "Show more"; Shelves pages by whole author); checked with 3,000 generated books. **Keyboard:** one shortcut list (`src/shortcuts.ts`) shown in Settings and the reader's `?` sheet; new keys `[` `]` `+` `-` `F` `?`, library `/` and Esc. **Accessibility:** skip link, nav landmarks, page titles, focus into dialogs/sheets, 4 low-contrast colour tokens fixed and guarded by `src/theme/contrast.test.ts`. **Hosting:** `public/_headers`, `docs/deploy-cloudflare-pages.md`, `docs/testing-checklist.md`. Verified in Chrome on a production build: service worker active, 26/26 precache entries cached, no installability errors, **offline cold start with the server stopped works**, and the full update flow (new build → banner → Restart now → new version, banner gone). **Not verified (no phone / Cloudflare account here):** the Android install flow, iOS, and real Cloudflare sync from Phase 4.
### What works today

- App shell with responsive nav (side rail on desktop, bottom tabs on phones), 10 app themes (System + 9 colour schemes, picked from swatches) without flash on load
- Dexie database `boundless_pwa` **v2**: `books`, `readingState`, `tombstones`, `kv`, `bookFiles`, `covers` + (local-only, never exported) `glossaryPacks`, `glossaryTerms`, `dictionaryWords`
- **Library:** Add books / Add folder / drag-and-drop (id = SHA-256 of the file; duplicates skipped; a restored-from-backup book gets its file, cover, progress and bookmarks re-attached); import progress bar with cancel and a per-file summary; four views (Grid, Compact, List, Shelves = Author → Series with `#N` badges); Currently reading shelf; search (title/author/series); 15 sort orders in sections (recent, longest unopened, added new/old, most read, not started, title A→Z/Z→A, author, surname, series, file size big/small, format, shuffle — the chosen view and sort are remembered in settings); collection chips; per-book ⋯ menu (open, edit details, collections, mark unread, delete); **Select mode** to delete many books (tick books, Select all N for the current search/collection, per-author and per-series Select all in Shelves, confirm dialog with sync warning, batched delete with progress)
- **Dictionary & glossaries** (Settings → Dictionary & glossaries): four built-in series glossaries (Tolkien, A Song of Ice and Fire, Cosmere, Wheel of Time), on/off switch, remove (remembered, so not re-added), restore, import your own `.json`/`.json.gz`; install / replace / remove an English dictionary pack
- **Reader look-up:** select text → floating "Look up" chip, or `D`, or the book button in the top bar; fixed-height sheet, series glossaries above the English entry, tap a word in a definition to look it up (← back-stack), type a word
- **Cloud sync (Settings → Cloud sync):** optional, off by default. Worker address + token (+ optional passphrase) → Test connection → Turn on → Sync now; merges "newest change wins" (books, progress, bookmarks, tags, deletions, settings); book files/covers are never uploaded; credentials live only in `kv['sync-config']`
- Settings: app theme + reader theme swatches, reading defaults (size, line height, font picker, live preview), storage usage + "protect my library"
- **Appearance (1.2.0):** 9 app themes + System, 11 reader themes, 15 reader fonts (11 bundled), 15 library sorts (see the decisions log, 2026-12-04)
- **Backup & restore:** export JSON; import with validation, preview of changes, **Merge** or **Replace** (glossaries/dictionary are never part of a backup)
- **Reader** (`/read/:id`, fullscreen): EPUB / TXT / PDF; tap zones, swipe, wheel, keyboard; position = chapter + character offset (PDF: page); progress slider; bookmarks; search; contents / TOC sheet; Appearance sheet
- **Phase 5:** installable with Install button + offline-ready/update bars (never in the reader), storage-protection nudge, error screens instead of blank pages, shortcuts list (Settings + reader `?`), accessibility pass, library paging for big collections (3,000 books checked)
- Dev builds only: Settings → Developer → "Add demo books" / "Add 3,000 test books" / "Remove test books"

### Not built yet (by design)

Nothing on the roadmap. Remaining work is the owner's testing (`docs/testing-checklist.md`) and whatever it turns up. Out-of-scope items below stay out unless the owner asks.

### Known snags (Phase 5)

- **Android / iOS install not tried by an agent.** Desktop Chrome verified installability (no errors from `Page.getInstallabilityErrors`) but this PC's embedded browser doesn't fire `beforeinstallprompt`, so the Install button itself was only unit-tested with a fake event. Phone install needs an `https://` address → `docs/deploy-cloudflare-pages.md` (Cloudflare Pages).
- The update bar is deliberately not shown in the reader; an update waits until the owner leaves the book (or restarts the app by hand).
- Library paging means a very long list needs scrolling (or "Show more") to see everything; search/filter always works on the whole library. The Shelves view shows whole authors, so the first batch can be larger than 96 books.
- Reader view/keys were checked on a TXT book in Chrome; EPUB/PDF keyboard behaviour is shared code but was not re-checked by hand this phase.
- The 3,000 test books are dev data in the *dev* origin's database (`localhost:5174`) — use Settings → Developer → "Remove test books" to clear them.

### Known snags (Phase 4)

- **Brave on Android installs a home-screen shortcut only (browser limitation, not the app).** Android makes an app-drawer install (WebAPK) only in Chrome with Google Play services, or Samsung Internet on Samsung phones. Brave has no minting server ([brave-browser#7357](https://github.com/brave/brave-browser/issues/7357)). Desktop Brave is fine. The Settings → App help text now says to use Chrome on Android. Browsers keep separate storage, so a Chrome copy starts with its own library and sync settings.

- **Wrong Worker address on Android (2026-12-03, fixed in code).** The phone's Worker address was the app's own address (`boundless.<name>.workers.dev`), not `boundless-sync.<name>.workers.dev`. The app's web page answers any path with 200, so "Test connection" said "Connected" and Sync failed with an ETag message. `ping` now requires the Worker's JSON reply and the messages name the address. **Owner fix on the phone:** set Worker address to `https://boundless-sync.jakwanwwarren.workers.dev`, Save, Sync now.

- **Sync Worker is live on Cloudflare (2026-12-03).** Worker `boundless-sync` (`https://boundless-sync.jakwanwwarren.workers.dev`), R2 bucket `boundless-sync` bound as `BUCKET`, token stored as the Cloudflare secret `SYNC_TOKEN`, `ALLOWED_ORIGIN` = localhost plus the deployed app. Checked by hand: `/ping` returns 401 without the token and 200 with it; the CORS header echoes the app origin. **Still to confirm:** the first real upload from the deployed app (Settings → Cloud sync → Sync now on `boundless.jakwanwwarren.workers.dev`), and a second device. Before go-live it was tested in-process (fake R2 bucket with the same conditional-write semantics) and through `scripts/dev-sync-server.mjs`.
- **Android import speed (open, 2026-12-03).** The phone's folder (internal storage) imported about 3 minutes per book; the PC imported 89 EPUBs in about 15 seconds. Cause not yet known. The import summary now has *Timing details* (per-step averages, background time, slowest book). Re-test with a few new files in a new folder, keeping the screen on, and read the numbers. Re-importing books already in the library is fast by design (it skips them), so test with new files.
  **Update 2026-12-04:** it happened again on a *fresh Chrome install* on the phone (stuck at 3 of 89 for minutes; screen on), after which the Library screen showed nothing at all; killing and reopening the app made the same import run at normal speed (glossaries were already installed by then). The tablet's fresh Chrome install took ~30 s. Cause still unknown; the suspect is first-launch contention (glossary seeding of ~27k terms and the launch sync running during the import) or phone memory pressure. The Library screen's own code always draws its heading and Add buttons, so a blank screen is not that component failing on its own. **Built to find it:** the progress panel now shows the step (reading / checking / opening + cover / saving) and a live seconds counter for the current book. **Fixed on the way:** import progress lived inside the Library screen, so leaving the screen mid-import hid it and allowed a second import to start; it now lives in a shared store (`useImporter.ts`). **Next time it stalls:** note the step, the seconds and the file name shown.
- Sync moves **details only**. A new device shows the books as "file missing" until the owner imports the same files (progress is then re-attached automatically).
- Whole-row last-writer-wins: if two devices read the same book offline, the later *reading-position save* wins as a whole (bookmarks added on the other device in that window are lost for that book). Accepted; same as the backup merge rule.
- Tombstones are never pruned (tiny; fine for a personal library).
- Auto-sync cannot run while the app is closed (a PWA cannot). It runs at launch/foreground/online/after closing a book.
- The passphrase and token are stored unencrypted in this browser's IndexedDB (like any web app's local data); they are excluded from backups and never uploaded.

### Known snags (Phase 3)

- Installing the full 940k-word dictionary takes about a minute (one time; the page stays usable). Lookups afterwards take a few ms.
- The first launch needs to be online once for the glossaries to be fetched, **unless** the service worker has already precached them (it does after the first load of a production build).
- Folder pick and drag-and-drop of real folders can't be driven by browser automation, so those paths are covered by unit tests with fake directory handles / entries rather than by hand.
- The glossary packs contain some very common words (e.g. "As"), because they come from wiki dumps; this matches the Flutter app.

---

## Roadmap (5 phases — owner order)

Pause after each phase and summarize before moving on.

### Phase 1 — PWA shell, Dexie schema, JSON import/export — **DONE (2026-12-01)**

- [x] Vite/React/TS/Tailwind/PWA/Dexie/Vitest scaffold
- [x] App shell, routing, theming, settings screen
- [x] Dexie schema v1 (+ tombstones for safe merges)
- [x] Backup export/import (merge / replace / preview / validation) + tests
- [x] Sync-credential exclusion from backups (tested)

### Phase 2 — Reader engine (smooth + fast) — **DONE (2026-12-02)**

- [x] Parsers: TXT chapters, EPUB (spine order, TOC, entities, inlined images), PDF (pdf.js, lazy-loaded)
- [x] **Pagination without UI-thread layout lag** — chapter-at-a-time and section-at-a-time (~24k characters rendered at once), browser CSS columns do the layout; position stored as chapter + character offset so resizing never loses your place
- [x] Typography (font size, line height, font family, margins) and light/sepia/dark reader themes
- [x] **Immersive menu overlay that does not resize the viewport** (overlay is `position: fixed`; text layout never changes when the menu appears/disappears — covered by a test and checked in Chrome)
- [x] Bookmarks (character-offset based), in-book search with jump-to-match, chapter list / TOC
- [x] Reader route is fullscreen (routed outside the shell)
- [x] Minimal "Add books" picker + content-hash ids (`src/library/quickImport.ts`) so the reader is usable now; Phase 3 builds the real import on top of it

### Phase 3 — Library management, dictionary, glossaries — **DONE (2026-12-02)**

- [x] Import: multiple files, whole folder (File System Access API where available, `webkitdirectory` fallback), drag-and-drop; id = content hash; duplicate skip; metadata from EPUB (Calibre series), path (`Author/Series/Title`) and file name; cover extraction
- [x] Series / author views (bookshelf grouped Author → Series, `#N` badges), grid/compact/list views, search, sort, tags/collections, Currently-reading shelf, mark unread, delete
- [x] Offline dictionary lookup (select word → Look up; nested lookups; installable data pack stored in IndexedDB)
- [x] Series glossaries — bundled packs (Tolkien, ASOIAF, Cosmere, Wheel of Time) from the Flutter repo's `.json.gz` files, decoded in-browser (`DecompressionStream('gzip')`), plus custom JSON import; glossaries checked before the English dictionary

### Phase 4 — Cloudflare R2 sync (built, dormant) — **DONE (2026-12-03)**

- [x] Sync adapter that talks to an owner-deployed Worker in front of R2 (browser never holds R2 keys) — `worker/sync-worker.js`, `src/sync/httpTransport.ts`
- [x] Settings UI: Worker URL, token, optional passphrase (client-side encryption), enable toggle, "Test connection", "Sync now", status/last-synced
- [x] Reuses `LibrarySnapshot` + `mergeSnapshots` from Phase 1 (same rules as backup merge)
- [x] Disabled by default; nothing runs or is uploaded until configured and enabled (`syncNow` returns `dormant` without touching the network — tested)
- [x] Copy-paste Worker script + setup notes (`docs/cloudflare-sync-setup.md`, `worker/wrangler.toml.example`)
- [x] First real Cloudflare deploy (2026-12-03, via Wrangler): Worker and bucket live, token set, CORS fixed. First sync from the deployed app: owner to confirm

### Phase 5 — PWA installability, offline check, polish, testing — **DONE (2026-12-03)**

- [x] Verify install + offline start on desktop Chrome (production build via `npm run preview`; no installability errors, offline cold start OK). **Android/Edge: owner to test** (`docs/testing-checklist.md`)
- [x] Update flow (service-worker update prompt), persistent-storage nudge, error boundaries
- [x] Accessibility / keyboard shortcuts pass, large-library performance check
- [x] Test sweep (unit + a few component/integration tests), docs final pass (455 tests; deploy guide + owner testing checklist)

---

## Decisions log (so future agents don't re-litigate)

| Date | Decision | Why |
|------|----------|-----|
| 2026-12-01 | Reading position = **chapter index + character offset**, not page number or pixels | Page counts change with font/window size; offsets don't. Makes progress survive resize and cross-device sync |
| 2026-12-01 | Book id = **content hash** (assigned at import in Phase 3) | Re-importing the same file after restoring a metadata backup re-attaches progress/tags/bookmarks automatically |
| 2026-12-01 | Backup is **metadata only** (no book files, covers, or secrets) | Small, safe to store anywhere; book files are re-imported by the owner |
| 2026-12-01 | Bookmarks + position live in one `readingState` row per book; **newest row wins** on merge | Simple and correct for LWW sync; avoids resurrecting deleted bookmarks |
| 2026-12-01 | **Tombstones** table for deleted books | Without it a merge/sync would bring deleted books back |
| 2026-12-01 | One `LibrarySnapshot` exchange format shared by backup and R2 sync | One merge implementation to trust and test |
| 2026-12-01 | Dev service worker disabled (`devOptions.enabled: false`) | Avoids stale-cache confusion while developing; installability verified on built output |
| 2026-12-01 | Replace-mode restore also deletes books not in the backup (and their stored files) | "Replace" must mean replace; UI asks for confirmation. Merge is the default |
| 2026-12-01 | Dev server port **5174** / preview **4174** | Avoids clashing with Anima PWA (5173 / 4173) |
| 2026-12-02 | GitHub repo `jwarren9393/Boundless-PWA` is **private** | Personal project, not published anywhere (product rule) |
| 2026-12-02 | Pagination = **CSS multi-columns** (`column-width` = page width, fixed height); a page turn is a `translate3d` | The browser does the layout natively and fast; no hand-written text measuring. Position is read back with Range rects (`layoutDom.ts`) |
| 2026-12-02 | A chapter renders **one ~24k-character section at a time** (`buildSections`); paragraphs over 4000 chars are split | Keeps layout cost bounded for huge chapters (e.g. a whole TXT novel in one chapter); the UI never lays out the entire book |
| 2026-12-02 | Reading "anchor" (first character of the page) changes **only on page turns / jumps, never on resize** | Resize, font change, or menu show/hide re-lays out but keeps your place |
| 2026-12-02 | Plain-text rendering (no inline bold/italic/links) | Matches the Flutter app's plain-text behaviour; simpler and faster. Images are kept |
| 2026-12-02 | **PDF position = page** (`chapterIndex` = page 0-based, `charOffset` = 0); PDF is rendered to canvas, search uses pdf.js text | PDFs have no reflowable text |
| 2026-12-02 | `jszip` and `pdfjs-dist` are **dynamic imports** (`openBook.ts`); pdf.js worker bundled via `?url` and precached | Initial JS stays small; PDF code only loads for PDFs; works offline |
| 2026-12-02 | New settings fields (`fontFamily`, `margin`) added with defaults and **no `BACKUP_VERSION` bump** | `normalizeSettings` fills missing fields, so old backups still load |
| 2026-12-02 | Search jump highlight uses the CSS Custom Highlight API (`::highlight(search-hit)`) | No DOM mutation of the page; harmless if the browser lacks it (the jump still works) |
| 2026-12-02 | `quickImport.ts` became `importer.ts` (single file + batch). Import runs **one file at a time** and yields between files | Keeps memory flat and the page responsive; cancel stops before the next file |
| 2026-12-02 | Book metadata = **embedded ?? folder path ?? file name** (`library/metadata.ts`). Two improvements over Flutter: `01 - Title` (number, no author) is accepted; if the part after " - " in the file name doesn't match a known author, it stays in the title | Folder libraries get series/author for free; "Dune - Messiah" is not split into author "Messiah" |
| 2026-12-02 | Folder import paths are **relative to the picked folder** (its own name is dropped) | `Author/Series/Title` rules then work whatever the root folder is called |
| 2026-12-02 | Covers are thumbnails ≤ 360 px wide (JPEG) stored in `covers`; shown through a `data:` URL hook (`useCoverUrl`) | Small enough that data URLs are fine, and there is no object URL to leak or revoke (which also misbehaves under React StrictMode) |
| 2026-12-02 | Dexie **schema v2** adds `glossaryPacks`, `glossaryTerms` (`[packId+key]`, `key`, `packId`), `dictionaryWords`; v1 untouched | Per the schema rule. These tables and their kv keys (`dictionary-meta`, `glossary-optouts`) are **local-only** and never in backups or R2 sync |
| 2026-12-02 | Glossary/dictionary data is **never part of a snapshot**; restoring a backup (even Replace) leaves it alone (tested) | They are re-installable data, and are big |
| 2026-12-02 | Bundled glossaries are served from `public/glossaries/*.json.gz`, **seeded on launch** (skipped if installed or opted out), also **precached** by the service worker | Works offline after the first load; the `maybeGunzip` step passes plain data through because some servers transparently un-gzip `.gz` files |
| 2026-12-02 | Removing a *bundled* glossary records an opt-out in `kv['glossary-optouts']`; "Restore built-in glossaries" clears it | The owner's removal must survive the next launch |
| 2026-12-02 | English dictionary = installable **NDJSON pack** (`boundless-dictionary-pack`, optionally gzipped), streamed in 4000-word batches; header validated **before** anything is cleared; failure/cancel clears the partial dictionary | The Flutter dictionary is a 140 MB SQLite file that a browser can't open without shipping an engine. `scripts/convert-dictionary.mjs` (Node 22+, `node:sqlite`) converts it (940,825 words → 26 MB gz) |
| 2026-12-02 | Look-up order: candidates = whole phrase → without possessive → first word (→ without possessive); **glossary hits (enabled packs) are shown above the English entry**; dictionary redirects (`pointsTo`) are followed up to 2 levels | Same behaviour as Flutter; "ran" → "run" |
| 2026-12-02 | Tap-a-word inside a definition uses the browser caret APIs (`caretPositionFromPoint` / `caretRangeFromPoint`) plus a "pointer really on the word" check | One text node per definition instead of thousands of buttons; clicking blank space after a line doesn't look up the last word |
| 2026-12-02 | The reader's "Look up" chip is `position: fixed` and only appears for selections inside the page (≤ 80 chars) | Never changes the page layout (same rule as the menu bars) |
| 2026-12-03 | Sync = **one object in R2** holding the whole `LibrarySnapshot` (as a normal backup file, or an encrypted envelope), fronted by a Worker with a **bearer token**; endpoints `/ping`, `GET/PUT /library` | Simplest thing that works for one owner; browser never sees R2 keys; unencrypted object is a valid backup you can restore by hand |
| 2026-12-03 | **Optimistic concurrency with ETags**: `PUT` must send `If-Match: <etag>` (or `If-None-Match: *` for the first upload); the Worker uses R2 `onlyIf`; 412 → app re-downloads, re-merges, retries (max 4 rounds) | Two devices can never silently overwrite each other; no server-side merge logic |
| 2026-12-03 | Sync round = **pull → merge into local in ONE Dexie transaction (`mergeIntoLocal`) → push only if merged ≠ remote** | A page turn or bookmark made during a sync can't be clobbered by a stale snapshot; no pointless uploads; empty libraries never create an empty cloud file |
| 2026-12-03 | Optional passphrase → **AES-256-GCM, key = PBKDF2-SHA-256 (250k iterations, random salt + iv per upload)**; iteration count read from the file but bounded 1k–5M | Web Crypto only (no dependency); GCM detects tampering; bounds stop a hostile file hanging the browser |
| 2026-12-03 | `sync-config` is written through `repo.ts` with **patch-style transactions** (`saveSyncConfig`) | A running sync updating "last synced" can't overwrite a token being saved |
| 2026-12-03 | Worker URL must be **https** (http only for localhost); stored URL is normalised (scheme added, trailing slash removed) | The token travels with every request |
| 2026-12-03 | Auto-sync triggers: launch, tab becomes visible (≥ 2 min apart), `online`, leaving a reader route (15 s grace + 1.5 s delay); all go through `syncNow`, which is single-flight (+ `navigator.locks` across tabs) and returns `dormant` unless enabled + configured | Keeps devices in step without a background process a PWA doesn't have; dormant means zero network |
| 2026-12-03 | Service worker **`registerType: 'prompt'`** (not autoUpdate); update applies only on the owner's "Restart now"; bar hidden on `/read/*` | An automatic swap could replace the app's files under a half-loaded reader; the owner chooses the moment |
| 2026-12-03 | `beforeinstallprompt` is captured in `main.tsx` **before React renders** (`pwa/install.ts`) and shown through our own Install button | The browser fires it once, early; a late listener would miss it |
| 2026-12-03 | Library list is **progressively rendered** (96 at a time, IntersectionObserver + button); filtering/sorting still run over everything; Shelves pages by whole authors | 3,000 books made 46k DOM nodes and slow typing; this cut it to ~3k with no change to search results |
| 2026-12-04 | **Mass delete = a select mode on the Library screen** (`Select` button → tick books → `Delete…`), not a separate screen; it deletes through `deleteBooks` (batches of 25, tombstones like `deleteBook`). "Select all N" means everything the current search/collection shows (not just the 96 rendered); the confirm dialog works from a snapshot taken when it opens; from 10 books up it needs an "I understand" tick; if sync is on it warns that the deletion will spread to other devices | Clearing a series, an author or the whole library one book at a time (or by wiping site data, which resets everything) was the owner's pain. Deletion must stay consistent with sync (tombstones), so the dialog says so. |
| 2026-12-04 | **"Remove files only" lives in the same select mode** (`Remove files…` next to `Delete…`): `removeBookFiles` deletes only the `bookFiles` rows (batches of 25) and returns how many files and bytes it freed. It does **not** touch the book row, cover, reading state or tags, writes **no tombstone** and does not bump `updatedAt`, so nothing about it syncs and other devices are unaffected. It needs no "I understand" tick (it is undoable: adding the same file again re-attaches via `attachBookFile`). Books without a file are skipped and counted | Owner wanted to free space on one device without deleting the book everywhere. Keeping covers keeps the library looking normal; the existing "File missing — add it again" state already handles the rest |
| 2026-12-04 | **Themes:** the app has 9 colour schemes + `system` (= plain light/dark); the reader has 11 page themes. **Colours live only in `index.css`**, one `[data-theme='x']` / `[data-reader-theme='x']` block each (selectors have no `:root`/`.reader-root` prefix on purpose, so a swatch element with the attribute paints with the real palette); `src/theme/themes.ts` holds only names + the reader theme "kind" (`light`/`tinted`/`dark`, used for PDF pages: dark = inverted, tinted = multiply) as `Record`s over the id unions. Ids `light`, `dark` (app) and `light`, `sepia`, `dark` (reader) are unchanged, so stored settings and backups need no migration; unknown ids fall back to defaults in `normalizeSettings`. The browser bar colour is read from the theme's own `--bg`. `contrast.test.ts` covers every palette | Owner asked for more themes. One source of colours avoids a second copy in TypeScript that could drift; a new theme cannot ship without a palette or with unreadable text. **Caveat:** a device still on the previous app version treats the new ids as unknown and would write the default back if its owner changed a setting there before updating; update all devices |
| 2026-12-04 | **Fonts: 11 open-licence fonts are bundled** (`@fontsource/*`, Latin 400 + 700 only, ~700 KB, precached) in addition to the 4 system stacks, loaded on demand: `reader/fonts.ts` does a dynamic `import()` of each font's stylesheet, then `document.fonts.load`. **The reader never measures with a stand-in font:** first open waits for the font (`useInitialFontReady`, sticky so an open book is never torn down), a font change in the Appearance sheet awaits `ensureFont` before saving, and `TextReader` re-measures on `document.fonts` `loadingdone` as a safety net (same re-measure as image loads, same anchor). `ensureFont` gives up after 5 s (falls back to the system font) and never rejects | Same book look on phone/tablet/PC and offline (system fonts differ per OS); the one-time cost is bytes in the cache, not first-load time. Supersedes the old "system font stacks only" rule. Non-Latin characters fall through to system fonts. Not built: importing your own font files |
| 2026-12-04 | **Sorts: 15 modes** (`LIBRARY_SORT_MODES`, labels + menu sections in `library/sortModes.ts`, logic in `shelves.sortItems`). Title sorts now **ignore a leading The/A/An** everywhere (`titleSortKey`, also the tie-break). "Author by last name" uses `surnameSortKey` (first author, "Last, First" kept, Jr./III ignored). Shuffle takes a `seed` (same seed = same order); the Library picks a new seed per visit and has a "Shuffle again" button. Old ids `recent/title/author/progress` keep their meaning (`progress` is now labelled "Most read first") | Owner asked for more sorting; file-size sort pairs with "Remove files…" |
| 2026-12-04 | `updateSettings` is now **one Dexie transaction** (read + write) | Two settings changed at the same moment (theme then font) could overwrite each other; found by a test, regression-tested in `updateSettings.test.ts` |
| 2026-12-03 | Error boundaries: one around the whole app and a `RouteBoundary` per screen (resets on route change); they only `console.error` | No telemetry rule; keep the nav usable when one screen breaks |
| 2026-12-03 | All shortcuts are listed in **one file** (`src/shortcuts.ts`) used by Settings and the reader sheet | Documentation can't drift from a second copy (a test checks the listed keys exist) |
| 2026-12-03 | Colour contrast is enforced by a **test that reads `index.css`** (≥ 4.5:1 for text pairs in every app and reader theme — 19 palettes) | Four tokens failed AA; the test keeps future palette tweaks honest |
| 2026-12-03 | `Sheet` focuses itself on open but does **not** restore focus on close | A focused menu button would turn the reader's Space key into "click that button" |
| 2026-12-03 | `public/_headers` for Cloudflare Pages: `index.html`/`sw.js`/manifest `no-cache`, `/assets/*` immutable | The hashed assets cache forever while a new version is still noticed |
| 2026-12-03 | The Worker is **plain JS** (`worker/sync-worker.js`, no build) with hand-written `.d.ts` so tests can import it; `worker/fake-r2.js` is a test/dev-only in-memory bucket. Tests run the real Worker in-process via an injected `fetch` | Owner can paste the file straight into the Cloudflare dashboard; the code that ships is the code that is tested |
| 2026-12-03 | Sync Worker deployed with **Wrangler** from `worker/wrangler.toml` (committed, no secrets); the token is a Cloudflare secret set with `wrangler secret put`; `ALLOWED_ORIGIN` lists every address the app is opened from (localhost and the deployed `boundless` Worker) | One command redeploys; the token survives redeploys; a missing origin is the most common sync failure |
| 2026-12-03 | The app is hosted by the GitHub-linked Worker `boundless` (workers.dev), in the same Cloudflare account as sync | One account instead of two; the Pages guide stays as an alternative |

---

## Owner's workflow (how to ship)

The owner works like a Flutter project, except the "build" is the website:

1. Ask the agent for the change. It runs `npm test` and `npm run build`.
2. Test on `http://localhost:5174` (`npm run dev`), or the production build with `npm run preview` (install, offline and update checks).
3. Ask the agent to commit and push to `main`.
4. The push is the release: the `boundless` Worker (linked to GitHub) publishes the site. **Confirm this after each push** in the Worker's Deployments list (`npx wrangler deployments list --name boundless`). Not yet confirmed as of 2026-12-03.
5. Installed copies (phone, desktop) show the "new version ready" bar; the owner presses **Restart now**.

There are no Android or desktop release builds. The installed app is the website. The sync Worker is deployed by hand, not by the GitHub link: `npx wrangler deploy -c worker/wrangler.toml` (only needed when `worker/` changes or `ALLOWED_ORIGIN` changes).

## Key commands

```bash
npm install
npm run dev        # http://localhost:5174
npm test           # vitest (702 tests)
npm run build      # tsc -b && vite build  (also generates the service worker)
npm run preview    # serve the built app at http://localhost:4174 (use this to check install/offline)
npm run lint       # oxlint
# deploy the live sync Worker (after `npx wrangler login` once per PC; token is a secret and survives redeploys):
npx wrangler deploy -c worker/wrangler.toml
# set or rotate the sync token (never put it in a file):
npx wrangler secret put SYNC_TOKEN --name boundless-sync
# try cloud sync on this PC without Cloudflare (real Worker script + fake bucket; token "dev-token"):
node scripts/dev-sync-server.mjs   # http://localhost:8787 — then `npm run dev -- --host` and open localhost:5174 AND http://<LAN-IP>:5174 as two "devices"
# make an installable dictionary pack from the Flutter database (Node 22+):
node scripts/convert-dictionary.mjs "..\Boundless\assets\dictionary\boundless-dictionary.db.gz" dictionary.ndjson.gz
```

---

## Machine notes (this PC — Windows host Jay)

- Node **26.14.0**, npm **11.21.3** (verified 2026-12-01). No other toolchains needed.
- Repo folder: `C:\Users\Jay\Git and Cursor\Git Repos\Boundless-PWA` — git repo on branch `main`, remote `origin` = `https://github.com/jwarren9393/Boundless-PWA` (private; `gh` is authenticated as `jwarren9393`).
- Line endings are mixed (LF and CRLF) and there is no `.gitattributes`; edit with tools that preserve them.
- happy-dom tests cannot do real layout; reader layout was verified by hand in Chrome. Re-check by hand after changing `TextReader.tsx` / reader CSS.
- Flutter original (read-only, do not touch): `C:\Users\Jay\Git and Cursor\Git Repos\Boundless`
- Shell is PowerShell: chain commands with `;`, not `&&`.
- Cloudflare: `npx wrangler login` done on this PC on 2026-12-03 (Wrangler 4.171.0 via `npx`). The Cloudflare MCP server is connected in Cursor through a user-level config (`C:\Users\Jay\.cursor\mcp.json`), so nothing Cloudflare-related is in the repo. Cloudflare secrets cannot be read back; the token lives in the owner's password manager and in each device's browser.
- **Careful with the Cursor browser's copy of the app at `localhost:5174`:** it holds the owner's real library details and has **cloud sync switched on with the real token**, so deleting or editing books there changes the real cloud library and every device. For destructive or bulk manual checks use a throwaway origin with its own empty database and no sync: `npx vite --port 5180 --strictPort --bypass-lock` (then Settings → Developer → "Add demo books" / "Add 3,000 test books"), and stop that server afterwards.

---

## Conventions

- Feature folders under `src/` (`db`, `models`, `library`, `backup`, `reader`, `dictionary`, `sync`, `screens`, `components`, `hooks`). `worker/` (outside `src/`) holds the deployable Cloudflare Worker — keep it dependency-free plain JS
- React hooks/helpers live in their own `.ts` files (`useCoverUrl.ts`, `useImporter.ts`, `useReaderSelection.ts`) so component files only export components (keeps lint clean)
- Never use `browser_snapshot`-style full page dumps when checking the library by hand in a browser: with many books they are huge. Query the DOM with `Runtime.evaluate` instead
- Manual browser checks that need big files: copy them temporarily into `public/` and **delete them afterwards** (never commit them)
- Component tests that need a DOM start with `// @vitest-environment happy-dom` (the default environment is node); use `stubLayout` from `src/test/dom.ts` for sizes
- Pure logic (merge, validation, parsing, pagination math) in plain `.ts` files with unit tests; React components stay thin
- Database access only through `src/db/repo.ts` (or the snapshot functions) — never scatter raw table writes through components
- Every repo/backup function takes the `BoundlessDatabase` as its first argument; tests use `freshDb()` from `src/test/helpers.ts`
- Theme colours come from CSS variables / Tailwind tokens (`bg-surface`, `text-muted`, …) — don't hard-code colours
- `useEffect` callbacks must not return a value except a cleanup function (use a block body — an arrow returning `window.scrollTo(...)` crashed the app once)
- Schema changes: add a new `this.version(n).stores(...)` in `boundlessDb.ts`; never edit an old version
- Backup format changes: bump `BACKUP_VERSION` and add a migration in `parseBackup`
- Do not expand into deferred items (below) without an explicit owner request

### Intentionally out of scope (do not start unless the owner asks)

- Comics / CBZ / MangaDex / any online source
- Google Drive / OAuth
- Highlights & annotations, reading statistics, OPDS, MOBI, deep-linking beyond basic routes
- Native wrappers (Capacitor/Tauri)

---

## Related documents

| File | Role |
|------|------|
| [`AGENTS.md`](AGENTS.md) | This file |
| [`PROJECT_REFERENCE.md`](PROJECT_REFERENCE.md) | Technical encyclopedia + Flutter feature carry-over matrix |
| [`README.md`](README.md) | User-facing overview |
| [`docs/cloudflare-sync-setup.md`](docs/cloudflare-sync-setup.md) | Beginner step-by-step: R2 bucket + Worker + app settings (+ troubleshooting) |`n| [`docs/deploy-cloudflare-pages.md`](docs/deploy-cloudflare-pages.md) | Put the app on an https address (needed for Android install) |`n| [`docs/testing-checklist.md`](docs/testing-checklist.md) | The owner's manual test list for install / offline / update / sync / reader |
| [`docs/flutter-reference/`](docs/flutter-reference/) | Read-only copy of the Flutter app's docs (feature/domain reference) |
