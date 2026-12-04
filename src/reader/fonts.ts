import { useEffect, useState } from 'react'
import type { ReaderFont } from '@/models/settings'
import { fontChoice } from './typography'

/**
 * Loads the fonts that ship inside the app. Each font's files are a separate piece of the build
 * (a dynamic `import` of its stylesheet), so nothing is fetched until a font is actually used; the service
 * worker has all of them cached, so they work offline too.
 *
 * Why this matters for the reader: pages are measured with the font that is on screen. If the font arrives
 * after the measuring, the page count would be wrong, so the reader waits for `ensureFont` before it
 * applies a font (and `TextReader` re-measures once more if a late font still lands).
 */
const LOADERS: Partial<Record<ReaderFont, () => Promise<unknown>>> = {
  literata: () => Promise.all([import('@fontsource/literata/latin-400.css'), import('@fontsource/literata/latin-700.css')]),
  merriweather: () => Promise.all([import('@fontsource/merriweather/latin-400.css'), import('@fontsource/merriweather/latin-700.css')]),
  lora: () => Promise.all([import('@fontsource/lora/latin-400.css'), import('@fontsource/lora/latin-700.css')]),
  garamond: () => Promise.all([import('@fontsource/eb-garamond/latin-400.css'), import('@fontsource/eb-garamond/latin-700.css')]),
  sourceserif: () => Promise.all([import('@fontsource/source-serif-4/latin-400.css'), import('@fontsource/source-serif-4/latin-700.css')]),
  crimson: () => Promise.all([import('@fontsource/crimson-pro/latin-400.css'), import('@fontsource/crimson-pro/latin-700.css')]),
  inter: () => Promise.all([import('@fontsource/inter/latin-400.css'), import('@fontsource/inter/latin-700.css')]),
  courier: () => Promise.all([import('@fontsource/courier-prime/latin-400.css'), import('@fontsource/courier-prime/latin-700.css')]),
  atkinson: () => Promise.all([import('@fontsource/atkinson-hyperlegible/latin-400.css'), import('@fontsource/atkinson-hyperlegible/latin-700.css')]),
  lexend: () => Promise.all([import('@fontsource/lexend/latin-400.css'), import('@fontsource/lexend/latin-700.css')]),
  dyslexic: () => Promise.all([import('@fontsource/opendyslexic/latin-400.css'), import('@fontsource/opendyslexic/latin-700.css')]),
}

/** If a font has not loaded after this long, carry on with the fallback font rather than make the reader wait. */
const GIVE_UP_AFTER_MS = 5000

const loading = new Map<ReaderFont, Promise<void>>()

/** True for fonts that ship inside the app (and so may need loading). */
export function isBundledFont(font: ReaderFont): boolean {
  return fontChoice(font).family !== undefined
}

async function loadFont(font: ReaderFont): Promise<void> {
  const family = fontChoice(font).family
  const load = LOADERS[font]
  if (!family || !load) return
  await load()
  // Registering the stylesheet does not download the font file; ask for both weights the reader uses.
  if (typeof document !== 'undefined' && document.fonts?.load) {
    await Promise.all([document.fonts.load(`400 16px "${family}"`), document.fonts.load(`700 16px "${family}"`)])
  }
}

/**
 * Resolves when `font` is ready to draw with. System fonts resolve at once. Never rejects: a font that fails
 * to load (or is slow) just leaves the system fallback in place, and is tried again next time.
 */
export function ensureFont(font: ReaderFont): Promise<void> {
  if (!isBundledFont(font)) return Promise.resolve()
  let pending = loading.get(font)
  if (!pending) {
    pending = loadFont(font).catch(() => {
      loading.delete(font) // allow a retry later
    })
    loading.set(font, pending)
  }
  let timer: ReturnType<typeof setTimeout> | undefined
  const giveUp = new Promise<void>((resolve) => {
    timer = setTimeout(resolve, GIVE_UP_AFTER_MS)
  })
  return Promise.race([pending, giveUp]).finally(() => clearTimeout(timer))
}

/** Starts loading every bundled font (the font pickers show each name in its own font). */
export function preloadAllFonts(fonts: readonly ReaderFont[]): void {
  for (const font of fonts) void ensureFont(font)
}

/**
 * `false` until the first requested font is ready, then `true` for good. The reader holds its first draw
 * for this; later font changes are handled where they are made (they wait for `ensureFont` before applying)
 * so an open book is never torn down.
 */
export function useInitialFontReady(font: ReaderFont | undefined): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (ready || !font) return
    let cancelled = false
    void ensureFont(font).then(() => {
      if (!cancelled) setReady(true)
    })
    return () => {
      cancelled = true
    }
  }, [font, ready])
  return ready
}
