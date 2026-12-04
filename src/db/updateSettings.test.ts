import { beforeEach, describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from './boundlessDb'
import { loadSettings, updateSettings } from './repo'
import { freshDb } from '@/test/helpers'

let db: BoundlessDatabase
beforeEach(async () => {
  db = await freshDb()
})

describe('updateSettings', () => {
  it('keeps both changes when two are made at the same moment (a theme and a font picked back to back)', async () => {
    await Promise.all([
      updateSettings(db, { reader: { theme: 'terminal' } }),
      updateSettings(db, { reader: { fontFamily: 'lexend' } }),
      updateSettings(db, { themeMode: 'midnight' }),
      updateSettings(db, { librarySortMode: 'size' }),
    ])
    const s = await loadSettings(db)
    expect(s.reader.theme).toBe('terminal')
    expect(s.reader.fontFamily).toBe('lexend')
    expect(s.themeMode).toBe('midnight')
    expect(s.librarySortMode).toBe('size')
  })

  it('still merges one level deep: changing one reader field leaves the others alone', async () => {
    await updateSettings(db, { reader: { fontSize: 22, theme: 'dusk' } })
    await updateSettings(db, { reader: { fontFamily: 'literata' } })
    expect((await loadSettings(db)).reader).toMatchObject({ fontSize: 22, theme: 'dusk', fontFamily: 'literata' })
  })
})
