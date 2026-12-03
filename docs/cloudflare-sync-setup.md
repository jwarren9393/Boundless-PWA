# Cloud sync setup (Cloudflare R2 + a tiny Worker)

Cloud sync is **optional** and **off by default**. It keeps your reading progress, bookmarks, tags, library details and settings the same on all your devices. It uses *your own* Cloudflare account — there is no Boundless server.

**What is synced:** titles/authors/series, tags, reading position, bookmarks, app settings.
**What is not synced:** the book files themselves and covers. On a new device, add the same book files again (Library → Add books / Add folder) and your progress is attached automatically.

```
Boundless (browser) ──token──▶ your Worker ──▶ your R2 bucket (one small file)
```

The browser never holds an R2 key. It only knows the Worker's address and a secret token that you choose.

---

## Part 1 — Cloudflare (about 10 minutes, once)

You need a free Cloudflare account. R2 asks for a payment method when you first enable it, but the free allowance (10 GB, millions of requests) is far more than this app will ever use — the whole sync file is typically a few hundred KB.

### 1. Create the bucket
1. Cloudflare dashboard → **R2 Object Storage** → **Create bucket**.
2. Name it `boundless-sync` (any name works). Leave everything else as default. Do **not** make it public.

### 2. Create the Worker
1. Dashboard → **Workers & Pages** → **Create** → **Create Worker**.
2. Name it `boundless-sync` → **Deploy** (this deploys the sample "Hello World").
3. Click **Edit code**. Delete everything in the editor, then paste the **entire contents** of [`worker/sync-worker.js`](../worker/sync-worker.js). Click **Deploy**.

### 3. Connect the bucket to the Worker
1. Open the Worker → **Settings** → **Bindings** → **Add** → **R2 bucket**.
2. **Variable name:** `BUCKET` (exactly, capital letters). **R2 bucket:** `boundless-sync`. Save.

### 4. Choose your secret token
1. Make up a long random token. In PowerShell 7 this prints a good one:
   ```powershell
   [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
   ```
   (Or use your password manager's generator. 24+ random characters.)
2. Worker → **Settings** → **Variables and Secrets** → **Add**:
   - Type **Secret**, name `SYNC_TOKEN`, value = your token.
3. *(Recommended)* add another variable (type Text) `ALLOWED_ORIGIN` = the address where you open Boundless, e.g. `https://boundless.pages.dev`. You may list several separated by commas, e.g. `https://boundless.pages.dev,http://localhost:5174`. Without it any website could *try* to talk to the Worker (they would still need your token).
4. Click **Deploy** again so the settings take effect.

### 5. Copy the Worker's address
On the Worker's page you will see an address like `https://boundless-sync.your-name.workers.dev`. Copy it.

> Prefer the command line? [`worker/wrangler.toml.example`](../worker/wrangler.toml.example) has the same setup for `wrangler deploy` (you would need to install Wrangler yourself; the app does not depend on it).

---

## Part 2 — In Boundless (each device)

1. **Settings → Cloud sync → Set up cloud sync.**
2. Paste the **Worker address** and your **token**.
3. *(Optional)* type a **passphrase**. With a passphrase your library is encrypted on the device before upload (AES-256-GCM; key from your passphrase with PBKDF2-SHA-256), so the cloud only holds scrambled bytes. **Use the same passphrase on every device.** If you forget it, the cloud copy cannot be recovered — the libraries on your devices are not affected, and you can switch sync off and start again.
4. Press **Test connection** — it should say "Connected".
5. Tick **Turn sync on**, press **Save**, then **Sync now**.

After that it runs by itself: when the app opens, when you come back to it, when the connection returns, and shortly after you close a book. It always merges ("newest change wins") rather than overwriting, and it never uploads unless the switch is on.

**Backups still matter.** Sync is not a backup — a mistake on one device syncs to the others. Keep exporting JSON backups now and then (Settings → Backup & restore).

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
| "The sync server rejected the access token" | The token in the app must match the `SYNC_TOKEN` secret exactly (no spaces). Re-deploy the Worker after changing it. |
| "Could not reach the sync server" | Wrong address, no internet, or `ALLOWED_ORIGIN` doesn't include the address you opened Boundless from (include `http://localhost:5174` for development). |
| "did not recognise the request" | The address is not the Worker (it should end in `.workers.dev` or be your custom domain). |
| "The Worker is not set up yet" | Add the `BUCKET` binding and the `SYNC_TOKEN` secret, then deploy again. |
| "did not send a version tag (ETag)" | Paste the latest `worker/sync-worker.js` again and check `ALLOWED_ORIGIN`. |
| "The library in the cloud is encrypted" / "Could not decrypt" | Enter the passphrase used on the other device (exactly, including capitals). |
| "Another device kept changing the cloud library" | Rare; just press Sync now again. |

## Security notes

- The token is the only thing protecting the file. Treat it like a password; use a long random one. It is stored only in this browser's IndexedDB (never in backups, never in git).
- Use a passphrase if you do not want Cloudflare (or anyone who got the token) to be able to read your book titles and reading history.
- The Worker only accepts JSON, only at `/library`, and compares the token in constant time.
