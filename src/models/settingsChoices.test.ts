import { describe, expect, it } from 'vitest'
import {
  DEFAULT_SETTINGS,
  LIBRARY_SORT_MODES,
  normalizeSettings,
  READER_FONTS,
  READER_THEMES,
  THEME_MODES,
} from './settings'

describe('themes, fonts and sorts in settings', () => {
  it('keeps every new app theme, reader theme, font and sort mode when settings are loaded', () => {
    for (const themeMode of THEME_MODES) expect(normalizeSettings({ themeMode }).themeMode).toBe(themeMode)
    for (const theme of READER_THEMES) expect(normalizeSettings({ reader: { theme } }).reader.theme).toBe(theme)
    for (const fontFamily of READER_FONTS) expect(normalizeSettings({ reader: { fontFamily } }).reader.fontFamily).toBe(fontFamily)
    for (const librarySortMode of LIBRARY_SORT_MODES) expect(normalizeSettings({ librarySortMode }).librarySortMode).toBe(librarySortMode)
  })

  it('falls back to the defaults for a name this version does not know (for example from a newer backup)', () => {
    const s = normalizeSettings({ themeMode: 'neon', librarySortMode: 'by-colour', reader: { theme: 'neon', fontFamily: 'comic' } })
    expect(s.themeMode).toBe(DEFAULT_SETTINGS.themeMode)
    expect(s.librarySortMode).toBe(DEFAULT_SETTINGS.librarySortMode)
    expect(s.reader.theme).toBe(DEFAULT_SETTINGS.reader.theme)
    expect(s.reader.fontFamily).toBe(DEFAULT_SETTINGS.reader.fontFamily)
  })

  it('the old choices (system / light / dark, sepia, serif, recent…) are still valid', () => {
    expect(THEME_MODES).toEqual(expect.arrayContaining(['system', 'light', 'dark']))
    expect(READER_THEMES).toEqual(expect.arrayContaining(['light', 'sepia', 'dark']))
    expect(READER_FONTS).toEqual(expect.arrayContaining(['serif', 'palatino', 'sans', 'mono']))
    expect(LIBRARY_SORT_MODES).toEqual(expect.arrayContaining(['recent', 'title', 'author', 'progress']))
  })

  it('has no duplicates in any list', () => {
    for (const list of [THEME_MODES, READER_THEMES, READER_FONTS, LIBRARY_SORT_MODES]) expect(new Set(list).size).toBe(list.length)
  })
})
