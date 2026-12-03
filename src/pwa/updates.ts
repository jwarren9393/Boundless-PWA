import { useSyncExternalStore } from 'react'

/**
 * Service-worker updates, the safe way.
 *
 * The app is cached for offline use by a service worker. When a new version is deployed, the new
 * worker downloads in the background and then WAITS. We tell the owner ("A new version is ready")
 * and only switch when they choose — swapping the app's files underneath an open book could break
 * a half-loaded part of the reader.
 */
export interface UpdateStatus {
  /** A newer version has downloaded and is waiting for the owner to restart the app. */
  needRefresh: boolean
  /** First install finished: everything needed to run offline is now stored. */
  offlineReady: boolean
}

let status: UpdateStatus = { needRefresh: false, offlineReady: false }
const listeners = new Set<() => void>()

function set(next: UpdateStatus) {
  status = next
  listeners.forEach((l) => l())
}

export const notifyNeedRefresh = () => set({ ...status, needRefresh: true })
export const notifyOfflineReady = () => set({ ...status, offlineReady: true })
export const dismissOfflineReady = () => set({ ...status, offlineReady: false })
export const dismissUpdate = () => set({ ...status, needRefresh: false })

export function useUpdateStatus(): UpdateStatus {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => status,
  )
}

let applyWaitingUpdate: ((reloadPage?: boolean) => Promise<void>) | null = null

/** Switches to the waiting version and reloads the app. */
export async function applyUpdate(): Promise<void> {
  await applyWaitingUpdate?.(true)
}

/** How often a running app checks for a newer version (also when it comes back to the foreground). */
const CHECK_EVERY_MS = 60 * 60 * 1000
const MIN_GAP_MS = 10 * 60 * 1000

/**
 * Registers the service worker (production builds only — the dev server deliberately has none).
 * Safe to call more than once.
 */
export async function registerServiceWorker(): Promise<void> {
  if (!import.meta.env.PROD || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return
  if (applyWaitingUpdate) return
  const { registerSW } = await import('virtual:pwa-register')

  let lastCheck = Date.now()
  const check = (registration: ServiceWorkerRegistration) => {
    if (navigator.onLine === false) return
    lastCheck = Date.now()
    // Failing to check (offline, server down) is normal and silent.
    registration.update().catch(() => undefined)
  }

  applyWaitingUpdate = registerSW({
    immediate: true,
    onNeedRefresh: notifyNeedRefresh,
    onOfflineReady: notifyOfflineReady,
    onRegisteredSW(_url, registration) {
      if (!registration) return
      setInterval(() => check(registration), CHECK_EVERY_MS)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && Date.now() - lastCheck > MIN_GAP_MS) check(registration)
      })
    },
  })
}
