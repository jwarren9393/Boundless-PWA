import { useLocation } from 'react-router-dom'
import { Button } from '@/components/ui'
import { applyUpdate, dismissOfflineReady, dismissUpdate, useUpdateStatus } from './updates'

/**
 * A quiet bar that appears when (a) a new version is ready, or (b) the app has just finished
 * saving itself for offline use. Never shown while reading, so it can't interrupt a page.
 */
export default function UpdateBanner() {
  const { needRefresh, offlineReady } = useUpdateStatus()
  const reading = useLocation().pathname.startsWith('/read/')
  if (reading || (!needRefresh && !offlineReady)) return null

  return (
    <div
      className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-md flex-wrap items-center gap-3 rounded-xl border border-accent bg-surface p-3 text-sm shadow-xl md:bottom-4 md:left-auto md:right-4"
      role="status"
      data-testid="update-banner"
    >
      {needRefresh ? (
        <>
          <span className="min-w-0 flex-1">A new version of Boundless is ready.</span>
          <Button variant="primary" onClick={() => void applyUpdate()}>
            Restart now
          </Button>
          <Button onClick={dismissUpdate}>Later</Button>
        </>
      ) : (
        <>
          <span className="min-w-0 flex-1">Boundless is ready to work offline.</span>
          <Button onClick={dismissOfflineReady}>OK</Button>
        </>
      )}
    </div>
  )
}
