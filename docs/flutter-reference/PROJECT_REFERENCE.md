# Boundless — Complete Project Reference

> **Purpose:** Full technical encyclopedia for Cursor agents, collaborators, and external AI (Gemini / ChatGPT / Claude) — architecture, providers, screens, data, and constraints.
>
> **Day-to-day status and active roadmap:** [`AGENTS.md`](AGENTS.md)  
> **User-facing feature catalog:** [`README.md`](README.md)
>
> **Living documents:** `AGENTS.md` + this file + `README.md` stay current together after meaningful work.
>
> **Last updated:** 2026-11-18 · **Version:** `1.1.3+5` · **Tests:** 204 (+ Linux host; 1 pdfx Linux widget skip/fail)

---

## Project overview

| Field | Value |
|-------|-------|
| **Name** | Boundless |
| **Package name** | `boundless` |
| **Description** | A personal book reading app for Windows, Android, and Linux |
| **Version** | `1.1.3+5` |
| **Dart SDK** | `^3.12.2` |
| **Flutter** | 3.50.x on Kubuntu (also verified 3.47.9 on Windows) |
| **Org / bundle ID** | `com.boundless` |
| **Platforms** | Windows, Android, Linux |
| **Distribution** | Private GitHub repo — not intended for app stores |
| **Repository** | https://github.com/jwarren9393/Boundless |
| **Development phase** | Post–v1.0.0 — active polish track in [`AGENTS.md`](AGENTS.md) |

Boundless is a hobby Flutter app built for a clean, focused reading experience. Feature-first folder layout; Riverpod + Hive. **Active priorities** live in `AGENTS.md` (not a separate roadmap file).

---

## Current features and status

### Implemented

| Area | Status | Notes |
|------|--------|-------|
| Flutter project scaffold | Done | Windows + Android + Linux targets |
| App shell & navigation | Done | Bottom `NavigationBar` with 3 tabs |
| Library screen | Done | Search, sort, collection filter, delete; empty/no-results states; switchable grid/compact/list/bookshelf layouts |
| Library UI widgets | Done | `BookCard`, `BookListTile`, `BookCoverTile`, `LibraryBookViews`, `LibraryViewMenu`, `LibraryCollectionFilterBar`, `BookTagsSheet`, `LibraryImportButton`, `LibrarySearchToggle`, `LibrarySearchField`, `LibrarySortMenu` |
| Library view modes | Done | Grid, compact grid, list, and Author→Series bookshelf; persisted in `AppSettings.libraryViewMode`; toggled from app bar |
| Library search & sort | Done | Filter by title/author/series; collection tags; sort recently opened/title/author/progress via `filteredLibraryProvider` |
| Batch import | Done | Multi-file + folder pick; progress dialog; EPUB/path/`Title - Author` metadata; duplicate skip; `series`/`seriesIndex` on `Book` |
| Collections & tags | Done | `Book.tags` persisted in Hive; `selectedCollectionProvider` + chip bar; `BookTagsSheet` to add/remove tags per book |
| In-book search | Done | `readerSearchQueryProvider` + `readerSearchResultsProvider`; `ReaderSearchSheet` with chapter snippets and jump-to-match |
| Bookmarks | Done | `Book.bookmarks` (chapter indices) in Hive; toggle in `ReaderControlBar`; bookmarks section in `ChapterSelectionSheet`; search match highlighting |
| Reader screen | Done | Loading/error/empty; paginated TXT/EPUB; typography; immersive chrome |
| Reader UI widgets | Done | `ReaderControlBar`, `PaginatedReaderView` (TXT/EPUB), `ScrollableReaderView` (PDF), `ComicReaderView`, `ChapterSelectionSheet`, `ReaderSearchSheet`, `ReaderNavigationBar` |
| Paginated reading | Done | TXT/EPUB via `PagePagination` + `PaginatedReaderView`; EPUB plain text from `HtmlContentUtils` (entities/CSS/block breaks); in-book TOC links jump chapters |
| Book cover thumbnails | Done | EPUB covers extracted on import via `BookCoverService`; saved under `covers/`; backfilled on library open; shown in `BookCard` |
| Immersive reading chrome | Done | `readerChromeVisibleProvider`; center tap hides reader controls **and** shell app bar + bottom nav (`MainShell` animated collapse); Android immersive system UI; resets on book/tab change |
| Reader chapter navigation | Done | Footer prev/next chapter buttons; chapter sheet; search jumps to chapter |
| Reader settings | Done | `readerSettingsProvider` — typography + theme persisted in `settings_box`; session `currentChapterIndex` |
| Reader themes | Done | Light, dark, sepia palettes via `ReaderThemePalette`; cycle control in `ReaderControlBar` |
| Reading progress | Done | `lastReadChapterIndex`, chapter-based `progress`, per-chapter `chapterScrollOffsets`, `lastOpenedAt` on `Book`; persisted to Hive via `LibraryNotifier` |
| Reader state | Done | `selectedBookProvider` tracks active book; `shellTabIndexProvider` for tab switching |
| Book open flow | Done | `BookCard` tap → `openReader()` fullscreen route (Library/Settings shell only) |
| Book parsing | Done | `BookParserService` parses `.txt`, `.epub`, `.pdf`, and `.cbz` into unified `BookContent` model |
| Comic book reading | Done | CBZ archives via `ComicArchiveService`; horizontal `PageView` with snap; `InteractiveViewer` pinch-zoom/pan; double-tap zoom; 20% edge tap zones; manga RTL mode toggle; page index synced to `readerSettingsProvider` |
| PDF rendering | Done | `pdfx` `PdfView` in `ScrollableReaderView`; one PDF page per chapter index |
| Reader content provider | Done | `bookContentProvider` async-loads parsed content for `selectedBookProvider` |
| HTML chapter rendering | Done | EPUB parse: spine order, entity decode, image data-URIs, title merge; display via paginated plain text (+ tappable TOC links); PDF via `pdfx`; comics via images |
| Series order UI | Done | `#N` badge + `Book N` on cover/grid/list; bookshelf sorts by `seriesIndex`; collection chips mouse-scroll |
| Settings screen | Done | Theme mode, default typography, storage stats, clear-all library data, **Cloud Sync** card (Drive folder name, sync library, sync now) |
| Google Drive cloud sync | Done | **Tier 2:** `GoogleDriveAuthService` (desktop OAuth loopback + Android `google_sign_in`); `DriveLibraryService` scans user's Drive `Books` folder; stable `drive:{fileId}` book IDs; lazy download on open; metadata + progress via AppData `sync_data.json`; Settings sign-in/sync UI |
| Cloud sync tests | Done | `sync_data_codec_test` (JSON, conflict resolution, merge); `cloud_sync_provider_test` (upload, download merge, background upload) |
| App settings | Done | `appSettingsProvider` — theme, default typography, and library view mode persisted in `settings_box`; syncs defaults to reader |
| Theme system | Done | Light/dark themes; `BoundlessApp` watches `appSettingsProvider` for `themeMode` |
| `Book` model | Done | Used by storage service and library provider |
| Book storage service | Done | File picking, copy to `books/`, filename metadata parsing |
| Library provider | Done | `LibraryNotifier` loads/saves/deletes via Hive; imports persist across restarts |
| Hive persistence | Done | `books_box` (library) + `settings_box` (app + reader settings); initialized in `main()` |
| Riverpod setup | Done | `ProviderScope` in `main.dart`; `bookStorageServiceProvider`, `libraryProvider` |
| Phase 1 dependencies | Done | `flutter_riverpod`, `file_picker`, `path_provider` in use |
| Widget test | Done | `BoundlessApp` with `ProviderScope`; library empty state visible |
| Library screen widget tests | Done | Empty vs populated states; provider reactivity |
| Reader screen widget tests | Done | Loading/error/empty; scroll chapter render; font size; chapter nav + sheet; PDF view; chrome toggle |
| Reader chrome tests | Done | Center tap toggles reader overlay; shell app bar + bottom nav collapse in `MainShell` |
| Reader search/bookmark tests | Done | `searchBookContent`, provider integration, bookmark Hive persistence, search sheet + bookmark UI |
| Reader parser unit tests | Done | TXT/EPUB/PDF/CBZ parsing, unsupported formats, `bookContentProvider` |
| Comic archive tests | Done | `comic_archive_service_test` — natural sort, extract, delete; CBZ parser integration |
| Comic reader tests | Done | `comic_reader_view_test` — PageView render, tap navigation, manga mode, provider page sync, double-tap gesture |
| Online manga (MangaDex) | Done | Built-in **MangaDex** (`MangaDexComicSource` via public API — search/read/download); save to library; optional custom JSON repos for advanced users; **Mihon/Tachiyomi extension repos not supported** |
| Online source tests | Done | `mangadex_comic_source_test`, `source_repository_service_test`, `static_web_comic_source_test`, `comic_download_service_test` |
| Offline dictionary | Done | OpenLeaf/Wiktionary → Boundless JSON SQLite; Settings install; reader select → Look up; nested taps inside definitions; typed lookup |
| Series glossaries | Done | Bundled Fictionaries packs (Tolkien, ASOIAF, Cosmere, WoT `*.json.gz`, auto-seed); custom JSON import; lookup before English dict |
| Reader progress tests | Done | Progress calculation, Hive persistence, chapter restore, `BookCard` progress bar |
| Reader settings persistence tests | Done | Hive load/save, provider persistence, `ReaderChapterView` typography/theme UI |
| Library unit/provider tests | Done | Storage import + `LibraryNotifier` state tests |
| Library search/sort tests | Done | Filter/sort logic, provider integration, UI search/sort/delete |
| Library tags tests | Done | Tag normalization, collection filtering, Hive persistence, chip bar + tag editor UI |
| App settings tests | Done | Hive persistence, provider updates, theme switching, storage/clear UI |
| GitHub repository | Done | Private repo, initial commit pushed |

