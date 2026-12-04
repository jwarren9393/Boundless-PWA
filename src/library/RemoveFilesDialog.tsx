import { useCallback, useState } from 'react'
import Modal from '@/components/Modal'
import { Button, Notice } from '@/components/ui'
import { db as appDb, type BoundlessDatabase } from '@/db/boundlessDb'
import { removeBookFiles } from '@/db/repo'
import type { LibraryItem } from './shelves'

const PREVIEW_TITLES = 6

/**
 * "Remove the files of these N books from this device?" — frees space but keeps the books: details, covers,
 * progress, bookmarks and collections stay, nothing is deleted from your other devices (it is not synced),
 * and adding the same file again later puts everything back. Because it can be undone, no extra tick is asked for.
 */
export default function RemoveFilesDialog({
  items,
  database = appDb,
  onClose,
  onRemoved,
}: {
  items: LibraryItem[]
  database?: BoundlessDatabase
  onClose(): void
  /** `removed` = files actually taken off this device; `bytes` = space that freed. */
  onRemoved(result: { removed: number; bytes: number }): void
}) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const withFile = items.filter((i) => i.hasFile)
  const count = withFile.length
  const alreadyMissing = items.length - count
  const removing = progress !== null
  const noun = count === 1 ? 'book' : 'books'

  const close = useCallback(() => {
    if (!removing) onClose()
  }, [removing, onClose])

  async function run() {
    setError(null)
    setProgress({ done: 0, total: count })
    try {
      const result = await removeBookFiles(
        database,
        withFile.map((i) => i.book.id),
        { onProgress: (done, total) => setProgress({ done, total }) },
      )
      onRemoved(result)
    } catch (e) {
      setProgress(null)
      setError(`Could not finish removing files${e instanceof Error && e.message ? ` (${e.message})` : ''}. Files removed before the problem stay removed.`)
    }
  }

  const shown = withFile.slice(0, PREVIEW_TITLES)

  return (
    <Modal title={count === 0 ? 'Nothing to remove' : `Remove ${count} ${count === 1 ? 'file' : 'files'}?`} onClose={close}>
      <div className="space-y-4">
        {count === 0 ? (
          <p className="text-sm">None of the selected books has a file on this device, so there is nothing to free up.</p>
        ) : (
          <>
            <p className="text-sm">
              This removes the <strong>stored files</strong> of {count} {noun} from <strong>this device only</strong>, to free up space. The books
              stay in your library with their covers, reading progress, bookmarks and collections, and your other devices are not affected.
            </p>
            <p className="text-sm text-muted">
              They will show “File missing — add it again”. To read one again, add the same file from Add books or Add folder; your place and
              bookmarks come back automatically.
            </p>

            <ul className="space-y-1 rounded-lg border border-border bg-bg p-3 text-sm" aria-label="Books whose files will be removed">
              {shown.map((item) => (
                <li key={item.book.id} className="truncate">
                  {item.book.title}
                  {item.book.author && <span className="text-muted"> · {item.book.author}</span>}
                </li>
              ))}
              {count > shown.length && <li className="text-muted">…and {count - shown.length} more</li>}
            </ul>

            {alreadyMissing > 0 && (
              <p className="text-sm text-muted">
                {alreadyMissing} of the selected {alreadyMissing === 1 ? 'book has' : 'books have'} no file on this device already and will be skipped.
              </p>
            )}
          </>
        )}

        {removing && (
          <p className="text-sm text-muted" role="status" aria-live="polite" data-testid="remove-files-progress">
            Removing {progress.done} of {progress.total}…
          </p>
        )}
        {error && <Notice tone="error">{error}</Notice>}

        <div className="flex justify-end gap-2">
          <Button onClick={close} disabled={removing}>
            {count === 0 ? 'OK' : 'Cancel'}
          </Button>
          {count > 0 && (
            <Button variant="primary" disabled={removing} onClick={() => void run()}>
              Remove {count} {count === 1 ? 'file' : 'files'}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  )
}
