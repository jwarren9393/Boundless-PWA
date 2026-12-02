import { makeChapter, splitLongBlocks } from './chapter'
import { CHAPTER_CACHE_SIZE, LruCache } from './lru'
import type { Block, Chapter, TextBookSource, TocEntry } from './types'

/**
 * TXT books: decode → find chapter headings → turn each chapter into paragraphs.
 * Chapter *splitting* is one quick pass over the text; paragraphs for a chapter are
 * only built when you open it.
 */

/** Decodes bytes to a string: honours BOMs, tries UTF-8, falls back to Windows-1252. */
export function decodeTextBytes(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2))
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes).replace(/^\uFEFF/, '')
  } catch {
    return new TextDecoder('windows-1252').decode(bytes)
  }
}

export function normalizeNewlines(text: string): string {
  return text.replace(/\r\n?/g, '\n').replace(/\f/g, '\n\n').replace(/\0/g, '')
}

const NUMBER_WORDS =
  'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|final'
const NUMBER_WORD = new RegExp(`^(?:${NUMBER_WORDS})$`, 'i')
const LEADING_NUMBER_WORDS = new RegExp(`^(?:${NUMBER_WORDS})(?:[-\\s]+(?:${NUMBER_WORDS}))*`, 'i')

const NUMBERED_KEYWORD = /^(chapter|book|part|section|volume|act|canto)\s+(\S+)(.*)$/i
/** "Prologue", "Epilogue: The End", "Appendix B" — but not "Preface text before anything." */
const NAMED_HEADING =
  /^(prologue|epilogue|preface|foreword|introduction|afterword|interlude|prelude|appendix|acknowledg(?:e)?ments|dedication|contents|author'?s note|about the author|glossary)(?:\s+[a-z0-9]{1,3})?\s*(?:[:.\-–—)]\s*.{0,50})?$/i

/** "Chapter 4", "CHAPTER IV: Title", "Part One", "Book Two - Title" (not "Chapter one of the book was dull."). */
function isNumberedHeading(t: string): boolean {
  const m = NUMBERED_KEYWORD.exec(t)
  if (!m) return false
  const token = m[2].replace(/[.:)\-–—,]+$/, '')
  let rest = m[3].trim()
  const isDigits = /^\d{1,4}$/.test(token)
  const isRoman = /^[IVXLC]{1,7}$/.test(token)
  const isWord = token.split('-').every((w) => NUMBER_WORD.test(w))
  if (!isDigits && !isRoman && !isWord) return false
  if (isWord) {
    // "twenty one" — more number words may follow, then only a separator or the end.
    rest = rest.replace(LEADING_NUMBER_WORDS, '').trim()
    if (rest && !/^[:.\-–—)]/.test(rest)) return false
  }
  // The token may itself have carried the separator (e.g. "2:"), which is fine.
  return rest.length <= 60
}const BARE_NUMBER_HEADING = /^(\d{1,3}|[IVXLC]{1,7})[.)]?$/

const SCENE_BREAK = /^[\s*\-_=~#•.·+]{3,}$/

export function isSceneBreak(line: string): boolean {
  const t = line.trim()
  return SCENE_BREAK.test(t) && t.replace(/\s/g, '').length >= 3
}

/** Hard-wrapped files (lines of ~70 chars, blank line between paragraphs) must be "unwrapped". */
export function detectHardWrap(text: string): boolean {
  const sample = text.slice(0, 200_000)
  const chunks = sample.split(/\n[ \t]*\n/).filter((c) => c.trim().length > 0)
  if (chunks.length < 3) return false
  const multi = chunks.filter((c) => c.trim().includes('\n')).length
  return multi / chunks.length >= 0.25
}

interface RawChapter {
  title?: string
  /** Text after the heading line. */
  body: string
}

function isHeadingLine(line: string): boolean {
  const t = line.trim()
  if (t.length === 0 || t.length > 70) return false
  return isNumberedHeading(t) || NAMED_HEADING.test(t)
}

/** Finds chapter headings and cuts the text into chapters. Headings are never invented. */
export function splitTxtChapters(text: string, hardWrap: boolean = detectHardWrap(text)): RawChapter[] {
  const lines = text.split('\n')
  const blank = (i: number) => i < 0 || i >= lines.length || lines[i].trim() === ''
  // In hard-wrapped files a real heading is surrounded by blank lines; otherwise lines are paragraphs.
  const surrounded = (i: number) => !hardWrap || (blank(i - 1) && blank(i + 1))

  let headingIdx: number[] = []
  for (let i = 0; i < lines.length; i++) {
    if (isHeadingLine(lines[i]) && surrounded(i)) headingIdx.push(i)
  }
  if (headingIdx.length === 0) {
    const bare: number[] = []
    for (let i = 0; i < lines.length; i++) {
      if (BARE_NUMBER_HEADING.test(lines[i].trim()) && blank(i - 1) && blank(i + 1)) bare.push(i)
    }
    if (bare.length >= 3) headingIdx = bare
  }

  if (headingIdx.length === 0) return [{ body: text }]

  const chapters: RawChapter[] = []
  const front = lines.slice(0, headingIdx[0]).join('\n')
  if (front.trim().length > 0) chapters.push({ body: front })
  headingIdx.forEach((start, k) => {
    const end = k + 1 < headingIdx.length ? headingIdx[k + 1] : lines.length
    chapters.push({ title: lines[start].trim().replace(/\s+/g, ' '), body: lines.slice(start + 1, end).join('\n') })
  })
  return chapters
}

/** Paragraphs of one chapter body. */
export function txtToBlocks(body: string, hardWrap: boolean): Block[] {
  const blocks: Block[] = []
  const pieces = hardWrap ? body.split(/\n[ \t]*\n+/) : body.split(/\n+/)
  for (const piece of pieces) {
    const raw = piece.replace(/^\n+|\n+$/g, '')
    if (raw.trim() === '') continue
    if (isSceneBreak(raw)) {
      blocks.push({ kind: 'rule' })
      continue
    }
    const text = (hardWrap ? raw.replace(/[ \t]*\n[ \t]*/g, ' ') : raw).replace(/[ \t]+/g, ' ').trim()
    if (text) blocks.push({ kind: 'p', text })
  }
  return splitLongBlocks(blocks)
}

export function openTxt(bytes: Uint8Array): TextBookSource {
  const text = normalizeNewlines(decodeTextBytes(bytes))
  const hardWrap = detectHardWrap(text)
  const raw = splitTxtChapters(text, hardWrap)
  const cache = new LruCache<number, Chapter>(CHAPTER_CACHE_SIZE)

  const toc: TocEntry[] = []
  raw.forEach((c, i) => {
    if (c.title) toc.push({ title: c.title, chapterIndex: i, depth: 0 })
  })

  return {
    kind: 'text',
    format: 'txt',
    metadata: {},
    chapterCount: raw.length,
    toc,
    chapterTitle: (i) => raw[i]?.title,
    async getChapter(i) {
      const index = Math.min(Math.max(i, 0), raw.length - 1)
      const hit = cache.get(index)
      if (hit) return hit
      const c = raw[index]
      const blocks: Block[] = []
      if (c.title) blocks.push({ kind: 'heading', level: 2, text: c.title })
      blocks.push(...txtToBlocks(c.body, hardWrap))
      const chapter = makeChapter(blocks, { title: c.title })
      cache.set(index, chapter)
      return chapter
    },
    async getImageUrl() {
      return undefined
    },
    dispose() {
      cache.clear()
    },
  }
}
