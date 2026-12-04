import type { BoundlessDatabase } from '@/db/boundlessDb'
import { addImportedBook, attachBookFile } from '@/db/repo'
import type { BookFormat, BookRecord } from '@/models/book'
import { describeOpenError, openBook } from '@/reader/openBook'
import { makeCoverThumbnail } from './covers'
import { resolveImportMetadata, supportedFormat } from './metadata'

/**
 * Importing books into the library — one file or hundreds.
 *
 * The rules that make this safe:
 *  - **The book id is the SHA-256 of the file's bytes.** The same file is never added twice, and
 *    re-adding a file after restoring a backup re-attaches its old progress, bookmarks and tags.
 *  - A file is opened once to validate it, read its metadata and grab its cover. A broken file
 *    never leaves a half-saved book behind.
 *  - Metadata comes from the file, then the folder (`Author/Series/Title`), then the file name.
 */

export type ImportStatus = 'added' | 'reattached' | 'exists' | 'unsupported' | 'error'

/** A file to import, plus where it sat inside a picked / dropped folder (if it did). */
export interface ImportCandidate {
  file: File
  /** Path inside the picked folder, e.g. `Brandon Sanderson/Mistborn/01 - The Final Empire.epub`. */
  relativePath?: string
}

/** How long each step took for one file, in milliseconds (shown in the import summary to find slow steps). */
export interface ImportTimings {
  readMs: number
  hashMs: number
  openMs: number
  saveMs: number
}

export interface ImportResult {
  fileName: string
  relativePath?: string
  status: ImportStatus
  book?: BookRecord
  message?: string
  /** True if a cover image was found and saved for this book. */
  hasCover?: boolean
  /** Time spent per step (only for files that were read). */
  timings?: ImportTimings
}

export function formatFromFileName(fileName: string): BookFormat | undefined {
  return supportedFormat(fileName)
}

/** "the_hobbit_-_tolkien.epub" → "the hobbit - tolkien" (plain fallback title). */
export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
  return base.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled'
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

function asCandidate(input: File | ImportCandidate): ImportCandidate {
  return input instanceof File ? { file: input } : input
}

/** The part of importing one book that is running right now (shown live so a stall is easy to place). */
export type ImportStep = 'reading' | 'checksum' | 'opening' | 'saving'

export async function importBookFile(
  database: BoundlessDatabase,
  input: File | ImportCandidate,
  now: number = Date.now(),
  onStep?: (step: ImportStep) => void,
): Promise<ImportResult> {
  const { file, relativePath } = asCandidate(input)
  const base = { fileName: file.name, ...(relativePath ? { relativePath } : {}) }
  const format = supportedFormat(file.name)
  if (!format) return { ...base, status: 'unsupported', message: 'Only EPUB, TXT and PDF files can be added.' }

  try {
    const timings: ImportTimings = { readMs: 0, hashMs: 0, openMs: 0, saveMs: 0 }
    let mark = performance.now()
    const lap = (step: keyof ImportTimings) => {
      const now = performance.now()
      timings[step] = now - mark
      mark = now
    }

    onStep?.('reading')
    const bytes = await file.arrayBuffer()
    lap('readMs')
    onStep?.('checksum')
    const id = await sha256Hex(bytes)
    const [existingBook, existingFile] = await Promise.all([database.books.get(id), database.bookFiles.get(id)])
    lap('hashMs')
    if (existingBook && existingFile) return { ...base, status: 'exists', book: existingBook, timings }

    const blob = new Blob([bytes], { type: file.type || undefined })
    // Opening the file validates it, reads its metadata and finds its cover.
    onStep?.('opening')
    const source = await openBook(blob, format)
    let cover: Blob | undefined
    const embedded = source.metadata
    try {
      const raw = await source.getCover?.()
      cover = raw ? await makeCoverThumbnail(raw) : undefined
    } finally {
      source.dispose()
    }
    lap('openMs')
    onStep?.('saving')

    if (existingBook) {
      // Details came from a backup; just bring the file (and a cover) back.
      await attachBookFile(database, id, blob, cover)
      lap('saveMs')
      return { ...base, status: 'reattached', book: existingBook, hasCover: cover !== undefined, timings }
    }

    const meta = resolveImportMetadata({ fileName: file.name, relativePath, embedded })
    const record: BookRecord = {
      id,
      title: meta.title,
      ...(meta.author ? { author: meta.author } : {}),
      ...(meta.series ? { series: meta.series } : {}),
      ...(meta.seriesIndex !== undefined ? { seriesIndex: meta.seriesIndex } : {}),
      format,
      fileName: file.name,
      fileSize: file.size,
      tags: [],
      addedAt: now,
      updatedAt: now,
    }
    const saved = await addImportedBook(database, { book: record, blob, cover }, now)
    lap('saveMs')
    return { ...base, status: 'added', book: saved, hasCover: cover !== undefined, timings }
  } catch (e) {
    return { ...base, status: 'error', message: describeOpenError(e) }
  }
}

