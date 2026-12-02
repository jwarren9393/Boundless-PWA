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

/** One installed series glossary (Tolkien, ASOIAF, …). Local-only: never in backups. */
export interface GlossaryPackRow {
  id: string
  name: string
  /** Shipped with the app (and re-seedable) as opposed to imported by the owner. */
  bundled: boolean
  /** Disabled packs are skipped by lookups but stay installed. */
  enabled: boolean
  termCount: number
  installedAt: number
}

/** One term in a glossary pack. Primary key is `[packId+key]`; `key` is the normalised lookup phrase. */
export interface GlossaryTermRow {
  packId: string
  key: string
  /** The term as written in the pack ("Aes Sedai"). */
  word: string
  definition: string
  partOfSpeech?: string
}

/** One headword of the installed English dictionary. `word` is lowercase. */
export interface DictionaryWordRow {
  word: string
  ipa?: string
  /** Lowercase headword to follow when this is an inflected form ("ran" → "run"). */
  pointsTo?: string
  /** JSON text: `[{ pos, definition, example?, synonyms? }]`. Parsed only when looked up. */
  meanings: string
}

/** Describes the installed English dictionary (stored in `kv['dictionary-meta']`). */
export interface DictionaryMeta {
  name: string
  source?: string
  wordCount: number
  installedAt: number
}

/** Well-known `kv` keys. */
export const KV_KEYS = {
  /** `DictionaryMeta` — present only while an English dictionary is installed. Local-only. */
  dictionaryMeta: 'dictionary-meta',
  /** `string[]` — bundled glossary ids the owner removed (so they are not silently re-added). Local-only. */
  glossaryOptOuts: 'glossary-optouts',
  /** `AppSettings` — included in backups. */
  appSettings: 'app-settings',
  /**
   * Cloudflare R2 sync config (Worker URL, token, passphrase, enabled flag).
   * Phase 4. **Secret: must never be written to a backup file.**
   */
  syncConfig: 'sync-config',
} as const
