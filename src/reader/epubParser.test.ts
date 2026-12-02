// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { buildEpub, TINY_PNG } from '@/test/epubFixture'
import { chapterText } from './chapter'
import { BookParseError, openEpub } from './epubParser'
import { resolveHref } from './zipPaths'

const PARA = 'Lorem ipsum dolor sit amet, consectetur adipiscing elit, sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. '

describe('resolveHref', () => {
  it('resolves relative paths, fragments and URL-encoding', () => {
    expect(resolveHref('OEBPS/text/ch1.xhtml', '../images/a%20b.png')).toEqual({ path: 'OEBPS/images/a b.png', fragment: undefined, external: false })
    expect(resolveHref('OEBPS/text/ch1.xhtml', 'ch2.xhtml#top')).toEqual({ path: 'OEBPS/text/ch2.xhtml', fragment: 'top', external: false })
    expect(resolveHref('OEBPS/text/ch1.xhtml', '#note1')).toEqual({ path: '', fragment: 'note1', external: false })
    expect(resolveHref('a/b.xhtml', 'https://example.com/x').external).toBe(true)
    expect(resolveHref('a/b.xhtml', 'mailto:me@x.com').external).toBe(true)
  })
})

describe('openEpub: structure', () => {
  it('follows SPINE order, not the order of files or the NCX', async () => {
    const bytes = await buildEpub({
      pages: [
        { file: 'b.xhtml', body: `<h1>Second in file order</h1><p>${PARA}</p>` },
        { file: 'a.xhtml', body: `<h1>First in the spine</h1><p>${PARA}</p>` },
      ],
      spine: ['a.xhtml', 'b.xhtml'],
      ncx: [['B title', 'b.xhtml'], ['A title', 'a.xhtml']],
    })
    const book = await openEpub(bytes)
    expect(book.chapterCount).toBe(2)
    expect(chapterText(await book.getChapter(0))).toContain('First in the spine')
    expect(chapterText(await book.getChapter(1))).toContain('Second in file order')
    // Titles come from the table of contents, attached to the right chapter.
    expect(book.chapterTitle(0)).toBe('A title')
    expect(book.chapterTitle(1)).toBe('B title')
  })

  it('reads title / author and Calibre series metadata', async () => {
    const book = await openEpub(
      await buildEpub({
        title: 'The Way of Kings',
        author: 'Brandon Sanderson',
        metadata: '<meta name="calibre:series" content="The Stormlight Archive"/><meta name="calibre:series_index" content="1"/>',
        pages: [{ file: 'a.xhtml', body: `<p>${PARA}</p>` }],
      }),
    )
    expect(book.metadata).toEqual({ title: 'The Way of Kings', author: 'Brandon Sanderson', series: 'The Stormlight Archive', seriesIndex: 1 })
  })

  it('reads EPUB 3 collection series metadata', async () => {
    const book = await openEpub(
      await buildEpub({
        metadata:
          '<meta property="belongs-to-collection" id="c1">Wheel of Time</meta><meta refines="#c1" property="group-position">3</meta>',
        pages: [{ file: 'a.xhtml', body: `<p>${PARA}</p>` }],
      }),
    )
    expect(book.metadata.series).toBe('Wheel of Time')
    expect(book.metadata.seriesIndex).toBe(3)
  })

  it('rejects things that are not EPUBs with a plain-language error', async () => {
    await expect(openEpub(new Uint8Array([1, 2, 3, 4]))).rejects.toBeInstanceOf(BookParseError)
    await expect(openEpub(new Uint8Array([1, 2, 3, 4]))).rejects.toThrow(/not a valid EPUB/)
  })
})

