import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from './boundlessDb'
import { KV_KEYS } from './schema'
import {
  deleteBook,
  getReadingState,
  loadSettings,
  saveReadingPosition,
  setBookTags,
  updateSettings,
  upsertBook,
} from './repo'
import { DEFAULT_SETTINGS } from '@/models/settings'
import { freshDb, makeBook } from '@/test/helpers'

let db: BoundlessDatabase
beforeEach(async () => {
  db = await freshDb()
})

describe('database schema', () => {
  it('creates all expected tables', () => {
    expect(db.tables.map((t) => t.name).sort()).toEqual(
      ['bookFiles', 'books', 'covers', 'kv', 'readingState', 'tombstones'].sort(),
    )
  })

  it('can query books by tag (multi-entry index)', async () => {
    await upsertBook(db, makeBook('a', { tags: ['Fantasy', 'Epic'] }))
    await upsertBook(db, makeBook('b', { tags: ['Fantasy'] }))
    await upsertBook(db, makeBook('c', { tags: ['Reference'] }))
    const ids = (await db.books.where('tags').equals('Fantasy').primaryKeys()).sort()
    expect(ids).toEqual(['a', 'b'])
  })
})

describe('books', () => {
  it('upsert normalizes tags and stamps updatedAt', async () => {
    const saved = await upsertBook(db, makeBook('a', { tags: [' x ', 'X', 'y'] }), 5000)
    expect(saved.tags).toEqual(['x', 'y'])
    expect(saved.updatedAt).toBe(5000)
    expect((await db.books.get('a'))?.updatedAt).toBe(5000)
  })

  it('setBookTags updates tags and updatedAt', async () => {
    await upsertBook(db, makeBook('a'), 1000)
    await setBookTags(db, 'a', ['Zed', 'alpha'], 2000)
    const book = await db.books.get('a')
    expect(book?.tags).toEqual(['alpha', 'Zed'])
    expect(book?.updatedAt).toBe(2000)
  })

  it('deleteBook removes the book and its attachments and writes a tombstone', async () => {
    await upsertBook(db, makeBook('a'))
    await saveReadingPosition(db, 'a', { chapterIndex: 1, charOffset: 5, progress: 0.1 })
    await db.bookFiles.put({ bookId: 'a', blob: new Blob(['x']) })
    await db.covers.put({ bookId: 'a', blob: new Blob(['y']) })

    await deleteBook(db, 'a', 9000)

    expect(await db.books.get('a')).toBeUndefined()
    expect(await db.readingState.get('a')).toBeUndefined()
    expect(await db.bookFiles.get('a')).toBeUndefined()
    expect(await db.covers.get('a')).toBeUndefined()
    expect(await db.tombstones.get('a')).toEqual({ bookId: 'a', deletedAt: 9000 })
  })

  it('re-adding a deleted book clears its tombstone', async () => {
    await upsertBook(db, makeBook('a'), 1000)
    await deleteBook(db, 'a', 2000)
    await upsertBook(db, makeBook('a'), 3000)
    expect(await db.tombstones.get('a')).toBeUndefined()
    expect(await db.books.get('a')).toBeDefined()
  })
})

describe('reading state', () => {
  it('defaults to the start of the book', async () => {
    expect(await getReadingState(db, 'nope')).toMatchObject({ chapterIndex: 0, charOffset: 0, progress: 0, bookmarks: [] })
  })

  it('saves position (clamped) and keeps existing bookmarks', async () => {
    await db.readingState.put({
      bookId: 'a', chapterIndex: 0, charOffset: 0, progress: 0, updatedAt: 1,
      bookmarks: [{ id: 'bm1', chapterIndex: 2, charOffset: 10, createdAt: 1 }],
    })
    const saved = await saveReadingPosition(db, 'a', { chapterIndex: 4.9, charOffset: -5, progress: 3 }, 7000)
    expect(saved).toMatchObject({ chapterIndex: 4, charOffset: 0, progress: 1, lastOpenedAt: 7000, updatedAt: 7000 })
    expect(saved.bookmarks).toHaveLength(1)
  })
})

describe('settings', () => {
  it('returns defaults when nothing is saved', async () => {
    expect(await loadSettings(db)).toEqual(DEFAULT_SETTINGS)
  })

  it('merges patches, including nested reader defaults, and stores updatedAt', async () => {
    await updateSettings(db, { themeMode: 'dark' }, 100)
    const next = await updateSettings(db, { reader: { fontSize: 24 } }, 200)
    expect(next.themeMode).toBe('dark')
    expect(next.reader.fontSize).toBe(24)
    expect(next.reader.theme).toBe(DEFAULT_SETTINGS.reader.theme)
    expect((await db.kv.get(KV_KEYS.appSettings))?.updatedAt).toBe(200)
  })
})
