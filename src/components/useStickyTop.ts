import { useEffect, useRef } from 'react'

/**
 * Colonne collante (CSS `position: sticky`) : décalage `--sticky-top` tel que la colonne reste visible
 * pendant le défilement. Plus courte que la fenêtre, elle se fixe en haut ; plus haute, elle défile
 * jusqu'à ce que son bas apparaisse, puis s'y fixe (son contenu reste ainsi entièrement accessible).
 */
export function useStickyTop<T extends HTMLElement>(margin = 12) {
  const ref = useRef<T>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const top = Math.min(margin, window.innerHeight - el.offsetHeight - margin)
      el.style.setProperty('--sticky-top', `${top}px`)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [margin])
  return ref
}
