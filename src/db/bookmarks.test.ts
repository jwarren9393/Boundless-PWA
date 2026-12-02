import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import { addBookmark, getReadingState, removeBookmark, saveReadingPosition, sortBookmarks, upsertBook } from '@/db/repo'
import { buildBackup, serializeBackup } from '@/backup/backup'
import { parseBackup } from '@/backup/backupFormat'
import { normalizeSettings } from '@/models/settings'
import { freshDb, makeBook } from '@/test/helpers'

let db: BoundlessDatabase

beforeEach(async () => {
  db = await freshDb()
  await upsertBook(db, makeBook('b1'), 1000)
})

describe('bookmarks (character-offset based, stored in readingState)', () => {
  it('adds bookmarks with chapter + offset and a cleaned label', async () => {
    const state = await addBookmark(db, 'b1', { chapterIndex: 3, charOffset: 1234.7, label: '  Hello   there\nfriend  ' }, 5000, 'bm-1')
    expect(state.bookmarks).toEqual([{ id: 'bm-1', chapterIndex: 3, charOffset: 1234, label: 'Hello there friend', createdAt: 5000 }])
    expect(state.updatedAt).toBe(5000)
    expect((await getReadingState(db, 'b1')).bookmarks).toHaveLength(1)
  })

  it('omits an empty label and caps a long one', async () => {
    const a = await addBookmark(db, 'b1', { chapterIndex: 0, charOffset: 0, label: '   ' }, 1, 'a')
    expect(a.bookmarks[0]).not.toHaveProperty('label')
    const b = await addBookmark(db, 'b1', { chapterIndex: 0, charOffset: 5, label: 'x'.repeat(500) }, 2, 'b')
    expect(b.bookmarks[1].label).toHaveLength(120)
  })

  it('removes a bookmark by id and ignores unknown ids', async () => {
    await addBookmark(db, 'b1', { chapterIndex: 0, charOffset: 1 }, 1, 'a')
    await addBookmark(db, 'b1', { chapterIndex: 0, charOffset: 2 }, 2, 'b')
    const afterUnknown = await removeBookmark(db, 'b1', 'nope', 3)
    expect(afterUnknown.bookmarks).toHaveLength(2)
    expect(afterUnknown.updatedAt).toBe(2) // nothing changed, so nothing was re-stamped
    const after = await removeBookmark(db, 'b1', 'a', 4)
    expect(after.bookmarks.map((b) => b.id)).toEqual(['b'])
    expect(after.updatedAt).toBe(4)
  })

  it('keeps bookmarks when the reading position is saved (and vice versa)', async () => {
    await addBookmark(db, 'b1', { chapterIndex: 2, charOffset: 50 }, 1, 'a')
    await saveReadingPosition(db, 'b1', { chapterIndex: 5, charOffset: 900, progress: 0.4 }, 2)
    const state = await getReadingState(db, 'b1')
    expect(state).toMatchObject({ chapterIndex: 5, charOffset: 900, progress: 0.4 })
    expect(state.bookmarks).toHaveLength(1)
    await addBookmark(db, 'b1', { chapterIndex: 6, charOffset: 0 }, 3, 'b')
    expect((await getReadingState(db, 'b1')).chapterIndex).toBe(5)
  })

  it('does not lose bookmarks when saves and adds race', async () => {
    await Promise.all([
      saveReadingPosition(db, 'b1', { chapterIndex: 1, charOffset: 1, progress: 0.1 }, 10),
      addBookmark(db, 'b1', { chapterIndex: 1, charOffset: 1 }, 11, 'x'),
      saveReadingPosition(db, 'b1', { chapterIndex: 2, charOffset: 2, progress: 0.2 }, 12),
      addBookmark(db, 'b1', { chapterIndex: 2, charOffset: 2 }, 13, 'y'),
    ])
    const state = await getReadingState(db, 'b1')
    expect(state.bookmarks.map((b) => b.id).sort()).toEqual(['x', 'y'])
  })

  it('sorts bookmarks in reading order', () => {
    const sorted = sortBookmarks([
      { id: 'c', chapterIndex: 2, charOffset: 0, createdAt: 1 },
      { id: 'a', chapterIndex: 0, charOffset: 50, createdAt: 3 },
      { id: 'b', chapterIndex: 0, charOffset: 5, createdAt: 2 },
    ])
    expect(sorted.map((b) => b.id)).toEqual(['b', 'a', 'c'])
  })

  it('round-trips through a JSON backup', async () => {
    await addBookmark(db, 'b1', { chapterIndex: 4, charOffset: 321, label: 'Marked' }, 7, 'keep')
    const backup = await buildBackup(db, new Date(0))
    const parsed = parseBackup(serializeBackup(backup))
    expect(parsed.backup.data.readingState[0].bookmarks).toEqual([
      { id: 'keep', chapterIndex: 4, charOffset: 321, label: 'Marked', createdAt: 7 },
    ])
  })
})

describe('reader settings', () => {
  it('adds font family and margins with safe defaults (old data still loads)', () => {
    const old = normalizeSettings({ reader: { fontSize: 20, lineHeight: 1.8, theme: 'dark' } })
    expect(old.reader).toEqual({ fontSize: 20, lineHeight: 1.8, theme: 'dark', fontFamily: 'serif', margin: 'normal' })
  })
  it('rejects unknown fonts / margins and clamps ranges', () => {
    const s = normalizeSettings({ reader: { fontFamily: 'comic-sans', margin: 'huge', fontSize: 99, lineHeight: 0.2 } })
    expect(s.reader).toMatchObject({ fontFamily: 'serif', margin: 'normal', fontSize: 32, lineHeight: 1.2 })
  })
  it('accepts every valid choice', () => {
    const s = normalizeSettings({ reader: { fontFamily: 'mono', margin: 'wide', theme: 'light' } })
    expect(s.reader).toMatchObject({ fontFamily: 'mono', margin: 'wide', theme: 'light' })
  })
})
