import type { SearchableBook } from './types'

/** One hit in an in-book search. */
export interface SearchMatch {
  chapterIndex: number
  /** Character offset of the match inside the chapter text (0 for PDF pages). */
  charOffset: number
  /** A short piece of surrounding text. */
  snippet: string
  /** Where the matched words sit inside `snippet`. */
  matchStart: number
  matchEnd: number
}

export interface SearchOptions {
  /** Stop after this many matches (keeps the results list and memory small). */
  maxResults?: number
  /** Characters of context on each side of a match. */
  context?: number
  signal?: AbortSignal
  /** Called as each chapter is finished, so the UI can show results and progress while it runs. */
  onProgress?: (matches: SearchMatch[], chaptersDone: number, chapterCount: number) => void
  /** Lets the browser paint between chapters. Defaults to a macrotask yield. */
  yieldToMain?: () => Promise<void>
}

export const MIN_QUERY_LENGTH = 2

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/** Matches of `query` in one text (case-insensitive, literal — not a regex). */
export function findInText(
  text: string,
  query: string,
  chapterIndex: number,
  context = 40,
  limit = Infinity,
): SearchMatch[] {
  const q = query.trim().replace(/\s+/g, ' ')
  if (q.length < MIN_QUERY_LENGTH) return []
  // Treat any run of whitespace in the book as matching a single space in the query.
  const pattern = new RegExp(escapeRegExp(q).replace(/ /g, '\\s+'), 'giu')
  const out: SearchMatch[] = []
  let m: RegExpExecArray | null
  while ((m = pattern.exec(text)) && out.length < limit) {
    if (m[0].length === 0) {
      pattern.lastIndex++
      continue
    }
    const from = Math.max(0, m.index - context)
    const to = Math.min(text.length, m.index + m[0].length + context)
    const before = text.slice(from, m.index).replace(/\s+/g, ' ')
    const hit = m[0].replace(/\s+/g, ' ')
    const after = text.slice(m.index + m[0].length, to).replace(/\s+/g, ' ')
    const lead = from > 0 ? '…' : ''
    const tail = to < text.length ? '…' : ''
    const snippet = `${lead}${before}${hit}${after}${tail}`
    out.push({
      chapterIndex,
      charOffset: m.index,
      snippet,
      matchStart: lead.length + before.length,
      matchEnd: lead.length + before.length + hit.length,
    })
  }
  return out
}

const defaultYield = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

/** Searches every chapter in order, yielding between chapters so the UI never freezes. */
export async function searchBook(book: SearchableBook, query: string, opts: SearchOptions = {}): Promise<SearchMatch[]> {
  const { maxResults = 300, context = 40, signal, onProgress, yieldToMain = defaultYield } = opts
  const matches: SearchMatch[] = []
  if (query.trim().length < MIN_QUERY_LENGTH) return matches
  for (let i = 0; i < book.chapterCount; i++) {
    if (signal?.aborted) return matches
    const text = await book.getText(i)
    if (signal?.aborted) return matches
    matches.push(...findInText(text, query, i, context, maxResults - matches.length))
    onProgress?.(matches, i + 1, book.chapterCount)
    if (matches.length >= maxResults) break
    await yieldToMain()
  }
  return matches
}
