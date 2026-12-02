/** Path helpers for files inside an EPUB (which is a ZIP with relative links everywhere). */

export function dirname(path: string): string {
  const i = path.lastIndexOf('/')
  return i < 0 ? '' : path.slice(0, i)
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s)
  } catch {
    return s
  }
}

/** Collapses `.` and `..` segments. */
export function normalizePath(path: string): string {
  const out: string[] = []
  for (const part of path.split('/')) {
    if (part === '' || part === '.') continue
    if (part === '..') out.pop()
    else out.push(part)
  }
  return out.join('/')
}

export interface ResolvedHref {
  /** Normalised path inside the zip ('' when the href was only a `#fragment`). */
  path: string
  fragment?: string
  /** True for http(s):, mailto:, data: ... — things that are not inside the book. */
  external: boolean
}

/**
 * Resolves `href` as written in the file `fromPath` to a path inside the zip.
 * `resolveHref('OEBPS/text/ch1.xhtml', '../images/a.png')` → `OEBPS/images/a.png`.
 */
export function resolveHref(fromPath: string, href: string): ResolvedHref {
  const trimmed = href.trim()
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) || trimmed.startsWith('//')) {
    return { path: '', external: true }
  }
  const hash = trimmed.indexOf('#')
  const fragment = hash >= 0 ? safeDecode(trimmed.slice(hash + 1)) : undefined
  const pathPart = (hash >= 0 ? trimmed.slice(0, hash) : trimmed).split('?')[0]
  if (pathPart === '') return { path: '', fragment: fragment || undefined, external: false }
  const decoded = safeDecode(pathPart)
  const joined = decoded.startsWith('/') ? decoded : `${dirname(fromPath)}/${decoded}`
  return { path: normalizePath(joined), fragment: fragment || undefined, external: false }
}

const MIME: Record<string, string> = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp',
  svg: 'image/svg+xml', avif: 'image/avif', bmp: 'image/bmp',
}

export function mimeFromPath(path: string): string {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase()
  return MIME[ext] ?? 'application/octet-stream'
}