### Not yet implemented (see AGENTS.md for priority)

**Active track (owner-approved):**

1. Offline English dictionary — **done** (install once; select word → Look up)
2. Batch import — **done**
3. Metadata export & backup
4. Custom fonts & richer EPUB typography
5. Windows keyboard shortcuts

**Deferred unless asked:** deep linking / `go_router`, highlights/annotations, reading stats, more online sources, iOS/macOS/Linux/Web, OPDS ebooks, full MOBI.

---

## Architecture and state management

### Pattern

**Feature-first layout with `data/` layers on library and reader.** Library handles storage/import; reader handles parsing and content models. Shell and settings remain presentation-only.

### Layers

```
lib/
├── main.dart              # Entry point — bindings, ProviderScope, runs BoundlessApp
├── app/                   # App-wide configuration (root widget, theme)
├── core/                  # Cross-cutting constants, cloud sync services, utilities
│   ├── constants/         # AppConstants, GoogleOAuthConfig, GoogleDriveScopes
│   ├── services/          # CloudSyncService, DriveLibraryService, GoogleDriveAuthService, SyncDataCodec
│   ├── providers/         # cloudSyncProvider, googleDriveAuthServiceProvider, driveLibraryServiceProvider
│   └── widgets/           # CloudSyncAutoUploadListener
├── features/              # Feature modules (library, reader, settings, shell)
│   ├── library/
│   │   ├── data/          # BookStorageService, BookImportMetadataResolver, LibraryDatabaseService, BookHiveModel
│   │   ├── domain/        # LibrarySortMode, AuthorBookshelf/SeriesBookshelf helpers
│   │   ├── providers/     # libraryProvider, batch import, search/sort, filteredLibraryProvider
│   │   └── presentation/  # LibraryScreen, BookCard, import menu/progress, search/sort widgets
│   └── reader/
│       ├── data/          # BookParserService, ComicArchiveService
│       ├── domain/        # BookContent, search helpers
│       │   └── models/    # BookContent, ReaderSearchMatch, ReaderSettings
│       ├── providers/     # selectedBookProvider, bookContentProvider, readerSettingsProvider, readerChromeVisibleProvider, readerSearchProvider
│       └── presentation/  # ReaderScreen, PaginatedReaderView, ScrollableReaderView (PDF), ComicReaderView, …
│   ├── dictionary/
│   │   ├── data/          # DictionaryInstallService, DictionaryDatabaseService, GlossaryStore, BundledGlossaryInstaller
│   │   ├── domain/        # DictionaryEntry, GlossaryPack, DictionaryWordNormalizer
│   │   ├── providers/     # dictionaryProvider, glossaryPacksProvider, bundledGlossaryInstallerProvider
│   │   └── presentation/  # DictionaryDefinitionSheet, DictionarySettingsCard
│   ├── settings/
│   │   ├── data/          # AppSettingsDatabaseService
│   │   ├── domain/        # AppSettings
│   │   ├── providers/     # appSettingsProvider
│   │   └── presentation/  # SettingsScreen
│   ├── shell/
│   │   ├── providers/     # shellTabIndexProvider
│   │   └── presentation/  # MainShell
│   └── sources/
│       ├── domain/        # ComicSource, SourceDefinition
│       ├── data/          # SourceRepositoryService, StaticWebComicSource, OpdsComicSource, SourceSettingsStore
│       ├── services/      # ComicDownloadService, StreamingCacheService
│       ├── providers/     # sourceDefinitionsProvider, online search/content providers
│       └── presentation/  # OnlineSourcesScreen, OnlineComicDetailScreen
└── shared/                # Shared models and reusable widgets
```

### State management

**Riverpod** (`flutter_riverpod` 3.4.1) manages library and reader state; shell tab index uses `shellTabIndexProvider`.

| Provider | Type | File | Purpose |
|----------|------|------|---------|
| `bookStorageServiceProvider` | `Provider<BookStorageService>` | `lib/features/library/providers/library_provider.dart` | File pick, copy to `books/`, delete stored files |
| `bookCoverServiceProvider` | `Provider<BookCoverService>` | same | Extract EPUB cover art to `covers/` on import/backfill |
| `libraryDatabaseServiceProvider` | `Provider<LibraryDatabaseService>` | same | Hive read/write/delete for `Book` records |
| `libraryProvider` | `NotifierProvider<LibraryNotifier, List<Book>>` | `lib/features/library/providers/library_provider.dart` | Library list backed by Hive |
| `librarySearchQueryProvider` | `NotifierProvider<LibrarySearchQueryNotifier, String>` | same | Active search text for title/author filtering |
| `librarySearchActiveProvider` | `NotifierProvider<LibrarySearchActiveNotifier, bool>` | same | Whether app bar search field is visible |
| `librarySortModeProvider` | `NotifierProvider<LibrarySortModeNotifier, LibrarySortMode>` | same | Sort order: recently opened, title, author, progress |
| `selectedCollectionProvider` | `NotifierProvider<SelectedCollectionNotifier, String?>` | same | Active collection tag filter (`null` = all books) |
| `libraryTagsProvider` | `Provider<List<String>>` | same | Unique sorted tags across all books in the library |
| `filteredLibraryProvider` | `Provider<List<Book>>` | same | Filtered (search + collection) + sorted view of `libraryProvider` |
| `appSettingsDatabaseServiceProvider` | `Provider<AppSettingsDatabaseService>` | `lib/features/settings/providers/app_settings_provider.dart` | Hive read/write for app settings in `settings_box` |
| `appSettingsProvider` | `NotifierProvider<AppSettingsNotifier, AppSettings>` | same | App theme mode + default typography; persists to Hive |
| `libraryStorageStatsProvider` | `FutureProvider<LibraryStorageStats>` | `lib/features/settings/providers/library_storage_stats_provider.dart` | Book count + on-disk storage usage for Settings screen |
| `selectedBookProvider` | `NotifierProvider<SelectedBookNotifier, Book?>` | `lib/features/reader/providers/reader_provider.dart` | Active book in Reader tab (`null` = empty state) |
| `bookParserServiceProvider` | `Provider<BookParserService>` | same | Parses `.txt` / `.epub` / `.pdf` files into `BookContent` |
| `bookContentProvider` | `FutureProvider<BookContent?>` | same | Async parsed content; rebuilds only on selected book id/file path change |
| `readerSettingsDatabaseServiceProvider` | `Provider<ReaderSettingsDatabaseService>` | `lib/features/reader/providers/reader_settings_provider.dart` | Hive read/write for reader typography + theme in `settings_box` |
| `readerSettingsProvider` | `NotifierProvider<ReaderSettingsNotifier, ReaderSettings>` | same | Reader UI state: persisted `fontSize`, `lineHeight`, `readerTheme`; session `currentChapterIndex`; chapter navigation + bookmark helpers |
| `readerSearchQueryProvider` | `NotifierProvider<ReaderSearchQueryNotifier, String>` | `lib/features/reader/providers/reader_search_provider.dart` | In-book search text; clears on book change |
| `readerSearchResultsProvider` | `Provider<List<ReaderSearchMatch>>` | same | Matches across active `bookContentProvider` for current query |
| `readerActiveSearchMatchProvider` | `NotifierProvider<ReaderActiveSearchMatchNotifier, ReaderSearchMatch?>` | same | Selected search match for navigation/highlighting |
| `readerChromeVisibleProvider` | `NotifierProvider<ReaderChromeNotifier, bool>` | `lib/features/reader/providers/reader_chrome_provider.dart` | Immersive reading mode — hides reader controls and shell navigation; resets on book/tab change |
| `shellTabIndexProvider` | `NotifierProvider<ShellTabNotifier, int>` | `lib/features/shell/providers/shell_provider.dart` | Bottom nav tab index (0 Library, 1 Settings) |
| `cloudSyncServiceProvider` | `Provider<CloudSyncService>` | `lib/core/providers/google_drive_provider.dart` | Drive AppData upload/download via `GoogleDriveAuthService` |
| `googleDriveAuthServiceProvider` | `Provider<GoogleDriveAuthService>` | same | Desktop OAuth loopback + Android Google Sign-In; credentials in `settings_box` |
| `driveLibraryServiceProvider` | `Provider<DriveLibraryService>` | same | Scan/download books from user's Google Drive library folder |
| `cloudSyncProvider` | `NotifierProvider<CloudSyncNotifier, CloudSyncState>` | `lib/core/providers/cloud_sync_provider.dart` | Sign-in status, last synced time, manual sync, Drive library scan, debounced background upload |
| `sourceRepositoryServiceProvider` | `Provider<SourceRepositoryService>` | `lib/features/sources/providers/sources_provider.dart` | Mihon-style repo JSON; enabled sources in `settings_box` |
| `sourceDefinitionsProvider` | `AsyncNotifierProvider<SourceDefinitionsNotifier, List<SourceDefinition>>` | same | Refreshed source catalog from repository URLs |
| `enabledComicSourcesProvider` | `Provider<List<ComicSource>>` | same | Enabled `ComicSource` instances |
| `onlineSearchQueryProvider` | `NotifierProvider<OnlineSearchQueryNotifier, String>` | same | Online browse search text |
| `onlineSearchResultsProvider` | `FutureProvider<List<Book>>` | same | Aggregated search across enabled sources |
| `onlineBookContentProvider` | `FutureProvider.family<BookContent?, OnlineReadingRequest>` | same | Stream/download chapter pages for `ComicReaderView` |
| `comicDownloadServiceProvider` | `Provider<ComicDownloadService>` | same | Streaming cache + permanent chapter downloads |

