import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from 'react'
import type { ReaderDefaults } from '@/models/settings'
import { buildSections, sectionIndexAtOffset, type Section } from './chapter'
import { applySearchHighlight, clearSearchHighlight, measurePageCount, offsetAtPageStart, pageOfOffset } from './layoutDom'
import { typographyKey } from './typography'
import { usePageGestures } from './usePageGestures'
import type { Block, Chapter, ReaderPosition, TextBookSource } from './types'

/** What the screen needs to know after every page turn / jump. */
export interface TextPageInfo extends ReaderPosition {
  /** Chapter offset just past this page (so "is this page bookmarked?" is a range check). */
  endOffset: number
  page: number
  pageCount: number
  /** Text length of the chapter on screen (feeds the overall progress estimate; 0 for PDFs). */
  chapterLength: number
}

export interface TextReaderHandle {
  goTo(position: ReaderPosition, highlightLength?: number): void
  next(): void
  prev(): void
}

interface Props {
  source: TextBookSource
  initial: ReaderPosition
  typography: ReaderDefaults
  onPosition(info: TextPageInfo): void
  /** Called for a tap in the middle of the page (show/hide the menus). */
  onToggleChrome(): void
  /** True when a menu/sheet is open: a tap should just close it, not turn the page. */
  chromeOpen: boolean
  onReady(): void
  onError(message: string): void
  controlRef: Ref<TextReaderHandle>
}

interface View {
  chapterIndex: number
  chapter: Chapter
  sections: Section[]
  sectionIndex: number
}

interface Pending {
  offset: number
  mode: 'offset' | 'end'
  highlightLength?: number
}

const sectionCache = new WeakMap<Chapter, Section[]>()
function sectionsFor(chapter: Chapter): Section[] {
  let sections = sectionCache.get(chapter)
  if (!sections) {
    sections = buildSections(chapter)
    sectionCache.set(chapter, sections)
  }
  return sections
}

