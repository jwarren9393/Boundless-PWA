import { describe, expect, it } from 'vitest'
import { computeProgress, positionForProgress } from './progress'
import { findInText, searchBook } from './search'
import type { SearchableBook } from './types'

describe('findInText', () => {
  const text = 'The dragon slept. Another Dragon woke; a third DRAGON watched the dragon.'

  it('finds every case-insensitive match with its offset', () => {
    const m = findInText(text, 'dragon', 3)
    expect(m.map((x) => x.charOffset)).toEqual([4, 26, 47, 66])
    expect(m.every((x) => x.chapterIndex === 3)).toBe(true)
  })

  it('returns a snippet with the match range inside it', () => {
    const [m] = findInText(text, 'dragon', 0, 6)
    expect(m.snippet.slice(m.matchStart, m.matchEnd)).toBe('dragon')
    expect(m.snippet).toBe('The dragon slept…')
    expect(m.snippet.endsWith('…')).toBe(true)
  })

  it('treats the query literally (no regex surprises) and spans whitespace', () => {
    expect(findInText('cost is $5.00 (net)', '$5.00 (net)', 0)).toHaveLength(1)
    expect(findInText('a.c abc', 'a.c', 0)).toHaveLength(1)
    expect(findInText('the\n\nold   man', 'the old man', 0)).toHaveLength(1)
  })

  it('ignores queries that are too short and respects the limit', () => {
    expect(findInText(text, 'd', 0)).toEqual([])
    expect(findInText('aa aa aa aa', 'aa', 0, 5, 2)).toHaveLength(2)
  })

  it('handles accented text', () => {
    expect(findInText('Un café très chaud', 'CAFÉ', 0)).toHaveLength(1)
  })
})

describe('searchBook', () => {
  const chapters = ['nothing here', 'the key is under the mat', 'a key and another key']
  const book: SearchableBook = { chapterCount: 3, getText: async (i) => chapters[i] }

  it('searches chapters in order and reports progress', async () => {
    const progress: number[] = []
    const matches = await searchBook(book, 'key', { yieldToMain: async () => undefined, onProgress: (_m, done) => progress.push(done) })
    expect(matches.map((m) => [m.chapterIndex, m.charOffset])).toEqual([
      [1, 4],
      [2, 2],
      [2, 18],
    ])
    expect(progress).toEqual([1, 2, 3])
  })

  it('stops at maxResults', async () => {
    const matches = await searchBook(book, 'key', { maxResults: 2, yieldToMain: async () => undefined })
    expect(matches).toHaveLength(2)
  })

  it('can be cancelled', async () => {
    const controller = new AbortController()
    const seen: number[] = []
    const matches = await searchBook(book, 'key', {
      signal: controller.signal,
      yieldToMain: async () => undefined,
      onProgress: (_m, done) => {
        seen.push(done)
        controller.abort()
      },
    })
    expect(seen).toEqual([1])
    expect(matches).toEqual([])
  })

  it('does nothing for a too-short query', async () => {
    expect(await searchBook(book, ' k ')).toEqual([])
  })
})

describe('progress', () => {
  it('weights chapters by length', () => {
    const lengths = [100, 300, 100]
    expect(computeProgress(lengths, 0, 0)).toBe(0)
    expect(computeProgress(lengths, 1, 0)).toBeCloseTo(0.2)
    expect(computeProgress(lengths, 1, 150)).toBeCloseTo(0.5)
    expect(computeProgress(lengths, 2, 100)).toBe(1)
  })

  it('estimates chapters that are not measured yet from the average', () => {
    const p = computeProgress([200, undefined, undefined, undefined], 2, 0)
    expect(p).toBeCloseTo(0.5)
  })

  it('is safe with empty or odd input', () => {
    expect(computeProgress([], 0, 0)).toBe(0)
    expect(computeProgress([10], 5, 999)).toBe(1)
    expect(computeProgress([10, 10], -3, -5)).toBe(0)
  })

  it('positionForProgress is the inverse of computeProgress', () => {
    const lengths = [100, 300, 100]
    expect(positionForProgress(lengths, 0)).toEqual({ chapterIndex: 0, charOffset: 0 })
    const pos = positionForProgress(lengths, 0.5)
    expect(pos).toEqual({ chapterIndex: 1, charOffset: 150 })
    expect(computeProgress(lengths, pos.chapterIndex, pos.charOffset)).toBeCloseTo(0.5)
    expect(positionForProgress(lengths, 1).chapterIndex).toBe(2)
    expect(positionForProgress([], 0.5)).toEqual({ chapterIndex: 0, charOffset: 0 })
  })
})
