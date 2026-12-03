import { useEffect, useRef, type ReactNode } from 'react'

/**
 * A fixed-size panel over the reader: a bottom sheet on phones, a side panel on
 * wider screens. It is `position: fixed`, so opening it never changes the page
 * layout underneath. The body scrolls inside; the header stays put.
 */
export default function Sheet({
  title,
  onClose,
  children,
  headerExtra,
}: {
  title: string
  onClose(): void
  children: ReactNode
  headerExtra?: ReactNode
}) {
  const panel = useRef<HTMLElement>(null)

  // Move focus into the sheet when it opens (unless a field inside already took it,
  // e.g. the look-up box). Focus is deliberately NOT handed back on close: a focused
  // menu button would turn the reader's Space key into "click that button".
  useEffect(() => {
    if (panel.current && !panel.current.contains(document.activeElement)) panel.current.focus()
  }, [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        onClose()
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [onClose])

  return (
    <div className="fixed inset-0 z-40" data-testid="sheet">
      <button type="button" aria-label="Close" className="absolute inset-0 cursor-default bg-black/40" onClick={onClose} />
      <section
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="outline-none absolute inset-x-0 bottom-0 flex h-[min(78dvh,680px)] flex-col rounded-t-2xl border border-border bg-surface text-text shadow-2xl sm:inset-y-0 sm:left-auto sm:right-0 sm:h-auto sm:w-[26rem] sm:rounded-none sm:rounded-l-2xl"
      >
        <header className="flex items-center gap-2 border-b border-border px-4 py-3">
          <h2 className="flex-1 font-serif text-lg font-semibold">{title}</h2>
          {headerExtra}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-3 py-1.5 text-sm hover:bg-panel"
            aria-label={`Close ${title}`}
          >
            ✕
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
      </section>
    </div>
  )
}
