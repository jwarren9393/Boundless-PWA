// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ThemePicker from '@/components/ThemePicker'
import { DEFAULT_SETTINGS, READER_THEMES, THEME_MODES, type ReaderTheme, type ThemeMode } from '@/models/settings'
import { APP_THEME_LABELS, READER_THEME_INFO } from '@/theme/themes'
import FontPicker from './FontPicker'
import TypographySheet from './TypographySheet'
import { FONT_CHOICES } from './typography'

afterEach(cleanup)

const appOptions = THEME_MODES.map((id) => ({ id, label: APP_THEME_LABELS[id] }))
const readerOptions = READER_THEMES.map((id) => ({ id, label: READER_THEME_INFO[id].label }))

describe('ThemePicker', () => {
  it('shows every app theme, marks the chosen one, and reports a click', () => {
    const onChange = vi.fn()
    render(<ThemePicker<ThemeMode> label="App theme" scope="app" options={appOptions} value="midnight" onChange={onChange} />)
    const group = screen.getByRole('radiogroup', { name: 'App theme' })
    expect(within(group).getAllByRole('radio')).toHaveLength(THEME_MODES.length)
    expect(screen.getByRole('radio', { name: 'Midnight' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: 'Forest' }).getAttribute('aria-checked')).toBe('false')
    fireEvent.click(screen.getByRole('radio', { name: 'Forest' }))
    expect(onChange).toHaveBeenCalledWith('forest')
  })

  it('paints each swatch with its own theme (the real colours come from the stylesheet), and "System" with none', () => {
    render(<ThemePicker<ThemeMode> label="App theme" scope="app" options={appOptions} value="system" onChange={() => undefined} />)
    expect(screen.getByRole('radio', { name: 'Plum' }).getAttribute('data-theme')).toBe('plum')
    expect(screen.getByRole('radio', { name: 'System' }).hasAttribute('data-theme')).toBe(false)
    expect(screen.getByText('Follows your device')).toBeTruthy()
  })

  it('reader swatches carry the reader attribute instead', () => {
    render(<ThemePicker<ReaderTheme> label="Reader theme" scope="reader" options={readerOptions} value="sepia" onChange={() => undefined} />)
    expect(screen.getAllByRole('radio')).toHaveLength(READER_THEMES.length)
    const terminal = screen.getByRole('radio', { name: 'Terminal' })
    expect(terminal.getAttribute('data-reader-theme')).toBe('terminal')
    expect(terminal.hasAttribute('data-theme')).toBe(false)
  })
})

describe('FontPicker', () => {
  it('lists every font under its group heading, each name in its own font', () => {
    render(<FontPicker value="serif" onChange={() => undefined} />)
    expect(screen.getAllByRole('radio')).toHaveLength(FONT_CHOICES.length)
    for (const heading of ['Serif', 'Sans-serif', 'Monospace', 'Easy reading']) {
      expect(screen.getAllByText(heading).length, heading).toBeGreaterThan(0)
    }
    const literata = screen.getByRole('radio', { name: 'Literata' })
    expect(literata.style.fontFamily).toContain('Literata')
  })

  it('reports a click, marks the chosen font, and explains the unusual ones', () => {
    const onChange = vi.fn()
    const view = render(<FontPicker value="lexend" onChange={onChange} />)
    expect(screen.getByRole('radio', { name: 'Lexend' }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByText(/Wide, open letters/)).toBeTruthy()
    fireEvent.click(screen.getByRole('radio', { name: 'OpenDyslexic' }))
    expect(onChange).toHaveBeenCalledWith('dyslexic')
    view.rerender(<FontPicker value="serif" onChange={onChange} />)
    expect(screen.queryByText(/Wide, open letters/)).toBeNull()
  })
})

describe('Appearance sheet with the extra themes and fonts', () => {
  it('offers every reader theme and font, and reports the new choice', () => {
    const onChange = vi.fn()
    render(<TypographySheet reader={DEFAULT_SETTINGS.reader} onChange={onChange} onClose={() => undefined} />)
    const themes = screen.getByRole('radiogroup', { name: 'Reader theme' })
    expect(within(themes).getAllByRole('radio')).toHaveLength(READER_THEMES.length)
    fireEvent.click(within(themes).getByRole('radio', { name: 'Midnight' }))
    expect(onChange).toHaveBeenLastCalledWith({ theme: 'midnight' })

    const fonts = screen.getByRole('radiogroup', { name: 'Font' })
    expect(within(fonts).getAllByRole('radio')).toHaveLength(FONT_CHOICES.length)
    fireEvent.click(within(fonts).getByRole('radio', { name: 'Literata' }))
    expect(onChange).toHaveBeenLastCalledWith({ fontFamily: 'literata' })
  })

  it('a PDF (theme only) shows the themes but no fonts', () => {
    render(<TypographySheet reader={DEFAULT_SETTINGS.reader} themeOnly onChange={() => undefined} onClose={() => undefined} />)
    expect(screen.getByRole('radiogroup', { name: 'Reader theme' })).toBeTruthy()
    expect(screen.queryByRole('radiogroup', { name: 'Font' })).toBeNull()
  })
})
