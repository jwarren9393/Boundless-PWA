import { useEffect, useState } from 'react'
import type { TextBookSource } from './types'

/** Lets the browser handle input/paint between chunks of background work. */
export function yieldToBrowser(): Promise<void> {
  return new Promise((resolve) => {
    const ric = (globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback
    if (ric) ric(() => resolve(), { timeout: 120 })
    else setTimeout(resolve, 0)
  })
}

/**
 * Measures every chapter's text length in the background (one chapter per idle
 * slice, starting near where you are reading). Used for the overall progress
 * percentage and the "scrub to position" slider. It never blocks reading:
 * until a chapter has been measured it is simply estimated.
 */
export function useBookIndex(source: TextBookSource | null, startChapter: number, enabled: boolean): (number | undefined)[] {
  const [lengths, setLengths] = useState<(number | undefined)[]>([])
  // Where to begin: fixed when the book opens (later page turns don't restart the indexer).
  const [start] = useState(startChapter)

  useEffect(() => {
    if (!source || !enabled) return
    let cancelled = false
    const n = source.chapterCount
    const known: (number | undefined)[] = new Array(n).fill(undefined)
    const order: number[] = []
    const s = Math.min(Math.max(0, start), n - 1)
    for (let i = s; i < n; i++) order.push(i)
    for (let i = s - 1; i >= 0; i--) order.push(i)

    void (async () => {
      let lastPublish = 0
      let sincePublish = 0
      for (const i of order) {
        if (cancelled) return
        try {
          known[i] = (await source.getChapter(i)).length
        } catch {
          known[i] = 0
        }
        sincePublish++
        if (sincePublish >= 12 || Date.now() - lastPublish > 400) {
          lastPublish = Date.now()
          sincePublish = 0
          setLengths(known.slice())
        }
        await yieldToBrowser()
      }
      if (!cancelled) setLengths(known.slice())
    })()

    return () => {
      cancelled = true
    }
  }, [source, enabled, start])

  return lengths
}
