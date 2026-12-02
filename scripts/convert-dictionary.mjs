#!/usr/bin/env node
/**
 * Converts the Boundless (Flutter) dictionary database into a pack this app can install.
 *
 *   node scripts/convert-dictionary.mjs <boundless-dictionary.db | .db.gz> [output.ndjson.gz]
 *
 * The Flutter file is SQLite (`words(word, ipa, points_to, meanings)`, format `boundless_json_v1`).
 * A browser can't open SQLite without shipping a database engine, so this turns it into one JSON
 * object per line (gzipped). Install the result in the app: Settings → Dictionary & glossaries.
 *
 * Needs Node 22+ (uses the built-in `node:sqlite`). Nothing is uploaded anywhere; the Flutter
 * project is only read, never changed.
 */
import { createReadStream, createWriteStream, existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { createGzip, createGunzip } from 'node:zlib'

const FORMAT = 'boundless-dictionary-pack'

async function main() {
  const [input, output] = process.argv.slice(2)
  if (!input || input === '--help' || input === '-h') {
    console.log('Usage: node scripts/convert-dictionary.mjs <boundless-dictionary.db | .db.gz> [output.ndjson.gz]')
    process.exit(input ? 0 : 1)
  }
  if (!existsSync(input)) throw new Error(`File not found: ${input}`)

  let sqliteModule
  try {
    sqliteModule = await import('node:sqlite')
  } catch {
    throw new Error('This script needs Node 22 or newer (it uses the built-in node:sqlite).')
  }

  let dbPath = resolve(input)
  let tempDir
  if (/\.gz$/i.test(dbPath)) {
    tempDir = mkdtempSync(join(tmpdir(), 'boundless-dict-'))
    dbPath = join(tempDir, 'dictionary.db')
    console.log('Unpacking the gzipped database…')
    await pipeline(createReadStream(resolve(input)), createGunzip(), createWriteStream(dbPath))
  }

  const outPath = resolve(output ?? join(dirname(resolve(input)), `${basename(input).replace(/\.db(\.gz)?$/i, '')}.ndjson.gz`))
  const db = new sqliteModule.DatabaseSync(dbPath, { readOnly: true })
  try {
    const format = db.prepare("SELECT value FROM meta WHERE key = 'format'").get()?.value
    if (format !== 'boundless_json_v1') {
      throw new Error(`Unexpected dictionary format "${format ?? 'none'}" (expected boundless_json_v1).`)
    }
    const total = db.prepare('SELECT COUNT(*) AS n FROM words').get().n
    console.log(`Converting ${total.toLocaleString()} words…`)

    const rows = db.prepare('SELECT word, ipa, points_to, meanings FROM words').iterate()
    const seen = new Set()
    let written = 0

    async function* lines() {
      yield JSON.stringify({ format: FORMAT, version: 1, name: 'Boundless English dictionary', source: 'OpenLeaf-derived (from the Boundless app)' }) + '\n'
      for (const row of rows) {
        const word = String(row.word ?? '').trim().toLowerCase()
        if (!word || seen.has(word)) continue
        seen.add(word)
        const out = { w: word }
        const ipa = String(row.ipa ?? '').trim()
        if (ipa) out.i = ipa
        const pointsTo = String(row.points_to ?? '').trim().toLowerCase()
        let meanings = []
        try {
          const decoded = JSON.parse(String(row.meanings ?? '[]'))
          if (Array.isArray(decoded)) meanings = decoded
        } catch {
          // A broken meanings value is skipped; the word may still redirect.
        }
        if (meanings.length === 0 && !pointsTo) continue
        if (pointsTo && pointsTo !== word) out.p = pointsTo
        if (meanings.length > 0) {
          out.m = meanings
            .filter((m) => m && typeof m.definition === 'string' && m.definition.trim())
            .map((m) => ({
              pos: m.pos || 'other',
              definition: m.definition.trim(),
              ...(m.example ? { example: String(m.example).trim() } : {}),
              ...(Array.isArray(m.synonyms) && m.synonyms.length ? { synonyms: m.synonyms } : {}),
            }))
          if (out.m.length === 0 && !out.p) continue
        }
        written++
        if (written % 50_000 === 0) console.log(`  ${written.toLocaleString()} words…`)
        yield JSON.stringify(out) + '\n'
      }
    }

    const { Readable } = await import('node:stream')
    await pipeline(Readable.from(lines()), createGzip({ level: 9 }), createWriteStream(outPath))
    console.log(`Done: ${written.toLocaleString()} words → ${outPath}`)
  } finally {
    db.close()
    if (tempDir) rmSync(tempDir, { recursive: true, force: true })
  }
}

main().catch((e) => {
  console.error(`Error: ${e instanceof Error ? e.message : e}`)
  process.exit(1)
})
