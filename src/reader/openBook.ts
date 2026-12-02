import type { BookFormat } from '@/models/book'
import type { BookSource } from './types'

/**
 * Opens an imported file for reading. The format-specific engines are loaded
 * with dynamic `import()` so the main app stays small: `jszip` arrives only for
 * EPUBs and `pdfjs-dist` only for PDFs.
 */
export async function openBook(blob: Blob, format: BookFormat): Promise<BookSource> {
  switch (format) {
    case 'epub': {
      const { openEpub } = await import('./epubParser')
      return openEpub(blob)
    }
    case 'txt': {
      const { openTxt } = await import('./txtParser')
      return openTxt(new Uint8Array(await blob.arrayBuffer()))
    }
    case 'pdf': {
      const { openPdf } = await import('./pdfSource')
      return openPdf(blob)
    }
  }
}

/** Plain-language message for anything that goes wrong while opening. */
export function describeOpenError(error: unknown): string {
  if (error instanceof Error && error.message) return error.message
  return 'This book could not be opened.'
}
