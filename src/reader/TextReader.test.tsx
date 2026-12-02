// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@/models/settings'
import { stubLayout } from '@/test/dom'
import { buildSections, makeChapter } from './chapter'
import TextReader, { type TextPageInfo, type TextReaderHandle } from './TextReader'
import type { Block, Chapter, TextBookSource } from './types'

// happy-dom has no layout engine, so every chapter fits on one "page" here. These tests cover
// the navigation logic (sections, chapters, anchors, taps); real pagination is checked in a browser.

let restore: () => void
beforeEach(() => {
  restore = stubLayout(600, 800)
})
afterEach(() => {
  cleanup()
  restore()
})

const para = (i: number, size = 1500): Block => ({ kind: 'p', text: `Paragraph ${i}. `.padEnd(size, 'x') })

function fakeSource(chapters: Chapter[]): TextBookSource {
  return {
    kind: 'text',
    format: 'txt',
    metadata: {},
    chapterCount: chapters.length,
    toc: [],
    chapterTitle: () => undefined,
    getChapter: async (i) => chapters[i],
    getImageUrl: async () => undefined,
    dispose: () => undefined,
  }
}

function setup(chapters: Chapter[], initial = { chapterIndex: 0, charOffset: 0 }, chromeOpen = false) {
  const source = fakeSource(chapters)
  const positions: TextPageInfo[] = []
  const onToggleChrome = vi.fn()
  const onReady = vi.fn()
  const ref = createRef<TextReaderHandle>()
  const ui = (typography = DEFAULT_SETTINGS.reader, open = chromeOpen) => (
    <TextReader
      source={source}
      initial={initial}
      typography={typography}
      onPosition={(p) => positions.push(p)}
      onToggleChrome={onToggleChrome}
      chromeOpen={open}
      onReady={onReady}
      onError={vi.fn()}
      controlRef={ref}
    />
  )
  const view = render(ui())
  return { positions, onToggleChrome, onReady, ref, view, ui }
}

/** Gives an element a 1000x800 box (happy-dom has no layout). */
function mockRect(el: HTMLElement) {
  const rect = { left: 0, width: 1000, top: 0, height: 800, right: 1000, bottom: 800, x: 0, y: 0, toJSON: () => ({}) }
  Object.defineProperty(el, 'getBoundingClientRect', { configurable: true, value: () => rect })
}

const last = (positions: TextPageInfo[]) => positions[positions.length - 1]

