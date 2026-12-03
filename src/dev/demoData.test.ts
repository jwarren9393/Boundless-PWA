import { describe, expect, it } from 'vitest'
import { readSnapshot } from '@/library/snapshot'
import { freshDb } from '@/test/helpers'
import { addBulkDemoBooks, addDemoBooks, makeBulkLibrary, removeBulkDemoBooks } from './demoData'

describe('bulk test books (dev only)', () => {
  it('makes the requested number of books, with progress on some of them', () => {
    const snap = makeBulkLibrary(100, 1000)
    expect(snap.books).toHaveLength(100)
    expect(snap.readingState.length).toBeGreaterThan(0)
    expect(snap.readingState.every((s) => snap.books.some((b) => b.id === s.bookId))).toBe(true)
  })

  it('adds them to the database and removes only them', async () => {
    const db = await freshDb()
    await addDemoBooks(db)
    await addBulkDemoBooks(db, 120)
    expect((await readSnapshot(db)).books).toHaveLength(124)
    await removeBulkDemoBooks(db)
    const after = await readSnapshot(db)
    expect(after.books.map((b) => b.id).sort()).toEqual(['demo-manual', 'demo-notes', 'demo-silmarillion', 'demo-way-of-kings'])
    expect(after.readingState.every((s) => !s.bookId.startsWith('bulk-'))).toBe(true)
  })
})
