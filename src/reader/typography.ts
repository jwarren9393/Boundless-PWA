import type { CSSProperties } from 'react'
import type { ReaderDefaults, ReaderFont, ReaderMargin } from '@/models/settings'

export type FontGroup = 'serif' | 'sans' | 'mono' | 'easy'

export const FONT_GROUP_LABELS: Record<FontGroup, string> = {
  serif: 'Serif',
  sans: 'Sans-serif',
  mono: 'Monospace',
  easy: 'Easy reading',
}

export interface FontChoice {
  id: ReaderFont
  label: string
  group: FontGroup
  /** CSS font-family list (a bundled font always has system fallbacks behind it). */
  stack: string
  /**
   * Set for fonts that ship inside the app (from `@fontsource/*`, Latin letters only, regular + bold).
   * They are loaded on first use (`fonts.ts`) and cached for offline. Characters the font does not
   * have (other alphabets) fall through to the system fonts in `stack`.
   */
  family?: string
  /** One short line shown under the picker for the unusual ones. */
  note?: string
}

const SERIF_FALLBACK = "Georgia, 'Iowan Old Style', 'Times New Roman', serif"
const SANS_FALLBACK = "'Segoe UI', system-ui, -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif"
const MONO_FALLBACK = "Consolas, 'SF Mono', 'DejaVu Sans Mono', Menlo, monospace"

/**
 * Reader fonts. The first four are plain system fonts (nothing to download, but they look different on a
 * phone and a PC). The rest are bundled so a book looks the same on every device, offline.
 * All bundled fonts are open-licence (SIL OFL).
 */
export const FONT_CHOICES: readonly FontChoice[] = [
  { id: 'serif', label: 'Serif', group: 'serif', stack: SERIF_FALLBACK },
  { id: 'palatino', label: 'Book', group: 'serif', stack: "'Palatino Linotype', Palatino, 'Book Antiqua', 'URW Palladio L', Georgia, serif" },
  { id: 'literata', label: 'Literata', group: 'serif', family: 'Literata', stack: `'Literata', ${SERIF_FALLBACK}`, note: 'Designed for e-book reading' },
  { id: 'merriweather', label: 'Merriweather', group: 'serif', family: 'Merriweather', stack: `'Merriweather', ${SERIF_FALLBACK}` },
  { id: 'lora', label: 'Lora', group: 'serif', family: 'Lora', stack: `'Lora', ${SERIF_FALLBACK}` },
  { id: 'garamond', label: 'EB Garamond', group: 'serif', family: 'EB Garamond', stack: `'EB Garamond', ${SERIF_FALLBACK}` },
  { id: 'sourceserif', label: 'Source Serif', group: 'serif', family: 'Source Serif 4', stack: `'Source Serif 4', ${SERIF_FALLBACK}` },
  { id: 'crimson', label: 'Crimson Pro', group: 'serif', family: 'Crimson Pro', stack: `'Crimson Pro', ${SERIF_FALLBACK}` },
  { id: 'sans', label: 'Sans', group: 'sans', stack: SANS_FALLBACK },
  { id: 'inter', label: 'Inter', group: 'sans', family: 'Inter', stack: `'Inter', ${SANS_FALLBACK}` },
  { id: 'mono', label: 'Mono', group: 'mono', stack: MONO_FALLBACK },
  { id: 'courier', label: 'Courier Prime', group: 'mono', family: 'Courier Prime', stack: `'Courier Prime', 'Courier New', Courier, monospace`, note: 'Typewriter look' },
  {
    id: 'atkinson',
    label: 'Atkinson Hyperlegible',
    group: 'easy',
    family: 'Atkinson Hyperlegible',
    stack: `'Atkinson Hyperlegible', ${SANS_FALLBACK}`,
    note: 'Made by the Braille Institute for low vision',
  },
  { id: 'lexend', label: 'Lexend', group: 'easy', family: 'Lexend', stack: `'Lexend', ${SANS_FALLBACK}`, note: 'Wide, open letters for easier tracking' },
  { id: 'dyslexic', label: 'OpenDyslexic', group: 'easy', family: 'OpenDyslexic', stack: `'OpenDyslexic', ${SANS_FALLBACK}`, note: 'Weighted letter bottoms' },
]

/** Side margin (a CSS length that grows with the window) and the widest a line of text may get, in `em`. */
export const MARGIN_CHOICES: readonly { id: ReaderMargin; label: string; padX: string; maxEm: number }[] = [
  { id: 'narrow', label: 'Narrow', padX: 'clamp(10px, 2.5vw, 28px)', maxEm: 48 },
  { id: 'normal', label: 'Normal', padX: 'clamp(18px, 6vw, 56px)', maxEm: 38 },
  { id: 'wide', label: 'Wide', padX: 'clamp(30px, 11vw, 120px)', maxEm: 30 },
]

export function fontChoice(font: ReaderFont): FontChoice {
  return FONT_CHOICES.find((f) => f.id === font) ?? FONT_CHOICES[0]
}

export function fontStack(font: ReaderFont): string {
  return fontChoice(font).stack
}

/**
 * Reader typography as CSS variables on the reader root. The text box, the
 * overlay menus and the themes all read these, so changing one setting is one
 * attribute update and never touches component state.
 */
export function readerCssVars(reader: ReaderDefaults): CSSProperties {
  const margin = MARGIN_CHOICES.find((m) => m.id === reader.margin) ?? MARGIN_CHOICES[1]
  return {
    '--reader-fs': `${reader.fontSize}px`,
    '--reader-lh': String(reader.lineHeight),
    '--reader-ff': fontStack(reader.fontFamily),
    '--reader-pad-x': margin.padX,
    '--reader-max-em': String(margin.maxEm),
  } as CSSProperties
}

/** A short key that changes whenever typography changes (used to re-measure pages). */
export function typographyKey(reader: ReaderDefaults): string {
  return `${reader.fontSize}|${reader.lineHeight}|${reader.fontFamily}|${reader.margin}`
}
