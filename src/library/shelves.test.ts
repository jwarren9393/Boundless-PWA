import { describe, expect, it } from 'vitest'
import { LIBRARY_SORT_MODES } from '@/models/settings'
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
  surnameSortKey,
  titleSortKey,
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

describe('more sort modes', () => {
  it('title: ignores a leading The / A / An, and Z→A is the exact reverse', () => {
    const items = [item('The Hobbit'), item('A Wizard of Earthsea'), item('Dune'), item('An Ember in the Ashes'), item('Elantris')]
    expect(ids(sortItems(items, 'title'))).toEqual(['Dune', 'Elantris', 'An Ember in the Ashes', 'The Hobbit', 'A Wizard of Earthsea'])
    expect(ids(sortItems(items, 'title-desc'))).toEqual(['A Wizard of Earthsea', 'The Hobbit', 'An Ember in the Ashes', 'Elantris', 'Dune'])
  })
  it('titleSortKey only strips a whole leading article', () => {
    expect(titleSortKey('The Hobbit')).toBe('Hobbit')
    expect(titleSortKey('  a tale  ')).toBe('tale')
    expect(titleSortKey('Theory of Everything')).toBe('Theory of Everything')
    expect(titleSortKey('Anathem')).toBe('Anathem')
    expect(titleSortKey('The')).toBe('The')
  })

  it('added / added-oldest: by when the book came in, ties by title', () => {
    const items = [item('b', { addedAt: 50 }), item('a', { addedAt: 50 }), item('old', { addedAt: 10 }), item('new', { addedAt: 90 })]
    expect(ids(sortItems(items, 'added'))).toEqual(['new', 'a', 'b', 'old'])
    expect(ids(sortItems(items, 'added-oldest'))).toEqual(['old', 'a', 'b', 'new'])
  })

  it('stale: never-opened books first (oldest added first), then the ones opened longest ago', () => {
    const items = [
      item('opened-recently', {}, { lastOpenedAt: 900 }),
      item('opened-long-ago', {}, { lastOpenedAt: 100 }),
      item('never-late', { addedAt: 80 }),
      item('never-early', { addedAt: 20 }),
    ]
    expect(ids(sortItems(items, 'stale'))).toEqual(['never-early', 'never-late', 'opened-long-ago', 'opened-recently'])
  })

  it('unread: not started, then partway, then finished', () => {
    const items = [item('done', {}, { progress: 1 }), item('half', {}, { progress: 0.5 }), item('new-b'), item('new-a')]
    expect(ids(sortItems(items, 'unread'))).toEqual(['new-a', 'new-b', 'half', 'done'])
    expect(ids(sortItems(items, 'progress'))).toEqual(['done', 'half', 'new-a', 'new-b'])
  })

  it('surname: sorts by last name, "Last, First" as written, ignores Jr./III, first author only, no author last', () => {
    expect(surnameSortKey('Brandon Sanderson')).toBe('Sanderson Brandon')
    expect(surnameSortKey('J.R.R. Tolkien')).toBe('Tolkien J.R.R.')
    expect(surnameSortKey('Tolkien, J.R.R.')).toBe('Tolkien J.R.R.')
    expect(surnameSortKey('Martin Luther King Jr.')).toBe('King Martin Luther')
    expect(surnameSortKey('Neil Gaiman & Terry Pratchett')).toBe('Gaiman Neil')
    expect(surnameSortKey('Plato')).toBe('Plato')
    const items = [
      item('none'),
      item('sanderson', { author: 'Brandon Sanderson' }),
      item('abercrombie', { author: 'Joe Abercrombie' }),
      item('tolkien', { author: 'Tolkien, J.R.R.' }),
    ]
    expect(ids(sortItems(items, 'surname'))).toEqual(['abercrombie', 'sanderson', 'tolkien', 'none'])
    // "author" still sorts by the text as typed (first names), so the two differ.
    expect(ids(sortItems(items, 'author'))).toEqual(['sanderson', 'abercrombie', 'tolkien', 'none'])
  })

  it('series: by series name, books in series order, books without a series last', () => {
    const items = [
      item('loose-b'),
      item('mist2', { series: 'Mistborn', seriesIndex: 2 }),
      item('stormlight1', { series: 'Stormlight', seriesIndex: 1 }),
      item('mist1', { series: 'mistborn', seriesIndex: 1 }),
      item('loose-a'),
    ]
    expect(ids(sortItems(items, 'series'))).toEqual(['mist1', 'mist2', 'stormlight1', 'loose-a', 'loose-b'])
  })

  it('size / size-asc: by file size, ties by title', () => {
    const items = [item('b', { fileSize: 500 }), item('a', { fileSize: 500 }), item('big', { fileSize: 9000 }), item('tiny', { fileSize: 1 })]
    expect(ids(sortItems(items, 'size'))).toEqual(['big', 'a', 'b', 'tiny'])
    expect(ids(sortItems(items, 'size-asc'))).toEqual(['tiny', 'a', 'b', 'big'])
  })

  it('format: EPUB, PDF, TXT, then title', () => {
    const items = [item('t', { format: 'txt' }), item('p', { format: 'pdf' }), item('e2', { format: 'epub' }), item('e1', { format: 'epub' })]
    expect(ids(sortItems(items, 'format'))).toEqual(['e1', 'e2', 'p', 't'])
  })

  it('random: a seed always gives the same order, a different seed gives another, nothing is lost', () => {
    const items = Array.from({ length: 30 }, (_, i) => item(`book-${i}`))
    const a = ids(sortItems(items, 'random', { seed: 7 }))
    expect(ids(sortItems(items, 'random', { seed: 7 }))).toEqual(a)
    expect(ids(sortItems(items, 'random', { seed: 8 }))).not.toEqual(a)
    expect(a).not.toEqual(ids(items)) // really shuffled
    expect([...a].sort()).toEqual([...ids(items)].sort())
    // Putting in a different input order does not change the shuffle.
    expect(ids(sortItems([...items].reverse(), 'random', { seed: 7 }))).toEqual(a)
  })

  it('arrangeLibrary passes the seed on, and every sort mode keeps all the books', () => {
    const items = [item('a'), item('b'), item('c'), item('d')]
    const shuffled = (seed: number) => ids(arrangeLibrary(items, { query: '', tag: null, sort: 'random', seed }))
    expect(shuffled(3)).toEqual(ids(sortItems(items, 'random', { seed: 3 })))
    for (const mode of LIBRARY_SORT_MODES) expect(sortItems(items, mode, { seed: 1 })).toHaveLength(4)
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