**`LibraryNotifier`** (`Notifier<List<Book>>`):
- `build()` → `libraryDatabaseService.loadBooks()` (restores library from Hive on startup)
- `pickAndImportBook()` → opens file picker, imports if a file is selected
- `importBookFromFile(File)` → copies via `BookStorageService`, extracts EPUB cover via `BookCoverService`, saves to Hive, appends to state
- `backfillMissingCovers()` → extracts covers for existing books missing `coverPath`; called on library open
- `registerOnlineComic({book, totalChapters})` → adds/updates an online comic in Hive (download or manual save)
- `saveOnlineComic({book, totalChapters})` → saves an online comic to the library without downloading
- `unsaveOnlineComic(bookId)` → removes a saved online comic from the library
- `savedOnlineComicsProvider` / `isOnlineComicSavedProvider` → saved online comic list and lookup
- `removeBook(String id)` → deletes from Hive, removes stored book file + cover image, updates state
- `clearAllLibraryData()` → wipes Hive library records, deletes all stored book files + covers, clears state
- `updateReadingProgress({bookId, chapterIndex, totalChapters, pageIndex?, totalPages?})` → calculates progress; saves `lastReadChapterIndex`, `progress`, `lastOpenedAt` to Hive
- `updateChapterScrollOffset({bookId, chapterIndex, scrollOffset})` → persists per-chapter scroll position in `Book.chapterScrollOffsets`
- `updateBookTags({bookId, tags})` → normalizes tags via `Book.normalizeTags`, saves to Hive, updates library state; returns updated `Book`
- `toggleBookmark({bookId, chapterIndex})` / `addBookmark` / `removeBookmark` / `updateBookmarks` → persists chapter bookmark indices on `Book.bookmarks`
- `syncLibraryFromDrive({rootFolderName})` → scans Google Drive folder (default `Books` with `Books`/`Comics`/`Other` subfolders); registers books with stable `drive:{fileId}` ids
- `ensureDriveBookLocal(bookId)` → lazy-downloads Drive book file to app storage before reading
- `applySyncedBooks(books)` → merges cloud-synced progress/metadata into library state (adds remote-only books)

**`AppPaths` / portable storage** (`lib/core/storage/app_paths.dart`):
- **Windows:** `<dirname(resolvedExecutable)>/userdata/`
- **Android:** `<getExternalStorageDirectory()>/userdata/` when available (USB-visible under `Android/data/com.boundless/files/userdata`), else app documents `userdata/`
- Layout: `hive/`, `books/`, `covers/`, `comic_pages/`, `streaming_cache/`, `dictionary/`, `glossaries/`, `temp/`
- `PortableDataMigrator` — one-time copy of legacy Documents Hive/covers/dict + AppSupport glossaries into `userdata/` (does **not** move the user’s Documents `Books` tree)
- Settings → **Data folder** shows/copies the portable root path

**`LibraryDatabaseService`** (`lib/features/library/data/library_database_service.dart`):
- `init()` — called from `main()` after `AppPaths.init`; `Hive.init(userdata/hive)`, registers `BookHiveModelAdapter`, opens `books_box`
- `loadBooks()` — reads all `BookHiveModel` entries from Hive
- `saveBook(Book)` — puts record keyed by `Book.id`
- `deleteBook(String id)` — removes record from Hive

**`BookHiveModel`** (`lib/features/library/data/models/book_hive_model.dart`, `@HiveType(typeId: 0)`):
- Hive-serializable mirror of `Book`; fields include `@HiveField(7) lastReadChapterIndex`, `@HiveField(8) tags`, `@HiveField(9) bookmarks`, `@HiveField(10) chapterScrollOffsets`, `@HiveField(11) coverUrl`
- Generated adapter in `book_hive_model.g.dart` via `hive_generator`

**`BookStorageService`** (`lib/features/library/data/book_storage_service.dart`):
- `pickBookFile()` — `FilePicker.pickFiles` filtered to `AppConstants.supportedBookExtensions`
- `importBook(File)` — copies into `userdata/books/`, returns `Book`
- `deleteStoredBook(File)` — removes book file from app storage
- `parseMetadataFromFileName(path)` — `Author - Title.ext` → author + title; otherwise normalized base name
- Duplicate file names get `(1)`, `(2)`, … suffix before extension

**`BookCoverService`** (`lib/features/library/data/book_cover_service.dart`):
- `extractAndSaveCover(book, bookFile)` — reads EPUB cover via `epubx`, saves PNG under `userdata/covers/{bookId}.png`
- `deleteCover(coverPath)` / `clearAllCovers()` — cover cleanup on book removal or library clear

**`BookParserService`** (`lib/features/reader/data/book_parser_service.dart`):
- `parseBook(Book)` / `parseFile(path, …)` — routes by extension to TXT, EPUB, or PDF parser
- **TXT** — reads UTF-8 text, splits on `Chapter N` headings (case-insensitive) or returns a single chapter
- **EPUB** — `epubx` `EpubReader.readBook`; prefers **spine** reading order (not NCX-only); decodes entities; inlines images as data URIs via `HtmlContentUtils`; merges title-only stub XHTML into the following body chapter; NCX titles used as labels when present
- **PDF** — reads Info-dictionary metadata (title, author) and page count from file bytes; builds one `ChapterContent` per page (`Page N` titles)
- Throws `BookParserException` for missing files, empty content, or unsupported extensions (`.mobi`, etc.)

**`BookContent` / `ChapterContent`** (`lib/features/reader/domain/models/book_content.dart`):
- `BookContent` — `bookId`, `title`, `author?`, `format` (`txt` | `epub` | `pdf`), `sourcePath?`, `chapters`; `isPdf` getter
- `ChapterContent` — `index`, `title`, `textContent`, optional `htmlContent` (EPUB)

**`ReaderSettingsDatabaseService`** (`lib/features/reader/data/reader_settings_database_service.dart`):
- `init()` — called from `main()`; registers reader + app settings adapters, opens shared untyped `settings_box`
- `loadSettings()` / `saveSettings()` — reads/writes `ReaderSettings` keyed as `reader_settings`
- `ReaderSettingsDatabaseService.inMemory()` — test helper without Hive

**`AppSettingsDatabaseService`** (`lib/features/settings/data/app_settings_database_service.dart`):
- `registerAdapters()` — registers `AppThemePreferenceAdapter` + `AppSettingsHiveModelAdapter` (called from reader settings init)
- `loadSettings()` / `saveSettings()` — reads/writes `AppSettings` keyed as `app_settings`
- `AppSettingsDatabaseService.inMemory()` — test helper without Hive

**`AppSettings` / `AppThemePreference`** (`lib/features/settings/domain/models/app_settings.dart`):
- Persisted: `themeMode` (`system` | `light` | `dark`), `defaultFontSize`, `defaultLineHeight`
- `AppSettingsHiveModel` (`@HiveType(typeId: 4)`); `AppThemePreference` enum (`@HiveType(typeId: 3)`)

**`AppSettingsNotifier`** (`lib/features/settings/providers/app_settings_provider.dart`):
- `build()` loads saved settings from `settings_box`
- `setThemeMode()` — updates `MaterialApp.themeMode` via `BoundlessApp`
- `increaseDefaultFontSize()` / `decreaseDefaultFontSize()` / line-height variants — persist and sync to `readerSettingsProvider`

**`HtmlContentUtils`** (`lib/features/reader/data/html_content_utils.dart`):
- Shared entity decode, HTML→plain text, and EPUB image inlining used by the parser and reader fallbacks

