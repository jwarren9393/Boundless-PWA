import { useEffect, useRef, useState } from 'react'
import { MIN_QUERY_LENGTH, searchBook, type SearchMatch } from './search'
import Sheet from './Sheet'
import type { SearchableBook } from './types'
import { yieldToBrowser } from './useBookIndex'

interface Props {
  book: SearchableBook
  chapterTitle(i: number): string | undefined
  unitLabel: 'chapter' | 'page'
  /** Words of the last search, so reopening the sheet shows them again. */
  initialQuery?: string
  onQueryChange?(query: string): void
  onJump(match: SearchMatch, queryLength: number): void
  onClose(): void
  /** Wait this long after typing before searching (tests pass 0). */
  debounceMs?: number
}

export default function SearchSheet({
  book,
  chapterTitle,
  unitLabel,
  initialQuery = '',
  onQueryChange,
  onJump,
  onClose,
  debounceMs = 350,
}: Props) {
  const [query, setQuery] = useState(initialQuery)
  const [results, setResults] = useState<SearchMatch[]>([])
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  /** The query whose search has finished (so we never claim "No matches" while still waiting). */
  const [finished, setFinished] = useState('')
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    inputRef.current?.focus()
  }, [])

  useEffect(() => {
    onQueryChange?.(query)
    if (query.trim().length < MIN_QUERY_LENGTH) return
    const controller = new AbortController()
    const timer = setTimeout(() => {
      setResults([])
      setProgress({ done: 0, total: book.chapterCount })
      void searchBook(book, query, {
        signal: controller.signal,
        yieldToMain: yieldToBrowser,
        onProgress: (matches, done, total) => {
          if (controller.signal.aborted) return
          setResults(matches.slice())
          setProgress(done >= total ? null : { done, total })
        },
      }).then(() => {
        if (!controller.signal.aborted) {
          setProgress(null)
          setFinished(query)
        }
      })
    }, debounceMs)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
    // onQueryChange is a plain notifier; re-running the search for it would loop.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, book, debounceMs])

  const searching = query.trim().length >= MIN_QUERY_LENGTH
  const shownResults = searching ? results : []
  const queryLength = query.trim().length

  return (
    <Sheet title="Search in book" onClose={onClose}>
      <div className="sticky top-0 z-10 border-b border-border bg-surface p-3">
        <input
          ref={inputRef}
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search this book…"
          aria-label="Search this book"
          className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-base outline-none focus:border-accent"
        />
        <p className="mt-1.5 min-h-4 text-xs text-muted" role="status">
          {!searching
            ? `Type at least ${MIN_QUERY_LENGTH} letters.`
            : progress
              ? `Searching… ${progress.done} of ${progress.total} ${unitLabel === 'page' ? 'pages' : 'chapters'} · ${shownResults.length} found`
              : finished !== query
                ? 'Searching…'
                : results.length === 0
                ? 'No matches.'
                : `${results.length}${results.length >= 300 ? '+' : ''} match${results.length === 1 ? '' : 'es'}`}
        </p>
      </div>
      <ul>
        {shownResults.map((m, i) => (
          <li key={`${m.chapterIndex}:${m.charOffset}:${i}`}>
            <button
              type="button"
              onClick={() => onJump(m, queryLength)}
              className="block w-full border-b border-border/50 px-4 py-2.5 text-left hover:bg-panel"
            >
              <div className="truncate text-xs text-muted">
                {chapterTitle(m.chapterIndex) ?? (unitLabel === 'page' ? `Page ${m.chapterIndex + 1}` : `Section ${m.chapterIndex + 1}`)}
              </div>
              <div className="text-sm">
                {m.snippet.slice(0, m.matchStart)}
                <mark className="rounded bg-accent/30 px-0.5 text-text">{m.snippet.slice(m.matchStart, m.matchEnd)}</mark>
                {m.snippet.slice(m.matchEnd)}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
