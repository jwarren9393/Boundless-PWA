import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import { deleteBook, loadSettings, saveReadingPosition, updateSettings, upsertBook } from '@/db/repo'
import { KV_KEYS } from '@/db/schema'
import { readSnapshot } from '@/library/snapshot'
import { freshDb, makeBook } from '@/test/helpers'
import { installGlossary, parseGlossary } from '@/dictionary/glossaries'
import { backupFileName, buildBackup, previewRestore, restoreBackup, serializeBackup } from './backup'
import { BACKUP_FORMAT, BACKUP_VERSION, parseBackup } from './backupFormat'

/** Fill a database with a small but realistic library. */
async function seed(db: BoundlessDatabase) {
  await upsertBook(db, makeBook('a', { title: 'Alpha', author: 'Ann', series: 'S', seriesIndex: 2, tags: ['Fantasy', 'Epic'] }), 1000)
  await upsertBook(db, makeBook('b', { title: 'Beta', format: 'pdf' }), 1100)
  await saveReadingPosition(db, 'a', { chapterIndex: 4, charOffset: 321, progress: 0.35 }, 1200)
  const state = (await db.readingState.get('a'))!
  await db.readingState.put({
    ...state,
    bookmarks: [{ id: 'bm1', chapterIndex: 2, charOffset: 50, label: 'Great line', createdAt: 1300 }],
  })
  await updateSettings(db, { themeMode: 'dark', reader: { fontSize: 22, theme: 'sepia' } }, 1400)
}

let source: BoundlessDatabase
let target: BoundlessDatabase
beforeEach(async () => {
  source = await freshDb()
  target = await freshDb()
})

describe('export', () => {
  it('writes a versioned, readable envelope', async () => {
    await seed(source)
    const backup = await buildBackup(source, new Date('2026-12-01T12:00:00Z'))
    expect(backup.format).toBe(BACKUP_FORMAT)
    expect(backup.version).toBe(BACKUP_VERSION)
    expect(backup.exportedAt).toBe('2026-12-01T12:00:00.000Z')
    expect(backup.data.books).toHaveLength(2)
    expect(serializeBackup(backup)).toContain('\n') // pretty-printed
  })

  it('formats the file name from the local date', () => {
    expect(backupFileName(new Date(2026, 11, 1))).toBe('boundless-backup-2026-12-01.json')
    expect(backupFileName(new Date(2026, 0, 5))).toBe('boundless-backup-2026-01-05.json')
  })

  it('never includes book files, covers or sync credentials', async () => {
    await seed(source)
    await source.bookFiles.put({ bookId: 'a', blob: new Blob(['BOOK BYTES']) })
    await source.covers.put({ bookId: 'a', blob: new Blob(['COVER BYTES']) })
    await source.kv.put({
      key: KV_KEYS.syncConfig,
      value: { workerUrl: 'https://example.workers.dev', token: 'SUPER-SECRET-TOKEN', passphrase: 'hunter2' },
      updatedAt: 1,
    })
    const text = serializeBackup(await buildBackup(source))
    expect(text).not.toContain('SUPER-SECRET-TOKEN')
    expect(text).not.toContain('hunter2')
    expect(text).not.toContain('workers.dev')
    expect(text).not.toContain('BOOK BYTES')
    expect(text).not.toContain('COVER BYTES')
  })
})

describe('round trip: export → file text → parse → restore', () => {
  it('restores books, tags, progress, bookmarks and settings into an empty database', async () => {
    await seed(source)
    const text = serializeBackup(await buildBackup(source))
    const { backup, warnings } = parseBackup(text)
    expect(warnings).toEqual([])

    const summary = await restoreBackup(target, backup, 'merge')
    expect(summary).toEqual({ booksAdded: 2, booksUpdated: 0, booksRemoved: 0, progressChanged: 1, settingsChanged: true })

    expect(await readSnapshot(target)).toEqual(await readSnapshot(source))
    const a = await target.books.get('a')
    expect(a).toMatchObject({ title: 'Alpha', author: 'Ann', series: 'S', seriesIndex: 2, tags: ['Epic', 'Fantasy'] })
    expect((await target.readingState.get('a'))?.bookmarks).toEqual([
      { id: 'bm1', chapterIndex: 2, charOffset: 50, label: 'Great line', createdAt: 1300 },
    ])
  })

  it('restoring the same backup twice is a no-op the second time', async () => {
    await seed(source)
    const { backup } = parseBackup(serializeBackup(await buildBackup(source)))
    await restoreBackup(target, backup, 'merge')
    const second = await restoreBackup(target, backup, 'merge')
    expect(second).toEqual({ booksAdded: 0, booksUpdated: 0, booksRemoved: 0, progressChanged: 0, settingsChanged: false })
  })

  it('carries deletions across: a book deleted after the backup stays deleted when merging an older backup', async () => {
    await seed(source)
    const { backup } = parseBackup(serializeBackup(await buildBackup(source)))
    await restoreBackup(target, backup, 'merge')
    await deleteBook(target, 'b', 5000)
    await restoreBackup(target, backup, 'merge')
    expect(await target.books.get('b')).toBeUndefined()
    expect(await target.books.get('a')).toBeDefined()
  })
})

