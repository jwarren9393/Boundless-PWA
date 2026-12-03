import { describe, expect, it } from 'vitest'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import {
  addBookmark,
  addImportedBook,
  deleteBook,
  saveReadingPosition,
  setBookTags,
  updateSettings,
  upsertBook,
} from '@/db/repo'
import { installGlossary, parseGlossary } from '@/dictionary/glossaries'
import { readSnapshot } from '@/library/snapshot'
import { freshDb, makeBook } from '@/test/helpers'
import { makeCloud } from '@/test/syncHarness'
import { SyncError } from './errors'
import type { PushResult, SyncTransport } from './httpTransport'
import { mergeIntoLocal, runSync } from './syncEngine'

async function addBook(database: BoundlessDatabase, id: string, now: number, extra: Partial<ReturnType<typeof makeBook>> = {}) {
  await addImportedBook(database, { book: makeBook(id, extra), blob: new Blob([`file ${id}`]) }, now)
}

async function sync(database: BoundlessDatabase, cloud: ReturnType<typeof makeCloud>, passphrase = '', now = 10_000) {
  return runSync(database, { passphrase, transport: cloud.transport(), now: () => now })
}

async function errorCode(promise: Promise<unknown>): Promise<string> {
  try {
    await promise
  } catch (e) {
    return e instanceof SyncError ? e.code : `other: ${String(e)}`
  }
  return 'no error'
}

