import type { ReactNode } from 'react'
import { useApp, type AppRoute } from '../context/AppContext.tsx'
import { MrBuckWordmark } from './MrBuckBrand.tsx'

interface NavItem {
  readonly id: AppRoute
  readonly label: string
  readonly shortLabel: string
  readonly icon: string
}

const NAV_ITEMS: readonly NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', shortLabel: 'Home', icon: '⌂' },
  { id: 'budget', label: 'Budget Review', shortLabel: 'Budget', icon: '▤' },
  { id: 'cashflow', label: 'Inflows & Outflows', shortLabel: 'Flow', icon: '⇅' },
  { id: 'statements', label: 'Statements', shortLabel: 'Import', icon: '⇩' },
  { id: 'goals', label: 'Goals & Close', shortLabel: 'Goals', icon: '◎' },
  { id: 'settings', label: 'Backup & Sync', shortLabel: 'Sync', icon: '⚙' },
]

export function AppShell({ children }: { readonly children: ReactNode }) {
  const {
    activeRoute,
    setActiveRoute,
    activeMonth,
    setActiveMonth,
    offline,
    lockVault,
    notice,
    clearNotice,
    error,
    clearError,
  } = useApp()

  return (
    <div className="app-shell">
      <a href="#main-content" className="skip-link visually-hidden">
        Skip to main content
      </a>

      <header className="app-header">
        <MrBuckWordmark iconSize={34} />

        <div className="header-controls">
          {offline && (
            <span className="badge badge-warning" role="status">
              <span aria-hidden="true">●</span> Offline · Local vault ready
            </span>
          )}
          <div className="month-picker-wrap">
            <label htmlFor="global-month" className="visually-hidden">
              Active budget month
            </label>
            <input
              id="global-month"
              type="month"
              value={activeMonth}
              onChange={(e) => setActiveMonth(e.target.value)}
              aria-label="Active budget month"
            />
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={lockVault}>
            <span aria-hidden="true">🔒</span> Lock
          </button>
        </div>
      </header>

      <div className="app-body">
        <nav className="primary-nav" aria-label="Primary">
          <ul className="nav-list">
            {NAV_ITEMS.map((item) => {
              const current = activeRoute === item.id
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="nav-btn"
                    aria-current={current ? 'page' : undefined}
                    onClick={() => setActiveRoute(item.id)}
                  >
                    <span className="nav-icon" aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="nav-label-short">{item.shortLabel}</span>
                    <span className="nav-label-full">{item.label}</span>
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <main id="main-content" className="app-main" tabIndex={-1}>
          <div role="status" aria-live="polite" aria-atomic="true">
            {notice && (
              <div className="toast-bar">
                <span>{notice}</span>
                <button type="button" onClick={clearNotice} aria-label="Dismiss notification">
                  Dismiss
                </button>
              </div>
            )}
          </div>

          <div role="alert" aria-live="assertive" aria-atomic="true">
            {error && (
              <div className="banner banner-danger">
                <span>
                  <span aria-hidden="true">⚠ </span>
                  {error}
                </span>
                <button type="button" className="btn btn-secondary btn-sm" onClick={clearError}>
                  Dismiss
                </button>
              </div>
            )}
          </div>

          {children}
        </main>
      </div>

      <footer className="app-footer">
        MrBuck keeps all financial records encrypted on your device. No financial data is sent to any server or relay.
      </footer>
    </div>
  )
}
