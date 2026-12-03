import { describe, expect, it, vi } from 'vitest'
import { addImportedBook, clearSyncConfig, loadSyncConfig, saveSyncConfig } from '@/db/repo'
import { freshDb, makeBook } from '@/test/helpers'
import { makeCloud, TEST_TOKEN, TEST_URL } from '@/test/syncHarness'
import { createHttpTransport } from './httpTransport'
import { syncNow } from './syncService'

async function configure(database: Awaited<ReturnType<typeof freshDb>>, patch = {}) {
  await saveSyncConfig(database, { enabled: true, workerUrl: TEST_URL, token: TEST_TOKEN, ...patch })
}

describe('sync config storage', () => {
  it('starts dormant, saves partial changes, and can be forgotten', async () => {
    const database = await freshDb()
    expect(await loadSyncConfig(database)).toMatchObject({ enabled: false, workerUrl: '', token: '', passphrase: '' })

    await saveSyncConfig(database, { workerUrl: 'https://a.example.com', token: 't1' })
    await saveSyncConfig(database, { passphrase: 'pw' })
    expect(await loadSyncConfig(database)).toMatchObject({ enabled: false, workerUrl: 'https://a.example.com', token: 't1', passphrase: 'pw' })

    await clearSyncConfig(database)
    expect(await loadSyncConfig(database)).toMatchObject({ enabled: false, workerUrl: '', token: '', passphrase: '' })
  })

  it('a status update never clobbers the saved token (and vice versa)', async () => {
    const database = await freshDb()
    await saveSyncConfig(database, { workerUrl: 'https://a.example.com', token: 'keep-me', enabled: true })
    await Promise.all([
      saveSyncConfig(database, { lastSyncedAt: 5, lastError: null }),
      saveSyncConfig(database, { lastError: 'oops' }),
    ])
    expect(await loadSyncConfig(database)).toMatchObject({ token: 'keep-me', enabled: true })
  })
})

describe('syncNow', () => {
  it('is completely dormant until sync is set up and switched on: no transport, no network', async () => {
    const database = await freshDb()
    await addImportedBook(database, { book: makeBook('a'), blob: new Blob(['x']) })
    const factory = vi.fn()

    expect(await syncNow(database, factory)).toEqual({ status: 'dormant' }) // never configured
    await configure(database, { enabled: false })
    expect(await syncNow(database, factory)).toEqual({ status: 'dormant' }) // configured but off
    await configure(database, { enabled: true, token: '' })
    expect(await syncNow(database, factory)).toEqual({ status: 'dormant' }) // on but no token
    await configure(database, { token: 't', workerUrl: 'http://not-local.example.com' })
    expect(await syncNow(database, factory)).toEqual({ status: 'dormant' }) // on but unsafe address

    expect(factory).not.toHaveBeenCalled()
  })

  it('runs a sync, uploads, and records when it happened and what it did', async () => {
    const cloud = makeCloud()
    const database = await freshDb()
    await addImportedBook(database, { book: makeBook('a'), blob: new Blob(['x']) })
    await configure(database)

    const report = await syncNow(database, (url, token) => createHttpTransport(url, token, cloud.fetchImpl))
    expect(report.status).toBe('ok')
    expect(cloud.stored()).toContain('"id":"a"')

    const config = await loadSyncConfig(database)
    expect(config.lastSyncedAt).toBeGreaterThan(0)
    expect(config.lastError).toBeNull()
    expect(config.lastSummary).toMatchObject({ uploaded: true })
    expect(config.token).toBe(TEST_TOKEN) // credentials survive status updates
  })

  it('reports a failure without throwing, and remembers it; a later success clears it', async () => {
    const cloud = makeCloud()
    const database = await freshDb()
    await addImportedBook(database, { book: makeBook('a'), blob: new Blob(['x']) })
    await configure(database, { token: 'wrong-token' })
    const make = (url: string, token: string) => createHttpTransport(url, token, cloud.fetchImpl)

    const bad = await syncNow(database, make)
    expect(bad.status).toBe('error')
    expect((await loadSyncConfig(database)).lastError).toContain('token')

    await saveSyncConfig(database, { token: TEST_TOKEN })
    expect((await syncNow(database, make)).status).toBe('ok')
    expect((await loadSyncConfig(database)).lastError).toBeNull()
  })

  it('a call while another sync runs joins it instead of starting a second one', async () => {
    const cloud = makeCloud()
    const database = await freshDb()
    await addImportedBook(database, { book: makeBook('a'), blob: new Blob(['x']) })
    await configure(database)
    const factory = vi.fn((url: string, token: string) => createHttpTransport(url, token, cloud.fetchImpl))

    const [a, b] = [syncNow(database, factory), syncNow(database, factory)]
    expect(a).toBe(b)
    await a
    expect(factory).toHaveBeenCalledTimes(1)
    // and afterwards a new one can start
    await syncNow(database, factory)
    expect(factory).toHaveBeenCalledTimes(2)
  })

  it('uses the passphrase from the saved config', async () => {
    const cloud = makeCloud()
    const database = await freshDb()
    await addImportedBook(database, { book: makeBook('a', { title: 'Hidden Name' }), blob: new Blob(['x']) })
    await configure(database, { passphrase: 'pw' })
    await syncNow(database, (url, token) => createHttpTransport(url, token, cloud.fetchImpl))
    expect(cloud.stored()).not.toContain('Hidden Name')
  })
})
