import { FakeBucket } from '../../worker/fake-r2.js'
import worker, { type WorkerEnv } from '../../worker/sync-worker.js'
import { createHttpTransport, type SyncTransport } from '@/sync/httpTransport'

export const TEST_TOKEN = 'test-token-123'
export const TEST_URL = 'https://sync.example.workers.dev'

/** A fake cloud: the REAL Worker script running in-process on top of an in-memory bucket. */
export function makeCloud(overrides: Partial<WorkerEnv> = {}) {
  const bucket = new FakeBucket()
  const env: WorkerEnv = { BUCKET: bucket, SYNC_TOKEN: TEST_TOKEN, ...overrides }
  const requests: { method: string; path: string; status: number }[] = []

  const fetchImpl = async (input: string, init?: RequestInit): Promise<Response> => {
    const response = await worker.fetch(new Request(input, init), env)
    requests.push({ method: init?.method ?? 'GET', path: new URL(input).pathname, status: response.status })
    return response
  }

  return {
    bucket,
    env,
    requests,
    fetchImpl,
    /** A device's connection to this cloud (the real HTTP transport, talking to the in-process Worker). */
    transport(token: string = TEST_TOKEN): SyncTransport {
      return createHttpTransport(TEST_URL, token, fetchImpl)
    },
    /** The raw text currently stored in the bucket (or null). */
    stored(): string | null {
      const o = bucket.objects.get(env.OBJECT_KEY || 'boundless-library.json')
      return o ? new TextDecoder().decode(o.bytes) : null
    },
  }
}
