/**
 * Measuring a laid-out section in the browser.
 *
 * A section is rendered into one element (`cols`) that the browser flows into
 * CSS columns, one column per page. We never compute line breaks ourselves —
 * the browser does the layout natively (fast, correct for every font) and we
 * only *ask* it afterwards: "which page is character N on?" and "what is the
 * first character of page P?". These are the only two questions the reader
 * needs, which is what lets a reading position be a character offset.
 *
 * DOM contract: every child of `cols` is a block element with
 *   data-o = chapter offset where the block starts, data-l = its text length.
 * Text blocks contain exactly the block's text (links are inline <a> wrappers).
 */

/** Page index (0-based) that a screen x-position falls on. */
export function pageFromLeft(left: number, baseLeft: number, pageWidth: number): number {
  return Math.max(0, Math.floor((left - baseLeft + 0.5) / pageWidth))
}

/** Total pages in a laid-out section. */
export function measurePageCount(cols: HTMLElement, pageWidth: number): number {
  return Math.max(1, Math.ceil((cols.scrollWidth - 1) / pageWidth))
}

function dataNumber(el: Element, name: string): number {
  return Number((el as HTMLElement).dataset[name] ?? 0)
}

function locate(el: HTMLElement, index: number): { node: Text; offset: number } | null {
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let remaining = index
  let last: Text | null = null
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    last = n
    if (remaining < n.length) return { node: n, offset: remaining }
    remaining -= n.length
  }
  return last ? { node: last, offset: Math.max(0, last.length - 1) } : null
}

/** Left edge of the character at `index` inside a text block (null if it has no box, e.g. collapsed space). */
function charLeft(el: HTMLElement, index: number): number | null {
  const at = locate(el, index)
  if (!at || at.node.length === 0) return null
  const range = document.createRange()
  const start = Math.min(at.offset, at.node.length - 1)
  range.setStart(at.node, start)
  range.setEnd(at.node, start + 1)
  for (const rect of Array.from(range.getClientRects())) {
    if (rect.width > 0 || rect.height > 0) return rect.left
  }
  return null
}

/** Page of character `index`, probing neighbours if that exact character has no box. */
function pageOfChar(el: HTMLElement, index: number, len: number, baseLeft: number, pageWidth: number): number {
  for (let d = 0; d < 24; d++) {
    for (const i of d === 0 ? [index] : [index + d, index - d]) {
      if (i < 0 || i >= len) continue
      const left = charLeft(el, i)
      if (left !== null) return pageFromLeft(left, baseLeft, pageWidth)
    }
  }
  return pageFromLeft(el.getBoundingClientRect().left, baseLeft, pageWidth)
}

function isTextBlock(el: HTMLElement): boolean {
  return dataNumber(el, 'l') > 0
}

function startPage(el: HTMLElement, baseLeft: number, w: number): number {
  return isTextBlock(el) ? pageOfChar(el, 0, dataNumber(el, 'l'), baseLeft, w) : pageFromLeft(el.getBoundingClientRect().left, baseLeft, w)
}

function endPage(el: HTMLElement, baseLeft: number, w: number): number {
  const len = dataNumber(el, 'l')
  return len > 0 ? pageOfChar(el, len - 1, len, baseLeft, w) : pageFromLeft(el.getBoundingClientRect().left, baseLeft, w)
}

/** The page (0-based) that holds chapter offset `offset`. */
export function pageOfOffset(cols: HTMLElement, pageWidth: number, offset: number): number {
  const blocks = Array.from(cols.children) as HTMLElement[]
  if (blocks.length === 0) return 0
  const baseLeft = cols.getBoundingClientRect().left
  let lo = 0
  let hi = blocks.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (dataNumber(blocks[mid], 'o') <= offset) lo = mid
    else hi = mid - 1
  }
  const el = blocks[lo]
  const len = dataNumber(el, 'l')
  if (len === 0) return startPage(el, baseLeft, pageWidth)
  const idx = Math.min(Math.max(offset - dataNumber(el, 'o'), 0), len - 1)
  return pageOfChar(el, idx, len, baseLeft, pageWidth)
}

/**
 * The chapter offset of the first character on page `page`.
 * (If the page begins in the middle of a paragraph, this is that exact character.)
 */
export function offsetAtPageStart(cols: HTMLElement, pageWidth: number, page: number): number {
  const blocks = Array.from(cols.children) as HTMLElement[]
  if (blocks.length === 0) return 0
  if (page <= 0) return dataNumber(blocks[0], 'o')
  const baseLeft = cols.getBoundingClientRect().left

  // First block that *ends* on or after this page.
  let lo = 0
  let hi = blocks.length - 1
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (endPage(blocks[mid], baseLeft, pageWidth) >= page) hi = mid
    else lo = mid + 1
  }
  const el = blocks[lo]
  const blockStart = dataNumber(el, 'o')
  const len = dataNumber(el, 'l')
  if (len === 0 || startPage(el, baseLeft, pageWidth) >= page) return blockStart

  // The block straddles the page boundary: find the first character on or after the page.
  let a = 0
  let b = len - 1
  while (a < b) {
    const mid = (a + b) >> 1
    if (pageOfChar(el, mid, len, baseLeft, pageWidth) >= page) b = mid
    else a = mid + 1
  }
  return blockStart + a
}

// ----------------------------------------------------------- search highlight

type HighlightRegistryLike = { set(name: string, value: unknown): void; delete(name: string): void }
function highlightRegistry(): { registry: HighlightRegistryLike; Highlight: new (...ranges: Range[]) => unknown } | null {
  const registry = (globalThis.CSS as unknown as { highlights?: HighlightRegistryLike } | undefined)?.highlights
  const Highlight = (globalThis as unknown as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight
  return registry && Highlight ? { registry, Highlight } : null
}

export function clearSearchHighlight(): void {
  highlightRegistry()?.registry.delete('search-hit')
}

/** Marks `length` characters starting at chapter offset `offset` (browsers without the CSS Highlight API just skip it). */
export function applySearchHighlight(cols: HTMLElement, offset: number, length: number): void {
  const api = highlightRegistry()
  if (!api) return
  const blocks = Array.from(cols.children) as HTMLElement[]
  const el = [...blocks].reverse().find((b) => dataNumber(b, 'o') <= offset && dataNumber(b, 'l') > 0)
  if (!el) return
  const local = offset - dataNumber(el, 'o')
  const len = dataNumber(el, 'l')
  if (local < 0 || local >= len) return
  const a = locate(el, local)
  const b = locate(el, Math.min(local + length, len) - 1)
  if (!a || !b) return
  const range = document.createRange()
  range.setStart(a.node, a.offset)
  range.setEnd(b.node, Math.min(b.offset + 1, b.node.length))
  api.registry.set('search-hit', new api.Highlight(range))
}
