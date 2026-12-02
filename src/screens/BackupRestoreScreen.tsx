import { useEffect, useState, type ChangeEvent } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, Notice } from '@/components/ui'
import { db } from '@/db/boundlessDb'
import { backupFileName, buildBackup, previewRestore, restoreBackup, serializeBackup, type RestoreMode } from '@/backup/backup'
import { BackupError, parseBackup, type BackupFile } from '@/backup/backupFormat'
import { downloadTextFile, readFileAsText } from '@/backup/fileIo'
import type { ChangeSummary } from '@/library/merge'

interface PendingImport {
  fileName: string
  backup: BackupFile
  warnings: string[]
}

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

function describeChange(s: ChangeSummary): string[] {
  const lines: string[] = []
  if (s.booksAdded) lines.push(`${plural(s.booksAdded, 'book')} added`)
  if (s.booksUpdated) lines.push(`${plural(s.booksUpdated, 'book')} updated`)
  if (s.booksRemoved) lines.push(`${plural(s.booksRemoved, 'book')} removed`)
  if (s.progressChanged) lines.push(`reading progress for ${plural(s.progressChanged, 'book')}`)
  if (s.settingsChanged) lines.push('settings updated')
  return lines
}

export default function BackupRestoreScreen() {
  const counts = useLiveQuery(async () => ({
    books: await db.books.count(),
    bookmarks: (await db.readingState.toArray()).reduce((n, s) => n + s.bookmarks.length, 0),
  }), [])

  const [exportMessage, setExportMessage] = useState<string | null>(null)
  const [pending, setPending] = useState<PendingImport | null>(null)
  const [mode, setMode] = useState<RestoreMode>('merge')
  const [preview, setPreview] = useState<ChangeSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [resultLines, setResultLines] = useState<string[] | null>(null)
  const [busy, setBusy] = useState(false)

  // Recompute the "what will happen" preview whenever the file or mode changes.
  useEffect(() => {
    if (!pending) return
    let cancelled = false
    void previewRestore(db, pending.backup, mode).then((p) => {
      if (!cancelled) setPreview(p)
    })
    return () => {
      cancelled = true
    }
  }, [pending, mode])

  async function handleExport() {
    setError(null)
    const now = new Date()
    const backup = await buildBackup(db, now)
    downloadTextFile(backupFileName(now), serializeBackup(backup))
    setExportMessage(
      `Saved ${plural(backup.data.books.length, 'book')} to ${backupFileName(now)} (check your Downloads folder).`,
    )
  }

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = '' // allow choosing the same file again
    if (!file) return
    setError(null)
    setResultLines(null)
    setPreview(null)
    try {
      const { backup, warnings } = parseBackup(await readFileAsText(file))
      setPending({ fileName: file.name, backup, warnings })
    } catch (e) {
      setPending(null)
      setError(e instanceof BackupError ? e.message : 'Could not read that file.')
    }
  }

  async function handleRestore() {
    if (!pending) return
    if (
      mode === 'replace' &&
      !window.confirm(
        'Replace your whole library with this backup?\n\nBooks that are not in the backup will be removed from this device, including their stored files. This cannot be undone.',
      )
    ) {
      return
    }
    setBusy(true)
    try {
      const summary = await restoreBackup(db, pending.backup, mode)
      const lines = describeChange(summary)
      setResultLines(lines.length > 0 ? lines : ['Nothing needed changing — this device was already up to date.'])
      setPending(null)
      setPreview(null)
    } catch {
      setError('Restore failed and nothing was changed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <Link to="/settings" className="text-sm text-accent underline">
          ← Settings
        </Link>
        <h1 className="mt-1 font-serif text-2xl font-semibold">Backup &amp; restore</h1>
      </div>

      <Card title="Export">
        <p className="mb-3 text-sm text-muted">
          Saves a JSON file with your library details, reading progress, bookmarks, tags and settings
          {counts ? ` (${plural(counts.books, 'book')}, ${plural(counts.bookmarks, 'bookmark')})` : ''}.
          <br />
          Book files themselves are <strong>not</strong> included. After restoring on a new device, re-import the same
          book files and Boundless re-attaches your progress automatically.
        </p>
        <Button variant="primary" onClick={() => void handleExport()}>
          Download backup
        </Button>
        {exportMessage && (
          <div className="mt-3">
            <Notice tone="success">{exportMessage}</Notice>
          </div>
        )}
      </Card>

      <Card title="Import">
        <p className="mb-3 text-sm text-muted">Choose a backup file you exported from Boundless.</p>
        <label className="inline-block cursor-pointer rounded-lg border border-border bg-panel px-4 py-2 text-sm font-medium hover:opacity-80 focus-within:outline-2 focus-within:outline-accent">
          Choose backup file…
          <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void handleFile(e)} />
        </label>

        {error && (
          <div className="mt-3">
            <Notice tone="error">{error}</Notice>
          </div>
        )}

        {resultLines && (
          <div className="mt-3">
            <Notice tone="success">Restore complete: {resultLines.join(', ')}.</Notice>
          </div>
        )}

        {pending && (
          <div className="mt-4 space-y-4 border-t border-border pt-4">
            <div className="text-sm">
              <div className="font-medium">{pending.fileName}</div>
              <div className="text-muted">
                {plural(pending.backup.data.books.length, 'book')}
                {pending.backup.exportedAt ? ` · exported ${new Date(pending.backup.exportedAt).toLocaleString()}` : ''}
              </div>
            </div>

            {pending.warnings.length > 0 && (
              <Notice tone="info">
                Some entries were skipped or repaired:
                <ul className="mt-1 list-disc pl-5">
                  {pending.warnings.slice(0, 5).map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                  {pending.warnings.length > 5 && <li>…and {pending.warnings.length - 5} more.</li>}
                </ul>
              </Notice>
            )}

            <fieldset className="space-y-2 text-sm">
              <legend className="mb-1 font-medium">How should it be applied?</legend>
              <label className="flex items-start gap-2">
                <input type="radio" name="mode" checked={mode === 'merge'} onChange={() => setMode('merge')} className="mt-1 accent-accent" />
                <span>
                  <strong>Merge (recommended)</strong> — keep what is on this device and add or update from the backup.
                  Newer edits win; deleted books stay deleted.
                </span>
              </label>
              <label className="flex items-start gap-2">
                <input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} className="mt-1 accent-accent" />
                <span>
                  <strong>Replace</strong> — make this device match the backup exactly. Books not in the backup are
                  removed.
                </span>
              </label>
            </fieldset>

            <div className="text-sm">
              <span className="font-medium">This will: </span>
              {preview === null ? '…' : `${describeChange(preview).join(', ') || 'change nothing'}.`}
            </div>

            <div className="flex gap-2">
              <Button variant={mode === 'replace' ? 'danger' : 'primary'} disabled={busy} onClick={() => void handleRestore()}>
                {mode === 'replace' ? 'Replace library' : 'Merge backup'}
              </Button>
              <Button disabled={busy} onClick={() => setPending(null)}>
                Cancel
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}
