import { useSyncExternalStore } from 'react'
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

/*
 * The import state lives here, outside any screen. An import keeps running when you leave the Library
 * (for example to look at Settings), so coming back must show the same progress — and must not allow a
 * second import to start on top of it.
 */
let state: ImportState = IDLE
let controller: AbortController | null = null
let busy = false
const listeners = new Set<() => void>()

function set(next: ImportState) {
  state = next
  listeners.forEach((l) => l())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** Runs one batch import at a time. A second call while one is running is ignored. */
export async function startImport(collected: CollectedFiles): Promise<void> {
  if (busy) return
  if (collected.candidates.length === 0) {
    set({
      ...IDLE,
      skipped: collected.skipped,
      message:
        collected.skipped > 0
          ? `No EPUB, TXT or PDF files found (${collected.skipped} other ${collected.skipped === 1 ? 'file was' : 'files were'} ignored).`
          : 'No books found.',
    })
    return
  }
  busy = true
  const abort = new AbortController()
  controller = abort
  set({ ...IDLE, running: true, skipped: collected.skipped })
  try {
    const summary = await importBooks(db, collected.candidates, {
      signal: abort.signal,
      onProgress: (progress) => set({ ...state, running: true, progress }),
    })
    set({ running: false, progress: null, summary, skipped: collected.skipped, message: null })
  } catch (e) {
    // importBooks reports a bad book as a result, so reaching here is unexpected: say so instead of staying "running" forever.
    set({
      ...IDLE,
      skipped: collected.skipped,
      message: `The import stopped unexpectedly${e instanceof Error && e.message ? ` (${e.message})` : ''}. Books added before this are kept.`,
    })
  } finally {
    busy = false
    controller = null
  }
}

export function cancelImport(): void {
  controller?.abort()
}

/** Clears the finished-import summary (ignored while an import is running). */
export function dismissImport(): void {
  if (!busy) set(IDLE)
}

/** Runs batch imports one at a time and exposes progress for the UI. */
export function useImporter() {
  const current = useSyncExternalStore(subscribe, () => state)
  return { state: current, start: startImport, cancel: cancelImport, dismiss: dismissImport }
}