**`PaginatedReaderView`** (`lib/features/reader/presentation/widgets/paginated_reader_view.dart`):
- Traditional page-turns for **TXT** plain text (one viewport page; no continuous chapter scroll)
- `PagePagination` binary-searches with `TextPainter` for the **active chapter only**
- Navigation: horizontal swipe, 20% edge taps, arrow/Page/Space/Backspace, mouse wheel (debounced page turns)
- Double-tap edge or single-tap center toggles chrome; footer + `externalPageIndex` stay in sync
- Search jumps to the page containing `matchStart`

**`ScrollableReaderView`** (`lib/features/reader/presentation/widgets/scrollable_reader_view.dart`):
- Used for **PDF** (`PdfView`); retains vertical scroll helpers for PDF page chapters
- Edge tap / keyboard page turns; Escape/F chrome toggle

**`ComicReaderView`** (`lib/features/reader/presentation/widgets/comic_reader_view.dart`):
- Horizontal snapping `PageView` for `BookContentFormat.comic` (one image per page/chapter)
- Each page wrapped in `InteractiveViewer` for pinch-zoom and pan; double-tap toggles 2.5× zoom or resets to fit
- Left/right 20% screen tap zones flip pages (reversed in manga mode); center 60% toggles immersive chrome
- No persistent on-screen controls — page/chapter nav and online back-to-list live in the chrome overlay only
- `onPageChanged` syncs visible page index to `readerSettingsProvider.setCurrentChapterIndex` for progress persistence
- Comics open with chrome hidden for a fullscreen-first experience

**`MainShell`** (`lib/features/shell/presentation/main_shell.dart`):
- Watches `readerChromeVisibleProvider` on Reader tab with an open book
- Animates app bar + bottom `NavigationBar` out of view (`AnimatedAlign` collapse) for true fullscreen reading
- Applies `SystemUiMode.immersiveSticky` on Android while immersive

**`ReaderSettings` / `ReaderTheme`** (`lib/features/reader/domain/models/reader_settings.dart`):
- Persisted: `fontSize` (default 16.0), `lineHeight` (default 1.6), `readerTheme` (`light` | `dark` | `sepia`), `mangaReadingMode` (RTL comic page order)
- Session-only: `currentChapterIndex` (restored on book change via `lastReadChapterIndex`)
- `ReaderSettingsHiveModel` (`@HiveType(typeId: 1)`) in `data/models/`; `ReaderTheme` enum (`@HiveType(typeId: 2)`)

**`ReaderSettingsNotifier`** (`lib/features/reader/providers/reader_settings_provider.dart`):
- `build()` loads saved settings from `settings_box` via `ReaderSettingsDatabaseService`
- `increaseFontSize()` / `decreaseFontSize()` — step by 2pt (12–32), auto-persist
- `increaseLineHeight()` / `decreaseLineHeight()` — step by 0.1 (1.2–2.4), auto-persist
- `cycleReaderTheme()` — light → sepia → dark → light, auto-persist
- `toggleMangaReadingMode()` — flips RTL comic page direction, auto-persist
- `setCurrentChapterIndex()` / `goToNextChapter()` / `goToPreviousChapter()` — chapter navigation + progress persist
- `navigateToSearchMatch()` — jumps to the chapter containing the match
- `toggleCurrentChapterBookmark()` / bookmark helpers — delegates to `LibraryNotifier`
- `persistReadingProgress()` — saves chapter progress on book open and chapter changes

**`ComicDownloadService`** (`lib/features/sources/services/comic_download_service.dart`):
- `streamChapterPages` — on-demand chapter images into `streaming_cache/`
- `downloadChapterPages` — offline images into `comic_pages/{comicId}/{chapterIndex}/`
- `clearStreamingCache` — manual cleanup; optional auto-cleanup via `AppSettings.autoCleanupStreamingCache`

**`SourceRepositoryService`** (`lib/features/sources/data/source_repository_service.dart`):
- Always merges built-in `DefaultSourceCatalog.defaultSources()` (MangaDex) on refresh
- Optionally parses Boundless JSON repository indexes (`version`, `sources[]`) from direct JSON URLs
- Rejects Mihon/Tachiyomi extension array indexes and `.git` repository links
- Persists optional repository URLs, enabled source ids, and cached definitions in `settings_box`
- Builds `MangaDexComicSource`, `StaticWebComicSource`, or `OpdsComicSource` per `SourceDefinition`

**`MangaDexComicSource`** (`lib/features/sources/data/mangadex_comic_source.dart`):
- Uses the public `api.mangadex.org` API (search, chapter feed, at-home image URLs)
- Built-in online manga source

**`DefaultSourceCatalog`** (`lib/features/sources/data/default_source_catalog.dart`):
- Ships MangaDex as the only built-in online source

**`ComicSource`** (`lib/features/sources/domain/comic_source.dart`):
- `searchComics`, `fetchChapterList`, `fetchChapterPages` — remote catalog contract
- Online book ids: `online:{sourceId}:{comicId}`

`MainShell` tab index is driven by `shellTabIndexProvider`. Tapping a `BookCard` calls `selectedBookProvider.notifier.selectBook(book)` and `shellTabIndexProvider.notifier.selectTab(1)`. Library tab app bar shows `LibraryImportButton` and a cloud icon opening `OnlineSourcesScreen`. Imported books survive app restarts via Hive.

**`LibraryScreen`** (`ConsumerStatefulWidget`):
- `ref.watch(libraryProvider)` / `filteredLibraryProvider` drives UI
- Empty list → `EmptyState` with "Import books" button
- Populated → collection chips + optional **Currently reading** shelf (`currentlyReadingBooks`) + `LibraryBookViews`
- Mark unread via shelf × or long-press → `LibraryNotifier.markBookAsUnread` (clears progress/history/bookmarks/scroll)
- Book actions → manage collections (`BookTagsSheet`), mark unread, or remove
- No-results state clears search, collection filter, and search field together

**Dictionary sheet** (`dictionary_definition_sheet.dart`):
- Fixed height (~48% of screen) with internal scroll + close button so long entries don’t block returning to the reader

### Navigation

**Indexed stack + bottom navigation** (not named routes). Tab index is Riverpod-backed via `shellTabIndexProvider`:

- `MaterialApp(home: MainShell())` — single route, no `routes` map, no `go_router`.
- `MainShell` (`ConsumerWidget`) uses `IndexedStack` to preserve tab state when switching tabs.
- App bar title updates based on selected tab index; Library tab includes `LibraryImportButton` in `actions`.

### Theming

- `AppTheme.light` / `AppTheme.dark` in `lib/app/theme/app_theme.dart`
- Seed color and palette in `lib/app/theme/app_colors.dart`
- Material 3 enabled (`useMaterial3: true`)
- `BoundlessApp` (`ConsumerWidget`) watches `appSettingsProvider` for `ThemeMode` (system / light / dark)

---

## Key screens

| Screen | File | Tab index | Purpose |
|--------|------|-----------|---------|
| **MainShell** | `lib/features/shell/presentation/main_shell.dart` | — | Root scaffold: app bar (library search/sort/import), body, bottom nav |
| **LibraryScreen** | `lib/features/library/presentation/library_screen.dart` | 0 | Book shelf — watches `filteredLibraryProvider`; empty/no-results/grid states; delete via `BookCard` |
| **ReaderScreen** | `lib/features/reader/presentation/reader_screen.dart` | 1 | Watches `bookContentProvider` + `readerSettingsProvider`; chapter reader with controls |
| **SettingsScreen** | `lib/features/settings/presentation/settings_screen.dart` | 2 | Theme mode, default typography, storage stats, clear-all library data |

### Navigation flow (current)

```
main() [async]
  ├── AppPaths.init()                      # portable userdata root
  ├── PortableDataMigrator.migrateIfNeeded
  ├── LibraryDatabaseService.init()        # Hive.init(userdata/hive) + books_box
  ├── ReaderSettingsDatabaseService.init() # settings_box
  └── ProviderScope
        └── BoundlessApp (ConsumerWidget → MaterialApp themeMode from appSettingsProvider)
              └── MainShell (shellTabIndexProvider)
                    ├── [tab 0] LibraryScreen
                    │     └── BookCard onTap → selectedBookProvider + tab 1
                    ├── [tab 1] ReaderScreen
                    │     ├── bookContentProvider → chapter view
                    │     └── readerSettingsProvider → font/chapter controls
                    └── [tab 2] SettingsScreen
                          ├── appSettingsProvider → theme + default typography
                          ├── Data folder (AppPaths.root)
                          └── libraryStorageStatsProvider → book count + disk usage
```

No push/pop routes or deep linking yet. Book selection and reading progress (`lastReadChapterIndex`, `progress`, `lastOpenedAt`) persist in Hive via `BookHiveModel`.

---

## Shared models and widgets

### Models

