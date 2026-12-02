import type { CSSProperties } from 'react'
import type { ReaderDefaults, ReaderFont, ReaderMargin } from '@/models/settings'

/** Reader font choices — system font stacks only, so they work offline with nothing to download. */
export const FONT_CHOICES: readonly { id: ReaderFont; label: string; stack: string }[] = [
  { id: 'serif', label: 'Serif', stack: "Georgia, 'Iowan Old Style', 'Times New Roman', serif" },
  { id: 'palatino', label: 'Book', stack: "'Palatino Linotype', Palatino, 'Book Antiqua', 'URW Palladio L', Georgia, serif" },
  { id: 'sans', label: 'Sans', stack: "'Segoe UI', system-ui, -apple-system, Roboto, 'Helvetica Neue', Arial, sans-serif" },
  { id: 'mono', label: 'Mono', stack: "Consolas, 'SF Mono', 'DejaVu Sans Mono', Menlo, monospace" },
]

/** Side margin (a CSS length that grows with the window) and the widest a line of text may get, in `em`. */
export const MARGIN_CHOICES: readonly { id: ReaderMargin; label: string; padX: string; maxEm: number }[] = [
  { id: 'narrow', label: 'Narrow', padX: 'clamp(10px, 2.5vw, 28px)', maxEm: 48 },
  { id: 'normal', label: 'Normal', padX: 'clamp(18px, 6vw, 56px)', maxEm: 38 },
  { id: 'wide', label: 'Wide', padX: 'clamp(30px, 11vw, 120px)', maxEm: 30 },
]

export function fontStack(font: ReaderFont): string {
  return (FONT_CHOICES.find((f) => f.id === font) ?? FONT_CHOICES[0]).stack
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
