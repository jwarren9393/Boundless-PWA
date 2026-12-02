import { useState } from 'react'
import { sortBookmarks } from '@/db/repo'
import type { Bookmark } from '@/models/book'
import Sheet from './Sheet'
import { currentContentsIndex, type ContentsItem } from './contents'
import type { ReaderPosition } from './types'

interface Props {
  items: ContentsItem[]
  currentChapter: number
  bookmarks: readonly Bookmark[]
  chapterTitle(i: number): string | undefined
  /** "page" for PDFs, "chapter" for everything else (used in labels). */
  unitLabel: 'chapter' | 'page'
  initialTab?: 'contents' | 'bookmarks'
  onJump(target: ReaderPosition & { anchor?: string }): void
  onRemoveBookmark(id: string): void
  onClose(): void
}

export default function ContentsSheet({
  items,
  currentChapter,
  bookmarks,
  chapterTitle,
  unitLabel,
  initialTab = 'contents',
  onJump,
  onRemoveBookmark,
  onClose,
}: Props) {
  const [tab, setTab] = useState<'contents' | 'bookmarks'>(initialTab)
  const current = currentContentsIndex(items, currentChapter)
  const sorted = sortBookmarks(bookmarks)

  return (
    <Sheet title={tab === 'contents' ? 'Contents' : 'Bookmarks'} onClose={onClose}>
      <div role="tablist" className="sticky top-0 z-10 flex border-b border-border bg-surface">
        {(['contents', 'bookmarks'] as const).map((t) => (
          <button
            key={t}
            role="tab"
            type="button"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`flex-1 px-4 py-2.5 text-sm font-medium ${tab === t ? 'border-b-2 border-accent text-accent' : 'text-muted'}`}
          >
            {t === 'contents' ? 'Contents' : `Bookmarks (${bookmarks.length})`}
          </button>
        ))}
      </div>

      {tab === 'contents' ? (
        items.length === 0 ? (
          <p className="p-4 text-sm text-muted">This book has no table of contents.</p>
        ) : (
          <ul>
            {items.map((item, i) => (
              <li key={`${i}-${item.chapterIndex}-${item.anchor ?? ''}`}>
                <button
                  type="button"
                  aria-current={i === current ? 'true' : undefined}
                  onClick={() => onJump({ chapterIndex: item.chapterIndex, charOffset: 0, anchor: item.anchor })}
                  className={`block w-full border-b border-border/50 py-2.5 pr-4 text-left text-sm hover:bg-panel ${
                    i === current ? 'bg-panel font-semibold text-accent' : ''
                  }`}
                  style={{ paddingLeft: `${1 + item.depth * 1.1}rem` }}
                >
                  {item.title}
                </button>
              </li>
            ))}
          </ul>
        )
      ) : sorted.length === 0 ? (
        <p className="p-4 text-sm text-muted">
          No bookmarks yet. Use the bookmark button in the top bar to mark the page you are on.
        </p>
      ) : (
        <ul>
          {sorted.map((b) => (
            <li key={b.id} className="flex items-stretch border-b border-border/50">
              <button
                type="button"
                onClick={() => onJump({ chapterIndex: b.chapterIndex, charOffset: b.charOffset })}
                className="min-w-0 flex-1 px-4 py-2.5 text-left hover:bg-panel"
              >
                <div className="truncate text-xs text-muted">
                  {chapterTitle(b.chapterIndex) ?? (unitLabel === 'page' ? `Page ${b.chapterIndex + 1}` : `Section ${b.chapterIndex + 1}`)}
                </div>
                <div className="line-clamp-2 text-sm">{b.label ?? 'Bookmark'}</div>
              </button>
              <button
                type="button"
                onClick={() => onRemoveBookmark(b.id)}
                aria-label="Delete bookmark"
                className="px-4 text-muted hover:text-danger"
              >
                ✕
              </button>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
