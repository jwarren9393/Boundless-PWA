import { splitLongBlocks } from './chapter'
import type { Block, InlineLink } from './types'

/**
 * Turns one EPUB XHTML/HTML file into reader blocks.
 *
 * Rules (ported from the Flutter app's `HtmlContentUtils`):
 *  - walk the DOM, drop <style>/<script>/<head> so CSS never leaks into the text
 *  - keep paragraph / heading / list / quote breaks
 *  - the browser's HTML parser decodes entities (&amp; &nbsp; &#8217; ...)
 *  - images become `image` blocks pointing at a file path (the reader loads them lazily)
 *  - links to other parts of the book are kept (so an in-book contents page works)
 */

export interface HtmlParseOptions {
  /** Maps an `<img src>` to a path inside the book (return undefined to skip the image). */
  resolveImage(src: string): string | undefined
  /** Maps an `<a href>` to a chapter (return undefined for external / unknown links). */
  resolveLink(href: string): { chapterIndex: number; anchor?: string } | undefined
}

export interface HtmlParseResult {
  blocks: Block[]
  /** Element id → index of the block it belongs to. */
  anchorBlocks: Record<string, number>
  /** Text of the first heading, if any. */
  firstHeading?: string
}

const SKIP = new Set(['script', 'style', 'head', 'title', 'noscript', 'template', 'iframe', 'object', 'audio', 'video', 'canvas', 'rp', 'math'])
const BLOCKS = new Set([
  'p', 'div', 'section', 'article', 'blockquote', 'li', 'dd', 'dt', 'dl', 'ul', 'ol', 'tr', 'td', 'th', 'table',
  'thead', 'tbody', 'tfoot', 'caption', 'figure', 'figcaption', 'pre', 'header', 'footer', 'aside', 'nav', 'main',
  'body', 'address', 'center', 'form', 'fieldset', 'details', 'summary', 'hgroup',
])
const VOID_OR_FOREIGN =
  'area|base|br|col|embed|hr|img|input|link|meta|source|track|wbr|svg|path|image|circle|rect|use|g|line|polyline|polygon|ellipse|stop|defs'

const SUPERSCRIPT: Record<string, string> = {
  '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
}

/** XHTML allows `<div/>`; HTML parsers treat that as an *open* tag and swallow the rest of the page. */
export function fixSelfClosingTags(html: string): string {
  return html.replace(
    new RegExp(`<(?!(?:${VOID_OR_FOREIGN})[\\s/>])([a-zA-Z][\\w:-]*)((?:\\s[^<>]*?)?)\\s*/>`, 'g'),
    '<$1$2></$1>',
  )
}

interface Buffer {
  text: string
  links: InlineLink[]
}

