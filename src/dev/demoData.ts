import type { BoundlessDatabase } from '@/db/boundlessDb'
import { saveReadingPosition, upsertBook } from '@/db/repo'
import { mergeSnapshots } from '@/library/merge'
import { applySnapshot, emptySnapshot, readSnapshot, type LibrarySnapshot } from '@/library/snapshot'
import type { BookRecord } from '@/models/book'

/**
 * Metadata-only sample books for trying the app before real import exists
 * (shown in Settings → Developer, dev builds only). No files are attached, so
 * they appear as "File missing", exactly like books after a fresh-device restore.
 */
export async function addDemoBooks(database: BoundlessDatabase, now: number = Date.now()): Promise<void> {
  const samples: Omit<BookRecord, 'addedAt' | 'updatedAt'>[] = [
    { id: 'demo-silmarillion', title: 'The Silmarillion', author: 'J.R.R. Tolkien', series: 'Middle-earth', seriesIndex: 1, format: 'epub', fileName: 'silmarillion.epub', fileSize: 1_200_000, tags: ['Fantasy', 'Classics'] },
    { id: 'demo-way-of-kings', title: 'The Way of Kings', author: 'Brandon Sanderson', series: 'The Stormlight Archive', seriesIndex: 1, format: 'epub', fileName: 'way-of-kings.epub', fileSize: 3_400_000, tags: ['Fantasy'] },
    { id: 'demo-notes', title: 'Reading Notes', format: 'txt', fileName: 'notes.txt', fileSize: 24_000, tags: [] },
    { id: 'demo-manual', title: 'Field Manual', author: 'Anonymous', format: 'pdf', fileName: 'manual.pdf', fileSize: 8_000_000, tags: ['Reference'] },
  ]
  for (const [i, sample] of samples.entries()) {
    await upsertBook(database, { ...sample, addedAt: now - i * 1000, updatedAt: now }, now)
  }
  await saveReadingPosition(database, 'demo-silmarillion', { chapterIndex: 3, charOffset: 1200, progress: 0.18 }, now)
  await saveReadingPosition(database, 'demo-way-of-kings', { chapterIndex: 10, charOffset: 400, progress: 0.42 }, now)
}

const BULK_PREFIX = 'bulk-'
const FIRST = ['Ada', 'Brandon', 'Clara', 'Dmitri', 'Elena', 'Farid', 'Greta', 'Hiro', 'Ines', 'Jonas', 'Keiko', 'Luca', 'Mara', 'Nils', 'Olga']
const LAST = ['Archer', 'Bellamy', 'Castellan', 'Drummond', 'Eriksen', 'Fontaine', 'Garrison', 'Holloway', 'Ibarra', 'Janssen']
const TAGS = ['Fantasy', 'SciFi', 'Classics', 'Reference', 'History', 'Mystery']

/** Builds `count` fake books (grouped into series, spread over authors, some in progress). Pure, so it can be tested. */
export function makeBulkLibrary(count: number, now: number): LibrarySnapshot {
  const snapshot = emptySnapshot()
  for (let i = 0; i < count; i++) {
    const author = `${FIRST[i % FIRST.length]} ${LAST[Math.floor(i / FIRST.length) % LAST.length]}`
    const inSeries = i % 3 !== 0
    const id = `${BULK_PREFIX}${i}`
    snapshot.books.push({
      id,
      title: `Test Book ${i + 1}: ${LAST[(i * 7) % LAST.length]} and the ${FIRST[(i * 3) % FIRST.length]} Affair`,
      author,
      ...(inSeries ? { series: `${LAST[Math.floor(i / 5) % LAST.length]} Saga ${Math.floor(i / 40)}`, seriesIndex: (i % 5) + 1 } : {}),
      format: i % 10 === 0 ? 'pdf' : i % 7 === 0 ? 'txt' : 'epub',
      fileName: `${id}.epub`,
      fileSize: 200_000 + (i % 50) * 10_000,
      tags: i % 4 === 0 ? [TAGS[i % TAGS.length]] : [],
      addedAt: now - i * 1000,
      updatedAt: now,
    })
    if (i % 25 === 0) {
      snapshot.readingState.push({
        bookId: id,
        chapterIndex: 2,
        charOffset: 100,
        progress: ((i / 25) % 9) / 10 + 0.05,
        lastOpenedAt: now - i * 500,
        bookmarks: [],
        updatedAt: now,
      })
    }
  }
  return snapshot
}

/** Dev only: adds `count` metadata-only test books, to check how the library copes with a big collection. */
export async function addBulkDemoBooks(database: BoundlessDatabase, count: number, now: number = Date.now()): Promise<void> {
  const local = await readSnapshot(database)
  await applySnapshot(database, mergeSnapshots(local, makeBulkLibrary(count, now)))
}

/** Dev only: removes every book added by `addBulkDemoBooks` (and their progress). */
export async function removeBulkDemoBooks(database: BoundlessDatabase): Promise<void> {
  const local = await readSnapshot(database)
  const keep = (id: string) => !id.startsWith(BULK_PREFIX)
  await applySnapshot(database, {
    ...local,
    books: local.books.filter((b) => keep(b.id)),
    readingState: local.readingState.filter((s) => keep(s.bookId)),
    tombstones: local.tombstones.filter((t) => keep(t.bookId)),
  })
}
