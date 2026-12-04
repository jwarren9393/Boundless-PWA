import type { BookRecord, ReadingState } from '@/models/book'
import type { LibrarySortMode } from '@/models/settings'

/**
 * Pure helpers behind the library screen: search, sort, tag filter, "Currently reading",
 * and the Author → Series bookshelf. No database or React in here, so they are easy to test.
 */

/** A book plus what we know about reading it. */
export interface LibraryItem {
  book: BookRecord
  state?: ReadingState
  /** False after restoring a backup on a new device: details are back, the file is not. */
  hasFile: boolean
}

export const UNKNOWN_AUTHOR = 'Unknown author'
export const STANDALONE = 'Standalone'

const collator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true })

function compareText(a: string, b: string): number {
  return collator.compare(a, b)
}

/** A title without its leading "The", "A" or "An", so "The Hobbit" files under H. */
export function titleSortKey(title: string): string {
  const t = title.trim()
  const m = /^(?:the|an|a)\s+(\S.*)$/i.exec(t)
  return m ? m[1] : t
}

function compareTitle(a: LibraryItem, b: LibraryItem): number {
  return compareText(titleSortKey(a.book.title), titleSortKey(b.book.title)) || compareText(a.book.title, b.book.title)
}

const NAME_SUFFIXES = new Set(['jr', 'sr', 'ii', 'iii', 'iv', 'phd', 'md'])

/**
 * What an author sorts by when you sort by last name: the first author only, "Last, First" kept as it is,
 * otherwise the last word (ignoring Jr., III and the like) moved to the front.
 * "Brandon Sanderson" → "Sanderson Brandon"; "J.R.R. Tolkien" → "Tolkien J.R.R."; "Tolkien, J.R.R." → "Tolkien J.R.R.".
 */
export function surnameSortKey(author: string): string {
  const first = (author.split(/\s*(?:&|;|\band\b)\s*/i)[0] ?? author).trim()
  if (first.includes(',')) return first.replace(/\s*,\s*/, ' ')
  const words = first.split(/\s+/).filter(Boolean)
  while (words.length > 1 && NAME_SUFFIXES.has(words[words.length - 1].toLowerCase().replace(/\.$/, ''))) words.pop()
  const last = words.pop() ?? first
  return `${last} ${words.join(' ')}`.trim()
}

/** A fixed pseudo-random number for (id, seed): the same seed always gives the same shuffle. */
function shuffleKey(id: string, seed: number): number {
  let h = (2166136261 ^ seed) >>> 0
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619)
  h ^= h >>> 13
  h = Math.imul(h, 0x5bd1e995)
  h ^= h >>> 15
  return h >>> 0
}
export function progressOf(item: LibraryItem): number {
  return item.state?.progress ?? 0
}

/** Started but not finished. */
export function isCurrentlyReading(item: LibraryItem): boolean {
  const p = progressOf(item)
  return p > 0 && p < 1
}

/** Case-insensitive match against title, author or series. Every word you type must match somewhere. */
export function filterByQuery(items: readonly LibraryItem[], query: string): LibraryItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  if (words.length === 0) return [...items]
  return items.filter(({ book }) => {
    const haystack = `${book.title}\n${book.author ?? ''}\n${book.series ?? ''}`.toLowerCase()
    return words.every((w) => haystack.includes(w))
  })
}

/** Books in the collection `tag` (case-insensitive). `null` / blank = no filtering. */
export function filterByTag(items: readonly LibraryItem[], tag: string | null | undefined): LibraryItem[] {
  const t = tag?.trim().toLowerCase()
  if (!t) return [...items]
  return items.filter(({ book }) => book.tags.some((x) => x.toLowerCase() === t))
}

/** Every distinct collection tag in use (A→Z), spelled the way it was first saved. */
export function collectTags(items: readonly LibraryItem[]): string[] {
  const seen = new Map<string, string>()
  for (const { book } of items) for (const tag of book.tags) if (!seen.has(tag.toLowerCase())) seen.set(tag.toLowerCase(), tag)
  return [...seen.values()].sort(compareText)
}

