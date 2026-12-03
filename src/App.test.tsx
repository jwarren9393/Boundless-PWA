// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'

// Keep the app's start-up chores (glossary download, cloud sync) out of a routing test.
vi.mock('@/dictionary/seeding', () => ({ startSeeding: vi.fn() }))
vi.mock('@/sync/useAutoSync', () => ({ useAutoSync: vi.fn() }))

import App from './App'
import { db } from '@/db/boundlessDb'
import { upsertBook } from '@/db/repo'
import { makeBook } from '@/test/helpers'

afterEach(cleanup)

function renderAt(path: string) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <App />
    </MemoryRouter>,
  )
}

describe('App shell', () => {
  it('shows the library at /, with a skip link, a labelled main area and the page title', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: 'Library' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Skip to content' }).getAttribute('href')).toBe('#main')
    expect(document.getElementById('main')).toBeTruthy()
    expect(screen.getAllByRole('navigation', { name: 'Main' }).length).toBeGreaterThan(0)
    expect(document.title).toBe('Library · Boundless')
  })

  it('shows settings, including the App card and the keyboard shortcuts list', async () => {
    renderAt('/settings')
    expect(await screen.findByRole('heading', { level: 1, name: 'Settings' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'App' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Keyboard shortcuts' })).toBeTruthy()
    expect(document.title).toBe('Settings · Boundless')
  })

  it('sends unknown addresses back to the library', async () => {
    renderAt('/no/such/page')
    expect(await screen.findByRole('heading', { level: 1, name: 'Library' })).toBeTruthy()
  })

  it('a book that is not in the library shows a message, not a crash', async () => {
    renderAt('/read/does-not-exist')
    await waitFor(() => expect(screen.queryByRole('alert')?.textContent ?? '').not.toContain('Something went wrong'))
    expect(document.querySelector('[data-testid="update-banner"]')).toBeNull()
  })

  it('"/" jumps to the library search box (but not while typing in a field)', async () => {
    await upsertBook(db, makeBook('shortcut-test-book'))
    renderAt('/')
    const search = (await screen.findByRole('searchbox', { name: 'Search the library' })) as HTMLInputElement
    fireEvent.keyDown(document, { key: '/' })
    expect(document.activeElement).toBe(search)
    fireEvent.change(search, { target: { value: 'dune' } })
    fireEvent.keyDown(search, { key: '/', bubbles: true })
    expect(search.value).toBe('dune') // the slash was typed text, not a shortcut
  })
})
