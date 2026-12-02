import JSZip from 'jszip'
import { makeChapter } from './chapter'
import { CHAPTER_CACHE_SIZE, LruCache } from './lru'
import { decodeEntities } from './entities'
import { htmlToBlocks, roughTextLength } from './htmlToBlocks'
import type { Block, BookMetadata, Chapter, TextBookSource, TocEntry } from './types'
import { dirname, mimeFromPath, normalizePath, resolveHref } from './zipPaths'

/**
 * EPUB support (via `jszip`, loaded only when you open an EPUB).
 *
 * Opening an EPUB does the cheap, structural work (read the package file, the
 * table of contents, and spot tiny "title-only" pages). Each chapter's HTML is
 * only turned into blocks when it is first needed — so opening is fast even for
 * huge books.
 */

export class BookParseError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'BookParseError'
  }
}

/** A spine page shorter than this (and with no pictures) is a "title-only stub". */
export const STUB_MAX_CHARS = 120

// ---------------------------------------------------------------- XML helpers

function parseXml(text: string, what: string): Document {
  const doc = new DOMParser().parseFromString(text.replace(/^\uFEFF/, ''), 'application/xml')
  if (doc.getElementsByTagName('parsererror').length > 0) throw new BookParseError(`The ${what} in this EPUB is damaged.`)
  return doc
}

function allElements(root: Element | Document): Element[] {
  return Array.from(root.getElementsByTagName('*'))
}

function byName(root: Element | Document, localName: string): Element[] {
  return allElements(root).filter((e) => e.localName.toLowerCase() === localName.toLowerCase())
}

function childElements(el: Element): Element[] {
  return Array.from(el.children)
}

function cleanText(s: string | null | undefined): string {
  return decodeEntities(s ?? '').replace(/\s+/g, ' ').trim()
}

// ------------------------------------------------------------------ the open

interface ManifestItem {
  id: string
  path: string
  mediaType: string
  properties: string
}

function isHtmlType(mediaType: string, path: string): boolean {
  return /x?html/i.test(mediaType) || /\.(x?html?)$/i.test(path)
}

