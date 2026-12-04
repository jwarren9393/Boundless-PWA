// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/helpers'
import { describeImportTimings, importBooks, type ImportResult } from './importer'

function timed(fileName: string, readMs: number, openMs: number): ImportResult {
  return {
    fileName,
    status: 'added',
    timings: { readMs, hashMs: 1, openMs, saveMs: 2 },
  }
}

describe('describeImportTimings', () => {
  it('reports the total, averages per step, and the slowest book', () => {
    const lines = describeImportTimings({
      results: [timed('a.epub', 10, 20), timed('b.epub', 3000, 40)],
      totalMs: 3100,
      hiddenMs: 0,
    })
    expect(lines[0]).toBe('Total time: 3 s')
    expect(lines.some((l) => l.startsWith('Average per book: reading the file 1505 ms'))).toBe(true)
    expect(lines.some((l) => l.startsWith('Slowest book: b.epub'))).toBe(true)
    expect(lines.some((l) => l.includes('background'))).toBe(false)
  })

  it('says how long the page was in the background when that was noticeable', () => {
    const lines = describeImportTimings({ results: [timed('a.epub', 1, 1)], totalMs: 200_000, hiddenMs: 150_000 })
    expect(lines.find((l) => l.includes('background'))).toBe('The page was in the background for 2 min 30 s of that (screen off or app switched away)')
  })

  it('shows only the total when no file was read (for example all unsupported)', () => {
    const lines = describeImportTimings({
      results: [{ fileName: 'map.jpg', status: 'unsupported' }],
      totalMs: 5,
      hiddenMs: 0,
    })
    expect(lines).toEqual(['Total time: 0 s'])
  })
})

describe('importBooks timing', () => {
  it('records total time and per-book step timings', async () => {
    const db = await freshDb()
    const summary = await importBooks(db, [new File(['Chapter 1\n\nSome text here.'], 'Timing Test.txt', { type: 'text/plain' })])
    expect(summary.totalMs).toBeGreaterThanOrEqual(0)
    expect(summary.hiddenMs).toBe(0)
    const [result] = summary.results
    expect(result.status).toBe('added')
    expect(result.timings).toBeDefined()
    expect(result.timings!.readMs).toBeGreaterThanOrEqual(0)
  })

  it('reports each step of a book in order, so a stall can be placed', async () => {
    const db = await freshDb()
    const seen: (string | undefined)[] = []
    await importBooks(db, [new File(['Chapter 1\n\nSome text here.'], 'Steps.txt', { type: 'text/plain' })], {
      onProgress: (p) => {
        if (p.current === 'Steps.txt' && seen.at(-1) !== p.step) seen.push(p.step)
      },
    })
    expect(seen).toEqual(['reading', 'checksum', 'opening', 'saving'])
  })
})
