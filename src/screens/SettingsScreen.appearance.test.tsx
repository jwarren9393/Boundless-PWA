// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/boundlessDb'
import { loadSettings } from '@/db/repo'
import { READER_THEMES, THEME_MODES } from '@/models/settings'
import SettingsScreen from './SettingsScreen'

afterEach(cleanup)
beforeEach(async () => {
  await db.kv.clear()
})

const renderSettings = () =>
  render(
    <MemoryRouter>
      <SettingsScreen />
    </MemoryRouter>,
  )

describe('Settings → Appearance and Reading defaults', () => {
  it('shows every app theme and every reader theme as a swatch, and every font', async () => {
    renderSettings()
    const app = await screen.findByRole('radiogroup', { name: 'App theme' })
    expect(within(app).getAllByRole('radio')).toHaveLength(THEME_MODES.length)
    expect(within(screen.getByRole('radiogroup', { name: 'Reader theme' })).getAllByRole('radio')).toHaveLength(READER_THEMES.length)
    expect(within(screen.getByRole('radiogroup', { name: 'Font' })).getAllByRole('radio').length).toBeGreaterThanOrEqual(15)
  })

  it('saves the chosen app theme, reader theme and font, and the preview follows', async () => {
    renderSettings()
    fireEvent.click(await screen.findByTestId('theme-app-midnight'))
    await waitFor(async () => expect((await loadSettings(db)).themeMode).toBe('midnight'))
    await waitFor(() => expect(screen.getByTestId('theme-app-midnight').getAttribute('aria-checked')).toBe('true'))

    fireEvent.click(screen.getByTestId('theme-reader-terminal'))
    fireEvent.click(within(screen.getByRole('radiogroup', { name: 'Font' })).getByRole('radio', { name: 'Atkinson Hyperlegible' }))
    await waitFor(async () => {
      const s = await loadSettings(db)
      expect(s.reader.theme).toBe('terminal')
      expect(s.reader.fontFamily).toBe('atkinson')
    })
    await waitFor(() => {
      const preview = screen.getByTestId('reading-preview')
      expect(preview.getAttribute('data-reader-theme')).toBe('terminal')
      expect(preview.style.fontFamily).toContain('Atkinson Hyperlegible')
    })
  })
})
