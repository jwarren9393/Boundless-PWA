import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/boundlessDb'
import { EmptyState } from '@/components/ui'
import type { BookRecord, ReadingState } from '@/models/book'

interface LibraryRow {
  book: BookRecord
  state?: ReadingState
  /** False after restoring a backup on a fresh device: metadata is back, the file is not. */
  hasFile: boolean
}

async function loadLibrary(): Promise<LibraryRow[]> {
  const [books, states, fileIds] = await Promise.all([
    db.books.toArray(),
    db.readingState.toArray(),
    db.bookFiles.toCollection().primaryKeys(),
  ])
  const stateById = new Map(states.map((s) => [s.bookId, s]))
  const withFile = new Set(fileIds)
  return books
    .map((book) => ({ book, state: stateById.get(book.id), hasFile: withFile.has(book.id) }))
    .sort((a, b) => b.book.addedAt - a.book.addedAt)
}

/**
 * Phase 1: shows whatever is in the database (e.g. after restoring a backup).
 * Importing files, series shelves, search and sorting arrive in Phase 3.
 */
export default function LibraryScreen() {
  const rows = useLiveQuery(loadLibrary, [])

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-2xl font-semibold">Library</h1>

      {rows === undefined ? null : rows.length === 0 ? (
        <EmptyState icon="📚" title="Your library is empty">
          Importing books (EPUB, TXT, PDF) arrives in a later phase. You can already{' '}
          <Link to="/settings/backup" className="text-accent underline">
            restore a backup
          </Link>{' '}
          to bring back your library details.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {rows.map(({ book, state, hasFile }) => (
            <li key={book.id}>
              <Link
                to={`/read/${encodeURIComponent(book.id)}`}
                className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface hover:border-accent"
              >
                <div className="flex aspect-[2/3] items-center justify-center bg-panel p-3 text-center font-serif text-lg text-muted">
                  {book.title}
                </div>
                <div className="flex flex-1 flex-col gap-1 p-3">
                  <div className="line-clamp-2 text-sm font-semibold group-hover:text-accent">{book.title}</div>
                  {book.author && <div className="truncate text-xs text-muted">{book.author}</div>}
                  {book.series && (
                    <div className="truncate text-xs text-muted">
                      {book.series}
                      {book.seriesIndex !== undefined ? ` #${book.seriesIndex}` : ''}
                    </div>
                  )}
                  {book.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-1">
                      {book.tags.map((tag) => (
                        <span key={tag} className="rounded-full bg-panel px-2 py-0.5 text-[10px] text-muted">
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                  <div className="mt-auto pt-2">
                    {!hasFile && <div className="mb-1 text-[10px] font-medium text-danger">File missing — re-import</div>}
                    <div className="h-1 overflow-hidden rounded-full bg-panel" aria-hidden>
                      <div
                        className="h-full bg-accent"
                        style={{ width: `${Math.round((state?.progress ?? 0) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
