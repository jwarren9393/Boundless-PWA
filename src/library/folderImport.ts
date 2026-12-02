import type { ImportCandidate } from './importer'
import { supportedFormat } from './metadata'

/**
 * Getting files out of the browser's three ways of choosing them:
 *   1. a plain multi-file picker (`<input type="file" multiple>`);
 *   2. a whole folder — the File System Access API (`showDirectoryPicker`) where it exists,
 *      otherwise `<input webkitdirectory>`;
 *   3. drag-and-drop of files and/or folders onto the library.
 *
 * Each returns `ImportCandidate`s whose `relativePath` is the path **inside the chosen folder**
 * (the folder's own name is dropped), which is what `Author/Series/Title` detection reads.
 */

export interface CollectedFiles {
  candidates: ImportCandidate[]
  /** Files that were seen but are not EPUB / TXT / PDF (ignored, e.g. covers, .DS_Store). */
  skipped: number
}

function isHiddenName(name: string): boolean {
  return name.startsWith('.')
}

/** Keeps supported books, counts the rest. */
function keepSupported(all: ImportCandidate[]): CollectedFiles {
  const candidates = all.filter((c) => supportedFormat(c.file.name) !== undefined)
  return { candidates, skipped: all.length - candidates.length }
}

// ------------------------------------------------------------- file inputs

/** From `<input type="file" multiple>`: loose files, no folder information. */
export function candidatesFromFiles(files: FileList | readonly File[]): CollectedFiles {
  return keepSupported(Array.from(files).map((file) => ({ file })))
}

/** From `<input webkitdirectory>`: every file carries `webkitRelativePath` = `Picked/Author/Series/Book.epub`. */
export function candidatesFromFolderInput(files: FileList | readonly File[]): CollectedFiles {
  const all: ImportCandidate[] = []
  for (const file of Array.from(files)) {
    const full = (file as File & { webkitRelativePath?: string }).webkitRelativePath ?? ''
    const segments = full.split('/').filter(Boolean)
    if (segments.some(isHiddenName)) continue
    const inside = segments.slice(1) // drop the picked folder's own name
    all.push(inside.length > 0 ? { file, relativePath: inside.join('/') } : { file })
  }
  return keepSupported(all)
}

// ----------------------------------------------------- File System Access API

interface DirHandle {
  kind: 'directory'
  name: string
  values(): AsyncIterable<DirHandle | FileHandle>
}
interface FileHandle {
  kind: 'file'
  name: string
  getFile(): Promise<File>
}

export function supportsDirectoryPicker(): boolean {
  return typeof window !== 'undefined' && typeof (window as unknown as { showDirectoryPicker?: unknown }).showDirectoryPicker === 'function'
}

async function walkHandle(dir: DirHandle, prefix: string, out: CollectedFiles, signal?: AbortSignal): Promise<void> {
  for await (const entry of dir.values()) {
    if (signal?.aborted) return
    if (isHiddenName(entry.name)) continue
    if (entry.kind === 'directory') {
      await walkHandle(entry, `${prefix}${entry.name}/`, out, signal)
    } else if (supportedFormat(entry.name)) {
      out.candidates.push({ file: await entry.getFile(), relativePath: `${prefix}${entry.name}` })
    } else {
      out.skipped++ // not opened at all: we only look at the name
    }
  }
}

/** Collects every book under a directory handle (from `showDirectoryPicker`). */
export async function candidatesFromDirectoryHandle(handle: DirHandle, signal?: AbortSignal): Promise<CollectedFiles> {
  const out: CollectedFiles = { candidates: [], skipped: 0 }
  await walkHandle(handle, '', out, signal)
  return out
}
/** Opens the browser's folder picker (File System Access API). Resolves to `null` if you cancel. */
export async function pickFolder(signal?: AbortSignal): Promise<CollectedFiles | null> {
  try {
    const handle = await (window as unknown as { showDirectoryPicker(options?: object): Promise<DirHandle> }).showDirectoryPicker({ mode: 'read' })
    return await candidatesFromDirectoryHandle(handle, signal)
  } catch (e) {
    if ((e as { name?: string })?.name === 'AbortError') return null
    throw e
  }
}

// -------------------------------------------------------------- drag and drop

interface EntryLike {
  isFile: boolean
  isDirectory: boolean
  name: string
  file?(success: (file: File) => void, failure?: (e: unknown) => void): void
  createReader?(): { readEntries(success: (entries: EntryLike[]) => void, failure?: (e: unknown) => void): void }
}

function readAllEntries(reader: NonNullable<ReturnType<NonNullable<EntryLike['createReader']>>>): Promise<EntryLike[]> {
  // readEntries returns results in chunks (~100); keep asking until it returns an empty list.
  return new Promise((resolve, reject) => {
    const all: EntryLike[] = []
    const next = () =>
      reader.readEntries((batch) => {
        if (batch.length === 0) resolve(all)
        else {
          all.push(...batch)
          next()
        }
      }, reject)
    next()
  })
}

async function walkEntry(entry: EntryLike, prefix: string, depth: number, out: CollectedFiles): Promise<void> {
  if (isHiddenName(entry.name)) return
  if (entry.isFile && entry.file) {
    if (!supportedFormat(entry.name)) {
      out.skipped++
      return
    }
    const file = await new Promise<File>((resolve, reject) => entry.file!(resolve, reject))
    out.candidates.push(prefix === '' ? { file } : { file, relativePath: `${prefix}${entry.name}` })
  } else if (entry.isDirectory && entry.createReader) {
    const children = await readAllEntries(entry.createReader())
    // The first directory level is the dropped folder itself: its name is not part of the path.
    const childPrefix = depth === 0 ? '' : `${prefix}${entry.name}/`
    for (const child of children) await walkEntry(child, childPrefix, depth + 1, out)
  }
}

/**
 * Walks entries already pulled out of a drop (see `entriesFromDataTransfer`). Loose files dropped
 * directly get no folder path; files inside a dropped folder get paths relative to that folder.
 */
export async function candidatesFromEntries(entries: readonly EntryLike[]): Promise<CollectedFiles> {
  const out: CollectedFiles = { candidates: [], skipped: 0 }
  for (const entry of entries) await walkEntry(entry, '', 0, out)
  return out
}
/**
 * Must be called **synchronously** inside the `drop` handler — the browser invalidates the
 * DataTransfer after the event returns. Then await `candidatesFromEntries(...)`.
 */
export function entriesFromDataTransfer(dt: DataTransfer): { entries: EntryLike[]; fallbackFiles: File[] } {
  const entries: EntryLike[] = []
  const items = Array.from(dt.items ?? [])
  for (const item of items) {
    if (item.kind !== 'file') continue
    const entry = (item as DataTransferItem & { webkitGetAsEntry?(): EntryLike | null }).webkitGetAsEntry?.()
    if (entry) entries.push(entry)
  }
  return { entries, fallbackFiles: entries.length === 0 ? Array.from(dt.files ?? []) : [] }
}

/** Convenience: everything dropped, folders included. Call `entriesFromDataTransfer` first if you `await` anything before this. */
export async function candidatesFromDrop(dt: DataTransfer): Promise<CollectedFiles> {
  const { entries, fallbackFiles } = entriesFromDataTransfer(dt)
  return entries.length > 0 ? candidatesFromEntries(entries) : candidatesFromFiles(fallbackFiles)
}

/** True if the drag carries files (so we show the drop overlay, not for dragged text/links). */
export function dragHasFiles(dt: DataTransfer | null): boolean {
  return !!dt && Array.from(dt.types ?? []).includes('Files')
}
