import { decodeEntities } from '@/reader/entities'
import { wordAt } from './normalize'

/**
 * The word under a screen point, found with the browser's caret APIs (so a definition can be one
 * big text node instead of thousands of tiny buttons). `null` when the point is not on a word.
 */
export function wordFromPoint(x: number, y: number): string | null {
  const doc = document as Document & {
    caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null
    caretRangeFromPoint?(x: number, y: number): Range | null
  }
  let node: Node | null = null
  let offset = 0
  if (doc.caretPositionFromPoint) {
    const p = doc.caretPositionFromPoint(x, y)
    if (p) ({ offsetNode: node, offset } = p)
  } else if (doc.caretRangeFromPoint) {
    const r = doc.caretRangeFromPoint(x, y)
    if (r) ({ startContainer: node, startOffset: offset } = r)
  }
  if (!node || node.nodeType !== Node.TEXT_NODE) return null
  const hit = wordAt(node.textContent ?? '', offset)
  if (!hit) return null
  // Clicks in the blank space after a line also land on the last word; make sure the pointer is really on it.
  const range = document.createRange()
  range.setStart(node, hit.start)
  range.setEnd(node, hit.end)
  const onWord = Array.from(range.getClientRects()).some((r) => x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2)
  return onWord ? hit.word : null
}

/** Glossary definitions come from wiki dumps: decode entities and squeeze runs of blank lines. */
export function tidyDefinition(text: string): string {
  return decodeEntities(text).replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
}
