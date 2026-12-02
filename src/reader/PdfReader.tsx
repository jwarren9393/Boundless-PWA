import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react'
import type { TextPageInfo, TextReaderHandle } from './TextReader'
import type { PdfBookSource, ReaderPosition } from './types'
import { usePageGestures } from './usePageGestures'

interface Props {
  source: PdfBookSource
  initial: ReaderPosition
  onPosition(info: TextPageInfo): void
  onToggleChrome(): void
  chromeOpen: boolean
  onReady(): void
  onError(message: string): void
  controlRef: Ref<TextReaderHandle>
}

/**
 * One PDF page at a time, drawn onto a canvas that fits the window.
 * pdf.js is already loaded by the time this renders (see `openBook`).
 * A PDF position is `chapterIndex = page (0-based)`, `charOffset = 0`.
 */
export default function PdfReader({ source, initial, onPosition, onToggleChrome, chromeOpen, onReady, onError, controlRef }: Props) {
  const stageRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [box, setBox] = useState<{ w: number; h: number } | null>(null)
  const [page, setPage] = useState(() => Math.min(Math.max(0, initial.chapterIndex), source.pageCount - 1))
  const chain = useRef<Promise<unknown>>(Promise.resolve())
  const readyFired = useRef(false)
  const callbacks = useRef({ onPosition, onReady, onError })
  const pageRef = useRef(page)

  useLayoutEffect(() => {
    callbacks.current = { onPosition, onReady, onError }
    pageRef.current = page
  })

  useLayoutEffect(() => {
    const el = stageRef.current
    if (!el) return
    const measure = () => {
      const w = Math.floor(el.clientWidth)
      const h = Math.floor(el.clientHeight)
      if (w > 0 && h > 0) setBox((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }))
    }
    measure()
    let timer: ReturnType<typeof setTimeout> | undefined
    const ro = new ResizeObserver(() => {
      clearTimeout(timer)
      timer = setTimeout(measure, 90)
    })
    ro.observe(el)
    return () => {
      clearTimeout(timer)
      ro.disconnect()
    }
  }, [])

  // Report position whenever the page changes.
  useEffect(() => {
    callbacks.current.onPosition({ chapterIndex: page, charOffset: 0, endOffset: 1, page, pageCount: source.pageCount, chapterLength: 0 })
  }, [page, source])

  // Draw the page (renders are queued so two never use the canvas at once).
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !box) return
    const controller = new AbortController()
    const run = async () => {
      if (controller.signal.aborted) return
      try {
        await source.renderPage(page, canvas, box.w, box.h, controller.signal)
        if (!readyFired.current && !controller.signal.aborted) {
          readyFired.current = true
          callbacks.current.onReady()
        }
      } catch (e) {
        callbacks.current.onError(e instanceof Error ? e.message : 'This page could not be drawn.')
      }
    }
    chain.current = chain.current.then(run, run)
    return () => controller.abort()
  }, [source, page, box])

  const goTo = useCallback(
    (p: number) => setPage(Math.min(Math.max(0, p), source.pageCount - 1)),
    [source],
  )
  const next = useCallback(() => goTo(pageRef.current + 1), [goTo])
  const prev = useCallback(() => goTo(pageRef.current - 1), [goTo])

  useImperativeHandle(controlRef, () => ({ goTo: (position) => goTo(position.chapterIndex), next, prev }), [goTo, next, prev])

  const gestures = usePageGestures({ next, prev, chromeOpen, toggleChrome: onToggleChrome })

  return (
    <div className="absolute inset-0" {...gestures} data-testid="reader-surface">
      <div className="reader-pdf-frame">
        <div ref={stageRef} className="relative flex h-full w-full items-center justify-center">
          <canvas ref={canvasRef} aria-label={`Page ${page + 1} of ${source.pageCount}`} />
        </div>
      </div>
    </div>
  )
}