export async function openEpub(input: Blob | ArrayBuffer | Uint8Array): Promise<TextBookSource> {
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(input instanceof Blob ? await input.arrayBuffer() : input)
  } catch {
    throw new BookParseError('This file is not a valid EPUB (it could not be unzipped).')
  }

  // Zip entry lookup tolerant of URL-encoding and letter case.
  const names = Object.keys(zip.files).filter((n) => !zip.files[n].dir)
  const lower = new Map(names.map((n) => [n.toLowerCase(), n]))
  const findEntry = (path: string): JSZip.JSZipObject | null => {
    if (!path) return null
    const exact = zip.file(path)
    if (exact) return exact
    const real = lower.get(path.toLowerCase())
    return real ? zip.file(real) : null
  }
  const readText = async (path: string): Promise<string | null> => (await findEntry(path)?.async('string')) ?? null

  // 1. container.xml → package (OPF) path
  let opfPath: string | undefined
  const container = await readText('META-INF/container.xml')
  if (container) {
    const rootfile = byName(parseXml(container, 'container file'), 'rootfile')[0]
    opfPath = rootfile?.getAttribute('full-path') ?? undefined
  }
  opfPath ??= names.find((n) => n.toLowerCase().endsWith('.opf'))
  if (!opfPath) throw new BookParseError('This EPUB has no package (.opf) file.')
  const opfText = await readText(opfPath)
  if (!opfText) throw new BookParseError('This EPUB has no package (.opf) file.')
  const opf = parseXml(opfText, 'package file')
  const opfDir = dirname(opfPath)
  const inOpf = (href: string) => normalizePath(`${opfDir}/${decodeURIComponentSafe(href)}`)

  // 2. metadata
  const metadata = readMetadata(opf)

  // 3. manifest + spine (spine order, not NCX order)
  const manifest = new Map<string, ManifestItem>()
  for (const item of byName(opf, 'item')) {
    const id = item.getAttribute('id')
    const href = item.getAttribute('href')
    if (!id || !href) continue
    manifest.set(id, {
      id,
      path: inOpf(href.split('#')[0]),
      mediaType: item.getAttribute('media-type') ?? '',
      properties: item.getAttribute('properties') ?? '',
    })
  }
  const spineEl = byName(opf, 'spine')[0]
  const spinePaths: string[] = []
  for (const ref of spineEl ? byName(spineEl, 'itemref') : []) {
    const item = manifest.get(ref.getAttribute('idref') ?? '')
    if (item && isHtmlType(item.mediaType, item.path) && findEntry(item.path)) spinePaths.push(item.path)
  }
  if (spinePaths.length === 0) throw new BookParseError('This EPUB has no readable chapters.')

  // 4. Find title-only stubs and group them with the page that follows.
  const stubFlags: boolean[] = []
  const stubTexts: string[] = []
  for (let i = 0; i < spinePaths.length; i++) {
    const html = (await readText(spinePaths[i])) ?? ''
    const { chars, hasMedia } = roughTextLength(html)
    const isStub = !hasMedia && chars <= STUB_MAX_CHARS && i < spinePaths.length - 1
    stubFlags.push(isStub)
    stubTexts.push(isStub ? roughStubText(html) : '')
  }
  const groups: number[][] = []
  let current: number[] = []
  spinePaths.forEach((_, i) => {
    current.push(i)
    if (!stubFlags[i]) {
      groups.push(current)
      current = []
    }
  })
  if (current.length > 0) groups.push(current)

  const spineIndexByPath = new Map(spinePaths.map((p, i) => [p, i]))
  const chapterOfSpine: number[] = []
  groups.forEach((g, c) => g.forEach((s) => (chapterOfSpine[s] = c)))

  // 5. table of contents (EPUB3 nav, else NCX)
  const toc = await readToc({ opf, manifest, spineEl, readText, spineIndexByPath, chapterOfSpine, inOpf })
  const tocTitleByChapter = new Map<number, string>()
  // A chapter is named after the TOC entry pointing at its top; failing that, the first entry pointing inside it.
  for (const entry of toc) {
    if (!entry.anchor && !tocTitleByChapter.has(entry.chapterIndex)) tocTitleByChapter.set(entry.chapterIndex, entry.title)
  }
  for (const entry of toc) {
    if (!tocTitleByChapter.has(entry.chapterIndex)) tocTitleByChapter.set(entry.chapterIndex, entry.title)
  }

  // ---------------------------------------------------------------- chapters
  const cache = new LruCache<number, Promise<Chapter>>(CHAPTER_CACHE_SIZE)
  const loadedTitles = new Map<number, string | undefined>()
  const imageUrls = new Map<string, Promise<string | undefined>>()
  const bookTitle = (metadata.title ?? '').trim().toLowerCase()

  async function buildChapter(c: number): Promise<Chapter> {
    const blocks: Block[] = []
    const anchorBlocks: Record<string, number> = {}
    let firstHeading: string | undefined
    for (const s of groups[c]) {
      const path = spinePaths[s]
      const html = (await readText(path)) ?? ''
      const parsed = htmlToBlocks(html, {
        resolveImage: (src) => {
          const r = resolveHref(path, src)
          return !r.external && r.path && findEntry(r.path) ? (lower.get(r.path.toLowerCase()) ?? r.path) : undefined
        },
        resolveLink: (href) => {
          const r = resolveHref(path, href)
          if (r.external) return undefined
          if (r.path === '') return r.fragment ? { chapterIndex: c, anchor: r.fragment } : undefined
          const target = spineIndexByPath.get(r.path) ?? spineIndexByPath.get(lower.get(r.path.toLowerCase()) ?? '')
          return target === undefined ? undefined : { chapterIndex: chapterOfSpine[target], anchor: r.fragment }
        },
      })
      // A stub that only repeats the book's title is dropped rather than shown.
      const isTitleStub = stubFlags[s] && bookTitle !== '' && stubTexts[s].trim().toLowerCase() === bookTitle
      if (isTitleStub) continue
      for (const [id, idx] of Object.entries(parsed.anchorBlocks)) {
        if (!(id in anchorBlocks)) anchorBlocks[id] = blocks.length + idx
      }
      firstHeading ??= parsed.firstHeading
      blocks.push(...parsed.blocks)
    }
    const heading = firstHeading && firstHeading.length <= 120 && firstHeading.trim().toLowerCase() !== bookTitle ? firstHeading : undefined
    const title = tocTitleByChapter.get(c) ?? heading
    loadedTitles.set(c, title)
    return makeChapter(blocks, { title, anchorBlocks })
  }

  return {
    kind: 'text',
    format: 'epub',
    metadata,
    chapterCount: groups.length,
    toc,
    chapterTitle: (i) => tocTitleByChapter.get(i) ?? loadedTitles.get(i),
    getChapter(i) {
      const index = Math.min(Math.max(i, 0), groups.length - 1)
      let hit = cache.get(index)
      if (!hit) {
        hit = buildChapter(index)
        cache.set(index, hit)
      }
      return hit
    },
    getImageUrl(path) {
      let hit = imageUrls.get(path)
      if (!hit) {
        hit = (async () => {
          const entry = findEntry(path)
          if (!entry) return undefined
          const bytes = await entry.async('uint8array')
          return URL.createObjectURL(new Blob([bytes as BlobPart], { type: mimeFromPath(path) }))
        })()
        imageUrls.set(path, hit)
      }
      return hit
    },
    async getCover() {
      try {
        const path = await findCoverPath({ opf, manifest, spinePaths, readText, findEntry, inOpf })
        const entry = path ? findEntry(path) : null
        if (!path || !entry) return undefined
        const bytes = await entry.async('uint8array')
        return bytes.length > 0 ? new Blob([bytes as BlobPart], { type: mimeFromPath(path) }) : undefined
      } catch {
        return undefined // a cover is a nicety; never fail an import over it
      }
    },
    dispose() {
      for (const p of imageUrls.values()) void p.then((url) => url && URL.revokeObjectURL(url))
      imageUrls.clear()
      cache.clear()
    },
  }
}

