import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { Button, Card, Notice } from '@/components/ui'
import { db } from '@/db/boundlessDb'
import { BUNDLED_GLOSSARIES, GLOSSARY_ATTRIBUTION } from '@/dictionary/bundled'
import { getDictionaryMeta, removeDictionary } from '@/dictionary/dictionary'
import { DictionaryPackError, installDictionaryPack, type DictionaryInstallProgress } from '@/dictionary/dictionaryPack'
import { clearOptOuts, getOptOuts, installGlossary, listGlossaries, parseGlossary, removeGlossary, setGlossaryEnabled } from '@/dictionary/glossaries'
import { readJsonBytes } from '@/dictionary/gzip'
import { startSeeding, useSeedStatus } from '@/dictionary/seeding'

type Message = { tone: 'info' | 'success' | 'error'; text: string } | null

export default function DictionarySettingsScreen() {
  return (
    <div className="space-y-5">
      <div>
        <Link to="/settings" className="text-sm text-accent underline">
          ← Settings
        </Link>
        <h1 className="mt-1 font-serif text-2xl font-semibold">Dictionary &amp; glossaries</h1>
        <p className="text-sm text-muted">
          In the reader, select a word and choose “Look up” (or press <kbd className="rounded border border-border px-1">D</kbd>). Series glossaries
          are checked first, then the English dictionary. Everything is stored on this device and works offline.
        </p>
      </div>
      <GlossariesCard />
      <DictionaryCard />
    </div>
  )
}

