import type { ReaderTheme, ThemeMode } from '@/models/settings'

/**
 * Names (and a rough "kind") for every theme. The COLOURS live in `index.css` only
 * (one `[data-theme='…']` / `[data-reader-theme='…']` block each), so there is a single copy to edit.
 * These are `Record`s over the id unions, so adding an id in `models/settings.ts` without naming it here
 * is a compile error; `contrast.test.ts` then checks the stylesheet has a readable palette for it.
 */

export const APP_THEME_LABELS: Record<ThemeMode, string> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
  mist: 'Mist',
  sakura: 'Sakura',
  midnight: 'Midnight',
  forest: 'Forest',
  slate: 'Slate',
  plum: 'Plum',
  amoled: 'AMOLED',
}

/** `dark` page themes get inverted PDF pages; `tinted` ones multiply the page with their paper colour. */
export type ReaderThemeKind = 'light' | 'tinted' | 'dark'

export const READER_THEME_INFO: Record<ReaderTheme, { label: string; kind: ReaderThemeKind }> = {
  light: { label: 'Light', kind: 'light' },
  sepia: { label: 'Sepia', kind: 'tinted' },
  sage: { label: 'Sage', kind: 'tinted' },
  mist: { label: 'Mist', kind: 'tinted' },
  blush: { label: 'Blush', kind: 'tinted' },
  dark: { label: 'Dark', kind: 'dark' },
  dusk: { label: 'Dusk', kind: 'dark' },
  midnight: { label: 'Midnight', kind: 'dark' },
  forest: { label: 'Forest', kind: 'dark' },
  amoled: { label: 'AMOLED', kind: 'dark' },
  terminal: { label: 'Terminal', kind: 'dark' },
}

export function readerThemeKind(theme: ReaderTheme): ReaderThemeKind {
  return READER_THEME_INFO[theme]?.kind ?? 'light'
}
