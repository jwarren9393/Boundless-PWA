import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from '@/components/Layout'
import { startSeeding } from '@/dictionary/seeding'
import { useSettings } from '@/hooks/useSettings'
import { useTheme } from '@/hooks/useTheme'
import BackupRestoreScreen from '@/screens/BackupRestoreScreen'
import DictionarySettingsScreen from '@/screens/DictionarySettingsScreen'
import LibraryScreen from '@/screens/LibraryScreen'
import ReaderScreen from '@/screens/ReaderScreen'
import SettingsScreen from '@/screens/SettingsScreen'

export default function App() {
  const { settings } = useSettings()
  useTheme(settings.themeMode)

  // Install the built-in series glossaries in the background (once; skipped for packs already there or removed on purpose).
  useEffect(() => {
    void startSeeding()
  }, [])

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<LibraryScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="settings/backup" element={<BackupRestoreScreen />} />
        <Route path="settings/dictionary" element={<DictionarySettingsScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      {/* The reader lives OUTSIDE the shell (no nav bars) — fullscreen like the Flutter app. */}
      <Route path="read/:bookId" element={<ReaderScreen />} />
    </Routes>
  )
}
