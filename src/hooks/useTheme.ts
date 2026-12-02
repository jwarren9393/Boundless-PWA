import { useEffect } from 'react'
import type { ThemeMode } from '@/models/settings'

const STORAGE_KEY = 'boundless-theme'

const THEME_COLORS = { light: '#f6f1e7', dark: '#17120a' } as const

/**
 * Applies the app theme to <html data-theme="light|dark"> and keeps it in sync
 * with the OS when the mode is "system". Also remembers the choice in
 * localStorage so index.html can apply it before first paint (no flash).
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
      document.documentElement.dataset.theme = resolved
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[resolved])
    }
    apply()
    if (mode !== 'system') return
    query.addEventListener('change', apply)
    return () => query.removeEventListener('change', apply)
  }, [mode])
}
