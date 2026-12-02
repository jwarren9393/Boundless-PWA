/** Library thumbnails are stored at most this wide (CSS px ×~2 for sharp phone screens). */
export const COVER_MAX_WIDTH = 360
const KEEP_AS_IS_BYTES = 150_000

/**
 * Shrinks a cover image to a small JPEG so the `covers` table (and the library screen) stay light.
 * Never throws: if the browser can't decode or draw it, the original image is kept.
 */
export async function makeCoverThumbnail(source: Blob): Promise<Blob> {
  if (typeof createImageBitmap !== 'function') return source
  try {
    const bitmap = await createImageBitmap(source)
    try {
      const scale = Math.min(1, COVER_MAX_WIDTH / bitmap.width)
      if (scale === 1 && source.size <= KEEP_AS_IS_BYTES) return source
      const width = Math.max(1, Math.round(bitmap.width * scale))
      const height = Math.max(1, Math.round(bitmap.height * scale))
      let out: Blob | null = null
      if (typeof OffscreenCanvas === 'function') {
        const canvas = new OffscreenCanvas(width, height)
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, width, height)
          ctx.drawImage(bitmap, 0, 0, width, height)
          out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.85 })
        }
      } else if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (ctx) {
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, width, height)
          ctx.drawImage(bitmap, 0, 0, width, height)
          out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85))
        }
      }
      return out && out.size > 0 && (scale < 1 || out.size < source.size) ? out : source
    } finally {
      bitmap.close()
    }
  } catch {
    return source
  }
}
