import { describe, expect, it } from 'vitest'
import { lookupCandidates, normalizePhrase, normalizeWord, wordAt } from './normalize'

describe('normalizePhrase', () => {
  it('lowercases, trims and removes edge punctuation', () => {
    expect(normalizePhrase('  “Aes   Sedai,” ')).toBe('aes sedai')
    expect(normalizePhrase('(Ilúvatar)')).toBe('ilúvatar')
  })
  it('keeps letters from every script, digits, inner apostrophes and hyphens', () => {
    expect(normalizePhrase('Fëanor')).toBe('fëanor')
    expect(normalizePhrase('Kar’a’carn')).toBe("kar'a'carn")
    expect(normalizePhrase('Half-elf')).toBe('half-elf')
  })
  it('returns null when nothing usable is left', () => {
    expect(normalizePhrase('')).toBeNull()
    expect(normalizePhrase(' … — ')).toBeNull()
    expect(normalizePhrase(undefined)).toBeNull()
  })
})

describe('normalizeWord', () => {
  it('uses the first word of a selection', () => {
    expect(normalizeWord('Kwisatz Haderach')).toBe('kwisatz')
  })
})

describe('lookupCandidates', () => {
  it('tries the whole phrase first, then smaller forms', () => {
    expect(lookupCandidates('Aes Sedai')).toEqual(['aes sedai', 'aes'])
  })
  it('also tries without a possessive', () => {
    expect(lookupCandidates("Aragorn’s")).toEqual(["aragorn's", 'aragorn'])
    // A trailing apostrophe is edge punctuation and is dropped during normalisation.
    expect(lookupCandidates("the dragons'")).toEqual(['the dragons', 'the'])
  })
  it('has no duplicates and handles junk', () => {
    expect(lookupCandidates('word')).toEqual(['word'])
    expect(lookupCandidates('…')).toEqual([])
  })
})

describe('wordAt', () => {
  it('finds the word under a character offset', () => {
    expect(wordAt("a dragon's lair", 5)).toMatchObject({ word: "dragon's", start: 2, end: 10 })
    expect(wordAt('hello, world', 8)?.word).toBe('world')
  })
  it('handles the very start and end of the text', () => {
    expect(wordAt('hello world', 0)?.word).toBe('hello')
    expect(wordAt('hello world', 11)?.word).toBe('world')
  })
  it('returns null for empty or punctuation-only text', () => {
    expect(wordAt('', 0)).toBeNull()
    expect(wordAt('... ---', 2)).toBeNull()
  })
})
