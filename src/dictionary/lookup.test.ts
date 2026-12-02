import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import { freshDb } from '@/test/helpers'
import { getDictionaryMeta, parseMeanings, removeDictionary } from './dictionary'
import { DICTIONARY_PACK_FORMAT, DictionaryPackError, installDictionaryPack, rowFromLine, type DictionaryInstallProgress } from './dictionaryPack'
import { installGlossary, parseGlossary, removeGlossary, setGlossaryEnabled } from './glossaries'
import { lookupWord } from './lookup'

let db: BoundlessDatabase
beforeEach(async () => {
  db = await freshDb()
})

const header = JSON.stringify({ format: DICTIONARY_PACK_FORMAT, version: 1, name: 'Test dictionary', source: 'unit test' })
const line = (o: object) => JSON.stringify(o)
const packText = (...lines: string[]) => [header, ...lines].join('\n') + '\n'
const pack = (text: string) => new Blob([text])

const SAMPLE = packText(
  line({ w: 'run', i: '/ɹʌn/', m: [{ pos: 'verb', definition: 'To move quickly on foot.', example: 'She ran home.', synonyms: ['sprint', 'dash'] }] }),
  line({ w: 'ran', p: 'run' }),
  line({ w: 'kwisatz', m: [{ pos: 'noun', definition: 'The plain-English dictionary says this is nothing.' }] }),
  line({ w: 'dragon', m: [{ pos: 'noun', definition: 'A mythical fire-breathing reptile.' }] }),
)

describe('installDictionaryPack', () => {
  it('installs words, follows the header and reports progress', async () => {
    const progress: DictionaryInstallProgress[] = []
    const meta = await installDictionaryPack(db, pack(SAMPLE), { onProgress: (p) => progress.push(p), now: 42 })
    expect(meta).toEqual({ name: 'Test dictionary', source: 'unit test', wordCount: 4, installedAt: 42 })
    expect(await getDictionaryMeta(db)).toMatchObject({ name: 'Test dictionary', wordCount: 4 })
    expect(await db.dictionaryWords.count()).toBe(4)
    expect(progress.at(-1)).toMatchObject({ fraction: 1, words: 4 })
  })

  it('reads gzipped packs too', async () => {
    const zipped = await new Response(pack(SAMPLE).stream().pipeThrough(new CompressionStream('gzip'))).blob()
    expect((await installDictionaryPack(db, zipped)).wordCount).toBe(4)
  })

  it('rejects a file that is not a pack without touching the installed dictionary', async () => {
    await installDictionaryPack(db, pack(SAMPLE))
    await expect(installDictionaryPack(db, pack('{"hello":"world"}\n'))).rejects.toThrow(DictionaryPackError)
    await expect(installDictionaryPack(db, pack('this is not json'))).rejects.toThrow(/not a dictionary pack/)
    await expect(installDictionaryPack(db, pack(''))).rejects.toThrow(/empty/)
    expect(await db.dictionaryWords.count()).toBe(4)
    expect(await getDictionaryMeta(db)).not.toBeNull()
  })

  it('rejects packs from a newer version and packs with no words (leaving nothing half-installed)', async () => {
    await expect(installDictionaryPack(db, pack(JSON.stringify({ format: DICTIONARY_PACK_FORMAT, version: 9 }) + '\n'))).rejects.toThrow(/newer version/)
    await expect(installDictionaryPack(db, pack(packText()))).rejects.toThrow(/no words/)
    expect(await getDictionaryMeta(db)).toBeNull()
    expect(await db.dictionaryWords.count()).toBe(0)
  })

  it('replaces the previous dictionary and can be cancelled cleanly', async () => {
    await installDictionaryPack(db, pack(SAMPLE))
    await installDictionaryPack(db, pack(packText(line({ w: 'solo', m: [{ pos: 'noun', definition: 'Alone.' }] }))))
    expect(await db.dictionaryWords.count()).toBe(1)

    const abort = new AbortController()
    abort.abort()
    await expect(installDictionaryPack(db, pack(SAMPLE), { signal: abort.signal })).rejects.toThrow(/cancelled/)
    expect(await getDictionaryMeta(db)).not.toBeNull() // cancelled before anything was replaced
  })

  it('skips broken lines instead of failing', async () => {
    const meta = await installDictionaryPack(db, pack(packText('not json', line({ w: 'ok', m: [{ pos: 'noun', definition: 'Fine.' }] }), line({ nothing: true }))))
    expect(meta.wordCount).toBe(1)
  })
})

