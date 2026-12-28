import { useEffect, useState } from 'react'

/**
 * Thème de l'interface : « Nuit » (sombre) ou « Lagon » (clair). « auto » suit le réglage de l'appareil
 * tant que l'utilisateur n'a pas choisi. L'écran de l'ordinateur reste noir dans les deux thèmes.
 * Le thème est posé sur <html data-theme> ; index.html l'applique déjà avant le premier affichage.
 */
export type ThemeChoice = 'auto' | 'nuit' | 'lagon'
export type Theme = 'nuit' | 'lagon'

/** Couleur de la barre du navigateur (meta theme-color) : le fond de chaque thème */
const THEME_COLOR: Record<Theme, string> = { nuit: '#0e1114', lagon: '#f2faf8' }

const prefersLight = () => typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: light)').matches

export const parseThemeChoice = (v: unknown): ThemeChoice => (v === 'nuit' || v === 'lagon' ? v : 'auto')

/** Thème réellement affiché, mis à jour si l'appareil change de mode clair / sombre en « auto » */
export function useTheme(choice: ThemeChoice): Theme {
  const [light, setLight] = useState(prefersLight)
  useEffect(() => {
    if (choice !== 'auto' || typeof matchMedia !== 'function') return
    const mq = matchMedia('(prefers-color-scheme: light)')
    const on = () => setLight(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [choice])
  const theme: Theme = choice === 'auto' ? (light ? 'lagon' : 'nuit') : choice
  useEffect(() => {
    document.documentElement.dataset.theme = theme
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme])
  }, [theme])
  return theme
}
