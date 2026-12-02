import { describe, expect, it } from 'vitest'
import { chapterText } from './chapter'
import { decodeTextBytes, detectHardWrap, isSceneBreak, normalizeNewlines, openTxt, splitTxtChapters, txtToBlocks } from './txtParser'

const enc = (s: string) => new TextEncoder().encode(s)

describe('decodeTextBytes', () => {
  it('decodes UTF-8 and strips the BOM', () => {
    expect(decodeTextBytes(new Uint8Array([0xef, 0xbb, 0xbf, ...enc('héllo')]))).toBe('héllo')
  })
  it('decodes UTF-16 with a BOM', () => {
    const le = new Uint8Array([0xff, 0xfe, 0x68, 0x00, 0x69, 0x00])
    expect(decodeTextBytes(le)).toBe('hi')
  })
  it('falls back to Windows-1252 for non-UTF-8 bytes', () => {
    expect(decodeTextBytes(new Uint8Array([0x63, 0x61, 0x66, 0xe9]))).toBe('café')
  })
})

describe('normalizeNewlines', () => {
  it('converts CRLF/CR and drops NUL', () => {
    expect(normalizeNewlines('a\r\nb\rc\0d')).toBe('a\nb\ncd')
  })
})

const WRAPPED = [
  'The quick brown fox jumps over the lazy dog and keeps',
  'on running through the forest until nightfall comes.',
  '',
  'A second paragraph also wrapped by hand to a short',
  'line length, as old text files often are.',
  '',
  'And a third paragraph that likewise spans two lines',
  'of text before it finally ends here.',
].join('\n')

describe('hard-wrap detection and paragraphs', () => {
  it('detects hard-wrapped text and unwraps lines into paragraphs', () => {
    expect(detectHardWrap(WRAPPED)).toBe(true)
    const blocks = txtToBlocks(WRAPPED, true)
    expect(blocks).toHaveLength(3)
    expect(blocks[0]).toEqual({
      kind: 'p',
      text: 'The quick brown fox jumps over the lazy dog and keeps on running through the forest until nightfall comes.',
    })
  })
  it('treats each line as a paragraph when lines are not wrapped', () => {
    const text = 'First long paragraph on one line.\nSecond paragraph.\nThird paragraph.'
    expect(detectHardWrap(text)).toBe(false)
    expect(txtToBlocks(text, false).map((b) => (b.kind === 'p' ? b.text : ''))).toEqual([
      'First long paragraph on one line.',
      'Second paragraph.',
      'Third paragraph.',
    ])
  })
  it('turns scene breaks into rules', () => {
    expect(isSceneBreak('* * *')).toBe(true)
    expect(isSceneBreak('---')).toBe(true)
    expect(isSceneBreak('Hello')).toBe(false)
    expect(txtToBlocks('One.\n\n* * *\n\nTwo.', true).map((b) => b.kind)).toEqual(['p', 'rule', 'p'])
  })
})

describe('splitTxtChapters', () => {
  const book = [
    'Preface text before anything.',
    '',
    'CHAPTER I',
    '',
    'Down the rabbit hole she went.',
    '',
    'Chapter 2: The Pool of Tears',
    '',
    'Curiouser and curiouser.',
    '',
    'Epilogue',
    '',
    'The end.',
  ].join('\n')

  it('finds headings, keeps their real text, and never invents titles', () => {
    const ch = splitTxtChapters(book, true)
    expect(ch.map((c) => c.title)).toEqual([undefined, 'CHAPTER I', 'Chapter 2: The Pool of Tears', 'Epilogue'])
    expect(ch[0].body).toContain('Preface')
    expect(ch[1].body).toContain('rabbit hole')
  })

  it('returns one untitled chapter when there are no headings', () => {
    const ch = splitTxtChapters('Just some text.\n\nMore text.', true)
    expect(ch).toEqual([{ body: 'Just some text.\n\nMore text.' }])
  })

  it('ignores "chapter" in the middle of a sentence', () => {
    const ch = splitTxtChapters('She read the chapter again and again until dawn.\n\nThen she slept.', true)
    expect(ch).toHaveLength(1)
  })

  it('uses bare numbers as headings only when there are several', () => {
    const text = ['1', '', 'Alpha text.', '', '2', '', 'Beta text.', '', '3', '', 'Gamma text.'].join('\n')
    expect(splitTxtChapters(text, true).map((c) => c.title)).toEqual(['1', '2', '3'])
    expect(splitTxtChapters('1\n\nOnly one number.', true)).toHaveLength(1)
  })
})

describe('openTxt', () => {
  it('opens chapters lazily with a heading block, TOC and consistent offsets', async () => {
    const source = openTxt(enc('CHAPTER ONE\n\nHello there.\n\nCHAPTER TWO\n\nGeneral Kenobi.'))
    expect(source.kind).toBe('text')
    expect(source.chapterCount).toBe(2)
    expect(source.toc.map((t) => t.title)).toEqual(['CHAPTER ONE', 'CHAPTER TWO'])
    expect(source.chapterTitle(1)).toBe('CHAPTER TWO')
    const ch = await source.getChapter(1)
    expect(ch.blocks[0]).toEqual({ kind: 'heading', level: 2, text: 'CHAPTER TWO' })
    expect(chapterText(ch)).toBe('CHAPTER TWO\nGeneral Kenobi.')
    expect(await source.getChapter(1)).toBe(ch) // cached
  })
})
