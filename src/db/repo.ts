import {
  clampProgress,
  normalizeTags,
  type BookRecord,
  type ReadingState,
} from '@/models/book'
import { DEFAULT_SETTINGS, normalizeSettings, type AppSettings } from '@/models/settings'
import type { BoundlessDatabase } from './boundlessDb'
import { KV_KEYS } from './schema'

/**
 * Small, well-named database operations. UI code and (later) the importer call
 * these instead of poking at tables, so rules like "deleting a book also writes
 * a tombstone" live in exactly one place.
 *
 * Every function takes the database as its first argument. The app passes the
 * real `db`; tests pass a throwaway one.
 */

// ---------- books ----------

/**
 * Insert or replace a book from a **local edit** (stamps `updatedAt = now`).
 * Clears any tombstone (re-adding a deleted book is allowed).
 * Backup/sync code writes rows verbatim through `applySnapshot` instead.
 */
export async function upsertBook(
  database: BoundlessDatabase,
  book: BookRecord,
  now: number = Date.now(),
): Promise<BookRecord> {
  const saved: BookRecord = {
    ...book,
    tags: normalizeTags(book.tags),
    updatedAt: now,
  }
  await database.transaction('rw', database.books, database.tombstones, async () => {
    await database.books.put(saved)
    await database.tombstones.delete(saved.id)
  })
  return saved
}

export async function setBookTags(
  database: BoundlessDatabase,
  bookId: string,
  tags: readonly string[],
  now: number = Date.now(),
): Promise<void> {
  await database.books.update(bookId, { tags: normalizeTags(tags), updatedAt: now })
}

/** Removes a book and everything attached to it, and leaves a tombstone. */
export async function deleteBook(
  database: BoundlessDatabase,
  bookId: string,
  now: number = Date.now(),
): Promise<void> {
  await database.transaction(
    'rw',
    [database.books, database.readingState, database.bookFiles, database.covers, database.tombstones],
    async () => {
      await database.books.delete(bookId)
      await database.readingState.delete(bookId)
      await database.bookFiles.delete(bookId)
      await database.covers.delete(bookId)
      await database.tombstones.put({ bookId, deletedAt: now })
    },
  )
}

// ---------- reading state ----------

export function emptyReadingState(bookId: string, now: number = Date.now()): ReadingState {
  return { bookId, chapterIndex: 0, charOffset: 0, progress: 0, bookmarks: [], updatedAt: now }
}

export async function getReadingState(database: BoundlessDatabase, bookId: string): Promise<ReadingState> {
  return (await database.readingState.get(bookId)) ?? emptyReadingState(bookId, 0)
}

export async function saveReadingPosition(
  database: BoundlessDatabase,
  bookId: string,
  position: { chapterIndex: number; charOffset: number; progress: number },
  now: number = Date.now(),
): Promise<ReadingState> {
  const current = await getReadingState(database, bookId)
  const next: ReadingState = {
    ...current,
    chapterIndex: Math.max(0, Math.floor(position.chapterIndex)),
    charOffset: Math.max(0, Math.floor(position.charOffset)),
    progress: clampProgress(position.progress),
    lastOpenedAt: now,
    updatedAt: now,
  }
  await database.readingState.put(next)
  return next
}

// ---------- settings ----------

export async function loadSettings(database: BoundlessDatabase): Promise<AppSettings> {
  const row = await database.kv.get(KV_KEYS.appSettings)
  return row ? normalizeSettings(row.value) : DEFAULT_SETTINGS
}

export async function saveSettings(
  database: BoundlessDatabase,
  settings: AppSettings,
  now: number = Date.now(),
): Promise<AppSettings> {
  const value = normalizeSettings(settings)
  await database.kv.put({ key: KV_KEYS.appSettings, value, updatedAt: now })
  return value
}

/** Shallow-merge `patch` into the saved settings (reader defaults merge one level deeper). */
export async function updateSettings(
  database: BoundlessDatabase,
  patch: Partial<Omit<AppSettings, 'reader'>> & { reader?: Partial<AppSettings['reader']> },
  now: number = Date.now(),
): Promise<AppSettings> {
  const current = await loadSettings(database)
  return saveSettings(
    database,
    { ...current, ...patch, reader: { ...current.reader, ...patch.reader } },
    now,
  )
}
