import { useEffect, useId, useRef, useState } from 'react'
import type { Scenario } from '../hooks/useScenarios'

interface DialogProps {
  open: boolean
  initialTitle: string
  scenarios: Scenario[]
  onCancel: () => void
  onSave: (title: string) => void
}

/** Fenêtre modale demandant le titre du profil à mémoriser. */
export function SaveProfileDialog({ open, initialTitle, scenarios, onCancel, onSave }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const clean = title.trim()
  const exists = scenarios.some((sc) => sc.title === clean)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      setTitle(initialTitle)
      d.showModal()
      inputRef.current?.focus()
      inputRef.current?.select()
    }
    if (!open && d.open) d.close()
  }, [open, initialTitle])

  return (
    <dialog
      ref={ref}
      className="modal modal-small"
      aria-labelledby={titleId}
      onClose={onCancel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (clean) onSave(clean)
        }}
      >
        <div className="modal-head">
          <h2 id={titleId}>Mémoriser le profil</h2>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Fermer">
            ✕
          </button>
        </div>
        <label className="field">
          <span>Titre du profil</span>
          <input
            type="text"
            value={title}
            maxLength={60}
            ref={inputRef}
            placeholder="Ex. : Épave 30 m avec paliers"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <p className="hint">Les réglages actuels de l'ordinateur (mode, prudence, gaz…) sont mémorisés avec le profil.</p>
        {exists && <p className="hint">Un profil porte déjà ce titre : il sera remplacé.</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onCancel}>
            Annuler
          </button>
          <button type="submit" className="btn btn-primary" disabled={!clean}>
            {exists ? 'Remplacer' : 'Mémoriser'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