export function htmlToBlocks(html: string, opts: HtmlParseOptions): HtmlParseResult {
  const cleaned = fixSelfClosingTags(html.replace(/^\uFEFF/, '').replace(/<\?xml[^>]*\?>/i, ''))
  const doc = new DOMParser().parseFromString(cleaned, 'text/html')

  const blocks: Block[] = []
  const anchorBlocks: Record<string, number> = {}
  let firstHeading: string | undefined
  let buf: Buffer = { text: '', links: [] }
  let quoteDepth = 0
  let preDepth = 0
  const listStack: { ordered: boolean; n: number }[] = []

  const flush = (kind: 'auto' | 'heading' = 'auto', level: 1 | 2 | 3 = 2): void => {
    let { text } = buf
    const { links } = buf
    buf = { text: '', links: [] }
    if (!text) return
    // Trim whitespace at both ends, shifting link ranges to match.
    const lead = text.length - text.replace(/^[ \t\r\n\f\v]+/, '').length
    text = text.replace(/^[ \t\r\n\f\v]+/, '').replace(/[ \t\r\n\f\v]+$/, '')
    if (!text) return
    const shifted = links
      .map((l) => ({ ...l, start: l.start - lead, end: Math.min(l.end - lead, text.length) }))
      .filter((l) => l.end > l.start && l.start >= 0)
    if (kind === 'heading') {
      const flat = text.replace(/\s*\n\s*/g, ' ')
      if (firstHeading === undefined) firstHeading = flat
      blocks.push({ kind: 'heading', level, text: flat })
    } else {
      const block: Block = { kind: quoteDepth > 0 ? 'quote' : 'p', text }
      if (shifted.length > 0) block.links = shifted
      blocks.push(block)
    }
  }

  const appendText = (raw: string): void => {
    if (!raw) return
    if (preDepth > 0) {
      buf.text += raw.replace(/\r\n?/g, '\n')
      return
    }
    // HTML whitespace rules: any run of whitespace is one space; none at the start of a line.
    const collapsed = raw.replace(/[ \t\r\n\f\v]+/g, ' ')
    const atLineStart = buf.text === '' || /[ \n]$/.test(buf.text)
    buf.text += atLineStart ? collapsed.replace(/^ /, '') : collapsed
  }

  const markAnchor = (el: Element): void => {
    const id = el.getAttribute('id') ?? (el.localName.toLowerCase() === 'a' ? el.getAttribute('name') : null)
    if (id && !(id in anchorBlocks)) anchorBlocks[id] = blocks.length
  }

  const pushImage = (src: string | null, alt: string | null): void => {
    if (!src) return
    const path = opts.resolveImage(src)
    if (!path) return
    flush()
    blocks.push({ kind: 'image', path, ...(alt ? { alt } : {}) })
  }

  const walkChildren = (parent: Node): void => {
    parent.childNodes.forEach((child) => walk(child))
  }

  const walk = (node: Node): void => {
    if (node.nodeType === 3 || node.nodeType === 4) {
      appendText(node.nodeValue ?? '')
      return
    }
    if (node.nodeType !== 1) return
    const el = node as Element
    const name = el.localName.toLowerCase()
    if (SKIP.has(name)) return

    if (name === 'br') {
      if (preDepth === 0 && (buf.text === '' || buf.text.endsWith('\n\n'))) return
      buf.text += '\n'
      return
    }
    if (name === 'hr') {
      markAnchor(el)
      flush()
      blocks.push({ kind: 'rule' })
      return
    }
    if (name === 'img') {
      markAnchor(el)
      const w = Number(el.getAttribute('width'))
      const h = Number(el.getAttribute('height'))
      if ((w > 0 && w <= 16) || (h > 0 && h <= 16)) return // tiny inline icon
      pushImage(el.getAttribute('src'), el.getAttribute('alt'))
      return
    }
    if (name === 'svg') {
      markAnchor(el)
      // Covers are often <svg><image xlink:href="cover.jpg"/></svg>.
      el.querySelectorAll('image').forEach((img) =>
        pushImage(img.getAttribute('xlink:href') ?? img.getAttribute('href'), img.getAttribute('alt')),
      )
      return
    }
    if (/^h[1-6]$/.test(name)) {
      flush()
      markAnchor(el)
      walkChildren(el)
      const n = Number(name[1])
      flush('heading', n === 1 ? 1 : n === 2 ? 2 : 3)
      return
    }
    if (name === 'a') {
      markAnchor(el)
      const start = buf.text.length
      walkChildren(el)
      const href = el.getAttribute('href')
      if (href && buf.text.length > start) {
        const target = opts.resolveLink(href)
        if (target) buf.links.push({ start, end: buf.text.length, ...target })
      }
      return
    }
    if (name === 'sup') {
      const before = buf.text.length
      walkChildren(el)
      const inner = buf.text.slice(before)
      if (inner.length > 0 && /^[0-9]+$/.test(inner)) {
        const sup = [...inner].map((c) => SUPERSCRIPT[c]).join('')
        // Keep link ranges aligned (same length: digits → single superscript chars).
        buf.text = buf.text.slice(0, before) + sup
      }
      return
    }

    if (BLOCKS.has(name)) {
      flush()
      markAnchor(el)
      const isQuote = name === 'blockquote'
      const isPre = name === 'pre'
      if (isQuote) quoteDepth++
      if (isPre) preDepth++
      if (name === 'ul' || name === 'ol') listStack.push({ ordered: name === 'ol', n: 0 })
      if (name === 'li') {
        const list = listStack[listStack.length - 1]
        if (list) list.n++
        buf.text += list?.ordered ? `${list.n}. ` : '• '
      }
      walkChildren(el)
      flush()
      if (name === 'ul' || name === 'ol') listStack.pop()
      if (isPre) preDepth--
      if (isQuote) quoteDepth--
      return
    }

    markAnchor(el)
    walkChildren(el)
  }

  walk(doc.body ?? doc.documentElement)
  flush()

  return { blocks: splitLongBlocks(blocks), anchorBlocks, firstHeading }
}

/** Text length of an HTML string without building a DOM — used to spot title-only "stub" pages. */
export function roughTextLength(html: string): { chars: number; hasMedia: boolean } {
  const body = html.replace(/<head[\s\S]*?<\/head>/gi, '').replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
  const hasMedia = /<(img|svg|image|video|audio)\b/i.test(body)
  const text = body
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;|&#160;|&#xa0;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return { chars: text.length, hasMedia }
}
