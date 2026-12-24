import type { DecoGas, Settings } from '../model/buhlmann'
import type { ProfileSegment } from '../model/dive'

/** Gaz d'une plongée de la série : gaz 1 et gaz supplémentaires (utilisés en mode Tech seulement) */
export interface DiveGas {
  fO2: number
  decoGases: DecoGas[]
}

export const gasOf = (s: Settings): DiveGas => ({ fO2: s.fO2, decoGases: s.decoGases })

/** Gaz utilisés : tous pour une plongée précédente ; pour la plongée en cours, le gaz 1 seul en mode Loisir */
export function diveGases(gas: DiveGas, tech: boolean): number[] {
  const extra = tech ? gas.decoGases.filter((g) => g.active && g.fO2 > 0).map((g) => g.fO2) : []
  return [gas.fO2, ...extra]
}

/** Plongée de la série */
export interface SeriesEntry {
  id: number
  /** Nom du profil d'origine (copie : modifier la plongée ne touche pas au profil mémorisé) */
  title: string
  profile: ProfileSegment[]
  /** Gaz de la plongée, mémorisé avec son profil */
  gas: DiveGas
}

/** Profil proposé à l'ajout d'une plongée précédente (profil mémorisé ou démonstration) */
export interface DiveSource {
  title: string
  profile: ProfileSegment[]
  gas: DiveGas
  demo: boolean
}

/**
 * Série de plongées. La dernière est toujours la plongée en cours, celle du pavé « Profil de plongée »
 * (identifiant CURRENT_DIVE) : son profil et son gaz viennent de l'application, pas de cet état.
 */
export interface SeriesState {
  dives: SeriesEntry[]
  /** intervals[k] : intervalle de surface (min) entre la plongée k et la plongée k + 1 */
  intervals: number[]
  /** Plongée sélectionnée (indice) : celle que montrent l'ordinateur et les graphiques */
  active: number
  /** Vue de la série complète affichée */
  seriesView: boolean
}

export const CURRENT_DIVE = 1

export const initialSeries = (): SeriesState => ({
  dives: [{ id: CURRENT_DIVE, title: '', profile: [], gas: { fO2: 0.21, decoGases: [] } }],
  intervals: [],
  active: 0,
  seriesView: false,
})

/** Intervalle de surface lisible : « 45 min », « 1 h 30 », « 2 h » */
export function fmtInterval(min: number): string {
  const h = Math.floor(min / 60)
  const m = min % 60
  if (h === 0) return `${m} min`
  return m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h`
}