function GlossariesCard() {
  const packs = useLiveQuery(() => listGlossaries(db), [])
  const optOuts = useLiveQuery(() => getOptOuts(db), [], [])
  const seed = useSeedStatus()
  const input = useRef<HTMLInputElement>(null)
  const [message, setMessage] = useState<Message>(null)
  const [confirmRemove, setConfirmRemove] = useState<string | null>(null)

  const missingBundled = BUNDLED_GLOSSARIES.filter((g) => !packs?.some((p) => p.id === g.id))

  async function importCustom(file: File) {
    try {
      const raw = await readJsonBytes(new Uint8Array(await file.arrayBuffer()))
      const parsed = parseGlossary(raw, file.name.replace(/\.(json|gz)+$/i, ''))
      await installGlossary(db, parsed, { bundled: false })
      setMessage({ tone: 'success', text: `Added “${parsed.name}” with ${parsed.terms.length.toLocaleString()} terms.` })
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof Error ? e.message : 'Could not read that file.' })
    }
  }

  async function restoreBundled() {
    await clearOptOuts(db)
    setMessage(null)
    await startSeeding()
  }

  return (
    <Card title="Series glossaries">
      <p className="mb-3 text-sm text-muted">
        Invented names and terms a normal dictionary doesn’t know (Aes Sedai, Kwisatz Haderach, Ainur…). Turn a pack off to hide it from look-ups.
      </p>

      {seed.running && (
        <div className="mb-3">
          <Notice tone="info">Installing the built-in glossaries{seed.current ? ` (${seed.current})` : ''}… you can keep using the app.</Notice>
        </div>
      )}
      {!seed.running && seed.failed.length > 0 && (
        <div className="mb-3 space-y-2">
          <Notice tone="error">
            Some built-in glossaries could not be installed ({seed.failed.map((f) => f.id).join(', ')}): {seed.failed[0].message} They will be tried again the next time the app
            starts.
          </Notice>
          <Button onClick={() => void startSeeding()}>Try again now</Button>
        </div>
      )}

      {packs && packs.length === 0 && !seed.running && <p className="mb-3 text-sm text-muted">No glossaries installed.</p>}
      <ul className="divide-y divide-border">
        {packs?.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 py-2.5" data-testid="glossary-row">
            <label className="flex min-w-0 flex-1 items-center gap-3">
              <input
                type="checkbox"
                checked={p.enabled}
                onChange={(e) => void setGlossaryEnabled(db, p.id, e.target.checked)}
                className="h-4 w-4 accent-accent"
                aria-label={`Use the ${p.name} glossary`}
              />
              <span className="min-w-0">
                <span className="block truncate font-medium">{p.name}</span>
                <span className="block text-xs text-muted">
                  {p.termCount.toLocaleString()} terms · {p.bundled ? 'built in' : 'imported by you'}
                </span>
              </span>
            </label>
            {confirmRemove === p.id ? (
              <span className="flex items-center gap-2">
                <Button
                  variant="danger"
                  onClick={async () => {
                    await removeGlossary(db, p.id)
                    setConfirmRemove(null)
                  }}
                >
                  Remove
                </Button>
                <Button onClick={() => setConfirmRemove(null)}>Keep</Button>
              </span>
            ) : (
              <Button onClick={() => setConfirmRemove(p.id)} aria-label={`Remove the ${p.name} glossary`}>
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          hidden
          accept=".json,.gz,application/json,application/gzip"
          data-testid="glossary-file-input"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void importCustom(file)
          }}
        />
        <Button onClick={() => input.current?.click()}>Import a glossary file…</Button>
        {missingBundled.length > 0 && (
          <Button onClick={() => void restoreBundled()} disabled={seed.running}>
            Restore built-in glossaries{optOuts && optOuts.length > 0 ? ` (${optOuts.length} removed)` : ''}
          </Button>
        )}
      </div>
      {message && (
        <div className="mt-3">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
      <p className="mt-4 text-xs text-muted">
        A glossary file is JSON: <code>{'{ "name": "My series", "terms": { "Word": "Definition…" } }'}</code> (optionally gzipped). {GLOSSARY_ATTRIBUTION}
      </p>
    </Card>
  )
}

function DictionaryCard() {
  const meta = useLiveQuery(async () => (await getDictionaryMeta(db)) ?? null, [])
  const input = useRef<HTMLInputElement>(null)
  const abort = useRef<AbortController | null>(null)
  const [progress, setProgress] = useState<DictionaryInstallProgress | null>(null)
  const [message, setMessage] = useState<Message>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const installing = progress !== null

  async function install(file: File) {
    abort.current = new AbortController()
    setMessage(null)
    setProgress({ fraction: 0, words: 0 })
    try {
      const result = await installDictionaryPack(db, file, { onProgress: setProgress, signal: abort.current.signal })
      setMessage({ tone: 'success', text: `Installed “${result.name}” (${result.wordCount.toLocaleString()} words).` })
    } catch (e) {
      setMessage({ tone: 'error', text: e instanceof DictionaryPackError || e instanceof Error ? e.message : 'The installation failed.' })
    } finally {
      setProgress(null)
      abort.current = null
    }
  }

  return (
    <Card title="English dictionary">
      {meta === undefined ? (
        <p className="text-sm text-muted">Loading…</p>
      ) : meta ? (
        <div className="space-y-1 text-sm" data-testid="dictionary-installed">
          <p>
            <strong>{meta.name}</strong> — {meta.wordCount.toLocaleString()} words
          </p>
          <p className="text-xs text-muted">
            Installed {new Date(meta.installedAt).toLocaleDateString()}
            {meta.source ? ` · ${meta.source}` : ''}
          </p>
        </div>
      ) : (
        <p className="text-sm text-muted">
          Not installed. The full English dictionary is an optional pack you add yourself from a file, so the app itself stays small. Series glossaries
          work without it.
        </p>
      )}

      {installing && progress && (
        <div className="mt-3 space-y-1" data-testid="dictionary-progress">
          <div className="h-2 overflow-hidden rounded-full bg-panel" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress.fraction * 100)}>
            <div className="h-full bg-accent transition-[width]" style={{ width: `${Math.round(progress.fraction * 100)}%` }} />
          </div>
          <p className="text-xs text-muted">
            Installing… {Math.round(progress.fraction * 100)}% · {progress.words.toLocaleString()} words
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        <input
          ref={input}
          type="file"
          hidden
          accept=".ndjson,.gz,.json,.jsonl,application/gzip,application/x-ndjson"
          data-testid="dictionary-file-input"
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void install(file)
          }}
        />
        {installing ? (
          <Button onClick={() => abort.current?.abort()}>Cancel</Button>
        ) : (
          <Button variant="primary" onClick={() => input.current?.click()}>
            {meta ? 'Replace with another pack…' : 'Install a dictionary pack…'}
          </Button>
        )}
        {meta &&
          !installing &&
          (confirmRemove ? (
            <>
              <Button
                variant="danger"
                onClick={async () => {
                  await removeDictionary(db)
                  setConfirmRemove(false)
                  setMessage({ tone: 'info', text: 'Dictionary removed.' })
                }}
              >
                Yes, remove it
              </Button>
              <Button onClick={() => setConfirmRemove(false)}>Keep</Button>
            </>
          ) : (
            <Button onClick={() => setConfirmRemove(true)}>Remove</Button>
          ))}
      </div>
      {message && (
        <div className="mt-3">
          <Notice tone={message.tone}>{message.text}</Notice>
        </div>
      )}
      <details className="mt-4 text-xs text-muted">
        <summary className="cursor-pointer">How do I make a dictionary pack?</summary>
        <p className="mt-2">
          A pack is a text file with one JSON object per line (<code>.ndjson</code> or gzipped <code>.ndjson.gz</code>). The first line is a header,
          then one line per word:
        </p>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-panel p-2 text-[11px]">{`{"format":"boundless-dictionary-pack","version":1,"name":"My dictionary"}
{"w":"run","i":"/ɹʌn/","m":[{"pos":"verb","definition":"To move quickly on foot.","example":"She ran home."}]}
{"w":"ran","p":"run"}`}</pre>
        <p className="mt-2">
          To convert the Boundless (Flutter) dictionary database, run <code>node scripts/convert-dictionary.mjs path/to/dictionary.db</code> from the project
          folder; it writes <code>dictionary.ndjson.gz</code> for you to install here.
        </p>
      </details>
    </Card>
  )
}
