// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { makeBulkLibrary } from '@/dev/demoData'
import { arrangeLibrary, groupByAuthor, leadingAuthors, type LibraryItem } from './shelves'
import { PROGRESSIVE_PAGE_SIZE, useProgressiveCount } from './useProgressiveCount'

afterEach(cleanup)

describe('useProgressiveCount', () => {
  it('starts with one page and never shows more than the total', () => {
    const { result } = renderHook(() => useProgressiveCount(500, 'a'))
    expect(result.current.count).toBe(PROGRESSIVE_PAGE_SIZE)
    expect(result.current.hasMore).toBe(true)
    const small = renderHook(() => useProgressiveCount(5, 'a'))
    expect(small.result.current.count).toBe(5)
    expect(small.result.current.hasMore).toBe(false)
  })

  it('showMore adds a page at a time until everything is shown', () => {
    const { result } = renderHook(() => useProgressiveCount(250, 'a', 100))
    act(() => result.current.showMore())
    expect(result.current.count).toBe(200)
    act(() => result.current.showMore())
    expect(result.current.count).toBe(250)
    expect(result.current.hasMore).toBe(false)
  })

  it('goes back to the first page when the search/sort/view changes, but not when only the list changes', () => {
    const { result, rerender } = renderHook(({ total, key }) => useProgressiveCount(total, key, 100), {
      initialProps: { total: 500, key: 'one' },
    })
    act(() => result.current.showMore())
    expect(result.current.count).toBe(200)
    rerender({ total: 501, key: 'one' }) // e.g. a progress update
    expect(result.current.count).toBe(200)
    rerender({ total: 500, key: 'two' }) // e.g. a new search
    expect(result.current.count).toBe(100)
  })
})

function item(id: string, author: string | undefined, series?: string): LibraryItem {
  return {
    book: { id, title: id, author, series, seriesIndex: series ? 1 : undefined, format: 'epub', fileName: `${id}.epub`, fileSize: 1, tags: [], addedAt: 1, updatedAt: 1 },
    hasFile: true,
  }
}

describe('leadingAuthors', () => {
  const items = [item('a1', 'Ann', 'S'), item('a2', 'Ann', 'S'), item('a3', 'Ann'), item('b1', 'Bob'), item('c1', 'Cy'), item('c2', 'Cy')]

  it('takes whole authors until it has at least the requested number of books', () => {
    expect(leadingAuthors(items, 1).map((i) => i.book.id).sort()).toEqual(['a1', 'a2', 'a3'])
    expect(leadingAuthors(items, 4).map((i) => i.book.id).sort()).toEqual(['a1', 'a2', 'a3', 'b1'])
  })

  it('returns everything when asked for more than there is, and nothing for an empty library', () => {
    expect(leadingAuthors(items, 100)).toHaveLength(items.length)
    expect(leadingAuthors([], 10)).toEqual([])
  })
})

describe('a big library', () => {
  const now = 1_800_000_000_000
  const snapshot = makeBulkLibrary(5000, now)
  const items: LibraryItem[] = snapshot.books.map((book) => ({
    book,
    state: snapshot.readingState.find((s) => s.bookId === book.id),
    hasFile: true,
  }))

  it('builds distinct books spread over many authors and some series', () => {
    expect(new Set(snapshot.books.map((b) => b.id)).size).toBe(5000)
    expect(groupByAuthor(items).length).toBeGreaterThan(20)
    expect(snapshot.books.some((b) => b.series)).toBe(true)
  })

  // Generous limits: this only catches an accidental O(n²) slowdown, not normal machine differences.
  it('searches, sorts and groups 5,000 books quickly', () => {
    const start = performance.now()
    for (const sort of ['recent', 'title', 'author', 'progress'] as const) arrangeLibrary(items, { query: '', tag: null, sort })
    const found = arrangeLibrary(items, { query: 'saga 3', tag: null, sort: 'title' })
    groupByAuthor(items)
    expect(found.length).toBeGreaterThan(0)
    expect(performance.now() - start).toBeLessThan(3000)
  })
})
