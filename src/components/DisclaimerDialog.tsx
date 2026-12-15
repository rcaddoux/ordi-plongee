import { useEffect, useRef, useState } from 'react'

/** Avertissement affiché dans une fenêtre modale à chaque chargement de la page. */
export function DisclaimerDialog() {
  const ref = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(true)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="modal modal-disclaimer"
      aria-labelledby="disclaimer-title"
      aria-describedby="disclaimer-text"
      onClose={() => setOpen(false)}
    >
      <h2 id="disclaimer-title" className="disclaimer-title">
        Avertissement
      </h2>
      <p id="disclaimer-text" className="disclaimer-msg">
        ⚠ Outil pédagogique uniquement. Il ne doit pas servir à planifier une plongée réelle.
      </p>
      <div className="disclaimer-actions">
        <button className="btn btn-primary" onClick={() => setOpen(false)} autoFocus>
          J'ai compris
        </button>
      </div>
    </dialog>
  )
}