| Model | File | Fields |
|-------|------|--------|
| `Book` | `lib/shared/models/book.dart` | `id`, `title`, `author?`, `coverPath?`, `coverUrl?` (online thumbnails, persisted in Hive), `filePath?`, `progress`, `lastReadChapterIndex`, `lastOpenedAt?`, `tags`, `bookmarks`, `chapterScrollOffsets`; `isOnlineBook` getter; `Book.savedOnlineTag` |
| `ReaderSearchMatch` | `lib/features/reader/domain/models/reader_search_match.dart` | In-book search hit: `chapterIndex`, `chapterTitle`, `matchStart`, `matchEnd`, `snippet` |
| `BookContent` | `lib/features/reader/domain/models/book_content.dart` | Parsed book: `bookId`, `title`, `author?`, `format`, `chapters`, `sourcePath?` |
| `ChapterContent` | same | Single chapter/section: `index`, `title`, `textContent`, `htmlContent?`, `imagePath?`, `remoteUrl?` (online sources) |
| `ReaderSettings` | `lib/features/reader/domain/models/reader_settings.dart` | `fontSize`, `lineHeight`, `readerTheme`, `mangaReadingMode`, session `currentChapterIndex` |
| `ReaderTheme` | same | Enum: `light`, `dark`, `sepia` |
| `AppSettings` | `lib/features/settings/domain/models/app_settings.dart` | `themeMode`, `defaultFontSize`, `defaultLineHeight`, `libraryViewMode`, `autoCleanupStreamingCache` |
| `AppThemePreference` | same | Enum: `system`, `light`, `dark` |

`Book` includes `copyWith`, `hasProgress`, `scrollOffsetForChapter`, `withChapterScrollOffset`, `isChapterBookmarked`, `Book.calculateProgress`, `Book.normalizeTags`, and `Book.normalizeBookmarks`. Mapped to/from `BookHiveModel` for Hive persistence.

### Widgets

| Widget | File | Purpose |
|--------|------|---------|
| `EmptyState` | `lib/shared/widgets/empty_state.dart` | Reusable centered empty-state with icon, title, subtitle, optional action |

### Library presentation widgets

| Widget | File | Purpose |
|--------|------|---------|
| `BookCard` | `lib/features/library/presentation/widgets/book_card.dart` | Grid tile: cover thumbnail (or placeholder), title, author, tag chips, progress bar; overflow menu for manage collections + remove |
| `LibraryCollectionFilterBar` | `lib/features/library/presentation/widgets/library_collection_filter_bar.dart` | Horizontal `FilterChip` bar for All + each unique collection tag |
| `BookTagsSheet` | `lib/features/library/presentation/widgets/book_tags_sheet.dart` | Modal bottom sheet to add/remove collection tags on a book |
| `LibraryImportButton` | `lib/features/library/presentation/widgets/library_import_button.dart` | App bar `IconButton` calling `pickAndImportBook()` |
| `LibrarySearchToggle` | `lib/features/library/presentation/widgets/library_search_sort_controls.dart` | App bar search icon; toggles inline search field |
| `LibrarySearchField` | same | Inline app bar search field filtering by title/author |
| `LibrarySortMenu` | same | App bar popup menu for sort mode (recently opened, title, author, progress) |

### Reader presentation widgets

| Widget | File | Purpose |
|--------|------|---------|
| `ReaderControlBar` | `lib/features/reader/presentation/widgets/reader_control_bar.dart` | Two-row layout: chapter title + actions on top, scrollable typography controls below; manga mode toggle for comics |
| `ReaderNavigationBar` | `lib/features/reader/presentation/widgets/reader_navigation_bar.dart` | Bottom footer: previous/next chapter controls with `Chapter X of Y · Z%` label |
| `ComicReaderView` | `lib/features/reader/presentation/widgets/comic_reader_view.dart` | Horizontal snapping `PageView` for CBZ comics; `InteractiveViewer` zoom; edge tap zones; manga RTL support |
| `ScrollableReaderView` | `lib/features/reader/presentation/widgets/scrollable_reader_view.dart` | PDF via `PdfView`; HTML fallback path retained; edge/key chapter turns |
| `ReaderChapterView` | `lib/features/reader/presentation/widgets/reader_chapter_view.dart` | Thin wrapper around `ScrollableReaderView` for focused widget tests |
| `ChapterSelectionSheet` | `lib/features/reader/presentation/widgets/chapter_selection_sheet.dart` | Modal bottom sheet with bookmarks section + all chapters for jump navigation |
| `ReaderSearchSheet` | `lib/features/reader/presentation/widgets/reader_search_sheet.dart` | In-book search overlay listing matches with snippets; tap to jump and highlight |
| `ReaderThemePalette` | `lib/features/reader/presentation/reader_theme_palette.dart` | Resolves light/dark/sepia reading colors for reader chrome and content |

### Settings presentation

| Widget / screen | File | Purpose |
|-----------------|------|---------|
| `SettingsScreen` | `lib/features/settings/presentation/settings_screen.dart` | Theme segmented control, default font/line-height, storage stats, clear library |

---

## Constants

| Constant | Value | File |
|----------|-------|------|
| `AppConstants.appName` | `"Boundless"` | `lib/core/constants/app_constants.dart` |
| `AppConstants.supportedBookExtensions` | `epub`, `pdf`, `txt`, `mobi` | same (enforced in `BookStorageService.pickBookFile`) |
| `AppConstants.defaultFontSize` | `16.0` | same (default for `readerSettingsProvider`) |
| `AppConstants.defaultLineHeight` | `1.6` | same (default for `readerSettingsProvider`) |

---

## Dependencies

From `pubspec.yaml` as of last update:

### Runtime (`dependencies`)

| Package | Version | Purpose |
|---------|---------|---------|
| `flutter` | SDK | Core framework |
| `cupertino_icons` | `^1.0.8` | iOS-style icons (available; minimal use so far) |
| `flutter_riverpod` | `2.6.1` (resolved) | App-wide state management via `ProviderScope` |
| `file_picker` | `11.0.2` (resolved) | `FilePicker.pickFiles` for book import |
| `path_provider` | `2.1.6` (resolved) | Fallback / Android external files; Windows portable root is exe-relative |
| `hive` | `2.2.3` (resolved) | Local key-value database for book metadata |
| `hive_flutter` | `1.1.0` (resolved) | Hive adapters/boxes; path set via `Hive.init(userdata/hive)` |
| `epubx` | `4.0.0` (resolved) | EPUB parsing (`EpubReader.readBook`) in `BookParserService`; cover extraction in `BookCoverService` |
| `image` | `3.3.0` (resolved) | PNG encoding for extracted EPUB covers |
| `flutter_widget_from_html` | `0.17.2` (resolved) | Safe HTML rendering for EPUB chapters in `ScrollableReaderView` |
| `pdfx` | `2.9.2` (resolved) | PDF page rendering in `ScrollableReaderView` via `PdfView` / `PdfController` |
| `google_sign_in` | `7.2.0` (resolved) | Google Sign-In on Android for Drive auth |
| `googleapis_auth` | `2.3.3` (resolved) | Desktop OAuth loopback for Windows Drive auth |
| `googleapis` | `16.0.0` (resolved) | Google Drive API v3 — AppData sync + library folder scan/download |
| `extension_google_sign_in_as_googleapis_auth` | `3.0.0` (resolved) | Bridges `GoogleSignInClientAuthorization` to `googleapis` `AuthClient` |
| `googleapis_auth` | `2.3.3` (resolved) | OAuth credentials for authenticated Drive API requests |
| `archive` | `3.6.1` (resolved) | CBZ (ZIP) comic archive extraction in `ComicArchiveService` |
| `http` | `1.2.2` (resolved) | Online source repository fetch, web/OPDS scraping, chapter image download |
| `html` | `0.15.4` (resolved) | HTML/Atom parsing for `StaticWebComicSource` and `OpdsComicSource` |
| `path` | `^1.9.0` | Path join/split utilities (direct dep for `DriveLibraryService` and others) |
| `sqlite3` | `3.9.1` (resolved) | Offline dictionary SQLite lookups |
| `sqlite3_flutter_libs` | `0.6.0+eol` (resolved) | Native SQLite helpers for mobile/desktop |

### Dev (`dev_dependencies`)

| Package | Version | Purpose |
|---------|---------|---------|
| `flutter_test` | SDK | Widget and unit tests |
| `flutter_lints` | `^6.0.0` | Lint rules via `analysis_options.yaml` |
| `hive_generator` | `2.0.1` (resolved) | Code generation for Hive TypeAdapters |
| `build_runner` | `2.4.13` (resolved) | Runs `hive_generator` (`dart run build_runner build`) |
| `archive` | `3.6.1` (resolved) | Builds minimal EPUB fixtures in reader parser tests |

### Assets (declared)

```yaml
flutter:
  uses-material-design: true
  assets:
    - assets/images/
```

- `assets/images/app_icon.png` — app logo source for launcher icons
- `assets/fonts/` — folder exists but not declared in pubspec yet

---

## Full `lib/` tree

