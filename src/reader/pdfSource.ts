import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PdfBookSource, TocEntry } from './types'

/**
 * PDF support. This whole file (and the ~1 MB pdf.js engine behind it) is loaded
 * with a dynamic `import()` only when you open a PDF, so EPUB/TXT readers never pay for it.
 *
 * Positions in a PDF use `chapterIndex = page number (0-based)` and `charOffset = 0`.
 */

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

/** Biggest canvas we allow, in pixels (protects phones from out-of-memory on huge pages). */
const MAX_CANVAS_PIXELS = 16_000_000

export class PdfOpenError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'PdfOpenError'
  }
}

export async function openPdf(input: Blob | ArrayBuffer | Uint8Array): Promise<PdfBookSource> {
  const bytes =
    input instanceof Blob ? new Uint8Array(await input.arrayBuffer()) : input instanceof Uint8Array ? input.slice() : new Uint8Array(input.slice(0))
  const task = pdfjs.getDocument({ data: bytes })
  let doc: pdfjs.PDFDocumentProxy
  try {
    doc = await task.promise
  } catch (e) {
    const name = (e as { name?: string })?.name
    if (name === 'PasswordException') throw new PdfOpenError('This PDF is password-protected, which is not supported yet.')
    throw new PdfOpenError('This file could not be opened as a PDF.')
  }

  let title: string | undefined
  let author: string | undefined
  try {
    const meta = await doc.getMetadata()
    const info = meta.info as { Title?: unknown; Author?: unknown }
    if (typeof info.Title === 'string' && info.Title.trim()) title = info.Title.trim()
    if (typeof info.Author === 'string' && info.Author.trim()) author = info.Author.trim()
  } catch {
    // Metadata is optional.
  }

  const outline = await readOutline(doc)

  return {
    kind: 'pdf',
    format: 'pdf',
    metadata: { title, author },
    pageCount: doc.numPages,
    outline,
    async getPageText(i) {
      const page = await doc.getPage(i + 1)
      const content = await page.getTextContent()
      let out = ''
      for (const item of content.items) {
        if ('str' in item) out += item.str + (item.hasEOL ? '\n' : '')
      }
      page.cleanup()
      return out.replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim()
    },
    async renderPage(i, canvas, fitWidth, fitHeight, signal) {
      if (signal?.aborted) return null
      const page = await doc.getPage(i + 1)
      const base = page.getViewport({ scale: 1 })
      const fit = Math.min(fitWidth / base.width, fitHeight / base.height)
      let scale = fit * (window.devicePixelRatio || 1)
      const pixels = base.width * scale * (base.height * scale)
      if (pixels > MAX_CANVAS_PIXELS) scale *= Math.sqrt(MAX_CANVAS_PIXELS / pixels)
      const viewport = page.getViewport({ scale })
      canvas.width = Math.floor(viewport.width)
      canvas.height = Math.floor(viewport.height)
      const cssWidth = Math.floor(base.width * fit)
      const cssHeight = Math.floor(base.height * fit)
      canvas.style.width = `${cssWidth}px`
      canvas.style.height = `${cssHeight}px`
      const task = page.render({ canvas, viewport })
      const onAbort = () => task.cancel()
      signal?.addEventListener('abort', onAbort)
      try {
        await task.promise
      } catch (e) {
        if ((e as { name?: string })?.name === 'RenderingCancelledException') return null
        throw e
      } finally {
        signal?.removeEventListener('abort', onAbort)
      }
      return { width: cssWidth, height: cssHeight }
    },
    async getCover() {
      try {
        const page = await doc.getPage(1)
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: Math.min(2, 360 / base.width) })
        const canvas = document.createElement('canvas')
        canvas.width = Math.max(1, Math.floor(viewport.width))
        canvas.height = Math.max(1, Math.floor(viewport.height))
        await page.render({ canvas, viewport }).promise
        page.cleanup()
        const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
        return blob ?? undefined
      } catch {
        return undefined // a cover is a nicety; never fail an import over it
      }
    },
    dispose() {
      void task.destroy()
    },
  }
}

type OutlineNode = { title: string; dest: unknown; items?: OutlineNode[] }

async function readOutline(doc: pdfjs.PDFDocumentProxy): Promise<TocEntry[]> {
  let nodes: OutlineNode[] | null = null
  try {
    nodes = (await doc.getOutline()) as OutlineNode[] | null
  } catch {
    return []
  }
  if (!nodes) return []
  const out: TocEntry[] = []
  const walk = async (list: OutlineNode[], depth: number): Promise<void> => {
    for (const node of list) {
      if (out.length >= 2000) return
      const page = await destToPage(doc, node.dest)
      if (page !== undefined && node.title.trim()) out.push({ title: node.title.replace(/\s+/g, ' ').trim(), chapterIndex: page, depth })
      if (node.items?.length) await walk(node.items, depth + 1)
    }
  }
  await walk(nodes, 0)
  return out
}

async function destToPage(doc: pdfjs.PDFDocumentProxy, dest: unknown): Promise<number | undefined> {
  try {
    const explicit = typeof dest === 'string' ? await doc.getDestination(dest) : (dest as unknown[] | null)
    if (!explicit || explicit.length === 0) return undefined
    const ref = explicit[0]
    if (typeof ref === 'number') return ref
    if (ref && typeof ref === 'object') return await doc.getPageIndex(ref as Parameters<typeof doc.getPageIndex>[0])
  } catch {
    // Unresolvable link target: skip this outline entry.
  }
  return undefined
}
