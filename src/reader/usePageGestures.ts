import { useLayoutEffect, useRef, type MouseEvent, type TouchEvent, type WheelEvent } from 'react'

const SWIPE_MIN_PX = 48
const WHEEL_COOLDOWN_MS = 380

interface Options {
  next(): void
  prev(): void
  /** Show / hide the menus. */
  toggleChrome(): void
  /** True while a menu or sheet is open (a tap then only closes it). */
  chromeOpen: boolean
  /** Return true if the click was handled (e.g. it hit an in-book link). */
  onBeforeTap?(e: MouseEvent<HTMLElement>): boolean
}

/**
 * Tap zones (left 28% back, right 28% forward, middle = menus), horizontal swipes
 * and the mouse wheel. Shared by the text reader and the PDF reader.
 */
export function usePageGestures(options: Options) {
  const opts = useRef(options)
  useLayoutEffect(() => {
    opts.current = options
  })
  const touch = useRef<{ x: number; y: number; t: number } | null>(null)
  const lastSwipe = useRef(0)
  const lastWheel = useRef(0)

  return {
    onClick(e: MouseEvent<HTMLElement>) {
      if (Date.now() - lastSwipe.current < 450) return
      if (opts.current.onBeforeTap?.(e)) return
      if (window.getSelection()?.toString()) return // the user is selecting text
      if (opts.current.chromeOpen) return opts.current.toggleChrome()
      const rect = e.currentTarget.getBoundingClientRect()
      const x = (e.clientX - rect.left) / rect.width
      if (x < 0.28) opts.current.prev()
      else if (x > 0.72) opts.current.next()
      else opts.current.toggleChrome()
    },
    onTouchStart(e: TouchEvent) {
      const t = e.touches[0]
      touch.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, t: Date.now() } : null
    },
    onTouchEnd(e: TouchEvent) {
      const start = touch.current
      touch.current = null
      if (!start) return
      const t = e.changedTouches[0]
      const dx = t.clientX - start.x
      const dy = t.clientY - start.y
      if (Math.abs(dx) >= SWIPE_MIN_PX && Math.abs(dx) > Math.abs(dy) * 1.6 && Date.now() - start.t < 700) {
        lastSwipe.current = Date.now()
        if (dx < 0) opts.current.next()
        else opts.current.prev()
      }
    },
    onWheel(e: WheelEvent) {
      const now = Date.now()
      if (now - lastWheel.current < WHEEL_COOLDOWN_MS || Math.abs(e.deltaY) < 8) return
      lastWheel.current = now
      if (e.deltaY > 0) opts.current.next()
      else opts.current.prev()
    },
  }
}
