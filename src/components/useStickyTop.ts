import { useEffect, useRef } from 'react'

/**
 * Colonne collante (CSS `position: sticky`) : décalage `--sticky-top` tel que la colonne reste visible
 * pendant le défilement. Plus courte que la fenêtre, elle se fixe sous l'en-tête ; plus haute, elle défile
 * jusqu'à ce que son bas apparaisse, puis s'y fixe (son contenu reste ainsi entièrement accessible).
 * L'en-tête de la page (`headerRef`), lui aussi collant, donne sa hauteur à `--header-h` ; il porte la
 * classe `page-scrolls` quand la page est plus haute que la fenêtre.
 */
export function useStickyTop<T extends HTMLElement>(margin = 12) {
  const ref = useRef<T>(null)
  const headerRef = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const update = () => {
      const header = headerRef.current?.offsetHeight ?? 0
      document.documentElement.style.setProperty('--header-h', `${header}px`)
      const root = document.documentElement
      const scrolls = root.scrollHeight > root.clientHeight
      headerRef.current?.classList.toggle('page-scrolls', scrolls)
      // Sans défilement, l'en-tête n'a pas de marge : la colonne reste alignée sur les graphiques
      const top = Math.min(header + (scrolls ? margin : 0), window.innerHeight - el.offsetHeight - margin)
      el.style.setProperty('--sticky-top', `${top}px`)
    }
    update()
    const ro = new ResizeObserver(update)
    ro.observe(el)
    ro.observe(document.body)
    if (headerRef.current) ro.observe(headerRef.current)
    window.addEventListener('resize', update)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', update)
    }
  }, [margin])
  return { ref, headerRef }
}
