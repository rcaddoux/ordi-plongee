import { useState } from 'react'
import { isIosSafari, isStandalone, useInstallPrompt } from './useInstallPrompt'

/** Icône « Partager » d'iOS : carré ouvert surmonté d'une flèche vers le haut */
function ShareIcon() {
  return (
    <svg
      className="install-share"
      viewBox="0 0 24 24"
      width="15"
      height="15"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M8 9H6a1 1 0 0 0-1 1v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V10a1 1 0 0 0-1-1h-2M12 3v12M8 7l4-4 4 4" />
    </svg>
  )
}

const DISMISS_KEY = 'ordi-plongee:install-dismissed'

const readDismissed = () => {
  try {
    return localStorage.getItem(DISMISS_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Bandeau proposant d'installer l'application quand la page est ouverte dans le navigateur : bouton
 * « Installer » (Chrome, Edge, Android) ou marche à suivre (Safari sur iPhone et iPad). Absent une fois
 * l'application installée ; fermé, il ne revient plus (l'installation reste décrite dans le mode d'emploi).
 */
export function InstallBanner() {
  const { canPrompt, install } = useInstallPrompt()
  const [dismissed, setDismissed] = useState(readDismissed)
  const [ios] = useState(() => !isStandalone() && isIosSafari())
  if (dismissed || isStandalone() || (!canPrompt && !ios)) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      // stockage indisponible : le bandeau reviendra à la prochaine visite
    }
  }

  return (
    <aside className="install-banner" aria-label="Installer l'application">
      <span className="install-text">
        <b>Installer Déco·Sim</b> : une application sur votre écran d'accueil, utilisable sans connexion.
        {ios && !canPrompt && (
          <>
            {' '}
            Touchez <ShareIcon /> Partager, puis <b>« Sur l'écran d'accueil »</b>.
          </>
        )}
      </span>
      {canPrompt && (
        <button type="button" className="btn btn-primary install-btn" onClick={install}>
          Installer
        </button>
      )}
      <button
        type="button"
        className="icon-btn install-close"
        onClick={dismiss}
        aria-label="Ne plus proposer l'installation"
        title="Ne plus proposer"
      >
        ✕
      </button>
    </aside>
  )
}
