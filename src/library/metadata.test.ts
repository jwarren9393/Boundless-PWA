import { describe, expect, it } from 'vitest'
import {
  baseNameWithoutExtension,
  formatSeriesOrder,
  isStandaloneFolder,
  parseFileName,
  parsePathMetadata,
  resolveImportMetadata,
  supportedFormat,
} from './metadata'

describe('supportedFormat', () => {
  it('accepts only EPUB, TXT and PDF', () => {
    expect(supportedFormat('a.epub')).toBe('epub')
    expect(supportedFormat('A.TXT')).toBe('txt')
    expect(supportedFormat('a.text')).toBe('txt')
    expect(supportedFormat('a.pdf')).toBe('pdf')
    expect(supportedFormat('a.cbz')).toBeUndefined()
    expect(supportedFormat('a.mobi')).toBeUndefined()
  })
})

describe('baseNameWithoutExtension', () => {
  it('strips folders and the extension', () => {
    expect(baseNameWithoutExtension('a/b/Dune.txt')).toBe('Dune')
    expect(baseNameWithoutExtension('C:\\x\\Dune.v2.epub')).toBe('Dune.v2')
    expect(baseNameWithoutExtension('.hidden')).toBe('')
  })
})

describe('parseFileName', () => {
  it('splits "Title - Author"', () => {
    expect(parseFileName('The Hobbit - J.R.R. Tolkien.epub')).toMatchObject({ title: 'The Hobbit', author: 'J.R.R. Tolkien' })
  })
  it('reads a series number and an author: "01 - Title - Author"', () => {
    expect(parseFileName('01 - The Final Empire - Brandon Sanderson.epub')).toEqual({
      fullTitle: 'The Final Empire - Brandon Sanderson',
      title: 'The Final Empire',
      author: 'Brandon Sanderson',
      seriesIndex: 1,
    })
  })
  it('accepts a number with no author: "01 - Title"', () => {
    expect(parseFileName('02 - The Well of Ascension.epub')).toMatchObject({ title: 'The Well of Ascension', seriesIndex: 2 })
    expect(parseFileName('02 - The Well of Ascension.epub').author).toBeUndefined()
  })
  it('understands decimal numbers and other separators', () => {
    expect(parseFileName('2.5 - Interlude.epub').seriesIndex).toBe(2.5)
    expect(parseFileName('03. Title.epub')).toMatchObject({ title: 'Title', seriesIndex: 3 })
    expect(parseFileName('7) Title.epub')).toMatchObject({ title: 'Title', seriesIndex: 7 })
  })
  it('does not mistake a year or a numeric title for a series number', () => {
    expect(parseFileName('1984.epub')).toMatchObject({ title: '1984' })
    expect(parseFileName('1984.epub').seriesIndex).toBeUndefined()
    expect(parseFileName('2001 A Space Odyssey.epub').seriesIndex).toBeUndefined()
  })
  it('turns underscores into spaces and survives empty names', () => {
    expect(parseFileName('the_name_of_the_wind.txt').title).toBe('the name of the wind')
    expect(parseFileName('.epub').title).toBe('Untitled')
  })
})

describe('parsePathMetadata', () => {
  it('reads Author/Series/Title', () => {
    expect(parsePathMetadata('Brandon Sanderson/Mistborn/01 - The Final Empire.epub')).toEqual({
      author: 'Brandon Sanderson',
      series: 'Mistborn',
    })
  })
  it('reads Author/Title (no series)', () => {
    expect(parsePathMetadata('Brandon Sanderson/Elantris.epub')).toEqual({ author: 'Brandon Sanderson' })
  })
  it('ignores a file with no folder, and works with Windows separators', () => {
    expect(parsePathMetadata('Elantris.epub')).toEqual({})
    expect(parsePathMetadata(undefined)).toEqual({})
    expect(parsePathMetadata('A\\S\\b.epub')).toEqual({ author: 'A', series: 'S' })
  })
  it('treats Standalone folders as "no series"', () => {
    expect(isStandaloneFolder(' Standalone ')).toBe(true)
    expect(parsePathMetadata('Brandon Sanderson/Standalone/Elantris.epub')).toEqual({ author: 'Brandon Sanderson' })
  })
})

describe('resolveImportMetadata', () => {
  it('prefers what the EPUB says about itself', () => {
    const m = resolveImportMetadata({
      fileName: '01 - junk - nobody.epub',
      relativePath: 'Folder Author/Folder Series/01 - junk - nobody.epub',
      embedded: { title: 'Real Title', author: 'Real Author', series: 'Real Series', seriesIndex: 4 },
    })
    expect(m).toEqual({ title: 'Real Title', author: 'Real Author', series: 'Real Series', seriesIndex: 4 })
  })
  it('fills gaps from the folder path, then the file name', () => {
    const m = resolveImportMetadata({
      fileName: '03 - Words of Radiance.epub',
      relativePath: 'Brandon Sanderson/The Stormlight Archive/03 - Words of Radiance.epub',
      embedded: { title: 'Words of Radiance' },
    })
    expect(m).toEqual({ title: 'Words of Radiance', author: 'Brandon Sanderson', series: 'The Stormlight Archive', seriesIndex: 3 })
  })
  it('uses only the file name for a loose file', () => {
    expect(resolveImportMetadata({ fileName: '01 - The Eye of the World - Robert Jordan.epub' })).toEqual({
      title: 'The Eye of the World',
      author: 'Robert Jordan',
      seriesIndex: 1,
    })
  })
  it('keeps "Title - Subtitle" whole when the part after the dash is not the known author', () => {
    const m = resolveImportMetadata({
      fileName: 'Dune - Messiah.epub',
      relativePath: 'Frank Herbert/Dune - Messiah.epub',
    })
    expect(m).toMatchObject({ title: 'Dune - Messiah', author: 'Frank Herbert' })
  })
  it('still strips a trailing author that matches the folder author', () => {
    const m = resolveImportMetadata({ fileName: 'Elantris - Brandon Sanderson.epub', relativePath: 'Brandon Sanderson/Elantris - Brandon Sanderson.epub' })
    expect(m).toMatchObject({ title: 'Elantris', author: 'Brandon Sanderson' })
  })
  it('never returns an empty title', () => {
    expect(resolveImportMetadata({ fileName: '.txt' }).title).toBe('Untitled')
  })
})

describe('formatSeriesOrder', () => {
  it('formats whole and fractional numbers', () => {
    expect(formatSeriesOrder(3)).toBe('#3')
    expect(formatSeriesOrder(2.5)).toBe('#2.5')
    expect(formatSeriesOrder(undefined)).toBeUndefined()
    expect(formatSeriesOrder(Number.NaN)).toBeUndefined()
  })
})
