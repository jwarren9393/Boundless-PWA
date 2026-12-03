import { describe, expect, it } from 'vitest'
import { BACKUP_FORMAT, BACKUP_VERSION, type BackupFile } from '@/backup/backupFormat'
import { makeBook, makeState } from '@/test/helpers'
import { decodeRemote, encodeRemote, SYNC_ENVELOPE_FORMAT } from './envelope'
import { SyncError } from './errors'

// Low iteration count keeps the tests fast; the real default is much higher.
const FAST = 1000

function sampleBackup(): BackupFile {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: '2026-12-03T00:00:00.000Z',
    appVersion: 'test',
    data: {
      books: [makeBook('a', { title: 'The Secret Title', author: 'Hidden Author' })],
      readingState: [makeState('a', { chapterIndex: 3, charOffset: 120, progress: 0.4 })],
      tombstones: [],
      settings: null,
    },
  }
}

async function codeOf(promise: Promise<unknown>): Promise<string | undefined> {
  try {
    await promise
  } catch (e) {
    return e instanceof SyncError ? e.code : 'other'
  }
  return undefined
}

describe('sync envelope', () => {
  it('without a passphrase the cloud file is an ordinary backup file', async () => {
    const text = await encodeRemote(sampleBackup(), '')
    expect(JSON.parse(text).format).toBe(BACKUP_FORMAT)
    const parsed = await decodeRemote(text, '')
    expect(parsed.backup.data.books[0].title).toBe('The Secret Title')
  })

  it('with a passphrase nothing readable is stored, and it round-trips', async () => {
    const text = await encodeRemote(sampleBackup(), 'correct horse', FAST)
    expect(JSON.parse(text).format).toBe(SYNC_ENVELOPE_FORMAT)
    expect(text).not.toContain('Secret Title')
    expect(text).not.toContain('Hidden Author')
    const parsed = await decodeRemote(text, 'correct horse')
    expect(parsed.backup.data.books[0].title).toBe('The Secret Title')
    expect(parsed.backup.data.readingState[0].charOffset).toBe(120)
  })

  it('uses a fresh salt and iv every time', async () => {
    const a = JSON.parse(await encodeRemote(sampleBackup(), 'pw', FAST))
    const b = JSON.parse(await encodeRemote(sampleBackup(), 'pw', FAST))
    expect(a.salt).not.toBe(b.salt)
    expect(a.iv).not.toBe(b.iv)
    expect(a.ciphertext).not.toBe(b.ciphertext)
  })

  it('a wrong passphrase is reported clearly', async () => {
    const text = await encodeRemote(sampleBackup(), 'right', FAST)
    expect(await codeOf(decodeRemote(text, 'wrong'))).toBe('wrong-passphrase')
  })

  it('an encrypted cloud file with no passphrase set asks for one', async () => {
    const text = await encodeRemote(sampleBackup(), 'right', FAST)
    expect(await codeOf(decodeRemote(text, ''))).toBe('needs-passphrase')
  })

  it('tampering with the ciphertext is detected (not silently accepted)', async () => {
    const env = JSON.parse(await encodeRemote(sampleBackup(), 'pw', FAST))
    const bytes = atob(env.ciphertext)
    env.ciphertext = btoa(String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1))
    expect(await codeOf(decodeRemote(JSON.stringify(env), 'pw'))).toBe('wrong-passphrase')
  })

  it('refuses silly key-derivation settings instead of hanging the browser', async () => {
    const env = JSON.parse(await encodeRemote(sampleBackup(), 'pw', FAST))
    expect(await codeOf(decodeRemote(JSON.stringify({ ...env, iterations: 2_000_000_000 }), 'pw'))).toBe('bad-remote')
    expect(await codeOf(decodeRemote(JSON.stringify({ ...env, iterations: 1 }), 'pw'))).toBe('bad-remote')
    expect(await codeOf(decodeRemote(JSON.stringify({ ...env, salt: undefined }), 'pw'))).toBe('bad-remote')
  })

  it('rejects things that are not a Boundless library', async () => {
    expect(await codeOf(decodeRemote('not json', ''))).toBe('bad-remote')
    expect(await codeOf(decodeRemote('{"hello":1}', ''))).toBe('bad-remote')
    expect(await codeOf(decodeRemote(JSON.stringify({ ...sampleBackup(), version: 99 }), ''))).toBe('bad-remote')
  })

  it('handles a large library (no stack overflow in base64)', async () => {
    const big = sampleBackup()
    big.data.books = Array.from({ length: 3000 }, (_, i) => makeBook(`b${i}`, { title: `Book number ${i} with a fairly long descriptive title` }))
    big.data.readingState = []
    const parsed = await decodeRemote(await encodeRemote(big, 'pw', FAST), 'pw')
    expect(parsed.backup.data.books).toHaveLength(3000)
  })
})
