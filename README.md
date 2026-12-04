# Boundless PWA

A private, **offline-first book reader that runs in your browser** and installs like an app. Import your own **EPUB, TXT and PDF** books, read them in a fast, distraction-free reader, and keep everything on your own device. No account, no tracking, no server.

**Version:** 1.2.0 (all 5 phases built and tested on phone, desktop and tablet; 1.1 added mass delete and "remove files only"; 1.2 adds more themes, fonts and sort orders) · This is the web rewrite of the Flutter app **Boundless**.

> **What works today:** the app shell, settings, **backup / restore**, the **reader**, the full **library** (import files or whole folders, covers, series shelves, search, collections) and **offline look-ups** (built-in series glossaries plus an installable English dictionary). **Optional cloud sync** through your own Cloudflare account is built too, but stays off until you set it up (see [Cloud sync](#cloud-sync-optional)).

---

## Features

### Available now (Phases 1–5)

| Feature | Details |
|---------|---------|
| **Add books** | Library → *Add books* (pick files), *Add folder* (a whole folder, including sub-folders), or just **drag files or folders onto the page**. EPUB, TXT and PDF. Books you already have are skipped; a book whose details came from a backup gets its progress, tags and bookmarks re-attached. A progress bar shows the import and you can cancel it |
| **Smart details** | Title, author and series come from the book itself (including Calibre series), otherwise from folders laid out as `Author / Series / Title`, otherwise from the file name (`01 - Title - Author.epub`). Covers are taken from EPUBs (and the first page of PDFs) |
| **Library views** | Grid, Compact, List, or **Shelves** (Author → Series, in reading order with `#1`, `#2` badges). A **Currently reading** shelf, search (title / author / series), search (title / author / series), **15 sort orders** in sections (recently opened, longest unopened, recently added / oldest, most read, not started, title A→Z / Z→A ignoring “The/A/An”, author, author by last name, series in order, largest / smallest files, format, and a **Shuffle** with a re-shuffle button) and collection chips. Your view and sort are remembered |
| **Manage a book** | The ⋯ button: open, edit title/author/series/number, add to collections, mark as unread, delete (its file, cover and progress are removed) |
| **Delete many books** | **Select** (next to Add folder) turns on select mode: tap books to tick them, **Select all N** ticks everything the current search/collection shows (search an author or series name to clear just that), and in the Shelves view each author and series has its own **Select all**. **Delete…** lists what will go, asks you to confirm (an extra tick from 10 books up), and shows progress. If cloud sync is on it warns you that the books will also be removed from your other devices. 3,000 books clear in about 20 seconds |
| **Free up space (remove files only)** | In select mode, **Remove files…** takes the stored book files off *this device only*. The books stay in the library with covers, reading progress, bookmarks and collections, nothing is deleted on your other devices, and it tells you how much space it freed. They show “File missing — add it again”; adding the same file later brings your place and bookmarks back |
| **Look up words** | Select a word or phrase in the book and tap **Look up** (or press `D`, or the book button in the top bar). Built-in series glossaries (Tolkien, A Song of Ice and Fire, Cosmere, Wheel of Time) are shown first, then the English dictionary if you installed one. Tap any word in a definition to look *that* up (← goes back), or type a word |
| **Dictionary & glossaries** | Settings → Dictionary & glossaries: switch glossaries on/off, remove or restore them, import your own glossary file, install an English dictionary pack (see [Installing the English dictionary](#installing-the-english-dictionary)) |
| **Reader** | EPUB (with chapters, contents and images), TXT (chapters detected from headings) and PDF. Page-turn reading: tap the right/left side of the screen, swipe, mouse wheel, or keyboard (←/→, PageUp/PageDown, Space) |
| **Menu that never shifts the text** | Tap the middle (or press `M`) to show the top and bottom bars. They float *over* the page, so the text never moves or reflows when they appear |
| **Keeps your place** | Your position is saved as chapter + character, so changing font size, resizing the window or rotating the phone puts you back on the same text |
| **Appearance** | **11 reader themes** (Light, Sepia, Sage, Mist, Blush, Dark, Dusk, Midnight, Forest, AMOLED, Terminal), text size 12–32, line spacing 1.2–2.4, **15 fonts** (see below), three margin widths |
| **Contents & bookmarks** | Contents sheet (`T`), star button / `B` to bookmark the current page, list and jump to bookmarks |
| **Search in book** | Search button or `/` / `Ctrl+F`: matches across the whole book with snippets; tap one to jump to it (highlighted) |
| **Progress slider** | Drag the bottom slider to jump anywhere; chapter buttons skip ahead/back |
| **Cloud sync (optional)** | Settings → Cloud sync. Keeps progress, bookmarks, tags, library details and settings the same on all your devices through **your own** Cloudflare R2 bucket. **Off until you set it up** — nothing is uploaded before that. Optional passphrase encrypts everything on your device first. Book files are not synced. Setup guide: [`docs/cloudflare-sync-setup.md`](docs/cloudflare-sync-setup.md) |
| **Installable PWA** | Works offline once loaded; can be installed to your desktop or phone home screen (Settings → App has an **Install** button, or tells you how for your browser). A bar tells you when the app is ready to work offline. To put it on your phone it needs an `https://` address — see [`docs/deploy-cloudflare-pages.md`](docs/deploy-cloudflare-pages.md) |
| **Safe updates** | When a new version is available a bar says so; **Restart now** switches when *you* choose. It never appears while you are reading and never swaps the app under an open book |
| **Keyboard shortcuts** | Reader: arrows / PageUp / PageDown / Space, `[` `]` chapters, `Home`, `M` menu, `T` contents, `B` bookmark, `/` search, `D` look up, `+` `−` text size, `F` fullscreen, `?` shows the list. Library: `/` focuses search, `Esc` clears it. The full list is in Settings → Keyboard shortcuts |
| **Big libraries** | The library draws about 100 books at a time and loads more as you scroll (tested with 3,000 books), so searching and switching views stay quick |
| **Calm errors** | If a screen ever crashes you get a short explanation with *Try again* / *Back to library* instead of a blank page; your data is never touched |
| **Accessibility** | Skip-to-content link, labelled landmarks, a page title per screen, focus moves into dialogs, text contrast checked by an automated test in every theme, respects "reduce motion" |
| **App themes** | System (follows your device) plus Light, Dark, Mist, Sakura, Midnight, Forest, Slate, Plum and AMOLED — pick from colour swatches in Settings → Appearance; the browser bar takes the theme colour; no flash when the app opens |
| **Fonts** | Four system fonts (Serif, Book, Sans, Mono) plus **11 fonts bundled inside the app** so a book looks the same on every device, offline: Literata (made for e-books), Merriweather, Lora, EB Garamond, Source Serif, Crimson Pro, Inter, Courier Prime, and the easy-reading set Atkinson Hyperlegible, Lexend and OpenDyslexic. Each font file is only fetched when you use it. Settings shows a live preview of theme + font + size |
| **Reading defaults** | Set default font size (12–32), line height (1.2–2.4), font, margins and reader theme — also changeable inside the reader |
| **"File missing" marker** | After restoring a backup on a new device your books show up with their details but no file; add the same files again and everything re-attaches |
| **Backup — export** | Settings → Backup & restore → *Download backup* saves a `boundless-backup-YYYY-MM-DD.json` file with your library details, reading progress, bookmarks, tags and settings |
| **Backup — import** | Choose a backup file, see exactly what will change, then **Merge** (recommended — newest edit wins, deleted books stay deleted) or **Replace** (make this device match the backup) |
| **Safe by design** | Invalid or damaged backup files are rejected with a clear message; broken entries are skipped, not trusted |
| **Storage protection** | "Protect my library" asks the browser not to clear your data when the disk is low |

### Still to do

Version 1.0.0 was the baseline (1.1.0 added mass delete, remove-files-only and a live import step readout; 1.2.0 added 9 app themes, 11 reader themes, 11 bundled fonts and 15 sort orders): all five phases are built, and sync has been checked on a phone, a desktop and a tablet. Further changes are tweaks you ask for. [docs/testing-checklist.md](docs/testing-checklist.md) still lists the install, offline, update and reader checks if you want to re-run them.

### Known limits of the reader

- Books show as **plain text** (no bold/italic/links inside a paragraph); images are kept. Links to websites are ignored; links inside the book work.
- The bundled fonts contain **Latin letters only** (English and most European languages). Other alphabets fall back to your device's fonts. They are open-licence (SIL OFL) fonts.
- **PDF** pages are drawn as images: no text selection yet (so no tap-to-look-up on PDF pages — use the book button and type the word), no password-protected PDFs, and some Chinese/Japanese/Korean fonts may not display.
- The percentage and slider are an estimate for a moment after opening a big book, until it has been measured in the background.
- Tested in Chrome/Edge. Safari and Firefox should work but haven't been checked; the search highlight needs a recent browser (the jump still works without it).

### What Boundless PWA does *not* do

- Comics (CBZ) or online manga — imported books only
- Google sign-in or Drive sync
- Anything that sends your data to a server you didn't set up yourself (cloud sync only ever talks to *your* Cloudflare Worker, and only after you switch it on)

---

## Your data and privacy

- Everything lives in your browser's **IndexedDB** on this device.
- **No telemetry**, no analytics, no accounts.
- **Cloud sync is optional and off by default.** If you turn it on, the app talks only to the Worker you deployed, using a token you chose. The token and passphrase are kept only in this browser (never in backups). With a passphrase, what reaches the cloud is encrypted.
- **Backups contain details only** — titles, progress, bookmarks, tags, settings. Glossaries and the dictionary are not part of a backup (they are re-installable). They do **not** contain the book files themselves, and never contain sync passwords/tokens. After restoring on a new device, import the same book files again and your progress re-attaches automatically.
- Clearing site data in your browser deletes the library — export a backup first, and use *Protect my library* in Settings.

---

## Run it

You need [Node.js](https://nodejs.org/) (tested with Node 26) — nothing else.

```bash
npm install
npm run dev        # open http://localhost:5174
```

| Command | What it does |
|---------|--------------|
| `npm run dev` | Dev server with live reload |
| `npm test` | Run the 702 automated tests |
| `npm run build` | Type-check and build the production app (also creates the offline service worker) |
| `npm run preview` | Serve the production build at http://localhost:4174 — use this to try **install**, **offline** and **updates** |
| `npm run lint` | Code lint |

To try the reader: open the library, click **Add books** (or drag files onto the page), choose EPUB / TXT / PDF files, then click a book. Series glossaries install themselves in the background the first time the app loads (needs a connection that one time). Dev builds also have *Settings → Developer → Add demo books* (library cards only — they have no book file, so they show "file missing").

### Installing the English dictionary

The series glossaries come with the app. The full **English dictionary** is large, so you add it yourself once:

1. Run the converter on the Boundless (Flutter) dictionary database:
   `node scripts/convert-dictionary.mjs "..\Boundless\assets\dictionary\boundless-dictionary.db.gz" dictionary.ndjson.gz` (needs Node 22 or newer; takes about 20 seconds and writes a ~26 MB file).
2. In the app: Settings → Dictionary & glossaries → **Install a dictionary pack…** and choose that file. Installing 940,825 words takes about a minute, once; the app stays usable meanwhile. After that, look-ups are instant and work offline.

You can also make your own pack: a text file with one JSON object per line (first line is a header) — the format is shown in the same Settings screen under "How do I make a dictionary pack?".

### Glossary credits

Series glossaries are adapted from Fictionaries StarDict packs (GFDL 1.3), themselves derived from fan wiki content (Tolkien Gateway, A Wiki of Ice and Fire, Coppermind, Encyclopaedia WoT, etc.). Not affiliated with those wikis or the original authors.

### Cloud sync (optional)

Sync is **off** until you do three things: create a free R2 bucket and deploy the small Worker (`worker/sync-worker.js`, with the command-line steps in the guide), enter its address and your secret token in **Settings → Cloud sync**, and tick **Turn sync on**. The step-by-step guide is [`docs/cloudflare-sync-setup.md`](docs/cloudflare-sync-setup.md).

- **What syncs:** library details, reading position, bookmarks, tags, deletions and settings — merged "newest change wins", the same rules as importing a backup. **Not** the book files: on a new device add the same files and your progress attaches.
- **When it runs:** when the app opens, when you come back to it, when the connection returns, and shortly after you close a book — or press **Sync now**.
- **Passphrase (optional):** encrypts your library on the device before upload. Use the same one on every device; if you forget it the cloud copy can't be recovered.
- **Try it on your own computer first:** `node scripts/dev-sync-server.mjs`, then use `http://localhost:8787` and token `dev-token` in two browser addresses (for example `localhost:5174` and your `http://<computer-ip>:5174`).
- Sync is not a backup — keep exporting backups too.

### Trying backup & restore

1. Settings → Developer → **Add demo books** (dev builds).
2. Settings → Backup & restore → **Download backup**.
3. Change something (delete data in DevTools, or use another browser profile), then **Choose backup file…** → review the preview → **Merge backup**.

---

## Tech overview

React 19 · TypeScript · Vite · Tailwind CSS · `vite-plugin-pwa` · Dexie (IndexedDB) · Vitest. Details in [`PROJECT_REFERENCE.md`](PROJECT_REFERENCE.md).

### Living documents

| Document | Audience | Purpose |
|----------|----------|---------|
| [`AGENTS.md`](AGENTS.md) | Coding agents | Status, roadmap, decisions, machine notes |
| [`PROJECT_REFERENCE.md`](PROJECT_REFERENCE.md) | Agents + external AI | Technical encyclopedia, Flutter→PWA feature matrix |
| [`README.md`](README.md) | You | This file |

The original Flutter app's docs are kept, read-only, in [`docs/flutter-reference/`](docs/flutter-reference/).

---

## Roadmap

1. ✅ **Phase 1** — PWA shell, Dexie database, JSON export/import
2. ✅ **Phase 2** — Reader engine (smooth pagination, typography/themes, immersive overlay, bookmarks, search)
3. ✅ **Phase 3** — Library management, offline dictionary, series glossaries
4. ✅ **Phase 4** — Cloudflare R2 sync (built; live on Cloudflare since 2026-12-03; first sync from the deployed site to confirm)
5. ✅ **Phase 5** — Install / offline / update flow, error screens, shortcuts, accessibility, big-library paging, docs (built; awaiting your testing — see the checklist)

---

## License

Private project — all rights reserved.
