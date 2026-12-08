# Cloud sync setup (Cloudflare R2 + a small Worker)

Cloud sync is **optional** and **off by default**. It keeps your reading progress, bookmarks, tags, library details and settings the same on all your devices. It uses *your own* Cloudflare account. There is no Boundless server.

**What is synced:** titles/authors/series, tags, reading position, bookmarks, app settings.
**What is not synced:** the book files and covers. On a new device, add the same book files again (Library → Add books / Add folder) and your progress is attached automatically.

```
Boundless (browser) ──token──▶ your Worker (boundless-sync) ──▶ your R2 bucket (one small file)
```

The browser never holds an R2 key. It only knows the Worker's address and a secret token.

---

## Your current setup (as of 2026-12-03)

| Thing | Value |
|---|---|
| R2 bucket | `boundless-sync` (bound to the Worker as `BUCKET`) |
| Sync Worker | `boundless-sync` → `https://boundless-sync.<your-account>.workers.dev` |
| Token | Cloudflare secret `SYNC_TOKEN` (not stored in git or in this repo). Your saved copy is in your password manager |
| Allowed origins | Kept in gitignored `worker/allowed-origins.local` (live app + localhost). Deployed with `npm run deploy:sync` |
| Config file | [`worker/wrangler.toml`](../worker/wrangler.toml) (committed; contains no secrets or personal hostnames) |
| App host | The `boundless` Worker, which serves the app. **Do not delete it.** |

**If you ever change the app's address**, add it to `worker/allowed-origins.local` (one origin per line, no trailing slash) and run `npm run deploy:sync`. Otherwise the app shows "Could not reach the sync server".

### Redeploy the Worker (after changing the config)

From the repo folder, after `npx wrangler login` (once per PC):

```powershell
# First time on this PC: copy the example and put your live app URL in it
copy worker\allowed-origins.local.example worker\allowed-origins.local
# Edit worker/allowed-origins.local, then:
npm run deploy:sync
```

`npm run deploy:sync` reads your local allow-list and uploads it as `ALLOWED_ORIGIN`. The token is a secret and survives redeploys. Redeploying does not change it.

### Change the token (only if you lose it or think it leaked)

```powershell
npx wrangler secret put SYNC_TOKEN --name boundless-sync
```

Type or paste the new token when asked. Then update the token in Settings → Cloud sync on **every** device. Cloudflare cannot show a secret again once it is saved, so keep your own copy.

---

## Setting it up from scratch

### Part 1 — Cloudflare (about 10 minutes, once)

You need a free Cloudflare account. R2 asks for a payment method when you first enable it, but the free allowance (10 GB, millions of requests) is far more than this app will ever use. The sync file is typically a few hundred KB.

**Command line (what the project uses):**

