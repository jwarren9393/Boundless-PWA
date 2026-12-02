import { useCallback, useRef, useState } from 'react'
import { db } from '@/db/boundlessDb'
import type { CollectedFiles } from './folderImport'
import { importBooks, type ImportProgress, type ImportSummary } from './importer'

export interface ImportState {
  running: boolean
  progress: ImportProgress | null
  summary: ImportSummary | null
  /** Files seen in a folder that were not books (ignored). */
  skipped: number
  /** Why nothing was imported (e.g. a folder with no books in it). */
  message: string | null
}

const IDLE: ImportState = { running: false, progress: null, summary: null, skipped: 0, message: null }

/** Runs batch imports one at a time and exposes progress for the UI. */
export function useImporter() {
  const [state, setState] = useState<ImportState>(IDLE)
  const controller = useRef<AbortController | null>(null)
  const busy = useRef(false)

  const start = useCallback(async (collected: CollectedFiles) => {
    if (busy.current) return
    if (collected.candidates.length === 0) {
      setState({
        ...IDLE,
        skipped: collected.skipped,
        message:
          collected.skipped > 0
            ? `No EPUB, TXT or PDF files found (${collected.skipped} other ${collected.skipped === 1 ? 'file was' : 'files were'} ignored).`
            : 'No books found.',
      })
      return
    }
    busy.current = true
    const abort = new AbortController()
    controller.current = abort
    setState({ ...IDLE, running: true, skipped: collected.skipped })
    try {
      const summary = await importBooks(db, collected.candidates, {
        signal: abort.signal,
        onProgress: (progress) => setState((s) => ({ ...s, running: true, progress })),
      })
      setState({ running: false, progress: null, summary, skipped: collected.skipped, message: null })
    } finally {
      busy.current = false
      controller.current = null
    }
  }, [])

  const cancel = useCallback(() => controller.current?.abort(), [])
  const dismiss = useCallback(() => setState(IDLE), [])
  return { state, start, cancel, dismiss }
}
