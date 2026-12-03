import { APP_VERSION } from '@/appInfo'
import { BACKUP_FORMAT, BACKUP_VERSION, type BackupFile } from '@/backup/backupFormat'
import type { BoundlessDatabase } from '@/db/boundlessDb'
import { mergeSnapshots, snapshotsEqual, summarizeChange, type ChangeSummary } from '@/library/merge'
import { applySnapshot, emptySnapshot, readSnapshot, type LibrarySnapshot } from '@/library/snapshot'
import { decodeRemote, encodeRemote } from './envelope'
import { SyncError } from './errors'
import type { SyncTransport } from './httpTransport'

export interface SyncResult {
  /** Epoch ms when the sync finished. */
  at: number
  /** What this sync changed on THIS device. */
  summary: ChangeSummary
  /** Whether a newer library was uploaded. */
  uploaded: boolean
  /** The cloud had nothing yet (first sync from this setup). */
  remoteWasEmpty: boolean
}

/**
 * Merges `incoming` into the local library in ONE database transaction (read local → merge → write).
 * Doing all three together means a page turn or a new bookmark made while the sync is running can
 * never be overwritten by a stale copy. Nothing is written if the merge changes nothing.
 */
export async function mergeIntoLocal(
  database: BoundlessDatabase,
  incoming: LibrarySnapshot,
): Promise<{ merged: LibrarySnapshot; summary: ChangeSummary }> {
  return database.transaction(
    'rw',
    [database.books, database.readingState, database.tombstones, database.kv, database.bookFiles, database.covers],
    async () => {
      const local = await readSnapshot(database)
      const merged = mergeSnapshots(local, incoming)
      const summary = summarizeChange(local, merged)
      if (!snapshotsEqual(local, merged)) await applySnapshot(database, merged)
      return { merged, summary }
    },
  )
}

function addSummaries(a: ChangeSummary, b: ChangeSummary): ChangeSummary {
  return {
    booksAdded: a.booksAdded + b.booksAdded,
    booksUpdated: a.booksUpdated + b.booksUpdated,
    booksRemoved: a.booksRemoved + b.booksRemoved,
    progressChanged: a.progressChanged + b.progressChanged,
    settingsChanged: a.settingsChanged || b.settingsChanged,
  }
}

const NO_CHANGES: ChangeSummary = { booksAdded: 0, booksUpdated: 0, booksRemoved: 0, progressChanged: 0, settingsChanged: false }

/**
 * One sync round:
 *   1. download the cloud copy (decrypt + validate it)
 *   2. merge it into this device with the same rules as a backup merge ("newest edit wins")
 *   3. if the result differs from the cloud copy, upload it — but only if nobody else uploaded in
 *      the meantime (the Worker checks the version tag). If someone did, start again from step 1.
 *
 * Book files and covers are never uploaded; only the library details, progress, bookmarks, tags
 * and settings (a `LibrarySnapshot`).
 */
export async function runSync(
  database: BoundlessDatabase,
  options: { passphrase: string; transport: SyncTransport; now?: () => number; maxAttempts?: number },
): Promise<SyncResult> {
  const { passphrase, transport } = options
  const now = options.now ?? Date.now
  const maxAttempts = options.maxAttempts ?? 4

  let summary = NO_CHANGES
  let remoteWasEmpty = false

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const remote = await transport.pull()
    remoteWasEmpty = remote === null
    const incoming = remote ? (await decodeRemote(remote.body, passphrase)).backup.data : emptySnapshot()

    const { merged, summary: changes } = await mergeIntoLocal(database, incoming)
    summary = addSummaries(summary, changes)

    if (remote && snapshotsEqual(incoming, merged)) {
      return { at: now(), summary, uploaded: false, remoteWasEmpty }
    }

    // Nothing to share yet (empty library, never saved settings) → do not create an empty cloud file.
    if (!remote && merged.books.length === 0 && merged.tombstones.length === 0 && merged.settings === null) {
      return { at: now(), summary, uploaded: false, remoteWasEmpty }
    }

    const backup: BackupFile = {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exportedAt: new Date(now()).toISOString(),
      appVersion: APP_VERSION,
      data: merged,
    }
    const body = await encodeRemote(backup, passphrase)
    const pushed = await transport.push(body, remote?.etag ?? null)
    if (pushed.ok) return { at: now(), summary, uploaded: true, remoteWasEmpty }
    // conflict → another device uploaded between our download and upload; go round again.
  }

  throw new SyncError('conflict', 'Another device kept changing the cloud library while syncing. Try again in a moment.')
}