export default function TextReader({
  source,
  initial,
  typography,
  onPosition,
  onToggleChrome,
  chromeOpen,
  onReady,
  onError,
  controlRef,
}: Props) {
  const pageRef = useRef<HTMLDivElement>(null)
  const colsRef = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<{ w: number; h: number } | null>(null)
  const [view, setView] = useState<View | null>(null)
  const [page, setPage] = useState(0)
  const [pageCount, setPageCount] = useState(1)
  const [animate, setAnimate] = useState(false)

  /** The reader's anchor: the first character of the page you are on. Survives resize / font changes. */
  const anchor = useRef<ReaderPosition>(initial)
  const pending = useRef<Pending | null>(null)
  const navToken = useRef(0)
  const readyFired = useRef(false)
  const latest = useRef({ view, page, pageCount, size, chromeOpen })
  const callbacks = useRef({ onPosition, onReady, onError, onToggleChrome })

  useLayoutEffect(() => {
    latest.current = { view, page, pageCount, size, chromeOpen }
    callbacks.current = { onPosition, onReady, onError, onToggleChrome }
  })

  // --- measure the page box (its size depends only on the window, never on the menus) ---
  useLayoutEffect(() => {
    const el = pageRef.current
    if (!el) return
    const measure = () => {
      const w = Math.floor(el.clientWidth)
      const h = Math.floor(el.clientHeight)
      if (w > 0 && h > 0) setSize((prev) => (prev && prev.w === w && prev.h === h ? prev : { w, h }))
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

  // --- load one chapter and show the section that contains `offset` ---
  const show = useCallback(
    async (chapterIndex: number, offset: number, mode: 'offset' | 'end', highlightLength?: number) => {
      const index = Math.min(Math.max(0, chapterIndex), source.chapterCount - 1)
      const token = ++navToken.current
      let chapter: Chapter
      try {
        chapter = await source.getChapter(index)
      } catch (e) {
        if (token === navToken.current) callbacks.current.onError(e instanceof Error ? e.message : 'This chapter could not be read.')
        return
      }
      if (token !== navToken.current) return // a newer jump superseded this one
      const sections = sectionsFor(chapter)
      // 'end' = land on the LAST page of whichever section holds offset (used when paging backwards).
      const sectionIndex = sectionIndexAtOffset(sections, offset)
      pending.current = { offset, mode, highlightLength }
      setView({ chapterIndex: index, chapter, sections, sectionIndex })
    },
    [source],
  )

  useEffect(() => {
    void show(initial.chapterIndex, initial.charOffset, 'offset')
    // Only on mount: later position changes come from user navigation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [source])

  // --- after the browser lays the section out: count pages, land on the right one ---
  const tKey = typographyKey(typography)
  useLayoutEffect(() => {
    const cols = colsRef.current
    if (!view || !size || !cols) return
    const count = measurePageCount(cols, size.w)
    const p = pending.current
    pending.current = null
    let target: number
    if (p?.mode === 'end') target = count - 1
    else target = pageOfOffset(cols, size.w, p ? p.offset : anchor.current.charOffset)
    target = Math.min(Math.max(0, target), count - 1)
    setAnimate(false)
    setPageCount(count)
    setPage(target)
    if (p) {
      commit(view, cols, size.w, target, count)
      if (p.highlightLength) applySearchHighlight(cols, p.offset, p.highlightLength)
      else clearSearchHighlight()
    }
    if (!readyFired.current) {
      readyFired.current = true
      callbacks.current.onReady()
    }
    // `commit` only uses refs, so it is intentionally not a dependency.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, size, tKey])

  // Images arrive after the first layout and change the page count: re-measure, keep the anchor.
  useEffect(() => {
    const cols = colsRef.current
    if (!cols || !view) return
    let frame = 0
    const onLoad = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const { size: s } = latest.current
        if (!s || !colsRef.current) return
        const count = measurePageCount(colsRef.current, s.w)
        const target = Math.min(count - 1, pageOfOffset(colsRef.current, s.w, anchor.current.charOffset))
        setAnimate(false)
        setPageCount(count)
        setPage(Math.max(0, target))
      })
    }
    cols.addEventListener('load', onLoad, true)
    // A font file that finishes loading after the text was laid out changes the line breaks too (the reader
    // normally waits for the font first; this covers a slow or late one). Same re-measure, same anchor.
    const fonts = typeof document === 'undefined' ? undefined : document.fonts
    fonts?.addEventListener?.('loadingdone', onLoad)
    return () => {
      cancelAnimationFrame(frame)
      cols.removeEventListener('load', onLoad, true)
      fonts?.removeEventListener?.('loadingdone', onLoad)
    }
  }, [view])

  // Warm the neighbouring chapters while you read the current one.
  useEffect(() => {
    if (!view) return
    const timer = setTimeout(() => {
      if (view.chapterIndex + 1 < source.chapterCount) void source.getChapter(view.chapterIndex + 1).catch(() => undefined)
      if (view.chapterIndex > 0) void source.getChapter(view.chapterIndex - 1).catch(() => undefined)
    }, 350)
    return () => clearTimeout(timer)
  }, [view, source])

  useEffect(() => () => clearSearchHighlight(), [])

  function commit(v: View, cols: HTMLElement, w: number, pageIndex: number, count: number) {
    const start = offsetAtPageStart(cols, w, pageIndex)
    const end = pageIndex + 1 < count ? offsetAtPageStart(cols, w, pageIndex + 1) : v.sections[v.sectionIndex].endOffset
    anchor.current = { chapterIndex: v.chapterIndex, charOffset: start }
    callbacks.current.onPosition({ chapterIndex: v.chapterIndex, charOffset: start, endOffset: end, page: pageIndex, pageCount: count, chapterLength: v.chapter.length })
  }

  const turnTo = useCallback((target: number) => {
    const { view: v, size: s, pageCount: count } = latest.current
    const cols = colsRef.current
    if (!v || !s || !cols) return
    clearSearchHighlight()
    setAnimate(true)
    setPage(target)
    commit(v, cols, s.w, target, count)
  }, [])

  const next = useCallback(() => {
    const { view: v, page: p, pageCount: count } = latest.current
    if (!v) return
    if (p < count - 1) return turnTo(p + 1)
    if (v.sectionIndex < v.sections.length - 1) return void show(v.chapterIndex, v.sections[v.sectionIndex + 1].startOffset, 'offset')
    if (v.chapterIndex < source.chapterCount - 1) void show(v.chapterIndex + 1, 0, 'offset')
  }, [show, source, turnTo])

  const prev = useCallback(() => {
    const { view: v, page: p } = latest.current
    if (!v) return
    if (p > 0) return turnTo(p - 1)
    if (v.sectionIndex > 0) return void show(v.chapterIndex, v.sections[v.sectionIndex - 1].startOffset, 'end')
    if (v.chapterIndex > 0) void show(v.chapterIndex - 1, Number.MAX_SAFE_INTEGER, 'end')
  }, [show, turnTo])

  useImperativeHandle(
    controlRef,
    () => ({
      goTo: (position, highlightLength) => void show(position.chapterIndex, position.charOffset, 'offset', highlightLength),
      next,
      prev,
    }),
    [show, next, prev],
  )

  // --- input: taps, swipes, wheel (in-book links are handled first) ---
  const gestures = usePageGestures({
    next,
    prev,
    chromeOpen,
    toggleChrome: onToggleChrome,
    onBeforeTap(e) {
      const link = (e.target as HTMLElement).closest?.('a[data-ch]') as HTMLElement | null
      if (!link) return false
      e.preventDefault()
      const chapterIndex = Number(link.dataset.ch)
      const anchorId = link.dataset.anchor
      void (async () => {
        const chapter = await source.getChapter(chapterIndex)
        void show(chapterIndex, anchorId ? (chapter.anchors[anchorId] ?? 0) : 0, 'offset')
      })()
      return true
    },
  })
  const w = size ? `${size.w}px` : undefined
  const h = size ? `${size.h}px` : undefined
  const colsStyle: CSSProperties | undefined = size
    ? ({
        width: w,
        height: h,
        columnWidth: w,
        transform: `translate3d(${-page * size.w}px, 0, 0)`,
        '--reader-page-h': h,
      } as CSSProperties)
    : undefined

  const sectionBlocks =
    view &&
    (() => {
      const sec = view.sections[view.sectionIndex]
      return view.chapter.blocks.slice(sec.firstBlock, sec.endBlock).map((block, i) => (
        <BlockView
          key={`${view.chapterIndex}:${sec.firstBlock + i}`}
          block={block}
          offset={view.chapter.starts[sec.firstBlock + i]}
          source={source}
        />
      ))
    })()

  return (
    <div
      className="absolute inset-0 select-text"
      {...gestures}
      data-testid="reader-surface"
    >
      <div className="reader-frame">
        <div ref={pageRef} className="reader-page" data-testid="reader-page">
          {size && view && (
            // The clip box is exactly one page wide (whole pixels), so no sliver of the next page can show.
            <div className="overflow-hidden" style={{ width: w, height: h }}>
              <div
                ref={colsRef}
                className="reader-cols"
                lang="en"
                data-animate={animate}
                data-testid="reader-cols"
                style={colsStyle}
              >
                {sectionBlocks}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

// ----------------------------------------------------------------- blocks

const BlockView = memo(function BlockView({ block, offset, source }: { block: Block; offset: number; source: TextBookSource }) {
  switch (block.kind) {
    case 'p':
      return (
        <p className="reader-p" data-o={offset} data-l={block.text.length} data-continued={block.continued ? 'true' : undefined}>
          <Inline block={block} />
        </p>
      )
    case 'quote':
      return (
        <blockquote className="reader-quote" data-o={offset} data-l={block.text.length}>
          <Inline block={block} />
        </blockquote>
      )
    case 'heading': {
      const Tag = block.level === 1 ? 'h2' : block.level === 2 ? 'h3' : 'h4'
      return (
        <Tag className="reader-h" data-level={block.level} data-o={offset} data-l={block.text.length}>
          {block.text}
        </Tag>
      )
    }
    case 'image':
      return <ImageBlock source={source} path={block.path} alt={block.alt} offset={offset} />
    case 'rule':
      return <div className="reader-rule" data-o={offset} data-l={0} role="separator" />
  }
})

function Inline({ block }: { block: Extract<Block, { kind: 'p' | 'quote' }> }) {
  const links = block.links
  if (!links || links.length === 0) return <>{block.text}</>
  const parts: ReactNode[] = []
  let at = 0
  for (const [i, link] of [...links].sort((a, b) => a.start - b.start).entries()) {
    if (link.start < at) continue // overlapping link: ignore
    if (link.start > at) parts.push(block.text.slice(at, link.start))
    parts.push(
      <a key={i} role="link" data-ch={link.chapterIndex} data-anchor={link.anchor}>
        {block.text.slice(link.start, link.end)}
      </a>,
    )
    at = link.end
  }
  if (at < block.text.length) parts.push(block.text.slice(at))
  return <>{parts}</>
}

function ImageBlock({ source, path, alt, offset }: { source: TextBookSource; path: string; alt?: string; offset: number }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    let alive = true
    void source.getImageUrl(path).then((u) => {
      if (alive) setUrl(u)
    })
    return () => {
      alive = false
    }
  }, [source, path])
  return (
    <div className="reader-img" data-o={offset} data-l={0}>
      {url && <img src={url} alt={alt ?? ''} decoding="async" draggable={false} />}
    </div>
  )
}
