import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, EmptyState, Notice, SegmentedControl } from '@/components/ui'
import { db } from '@/db/boundlessDb'
import { markBookUnread } from '@/db/repo'
import { useSettings } from '@/hooks/useSettings'
import StorageNudge from '@/pwa/StorageNudge'
import BookActionsDialog from '@/library/BookActionsDialog'
import BulkDeleteDialog from '@/library/BulkDeleteDialog'
import { formatBytes } from '@/library/formatBytes'
import RemoveFilesDialog from '@/library/RemoveFilesDialog'
import { BookGrid, BookList, Bookshelf, CurrentlyReadingShelf, type SelectionControls } from '@/library/BookViews'
import {
  candidatesFromFiles,
  candidatesFromFolderInput,
  pickFolder,
  supportsDirectoryPicker,
} from '@/library/folderImport'
import ImportPanel from '@/library/ImportPanel'
import { arrangeLibrary, collectTags, currentlyReading, leadingAuthors, type LibraryItem } from '@/library/shelves'
import { useFileDrop } from '@/library/useFileDrop'
import { useImporter } from '@/library/useImporter'
import { useProgressiveCount } from '@/library/useProgressiveCount'
import { SORT_GROUPS, SORT_LABELS } from '@/library/sortModes'
import { type LibrarySortMode, type LibraryViewMode } from '@/models/settings'

async function loadLibrary(): Promise<LibraryItem[]> {
  const [books, states, fileIds] = await Promise.all([
    db.books.toArray(),
    db.readingState.toArray(),
    db.bookFiles.toCollection().primaryKeys(),
  ])
  const stateById = new Map(states.map((s) => [s.bookId, s]))
  const withFile = new Set(fileIds)
  return books.map((book) => ({ book, state: stateById.get(book.id), hasFile: withFile.has(book.id) }))
}

const VIEW_OPTIONS: { value: LibraryViewMode; label: string }[] = [
  { value: 'grid', label: 'Grid' },
  { value: 'compact', label: 'Compact' },
  { value: 'list', label: 'List' },
  { value: 'bookshelf', label: 'Shelves' },
]

