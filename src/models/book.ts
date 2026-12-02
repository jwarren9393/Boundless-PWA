/**
 * Book-related data shapes.
 *
 * Design note (the big difference from the Flutter app): reading position is
 * stored as **chapter index + character offset**, not "page N" or pixels.
 * Page counts change with font size / window size, but a character offset in a
 * chapter never does — so progress survives resizing, rotating, and syncing
 * between a phone and a desktop.
 */

export type BookFormat = 'epub' | 'txt' | 'pdf'

export const BOOK_FORMATS: readonly BookFormat[] = ['epub', 'txt', 'pdf']

/** Metadata for one imported book. Small, safe to export/sync. */
export interface BookRecord {
  /**
   * Content hash of the book file (assigned at import in Phase 3).
   * Because the id comes from the file itself, re-importing the same file after
   * restoring a backup re-attaches to its old progress, tags and bookmarks.
   */
  id: string
  title: string
  author?: string
  series?: string
  /** Position inside the series (1-based). */
  seriesIndex?: number
  format: BookFormat
  fileName: string
  /** Size in bytes. */
  fileSize: number
  /** Collections the book belongs to ("Collections" in the Flutter app). */
  tags: string[]
  /** Epoch milliseconds. */
  addedAt: number
  /** Epoch milliseconds. Bumped on any metadata edit; used to resolve merges. */
  updatedAt: number
}

export interface Bookmark {
  id: string
  chapterIndex: number
  charOffset: number
  label?: string
  createdAt: number
}

/** Where the reader left off, plus bookmarks. One row per book. */
export interface ReadingState {
  bookId: string
  chapterIndex: number
  charOffset: number
  /** Overall progress 0..1 for progress bars. */
  progress: number
  lastOpenedAt?: number
  bookmarks: Bookmark[]
  /** Epoch milliseconds; newest row wins when merging two devices. */
  updatedAt: number
}

/**
 * "This book was deleted at time X." Needed so that a merge/sync does not
 * resurrect a book you deleted on another device.
 */
export interface Tombstone {
  bookId: string
  deletedAt: number
}

/**
 * Normalises a list of collection tags: trims, collapses spaces, drops blanks,
 * removes case-insensitive duplicates (first spelling wins), sorts A→Z.
 */
export function normalizeTags(tags: readonly string[]): string[] {
  const seen = new Map<string, string>()
  for (const raw of tags) {
    const tag = raw.replace(/\s+/g, ' ').trim()
    if (!tag) continue
    const key = tag.toLowerCase()
    if (!seen.has(key)) seen.set(key, tag)
  }
  return [...seen.values()].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}
