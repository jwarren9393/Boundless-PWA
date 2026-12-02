import type { BoundlessDatabase } from '@/db/boundlessDb'
import { listGlossaries, getOptOuts, installGlossary, parseGlossary } from './glossaries'
import { readJsonBytes } from './gzip'

/**
 * The glossary packs that ship with the app (copied from the Flutter app into
 * `public/glossaries/`). On launch each one is decoded in the browser
 * (`DecompressionStream`) and stored in IndexedDB — once. If the owner removes one,
 * its id is remembered and it is not re-added until they choose "Restore bundled glossaries".
 */
export interface BundledGlossary {
  id: string
  name: string
  /** Where the (gzipped) pack is served from. */
  url: string
}

export const BUNDLED_GLOSSARIES: readonly BundledGlossary[] = [
  { id: 'tolkien', name: 'Tolkien', url: '/glossaries/tolkien.json.gz' },
  { id: 'asoiaf', name: 'A Song of Ice and Fire', url: '/glossaries/asoiaf.json.gz' },
  { id: 'cosmere', name: 'Cosmere', url: '/glossaries/cosmere.json.gz' },
  { id: 'wheel-of-time', name: 'Wheel of Time', url: '/glossaries/wheel-of-time.json.gz' },
]

export const GLOSSARY_ATTRIBUTION =
  'Series glossaries adapted from Fictionaries StarDict packs (GFDL 1.3), themselves derived from fan wiki content ' +
  '(Tolkien Gateway, A Wiki of Ice and Fire, Coppermind, Encyclopaedia WoT, etc.). Not affiliated with those wikis or the original authors.'

export function isBundledGlossaryId(id: string): boolean {
  return BUNDLED_GLOSSARIES.some((g) => g.id === id)
}

/** Fetches a bundled pack and returns its parsed JSON. Replaceable in tests. */
export type GlossaryLoader = (spec: BundledGlossary) => Promise<unknown>

export const fetchBundledGlossary: GlossaryLoader = async (spec) => {
  const response = await fetch(spec.url)
  if (!response.ok) throw new Error(`Could not download ${spec.name} (${response.status}).`)
  return readJsonBytes(new Uint8Array(await response.arrayBuffer()))
}

export interface SeedResult {
  /** Ids installed during this run. */
  installed: string[]
  failed: { id: string; message: string }[]
}

/**
 * Installs every bundled pack that is neither installed nor opted out. A failure
 * (e.g. offline on the very first launch) is reported and retried on the next launch;
 * it never blocks the other packs.
 */
export async function ensureBundledGlossaries(
  database: BoundlessDatabase,
  load: GlossaryLoader = fetchBundledGlossary,
  onStart?: (spec: BundledGlossary) => void,
): Promise<SeedResult> {
  const [existing, optedOut] = await Promise.all([listGlossaries(database), getOptOuts(database)])
  const have = new Set(existing.map((p) => p.id))
  const result: SeedResult = { installed: [], failed: [] }
  for (const spec of BUNDLED_GLOSSARIES) {
    if (have.has(spec.id) || optedOut.includes(spec.id)) continue
    onStart?.(spec)
    try {
      const parsed = parseGlossary(await load(spec), spec.name)
      // The id of a bundled pack is fixed by the app, whatever the file says.
      await installGlossary(database, { ...parsed, id: spec.id, name: parsed.name || spec.name }, { bundled: true })
      result.installed.push(spec.id)
    } catch (e) {
      result.failed.push({ id: spec.id, message: e instanceof Error ? e.message : 'Unknown error' })
    }
  }
  return result
}
