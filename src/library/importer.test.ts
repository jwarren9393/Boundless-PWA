// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import { addBookmark, getReadingState, saveReadingPosition } from '@/db/repo'
import { buildEpub } from '@/test/epubFixture'
import { freshDb } from '@/test/helpers'
import { applySnapshot, readSnapshot } from './snapshot'
import { TINY_PNG } from '@/test/epubFixture'
import { formatFromFileName, importBookFile, importBooks, sha256Hex, titleFromFileName, type ImportProgress } from './importer'

let db: BoundlessDatabase
beforeEach(async () => {
  db = await freshDb()
})

const txtFile = (name: string, text: string) => new File([text], name, { type: 'text/plain' })

describe('file helpers', () => {
  it('recognises supported formats by extension', () => {
    expect(formatFromFileName('a.EPUB')).toBe('epub')
    expect(formatFromFileName('notes.txt')).toBe('txt')
    expect(formatFromFileName('manual.pdf')).toBe('pdf')
    expect(formatFromFileName('comic.cbz')).toBeUndefined()
    expect(formatFromFileName('noextension')).toBeUndefined()
  })
  it('makes a readable title from a file name', () => {
    expect(titleFromFileName('the_hobbit_-_tolkien.epub')).toBe('the hobbit - tolkien')
    expect(titleFromFileName('C:\\books\\Dune.txt')).toBe('Dune')
    expect(titleFromFileName('.txt')).toBe('Untitled')
  })
  it('hashes bytes with SHA-256', async () => {
    const hex = await sha256Hex(new TextEncoder().encode('abc').buffer as ArrayBuffer)
    expect(hex).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
  })
})

describe('importBookFile', () => {
  it('adds a TXT book keyed by its content hash, with the file stored locally', async () => {
    const r = await importBookFile(db, txtFile('my_story.txt', 'CHAPTER I\n\nOnce upon a time.'), 5000)
    expect(r.status).toBe('added')
    expect(r.book).toMatchObject({ title: 'my story', format: 'txt', fileName: 'my_story.txt', tags: [], addedAt: 5000 })
    expect(r.book!.id).toHaveLength(64)
    expect(await db.bookFiles.get(r.book!.id)).toBeTruthy()
  })

  it('reads EPUB metadata (title, author, Calibre series)', async () => {
    const bytes = await buildEpub({
      title: 'Elantris',
      author: 'Brandon Sanderson',
      metadata: '<meta name="calibre:series" content="Elantris"/><meta name="calibre:series_index" content="2"/>',
      pages: [{ file: 'a.xhtml', body: `<p>${'Words. '.repeat(40)}</p>` }],
    })
    const r = await importBookFile(db, new File([bytes as BlobPart], 'whatever.epub'), 1)
    expect(r.status).toBe('added')
    expect(r.book).toMatchObject({ title: 'Elantris', author: 'Brandon Sanderson', series: 'Elantris', seriesIndex: 2, format: 'epub' })
  })

  it('skips an identical file that is already in the library', async () => {
    await importBookFile(db, txtFile('a.txt', 'same content'), 1)
    const again = await importBookFile(db, txtFile('renamed copy.txt', 'same content'), 2)
    expect(again.status).toBe('exists')
    expect(await db.books.count()).toBe(1)
  })

  it('rejects unsupported and unreadable files without saving anything', async () => {
    expect((await importBookFile(db, new File(['x'], 'comic.cbz'))).status).toBe('unsupported')
    const bad = await importBookFile(db, new File(['not a zip'], 'broken.epub'))
    expect(bad.status).toBe('error')
    expect(bad.message).toMatch(/not a valid EPUB/)
    expect(await db.books.count()).toBe(0)
    expect(await db.bookFiles.count()).toBe(0)
  })

  it('re-attaches a file to metadata restored from a backup (progress + bookmarks survive)', async () => {
    const file = txtFile('story.txt', 'CHAPTER I\n\nHello.')
    const added = await importBookFile(db, file, 1)
    const id = added.book!.id
    await saveReadingPosition(db, id, { chapterIndex: 0, charOffset: 5, progress: 0.5 }, 2)
    await addBookmark(db, id, { chapterIndex: 0, charOffset: 5, label: 'here' }, 3, 'bm')

    // Simulate a fresh device: metadata restored from a backup, but no book file.
    const snapshot = await readSnapshot(db)
    const other = await freshDb()
    await applySnapshot(other, snapshot)
    expect(await other.bookFiles.count()).toBe(0)

    const r = await importBookFile(other, file, 10)
    expect(r.status).toBe('reattached')
    expect(await other.bookFiles.get(id)).toBeTruthy()
    const state = await getReadingState(other, id)
    expect(state).toMatchObject({ charOffset: 5, progress: 0.5 })
    expect(state.bookmarks).toHaveLength(1)
  })
})

