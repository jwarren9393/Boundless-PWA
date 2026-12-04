import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/boundlessDb'
import { addBookmark, getReadingState, loadSettings, removeBookmark, saveReadingPosition, updateSettings } from '@/db/repo'
import DictionarySheet from '@/dictionary/DictionarySheet'
import { lookupWord } from '@/dictionary/lookup'
import type { BookRecord, Bookmark, ReadingState } from '@/models/book'
import { FONT_SIZE_RANGE, type ReaderDefaults } from '@/models/settings'
import { chapterText } from '@/reader/chapter'
import { buildContentsItems } from '@/reader/contents'
import ContentsSheet from '@/reader/ContentsSheet'
import { describeOpenError, openBook } from '@/reader/openBook'
import { computeProgress, positionForProgress } from '@/reader/progress'
import ReaderChrome from '@/reader/ReaderChrome'
import SearchSheet from '@/reader/SearchSheet'
import SelectionLookup from '@/reader/SelectionLookup'
import ShortcutsSheet from '@/reader/ShortcutsSheet'
import { useReaderSelection } from '@/reader/useReaderSelection'
import type { SearchMatch } from '@/reader/search'
import type { TextPageInfo, TextReaderHandle } from '@/reader/TextReader'
import TypographySheet from '@/reader/TypographySheet'
import type { BookSource, SearchableBook } from '@/reader/types'
import { useBookIndex } from '@/reader/useBookIndex'
import { ensureFont, useInitialFontReady } from '@/reader/fonts'
import { readerCssVars } from '@/reader/typography'
import { readerThemeKind } from '@/theme/themes'

// The reader engines are separate chunks: the library never downloads them.
const TextReader = lazy(() => import('@/reader/TextReader'))
const PdfReader = lazy(() => import('@/reader/PdfReader'))

type Phase =
  | { status: 'loading' }
  | { status: 'no-book' }
  | { status: 'no-file'; book: BookRecord }
  | { status: 'error'; book: BookRecord; message: string }
  | { status: 'ready'; book: BookRecord; source: BookSource; state: ReadingState }

/**
 * Saves a reader-setting change. A new font is loaded first, so the page layout is never measured with a stand-in
 * font that is about to be swapped out (that would put the page count out and could shift your place).
 */
async function changeReaderSettings(patch: Partial<ReaderDefaults>): Promise<void> {
  if (patch.fontFamily) await ensureFont(patch.fontFamily)
  await updateSettings(db, { reader: patch })
}

/** Loads the book + its file + where you left off, then hands over to the reader. */
export default function ReaderScreen() {
  const { bookId = '' } = useParams()
  const id = decodeURIComponent(bookId)
  return <ReaderLoader key={id} id={id} />
}

function ReaderLoader({ id }: { id: string }) {
  const [phase, setPhase] = useState<Phase>({ status: 'loading' })
  const settings = useLiveQuery(() => loadSettings(db), [])
  // A bundled font is loaded before the first page is drawn, so pages are measured with the real font.
  const fontReady = useInitialFontReady(settings?.reader.fontFamily)

  useEffect(() => {
    let cancelled = false
    let opened: BookSource | undefined
    void (async () => {
      const book = await db.books.get(id)
      if (cancelled) return
      if (!book) return setPhase({ status: 'no-book' })
      const [file, state] = await Promise.all([db.bookFiles.get(id), getReadingState(db, id)])
      if (cancelled) return
      if (!file) return setPhase({ status: 'no-file', book })
      try {
        const source = await openBook(file.blob, book.format)
        if (cancelled) {
          source.dispose()
          return
        }
        opened = source
        setPhase({ status: 'ready', book, source, state })
      } catch (e) {
        if (!cancelled) setPhase({ status: 'error', book, message: describeOpenError(e) })
      }
    })()
    return () => {
      cancelled = true
      opened?.dispose()
    }
  }, [id])

  if (phase.status === 'ready' && settings && fontReady) {
    return <ReaderSession book={phase.book} source={phase.source} state={phase.state} reader={settings.reader} />
  }
  if (phase.status === 'no-book') {
    return <Notice title="Book not found" body="This book is not in your library any more." />
  }
  if (phase.status === 'no-file') {
    return (
      <Notice
        title={phase.book.title}
        body="The book file is not on this device (for example after restoring a backup on a new device, or after removing files to free up space). Add the same file again from the Library and your progress and bookmarks will reattach automatically."
      />
    )
  }
  if (phase.status === 'error') {
    return <Notice title={phase.book.title} body={phase.message} />
  }
  return (
    <div className="reader-root" data-reader-theme={settings?.reader.theme ?? 'sepia'}>
      <div className="grid h-full place-items-center text-sm text-muted" role="status">
        Opening book…
      </div>
    </div>
  )
}

