import type { BookFormat } from '@/models/book'
import type { BookMetadata } from '@/reader/types'

/**
 * Working out a book's title / author / series when it is imported.
 *
 * Sources, best first (same rules as the Flutter app):
 *   1. what the file says about itself (EPUB OPF incl. Calibre series, PDF info)
 *   2. the folder it was in, for folder imports:  Author / Series / file
 *   3. the file name:  `Title - Author.ext`, `01 - Title - Author.ext`, `01 - Title.ext`
 */

export interface ImportMetadata {
  title: string
  author?: string
  series?: string
  seriesIndex?: number
}

/** Folder names that mean "not part of a series". */
const STANDALONE_FOLDERS = new Set(['standalone', 'standalone works', 'standalones', 'stand-alone'])

export function isStandaloneFolder(name: string): boolean {
  return STANDALONE_FOLDERS.has(name.trim().toLowerCase())
}

export function supportedFormat(fileName: string): BookFormat | undefined {
  const ext = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase()
  if (ext === 'epub') return 'epub'
  if (ext === 'txt' || ext === 'text') return 'txt'
  if (ext === 'pdf') return 'pdf'
  return undefined
}

/** "C:\books\Dune.txt" or "a/b/Dune.txt" → "Dune" (dot-files have no usable name). */
export function baseNameWithoutExtension(path: string): string {
  const name = path.replace(/^.*[\\/]/, '')
  const dot = name.lastIndexOf('.')
  if (dot < 0) return name.trim()
  if (dot === 0) return ''
  return name.slice(0, dot).trim()
}

function tidy(s: string): string {
  return s.replace(/_+/g, ' ').replace(/\s+/g, ' ').trim()
}

export interface FileNameParts {
  /** Everything after a leading series number, with no author split. */
  fullTitle: string
  /** `fullTitle` minus a trailing " - Author" part. */
  title: string
  author?: string
  seriesIndex?: number
}

const SEPARATOR = /\s+[-–—]\s+/
/** "01 - Title", "2.5 - Title", "03. Title", "7) Title"  (1–3 digit number, then a separator). */
const LEADING_NUMBER = /^(\d{1,3}(?:\.\d+)?)\s*(?:[-–—]\s*|[.)]\s+)(\S.*)$/

/** Splits a file name into title / author / series number. */
export function parseFileName(path: string): FileNameParts {
  let base = tidy(baseNameWithoutExtension(path))
  if (!base) return { fullTitle: 'Untitled', title: 'Untitled' }

  let seriesIndex: number | undefined
  const numbered = LEADING_NUMBER.exec(base)
  if (numbered) {
    const n = Number(numbered[1])
    if (Number.isFinite(n) && n > 0) {
      seriesIndex = n
      base = numbered[2].trim()
    }
  }
  const parts = base.split(SEPARATOR).map((p) => p.trim()).filter(Boolean)
  const fullTitle = base.replace(/\s+/g, ' ')
  if (parts.length >= 2) {
    const author = parts[parts.length - 1]
    const title = parts.slice(0, -1).join(' - ')
    return { fullTitle, title, author, ...(seriesIndex !== undefined ? { seriesIndex } : {}) }
  }
  return { fullTitle, title: fullTitle, ...(seriesIndex !== undefined ? { seriesIndex } : {}) }
}

export interface PathParts {
  author?: string
  series?: string
}

/**
 * Folder metadata. `relativePath` is the path **inside the folder you picked** (the picked folder's
 * own name is not part of it): `Author/Series/Book.epub`, `Author/Book.epub` or `Book.epub`.
 */
export function parsePathMetadata(relativePath: string | undefined): PathParts {
  if (!relativePath) return {}
  const segments = relativePath.split(/[\\/]+/).map((s) => s.trim()).filter(Boolean)
  if (segments.length < 2) return {}
  const author = segments[0]
  if (segments.length === 2) return { author }
  const seriesFolder = segments[1]
  return { author, ...(isStandaloneFolder(seriesFolder) ? {} : { series: seriesFolder }) }
}

function sameName(a: string, b: string): boolean {
  const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()
  const x = norm(a)
  const y = norm(b)
  return x === y || x.includes(y) || y.includes(x)
}

function clean(value: string | undefined): string | undefined {
  const t = value?.replace(/\s+/g, ' ').trim()
  return t ? t : undefined
}

export interface ResolveInput {
  /** Name of the file (or its path). */
  fileName: string
  /** Path inside the picked folder, for folder imports. */
  relativePath?: string
  /** What the file itself says (EPUB OPF / PDF info). */
  embedded?: BookMetadata
}

/** Combines embedded metadata, folder path and file name into the record's title/author/series. */
export function resolveImportMetadata(input: ResolveInput): ImportMetadata {
  const embedded = input.embedded ?? {}
  const fromPath = parsePathMetadata(input.relativePath)
  const fromName = parseFileName(input.fileName)

  const author = clean(embedded.author) ?? clean(fromPath.author) ?? clean(fromName.author)

  // "Title - Subtitle.epub" inside "Some Author/": the part after " - " is not the author, so keep it in the title.
  const knownAuthor = clean(embedded.author) ?? clean(fromPath.author)
  const nameAuthorIsReal = !fromName.author || !knownAuthor || sameName(fromName.author, knownAuthor)
  const nameTitle = nameAuthorIsReal ? fromName.title : fromName.fullTitle

  const title = clean(embedded.title) ?? clean(nameTitle) ?? 'Untitled'
  const series = clean(embedded.series) ?? clean(fromPath.series)
  const seriesIndex = embedded.seriesIndex ?? fromName.seriesIndex

  return {
    title,
    ...(author ? { author } : {}),
    ...(series ? { series } : {}),
    ...(seriesIndex !== undefined ? { seriesIndex } : {}),
  }
}

/** `#3`, `#2.5` (or `undefined`). */
export function formatSeriesOrder(index: number | undefined): string | undefined {
  if (index === undefined || !Number.isFinite(index)) return undefined
  return `#${Number.isInteger(index) ? index : String(Number(index.toFixed(2)))}`
}