describe('rowFromLine / parseMeanings', () => {
  it('lowercases words and keeps pointers', () => {
    expect(rowFromLine('{"w":"Ran","p":"Run"}')).toMatchObject({ word: 'ran', pointsTo: 'run' })
    expect(rowFromLine('{"w":"","m":[]}')).toBeNull()
  })
  it('ignores malformed meanings', () => {
    expect(parseMeanings('not json')).toEqual([])
    expect(parseMeanings('[{"pos":"noun"},{"definition":"ok"}]')).toEqual([{ partOfSpeech: 'other', definition: 'ok', synonyms: [] }])
  })
})

describe('lookupWord (glossaries first, then the English dictionary)', () => {
  const glossary = (id: string, name: string, terms: Record<string, string>) => installGlossary(db, parseGlossary({ id, name, terms }))

  it('finds a dictionary word, following "ran" → "run"', async () => {
    await installDictionaryPack(db, pack(SAMPLE))
    const r = await lookupWord(db, 'ran')
    expect(r.primary).toBe('dictionary')
    expect(r.entry).toMatchObject({ word: 'run', resolvedFrom: 'ran', ipa: '/ɹʌn/' })
    expect(r.entry?.senses[0]).toMatchObject({ partOfSpeech: 'verb', synonyms: ['sprint', 'dash'] })
  })

  it('puts a series glossary ahead of the English dictionary for the same word', async () => {
    await installDictionaryPack(db, pack(SAMPLE))
    await glossary('dune', 'Dune', { Kwisatz: 'A being who can be in many places at once.' })
    const r = await lookupWord(db, 'Kwisatz')
    expect(r.primary).toBe('glossary')
    expect(r.glossary[0]).toMatchObject({ packName: 'Dune', definition: 'A being who can be in many places at once.' })
    expect(r.entry?.word).toBe('kwisatz') // both are returned; the sheet shows the glossary on top
  })

  it('matches multi-word glossary terms before falling back to the first word', async () => {
    await installDictionaryPack(db, pack(SAMPLE))
    await glossary('wot', 'Wheel of Time', { 'Aes Sedai': 'A woman who can channel.' })
    expect((await lookupWord(db, '“Aes Sedai,”')).glossary[0].word).toBe('Aes Sedai')
    // A selection the glossary doesn't know falls back to its first word in the dictionary.
    const r = await lookupWord(db, 'dragon wings')
    expect(r.primary).toBe('dictionary')
    expect(r.entry?.word).toBe('dragon')
  })

  it("handles possessives (\"Aragorn's\" finds Aragorn)", async () => {
    await glossary('tolkien', 'Tolkien', { Aragorn: 'A Ranger of the North.' })
    expect((await lookupWord(db, 'Aragorn’s')).glossary).toHaveLength(1)
  })

  it('shows several glossaries that know the same word, A→Z by pack name', async () => {
    await glossary('b', 'Beta', { Shadow: 'From beta.' })
    await glossary('a', 'Alpha', { Shadow: 'From alpha.' })
    const r = await lookupWord(db, 'shadow')
    expect(r.glossary.map((h) => h.packName)).toEqual(['Alpha', 'Beta'])
  })

  it('ignores disabled and removed glossaries', async () => {
    await glossary('a', 'Alpha', { Shadow: 'From alpha.' })
    await setGlossaryEnabled(db, 'a', false)
    expect((await lookupWord(db, 'shadow')).primary).toBe('none')
    await setGlossaryEnabled(db, 'a', true)
    expect((await lookupWord(db, 'shadow')).primary).toBe('glossary')
    await removeGlossary(db, 'a')
    expect((await lookupWord(db, 'shadow')).primary).toBe('none')
  })

  it('says whether a dictionary is installed when nothing is found', async () => {
    expect(await lookupWord(db, 'zzzz')).toMatchObject({ primary: 'none', dictionaryInstalled: false, entry: null })
    await installDictionaryPack(db, pack(SAMPLE))
    expect(await lookupWord(db, 'zzzz')).toMatchObject({ primary: 'none', dictionaryInstalled: true })
    await removeDictionary(db)
    expect((await lookupWord(db, 'run')).dictionaryInstalled).toBe(false)
  })

  it('returns nothing for an empty selection', async () => {
    expect((await lookupWord(db, '  …  ')).primary).toBe('none')
  })
})
