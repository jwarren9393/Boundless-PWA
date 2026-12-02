import { useState } from 'react'

/**
 * The reader's menus. Both bars are `position: fixed` and only slide with
 * transform/opacity, so showing or hiding them never changes the size of the
 * reading area — the text underneath does not move, reflow or re-paginate.
 */
interface Props {
  visible: boolean
  title: string
  chapterLabel?: string
  /** 0..1 */
  progress: number
  bookmarked: boolean
  canSearch: boolean
  onBack(): void
  onContents(): void
  onSearch(): void
  onDictionary(): void
  onAppearance(): void
  onToggleBookmark(): void
  onScrub(progress: number): void
  onPrevChapter(): void
  onNextChapter(): void
}

const iconBtn =
  'flex h-10 min-w-10 items-center justify-center rounded-lg px-2 text-lg hover:bg-panel disabled:opacity-40'

export default function ReaderChrome(props: Props) {
  const { visible, title, chapterLabel, progress, bookmarked, canSearch } = props
  const [drag, setDrag] = useState<number | null>(null)
  const shown = drag ?? progress
  const commit = () => {
    if (drag !== null) props.onScrub(drag)
    setDrag(null)
  }

  return (
    <>
      <header className="reader-bar" data-edge="top" data-visible={visible} inert={!visible} data-testid="reader-top-bar">
        <div className="mx-auto flex max-w-4xl items-center gap-1 px-2 py-1.5">
          <button type="button" className={iconBtn} onClick={props.onBack} aria-label="Back to library">
            ←
          </button>
          <div className="min-w-0 flex-1 px-1">
            <div className="truncate text-sm font-semibold">{title}</div>
            {chapterLabel && <div className="truncate text-xs text-muted">{chapterLabel}</div>}
          </div>
          <button type="button" className={iconBtn} onClick={props.onContents} aria-label="Contents and bookmarks" title="Contents">
            ☰
          </button>
          <button type="button" className={iconBtn} onClick={props.onSearch} disabled={!canSearch} aria-label="Search in book" title="Search">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
          </button>
          <button type="button" className={iconBtn} onClick={props.onDictionary} aria-label="Dictionary" title="Dictionary (D)">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" /><path d="M4 19V5.5M9 8h6" /></svg>
          </button>
          <button
            type="button"
            className={`${iconBtn} ${bookmarked ? 'text-accent' : ''}`}
            onClick={props.onToggleBookmark}
            aria-pressed={bookmarked}
            aria-label={bookmarked ? 'Remove bookmark' : 'Add bookmark'}
            title={bookmarked ? 'Remove bookmark' : 'Add bookmark'}
          >
            {bookmarked ? '★' : '☆'}
          </button>
          <button type="button" className={iconBtn} onClick={props.onAppearance} aria-label="Appearance" title="Appearance">
            Aa
          </button>
        </div>
      </header>

      <footer className="reader-bar" data-edge="bottom" data-visible={visible} inert={!visible} data-testid="reader-bottom-bar">
        <div className="mx-auto flex max-w-4xl items-center gap-2 px-3 py-2.5">
          <button type="button" className={iconBtn} onClick={props.onPrevChapter} aria-label="Previous chapter" title="Previous chapter">
            «
          </button>
          <input
            type="range"
            min={0}
            max={1000}
            step={1}
            value={Math.round(shown * 1000)}
            aria-label="Position in book"
            className="min-w-0 flex-1 accent-accent"
            onChange={(e) => setDrag(Number(e.target.value) / 1000)}
            onPointerUp={commit}
            onKeyUp={commit}
            onBlur={commit}
          />
          <span className="w-11 text-right text-xs tabular-nums text-muted" aria-live="off">
            {Math.round(shown * 100)}%
          </span>
          <button type="button" className={iconBtn} onClick={props.onNextChapter} aria-label="Next chapter" title="Next chapter">
            »
          </button>
        </div>
      </footer>
    </>
  )
}
