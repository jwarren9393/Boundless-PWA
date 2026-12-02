import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import { freshDb } from '@/test/helpers'
import { BUNDLED_GLOSSARIES, ensureBundledGlossaries, type GlossaryLoader } from './bundled'
import {
  clearOptOuts,
  getOptOuts,
  GlossaryFormatError,
  installGlossary,
  listGlossaries,
  parseGlossary,
  removeGlossary,
  setGlossaryEnabled,
} from './glossaries'
import { maybeGunzip, readJsonBytes } from './gzip'

let db: BoundlessDatabase
beforeEach(async () => {
  db = await freshDb()
})

async function gzip(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

describe('parseGlossary', () => {
  it('reads a map of terms (strings or objects)', () => {
    const g = parseGlossary({ id: 'tolkien', name: 'Tolkien', terms: { Ainur: 'Holy ones.', Balrog: { definition: 'A demon.', partOfSpeech: 'noun' } } })
    expect(g.id).toBe('tolkien')
    expect(g.terms).toHaveLength(2)
    expect(g.terms.find((t) => t.key === 'balrog')).toMatchObject({ word: 'Balrog', definition: 'A demon.', partOfSpeech: 'noun' })
  })
  it('reads a list of terms and makes an id from the name', () => {
    const g = parseGlossary({ name: 'My Series!', terms: [{ word: 'Zorb', definition: 'A thing.' }, { word: '', definition: 'no word' }] })
    expect(g.id).toBe('my-series')
    expect(g.terms.map((t) => t.key)).toEqual(['zorb'])
  })
  it('keeps the fuller definition when two spellings collapse to one key', () => {
    const g = parseGlossary({ name: 'x', terms: { 'Aes Sedai': 'short', 'aes  sedai': 'a much longer definition' } })
    expect(g.terms).toHaveLength(1)
    expect(g.terms[0].definition).toBe('a much longer definition')
  })
  it('skips terms with no definition and rejects things that are not glossaries', () => {
    expect(parseGlossary({ name: 'x', terms: { a: 'ok', b: '', c: { nothing: 1 } } }).terms).toHaveLength(1)
    expect(() => parseGlossary([])).toThrow(GlossaryFormatError)
    expect(() => parseGlossary({ name: 'x' })).toThrow(/no "terms"/)
    expect(() => parseGlossary({ name: 'x', terms: {} })).toThrow(/no usable terms/)
  })
})

describe('gzip helpers', () => {
  it('decodes gzip and passes plain data through', async () => {
    const zipped = await gzip('{"a":1}')
    expect(await readJsonBytes(zipped)).toEqual({ a: 1 })
    expect(await readJsonBytes(new TextEncoder().encode('{"b":2}'))).toEqual({ b: 2 })
    expect(new TextDecoder().decode(await maybeGunzip(zipped))).toBe('{"a":1}')
  })
})

describe('installing, enabling and removing', () => {
  const pack = (id: string) => parseGlossary({ id, name: id.toUpperCase(), terms: { alpha: 'first', beta: 'second' } })

  it('installs a pack and lists it', async () => {
    const row = await installGlossary(db, pack('abc'), { now: 5 })
    expect(row).toMatchObject({ id: 'abc', termCount: 2, enabled: true, bundled: false, installedAt: 5 })
    expect((await listGlossaries(db)).map((p) => p.id)).toEqual(['abc'])
    expect(await db.glossaryTerms.count()).toBe(2)
  })
  it('re-installing replaces the terms and keeps the enabled switch', async () => {
    await installGlossary(db, pack('abc'))
    await setGlossaryEnabled(db, 'abc', false)
    await installGlossary(db, parseGlossary({ id: 'abc', name: 'ABC', terms: { gamma: 'only one' } }))
    expect(await db.glossaryTerms.count()).toBe(1)
    expect((await listGlossaries(db))[0].enabled).toBe(false)
  })
  it('removing a custom pack deletes its terms; removing a bundled one is remembered', async () => {
    await installGlossary(db, pack('mine'))
    await installGlossary(db, pack('tolkien'), { bundled: true })
    await removeGlossary(db, 'mine')
    expect(await getOptOuts(db)).toEqual([])
    await removeGlossary(db, 'tolkien')
    expect(await getOptOuts(db)).toEqual(['tolkien'])
    expect(await db.glossaryTerms.count()).toBe(0)
    expect(await listGlossaries(db)).toEqual([])
  })
  it('installing a bundled pack by hand forgets the opt-out', async () => {
    await installGlossary(db, pack('tolkien'), { bundled: true })
    await removeGlossary(db, 'tolkien')
    await installGlossary(db, pack('tolkien'), { bundled: true })
    expect(await getOptOuts(db)).toEqual([])
  })
})

describe('ensureBundledGlossaries (auto-seeding)', () => {
  const loader: GlossaryLoader = async (spec) => ({ name: spec.name, terms: { [`${spec.id}-term`]: `from ${spec.id}` } })

  it('installs every bundled pack once', async () => {
    const first = await ensureBundledGlossaries(db, loader)
    expect(first.installed.sort()).toEqual(BUNDLED_GLOSSARIES.map((g) => g.id).sort())
    expect((await listGlossaries(db)).every((p) => p.bundled)).toBe(true)
    const second = await ensureBundledGlossaries(db, loader)
    expect(second.installed).toEqual([])
  })
  it('does not bring back a pack the owner removed, until they restore the built-ins', async () => {
    await ensureBundledGlossaries(db, loader)
    await removeGlossary(db, 'cosmere')
    expect((await ensureBundledGlossaries(db, loader)).installed).toEqual([])
    expect((await listGlossaries(db)).some((p) => p.id === 'cosmere')).toBe(false)
    await clearOptOuts(db)
    expect((await ensureBundledGlossaries(db, loader)).installed).toEqual(['cosmere'])
  })
  it('reports a failed download and still installs the others', async () => {
    const flaky: GlossaryLoader = async (spec) => {
      if (spec.id === 'asoiaf') throw new Error('offline')
      return loader(spec)
    }
    const result = await ensureBundledGlossaries(db, flaky)
    expect(result.failed).toEqual([{ id: 'asoiaf', message: 'offline' }])
    expect(result.installed).toHaveLength(BUNDLED_GLOSSARIES.length - 1)
    // Next launch retries just the missing one.
    expect((await ensureBundledGlossaries(db, loader)).installed).toEqual(['asoiaf'])
  })
  it('forces the bundled id even if the file says another', async () => {
    await ensureBundledGlossaries(db, async (spec) => ({ id: 'something-else', name: spec.name, terms: { x: 'y' } }))
    expect((await listGlossaries(db)).map((p) => p.id).sort()).toEqual(BUNDLED_GLOSSARIES.map((g) => g.id).sort())
  })
})

describe('the glossary files that ship with the app', () => {
  it.each(BUNDLED_GLOSSARIES.map((g) => [g.id, g.url] as const))('%s decodes and parses', async (id, url) => {
    const bytes = new Uint8Array(readFileSync(resolve(__dirname, '../../public', url.replace(/^\//, ''))))
    const parsed = parseGlossary(await readJsonBytes(bytes), id)
    expect(parsed.terms.length).toBeGreaterThan(50)
    expect(parsed.terms.every((t) => t.definition.length > 0)).toBe(true)
  })
})
