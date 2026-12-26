import {
  moveWidget,
  resetWidgetPreferences,
  toggleWidget,
  type UiPreferences,
  type WidgetId,
} from '../../domain/presentation.ts'
import { useApp } from '../context/AppContext.tsx'
import { ModalDialog } from './ModalDialog.tsx'

const WIDGET_LABELS: Readonly<Record<WidgetId, { title: string; hint: string }>> = {
  headroom: {
    title: 'Spending headroom',
    hint: 'Always pinned first so your plan capacity stays clear.',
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
    title: 'Savings goals',
    hint: 'Progress toward your approved monthly goal targets.',
  },
  insights: {
    title: 'Contextual insights & backup health',
    hint: 'Deterministic plan explanation, optional local AI, and backup reminders.',
  },
}

export function WidgetCustomizerDialog({ open, onClose }: { readonly open: boolean; readonly onClose: () => void }) {
  const { uiPrefs, saveUiPrefs, announce, reportError } = useApp()

  async function apply(updater: (prev: UiPreferences) => UiPreferences, msg: string) {
    try {
      await saveUiPrefs(updater)
      announce(msg)
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not save dashboard widget layout.')
    }
  }

  return (
    <ModalDialog open={open} title="Customise dashboard widgets" onClose={onClose}>
      <p className="field-hint">
        Reorder or show/hide dashboard sections. Spending headroom stays first; preferences are stored encrypted in your local vault.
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
                    disabled={isHeadroom}
                    onChange={(e) =>
                      void apply(
                        (prev) => toggleWidget(prev, widget.id, e.target.checked),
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
                    disabled={isHeadroom || index <= 1}
                    onClick={() => void apply((prev) => moveWidget(prev, widget.id, -1), `Moved ${meta.title} up.`)}
                  >
                    <span aria-hidden="true">↑ </span>Up<span className="visually-hidden"> {meta.title}</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={isHeadroom || index === uiPrefs.widgets.length - 1}
                    onClick={() => void apply((prev) => moveWidget(prev, widget.id, 1), `Moved ${meta.title} down.`)}
                  >
                    <span aria-hidden="true">↓ </span>Down<span className="visually-hidden"> {meta.title}</span>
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
          onClick={() => void apply((prev) => resetWidgetPreferences(prev), 'Dashboard layout reset to defaults.')}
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
