/** True if `bytes` start with the gzip magic number. */
export function isGzip(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b
}

/**
 * Returns the plain bytes of a (possibly) gzipped file. Uses the browser's built-in
 * `DecompressionStream('gzip')`, so there is no library. Plain data passes through
 * untouched — handy because some hosts transparently un-gzip `.gz` files.
 */
export async function maybeGunzip(bytes: Uint8Array): Promise<Uint8Array> {
  if (!isGzip(bytes)) return bytes
  const stream = new Blob([bytes as BlobPart]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

/** Reads a JSON file that may be gzipped (`.json` or `.json.gz`). */
export async function readJsonBytes(bytes: Uint8Array): Promise<unknown> {
  const plain = await maybeGunzip(bytes)
  return JSON.parse(new TextDecoder('utf-8').decode(plain).replace(/^\uFEFF/, ''))
}
