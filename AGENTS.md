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
| Version | `0.1.0` (Phase 1 done) |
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

**Phase:** Phase 1 complete — **waiting for owner review before Phase 2**
**Last updated:** 2026-12-01
**Tests:** 51 passing (`npm test`) · `npm run build` and `npm run lint` clean

**Last agent action:** Scaffolded the project and finished Phase 1: PWA shell (library / settings / backup screens, light-dark theme, installable manifest + service worker), Dexie schema v1, and JSON backup export/import (merge or replace, with preview) with tests. Moved the copied Flutter docs to `docs/flutter-reference/`.

### What works today

- App shell with responsive nav (side rail on desktop, bottom tabs on phones), System/Light/Dark theme without flash on load
- Dexie database `boundless_pwa` v1: `books`, `readingState`, `tombstones`, `kv`, `bookFiles`, `covers`
- Library screen lists whatever is in the database (cards with tags, series, progress, "file missing" badge)
- Settings: theme, reading defaults (font size / line height / reader theme), storage usage + "protect my library" (persistent storage request), dormant Cloud-sync card
- **Backup & restore:** export JSON; import with validation, preview of changes, **Merge** (newest edit wins, deletions respected) or **Replace**
- Dev builds only: Settings → Developer → "Add demo books"

### Not built yet (by design)

Importing books, parsing EPUB/TXT/PDF, the reader, dictionary, glossaries, sync. See roadmap.

---

## Roadmap (5 phases — owner order)

Pause after each phase and summarize before moving on.

### Phase 1 — PWA shell, Dexie schema, JSON import/export — **DONE (2026-12-01)**

- [x] Vite/React/TS/Tailwind/PWA/Dexie/Vitest scaffold
- [x] App shell, routing, theming, settings screen
- [x] Dexie schema v1 (+ tombstones for safe merges)
- [x] Backup export/import (merge / replace / preview / validation) + tests
- [x] Sync-credential exclusion from backups (tested)

### Phase 2 — Reader engine (smooth + fast)

- [ ] Parsers: TXT chapters, EPUB (spine order, TOC, entities, inlined images), PDF (pdf.js, lazy-loaded)
- [ ] **Pagination without UI-thread layout lag** — chapter-at-a-time, off-main-thread / incremental; position stored as chapter + character offset (already in the schema) so resizing never loses your place
- [ ] Typography (font size, line height, font family, margins) and light/sepia/dark reader themes
- [ ] **Immersive menu overlay that does not resize the viewport** (overlay is `position: fixed` on top of the page; the text layout never changes when the menu appears/disappears)
- [ ] Bookmarks (character-offset based), in-book search with jump-to-match, chapter list / TOC
- [ ] Reader route is fullscreen (already routed outside the shell)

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

---

## Key commands

```bash
npm install
npm run dev        # http://localhost:5174
npm test           # vitest (51 tests)
npm run build      # tsc -b && vite build  (also generates the service worker)
npm run preview    # serve the built app at http://localhost:4174 (use this to check install/offline)
npm run lint       # oxlint
```

---

## Machine notes (this PC — Windows host Jay)

- Node **26.14.0**, npm **11.21.3** (verified 2026-12-01). No other toolchains needed.
- Repo folder: `C:\Users\Jay\Git and Cursor\Git Repos\Boundless-PWA` — **not yet a git repository** (owner decides when to `git init` / create the remote).
- Flutter original (read-only, do not touch): `C:\Users\Jay\Git and Cursor\Git Repos\Boundless`
- Shell is PowerShell: chain commands with `;`, not `&&`.

---

## Conventions

- Feature folders under `src/` (`db`, `models`, `library`, `backup`, `screens`, `components`, `hooks`); add `src/reader`, `src/dictionary`, `src/sync` as those phases land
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
