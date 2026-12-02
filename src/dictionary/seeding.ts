import { useSyncExternalStore } from 'react'
import { db } from '@/db/boundlessDb'
import { ensureBundledGlossaries, type SeedResult } from './bundled'

/**
 * Installs the bundled series glossaries in the background when the app starts, and lets the
 * Settings screen show how that is going. One run at a time; a failed pack (for example offline on
 * the very first launch) is retried on the next launch or with the "Try again" button.
 */
export interface SeedStatus {
  running: boolean
  /** Name of the pack being installed right now. */
  current?: string
  failed: SeedResult['failed']
}

let status: SeedStatus = { running: false, failed: [] }
let running: Promise<void> | null = null
const listeners = new Set<() => void>()

function set(next: SeedStatus) {
  status = next
  listeners.forEach((l) => l())
}

export function startSeeding(): Promise<void> {
  if (running) return running
  set({ running: true, failed: [] })
  running = ensureBundledGlossaries(db, undefined, (spec) => set({ ...status, current: spec.name }))
    .then((result) => set({ running: false, failed: result.failed }))
    .catch((e: unknown) => set({ running: false, failed: [{ id: '*', message: e instanceof Error ? e.message : 'Unknown error' }] }))
    .finally(() => {
      running = null
    })
  return running
}

export function useSeedStatus(): SeedStatus {
  return useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => status,
  )
}