describe('metadata from folders', () => {
  it('reads Author / Series / number from the path and file name', async () => {
    const r = await importBookFile(
      db,
      { file: txtFile('02 - The Well of Ascension.txt', 'CHAPTER I\n\nText one.'), relativePath: 'Brandon Sanderson/Mistborn/02 - The Well of Ascension.txt' },
      1,
    )
    expect(r.book).toMatchObject({ title: 'The Well of Ascension', author: 'Brandon Sanderson', series: 'Mistborn', seriesIndex: 2 })
  })
  it('lets the EPUB itself win over folders', async () => {
    const bytes = await buildEpub({ title: 'Elantris', author: 'B. Sanderson', pages: [{ file: 'a.xhtml', body: `<p>${'Words. '.repeat(40)}</p>` }] })
    const r = await importBookFile(db, { file: new File([bytes as BlobPart], 'x.epub'), relativePath: 'Some Folder/Other/x.epub' }, 1)
    expect(r.book).toMatchObject({ title: 'Elantris', author: 'B. Sanderson', series: 'Other' })
  })
})

describe('covers', () => {
  async function epubWithCover(extra = '') {
    return buildEpub({
      title: 'Covered',
      metadata: `<meta name="cover" content="img0"/>${extra}`,
      pages: [{ file: 'a.xhtml', body: `<p>${'Words. '.repeat(40)}</p>` }],
      files: { 'images/cover.png': TINY_PNG },
    })
  }

  it('stores the EPUB cover image in the covers table', async () => {
    const r = await importBookFile(db, new File([(await epubWithCover()) as BlobPart], 'covered.epub'), 1)
    expect(r.status).toBe('added')
    expect(r.hasCover).toBe(true)
    const row = await db.covers.get(r.book!.id)
    expect(row?.bookId).toBe(r.book!.id) // (blob contents can't be inspected through the fake IndexedDB)
  })

  it('leaves books without artwork with no cover row', async () => {
    const r = await importBookFile(db, txtFile('plain.txt', 'CHAPTER I\n\nHello.'), 1)
    expect(r.hasCover).toBe(false)
    expect(await db.covers.count()).toBe(0)
  })

  it('brings the cover back when a restored book gets its file again', async () => {
    const file = new File([(await epubWithCover()) as BlobPart], 'covered.epub')
    const first = await importBookFile(db, file, 1)
    const snapshot = await readSnapshot(db)
    const other = await freshDb()
    await applySnapshot(other, snapshot)
    expect(await other.covers.count()).toBe(0)
    const again = await importBookFile(other, file, 2)
    expect(again.status).toBe('reattached')
    expect(await other.covers.get(first.book!.id)).toBeTruthy()
  })
})

describe('importBooks (batches)', () => {
  it('imports many files, counts every outcome and reports progress', async () => {
    const progress: ImportProgress[] = []
    const summary = await importBooks(
      db,
      [
        txtFile('one.txt', 'CHAPTER I\n\nOne.'),
        txtFile('two.txt', 'CHAPTER I\n\nTwo.'),
        txtFile('one again.txt', 'CHAPTER I\n\nOne.'), // same content as the first
        new File(['x'], 'comic.cbz'),
        new File(['not a zip'], 'broken.epub'),
      ],
      { onProgress: (p) => progress.push(p) },
    )
    expect(summary.counts).toEqual({ added: 2, reattached: 0, exists: 1, unsupported: 1, error: 1 })
    expect(summary.cancelled).toBe(false)
    expect(await db.books.count()).toBe(2)
    expect(progress[0]).toMatchObject({ done: 0, total: 5 })
    expect(progress.at(-1)).toMatchObject({ done: 5, total: 5 })
    expect(progress.some((p) => p.current === 'two.txt')).toBe(true)
  })

  it('skips duplicates that sit in different folders', async () => {
    const summary = await importBooks(db, [
      { file: txtFile('a.txt', 'CHAPTER I\n\nSame.'), relativePath: 'A/a.txt' },
      { file: txtFile('b.txt', 'CHAPTER I\n\nSame.'), relativePath: 'B/b.txt' },
    ])
    expect(summary.counts.added).toBe(1)
    expect(summary.counts.exists).toBe(1)
    expect((await db.books.toArray())[0].author).toBe('A') // the first one wins
  })

  it('stops when cancelled and keeps what was already added', async () => {
    const abort = new AbortController()
    const summary = await importBooks(
      db,
      [txtFile('1.txt', 'CHAPTER I\n\nOne.'), txtFile('2.txt', 'CHAPTER I\n\nTwo.'), txtFile('3.txt', 'CHAPTER I\n\nThree.')],
      { signal: abort.signal, onProgress: (p) => p.done === 1 && abort.abort() },
    )
    expect(summary.cancelled).toBe(true)
    expect(summary.results).toHaveLength(1)
    expect(await db.books.count()).toBe(1)
  })
})