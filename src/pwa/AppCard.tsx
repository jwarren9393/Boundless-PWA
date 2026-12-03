import { useState } from 'react'
import { APP_NAME, APP_VERSION } from '@/appInfo'
import { Button, Card, Notice } from '@/components/ui'
import { installHelp, promptInstall, useInstallState } from './install'
import { applyUpdate, useUpdateStatus } from './updates'

/** Settings → "App": install it, and see whether a newer version is waiting. */
export default function AppCard() {
  const install = useInstallState()
  const { needRefresh } = useUpdateStatus()
  const [message, setMessage] = useState<string | null>(null)

  async function doInstall() {
    const result = await promptInstall()
    if (result === 'accepted') setMessage('Installing… you will find Boundless with your other apps.')
    else if (result === 'dismissed') setMessage('Not installed. You can try again any time.')
  }

  return (
    <Card title="App">
      <div className="space-y-3 text-sm">
        <p>
          {APP_NAME} {APP_VERSION}
        </p>

        {install.installed ? (
          <p className="text-muted">Installed — you are running {APP_NAME} as an app. It works offline.</p>
        ) : install.canPrompt ? (
          <div className="space-y-2">
            <p className="text-muted">Install Boundless to open it from your desktop or home screen, in its own window, and use it offline.</p>
            <Button variant="primary" onClick={() => void doInstall()}>
              Install app
            </Button>
          </div>
        ) : (
          <p className="text-muted">
            {typeof navigator === 'undefined' ? '' : installHelp(navigator.userAgent)} (Installing needs the https address or localhost, and the built app —
            not the development server.)
          </p>
        )}

        {needRefresh && (
          <Notice tone="info">
            A new version is ready.{' '}
            <button type="button" className="font-semibold text-accent underline" onClick={() => void applyUpdate()}>
              Restart to update
            </button>
          </Notice>
        )}
        {message && <Notice tone="info">{message}</Notice>}
      </div>
    </Card>
  )
}
