import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from '@/components/Layout'
import { useSettings } from '@/hooks/useSettings'
import { useTheme } from '@/hooks/useTheme'
import BackupRestoreScreen from '@/screens/BackupRestoreScreen'
import LibraryScreen from '@/screens/LibraryScreen'
import ReaderScreen from '@/screens/ReaderScreen'
import SettingsScreen from '@/screens/SettingsScreen'

export default function App() {
  const { settings } = useSettings()
  useTheme(settings.themeMode)

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<LibraryScreen />} />
        <Route path="settings" element={<SettingsScreen />} />
        <Route path="settings/backup" element={<BackupRestoreScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
      {/* The reader lives OUTSIDE the shell (no nav bars) — fullscreen like the Flutter app. */}
      <Route path="read/:bookId" element={<ReaderScreen />} />
    </Routes>
  )
}