1. Create the bucket: `npx wrangler r2 bucket create boundless-sync`
2. Check [`worker/wrangler.toml`](../worker/wrangler.toml). It names the Worker and the bucket binding.
3. Copy `worker/allowed-origins.local.example` → `worker/allowed-origins.local` and replace `<your-account>` with your Cloudflare workers.dev subdomain (plus keep the localhost lines).
4. Deploy: `npm run deploy:sync`
5. Set the token (make up a long random one, 24+ characters, or use your password manager's generator):
   `npx wrangler secret put SYNC_TOKEN --name boundless-sync`
6. Note the address printed at the end of the deploy (`https://boundless-sync.<your-account>.workers.dev`).

**Dashboard (no command line):**

1. Dashboard → **R2 Object Storage** → **Create bucket** → `boundless-sync`. Do not make it public.
2. Dashboard → **Workers & Pages** → **Create** → **Create Worker** → name it `boundless-sync` → **Deploy**, then **Edit code**. Replace everything with the entire contents of [`worker/sync-worker.js`](../worker/sync-worker.js) and deploy.
3. Worker → **Settings** → **Bindings** → **Add** → **R2 bucket**. Variable name `BUCKET`, bucket `boundless-sync`.
4. Worker → **Settings** → **Variables and Secrets**: add a **Secret** `SYNC_TOKEN`, and a Text variable `ALLOWED_ORIGIN` (for example `http://localhost:5174,https://boundless.<your-account>.workers.dev`). Deploy again.

### Part 2 — In Boundless (each device)

1. **Settings → Cloud sync.**
2. Paste the **Worker address** (`https://boundless-sync.<your-account>.workers.dev`) and your **token**.
3. *(Optional)* type a **passphrase**. With a passphrase your library is encrypted on the device before upload (AES-256-GCM; key from your passphrase with PBKDF2-SHA-256), so the cloud only holds scrambled bytes. **Use the same passphrase on every device.** If you forget it, the cloud copy cannot be recovered. The libraries on your devices are not affected.
4. Press **Test connection**. It should say "Connected".
5. Tick **Turn sync on**, press **Save**, then **Sync now**.

Each device needs the token entered once. Each address you open Boundless from (for example `localhost:5174` and the deployed site) is a **separate copy of the app** with its own storage, so set it up in each one.

After that it runs by itself: when the app opens, when you come back to it, when the connection returns, and shortly after you close a book. It always merges ("newest change wins") rather than overwriting, and it never uploads unless the switch is on.

**Backups still matter.** Sync is not a backup. A mistake on one device syncs to the others. Keep exporting JSON backups now and then (Settings → Backup & restore).

---

## Trying it without Cloudflare

To see sync working on your own computer, with the **real** Worker script and a fake in-memory bucket:

```bash
node scripts/dev-sync-server.mjs            # http://localhost:8787, token "dev-token"
npm run dev -- --host                       # then open http://localhost:5174 and your http://<LAN address>:5174
```

Two different addresses are two separate "devices" (separate storage). Use `http://localhost:8787` and `dev-token` in both. Stop the server and everything it held is gone.

---

## How it behaves

- **One file in the bucket:** `boundless-library.json` (or the name in `OBJECT_KEY`). Without a passphrase it is a normal Boundless backup file, so you can download it from the R2 page and restore it by hand if you ever need to.
- **Safe with two devices:** each upload says "replace the version I downloaded". If another device uploaded in between, the Worker refuses (HTTP 412) and the app downloads, merges and tries again.
- **Deletions:** a deleted book is remembered as a "tombstone" so it does not come back from another device. (A book you add again later wins over the old deletion.)
- **Size limit:** the Worker refuses uploads over 25 MB (a typical library is well under 1 MB).

## Troubleshooting

| Message / symptom | What to check |
|---|---|
| "The sync server rejected the access token" | The token in the app must match the `SYNC_TOKEN` secret exactly (no spaces). If unsure, change it (see "Change the token" above) and update every device. |
| "Could not reach the sync server" | Usually `ALLOWED_ORIGIN` does not include the address you are opening Boundless from. Update `worker/allowed-origins.local`, run `npm run deploy:sync`, and reload the app. Also check the Worker address is correct and you have internet. |
| "did not recognise the request" | The address is not the Worker (it should end in `.workers.dev` or be your custom domain). |
| "The Worker is not set up yet" | The `BUCKET` binding or the `SYNC_TOKEN` secret is missing. Redeploy with `npm run deploy:sync` and set the secret. |
| "did not send a version tag (ETag)" or "The address is not the sync Worker" | The Worker address in the app is wrong. It must be the **sync** Worker (`https://boundless-sync.<your-account>.workers.dev`), not the app's own address (`https://boundless.<your-account>.workers.dev`). Fix it in Settings → Cloud sync, press Save, then Sync now. If the address is right, redeploy the latest `worker/sync-worker.js` and check `ALLOWED_ORIGIN`. |
| "The library in the cloud is encrypted" / "Could not decrypt" | Enter the passphrase used on the other device (exactly, including capitals). |
| "Another device kept changing the cloud library" | Rare; just press Sync now again. |

## Security notes

- The token is the only thing protecting the file. Treat it like a password and use a long random one. It is stored only in each browser's IndexedDB. It is never in backups and never in git.
- Use a passphrase if you do not want Cloudflare (or anyone who got the token) to be able to read your book titles and reading history.
- The Worker only accepts JSON, only at `/library`, and compares the token in constant time.
- Your live app hostname stays in `worker/allowed-origins.local` on your PC (gitignored). It is not committed to GitHub.
