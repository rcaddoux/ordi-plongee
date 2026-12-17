import { type ReactNode, useEffect, useRef } from 'react'

interface Props {
  open: boolean
  title: string
  confirmLabel: string
  onConfirm: () => void
  onCancel: () => void
  children: ReactNode
}

/** Fenêtre modale de confirmation (action destructrice) : Annuler a le focus par défaut. */
export function ConfirmDialog({ open, title, confirmLabel, onConfirm, onCancel, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      d.showModal()
      cancelRef.current?.focus()
    }
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="modal modal-small"
      aria-labelledby="confirm-title"
      onClose={onCancel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <div className="modal-head">
        <h2 id="confirm-title">{title}</h2>
      </div>
      <p className="confirm-text">{children}</p>
      <div className="modal-actions">
        <button type="button" className="btn" ref={cancelRef} onClick={onCancel}>
          Annuler
        </button>
        <button type="button" className="btn btn-danger" onClick={onConfirm}>
          {confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
