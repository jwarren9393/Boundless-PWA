import type { BoundlessDatabase } from '@/db/boundlessDb'
import { saveReadingPosition, upsertBook } from '@/db/repo'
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