describe('runSync — two devices through the real Worker', () => {
  it('first sync from a device uploads its library; the cloud holds a valid backup', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000)
    await saveReadingPosition(laptop, 'a', { chapterIndex: 2, charOffset: 50, progress: 0.3 }, 2000)

    const result = await sync(laptop, cloud)
    expect(result.uploaded).toBe(true)
    expect(result.remoteWasEmpty).toBe(true)

    const stored = JSON.parse(cloud.stored()!)
    expect(stored.format).toBe('boundless-pwa-backup')
    expect(stored.data.books.map((b: { id: string }) => b.id)).toEqual(['a'])
    expect(stored.data.readingState[0].chapterIndex).toBe(2)
  })

  it('a second device receives the books and progress (without the book files)', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000, { title: 'Dune' })
    await saveReadingPosition(laptop, 'a', { chapterIndex: 4, charOffset: 99, progress: 0.5 }, 2000)
    await sync(laptop, cloud)

    const phone = await freshDb()
    const result = await sync(phone, cloud)
    expect(result.uploaded).toBe(false)
    expect(result.summary.booksAdded).toBe(1)
    expect(result.summary.progressChanged).toBe(1)

    const snap = await readSnapshot(phone)
    expect(snap.books[0].title).toBe('Dune')
    expect(snap.readingState[0]).toMatchObject({ chapterIndex: 4, charOffset: 99 })
    expect(await phone.bookFiles.count()).toBe(0) // files are never synced
    expect(await phone.covers.count()).toBe(0)
  })

  it('the newest reading position wins in both directions', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    const phone = await freshDb()
    await addBook(laptop, 'a', 1000)
    await sync(laptop, cloud)
    await sync(phone, cloud)

    await saveReadingPosition(laptop, 'a', { chapterIndex: 1, charOffset: 0, progress: 0.1 }, 3000)
    await sync(laptop, cloud, '', 3500)
    await saveReadingPosition(phone, 'a', { chapterIndex: 7, charOffset: 5, progress: 0.7 }, 4000) // newer
    await sync(phone, cloud, '', 4500)
    await sync(laptop, cloud, '', 5000)

    expect((await readSnapshot(laptop)).readingState[0]).toMatchObject({ chapterIndex: 7, charOffset: 5 })
    expect((await readSnapshot(phone)).readingState[0]).toMatchObject({ chapterIndex: 7, charOffset: 5 })
  })

  it('changes made on different books on two devices both survive', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    const phone = await freshDb()
    await addBook(laptop, 'a', 1000)
    await addBook(laptop, 'b', 1000)
    await sync(laptop, cloud)
    await sync(phone, cloud)

    await saveReadingPosition(laptop, 'a', { chapterIndex: 3, charOffset: 0, progress: 0.3 }, 3000)
    await setBookTags(phone, 'b', ['Fantasy'], 3100)
    await addBookmark(phone, 'b', { chapterIndex: 2, charOffset: 10, label: 'Nice' }, 3200)
    await sync(laptop, cloud, '', 3300)
    await sync(phone, cloud, '', 3400)
    await sync(laptop, cloud, '', 3500)

    for (const device of [laptop, phone]) {
      const snap = await readSnapshot(device)
      expect(snap.readingState.find((s) => s.bookId === 'a')?.chapterIndex).toBe(3)
      expect(snap.books.find((b) => b.id === 'b')?.tags).toEqual(['Fantasy'])
      expect(snap.readingState.find((s) => s.bookId === 'b')?.bookmarks.map((m) => m.label)).toEqual(['Nice'])
    }
  })

  it('a deletion travels to the other device, which also drops that book’s file and cover', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    const phone = await freshDb()
    await addBook(laptop, 'a', 1000)
    await addBook(phone, 'a', 1000) // same book imported on both
    await sync(laptop, cloud)
    await sync(phone, cloud)

    await deleteBook(laptop, 'a', 5000)
    await sync(laptop, cloud, '', 5100)
    const result = await sync(phone, cloud, '', 5200)

    expect(result.summary.booksRemoved).toBe(1)
    expect(await phone.books.count()).toBe(0)
    expect(await phone.bookFiles.count()).toBe(0)
    // and the book does not come back when the laptop syncs again
    await sync(laptop, cloud, '', 5300)
    expect(await laptop.books.count()).toBe(0)
  })

  it('a book re-added after its deletion survives', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    const phone = await freshDb()
    await addBook(laptop, 'a', 1000)
    await sync(laptop, cloud)
    await sync(phone, cloud)

    await deleteBook(laptop, 'a', 5000)
    await sync(laptop, cloud, '', 5100)
    await addBook(phone, 'a', 6000) // imported again later on the phone
    await sync(phone, cloud, '', 6100)
    await sync(laptop, cloud, '', 6200)

    expect((await readSnapshot(laptop)).books.map((b) => b.id)).toEqual(['a'])
    expect((await readSnapshot(phone)).books.map((b) => b.id)).toEqual(['a'])
  })

  it('syncs settings (newest wins)', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    const phone = await freshDb()
    await updateSettings(laptop, { themeMode: 'dark' }, 2000)
    await sync(laptop, cloud)
    await updateSettings(phone, { themeMode: 'light' }, 1000) // older
    await sync(phone, cloud)
    expect((await readSnapshot(phone)).settings?.value.themeMode).toBe('dark')
  })

  it('does not upload again when nothing changed', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000)
    await sync(laptop, cloud)
    const before = cloud.stored()

    const again = await sync(laptop, cloud, '', 20_000)
    expect(again.uploaded).toBe(false)
    expect(again.summary).toEqual({ booksAdded: 0, booksUpdated: 0, booksRemoved: 0, progressChanged: 0, settingsChanged: false })
    expect(cloud.stored()).toBe(before)
    expect(cloud.requests.filter((r) => r.method === 'PUT')).toHaveLength(1)
  })

  it('two brand-new empty devices do not create an empty cloud file', async () => {
    const cloud = makeCloud()
    const result = await sync(await freshDb(), cloud)
    expect(result).toMatchObject({ uploaded: false, remoteWasEmpty: true })
    expect(cloud.stored()).toBeNull()
  })

  it('never touches local-only data: files of kept books, glossaries', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000)
    await sync(laptop, cloud)

    const phone = await freshDb()
    await addBook(phone, 'a', 1000)
    await installGlossary(phone, parseGlossary({ id: 'g', name: 'G', terms: { Word: 'meaning' } }, 'g'), { bundled: false })
    await sync(phone, cloud)

    expect(await phone.bookFiles.count()).toBe(1)
    expect(await phone.glossaryPacks.count()).toBe(1)
    expect(await phone.glossaryTerms.count()).toBe(1)
    expect(cloud.stored()).not.toContain('meaning')
  })

  it('the sync token and passphrase are never uploaded', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000)
    await laptop.kv.put({
      key: 'sync-config',
      value: { enabled: true, workerUrl: 'https://x.example.com', token: 'SECRET-TOKEN-VALUE', passphrase: 'SECRET-PASSPHRASE-VALUE' },
      updatedAt: 1,
    })
    await sync(laptop, cloud)
    const stored = cloud.stored()!
    expect(stored).not.toContain('SECRET-TOKEN-VALUE')
    expect(stored).not.toContain('SECRET-PASSPHRASE-VALUE')
    expect(stored).not.toContain('sync-config')
  })
})

describe('runSync — encryption', () => {
  it('stores nothing readable with a passphrase, and another device with the same passphrase reads it', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000, { title: 'Private Title' })
    await sync(laptop, cloud, 'hunter2')
    expect(cloud.stored()).not.toContain('Private Title')

    const phone = await freshDb()
    const result = await sync(phone, cloud, 'hunter2')
    expect(result.summary.booksAdded).toBe(1)
    expect((await readSnapshot(phone)).books[0].title).toBe('Private Title')
  })

  it('a wrong or missing passphrase fails safely and changes nothing on either side', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000)
    await sync(laptop, cloud, 'right')
    const stored = cloud.stored()

    const phone = await freshDb()
    await addBook(phone, 'z', 1000)
    expect(await errorCode(sync(phone, cloud, 'wrong'))).toBe('wrong-passphrase')
    expect(await errorCode(sync(phone, cloud, ''))).toBe('needs-passphrase')

    expect((await readSnapshot(phone)).books.map((b) => b.id)).toEqual(['z'])
    expect(cloud.stored()).toBe(stored)
  })

  it('turning a passphrase on later encrypts the existing cloud copy at the next upload', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000, { title: 'Was Plain' })
    await sync(laptop, cloud, '')
    expect(cloud.stored()).toContain('Was Plain')

    await saveReadingPosition(laptop, 'a', { chapterIndex: 1, charOffset: 1, progress: 0.1 }, 8000)
    await sync(laptop, cloud, 'now-secret')
    expect(cloud.stored()).not.toContain('Was Plain')
  })
})

