/**
 * Boundless sync Worker — copy-paste this whole file into a Cloudflare Worker.
 * Setup steps (beginner friendly): docs/cloudflare-sync-setup.md
 *
 * What it does: sits in front of ONE R2 bucket and lets the Boundless app (and nobody else) read and
 * write ONE file — your library details (titles, reading progress, bookmarks, tags, settings).
 * The browser never sees any R2 key; it only knows this Worker's address and a secret token.
 *
 * Needed settings on the Worker (Settings → Variables and Secrets / Bindings):
 *   BUCKET          R2 bucket binding            (required)
 *   SYNC_TOKEN      secret text, your own choice (required) — the app sends it as "Authorization: Bearer <token>"
 *   ALLOWED_ORIGIN  optional, e.g. https://boundless.pages.dev  (comma-separated list allowed)
 *                   Where the app is hosted. If left out, any website may *try* — they still need the token.
 *   OBJECT_KEY      optional file name inside the bucket (default "boundless-library.json")
 *
 * Endpoints (all need the token):
 *   GET  /ping      → { ok, hasLibrary, size }       "is the setup right?"
 *   GET  /library   → the stored file (+ ETag header), or 404 { empty: true } if nothing was uploaded yet
 *   PUT  /library   → store the file. Must send If-Match: <ETag> (replace what you downloaded) or
 *                     If-None-Match: * (first upload). If someone else uploaded meanwhile → 412.
 */

const DEFAULT_OBJECT_KEY = 'boundless-library.json'
const MAX_BYTES = 25 * 1024 * 1024

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env)

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors })
    }

    try {
      if (!env.BUCKET || !env.SYNC_TOKEN) {
        return json({ error: 'The Worker is not set up yet: add the BUCKET binding and the SYNC_TOKEN secret.' }, 500, cors)
      }
      if (!(await isAuthorized(request, env.SYNC_TOKEN))) {
        return json({ error: 'Unauthorized' }, 401, cors)
      }

      const key = env.OBJECT_KEY || DEFAULT_OBJECT_KEY
      const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/'

      if (path === '/ping' && request.method === 'GET') {
        const head = await env.BUCKET.head(key)
        return json({ ok: true, hasLibrary: head !== null, size: head ? head.size : 0 }, 200, cors)
      }

      if (path === '/library' && request.method === 'GET') {
        const object = await env.BUCKET.get(key)
        if (object === null) return json({ error: 'No library has been uploaded yet.', empty: true }, 404, cors)
        return new Response(object.body, {
          status: 200,
          headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ETag: object.httpEtag },
        })
      }

      if (path === '/library' && request.method === 'PUT') {
        return await putLibrary(request, env, key, cors)
      }

      return json({ error: 'Not found' }, 404, cors)
    } catch {
      return json({ error: 'Unexpected error in the Worker.' }, 500, cors)
    }
  },
}

async function putLibrary(request, env, key, cors) {
  const ifMatch = request.headers.get('If-Match')
  const ifNoneMatch = request.headers.get('If-None-Match')
  if (!ifMatch && ifNoneMatch !== '*') {
    return json({ error: 'Send If-Match (replace) or If-None-Match: * (first upload).' }, 428, cors)
  }

  const declared = Number(request.headers.get('Content-Length') || 0)
  if (declared > MAX_BYTES) return json({ error: 'Too large.' }, 413, cors)
  const bytes = await request.arrayBuffer()
  if (bytes.byteLength > MAX_BYTES) return json({ error: 'Too large.' }, 413, cors)
  if (bytes.byteLength === 0) return json({ error: 'Empty upload.' }, 400, cors)

  // The app only ever sends JSON; refuse anything else so this bucket can't be used as a file dump.
  try {
    JSON.parse(new TextDecoder().decode(bytes))
  } catch {
    return json({ error: 'The upload is not valid JSON.' }, 400, cors)
  }

  const onlyIf = ifMatch ? { etagMatches: cleanEtag(ifMatch) } : { etagDoesNotMatch: '*' }
  const stored = await env.BUCKET.put(key, bytes, { onlyIf, httpMetadata: { contentType: 'application/json' } })
  if (stored === null) {
    return json({ error: 'The library changed since you downloaded it.', conflict: true }, 412, cors)
  }
  return json({ ok: true }, 200, { ...cors, ETag: stored.httpEtag })
}

/** `"abc"` or `W/"abc"` → `abc` (R2 compares the bare value). */
function cleanEtag(value) {
  return value.trim().replace(/^W\//, '').replace(/^"/, '').replace(/"$/, '')
}

function json(body, status, headers) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

function corsHeaders(request, env) {
  const allowed = (env.ALLOWED_ORIGIN || '')
    .split(',')
    .map((s) => s.trim().replace(/\/+$/, ''))
    .filter(Boolean)
  const origin = request.headers.get('Origin') || ''
  let allowOrigin = '*'
  if (allowed.length > 0) allowOrigin = allowed.includes(origin) ? origin : allowed[0]
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, If-Match, If-None-Match',
    'Access-Control-Expose-Headers': 'ETag',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  }
}

async function isAuthorized(request, token) {
  const header = request.headers.get('Authorization') || ''
  const supplied = header.startsWith('Bearer ') ? header.slice(7).trim() : ''
  if (!supplied) return false
  // Compare fixed-length hashes in constant time so response timing does not leak the token.
  const [a, b] = await Promise.all([sha256(supplied), sha256(token)])
  let diff = 0
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]
  return diff === 0
}

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
}