```
lib/
├── main.dart
├── app/
│   ├── app.dart
│   └── theme/
│       ├── app_colors.dart
│       └── app_theme.dart
├── core/
│   ├── constants/
│   │   └── app_constants.dart
│   └── storage/
│       ├── app_paths.dart
│       ├── app_paths_provider.dart
│       └── portable_data_migrator.dart
├── features/
│   ├── library/
│   │   ├── data/
│   │   │   ├── book_cover_service.dart
│   │   │   ├── book_storage_service.dart
│   │   │   ├── library_database_service.dart
│   │   │   └── models/
│   │   │       ├── book_hive_model.dart
│   │   │       └── book_hive_model.g.dart   # generated
│   │   ├── domain/
│   │   │   ├── library_filter_sort.dart
│   │   │   ├── library_sort_mode.dart
│   │   │   └── library_view_mode.dart
│   │   ├── providers/
│   │   │   └── library_provider.dart
│   │   └── presentation/
│   │       ├── library_screen.dart
│   │       └── widgets/
│   │           ├── book_card.dart
│   │           ├── book_cover_image.dart
│   │           ├── book_cover_tile.dart
│   │           ├── book_list_tile.dart
│   │           ├── book_tags_sheet.dart
│   │           ├── library_book_views.dart
│   │           ├── library_collection_filter_bar.dart
│   │           ├── library_import_button.dart
│   │           ├── library_search_sort_controls.dart
│   │           └── library_view_menu.dart
│   ├── reader/
│   │   ├── data/
│   │   │   ├── book_parser_service.dart
│   │   │   ├── reader_settings_database_service.dart
│   │   │   └── models/
│   │   │       ├── reader_settings_hive_model.dart
│   │   │       └── reader_settings_hive_model.g.dart   # generated
│   │   ├── domain/
│   │   │   ├── models/
│   │   │   │   ├── book_content.dart
│   │   │   │   ├── reader_search_match.dart
│   │   │   │   ├── reader_settings.dart
│   │   │   │   └── reader_settings.g.dart              # generated
│   │   │   └── reader_search.dart
│   │   ├── providers/
│   │   │   ├── reader_chrome_provider.dart
│   │   │   ├── reader_provider.dart
│   │   │   ├── reader_search_provider.dart
│   │   │   └── reader_settings_provider.dart
│   │   └── presentation/
│   │       ├── reader_screen.dart
│   │       ├── reader_theme_palette.dart
│   │       └── widgets/
│   │           ├── chapter_selection_sheet.dart
│   │           ├── reader_chapter_view.dart
│   │           ├── comic_reader_view.dart
│   │           ├── reader_control_bar.dart
│   │           ├── reader_navigation_bar.dart
│   │           ├── reader_search_sheet.dart
│   │           └── scrollable_reader_view.dart
│   ├── sources/
│   │   ├── data/
│   │   │   ├── comic_source_factory.dart
│   │   │   ├── default_source_catalog.dart
│   │   │   ├── mangadex_comic_source.dart
│   │   │   ├── opds_comic_source.dart
│   │   │   ├── source_repository_service.dart
│   │   │   ├── source_settings_store.dart
│   │   │   └── static_web_comic_source.dart
│   │   ├── domain/
│   │   │   ├── comic_source.dart
│   │   │   └── source_definition.dart
│   │   ├── providers/
│   │   │   └── sources_provider.dart
│   │   ├── services/
│   │   │   └── comic_download_service.dart
│   │   └── presentation/
│   │       ├── online_comic_detail_screen.dart
│   │       ├── online_sources_screen.dart
│   │       └── widgets/
│   │           └── online_search_field.dart
│   ├── settings/
│   │   ├── data/
│   │   │   ├── app_settings_database_service.dart
│   │   │   └── models/
│   │   │       ├── app_settings_hive_model.dart
│   │   │       └── app_settings_hive_model.g.dart   # generated
│   │   ├── domain/
│   │   │   └── models/
│   │   │       ├── app_settings.dart
│   │   │       └── app_settings.g.dart              # generated
│   │   ├── providers/
│   │   │   ├── app_settings_provider.dart
│   │   │   └── library_storage_stats_provider.dart
│   │   └── presentation/
│   │       └── settings_screen.dart
│   └── shell/
│       ├── providers/
│       │   └── shell_provider.dart    # shellTabIndexProvider
│       └── presentation/
│           └── main_shell.dart
└── shared/
    ├── models/
    │   └── book.dart
    └── widgets/
        └── empty_state.dart
```

**74 Dart files** under `lib/` (69 hand-written + 5 generated `.g.dart`).

---

## Repository layout (top level)

```
Boundless/
├── android/                 # Android platform project
├── windows/                 # Windows desktop platform project
├── assets/
│   ├── images/
│   │   └── app_icon.png
│   └── fonts/
├── docs/                    # Optional notes; no separate ROADMAP (see AGENTS.md)
├── lib/                     # Application source (see tree above)
├── test/
│   ├── features/
│   │   ├── library/
│   │   │   ├── book_storage_service_test.dart
│   │   │   ├── library_database_service_test.dart
│   │   │   ├── library_filter_sort_test.dart
│   │   │   ├── library_provider_test.dart
│   │   │   ├── library_screen_test.dart
│   │   │   ├── library_search_sort_test.dart
│   │   │   └── library_tags_test.dart
│   │   ├── reader/
│   │   │   ├── book_parser_service_test.dart
│   │   │   ├── fixtures/
│   │   │   │   └── sample_book.txt
│   │   │   ├── reader_chrome_test.dart
│   │   │   ├── reader_screen_test.dart
│   │   │   ├── reader_search_bookmarks_test.dart
│   │   │   ├── reader_settings_persistence_test.dart
│   │   │   └── reading_progress_test.dart
│   │   └── settings/
│   │       └── app_settings_test.dart
│   │   └── sources/
│   │       ├── comic_download_service_test.dart
│   │       ├── source_repository_service_test.dart
│   │       └── static_web_comic_source_test.dart
│   ├── shared/
│   │   └── models/
│   │       └── book_test.dart
│   └── widget_test.dart
├── .cursor/
│   └── rules/               # living-documents.mdc
├── analysis_options.yaml
├── pubspec.yaml
├── pubspec.lock
├── AGENTS.md                # Agent protocol + active roadmap
├── README.md                # GitHub overview (public-facing)
└── PROJECT_REFERENCE.md     # This file — full technical encyclopedia
```

---

## Testing

| File | What it tests |
|------|---------------|
| `test/widget_test.dart` | `BoundlessApp` with Hive test setup + `libraryDatabaseServiceProvider` override |
| `test/features/library/book_cover_service_test.dart` | EPUB cover extraction; chapter scroll offset Hive + provider persistence |
| `test/features/library/book_storage_service_test.dart` | Filename metadata parsing; `importBook` copies to `books/` and creates `Book`; duplicate name handling |
| `test/features/library/library_database_service_test.dart` | Hive save/load/update/delete; collection tag persistence |
| `test/features/library/library_provider_test.dart` | Loads from Hive on init; import persists; `removeBook` clears Hive, state, and file |
| `test/features/library/library_screen_test.dart` | Empty state when no books; grid with title/author/progress when populated; reacts to provider state changes |
| `test/features/library/library_view_modes_test.dart` | `groupBooksByAuthor`; grid/list/compact/bookshelf layout switching |
| `test/features/library/library_filter_sort_test.dart` | `filterBooksByQuery`, `filterBooksByCollection`, `sortBooks`, `filteredLibraryProvider` integration |
| `test/features/library/library_search_sort_test.dart` | UI filter by title/author; sort modes; book deletion; app bar search/sort controls |
| `test/features/library/library_tags_test.dart` | Tag normalization, collection filtering, `updateBookTags` Hive persistence, chip bar + tag editor UI |
| `test/features/settings/app_settings_test.dart` | App settings Hive persistence; provider updates; theme switching; storage stats; clear library |
| `test/features/reader/book_parser_service_test.dart` | TXT chapter splitting; EPUB HTML/text/entities/images/spine merge; PDF; CBZ; `bookContentProvider` |
| `test/features/reader/html_content_utils_test.dart` | Entity decode, plain-text strip, EPUB image data-URI inlining |
| `test/features/reader/reader_chrome_test.dart` | Center tap toggles immersive chrome overlay on `ReaderScreen` |
| `test/features/reader/reader_screen_test.dart` | Reader loading/error/empty; scroll chapter render; font size controls; chapter footer; chapter sheet + navigation; PDF view routing |
| `test/features/reader/reader_search_bookmarks_test.dart` | `searchBookContent`, `readerSearchResultsProvider`, bookmark Hive persistence, search sheet navigation, bookmark toggle UI, chapter sheet bookmarks |
| `test/features/reader/reading_progress_test.dart` | Chapter restore on book select; Hive progress persistence; `BookCard` progress bar rendering |
| `test/features/reader/reader_settings_persistence_test.dart` | `settings_box` Hive persistence; provider load/save; `ReaderChapterView` line height + sepia palette |
| `test/shared/models/book_test.dart` | `Book.calculateProgress`; `Book.calculateProgressFromPages`; `Book.normalizeTags` |
| `test/core/services/sync_data_codec_test.dart` | Sync JSON encode/decode; timestamp conflict resolution; remote book merge |
| `test/core/providers/cloud_sync_provider_test.dart` | Upload payload; download merge into Hive/providers; debounced background upload |
| `test/core/storage/app_paths_test.dart` | Portable layout folders; one-time migrator copy of Hive/covers/glossaries |
| `test/features/reader/comic_archive_service_test.dart` | CBZ natural sort, page extraction, cover bytes, delete cleanup |
| `test/features/reader/comic_reader_view_test.dart` | Comic `PageView` render; tap zone navigation; manga mode toggle; provider page sync; double-tap gesture |
| `test/features/sources/mangadex_comic_source_test.dart` | MangaDex search, chapter feed, at-home page URL mapping |
| `test/features/sources/source_repository_service_test.dart` | Boundless repo JSON parsing; MangaDex always present; merge/cache; enabled source filtering |
| `test/features/sources/static_web_comic_source_test.dart` | HTML search scrape; chapter list; page URL extraction |
| `test/features/sources/comic_download_service_test.dart` | Streaming cache writes; permanent chapter download paths; cache cleanup |

