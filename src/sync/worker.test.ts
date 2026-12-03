import { describe, expect, it } from 'vitest'
import worker from '../../worker/sync-worker.js'
import { makeCloud, TEST_TOKEN } from '@/test/syncHarness'

const URL_BASE = 'https://sync.example.workers.dev'
const auth = { Authorization: `Bearer ${TEST_TOKEN}` }

function call(cloud: ReturnType<typeof makeCloud>, path: string, init: RequestInit = {}) {
  return worker.fetch(new Request(`${URL_BASE}${path}`, init), cloud.env)
}

const put = (cloud: ReturnType<typeof makeCloud>, body: string, headers: Record<string, string>) =>
  call(cloud, '/library', { method: 'PUT', body, headers: { ...auth, ...headers } })

describe('sync Worker', () => {
  it('refuses requests without the right token (and says nothing else)', async () => {
    const cloud = makeCloud()
    expect((await call(cloud, '/ping')).status).toBe(401)
    expect((await call(cloud, '/ping', { headers: { Authorization: 'Bearer wrong' } })).status).toBe(401)
    expect((await call(cloud, '/ping', { headers: { Authorization: TEST_TOKEN } })).status).toBe(401) // missing "Bearer "
    expect((await call(cloud, '/library', { headers: { Authorization: 'Bearer ' } })).status).toBe(401)
    expect((await call(cloud, '/library')).status).toBe(401)
    expect(cloud.stored()).toBeNull()
  })

  it('does not even accept a longer or shorter token with the same prefix', async () => {
    const cloud = makeCloud()
    expect((await call(cloud, '/ping', { headers: { Authorization: `Bearer ${TEST_TOKEN}x` } })).status).toBe(401)
    expect((await call(cloud, '/ping', { headers: { Authorization: `Bearer ${TEST_TOKEN.slice(0, -1)}` } })).status).toBe(401)
  })

  it('tells the owner when the Worker itself is not set up', async () => {
    const res = await call(makeCloud({ SYNC_TOKEN: undefined }), '/ping', { headers: auth })
    expect(res.status).toBe(500)
    expect(((await res.json()) as { error: string }).error).toContain('not set up')
    const noBucket = await call(makeCloud({ BUCKET: undefined }), '/ping', { headers: auth })
    expect(noBucket.status).toBe(500)
  })

  it('ping reports an empty bucket, then a stored library', async () => {
    const cloud = makeCloud()
    expect(await (await call(cloud, '/ping', { headers: auth })).json()).toEqual({ ok: true, hasLibrary: false, size: 0 })
    await put(cloud, '{"a":1}', { 'If-None-Match': '*' })
    expect(await (await call(cloud, '/ping', { headers: auth })).json()).toEqual({ ok: true, hasLibrary: true, size: 7 })
  })

  it('GET /library is 404 + empty:true before the first upload', async () => {
    const res = await call(makeCloud(), '/library', { headers: auth })
    expect(res.status).toBe(404)
    expect(((await res.json()) as { empty: boolean }).empty).toBe(true)
  })

  it('stores a first upload, returns it with an ETag, and exposes the ETag to the browser', async () => {
    const cloud = makeCloud()
    const first = await put(cloud, '{"hello":"world"}', { 'If-None-Match': '*' })
    expect(first.status).toBe(200)
    const etag = first.headers.get('ETag')
    expect(etag).toBeTruthy()

    const got = await call(cloud, '/library', { headers: auth })
    expect(got.status).toBe(200)
    expect(await got.text()).toBe('{"hello":"world"}')
    expect(got.headers.get('ETag')).toBe(etag)
    expect(got.headers.get('Access-Control-Expose-Headers')).toBe('ETag')
  })

  it('a second "first upload" is a conflict (412) and does not overwrite', async () => {
    const cloud = makeCloud()
    await put(cloud, '{"n":1}', { 'If-None-Match': '*' })
    const again = await put(cloud, '{"n":2}', { 'If-None-Match': '*' })
    expect(again.status).toBe(412)
    expect(cloud.stored()).toBe('{"n":1}')
  })

  it('replaces only when If-Match is the current version', async () => {
    const cloud = makeCloud()
    const first = await put(cloud, '{"n":1}', { 'If-None-Match': '*' })
    const etag1 = first.headers.get('ETag')!

    const ok = await put(cloud, '{"n":2}', { 'If-Match': etag1 })
    expect(ok.status).toBe(200)
    expect(cloud.stored()).toBe('{"n":2}')

    const stale = await put(cloud, '{"n":3}', { 'If-Match': etag1 })
    expect(stale.status).toBe(412)
    expect(cloud.stored()).toBe('{"n":2}')
  })

  it('accepts a weak-ETag spelling of If-Match', async () => {
    const cloud = makeCloud()
    const etag = (await put(cloud, '{"n":1}', { 'If-None-Match': '*' })).headers.get('ETag')!
    expect((await put(cloud, '{"n":2}', { 'If-Match': `W/${etag}` })).status).toBe(200)
  })

  it('requires a precondition header (no blind overwrite)', async () => {
    const cloud = makeCloud()
    expect((await put(cloud, '{"n":1}', {})).status).toBe(428)
    expect(cloud.stored()).toBeNull()
  })

  it('refuses uploads that are not JSON, are empty, or are huge', async () => {
    const cloud = makeCloud()
    expect((await put(cloud, 'not json at all', { 'If-None-Match': '*' })).status).toBe(400)
    expect((await put(cloud, '', { 'If-None-Match': '*' })).status).toBe(400)
    const huge = await put(cloud, 'x', { 'If-None-Match': '*', 'Content-Length': String(26 * 1024 * 1024) })
    expect(huge.status).toBe(413)
    expect(cloud.stored()).toBeNull()
  })

  it('answers unknown paths and methods with 404', async () => {
    const cloud = makeCloud()
    expect((await call(cloud, '/nothing', { headers: auth })).status).toBe(404)
    expect((await call(cloud, '/library', { method: 'DELETE', headers: auth })).status).toBe(404)
  })

  it('tolerates a trailing slash', async () => {
    expect((await call(makeCloud(), '/ping/', { headers: auth })).status).toBe(200)
  })

  it('uses OBJECT_KEY when set', async () => {
    const cloud = makeCloud({ OBJECT_KEY: 'mine.json' })
    await put(cloud, '{"n":1}', { 'If-None-Match': '*' })
    expect([...cloud.bucket.objects.keys()]).toEqual(['mine.json'])
  })

  describe('CORS', () => {
    it('answers the browser preflight without needing the token', async () => {
      const res = await call(makeCloud(), '/library', { method: 'OPTIONS', headers: { Origin: 'https://app.example.com' } })
      expect(res.status).toBe(204)
      expect(res.headers.get('Access-Control-Allow-Headers')).toContain('If-Match')
      expect(res.headers.get('Access-Control-Allow-Headers')).toContain('Authorization')
    })

    it('allows any site when ALLOWED_ORIGIN is not set (the token still protects the data)', async () => {
      const res = await call(makeCloud(), '/ping', { headers: { ...auth, Origin: 'https://anything.example' } })
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
    })

    it('echoes only an allowed origin when ALLOWED_ORIGIN is set', async () => {
      const cloud = makeCloud({ ALLOWED_ORIGIN: 'https://boundless.pages.dev/, http://localhost:5174' })
      const good = await call(cloud, '/ping', { headers: { ...auth, Origin: 'http://localhost:5174' } })
      expect(good.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:5174')
      const bad = await call(cloud, '/ping', { headers: { ...auth, Origin: 'https://evil.example' } })
      expect(bad.headers.get('Access-Control-Allow-Origin')).toBe('https://boundless.pages.dev')
    })

    it('adds CORS headers to errors too (so the app can show the real message)', async () => {
      const res = await call(makeCloud(), '/ping')
      expect(res.status).toBe(401)
      expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*')
    })
  })
})
