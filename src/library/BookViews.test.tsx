// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { makeBook, makeState } from '@/test/helpers'
import { BookGrid, BookList, Bookshelf, CurrentlyReadingShelf } from './BookViews'
import type { LibraryItem } from './shelves'

afterEach(cleanup)

function item(id: string, book: Parameters<typeof makeBook>[1] = {}, progress = 0, hasFile = true): LibraryItem {
  return { book: makeBook(id, { title: id, ...book }), state: progress ? makeState(id, { progress }) : undefined, hasFile }
}

const items = [
  item('The Way of Kings', { author: 'Brandon Sanderson', series: 'Stormlight', seriesIndex: 1, tags: ['Epic'] }, 0.5),
  item('Words of Radiance', { author: 'Brandon Sanderson', series: 'Stormlight', seriesIndex: 2 }),
  item('The Hobbit', { author: 'J.R.R. Tolkien' }, 0, false),
]

const wrap = (ui: React.ReactElement) => render(<MemoryRouter>{ui}</MemoryRouter>)

describe('BookGrid', () => {
  it('shows every book, its #N badge, tags and the missing-file warning', () => {
    wrap(<BookGrid items={items} onMenu={vi.fn()} />)
    expect(screen.getByTestId('view-grid')).toBeTruthy()
    expect(screen.getAllByRole('link')).toHaveLength(3)
    expect(screen.getAllByTestId('series-badge').map((b) => b.textContent)).toEqual(['#1', '#2'])
    expect(screen.getByText('Epic')).toBeTruthy()
    expect(screen.getByText(/File missing/)).toBeTruthy()
    expect(screen.getAllByRole('link')[0].getAttribute('href')).toBe(`/read/${encodeURIComponent('The Way of Kings')}`)
  })
  it('compact mode drops the secondary details', () => {
    wrap(<BookGrid items={items} compact onMenu={vi.fn()} />)
    expect(screen.getByTestId('view-compact')).toBeTruthy()
    expect(screen.queryByText('Epic')).toBeNull()
  })
  it('opens the actions menu for the right book', () => {
    const onMenu = vi.fn()
    wrap(<BookGrid items={items} onMenu={onMenu} />)
    fireEvent.click(screen.getByLabelText('Actions for The Hobbit'))
    expect(onMenu).toHaveBeenCalledWith(items[2])
  })
})

describe('BookList', () => {
  it('shows author, series with number, and progress', () => {
    wrap(<BookList items={items} onMenu={vi.fn()} />)
    const list = screen.getByTestId('view-list')
    expect(within(list).getByText('Brandon Sanderson · Stormlight #1')).toBeTruthy()
    expect(within(list).getByText('50%')).toBeTruthy()
  })
})

describe('Bookshelf (Author → Series)', () => {
  it('groups books under their author and series, in reading order', () => {
    wrap(<Bookshelf items={[items[1], items[0], items[2]]} onMenu={vi.fn()} />)
    const authors = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)
    expect(authors[0]).toContain('Brandon Sanderson')
    expect(authors[1]).toContain('J.R.R. Tolkien')
    const stormlight = screen.getByRole('region', { name: 'Brandon Sanderson' })
    expect(within(stormlight).getByText('Stormlight')).toBeTruthy()
    const titles = within(stormlight).getAllByRole('link').map((a) => a.textContent)
    expect(titles[0]).toContain('The Way of Kings')
    expect(titles[1]).toContain('Words of Radiance')
    expect(within(screen.getByRole('region', { name: 'J.R.R. Tolkien' })).getByText('Standalone')).toBeTruthy()
  })
})

describe('CurrentlyReadingShelf', () => {
  it('renders nothing when nothing is in progress', () => {
    wrap(<CurrentlyReadingShelf items={[]} onMarkUnread={vi.fn()} />)
    expect(screen.queryByTestId('currently-reading')).toBeNull()
  })
  it('lists books with progress and can mark one as unread', () => {
    const onMarkUnread = vi.fn()
    wrap(<CurrentlyReadingShelf items={[items[0]]} onMarkUnread={onMarkUnread} />)
    expect(screen.getByTestId('currently-reading').textContent).toContain('The Way of Kings')
    fireEvent.click(screen.getByLabelText('Mark The Way of Kings as unread'))
    expect(onMarkUnread).toHaveBeenCalledWith(items[0])
  })
})
