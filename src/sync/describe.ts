import type { SyncSummary } from './config'

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`
}

/** "2 books added, reading progress for 1 book — and uploaded your changes." for the status line. */
export function describeSummary(s: SyncSummary): string {
  const pulled: string[] = []
  if (s.booksAdded) pulled.push(`${plural(s.booksAdded, 'book')} added`)
  if (s.booksUpdated) pulled.push(`${plural(s.booksUpdated, 'book')} updated`)
  if (s.booksRemoved) pulled.push(`${plural(s.booksRemoved, 'book')} removed`)
  if (s.progressChanged) pulled.push(`reading progress for ${plural(s.progressChanged, 'book')}`)
  if (s.settingsChanged) pulled.push('settings updated')

  const parts: string[] = []
  parts.push(pulled.length ? `From the cloud: ${pulled.join(', ')}.` : 'Nothing new from the cloud.')
  parts.push(s.uploaded ? 'Your changes were uploaded.' : 'Nothing to upload.')
  return parts.join(' ')
}
