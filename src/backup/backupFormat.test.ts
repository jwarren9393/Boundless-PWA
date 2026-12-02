import { describe, expect, it } from 'vitest'
import { BACKUP_FORMAT, BACKUP_VERSION, BackupError, parseBackup } from './backupFormat'

function envelope(data: unknown, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: BACKUP_VERSION, exportedAt: '2026-12-01T00:00:00.000Z', appVersion: '0.1.0', data, ...extra })
}

const goodBook = { id: 'a', title: 'A', format: 'epub', fileName: 'a.epub', fileSize: 10, tags: ['x'], addedAt: 1, updatedAt: 2 }

describe('parseBackup — envelope', () => {
  it('rejects text that is not JSON', () => {
    expect(() => parseBackup('not json {')).toThrow(BackupError)
  })

  it('rejects JSON that is not a Boundless backup', () => {
    expect(() => parseBackup('{"hello":"world"}')).toThrow(/does not look like a Boundless backup/)
    expect(() => parseBackup('[1,2,3]')).toThrow(BackupError)
    expect(() => parseBackup('null')).toThrow(BackupError)
  })

  it('rejects a missing or bad version', () => {
    expect(() => parseBackup(JSON.stringify({ format: BACKUP_FORMAT, data: {} }))).toThrow(/version/)
    expect(() => parseBackup(envelope({}, { version: 'one' }))).toThrow(/version/)
  })

  it('rejects backups from a newer app version with a helpful message', () => {
    expect(() => parseBackup(envelope({}, { version: BACKUP_VERSION + 1 }))).toThrow(/newer version/)
  })

  it('rejects a missing data section', () => {
    expect(() => parseBackup(JSON.stringify({ format: BACKUP_FORMAT, version: 1 }))).toThrow(/no data/)
  })

  it('accepts an empty backup', () => {
    const { backup, warnings } = parseBackup(envelope({}))
    expect(backup.data).toEqual({ books: [], readingState: [], tombstones: [], settings: null })
    expect(warnings).toEqual([])
  })
})

describe('parseBackup — records', () => {
  it('parses a good book unchanged', () => {
    const { backup, warnings } = parseBackup(envelope({ books: [goodBook] }))
    expect(backup.data.books).toEqual([goodBook])
    expect(warnings).toEqual([])
  })

  it('skips broken books with a warning but keeps the good ones', () => {
    const { backup, warnings } = parseBackup(
      envelope({
        books: [goodBook, 'junk', { title: 'no id', format: 'epub' }, { id: 'c', title: 'Comic', format: 'cbz' }],
      }),
    )
    expect(backup.data.books.map((b) => b.id)).toEqual(['a'])
    expect(warnings).toHaveLength(3)
    expect(warnings.join(' ')).toMatch(/unsupported format/)
  })

  it('repairs sloppy fields (missing title, bad numbers, non-string tags, blank author)', () => {
    const { backup } = parseBackup(
      envelope({
        books: [{ id: 'a', format: 'txt', fileName: 'notes.txt', fileSize: -4, tags: ['ok', 5, null], author: '   ', addedAt: 'x' }],
      }),
    )
    expect(backup.data.books[0]).toEqual({
      id: 'a', title: 'notes.txt', format: 'txt', fileName: 'notes.txt', fileSize: 0, tags: ['ok'], addedAt: 0, updatedAt: 0,
    })
  })

  it('drops unknown fields so junk cannot reach the database', () => {
    const { backup } = parseBackup(envelope({ books: [{ ...goodBook, apiKey: 'secret', __proto__: { evil: 1 } }] }))
    expect(Object.keys(backup.data.books[0])).not.toContain('apiKey')
  })

  it('keeps the newer copy when an id is repeated', () => {
    const { backup } = parseBackup(
      envelope({ books: [{ ...goodBook, title: 'Old', updatedAt: 1 }, { ...goodBook, title: 'New', updatedAt: 9 }] }),
    )
    expect(backup.data.books).toHaveLength(1)
    expect(backup.data.books[0].title).toBe('New')
  })

  it('sanitizes reading state and bookmarks, and drops progress for unknown books', () => {
    const { backup, warnings } = parseBackup(
      envelope({
        books: [goodBook],
        readingState: [
          { bookId: 'a', chapterIndex: 3.7, charOffset: -1, progress: 4, updatedAt: 5, bookmarks: [{ chapterIndex: 2, charOffset: 9, label: ' Cool ', createdAt: 1 }, 'bad'] },
          { bookId: 'ghost', chapterIndex: 0, charOffset: 0, progress: 0, updatedAt: 1, bookmarks: [] },
        ],
      }),
    )
    expect(backup.data.readingState).toHaveLength(1)
    expect(backup.data.readingState[0]).toMatchObject({ bookId: 'a', chapterIndex: 3, charOffset: 0, progress: 1 })
    expect(backup.data.readingState[0].bookmarks).toEqual([
      { id: 'bm-2-9', chapterIndex: 2, charOffset: 9, label: 'Cool', createdAt: 1 },
    ])
    expect(warnings.join(' ')).toMatch(/unknown books/)
  })

  it('normalizes settings and ignores a non-object settings value', () => {
    const withSettings = parseBackup(envelope({ settings: { value: { themeMode: 'dark', reader: { fontSize: 999 } }, updatedAt: 42 } }))
    expect(withSettings.backup.data.settings?.value.themeMode).toBe('dark')
    expect(withSettings.backup.data.settings?.value.reader.fontSize).toBe(32)
    expect(withSettings.backup.data.settings?.updatedAt).toBe(42)
    expect(parseBackup(envelope({ settings: 'x' })).backup.data.settings).toBeNull()
  })

  it('warns when a section is not a list', () => {
    const { warnings } = parseBackup(envelope({ books: { not: 'a list' } }))
    expect(warnings.join(' ')).toMatch(/"books" was not a list/)
  })
})
