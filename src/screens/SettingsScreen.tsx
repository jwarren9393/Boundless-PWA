import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { APP_NAME, APP_VERSION } from '@/appInfo'
import ShortcutList from '@/components/ShortcutList'
import ThemePicker from '@/components/ThemePicker'
import { Button, Card } from '@/components/ui'
import { db } from '@/db/boundlessDb'
import { loadSyncConfig } from '@/db/repo'
import { addBulkDemoBooks, addDemoBooks, removeBulkDemoBooks } from '@/dev/demoData'
import { useSettings } from '@/hooks/useSettings'
import { formatBytes } from '@/library/formatBytes'
import FontPicker from '@/reader/FontPicker'
import { ensureFont } from '@/reader/fonts'
import { fontStack } from '@/reader/typography'
import AppCard from '@/pwa/AppCard'
import { ALL_SHORTCUTS } from '@/shortcuts'
import { APP_THEME_LABELS, READER_THEME_INFO } from '@/theme/themes'
import {
  FONT_SIZE_RANGE,
  LINE_HEIGHT_RANGE,
  READER_THEMES,
  THEME_MODES,
  type ReaderTheme,
  type ThemeMode,
} from '@/models/settings'

const APP_THEME_OPTIONS = THEME_MODES.map((id) => ({ id, label: APP_THEME_LABELS[id] }))
const READER_THEME_OPTIONS = READER_THEMES.map((id) => ({ id, label: READER_THEME_INFO[id].label }))

