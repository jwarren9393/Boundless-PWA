import type { BoundlessDatabase } from '@/db/boundlessDb'
import { KV_KEYS, type DictionaryMeta, type DictionaryWordRow } from '@/db/schema'
import { isGzip } from './gzip'

/**
 * Installable English dictionary pack.
 *
 * The Flutter app's dictionary is a 140 MB SQLite file, which a browser can't open without
 * shipping a database engine. So the PWA uses a streaming-friendly text format instead:
 * **one JSON object per line** (NDJSON), optionally gzipped (`.ndjson.gz`):
 *
 *   {"format":"boundless-dictionary-pack","version":1,"name":"…","source":"…"}   ← first line
 *   {"w":"run","i":"/ɹʌn/","m":[{"pos":"verb","definition":"…","example":"…","synonyms":["…"]}]}
 *   {"w":"ran","p":"run"}                                                         ← "ran" points to "run"
 *
 * Make one from the Flutter database with `node scripts/convert-dictionary.mjs` (see the README).
 * Lines are read as a stream, so even a pack with hundreds of thousands of words never has to
 * fit in memory as a single string.
 */

export const DICTIONARY_PACK_FORMAT = 'boundless-dictionary-pack'
const BATCH = 4000

export class DictionaryPackError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'DictionaryPackError'
  }
}

export interface DictionaryInstallProgress {
  /** 0..1 of the (compressed) file read so far. */
  fraction: number
  words: number
}

export interface DictionaryInstallOptions {
  onProgress?(p: DictionaryInstallProgress): void
  signal?: AbortSignal
  now?: number
}

interface PackHeader {
  format?: unknown
  version?: unknown
  name?: unknown
  source?: unknown
}

/** Splits a stream of text chunks into lines. */
async function* lines(stream: ReadableStream<string>): AsyncGenerator<string> {
  const reader = stream.getReader()
  let buffer = ''
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buffer += value
      let nl: number
      while ((nl = buffer.indexOf('\n')) >= 0) {
        yield buffer.slice(0, nl)
        buffer = buffer.slice(nl + 1)
      }
    }
    if (buffer.length > 0) yield buffer
  } finally {
    reader.releaseLock()
  }
}

export function rowFromLine(line: string): DictionaryWordRow | null {
  let o: Record<string, unknown>
  try {
    o = JSON.parse(line) as Record<string, unknown>
  } catch {
    return null
  }
  const word = typeof o.w === 'string' ? o.w.trim().toLowerCase() : ''
  if (!word) return null
  const m = Array.isArray(o.m) ? o.m : []
  const pointsTo = typeof o.p === 'string' && o.p.trim() ? o.p.trim().toLowerCase() : undefined
  if (m.length === 0 && !pointsTo) return null
  const ipa = typeof o.i === 'string' && o.i.trim() ? o.i.trim() : undefined
  return { word, ...(ipa ? { ipa } : {}), ...(pointsTo ? { pointsTo } : {}), meanings: JSON.stringify(m) }
}

/**
 * Replaces the installed dictionary with the pack in `file`. If anything goes wrong (or you cancel),
 * the half-written dictionary is removed so lookups never see a partial one.
 */
export async function installDictionaryPack(
  database: BoundlessDatabase,
  file: Blob,
  options: DictionaryInstallOptions = {},
): Promise<DictionaryMeta> {
  const total = Math.max(1, file.size)
  const head = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  let read = 0
  const counter = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      read += chunk.byteLength
      controller.enqueue(chunk)
    },
  })
  let bytes: ReadableStream<Uint8Array> = file.stream().pipeThrough(counter)
  if (isGzip(head)) bytes = bytes.pipeThrough(new DecompressionStream('gzip') as unknown as TransformStream<Uint8Array, Uint8Array>)
  const text = bytes.pipeThrough(new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>)

  const iterator = lines(text)[Symbol.asyncIterator]()
  const nextLine = async (): Promise<string | undefined> => {
    for (;;) {
      if (options.signal?.aborted) throw new DictionaryPackError('Installation cancelled.')
      const { value, done } = await iterator.next()
      if (done) return undefined
      const line = value.trim()
      if (line) return line
    }
  }

  // Check the header BEFORE touching the installed dictionary, so picking the wrong file can't wipe it.
  let header: PackHeader
  try {
    const first = await nextLine()
    if (first === undefined) throw new DictionaryPackError('This file is empty.')
    try {
      header = JSON.parse(first.replace(/^\uFEFF/, '')) as PackHeader
    } catch {
      throw new DictionaryPackError('This file is not a dictionary pack (the first line is not JSON).')
    }
    if (header?.format !== DICTIONARY_PACK_FORMAT) throw new DictionaryPackError('This file is not a Boundless dictionary pack.')
    if (typeof header.version === 'number' && header.version > 1) {
      throw new DictionaryPackError('This dictionary pack was made by a newer version of the app.')
    }
  } catch (e) {
    await iterator.return?.(undefined)
    if (e instanceof DictionaryPackError) throw e
    throw new DictionaryPackError(e instanceof Error && e.message ? `Could not read this file: ${e.message}` : 'Could not read this file.')
  }

  await database.transaction('rw', [database.dictionaryWords, database.kv], async () => {
    await database.dictionaryWords.clear()
    await database.kv.delete(KV_KEYS.dictionaryMeta)
  })

  try {
    let batch: DictionaryWordRow[] = []
    let words = 0
    for (let line = await nextLine(); line !== undefined; line = await nextLine()) {
      const row = rowFromLine(line)
      if (!row) continue
      batch.push(row)
      if (batch.length >= BATCH) {
        await database.dictionaryWords.bulkPut(batch)
        words += batch.length
        batch = []
        options.onProgress?.({ fraction: Math.min(1, read / total), words })
      }
    }
    if (batch.length > 0) {
      await database.dictionaryWords.bulkPut(batch)
      words += batch.length
    }
    if (words === 0) throw new DictionaryPackError('This dictionary pack has no words.')
    const meta: DictionaryMeta = {
      name: typeof header.name === 'string' && header.name.trim() ? header.name.trim() : 'English dictionary',
      ...(typeof header.source === 'string' && header.source.trim() ? { source: header.source.trim() } : {}),
      wordCount: words,
      installedAt: options.now ?? Date.now(),
    }
    await database.kv.put({ key: KV_KEYS.dictionaryMeta, value: meta, updatedAt: meta.installedAt })
    options.onProgress?.({ fraction: 1, words })
    return meta
  } catch (e) {
    await database.dictionaryWords.clear()
    await database.kv.delete(KV_KEYS.dictionaryMeta)
    if (e instanceof DictionaryPackError) throw e
    throw new DictionaryPackError(e instanceof Error && e.message ? `Could not read this file: ${e.message}` : 'Could not read this file.')
  }
}
