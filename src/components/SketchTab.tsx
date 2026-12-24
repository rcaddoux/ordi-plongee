import { useEffect, useRef, useState } from 'react'
import type { ProfileSegment } from '../model/dive'
import { SketchPad } from './SketchPad'
import { useMediaQuery } from './useMediaQuery'
import type { Scenario } from '../hooks/useScenarios'

/** Hauteur de la zone de dessin dans le pavé « Profil de plongée » (px) */
const PANEL_HEIGHT = 234

interface Props {
  profile: ProfileSegment[]
  maxAscentRate: number
  onApply: (profile: ProfileSegment[]) => void
  scenarios: Scenario[]
  /** Titre proposé à la mémorisation (profil chargé) */
  saveTitle: string
  /** Mémorise un profil (et l'utilise) */
  onSave: (title: string, profile: ProfileSegment[]) => void
  /**
   * Profil dessiné (null : la zone montre le profil actuel ; [] : zone vierge). Conservé par l'application : changer d'onglet, replier le
   * pavé ou passer en plein écran ne l'efface pas ; seul « Effacer » le fait.
   */
  draft: ProfileSegment[] | null
  onDraft: (draft: ProfileSegment[] | null) => void
}

/** Hauteur disponible pour la zone de dessin en plein écran (mobile). */
function useSheetHeight() {
  const [h, setH] = useState(() => window.innerHeight)
  useEffect(() => {
    const on = () => setH(window.innerHeight)
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return Math.max(220, h - 280)
}

/**
 * Onglet « Dessin » du pavé « Profil de plongée » : zone de dessin dans le pavé sur ordinateur (avec un
 * bouton pour l'agrandir en plein écran), directement en plein écran sur mobile (place pour le doigt,
 * pas de défilement de la page pendant le tracé).
 */
export function SketchTab({ profile, maxAscentRate, onApply, scenarios, saveTitle, onSave, draft, onDraft }: Props) {
  const mobile = useMediaQuery('(max-width: 820px)')
  const [open, setOpen] = useState(false)
  const common = { profile, draft, onDraft, maxAscentRate, scenarios, saveTitle, onSave }
  const dialogRef = useRef<HTMLDialogElement>(null)
  const sheetHeight = useSheetHeight()

  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <div className="sketch-tab">
      {mobile ? (
        <>
          {/* Consigne seulement tant qu'il n'y a pas de profil : ensuite, le bouton parle de lui-même */}
          {profile.length === 0 && (
            <p className="sketch-intro">
              Tracez le profil du doigt : il est converti en segments, que vous pourrez ensuite ajuster dans l'onglet
              « Segments ».
            </p>
          )}
          <button type="button" className="btn btn-primary" onClick={() => setOpen(true)}>
            {profile.length > 0 ? 'Modifier ou redessiner le profil' : 'Dessiner le profil'}
          </button>
        </>
      ) : (
        !open && (
          <SketchPad
            {...common}
            // Dans le pavé : 10 % moins haut que la hauteur par défaut (260 px)
            height={PANEL_HEIGHT}
            onApply={onApply}
            extra={
              <button
                type="button"
                className="btn sketch-expand"
                onClick={() => setOpen(true)}
                title="Dessiner en plein écran"
                aria-label="Dessiner en plein écran"
              >
                <ExpandIcon />
              </button>
            }
          />
        )
      )}
      <dialog ref={dialogRef} className="modal modal-sketch" aria-labelledby="sketch-title" onClose={() => setOpen(false)}>
        <div className="modal-head">
          <h2 id="sketch-title">Dessiner le profil</h2>
          <button type="button" className="icon-btn" onClick={() => setOpen(false)} aria-label="Fermer">
            ✕
          </button>
        </div>
        {open && (
          <SketchPad
            {...common}
            height={sheetHeight}
            onApply={(p) => {
              setOpen(false)
              onApply(p)
            }}
          />
        )}
      </dialog>
    </div>
  )
}

/** Icône « agrandir » : deux flèches en diagonale vers l'extérieur. */
function ExpandIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7" />
    </svg>
  )
}
