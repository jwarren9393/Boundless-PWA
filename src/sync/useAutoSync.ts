import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { syncNow } from './syncService'

/** Do not sync more often than this on the "app became visible / came online" triggers. */
const MIN_GAP_MS = 2 * 60_000
/** After closing a book, sync soon (so your new position reaches the other device) but not constantly. */
const AFTER_READING_GAP_MS = 15_000

/**
 * Keeps devices in step without the owner thinking about it: sync when the app opens, when it comes
 * back to the foreground, when the connection returns, and when you leave a book.
 *
 * All of this is a no-op unless sync is switched on and configured (`syncNow` checks), so with sync
 * dormant it never contacts anything.
 */
export function useAutoSync(): void {
  const lastRun = useRef(0)

  useEffect(() => {
    const trigger = (minGap: number) => {
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return
      const now = Date.now()
      if (now - lastRun.current < minGap) return
      lastRun.current = now
      void syncNow()
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') trigger(MIN_GAP_MS)
    }
    const onOnline = () => trigger(MIN_GAP_MS)

    trigger(0)
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [])

  // Leaving the reader → share the new reading position.
  const location = useLocation()
  const wasReading = useRef(location.pathname.startsWith('/read/'))
  useEffect(() => {
    const reading = location.pathname.startsWith('/read/')
    if (wasReading.current && !reading) {
      if (Date.now() - lastRun.current >= AFTER_READING_GAP_MS) {
        lastRun.current = Date.now()
        // A moment's grace so the reader can finish saving the last position first.
        setTimeout(() => void syncNow(), 1500)
      }
    }
    wasReading.current = reading
  }, [location.pathname])
}