// --------------------------------------------------------------------- cover

interface CoverContext {
  opf: Document
  manifest: Map<string, ManifestItem>
  spinePaths: string[]
  readText(path: string): Promise<string | null>
  findEntry(path: string): JSZip.JSZipObject | null
  inOpf(href: string): string
}

const IMAGE_PATH = /\.(png|jpe?g|gif|webp|svg|avif)$/i

/**
 * Finds the cover image's zip path. Tried in order: EPUB 3 `cover-image` property, the EPUB 2
 * `<meta name="cover">`, the `<guide>` cover reference, any image named "cover", and finally the
 * first picture on the first page.
 */
async function findCoverPath(ctx: CoverContext): Promise<string | undefined> {
  const isImage = (item: ManifestItem) => /^image\//i.test(item.mediaType) || IMAGE_PATH.test(item.path)
  const exists = (path: string | undefined): string | undefined => (path && ctx.findEntry(path) ? path : undefined)

  async function firstImageIn(htmlPath: string): Promise<string | undefined> {
    const html = await ctx.readText(htmlPath)
    if (!html) return undefined
    const m = /<(?:img|image)\b[^>]*?(?:src|href|xlink:href)\s*=\s*["']([^"']+)["']/i.exec(html)
    if (!m) return undefined
    const r = resolveHref(htmlPath, decodeURIComponentSafe(m[1]))
    return r.external ? undefined : exists(r.path)
  }

  const items = [...ctx.manifest.values()]

  const epub3 = items.find((i) => i.properties.split(/\s+/).includes('cover-image'))
  if (epub3 && exists(epub3.path)) return epub3.path

  const coverId = byName(ctx.opf, 'meta').find((m) => m.getAttribute('name') === 'cover')?.getAttribute('content')
  const viaMeta = coverId ? ctx.manifest.get(coverId) : undefined
  if (viaMeta) {
    const found = isImage(viaMeta) ? exists(viaMeta.path) : await firstImageIn(viaMeta.path)
    if (found) return found
  }

  const guide = byName(ctx.opf, 'reference').find((r) => (r.getAttribute('type') ?? '').toLowerCase() === 'cover')
  const guideHref = guide?.getAttribute('href')
  if (guideHref) {
    const path = ctx.inOpf(guideHref.split('#')[0])
    const found = IMAGE_PATH.test(path) ? exists(path) : await firstImageIn(path)
    if (found) return found
  }

  const named = items.find((i) => isImage(i) && /cover/i.test(`${i.id} ${i.path.split('/').pop()}`) && exists(i.path))
  if (named) return named.path

  return ctx.spinePaths.length > 0 ? firstImageIn(ctx.spinePaths[0]) : undefined
}

