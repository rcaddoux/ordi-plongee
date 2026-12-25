import { type DecoGas, type Settings, ambientPressure, updateTissues, withGas } from './buhlmann'
import { type Dive, type DiveStart, type ProfileSegment, SOS_LOCK_HOURS, buildDive, oxygenAt, stateAt } from './dive'
import { effectiveSettings } from './modes'
import { updateOxygen } from './oxygen'
import type { ComputerSetup } from './setup'

/**
 * Plongées successives : chaque plongée part de l'état laissé par la précédente (tissus, oxygène,
 * interdiction de vol), après un intervalle de surface passé à respirer de l'air.
 *
 * En dessous de CONSECUTIVE_LIMIT, deux plongées sont consécutives, comme dans les tables MN90 :
 * elles comptent comme une seule plongée, simulée d'un seul tenant (remontée de la première,
 * surface, puis seconde immersion).
 */
export const CONSECUTIVE_LIMIT = 15 // min

const F_O2_AIR = 0.21

/**
 * Réglages d'une plongée précédente de la série : ceux de l'ordinateur (mode, prudence ou GF, ppO₂ max…),
 * avec le gaz mémorisé avec son profil. Tous ses gaz sont conservés, gaz supplémentaires compris, même
 * si la série est en mode Loisir (qui n'en utilise pas pour la plongée en cours) : la plongée a été faite
 * avec ces gaz.
 */
export function previousDiveSettings(setup: ComputerSetup, gas: { fO2: number; decoGases: DecoGas[] }): Settings {
  return { ...effectiveSettings({ ...setup.settings, fO2: gas.fO2 }, setup.mode, setup.recPreset), decoGases: gas.decoGases }
}

export interface SeriesDiveInput {
  profile: ProfileSegment[]
  /** Réglages de la plongée (ceux de l'ordinateur, avec le gaz de la plongée) */
  settings: Settings
}

/** Plongée simulée de la série : une plongée, ou plusieurs plongées consécutives réunies. */
export interface SeriesUnit {
  dive: Dive
  /** Réglages du calcul ; pour des plongées consécutives (même bloc), ceux de la dernière */
  settings: Settings
  /** Indices des plongées de la série réunies dans cette plongée */
  members: number[]
}

/**
 * Groupes de plongées consécutives : `intervals[k]` est l'intervalle de surface (min) entre la plongée k
 * et la plongée k + 1.
 */
export function consecutiveGroups(count: number, intervals: number[]): number[][] {
  const groups: number[][] = []
  for (let i = 0; i < count; i++) {
    if (i > 0 && intervals[i - 1] < CONSECUTIVE_LIMIT) groups[groups.length - 1].push(i)
    else groups.push([i])
  }
  return groups
}

/**
 * Chemin réellement suivi jusqu'à l'arrivée en surface (profil saisi et remontée calculée par
 * l'ordinateur), sous forme de segments de profil : la plongée suivante d'un groupe consécutif s'y enchaîne.
 */
export function pathToSurface(dive: Dive): ProfileSegment[] {
  return dive.segments
    .filter((sg) => sg.kind !== 'surface' && sg.t1 <= dive.surfaceTime + 1e-9)
    .map((sg) => ({ depth: sg.d1, duration: sg.t1 - sg.t0 }))
}

/**
 * État au départ de la plongée suivante : celui de l'arrivée en surface, puis `interval` minutes
 * à respirer de l'air en surface (désaturation des tissus, élimination du SNC, interdiction de vol
 * qui s'écoule). `locks` (mode Loisir) : après une infraction, l'ordinateur reste verrouillé.
 */
export function stateAfter(dive: Dive, s: Settings, interval: number, locks = false): DiveStart {
  const surf = stateAt(dive, dive.surfaceTime, s)
  const air = withGas(s, F_O2_AIR)
  const tissues = updateTissues(surf.tissues, 0, 0, interval, air)
  const oxygen = updateOxygen(oxygenAt(dive, dive.surfaceTime), ambientPressure(0, s) * F_O2_AIR, interval, true)
  // Interdiction de vol à l'arrivée en surface : celle de cette plongée (comptée depuis la fin de la
  // plongée), ou ce qui reste de celle des plongées précédentes
  const end = dive.endTime ?? dive.surfaceTime
  const own = dive.noFlyHours * 60 + (end - dive.surfaceTime)
  const inherited = (dive.start?.noFly ?? 0) - dive.surfaceTime
  // Verrouillage compté depuis la sortie de l'eau ; une plongée faite verrouillé le fait repartir
  const lock = locks && dive.sosTime !== null ? Math.max(0, SOS_LOCK_HOURS * 60 - interval) : 0
  return { tissues, oxygen, noFly: Math.max(0, Math.max(own, inherited) - interval), interval, lock }
}

/**
 * Calcule toute la série. `intervals[k]` : intervalle de surface (min) entre la plongée k et la k + 1.
 * Une plongée au profil vide (plongée en cours pas encore tracée) donne une plongée sans immersion :
 * l'ordinateur reste en surface, avec l'état hérité des plongées précédentes.
 */
export function buildSeries(dives: SeriesDiveInput[], intervals: number[], keepUnfinishedStop: boolean): SeriesUnit[] {
  const units: SeriesUnit[] = []
  let start: DiveStart | undefined
  for (const members of consecutiveGroups(dives.length, intervals)) {
    const settings = dives[members[members.length - 1]].settings
    const opts = { keepUnfinishedStop, start }
    // Plongées consécutives : chemin de la précédente jusqu'en surface, intervalle à 0 m, plongée suivante
    let profile = dives[members[0]].profile
    for (let k = 1; k < members.length; k++) {
      const before = buildDive(profile, settings, 'computer', opts)
      profile = [...pathToSurface(before), { depth: 0, duration: intervals[members[k] - 1] }, ...dives[members[k]].profile]
    }
    const dive = buildDive(profile, settings, 'computer', opts)
    units.push({ dive, settings, members })
    const next = members[members.length - 1] + 1
    if (next < dives.length) start = stateAfter(dive, settings, intervals[next - 1], keepUnfinishedStop)
  }
  return units
}
