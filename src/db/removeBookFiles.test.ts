import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from './boundlessDb'
import { attachBookFile, removeBookFiles, saveReadingPosition, upsertBook } from './repo'
import { freshDb, makeBook } from '@/test/helpers'

let db: BoundlessDatabase
beforeEach(async () => {
  db = await freshDb()
})

async function addFullBook(id: string, fileText = 'file') {
  await upsertBook(db, makeBook(id))
  await saveReadingPosition(db, id, { chapterIndex: 1, charOffset: 5, progress: 0.1 })
  await db.bookFiles.put({ bookId: id, blob: new Blob([fileText]) })
  await db.covers.put({ bookId: id, blob: new Blob(['cover']) })
}

describe('removeBookFiles', () => {
  it('removes only the files and reports how many and how much space it freed', async () => {
    await addFullBook('a', '12345')
    await addFullBook('b', '123')
    await addFullBook('c', 'untouched')

    const result = await removeBookFiles(db, ['a', 'b'])

    expect(result).toEqual({ removed: 2, bytes: 8 })
    expect(await db.bookFiles.toCollection().primaryKeys()).toEqual(['c'])
  })

  it('keeps the books, covers, reading progress and collections, and writes no tombstones', async () => {
    await addFullBook('a')
    const before = await db.books.get('a')

    await removeBookFiles(db, ['a'])

    expect(await db.books.get('a')).toEqual(before) // not even updatedAt changes: nothing to sync
    expect(await db.covers.get('a')).toBeDefined()
    expect((await db.readingState.get('a'))?.progress).toBe(0.1)
    expect(await db.tombstones.count()).toBe(0)
  })

  it('skips books that have no file and ids that do not exist', async () => {
    await addFullBook('a', 'xx')
    await db.bookFiles.delete('a')
    await addFullBook('b', 'yyy')

    expect(await removeBookFiles(db, ['a', 'ghost', 'b'])).toEqual({ removed: 1, bytes: 3 })
  })

  it('works in small batches, reports progress, and handles a big list', async () => {
    const ids = Array.from({ length: 60 }, (_, i) => `book-${i}`)
    for (const id of ids) await addFullBook(id, 'abcd')

    const progress: [number, number][] = []
    const result = await removeBookFiles(db, ids, { batchSize: 25, onProgress: (done, total) => progress.push([done, total]) })

    expect(progress).toEqual([
      [0, 60],
      [25, 60],
      [50, 60],
      [60, 60],
    ])
    expect(result).toEqual({ removed: 60, bytes: 240 })
    expect(await db.bookFiles.count()).toBe(0)
    expect(await db.books.count()).toBe(60)
  })

  it('does nothing for an empty list, and ignores repeated ids', async () => {
    await addFullBook('a', 'xx')
    expect(await removeBookFiles(db, [])).toEqual({ removed: 0, bytes: 0 })
    expect(await removeBookFiles(db, ['a', 'a'])).toEqual({ removed: 1, bytes: 2 })
  })

  it('adding the file back later re-attaches it to the same book and progress', async () => {
    await addFullBook('a')
    await removeBookFiles(db, ['a'])
    expect(await db.bookFiles.get('a')).toBeUndefined()

    await attachBookFile(db, 'a', new Blob(['file again']))

    expect(await db.bookFiles.get('a')).toBeDefined()
    expect((await db.readingState.get('a'))?.charOffset).toBe(5)
  })
})
