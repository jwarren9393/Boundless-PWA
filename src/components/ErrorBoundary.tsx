import { Component, type ErrorInfo, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'

interface Props {
  children: ReactNode
  /** When this changes (for example the route), a shown error is cleared and the children are tried again. */
  resetKey?: string
  /** `app` = the whole page failed (full screen); `screen` = one screen failed (the menu around it still works). */
  scope?: 'app' | 'screen'
}

interface State {
  error: Error | null
  /** The resetKey the current error belongs to. */
  key: string | undefined
}

/**
 * Catches a crash while drawing a screen and shows a calm message instead of a blank page.
 * Nothing here touches the database: the library is stored on the device exactly as it was.
 */
export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null, key: this.props.resetKey }

  static getDerivedStateFromError(error: Error): Partial<State> {
    return { error }
  }

  /** A new resetKey (you went to another screen) clears an error shown for the old one. */
  static getDerivedStateFromProps(props: Props, state: State): Partial<State> | null {
    return props.resetKey !== state.key ? { error: null, key: props.resetKey } : null
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    // No telemetry: this only goes to the browser console for the owner to look at.
    console.error('Boundless crashed while drawing a screen:', error, info.componentStack)
  }

  render() {
    const { error } = this.state
    if (!error) return this.props.children
    const full = this.props.scope !== 'screen'
    return (
      <div
        role="alert"
        className={`mx-auto flex max-w-xl flex-col items-center justify-center gap-3 p-6 text-center ${full ? 'min-h-dvh' : 'py-16'}`}
      >
        <h1 className="font-serif text-2xl font-semibold">Something went wrong</h1>
        <p className="text-sm text-muted">
          This screen hit an unexpected problem. Your library, progress and bookmarks are stored on this device and were not changed.
        </p>
        {isChunkLoadError(error) && (
          <p className="text-sm text-muted">
            It looks like a part of the app could not be loaded — usually because a new version was installed. Restarting the app fixes it.
          </p>
        )}
        <pre className="max-w-full overflow-x-auto rounded-lg border border-border bg-panel px-3 py-2 text-left text-xs text-muted">
          {error.message || String(error)}
        </pre>
        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-contrast hover:opacity-90"
            onClick={() => this.setState({ error: null })}
          >
            Try again
          </button>
          {/* Plain links (not router links): this boundary may sit outside the router, and a full load also clears any stale state. */}
          <a href="/" className="rounded-lg border border-border bg-panel px-4 py-2 text-sm font-medium hover:opacity-80">
            Back to library
          </a>
          <button
            type="button"
            className="rounded-lg border border-border bg-panel px-4 py-2 text-sm font-medium hover:opacity-80"
            onClick={() => window.location.reload()}
          >
            Reload the app
          </button>
        </div>
      </div>
    )
  }
}

function isChunkLoadError(error: Error): boolean {
  return /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk/i.test(
    error.message,
  )
}

/** An error boundary for one routed screen: it recovers by itself when you navigate elsewhere. */
export function RouteBoundary({ children, scope = 'screen' }: { children: ReactNode; scope?: 'app' | 'screen' }) {
  const { pathname } = useLocation()
  return (
    <ErrorBoundary resetKey={pathname} scope={scope}>
      {children}
    </ErrorBoundary>
  )
}
