import { useCoverUrl } from './useCoverUrl'

/** A book cover, or a neat title placeholder (TXT books and books without artwork). */
export default function BookCover({ bookId, title, className = '' }: { bookId: string; title: string; className?: string }) {
  const url = useCoverUrl(bookId)
  if (url) {
    return <img src={url} alt="" loading="lazy" draggable={false} className={`size-full object-cover ${className}`} />
  }
  return (
    <div
      aria-hidden
      className={`flex size-full items-center justify-center bg-panel p-3 text-center font-serif text-sm leading-snug text-muted ${className}`}
    >
      <span className="line-clamp-5">{title}</span>
    </div>
  )
}
