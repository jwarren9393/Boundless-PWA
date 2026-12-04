// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeBook } from '@/test/helpers'
import { BookGrid, BookList, Bookshelf, type SelectionControls } from './BookViews'
import type { LibraryItem } from './shelves'

afterEach(cleanup)

function item(id: string, extra: Parameters<typeof makeBook>[1] = {}): LibraryItem {
  return { book: makeBook(id, { title: id, ...extra }), hasFile: true }
}

const items = [
  item('Way of Kings', { author: 'Brandon Sanderson', series: 'Stormlight', seriesIndex: 1 }),
  item('Words of Radiance', { author: 'Brandon Sanderson', series: 'Stormlight', seriesIndex: 2 }),
  item('Mistborn', { author: 'Brandon Sanderson', series: 'Mistborn', seriesIndex: 1 }),
  item('The Hobbit', { author: 'J.R.R. Tolkien' }),
]

const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)

function controls(selected: string[] = []) {
  return {
    selected: new Set(selected) as ReadonlySet<string>,
    onToggle: vi.fn<(item: LibraryItem) => void>(),
    onToggleGroup: vi.fn<(items: LibraryItem[]) => void>(),
  }
}

type ViewFactory = (sel?: SelectionControls) => React.ReactElement

describe.each<[string, ViewFactory]>([
  ['grid', (sel) => <BookGrid items={items} onMenu={vi.fn()} selection={sel} />],
  ['compact grid', (sel) => <BookGrid items={items} compact onMenu={vi.fn()} selection={sel} />],
  ['list', (sel) => <BookList items={items} onMenu={vi.fn()} selection={sel} />],
  ['shelves', (sel) => <Bookshelf items={items} onMenu={vi.fn()} selection={sel} />],
])('select mode in the %s view', (_name, view) => {
  it('toggles a book instead of opening it, shows which are ticked, and hides the ⋯ menu', () => {
    const sel = controls(['The Hobbit'])
    wrap(view(sel))

    const boxes = screen.getAllByRole('checkbox').filter((el) => el.tagName === 'A')
    expect(boxes).toHaveLength(items.length)
    expect(screen.queryByLabelText(/^Actions for/)).toBeNull()
    expect(screen.queryAllByRole('link')).toHaveLength(0) // nothing navigates in select mode

    const hobbit = boxes.find((b) => b.textContent?.includes('The Hobbit'))!
    expect(hobbit.getAttribute('aria-checked')).toBe('true')
    const kings = boxes.find((b) => b.textContent?.includes('Way of Kings'))!
    expect(kings.getAttribute('aria-checked')).toBe('false')

    fireEvent.click(kings)
    expect(sel.onToggle).toHaveBeenCalledTimes(1)
    expect(sel.onToggle.mock.calls[0][0].book.id).toBe('Way of Kings')
    expect(screen.getAllByTestId('select-mark').filter((m) => m.getAttribute('data-checked') === 'true')).toHaveLength(1)
  })

  it('does not change anything when there is no selection (normal links and ⋯ menus)', () => {
    wrap(view())
    expect(screen.getAllByRole('link').length).toBeGreaterThan(0)
    expect(screen.queryAllByTestId('select-mark')).toHaveLength(0)
    expect(screen.getAllByLabelText(/^Actions for/).length).toBe(items.length)
  })
})

describe('select mode in the shelves view', () => {
  it('has a select-all button per author and per series', () => {
    const sel = controls()
    wrap(<Bookshelf items={items} onMenu={vi.fn()} selection={sel} />)

    fireEvent.click(screen.getByRole('button', { name: 'Select all: everything by Brandon Sanderson' }))
    expect(sel.onToggleGroup.mock.calls[0][0].map((i: LibraryItem) => i.book.id).sort()).toEqual(['Mistborn', 'Way of Kings', 'Words of Radiance'])

    fireEvent.click(screen.getByRole('button', { name: 'Select all: Stormlight by Brandon Sanderson' }))
    expect(sel.onToggleGroup.mock.calls[1][0].map((i: LibraryItem) => i.book.id)).toEqual(['Way of Kings', 'Words of Radiance'])
  })

  it('offers "Unselect all" once a whole series is ticked', () => {
    wrap(<Bookshelf items={items} onMenu={vi.fn()} selection={controls(['Way of Kings', 'Words of Radiance'])} />)
    expect(screen.getByRole('button', { name: 'Unselect all: Stormlight by Brandon Sanderson' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Select all: Mistborn by Brandon Sanderson' })).toBeTruthy()
    // The author is only partly ticked, so it still offers "Select all".
    expect(screen.getByRole('button', { name: 'Select all: everything by Brandon Sanderson' })).toBeTruthy()
  })

  it('shows no select buttons outside select mode', () => {
    wrap(<Bookshelf items={items} onMenu={vi.fn()} />)
    expect(screen.queryByRole('button', { name: /^Select all/ })).toBeNull()
  })
})