describe('runSync — races and failures', () => {
  /** Wraps a transport so that another device uploads right before our first upload. */
  function interfering(inner: SyncTransport, beforeFirstPush: () => Promise<void>): SyncTransport {
    let done = false
    return {
      ping: () => inner.ping(),
      pull: () => inner.pull(),
      async push(body, etag): Promise<PushResult> {
        if (!done) {
          done = true
          await beforeFirstPush()
        }
        return inner.push(body, etag)
      },
    }
  }

  it('if another device uploads in the middle, it downloads again, merges, and nothing is lost', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    const phone = await freshDb()
    await addBook(laptop, 'a', 1000)
    await sync(laptop, cloud)
    await sync(phone, cloud)

    await addBook(laptop, 'laptop-book', 3000)
    await addBook(phone, 'phone-book', 3000)

    const result = await runSync(phone, {
      passphrase: '',
      now: () => 4000,
      transport: interfering(cloud.transport(), async () => {
        await sync(laptop, cloud, '', 3500) // the laptop uploads first
      }),
    })

    expect(result.uploaded).toBe(true)
    const ids = (d: BoundlessDatabase) => readSnapshot(d).then((s) => s.books.map((b) => b.id).sort())
    expect(await ids(phone)).toEqual(['a', 'laptop-book', 'phone-book'])
    await sync(laptop, cloud, '', 5000)
    expect(await ids(laptop)).toEqual(['a', 'laptop-book', 'phone-book'])
  })

  it('gives up with a clear message if the cloud keeps changing', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000)
    const inner = cloud.transport()
    const alwaysConflict: SyncTransport = {
      ping: () => inner.ping(),
      pull: () => inner.pull(),
      push: async () => ({ ok: false, reason: 'conflict' }),
    }
    const code = await errorCode(runSync(laptop, { passphrase: '', transport: alwaysConflict, maxAttempts: 3 }))
    expect(code).toBe('conflict')
    expect(await laptop.books.count()).toBe(1) // local library untouched
  })

  it('a wrong token is reported as an auth problem and nothing changes', async () => {
    const cloud = makeCloud()
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000)
    const code = await errorCode(runSync(laptop, { passphrase: '', transport: cloud.transport('nope') }))
    expect(code).toBe('auth')
    expect(cloud.stored()).toBeNull()
  })

  it('network failure is reported as such', async () => {
    const { createHttpTransport } = await import('./httpTransport')
    const offline = createHttpTransport('https://x.example.com', 't', async () => {
      throw new TypeError('Failed to fetch')
    })
    const laptop = await freshDb()
    expect(await errorCode(runSync(laptop, { passphrase: '', transport: offline }))).toBe('network')
  })

  it('a damaged cloud file is refused and does not change the library', async () => {
    const cloud = makeCloud()
    await cloud.bucket.put('boundless-library.json', new TextEncoder().encode('{"format":"something-else"}').buffer)
    const laptop = await freshDb()
    await addBook(laptop, 'a', 1000)
    expect(await errorCode(sync(laptop, cloud))).toBe('bad-remote')
    expect(await laptop.books.count()).toBe(1)
    expect(cloud.stored()).toBe('{"format":"something-else"}')
  })

  it('a wrong address (404 that is not "empty") is reported as not-found', async () => {
    const { createHttpTransport } = await import('./httpTransport')
    const lost = createHttpTransport('https://x.example.com', 't', async () => new Response('Not Found', { status: 404 }))
    const laptop = await freshDb()
    expect(await errorCode(runSync(laptop, { passphrase: '', transport: lost }))).toBe('not-found')
  })

  it('refuses a cloud answer that lacks a version tag (would make uploads unsafe)', async () => {
    const { createHttpTransport } = await import('./httpTransport')
    const noEtag = createHttpTransport('https://x.example.com', 't', async () => new Response('{}', { status: 200 }))
    const laptop = await freshDb()
    expect(await errorCode(runSync(laptop, { passphrase: '', transport: noEtag }))).toBe('server')
  })
})

describe('mergeIntoLocal', () => {
  it('writes nothing when the incoming copy adds nothing', async () => {
    const database = await freshDb()
    await addBook(database, 'a', 1000)
    const incoming = await readSnapshot(database)
    const { summary } = await mergeIntoLocal(database, incoming)
    expect(summary).toEqual({ booksAdded: 0, booksUpdated: 0, booksRemoved: 0, progressChanged: 0, settingsChanged: false })
  })

  it('keeps a newer local edit over an older incoming one', async () => {
    const database = await freshDb()
    await upsertBook(database, makeBook('a', { title: 'New local title' }), 9000)
    const incoming = { books: [makeBook('a', { title: 'Old title', updatedAt: 2000 })], readingState: [], tombstones: [], settings: null }
    await mergeIntoLocal(database, incoming)
    expect((await database.books.get('a'))?.title).toBe('New local title')
  })
})
