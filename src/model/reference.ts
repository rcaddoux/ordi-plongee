import { type AscentPlan, type Settings, gasPieces, planAscent, updateTissues, withGas } from './buhlmann'
import { type Dive, SAMPLE_STEP, type Segment, effectiveCeiling, gfLowFirstStop, isAboveCeiling } from './dive'

/** En deçà de cette profondeur (m), un séjour est un palier (sécurité ou décompression), pas un niveau. */
const STOP_ZONE_MIN = 6

/**
 * Protocole de référence : remontée que l'ordinateur propose au moment où le plongeur
 * entame sa remontée finale, s'il l'avait suivie à la lettre.
 */
export interface ReferenceAscent {
  /** Début de la remontée finale (min) */
  t0: number
  /** Profondeur de départ (m) */
  depth: number
  plan: AscentPlan
  /** Points (temps en min, profondeur en m) de la courbe de référence */
  points: [number, number][]
}

function tissuesAtEnd(sg: Segment, s: Settings) {
  return updateTissues(sg.tissues0, sg.d0, sg.d1, sg.t1 - sg.t0, withGas(s, sg.fO2))
}

/**
 * Début de la remontée finale : fin du dernier séjour ou de la dernière descente du profil saisi
 * situé plus bas que la zone des paliers (au moins 6 m, et jusqu'au palier le plus profond annoncé).
 * Les niveaux intermédiaires d'une plongée multi-niveau sont ainsi pris en compte, sans confondre
 * un palier (ou une redescente au palier) avec un niveau.
 *
 * Renvoie null si le plongeur ne gère pas lui-même une partie de la remontée : l'ordinateur
 * suit alors déjà son propre protocole, la référence se confondrait avec le profil.
 */
export function referenceAscent(dive: Dive, s: Settings): ReferenceAscent | null {
  const user = dive.segments.filter((sg) => !sg.planned && sg.kind !== 'surface')
  let start: { sg: Segment; tissues: ReturnType<typeof tissuesAtEnd> } | null = null
  // Zone des paliers : jusqu'au palier le plus profond annoncé depuis le début de la plongée
  let stopZone = Math.max(STOP_ZONE_MIN, s.lastStopDepth)
  for (const sg of user) {
    const tissues = tissuesAtEnd(sg, s)
    stopZone = Math.max(stopZone, gfLowFirstStop(sg.tissues0, s), gfLowFirstStop(tissues, s))
    if (sg.kind !== 'bottom' && sg.kind !== 'descent') continue
    if (sg.d1 > stopZone + 1e-9) start = { sg, tissues }
  }
  if (!start || start.sg.t1 >= dive.bottomEnd - 1e-9) return null

  // Gaz respiré à l'arrivée au début de la remontée (changement éventuel à cette profondeur)
  const gas = gasPieces(start.sg.d0, start.sg.d1, start.sg.t1 - start.sg.t0, start.sg.fO2, s).fO2
  const sm = dive.samples[Math.min(dive.samples.length - 1, Math.round(start.sg.t1 / SAMPLE_STEP))]
  const plan = planAscent(start.tissues, start.sg.d1, s, 0, gas, sm.safetyRemaining)
  let t = start.sg.t1
  const points: [number, number][] = [[t, start.sg.d1]]
  for (const p of plan.segments) {
    t += p.duration
    points.push([t, p.d1])
  }
  return { t0: start.sg.t1, depth: start.sg.d1, plan, points }
}

/** Profondeur de la référence à l'instant t (null hors de la référence). */
export function referenceDepthAt(ref: ReferenceAscent, t: number): number | null {
  const pts = ref.points
  if (t < pts[0][0] - 1e-9 || t > pts[pts.length - 1][0] + 1e-9) return null
  for (let i = 1; i < pts.length; i++) {
    const [t1, d1] = pts[i]
    const [t0, d0] = pts[i - 1]
    if (t <= t1 + 1e-9) return t1 > t0 ? d0 + ((d1 - d0) * (t - t0)) / (t1 - t0) : d1
  }
  return pts[pts.length - 1][1]
}

export interface DiveErrors {
  /** Segments saisis remontant plus vite que la vitesse maximale réglée */
  fastAscents: Segment[]
  /** Intervalles (min) passés au-dessus du plafond ou d'un palier engagé non terminé */
  aboveCeiling: { t0: number; t1: number }[]
}

/** Erreurs de procédure du plongeur, pour les mettre en évidence sur le profil. */
export function diveErrors(dive: Dive, s: Settings): DiveErrors {
  const fastAscents = dive.segments.filter(
    (sg) => !sg.planned && sg.kind === 'ascent' && (sg.d0 - sg.d1) / (sg.t1 - sg.t0) > s.ascentRate + 1e-6,
  )
  const aboveCeiling: { t0: number; t1: number }[] = []
  let run: { t0: number; t1: number } | null = null
  for (const sm of dive.samples) {
    if (isAboveCeiling(sm.depth, effectiveCeiling(sm))) {
      if (run) run.t1 = sm.t
      else run = { t0: sm.t, t1: sm.t }
    } else if (run) {
      aboveCeiling.push(run)
      run = null
    }
  }
  if (run) aboveCeiling.push(run)
  return { fastAscents, aboveCeiling }
}
