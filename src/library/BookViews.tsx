import { Link } from 'react-router-dom'
import BookCover from './BookCover'
import { formatSeriesOrder } from './metadata'
import { groupByAuthor, progressOf, type LibraryItem } from './shelves'

/**
 * The four ways to look at the library. All of them are plain components that take the (already
 * filtered and sorted) items and report clicks, so they can be tested without a database.
 */

export interface ViewActions {
  /** Opens the ⋯ menu for a book. */
  onMenu(item: LibraryItem): void
}

const readHref = (id: string) => `/read/${encodeURIComponent(id)}`

function MenuButton({ item, onMenu, className = '' }: { item: LibraryItem; onMenu(item: LibraryItem): void; className?: string }) {
  return (
    <button
      type="button"
      aria-label={`Actions for ${item.book.title}`}
      onClick={() => onMenu(item)}
      className={`grid size-8 place-items-center rounded-full bg-bg/85 text-lg leading-none text-text shadow hover:bg-bg ${className}`}
    >
      ⋯
    </button>
  )
}

function ProgressBar({ item }: { item: LibraryItem }) {
  return (
    <div className="h-1 overflow-hidden rounded-full bg-panel" aria-hidden>
      <div className="h-full bg-accent" style={{ width: `${Math.round(progressOf(item) * 100)}%` }} />
    </div>
  )
}

function SeriesBadge({ index }: { index: number | undefined }) {
  const label = formatSeriesOrder(index)
  if (!label) return null
  return (
    <span className="absolute left-1.5 top-1.5 rounded-md bg-accent px-1.5 py-0.5 text-[11px] font-bold text-accent-contrast shadow" data-testid="series-badge">
      {label}
    </span>
  )
}

function FileMissing({ item }: { item: LibraryItem }) {
  return item.hasFile ? null : <div className="text-[10px] font-medium text-danger">File missing — add it again</div>
}

// ---------------------------------------------------------------- grid / compact

