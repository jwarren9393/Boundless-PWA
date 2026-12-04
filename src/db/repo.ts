import {
  clampProgress,
  normalizeTags,
  type Bookmark,
  type BookRecord,
  type ReadingState,
} from '@/models/book'
import { DEFAULT_SETTINGS, normalizeSettings, type AppSettings } from '@/models/settings'
import { normalizeSyncConfig, type SyncConfig } from '@/sync/config'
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

/**
 * Stores a freshly imported book: its record, its file and (optionally) its cover — all or nothing.
 * Clears any tombstone, so re-importing a book you deleted earlier brings it back.
 */
export async function addImportedBook(
  database: BoundlessDatabase,
  input: { book: BookRecord; blob: Blob; cover?: Blob },
  now: number = Date.now(),
): Promise<BookRecord> {
  const saved: BookRecord = { ...input.book, tags: normalizeTags(input.book.tags), updatedAt: now }
  await database.transaction(
    'rw',
    [database.books, database.tombstones, database.bookFiles, database.covers],
    async () => {
      await database.bookFiles.put({ bookId: saved.id, blob: input.blob })
      if (input.cover) await database.covers.put({ bookId: saved.id, blob: input.cover })
      await database.books.put(saved)
      await database.tombstones.delete(saved.id)
    },
  )
  return saved
}

/**
 * Gives an existing book (whose details came from a backup) its file back. Metadata, progress,
 * tags and bookmarks are left exactly as they are; a cover is added only if there isn't one yet.
 */
export async function attachBookFile(
  database: BoundlessDatabase,
  bookId: string,
  blob: Blob,
  cover?: Blob,
): Promise<void> {
  await database.transaction('rw', [database.bookFiles, database.covers], async () => {
    await database.bookFiles.put({ bookId, blob })
    if (cover && !(await database.covers.get(bookId))) await database.covers.put({ bookId, blob: cover })
  })
}

export interface BookDetailsPatch {
  title?: string
  /** `''` / `null` removes the value. */
  author?: string | null
  series?: string | null
  seriesIndex?: number | null
}

/** Edits title / author / series / series number. A blank title is ignored; blank others are removed. */
export async function updateBookDetails(
  database: BoundlessDatabase,
  bookId: string,
  patch: BookDetailsPatch,
  now: number = Date.now(),
): Promise<BookRecord | undefined> {
  return database.transaction('rw', database.books, async () => {
    const current = await database.books.get(bookId)
    if (!current) return undefined
    const next: BookRecord = { ...current, updatedAt: now }
    const text = (v: string | null | undefined) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '')
    if (patch.title !== undefined && text(patch.title)) next.title = text(patch.title)
    for (const key of ['author', 'series'] as const) {
      if (patch[key] === undefined) continue
      const value = text(patch[key])
      if (value) next[key] = value
      else delete next[key]
    }
    if (patch.seriesIndex !== undefined) {
      if (patch.seriesIndex !== null && Number.isFinite(patch.seriesIndex) && patch.seriesIndex > 0) next.seriesIndex = patch.seriesIndex
      else delete next.seriesIndex
    }
    await database.books.put(next)
    return next
  })
}

