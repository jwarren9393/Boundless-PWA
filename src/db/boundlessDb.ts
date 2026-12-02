import Dexie, { type EntityTable } from 'dexie'
import type { BookRecord, ReadingState, Tombstone } from '@/models/book'
import type { BookFileRow, CoverRow, KvRow } from './schema'

export const DB_NAME = 'boundless_pwa'

/**
 * Boundless's offline library (IndexedDB via Dexie).
 *
 * Synced / exported ("metadata"):  books, readingState, tombstones, kv[app-settings]
 * Local-only (big or secret):      bookFiles, covers, kv[sync-config]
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

  /** `name` is only overridden by tests so each test gets a fresh database. */
  constructor(name: string = DB_NAME) {
    super(name)
    // To change the schema later: add `this.version(2).stores({...})` (never edit version 1).
    this.version(1).stores({
      books: 'id, title, author, series, format, addedAt, updatedAt, *tags',
      readingState: 'bookId, lastOpenedAt, updatedAt',
      tombstones: 'bookId, deletedAt',
      kv: 'key',
      bookFiles: 'bookId',
      covers: 'bookId',
    })
  }
}

/** The app's one real database. */
export const db = new BoundlessDatabase()
