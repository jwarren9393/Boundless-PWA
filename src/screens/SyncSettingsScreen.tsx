import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, Notice } from '@/components/ui'
import { db } from '@/db/boundlessDb'
import { clearSyncConfig, loadSyncConfig, saveSyncConfig } from '@/db/repo'
import { isSyncReady, normalizeWorkerUrl, type SyncConfig } from '@/sync/config'
import { describeSummary } from '@/sync/describe'
import { SyncError } from '@/sync/errors'
import { createHttpTransport } from '@/sync/httpTransport'
import { syncNow, useSyncRunning } from '@/sync/syncService'

type Message = { tone: 'info' | 'success' | 'error'; text: string } | null

export default function SyncSettingsScreen() {
  // `undefined` while the saved settings load; the form is created once they are here.
  const config = useLiveQuery(() => loadSyncConfig(db), [])
  return (
    <div className="space-y-5">
      <div>
        <Link to="/settings" className="text-sm text-accent underline">
          ← Settings
        </Link>
        <h1 className="mt-1 font-serif text-2xl font-semibold">Cloud sync</h1>
        <p className="text-sm text-muted">
          Keep your reading progress, bookmarks, tags and settings the same on all your devices, through <em>your own</em> Cloudflare account.
          It is off until you set it up, and nothing is uploaded before then. Book files are <strong>not</strong> uploaded — on a new device, add the
          same book files again and your progress is attached automatically.
        </p>
      </div>
      {config === undefined ? <p className="text-sm text-muted">Loading…</p> : <SyncForm key="form" saved={config} />}
      <StatusCard saved={config} />
    </div>
  )
}