```bash
flutter test    # 160 tests passing (verified 2026-11-12)
flutter analyze # clean
dart run build_runner build --delete-conflicting-outputs   # after changing Hive models
```

---

## Platform configuration

| Platform | Path | Notes |
|----------|------|-------|
| Android | `android/` | Kotlin `MainActivity` at `com.boundless.boundless`; AGP **9.3.1**, Gradle **9.5**, Kotlin **2.4.20**; `file_picker` **13.x** |
| Windows | `windows/` | Standard Flutter desktop runner |
| Linux | `linux/` | GTK desktop runner; portable `userdata/` beside the binary |

### Android build notes

- **Release signing (committed):** `android/key.properties` + `android/keystore/boundless-release.jks`. Both are kept in the repo on purpose so Linux and Windows builds share one key (avoids `INSTALL_FAILED_UPDATE_INCOMPATIBLE`). Without those files the release build falls back to debug signing.
- `android/app/build.gradle.kts` wires `signingConfigs.release` when `key.properties` is present; `lint { checkReleaseBuilds = false }` avoids a known AGP 9 vital-lint crash.
- `android/app/build.gradle.kts` still applies `org.jetbrains.kotlin.android` alongside the Flutter Gradle plugin (Flutter may warn about migrating to built-in Kotlin later).
- `.vscode/launch.json` includes **Boundless (Android)** and **Boundless (Windows)** configurations for F5 debugging. The Android config uses whichever device is selected in the Cursor status bar (do not use `deviceId: "android"` when multiple Android endpoints are connected — e.g. USB + wireless debugging for the same phone).

iOS, macOS, and Web are **not** targets.

---

## Related documentation

| File | Purpose |
|------|---------|
| [`AGENTS.md`](AGENTS.md) | Agent protocol, status, active roadmap, machine notes |
| [`PROJECT_REFERENCE.md`](PROJECT_REFERENCE.md) | This file — full technical encyclopedia |
| [`README.md`](README.md) | User-facing GitHub overview and feature catalog |
| [`.cursor/rules/living-documents.mdc`](.cursor/rules/living-documents.mdc) | Cursor rule: maintain the three living documents |

Legacy stubs (do not edit as sources of truth): `PROJECT.md`, `docs/GEMINI_REFERENCE.md` — redirect here / to `AGENTS.md`.

---

## Changelog (high level)

