import type { Settings } from './buhlmann'
import type { ProfileSegment } from './dive'
import type { DisplayMode, RecPreset } from './modes'
import { type ComputerSetup, DEFAULT_SETUP } from './setup'

/** Scénario de démonstration intégré (toujours proposé, non supprimable). */
export interface DemoScenario {
  title: string
  profile: ProfileSegment[]
  /** Réglages imposés par la démonstration, en plus des réglages par défaut */
  setup?: { mode?: DisplayMode; recPreset?: RecPreset; settings?: Partial<Settings> }
}

/**
 * Réglages complets d'une démonstration : réglages par défaut (Loisir, prudence P1, air, eau de mer au
 * niveau de la mer) complétés de ceux qu'elle impose. Les réglages personnels de l'utilisateur ne
 * s'appliquent pas, pour que chaque démonstration montre toujours la même chose.
 */
export function demoSetup(demo: DemoScenario): ComputerSetup {
  return {
    mode: demo.setup?.mode ?? DEFAULT_SETUP.mode,
    recPreset: demo.setup?.recPreset ?? DEFAULT_SETUP.recPreset,
    settings: { ...DEFAULT_SETUP.settings, ...demo.setup?.settings },
  }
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
  {
    // À comparer avec « Plongée profonde – 13' à 50 m » : compartiments lents contre compartiments rapides
    title: "Plongée longue – 90' à 12 m",
    profile: seg(dive(90, 12)),
  },
  {
    title: "Plongée profonde – 13' à 50 m",
    profile: seg(dive(13, 50)),
  },
  {
    // NDL atteint à 13 min (descente comprise) ; 3 min de plus au fond
    title: "NDL dépassé – 16' à 30 m",
    profile: seg(dive(16, 30)),
  },
  {
    // Même profil que « NDL dépassé », au Nitrox 32
    title: "Nitrox 32 – 16' à 30 m",
    profile: seg(dive(16, 30)),
    setup: { settings: { fO2: 0.32 } },
  },
  {
    // ppO₂ max 1,4 : MOD du Nitrox 32 à 33 m, dépassée de 7 m
    title: "Nitrox 32 trop profond – 15' à 40 m",
    profile: seg(dive(15, 40)),
    setup: { settings: { fO2: 0.32, maxPpO2: 1.4 } },
  },
  {
    // À comparer avec la même plongée en prudence P2
    title: "Prudence P0 – 20' à 25 m",
    profile: seg(dive(20, 25)),
    setup: { recPreset: 'P0' },
  },
  {
    // À comparer avec la même plongée en prudence P0
    title: "Prudence P2 – 20' à 25 m",
    profile: seg(dive(20, 25)),
    setup: { recPreset: 'P2' },
  },
  {
    // Mode Tech, GF 30/80, Nitrox 50 (MOD 22 m) et O₂ (MOD 6 m) comme gaz de décompression
    title: "Tech multigaz – 20' à 50 m",
    profile: seg(dive(20, 50)),
    setup: {
      mode: 'tech',
      settings: {
        gfLow: 0.3,
        gfHigh: 0.8,
        decoGases: [
          { fO2: 0.5, active: true },
          { fO2: 0.8, active: false },
          { fO2: 1, active: true },
        ],
      },
    },
  },
  {
    // Mêmes temps aux paliers de profondeur que le profil inversé (6'15 à 35 m, 10' à 15 m), dans l'ordre recommandé
    title: 'Profil normal – 35 m puis 15 m',
    profile: seg([
      [35, 1.75],
      [35, 6.25],
      [15, 2],
      [15, 10],
    ]),
  },
  {
    // Mêmes profondeurs et durées que le profil normal, dans l'ordre inverse
    title: 'Profil inversé – 15 m puis 35 m',
    profile: seg([
      [15, 0.75],
      [15, 10],
      [35, 1],
      [35, 6.25],
    ]),
  },
  {
    // 40 → 35 m à 10 m/min, puis 35 → 15 m à 27 m/min ; l'ordinateur gère ensuite la remontée
    title: "Alarme de vitesse – 15' à 40 m",
    profile: seg([...dive(15, 40), [35, 0.5], [15, Math.round((20 / FAST) * 100) / 100]]),
  },
  {
    // 60 → 10 m à 10 m/min, 10 → 2 m à 27 m/min, redescente à 9 m en 1 min ; l'ordinateur termine
    title: "Alarme de palier – 10' à 60 m",
    profile: seg([...dive(10, 60), [10, 5], [2, 0.3], [9, 1]]),
  },
  {
    // 60 → 10 m à 10 m/min, 10 → 2 m à 27 m/min, puis sortie de l'eau sans réimmersion
    title: "Paliers non exécutés – 10' à 60 m",
    profile: seg([...dive(10, 60), [10, 5], [2, 0.3], [0, 0.2]]),
  },
  {
    // Deux remontées rapides depuis 40 m, chacune suivie d'une redescente, puis 5 min à 20 m ;
    // l'ordinateur gère ensuite la remontée
    title: 'IPD – 2 remontées depuis 40 m',
    profile: seg([
      [40, 2],
      [40, 1],
      [27, 0.59],
      [6, 1.4],
      [40, 1.7],
      [40, 1],
      [31, 0.47],
      [23, 1],
      [9, 1.17],
      [6, 0.38],
      [20, 0.7],
      [20, 5],
    ]),
  },
]
