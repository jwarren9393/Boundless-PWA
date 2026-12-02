/**
 * Shared shapes for the reader engine.
 *
 * Big idea: every book is turned into **chapters**, and every chapter into
 * **blocks** (paragraphs, headings, images). A reading position is always
 * "chapter index + character offset inside that chapter's text", so it is
 * independent of font size, window size or page count.
 */

import type { BookFormat } from '@/models/book'

/** A tappable in-book link (e.g. an in-text table of contents entry). */
export interface InlineLink {
  /** Character range inside the block's `text`. */
  start: number
  end: number
  /** Chapter to jump to. */
  chapterIndex: number
  /** Element id inside that chapter (optional). */
  anchor?: string
}

export type Block =
  | { kind: 'p' | 'quote'; text: string; links?: InlineLink[]; continued?: boolean }
  | { kind: 'heading'; level: 1 | 2 | 3; text: string }
  /** `path` is the file path inside the EPUB; the reader turns it into a blob URL on demand. */
  | { kind: 'image'; path: string; alt?: string }
  | { kind: 'rule' }

export interface Chapter {
  /** From the book's table of contents / headings. Never invented ("Chapter 7"). */
  title?: string
  blocks: Block[]
  /**
   * `starts[i]` = character offset where block `i` begins in the chapter text.
   * The chapter text is every block's text joined with one "\n" (images/rules
   * contribute an empty string), so `starts[i+1] = starts[i] + length(i) + 1`.
   */
  starts: number[]
  /** Total characters in the chapter text. */
  length: number
  /** Element id → character offset (for in-book links and TOC fragments). */
  anchors: Record<string, number>
}

export interface TocEntry {
  title: string
  chapterIndex: number
  /** Element id inside the chapter; resolved to an offset when you jump. */
  anchor?: string
  /** Nesting level, 0 = top. */
  depth: number
}

export interface BookMetadata {
  title?: string
  author?: string
  series?: string
  seriesIndex?: number
}

/** A TXT or EPUB book: parsed one chapter at a time, on demand. */
export interface TextBookSource {
  kind: 'text'
  format: Exclude<BookFormat, 'pdf'>
  metadata: BookMetadata
  chapterCount: number
  /** Table of contents (may be empty — then the UI falls back to `chapterTitle`). */
  toc: TocEntry[]
  /** Title of chapter `i` if the book provides one. */
  chapterTitle(i: number): string | undefined
  getChapter(i: number): Promise<Chapter>
  /** Turns an in-book image path into something an `<img>` can show (blob URL). */
  getImageUrl(path: string): Promise<string | undefined>
  /** The cover image, if the book has one (EPUB only). Used by the library importer. */
  getCover?(): Promise<Blob | undefined>
  /** Frees object URLs and caches. */
  dispose(): void
}

export interface PdfBookSource {
  kind: 'pdf'
  format: 'pdf'
  metadata: BookMetadata
  pageCount: number
  outline: TocEntry[]
  /** Plain text of page `i` (0-based), for search. */
  getPageText(i: number): Promise<string>
  /**
   * Draws page `i` into `canvas`, scaled so it fits inside `fitWidth × fitHeight`
   * CSS pixels. Resolves to the displayed size, or `null` if cancelled.
   */
  renderPage(
    i: number,
    canvas: HTMLCanvasElement,
    fitWidth: number,
    fitHeight: number,
    signal?: AbortSignal,
  ): Promise<{ width: number; height: number } | null>
  /** The first page as a small JPEG, for the library. */
  getCover?(): Promise<Blob | undefined>
  dispose(): void
}

export type BookSource = TextBookSource | PdfBookSource

/** Where the reader is, in the book's own coordinates. */
export interface ReaderPosition {
  chapterIndex: number
  charOffset: number
}

/** Anything the search engine can look through, chapter (or PDF page) by chapter. */
export interface SearchableBook {
  chapterCount: number
  /** Plain text of chapter / page `i`. */
  getText(i: number): Promise<string>
}
