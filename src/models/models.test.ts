import { describe, expect, it } from 'vitest'
import { clampProgress, normalizeTags } from './book'
import { DEFAULT_SETTINGS, normalizeSettings } from './settings'

describe('normalizeTags', () => {
  it('trims, collapses spaces, drops blanks, dedupes case-insensitively and sorts', () => {
    expect(normalizeTags(['  Sci   Fi ', 'fantasy', 'Fantasy', '', '   ', 'Classics'])).toEqual([
      'Classics',
      'fantasy',
      'Sci Fi',
    ])
  })
})

describe('clampProgress', () => {
  it('keeps values in 0..1 and survives NaN', () => {
    expect(clampProgress(-3)).toBe(0)
    expect(clampProgress(7)).toBe(1)
    expect(clampProgress(0.4)).toBe(0.4)
    expect(clampProgress(Number.NaN)).toBe(0)
  })
})

describe('normalizeSettings', () => {
  it('returns defaults for garbage input', () => {
    expect(normalizeSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(normalizeSettings('nope')).toEqual(DEFAULT_SETTINGS)
    expect(normalizeSettings({})).toEqual(DEFAULT_SETTINGS)
  })

  it('clamps out-of-range typography and rejects unknown enum values', () => {
    const s = normalizeSettings({
      themeMode: 'neon',
      libraryViewMode: 'list',
      reader: { fontSize: 500, lineHeight: 0.1, theme: 'dark' },
    })
    expect(s.themeMode).toBe(DEFAULT_SETTINGS.themeMode)
    expect(s.libraryViewMode).toBe('list')
    expect(s.reader.fontSize).toBe(32)
    expect(s.reader.lineHeight).toBe(1.2)
    expect(s.reader.theme).toBe('dark')
  })

  it('rounds line height to one decimal', () => {
    expect(normalizeSettings({ reader: { lineHeight: 1.6666 } }).reader.lineHeight).toBe(1.7)
  })
})