// ------------------------------------------------------------------ batches

export interface ImportProgress {
  /** Files finished so far. */
  done: number
  total: number
  /** The file being worked on right now. */
  current?: string
  /** Which part of that file is running (reading, checksum, opening and cover, saving). */
  step?: ImportStep
  /** `performance.now()` when work on the current file began (for a live "x seconds" readout). */
  startedAt?: number
  counts: Record<ImportStatus, number>
}

export interface ImportSummary {
  results: ImportResult[]
  counts: Record<ImportStatus, number>
  cancelled: boolean
  /** Wall-clock time of the whole batch (ms). */
  totalMs?: number
  /** How long the page was in the background (hidden / screen off) during the batch (ms). */
  hiddenMs?: number
}

export interface BatchOptions {
  onProgress?(progress: ImportProgress): void
  signal?: AbortSignal
  now?: () => number
}

export function emptyCounts(): Record<ImportStatus, number> {
  return { added: 0, reattached: 0, exists: 0, unsupported: 0, error: 0 }
}

/**
 * Imports many files one after another (one at a time keeps memory flat and the page responsive),
 * reporting progress after each. Cancelling stops before the next file; books already added stay.
 */
export async function importBooks(
  database: BoundlessDatabase,
  candidates: readonly (File | ImportCandidate)[],
  options: BatchOptions = {},
): Promise<ImportSummary> {
  const results: ImportResult[] = []
  const counts = emptyCounts()
  const total = candidates.length
  let cancelled = false

  // Track how long the page is hidden (phone screen off, app in the background): Android can pause
  // a web page then, which would look like a slow import.
  const doc = typeof document === 'undefined' ? undefined : document
  let hiddenMs = 0
  let hiddenSince: number | null = doc?.visibilityState === 'hidden' ? performance.now() : null
  const onVisibility = () => {
    if (doc?.visibilityState === 'hidden') {
      hiddenSince ??= performance.now()
    } else if (hiddenSince !== null) {
      hiddenMs += performance.now() - hiddenSince
      hiddenSince = null
    }
  }
  doc?.addEventListener('visibilitychange', onVisibility)
  const started = performance.now()

  options.onProgress?.({ done: 0, total, counts: { ...counts } })
  try {
    for (let i = 0; i < total; i++) {
      if (options.signal?.aborted) {
        cancelled = true
        break
      }
      const candidate = asCandidate(candidates[i])
      const current = candidate.relativePath ?? candidate.file.name
      const startedAt = performance.now()
      options.onProgress?.({ done: i, total, current, step: 'reading', startedAt, counts: { ...counts } })
      if (options.signal?.aborted) {
        cancelled = true
        break
      }
      const result = await importBookFile(database, candidate, options.now?.(), (step) =>
        options.onProgress?.({ done: i, total, current, step, startedAt, counts: { ...counts } }),
      )
      results.push(result)
      counts[result.status]++
      // Let the page paint between big files.
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
    }
  } finally {
    doc?.removeEventListener('visibilitychange', onVisibility)
    if (hiddenSince !== null) hiddenMs += performance.now() - hiddenSince
  }
  options.onProgress?.({ done: results.length, total, counts: { ...counts } })
  return { results, counts, cancelled, totalMs: performance.now() - started, hiddenMs }
}

/**
 * Plain-language timing lines for the import summary: the total, how long the page was in the
 * background, and the average time per step (so a slow step stands out). Pure, so it can be tested.
 */
export function describeImportTimings(summary: Pick<ImportSummary, 'results' | 'totalMs' | 'hiddenMs'>): string[] {
  const lines: string[] = []
  if (summary.totalMs !== undefined) lines.push(`Total time: ${formatSeconds(summary.totalMs)}`)
  if (summary.hiddenMs !== undefined && summary.hiddenMs >= 1000) {
    lines.push(`The page was in the background for ${formatSeconds(summary.hiddenMs)} of that (screen off or app switched away)`)
  }
  const timed = summary.results.filter((r) => r.timings)
  if (timed.length > 0) {
    const avg = (pick: keyof ImportTimings) => timed.reduce((sum, r) => sum + (r.timings?.[pick] ?? 0), 0) / timed.length
    lines.push(
      `Average per book: reading the file ${Math.round(avg('readMs'))} ms · checksum ${Math.round(avg('hashMs'))} ms · opening and cover ${Math.round(avg('openMs'))} ms · saving ${Math.round(avg('saveMs'))} ms`,
    )
    const slowest = timed.reduce((a, b) => (sumTimings(b) > sumTimings(a) ? b : a))
    lines.push(`Slowest book: ${slowest.relativePath ?? slowest.fileName} (${formatSeconds(sumTimings(slowest))})`)
  }
  return lines
}

function sumTimings(r: ImportResult): number {
  const t = r.timings
  return t ? t.readMs + t.hashMs + t.openMs + t.saveMs : 0
}

function formatSeconds(ms: number): string {
  const s = Math.round(ms / 1000)
  return s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`
}