function decodeURIComponentSafe(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

function roughStubText(html: string): string {
  return decodeEntities(
    html
      .replace(/<head[\s\S]*?<\/head>/gi, '')
      .replace(/<(style|script)[\s\S]*?<\/\1>/gi, '')
      .replace(/<[^>]*>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
  )
}

// ------------------------------------------------------------------ metadata

function readMetadata(opf: Document): BookMetadata {
  const meta: BookMetadata = {}
  const first = (name: string) => cleanText(byName(opf, name)[0]?.textContent) || undefined
  meta.title = first('title')
  const creators = byName(opf, 'creator').map((e) => cleanText(e.textContent)).filter(Boolean)
  if (creators.length > 0) meta.author = creators.join(', ')

  const metas = byName(opf, 'meta')
  const named = (name: string) => metas.find((m) => m.getAttribute('name') === name)?.getAttribute('content')
  const calibreSeries = cleanText(named('calibre:series'))
  if (calibreSeries) {
    meta.series = calibreSeries
    const idx = Number(named('calibre:series_index'))
    if (Number.isFinite(idx) && idx > 0) meta.seriesIndex = idx
  } else {
    // EPUB 3: <meta property="belongs-to-collection" id="c">Name</meta> + refines group-position
    const collection = metas.find((m) => m.getAttribute('property') === 'belongs-to-collection')
    const name = cleanText(collection?.textContent)
    if (collection && name) {
      meta.series = name
      const id = collection.getAttribute('id')
      const pos = metas.find((m) => m.getAttribute('property') === 'group-position' && m.getAttribute('refines') === `#${id}`)
      const idx = Number(cleanText(pos?.textContent))
      if (Number.isFinite(idx) && idx > 0) meta.seriesIndex = idx
    }
  }
  return meta
}

// ----------------------------------------------------------------------- TOC

interface TocContext {
  opf: Document
  manifest: Map<string, ManifestItem>
  spineEl: Element | undefined
  readText(path: string): Promise<string | null>
  spineIndexByPath: Map<string, number>
  chapterOfSpine: number[]
  inOpf(href: string): string
}

async function readToc(ctx: TocContext): Promise<TocEntry[]> {
  const items = [...ctx.manifest.values()]
  const navItem = items.find((i) => i.properties.split(/\s+/).includes('nav'))
  const ncxId = ctx.spineEl?.getAttribute('toc')
  const ncxItem = (ncxId ? ctx.manifest.get(ncxId) : undefined) ?? items.find((i) => /ncx/i.test(i.mediaType) || i.path.toLowerCase().endsWith('.ncx'))

  const raw: { title: string; href: string; depth: number }[] = []
  if (navItem) {
    const html = await ctx.readText(navItem.path)
    if (html) raw.push(...readNavDocument(html).map((e) => ({ ...e, href: relTo(navItem.path, e.href) })))
  }
  if (raw.length === 0 && ncxItem) {
    const xml = await ctx.readText(ncxItem.path)
    if (xml) {
      try {
        raw.push(...readNcx(parseXml(xml, 'table of contents')).map((e) => ({ ...e, href: relTo(ncxItem.path, e.href) })))
      } catch {
        // A damaged NCX shouldn't stop the book from opening.
      }
    }
  }

  const entries: TocEntry[] = []
  for (const r of raw) {
    const target = resolveHref('', r.href)
    const spineIdx = ctx.spineIndexByPath.get(target.path)
    if (spineIdx === undefined || !r.title) continue
    const entry: TocEntry = { title: r.title, chapterIndex: ctx.chapterOfSpine[spineIdx], depth: r.depth }
    if (target.fragment) entry.anchor = target.fragment
    const prev = entries[entries.length - 1]
    if (prev && prev.title === entry.title && prev.chapterIndex === entry.chapterIndex && prev.anchor === entry.anchor) continue
    entries.push(entry)
  }
  return entries
}

/** Re-bases an href written inside `docPath` to a zip-absolute path (keeping the #fragment). */
function relTo(docPath: string, href: string): string {
  const r = resolveHref(docPath, href)
  if (r.external) return ''
  return r.path + (r.fragment ? `#${encodeURIComponent(r.fragment)}` : '')
}

function readNcx(doc: Document): { title: string; href: string; depth: number }[] {
  const out: { title: string; href: string; depth: number }[] = []
  const walk = (parent: Element, depth: number) => {
    for (const el of childElements(parent)) {
      if (el.localName !== 'navPoint') continue
      const label = byName(el, 'text')[0]
      const content = childElements(el).find((c) => c.localName === 'content')
      const src = content?.getAttribute('src')
      if (src) out.push({ title: cleanText(label?.textContent), href: src, depth })
      walk(el, depth + 1)
    }
  }
  const navMap = byName(doc, 'navMap')[0]
  if (navMap) walk(navMap, 0)
  return out
}

function readNavDocument(html: string): { title: string; href: string; depth: number }[] {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const navs = Array.from(doc.getElementsByTagName('nav'))
  const nav = navs.find((n) => (n.getAttribute('epub:type') ?? n.getAttribute('type') ?? '').includes('toc')) ?? navs[0]
  if (!nav) return []
  const out: { title: string; href: string; depth: number }[] = []
  const walkList = (list: Element, depth: number) => {
    for (const li of childElements(list)) {
      if (li.localName !== 'li') continue
      const link = childElements(li).find((c) => c.localName === 'a')
      const href = link?.getAttribute('href')
      const label = link ?? childElements(li).find((c) => c.localName === 'span')
      if (href) out.push({ title: cleanText(label?.textContent), href, depth })
      for (const sub of childElements(li)) if (sub.localName === 'ol' || sub.localName === 'ul') walkList(sub, depth + 1)
    }
  }
  const root = childElements(nav).find((c) => c.localName === 'ol' || c.localName === 'ul')
  if (root) walkList(root, 0)
  return out
}
