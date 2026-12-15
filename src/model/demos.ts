import type { ProfileSegment } from './dive'

/** Scénario de démonstration intégré (toujours proposé, non supprimable). */
export interface DemoScenario {
  title: string
  profile: ProfileSegment[]
}

const seg = (list: [number, number][]): ProfileSegment[] => list.map(([depth, duration]) => ({ depth, duration }))

/** Descente à 20 m/min puis fond, pour un temps total (descente comprise) de `time` min. */
const dive = (time: number, depth: number): [number, number][] => [
  [depth, depth / 20],
  [depth, time - depth / 20],
]

/** Remontée rapide de démonstration (m/min) */
const FAST = 27

/**
 * Cas de démonstration. Les durées annoncées sont des temps de fond, descente à 20 m/min comprise.
 * Quand le profil saisi s'arrête en profondeur, l'ordinateur calcule et effectue la fin de la remontée.
 */
export const DEMO_SCENARIOS: DemoScenario[] = [
  { title: "40' / 15m", profile: seg(dive(40, 15)) },
  { title: "45' / 20m", profile: seg(dive(45, 20)) },
  { title: "15' / 40m", profile: seg(dive(15, 40)) },
  { title: "13' / 50m", profile: seg(dive(13, 50)) },
  { title: "10' / 60m", profile: seg(dive(10, 60)) },
  {
    // 40 → 35 m à 10 m/min, puis 35 → 15 m à 27 m/min ; l'ordinateur gère ensuite la remontée
    title: "15' / 40m - Alarme de vitesse",
    profile: seg([...dive(15, 40), [35, 0.5], [15, Math.round((20 / FAST) * 100) / 100]]),
  },
  {
    // 60 → 10 m à 10 m/min, 10 → 2 m à 27 m/min, redescente à 9 m en 1 min ; l'ordinateur termine
    title: "10' / 60m - Alarme de palier",
    profile: seg([...dive(10, 60), [10, 5], [2, 0.3], [9, 1]]),
  },
  {
    // 60 → 10 m à 10 m/min, 10 → 2 m à 27 m/min, puis sortie de l'eau sans réimmersion
    title: "10' / 60m - Paliers non exécutés",
    profile: seg([...dive(10, 60), [10, 5], [2, 0.3], [0, 0.2]]),
  },
]
