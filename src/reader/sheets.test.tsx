// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '@/models/settings'
import { buildContentsItems, currentContentsIndex } from './contents'
import ContentsSheet from './ContentsSheet'
import SearchSheet from './SearchSheet'
import TypographySheet from './TypographySheet'
import type { SearchableBook, TocEntry } from './types'

afterEach(cleanup)

describe('contents helpers', () => {
  const toc: TocEntry[] = [
    { title: 'One', chapterIndex: 0, depth: 0 },
    { title: 'One-A', chapterIndex: 1, depth: 1 },
    { title: 'Two', chapterIndex: 4, depth: 0 },
  ]
  it('uses the book TOC when it has one', () => {
    expect(buildContentsItems(toc, 6, () => 'x')).toHaveLength(3)
  })
  it('falls back to real chapter titles, then to numbered sections (display only)', () => {
    expect(buildContentsItems([], 3, (i) => (i === 1 ? 'Middle' : undefined))).toEqual([{ title: 'Middle', chapterIndex: 1, depth: 0 }])
    expect(buildContentsItems([], 3, () => undefined).map((i) => i.title)).toEqual(['Section 1', 'Section 2', 'Section 3'])
    expect(buildContentsItems([], 1, () => undefined)).toEqual([])
  })
  it('finds the entry you are inside', () => {
    const items = buildContentsItems(toc, 6, () => undefined)
    expect(currentContentsIndex(items, 0)).toBe(0)
    expect(currentContentsIndex(items, 3)).toBe(1)
    expect(currentContentsIndex(items, 5)).toBe(2)
  })
})

describe('ContentsSheet', () => {
  const items = [
    { title: 'Prologue', chapterIndex: 0, depth: 0 },
    { title: 'The Road', chapterIndex: 1, depth: 0, anchor: 'road' },
    { title: 'Inn', chapterIndex: 2, depth: 1 },
  ]
  const bookmarks = [
    { id: 'b2', chapterIndex: 2, charOffset: 40, label: 'Later bookmark', createdAt: 2 },
    { id: 'b1', chapterIndex: 0, charOffset: 10, label: 'Early bookmark', createdAt: 1 },
  ]
  const renderSheet = (extra = {}) => {
    const onJump = vi.fn()
    const onRemoveBookmark = vi.fn()
    const onClose = vi.fn()
    render(
      <ContentsSheet
        items={items}
        currentChapter={1}
        bookmarks={bookmarks}
        chapterTitle={(i) => items[i]?.title}
        unitLabel="chapter"
        onJump={onJump}
        onRemoveBookmark={onRemoveBookmark}
        onClose={onClose}
        {...extra}
      />,
    )
    return { onJump, onRemoveBookmark, onClose }
  }

  it('lists contents, marks the current entry and jumps (with anchor)', () => {
    const { onJump } = renderSheet()
    expect(screen.getByText('The Road').getAttribute('aria-current')).toBe('true')
    fireEvent.click(screen.getByText('The Road'))
    expect(onJump).toHaveBeenCalledWith({ chapterIndex: 1, charOffset: 0, anchor: 'road' })
  })

  it('shows bookmarks in reading order, jumps to the exact offset and deletes', () => {
    const { onJump, onRemoveBookmark } = renderSheet({ initialTab: 'bookmarks' })
    const labels = screen.getAllByText(/bookmark$/i).map((el) => el.textContent)
    expect(labels).toEqual(['Early bookmark', 'Later bookmark'])
    fireEvent.click(screen.getByText('Later bookmark'))
    expect(onJump).toHaveBeenCalledWith({ chapterIndex: 2, charOffset: 40 })
    fireEvent.click(screen.getAllByLabelText('Delete bookmark')[0])
    expect(onRemoveBookmark).toHaveBeenCalledWith('b1')
  })

  it('switches tabs and closes with Escape', () => {
    const { onClose } = renderSheet()
    fireEvent.click(screen.getByRole('tab', { name: /Bookmarks \(2\)/ }))
    expect(screen.getByText('Early bookmark')).toBeTruthy()
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })

  it('explains an empty bookmark list', () => {
    renderSheet({ bookmarks: [], initialTab: 'bookmarks' })
    expect(screen.getByText(/No bookmarks yet/)).toBeTruthy()
  })
})

