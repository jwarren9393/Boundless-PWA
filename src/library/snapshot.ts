import type { BoundlessDatabase } from '@/db/boundlessDb'
import { KV_KEYS } from '@/db/schema'
import type { BookRecord, ReadingState, Tombstone } from '@/models/book'
import { normalizeSettings, type AppSettings } from '@/models/settings'

/** Settings plus the time they were last changed (so merges can pick the newer copy). */
export interface SettingsRecord {
  value: AppSettings
  updatedAt: number
}

/**
 * Everything about the library that is worth backing up or syncing — and
 * nothing else. This is the single "exchange format" shared by:
 *   - JSON export / import (Phase 1)
 *   - Cloudflare R2 sync (Phase 4)
 * Book files, covers and sync credentials are deliberately NOT in here.
 */
export interface LibrarySnapshot {
  books: BookRecord[]
  readingState: ReadingState[]
  tombstones: Tombstone[]
  /** `null` = settings were never saved on that device (nothing to restore). */
  settings: SettingsRecord | null
}

export function emptySnapshot(): LibrarySnapshot {
  return { books: [], readingState: [], tombstones: [], settings: null }
}

/** Reads the current database into a snapshot. */
export async function readSnapshot(database: BoundlessDatabase): Promise<LibrarySnapshot> {
  return database.transaction('r', [database.books, database.readingState, database.tombstones, database.kv], async () => {
    const [books, readingState, tombstones, settingsRow] = await Promise.all([
      database.books.toArray(),
      database.readingState.toArray(),
      database.tombstones.toArray(),
      database.kv.get(KV_KEYS.appSettings),
    ])
    return {
      books,
      readingState,
      tombstones,
      settings: settingsRow
        ? { value: normalizeSettings(settingsRow.value), updatedAt: settingsRow.updatedAt }
        : null,
    }
  })
}

/**
 * Makes the database match `snapshot` exactly:
 *  - books/state/tombstones not in the snapshot are removed
 *    (a removed book also loses its stored file + cover)
 *  - rows in the snapshot are written as-is
 *  - settings are written only if the snapshot has some
 *
 * Both "Replace" (snapshot = the backup) and "Merge" (snapshot = merged result)
 * go through here, so there is only one write path to get right.
 */
export async function applySnapshot(database: BoundlessDatabase, snapshot: LibrarySnapshot): Promise<void> {
  await database.transaction(
    'rw',
    [database.books, database.readingState, database.tombstones, database.kv, database.bookFiles, database.covers],
    async () => {
      const keep = new Set(snapshot.books.map((b) => b.id))
      const existingIds = (await database.books.toCollection().primaryKeys()) as string[]
      const staleIds = existingIds.filter((id) => !keep.has(id))
      if (staleIds.length > 0) {
        await database.books.bulkDelete(staleIds)
        await database.bookFiles.bulkDelete(staleIds)
        await database.covers.bulkDelete(staleIds)
      }
      await database.books.bulkPut(snapshot.books)

      await database.readingState.clear()
      await database.readingState.bulkPut(snapshot.readingState)

      await database.tombstones.clear()
      await database.tombstones.bulkPut(snapshot.tombstones)

      if (snapshot.settings) {
        await database.kv.put({
          key: KV_KEYS.appSettings,
          value: snapshot.settings.value,
          updatedAt: snapshot.settings.updatedAt,
        })
      }
    },
  )
}
