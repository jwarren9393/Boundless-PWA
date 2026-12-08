# Boundless PWA — your testing checklist

Tick things off as you go. Anything that fails: note *what you did*, *what you expected* and *what happened* (a screenshot helps) and tell the agent.

**Which build to test:** the real one, not the dev server.

```bash
npm run build
npm run preview      # then open http://localhost:4174 in Chrome or Edge
```

(Or the deployed site `https://boundless.<your-account>.workers.dev` — see [`deploy-cloudflare-pages.md`](deploy-cloudflare-pages.md).) The dev server (`npm run dev`) deliberately has no offline support, so it can't be used for sections A and B.

Have a few real books handy: one EPUB (ideally with a series), one TXT, one PDF, and a folder of several books.

---

## A. Install & offline (desktop)

- [ ] Open the preview address once. After a few seconds a bar says **"Boundless is ready to work offline."** (press OK)
- [ ] Settings → **App** shows the version and an **Install** button (or instructions). Install it; it opens in its own window with its own icon
- [ ] Add a book, then **close the preview server** (Ctrl+C in its terminal) and re-open Boundless from the installed icon → the library and the book still open and read fine
- [ ] While offline, Settings, Backup and Dictionary screens all open. (Cloud sync's "Test connection" should say it can't reach the server — that's expected)

## B. Updates

- [ ] With the app open, change something small (e.g. edit text in `src/screens/SettingsScreen.tsx`), run `npm run build` again, restart `npm run preview`
- [ ] Within a minute (or after switching away and back to the window) a bar appears: **"A new version of Boundless is ready."** It does **not** appear while you are inside a book
- [ ] **Later** hides it; **Restart now** reloads the app on the new version (Settings → App shows the new version after a version bump) and your library is intact

## C. Android (needs the https address)

- [ ] Open the site in Chrome on the phone → Settings → App → **Install** (or menu → Install app)
- [ ] Launch from the home screen: opens full screen without browser bars, bottom tabs visible
- [ ] Turn on **airplane mode** and open it again → still works, books open
- [ ] Add a book with the **Add books** button (phone file picker)
- [ ] In the reader: tap left/right edges to turn pages, swipe, tap the middle to show/hide the menu, rotate the phone — your place is kept
- [ ] Library shows a "Protect my library" bar once there are books → tap it (Chrome may say yes automatically for installed apps)

## D. Library

- [ ] Add books (several at once), Add folder, and drag-and-drop files onto the page (desktop)
- [ ] Importing the same book twice says "already in library"
- [ ] Grid / Compact / List / Shelves views; sort; search; collections (tags)
- [ ] Press **/** → the search box is focused. Press **Esc** in it → it clears
- [ ] ⋯ menu on a book: open, edit details, collections, mark unread, delete
- [ ] *Big library:* in a dev build, Settings → Developer → **Add 3,000 test books**. The library should show "Showing 96 of 3,000", scrolling loads more, typing in search stays quick. **Remove test books** cleans up. (Dev server only.)

## E. Reader

- [ ] EPUB, TXT and PDF open; progress slider; contents/TOC; bookmarks (**B**); search (**/**)
- [ ] Appearance: font size, line height, font, margins, light/sepia/dark — and the page doesn't jump when the menu shows/hides
- [ ] Resize the window / change font size: you stay on the same text
- [ ] **?** opens the keyboard-shortcuts sheet; Esc closes it; **F** toggles fullscreen; **+ / −** change font size; **[ / ]** change chapter
- [ ] Select a word → **Look up** chip (or **D**) opens the definition; tap a word inside it to go deeper; ← goes back

## F. Dictionary & glossaries

- [ ] Settings → Dictionary & glossaries: the four built-in glossaries are listed and can be switched off, removed, restored
- [ ] Install the English dictionary pack (a big one-time job; the page stays usable) and look up a word offline

## G. Backup & restore

- [ ] Settings → Backup & restore → **Export** a file
- [ ] Change something (mark a book unread, delete a book), then **Import** the file: the preview shows what will change; **Merge** and **Replace** both behave as described

## H. Cloud sync (only if you set up Cloudflare — see [`cloudflare-sync-setup.md`](cloudflare-sync-setup.md))

- [ ] Settings → Cloud sync → **Test connection** says OK
- [ ] **Sync now** on device 1, then on device 2: progress/bookmarks/tags arrive (book *files* do not — import the same files on device 2)
- [ ] Delete a book on one device and sync both: it stays deleted on both
- [ ] With a passphrase set: the object in R2 is unreadable text; wrong passphrase on another device gives a clear error

## I. Accessibility & keyboard

- [ ] Tab through the Library and Settings: you can always see where the focus is; the first Tab stop is **Skip to content**
- [ ] Settings → **Keyboard shortcuts** lists every shortcut
- [ ] With the OS set to "reduce motion", animations are minimal

## J. When things go wrong

- [ ] (Optional) Break something on purpose, e.g. open `/read/not-a-real-id`: you get a message and a way back, never a blank page
- [ ] If an error screen ever shows: **Try again** and **Back to library** work, and your library is untouched

---

Once everything here passes, the agent can bump the version to **1.0.0**.
