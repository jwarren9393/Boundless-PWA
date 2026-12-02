# Boundless — Agent Living Document

> **Mandatory for every agent session:** Read this file fully at the start.
> Update it before you finish any meaningful phase of work.
>
> **Three living documents** must stay current after meaningful work:
>
> 1. **`AGENTS.md`** (this file) — protocol, status, active roadmap, machine notes
> 2. **`PROJECT_REFERENCE.md`** — full technical encyclopedia (update when mechanics/architecture/screens change)
> 3. **`README.md`** — user-facing feature catalog (update when anything user-visible changes)
>
> Keep language clear enough that a coding beginner (the project owner) can follow it.

---

## What Boundless is

**Boundless** is a private, personal book/comic reading app.

| Item | Value |
|------|--------|
| Owner use | Personal only — **not** published to app stores |
| UI framework | Flutter |
| Primary platforms | **Windows** + **Android** + **Linux** (Kubuntu install) |
| Stack | Riverpod + Hive + feature-first folders |
| Repo | Private: https://github.com/jwarren9393/Boundless |
| Version | `1.1.3+5` |

**Core value:** One local-first app for novels (EPUB/TXT), PDFs, local comics (CBZ), and online manga (MangaDex) — with immersive reading and optional Google Drive sync.

### Product rules

1. Use Flutter. Prefer simple architecture; no heavy frameworks unless asked.
2. Platforms are **Windows + Android + Linux** — do not add iOS/macOS/Web targets unless the owner asks.
3. Local-first privacy — no telemetry, no mandatory accounts, no Boundless backend server.
4. After completing work, **update all three living documents** when the change warrants it (see table below).
5. Do not revive `docs/ROADMAP.md` — that file was removed. Active plan lives in **this file**.

---

## Living document upkeep

| Document | Update when |
|----------|-------------|
| **`AGENTS.md`** | Status, done/next, machine notes, conventions, active roadmap priorities |
| **`PROJECT_REFERENCE.md`** | Architecture, providers, lib tree, deps, screens, tests, technical changelog |
| **`README.md`** | User-visible features, install/run notes, supported formats, limits |

**Header hygiene:** bump **Last updated** (and test count when it changes) on documents you touch.

---

## Current status

**Phase:** Post–v1.0.0 polish / v1.1 feature track  
**Last updated:** 2026-11-23  
**Last agent action:** **Windows restore (host Jay)** — cloned `master` to `C:\Users\Jay\Git and Cursor\Git Repos\Boundless`; installed `Boundless-Windows-x64.zip` (v1.1.3) to `Installed Windows Cursor Apps\Boundless\`; restored Migrate **userdata** (89 books / ~373 MB hive). Smoke: Library shows series shelves + Currently reading. Shared Flutter **3.50.1** toolchain; Jay-Storage not required at runtime.  
**Previous agent action:** **Windows migration pack** — Jay-Storage `Migrate-Windows-2026-11/` (Boundless `userdata/` library + Cursor/git + Cursor Prompt). Owner moving back to Windows host **Jay**; use that prompt on Windows. Kubuntu install remains usable until the switch.  
**Previous agent action:** **Android release signing** — committed `android/keystore/boundless-release.jks` + `android/key.properties` (same pattern as Anima/Journey); release builds no longer use the debug key; resigned `boundless-android.apk` on GitHub Release **v1.1.3**. Phone: uninstall the earlier debug-signed APK once before updating (`INSTALL_FAILED_UPDATE_INCOMPATIBLE`).  
**Ship baseline:** Phases 0–7 + Drive Tier 1/2; releases through **v1.1.3**; dictionary data on `dictionary-v1`; Windows portable install restored with full library; Android release APKs signed with the committed release keystore.

### What works today (summary)

- **Portable storage:** all Hive/books/covers/dict/glossaries/caches live in one `userdata/` folder next to the Windows/Linux exe (or Android external app files); Settings → Data folder
- Library: **Currently reading** shelf (mark unread via × or long-press); **batch import** (files or folder), covers, search/sort, tags, author→series bookshelf (sorted by `seriesIndex`, `#N` badges), mouse-scroll chips/shelves, title tooltips
- Reader: **fullscreen route**; **paginated** TXT/EPUB (entities decoded, CSS stripped, spine order, in-book TOC links, images inlined into HTML for parse); PDF; CBZ comics
- **Offline dictionary:** select → Look up; fixed-height scrollable sheet + close; nested definition taps; **bundled glossaries** (Tolkien, ASOIAF, Cosmere, WoT) + custom JSON import
- Online manga: MangaDex search / stream / download / save-to-library
- Cloud: Google Drive AppData progress sync + Drive folder library scan (lazy download)
- Android release APKs signed with committed keystore (`android/keystore/boundless-release.jks` + `key.properties`); Gradle **9.5** / AGP **9.3.1**

