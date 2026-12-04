// @vitest-environment happy-dom
import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { db } from '@/db/boundlessDb'
import { useImporter } from './useImporter'

const txt = (name: string, body: string) => new File([`CHAPTER I\n\n${body}`], name, { type: 'text/plain' })
const collect = (...files: File[]) => ({ candidates: files.map((file) => ({ file })), skipped: 0 })

describe('useImporter (shared import state)', () => {
  it('keeps the same import when the screen is left and opened again, and ignores a second start', async () => {
    const first = renderHook(() => useImporter())
    let running!: Promise<void>
    act(() => {
      running = first.result.current.start(collect(txt('a.txt', 'Alpha.'), txt('b.txt', 'Beta.')))
    })
    expect(first.result.current.state.running).toBe(true)

    // Leaving the Library screen unmounts it; coming back must find the import still running.
    first.unmount()
    const second = renderHook(() => useImporter())
    expect(second.result.current.state.running).toBe(true)

    // A second start while one is running does nothing (it would double the load on a phone).
    await act(async () => {
      await second.result.current.start(collect(txt('c.txt', 'Gamma.')))
    })

    await act(async () => {
      await running
    })
    expect(second.result.current.state.running).toBe(false)
    expect(second.result.current.state.summary?.counts.added).toBe(2)
    expect(await db.books.count()).toBe(2)

    act(() => second.result.current.dismiss())
    expect(second.result.current.state.summary).toBeNull()
  })

  it('reports which step of a book is running, and when it began', async () => {
    const hook = renderHook(() => useImporter())
    const seen: { step?: string; startedAt?: number }[] = []
    let running!: Promise<void>
    act(() => {
      running = hook.result.current.start(collect(txt('d.txt', 'Delta.')))
    })
    seen.push({ ...hook.result.current.state.progress })
    await act(async () => {
      await running
    })
    expect(seen[0].step).toBe('reading')
    expect(typeof seen[0].startedAt).toBe('number')
  })
})
