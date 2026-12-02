import type { TocEntry } from './types'

export interface ContentsItem {
  title: string
  chapterIndex: number
  anchor?: string
  depth: number
}

/**
 * Builds the list shown under "Contents": the book's own table of contents when it
 * has one; otherwise its titled chapters; otherwise numbered sections (display only).
 */
export function buildContentsItems(
  toc: readonly TocEntry[],
  chapterCount: number,
  chapterTitle: (i: number) => string | undefined,
  unit: 'Section' | 'Page' = 'Section',
): ContentsItem[] {
  if (toc.length > 0) return toc.map((t) => ({ ...t }))
  const items: ContentsItem[] = []
  for (let i = 0; i < chapterCount; i++) {
    const title = chapterTitle(i)
    if (title) items.push({ title, chapterIndex: i, depth: 0 })
  }
  if (items.length > 0) return items
  if (chapterCount > 1 && chapterCount <= 400) {
    return Array.from({ length: chapterCount }, (_, i) => ({ title: `${unit} ${i + 1}`, chapterIndex: i, depth: 0 }))
  }
  return []
}

/** Index of the entry the reader is currently inside (the last one at or before the current chapter). */
export function currentContentsIndex(items: readonly ContentsItem[], chapterIndex: number): number {
  let found = -1
  items.forEach((item, i) => {
    if (item.chapterIndex <= chapterIndex) found = i
  })
  return found
}