export default function LibraryScreen() {
  const items = useLiveQuery(loadLibrary, [])
  const { settings, update } = useSettings()
  const importer = useImporter()
  const fileInput = useRef<HTMLInputElement>(null)
  const folderInput = useRef<HTMLInputElement>(null)
  const searchInput = useRef<HTMLInputElement>(null)

  // The shuffle sort needs a seed: the same seed = the same order, a new seed (the dice button) reshuffles.
  // Picked once per visit so "Shuffle" gives a fresh order each time you come back to the library.
  const [shuffleSeed, setShuffleSeed] = useState(() => Math.floor(Math.random() * 2 ** 31))
  const [query, setQuery] = useState('')
  const [tag, setTag] = useState<string | null>(null)
  const [menuItem, setMenuItem] = useState<string | null>(null)
  // Select mode (delete many books at once).
  const [selecting, setSelecting] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  // A snapshot taken when the confirm dialog opens: the live library shrinks while books are being deleted,
  // and the dialog must keep showing what it was asked to delete.
  const [bulkDelete, setBulkDelete] = useState<{ items: LibraryItem[]; libraryCount: number } | null>(null)
  const [removeFiles, setRemoveFiles] = useState<LibraryItem[] | null>(null)
  const [deletedNotice, setDeletedNotice] = useState<string | null>(null)

  // / jumps to the search box (like the reader's / opens its search).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest('input, textarea, select, [contenteditable="true"], [role="dialog"]')) return
      if (!searchInput.current) return
      e.preventDefault()
      searchInput.current.focus()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const dragging = useFileDrop((collected) => void importer.start(collected))

  const all = useMemo(() => items ?? [], [items])
  const tags = useMemo(() => collectTags(all), [all])
  // If the collection you were filtering by disappears (last book removed from it), show everything again.
  const activeTag = tag && tags.some((t) => t.toLowerCase() === tag.toLowerCase()) ? tag : null
  const arranged = useMemo(
    () => arrangeLibrary(all, { query, tag: activeTag, sort: settings.librarySortMode, seed: shuffleSeed }),
    [all, query, activeTag, settings.librarySortMode, shuffleSeed],
  )
  // Show a long library a screenful at a time (3,000 cards at once makes search and view changes sluggish).
  const { count: shownCount, showMore, sentinel } = useProgressiveCount(
    arranged.length,
    `${query}|${activeTag}|${settings.librarySortMode}|${settings.libraryViewMode}|${shuffleSeed}`,
  )
  const shown = useMemo(() => {
    if (shownCount >= arranged.length) return arranged
    return settings.libraryViewMode === 'bookshelf' ? leadingAuthors(arranged, shownCount) : arranged.slice(0, shownCount)
  }, [arranged, shownCount, settings.libraryViewMode])
  const reading = useMemo(() => currentlyReading(all), [all])
  const filtering = query.trim() !== '' || activeTag !== null
  const menuTarget = menuItem ? all.find((i) => i.book.id === menuItem) : undefined

  // --- select mode ---
  // What is ticked, in library order. Derived from the live library, so a book that disappears (for example
  // removed by a sync) is never counted or deleted by mistake.
  const selectedItems = useMemo(() => all.filter((i) => selected.has(i.book.id)), [all, selected])
  const arrangedIds = useMemo(() => new Set(arranged.map((i) => i.book.id)), [arranged])
  // Ticked books that the current search/filter is hiding (they would still be deleted).
  const hiddenSelected = selectedItems.filter((i) => !arrangedIds.has(i.book.id)).length

  const exitSelecting = useCallback(() => {
    setSelecting(false)
    setSelected(new Set())
    setBulkDelete(null)
    setRemoveFiles(null)
  }, [])
  const closeBulkDelete = useCallback(() => setBulkDelete(null), [])
  const closeRemoveFiles = useCallback(() => setRemoveFiles(null), [])

  // Select mode only makes sense while there are books to select.
  const selectMode = selecting && all.length > 0
  const selectionControls: SelectionControls | undefined = selectMode
    ? {
        selected,
        onToggle: (item) =>
          setSelected((prev) => {
            const next = new Set(prev)
            if (!next.delete(item.book.id)) next.add(item.book.id)
            return next
          }),
        onToggleGroup: (group) =>
          setSelected((prev) => {
            const next = new Set(prev)
            if (group.every((i) => next.has(i.book.id))) group.forEach((i) => next.delete(i.book.id))
            else group.forEach((i) => next.add(i.book.id))
            return next
          }),
      }
    : undefined

  // Esc leaves select mode (when no dialog is open — the dialog handles its own Esc first).
  useEffect(() => {
    if (!selecting) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return
      const target = e.target instanceof Element ? e.target : null
      if (target?.closest('input, textarea, select, [role="dialog"]')) return
      exitSelecting()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [selecting, exitSelecting])

  async function addFolder() {
    if (supportsDirectoryPicker()) {
      try {
        const picked = await pickFolder()
        if (picked) await importer.start(picked)
      } catch {
        // Permission denied or similar: fall back to the classic folder input.
        folderInput.current?.click()
      }
    } else {
      folderInput.current?.click()
    }
  }

  const importing = importer.state.running

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-2xl font-semibold">
          Library
          {all.length > 0 && <span className="ml-2 text-sm font-normal text-muted">{all.length} {all.length === 1 ? 'book' : 'books'}</span>}
        </h1>
        <div className="flex flex-wrap gap-2">
          <input
            ref={fileInput}
            type="file"
            multiple
            hidden
            accept=".epub,.txt,.text,.pdf,application/epub+zip,text/plain,application/pdf"
            onChange={(e) => {
              if (e.target.files?.length) void importer.start(candidatesFromFiles(e.target.files))
              e.target.value = ''
            }}
            data-testid="add-books-input"
          />
          <input
            ref={(el) => {
              folderInput.current = el
              // `webkitdirectory` is not in React's types; set it on the element.
              el?.setAttribute('webkitdirectory', '')
            }}
            type="file"
            multiple
            hidden
            onChange={(e) => {
              if (e.target.files?.length) void importer.start(candidatesFromFolderInput(e.target.files))
              e.target.value = ''
            }}
            data-testid="add-folder-input"
          />
          <Button variant="primary" disabled={importing} onClick={() => fileInput.current?.click()}>
            Add books
          </Button>
          <Button disabled={importing} onClick={() => void addFolder()}>
            Add folder
          </Button>
          {all.length > 0 && !selectMode && (
            <Button
              onClick={() => {
                setDeletedNotice(null)
                setSelecting(true)
              }}
            >
              Select
            </Button>
          )}
        </div>
      </div>

      <ImportPanel state={importer.state} onCancel={importer.cancel} onDismiss={importer.dismiss} />

      <StorageNudge bookCount={all.length} />

      {deletedNotice && (
        <Notice tone="success">
          <div className="flex items-start justify-between gap-3">
            <span>{deletedNotice}</span>
            <Button onClick={() => setDeletedNotice(null)}>OK</Button>
          </div>
        </Notice>
      )}

      {selectMode && (
        <div
          role="toolbar"
          aria-label="Select books"
          className="sticky top-14 z-10 flex flex-wrap items-center gap-2 rounded-xl border border-accent bg-surface p-3 shadow md:top-2"
        >
          <span className="mr-auto text-sm font-medium" data-testid="select-count">
            {selectedItems.length} selected
            {hiddenSelected > 0 && <span className="font-normal text-muted"> ({hiddenSelected} hidden by the search or filter)</span>}
          </span>
          <Button disabled={arranged.length === 0 || arranged.every((i) => selected.has(i.book.id))} onClick={() => setSelected(new Set(arranged.map((i) => i.book.id)))}>
            Select all {arranged.length}
          </Button>
          <Button disabled={selectedItems.length === 0} onClick={() => setSelected(new Set())}>
            Clear
          </Button>
          <Button
            disabled={selectedItems.length === 0}
            title="Free up space on this device but keep the books, progress and bookmarks"
            onClick={() => setRemoveFiles(selectedItems)}
          >
            Remove files…
          </Button>
          <Button
            variant="danger"
            disabled={selectedItems.length === 0}
            onClick={() => setBulkDelete({ items: selectedItems, libraryCount: all.length })}
          >
            Delete…
          </Button>
          <Button onClick={exitSelecting}>Done</Button>
        </div>
      )}

      {items !== undefined && all.length === 0 ? (
        <EmptyState icon="📚" title="Your library is empty">
          Use <strong>Add books</strong> or <strong>Add folder</strong> — or just drag EPUB, TXT and PDF files (or a whole folder) onto this page. For
          folders laid out as <em>Author / Series / Title</em>, authors and series are picked up automatically. You can also{' '}
          <Link to="/settings/backup" className="text-accent underline">
            restore a backup
          </Link>{' '}
          to bring back your library details.
        </EmptyState>
      ) : (
        items !== undefined && (
          <>
            <div className="flex flex-wrap items-center gap-3">
              <input
                ref={searchInput}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape' && query) {
                    e.preventDefault()
                    setQuery('')
                  }
                }}
                placeholder="Search title, author or series…"
                aria-label="Search the library"
                className="min-w-0 flex-1 basis-56 rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none focus:border-accent"
              />
              <label className="flex items-center gap-2 text-sm">
                <span className="text-muted">Sort</span>
                <select
                  value={settings.librarySortMode}
                  onChange={(e) => {
                    const mode = e.target.value as LibrarySortMode
                    if (mode === 'random') setShuffleSeed(Math.floor(Math.random() * 2 ** 31))
                    void update({ librarySortMode: mode })
                  }}
                  className="rounded-lg border border-border bg-surface px-2 py-2 text-sm"
                  disabled={settings.libraryViewMode === 'bookshelf'}
                  title={settings.libraryViewMode === 'bookshelf' ? 'Shelves are always Author → Series → book number' : undefined}
                >
                  {SORT_GROUPS.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.modes.map((m) => (
                        <option key={m} value={m}>
                          {SORT_LABELS[m]}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              {settings.librarySortMode === 'random' && settings.libraryViewMode !== 'bookshelf' && (
                <Button aria-label="Shuffle again" title="Shuffle again" onClick={() => setShuffleSeed(Math.floor(Math.random() * 2 ** 31))}>
                  🎲 Shuffle again
                </Button>
              )}
              <SegmentedControl
                label="Library view"
                value={settings.libraryViewMode}
                options={VIEW_OPTIONS}
                onChange={(libraryViewMode) => void update({ libraryViewMode })}
              />
            </div>

            {tags.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Collections">
                <TagChip label="All" active={activeTag === null} onClick={() => setTag(null)} />
                {tags.map((t) => (
                  <TagChip key={t} label={t} active={activeTag?.toLowerCase() === t.toLowerCase()} onClick={() => setTag(t)} />
                ))}
              </div>
            )}

            {!filtering && !selectMode && (
              <CurrentlyReadingShelf items={reading} onMarkUnread={(item) => void markBookUnread(db, item.book.id)} />
            )}

            {arranged.length === 0 ? (
              <EmptyState icon="🔎" title="No books match">
                Nothing matches {query.trim() ? <>“{query.trim()}”</> : 'this filter'}
                {activeTag ? <> in “{activeTag}”</> : null}.
              </EmptyState>
            ) : settings.libraryViewMode === 'bookshelf' ? (
              <Bookshelf items={shown} onMenu={(i) => setMenuItem(i.book.id)} selection={selectionControls} />
            ) : settings.libraryViewMode === 'list' ? (
              <BookList items={shown} onMenu={(i) => setMenuItem(i.book.id)} selection={selectionControls} />
            ) : (
              <BookGrid
                items={shown}
                compact={settings.libraryViewMode === 'compact'}
                onMenu={(i) => setMenuItem(i.book.id)}
                selection={selectionControls}
              />
            )}

            {shown.length < arranged.length && (
              <div ref={sentinel} className="flex flex-col items-center gap-2 py-4 text-sm text-muted" data-testid="show-more">
                <span>
                  Showing {shown.length.toLocaleString()} of {arranged.length.toLocaleString()}
                </span>
                <Button onClick={showMore}>Show more</Button>
              </div>
            )}
          </>
        )
      )}

      {menuTarget && <BookActionsDialog key={menuTarget.book.id} item={menuTarget} allTags={tags} onClose={() => setMenuItem(null)} />}

      {removeFiles && (
        <RemoveFilesDialog
          items={removeFiles}
          onClose={closeRemoveFiles}
          onRemoved={({ removed, bytes }) => {
            exitSelecting()
            setDeletedNotice(
              `Removed ${removed} ${removed === 1 ? 'file' : 'files'} from this device (freed ${formatBytes(bytes)}). The books are still in your library.`,
            )
          }}
        />
      )}

      {bulkDelete && (
        <BulkDeleteDialog
          items={bulkDelete.items}
          libraryCount={bulkDelete.libraryCount}
          onClose={closeBulkDelete}
          onDeleted={(count) => {
            exitSelecting()
            setDeletedNotice(`Deleted ${count} ${count === 1 ? 'book' : 'books'}.`)
          }}
        />
      )}

      {dragging && (
        <div
          className="pointer-events-none fixed inset-0 z-50 grid place-items-center border-4 border-dashed border-accent bg-bg/80 text-center"
          data-testid="drop-overlay"
        >
          <div>
            <div className="text-5xl" aria-hidden>
              📥
            </div>
            <p className="mt-2 font-serif text-xl font-semibold">Drop books or folders to add them</p>
            <p className="text-sm text-muted">EPUB, TXT and PDF</p>
          </div>
        </div>
      )}
    </div>
  )
}

function TagChip({ label, active, onClick }: { label: string; active: boolean; onClick(): void }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`shrink-0 rounded-full border px-3 py-1 text-sm ${
        active ? 'border-accent bg-accent font-semibold text-accent-contrast' : 'border-border bg-surface text-text hover:bg-panel'
      }`}
    >
      {label}
    </button>
  )
}
