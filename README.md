# Boundless PWA

A private, **offline-first book reader that runs in your browser** and installs like an app. Import your own **EPUB, TXT and PDF** books, read them in a fast, distraction-free reader, and keep everything on your own device. No account, no tracking, no server.

**Version:** 0.2.0 (Phase 2 of 5) · This is the web rewrite of the Flutter app **Boundless**.

> **What works today:** the app shell, settings, **backup / restore**, and the **reader** — add EPUB / TXT / PDF files with *Add books* and read them. The full import (folders, covers), series shelves, dictionary and sync are coming in the next phases (see [Roadmap](#roadmap)).

---

## Features

### Available now (Phases 1–2)

| Feature | Details |
|---------|---------|
| **Add books** | Library → *Add books*: pick one or more EPUB / TXT / PDF files. Adding a book you already have is skipped; adding a book whose details came from a backup re-attaches your progress and bookmarks. (A fuller import — folders, drag-and-drop, covers — comes in Phase 3) |
| **Reader** | EPUB (with chapters, contents and images), TXT (chapters detected from headings) and PDF. Page-turn reading: tap the right/left side of the screen, swipe, mouse wheel, or keyboard (←/→, PageUp/PageDown, Space) |
| **Menu that never shifts the text** | Tap the middle (or press `M`) to show the top and bottom bars. They float *over* the page, so the text never moves or reflows when they appear |
| **Keeps your place** | Your position is saved as chapter + character, so changing font size, resizing the window or rotating the phone puts you back on the same text |
| **Appearance** | Light / sepia / dark reader theme, text size 12–32, line spacing 1.2–2.4, four fonts, three margin widths |
| **Contents & bookmarks** | Contents sheet (`T`), star button / `B` to bookmark the current page, list and jump to bookmarks |
| **Search in book** | Search button or `/` / `Ctrl+F`: matches across the whole book with snippets; tap one to jump to it (highlighted) |
| **Progress slider** | Drag the bottom slider to jump anywhere; chapter buttons skip ahead/back |
| **Installable PWA** | Works offline once loaded; can be installed to your desktop or phone home screen |
| **Light / dark / system theme** | Switch in Settings → Appearance; no flash when the app opens |
| **Reading defaults** | Set default font size (12–32), line height (1.2–2.4), font, margins and reader theme (light / sepia / dark) — also changeable inside the reader |
| **Library screen** | Shows your books with tags, series, progress bar and a "file missing" marker (e.g. after restoring a backup on a new device) |
| **Backup — export** | Settings → Backup & restore → *Download backup* saves a `boundless-backup-YYYY-MM-DD.json` file with your library details, reading progress, bookmarks, tags and settings |
| **Backup — import** | Choose a backup file, see exactly what will change, then **Merge** (recommended — newest edit wins, deleted books stay deleted) or **Replace** (make this device match the backup) |
| **Safe by design** | Invalid or damaged backup files are rejected with a clear message; broken entries are skipped, not trusted |
| **Storage protection** | "Protect my library" asks the browser not to clear your data when the disk is low |

### Coming next

| Phase | What you will get |
|-------|-------------------|
| **3 — Library & dictionary** | Import files or whole folders, series/author shelves, collections, search & sort, offline dictionary, series glossaries (Tolkien, A Song of Ice and Fire, Cosmere, Wheel of Time) |
| **4 — Cloud sync (optional)** | Sync between devices through **your own** Cloudflare R2 bucket. Built now, **switched off** until you set it up |
| **5 — Polish** | Install/offline checks, update prompts, keyboard shortcuts, testing |

### Known limits of the reader

- Books show as **plain text** (no bold/italic/links inside a paragraph); images are kept. Links to websites are ignored; links inside the book work.
- **PDF** pages are drawn as images: no text selection yet, no password-protected PDFs, and some Chinese/Japanese/Korean fonts may not display.
- The percentage and slider are an estimate for a moment after opening a big book, until it has been measured in the background.
- Tested in Chrome/Edge. Safari and Firefox should work but haven't been checked; the search highlight needs a recent browser (the jump still works without it).

### What Boundless PWA does *not* do

- Comics (CBZ) or online manga — imported books only
- Google sign-in or Drive sync
- Anything that sends your data to a server you didn't set up yourself

---

## Your data and privacy

- Everything lives in your browser's **IndexedDB** on this device.
- **No telemetry**, no analytics, no accounts.
- **Backups contain details only** — titles, progress, bookmarks, tags, settings. They do **not** contain the book files themselves, and never contain sync passwords/tokens. After restoring on a new device, import the same book files again and your progress re-attaches automatically.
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
| `npm test` | Run the 171 automated tests |
| `npm run build` | Type-check and build the production app (also creates the offline service worker) |
| `npm run preview` | Serve the production build at http://localhost:4174 — use this to try **install** and **offline** |
| `npm run lint` | Code lint |

To try the reader: open the library, click **Add books**, choose an EPUB / TXT / PDF, then click the book. Dev builds also have *Settings → Developer → Add demo books* (library cards only — they have no book file, so they show "file missing").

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
3. ⬜ **Phase 3** — Library management, offline dictionary, series glossaries
4. ⬜ **Phase 4** — Cloudflare R2 sync (built, dormant until configured)
5. ⬜ **Phase 5** — Installability / offline verification, polish, testing

---

## License

Private project — all rights reserved.
