/**
 * Turning "whatever the reader selected" into dictionary look-up keys.
 *
 * Letters from every script are kept (fëa, Ainur, Ilúvatar), plus digits,
 * apostrophes and hyphens. Everything is lowercased.
 */

const APOSTROPHES = /[\u2018\u2019\u201B\u02BC\u2032]/g
const EDGE_JUNK = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu
const INNER_JUNK = /[^\p{L}\p{N}'\-\s]+/gu

/** A lowercase phrase with single spaces and no stray punctuation, or `null` if nothing usable is left. */
export function normalizePhrase(raw: string | null | undefined): string | null {
  if (!raw) return null
  let value = raw.replace(APOSTROPHES, "'").replace(/\s+/g, ' ').trim()
  value = value.replace(EDGE_JUNK, '').replace(INNER_JUNK, '').replace(/\s+/g, ' ').trim()
  value = value.replace(/^['-]+|['-]+$/g, '').trim()
  return value ? value.toLowerCase() : null
}

/** The first word of a selection, normalised (what a plain dictionary look-up uses). */
export function normalizeWord(raw: string | null | undefined): string | null {
  const phrase = normalizePhrase(raw)
  return phrase ? phrase.split(' ')[0] : null
}

function stripPossessive(word: string): string {
  if (word.endsWith("'s") && word.length > 3) return word.slice(0, -2)
  if (word.endsWith("s'") && word.length > 3) return word.slice(0, -1)
  return word
}

/**
 * Keys to try, best first:
 *  1. the whole selection ("aes sedai");
 *  2. without a possessive ("aragorn's" → "aragorn");
 *  3. for multi-word selections, the first word (and its non-possessive form).
 */
export function lookupCandidates(raw: string | null | undefined): string[] {
  const phrase = normalizePhrase(raw)
  if (!phrase) return []
  const out: string[] = []
  const add = (k: string) => {
    if (k && !out.includes(k)) out.push(k)
  }
  add(phrase)
  add(stripPossessive(phrase))
  const first = phrase.split(' ')[0]
  if (first !== phrase) {
    add(first)
    add(stripPossessive(first))
  }
  return out
}

const WORD_CHAR = /[\p{L}\p{N}'\u2019-]/u

/** The word touching character `offset` of `text` ("a dragon's lair", 5 → "dragon's"), or `null`. */
export function wordAt(text: string, offset: number): { word: string; start: number; end: number } | null {
  if (text.length === 0) return null
  let i = Math.min(Math.max(offset, 0), text.length)
  // A caret right after a word counts as touching it.
  if (i === text.length || !WORD_CHAR.test(text[i])) i -= 1
  if (i < 0 || !WORD_CHAR.test(text[i])) return null
  let start = i
  let end = i + 1
  while (start > 0 && WORD_CHAR.test(text[start - 1])) start--
  while (end < text.length && WORD_CHAR.test(text[end])) end++
  // Don't keep dangling quote/hyphen marks at the edges.
  while (start < end && /['\u2019-]/.test(text[start])) start++
  while (end > start && /['\u2019-]/.test(text[end - 1])) end--
  if (start >= end) return null
  return { word: text.slice(start, end), start, end }
}
