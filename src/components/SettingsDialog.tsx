import { useEffect, useRef, useState, type ComponentProps } from 'react'
import { SettingsPanel, type SettingsTab } from './SettingsPanel'

interface Props extends Omit<ComponentProps<typeof SettingsPanel>, 'tab' | 'onTab'> {
  open: boolean
  onClose: () => void
  /** Démonstration ou profil mémorisé chargé avec ses réglages : les réglages affichés sont les siens, temporaires */
  profileSettings?: { title: string; demo: boolean }
}

/** Fenêtre modale « Réglages de l'ordinateur », ouverte depuis l'engrenage de l'ordinateur. */
export function SettingsDialog({ open, onClose, profileSettings, ...panel }: Props) {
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
      {open && profileSettings && (
        <p className="settings-profile-note">
          {profileSettings.demo ? (
            <>
              Réglages de la démonstration « {profileSettings.title} ». Vos modifications ne valent que pour elle :
              vos propres réglages reviennent dès que vous chargez un autre profil, dessinez ou effacez le profil.
            </>
          ) : (
            <>
              Réglages mémorisés avec le profil « {profileSettings.title} ». Vos modifications ne valent que pour
              lui ; pour les conserver avec le profil, mémorisez-le à nouveau. Vos propres réglages reviennent dès que
              vous chargez un autre profil, dessinez ou effacez le profil.
            </>
          )}
        </p>
      )}
      {open && <SettingsPanel {...panel} tab={tab} onTab={setTab} />}
    </dialog>
  )
}
