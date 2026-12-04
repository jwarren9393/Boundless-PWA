// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/boundlessDb'
import { loadSettings, upsertBook } from '@/db/repo'
import { LIBRARY_SORT_MODES } from '@/models/settings'
import { makeBook } from '@/test/helpers'
import LibraryScreen from './LibraryScreen'

afterEach(cleanup)

beforeEach(async () => {
  await Promise.all([db.books.clear(), db.readingState.clear(), db.bookFiles.clear(), db.covers.clear(), db.tombstones.clear(), db.kv.clear()])
  const books = [
    makeBook('hobbit', { title: 'The Hobbit', author: 'J.R.R. Tolkien', addedAt: 10, fileSize: 300 }),
    makeBook('dune', { title: 'Dune', author: 'Frank Herbert', addedAt: 30, fileSize: 9000 }),
    makeBook('emma', { title: 'Emma', author: 'Jane Austen', addedAt: 20, fileSize: 50 }),
  ]
  for (const book of books) await upsertBook(db, book)
})

const renderLibrary = () =>
  render(
    <MemoryRouter>
      <LibraryScreen />
    </MemoryRouter>,
  )

/** Titles in the order the grid shows them (the "Currently reading" shelf is empty here, so links are the grid). */
const shownOrder = () =>
  screen
    .getAllByRole('link')
    .map((a) => a.getAttribute('href') ?? '')
    .filter((href) => href.startsWith('/read/'))
    .map((href) => href.replace('/read/', ''))

async function pickSort(label: string) {
  const select = await screen.findByLabelText('Sort')
  const option = within(select).getByRole('option', { name: label }) as HTMLOptionElement
  fireEvent.change(select, { target: { value: option.value } })
}

describe('Library sort menu', () => {
  it('offers every sort mode, in sections', async () => {
    renderLibrary()
    const select = (await screen.findByLabelText('Sort')) as HTMLSelectElement
    expect([...select.options].map((o) => o.value).sort()).toEqual([...LIBRARY_SORT_MODES].sort())
    expect([...select.querySelectorAll('optgroup')].map((g) => g.label)).toEqual(['Activity', 'Reading progress', 'Names', 'Files', 'Surprise me'])
  })

  it('re-sorts the library and remembers the choice', async () => {
    renderLibrary()
    await waitFor(() => expect(shownOrder()).toHaveLength(3))

    await pickSort('Largest files first')
    await waitFor(() => expect(shownOrder()).toEqual(['dune', 'hobbit', 'emma']))
    await waitFor(async () => expect((await loadSettings(db)).librarySortMode).toBe('size'))

    await pickSort('Oldest added first')
    await waitFor(() => expect(shownOrder()).toEqual(['hobbit', 'emma', 'dune']))

    await pickSort('Title A → Z') // "The Hobbit" files under H
    await waitFor(() => expect(shownOrder()).toEqual(['dune', 'emma', 'hobbit']))

    await pickSort('Author by last name') // Austen, Herbert, Tolkien
    await waitFor(() => expect(shownOrder()).toEqual(['emma', 'dune', 'hobbit']))
  })

  it('Shuffle keeps every book and shows a "Shuffle again" button only while it is the chosen sort', async () => {
    renderLibrary()
    await waitFor(() => expect(shownOrder()).toHaveLength(3))
    expect(screen.queryByRole('button', { name: 'Shuffle again' })).toBeNull()

    await pickSort('Shuffle')
    const button = await screen.findByRole('button', { name: 'Shuffle again' })
    expect(shownOrder().sort()).toEqual(['dune', 'emma', 'hobbit'])
    fireEvent.click(button)
    expect(shownOrder().sort()).toEqual(['dune', 'emma', 'hobbit'])

    await pickSort('Recently added')
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Shuffle again' })).toBeNull())
    await waitFor(() => expect(shownOrder()).toEqual(['dune', 'emma', 'hobbit']))
  })
})
