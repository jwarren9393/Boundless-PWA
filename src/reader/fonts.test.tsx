// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { READER_FONTS } from '@/models/settings'
import { ensureFont, isBundledFont, useInitialFontReady } from './fonts'
import { FONT_CHOICES, FONT_GROUP_LABELS, fontChoice, fontStack, readerCssVars } from './typography'
import { DEFAULT_SETTINGS } from '@/models/settings'

describe('font list', () => {
  it('describes every reader font exactly once, in a known group', () => {
    expect(FONT_CHOICES.map((f) => f.id).sort()).toEqual([...READER_FONTS].sort())
    for (const f of FONT_CHOICES) expect(Object.keys(FONT_GROUP_LABELS)).toContain(f.group)
  })

  it('every bundled font names its family first in the stack and keeps a system fallback behind it', () => {
    const bundled = FONT_CHOICES.filter((f) => f.family)
    expect(bundled.length).toBeGreaterThanOrEqual(10)
    for (const f of bundled) {
      expect(f.stack.startsWith(`'${f.family}'`), f.id).toBe(true)
      expect(f.stack.split(',').length, `${f.id} needs a fallback`).toBeGreaterThan(1)
    }
  })

  it('the four original fonts are still plain system fonts', () => {
    for (const id of ['serif', 'palatino', 'sans', 'mono'] as const) expect(isBundledFont(id)).toBe(false)
  })

  it('looks fonts up, falling back to the first for an unknown id, and feeds the CSS variable', () => {
    expect(fontChoice('lexend').label).toBe('Lexend')
    expect(fontChoice('nope' as never).id).toBe('serif')
    expect(fontStack('literata')).toContain('Literata')
    expect((readerCssVars({ ...DEFAULT_SETTINGS.reader, fontFamily: 'garamond' }) as Record<string, string>)['--reader-ff']).toContain('EB Garamond')
  })
})

describe('font loading', () => {
  it('system fonts are ready at once', async () => {
    await expect(ensureFont('serif')).resolves.toBeUndefined()
  })

  it('loads every bundled font (so every font file path in the loader list really exists)', async () => {
    for (const f of FONT_CHOICES.filter((c) => c.family)) {
      await expect(ensureFont(f.id), f.id).resolves.toBeUndefined()
    }
  })

  it('the reader waits for the first font, then stays ready even when the font changes later', async () => {
    const { result, rerender } = renderHook(({ font }) => useInitialFontReady(font), {
      initialProps: { font: undefined as (typeof READER_FONTS)[number] | undefined },
    })
    expect(result.current).toBe(false) // settings not loaded yet
    await act(async () => {
      rerender({ font: 'literata' })
      await ensureFont('literata')
    })
    expect(result.current).toBe(true)
    await act(async () => {
      rerender({ font: 'lexend' })
    })
    expect(result.current).toBe(true) // an open book is never torn down for a font change
  })
})
