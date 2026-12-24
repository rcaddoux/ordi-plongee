import { useEffect, useState } from 'react'

/** Événement d'installation de Chrome, Edge et Android (absent des types du DOM) */
interface InstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// L'événement peut arriver avant le premier rendu : il est capté dès le chargement du module
let deferred: InstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((f) => f())
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault() // pas de bandeau du navigateur : la page propose l'installation elle-même
    deferred = e as InstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
}

/** Page ouverte comme application installée (et non dans un onglet du navigateur) */
export const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

/** iPhone ou iPad sous Safari : pas d'événement d'installation, seulement « Sur l'écran d'accueil » */
export const isIosSafari = () => {
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)
}

/**
 * Installation de l'application (PWA). `canPrompt` : le navigateur permet de l'installer en un clic
 * (`install` ouvre sa fenêtre de confirmation) ; sinon, rien à proposer, sauf sur iPhone et iPad.
 */
export function useInstallPrompt() {
  const [, force] = useState(0)
  useEffect(() => {
    const f = () => force((n) => n + 1)
    listeners.add(f)
    return () => {
      listeners.delete(f)
    }
  }, [])
  const install = async () => {
    const e = deferred
    if (!e) return
    deferred = null // l'événement ne sert qu'une fois
    notify()
    await e.prompt()
  }
  return { canPrompt: deferred !== null, install }
}
