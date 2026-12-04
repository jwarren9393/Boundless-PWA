import { useEffect, useState } from 'react'
import { Button, Notice } from '@/components/ui'
import { describeImportTimings, type ImportResult, type ImportStep } from './importer'
import type { ImportState } from './useImporter'

const STEP_LABEL: Record<ImportStep, string> = {
  reading: 'Reading the file',
  checksum: 'Checking the file',
  opening: 'Opening the book and making its cover',
  saving: 'Saving to your library',
}

/** "Reading the file · 12 s" — ticks every second so a stall shows which step it is stuck in. */
function StepReadout({ step, startedAt }: { step: ImportStep; startedAt: number }) {
  const [seconds, setSeconds] = useState(0)
  useEffect(() => {
    const timer = setInterval(() => setSeconds(Math.max(0, Math.floor((performance.now() - startedAt) / 1000))), 1000)
    return () => clearInterval(timer)
  }, [startedAt])
  return (
    <div className="text-xs text-muted" data-testid="import-step">
      {STEP_LABEL[step]} · {seconds} s{seconds >= 30 ? ' (this book is taking a long time)' : ''}
    </div>
  )
}

const STATUS_LABEL: Record<ImportResult['status'], string> = {
  added: 'Added',
  reattached: 'Re-attached to saved progress',
  exists: 'Already in library',
  unsupported: 'Not supported',
  error: 'Could not be read',
}

/** Progress bar while importing; a short summary afterwards (with the problems listed). */
export default function ImportPanel({
  state,
  onCancel,
  onDismiss,
}: {
  state: ImportState
  onCancel(): void
  onDismiss(): void
}) {
  if (state.message) {
    return (
      <Notice tone="info">
        <div className="flex items-start justify-between gap-3">
          <span>{state.message}</span>
          <Button onClick={onDismiss}>OK</Button>
        </div>
      </Notice>
    )
  }

  if (state.running && state.progress) {
    const { done, total, current, step, startedAt, counts } = state.progress
    const percent = total === 0 ? 0 : Math.round((done / total) * 100)
    return (
      <div className="space-y-2 rounded-xl border border-border bg-surface p-3" role="status" aria-live="polite" data-testid="import-progress">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-medium">
            Importing {Math.min(done + 1, total)} of {total}…
          </span>
          <Button onClick={onCancel}>Cancel</Button>
        </div>
        <div
          className="h-2 overflow-hidden rounded-full bg-panel"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          aria-label="Import progress"
        >
          <div className="h-full bg-accent transition-[width]" style={{ width: `${percent}%` }} />
        </div>
        {current && <div className="truncate text-xs text-muted">{current}</div>}
        {step && startedAt !== undefined && <StepReadout key={startedAt} step={step} startedAt={startedAt} />}
        <div className="text-xs text-muted">
          {counts.added} added · {counts.exists + counts.reattached} already there · {counts.error + counts.unsupported} problems
        </div>
      </div>
    )
  }

  if (state.summary) {
    const { counts, results, cancelled } = state.summary
    const problems = results.filter((r) => r.status === 'error' || r.status === 'unsupported')
    const timingLines = describeImportTimings(state.summary)
    return (
      <div className="space-y-2 rounded-xl border border-border bg-surface p-3" role="status" aria-live="polite" data-testid="import-summary">
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm">
            <strong>{cancelled ? 'Import cancelled. ' : 'Import finished. '}</strong>
            {counts.added} added
            {counts.reattached > 0 && `, ${counts.reattached} re-attached to your saved progress`}
            {counts.exists > 0 && `, ${counts.exists} already in your library`}
            {state.skipped > 0 && `, ${state.skipped} non-book ${state.skipped === 1 ? 'file' : 'files'} ignored`}
            {problems.length > 0 && `, ${problems.length} could not be added`}.
          </p>
          <Button onClick={onDismiss}>Dismiss</Button>
        </div>
        {timingLines.length > 0 && (
          <details className="text-xs text-muted">
            <summary className="cursor-pointer">Timing details</summary>
            <ul className="mt-1 space-y-1">
              {timingLines.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </details>
        )}
        {problems.length > 0 && (
          <ul className="space-y-1 text-xs">
            {problems.map((r, i) => (
              <li key={i} className="text-danger">
                <strong>{r.relativePath ?? r.fileName}</strong>: {STATUS_LABEL[r.status]}
                {r.message ? ` — ${r.message}` : ''}
              </li>
            ))}
          </ul>
        )}
      </div>
    )
  }

  return null
}
