import type { BoundlessDatabase } from '@/db/boundlessDb'
import { upsertBook } from '@/db/repo'
import type { BookFormat, BookRecord } from '@/models/book'
import { describeOpenError, openBook } from '@/reader/openBook'

/**
 * Minimal single-file import (Phase 2 — just enough to put a real book on the
 * shelf so the reader can be used). Phase 3 replaces the UI with multi-file /
 * folder / drag-and-drop import, series & path metadata and cover extraction,
 * but keeps the same rule: **the book id is the SHA-256 of the file's bytes**,
 * so re-adding a file re-attaches its old progress, bookmarks and tags.
 */

export type ImportStatus = 'added' | 'reattached' | 'exists' | 'unsupported' | 'error'

export interface ImportResult {
  fileName: string
  status: ImportStatus
  book?: BookRecord
  message?: string
}

export function formatFromFileName(fileName: string): BookFormat | undefined {
  const ext = fileName.slice(fileName.lastIndexOf('.') + 1).toLowerCase()
  if (ext === 'epub') return 'epub'
  if (ext === 'txt' || ext === 'text') return 'txt'
  if (ext === 'pdf') return 'pdf'
  return undefined
}

/** "the_hobbit - tolkien.epub" → "the hobbit - tolkien" */
export function titleFromFileName(fileName: string): string {
  const base = fileName.replace(/^.*[\\/]/, '').replace(/\.[^.]+$/, '')
  return base.replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Untitled'
}

export async function sha256Hex(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('')
}

export async function importBookFile(
  database: BoundlessDatabase,
  file: File,
  now: number = Date.now(),
): Promise<ImportResult> {
  const format = formatFromFileName(file.name)
  if (!format) return { fileName: file.name, status: 'unsupported', message: 'Only EPUB, TXT and PDF files can be added.' }

  try {
    const bytes = await file.arrayBuffer()
    const id = await sha256Hex(bytes)
    const [existingBook, existingFile] = await Promise.all([database.books.get(id), database.bookFiles.get(id)])
    if (existingBook && existingFile) return { fileName: file.name, status: 'exists', book: existingBook }

    const blob = new Blob([bytes], { type: file.type || undefined })
    // Opening the file both validates it and reads its metadata.
    const source = await openBook(blob, format)
    const meta = source.metadata
    source.dispose()

    if (existingBook) {
      // Metadata was restored from a backup; just bring the file back.
      await database.bookFiles.put({ bookId: id, blob })
      return { fileName: file.name, status: 'reattached', book: existingBook }
    }

    const record: BookRecord = {
      id,
      title: meta.title?.trim() || titleFromFileName(file.name),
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
    await database.bookFiles.put({ bookId: id, blob })
    const saved = await upsertBook(database, record, now)
    return { fileName: file.name, status: 'added', book: saved }
  } catch (e) {
    return { fileName: file.name, status: 'error', message: describeOpenError(e) }
  }
}
