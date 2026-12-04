// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/boundlessDb'
import { upsertBook } from '@/db/repo'
import { makeBook } from '@/test/helpers'
import LibraryScreen from './LibraryScreen'

afterEach(cleanup)

beforeEach(async () => {
  await Promise.all([db.books.clear(), db.readingState.clear(), db.bookFiles.clear(), db.covers.clear(), db.tombstones.clear()])
  const books = [
    makeBook('kings', { title: 'The Way of Kings', author: 'Brandon Sanderson', series: 'Stormlight', seriesIndex: 1 }),
    makeBook('radiance', { title: 'Words of Radiance', author: 'Brandon Sanderson', series: 'Stormlight', seriesIndex: 2 }),
    makeBook('mistborn', { title: 'Mistborn', author: 'Brandon Sanderson', series: 'Mistborn', seriesIndex: 1 }),
    makeBook('hobbit', { title: 'The Hobbit', author: 'J.R.R. Tolkien' }),
  ]
  for (const book of books) {
    await upsertBook(db, book)
    await db.bookFiles.put({ bookId: book.id, blob: new Blob(['x']) })
  }
})

const renderLibrary = () =>
  render(
    <MemoryRouter>
      <LibraryScreen />
    </MemoryRouter>,
  )

const box = (title: RegExp) => screen.getByRole('checkbox', { name: title })

describe('Library select mode', () => {
  it('ticks books, deletes them after confirming, and leaves the rest alone', async () => {
    renderLibrary()
    fireEvent.click(await screen.findByRole('button', { name: 'Select' }))

    expect(screen.getByTestId('select-count').textContent).toContain('0 selected')
    expect((screen.getByRole('button', { name: 'Delete…' }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(box(/Mistborn/))
    fireEvent.click(box(/The Hobbit/))
    expect(screen.getByTestId('select-count').textContent).toContain('2 selected')

    fireEvent.click(screen.getByRole('button', { name: 'Delete…' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete 2 books?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete 2 books' }))

    await waitFor(() => expect(screen.getByText('Deleted 2 books.')).toBeTruthy())
    expect((await db.books.toArray()).map((b) => b.id).sort()).toEqual(['kings', 'radiance'])
    expect(await db.bookFiles.count()).toBe(2)
    expect(await db.tombstones.count()).toBe(2)
    // Select mode ended and the list shows only what is left.
    expect(screen.queryByRole('toolbar', { name: 'Select books' })).toBeNull()
    await waitFor(() => expect(screen.queryByText('Mistborn')).toBeNull())
  })

  it('"Remove files…" frees the files but keeps the books, and they show as "File missing"', async () => {
    renderLibrary()
    fireEvent.click(await screen.findByRole('button', { name: 'Select' }))
    fireEvent.click(box(/Mistborn/))
    fireEvent.click(box(/The Hobbit/))

    fireEvent.click(screen.getByRole('button', { name: 'Remove files…' }))
    const dialog = screen.getByRole('dialog', { name: 'Remove 2 files?' })
    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove 2 files' }))

    await waitFor(() => expect(screen.getByText(/Removed 2 files from this device/)).toBeTruthy())
    expect(screen.getByText(/The books are still in your library/)).toBeTruthy()
    expect(await db.books.count()).toBe(4)
    expect((await db.bookFiles.toCollection().primaryKeys()).sort()).toEqual(['kings', 'radiance'])
    expect(await db.tombstones.count()).toBe(0)
    expect(screen.queryByRole('toolbar', { name: 'Select books' })).toBeNull()
    await waitFor(() => expect(screen.getAllByText('File missing — add it again')).toHaveLength(2))
  })

  it('"Select all" follows the search, so one author can be cleared at a time', async () => {
    renderLibrary()
    fireEvent.change(await screen.findByLabelText('Search the library'), { target: { value: 'sanderson' } })
    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select all 3' }))
    expect(screen.getByTestId('select-count').textContent).toContain('3 selected')

    fireEvent.click(screen.getByRole('button', { name: 'Delete…' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete 3 books' }))

    await waitFor(() => expect(screen.getByText('Deleted 3 books.')).toBeTruthy())
    expect((await db.books.toArray()).map((b) => b.id)).toEqual(['hobbit'])
  })

  it('tells you when ticked books are hidden by the search, and still counts them', async () => {
    renderLibrary()
    fireEvent.click(await screen.findByRole('button', { name: 'Select' }))
    fireEvent.click(box(/The Hobbit/))
    fireEvent.change(screen.getByLabelText('Search the library'), { target: { value: 'sanderson' } })
    expect(screen.getByTestId('select-count').textContent).toContain('1 selected (1 hidden by the search or filter)')
  })

  it('clearing the whole library shows the empty library afterwards', async () => {
    renderLibrary()
    fireEvent.click(await screen.findByRole('button', { name: 'Select' }))
    fireEvent.click(screen.getByRole('button', { name: 'Select all 4' }))
    fireEvent.click(screen.getByRole('button', { name: 'Delete…' }))
    const dialog = screen.getByRole('dialog', { name: 'Delete 4 books?' })
    expect(within(dialog).getByText('your whole library')).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete 4 books' }))

    await waitFor(() => expect(screen.getByText('Your library is empty')).toBeTruthy())
    expect(await db.books.count()).toBe(0)
    expect(screen.queryByRole('button', { name: 'Select' })).toBeNull() // nothing left to select
  })

  it('Done and Esc leave select mode without deleting', async () => {
    renderLibrary()
    fireEvent.click(await screen.findByRole('button', { name: 'Select' }))
    fireEvent.click(box(/The Hobbit/))
    fireEvent.click(screen.getByRole('button', { name: 'Done' }))
    expect(screen.queryByRole('toolbar', { name: 'Select books' })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: 'Select' }))
    expect(screen.getByTestId('select-count').textContent).toContain('0 selected') // the old ticks were dropped
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByRole('toolbar', { name: 'Select books' })).toBeNull()
    expect(await db.books.count()).toBe(4)
  })
})
