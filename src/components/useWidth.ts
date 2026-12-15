import { useLayoutEffect, useRef, useState } from 'react'

/** Largeur (px) d'un conteneur, mise à jour au redimensionnement. */
export function useWidth<T extends HTMLElement>(initial = 600) {
  const ref = useRef<T>(null)
  const [width, setWidth] = useState(initial)
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width
      if (w) setWidth(Math.floor(w))
    })
    ro.observe(el)
    setWidth(Math.floor(el.getBoundingClientRect().width) || initial)
    return () => ro.disconnect()
  }, [initial])
  return [ref, width] as const
}

/** Graduations « rondes » entre 0 et max. */
export function niceTicks(max: number, target = 5): number[] {
  if (max <= 0) return [0]
  const raw = max / target
  const mag = Math.pow(10, Math.floor(Math.log10(raw)))
  const norm = raw / mag
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag
  const ticks: number[] = []
  for (let v = 0; v <= max + 1e-9; v += step) ticks.push(Math.round(v * 1000) / 1000)
  return ticks
}