/**
 * Sort modes. Ties always fall back to title A→Z (ignoring a leading "The"/"A"/"An"), so the order is stable.
 *  - recent: last opened first; never-opened books after those, newest added first
 *  - stale: the books you have gone longest without opening — never-opened first (oldest added first), then
 *    the ones opened longest ago
 *  - added / added-oldest: when the book came into the library
 *  - progress: most read first (finished books on top); unread: least read first (not started, then partway, then finished)
 *  - title / title-desc; author (as typed, no author last); surname (by last name, no author last)
 *  - series: by series name, books in series order, books without a series last
 *  - size / size-asc: file size (handy before "Remove files")
 *  - format: EPUB, PDF, TXT, then title
 *  - random: a shuffle; the same `seed` gives the same order, a new seed reshuffles
 */
export function sortItems(items: readonly LibraryItem[], mode: LibrarySortMode, options: { seed?: number } = {}): LibraryItem[] {
  const sorted = [...items]
  const byAuthor = (key: (author: string) => string) => (a: LibraryItem, b: LibraryItem) => {
    const aa = a.book.author?.trim()
    const ba = b.book.author?.trim()
    if (aa && ba) return compareText(key(aa), key(ba)) || compareTitle(a, b)
    if (aa) return -1
    if (ba) return 1
    return compareTitle(a, b)
  }
  switch (mode) {
    case 'recent':
      sorted.sort((a, b) => {
        const ao = a.state?.lastOpenedAt
        const bo = b.state?.lastOpenedAt
        if (ao !== undefined && bo !== undefined) return bo - ao || compareTitle(a, b)
        if (ao !== undefined) return -1
        if (bo !== undefined) return 1
        return b.book.addedAt - a.book.addedAt || compareTitle(a, b)
      })
      break
    case 'stale':
      sorted.sort((a, b) => {
        const ao = a.state?.lastOpenedAt
        const bo = b.state?.lastOpenedAt
        if (ao !== undefined && bo !== undefined) return ao - bo || compareTitle(a, b)
        if (ao !== undefined) return 1
        if (bo !== undefined) return -1
        return a.book.addedAt - b.book.addedAt || compareTitle(a, b)
      })
      break
    case 'added':
      sorted.sort((a, b) => b.book.addedAt - a.book.addedAt || compareTitle(a, b))
      break
    case 'added-oldest':
      sorted.sort((a, b) => a.book.addedAt - b.book.addedAt || compareTitle(a, b))
      break
    case 'title':
      sorted.sort(compareTitle)
      break
    case 'title-desc':
      sorted.sort((a, b) => compareTitle(b, a))
      break
    case 'author':
      sorted.sort(byAuthor((author) => author))
      break
    case 'surname':
      sorted.sort(byAuthor(surnameSortKey))
      break
    case 'series':
      sorted.sort((a, b) => {
        const as = a.book.series?.trim()
        const bs = b.book.series?.trim()
        if (as && bs) return compareText(as, bs) || compareSeriesOrder(a, b)
        if (as) return -1
        if (bs) return 1
        return compareTitle(a, b)
      })
      break
    case 'progress':
      sorted.sort((a, b) => progressOf(b) - progressOf(a) || compareTitle(a, b))
      break
    case 'unread':
      sorted.sort((a, b) => progressOf(a) - progressOf(b) || compareTitle(a, b))
      break
    case 'size':
      sorted.sort((a, b) => (b.book.fileSize ?? 0) - (a.book.fileSize ?? 0) || compareTitle(a, b))
      break
    case 'size-asc':
      sorted.sort((a, b) => (a.book.fileSize ?? 0) - (b.book.fileSize ?? 0) || compareTitle(a, b))
      break
    case 'format':
      sorted.sort((a, b) => compareText(a.book.format, b.book.format) || compareTitle(a, b))
      break
    case 'random': {
      const seed = options.seed ?? 1
      sorted.sort((a, b) => shuffleKey(a.book.id, seed) - shuffleKey(b.book.id, seed) || compareText(a.book.id, b.book.id))
      break
    }
  }
  return sorted
}
/** Search → tag filter → sort, in that order. */
export function arrangeLibrary(
  items: readonly LibraryItem[],
  options: { query: string; tag: string | null; sort: LibrarySortMode; /** Only used by the andom sort. */ seed?: number },
): LibraryItem[] {
  return sortItems(filterByTag(filterByQuery(items, options.query), options.tag), options.sort, { seed: options.seed })
}

