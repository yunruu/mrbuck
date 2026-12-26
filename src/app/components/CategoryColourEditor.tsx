import { useId, useState } from 'react'
import type { Category } from '../../domain/categories.ts'
import {
  CATEGORY_PRESET_PALETTE,
  categoryPresentation,
  defaultCategoryColour,
  evaluateColourAccessibility,
} from '../../domain/presentation.ts'
import { useApp } from '../context/AppContext.tsx'
import { CategoryBadge } from './CategoryBadge.tsx'
import { ModalDialog } from './ModalDialog.tsx'

interface CategoryColourEditorProps {
  readonly category: Category | null
  readonly onClose: () => void
}

function CategoryColourEditorBody({
  category,
  onClose,
}: {
  readonly category: Category
  readonly onClose: () => void
}) {
  const { commitLedgerChanges, announce, reportError } = useApp()
  const [draftHex, setDraftHex] = useState(category.colour)
  const [hexText, setHexText] = useState(category.colour)
  const [busy, setBusy] = useState(false)
  const pickerId = useId()
  const hexId = useId()

  const validHex = /^#[0-9A-Fa-f]{6}$/.test(hexText.trim())
  const previewHex = validHex ? hexText.trim().toUpperCase() : draftHex
  const previewVisual = categoryPresentation({ ...category, colour: previewHex })
  const access = evaluateColourAccessibility(previewHex)
  const starterDefault = defaultCategoryColour(category.id)

  async function saveColour(nextHex: string, message: string) {
    setBusy(true)
    try {
      await commitLedgerChanges([
        {
          type: 'category',
          id: category.id,
          name: category.name,
          parent: category.parent,
          colour: nextHex,
        },
      ])
      announce(message)
      onClose()
    } catch (err) {
      reportError(err instanceof Error ? err.message : 'Could not update category colour.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="stack">
      <p className="field-hint">
        This colour applies consistently across Budget Review, Inflows, Outflows, legends, and synced/restored copies without altering historical amounts.
      </p>

      <div
        className="card"
        style={{ background: 'var(--mb-canvas)', padding: '0.875rem' }}
        data-testid="colour-preview-box"
      >
        <div className="cluster" style={{ justifyContent: 'space-between', marginBottom: '0.625rem' }}>
          <CategoryBadge visual={previewVisual} />
          <span className="field-hint tabular">
            Surface contrast: {access.contrastOnSurface.toFixed(2)}:1
          </span>
        </div>
        <div
          style={{
            height: '1.15rem',
            borderRadius: '0.35rem',
            backgroundColor: previewHex,
            border: `2px solid ${access.needsOutline ? access.outlineColour : previewHex}`,
          }}
        />
        {access.needsOutline && (
          <p className="field-hint" style={{ marginTop: '0.5rem' }} data-testid="low-contrast-notice">
            Light or low-contrast colour detected ({Math.min(access.contrastOnSurface, access.contrastOnTintSoft).toFixed(2)}:1). MrBuck automatically adds a dark outline and visible label + symbol ({previewVisual.symbol}) so charts stay readable (≥ 3:1).
          </p>
        )}
      </div>

      <div className="stack" style={{ gap: '0.35rem' }}>
        <span className="field-hint" style={{ fontWeight: 700 }}>
          Suggested MrBuck accents
        </span>
        <div className="preset-grid">
          {CATEGORY_PRESET_PALETTE.map((preset) => {
            const pAccess = evaluateColourAccessibility(preset.hex)
            return (
              <button
                key={preset.hex}
                type="button"
                className="preset-btn"
                aria-pressed={previewHex === preset.hex}
                onClick={() => {
                  setDraftHex(preset.hex)
                  setHexText(preset.hex)
                }}
              >
                <span
                  className="cat-swatch"
                  aria-hidden="true"
                  style={{
                    backgroundColor: preset.hex,
                    border: `2px solid ${pAccess.needsOutline ? pAccess.outlineColour : preset.hex}`,
                  }}
                />
                <span>{preset.name}</span>
              </button>
            )
          })}
        </div>
      </div>

      <div className="grid-2">
        <div className="field">
          <label htmlFor={pickerId}>Colour picker</label>
          <input
            id={pickerId}
            type="color"
            value={previewHex}
            onChange={(e) => {
              const upper = e.target.value.toUpperCase()
              setDraftHex(upper)
              setHexText(upper)
            }}
          />
        </div>
        <div className="field">
          <label htmlFor={hexId}>Hex value (#RRGGBB)</label>
          <input
            id={hexId}
            type="text"
            value={hexText}
            maxLength={7}
            spellCheck={false}
            aria-invalid={!validHex}
            onChange={(e) => {
              setHexText(e.target.value)
              if (/^#[0-9A-Fa-f]{6}$/.test(e.target.value.trim())) {
                setDraftHex(e.target.value.trim().toUpperCase())
              }
            }}
          />
          {!validHex && <span className="field-error">Enter a 6-digit hex colour such as #FFD65A.</span>}
        </div>
      </div>

      <div className="dialog-footer">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={busy}
          onClick={() =>
            void saveColour(
              starterDefault,
              `Reset colour for ${category.name} to default (${starterDefault}).`,
            )
          }
        >
          Reset default ({starterDefault})
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={busy || !validHex}
          onClick={() =>
            void saveColour(previewHex, `Saved colour ${previewHex} for ${category.name}.`)
          }
        >
          {busy ? 'Saving…' : 'Save colour'}
        </button>
      </div>
    </div>
  )
}

/**
 * Keeps the native <dialog> mounted while open/closed so browser focus restoration returns
 * reliably to the invoker button, while keying the inner form per category to avoid stale state.
 */
export function CategoryColourEditor({ category, onClose }: CategoryColourEditorProps) {
  return (
    <ModalDialog
      open={category !== null}
      title={category ? `Colour for ${category.name}` : 'Edit category colour'}
      onClose={onClose}
    >
      {category && <CategoryColourEditorBody key={`${category.id}:${category.colour}`} category={category} onClose={onClose} />}
    </ModalDialog>
  )
}
