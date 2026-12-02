// @vitest-environment happy-dom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ReaderChrome from './ReaderChrome'

afterEach(cleanup)

function props(overrides: Partial<Parameters<typeof ReaderChrome>[0]> = {}): Parameters<typeof ReaderChrome>[0] {
  return {
    visible: true,
    title: 'Dune',
    chapterLabel: 'Book One',
    progress: 0.25,
    bookmarked: false,
    canSearch: true,
    onBack: vi.fn(),
    onContents: vi.fn(),
    onSearch: vi.fn(),
    onDictionary: vi.fn(),
    onAppearance: vi.fn(),
    onToggleBookmark: vi.fn(),
    onScrub: vi.fn(),
    onPrevChapter: vi.fn(),
    onNextChapter: vi.fn(),
    ...overrides,
  }
}

describe('ReaderChrome (overlay menus)', () => {
  it('shows the title, chapter and percentage', () => {
    render(<ReaderChrome {...props()} />)
    expect(screen.getByText('Dune')).toBeTruthy()
    expect(screen.getByText('Book One')).toBeTruthy()
    expect(screen.getByText('25%')).toBeTruthy()
  })

  it('routes every button to its handler', () => {
    const p = props()
    render(<ReaderChrome {...p} />)
    fireEvent.click(screen.getByLabelText('Back to library'))
    fireEvent.click(screen.getByLabelText('Contents and bookmarks'))
    fireEvent.click(screen.getByLabelText('Search in book'))
    fireEvent.click(screen.getByLabelText('Dictionary'))
    fireEvent.click(screen.getByLabelText('Add bookmark'))
    fireEvent.click(screen.getByLabelText('Appearance'))
    fireEvent.click(screen.getByLabelText('Previous chapter'))
    fireEvent.click(screen.getByLabelText('Next chapter'))
    expect(p.onBack).toHaveBeenCalledOnce()
    expect(p.onContents).toHaveBeenCalledOnce()
    expect(p.onSearch).toHaveBeenCalledOnce()
    expect(p.onDictionary).toHaveBeenCalledOnce()
    expect(p.onToggleBookmark).toHaveBeenCalledOnce()
    expect(p.onAppearance).toHaveBeenCalledOnce()
    expect(p.onPrevChapter).toHaveBeenCalledOnce()
    expect(p.onNextChapter).toHaveBeenCalledOnce()
  })

  it('reflects bookmark state on the button', () => {
    render(<ReaderChrome {...props({ bookmarked: true })} />)
    expect(screen.getByLabelText('Remove bookmark').getAttribute('aria-pressed')).toBe('true')
  })

  it('only jumps when the slider is released, not on every drag step', () => {
    const p = props()
    render(<ReaderChrome {...p} />)
    const slider = screen.getByLabelText('Position in book')
    fireEvent.change(slider, { target: { value: '500' } })
    fireEvent.change(slider, { target: { value: '640' } })
    expect(p.onScrub).not.toHaveBeenCalled()
    expect(screen.getByText('64%')).toBeTruthy()
    fireEvent.pointerUp(slider)
    expect(p.onScrub).toHaveBeenCalledExactlyOnceWith(0.64)
  })

  it('hides the bars from interaction (inert) without removing them from the layout flow', () => {
    const { rerender } = render(<ReaderChrome {...props({ visible: false })} />)
    const top = screen.getByTestId('reader-top-bar')
    expect(top.getAttribute('data-visible')).toBe('false')
    expect(top.hasAttribute('inert')).toBe(true)
    rerender(<ReaderChrome {...props({ visible: true })} />)
    expect(top.getAttribute('data-visible')).toBe('true')
    expect(top.hasAttribute('inert')).toBe(false)
  })

  it('renders the bars outside of, and independent from, the reading box', () => {
    function Harness({ open }: { open: boolean }) {
      return (
        <div>
          <div data-testid="page-box" style={{ width: 600, height: 800 }}>
            text
          </div>
          <ReaderChrome {...props({ visible: open })} />
        </div>
      )
    }
    const { rerender } = render(<Harness open={false} />)
    const box = screen.getByTestId('page-box')
    const before = box.outerHTML
    rerender(<Harness open />)
    expect(box.outerHTML).toBe(before) // the page box is byte-for-byte unchanged
    expect(box.contains(screen.getByTestId('reader-top-bar'))).toBe(false)
    expect(box.contains(screen.getByTestId('reader-bottom-bar'))).toBe(false)
  })
})

describe('overlay CSS guarantees (reads the real stylesheet)', () => {
  const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')
  const rule = (selector: string): string => {
    const start = css.indexOf(`${selector} {`)
    expect(start, `rule ${selector} exists`).toBeGreaterThan(-1)
    return css.slice(start, css.indexOf('}', start))
  }

  it('.reader-bar is position: fixed', () => {
    expect(rule('.reader-bar')).toMatch(/position:\s*fixed/)
  })

  it('hidden/visible states only change transform and opacity (never size, margin, padding or position)', () => {
    for (const selector of [
      ".reader-bar[data-visible='false']",
      ".reader-bar[data-edge='top'][data-visible='false']",
      ".reader-bar[data-edge='bottom'][data-visible='false']",
    ]) {
      const body = rule(selector)
      expect(body).not.toMatch(/\b(width|height|margin|padding|top|bottom|display|position|inset)\s*:/)
    }
    expect(rule('.reader-bar')).toMatch(/transition:\s*transform[^;]*opacity/)
  })

  it('the page frame and page box never depend on the menus', () => {
    expect(rule('.reader-frame')).not.toMatch(/reader-bar|data-visible/)
    expect(css).not.toMatch(/reader-bar[^{]*~\s*\.reader-(frame|page)/)
    expect(css).not.toMatch(/data-visible[^{]*\.reader-(frame|page|cols)/)
  })
})