describe('openEpub: table of contents', () => {
  it('uses NCX titles with nesting and does not invent "Chapter N"', async () => {
    const book = await openEpub(
      await buildEpub({
        pages: [
          { file: 'c1.xhtml', body: `<p>${PARA}</p>` },
          { file: 'c2.xhtml', body: `<p>${PARA}</p>` },
          { file: 'c3.xhtml', body: `<p>${PARA}</p>` },
        ],
        ncx: [['Part One', 'c1.xhtml'], ['The Boy &amp; the Sea', 'c2.xhtml', 1]],
      }),
    )
    expect(book.toc.map((t) => [t.title, t.chapterIndex, t.depth])).toEqual([
      ['Part One', 0, 0],
      ['The Boy & the Sea', 1, 1],
    ])
    expect(book.chapterTitle(2)).toBeUndefined() // untitled chapters stay untitled
    expect(JSON.stringify(book.toc)).not.toMatch(/Chapter \d/)
  })

  it('reads an EPUB 3 nav document', async () => {
    const book = await openEpub(
      await buildEpub({
        pages: [
          { file: 'c1.xhtml', body: `<p>${PARA}</p>` },
          { file: 'c2.xhtml', body: `<p>${PARA}</p>` },
        ],
        nav: [['Alpha', 'c1.xhtml'], ['Beta', 'c2.xhtml']],
      }),
    )
    expect(book.toc.map((t) => t.title)).toEqual(['Alpha', 'Beta'])
  })

  it('keeps fragment anchors so a TOC entry can jump inside a chapter', async () => {
    const book = await openEpub(
      await buildEpub({
        pages: [{ file: 'one.xhtml', body: `<h2 id="a">Section A</h2><p>${PARA}</p><h2 id="b">Section B</h2><p>${PARA}</p>` }],
        ncx: [['A', 'one.xhtml#a'], ['B', 'one.xhtml#b']],
      }),
    )
    expect(book.toc.map((t) => [t.title, t.anchor])).toEqual([['A', 'a'], ['B', 'b']])
    const chapter = await book.getChapter(0)
    expect(chapter.anchors.a).toBe(0)
    expect(chapter.anchors.b).toBeGreaterThan(PARA.length)
    expect(chapterText(chapter).slice(chapter.anchors.b)).toMatch(/^Section B/)
  })

  it('falls back to the first heading for titles when there is no TOC', async () => {
    const book = await openEpub(await buildEpub({ pages: [{ file: 'c.xhtml', body: `<h1>The Real Title</h1><p>${PARA}</p>` }] }))
    await book.getChapter(0)
    expect(book.chapterTitle(0)).toBe('The Real Title')
  })
})

