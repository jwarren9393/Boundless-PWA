# Putting Boundless on the internet

You need an `https://` address to **install Boundless on your phone** (Android needs it; `localhost` only works on the PC that runs it). The app is just static files. There is no server to run, and nothing is collected.

## Your current setup

Your app is already online at **`https://boundless.<your-account>.workers.dev`**. It is served by the Cloudflare Worker named `boundless`, which is linked to your GitHub repo [`jwarren9393/Boundless`](https://github.com/jwarren9393/Boundless).

- **Pushing to GitHub** is how you release. If the link deploys automatically, the live site updates a minute or two after the push. This is the step we are confirming. Check the Worker's **Deployments** list in the Cloudflare dashboard, or run `npx wrangler deployments list --name boundless`, to see each deploy.
- **Do not delete the `boundless` Worker.** It is your live app.
- If you ever change that address, add the new one to `worker/allowed-origins.local` and run `npm run deploy:sync` so cloud sync still works (see [`cloudflare-sync-setup.md`](cloudflare-sync-setup.md)).

## Install it

- **Android (Chrome):** open the address → menu (⋮) → **Install app** (or use **Settings → App → Install** inside Boundless). Open it once online and wait for the "ready to work offline" message.
- **Desktop Chrome / Edge:** the install icon appears at the right end of the address bar, or use **Settings → App → Install**.
- **iPhone / iPad (Safari):** Share → **Add to Home Screen**. iOS cannot show an install button. Storage there can also be cleared if the app is unused for weeks, so keep a backup.

## Updating

Push to `main`. Next time you open the app (or after at most an hour while it is open), a bar says **"A new version of Boundless is ready."** Press **Restart now** whenever you like. It never swaps the app underneath a book you are reading, and it never appears inside the reader.

## Alternative: starting a new host from scratch (Cloudflare Pages)

Only needed if you ever want a second site or to replace the current one. The build settings are:

| Setting | Value |
|---------|-------|
| Production branch | `main` |
| Framework preset | *None* |
| Build command | `npm run build` |
| Build output directory | `dist` |
| Environment variable | `NODE_VERSION` = `22` |

`public/_headers` already sets the cache rules for Cloudflare Pages: `index.html`, `sw.js` and the manifest are never cached, while `/assets/*` is cached forever.

## Troubleshooting

| Symptom | Fix |
|---------|-----|
| Build fails with a Node version error | Set `NODE_VERSION` to `22` (or higher) for the build, then redeploy. |
| Phone says "Add to Home screen" but not "Install app" | You are on `http://`, or the service worker has not finished installing. Open the `https://` address and wait a few seconds online first. |
| The live site still shows the old version after a push | Wait a couple of minutes, then press **Restart now** in the update bar, or close all Boundless windows and reopen. Check the deployments list (see above) to confirm the push deployed. |
| Cloud sync says "Could not reach the sync server" on the live site | The site's address is missing from `ALLOWED_ORIGIN` — add it to `worker/allowed-origins.local` and run `npm run deploy:sync` (see the sync guide). |
| Something looks broken after an update | Reload once. If it persists, export a backup first (Settings → Backup & restore), then clear the site's data in the browser and import the backup. |
