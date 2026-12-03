import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Accessibility guard: the colour tokens in index.css must keep readable contrast
 * (WCAG AA = 4.5:1 for normal text) in every theme. Reads the real stylesheet, so a
 * future colour tweak that makes text hard to read fails here.
 */
const css = readFileSync(resolve(__dirname, '../index.css'), 'utf8')

function block(selector: string): Record<string, string> {
  const start = css.indexOf(selector + ' {')
  if (start < 0) throw new Error(`No block for ${selector}`)
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start))
  const vars: Record<string, string> = {}
  for (const m of body.matchAll(/--([a-z-]+):\s*(#[0-9a-fA-F]{6})/g)) vars[m[1]] = m[2]
  return vars
}

function channel(v: number): number {
  const c = v / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16)
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255)
}

export function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

const THEMES = [
  ":root[data-theme='light']",
  ":root[data-theme='dark']",
  ".reader-root[data-reader-theme='light']",
  ".reader-root[data-reader-theme='sepia']",
  ".reader-root[data-reader-theme='dark']",
]

describe('contrast helper', () => {
  it('knows black on white is 21:1 and equal colours are 1:1', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrast('#777777', '#777777')).toBeCloseTo(1, 5)
  })
})

describe.each(THEMES)('colours in %s', (selector) => {
  const t = block(selector)

  it('has every token it needs', () => {
    for (const key of ['bg', 'surface', 'panel', 'text', 'muted', 'accent', 'accent-contrast', 'danger']) {
      expect(t[key], key).toBeDefined()
    }
  })

  it.each([
    ['text', 'bg'],
    ['text', 'surface'],
    ['text', 'panel'],
    ['muted', 'bg'],
    ['muted', 'surface'],
    ['accent', 'bg'],
    ['accent', 'surface'],
    ['danger', 'surface'],
    ['accent-contrast', 'accent'],
  ])('%s on %s is at least 4.5:1', (fg, bg) => {
    const ratio = contrast(t[fg], t[bg])
    expect(ratio, `${fg} ${t[fg]} on ${bg} ${t[bg]} = ${ratio.toFixed(2)}`).toBeGreaterThanOrEqual(4.5)
  })
})
