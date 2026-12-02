import type { BoundlessDatabase } from '@/db/boundlessDb'
import { mergeSnapshots, summarizeChange, type ChangeSummary } from '@/library/merge'
import { applySnapshot, emptySnapshot, readSnapshot, type LibrarySnapshot } from '@/library/snapshot'
import { APP_VERSION } from '@/appInfo'
import { BACKUP_FORMAT, BACKUP_VERSION, type BackupFile } from './backupFormat'

/**
 * Export: database → backup object → JSON text.
 * Import: JSON text → (`parseBackup`) → preview → restore (merge or replace).
 */

/** How a backup is applied. */
export type RestoreMode = 'merge' | 'replace'

export async function buildBackup(database: BoundlessDatabase, now: Date = new Date()): Promise<BackupFile> {
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    appVersion: APP_VERSION,
    data: await readSnapshot(database),
  }
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2)
}

/** `boundless-backup-2026-12-01.json` (local date, so it matches the user's calendar). */
export function backupFileName(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `boundless-backup-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}

/** What the library will look like after restoring `backup` with `mode`. */
function resultingSnapshot(local: LibrarySnapshot, incoming: LibrarySnapshot, mode: RestoreMode): LibrarySnapshot {
  // Replace = "become the backup". Merging into an empty library also cleans up
  // contradictions inside the file (a book that is both present and tombstoned).
  return mode === 'merge' ? mergeSnapshots(local, incoming) : mergeSnapshots(emptySnapshot(), incoming)
}

/** Dry run for the "are you sure?" screen. Does not touch the database. */
export async function previewRestore(
  database: BoundlessDatabase,
  backup: BackupFile,
  mode: RestoreMode,
): Promise<ChangeSummary> {
  const local = await readSnapshot(database)
  return summarizeChange(local, resultingSnapshot(local, backup.data, mode))
}

/** Applies the backup. Returns what changed. */
export async function restoreBackup(
  database: BoundlessDatabase,
  backup: BackupFile,
  mode: RestoreMode,
): Promise<ChangeSummary> {
  const local = await readSnapshot(database)
  const result = resultingSnapshot(local, backup.data, mode)
  const summary = summarizeChange(local, result)
  await applySnapshot(database, result)
  return summary
}