describe('SearchSheet', () => {
  const chapters = ['A quiet start.', 'The dragon woke. A second dragon followed.', 'Nothing.']
  const book: SearchableBook = { chapterCount: 3, getText: async (i) => chapters[i] }

  it('finds matches across chapters with snippets and jumps to one', async () => {
    const onJump = vi.fn()
    render(
      <SearchSheet book={book} chapterTitle={(i) => `Ch ${i + 1}`} unitLabel="chapter" onJump={onJump} onClose={() => undefined} debounceMs={0} />,
    )
    fireEvent.change(screen.getByLabelText('Search this book'), { target: { value: 'dragon' } })
    await waitFor(() => expect(screen.getAllByRole('button', { name: /dragon/i })).toHaveLength(2))
    const marks = document.querySelectorAll('mark')
    expect(marks).toHaveLength(2)
    expect(marks[0].textContent).toBe('dragon')
    fireEvent.click(screen.getAllByRole('button', { name: /dragon/i })[1])
    expect(onJump).toHaveBeenCalledWith(expect.objectContaining({ chapterIndex: 1, charOffset: 26 }), 6)
  })

  it('says when nothing matches and asks for at least 2 letters', async () => {
    render(<SearchSheet book={book} chapterTitle={() => undefined} unitLabel="chapter" onJump={vi.fn()} onClose={() => undefined} debounceMs={0} />)
    expect(screen.getByText(/at least 2 letters/)).toBeTruthy()
    fireEvent.change(screen.getByLabelText('Search this book'), { target: { value: 'zzzz' } })
    await waitFor(() => expect(screen.getByText('No matches.')).toBeTruthy())
  })

  it('does not claim "No matches" while the search has not started yet', () => {
    render(<SearchSheet book={book} chapterTitle={() => undefined} unitLabel="chapter" onJump={vi.fn()} onClose={() => undefined} debounceMs={60_000} />)
    fireEvent.change(screen.getByLabelText('Search this book'), { target: { value: 'dragon' } })
    expect(screen.queryByText('No matches.')).toBeNull()
    expect(screen.getByRole('status').textContent).toMatch(/Searching/)
  })
})

describe('TypographySheet', () => {
  it('changes size, spacing, font, margins and theme', () => {
    const onChange = vi.fn()
    render(<TypographySheet reader={DEFAULT_SETTINGS.reader} onChange={onChange} onClose={() => undefined} />)
    fireEvent.click(screen.getByLabelText('Larger text'))
    expect(onChange).toHaveBeenLastCalledWith({ fontSize: DEFAULT_SETTINGS.reader.fontSize + 1 })
    fireEvent.change(screen.getByLabelText('Line spacing'), { target: { value: '2.2' } })
    expect(onChange).toHaveBeenLastCalledWith({ lineHeight: 2.2 })
    fireEvent.click(screen.getByRole('radio', { name: 'Mono' }))
    expect(onChange).toHaveBeenLastCalledWith({ fontFamily: 'mono' })
    fireEvent.click(screen.getByRole('radio', { name: 'Wide' }))
    expect(onChange).toHaveBeenLastCalledWith({ margin: 'wide' })
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    expect(onChange).toHaveBeenLastCalledWith({ theme: 'dark' })
  })

  it('stops at the allowed font-size range (12–32)', () => {
    const onChange = vi.fn()
    const { rerender } = render(
      <TypographySheet reader={{ ...DEFAULT_SETTINGS.reader, fontSize: 12 }} onChange={onChange} onClose={() => undefined} />,
    )
    expect((screen.getByLabelText('Smaller text') as HTMLButtonElement).disabled).toBe(true)
    rerender(<TypographySheet reader={{ ...DEFAULT_SETTINGS.reader, fontSize: 32 }} onChange={onChange} onClose={() => undefined} />)
    expect((screen.getByLabelText('Larger text') as HTMLButtonElement).disabled).toBe(true)
  })

  it('shows only the theme for PDFs', () => {
    render(<TypographySheet reader={DEFAULT_SETTINGS.reader} themeOnly onChange={vi.fn()} onClose={() => undefined} />)
    expect(screen.queryByLabelText('Text size')).toBeNull()
    expect(screen.getByRole('radio', { name: 'Sepia' })).toBeTruthy()
  })
})
