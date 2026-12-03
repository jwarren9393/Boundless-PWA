import { describe, expect, it } from 'vitest'
import { DEFAULT_SYNC_CONFIG, isSyncReady, normalizeSyncConfig, normalizeWorkerUrl } from './config'
import { describeSummary } from './describe'

describe('normalizeWorkerUrl', () => {
  it('accepts an https address and trims trailing slashes', () => {
    expect(normalizeWorkerUrl('  https://boundless-sync.me.workers.dev/  ')).toEqual({ ok: true, url: 'https://boundless-sync.me.workers.dev' })
  })

  it('adds https:// when the owner pastes a bare host name', () => {
    expect(normalizeWorkerUrl('boundless-sync.me.workers.dev')).toEqual({ ok: true, url: 'https://boundless-sync.me.workers.dev' })
  })

  it('keeps a path (a Worker mounted on a route) but drops query and hash', () => {
    expect(normalizeWorkerUrl('https://example.com/sync/?a=1#x')).toEqual({ ok: true, url: 'https://example.com/sync' })
  })

  it('refuses plain http except for this computer', () => {
    expect(normalizeWorkerUrl('http://example.com').ok).toBe(false)
    expect(normalizeWorkerUrl('http://localhost:8787')).toEqual({ ok: true, url: 'http://localhost:8787' })
    expect(normalizeWorkerUrl('http://127.0.0.1:8787')).toEqual({ ok: true, url: 'http://127.0.0.1:8787' })
  })

  it('refuses empty, nonsense, other schemes and embedded passwords', () => {
    expect(normalizeWorkerUrl('').ok).toBe(false)
    expect(normalizeWorkerUrl('   ').ok).toBe(false)
    expect(normalizeWorkerUrl('http://').ok).toBe(false)
    expect(normalizeWorkerUrl('ftp://example.com').ok).toBe(false)
    expect(normalizeWorkerUrl('https://me:secret@example.com').ok).toBe(false)
  })
})

describe('normalizeSyncConfig / isSyncReady', () => {
  it('gives the dormant default for missing or junk data', () => {
    expect(normalizeSyncConfig(undefined)).toEqual(DEFAULT_SYNC_CONFIG)
    expect(normalizeSyncConfig('nope')).toEqual(DEFAULT_SYNC_CONFIG)
    expect(normalizeSyncConfig({ enabled: 'yes', token: 5, lastSyncedAt: 'x', lastSummary: 3 })).toEqual(DEFAULT_SYNC_CONFIG)
  })

  it('is off by default', () => {
    expect(DEFAULT_SYNC_CONFIG.enabled).toBe(false)
    expect(isSyncReady(DEFAULT_SYNC_CONFIG)).toBe(false)
  })

  it('is ready only when enabled AND address AND token are present', () => {
    const base = { ...DEFAULT_SYNC_CONFIG, workerUrl: 'https://a.example.com', token: 't' }
    expect(isSyncReady({ ...base, enabled: true })).toBe(true)
    expect(isSyncReady({ ...base, enabled: false })).toBe(false)
    expect(isSyncReady({ ...base, enabled: true, token: '' })).toBe(false)
    expect(isSyncReady({ ...base, enabled: true, workerUrl: 'http://not-local.example.com' })).toBe(false)
    expect(isSyncReady({ ...base, enabled: true, workerUrl: '' })).toBe(false)
  })

  it('keeps valid stored fields and cleans the summary', () => {
    const c = normalizeSyncConfig({
      enabled: true,
      workerUrl: 'https://a.example.com',
      token: 'tok',
      passphrase: 'pw',
      lastSyncedAt: 5,
      lastSummary: { booksAdded: 2.9, booksUpdated: -1, progressChanged: 'x', settingsChanged: true, uploaded: true },
    })
    expect(c.passphrase).toBe('pw')
    expect(c.lastSyncedAt).toBe(5)
    expect(c.lastSummary).toEqual({ booksAdded: 2, booksUpdated: 0, booksRemoved: 0, progressChanged: 0, settingsChanged: true, uploaded: true })
  })
})

describe('describeSummary', () => {
  const none = { booksAdded: 0, booksUpdated: 0, booksRemoved: 0, progressChanged: 0, settingsChanged: false, uploaded: false }

  it('says so when nothing happened', () => {
    expect(describeSummary(none)).toBe('Nothing new from the cloud. Nothing to upload.')
  })

  it('lists what came from the cloud and whether anything was uploaded', () => {
    expect(describeSummary({ ...none, booksAdded: 1, progressChanged: 2, settingsChanged: true, uploaded: true })).toBe(
      'From the cloud: 1 book added, reading progress for 2 books, settings updated. Your changes were uploaded.',
    )
  })
})
