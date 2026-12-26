import { useEffect, useId, useRef, type ReactNode } from 'react'

interface ModalDialogProps {
  readonly open: boolean
  readonly title: string
  readonly onClose: () => void
  readonly children: ReactNode
}

/**
 * Native <dialog> modal following Modern Web Guidance:
 * uses showModal(), native Esc dismissal, focus return, and no redundant role="dialog"/aria-modal.
 */
export function ModalDialog({ open, title, onClose, children }: ModalDialogProps) {
  const ref = useRef<HTMLDialogElement | null>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      dialog.showModal()
    } else if (!open && dialog.open) {
      dialog.close()
    }
  }, [open])

  if (!open) {
    return (
      <dialog ref={ref} className="mb-dialog" aria-labelledby={titleId}>
        <div className="dialog-inner">
          <h1 id={titleId} style={{ fontSize: 'var(--mb-text-lg)' }}>
            {title}
          </h1>
        </div>
      </dialog>
    )
  }

  return (
    <dialog
      ref={ref}
      className="mb-dialog"
      aria-labelledby={titleId}
      onClose={(e) => {
        e.currentTarget.returnValue = ''
        onClose()
      }}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
    >
      <div className="dialog-inner">
        <div className="dialog-header">
          <h1 id={titleId} style={{ fontSize: 'var(--mb-text-lg)' }}>
            {title}
          </h1>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} aria-label={`Close ${title}`}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
