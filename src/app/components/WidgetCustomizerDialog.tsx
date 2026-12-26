import { useState } from 'react'
import {
  moveWidget,
  resetWidgetPreferences,
  toggleWidget,
  type WidgetId,
} from '../../domain/presentation.ts'
import { useApp } from '../context/AppContext.tsx'
import { ModalDialog } from './ModalDialog.tsx'

const WIDGET_LABELS: Readonly<Record<WidgetId, { title: string; hint: string }>> = {
  headroom: {
    title: 'Spending headroom',
    hint: 'Always visible first so your plan capacity stays clear.',
  },
  coverage: {
    title: 'Account freshness & coverage',
    hint: 'Track imported statements, confirmations, and reminders per account.',
  },
  'quick-entry': {
    title: 'Quick actions & recent activity',
    hint: 'Fast access to manual entries, statement import, and detailed reviews.',
  },
  goals: {
    title: 'Savings goals snapshot',
    hint: 'Progress toward your approved monthly goal targets.',
  },
  insights: {
    title: 'Contextual insights & backup health',
    hint: 'Deterministic plan explanation, optional local AI, and backup reminders.',
  },
}

export function WidgetCustomizerDialog({ open, onClose }: { readonly open: boolean; readonly onClose: () => void }) {
  const { uiPrefs, saveUiPrefs, announce } = useApp()
  const [busy, setBusy] = useState(false)

  async function apply(next: typeof uiPrefs, msg: string) {
    setBusy(true)
    try {
      await saveUiPrefs(next)
      announce(msg)
    } finally {
      setBusy(false)
    }
  }

  return (
    <ModalDialog open={open} title="Customise dashboard widgets" onClose={onClose}>
      <p className="field-hint">
        Reorder or show/hide dashboard sections. Preferences are stored encrypted in your local vault.
      </p>

      <ul className="coverage-list" role="list">
        {uiPrefs.widgets.map((widget, index) => {
          const meta = WIDGET_LABELS[widget.id]
          const isHeadroom = widget.id === 'headroom'
          return (
            <li key={widget.id} className="coverage-item" data-widget-config={widget.id}>
              <div className="coverage-item-top">
                <label className="checkbox-row">
                  <input
                    type="checkbox"
                    checked={widget.visible}
                    disabled={isHeadroom || busy}
                    onChange={(e) =>
                      void apply(
                        toggleWidget(uiPrefs, widget.id, e.target.checked),
                        `${meta.title} ${e.target.checked ? 'shown' : 'hidden'} on dashboard.`,
                      )
                    }
                  />
                  <span>
                    <strong>{meta.title}</strong>
                  </span>
                </label>

                <div className="cluster">
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={index === 0 || busy}
                    aria-label={`Move ${meta.title} up`}
                    onClick={() => void apply(moveWidget(uiPrefs, widget.id, -1), `Moved ${meta.title} up.`)}
                  >
                    ↑ Up
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={index === uiPrefs.widgets.length - 1 || busy}
                    aria-label={`Move ${meta.title} down`}
                    onClick={() => void apply(moveWidget(uiPrefs, widget.id, 1), `Moved ${meta.title} down.`)}
                  >
                    ↓ Down
                  </button>
                </div>
              </div>
              <p className="field-hint">{meta.hint}</p>
            </li>
          )
        })}
      </ul>

      <div className="dialog-footer">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() => void apply(resetWidgetPreferences(uiPrefs), 'Dashboard layout reset to defaults.')}
        >
          Reset default layout
        </button>
        <button type="button" className="btn btn-primary" onClick={onClose}>
          Done
        </button>
      </div>
    </ModalDialog>
  )
}
