import { useEffect, useState } from 'react'

/** Partie utile de BatteryManager (absent des types DOM de TypeScript) */
interface BatteryManager extends EventTarget {
  level: number
  charging: boolean
}

type NavigatorWithBattery = Navigator & { getBattery?: () => Promise<BatteryManager> }

/**
 * Niveau de batterie de l'appareil hôte (fraction 0–1), suivi en direct, ou null quand le navigateur
 * ne le fournit pas (Safari, Firefox) : l'appelant garde alors un niveau par défaut.
 */
export function useHostBattery(): number | null {
  const [level, setLevel] = useState<number | null>(null)
  useEffect(() => {
    const nav = navigator as NavigatorWithBattery
    if (typeof nav.getBattery !== 'function') return
    let battery: BatteryManager | null = null
    let cancelled = false
    const update = () => {
      if (battery) setLevel(battery.level)
    }
    nav
      .getBattery()
      .then((b) => {
        if (cancelled) return
        battery = b
        update()
        b.addEventListener('levelchange', update)
      })
      .catch(() => {
        // refusé (politique de permissions, iframe) : niveau par défaut
      })
    return () => {
      cancelled = true
      battery?.removeEventListener('levelchange', update)
    }
  }, [])
  return level
}
