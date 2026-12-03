/**
 * Cloud sync settings (Phase 4). Stored in IndexedDB at `kv['sync-config']` and nowhere else:
 * the token and passphrase are secrets, so they are never written to a backup file (there is a
 * test for that) and never leave the device except to talk to the owner's own Worker.
 */

/** What the last successful sync did (shown in Settings). */
export interface SyncSummary {
  booksAdded: number
  booksUpdated: number
  booksRemoved: number
  progressChanged: number
  settingsChanged: boolean
  /** Did this sync upload a newer library to the cloud? */
  uploaded: boolean
}

export interface SyncConfig {
  /** Master switch. While `false` nothing runs and nothing is uploaded. */
  enabled: boolean
  /** Address of the owner's Worker, e.g. `https://boundless-sync.you.workers.dev`. */
  workerUrl: string
  /** Shared secret that the Worker checks (`SYNC_TOKEN` there). */
  token: string
  /** Optional. When set, the library is encrypted on this device before upload. */
  passphrase: string
  lastSyncedAt: number | null
  lastError: string | null
  lastSummary: SyncSummary | null
}

export const DEFAULT_SYNC_CONFIG: SyncConfig = {
  enabled: false,
  workerUrl: '',
  token: '',
  passphrase: '',
  lastSyncedAt: null,
  lastError: null,
  lastSummary: null,
}

function str(value: unknown): string {
  return typeof value === 'string' ? value : ''
}

function count(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0
}

function normalizeSummary(raw: unknown): SyncSummary | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  return {
    booksAdded: count(r.booksAdded),
    booksUpdated: count(r.booksUpdated),
    booksRemoved: count(r.booksRemoved),
    progressChanged: count(r.progressChanged),
    settingsChanged: r.settingsChanged === true,
    uploaded: r.uploaded === true,
  }
}

/** Turns whatever is stored (possibly missing or damaged) into a complete config. */
export function normalizeSyncConfig(raw: unknown): SyncConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_SYNC_CONFIG }
  const r = raw as Record<string, unknown>
  return {
    enabled: r.enabled === true,
    workerUrl: str(r.workerUrl),
    token: str(r.token),
    passphrase: str(r.passphrase),
    lastSyncedAt: typeof r.lastSyncedAt === 'number' && Number.isFinite(r.lastSyncedAt) ? r.lastSyncedAt : null,
    lastError: typeof r.lastError === 'string' && r.lastError ? r.lastError : null,
    lastSummary: normalizeSummary(r.lastSummary),
  }
}

export type UrlCheck = { ok: true; url: string } | { ok: false; message: string }

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]'])

/**
 * Cleans up the Worker address the owner typed. `https` is required (the token travels with every
 * request); plain `http` is only accepted for this computer (the dev test server).
 */
export function normalizeWorkerUrl(input: string): UrlCheck {
  const text = input.trim()
  if (!text) return { ok: false, message: 'Enter the address of your sync Worker.' }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`
  let url: URL
  try {
    url = new URL(withScheme)
  } catch {
    return { ok: false, message: 'That does not look like a web address.' }
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && LOCAL_HOSTS.has(url.hostname))) {
    return { ok: false, message: 'The Worker address must start with https:// (plain http is only allowed for localhost).' }
  }
  if (url.username || url.password) return { ok: false, message: 'Do not put a user name or password in the address.' }
  const path = url.pathname.replace(/\/+$/, '')
  return { ok: true, url: `${url.origin}${path}` }
}

/** True only when sync is switched on AND fully set up. Everything else is "dormant". */
export function isSyncReady(config: SyncConfig): boolean {
  return config.enabled && config.token.length > 0 && normalizeWorkerUrl(config.workerUrl).ok
}
