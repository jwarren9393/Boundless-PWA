import { describe, expect, it } from 'vitest'
import { createHttpTransport } from './httpTransport'
import { SyncError } from './errors'

/** Like the real app host: any path returns the web page (200, text/html, no ETag). */
const appHostFetch = async () =>
  new Response('<!doctype html><html><body>Boundless</body></html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  })

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise
    return undefined
  } catch (e) {
    return e instanceof SyncError ? e.code : 'other'
  }
}

describe('httpTransport wrong-address detection', () => {
  it('ping refuses a 200 web page instead of saying "connected"', async () => {
    const transport = createHttpTransport('https://app.example', 'tok', appHostFetch)
    expect(await codeOf(transport.ping())).toBe('not-found')
  })

  it('pull refuses a 200 web page with no ETag, and the message names the address', async () => {
    const transport = createHttpTransport('https://app.example', 'tok', appHostFetch)
    await expect(transport.pull()).rejects.toThrow(/not the sync Worker/)
    expect(await codeOf(transport.pull())).toBe('server')
  })

  it('ping accepts the Worker JSON reply', async () => {
    const workerFetch = async () =>
      new Response(JSON.stringify({ ok: true, hasLibrary: false, size: 0 }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })
    const transport = createHttpTransport('https://sync.example', 'tok', workerFetch)
    expect(await transport.ping()).toEqual({ hasLibrary: false, size: 0 })
  })
})
