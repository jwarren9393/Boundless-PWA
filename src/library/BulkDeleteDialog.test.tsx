// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import { saveSyncConfig, upsertBook } from '@/db/repo'
import { freshDb, makeBook } from '@/test/helpers'
import BulkDeleteDialog from './BulkDeleteDialog'
import type { LibraryItem } from './shelves'

afterEach(cleanup)

let db: BoundlessDatabase
beforeEach(async () => {
  db = await freshDb()
})

async function addBooks(count: number): Promise<LibraryItem[]> {
  const out: LibraryItem[] = []
  for (let i = 0; i < count; i++) {
    const book = makeBook(`b${i}`, { title: `Title ${i}`, author: i === 0 ? 'Ann Author' : undefined })
    await upsertBook(db, book)
    await db.bookFiles.put({ bookId: book.id, blob: new Blob(['x']) })
    out.push({ book, hasFile: true })
  }
  return out
}

function open(items: LibraryItem[], libraryCount = items.length + 5) {
  const onClose = vi.fn()
  const onDeleted = vi.fn()
  render(<BulkDeleteDialog items={items} libraryCount={libraryCount} database={db} onClose={onClose} onDeleted={onDeleted} />)
  return { onClose, onDeleted }
}

describe('BulkDeleteDialog', () => {
  it('lists what will be deleted, then deletes it and reports the count', async () => {
    const items = await addBooks(3)
    const { onDeleted } = open(items)

    expect(screen.getByRole('dialog', { name: 'Delete 3 books?' })).toBeTruthy()
    expect(screen.getByText('Title 0')).toBeTruthy()
    expect(screen.getByText(/Ann Author/)).toBeTruthy()
    expect(screen.queryByRole('checkbox')).toBeNull() // small deletes need no extra tick

    fireEvent.click(screen.getByRole('button', { name: 'Delete 3 books' }))
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(3))
    expect(await db.books.count()).toBe(0)
    expect(await db.bookFiles.count()).toBe(0)
    expect(await db.tombstones.count()).toBe(3)
  })

  it('uses the singular for one book', async () => {
    const items = await addBooks(1)
    open(items)
    expect(screen.getByRole('dialog', { name: 'Delete 1 book?' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Delete 1 book' })).toBeTruthy()
  })

  it('shows only the first few titles and says how many more', async () => {
    const items = await addBooks(9)
    open(items)
    expect(screen.getByText('…and 3 more')).toBeTruthy()
    expect(screen.queryByText('Title 8')).toBeNull()
  })

  it('from 10 books on, the delete button stays off until "I understand" is ticked', async () => {
    const items = await addBooks(10)
    const { onDeleted } = open(items)
    const button = screen.getByRole('button', { name: 'Delete 10 books' }) as HTMLButtonElement
    expect(button.disabled).toBe(true)
    fireEvent.click(button)
    expect(onDeleted).not.toHaveBeenCalled()
    expect(await db.books.count()).toBe(10)

    fireEvent.click(screen.getByRole('checkbox', { name: /I understand/ }))
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    await waitFor(() => expect(onDeleted).toHaveBeenCalledWith(10))
    expect(await db.books.count()).toBe(0)
  })

  it('says "your whole library" when everything is selected', async () => {
    const items = await addBooks(2)
    open(items, 2)
    expect(screen.getByText('your whole library')).toBeTruthy()
  })

  it('warns that sync will remove the books from other devices — only when sync is on', async () => {
    const items = await addBooks(2)
    await saveSyncConfig(db, { enabled: true, workerUrl: 'https://boundless-sync.example.workers.dev', token: 'secret' })
    open(items)
    expect(await screen.findByText(/Cloud sync is on, so these books will also be removed from your other devices/)).toBeTruthy()
  })

  it('does not mention sync when it is off', async () => {
    const items = await addBooks(2)
    open(items)
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20))
    })
    expect(screen.queryByText(/Cloud sync is on/)).toBeNull()
  })

  it('Cancel closes without deleting anything', async () => {
    const items = await addBooks(2)
    const { onClose, onDeleted } = open(items)
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(onClose).toHaveBeenCalled()
    expect(onDeleted).not.toHaveBeenCalled()
    expect(await db.books.count()).toBe(2)
  })
})
