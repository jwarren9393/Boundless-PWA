import type { LibrarySortMode } from '@/models/settings'

/** What each sort is called in the Library's Sort menu. */
export const SORT_LABELS: Record<LibrarySortMode, string> = {
  recent: 'Recently opened',
  stale: 'Longest unopened first',
  added: 'Recently added',
  'added-oldest': 'Oldest added first',
  progress: 'Most read first',
  unread: 'Not started first',
  title: 'Title A → Z',
  'title-desc': 'Title Z → A',
  author: 'Author A → Z',
  surname: 'Author by last name',
  series: 'Series, in order',
  size: 'Largest files first',
  'size-asc': 'Smallest files first',
  format: 'Format (EPUB, PDF, TXT)',
  random: 'Shuffle',
}

/** The menu's sections. Every sort mode appears in exactly one (a test checks). */
export const SORT_GROUPS: readonly { label: string; modes: readonly LibrarySortMode[] }[] = [
  { label: 'Activity', modes: ['recent', 'stale', 'added', 'added-oldest'] },
  { label: 'Reading progress', modes: ['progress', 'unread'] },
  { label: 'Names', modes: ['title', 'title-desc', 'author', 'surname', 'series'] },
  { label: 'Files', modes: ['size', 'size-asc', 'format'] },
  { label: 'Surprise me', modes: ['random'] },
]
