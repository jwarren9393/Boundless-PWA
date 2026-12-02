import { clampProgress, BOOK_FORMATS, normalizeTags, type BookFormat, type BookRecord, type Bookmark, type ReadingState, type Tombstone } from '@/models/book'
import { normalizeSettings } from '@/models/settings'
import type { LibrarySnapshot, SettingsRecord } from '@/library/snapshot'

/** Marker written into every backup file so we can reject random JSON. */
export const BACKUP_FORMAT = 'boundless-pwa-backup'
/**
 * Bump when the file layout changes in a way old readers can't understand.
 * Add a migration step in `parseBackup` for each older version we still accept.
 */
export const BACKUP_VERSION = 1

export interface BackupFile {
  format: typeof BACKUP_FORMAT
  version: number
  /** ISO-8601 timestamp. */
  exportedAt: string
  appVersion: string
  data: LibrarySnapshot
}

/** A problem that makes the whole file unusable. Message is safe to show the user. */
export class BackupError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BackupError'
  }
}

export interface ParsedBackup {
  backup: BackupFile
  /** Individual records that were skipped or repaired. Shown as a note, not an error. */
  warnings: string[]
}

/**
 * Reads backup text and returns a clean, validated backup.
 *
 * Be strict about the *envelope* (is this a Boundless backup? is the version
 * supported?) and forgiving about *records* (skip a broken book instead of
 * refusing the whole file). Only known fields are copied, so junk or secrets
 * hiding in a hand-edited file can never reach the database.
 */
export function parseBackup(text: string): ParsedBackup {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new BackupError('This file is not valid JSON, so it cannot be a Boundless backup.')
  }
  if (!isObject(raw) || raw.format !== BACKUP_FORMAT) {
    throw new BackupError('This does not look like a Boundless backup file.')
  }
  const version = raw.version
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new BackupError('This backup has no valid version number.')
  }
  if (version > BACKUP_VERSION) {
    throw new BackupError(
      `This backup was made by a newer version of Boundless (backup format ${version}). Update the app and try again.`,
    )
  }
  if (!isObject(raw.data)) {
    throw new BackupError('This backup file has no data section.')
  }

  // (Future: `if (version === 1) data = migrateV1toV2(data)` goes here.)

  const warnings: string[] = []
  const data = raw.data
  const books = sanitizeBooks(data.books, warnings)
  const bookIds = new Set(books.map((b) => b.id))
  const allStates = sanitizeReadingState(data.readingState, warnings)
  const readingState = allStates.filter((s) => bookIds.has(s.bookId))
  if (readingState.length < allStates.length) {
    warnings.push(`${allStates.length - readingState.length} progress entries for unknown books were skipped.`)
  }
  const snapshot: LibrarySnapshot = {
    books,
    readingState,
    tombstones: sanitizeTombstones(data.tombstones, warnings),
    settings: sanitizeSettings(data.settings),
  }

  return {
    backup: {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: typeof raw.exportedAt === 'string' ? raw.exportedAt : '',
      appVersion: typeof raw.appVersion === 'string' ? raw.appVersion : '',
      data: snapshot,
    },
    warnings,
  }
}

// ---------- record sanitizers ----------

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function str(v: unknown): string | undefined {
  if (typeof v !== 'string') return undefined
  const t = v.trim()
  return t === '' ? undefined : t
}

