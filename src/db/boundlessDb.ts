import Dexie, { type EntityTable, type Table } from 'dexie'
import type { BookRecord, ReadingState, Tombstone } from '@/models/book'
import type { BookFileRow, CoverRow, DictionaryWordRow, GlossaryPackRow, GlossaryTermRow, KvRow } from './schema'

export const DB_NAME = 'boundless_pwa'

/**
 * Boundless's offline library (IndexedDB via Dexie).
 *
 * Synced / exported ("metadata"):  books, readingState, tombstones, kv[app-settings]
 * Local-only (big or secret):      bookFiles, covers, glossaryPacks, glossaryTerms, dictionaryWords,
 *                                  kv[sync-config], kv[dictionary-meta], kv[glossary-optouts]
 *
 * Index cheat-sheet (the first name is the primary key, `*tags` is "multi-entry",
 * meaning you can query "all books that have tag X"):
 */
export class BoundlessDatabase extends Dexie {
  books!: EntityTable<BookRecord, 'id'>
  readingState!: EntityTable<ReadingState, 'bookId'>
  tombstones!: EntityTable<Tombstone, 'bookId'>
  kv!: EntityTable<KvRow, 'key'>
  bookFiles!: EntityTable<BookFileRow, 'bookId'>
  covers!: EntityTable<CoverRow, 'bookId'>
  /** Phase 3 (schema v2): installed glossaries and the English dictionary. All local-only. */
  glossaryPacks!: EntityTable<GlossaryPackRow, 'id'>
  glossaryTerms!: Table<GlossaryTermRow, [string, string]>
  dictionaryWords!: EntityTable<DictionaryWordRow, 'word'>

  /** `name` is only overridden by tests so each test gets a fresh database. */
  constructor(name: string = DB_NAME) {
    super(name)
    this.version(1).stores({
      books: 'id, title, author, series, format, addedAt, updatedAt, *tags',
      readingState: 'bookId, lastOpenedAt, updatedAt',
      tombstones: 'bookId, deletedAt',
      kv: 'key',
      bookFiles: 'bookId',
      covers: 'bookId',
    })
    // Phase 3: dictionary + glossaries. (Only the new tables are listed; the rest carry over.)
    this.version(2).stores({
      glossaryPacks: 'id',
      glossaryTerms: '[packId+key], key, packId',
      dictionaryWords: 'word',
    })
  }
}

/** The app's one real database. */
export const db = new BoundlessDatabase()
