/** App-wide settings. Exported in backups; sync credentials are NOT part of this. */

/** The app's own colours. `system` follows the device (light or dark); the rest are fixed palettes. */
export type ThemeMode =
  | 'system'
  | 'light'
  | 'dark'
  | 'mist'
  | 'sakura'
  | 'midnight'
  | 'forest'
  | 'slate'
  | 'plum'
  | 'amoled'
/** The reader's page colours (can differ from the app theme). */
export type ReaderTheme =
  | 'light'
  | 'sepia'
  | 'sage'
  | 'mist'
  | 'blush'
  | 'dark'
  | 'dusk'
  | 'midnight'
  | 'forest'
  | 'amoled'
  | 'terminal'
/** Reader fonts. The first four are system fonts; the rest are bundled with the app (work offline). */
export type ReaderFont =
  | 'serif'
  | 'palatino'
  | 'sans'
  | 'mono'
  | 'literata'
  | 'merriweather'
  | 'lora'
  | 'garamond'
  | 'sourceserif'
  | 'crimson'
  | 'inter'
  | 'courier'
  | 'atkinson'
  | 'lexend'
  | 'dyslexic'
export type ReaderMargin = 'narrow' | 'normal' | 'wide'
export type LibraryViewMode = 'grid' | 'compact' | 'list' | 'bookshelf'
export type LibrarySortMode =
  | 'recent'
  | 'stale'
  | 'added'
  | 'added-oldest'
  | 'progress'
  | 'unread'
  | 'title'
  | 'title-desc'
  | 'author'
  | 'surname'
  | 'series'
  | 'size'
  | 'size-asc'
  | 'format'
  | 'random'

export const THEME_MODES: readonly ThemeMode[] = [
  'system',
  'light',
  'dark',
  'mist',
  'sakura',
  'midnight',
  'forest',
  'slate',
  'plum',
  'amoled',
]
export const READER_THEMES: readonly ReaderTheme[] = [
  'light',
  'sepia',
  'sage',
  'mist',
  'blush',
  'dark',
  'dusk',
  'midnight',
  'forest',
  'amoled',
  'terminal',
]
export const READER_FONTS: readonly ReaderFont[] = [
  'serif',
  'palatino',
  'sans',
  'mono',
  'literata',
  'merriweather',
  'lora',
  'garamond',
  'sourceserif',
  'crimson',
  'inter',
  'courier',
  'atkinson',
  'lexend',
  'dyslexic',
]
export const READER_MARGINS: readonly ReaderMargin[] = ['narrow', 'normal', 'wide']
export const LIBRARY_VIEW_MODES: readonly LibraryViewMode[] = ['grid', 'compact', 'list', 'bookshelf']
export const LIBRARY_SORT_MODES: readonly LibrarySortMode[] = [
  'recent',
  'stale',
  'added',
  'added-oldest',
  'progress',
  'unread',
  'title',
  'title-desc',
  'author',
  'surname',
  'series',
  'size',
  'size-asc',
  'format',
  'random',
]

export const FONT_SIZE_RANGE = { min: 12, max: 32, step: 1 } as const
export const LINE_HEIGHT_RANGE = { min: 1.2, max: 2.4, step: 0.1 } as const

export interface ReaderDefaults {
  /** Pixels. */
  fontSize: number
  lineHeight: number
  theme: ReaderTheme
  fontFamily: ReaderFont
  margin: ReaderMargin
}

export interface AppSettings {
  themeMode: ThemeMode
  libraryViewMode: LibraryViewMode
  librarySortMode: LibrarySortMode
  reader: ReaderDefaults
}

export const DEFAULT_SETTINGS: AppSettings = {
  themeMode: 'system',
  libraryViewMode: 'grid',
  librarySortMode: 'recent',
  reader: { fontSize: 18, lineHeight: 1.6, theme: 'sepia', fontFamily: 'serif', margin: 'normal' },
}

function pick<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

/**
 * Turns *anything* (old data, hand-edited backup, garbage) into valid settings.
 * Unknown / missing / out-of-range values fall back to defaults or are clamped.
 */
export function normalizeSettings(raw: unknown): AppSettings {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>
  const reader = (typeof obj.reader === 'object' && obj.reader !== null ? obj.reader : {}) as Record<string, unknown>
  const d = DEFAULT_SETTINGS
  return {
    themeMode: pick(obj.themeMode, THEME_MODES, d.themeMode),
    libraryViewMode: pick(obj.libraryViewMode, LIBRARY_VIEW_MODES, d.libraryViewMode),
    librarySortMode: pick(obj.librarySortMode, LIBRARY_SORT_MODES, d.librarySortMode),
    reader: {
      fontSize: clampNumber(reader.fontSize, FONT_SIZE_RANGE.min, FONT_SIZE_RANGE.max, d.reader.fontSize),
      lineHeight: Math.round(
        clampNumber(reader.lineHeight, LINE_HEIGHT_RANGE.min, LINE_HEIGHT_RANGE.max, d.reader.lineHeight) * 10,
      ) / 10,
      theme: pick(reader.theme, READER_THEMES, d.reader.theme),
      fontFamily: pick(reader.fontFamily, READER_FONTS, d.reader.fontFamily),
      margin: pick(reader.margin, READER_MARGINS, d.reader.margin),
    },
  }
}
