import { useCallback, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import Modal from '@/components/Modal'
import { Button, Notice } from '@/components/ui'
import { db as appDb, type BoundlessDatabase } from '@/db/boundlessDb'
import { deleteBooks, loadSyncConfig } from '@/db/repo'
import { isSyncReady } from '@/sync/config'
import type { LibraryItem } from './shelves'

/** From this many books on, the delete button stays off until "I understand" is ticked. */
const CONFIRM_TICK_FROM = 10
const PREVIEW_TITLES = 6

/**
 * "Delete these N books?" — shows what will go, says plainly that cloud sync will carry the deletion to
 * your other devices (when sync is on), and does the delete in batches with a progress line.
 */
export default function BulkDeleteDialog({
  items,
  libraryCount,
  database = appDb,
  onClose,
  onDeleted,
}: {
  items: LibraryItem[]
  /** How many books the whole library holds (to say "your whole library" when that is what is selected). */
  libraryCount: number
  database?: BoundlessDatabase
  onClose(): void
  onDeleted(count: number): void
}) {
  const [understood, setUnderstood] = useState(false)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const syncConfig = useLiveQuery(() => loadSyncConfig(database), [database])
  const syncOn = syncConfig ? isSyncReady(syncConfig) : false

  const count = items.length
  const deleting = progress !== null
  const needsTick = count >= CONFIRM_TICK_FROM
  const wholeLibrary = libraryCount > 0 && count === libraryCount
  const noun = count === 1 ? 'book' : 'books'

  // Closing is ignored while deleting (the batches carry on, so the dialog stays to show them finishing).
  const close = useCallback(() => {
    if (!deleting) onClose()
  }, [deleting, onClose])

  async function run() {
    setError(null)
    setProgress({ done: 0, total: count })
    try {
      await deleteBooks(
        database,
        items.map((i) => i.book.id),
        { onProgress: (done, total) => setProgress({ done, total }) },
      )
      onDeleted(count)
    } catch (e) {
      setProgress(null)
      setError(`Could not finish deleting${e instanceof Error && e.message ? ` (${e.message})` : ''}. Books deleted before the problem stay deleted.`)
    }
  }

  const shown = items.slice(0, PREVIEW_TITLES)

  return (
    <Modal title={`Delete ${count} ${noun}?`} onClose={close}>
      <div className="space-y-4">
        <p className="text-sm">
          {wholeLibrary ? (
            <>
              This removes <strong>your whole library</strong> ({count} {noun})
            </>
          ) : (
            <>
              This removes <strong>{count} {noun}</strong>
            </>
          )}{' '}
          from this device: their files, covers, reading progress and bookmarks. It can’t be undone, and the books stay deleted if you later merge an older
          backup.
        </p>

        <ul className="space-y-1 rounded-lg border border-border bg-bg p-3 text-sm" aria-label="Books to delete">
          {shown.map((item) => (
            <li key={item.book.id} className="truncate">
              {item.book.title}
              {item.book.author && <span className="text-muted"> · {item.book.author}</span>}
            </li>
          ))}
          {count > shown.length && <li className="text-muted">…and {count - shown.length} more</li>}
        </ul>

        {syncOn && (
          <Notice tone="error">
            Cloud sync is on, so these books will also be removed from your other devices the next time they sync.
          </Notice>
        )}

        {needsTick && (
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={understood}
              disabled={deleting}
              onChange={(e) => setUnderstood(e.target.checked)}
              className="mt-0.5 size-4"
            />
            <span>I understand this can’t be undone.</span>
          </label>
        )}

        {deleting && (
          <p className="text-sm text-muted" role="status" aria-live="polite" data-testid="bulk-delete-progress">
            Deleting {progress.done} of {progress.total}…
          </p>
        )}
        {error && <Notice tone="error">{error}</Notice>}

        <div className="flex justify-end gap-2">
          <Button onClick={close} disabled={deleting}>
            Cancel
          </Button>
          <Button variant="danger" disabled={deleting || count === 0 || (needsTick && !understood)} onClick={() => void run()}>
            Delete {count} {noun}
          </Button>
        </div>
      </div>
    </Modal>
  )
}
