import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { RouteBoundary } from '@/components/ErrorBoundary'
import Layout from '@/components/Layout'
import UpdateBanner from '@/pwa/UpdateBanner'
import { startSeeding } from '@/dictionary/seeding'
import { useSettings } from '@/hooks/useSettings'
import { useTheme } from '@/hooks/useTheme'
import BackupRestoreScreen from '@/screens/BackupRestoreScreen'
import DictionarySettingsScreen from '@/screens/DictionarySettingsScreen'
import LibraryScreen from '@/screens/LibraryScreen'
import ReaderScreen from '@/screens/ReaderScreen'
import SettingsScreen from '@/screens/SettingsScreen'
import SyncSettingsScreen from '@/screens/SyncSettingsScreen'
import { useAutoSync } from '@/sync/useAutoSync'

export default function App() {
  const { settings } = useSettings()
  useTheme(settings.themeMode)
  // Cloud sync (Phase 4): does nothing at all unless the owner has set it up and switched it on.
  useAutoSync()

  // Install the built-in series glossaries in the background (once; skipped for packs already there or removed on purpose).
  useEffect(() => {
    void startSeeding()
  }, [])

  return (
    <>
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<LibraryScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="settings/backup" element={<BackupRestoreScreen />} />
        <Route path="settings/dictionary" element={<DictionarySettingsScreen />} />
        <Route path="settings/sync" element={<SyncSettingsScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      {/* The reader lives OUTSIDE the shell (no nav bars) — fullscreen like the Flutter app. */}
      <Route
        path="read/:bookId"
        element={
          <RouteBoundary scope="app">
            <ReaderScreen />
          </RouteBoundary>
        }
      />
    </Routes>
    <UpdateBanner />
    </>
  )
}
