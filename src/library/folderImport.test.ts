// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import {
  candidatesFromDirectoryHandle,
  candidatesFromEntries,
  candidatesFromFiles,
  candidatesFromFolderInput,
  dragHasFiles,
} from './folderImport'

const file = (name: string) => new File(['x'], name)
const withPath = (name: string, webkitRelativePath: string) => Object.defineProperty(file(name), 'webkitRelativePath', { value: webkitRelativePath })

describe('candidatesFromFiles', () => {
  it('keeps EPUB / TXT / PDF and counts the rest as skipped', () => {
    const r = candidatesFromFiles([file('a.epub'), file('b.TXT'), file('c.pdf'), file('d.cbz'), file('e.jpg')])
    expect(r.candidates.map((c) => c.file.name)).toEqual(['a.epub', 'b.TXT', 'c.pdf'])
    expect(r.skipped).toBe(2)
    expect(r.candidates.every((c) => c.relativePath === undefined)).toBe(true)
  })
})

describe('candidatesFromFolderInput (webkitdirectory)', () => {
  it('drops the picked folder name and keeps the path inside it', () => {
    const r = candidatesFromFolderInput([
      withPath('01 - A.epub', 'Library/Brandon Sanderson/Mistborn/01 - A.epub'),
      withPath('B.txt', 'Library/B.txt'),
    ])
    expect(r.candidates.map((c) => c.relativePath)).toEqual(['Brandon Sanderson/Mistborn/01 - A.epub', 'B.txt'])
  })
  it('ignores hidden files and folders', () => {
    const r = candidatesFromFolderInput([withPath('.DS_Store', 'Library/.DS_Store'), withPath('a.epub', 'Library/.cache/a.epub'), withPath('b.epub', 'Library/b.epub')])
    expect(r.candidates.map((c) => c.file.name)).toEqual(['b.epub'])
  })
  it('counts non-book files as skipped', () => {
    const r = candidatesFromFolderInput([withPath('cover.jpg', 'Library/A/cover.jpg'), withPath('a.epub', 'Library/A/a.epub')])
    expect(r.skipped).toBe(1)
    expect(r.candidates).toHaveLength(1)
  })
})

// ---- File System Access API: a fake directory tree ----
type Node = { kind: 'file'; name: string; getFile(): Promise<File> } | { kind: 'directory'; name: string; values(): AsyncIterable<Node> }
const fileNode = (name: string): Node => ({ kind: 'file', name, getFile: async () => file(name) })
const dirNode = (name: string, children: Node[]): Node => ({
  kind: 'directory',
  name,
  async *values() {
    for (const c of children) yield c
  },
})

describe('candidatesFromDirectoryHandle', () => {
  it('walks sub-folders and builds paths relative to the picked folder', async () => {
    const root = dirNode('Library', [
      dirNode('Tolkien', [dirNode('Middle-earth', [fileNode('01 - The Hobbit.epub')]), fileNode('notes.docx')]),
      fileNode('Loose.pdf'),
      dirNode('.hidden', [fileNode('secret.epub')]),
    ])
    const r = await candidatesFromDirectoryHandle(root as Parameters<typeof candidatesFromDirectoryHandle>[0])
    expect(r.candidates.map((c) => c.relativePath).sort()).toEqual(['Loose.pdf', 'Tolkien/Middle-earth/01 - The Hobbit.epub'])
    expect(r.skipped).toBe(1)
  })
})

// ---- drag and drop: fake FileSystemEntry objects ----
interface FakeEntry {
  isFile: boolean
  isDirectory: boolean
  name: string
  file?: (ok: (f: File) => void) => void
  createReader?: () => { readEntries(ok: (e: FakeEntry[]) => void): void }
}
const fileEntry = (name: string): FakeEntry => ({ isFile: true, isDirectory: false, name, file: (ok) => ok(file(name)) })
/** Returns children in chunks of `chunk` (like browsers do) and then an empty list. */
const dirEntry = (name: string, children: FakeEntry[], chunk = 2): FakeEntry => ({
  isFile: false,
  isDirectory: true,
  name,
  createReader() {
    let at = 0
    return {
      readEntries(ok) {
        const batch = children.slice(at, at + chunk)
        at += chunk
        ok(batch)
      },
    }
  },
})

describe('candidatesFromEntries (drag and drop)', () => {
  it('gives loose files no folder path', async () => {
    const r = await candidatesFromEntries([fileEntry('a.epub'), fileEntry('b.jpg')])
    expect(r.candidates).toHaveLength(1)
    expect(r.candidates[0].relativePath).toBeUndefined()
    expect(r.skipped).toBe(1)
  })
  it('reads a dropped folder fully, even when the browser returns entries in several chunks', async () => {
    const dropped = dirEntry('Library', [
      fileEntry('a.epub'),
      fileEntry('b.epub'),
      fileEntry('c.epub'),
      dirEntry('Author', [dirEntry('Series', [fileEntry('01 - x.epub'), fileEntry('02 - y.epub'), fileEntry('03 - z.epub')])]),
    ])
    const r = await candidatesFromEntries([dropped])
    expect(r.candidates.map((c) => c.relativePath ?? c.file.name).sort()).toEqual([
      'Author/Series/01 - x.epub',
      'Author/Series/02 - y.epub',
      'Author/Series/03 - z.epub',
      'a.epub',
      'b.epub',
      'c.epub',
    ])
  })
})

describe('dragHasFiles', () => {
  it('only reacts to drags that carry files', () => {
    expect(dragHasFiles({ types: ['Files'] } as unknown as DataTransfer)).toBe(true)
    expect(dragHasFiles({ types: ['text/plain'] } as unknown as DataTransfer)).toBe(false)
    expect(dragHasFiles(null)).toBe(false)
  })
})
