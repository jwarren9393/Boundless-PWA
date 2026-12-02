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
| Version | `0.2.0` (Phase 2 done) |
| GitHub | `https://github.com/jwarren9393/Boundless-PWA` (**private**) |
| Hosting plan | Cloudflare Pages (static) — optional Worker + R2 later for sync |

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

**Phase:** Phase 2 complete — **waiting for owner review before Phase 3**
**Last updated:** 2026-12-02
**Tests:** 171 passing (`npm test`) · `npm run build` and `npm run lint` clean

**Last agent action:** Built the Phase 2 reader engine: TXT / EPUB (`jszip`) / PDF (`pdfjs-dist`, lazy) parsers, a paginated reader that never lays out a whole book at once, typography + light/sepia/dark reader themes, a fixed-position overlay menu that never changes the text layout, bookmarks, in-book search, contents sheet. Added a minimal "Add books" picker so the reader can be used before Phase 3's full import. Created the private GitHub repo and pushed. Checked the reader by hand in Chrome (EPUB, TXT, PDF, search + highlight, bookmarks, themes, resize/typography keep your place).

### What works today

- App shell with responsive nav (side rail on desktop, bottom tabs on phones), System/Light/Dark theme without flash on load
- Dexie database `boundless_pwa` v1: `books`, `readingState`, `tombstones`, `kv`, `bookFiles`, `covers`
- Library screen lists whatever is in the database (cards with tags, series, progress, "file missing" badge) and has an **Add books** button (multi-file picker; id = SHA-256 of the file, so re-adding a book re-attaches its restored progress)
- Settings: theme, reading defaults (font size / line height / font family / margins / reader theme), storage usage + "protect my library", dormant Cloud-sync card
- **Backup & restore:** export JSON; import with validation, preview of changes, **Merge** or **Replace**
- **Reader** (`/read/:id`, fullscreen): EPUB / TXT / PDF; tap zones, swipe, wheel, keyboard; position = chapter + character offset (PDF: page); progress slider; bookmarks (toggle, list, jump, delete); search with snippets and highlighted jump; contents / TOC sheet; Appearance sheet (theme, size, line spacing, font, margins)
- Dev builds only: Settings → Developer → "Add demo books"

### Not built yet (by design)

Folder/drag-drop import, covers, series/author views, dictionary, glossaries, sync. See roadmap.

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

### Phase 3 — Library management, dictionary, glossaries

- [ ] Import: multiple files, whole folder (File System Access API where available, `webkitdirectory` fallback), drag-and-drop; id = content hash; duplicate skip; metadata from EPUB (Calibre series), path (`Author/Series/Title`) and file name; cover extraction
- [ ] Series / author views (bookshelf grouped Author → Series, `#N` badges), grid/compact/list views, search, sort, tags/collections, Currently-reading shelf, mark unread, delete
- [ ] Offline dictionary lookup (select word → Look up; nested lookups; installable data pack stored in IndexedDB)
- [ ] Series glossaries — bundled packs (Tolkien, ASOIAF, Cosmere, Wheel of Time) from the Flutter repo's `.json.gz` files, decoded in-browser (`DecompressionStream('gzip')`), plus custom JSON import; glossaries checked before the English dictionary

### Phase 4 — Cloudflare R2 sync (built, dormant)

- [ ] Sync adapter that talks to an owner-deployed Worker/Pages Function in front of R2 (browser never holds R2 keys)
- [ ] Settings UI: Worker URL, token, optional passphrase (client-side encryption), enable toggle, "Sync now", status/last-synced
- [ ] Reuses `LibrarySnapshot` + `mergeSnapshots` from Phase 1 (same rules as backup merge)
- [ ] Disabled by default; nothing runs or is uploaded until configured and enabled
- [ ] Ship a copy-paste Worker script + setup notes in the docs for when the owner creates the bucket

### Phase 5 — PWA installability, offline check, polish, testing

- [ ] Verify install prompt + offline start on desktop Chrome/Edge and Android (production build via `npm run preview` / deployed)
- [ ] Update flow (service-worker update prompt), persistent-storage nudge, error boundaries
- [ ] Accessibility / keyboard shortcuts pass, large-library performance check
- [ ] Test sweep (unit + a few component/integration tests), docs final pass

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

---

## Key commands

```bash
npm install
npm run dev        # http://localhost:5174
npm test           # vitest (171 tests)
npm run build      # tsc -b && vite build  (also generates the service worker)
npm run preview    # serve the built app at http://localhost:4174 (use this to check install/offline)
npm run lint       # oxlint
```

---

## Machine notes (this PC — Windows host Jay)

- Node **26.14.0**, npm **11.21.3** (verified 2026-12-01). No other toolchains needed.
- Repo folder: `C:\Users\Jay\Git and Cursor\Git Repos\Boundless-PWA` — git repo on branch `main`, remote `origin` = `https://github.com/jwarren9393/Boundless-PWA` (private; `gh` is authenticated as `jwarren9393`).
- Line endings are mixed (LF and CRLF) and there is no `.gitattributes`; edit with tools that preserve them.
- happy-dom tests cannot do real layout; reader layout was verified by hand in Chrome. Re-check by hand after changing `TextReader.tsx` / reader CSS.
- Flutter original (read-only, do not touch): `C:\Users\Jay\Git and Cursor\Git Repos\Boundless`
- Shell is PowerShell: chain commands with `;`, not `&&`.

---

## Conventions

- Feature folders under `src/` (`db`, `models`, `library`, `backup`, `reader`, `screens`, `components`, `hooks`); add `src/dictionary`, `src/sync` as those phases land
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
| [`docs/flutter-reference/`](docs/flutter-reference/) | Read-only copy of the Flutter app's docs (feature/domain reference) |
