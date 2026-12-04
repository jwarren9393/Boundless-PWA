import { useEffect } from 'react'
import type { ThemeMode } from '@/models/settings'

const STORAGE_KEY = 'boundless-theme'

/**
 * Applies the app theme to <html data-theme="…"> and keeps it in sync with the OS when the mode is
 * "system" (which means plain light or dark). Also remembers the choice in localStorage so index.html can
 * apply it before first paint (no flash), and colours the browser's address/title bar to match the theme.
 */
export function useTheme(mode: ThemeMode): void {
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, mode)
    } catch {
      /* private mode etc. — theme still works, just may flash on load */
    }
    const query = window.matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const resolved = mode === 'system' ? (query.matches ? 'dark' : 'light') : mode
      const root = document.documentElement
      root.dataset.theme = resolved
      // The bar colour is read from the theme's own --bg, so there is no second list of colours to keep in step.
      const bar = getComputedStyle(root).getPropertyValue('--bg').trim()
      if (bar) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bar)
    }
    apply()
    if (mode !== 'system') return
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [mode])
}
