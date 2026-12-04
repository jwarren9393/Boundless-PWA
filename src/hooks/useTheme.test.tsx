// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { THEME_MODES } from '@/models/settings'
import { useTheme } from './useTheme'

function stubSystemDark(dark: boolean) {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: dark && query.includes('dark'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }))
}

beforeEach(() => {
  delete document.documentElement.dataset.theme
  localStorage.clear()
})
afterEach(() => vi.unstubAllGlobals())

describe('useTheme', () => {
  it('puts every named theme on <html data-theme>, and remembers it for the next start', () => {
    stubSystemDark(false)
    for (const mode of THEME_MODES.filter((m) => m !== 'system')) {
      const { unmount } = renderHook(() => useTheme(mode))
      expect(document.documentElement.dataset.theme).toBe(mode)
      expect(localStorage.getItem('boundless-theme')).toBe(mode)
      unmount()
    }
  })

  it('"system" is plain light or dark, following the device', () => {
    stubSystemDark(true)
    renderHook(() => useTheme('system'))
    expect(document.documentElement.dataset.theme).toBe('dark')

    stubSystemDark(false)
    renderHook(() => useTheme('system'))
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(localStorage.getItem('boundless-theme')).toBe('system')
  })

  it('colours the browser bar from the theme\'s own background', () => {
    stubSystemDark(false)
    const meta = document.createElement('meta')
    meta.name = 'theme-color'
    meta.content = '#000000'
    document.head.append(meta)
    const original = window.getComputedStyle
    vi.spyOn(window, 'getComputedStyle').mockImplementation((el, pseudo) => {
      const style = original(el, pseudo)
      return new Proxy(style, {
        get: (target, prop) =>
          prop === 'getPropertyValue' ? (name: string) => (name === '--bg' ? ' #0b1020 ' : target.getPropertyValue(name)) : Reflect.get(target, prop),
      })
    })
    renderHook(() => useTheme('midnight'))
    expect(meta.content).toBe('#0b1020')
    meta.remove()
  })
})
