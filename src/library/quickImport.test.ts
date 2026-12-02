// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import { addBookmark, getReadingState, saveReadingPosition } from '@/db/repo'
import { buildEpub } from '@/test/epubFixture'
import { freshDb } from '@/test/helpers'
import { applySnapshot, readSnapshot } from './snapshot'
import { formatFromFileName, importBookFile, sha256Hex, titleFromFileName } from './quickImport'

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