function SyncForm({ saved }: { saved: SyncConfig }) {
  const [workerUrl, setWorkerUrl] = useState(saved.workerUrl)
  const [token, setToken] = useState(saved.token)
  const [passphrase, setPassphrase] = useState(saved.passphrase)
  const [enabled, setEnabled] = useState(saved.enabled)
  const [reveal, setReveal] = useState(false)
  const [message, setMessage] = useState<Message>(null)
  const [testing, setTesting] = useState(false)
  const [confirmForget, setConfirmForget] = useState(false)

  const dirty =
    workerUrl !== saved.workerUrl || token !== saved.token || passphrase !== saved.passphrase || enabled !== saved.enabled
  const isConfigured = saved.workerUrl !== '' || saved.token !== ''

  async function save() {
    const url = workerUrl.trim() === '' ? { ok: true as const, url: '' } : normalizeWorkerUrl(workerUrl)
    if (!url.ok) {
      setMessage({ tone: 'error', text: url.message })
      return
    }
    if (enabled && (url.url === '' || token.trim() === '')) {
      setMessage({ tone: 'error', text: 'To turn sync on, fill in the Worker address and the token first.' })
      return
    }
    const next = await saveSyncConfig(db, { workerUrl: url.url, token: token.trim(), passphrase, enabled })
    setWorkerUrl(next.workerUrl)
    setToken(next.token)
    setMessage({
      tone: 'success',
      text: next.enabled ? 'Saved. Sync is on — press “Sync now” to run it for the first time.' : 'Saved. Sync is off.',
    })
  }

  async function test() {
    const url = normalizeWorkerUrl(workerUrl)
    if (!url.ok) {
      setMessage({ tone: 'error', text: url.message })
      return
    }
    if (token.trim() === '') {
      setMessage({ tone: 'error', text: 'Enter the token first.' })
      return
    }
    setTesting(true)
    setMessage({ tone: 'info', text: 'Testing…' })
    try {
      const result = await createHttpTransport(url.url, token.trim()).ping()
      setMessage({
        tone: 'success',
        text: result.hasLibrary
          ? 'Connected. The cloud already holds a library — the first sync will merge it with this device.'
          : 'Connected. The cloud is empty — the first sync will upload this device’s library.',
      })
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof SyncError ? e.message : 'The test failed.' })
    } finally {
      setTesting(false)
    }
  }

  async function forget() {
    await clearSyncConfig(db)
    setWorkerUrl('')
    setToken('')
    setPassphrase('')
    setEnabled(false)
    setConfirmForget(false)
    setMessage({ tone: 'success', text: 'Sync settings removed from this device. Nothing was deleted from the cloud.' })
  }

  const fieldClass = 'mt-1 w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm'

  return (
    <Card title="Set up">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className="block text-sm">
          <span className="font-medium">Worker address</span>
          <input
            className={fieldClass}
            type="text"
            inputMode="url"
            autoComplete="off"
            spellCheck={false}
            placeholder="https://boundless-sync.your-name.workers.dev"
            value={workerUrl}
            onChange={(e) => setWorkerUrl(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Token</span>
          <input
            className={fieldClass}
            type={reveal ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            placeholder="The SYNC_TOKEN secret you set on the Worker"
            value={token}
            onChange={(e) => setToken(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Passphrase (optional)</span>
          <input
            className={fieldClass}
            type={reveal ? 'text' : 'password'}
            autoComplete="off"
            spellCheck={false}
            placeholder="Leave empty to store your library unencrypted"
            value={passphrase}
            onChange={(e) => setPassphrase(e.target.value)}
          />
          <span className="mt-1 block text-xs text-muted">
            With a passphrase your library is scrambled on this device before upload, so not even Cloudflare can read it. Use the{' '}
            <strong>same passphrase on every device</strong>. If you forget it, the cloud copy cannot be recovered (the library on your devices is
            unaffected).
          </span>
        </label>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={reveal} onChange={(e) => setReveal(e.target.checked)} />
          Show token and passphrase
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          Turn sync on
        </label>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="primary" disabled={!dirty}>
            Save
          </Button>
          <Button type="button" onClick={() => void test()} disabled={testing}>
            Test connection
          </Button>
          {isConfigured &&
            (confirmForget ? (
              <>
                <Button type="button" variant="danger" onClick={() => void forget()}>
                  Yes, forget these settings
                </Button>
                <Button type="button" onClick={() => setConfirmForget(false)}>
                  Cancel
                </Button>
              </>
            ) : (
              <Button type="button" onClick={() => setConfirmForget(true)}>
                Forget settings
              </Button>
            ))}
        </div>
        {dirty && <p className="text-xs text-muted">You have unsaved changes.</p>}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
      </form>
    </Card>
  )
}

function StatusCard({ saved }: { saved: SyncConfig | undefined }) {
  const running = useSyncRunning()
  const [message, setMessage] = useState<Message>(null)
  const ready = saved ? isSyncReady(saved) : false

  async function run() {
    setMessage(null)
    const report = await syncNow()
    if (report.status === 'error') setMessage({ tone: 'error', text: report.message })
    else if (report.status === 'ok') setMessage({ tone: 'success', text: 'Sync finished.' })
  }

  return (
    <Card title="Status">
      <div className="space-y-2 text-sm">
        <p>
          {!saved || !saved.enabled
            ? 'Sync is off.'
            : ready
              ? 'Sync is on. It runs when the app opens, when you come back to it, and after you close a book.'
              : 'Sync is switched on but not fully set up (address or token missing).'}
        </p>
        {saved?.lastSyncedAt != null && (
          <p className="text-muted">Last synced: {new Date(saved.lastSyncedAt).toLocaleString()}</p>
        )}
        {saved?.lastSummary && <p className="text-muted">{describeSummary(saved.lastSummary)}</p>}
        {saved?.lastError && <Notice tone="error">Last attempt failed: {saved.lastError}</Notice>}
        {message && <Notice tone={message.tone}>{message.text}</Notice>}
        <Button variant="primary" onClick={() => void run()} disabled={!ready || running}>
          {running ? 'Syncing…' : 'Sync now'}
        </Button>
      </div>
    </Card>
  )
}
