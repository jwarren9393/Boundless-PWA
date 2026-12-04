// @vitest-environment happy-dom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import ImportPanel from './ImportPanel'
import type { ImportState } from './useImporter'

afterEach(cleanup)

const running = (step: 'reading' | 'checksum' | 'opening' | 'saving'): ImportState => ({
  running: true,
  skipped: 0,
  message: null,
  summary: null,
  progress: {
    done: 3,
    total: 89,
    current: 'Author/Series/Big Book.epub',
    step,
    startedAt: performance.now(),
    counts: { added: 3, reattached: 0, exists: 0, unsupported: 0, error: 0 },
  },
})

describe('ImportPanel live step', () => {
  it('names the current book and the step it is on', () => {
    render(<ImportPanel state={running('opening')} onCancel={() => undefined} onDismiss={() => undefined} />)
    expect(screen.getByText('Importing 4 of 89…')).toBeTruthy()
    expect(screen.getByText('Author/Series/Big Book.epub')).toBeTruthy()
    expect(screen.getByTestId('import-step').textContent).toContain('Opening the book and making its cover · 0 s')
  })

  it('shows a different label for each step', () => {
    const { rerender } = render(<ImportPanel state={running('reading')} onCancel={() => undefined} onDismiss={() => undefined} />)
    expect(screen.getByTestId('import-step').textContent).toContain('Reading the file')
    rerender(<ImportPanel state={running('saving')} onCancel={() => undefined} onDismiss={() => undefined} />)
    expect(screen.getByTestId('import-step').textContent).toContain('Saving to your library')
  })
})
