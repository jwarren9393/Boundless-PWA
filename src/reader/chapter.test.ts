import { describe, expect, it } from 'vitest'
import { blockIndexAtOffset, buildSections, chapterText, makeChapter, sectionIndexAtOffset, splitLongText } from './chapter'
import { decodeEntities } from './entities'
import { LruCache } from './lru'
import type { Block } from './types'

const p = (text: string): Block => ({ kind: 'p', text })

describe('decodeEntities', () => {
  it('decodes named, decimal and hex references', () => {
    expect(decodeEntities('Tom &amp; Jerry &lt;3 &quot;hi&quot;')).toBe('Tom & Jerry <3 "hi"')
    expect(decodeEntities('it&#8217;s &#x2014; fine &eacute;')).toBe('it’s — fine é')
    expect(decodeEntities('a&nbsp;b')).toBe('a\u00a0b')
  })
  it('leaves unknown or invalid references alone', () => {
    expect(decodeEntities('&bogus; &#xD800; &')).toBe('&bogus; &#xD800; &')
  })
})

describe('makeChapter', () => {
  it('computes block start offsets (text joined with one newline)', () => {
    const c = makeChapter([p('abc'), { kind: 'rule' }, p('de')])
    expect(c.starts).toEqual([0, 4, 5])
    expect(c.length).toBe(7)
    expect(chapterText(c)).toBe('abc\n\nde')
    expect(chapterText(c).length).toBe(c.length)
  })
  it('maps anchors from block index to character offset', () => {
    const c = makeChapter([p('abc'), p('def')], { anchorBlocks: { x: 1, late: 99 } })
    expect(c.anchors).toEqual({ x: 4, late: 4 })
  })
  it('handles an empty chapter', () => {
    const c = makeChapter([])
    expect(c.length).toBe(0)
    expect(buildSections(c)).toHaveLength(1)
  })
})

describe('blockIndexAtOffset', () => {
  it('finds the block containing an offset', () => {
    const c = makeChapter([p('abc'), p('def'), p('g')])
    expect(blockIndexAtOffset(c, 0)).toBe(0)
    expect(blockIndexAtOffset(c, 3)).toBe(0) // the newline belongs to the block before
    expect(blockIndexAtOffset(c, 4)).toBe(1)
    expect(blockIndexAtOffset(c, 99)).toBe(2)
  })
})

describe('splitLongText', () => {
  it('splits at sentence ends and loses no text', () => {
    const sentence = 'This is a sentence. '
    const text = sentence.repeat(500)
    const pieces = splitLongText(text, 1000)
    expect(pieces.length).toBeGreaterThan(5)
    expect(pieces.every((s) => s.length <= 1000)).toBe(true)
    expect(pieces.join('')).toBe(text)
    expect(pieces[0].endsWith('. ')).toBe(true)
  })
  it('hard-splits text with no spaces', () => {
    const text = 'x'.repeat(2500)
    expect(splitLongText(text, 1000).join('')).toBe(text)
  })
  it('leaves short text alone', () => {
    expect(splitLongText('hello', 1000)).toEqual(['hello'])
  })
})

describe('sections (incremental layout units)', () => {
  const blocks = Array.from({ length: 100 }, (_, i) => p(`paragraph ${i} `.repeat(10)))
  const chapter = makeChapter(blocks)

  it('keeps a short chapter as one section', () => {
    const s = buildSections(chapter, 10_000_000)
    expect(s).toHaveLength(1)
    expect(s[0]).toMatchObject({ firstBlock: 0, endBlock: 100, startOffset: 0 })
  })

  it('cuts a long chapter into contiguous sections covering every block exactly once', () => {
    const s = buildSections(chapter, 2000)
    expect(s.length).toBeGreaterThan(3)
    expect(s[0].firstBlock).toBe(0)
    for (let i = 1; i < s.length; i++) {
      expect(s[i].firstBlock).toBe(s[i - 1].endBlock)
      expect(s[i].startOffset).toBe(s[i - 1].endOffset)
    }
    expect(s[s.length - 1].endBlock).toBe(100)
  })

  it('finds the section containing any offset', () => {
    const s = buildSections(chapter, 2000)
    for (const offset of [0, 1, 1999, 2000, 5000, chapter.length]) {
      const sec = s[sectionIndexAtOffset(s, offset)]
      expect(sec.startOffset).toBeLessThanOrEqual(offset)
      expect(offset).toBeLessThan(sec.endOffset)
    }
  })

  it('does not leave a tiny orphan section at the end', () => {
    const c = makeChapter([p('a'.repeat(1000)), p('b'.repeat(1000)), p('c')])
    const s = buildSections(c, 1500)
    expect(s[s.length - 1].endBlock - s[s.length - 1].firstBlock).toBeGreaterThan(0)
    expect(s.every((x) => x.endOffset > x.startOffset)).toBe(true)
  })
})

describe('LruCache', () => {
  it('evicts the least recently used entry', () => {
    const c = new LruCache<number, string>(2)
    c.set(1, 'a')
    c.set(2, 'b')
    c.get(1)
    c.set(3, 'c')
    expect(c.get(2)).toBeUndefined()
    expect(c.get(1)).toBe('a')
    expect(c.get(3)).toBe('c')
    expect(c.size).toBe(2)
  })
})
