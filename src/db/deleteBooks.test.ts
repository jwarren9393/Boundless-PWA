import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from './boundlessDb'
import { deleteBooks, saveReadingPosition, upsertBook } from './repo'
import { freshDb, makeBook } from '@/test/helpers'

let db: BoundlessDatabase
beforeEach(async () => {
  db = await freshDb()
})

async function addFullBook(id: string) {
  await upsertBook(db, makeBook(id))
  await saveReadingPosition(db, id, { chapterIndex: 1, charOffset: 5, progress: 0.1 })
  await db.bookFiles.put({ bookId: id, blob: new Blob(['file']) })
  await db.covers.put({ bookId: id, blob: new Blob(['cover']) })
}

describe('deleteBooks', () => {
  it('removes every book with its state, file and cover, and writes a tombstone for each', async () => {
    for (const id of ['a', 'b', 'c']) await addFullBook(id)

    const count = await deleteBooks(db, ['a', 'b'], { now: 9000 })

    expect(count).toBe(2)
    expect((await db.books.toArray()).map((b) => b.id)).toEqual(['c'])
    expect(await db.readingState.count()).toBe(1)
    expect(await db.bookFiles.count()).toBe(1)
    expect(await db.covers.count()).toBe(1)
    expect((await db.tombstones.toArray()).sort((x, y) => (x.bookId < y.bookId ? -1 : 1))).toEqual([
      { bookId: 'a', deletedAt: 9000 },
      { bookId: 'b', deletedAt: 9000 },
    ])
  })

  it('works in small batches, reports progress, and clears a big library completely', async () => {
    const ids = Array.from({ length: 60 }, (_, i) => `book-${i}`)
    for (const id of ids) await addFullBook(id)

    const progress: [number, number][] = []
    await deleteBooks(db, ids, { batchSize: 25, onProgress: (done, total) => progress.push([done, total]) })

    expect(progress).toEqual([
      [0, 60],
      [25, 60],
      [50, 60],
      [60, 60],
    ])
    expect(await db.books.count()).toBe(0)
    expect(await db.bookFiles.count()).toBe(0)
    expect(await db.covers.count()).toBe(0)
    expect(await db.readingState.count()).toBe(0)
    expect(await db.tombstones.count()).toBe(60)
  })

  it('ignores repeated ids and does nothing for an empty list', async () => {
    await addFullBook('a')
    expect(await deleteBooks(db, ['a', 'a', 'a'])).toBe(1)
    expect(await db.tombstones.count()).toBe(1)
    expect(await deleteBooks(db, [])).toBe(0)
    expect(await db.tombstones.count()).toBe(1)
  })

  it('still leaves a tombstone for an id that was already gone (like deleteBook), and never touches other books', async () => {
    await addFullBook('keep')
    await deleteBooks(db, ['ghost'], { now: 5 })
    expect(await db.tombstones.get('ghost')).toEqual({ bookId: 'ghost', deletedAt: 5 })
    expect(await db.books.get('keep')).toBeDefined()
    expect(await db.bookFiles.get('keep')).toBeDefined()
  })
})
