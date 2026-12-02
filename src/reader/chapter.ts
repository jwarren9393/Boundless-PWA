import type { Block, Chapter } from './types'

/** Length of the text a block contributes to the chapter text. */
export function blockTextLength(block: Block): number {
  return block.kind === 'image' || block.kind === 'rule' ? 0 : block.text.length
}

/** The searchable text of a block ('' for images and rules). */
export function blockText(block: Block): string {
  return block.kind === 'image' || block.kind === 'rule' ? '' : block.text
}

/** Longest paragraph kept as one block; longer ones are split (keeps layout work bounded). */
export const MAX_BLOCK_CHARS = 4000

/**
 * Splits a very long paragraph at sentence ends (or spaces) so no single block is huge.
 * Pieces after the first are marked `continued` so they are not indented like a new paragraph.
 */
export function splitLongText(text: string, max: number = MAX_BLOCK_CHARS): string[] {
  if (text.length <= max) return [text]
  const pieces: string[] = []
  let rest = text
  while (rest.length > max) {
    const window = rest.slice(0, max)
    let cut = -1
    const sentence = /[.!?…]["”’')\]]*\s+/g
    let m: RegExpExecArray | null
    while ((m = sentence.exec(window))) cut = m.index + m[0].length
    if (cut < max * 0.5) cut = window.lastIndexOf(' ') + 1
    if (cut <= 0) cut = max
    pieces.push(rest.slice(0, cut))
    rest = rest.slice(cut)
  }
  if (rest.length > 0) pieces.push(rest)
  return pieces
}

/** Applies `splitLongText` to every oversized paragraph/quote block. */
export function splitLongBlocks(blocks: Block[]): Block[] {
  const out: Block[] = []
  for (const block of blocks) {
    if ((block.kind === 'p' || block.kind === 'quote') && block.text.length > MAX_BLOCK_CHARS && !block.links?.length) {
      splitLongText(block.text).forEach((text, i) => out.push({ kind: block.kind, text, continued: i > 0 || block.continued }))
    } else {
      out.push(block)
    }
  }
  return out
}

/**
 * Builds a `Chapter` (computing every block's start offset).
 * `anchorBlocks` maps element ids to the **index of the block** they belong to.
 */
export function makeChapter(blocks: Block[], opts: { title?: string; anchorBlocks?: Record<string, number> } = {}): Chapter {
  const starts: number[] = []
  let offset = 0
  for (const block of blocks) {
    starts.push(offset)
    offset += blockTextLength(block) + 1
  }
  const length = blocks.length === 0 ? 0 : offset - 1
  const anchors: Record<string, number> = {}
  for (const [id, blockIndex] of Object.entries(opts.anchorBlocks ?? {})) {
    const i = Math.min(Math.max(blockIndex, 0), Math.max(blocks.length - 1, 0))
    anchors[id] = starts[i] ?? 0
  }
  return { title: opts.title, blocks, starts, length, anchors }
}

/** The whole chapter text (used by search and for bookmark labels). */
export function chapterText(chapter: Chapter): string {
  return chapter.blocks.map(blockText).join('\n')
}

/** Index of the block containing `offset` (the last block starting at or before it). */
export function blockIndexAtOffset(chapter: Chapter, offset: number): number {
  const { starts } = chapter
  if (starts.length === 0) return 0
  let lo = 0
  let hi = starts.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (starts[mid] <= offset) lo = mid
    else hi = mid - 1
  }
  return lo
}

/** A contiguous run of blocks rendered together. Pure data, no DOM. */
export interface Section {
  firstBlock: number
  /** Exclusive. */
  endBlock: number
  /** Chapter offset of the first character in the section. */
  startOffset: number
  /** Chapter offset just past the last block (exclusive). */
  endOffset: number
}

/** How much text one rendered section holds. Keeps each browser layout pass small and fast. */
export const SECTION_CHARS = 24000

/**
 * Cuts a chapter into sections of roughly `maxChars` characters at block boundaries.
 * A short chapter is one section; a huge chapter is laid out one section at a time
 * instead of all at once (this is what keeps opening and page-turning snappy).
 */
export function buildSections(chapter: Chapter, maxChars: number = SECTION_CHARS): Section[] {
  const n = chapter.blocks.length
  if (n === 0) return [{ firstBlock: 0, endBlock: 0, startOffset: 0, endOffset: 0 }]
  const sections: Section[] = []
  let first = 0
  while (first < n) {
    let end = first + 1
    while (end < n && chapter.starts[end] - chapter.starts[first] < maxChars) end++
    // Don't leave a tiny orphan section at the end.
    if (n - end > 0 && chapter.starts[n - 1] - chapter.starts[end] < maxChars * 0.15) end = n
    sections.push({
      firstBlock: first,
      endBlock: end,
      startOffset: chapter.starts[first],
      endOffset: end < n ? chapter.starts[end] : chapter.length + 1,
    })
    first = end
  }
  return sections
}

/** Index of the section containing chapter offset `offset`. */
export function sectionIndexAtOffset(sections: Section[], offset: number): number {
  let lo = 0
  let hi = sections.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (sections[mid].startOffset <= offset) lo = mid
    else hi = mid - 1
  }
  return lo
}
