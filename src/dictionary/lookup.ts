import type { BoundlessDatabase } from '@/db/boundlessDb'
import { lookupDictionary, getDictionaryMeta, type DictionaryEntry } from './dictionary'
import { lookupCandidates } from './normalize'

export interface GlossaryHit {
  packId: string
  packName: string
  word: string
  definition: string
  partOfSpeech?: string
}

export interface LookupResult {
  /** What was asked for (as typed / selected). */
  query: string
  /** Glossary matches from enabled packs (checked first). */
  glossary: GlossaryHit[]
  /** English dictionary entry, if a dictionary is installed and knows the word. */
  entry: DictionaryEntry | null
  dictionaryInstalled: boolean
  /** Which source answered first: glossaries win over the English dictionary. */
  primary: 'glossary' | 'dictionary' | 'none'
}

/** Glossary matches for the first candidate that any enabled pack knows. */
export async function lookupGlossary(database: BoundlessDatabase, candidates: readonly string[]): Promise<GlossaryHit[]> {
  if (candidates.length === 0) return []
  const packs = new Map((await database.glossaryPacks.toArray()).filter((p) => p.enabled).map((p) => [p.id, p]))
  if (packs.size === 0) return []
  for (const key of candidates) {
    const rows = await database.glossaryTerms.where('key').equals(key).toArray()
    const hits: GlossaryHit[] = []
    for (const r of rows) {
      const pack = packs.get(r.packId)
      if (!pack) continue
      hits.push({
        packId: pack.id,
        packName: pack.name,
        word: r.word,
        definition: r.definition,
        ...(r.partOfSpeech ? { partOfSpeech: r.partOfSpeech } : {}),
      })
    }
    if (hits.length > 0) return hits.sort((a, b) => a.packName.localeCompare(b.packName, undefined, { sensitivity: 'base' }))
  }
  return []
}

/**
 * The reader's one look-up call: **series glossaries first**, then the English dictionary.
 * (Both are returned when both know the word; the sheet shows the glossary on top.)
 */
export async function lookupWord(database: BoundlessDatabase, raw: string): Promise<LookupResult> {
  const candidates = lookupCandidates(raw)
  const [glossary, meta] = await Promise.all([lookupGlossary(database, candidates), getDictionaryMeta(database)])
  const entry = meta ? await lookupDictionary(database, candidates) : null
  return {
    query: raw.trim(),
    glossary,
    entry,
    dictionaryInstalled: meta !== null,
    primary: glossary.length > 0 ? 'glossary' : entry ? 'dictionary' : 'none',
  }
}
