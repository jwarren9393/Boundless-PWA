// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { fixSelfClosingTags, htmlToBlocks, roughTextLength } from './htmlToBlocks'

const opts = {
  resolveImage: (src: string) => (src.startsWith('http') ? undefined : `OEBPS/${src}`),
  resolveLink: (href: string) => (href.startsWith('ch2') ? { chapterIndex: 1, anchor: href.split('#')[1] } : undefined),
}
const parse = (html: string) => htmlToBlocks(`<html><head><style>p{color:red}</style></head><body>${html}</body></html>`, opts)
const texts = (html: string) => parse(html).blocks.map((b) => (b.kind === 'p' || b.kind === 'quote' || b.kind === 'heading' ? b.text : `[${b.kind}]`))

describe('htmlToBlocks', () => {
  it('keeps paragraph breaks and drops <style>/<script>/<head> content', () => {
    const r = htmlToBlocks(
      '<html><head><title>T</title><style>@page { margin: 5em } p { color: red }</style></head><body><p>One.</p><script>alert(1)</script><p>Two.</p></body></html>',
      opts,
    )
    expect(r.blocks).toEqual([
      { kind: 'p', text: 'One.' },
      { kind: 'p', text: 'Two.' },
    ])
    expect(JSON.stringify(r.blocks)).not.toMatch(/@page|alert|color/)
  })

  it('removes <style> that sits inside the body too', () => {
    expect(texts('<style>.x { color: blue }</style><p>Hello</p>')).toEqual(['Hello'])
  })

  it('decodes entities (named, numeric, double-encoded survives as text)', () => {
    expect(texts('<p>Tom &amp; Jerry &mdash; it&#8217;s &#x41;&nbsp;fine &lt;b&gt;</p>')).toEqual(['Tom & Jerry — it’s A\u00a0fine <b>'])
  })

  it('collapses whitespace like a browser but keeps <br> line breaks', () => {
    expect(texts('<p>  Hello \n   world  </p><p>Line one<br/>Line two</p>')).toEqual(['Hello world', 'Line one\nLine two'])
  })

  it('creates headings, quotes and list items', () => {
    const r = parse('<h1>Title</h1><blockquote><p>Quote</p></blockquote><ul><li>a</li><li>b</li></ul><ol><li>x</li><li>y</li></ol>')
    expect(r.blocks).toEqual([
      { kind: 'heading', level: 1, text: 'Title' },
      { kind: 'quote', text: 'Quote' },
      { kind: 'p', text: '• a' },
      { kind: 'p', text: '• b' },
      { kind: 'p', text: '1. x' },
      { kind: 'p', text: '2. y' },
    ])
    expect(r.firstHeading).toBe('Title')
  })

  it('handles XHTML self-closing tags without swallowing the page', () => {
    expect(fixSelfClosingTags('<div/><p class="a"/><br/><img src="a.png"/>')).toBe('<div></div><p class="a"></p><br/><img src="a.png"/>')
    expect(texts('<div class="x"/><p>After</p><span id="s"/><p>More</p>')).toEqual(['After', 'More'])
  })

  it('turns images into image blocks and skips unresolvable ones', () => {
    const r = parse('<p>Before</p><img src="images/a.png" alt="A"/><img src="http://x/y.png"/><p>After</p>')
    expect(r.blocks).toEqual([
      { kind: 'p', text: 'Before' },
      { kind: 'image', path: 'OEBPS/images/a.png', alt: 'A' },
      { kind: 'p', text: 'After' },
    ])
  })

  it('finds images inside <svg> wrappers (covers)', () => {
    const r = parse('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><image xlink:href="cover.jpg"/></svg>')
    expect(r.blocks).toEqual([{ kind: 'image', path: 'OEBPS/cover.jpg' }])
  })

  it('keeps links to other chapters with their text range', () => {
    const r = parse('<p>Go to <a href="ch2.xhtml#sec">the second chapter</a> now. <a href="http://x.com">web</a></p>')
    const block = r.blocks[0]
    expect(block.kind).toBe('p')
    if (block.kind !== 'p') return
    expect(block.links).toEqual([{ start: 6, end: 24, chapterIndex: 1, anchor: 'sec' }])
    expect(block.text.slice(6, 24)).toBe('the second chapter')
  })

  it('records element ids as anchors pointing at the following block', () => {
    const r = parse('<p>First</p><a id="mark"/><h2 id="h">Head</h2><p>Last</p>')
    expect(r.anchorBlocks.h).toBe(1)
    expect(r.anchorBlocks.mark).toBe(1)
  })

  it('splits horizontal rules into rule blocks', () => {
    expect(texts('<p>a</p><hr/><p>b</p>')).toEqual(['a', '[rule]', 'b'])
  })

  it('converts superscript digits (footnote marks)', () => {
    expect(texts('<p>Word<sup>12</sup> here</p>')).toEqual(['Word¹² here'])
  })

  it('splits enormous paragraphs so layout work stays bounded', () => {
    const long = 'Sentence here. '.repeat(1000)
    const r = parse(`<p>${long}</p>`)
    expect(r.blocks.length).toBeGreaterThan(2)
    expect(r.blocks.every((b) => b.kind === 'p' && b.text.length <= 4000)).toBe(true)
  })
})

describe('roughTextLength', () => {
  it('measures visible text and detects media', () => {
    expect(roughTextLength('<html><head><style>x{}</style></head><body><h1>Part One</h1></body></html>')).toEqual({ chars: 8, hasMedia: false })
    expect(roughTextLength('<body><img src="a.png"/></body>').hasMedia).toBe(true)
  })
})
