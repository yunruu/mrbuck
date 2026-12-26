import { useState } from 'react'
import { AppProvider, useApp } from './context/AppContext.tsx'
import { AppShell } from './components/AppShell.tsx'
import { MrBuckMark } from './components/MrBuckBrand.tsx'
import { AuthGate } from './views/AuthGate.tsx'
import { DashboardView } from './views/DashboardView.tsx'
import { BudgetReviewView } from './views/BudgetReviewView.tsx'
import { CashFlowView } from './views/CashFlowView.tsx'
import { StatementsView } from './views/StatementsView.tsx'
import { GoalsView } from './views/GoalsView.tsx'
import { SettingsView } from './views/SettingsView.tsx'

function RecoveryKeyConfirmGate() {
  const { pendingRecoveryKey, acknowledgeRecoveryKey } = useApp()
  const [confirmed, setConfirmed] = useState(false)
  if (!pendingRecoveryKey) return null

  return (
    <main className="auth-page" id="main-content">
      <div className="auth-card">
        <div className="auth-hero">
          <MrBuckMark size={72} />
          <h1>Save your recovery key</h1>
          <p className="card-subtitle">
            Keep this key somewhere offline. A recovery key unlocks a surviving encrypted vault or backup file, but cannot recreate erased data.
          </p>
        </div>
        <div className="recovery-key-box" data-testid="recovery-key-display">
          {pendingRecoveryKey}
        </div>
        <label className="checkbox-row">
          <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} />
          <span>I have stored my recovery key safely offline.</span>
        </label>
        <button
          type="button"
          className="btn btn-primary"
          disabled={!confirmed}
          onClick={acknowledgeRecoveryKey}
        >
          Continue to MrBuck
        </button>
      </div>
    </main>
  )
}

function AppContent() {
  const { ready, unlocked, pendingRecoveryKey, activeRoute } = useApp()

  if (!ready) {
    return (
      <main className="auth-page" id="main-content">
        <div className="auth-card">
          <div className="auth-hero">
            <MrBuckMark size={64} />
            <h1>Preparing local encrypted vault…</h1>
          </div>
        </div>
      </main>
    )
  }

  if (!unlocked) {
    return <AuthGate />
  }

  if (pendingRecoveryKey) {
    return <RecoveryKeyConfirmGate />
  }

  return (
    <AppShell>
      {activeRoute === 'dashboard' && <DashboardView />}
      {activeRoute === 'budget' && <BudgetReviewView />}
      {activeRoute === 'cashflow' && <CashFlowView />}
      {activeRoute === 'statements' && <StatementsView />}
      {activeRoute === 'goals' && <GoalsView />}
      {activeRoute === 'settings' && <SettingsView />}
    </AppShell>
  )
}

export function App() {
  return (
    <AppProvider>
      <AppContent />
    </AppProvider>
  )
}
