import type { BookRecord, ReadingState, Tombstone } from '@/models/book'
import type { LibrarySnapshot, SettingsRecord } from './snapshot'

/**
 * Combine two copies of the library (this device + a backup file, or this
 * device + another device via cloud sync) into one.
 *
 * Plain-English rules ("newest edit wins", per item):
 *  1. Each book: the copy with the later `updatedAt` wins. Tie → keep local.
 *  2. Each book's reading state (position + bookmarks): later `updatedAt` wins.
 *  3. Deletions are remembered as tombstones. A book stays deleted if the
 *     deletion happened at or after its last edit; if it was edited/re-added
 *     AFTER the deletion, the book survives and the tombstone is dropped.
 *  4. Settings: the later `updatedAt` wins as a whole.
 *
 * Pure function: no database, no clock. Easy to test and reuse for R2 sync.
 */
export function mergeSnapshots(local: LibrarySnapshot, incoming: LibrarySnapshot): LibrarySnapshot {
  // --- tombstones: keep the latest deletion time per book
  const deletedAt = new Map<string, number>()
  for (const t of [...local.tombstones, ...incoming.tombstones]) {
    deletedAt.set(t.bookId, Math.max(deletedAt.get(t.bookId) ?? 0, t.deletedAt))
  }

  // --- books
  const books = new Map<string, BookRecord>()
  for (const b of local.books) books.set(b.id, b)
  for (const b of incoming.books) {
    const mine = books.get(b.id)
    if (!mine || b.updatedAt > mine.updatedAt) books.set(b.id, b)
  }

  const tombstones: Tombstone[] = []
  for (const [bookId, when] of deletedAt) {
    const book = books.get(bookId)
    if (book && book.updatedAt > when) continue // edited after deletion → book lives, drop tombstone
    books.delete(bookId)
    tombstones.push({ bookId, deletedAt: when })
  }

  // --- reading state (only for books that still exist)
  const states = new Map<string, ReadingState>()
  for (const s of local.readingState) states.set(s.bookId, s)
  for (const s of incoming.readingState) {
    const mine = states.get(s.bookId)
    if (!mine || s.updatedAt > mine.updatedAt) states.set(s.bookId, s)
  }
  for (const id of [...states.keys()]) if (!books.has(id)) states.delete(id)

  return {
    books: [...books.values()],
    readingState: [...states.values()],
    tombstones,
    settings: newerSettings(local.settings, incoming.settings),
  }
}

function newerSettings(a: SettingsRecord | null, b: SettingsRecord | null): SettingsRecord | null {
  if (!a) return b
  if (!b) return a
  return b.updatedAt > a.updatedAt ? b : a
}

/** Counts shown to the user after (or before) an import. */
export interface ChangeSummary {
  booksAdded: number
  booksUpdated: number
  booksRemoved: number
  /** Reading-state rows that are new or changed. */
  progressChanged: number
  settingsChanged: boolean
}

/** Describes what changing the library from `before` to `after` would do. */
export function summarizeChange(before: LibrarySnapshot, after: LibrarySnapshot): ChangeSummary {
  const beforeBooks = new Map(before.books.map((b) => [b.id, b]))
  const afterIds = new Set(after.books.map((b) => b.id))

  let booksAdded = 0
  let booksUpdated = 0
  for (const b of after.books) {
    const old = beforeBooks.get(b.id)
    if (!old) booksAdded++
    else if (stableStringify(old) !== stableStringify(b)) booksUpdated++
  }
  const booksRemoved = before.books.filter((b) => !afterIds.has(b.id)).length

  const beforeStates = new Map(before.readingState.map((s) => [s.bookId, s]))
  let progressChanged = 0
  for (const s of after.readingState) {
    const old = beforeStates.get(s.bookId)
    if (!old || stableStringify(old) !== stableStringify(s)) progressChanged++
  }

  const settingsChanged =
    after.settings !== null &&
    (before.settings === null || stableStringify(before.settings) !== stableStringify(after.settings))

  return { booksAdded, booksUpdated, booksRemoved, progressChanged, settingsChanged }
}

/**
 * True when two snapshots hold exactly the same information (order of books, keys inside records
 * and so on do not matter). Sync uses it to skip downloads/uploads that would change nothing.
 */
export function snapshotsEqual(a: LibrarySnapshot, b: LibrarySnapshot): boolean {
  const canon = (s: LibrarySnapshot) =>
    stableStringify({
      books: [...s.books].sort((x, y) => (x.id < y.id ? -1 : 1)),
      readingState: [...s.readingState].sort((x, y) => (x.bookId < y.bookId ? -1 : 1)),
      tombstones: [...s.tombstones].sort((x, y) => (x.bookId < y.bookId ? -1 : 1)),
      settings: s.settings,
    })
  return canon(a) === canon(b)
}

/** JSON.stringify with sorted keys, so equal objects compare equal regardless of key order. */
function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      return Object.fromEntries(Object.entries(v as Record<string, unknown>).sort(([a], [b]) => (a < b ? -1 : 1)))
    }
    return v
  })
}
