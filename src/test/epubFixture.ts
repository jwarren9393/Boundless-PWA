import JSZip from 'jszip'

export interface FixturePage {
  /** File name inside OEBPS/text/, e.g. "ch1.xhtml". */
  file: string
  /** Everything inside <body>. */
  body: string
  /** Extra <head> content (style sheets etc.). */
  head?: string
}

export interface FixtureOptions {
  title?: string
  author?: string
  /** Extra <metadata> XML (calibre series etc.). */
  metadata?: string
  pages: FixturePage[]
  /** Spine order by file name (default: the order of `pages`). */
  spine?: string[]
  /** NCX table of contents: [title, "file#fragment", depth]. */
  ncx?: [string, string, number?][]
  /** EPUB 3 nav document entries (same shape). */
  nav?: [string, string, number?][]
  /** Extra files, path inside the zip → bytes or text. */
  files?: Record<string, string | Uint8Array>
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')

function ncxPoints(entries: [string, string, number?][]): string {
  // Flat list is enough for tests; nesting is exercised through the `depth` argument.
  let out = ''
  const stack: number[] = []
  entries.forEach(([title, href, depth = 0], i) => {
    while (stack.length > 0 && stack[stack.length - 1] >= depth) {
      stack.pop()
      out += '</navPoint>'
    }
    stack.push(depth)
    out += `<navPoint id="n${i}"><navLabel><text>${esc(title)}</text></navLabel><content src="text/${href}"/>`
  })
  while (stack.pop() !== undefined) out += '</navPoint>'
  return out
}

function navItems(entries: [string, string, number?][]): string {
  let out = ''
  let depth = 0
  entries.forEach(([title, href, d = 0]) => {
    while (depth < d) {
      out += '<ol>'
      depth++
    }
    while (depth > d) {
      out += '</ol></li>'
      depth--
    }
    out += `<li><a href="text/${href}">${esc(title)}</a>`
    out += '</li>'
  })
  while (depth > 0) {
    out += '</ol>'
    depth--
  }
  return out
}

/** Builds a small but structurally real EPUB in memory. */
export async function buildEpub(opts: FixtureOptions): Promise<Uint8Array> {
  const zip = new JSZip()
  zip.file('mimetype', 'application/epub+zip')
  zip.file(
    'META-INF/container.xml',
    '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
  )
  const manifest = opts.pages
    .map((p, i) => `<item id="p${i}" href="text/${p.file}" media-type="application/xhtml+xml"/>`)
    .join('')
  const spineOrder = opts.spine ?? opts.pages.map((p) => p.file)
  const spine = spineOrder
    .map((file) => `<itemref idref="p${opts.pages.findIndex((p) => p.file === file)}"/>`)
    .join('')
  const ncxItem = opts.ncx ? '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>' : ''
  const navItem = opts.nav ? '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>' : ''
  const imageItems = Object.keys(opts.files ?? {})
    .filter((f) => /\.(png|jpe?g|gif)$/i.test(f))
    .map((f, i) => `<item id="img${i}" href="${f}" media-type="image/${f.endsWith('png') ? 'png' : 'jpeg'}"/>`)
    .join('')

  zip.file(
    'OEBPS/content.opf',
    `<?xml version="1.0"?><package xmlns="http://www.idpf.org/2007/opf" version="3.0"><metadata xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:opf="http://www.idpf.org/2007/opf"><dc:title>${esc(opts.title ?? 'Test Book')}</dc:title>${opts.author ? `<dc:creator>${esc(opts.author)}</dc:creator>` : ''}${opts.metadata ?? ''}</metadata><manifest>${manifest}${ncxItem}${navItem}${imageItems}</manifest><spine${opts.ncx ? ' toc="ncx"' : ''}>${spine}</spine></package>`,
  )
  if (opts.ncx) {
    zip.file(
      'OEBPS/toc.ncx',
      `<?xml version="1.0"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><navMap>${ncxPoints(opts.ncx)}</navMap></ncx>`,
    )
  }
  if (opts.nav) {
    zip.file(
      'OEBPS/nav.xhtml',
      `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol>${navItems(opts.nav)}</ol></nav></body></html>`,
    )
  }
  for (const p of opts.pages) {
    zip.file(
      `OEBPS/text/${p.file}`,
      `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml"><head><title>x</title>${p.head ?? ''}</head><body>${p.body}</body></html>`,
    )
  }
  for (const [path, data] of Object.entries(opts.files ?? {})) zip.file(`OEBPS/${path}`, data)
  return zip.generateAsync({ type: 'uint8array' })
}

/** A 1x1 transparent PNG. */
export const TINY_PNG = Uint8Array.from(
  atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg=='),
  (c) => c.charCodeAt(0),
)
