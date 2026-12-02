import { BoundlessDatabase } from '@/db/boundlessDb'
import type { BookRecord, ReadingState } from '@/models/book'

let counter = 0

/** A brand-new, empty database (unique name per call, so tests never share data). */
export async function freshDb(): Promise<BoundlessDatabase> {
  const database = new BoundlessDatabase(`boundless_test_${Date.now()}_${counter++}`)
  await database.open()
  return database
}

export function makeBook(id: string, overrides: Partial<BookRecord> = {}): BookRecord {
  return {
    id,
    title: `Book ${id}`,
    format: 'epub',
    fileName: `${id}.epub`,
    fileSize: 1000,
    tags: [],
    addedAt: 1000,
    updatedAt: 1000,
    ...overrides,
  }
}

export function makeState(bookId: string, overrides: Partial<ReadingState> = {}): ReadingState {
  return { bookId, chapterIndex: 0, charOffset: 0, progress: 0, bookmarks: [], updatedAt: 1000, ...overrides }
}
