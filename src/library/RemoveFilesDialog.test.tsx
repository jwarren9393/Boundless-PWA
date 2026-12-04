// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import { upsertBook } from '@/db/repo'
import { freshDb, makeBook } from '@/test/helpers'
import RemoveFilesDialog from './RemoveFilesDialog'
import type { LibraryItem } from './shelves'

afterEach(cleanup)

let db: BoundlessDatabase
beforeEach(async () => {
  db = await freshDb()
})

async function addBooks(count: number, { withFile = true } = {}): Promise<LibraryItem[]> {
  const out: LibraryItem[] = []
  for (let i = 0; i < count; i++) {
    const book = makeBook(`b${i}`, { title: `Title ${i}`, author: i === 0 ? 'Ann Author' : undefined })
    await upsertBook(db, book)
    if (withFile) await db.bookFiles.put({ bookId: book.id, blob: new Blob(['xxxx']) })
    out.push({ book, hasFile: withFile })
  }
  return out
}

function open(items: LibraryItem[]) {
  const onClose = vi.fn()
  const onRemoved = vi.fn()
  render(<RemoveFilesDialog items={items} database={db} onClose={onClose} onRemoved={onRemoved} />)
  return { onClose, onRemoved }
}

describe('RemoveFilesDialog', () => {
  it('explains that the books stay, then removes only the files and reports the result', async () => {
    const items = await addBooks(3)
    const { onRemoved } = open(items)

    expect(screen.getByRole('dialog', { name: 'Remove 3 files?' })).toBeTruthy()
    expect(screen.getByText(/this device only/)).toBeTruthy()
    expect(screen.getByText(/File missing — add it again/)).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull() // reversible, so no extra tick

    fireEvent.click(screen.getByRole('button', { name: 'Remove 3 files' }))
    await waitFor(() => expect(onRemoved).toHaveBeenCalledWith(expect.objectContaining({ removed: 3 })))
    expect(await db.bookFiles.count()).toBe(0)
    expect(await db.books.count()).toBe(3)
    expect(await db.tombstones.count()).toBe(0)
  })

  it('uses the singular for one book', async () => {
    open(await addBooks(1))
    expect(screen.getByRole('dialog', { name: 'Remove 1 file?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Remove 1 file' })).toBeTruthy()
  })

  it('only counts books that actually have a file, and says how many are skipped', async () => {
    const withFiles = await addBooks(2)
    const missing: LibraryItem = { book: makeBook('gone', { title: 'No File Here' }), hasFile: false }
    open([...withFiles, missing])

    expect(screen.getByRole('dialog', { name: 'Remove 2 files?' })).toBeTruthy()
    expect(screen.getByText(/1 of the selected book has no file on this device already/)).toBeTruthy()
    expect(screen.queryByText('No File Here')).toBeNull()
  })

  it('when nothing has a file, says so and offers no remove button', async () => {
    const items = await addBooks(2, { withFile: false })
    const { onClose } = open(items)

    expect(screen.getByRole('dialog', { name: 'Nothing to remove' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: /^Remove/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(onClose).toHaveBeenCalled()
  })

  it('shows only the first few titles and says how many more', async () => {
    open(await addBooks(9))
    expect(screen.getByText('…and 3 more')).toBeTruthy()
    expect(screen.queryByText('Title 8')).toBeNull()
  })

  it('Cancel closes without removing anything', async () => {
    const { onClose, onRemoved } = open(await addBooks(2))
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
    expect(onRemoved).not.toHaveBeenCalled()
    expect(await db.bookFiles.count()).toBe(2)
  })
})
