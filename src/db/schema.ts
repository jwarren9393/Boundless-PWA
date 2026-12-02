/** Row shapes for the tables that are *not* plain models. */

/** Small key/value store. Rows with `value` are JSON-safe. */
export interface KvRow {
  key: string
  value: unknown
  /** Epoch ms. Lets two devices decide which copy of a setting is newer. */
  updatedAt: number
}

/** The imported book file itself (EPUB/TXT/PDF bytes). Local-only: never in JSON backups. */
export interface BookFileRow {
  bookId: string
  blob: Blob
}

/** Cover thumbnail for a book. Local-only (re-extracted from the file on import). */
export interface CoverRow {
  bookId: string
  blob: Blob
}

/** Well-known `kv` keys. */
export const KV_KEYS = {
  /** `AppSettings` — included in backups. */
  appSettings: 'app-settings',
  /**
   * Cloudflare R2 sync config (Worker URL, token, passphrase, enabled flag).
   * Phase 4. **Secret: must never be written to a backup file.**
   */
  syncConfig: 'sync-config',
} as const
