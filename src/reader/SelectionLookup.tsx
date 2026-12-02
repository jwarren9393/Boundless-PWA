/**
 * A small floating "Look up" chip shown while a word is selected in the book. It is
 * `position: fixed`, so it never changes the page layout.
 */
export default function SelectionLookup({ text, onLookup }: { text: string; onLookup(text: string): void }) {
  if (!text) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 z-30 flex justify-center px-4" style={{ bottom: 'calc(env(safe-area-inset-bottom, 0px) + 2.25rem)' }}>
      <button
        type="button"
        data-testid="selection-lookup"
        // Keep the selection alive while pressing the button (mousedown would otherwise clear it).
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          onLookup(text)
          window.getSelection()?.removeAllRanges()
        }}
        className="pointer-events-auto max-w-full truncate rounded-full border border-border bg-surface px-4 py-2 text-sm font-medium text-text shadow-lg hover:bg-panel"
      >
        Look up “{text.length > 32 ? `${text.slice(0, 32)}…` : text}”
      </button>
    </div>
  )
}
