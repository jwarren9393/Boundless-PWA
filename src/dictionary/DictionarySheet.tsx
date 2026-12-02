import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react'
import { Link } from 'react-router-dom'
import Sheet from '@/reader/Sheet'
import type { LookupResult } from './lookup'
import { tidyDefinition, wordFromPoint } from './wordFromPoint'

/** Longest selection we treat as "a phrase to look up". */
const MAX_PHRASE_CHARS = 80

interface Props {
  /** The word or phrase to look up first (may be empty: then just the typing box shows). */
  initialTerm: string
  lookup(term: string): Promise<LookupResult>
  onClose(): void
}

/**
 * The reader's look-up panel: fixed height, scrolls inside, closes with ✕ / Esc.
 * Tap a word in any definition to look *that* up (a back button walks back through the chain),
 * or type a word. Series glossaries are shown above the English dictionary.
 */
export default function DictionarySheet({ initialTerm, lookup, onClose }: Props) {
  const first = initialTerm.trim()
  const [stack, setStack] = useState<string[]>(first ? [first] : [])
  const [typed, setTyped] = useState('')
  const [loaded, setLoaded] = useState<{ term: string; result: LookupResult | null; failed: boolean } | null>(null)
  const body = useRef<HTMLDivElement>(null)
  const term = stack[stack.length - 1] ?? ''

  useEffect(() => {
    if (!term) return
    let cancelled = false
    lookup(term).then(
      (result) => {
        if (!cancelled) setLoaded({ term, result, failed: false })
      },
      () => {
        if (!cancelled) setLoaded({ term, result: null, failed: true })
      },
    )
    return () => {
      cancelled = true
    }
  }, [term, lookup])

  useEffect(() => {
    body.current?.parentElement?.scrollTo?.({ top: 0 })
  }, [term])

  const push = useCallback((next: string) => {
    const t = next.trim()
    if (!t) return
    setStack((s) => (s[s.length - 1]?.toLowerCase() === t.toLowerCase() ? s : [...s, t]))
  }, [])

  function onDefinitionClick(e: MouseEvent<HTMLElement>) {
    if (!(e.target as HTMLElement).closest('[data-lookup]')) return
    const sel = window.getSelection()
    const selected = sel && !sel.isCollapsed && body.current?.contains(sel.anchorNode) ? sel.toString().trim() : ''
    if (selected && selected.length <= MAX_PHRASE_CHARS) {
      sel?.removeAllRanges()
      push(selected)
      return
    }
    const word = wordFromPoint(e.clientX, e.clientY)
    if (word) push(word)
  }

  const loading = term !== '' && loaded?.term !== term
  const result = loaded?.term === term ? loaded.result : null

  return (
    <Sheet
      title="Dictionary"
      onClose={onClose}
      headerExtra={
        stack.length > 1 ? (
          <button type="button" onClick={() => setStack((s) => s.slice(0, -1))} className="rounded-lg px-3 py-1.5 text-sm hover:bg-panel" aria-label="Back to previous word">
            ← {stack[stack.length - 2]}
          </button>
        ) : undefined
      }
    >
      <div ref={body} className="flex min-h-full flex-col">
        <form
          className="sticky top-0 z-10 flex gap-2 border-b border-border bg-surface p-3"
          onSubmit={(e) => {
            e.preventDefault()
            push(typed)
            setTyped('')
          }}
        >
          <input
            type="search"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            placeholder="Type a word…"
            aria-label="Look up a word"
            autoFocus={first === ''}
            className="min-w-0 flex-1 rounded-lg border border-border bg-bg px-3 py-2 text-base outline-none focus:border-accent"
          />
          <button type="submit" disabled={!typed.trim()} className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-contrast disabled:opacity-50">
            Look up
          </button>
        </form>

        <div className="flex-1 space-y-4 p-4" onClick={onDefinitionClick}>
          {term === '' && <p className="text-sm text-muted">Type a word above, or select a word in the book and choose “Look up”.</p>}
          {loading && (
            <p className="text-sm text-muted" role="status">
              Looking up “{term}”…
            </p>
          )}
          {loaded?.term === term && loaded.failed && (
            <p className="text-sm text-danger" role="alert">
              The look-up failed. Please try again.
            </p>
          )}
          {result && <ResultView result={result} />}
          {term !== '' && !loading && result && result.primary !== 'none' && (
            <p className="text-xs text-muted">Tap any word in a definition to look it up.</p>
          )}
        </div>
      </div>
    </Sheet>
  )
}

function ResultView({ result }: { result: LookupResult }) {
  if (result.primary === 'none') {
    return (
      <div className="space-y-2 text-sm" data-testid="lookup-none">
        <p>
          No definition found for <strong>“{result.query}”</strong>.
        </p>
        {!result.dictionaryInstalled && (
          <p className="text-muted">
            No English dictionary is installed yet. Install one in{' '}
            <Link to="/settings/dictionary" className="text-accent underline">
              Settings → Dictionary &amp; glossaries
            </Link>
            . Series glossaries (Tolkien, A Song of Ice and Fire, Cosmere, Wheel of Time) work without it.
          </p>
        )}
      </div>
    )
  }
  return (
    <>
      {result.glossary.map((hit) => (
        <article key={`${hit.packId}:${hit.word}`} className="rounded-xl border border-border bg-panel p-3" data-testid="glossary-hit">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-accent">Glossary · {hit.packName}</div>
          <h3 className="font-serif text-xl font-semibold">{hit.word}</h3>
          {hit.partOfSpeech && hit.partOfSpeech !== 'glossary' && <div className="text-xs italic text-muted">{hit.partOfSpeech}</div>}
          <p data-lookup className="mt-2 whitespace-pre-line text-sm leading-relaxed">
            {tidyDefinition(hit.definition)}
          </p>
        </article>
      ))}
      {result.entry && (
        <article data-testid="dictionary-entry">
          <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-muted">English dictionary</div>
          <h3 className="font-serif text-2xl font-semibold">{result.entry.word}</h3>
          {result.entry.ipa && <div className="text-sm text-muted">{result.entry.ipa}</div>}
          {result.entry.resolvedFrom && <div className="text-xs text-muted">Form of “{result.entry.resolvedFrom}”</div>}
          <ol className="mt-3 space-y-3">
            {result.entry.senses.map((sense, i) => (
              <li key={i} className="text-sm leading-relaxed">
                <span className="mr-2 text-xs italic text-muted">{sense.partOfSpeech}</span>
                <span data-lookup>{sense.definition}</span>
                {sense.example && (
                  <div data-lookup className="mt-0.5 text-muted italic">
                    “{sense.example}”
                  </div>
                )}
                {sense.synonyms.length > 0 && (
                  <div data-lookup className="mt-0.5 text-xs text-muted">
                    Synonyms: {sense.synonyms.join(', ')}
                  </div>
                )}
              </li>
            ))}
          </ol>
        </article>
      )}
      {result.glossary.length > 0 && !result.entry && result.dictionaryInstalled && (
        <p className="text-xs text-muted">The English dictionary has no separate entry for this.</p>
      )}
    </>
  )
}
