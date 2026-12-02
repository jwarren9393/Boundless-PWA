import { useEffect } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { APP_NAME } from '@/appInfo'

const NAV_ITEMS = [
  { to: '/', label: 'Library', end: true, icon: '📚' },
  { to: '/settings', label: 'Settings', end: false, icon: '⚙️' },
] as const

/**
 * App shell: side rail on wide screens, bottom tab bar on phones.
 * The reader (Phase 2) is routed outside this shell so it can go fullscreen.
 */
export default function Layout() {
  const { pathname } = useLocation()
  // A new screen should start at the top, not wherever the previous one was scrolled.
  useEffect(() => {
    window.scrollTo(0, 0)
  }, [pathname])

  return (
    <div className="flex min-h-dvh flex-col md:flex-row">
      <aside className="hidden w-52 shrink-0 flex-col gap-1 border-r border-border bg-surface p-4 md:flex">
        <div className="mb-4 flex items-center gap-2 px-2">
          <img src="/icons/boundless-icon-192.png" alt="" className="size-8" />
          <span className="font-serif text-xl font-semibold tracking-wide">{APP_NAME}</span>
        </div>
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${
                isActive ? 'bg-panel font-semibold text-accent' : 'text-muted hover:bg-panel'
              }`
            }
          >
            <span aria-hidden>{item.icon}</span>
            {item.label}
          </NavLink>
        ))}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-border bg-surface/95 px-4 py-3 backdrop-blur md:hidden">
          <img src="/icons/boundless-icon-192.png" alt="" className="size-7" />
          <span className="font-serif text-lg font-semibold tracking-wide">{APP_NAME}</span>
        </header>

        <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-28 pt-6 md:px-8 md:pb-10">
          <Outlet />
        </main>

        <nav
          className="fixed inset-x-0 bottom-0 z-10 flex border-t border-border bg-surface/95 backdrop-blur md:hidden"
          style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
        >
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `flex flex-1 flex-col items-center gap-0.5 py-2 text-xs ${
                  isActive ? 'font-semibold text-accent' : 'text-muted'
                }`
              }
            >
              <span aria-hidden className="text-lg leading-none">
                {item.icon}
              </span>
              {item.label}
            </NavLink>
          ))}
        </nav>
      </div>
    </div>
  )
}