### Intentionally deferred (do not start unless owner asks)

- Deep linking / `go_router`
- Highlights & annotations
- Reading statistics / goals / streaks
- Additional online sources beyond MangaDex
- iOS / macOS / Web ports
- OPDS for ebooks
- Full MOBI support

---

## Active roadmap (owner priority order)

Work these in order unless the owner reorders. Keep the app runnable after each slice.

### 1. Offline dictionary (tap-to-lookup) — **done**

Shipped 2026-11-12; nested lookups + glossaries 2026-11-13. **Bundled Fictionaries packs** (GFDL) auto-seed: Tolkien, ASOIAF, Cosmere, Wheel of Time (`assets/glossaries/*.json.gz`). Rebuild via `tool/convert_stardict_glossary.dart`. Custom JSON import still available. English dict: Settings → Dictionary / [`dictionary-v1`](https://github.com/jwarren9393/Boundless/releases/tag/dictionary-v1).

### 2. Batch import — **done**

Shipped 2026-11-13. Import files or an Antigravity-style `Author/Series/` folder with progress UI; EPUB Calibre series + path metadata; `Book.series` / `seriesIndex`; bookshelf groups Author → Series.

### 3. Metadata export & backup

Export library metadata (and ideally a restore path) — JSON/zip of book records, tags, progress, bookmarks — so the library can be backed up / moved without relying only on Drive sync.

### 4. Custom fonts & EPUB typography

User-selectable fonts (bundled and/or imported TTF/OTF); richer EPUB reading controls (margins, font family) beyond size/line-height.

### 5. Windows keyboard shortcuts

Desktop shortcuts for common reader actions (page/chapter turn, immersive toggle, library focus, etc.).

---

## Key commands

```bash
flutter pub get
flutter analyze
flutter test
flutter run -d windows
flutter run -d linux
flutter run -d android
flutter build windows --release
flutter build linux --release
flutter build apk --release
dart run build_runner build --delete-conflicting-outputs   # after Hive model changes
```

---

## Machine notes (this PC)

### Windows host — **Jay** (current; restored 2026-11-23)

Checkout: `C:\Users\Jay\Git and Cursor\Git Repos\Boundless` (`master`). Shared Flutter toolchain with Anima/Journey/tagline — see Anima `AGENTS.md` machine notes. Prefer **NTFS** only.

| Tool | Location / notes |
|------|------------------|
| Flutter | `C:\src\flutter` — stable **3.50.1** / Dart **3.14.0** |
| JDK 17 | Temurin `C:\Program Files\Eclipse Adoptium\jdk-17.0.21.10002-hotspot` |
| Android SDK | `%LOCALAPPDATA%\Android\Sdk` — platform **36**, build-tools **36.0.0** |
| Cursor | `dart.flutterSdkPath` = `C:/src/flutter` |
| `flutter doctor` | No issues found (Windows + Android) on 2026-11-23 |
| Portable install | `C:\Users\Jay\Git and Cursor\Installed Windows Cursor Apps\Boundless\` + restored **userdata/** (89 books) |
| Release zip used | GitHub `v1.1.3` `Boundless-Windows-x64.zip` |

Runtime must **not** depend on Jay-Storage (`D:`). Transfer pack was copy-only.

**Release signing / phone updates.** Committed `android/keystore/boundless-release.jks` + `key.properties` — install APK updates over existing release-signed builds without uninstall.

**Windows Drive OAuth:** release/sign-in needs `--dart-define=GOOGLE_OAUTH_CLIENT_ID=...` when building with Google Sign-In on desktop.

### Kubuntu (previous host — left 2026-11-23)

**Host:** `jay-kubuntu` — Kubuntu **26.04.1**. Checkout was `/home/jay/Git and Cursor/Git Repos/Boundless`. Handoff pack: Jay-Storage `Migrate-Windows-2026-11/` (included this app’s `userdata/`). Linux portable install was under `Installed Linux Cursor Apps/Boundless/`.

---

## Conventions

- Feature-first folders under `lib/features/<name>/` (`data` / `domain` / `providers` / `presentation`)
- Riverpod for state; Hive for persistence (`books_box`, `settings_box`)
- Match existing naming and widget style; keep changes focused
- Do not expand into deferred items without an explicit owner request
- When asked for both a fix and drive-by refactors, do the fix — leave unrelated cleanup alone

---

## Related documents

| File | Role |
|------|------|
| [`AGENTS.md`](AGENTS.md) | This file — agent protocol + active roadmap |
| [`PROJECT_REFERENCE.md`](PROJECT_REFERENCE.md) | Full technical encyclopedia |
| [`README.md`](README.md) | User-facing overview and feature catalog |
