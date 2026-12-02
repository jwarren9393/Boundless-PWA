import { describe, expect, it } from 'vitest'
import { makeBook, makeState } from '@/test/helpers'
import {
  arrangeLibrary,
  collectTags,
  currentlyReading,
  filterByQuery,
  filterByTag,
  groupByAuthor,
  groupBySeries,
  isCurrentlyReading,
  sortItems,
  STANDALONE,
  UNKNOWN_AUTHOR,
  type LibraryItem,
} from './shelves'

function item(id: string, book: Parameters<typeof makeBook>[1] = {}, state: Parameters<typeof makeState>[1] | null = null): LibraryItem {
  return { book: makeBook(id, { title: id, ...book }), state: state ? makeState(id, state) : undefined, hasFile: true }
}
const ids = (items: readonly LibraryItem[]) => items.map((i) => i.book.id)

describe('filterByQuery', () => {
  const items = [
    item('Mistborn', { author: 'Brandon Sanderson', series: 'Mistborn' }),
    item('The Hobbit', { author: 'J.R.R. Tolkien' }),
    item('Elantris', { author: 'Brandon Sanderson' }),
  ]
  it('matches title, author or series, ignoring case', () => {
    expect(ids(filterByQuery(items, 'hobbit'))).toEqual(['The Hobbit'])
    expect(ids(filterByQuery(items, 'SANDERSON'))).toEqual(['Mistborn', 'Elantris'])
  })
  it('needs every typed word to match somewhere', () => {
    expect(ids(filterByQuery(items, 'brandon mistborn'))).toEqual(['Mistborn'])
    expect(ids(filterByQuery(items, 'brandon hobbit'))).toEqual([])
  })
  it('returns everything for a blank query', () => {
    expect(filterByQuery(items, '   ')).toHaveLength(3)
  })
})

describe('tags', () => {
  const items = [item('a', { tags: ['Fantasy', 'Epic'] }), item('b', { tags: ['fantasy'] }), item('c', { tags: [] })]
  it('collects distinct tags case-insensitively, A→Z', () => {
    expect(collectTags(items)).toEqual(['Epic', 'Fantasy'])
  })
  it('filters by tag case-insensitively', () => {
    expect(ids(filterByTag(items, 'FANTASY'))).toEqual(['a', 'b'])
    expect(filterByTag(items, null)).toHaveLength(3)
  })
})

describe('sortItems', () => {
  it('title: A→Z with natural numbers', () => {
    expect(ids(sortItems([item('Book 10'), item('Book 2'), item('apple')], 'title'))).toEqual(['apple', 'Book 2', 'Book 10'])
  })
  it('author: unknown authors last, ties by title', () => {
    const sorted = sortItems([item('z', {}), item('b', { author: 'Zed' }), item('a', { author: 'Abe' }), item('c', { author: 'Abe' })], 'author')
    expect(ids(sorted)).toEqual(['a', 'c', 'b', 'z'])
  })
  it('progress: most read first', () => {
    const sorted = sortItems([item('a', {}, { progress: 0.2 }), item('b', {}, { progress: 0.9 }), item('c')], 'progress')
    expect(ids(sorted)).toEqual(['b', 'a', 'c'])
  })
  it('recent: last opened first, then never-opened by newest added', () => {
    const sorted = sortItems(
      [
        item('old-open', {}, { lastOpenedAt: 100 }),
        item('new-open', {}, { lastOpenedAt: 500 }),
        item('added-early', { addedAt: 10 }),
        item('added-late', { addedAt: 90 }),
      ],
      'recent',
    )
    expect(ids(sorted)).toEqual(['new-open', 'old-open', 'added-late', 'added-early'])
  })
  it('does not change the original array', () => {
    const original = [item('b'), item('a')]
    sortItems(original, 'title')
    expect(ids(original)).toEqual(['b', 'a'])
  })
})

describe('arrangeLibrary', () => {
  it('searches, then filters by tag, then sorts', () => {
    const items = [
      item('Beta', { author: 'X', tags: ['keep'] }),
      item('Alpha', { author: 'X', tags: ['keep'] }),
      item('Gamma', { author: 'X', tags: [] }),
      item('Delta', { author: 'Y', tags: ['keep'] }),
    ]
    expect(ids(arrangeLibrary(items, { query: 'x', tag: 'keep', sort: 'title' }))).toEqual(['Alpha', 'Beta'])
  })
})

describe('currently reading', () => {
  it('means started but not finished', () => {
    expect(isCurrentlyReading(item('a', {}, { progress: 0 }))).toBe(false)
    expect(isCurrentlyReading(item('a', {}, { progress: 0.4 }))).toBe(true)
    expect(isCurrentlyReading(item('a', {}, { progress: 1 }))).toBe(false)
    expect(isCurrentlyReading(item('a'))).toBe(false)
  })
  it('lists most recently opened first', () => {
    const shelf = currentlyReading([
      item('a', {}, { progress: 0.1, lastOpenedAt: 1 }),
      item('b', {}, { progress: 0.1, lastOpenedAt: 9 }),
      item('done', {}, { progress: 1, lastOpenedAt: 99 }),
    ])
    expect(ids(shelf)).toEqual(['b', 'a'])
  })
})

describe('groupBySeries / groupByAuthor', () => {
  const items = [
    item('Words of Radiance', { author: 'Brandon Sanderson', series: 'Stormlight', seriesIndex: 2 }),
    item('The Way of Kings', { author: 'Brandon Sanderson', series: 'Stormlight', seriesIndex: 1 }),
    item('Edgedancer', { author: 'Brandon Sanderson', series: 'Stormlight' }),
    item('Elantris', { author: 'Brandon Sanderson' }),
    item('Mistborn', { author: 'brandon sanderson', series: 'Mistborn', seriesIndex: 1 }),
    item('The Hobbit', { author: 'J.R.R. Tolkien' }),
    item('Mystery Book'),
  ]
  it('orders a series by number, numbered before unnumbered', () => {
    const shelves = groupBySeries(items.filter((i) => i.book.series === 'Stormlight'))
    expect(ids(shelves[0].items)).toEqual(['The Way of Kings', 'Words of Radiance', 'Edgedancer'])
  })
  it('puts Standalone last', () => {
    const shelves = groupBySeries(items.filter((i) => i.book.author?.toLowerCase() === 'brandon sanderson'))
    expect(shelves.map((s) => s.label)).toEqual(['Mistborn', 'Stormlight', STANDALONE])
    expect(shelves[2].isStandalone).toBe(true)
  })
  it('groups authors A→Z (spelling variants by case merge), unknown author last', () => {
    const authors = groupByAuthor(items)
    expect(authors.map((a) => a.author)).toEqual(['Brandon Sanderson', 'J.R.R. Tolkien', UNKNOWN_AUTHOR])
    expect(authors[0].count).toBe(5)
    expect(authors[0].series.map((s) => s.label)).toEqual(['Mistborn', 'Stormlight', STANDALONE])
  })
})
