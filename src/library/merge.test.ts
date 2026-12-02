import { describe, expect, it } from 'vitest'
import { mergeSnapshots, summarizeChange } from './merge'
import { emptySnapshot, type LibrarySnapshot } from './snapshot'
import { DEFAULT_SETTINGS } from '@/models/settings'
import { makeBook, makeState } from '@/test/helpers'

function snap(partial: Partial<LibrarySnapshot>): LibrarySnapshot {
  return { ...emptySnapshot(), ...partial }
}

describe('mergeSnapshots', () => {
  it('unions books that exist on only one side', () => {
    const merged = mergeSnapshots(snap({ books: [makeBook('a')] }), snap({ books: [makeBook('b')] }))
    expect(merged.books.map((b) => b.id).sort()).toEqual(['a', 'b'])
  })

  it('newer book metadata wins; ties keep the local copy', () => {
    const local = snap({ books: [makeBook('a', { title: 'Local', updatedAt: 2000 })] })
    const newer = snap({ books: [makeBook('a', { title: 'Remote', updatedAt: 3000 })] })
    const older = snap({ books: [makeBook('a', { title: 'Old', updatedAt: 1000 })] })
    const tie = snap({ books: [makeBook('a', { title: 'Tie', updatedAt: 2000 })] })
    expect(mergeSnapshots(local, newer).books[0].title).toBe('Remote')
    expect(mergeSnapshots(local, older).books[0].title).toBe('Local')
    expect(mergeSnapshots(local, tie).books[0].title).toBe('Local')
  })

  it('newer reading state (position + bookmarks) wins per book', () => {
    const bm = { id: 'b1', chapterIndex: 1, charOffset: 2, createdAt: 5 }
    const local = snap({ books: [makeBook('a')], readingState: [makeState('a', { progress: 0.2, updatedAt: 2000 })] })
    const remote = snap({
      books: [makeBook('a')],
      readingState: [makeState('a', { progress: 0.7, bookmarks: [bm], updatedAt: 3000 })],
    })
    const merged = mergeSnapshots(local, remote)
    expect(merged.readingState[0]).toMatchObject({ progress: 0.7 })
    expect(merged.readingState[0].bookmarks).toEqual([bm])
  })

  it('a deletion newer than the book removes it (and its state)', () => {
    const local = snap({ books: [makeBook('a', { updatedAt: 1000 })], readingState: [makeState('a')] })
    const remote = snap({ tombstones: [{ bookId: 'a', deletedAt: 2000 }] })
    const merged = mergeSnapshots(local, remote)
    expect(merged.books).toEqual([])
    expect(merged.readingState).toEqual([])
    expect(merged.tombstones).toEqual([{ bookId: 'a', deletedAt: 2000 }])
  })

  it('a book edited after its deletion survives and the tombstone is dropped', () => {
    const local = snap({ books: [makeBook('a', { updatedAt: 3000 })] })
    const remote = snap({ tombstones: [{ bookId: 'a', deletedAt: 2000 }] })
    const merged = mergeSnapshots(local, remote)
    expect(merged.books.map((b) => b.id)).toEqual(['a'])
    expect(merged.tombstones).toEqual([])
  })

  it('a deletion at the same instant as the last edit wins', () => {
    const local = snap({ books: [makeBook('a', { updatedAt: 2000 })] })
    const remote = snap({ tombstones: [{ bookId: 'a', deletedAt: 2000 }] })
    expect(mergeSnapshots(local, remote).books).toEqual([])
  })

  it('drops reading state for books that are not in the library', () => {
    const merged = mergeSnapshots(snap({}), snap({ readingState: [makeState('ghost')] }))
    expect(merged.readingState).toEqual([])
  })

  it('picks the newer settings record, tolerating nulls', () => {
    const a = { value: { ...DEFAULT_SETTINGS, themeMode: 'light' as const }, updatedAt: 100 }
    const b = { value: { ...DEFAULT_SETTINGS, themeMode: 'dark' as const }, updatedAt: 200 }
    expect(mergeSnapshots(snap({ settings: a }), snap({ settings: b })).settings).toEqual(b)
    expect(mergeSnapshots(snap({ settings: b }), snap({ settings: a })).settings).toEqual(b)
    expect(mergeSnapshots(snap({ settings: null }), snap({ settings: a })).settings).toEqual(a)
    expect(mergeSnapshots(snap({ settings: a }), snap({ settings: null })).settings).toEqual(a)
    expect(mergeSnapshots(snap({}), snap({})).settings).toBeNull()
  })

  it('is idempotent: merging the same data twice changes nothing', () => {
    const s = snap({ books: [makeBook('a')], readingState: [makeState('a')], tombstones: [{ bookId: 'z', deletedAt: 5 }] })
    const once = mergeSnapshots(s, s)
    expect(summarizeChange(s, once)).toEqual({
      booksAdded: 0, booksUpdated: 0, booksRemoved: 0, progressChanged: 0, settingsChanged: false,
    })
  })
})

describe('summarizeChange', () => {
  it('counts added, updated and removed books plus progress and settings', () => {
    const before = snap({
      books: [makeBook('keep'), makeBook('edit', { title: 'Old' }), makeBook('gone')],
      readingState: [makeState('keep', { progress: 0.1 })],
    })
    const after = snap({
      books: [makeBook('keep'), makeBook('edit', { title: 'New' }), makeBook('new')],
      readingState: [makeState('keep', { progress: 0.9 }), makeState('new')],
      settings: { value: DEFAULT_SETTINGS, updatedAt: 1 },
    })
    expect(summarizeChange(before, after)).toEqual({
      booksAdded: 1, booksUpdated: 1, booksRemoved: 1, progressChanged: 2, settingsChanged: true,
    })
  })

  it('ignores key order when comparing records', () => {
    const a = makeBook('a')
    const reordered = Object.fromEntries(Object.entries(a).reverse()) as typeof a
    expect(summarizeChange(snap({ books: [a] }), snap({ books: [reordered] })).booksUpdated).toBe(0)
  })
})
