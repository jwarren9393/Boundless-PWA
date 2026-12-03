// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { db } from '@/db/boundlessDb'
import { loadSyncConfig, saveSyncConfig } from '@/db/repo'
import SyncSettingsScreen from './SyncSettingsScreen'

beforeEach(async () => {
  await db.kv.clear()
})
afterEach(cleanup)

function renderScreen() {
  return render(
    <MemoryRouter>
      <SyncSettingsScreen />
    </MemoryRouter>,
  )
}

const urlField = () => screen.getByLabelText('Worker address') as HTMLInputElement
const tokenField = () => screen.getByLabelText('Token') as HTMLInputElement
const passField = () => screen.getByLabelText(/Passphrase/) as HTMLInputElement
const onBox = () => screen.getByLabelText('Turn sync on') as HTMLInputElement

describe('SyncSettingsScreen', () => {
  it('starts switched off, with an explanation that nothing is uploaded', async () => {
    renderScreen()
    await screen.findByText('Set up')
    expect(onBox().checked).toBe(false)
    expect(screen.getByText('Sync is off.')).toBeTruthy()
    expect(screen.getByText(/Book files are/)).toBeTruthy()
    expect((screen.getByRole('button', { name: 'Sync now' }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('hides the token and passphrase until asked', async () => {
    renderScreen()
    await screen.findByText('Set up')
    expect(tokenField().type).toBe('password')
    expect(passField().type).toBe('password')
    fireEvent.click(screen.getByLabelText('Show token and passphrase'))
    expect(tokenField().type).toBe('text')
  })

  it('rejects an unsafe address and saves nothing', async () => {
    renderScreen()
    await screen.findByText('Set up')
    fireEvent.change(urlField(), { target: { value: 'http://example.com' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toContain('https://')
    expect((await loadSyncConfig(db)).workerUrl).toBe('')
  })

  it('will not switch sync on without an address and a token', async () => {
    renderScreen()
    await screen.findByText('Set up')
    fireEvent.click(onBox())
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect((await screen.findByRole('alert')).textContent).toContain('fill in')
    expect((await loadSyncConfig(db)).enabled).toBe(false)
  })

  it('saves a complete setup, tidies the address, and enables Sync now', async () => {
    renderScreen()
    await screen.findByText('Set up')
    fireEvent.change(urlField(), { target: { value: ' boundless-sync.me.workers.dev/ ' } })
    fireEvent.change(tokenField(), { target: { value: '  my-token ' } })
    fireEvent.change(passField(), { target: { value: 'my passphrase' } })
    fireEvent.click(onBox())
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))

    await waitFor(async () => expect((await loadSyncConfig(db)).enabled).toBe(true))
    const saved = await loadSyncConfig(db)
    expect(saved).toMatchObject({ workerUrl: 'https://boundless-sync.me.workers.dev', token: 'my-token', passphrase: 'my passphrase' })
    await screen.findByText(/Sync is on — press/)
    await waitFor(() => expect((screen.getByRole('button', { name: 'Sync now' }) as HTMLButtonElement).disabled).toBe(false))
  })

  it('shows what the last sync did and any error', async () => {
    await saveSyncConfig(db, {
      enabled: true,
      workerUrl: 'https://a.example.com',
      token: 't',
      lastSyncedAt: Date.UTC(2026, 11, 3, 12),
      lastSummary: { booksAdded: 2, booksUpdated: 0, booksRemoved: 0, progressChanged: 0, settingsChanged: false, uploaded: true },
      lastError: 'The sync server rejected the access token.',
    })
    renderScreen()
    await screen.findByText(/From the cloud: 2 books added/)
    expect(screen.getByText(/Last synced:/)).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain('rejected the access token')
  })

  it('forgets everything after a confirmation, and says nothing was deleted from the cloud', async () => {
    await saveSyncConfig(db, { enabled: true, workerUrl: 'https://a.example.com', token: 'secret' })
    renderScreen()
    await waitFor(() => expect(urlField().value).toBe('https://a.example.com'))
    fireEvent.click(screen.getByRole('button', { name: 'Forget settings' }))
    expect((await loadSyncConfig(db)).token).toBe('secret') // not yet
    fireEvent.click(screen.getByRole('button', { name: 'Yes, forget these settings' }))
    await screen.findByText(/Nothing was deleted from the cloud/)
    expect(await loadSyncConfig(db)).toMatchObject({ enabled: false, workerUrl: '', token: '' })
    expect(urlField().value).toBe('')
  })
})
