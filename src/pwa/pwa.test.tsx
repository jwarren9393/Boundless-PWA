// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { installHelp } from './install'
import StorageNudge from './StorageNudge'
import UpdateBanner from './UpdateBanner'
import { dismissOfflineReady, dismissUpdate, notifyNeedRefresh, notifyOfflineReady, useUpdateStatus } from './updates'

afterEach(() => {
  cleanup()
  dismissUpdate()
  dismissOfflineReady()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('installHelp', () => {
  it('gives platform-specific instructions', () => {
    expect(installHelp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)')).toContain('Add to Home Screen')
    expect(installHelp('Mozilla/5.0 (Linux; Android 14) Chrome/120')).toContain('On Android')
    expect(installHelp('Mozilla/5.0 (Linux; Android 14) Chrome/120')).toContain('Brave and other browsers only add a home-screen shortcut')
    expect(installHelp('Mozilla/5.0 Chrome/120 Safari/537 Edg/120')).toContain('Edge')
    expect(installHelp('Mozilla/5.0 (Windows NT 10.0) Chrome/120 Safari/537')).toContain('In Chrome')
    expect(installHelp('Mozilla/5.0 (X11; Linux) Gecko/20100101 Firefox/120')).toContain('Firefox')
  })
})

describe('install prompt capture', () => {
  beforeEach(() => {
    vi.resetModules() // the module keeps the captured event, so each test starts clean
  })

  function fakePromptEvent(outcome: 'accepted' | 'dismissed') {
    const event = new Event('beforeinstallprompt', { cancelable: true }) as Event & {
      prompt: () => Promise<void>
      userChoice: Promise<{ outcome: string }>
    }
    event.prompt = vi.fn().mockResolvedValue(undefined)
    event.userChoice = Promise.resolve({ outcome })
    return event
  }

  it('keeps the browser prompt until the owner presses Install, and only once', async () => {
    const install = await import('./install')
    install.startInstallCapture()
    const { result } = renderHook(() => install.useInstallState())
    expect(result.current.canPrompt).toBe(false)
    expect(await install.promptInstall()).toBe('unavailable')

    const event = fakePromptEvent('accepted')
    act(() => {
      window.dispatchEvent(event)
    })
    expect(event.defaultPrevented).toBe(true) // our own button replaces the browser's mini-bar
    expect(result.current.canPrompt).toBe(true)

    let outcome: string | undefined
    await act(async () => {
      outcome = await install.promptInstall()
    })
    expect(outcome).toBe('accepted')
    expect(event.prompt).toHaveBeenCalledTimes(1)
    expect(result.current.canPrompt).toBe(false)
    expect(await install.promptInstall()).toBe('unavailable')
  })

  it('reports a dismissed prompt, and "installed" once the browser says so', async () => {
    const install = await import('./install')
    install.startInstallCapture()
    const { result } = renderHook(() => install.useInstallState())
    act(() => {
      window.dispatchEvent(fakePromptEvent('dismissed'))
    })
    let outcome: string | undefined
    await act(async () => {
      outcome = await install.promptInstall()
    })
    expect(outcome).toBe('dismissed')
    act(() => {
      window.dispatchEvent(new Event('appinstalled'))
    })
    expect(result.current).toEqual({ canPrompt: false, installed: true })
  })
})

describe('update notices', () => {
  const renderBanner = (path: string) =>
    render(
      <MemoryRouter initialEntries={[path]}>
        <UpdateBanner />
      </MemoryRouter>,
    )

  it('shows nothing until there is something to say', () => {
    renderBanner('/')
    expect(screen.queryByTestId('update-banner')).toBeNull()
  })

  it('tells the owner a new version is ready, and "Later" hides it', () => {
    renderBanner('/')
    act(() => notifyNeedRefresh())
    expect(screen.getByTestId('update-banner').textContent).toContain('A new version of Boundless is ready.')
    expect(screen.getByRole('button', { name: 'Restart now' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Later' }))
    expect(screen.queryByTestId('update-banner')).toBeNull()
  })

  it('says when the app is ready to work offline', () => {
    renderBanner('/settings')
    act(() => notifyOfflineReady())
    expect(screen.getByTestId('update-banner').textContent).toContain('ready to work offline')
    fireEvent.click(screen.getByRole('button', { name: 'OK' }))
    expect(screen.queryByTestId('update-banner')).toBeNull()
  })

  it('never appears over a book being read', () => {
    renderBanner('/read/abc')
    act(() => notifyNeedRefresh())
    expect(screen.queryByTestId('update-banner')).toBeNull()
  })

  it('the status hook reflects both flags', () => {
    const { result } = renderHook(() => useUpdateStatus())
    expect(result.current).toEqual({ needRefresh: false, offlineReady: false })
    act(() => notifyNeedRefresh())
    expect(result.current.needRefresh).toBe(true)
  })
})

describe('StorageNudge', () => {
  function stubStorage(persisted: boolean, persistResult = true) {
    const persist = vi.fn().mockResolvedValue(persistResult)
    vi.stubGlobal('navigator', { ...navigator, storage: { persisted: vi.fn().mockResolvedValue(persisted), persist } })
    return persist
  }

  it('offers protection when there are books and the storage is not protected', async () => {
    const persist = stubStorage(false)
    render(<StorageNudge bookCount={3} />)
    const button = await screen.findByRole('button', { name: 'Protect my library' })
    fireEvent.click(button)
    await waitFor(() => expect(persist).toHaveBeenCalled())
    await waitFor(() => expect(screen.queryByTestId('storage-nudge')).toBeNull())
  })

  it('says so, kindly, when the browser refuses', async () => {
    stubStorage(false, false)
    render(<StorageNudge bookCount={3} />)
    fireEvent.click(await screen.findByRole('button', { name: 'Protect my library' }))
    expect((await screen.findByTestId('storage-nudge')).textContent).toContain('did not grant protection')
  })

  it('stays away for an empty library, already-protected storage, and after "Not now"', async () => {
    stubStorage(false)
    const empty = render(<StorageNudge bookCount={0} />)
    await Promise.resolve()
    expect(empty.queryByTestId('storage-nudge')).toBeNull()
    empty.unmount()

    stubStorage(true)
    const protectedAlready = render(<StorageNudge bookCount={5} />)
    await Promise.resolve()
    expect(protectedAlready.queryByTestId('storage-nudge')).toBeNull()
    protectedAlready.unmount()

    stubStorage(false)
    const first = render(<StorageNudge bookCount={5} />)
    fireEvent.click(await first.findByRole('button', { name: 'Not now' }))
    expect(first.queryByTestId('storage-nudge')).toBeNull()
    first.unmount()
    const second = render(<StorageNudge bookCount={5} />)
    await Promise.resolve()
    expect(second.queryByTestId('storage-nudge')).toBeNull() // remembered
  })

  it('is silent where the browser cannot do persistent storage', async () => {
    vi.stubGlobal('navigator', { ...navigator, storage: undefined })
    render(<StorageNudge bookCount={5} />)
    await Promise.resolve()
    expect(screen.queryByTestId('storage-nudge')).toBeNull()
  })
})
