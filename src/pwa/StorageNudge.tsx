import { useEffect, useState } from 'react'
import { Button } from '@/components/ui'

const DISMISSED_KEY = 'boundless-storage-nudge-dismissed'

/** `true` / `false` once known, `null` while unknown or when the browser can't say. */
async function readPersisted(): Promise<boolean | null> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persisted) return null
  try {
    return await navigator.storage.persisted()
  } catch {
    return null
  }
}

function wasDismissed(): boolean {
  try {
    return localStorage.getItem(DISMISSED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Browsers may delete a web app's data when the disk is nearly full, unless the app has been granted
 * "persistent storage". Once there are books in the library, offer that protection — once, politely.
 * Hidden when already protected, when the browser can't do it, or after the owner dismisses it.
 */
export default function StorageNudge({ bookCount }: { bookCount: number }) {
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const [dismissed, setDismissed] = useState(wasDismissed)
  const [denied, setDenied] = useState(false)

  useEffect(() => {
    let cancelled = false
    void readPersisted().then((p) => {
      if (!cancelled) setPersisted(p)
    })
    return () => {
      cancelled = true
    }
  }, [])

  if (bookCount === 0 || persisted !== false || dismissed) return null

  async function protect() {
    try {
      const granted = await navigator.storage.persist()
      setPersisted(granted)
      setDenied(!granted)
    } catch {
      setDenied(true)
    }
  }

  function dismiss() {
    try {
      localStorage.setItem(DISMISSED_KEY, '1')
    } catch {
      /* private mode: just hide it for this visit */
    }
    setDismissed(true)
  }

  return (
    // Text on its own line, buttons below it: on a phone the message gets the full width instead of a narrow column.
    <div className="flex flex-col gap-3 rounded-xl border border-border bg-panel p-3 text-sm sm:flex-row sm:items-center" role="status" data-testid="storage-nudge">
      <p className="sm:min-w-0 sm:flex-1">
        {denied
          ? 'The browser did not grant protection this time (some browsers only allow it for installed apps or sites you use often). Keep a backup too: Settings → Backup & restore.'
          : 'Your library lives in this browser. If the device runs very low on space, the browser may clear it. Protect it so that cannot happen.'}
      </p>
      <div className="flex flex-wrap gap-2">
        {!denied && (
          <Button variant="primary" onClick={() => void protect()}>
            Protect my library
          </Button>
        )}
        <Button onClick={dismiss}>{denied ? 'OK' : 'Not now'}</Button>
      </div>
    </div>
  )
}