export function BookGrid({ items, compact = false, onMenu }: ViewActions & { items: LibraryItem[]; compact?: boolean }) {
  return (
    <ul
      className={
        compact
          ? 'grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8'
          : 'grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5'
      }
      data-testid={compact ? 'view-compact' : 'view-grid'}
    >
      {items.map((item) => (
        <li key={item.book.id} className="relative">
          <Link
            to={readHref(item.book.id)}
            className="group flex h-full flex-col overflow-hidden rounded-xl border border-border bg-surface hover:border-accent"
          >
            <div className="relative aspect-[2/3] overflow-hidden bg-panel">
              <BookCover bookId={item.book.id} title={item.book.title} />
              <SeriesBadge index={item.book.seriesIndex} />
            </div>
            <div className={`flex flex-1 flex-col gap-1 ${compact ? 'p-2' : 'p-3'}`}>
              <div className={`line-clamp-2 font-semibold group-hover:text-accent ${compact ? 'text-xs' : 'text-sm'}`}>{item.book.title}</div>
              {!compact && item.book.author && <div className="truncate text-xs text-muted">{item.book.author}</div>}
              {!compact && item.book.series && <div className="truncate text-xs text-muted">{item.book.series}</div>}
              {!compact && item.book.tags.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {item.book.tags.map((tag) => (
                    <span key={tag} className="rounded-full bg-panel px-2 py-0.5 text-[10px] text-muted">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
              <div className="mt-auto space-y-1 pt-2">
                <FileMissing item={item} />
                <ProgressBar item={item} />
              </div>
            </div>
          </Link>
          <MenuButton item={item} onMenu={onMenu} className="absolute right-1.5 top-1.5" />
        </li>
      ))}
    </ul>
  )
}

// ------------------------------------------------------------------------- list

export function BookList({ items, onMenu }: ViewActions & { items: LibraryItem[] }) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface" data-testid="view-list">
      {items.map((item) => {
        const order = formatSeriesOrder(item.book.seriesIndex)
        return (
          <li key={item.book.id} className="flex items-center gap-3 p-2 pr-3 hover:bg-panel/60">
            <Link to={readHref(item.book.id)} className="group flex min-w-0 flex-1 items-center gap-3">
              <div className="h-16 w-11 shrink-0 overflow-hidden rounded-md border border-border bg-panel">
                <BookCover bookId={item.book.id} title={item.book.title} className="p-1 text-[8px]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold group-hover:text-accent">{item.book.title}</div>
                <div className="truncate text-xs text-muted">
                  {[item.book.author, item.book.series ? `${item.book.series}${order ? ` ${order}` : ''}` : order]
                    .filter(Boolean)
                    .join(' · ') || 'No author'}
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <div className="w-24 max-w-[40%] flex-none">
                    <ProgressBar item={item} />
                  </div>
                  <span className="text-[10px] tabular-nums text-muted">{Math.round(progressOf(item) * 100)}%</span>
                  {item.book.tags.slice(0, 3).map((tag) => (
                    <span key={tag} className="hidden rounded-full bg-panel px-2 py-0.5 text-[10px] text-muted sm:inline">
                      {tag}
                    </span>
                  ))}
                  <FileMissing item={item} />
                </div>
              </div>
            </Link>
            <MenuButton item={item} onMenu={onMenu} className="border border-border" />
          </li>
        )
      })}
    </ul>
  )
}

// -------------------------------------------------------------------- bookshelf

function ShelfRow({ items, onMenu }: ViewActions & { items: LibraryItem[] }) {
  return (
    <ul className="flex gap-3 overflow-x-auto pb-2">
      {items.map((item) => (
        <li key={item.book.id} className="relative w-28 shrink-0 sm:w-32">
          <Link to={readHref(item.book.id)} className="group block">
            <div className="relative aspect-[2/3] overflow-hidden rounded-lg border border-border bg-panel group-hover:border-accent">
              <BookCover bookId={item.book.id} title={item.book.title} />
              <SeriesBadge index={item.book.seriesIndex} />
            </div>
            <div className="mt-1 line-clamp-2 text-xs font-medium group-hover:text-accent">{item.book.title}</div>
            <div className="mt-1">
              <ProgressBar item={item} />
            </div>
          </Link>
          <MenuButton item={item} onMenu={onMenu} className="absolute right-1 top-1 size-7 text-base" />
        </li>
      ))}
    </ul>
  )
}

/** Author → Series shelves, each series in reading order with `#N` badges. */
export function Bookshelf({ items, onMenu }: ViewActions & { items: LibraryItem[] }) {
  const shelves = groupByAuthor(items)
  return (
    <div className="space-y-8" data-testid="view-bookshelf">
      {shelves.map((author) => (
        <section key={author.author} aria-label={author.author}>
          <h2 className="mb-2 flex items-baseline gap-2 font-serif text-xl font-semibold">
            {author.author}
            <span className="text-xs font-normal text-muted">
              {author.count} {author.count === 1 ? 'book' : 'books'}
            </span>
          </h2>
          <div className="space-y-4">
            {author.series.map((series) => (
              <div key={series.label}>
                <h3 className="mb-1.5 text-sm font-semibold text-muted">
                  {series.label}
                  {!series.isStandalone && <span className="ml-2 text-xs font-normal">({series.items.length})</span>}
                </h3>
                <ShelfRow items={series.items} onMenu={onMenu} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}

// ------------------------------------------------------------ currently reading

export function CurrentlyReadingShelf({ items, onMarkUnread }: { items: LibraryItem[]; onMarkUnread(item: LibraryItem): void }) {
  if (items.length === 0) return null
  return (
    <section aria-label="Currently reading" data-testid="currently-reading">
      <h2 className="mb-2 font-serif text-lg font-semibold">Currently reading</h2>
      <ul className="flex gap-3 overflow-x-auto pb-2">
        {items.map((item) => (
          <li key={item.book.id} className="relative w-24 shrink-0 sm:w-28">
            <Link to={readHref(item.book.id)} className="group block">
              <div className="relative aspect-[2/3] overflow-hidden rounded-lg border border-border bg-panel group-hover:border-accent">
                <BookCover bookId={item.book.id} title={item.book.title} />
                <SeriesBadge index={item.book.seriesIndex} />
              </div>
              <div className="mt-1 line-clamp-1 text-xs font-medium group-hover:text-accent">{item.book.title}</div>
              <div className="mt-1 flex items-center gap-1.5">
                <div className="flex-1">
                  <ProgressBar item={item} />
                </div>
                <span className="text-[10px] tabular-nums text-muted">{Math.round(progressOf(item) * 100)}%</span>
              </div>
            </Link>
            <button
              type="button"
              aria-label={`Mark ${item.book.title} as unread`}
              title="Mark as unread"
              onClick={() => onMarkUnread(item)}
              className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-bg/85 text-xs shadow hover:bg-bg"
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
