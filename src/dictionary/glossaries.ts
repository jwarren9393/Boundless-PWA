import type { BoundlessDatabase } from '@/db/boundlessDb'
import { KV_KEYS, type GlossaryPackRow, type GlossaryTermRow } from '@/db/schema'
import { normalizePhrase } from './normalize'

/**
 * Series glossaries: invented words and names that a normal dictionary does not
 * know (Ainur, Aes Sedai, Kwisatz…). They are checked **before** the English dictionary.
 *
 * Pack file format (same as the Flutter app, so its `.json.gz` packs work as-is):
 *   { "id": "tolkien", "name": "Tolkien",
 *     "terms": { "Ainur": "text"  |  { "definition": "text", "partOfSpeech": "noun" } } }
 * `terms` may also be a list of `{ word, definition, partOfSpeech? }`.
 */

export class GlossaryFormatError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'GlossaryFormatError'
  }
}

export interface ParsedGlossary {
  id: string
  name: string
  terms: Omit<GlossaryTermRow, 'packId'>[]
}

function slugify(value: string): string {
  const slug = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug || 'glossary'
}

function text(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** Reads a pack from parsed JSON. Forgiving about odd terms (skipped), strict about "is this a glossary at all". */
export function parseGlossary(raw: unknown, fallbackName = 'Custom glossary'): ParsedGlossary {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    throw new GlossaryFormatError('This file is not a glossary (expected a JSON object with "terms").')
  }
  const obj = raw as Record<string, unknown>
  const name = text(obj.name) || fallbackName
  const id = text(obj.id) || slugify(name)

  const entries: [string, unknown][] = []
  if (Array.isArray(obj.terms)) {
    for (const t of obj.terms) {
      if (typeof t === 'object' && t !== null) entries.push([text((t as Record<string, unknown>).word), t])
    }
  } else if (typeof obj.terms === 'object' && obj.terms !== null) {
    entries.push(...Object.entries(obj.terms as Record<string, unknown>))
  } else {
    throw new GlossaryFormatError('This file is not a glossary (it has no "terms").')
  }

  const byKey = new Map<string, Omit<GlossaryTermRow, 'packId'>>()
  for (const [word, value] of entries) {
    const key = normalizePhrase(word)
    if (!key) continue
    let definition = ''
    let partOfSpeech: string | undefined
    let display = word.trim()
    if (typeof value === 'string') {
      definition = value.trim()
    } else if (typeof value === 'object' && value !== null) {
      const v = value as Record<string, unknown>
      definition = text(v.definition) || text(v.def)
      partOfSpeech = text(v.partOfSpeech) || text(v.pos) || undefined
      display = text(v.word) || display
    }
    if (!definition) continue
    const row: Omit<GlossaryTermRow, 'packId'> = { key, word: display, definition, ...(partOfSpeech ? { partOfSpeech } : {}) }
    const prev = byKey.get(key)
    // Two spellings that normalise to the same key: keep the fuller definition.
    if (!prev || prev.definition.length < definition.length) byKey.set(key, row)
  }
  if (byKey.size === 0) throw new GlossaryFormatError('This glossary has no usable terms.')
  return { id, name, terms: [...byKey.values()] }
}

// ---------------------------------------------------------------- storage

const INSERT_BATCH = 2000

export interface InstallOptions {
  bundled?: boolean
  now?: number
}

/** Installs (or replaces) a pack. Existing terms of the same id are removed first. */
export async function installGlossary(
  database: BoundlessDatabase,
  parsed: ParsedGlossary,
  options: InstallOptions = {},
): Promise<GlossaryPackRow> {
  const now = options.now ?? Date.now()
  const previous = await database.glossaryPacks.get(parsed.id)
  const row: GlossaryPackRow = {
    id: parsed.id,
    name: parsed.name,
    bundled: options.bundled ?? previous?.bundled ?? false,
    enabled: previous?.enabled ?? true,
    termCount: parsed.terms.length,
    installedAt: now,
  }
  await database.glossaryTerms.where('packId').equals(parsed.id).delete()
  // Batches keep each IndexedDB transaction small so big packs don't stall the page.
  for (let i = 0; i < parsed.terms.length; i += INSERT_BATCH) {
    const batch = parsed.terms.slice(i, i + INSERT_BATCH).map((t) => ({ ...t, packId: parsed.id }))
    await database.glossaryTerms.bulkPut(batch)
  }
  await database.glossaryPacks.put(row)
  // Re-installing a bundled pack by hand means "I want it back".
  if (row.bundled) await removeOptOut(database, row.id)
  return row
}

export async function listGlossaries(database: BoundlessDatabase): Promise<GlossaryPackRow[]> {
  const rows = await database.glossaryPacks.toArray()
  return rows.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
}

export async function setGlossaryEnabled(database: BoundlessDatabase, id: string, enabled: boolean): Promise<void> {
  await database.glossaryPacks.update(id, { enabled })
}

/** Removes a pack. Removing a *bundled* pack is remembered so it is not silently re-added on the next launch. */
export async function removeGlossary(database: BoundlessDatabase, id: string): Promise<void> {
  const pack = await database.glossaryPacks.get(id)
  await database.transaction('rw', [database.glossaryPacks, database.glossaryTerms, database.kv], async () => {
    await database.glossaryTerms.where('packId').equals(id).delete()
    await database.glossaryPacks.delete(id)
    if (pack?.bundled) await addOptOut(database, id)
  })
}

export async function getOptOuts(database: BoundlessDatabase): Promise<string[]> {
  const row = await database.kv.get(KV_KEYS.glossaryOptOuts)
  return Array.isArray(row?.value) ? (row.value as unknown[]).filter((v): v is string => typeof v === 'string') : []
}

async function addOptOut(database: BoundlessDatabase, id: string): Promise<void> {
  const current = await getOptOuts(database)
  if (current.includes(id)) return
  await database.kv.put({ key: KV_KEYS.glossaryOptOuts, value: [...current, id], updatedAt: Date.now() })
}

async function removeOptOut(database: BoundlessDatabase, id: string): Promise<void> {
  const current = await getOptOuts(database)
  if (!current.includes(id)) return
  await database.kv.put({ key: KV_KEYS.glossaryOptOuts, value: current.filter((x) => x !== id), updatedAt: Date.now() })
}

/** Forget every opt-out so the next seeding run brings all bundled glossaries back. */
export async function clearOptOuts(database: BoundlessDatabase): Promise<void> {
  await database.kv.delete(KV_KEYS.glossaryOptOuts)
}
