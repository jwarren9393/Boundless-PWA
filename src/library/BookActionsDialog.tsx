import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import Modal from '@/components/Modal'
import { Button } from '@/components/ui'
import { db } from '@/db/boundlessDb'
import { deleteBook, markBookUnread, setBookTags, updateBookDetails } from '@/db/repo'
import { normalizeTags } from '@/models/book'
import type { LibraryItem } from './shelves'

type Mode = 'menu' | 'details' | 'tags' | 'delete'

/** Everything you can do to one book: open, edit details, edit collections, mark unread, delete. */
export default function BookActionsDialog({
  item,
  allTags,
  onClose,
}: {
  item: LibraryItem
  /** Collections already used elsewhere in the library (offered as quick picks). */
  allTags: string[]
  onClose(): void
}) {
  const [mode, setMode] = useState<Mode>('menu')
  const navigate = useNavigate()
  const { book } = item

  return (
    <Modal title={book.title} onClose={onClose}>
      {mode === 'menu' && (
        <div className="flex flex-col gap-2">
          <Button onClick={() => navigate(`/read/${encodeURIComponent(book.id)}`)}>Open</Button>
          <Button onClick={() => setMode('details')}>Edit details…</Button>
          <Button onClick={() => setMode('tags')}>Collections…</Button>
          <Button
            disabled={!item.state || (item.state.progress === 0 && item.state.lastOpenedAt === undefined)}
            onClick={async () => {
              await markBookUnread(db, book.id)
              onClose()
            }}
          >
            Mark as unread
          </Button>
          <Button variant="danger" onClick={() => setMode('delete')}>
            Delete…
          </Button>
        </div>
      )}
      {mode === 'details' && <DetailsForm item={item} onDone={onClose} onBack={() => setMode('menu')} />}
      {mode === 'tags' && <TagsEditor item={item} allTags={allTags} onDone={onClose} onBack={() => setMode('menu')} />}
      {mode === 'delete' && (
        <div className="space-y-4">
          <p className="text-sm">
            Delete <strong>{book.title}</strong> from this device? Its file, cover, reading progress and bookmarks are removed. A deleted
            book also stays deleted if you later merge an older backup.
          </p>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setMode('menu')}>Cancel</Button>
            <Button
              variant="danger"
              onClick={async () => {
                await deleteBook(db, book.id)
                onClose()
              }}
            >
              Delete book
            </Button>
          </div>
        </div>
      )}
    </Modal>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block text-muted">{label}</span>
      {children}
    </label>
  )
}

const inputClass = 'w-full rounded-lg border border-border bg-bg px-3 py-2 text-base outline-none focus:border-accent'

function DetailsForm({ item, onDone, onBack }: { item: LibraryItem; onDone(): void; onBack(): void }) {
  const { book } = item
  const [title, setTitle] = useState(book.title)
  const [author, setAuthor] = useState(book.author ?? '')
  const [series, setSeries] = useState(book.series ?? '')
  const [order, setOrder] = useState(book.seriesIndex !== undefined ? String(book.seriesIndex) : '')

  async function save() {
    const n = order.trim() === '' ? null : Number(order)
    await updateBookDetails(db, book.id, { title, author, series, seriesIndex: n !== null && Number.isFinite(n) ? n : null })
    onDone()
  }

  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Field label="Title">
        <input className={inputClass} value={title} onChange={(e) => setTitle(e.target.value)} required />
      </Field>
      <Field label="Author">
        <input className={inputClass} value={author} onChange={(e) => setAuthor(e.target.value)} />
      </Field>
      <div className="grid grid-cols-[1fr_6rem] gap-3">
        <Field label="Series">
          <input className={inputClass} value={series} onChange={(e) => setSeries(e.target.value)} />
        </Field>
        <Field label="Book #">
          <input className={inputClass} inputMode="decimal" value={order} onChange={(e) => setOrder(e.target.value)} placeholder="1" />
        </Field>
      </div>
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" onClick={onBack}>
          Back
        </Button>
        <Button type="submit" variant="primary">
          Save
        </Button>
      </div>
    </form>
  )
}

function TagsEditor({ item, allTags, onDone, onBack }: { item: LibraryItem; allTags: string[]; onDone(): void; onBack(): void }) {
  const [tags, setTags] = useState<string[]>(item.book.tags)
  const [draft, setDraft] = useState('')

  const add = (raw: string) => {
    // Commas let you paste "Fantasy, Favourites" in one go.
    const next = normalizeTags([...tags, ...raw.split(',')])
    setTags(next)
    setDraft('')
  }
  const suggestions = allTags.filter((t) => !tags.some((x) => x.toLowerCase() === t.toLowerCase()))

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">Collections group books across authors and series (for example “Favourites” or “To read”).</p>
      <ul className="flex flex-wrap gap-2" aria-label="Collections of this book">
        {tags.length === 0 && <li className="text-sm text-muted">Not in any collection yet.</li>}
        {tags.map((tag) => (
          <li key={tag} className="flex items-center gap-1 rounded-full bg-panel py-1 pl-3 pr-1 text-sm">
            {tag}
            <button
              type="button"
              aria-label={`Remove ${tag}`}
              onClick={() => setTags(tags.filter((t) => t !== tag))}
              className="grid size-6 place-items-center rounded-full hover:bg-bg"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (draft.trim()) add(draft)
        }}
      >
        <input
          className={inputClass}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="New collection…"
          aria-label="New collection"
        />
        <Button type="submit" disabled={!draft.trim()}>
          Add
        </Button>
      </form>
      {suggestions.length > 0 && (
        <div>
          <div className="mb-1 text-xs text-muted">Existing collections</div>
          <div className="flex flex-wrap gap-2">
            {suggestions.map((t) => (
              <button key={t} type="button" onClick={() => add(t)} className="rounded-full border border-border px-3 py-1 text-sm hover:bg-panel">
                + {t}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button onClick={onBack}>Back</Button>
        <Button
          variant="primary"
          onClick={async () => {
            await setBookTags(db, item.book.id, draft.trim() ? normalizeTags([...tags, draft]) : tags)
            onDone()
          }}
        >
          Save
        </Button>
      </div>
    </div>
  )
}
