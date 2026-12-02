import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/boundlessDb'

/** Placeholder. The real reader engine is Phase 2. */
export default function ReaderScreen() {
  const { bookId = '' } = useParams()
  const id = decodeURIComponent(bookId)
  const book = useLiveQuery(() => db.books.get(id), [id])

  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="font-serif text-2xl font-semibold">{book ? book.title : 'Book not found'}</h1>
      <p className="text-sm text-muted">The reader arrives in Phase 2.</p>
      <Link to="/" className="text-accent underline">
        Back to library
      </Link>
    </div>
  )
}