describe('openEpub: text extraction', () => {
  it('strips CSS, decodes entities and keeps paragraph breaks', async () => {
    const book = await openEpub(
      await buildEpub({
        pages: [
          {
            file: 'c.xhtml',
            head: '<style type="text/css">@page { margin: 5em } .x { color: red }</style>',
            body: `<h1>Title &amp; Co</h1><p>It&#8217;s &mdash; fine.&nbsp;${PARA}</p><p>Second paragraph.</p>`,
          },
        ],
      }),
    )
    const chapter = await book.getChapter(0)
    const text = chapterText(chapter)
    expect(text).not.toMatch(/@page|color: red/)
    expect(text).toContain('Title & Co')
    expect(text).toContain('It’s — fine.')
    expect(chapter.blocks.filter((b) => b.kind === 'p')).toHaveLength(2)
  })

  it('merges title-only stub pages into the following chapter', async () => {
    const book = await openEpub(
      await buildEpub({
        title: 'My Novel',
        pages: [
          { file: 'stub.xhtml', body: '<h1>Part One</h1>' },
          { file: 'c1.xhtml', body: `<p>${PARA}</p>` },
          { file: 'c2.xhtml', body: `<h1>Next</h1><p>${PARA}</p>` },
        ],
        ncx: [['Part One', 'stub.xhtml'], ['Opening', 'c1.xhtml'], ['Next', 'c2.xhtml']],
      }),
    )
    expect(book.chapterCount).toBe(2) // stub + c1 became one chapter
    const first = chapterText(await book.getChapter(0))
    expect(first.startsWith('Part One')).toBe(true)
    expect(first).toContain('Lorem ipsum')
    // TOC entries for the stub and the page behind it both land on the merged chapter.
    expect(book.toc.map((t) => t.chapterIndex)).toEqual([0, 0, 1])
    expect(book.chapterTitle(0)).toBe('Part One')
  })

  it('drops a stub that just repeats the book title', async () => {
    const book = await openEpub(
      await buildEpub({
        title: 'My Novel',
        pages: [
          { file: 'stub.xhtml', body: '<h1>My Novel</h1>' },
          { file: 'c1.xhtml', body: `<p>${PARA}</p>` },
        ],
      }),
    )
    expect(book.chapterCount).toBe(1)
    expect(chapterText(await book.getChapter(0))).not.toContain('My Novel')
  })

  it('does not merge a page that has a picture, or the last page', async () => {
    const book = await openEpub(
      await buildEpub({
        pages: [
          { file: 'cover.xhtml', body: '<img src="../cover.png" alt="Cover"/>' },
          { file: 'c1.xhtml', body: `<p>${PARA}</p>` },
          { file: 'end.xhtml', body: '<p>The End</p>' },
        ],
        files: { 'cover.png': TINY_PNG },
      }),
    )
    expect(book.chapterCount).toBe(3)
  })

  it('exposes images as lazy blob URLs and keeps in-book links', async () => {
    const book = await openEpub(
      await buildEpub({
        pages: [
          { file: 'c1.xhtml', body: `<p>${PARA}</p><img src="../pics/a.png" alt="Pic"/><p>See <a href="c2.xhtml#x">chapter two</a>.</p>` },
          { file: 'c2.xhtml', body: `<p id="x">${PARA}</p>` },
        ],
        files: { 'pics/a.png': TINY_PNG },
      }),
    )
    const chapter = await book.getChapter(0)
    const image = chapter.blocks.find((b) => b.kind === 'image')
    expect(image).toMatchObject({ kind: 'image', path: 'OEBPS/pics/a.png', alt: 'Pic' })
    if (image?.kind !== 'image') return
    expect(await book.getImageUrl(image.path)).toMatch(/^blob:/)
    expect(await book.getImageUrl('OEBPS/pics/missing.png')).toBeUndefined()

    const linkBlock = chapter.blocks.find((b) => b.kind === 'p' && b.links?.length)
    expect(linkBlock && linkBlock.kind === 'p' && linkBlock.links).toEqual([
      expect.objectContaining({ chapterIndex: 1, anchor: 'x' }),
    ])
    book.dispose()
  })

  it('opens chapters lazily and caches them', async () => {
    const book = await openEpub(await buildEpub({ pages: [{ file: 'a.xhtml', body: `<p>${PARA}</p>` }, { file: 'b.xhtml', body: `<p>${PARA}</p>` }] }))
    const a = book.getChapter(0)
    expect(book.getChapter(0)).toBe(a)
    expect((await a).length).toBeGreaterThan(50)
  })
})

describe('EPUB cover extraction', () => {
  const page = (body = `<p>${PARA}</p>`) => [{ file: 'a.xhtml', body }]

  it('uses the EPUB 2 <meta name="cover"> image', async () => {
    const book = await openEpub(await buildEpub({ metadata: '<meta name="cover" content="img0"/>', pages: page(), files: { 'images/art.png': TINY_PNG } }))
    const cover = await book.getCover?.()
    expect(cover?.type).toBe('image/png')
    expect(cover?.size).toBe(TINY_PNG.length)
    book.dispose()
  })

  it('falls back to an image named "cover"', async () => {
    const book = await openEpub(await buildEpub({ pages: page(), files: { 'images/cover.png': TINY_PNG } }))
    expect((await book.getCover?.())?.size).toBe(TINY_PNG.length)
    book.dispose()
  })

  it('falls back to the first picture on the first page', async () => {
    const book = await openEpub(await buildEpub({ pages: page('<p><img src="../images/title.png" alt=""/></p>'), files: { 'images/title.png': TINY_PNG } }))
    expect((await book.getCover?.())?.size).toBe(TINY_PNG.length)
    book.dispose()
  })

  it('returns nothing (and never throws) when the book has no pictures', async () => {
    const book = await openEpub(await buildEpub({ metadata: '<meta name="cover" content="missing"/>', pages: page() }))
    expect(await book.getCover?.()).toBeUndefined()
    book.dispose()
  })
})