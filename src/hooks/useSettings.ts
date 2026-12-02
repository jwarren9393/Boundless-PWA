import { useCallback } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '@/db/boundlessDb'
import { loadSettings, updateSettings } from '@/db/repo'
import { DEFAULT_SETTINGS, type AppSettings } from '@/models/settings'

type SettingsPatch = Parameters<typeof updateSettings>[1]

/**
 * Live app settings. Components re-render automatically whenever settings
 * change in the database (including after a backup restore).
 */
export function useSettings(): { settings: AppSettings; update: (patch: SettingsPatch) => Promise<void> } {
  const settings = useLiveQuery(() => loadSettings(db), [], DEFAULT_SETTINGS)
  const update = useCallback(async (patch: SettingsPatch) => {
    await updateSettings(db, patch)
  }, [])
  return { settings, update }
}
