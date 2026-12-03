# Putting Boundless on the internet (Cloudflare Pages)

You only need this to **install Boundless on your phone** (Android needs an `https://` address — `localhost` only works on the PC that runs it) or to open it from several devices. The app is just static files; there is no server to run and nothing is collected.

It is free and takes about 10 minutes. You do this once; after that every `git push` to `main` updates the site.

> Keep the address to yourself. The site only contains the *app*. Your books, progress and bookmarks live inside each device's browser (and in your own R2 bucket if you turn on Cloud sync) — never on the site.

## 1. Create the Pages project

1. Sign in at <https://dash.cloudflare.com> (free account is fine).
2. **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Allow Cloudflare to read the **`jwarren9393/Boundless-PWA`** repository (it can stay private) and select it.
4. Fill in the build settings:

| Setting | Value |
|---------|-------|
| Production branch | `main` |
| Framework preset | *None* |
| Build command | `npm run build` |
| Build output directory | `dist` |

5. Open **Environment variables** and add (Production): `NODE_VERSION` = `22`
6. **Save and Deploy.** After a minute or two you get an address such as `https://boundless-pwa.pages.dev`.

Things already handled for you:

- `public/_headers` makes sure `index.html`, `sw.js` and the manifest are **never cached** (so a new version is noticed) while the hashed files under `/assets/` are cached forever.
- Pages automatically serves `index.html` for addresses like `/settings`, so refreshing any screen works.

## 2. Install it

- **Android (Chrome):** open the address → menu (⋮) → **Install app** (or use **Settings → App → Install** inside Boundless). Open it once online and wait for the "ready to work offline" message.
- **Desktop Chrome / Edge:** the install icon appears at the right end of the address bar, or use **Settings → App → Install**.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**. (iOS cannot show an install button; storage there can also be cleared if the app is unused for weeks — keep a backup.)

## 3. Updating later

Push to `main` → Cloudflare rebuilds. Next time you open the app (or after at most an hour while it is open) a bar says **"A new version of Boundless is ready."** Press **Restart now** whenever you like — it never swaps the app underneath a book you are reading, and it never appears inside the reader.

## 4. If you use Cloud sync

In the Worker's settings add your site address to `ALLOWED_ORIGIN`, for example
`https://boundless-pwa.pages.dev` (comma-separate more, e.g. `https://boundless-pwa.pages.dev,http://localhost:5174`).
See [`cloudflare-sync-setup.md`](cloudflare-sync-setup.md) for the full walk-through.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Build fails with a Node version error | Make sure the `NODE_VERSION` variable is set to `22` (or higher) and redeploy. |
| Phone says "Add to Home screen" but not "Install app" | You are on `http://` or the service worker has not finished installing — open the `https://` address and wait a few seconds online first. |
| I deployed but still see the old version | Press **Restart now** in the update bar, or close all Boundless windows/tabs and reopen. |
| Something looks broken after an update | Reload once. If it persists, Settings → Backup & restore → export first, then clear the site's data in the browser and import the backup. |