/** "Currently reading": started, not finished, most recently opened first. */
export function currentlyReading(items: readonly LibraryItem[]): LibraryItem[] {
  return items
    .filter(isCurrentlyReading)
    .sort((a, b) => (b.state?.lastOpenedAt ?? 0) - (a.state?.lastOpenedAt ?? 0) || compareTitle(a, b))
}

export interface SeriesShelf {
  /** The series name, or `Standalone`. */
  label: string
  isStandalone: boolean
  /** In reading order: by series number, numbered books before unnumbered, then title. */
  items: LibraryItem[]
}

export interface AuthorShelf {
  author: string
  series: SeriesShelf[]
  count: number
}

function compareSeriesOrder(a: LibraryItem, b: LibraryItem): number {
  const ai = a.book.seriesIndex
  const bi = b.book.seriesIndex
  if (ai !== undefined && bi !== undefined && ai !== bi) return ai - bi
  if (ai !== undefined && bi === undefined) return -1
  if (ai === undefined && bi !== undefined) return 1
  return compareTitle(a, b)
}

/** Groups books by series (A→Z, `Standalone` last), each shelf in reading order. */
export function groupBySeries(items: readonly LibraryItem[]): SeriesShelf[] {
  const groups = new Map<string, { label: string; items: LibraryItem[] }>()
  for (const item of items) {
    const label = item.book.series?.trim() || STANDALONE
    const key = label.toLowerCase()
    const group = groups.get(key) ?? { label, items: [] }
    group.items.push(item)
    groups.set(key, group)
  }
  return [...groups.values()]
    .map((g) => ({
      label: g.label,
      isStandalone: g.label === STANDALONE && !g.items.some((i) => i.book.series?.trim()),
      items: g.items.sort(compareSeriesOrder),
    }))
    .sort((a, b) => Number(a.isStandalone) - Number(b.isStandalone) || compareText(a.label, b.label))
}

/** The bookshelf: Author (A→Z, unknown last) → Series → books by series number. */
export function groupByAuthor(items: readonly LibraryItem[]): AuthorShelf[] {
  const groups = new Map<string, { author: string; items: LibraryItem[] }>()
  for (const item of items) {
    const author = item.book.author?.trim() || UNKNOWN_AUTHOR
    const key = author.toLowerCase()
    const group = groups.get(key) ?? { author, items: [] }
    group.items.push(item)
    groups.set(key, group)
  }
  return [...groups.values()]
    .map((g) => ({ author: g.author, series: groupBySeries(g.items), count: g.items.length }))
    .sort((a, b) => {
      const au = a.author === UNKNOWN_AUTHOR
      const bu = b.author === UNKNOWN_AUTHOR
      return Number(au) - Number(bu) || compareText(a.author, b.author)
    })
}

/**
 * The first whole authors (in shelf order) that together hold at least `minCount` books, as a flat
 * list. Used to show a big bookshelf a few authors at a time without ever cutting an author's
 * row in half (the "N books" counts stay true).
 */
export function leadingAuthors(items: readonly LibraryItem[], minCount: number): LibraryItem[] {
  const out: LibraryItem[] = []
  for (const author of groupByAuthor(items)) {
    if (out.length >= minCount) break
    for (const series of author.series) out.push(...series.items)
  }
  return out
}