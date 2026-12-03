import { BackupError, parseBackup, type BackupFile, type ParsedBackup } from '@/backup/backupFormat'
import { SyncError } from './errors'

/**
 * What is stored in the cloud.
 *
 *  - No passphrase: the file is simply a normal Boundless **backup file** (so you can download it
 *    from R2 and restore it by hand if you ever need to).
 *  - With a passphrase: the backup JSON is encrypted on this device (AES-256-GCM, key from
 *    PBKDF2-SHA-256) and wrapped in a small envelope. The cloud only ever sees scrambled bytes.
 */
export const SYNC_ENVELOPE_FORMAT = 'boundless-pwa-sync-encrypted'
export const SYNC_ENVELOPE_VERSION = 1
export const DEFAULT_KDF_ITERATIONS = 250_000
const MIN_ITERATIONS = 1_000
const MAX_ITERATIONS = 5_000_000

interface EncryptedEnvelope {
  format: typeof SYNC_ENVELOPE_FORMAT
  version: number
  kdf: 'PBKDF2-SHA256'
  iterations: number
  /** Base64. */
  salt: string
  iv: string
  ciphertext: string
}

function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

async function deriveKey(passphrase: string, salt: Uint8Array<ArrayBuffer>, iterations: number): Promise<CryptoKey> {
  const material = await crypto.subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

/** Turns a backup into the text that is uploaded. `passphrase === ''` means "do not encrypt". */
export async function encodeRemote(
  backup: BackupFile,
  passphrase: string,
  iterations: number = DEFAULT_KDF_ITERATIONS,
): Promise<string> {
  const plain = JSON.stringify(backup)
  if (!passphrase) return plain

  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveKey(passphrase, salt, iterations)
  const cipher = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(plain)))
  const envelope: EncryptedEnvelope = {
    format: SYNC_ENVELOPE_FORMAT,
    version: SYNC_ENVELOPE_VERSION,
    kdf: 'PBKDF2-SHA256',
    iterations,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(cipher),
  }
  return JSON.stringify(envelope)
}

function isEnvelope(raw: unknown): raw is Record<string, unknown> {
  return !!raw && typeof raw === 'object' && (raw as Record<string, unknown>).format === SYNC_ENVELOPE_FORMAT
}

/** Reads what was downloaded: decrypts if needed, then validates it like any backup file. */
export async function decodeRemote(text: string, passphrase: string): Promise<ParsedBackup> {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new SyncError('bad-remote', 'The file in the cloud is not valid JSON, so it is not a Boundless library.')
  }

  let plain = text
  if (isEnvelope(raw)) {
    if (!passphrase) {
      throw new SyncError(
        'needs-passphrase',
        'The library in the cloud is encrypted. Enter the same passphrase you used on the other device.',
      )
    }
    if (
      raw.version !== SYNC_ENVELOPE_VERSION ||
      typeof raw.salt !== 'string' ||
      typeof raw.iv !== 'string' ||
      typeof raw.ciphertext !== 'string' ||
      typeof raw.iterations !== 'number' ||
      !Number.isInteger(raw.iterations) ||
      raw.iterations < MIN_ITERATIONS ||
      raw.iterations > MAX_ITERATIONS
    ) {
      throw new SyncError('bad-remote', 'The encrypted library in the cloud is damaged or was made by a newer version of Boundless.')
    }
    try {
      const key = await deriveKey(passphrase, fromBase64(raw.salt), raw.iterations)
      const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64(raw.iv) }, key, fromBase64(raw.ciphertext))
      plain = new TextDecoder().decode(bytes)
    } catch {
      throw new SyncError('wrong-passphrase', 'Could not decrypt the cloud library. The passphrase is probably different from the one used on the other device.')
    }
  }

  try {
    return parseBackup(plain)
  } catch (e) {
    if (e instanceof BackupError) throw new SyncError('bad-remote', `The library in the cloud cannot be read: ${e.message}`)
    throw e
  }
}
