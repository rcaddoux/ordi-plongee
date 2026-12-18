import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { SettingsPanel, type SettingsTab } from './SettingsPanel'

interface Props extends Omit<ComponentProps<typeof SettingsPanel>, 'tab' | 'onTab'> {
  open: boolean
  onClose: () => void
}

/** Fenêtre modale « Réglages de l'ordinateur », ouverte depuis l'engrenage de l'ordinateur. */
export function SettingsDialog({ open, onClose, ...panel }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const [tab, setTab] = useState<SettingsTab>('calcul')
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      className="modal modal-settings"
      aria-labelledby="settings-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose() // clic sur le fond
      }}
    >
      <div className="modal-head">
        <h2 id="settings-title">Réglages de l'ordinateur</h2>
        <button className="icon-btn" onClick={onClose} aria-label="Fermer">
          ✕
        </button>
      </div>
      {open && <SettingsPanel {...panel} tab={tab} onTab={setTab} />}
    </dialog>
  )
}
