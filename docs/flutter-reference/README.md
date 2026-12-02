# Boundless

A personal reading app for **Windows**, **Android**, and **Linux**. Import EPUB, PDF, TXT, and CBZ files into a local library, read with a distraction-free immersive reader, and browse manga online through MangaDex — all in one app.

**Version:** 1.1.3  
**Platforms:** Windows 10+, Android 8+, Linux (GTK)  
**Repository:** https://github.com/jwarren9393/Boundless

---

## Downloads

Pre-built release binaries are attached to each [GitHub Release](https://github.com/jwarren9393/Boundless/releases):

| Platform | File | Install |
|----------|------|---------|
| **Windows** | `Boundless-Windows-x64.zip` | Unzip to a permanent folder and run `boundless.exe` — data stays in `userdata/` next to the exe (portable) |
| **Linux** | build `flutter build linux --release` | Copy `build/linux/x64/release/bundle/` to a permanent folder (e.g. `~/Git and Cursor/Installed Linux Cursor Apps/Boundless/`) and run `boundless` — data stays in `userdata/` next to the binary |
| **Android** | `Boundless-android.apk` | Install the APK (enable "Install unknown apps" if prompted). Signed with the committed release keystore (same on every build machine). Data: ``Android/data/com.boundless/files/userdata`` |

To build from source, see [Quick start](#quick-start) below.

---

## What Boundless is

Boundless is a hobby Flutter app built for personal use — not distributed through app stores. It combines:

- A **local book library** with import, covers, collections, search, and reading progress
- A **full-featured reader** for novels (EPUB/TXT), PDFs, and comic archives (CBZ)
- **Online manga** via the public MangaDex API (search, stream, save to library)
- **Google Drive cloud sync** for reading progress and optional library folder sync across devices
- **Immersive reading mode** that hides all chrome for a true full-screen experience

Everything is stored locally in one portable `userdata/` folder (Windows/Linux: beside the executable; Android: app external files). No account is required except for optional Google Drive sync. Settings → **Data folder** shows the exact path.

---

## Features

### Library

| Feature | Details |
|---------|---------|
| **Import books** | Import **files** (multi-select) or a whole **folder** (Android uses SAF so “Use this folder” works). Supported: **EPUB**, **PDF**, **TXT**, **CBZ**. Tuned for `Author / Series / Title - Author.ext` libraries; reads Calibre series from EPUBs. |
| **Cover thumbnails** | EPUB and CBZ covers are extracted automatically on import and shown in the library grid. |
| **Series** | Series name + order stored on each book; Bookshelf groups **Author → Series** and sorts each shelf by series number; covers/list/grid show `#N` / `Book N` when known. |
| **View modes** | Grid, compact grid, list, and author→series bookshelf (the series-order view). Choice persists across sessions. Collection chips at the top scroll with mouse drag/wheel. |
| **Search** | Filter library by title, author, or series from the app bar search field. |
| **Sort** | Recently opened, title (A–Z), author (A–Z), or reading progress. |
| **Collections (tags)** | Assign custom tags to any book. Filter the library with collection chips. Manage tags via long-press menu. |
| **Currently reading** | Top shelf of in-progress books (sorted by last opened). Tap × (or long-press → Mark as unread) to clear progress/history. |
| **Reading progress** | Per-book progress bar and percentage on each tile. Based on chapter position. |
| **Delete books** | Remove from library and delete stored files from the app bar overflow menu. |
| **Online manga in library** | Saved MangaDex titles appear alongside imported books with cover art and last-read chapter. |

### Reader — books & PDFs

| Feature | Details |
|---------|---------|
| **EPUB rendering** | Entities decoded; CSS stripped (no `@page` leaks); real paragraph/TOC line breaks; images inlined; spine order; chapter list uses the book’s titles. In-book TOC links jump to chapters. |
| **TXT rendering** | Plain text with typography controls. |
| **PDF rendering** | One PDF page per chapter index via native PDF view. |
| **Fullscreen reader** | Opening a book leaves the Library/Settings shell entirely. Center tap shows a light overlay; ☰ opens fonts, theme, chapters, search, dictionary, and back to library. |
| **Page-turn reading** | TXT and EPUB use true page turns (one viewport of text per page). Swipe, edge tap, keys, or mouse wheel turn pages — not continuous scroll. |
| **Typography** | Font size (12–32 pt) and line height (1.2–2.4) adjustable in the reader control bar. |
| **Reading themes** | Light, dark, and sepia palettes — cycle from the control bar. |
| **Page / chapter navigation** | Footer shows page within chapter; prev/next turn pages (and chapters at the ends). Chapter picker sheet lists all chapters. |
| **Bookmarks** | Bookmark the current chapter from the control bar. Bookmarked chapters appear at the top of the chapter sheet. |
| **In-book search** | Search across all chapters. Results show snippets; tap to jump to the matching page. |
| **Progress persistence** | Last-read chapter and overall progress saved to Hive automatically. |

### Reader — comics (CBZ & online manga)

| Feature | Details |
|---------|---------|
| **CBZ import** | ZIP-based comic archives extracted to local page images on first open. |
| **Horizontal page view** | Snapping `PageView` — one page per screen. |
| **Pinch-zoom & pan** | `InteractiveViewer` on each page. |
| **Double-tap zoom** | Double-tap toggles 2.5× zoom or resets to fit. |
| **Edge tap navigation** | Tap the left 20% for previous page, right 20% for next page. |
| **Manga mode (RTL)** | Toggle right-to-left page order for manga. Persisted in reader settings. |
| **Immersive by default** | Comics open with all UI hidden. Only the page art is visible. |
| **Center tap chrome** | Tap the center 60% of the screen to show/hide controls and shell navigation. |

### Online manga (MangaDex)

| Feature | Details |
|---------|---------|
| **Built-in MangaDex source** | Connects to `api.mangadex.org` — no account or API key required. Only built-in source in v1.0.0. |
| **Custom source repos** | Architecture supports optional Boundless JSON repository URLs (StaticWeb/OPDS comic sources). Mihon/Tachiyomi extension repos are not supported. |
| **Search** | Search by manga title from the Online Manga screen (cloud icon in Library app bar). |
| **Chapter lists** | Full chapter list with titles on the detail screen. |
| **Stream reading** | Pages stream into a local cache and display in the comic reader. |
| **Chapter download** | Download a chapter for permanent offline reading. |
| **Save to library** | Bookmark icon on the detail screen saves a manga to your library without downloading. |
| **Saved manga section** | Quick access to saved titles on the Online Manga browse screen. |
| **Manga chapter progress** | Remembers which manga chapter you were reading (separate from page index within a chapter). |
| **Cover art** | MangaDex cover thumbnails in search results and library. |

### Immersive reading chrome

| Feature | Details |
|---------|---------|
| **Center tap toggle** | Hides reader control bar, footer navigation, app bar, and bottom tab bar simultaneously. |
| **Android immersive UI** | System status and navigation bars hidden while immersive. |
| **Auto-reset** | Chrome reappears when switching books or tabs. |
| **Comic default** | Comic/manga sessions start in immersive (chrome hidden) mode. |

### Settings

| Feature | Details |
|---------|---------|
| **App theme** | System, light, or dark Material theme for the shell UI. |
| **Default typography** | Set default font size and line height for new reading sessions. |
| **Library view mode** | Default grid layout preference. |
| **Storage stats** | Shows book count and disk usage. |
| **Clear library** | Delete all books, covers, and comic page caches. |
| **Streaming cache** | Auto-clean temporary online manga page cache; manual "Clear streaming cache now" action. |
| **Google Drive sync** | Sign in with Google to sync reading progress via Drive AppData and optionally register books from a Drive library folder. Background upload on reading changes. |
| **Drive library folder** | Configurable root folder name (default `Books`). Scan registers books with lazy download on open. |

### Cloud sync

| Feature | Details |
|---------|---------|
| **Progress sync (AppData)** | Upload/download `sync_data.json` to Google Drive AppData. Syncs per-book progress, last-read chapter, bookmarks, chapter scroll offsets, last opened time, and reader typography preferences. |
| **Library sync (Drive folder)** | Scan a `Books` folder on Google Drive (with `Books`/`Comics`/`Other` subfolders). Books appear in your library with stable ids; files download when you open them. |
| **Drive folder name** | Change the root folder name in Settings → Cloud Sync. |
| **Conflict resolution** | Newer `lastOpenedAt` wins per book. |
| **Manual sync** | Sync now (progress) or Sync library from Drive (folder scan) in Settings → Cloud Sync. |
| **Background upload** | Debounced auto-upload after reading changes when signed in. |
| **Windows sign-in** | Requires a Google OAuth client ID at build time: `--dart-define=GOOGLE_OAUTH_CLIENT_ID=your-client-id` |

### Data & privacy

| Topic | Details |
|-------|---------|
| **Local-first** | Books, settings, and progress live on your device in Hive (`books_box`, `settings_box`). |
| **No telemetry** | Boundless does not phone home or collect analytics. |
| **Google sign-in** | Only used if you enable Cloud Sync. Data goes to your own Google Drive AppData folder. |
| **MangaDex** | Search and page requests go to MangaDex public API/CDN when you use online manga. |

---

## Quick start

### Prerequisites

- [Flutter SDK](https://docs.flutter.dev/get-started/install) (stable, 3.44+)
- **Windows:** Visual Studio with "Desktop development with C++" workload
- **Android:** Android SDK and a device or emulator

### Run from source

```bash
git clone https://github.com/jwarren9393/Boundless.git
cd Boundless
flutter pub get
flutter run -d windows    # Windows desktop
flutter run -d android    # Android device/emulator
```

### Build release binaries

```bash
# Windows
flutter build windows --release
# Output: build/windows/x64/runner/Release/

# Android APK (signed with android/keystore/boundless-release.jks)
flutter build apk --release
# Output: build/app/outputs/flutter-apk/app-release.apk
```

### Tests

```bash
flutter analyze
flutter test
```

---

## App structure

Three bottom tabs:

| Tab | Purpose |
|-----|---------|
| **Library** | Import, browse, search, and open books. Cloud icon opens Online Manga (MangaDex). |
| **Reader** | Active book reading view. Opens automatically when you select a book. |
| **Settings** | Theme, defaults, storage (incl. Data folder path), cloud sync. |

Online manga flow: **Library → cloud icon → search → detail → Read**. Saved manga open from the library like any other book.

---

## Supported formats

| Format | Extension | Notes |
|--------|-----------|-------|
| EPUB | `.epub` | Full chapter HTML rendering, cover extraction |
| PDF | `.pdf` | Page-by-page via pdfx |
| Plain text | `.txt` | Single or multi-chapter by file structure |
| Comic ZIP | `.cbz` | Horizontal page reader with zoom |
| Online manga | MangaDex | Streamed via API; optional chapter download |

MOBI is listed in constants but not fully supported for reading.

---

## Technical overview

- **Framework:** Flutter 3.47 / Dart 3.13 (SDK constraint `^3.12.2`)
- **State management:** Riverpod (`NotifierProvider`, `FutureProvider`)
- **Persistence:** Hive (`books_box`, `settings_box`) under portable `userdata/hive/`
- **Architecture:** Feature-first (`library`, `reader`, `settings`, `shell`, `sources`)
- **Platforms:** Windows + Android only (no iOS/macOS/web targets)
- **Portability:** Windows install is self-contained (exe + DLLs + `userdata/`). Copy the whole folder to move the app.

### Living documents (same pattern as Anima / Journey)

| Document | Audience | Purpose |
|----------|----------|---------|
| [`AGENTS.md`](AGENTS.md) | Coding agents | Status, **active roadmap**, machine notes |
| [`PROJECT_REFERENCE.md`](PROJECT_REFERENCE.md) | Agents + external AI | Full technical encyclopedia |
| [`README.md`](README.md) | You / GitHub visitors | This file — features and how to run |

### Offline dictionary

Install once from **Settings → Dictionary** (~46 MB download, ~140 MB on disk). After that, lookups work with **no network**.

- In the reader: select a word → **Look up**, or tap the dictionary (translate) icon and type a word  
- Definition sheet is a fixed-height scrollable panel (close ✕ or tap outside); nested word taps keep a back stack 
- Data: English Wiktionary via OpenLeaf / kaikki.org (CC BY-SA 4.0)

### Series glossaries (invented languages / worldbuilding)

Mass English dictionaries miss names like *Ainur*, *Kwisatz*, or *Aes Sedai*. Glossaries are checked **before** the English dictionary:

- **Bundled packs** (auto-seed on first launch; Settings → Dictionary marks them *bundled*):
  - Tolkien (~7,100) · A Song of Ice and Fire (~8,200) · Cosmere (~4,400) · Wheel of Time (~7,300)
- **Import more:** Settings → Dictionary → Import series glossary
- Sample format: [`assets/glossaries/silmarillion.sample.json`](assets/glossaries/silmarillion.sample.json)
- Format: `{ "id", "name", "terms": { "Word": "definition" | { "definition", "partOfSpeech" } } }`
- Attribution: Fictionaries StarDict packs (GFDL 1.3) / fan wiki sources — not affiliated with those wikis or the authors

### Coming next (see `AGENTS.md` for detail)

1. **Metadata export & backup**  
2. **Custom fonts & richer EPUB typography**  
3. **Windows keyboard shortcuts**

---

## What Boundless does not do

- **Mihon/Tachiyomi extension repos** — Android Kotlin plugins cannot run in Flutter
- **iOS / macOS / Linux / Web** — not configured as build targets
- **App store distribution** — private hobby project
- **Western comic streaming sites** — no public API equivalent to MangaDex; use CBZ import for local comics
- **MangaDex account features** — no login, follows, or comments (read-only public API)

---

## License

Private project — all rights reserved unless otherwise noted.