describe('TextReader', () => {
  const short = makeChapter([{ kind: 'heading', level: 2, text: 'Title' }, { kind: 'p', text: 'Hello world.' }])
  const long = makeChapter(Array.from({ length: 40 }, (_, i) => para(i))) // ~60k chars → several sections

  it('opens at the saved chapter and offset, and reports readiness', async () => {
    const { positions, onReady } = setup([short, long], { chapterIndex: 1, charOffset: 0 })
    await waitFor(() => expect(onReady).toHaveBeenCalledOnce())
    expect(last(positions)).toMatchObject({ chapterIndex: 1, charOffset: 0 })
    expect(screen.getByTestId('reader-cols').children.length).toBeGreaterThan(0)
  })

  it('renders only one section of a long chapter (incremental layout)', async () => {
    const { positions } = setup([long])
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    const sections = buildSections(long)
    expect(sections.length).toBeGreaterThan(1)
    expect(screen.getByTestId('reader-cols').children).toHaveLength(sections[0].endBlock - sections[0].firstBlock)
    expect(screen.getByTestId('reader-cols').children.length).toBeLessThan(long.blocks.length)
  })

  it('tags every block with its true chapter offset and text length', async () => {
    const { positions } = setup([short])
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    const kids = Array.from(screen.getByTestId('reader-cols').children) as HTMLElement[]
    expect(kids.map((k) => [Number(k.dataset.o), Number(k.dataset.l)])).toEqual([
      [0, 5],
      [6, 12],
    ])
    expect(kids.map((k) => k.textContent)).toEqual(['Title', 'Hello world.'])
  })

  it('goes forward through sections, then chapters, and back again', async () => {
    const { positions, ref } = setup([long, short])
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    const sections = buildSections(long)

    act(() => ref.current!.next())
    await waitFor(() => expect(last(positions)).toMatchObject({ chapterIndex: 0, charOffset: sections[1].startOffset }))

    // walk to the end of the long chapter, then into the next one
    for (let i = 1; i < sections.length; i++) {
      act(() => ref.current!.next())
      await waitFor(() => expect(last(positions)).toMatchObject({ chapterIndex: 0, charOffset: sections[i].startOffset }))
    }
    act(() => ref.current!.next())
    await waitFor(() => expect(last(positions)).toMatchObject({ chapterIndex: 1, charOffset: 0 }))

    act(() => ref.current!.prev()) // back: lands at the END of the previous chapter (its last section)
    await waitFor(() => expect(last(positions).chapterIndex).toBe(0))
    expect(last(positions).charOffset).toBe(sections[sections.length - 1].startOffset)
  })

  it('pages backwards one section at a time (not straight to the end of the chapter)', async () => {
    const { positions, ref } = setup([long])
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    const sections = buildSections(long)
    act(() => ref.current!.goTo({ chapterIndex: 0, charOffset: sections[2].startOffset }))
    await waitFor(() => expect(last(positions).charOffset).toBe(sections[2].startOffset))
    act(() => ref.current!.prev())
    await waitFor(() => expect(last(positions).charOffset).toBe(sections[1].startOffset))
    act(() => ref.current!.prev())
    await waitFor(() => expect(last(positions).charOffset).toBe(sections[0].startOffset))
  })

  it('stops at the very start and very end of the book', async () => {
    const { positions, ref } = setup([short])
    await waitFor(() => expect(positions.length).toBe(1))
    act(() => ref.current!.prev())
    act(() => ref.current!.next())
    await new Promise((r) => setTimeout(r, 30))
    expect(positions).toHaveLength(1)
  })

  it('jumps to a position in another chapter (goTo) and to an in-section offset', async () => {
    const { positions, ref } = setup([short, long])
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    const sections = buildSections(long)
    act(() => ref.current!.goTo({ chapterIndex: 1, charOffset: sections[2].startOffset + 10 }))
    await waitFor(() => expect(last(positions)).toMatchObject({ chapterIndex: 1, charOffset: sections[2].startOffset }))
  })

  it('keeps the same anchor when typography changes (resizing never loses your place)', async () => {
    const { positions, ref, view, ui } = setup([long])
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    const sections = buildSections(long)
    act(() => ref.current!.goTo({ chapterIndex: 0, charOffset: sections[1].startOffset }))
    await waitFor(() => expect(last(positions).charOffset).toBe(sections[1].startOffset))
    const count = positions.length

    view.rerender(ui({ ...DEFAULT_SETTINGS.reader, fontSize: 30, lineHeight: 2.2, fontFamily: 'mono', margin: 'wide' }))
    await new Promise((r) => setTimeout(r, 30))
    // Same section is still on screen, and no spurious "position changed" events were emitted.
    expect(positions).toHaveLength(count)
    const first = screen.getByTestId('reader-cols').children[0] as HTMLElement
    expect(Number(first.dataset.o)).toBe(sections[1].startOffset)
  })

  it('tap zones: right turns forward, left turns back, middle toggles the menus', async () => {
    const { positions, onToggleChrome } = setup([long])
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    const surface = screen.getByTestId('reader-surface')
    mockRect(surface)
    const sections = buildSections(long)

    fireEvent.click(surface, { clientX: 900 })
    await waitFor(() => expect(last(positions).charOffset).toBe(sections[1].startOffset))
    fireEvent.click(surface, { clientX: 100 })
    await waitFor(() => expect(last(positions).charOffset).toBe(0))
    fireEvent.click(surface, { clientX: 500 })
    expect(onToggleChrome).toHaveBeenCalledOnce()
  })

  it('a tap while the menus are open only closes them (does not turn the page)', async () => {
    const { positions, onToggleChrome } = setup([long], { chapterIndex: 0, charOffset: 0 }, true)
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    const surface = screen.getByTestId('reader-surface')
    mockRect(surface)
    const before = positions.length
    fireEvent.click(surface, { clientX: 950 })
    expect(onToggleChrome).toHaveBeenCalledOnce()
    expect(positions).toHaveLength(before)
  })

  it('follows an in-book link to the target chapter and anchor', async () => {
    const linked = makeChapter([{ kind: 'p', text: 'See the appendix.', links: [{ start: 8, end: 16, chapterIndex: 1, anchor: 'app' }] }])
    const target = makeChapter([{ kind: 'p', text: 'Intro' }, { kind: 'p', text: 'Appendix text' }], { anchorBlocks: { app: 1 } })
    const { positions } = setup([linked, target])
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    fireEvent.click(screen.getByRole('link', { name: 'appendix' }))
    // (Which page the anchor lands on needs real layout; here we check the right chapter is shown.)
    await waitFor(() => expect(last(positions).chapterIndex).toBe(1))
  })

  it('clamps a saved position that is past the end of a shortened book', async () => {
    const { positions } = setup([short], { chapterIndex: 99, charOffset: 5 })
    await waitFor(() => expect(positions.length).toBeGreaterThan(0))
    expect(last(positions).chapterIndex).toBe(0)
  })
})
