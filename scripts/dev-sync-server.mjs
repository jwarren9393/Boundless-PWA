/**
 * Try cloud sync on this computer, without Cloudflare.
 *
 *   node scripts/dev-sync-server.mjs [token] [port]
 *
 * Runs the REAL worker/sync-worker.js against an in-memory fake R2 bucket at http://localhost:8787.
 * In the app: Settings → Cloud sync → Worker address `http://localhost:8787`, token `dev-token`.
 * Everything is forgotten when you stop it (Ctrl+C). For development only.
 */
import http from 'node:http'
import worker from '../worker/sync-worker.js'
import { FakeBucket } from '../worker/fake-r2.js'

const token = process.argv[2] || 'dev-token'
const port = Number(process.argv[3] || 8787)
const env = { BUCKET: new FakeBucket(), SYNC_TOKEN: token }

const server = http.createServer(async (req, res) => {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const body = Buffer.concat(chunks)
  const request = new Request(`http://localhost:${port}${req.url}`, {
    method: req.method,
    headers: req.headers,
    body: req.method === 'GET' || req.method === 'HEAD' || body.length === 0 ? undefined : body,
  })
  const response = await worker.fetch(request, env)
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
  console.log(`${req.method} ${req.url} → ${response.status}`)
})

server.listen(port, () => {
  console.log(`Fake sync server running: http://localhost:${port}   token: ${token}`)
  console.log('(in-memory only — stop with Ctrl+C)')
})