export default function SettingsScreen() {
  const { settings, update } = useSettings()
  const syncConfig = useLiveQuery(() => loadSyncConfig(db), [])
  // The preview paragraph needs the chosen font loaded (it is cached after the first time).
  useEffect(() => {
    void ensureFont(settings.reader.fontFamily)
  }, [settings.reader.fontFamily])

  return (
    <div className="space-y-6">
      <h1 className="font-serif text-2xl font-semibold">Settings</h1>

      <Card title="Appearance">
        <div className="space-y-2">
          <span className="text-sm">App theme</span>
          <ThemePicker<ThemeMode>
            label="App theme"
            scope="app"
            options={APP_THEME_OPTIONS}
            value={settings.themeMode}
            onChange={(themeMode) => void update({ themeMode })}
            columns="grid-cols-2 sm:grid-cols-3 lg:grid-cols-5"
          />
          <p className="text-xs text-muted">System follows your device’s light or dark setting. The others are fixed colour schemes.</p>
        </div>
      </Card>

      <Card title="Reading defaults">
        <div className="space-y-5">
          <label className="block text-sm">
            <span className="mb-1 flex justify-between">
              <span>Font size</span>
              <span className="text-muted">{settings.reader.fontSize}px</span>
            </span>
            <input
              type="range"
              className="w-full accent-accent"
              min={FONT_SIZE_RANGE.min}
              max={FONT_SIZE_RANGE.max}
              step={FONT_SIZE_RANGE.step}
              value={settings.reader.fontSize}
              onChange={(e) => void update({ reader: { fontSize: Number(e.target.value) } })}
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 flex justify-between">
              <span>Line height</span>
              <span className="text-muted">{settings.reader.lineHeight.toFixed(1)}</span>
            </span>
            <input
              type="range"
              className="w-full accent-accent"
              min={LINE_HEIGHT_RANGE.min}
              max={LINE_HEIGHT_RANGE.max}
              step={LINE_HEIGHT_RANGE.step}
              value={settings.reader.lineHeight}
              onChange={(e) => void update({ reader: { lineHeight: Number(e.target.value) } })}
            />
          </label>
          <div className="space-y-2">
            <span className="text-sm">Reader theme</span>
            <ThemePicker<ReaderTheme>
              label="Reader theme"
              scope="reader"
              options={READER_THEME_OPTIONS}
              value={settings.reader.theme}
              onChange={(theme) => void update({ reader: { theme } })}
              columns="grid-cols-3 sm:grid-cols-4 lg:grid-cols-6"
            />
          </div>
          <div className="space-y-2">
            <span className="text-sm">Reader font</span>
            <FontPicker value={settings.reader.fontFamily} onChange={(fontFamily) => void update({ reader: { fontFamily } })} />
          </div>
          <div
            data-reader-theme={settings.reader.theme}
            data-testid="reading-preview"
            className="rounded-lg border border-border bg-bg p-4 text-text"
            style={{ fontFamily: fontStack(settings.reader.fontFamily), fontSize: settings.reader.fontSize, lineHeight: settings.reader.lineHeight }}
          >
            <p className="m-0">
              It was a bright cold day in April, and the clocks were striking thirteen. Every word you read here is drawn with the theme, font, size
              and line height you have chosen.
            </p>
          </div>
          <p className="text-xs text-muted">These are the starting values for every book. You can also change them inside the reader (Appearance).</p>
        </div>
      </Card>
      <Card title="Dictionary &amp; glossaries">
        <p className="mb-3 text-sm text-muted">
          Look up words while reading. Series glossaries (Tolkien, A Song of Ice and Fire, Cosmere, Wheel of Time) come built in; add your own
          glossary files or install an English dictionary pack.
        </p>
        <Link
          to="/settings/dictionary"
          className="inline-block rounded-lg border border-border bg-panel px-4 py-2 text-sm font-medium hover:opacity-80"
        >
          Manage dictionary &amp; glossaries
        </Link>
      </Card>

      <Card title="Backup &amp; restore">
        <p className="mb-3 text-sm text-muted">
          Save your library details, reading progress, bookmarks, tags and settings to a JSON file — and bring them back
          on any device.
        </p>
        <Link
          to="/settings/backup"
          className="inline-block rounded-lg border border-border bg-panel px-4 py-2 text-sm font-medium hover:opacity-80"
        >
          Open backup &amp; restore
        </Link>
      </Card>

      <Card title="Cloud sync (Cloudflare R2)">
        <p className="mb-3 text-sm text-muted">
          {syncConfig?.enabled
            ? `Sync is on${syncConfig.lastSyncedAt ? ` — last synced ${new Date(syncConfig.lastSyncedAt).toLocaleString()}` : ''}.`
            : 'Off. Optional: keep progress, bookmarks and tags the same on all your devices through your own Cloudflare account. Nothing is uploaded until you set it up and turn it on.'}
        </p>
        <Link
          to="/settings/sync"
          className="inline-block rounded-lg border border-border bg-panel px-4 py-2 text-sm font-medium hover:opacity-80"
        >
          {syncConfig?.enabled ? 'Manage cloud sync' : 'Set up cloud sync'}
        </Link>
      </Card>

      <StorageCard />

      <AppCard />

      <Card title="Keyboard shortcuts">
        <ShortcutList groups={ALL_SHORTCUTS} />
      </Card>

      {import.meta.env.DEV && (
        <Card title="Developer (dev builds only)">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void addDemoBooks(db)}>Add demo books</Button>
            <Button onClick={() => void addBulkDemoBooks(db, 3000)}>Add 3,000 test books</Button>
            <Button onClick={() => void removeBulkDemoBooks(db)}>Remove test books</Button>
          </div>
        </Card>
      )}

      <p className="text-center text-xs text-muted">
        {APP_NAME} PWA {APP_VERSION} · everything stays on this device
      </p>
    </div>
  )
}

/**
 * Browsers may evict an offline app's data when the disk is low unless the app
 * is granted "persistent storage". For a library you care about, ask for it.
 */
function StorageCard() {
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null)
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const supported = typeof navigator !== 'undefined' && !!navigator.storage

  useEffect(() => {
    if (!supported) return
    void navigator.storage.estimate().then((e) => setUsage({ used: e.usage ?? 0, quota: e.quota ?? 0 }))
    void navigator.storage.persisted?.().then(setPersisted)
  }, [supported])

  async function requestPersistence() {
    setPersisted(await navigator.storage.persist())
  }

  return (
    <Card title="Storage">
      {!supported ? (
        <p className="text-sm text-muted">This browser does not report storage information.</p>
      ) : (
        <div className="space-y-2 text-sm">
          <p>
            Using {usage ? formatBytes(usage.used) : '…'}
            {usage && usage.quota > 0 ? ` of about ${formatBytes(usage.quota)} available` : ''}.
          </p>
          <p className="text-muted">
            {persisted
              ? 'Protected: the browser will not clear your library when disk space runs low.'
              : 'Not protected: if the device runs very low on space, the browser may clear this app’s data. Ask for protection to prevent that.'}
          </p>
          {persisted === false && <Button onClick={() => void requestPersistence()}>Protect my library</Button>}
        </div>
      )}
    </Card>
  )
}