| Date | Change |
|------|--------|
| 2026-07-25 | Initial foundation: Flutter scaffold, feature structure, shell navigation, theme, placeholders, GitHub repo |
| 2026-07-26 | Added `PROJECT.md`; refactored `README.md` to GitHub overview; added Cursor agent maintenance rule |
| 2026-07-26 | Phase 1 Task A: added `flutter_riverpod`, `file_picker`, `path_provider`; wrapped app in `ProviderScope` |
| 2026-07-26 | Phase 1 Task B: `BookStorageService`, `libraryProvider`, import/copy logic, unit and provider tests |
| 2026-07-26 | Phase 1 Task C: `LibraryScreen` UI integration, `BookCard`, `LibraryImportButton`, widget tests |
| 2026-07-26 | Android build fix: AGP 8.11.1 / Gradle 8.13, Kotlin plugin on app module, `kotlin.incremental=false`, launch configs |
| 2026-07-26 | Phase 1 Task D: Hive persistence (`books_box`), `BookHiveModel`, `LibraryDatabaseService`, `removeBook`, database tests |
| 2026-07-26 | Phase 2 Task A: `selectedBookProvider`, `shellTabIndexProvider`, Reader metadata view, `BookCard` → Reader tab navigation, reader widget tests |
| 2026-07-26 | Phase 2 Task B: `epubx` dependency, `BookContent`/`ChapterContent` models, `BookParserService` (TXT/EPUB), `bookContentProvider`, parser unit tests |
| 2026-07-26 | Phase 2 Task C: `flutter_widget_from_html`, `readerSettingsProvider`, Reader UI (chapter view, font controls, chapter sheet), reader widget tests |
| 2026-07-26 | Phase 2 Task D: `lastReadChapterIndex` on `Book`/`BookHiveModel`, `updateReadingProgress`, chapter restore + Hive persistence, `BookCard` progress display; **Phase 2 complete** |
| 2026-07-26 | Phase 3 Task A: `settings_box` Hive persistence for reader typography/theme (`ReaderSettings`, `ReaderTheme`), sepia reading palette, line-height controls, reader settings tests |
| 2026-07-26 | Phase 3 Task B: library search (title/author), sort modes (recently opened, title, author, progress), `BookCard` delete menu, `filteredLibraryProvider`, library search/sort tests |
| 2026-07-26 | Phase 3 Task C: `appSettingsProvider` + `AppSettings` Hive persistence, functional `SettingsScreen`, `BoundlessApp` dynamic theme, storage stats + clear library; **Phase 3 complete** |
| 2026-07-27 | Phase 4 Task A: `pdfx` dependency, PDF parsing in `BookParserService` (metadata + page-based chapters), `PdfView` in `ReaderChapterView` with progress sync, parser + reader PDF tests |
| 2026-07-27 | Phase 4 Task B: `Book.tags` + Hive field, `selectedCollectionProvider`/`libraryTagsProvider`, collection chip filter bar, `BookTagsSheet`, `LibraryNotifier.updateBookTags`, library tags tests |
| 2026-07-27 | Phase 4 Task C: `Book.bookmarks`, in-book search (`readerSearchQueryProvider`, `readerSearchResultsProvider`, `ReaderSearchSheet`), bookmark toggle + chapter sheet bookmarks, search highlight in `ReaderChapterView`; **Phase 4 complete** |
| 2026-07-27 | Hive fix: `BookHiveModel` `tags`/`bookmarks` fields use `defaultValue` so existing `books_box` data migrates without startup crash on Android |
| 2026-07-27 | Reader UX: fixed control bar overflow on mobile; added bottom prev/next navigation bar, horizontal swipe between chapters, horizontal PDF page snapping |
| 2026-07-27 | Phase 5: `PagePaginationService` + `BookPagination` dynamic text pagination; `PaginatedReaderView` horizontal `PageView` with 20% tap zones; session `currentPageIndex`/`totalPages` in `readerSettingsProvider`; footer `Page X of Y · Z%`; chapter/search jump to exact page; page-based Hive progress; pagination tests; **Phase 5 complete** |
| 2026-07-27 | Phase 5 perf: cache `BookPagination` per layout/typography; debounce Hive progress writes; isolate page-turn UI from full-screen rebuilds; `listenManual` for external page jumps |
| 2026-07-27 | Phase 5 UX: `BookPaginationCache` + background typography warm-up for instant font/line-height changes; layout safety margin fixes bottom text clipping; immersive reading mode (`readerChromeVisibleProvider`, center tap, chrome overlay stack); `CachedPaginationReader`; cache + chrome tests (117 total) |
| 2026-07-27 | Pagination perf: replaced blocking `TextPainter` binary-search loops with fast character-estimate pagination; removed `warmTypographyMatrix()`; added `paginateChapter`, `page_pagination_compute.dart` isolate path for books ≥100k chars; sync cache for normal books; 118 tests passing |
| 2026-07-27 | Immersive reading: `MainShell` hides app bar + bottom nav on center tap; per-page `TextPainter` fit verification fixes bottom text clipping; pagination re-layout when viewport grows in fullscreen; 120 tests passing |
| 2026-07-27 | Fix large-book freeze: removed `compute()` isolate pagination (`TextPainter` requires root isolate); cooperative main-thread pagination with progressive chapter display; deleted `page_pagination_compute.dart` |
| 2026-07-27 | Phase 6: replaced dynamic page pagination with scroll-by-chapter reader (`ScrollableReaderView`); removed `PagePaginationService`, `BookPaginationCache`, `PaginatedReaderView`; chapter-based footer progress; instant typography changes; 107 tests passing |
| 2026-07-27 | Book covers: `BookCoverService` extracts EPUB cover art on import + library backfill; `BookCard` shows cover thumbnails; per-chapter scroll position persisted in `Book.chapterScrollOffsets`; 111 tests passing |
| 2026-07-27 | Library view modes: grid, compact grid, list, and author-grouped bookshelf (`LibraryViewMode` persisted in `AppSettings`); `LibraryViewMenu` in app bar; 116 tests passing |
| 2026-07-28 | Google Drive AppData cloud sync: `google_sign_in` + `googleapis`; `CloudSyncService` (`sync_data.json` upload/download); `cloudSyncProvider` + Settings Cloud Sync card; `CloudSyncAutoUploadListener` debounced background upload on reading progress changes; sync codec + provider tests; 125 tests passing |
| 2026-07-28 | CBZ comic reading: `archive` dependency; `ComicArchiveService` extracts pages to `comic_pages/`; `BookContentFormat.comic` + page image rendering in `ScrollableReaderView`; CBZ import + cover from first page; typography/search hidden for comics; 129 tests passing |
| 2026-07-29 | Enhanced CBZ comic reader: new `ComicReaderView` with horizontal snapping `PageView`, `InteractiveViewer` pinch-zoom/pan, double-tap zoom, 20% edge tap zones, persisted `mangaReadingMode` toggle in `ReaderControlBar`; page index synced to `readerSettingsProvider`; `comic_reader_view_test`; 136 tests passing |
| 2026-07-29 | Phase 7: online comic sources — `ComicSource` interface, `SourceRepositoryService` (Mihon-style JSON repos in `settings_box`), `StaticWebComicSource` + `OpdsComicSource`, `OnlineSourcesScreen` browse/search, `OnlineComicDetailScreen`, `ComicDownloadService` streaming + chapter downloads to `comic_pages/`, reader integration via `onlineBookContentProvider`, Settings streaming-cache controls; source tests; 144 tests passing |
| 2026-07-29 | Online sources UX fix: bundled **Boundless Demo Library** (`BundledComicSource`, `assets/sources/demo_library.json`) ships with the app — no hosting or repo URL required; simplified `OnlineSourcesScreen` (removed repo URL management sheet); Mihon/Tachiyomi extension repos explicitly unsupported; `bundled_comic_source_test`; 151 tests passing |
| 2026-07-29 | Fix bundled demo read flow: `ComicDownloadService` treats local page paths as files instead of HTTP URLs (fixes “No host specified in URI” when opening demo chapters) |
| 2026-07-29 | Real-site Dart sources: `MangaDexComicSource` (working search/read via public API), `KaganeComicSource` (experimental browse API; chapter DRM not implemented); built into `BundledSourceCatalog`; source tests; 158 tests passing |
| 2026-07-29 | Online comic reader UX: MangaDex cover CDN URLs; persistent comic page nav bar (no chrome toggle needed); back-to-chapter-list from reader; next-manga-chapter on last page; page vs chapter labels; chapter list scroll restore; 158 tests passing |
| 2026-07-29 | Immersive comic reader: removed always-visible bottom page bar and floating back button; edge taps for pages; center tap shows chrome (`ReaderNavigationBar` with Page labels, online chapter prev/next at ends, chapters button returns to online detail); comics open with chrome hidden; 158 tests passing |
| 2026-07-29 | Fix MangaDex cover parsing from inline relationship attributes; Read button now pops chapter list so Reader tab is visible |
| 2026-07-29 | Saved online comics: bookmark toggle on `OnlineComicDetailScreen`; `saveOnlineComic` / `unsaveOnlineComic` in `libraryProvider`; `coverUrl` persisted in Hive; saved comics appear in Library and Online Comics “Saved comics” section; manga chapter progress tracked separately from page index; 160 tests passing |
| 2026-07-29 | v1.0.0 release prep: removed demo library and Kagane sources (MangaDex only); new app icon (Android + Windows); comprehensive README; GitHub release binaries for Windows and Android; 153 tests passing |
| 2026-07-29 | Tier 2 Google Drive library sync: `GoogleDriveAuthService` fixes Windows sign-in (`UnimplementedError` from `google_sign_in`); desktop OAuth via `googleapis_auth` + `--dart-define=GOOGLE_OAUTH_CLIENT_ID`; `DriveLibraryService` scans Drive `Books` folder; stable `drive:{fileId}` ids; lazy download on open; extended sync metadata; Settings Drive folder + sync library UI; 153 tests passing |
| 2026-08-09 | Added `docs/GEMINI_REFERENCE.md` (full product context for Gemini brainstorming) + Cursor maintenance rule; README updated with Tier 2 Drive library sync, Windows OAuth note, streaming cache controls, custom source repo note |
| 2026-08-09 | Windows release build fixes: `windows/cmake/FindJNI.cmake` uses `JAVA_HOME` for jni FFI plugin; optional `native_assets` cmake install; fresh v1.0.0 Windows zip uploaded to GitHub Release |
| 2026-11-07 | Fresh Windows 11 reinstall: shared Flutter 3.47.9 / JDK 17 / Android SDK 36 / VS Build Tools restored; `flutter pub get` OK; `flutter analyze` still has 1 pre-existing unused_import warning |
| 2026-11-12 | Declared direct `path` dependency (fixes `depend_on_referenced_packages`); removed stale `docs/ROADMAP.md`; adopted three living docs (`AGENTS.md`, `PROJECT_REFERENCE.md`, `README.md`); active post-v1.0 track: offline dictionary, batch import, metadata backup/export, custom fonts/EPUB typography, Windows shortcuts |
| 2026-11-12 | Offline dictionary: OpenLeaf/Wiktionary → Boundless JSON SQLite; GitHub `dictionary-v1` gzip install; Settings card + reader select/Look up + typed lookup; `sqlite3`; 160 tests |
| 2026-11-12 | Reader UX: remove blocking center overlay; edge tap + arrow/Page/Space page turns; scrollbar; dictionary installs from bundled `.db.gz` (private GitHub release was 404); MangaDex errors no longer swallowed |
| 2026-11-13 | True paginated TXT/EPUB reader (`PaginatedReaderView` + per-chapter `PagePagination`); nested dictionary lookups; importable series glossaries + Silmarillion sample; unicode word normalizer |
| 2026-11-13 | Bundled Tolkien glossary: StarDict→JSON converter (`tool/convert_stardict_glossary.dart`); `assets/glossaries/tolkien.json.gz` (~1.6 MB); `BundledGlossaryInstaller` auto-seeds on launch (opt-out on remove); 169 tests |
| 2026-11-13 | Bundled ASOIAF / Cosmere / Wheel of Time Fictionaries glossaries (latest pack versions); four gzip assets ~7.5 MB total |
| 2026-11-13 | Batch import: multi-file + folder; `Book.series`/`seriesIndex` (Hive 15/16); Calibre+path+filename metadata; Author→Series bookshelf; duplicate skip + progress UI |
| 2026-11-13 | Android folder import: SAF pick/list via `saf_util` + copy via `saf_stream` into temp tree (dart:io cannot list SAF paths) |
| 2026-11-13 | Fullscreen reader route (removed Reader shell tab); center-tap chrome + hamburger `ReaderMenuSheet`; pagination cache + adjacent-chapter warm; Android Gradle wrapper **8.14.3** |
| 2026-11-13 | EPUB rendering root fix: `HtmlContentUtils` entity decode + image data-URIs; spine reading order; merge title-only stubs; 189 tests |
| 2026-11-13 | EPUB reader: restore fixed page-turns; in-book TOC link jumps; chapter titles from NCX/HTML (no invented “Chapter N”); merge untitled spine continues |
| 2026-11-13 | EPUB plain text: DOM walker strips style/CSS and keeps block breaks; ignore book-title spine stubs; bookshelf rows mouse-drag + wheel + scrollbar |
| 2026-11-13 | Library: collection chip bar mouse scroll; series order badge/subtitle (`#N` / Book N) on cover/grid/list; bookshelf already sorts by `seriesIndex`; cover title tooltips |
| 2026-11-13 | **v1.1.1** release: EPUB reader polish + library UX; Windows zip + Android APK on GitHub Release |
| 2026-11-13 | **Portable userdata** (`AppPaths` + migrator): Windows `<exe>/userdata/`, Android external `files/userdata/`; Settings Data folder; 199 tests; **v1.1.2** |
| 2026-11-13 | Dictionary sheet fixed-height scroll + close; library Currently reading shelf + mark unread; 204 tests; **v1.1.3** |
| 2026-11-18 | **Android release signing:** committed `boundless-release.jks` + `key.properties`; Gradle 9.5 / AGP 9.3.1; GitHub `boundless-android.apk` resigned |