function Notice({ title, body }: { title: string; body: string }) {
  return (
    <div className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-3 p-6 text-center">
      <h1 className="font-serif text-2xl font-semibold">{title}</h1>
      <p className="text-sm text-muted">{body}</p>
      <Link to="/" className="text-accent underline">
        Back to library
      </Link>
    </div>
  )
}

// ------------------------------------------------------------------------------------------

type SheetName = 'contents' | 'search' | 'appearance' | 'dictionary' | 'shortcuts' | null

/** Full screen on / off (browsers only allow it from a key press or click, which is exactly when this runs). */
function toggleFullscreen() {
  if (document.fullscreenElement) void document.exitFullscreen?.()
  else void document.documentElement.requestFullscreen?.().catch(() => undefined)
}

/** The page area of the text reader (where a word selection offers "Look up"). */
const readerPage = () => document.querySelector('.reader-cols')
const lookup = (term: string) => lookupWord(db, term)

const SAVE_DELAY_MS = 700

function ReaderSession({
  book,
  source,
  state,
  reader,
}: {
  book: BookRecord
  source: BookSource
  state: ReadingState
  reader: ReaderDefaults
}) {
  const navigate = useNavigate()
  const handle = useRef<TextReaderHandle>(null)
  const isPdf = source.kind === 'pdf'
  const unit = isPdf ? 'page' : 'chapter'
  const chapterCount = isPdf ? source.pageCount : source.chapterCount

  const [chrome, setChrome] = useState(false)
  const [sheet, setSheet] = useState<SheetName>(null)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [pos, setPos] = useState<TextPageInfo | null>(null)
  const [bookmarks, setBookmarks] = useState<Bookmark[]>(state.bookmarks)
  const [searchQuery, setSearchQuery] = useState('')
  const [lookupTerm, setLookupTerm] = useState('')
  const selection = useReaderSelection(readerPage)
  const initial = useMemo(
    () => ({
      chapterIndex: Math.min(Math.max(0, state.chapterIndex), Math.max(0, chapterCount - 1)),
      charOffset: state.charOffset,
    }),
    [state.chapterIndex, state.charOffset, chapterCount],
  )

  // Chapter lengths measured in the background (text books only) → overall progress.
  const lengths = useBookIndex(source.kind === 'text' ? source : null, initial.chapterIndex, ready)
  const lengthsRef = useRef(lengths)
  useEffect(() => {
    lengthsRef.current = lengths
  }, [lengths])

  const progressWith = useCallback(
    (known: readonly (number | undefined)[], p: { chapterIndex: number; charOffset: number; chapterLength: number }): number => {
      if (source.kind === 'pdf') return source.pageCount <= 1 ? 1 : p.chapterIndex / (source.pageCount - 1)
      const merged = known.length === chapterCount ? known.slice() : new Array(chapterCount).fill(undefined)
      merged[p.chapterIndex] = p.chapterLength
      return computeProgress(merged, p.chapterIndex, p.charOffset)
    },
    [source, chapterCount],
  )
  const progressFor = useCallback((p: TextPageInfo) => progressWith(lengthsRef.current, p), [progressWith])

  const progress = pos ? progressWith(lengths, pos) : state.progress

  // ---- saving where you are (debounced; also flushed when you leave) ----
  const pendingSave = useRef<{ chapterIndex: number; charOffset: number; progress: number } | null>(null)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const flushSave = useCallback(() => {
    clearTimeout(saveTimer.current)
    const p = pendingSave.current
    pendingSave.current = null
    if (p) void saveReadingPosition(db, book.id, p)
  }, [book.id])

  const onPosition = useCallback(
    (info: TextPageInfo) => {
      setPos(info)
      pendingSave.current = { chapterIndex: info.chapterIndex, charOffset: info.charOffset, progress: progressFor(info) }
      clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(flushSave, SAVE_DELAY_MS)
    },
    [flushSave, progressFor],
  )

  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === 'hidden') flushSave()
    }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flushSave)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flushSave)
      flushSave()
    }
  }, [flushSave])

  // ---- navigation helpers ----
  const jump = useCallback(
    async (target: { chapterIndex: number; charOffset: number; anchor?: string }, highlightLength?: number) => {
      let offset = target.charOffset
      if (source.kind === 'text' && target.anchor) {
        const chapter = await source.getChapter(target.chapterIndex)
        offset = chapter.anchors[target.anchor] ?? 0
      }
      handle.current?.goTo({ chapterIndex: target.chapterIndex, charOffset: offset }, highlightLength)
      setSheet(null)
      setChrome(false)
    },
    [source],
  )

  const stepChapter = useCallback(
    (delta: 1 | -1) => {
      if (!pos) return
      if (isPdf) return void handle.current?.goTo({ chapterIndex: pos.chapterIndex + delta, charOffset: 0 })
      // "Previous" first returns to the start of the current chapter, like most readers.
      const atStart = pos.charOffset <= 0
      const chapterIndex = delta < 0 && !atStart ? pos.chapterIndex : pos.chapterIndex + delta
      handle.current?.goTo({ chapterIndex: Math.min(Math.max(0, chapterIndex), chapterCount - 1), charOffset: 0 })
    },
    [pos, isPdf, chapterCount],
  )

  const scrub = useCallback(
    (p: number) => {
      if (source.kind === 'pdf') {
        return void handle.current?.goTo({ chapterIndex: Math.round(p * Math.max(0, source.pageCount - 1)), charOffset: 0 })
      }
      const lens = lengthsRef.current.length === chapterCount ? lengthsRef.current : new Array(chapterCount).fill(undefined)
      handle.current?.goTo(positionForProgress(lens, p))
    },
    [source, chapterCount],
  )

  // ---- bookmarks ----
  const bookmarkedHere = useMemo(
    () =>
      pos
        ? bookmarks.filter((b) => b.chapterIndex === pos.chapterIndex && b.charOffset >= pos.charOffset && b.charOffset < pos.endOffset)
        : [],
    [bookmarks, pos],
  )

  const toggleBookmark = useCallback(async () => {
    if (!pos) return
    if (bookmarkedHere.length > 0) {
      let next: ReadingState | undefined
      for (const b of bookmarkedHere) next = await removeBookmark(db, book.id, b.id)
      if (next) setBookmarks(next.bookmarks)
      return
    }
    let label: string | undefined
    if (source.kind === 'text') {
      const chapter = await source.getChapter(pos.chapterIndex)
      label = chapterText(chapter).slice(pos.charOffset, pos.charOffset + 90).replace(/\s+/g, ' ').trim() || source.chapterTitle(pos.chapterIndex)
    } else {
      label = `Page ${pos.chapterIndex + 1}`
    }
    const next = await addBookmark(db, book.id, { chapterIndex: pos.chapterIndex, charOffset: pos.charOffset, label })
    setBookmarks(next.bookmarks)
  }, [pos, bookmarkedHere, book.id, source])

  const deleteBookmark = useCallback(
    async (bookmarkId: string) => {
      const next = await removeBookmark(db, book.id, bookmarkId)
      setBookmarks(next.bookmarks)
    },
    [book.id],
  )

  // ---- search ----
  const searchable: SearchableBook = useMemo(() => {
    const cache = new Map<number, string>()
    return {
      chapterCount,
      async getText(i: number) {
        const hit = cache.get(i)
        if (hit !== undefined) return hit
        const text = source.kind === 'pdf' ? await source.getPageText(i) : chapterText(await source.getChapter(i))
        cache.set(i, text)
        return text
      },
    }
  }, [source, chapterCount])

  const chapterTitle = useCallback(
    (i: number) => (source.kind === 'pdf' ? undefined : source.chapterTitle(i)),
    [source],
  )
  const contentsItems = useMemo(
    () =>
      source.kind === 'pdf'
        ? buildContentsItems(source.outline, source.pageCount, () => undefined, 'Page')
        : buildContentsItems(source.toc, source.chapterCount, (i) => source.chapterTitle(i)),
    [source],
  )

  const openDictionary = useCallback((term = '') => {
    setLookupTerm(term)
    setSheet('dictionary')
    setChrome(false)
  }, [])

  // ---- keyboard ----
  const fontSize = reader.fontSize
  const changeFontSize = useCallback(
    (delta: number) => {
      const next = Math.min(FONT_SIZE_RANGE.max, Math.max(FONT_SIZE_RANGE.min, fontSize + delta * FONT_SIZE_RANGE.step))
      if (next !== fontSize) void updateSettings(db, { reader: { fontSize: next } })
    },
    [fontSize],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null
      if (e.altKey || target?.closest('input, textarea, select, [contenteditable="true"]')) return
      const mod = e.ctrlKey || e.metaKey
      if (mod && e.key.toLowerCase() === 'f') {
        e.preventDefault()
        setSheet('search')
        return
      }
      if (mod) return
      if (sheet) return // sheets handle their own keys (Esc closes)
      switch (e.key) {
        case 'ArrowRight':
        case 'PageDown':
          handle.current?.next()
          break
        case 'ArrowLeft':
        case 'PageUp':
          handle.current?.prev()
          break
        case ' ':
          if (e.shiftKey) handle.current?.prev()
          else handle.current?.next()
          break
        case 'Home':
          handle.current?.goTo({ chapterIndex: 0, charOffset: 0 })
          break
        case 'm':
        case 'M':
          setChrome((c) => !c)
          break
        case 'b':
        case 'B':
          void toggleBookmark()
          break
        case 't':
        case 'T':
          setSheet('contents')
          break
        case '/':
          e.preventDefault()
          setSheet('search')
          break
        case 'd':
        case 'D':
          openDictionary(selection)
          break
        case ']':
          stepChapter(1)
          break
        case '[':
          stepChapter(-1)
          break
        case '+':
        case '=':
          if (!isPdf) changeFontSize(1)
          break
        case '-':
          if (!isPdf) changeFontSize(-1)
          break
        case 'f':
        case 'F':
          toggleFullscreen()
          break
        case '?':
          setSheet('shortcuts')
          setChrome(false)
          break
        case 'Escape':
          setChrome(false)
          break
        default:
          return
      }
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [sheet, toggleBookmark, openDictionary, selection, stepChapter, changeFontSize, isPdf])

  const goBack = () => {
    flushSave()
    navigate('/')
  }

  const percent = Math.round(progress * 100)
  const currentTitle = pos && source.kind === 'text' ? source.chapterTitle(pos.chapterIndex) : undefined
  const chapterLabel = isPdf ? (pos ? `Page ${pos.chapterIndex + 1} of ${chapterCount}` : undefined) : currentTitle
  const onToggleChrome = useCallback(() => {
    setChrome((c) => !c)
  }, [])
  const onReaderError = useCallback((message: string) => setError(message), [])
  const onReady = useCallback(() => setReady(true), [])

  return (
    <div
      className="reader-root"
      data-reader-theme={reader.theme}
      data-reader-kind={readerThemeKind(reader.theme)}
      style={readerCssVars(reader)}
      data-testid="reader-root"
    >
      <Suspense fallback={null}>
        {source.kind === 'text' ? (
          <TextReader
            source={source}
            initial={initial}
            typography={reader}
            onPosition={onPosition}
            onToggleChrome={onToggleChrome}
            chromeOpen={chrome}
            onReady={onReady}
            onError={onReaderError}
            controlRef={handle}
          />
        ) : (
          <PdfReader
            source={source}
            initial={initial}
            onPosition={onPosition}
            onToggleChrome={onToggleChrome}
            chromeOpen={chrome}
            onReady={onReady}
            onError={onReaderError}
            controlRef={handle}
          />
        )}
      </Suspense>

      {/* Quiet status line in the reserved bottom margin (part of the fixed layout, not the menus). */}
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 flex justify-between gap-4 px-6 text-xs text-muted"
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom, 0px) + 14px)' }}
        aria-hidden
      >
        <span className="truncate">{isPdf ? (pos ? `Page ${pos.chapterIndex + 1} / ${chapterCount}` : '') : (currentTitle ?? '')}</span>
        <span className="tabular-nums">{percent}%</span>
      </div>

      {!ready && !error && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-bg text-sm text-muted" role="status">
          Opening “{book.title}”…
        </div>
      )}
      {error && (
        <div className="absolute inset-0 z-20 grid place-items-center bg-bg p-6 text-center" role="alert">
          <div className="space-y-3">
            <p className="text-danger">{error}</p>
            <Link to="/" className="text-accent underline">
              Back to library
            </Link>
          </div>
        </div>
      )}

      <ReaderChrome
        visible={chrome}
        title={book.title}
        chapterLabel={chapterLabel}
        progress={progress}
        bookmarked={bookmarkedHere.length > 0}
        canSearch={ready}
        onBack={goBack}
        onContents={() => setSheet('contents')}
        onSearch={() => setSheet('search')}
        onDictionary={() => openDictionary(selection)}
        onAppearance={() => setSheet('appearance')}
        onToggleBookmark={() => void toggleBookmark()}
        onScrub={scrub}
        onPrevChapter={() => stepChapter(-1)}
        onNextChapter={() => stepChapter(1)}
      />

      {!sheet && <SelectionLookup text={selection} onLookup={openDictionary} />}

      {sheet === 'dictionary' && <DictionarySheet key={lookupTerm} initialTerm={lookupTerm} lookup={lookup} onClose={() => setSheet(null)} />}
      {sheet === 'contents' && (
        <ContentsSheet
          items={contentsItems}
          currentChapter={pos?.chapterIndex ?? initial.chapterIndex}
          bookmarks={bookmarks}
          chapterTitle={chapterTitle}
          unitLabel={unit}
          onJump={(t) => void jump(t)}
          onRemoveBookmark={(bid) => void deleteBookmark(bid)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'search' && (
        <SearchSheet
          book={searchable}
          chapterTitle={chapterTitle}
          unitLabel={unit}
          initialQuery={searchQuery}
          onQueryChange={setSearchQuery}
          onJump={(m: SearchMatch, len) => void jump({ chapterIndex: m.chapterIndex, charOffset: m.charOffset }, isPdf ? undefined : len)}
          onClose={() => setSheet(null)}
        />
      )}
      {sheet === 'shortcuts' && <ShortcutsSheet onClose={() => setSheet(null)} />}
      {sheet === 'appearance' && (
        <TypographySheet
          reader={reader}
          themeOnly={isPdf}
          onChange={(patch) => void changeReaderSettings(patch)}
          onClose={() => setSheet(null)}
        />
      )}
    </div>
  )
}
