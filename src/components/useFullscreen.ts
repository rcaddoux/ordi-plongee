import { useCallback, useEffect, useRef, useState } from 'react'

/** Variantes préfixées de Safari (iPad, macOS anciens) */
type WebkitDocument = Document & {
  webkitFullscreenEnabled?: boolean
  webkitFullscreenElement?: Element | null
  webkitExitFullscreen?: () => Promise<void> | void
}
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void }

const doc = () => document as WebkitDocument
const fullscreenElement = () => doc().fullscreenElement ?? doc().webkitFullscreenElement ?? null

/** Plein écran possible dans ce navigateur (non : Safari sur iPhone, certaines iframes) */
export const fullscreenSupported = () =>
  typeof document !== 'undefined' && Boolean(doc().fullscreenEnabled || doc().webkitFullscreenEnabled)

/**
 * Plein écran d'un conteneur, avec un agrandissement de son contenu (`content`) pour remplir l'écran
 * sans le déformer. L'échelle est écrite dans la variable CSS `--fs-scale` du conteneur.
 */
export function useFullscreen<C extends HTMLElement, T extends HTMLElement>() {
  const containerRef = useRef<C>(null)
  const contentRef = useRef<T>(null)
  const [active, setActive] = useState(false)

  useEffect(() => {
    const onChange = () => setActive(fullscreenElement() === containerRef.current && containerRef.current !== null)
    document.addEventListener('fullscreenchange', onChange)
    document.addEventListener('webkitfullscreenchange', onChange)
    return () => {
      document.removeEventListener('fullscreenchange', onChange)
      document.removeEventListener('webkitfullscreenchange', onChange)
    }
  }, [])

  // Échelle : le contenu (taille naturelle, la transformation ne la change pas) remplit l'écran, marges comprises
  useEffect(() => {
    const box = containerRef.current
    const content = contentRef.current
    if (!active || !box || !content) return
    const fit = () => {
      const margin = 24
      const w = content.offsetWidth
      const h = content.offsetHeight
      if (!w || !h) return
      const scale = Math.min((window.innerWidth - 2 * margin) / w, (window.innerHeight - 2 * margin) / h)
      box.style.setProperty('--fs-scale', String(Math.max(1, scale)))
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(content)
    window.addEventListener('resize', fit)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', fit)
      box.style.removeProperty('--fs-scale')
    }
  }, [active])

  const toggle = useCallback(() => {
    const el = containerRef.current as WebkitElement | null
    if (!el) return
    if (fullscreenElement()) {
      const d = doc()
      void (d.exitFullscreen ? d.exitFullscreen() : d.webkitExitFullscreen?.())
    } else if (el.requestFullscreen) {
      el.requestFullscreen().catch(() => {
        // refusé (iframe sans autorisation…) : on reste en affichage normal
      })
    } else {
      void el.webkitRequestFullscreen?.()
    }
  }, [])

  return { containerRef, contentRef, active, toggle }
}