describe('restore modes', () => {
  async function backupOf(db: BoundlessDatabase) {
    return parseBackup(serializeBackup(await buildBackup(db))).backup
  }

  it('merge keeps local-only books and their files, and newer local edits', async () => {
    await seed(source)
    const backup = await backupOf(source)

    await upsertBook(target, makeBook('local-only', { title: 'Mine' }), 2000)
    await target.bookFiles.put({ bookId: 'local-only', blob: new Blob(['file']) })
    await upsertBook(target, makeBook('a', { title: 'Alpha (edited later)' }), 9999)

    await restoreBackup(target, backup, 'merge')

    expect((await target.books.get('local-only'))?.title).toBe('Mine')
    expect(await target.bookFiles.get('local-only')).toBeDefined()
    expect((await target.books.get('a'))?.title).toBe('Alpha (edited later)')
    expect(await target.books.get('b')).toBeDefined() // came from the backup
  })

  it('replace makes the library match the backup and removes books (and files) that are not in it', async () => {
    await seed(source)
    const backup = await backupOf(source)

    await upsertBook(target, makeBook('local-only'), 2000)
    await target.bookFiles.put({ bookId: 'local-only', blob: new Blob(['file']) })
    await target.covers.put({ bookId: 'local-only', blob: new Blob(['cover']) })
    // A file for a book that IS in the backup must survive (that's how re-attaching works).
    await target.bookFiles.put({ bookId: 'a', blob: new Blob(['keep me']) })

    const summary = await restoreBackup(target, backup, 'replace')

    expect(summary.booksRemoved).toBe(1)
    expect(await target.books.get('local-only')).toBeUndefined()
    expect(await target.bookFiles.get('local-only')).toBeUndefined()
    expect(await target.covers.get('local-only')).toBeUndefined()
    expect(await target.bookFiles.get('a')).toBeDefined()
    expect((await readSnapshot(target)).books.map((b) => b.id).sort()).toEqual(['a', 'b'])
  })

  it('replace does not wipe local settings when the backup has none', async () => {
    await updateSettings(target, { themeMode: 'light' }, 50)
    const backup = parseBackup(
      JSON.stringify({ format: BACKUP_FORMAT, version: 1, data: { books: [makeBook('x')] } }),
    ).backup
    await restoreBackup(target, backup, 'replace')
    expect((await readSnapshot(target)).settings?.value.themeMode).toBe('light')
  })

  it('preview reports exactly what restore then does, without changing anything', async () => {
    await seed(source)
    const backup = await backupOf(source)
    await upsertBook(target, makeBook('local-only'), 2000)

    const before = await readSnapshot(target)
    const previewMerge = await previewRestore(target, backup, 'merge')
    const previewReplace = await previewRestore(target, backup, 'replace')
    expect(await readSnapshot(target)).toEqual(before)

    expect(previewMerge).toMatchObject({ booksAdded: 2, booksRemoved: 0 })
    expect(previewReplace).toMatchObject({ booksAdded: 2, booksRemoved: 1 })
    expect(await restoreBackup(target, backup, 'merge')).toEqual(previewMerge)
  })

  it('a backup with a contradictory file (book + tombstone) resolves cleanly on replace', async () => {
    const backup = parseBackup(
      JSON.stringify({
        format: BACKUP_FORMAT,
        version: 1,
        data: { books: [makeBook('a', { updatedAt: 100 })], tombstones: [{ bookId: 'a', deletedAt: 500 }] },
      }),
    ).backup
    await restoreBackup(target, backup, 'replace')
    expect(await target.books.get('a')).toBeUndefined()
    expect(await target.tombstones.get('a')).toEqual({ bookId: 'a', deletedAt: 500 })
  })
})

describe('Phase 3 data stays local', () => {
  async function seedDictionaryData(db: BoundlessDatabase) {
    await installGlossary(db, parseGlossary({ id: 'tolkien', name: 'Tolkien', terms: { Ainur: 'SECRET-GLOSSARY-TEXT' } }), { bundled: true })
    await db.dictionaryWords.put({ word: 'zebra', meanings: '[{"definition":"SECRET-DICTIONARY-TEXT"}]' })
    await db.kv.put({ key: KV_KEYS.dictionaryMeta, value: { name: 'Dict', wordCount: 1, installedAt: 1 }, updatedAt: 1 })
    await db.kv.put({ key: KV_KEYS.glossaryOptOuts, value: ['cosmere'], updatedAt: 1 })
  }

  it('backups contain no glossaries, dictionary words or their settings', async () => {
    await seed(source)
    await seedDictionaryData(source)
    const text = serializeBackup(await buildBackup(source))
    expect(text).not.toContain('SECRET-GLOSSARY-TEXT')
    expect(text).not.toContain('SECRET-DICTIONARY-TEXT')
    expect(text).not.toContain('glossary-optouts')
    expect(text).not.toContain('dictionary-meta')
  })

  it('restoring a backup (even in replace mode) leaves installed glossaries and the dictionary alone', async () => {
    await seed(source)
    const backup = await buildBackup(source)
    await seedDictionaryData(target)
    await restoreBackup(target, backup, 'replace')
    expect(await target.glossaryPacks.count()).toBe(1)
    expect(await target.glossaryTerms.count()).toBe(1)
    expect(await target.dictionaryWords.count()).toBe(1)
    expect(await target.kv.get(KV_KEYS.glossaryOptOuts)).toBeTruthy()
  })

  it('remembers the chosen library view and sort order', async () => {
    await updateSettings(source, { libraryViewMode: 'bookshelf', librarySortMode: 'author' }, 5)
    await restoreBackup(target, await buildBackup(source), 'merge')
    const restored = await loadSettings(target)
    expect(restored).toMatchObject({ libraryViewMode: 'bookshelf', librarySortMode: 'author' })
  })
})