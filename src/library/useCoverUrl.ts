import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/boundlessDb'

/**
 * The cover image of a book as a `data:` URL (or `undefined` if it has none). Covers are small
 * thumbnails (≤ 360 px), so a data URL is cheap — and unlike an object URL there is nothing to free.
 */
export function useCoverUrl(bookId: string): string | undefined {
  // Only changes when *this* book's cover row changes.
  const row = useLiveQuery(() => db.covers.get(bookId), [bookId])
  const blob = row?.blob
  const [url, setUrl] = useState<string | undefined>(undefined)
  useEffect(() => {
    if (!blob) return
    let cancelled = false
    const reader = new FileReader()
    reader.onload = () => {
      if (!cancelled && typeof reader.result === 'string') setUrl(reader.result)
    }
    reader.readAsDataURL(blob)
    return () => {
      cancelled = true
      reader.abort()
    }
  }, [blob])
  return blob ? url : undefined
}
