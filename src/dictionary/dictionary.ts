import type { BoundlessDatabase } from '@/db/boundlessDb'
import { KV_KEYS, type DictionaryMeta } from '@/db/schema'

/** One meaning of a word. */
export interface DictionarySense {
  partOfSpeech: string
  definition: string
  example?: string
  synonyms: string[]
}

export interface DictionaryEntry {
  word: string
  ipa?: string
  /** The inflected form you looked up, if it redirected here ("ran" → run). */
  resolvedFrom?: string
  senses: DictionarySense[]
}

export async function getDictionaryMeta(database: BoundlessDatabase): Promise<DictionaryMeta | null> {
  const row = await database.kv.get(KV_KEYS.dictionaryMeta)
  const v = row?.value as Partial<DictionaryMeta> | undefined
  if (!v || typeof v.name !== 'string') return null
  return { name: v.name, source: v.source, wordCount: Number(v.wordCount) || 0, installedAt: Number(v.installedAt) || 0 }
}

export async function removeDictionary(database: BoundlessDatabase): Promise<void> {
  await database.transaction('rw', [database.dictionaryWords, database.kv], async () => {
    await database.dictionaryWords.clear()
    await database.kv.delete(KV_KEYS.dictionaryMeta)
  })
}

/** Decodes the stored `meanings` JSON. Anything malformed yields no senses (never throws). */
export function parseMeanings(raw: string): DictionarySense[] {
  let decoded: unknown
  try {
    decoded = JSON.parse(raw)
  } catch {
    return []
  }
  if (!Array.isArray(decoded)) return []
  const senses: DictionarySense[] = []
  for (const item of decoded) {
    if (typeof item !== 'object' || item === null) continue
    const o = item as Record<string, unknown>
    const definition = typeof o.definition === 'string' ? o.definition.trim() : ''
    if (!definition) continue
    const example = typeof o.example === 'string' ? o.example.trim() : ''
    const synonyms = Array.isArray(o.synonyms)
      ? o.synonyms.filter((s): s is string => typeof s === 'string').map((s) => s.trim()).filter(Boolean)
      : []
    const pos = typeof o.pos === 'string' ? o.pos.trim() : ''
    senses.push({ partOfSpeech: pos || 'other', definition, ...(example ? { example } : {}), synonyms })
  }
  return senses
}

const MAX_REDIRECTS = 2

async function resolveWord(
  database: BoundlessDatabase,
  key: string,
  resolvedFrom: string | undefined,
  depth: number,
): Promise<DictionaryEntry | undefined> {
  const row = await database.dictionaryWords.get(key)
  if (!row) return undefined
  const senses = parseMeanings(row.meanings)
  if (senses.length === 0) {
    const next = row.pointsTo?.trim().toLowerCase()
    if (next && next !== key && depth < MAX_REDIRECTS) return resolveWord(database, next, resolvedFrom ?? row.word, depth + 1)
    return undefined
  }
  return { word: row.word, ...(row.ipa ? { ipa: row.ipa } : {}), ...(resolvedFrom ? { resolvedFrom } : {}), senses }
}

/** Looks the candidates up in the installed dictionary, in order. Returns the first hit. */
export async function lookupDictionary(database: BoundlessDatabase, candidates: readonly string[]): Promise<DictionaryEntry | null> {
  for (const key of candidates) {
    const hit = await resolveWord(database, key, undefined, 0)
    if (hit) return hit
  }
  return null
}