/** Clears reading progress and "last opened" so the book leaves "Currently reading". Bookmarks are kept. */
export async function markBookUnread(database: BoundlessDatabase, bookId: string, now: number = Date.now()): Promise<void> {
  await database.transaction('rw', database.readingState, async () => {
    const current = await database.readingState.get(bookId)
    if (!current) return
    const next: ReadingState = { ...current, chapterIndex: 0, charOffset: 0, progress: 0, updatedAt: now }
    delete next.lastOpenedAt
    await database.readingState.put(next)
  })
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

/**
 * Removes many books (and everything attached to each: reading state, file, cover) and leaves a
 * tombstone for every one, exactly like `deleteBook`. Done in small batches — book files are big, and
 * one giant transaction would freeze the page — with a pause between batches so the screen can update.
 * A batch is all-or-nothing; if something fails part-way, the books already deleted stay deleted
 * (and tombstoned) and the error is thrown. Returns how many ids were processed.
 */
export async function deleteBooks(
  database: BoundlessDatabase,
  bookIds: readonly string[],
  options: { now?: number; batchSize?: number; onProgress?(done: number, total: number): void } = {},
): Promise<number> {
  const ids = [...new Set(bookIds)]
  const { now = Date.now(), batchSize = 25, onProgress } = options
  const size = Math.max(1, Math.floor(batchSize))
  onProgress?.(0, ids.length)
  for (let start = 0; start < ids.length; start += size) {
    const batch = ids.slice(start, start + size)
    await database.transaction(
      'rw',
      [database.books, database.readingState, database.bookFiles, database.covers, database.tombstones],
      async () => {
        await database.books.bulkDelete(batch)
        await database.readingState.bulkDelete(batch)
        await database.bookFiles.bulkDelete(batch)
        await database.covers.bulkDelete(batch)
        await database.tombstones.bulkPut(batch.map((bookId) => ({ bookId, deletedAt: now })))
      },
    )
    onProgress?.(Math.min(start + size, ids.length), ids.length)
    if (start + size < ids.length) await new Promise<void>((resolve) => setTimeout(resolve, 0))
  }
  return ids.length
}

/**
 * Frees disk space on THIS device without deleting any books: removes only the stored book files.
 * The book's details, cover, reading progress, bookmarks and collections all stay (and sync as normal),
 * no tombstone is written, and nothing about it is synced — the book simply shows "File missing" until the
 * same file is added again, which re-attaches everything (see `attachBookFile`).
 * Done in small batches with a pause between them, like `deleteBooks`.
 * Returns how many files were actually removed and how many bytes that freed.
 */
export async function removeBookFiles(
  database: BoundlessDatabase,
  bookIds: readonly string[],
  options: { batchSize?: number; onProgress?(done: number, total: number): void } = {},
): Promise<{ removed: number; bytes: number }> {
  const ids = [...new Set(bookIds)]
  const { batchSize = 25, onProgress } = options
  const size = Math.max(1, Math.floor(batchSize))
  let removed = 0
  let bytes = 0
  onProgress?.(0, ids.length)
  for (let start = 0; start < ids.length; start += size) {
    const batch = ids.slice(start, start + size)
    await database.transaction('rw', database.bookFiles, async () => {
      const files = await database.bookFiles.bulkGet(batch)
      for (const file of files) {
        if (!file) continue
        removed += 1
        const fileSize = file.blob?.size
        if (typeof fileSize === 'number' && Number.isFinite(fileSize)) bytes += fileSize
      }
      await database.bookFiles.bulkDelete(batch)
    })
    onProgress?.(Math.min(start + size, ids.length), ids.length)
    if (start + size < ids.length) await new Promise<void>((resolve) => setTimeout(resolve, 0))
  }
  return { removed, bytes }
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
  return database.transaction('rw', database.readingState, async () => {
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
  })
}

// ---------- bookmarks ----------

export const MAX_BOOKMARK_LABEL = 120

function cleanLabel(label: string | undefined): string | undefined {
  const t = label?.replace(/\s+/g, ' ').trim().slice(0, MAX_BOOKMARK_LABEL)
  return t ? t : undefined
}

/** Adds a bookmark at a character position. Positions are never page numbers, so they survive resizing. */
export async function addBookmark(
  database: BoundlessDatabase,
  bookId: string,
  at: { chapterIndex: number; charOffset: number; label?: string },
  now: number = Date.now(),
  id: string = crypto.randomUUID(),
): Promise<ReadingState> {
  return database.transaction('rw', database.readingState, async () => {
    const current = await getReadingState(database, bookId)
    const bookmark: Bookmark = {
      id,
      chapterIndex: Math.max(0, Math.floor(at.chapterIndex)),
      charOffset: Math.max(0, Math.floor(at.charOffset)),
      createdAt: now,
    }
    const label = cleanLabel(at.label)
    if (label) bookmark.label = label
    const next: ReadingState = { ...current, bookmarks: [...current.bookmarks, bookmark], updatedAt: now }
    await database.readingState.put(next)
    return next
  })
}

export async function removeBookmark(
  database: BoundlessDatabase,
  bookId: string,
  bookmarkId: string,
  now: number = Date.now(),
): Promise<ReadingState> {
  return database.transaction('rw', database.readingState, async () => {
    const current = await getReadingState(database, bookId)
    const bookmarks = current.bookmarks.filter((b) => b.id !== bookmarkId)
    if (bookmarks.length === current.bookmarks.length) return current
    const next: ReadingState = { ...current, bookmarks, updatedAt: now }
    await database.readingState.put(next)
    return next
  })
}

/** Bookmarks in reading order (chapter, then offset). */
export function sortBookmarks(bookmarks: readonly Bookmark[]): Bookmark[] {
  return [...bookmarks].sort((a, b) => a.chapterIndex - b.chapterIndex || a.charOffset - b.charOffset)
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

// ---------- cloud sync config (secret, local-only) ----------

export async function loadSyncConfig(database: BoundlessDatabase): Promise<SyncConfig> {
  const row = await database.kv.get(KV_KEYS.syncConfig)
  return normalizeSyncConfig(row?.value)
}

/**
 * Changes some fields of the sync config in one transaction (so "last synced" updates from a
 * running sync can never overwrite a token the owner is saving at the same moment).
 */
export async function saveSyncConfig(
  database: BoundlessDatabase,
  patch: Partial<SyncConfig>,
  now: number = Date.now(),
): Promise<SyncConfig> {
  return database.transaction('rw', database.kv, async () => {
    const current = await loadSyncConfig(database)
    const value = normalizeSyncConfig({ ...current, ...patch })
    await database.kv.put({ key: KV_KEYS.syncConfig, value, updatedAt: now })
    return value
  })
}

/** Forgets the Worker address, token and passphrase (sync goes back to "not set up"). */
export async function clearSyncConfig(database: BoundlessDatabase): Promise<void> {
  await database.kv.delete(KV_KEYS.syncConfig)
}

/**
 * Shallow-merge `patch` into the saved settings (reader defaults merge one level deeper).
 * Read-and-write happen in one transaction, so two changes made at nearly the same moment (say a theme
 * and a font picked back to back) both stick instead of the later one overwriting the earlier.
 */
export async function updateSettings(
  database: BoundlessDatabase,
  patch: Partial<Omit<AppSettings, 'reader'>> & { reader?: Partial<AppSettings['reader']> },
  now: number = Date.now(),
): Promise<AppSettings> {
  return database.transaction('rw', database.kv, async () => {
    const current = await loadSettings(database)
    return saveSettings(
      database,
      { ...current, ...patch, reader: { ...current.reader, ...patch.reader } },
      now,
    )
  })
}
