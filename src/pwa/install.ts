import { useSyncExternalStore } from 'react'

/**
 * "Install app" support. Browsers that can install the app (Chrome, Edge, Android) fire
 * `beforeinstallprompt` once, early — so `startInstallCapture()` is called from `main.tsx` before
 * React renders, and the event is kept until the owner presses "Install".
 */
interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export interface InstallState {
  /** The browser is offering to install right now (the Install button works). */
  canPrompt: boolean
  /** Already running as an installed app. */
  installed: boolean
}

export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const nav = navigator as Navigator & { standalone?: boolean }
  return window.matchMedia?.('(display-mode: standalone)').matches === true || nav.standalone === true
}

let deferred: BeforeInstallPromptEvent | null = null
let state: InstallState = { canPrompt: false, installed: false }
const listeners = new Set<() => void>()
let started = false

function set(next: InstallState) {
  state = next
  listeners.forEach((l) => l())
}

export function startInstallCapture(): void {
  if (started || typeof window === 'undefined') return
  started = true
  set({ canPrompt: false, installed: isStandalone() })
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // we show our own button instead of the browser's mini-bar
    deferred = e as BeforeInstallPromptEvent
    set({ ...state, canPrompt: true })
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    set({ canPrompt: false, installed: true })
  })
}

export function useInstallState(): InstallState {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => state,
  )
}

/** Shows the browser's install dialog. Returns what the owner chose (or `unavailable`). */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferred
  if (!event) return 'unavailable'
  deferred = null // an install prompt can only be used once
  set({ ...state, canPrompt: false })
  await event.prompt()
  const { outcome } = await event.userChoice
  return outcome
}

/** What to tell the owner when the browser is not offering an Install button right now. */
export function installHelp(userAgent: string): string {
  const ua = userAgent.toLowerCase()
  if (/iphone|ipad|ipod/.test(ua)) return 'On iPhone/iPad: tap the Share button in Safari, then “Add to Home Screen”.'
  // Only Chrome (with Google Play services) and Samsung Internet add an app-drawer entry on Android.
  // Brave and other browsers only pin a browser-badged home-screen shortcut.
  if (/android/.test(ua)) {
    return 'On Android, use Chrome for an app-drawer install: open Boundless in Chrome, then the menu (⋮) → “Install app”. Brave and other browsers only add a home-screen shortcut.'
  }
  if (/edg\//.test(ua)) return 'In Edge: open the menu (…) → Apps → “Install this site as an app”, or use the install icon in the address bar.'
  if (/chrome|crios|chromium/.test(ua)) return 'In Chrome: use the install icon at the right end of the address bar, or the menu (⋮) → “Install Boundless…”.'
  return 'Look for “Install” or “Add to Home Screen” in your browser’s menu. (Firefox on desktop cannot install web apps.)'
}