function num(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

function nonNegInt(v: unknown): number {
  const n = num(v)
  return n === undefined ? 0 : Math.max(0, Math.floor(n))
}

function asArray(v: unknown, label: string, warnings: string[]): unknown[] {
  if (v === undefined) return []
  if (!Array.isArray(v)) {
    warnings.push(`"${label}" was not a list and was ignored.`)
    return []
  }
  return v
}

/** Keeps the entry with the highest `stamp` when the file repeats an id. */
function dedupe<T>(items: T[], id: (item: T) => string, stamp: (item: T) => number): T[] {
  const best = new Map<string, T>()
  for (const item of items) {
    const key = id(item)
    const current = best.get(key)
    if (!current || stamp(item) >= stamp(current)) best.set(key, item)
  }
  return [...best.values()]
}

function sanitizeBooks(value: unknown, warnings: string[]): BookRecord[] {
  const books: BookRecord[] = []
  for (const entry of asArray(value, 'books', warnings)) {
    if (!isObject(entry)) {
      warnings.push('A book entry was not an object and was skipped.')
      continue
    }
    const id = str(entry.id)
    if (!id) {
      warnings.push('A book without an id was skipped.')
      continue
    }
    const format = entry.format
    if (typeof format !== 'string' || !(BOOK_FORMATS as readonly string[]).includes(format)) {
      warnings.push(`Book "${str(entry.title) ?? id}" has an unsupported format and was skipped.`)
      continue
    }
    const addedAt = nonNegInt(entry.addedAt)
    const book: BookRecord = {
      id,
      title: str(entry.title) ?? str(entry.fileName) ?? 'Untitled',
      format: format as BookFormat,
      fileName: str(entry.fileName) ?? '',
      fileSize: nonNegInt(entry.fileSize),
      tags: normalizeTags(Array.isArray(entry.tags) ? entry.tags.filter((t): t is string => typeof t === 'string') : []),
      addedAt,
      updatedAt: num(entry.updatedAt) === undefined ? addedAt : nonNegInt(entry.updatedAt),
    }
    const author = str(entry.author)
    if (author) book.author = author
    const series = str(entry.series)
    if (series) book.series = series
    const seriesIndex = num(entry.seriesIndex)
    if (seriesIndex !== undefined && seriesIndex >= 0) book.seriesIndex = seriesIndex
    books.push(book)
  }
  return dedupe(books, (b) => b.id, (b) => b.updatedAt)
}

function sanitizeBookmarks(value: unknown): Bookmark[] {
  if (!Array.isArray(value)) return []
  const out: Bookmark[] = []
  for (const entry of value) {
    if (!isObject(entry)) continue
    const chapterIndex = nonNegInt(entry.chapterIndex)
    const charOffset = nonNegInt(entry.charOffset)
    const bookmark: Bookmark = {
      id: str(entry.id) ?? `bm-${chapterIndex}-${charOffset}`,
      chapterIndex,
      charOffset,
      createdAt: nonNegInt(entry.createdAt),
    }
    const label = str(entry.label)
    if (label) bookmark.label = label
    out.push(bookmark)
  }
  return dedupe(out, (b) => b.id, (b) => b.createdAt)
}

function sanitizeReadingState(value: unknown, warnings: string[]): ReadingState[] {
  const states: ReadingState[] = []
  for (const entry of asArray(value, 'readingState', warnings)) {
    if (!isObject(entry)) {
      warnings.push('A reading-progress entry was not an object and was skipped.')
      continue
    }
    const bookId = str(entry.bookId)
    if (!bookId) {
      warnings.push('A reading-progress entry without a book id was skipped.')
      continue
    }
    const state: ReadingState = {
      bookId,
      chapterIndex: nonNegInt(entry.chapterIndex),
      charOffset: nonNegInt(entry.charOffset),
      progress: clampProgress(num(entry.progress) ?? 0),
      bookmarks: sanitizeBookmarks(entry.bookmarks),
      updatedAt: nonNegInt(entry.updatedAt),
    }
    const lastOpenedAt = num(entry.lastOpenedAt)
    if (lastOpenedAt !== undefined) state.lastOpenedAt = Math.max(0, Math.floor(lastOpenedAt))
    states.push(state)
  }
  return dedupe(states, (s) => s.bookId, (s) => s.updatedAt)
}

function sanitizeTombstones(value: unknown, warnings: string[]): Tombstone[] {
  const out: Tombstone[] = []
  for (const entry of asArray(value, 'tombstones', warnings)) {
    if (!isObject(entry)) continue
    const bookId = str(entry.bookId)
    if (!bookId) continue
    out.push({ bookId, deletedAt: nonNegInt(entry.deletedAt) })
  }
  return dedupe(out, (t) => t.bookId, (t) => t.deletedAt)
}

function sanitizeSettings(value: unknown): SettingsRecord | null {
  if (!isObject(value)) return null
  return { value: normalizeSettings(value.value), updatedAt: nonNegInt(value.updatedAt) }
}
