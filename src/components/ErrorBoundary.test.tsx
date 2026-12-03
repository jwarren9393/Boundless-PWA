// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Link, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ErrorBoundary, { RouteBoundary } from './ErrorBoundary'

let shouldCrash = true
function Bomb({ message = 'kaboom' }: { message?: string }) {
  if (shouldCrash) throw new Error(message)
  return <p>all good</p>
}

beforeEach(() => {
  shouldCrash = true
  vi.spyOn(console, 'error').mockImplementation(() => undefined) // React and the boundary both log crashes
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('ErrorBoundary', () => {
  it('renders its children when nothing is wrong', () => {
    shouldCrash = false
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )
    expect(screen.getByText('all good')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows a calm message with the error text and ways out instead of a blank page', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Something went wrong')
    expect(alert.textContent).toContain('kaboom')
    expect(alert.textContent).toContain('were not changed')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Back to library' }).getAttribute('href')).toBe('/')
    expect(screen.getByRole('button', { name: 'Reload the app' })).toBeTruthy()
  })

  it('"Try again" draws the screen again', () => {
    render(
      <ErrorBoundary>
        <Bomb />
      </ErrorBoundary>,
    )
    shouldCrash = false
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(screen.getByText('all good')).toBeTruthy()
  })

  it('explains a failed code download (usually a new version) differently', () => {
    render(
      <ErrorBoundary>
        <Bomb message="Failed to fetch dynamically imported module: /assets/x.js" />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert').textContent).toContain('new version was installed')
  })

  it('tries again by itself when the resetKey changes', () => {
    const { rerender } = render(
      <ErrorBoundary resetKey="a">
        <Bomb />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    shouldCrash = false
    rerender(
      <ErrorBoundary resetKey="a">
        <Bomb />
      </ErrorBoundary>,
    )
    expect(screen.getByRole('alert')).toBeTruthy() // same key: stays on the error
    rerender(
      <ErrorBoundary resetKey="b">
        <Bomb />
      </ErrorBoundary>,
    )
    expect(screen.getByText('all good')).toBeTruthy()
  })
})

describe('RouteBoundary', () => {
  it('a crash on one route is cleared by going to another route', () => {
    render(
      <MemoryRouter initialEntries={['/bad']}>
        <Link to="/ok">go ok</Link>
        <RouteBoundary>
          <Routes>
            <Route path="/bad" element={<Bomb />} />
            <Route path="/ok" element={<p>fine page</p>} />
          </Routes>
        </RouteBoundary>
      </MemoryRouter>,
    )
    expect(screen.getByRole('alert')).toBeTruthy()
    // The menu around the screen (the link) keeps working while the screen is broken.
    fireEvent.click(screen.getByText('go ok'))
    expect(screen.getByText('fine page')).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
