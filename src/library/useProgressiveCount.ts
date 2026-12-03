import { useCallback, useEffect, useRef, useState } from 'react'

export const PROGRESSIVE_PAGE_SIZE = 96

/**
 * Shows a long list a screenful at a time instead of creating thousands of cards at once (which
 * makes typing in the search box and switching views sluggish in a big library).
 *
 * - `count` = how many items to render now.
 * - Put `sentinel` on an element after the list: when it scrolls near the screen, the next page is
 *   added. `showMore` does the same for a "Show more" button (also the fallback where
 *   IntersectionObserver is missing).
 * - Changing `resetKey` (a new search, filter, sort or view) starts again from the first page.
 *   A change to the list itself (a progress update, an import) does NOT reset it.
 */
export function useProgressiveCount(total: number, resetKey: string, pageSize: number = PROGRESSIVE_PAGE_SIZE) {
  const [state, setState] = useState({ key: resetKey, count: pageSize })
  const count = Math.min(total, state.key === resetKey ? state.count : pageSize)
  const hasMore = count < total

  const showMore = useCallback(() => {
    setState((s) => ({ key: resetKey, count: (s.key === resetKey ? s.count : pageSize) + pageSize }))
  }, [resetKey, pageSize])

  const element = useRef<HTMLElement | null>(null)
  const sentinel = useCallback((el: HTMLElement | null) => {
    element.current = el
  }, [])

  // (Re)start watching after every page: an observer only reports *changes*, so if the sentinel is
  // still near the screen after a page was added, a fresh observer is what asks for the next one.
  useEffect(() => {
    const el = element.current
    if (!hasMore || !el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) showMore()
      },
      { rootMargin: '800px 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [count, hasMore, showMore])

  return { count, hasMore, showMore, sentinel }
}
