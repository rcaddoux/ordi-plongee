import {
  type AscentPlan,
  type PlanSegmentKind,
  type Settings,
  type Tissues,
  SAFETY_STOP_MIN_DEPTH,
  ambientPressure,
  ceilingFixedGF,
  ceilingGF,
  currentGF,
  initialTissues,
  needsDeco,
  noDecoLimit,
  planAscent,
  roundToStop,
  surfaceGF,
  desaturationTime,
  gasPieces,
  inSafetyZone,
  updateTissues,
  withGas,
} from './buhlmann'

import { type OxygenLoad, updateOxygen } from './oxygen'

/** Fraction d'O₂ de l'air, respiré en surface après la plongée */
const F_O2_AIR = 0.21

/**
 * Segment du profil saisi par l'utilisateur : on part de la profondeur atteinte à la fin
 * du segment précédent (surface au départ) pour arriver à `depth` en `duration` minutes.
 * Descente, palier ou remontée selon la variation de profondeur ; la vitesse en découle.
 */
export interface ProfileSegment {
  /** Profondeur atteinte à la fin du segment (m) */
  depth: number
  /** Durée du segment (min) */
  duration: number
}

/** Vitesse verticale d'un segment (m/min, positive = descente). */
export function segmentSpeed(from: number, seg: ProfileSegment): number {
  return seg.duration > 0 ? (seg.depth - from) / seg.duration : 0
}

export type FinalAscent = 'computer' | 'direct'

export type SegmentKind = 'descent' | 'ascent' | 'bottom' | 'stop' | 'safety' | 'surface'

export interface Segment {
  kind: SegmentKind
  t0: number
  t1: number
  d0: number
  d1: number
  /** Tissus au début du segment */
  tissues0: Tissues
  /** Le segment fait partie de la remontée calculée par l'ordinateur */
  planned: boolean
  /** Gaz respiré (fraction d'O₂) */
  fO2: number
}

export interface Sample {
  t: number
  depth: number
  ceiling: number
  /** Pression d'azote des 16 compartiments (bar) */
  tissues: Tissues
  /**
   * Palier obligatoire engagé (m), 0 si aucun : une fois atteint, il doit être fait
   * jusqu'au bout avant de passer au suivant ; sa profondeur sert alors de plafond.
   */
  stopDepth: number
  /** Temps restant au palier engagé (min) */
  stopRemaining: number
  /** Ancre GF (profondeur du premier palier atteint), conservée pendant la remontée */
  anchor: number
  /** Gaz respiré (fraction d'O₂) */
  fO2: number
  /** SNC cumulé (fraction : 1 = 100 %) */
  cns: number
  /** OTU cumulées */
  otu: number
  /** Palier de sécurité restant à faire (min), 0 s'il est fait ou n'est pas demandé */
  safetyRemaining: number
}

export interface Dive {
  segments: Segment[]
  samples: Sample[]
  /** Fin du profil saisi (début de la remontée gérée par l'ordinateur, le cas échéant) */
  bottomEnd: number
  /** Arrivée en surface */
  surfaceTime: number
  /**
   * Fin réelle de la plongée : premier instant en surface sans plafond dépassé.
   * null si le plongeur sort avec des paliers dus non résorbés (la plongée n'est pas terminée).
   */
  endTime: number | null
  totalTime: number
  maxDepth: number
  /** Protocole calculé en fin de fond (si remontée « ordinateur ») */
  finalPlan: AscentPlan | null
  /** Instant où l'ordinateur passe en mode SOS (null si jamais) */
  sosTime: number | null
  /** Cause du verrouillage SOS */
  sosReason: SosReason | null
  /** Durée d'interdiction de vol après la plongée (h) */
  noFlyHours: number
  /** État de départ d'une plongée successive (null : première plongée, tissus saturés à l'air en surface) */
  start: DiveStart | null
}

/**
 * État au début d'une plongée successive, hérité des plongées précédentes et de l'intervalle de surface.
 */
export interface DiveStart {
  tissues: Tissues
  oxygen: OxygenLoad
  /** Interdiction de vol restante au départ (min) */
  noFly: number
  /** Temps passé en surface depuis la plongée précédente (min) */
  interval: number
  /** Verrouillage SOS restant au départ (min), 0 si l'ordinateur n'est pas verrouillé */
  lock: number
}

/** `locked` : ordinateur encore verrouillé par une infraction d'une plongée précédente */
export type SosReason = 'ceiling' | 'fast-ascent' | 'locked'

/** Délai passé en surface avant que l'ordinateur bascule en mode surface (min). */
export const SURFACE_MODE_DELAY = 2
/** Remontée rapide : vitesse (m/min) au-delà de laquelle… */
export const FAST_ASCENT_SPEED = 20
/** … sur au moins cette distance (m)… */
export const FAST_ASCENT_DISTANCE = 15
/** … comptée entre cette profondeur (m) et la surface, l'ordinateur se verrouille. */
export const FAST_ASCENT_ZONE = 20
/**
 * Interdiction de vol (h), d'après les recommandations DAN : plongée isolée sans palier, plongées
 * répétées sans palier, plongée avec paliers obligatoires (DAN : nettement plus de 18 h).
 */
export const NO_FLY_NO_DECO = 12
export const NO_FLY_REPETITIVE = 18
export const NO_FLY_DECO = 24
/** Une plongée est répétée si la précédente s'est terminée depuis moins longtemps (min). */
export const REPETITIVE_WINDOW = 24 * 60
/** Durée du verrouillage SOS après la sortie de l'eau (h) ; replonger verrouillé la fait repartir. */
export const SOS_LOCK_HOURS = 48

/** Durée cumulée de dépassement du plafond déclenchant le mode SOS (min). */
export const SOS_DELAY = 3
/** Tolérance avant de considérer le plafond comme dépassé (m). */
const CEILING_TOLERANCE = 0.2

export function isAboveCeiling(depth: number, ceiling: number): boolean {
  return ceiling > 0 && depth < ceiling - CEILING_TOLERANCE
}

/** Plafond à respecter : plafond des tissus, ou palier engagé tant qu'il n'est pas terminé. */
export function effectiveCeiling(sm: Pick<Sample, 'ceiling' | 'stopDepth'>): number {
  return Math.max(sm.ceiling, sm.stopDepth)
}

/** Le plongeur est au palier (ou plus profond) : le temps de palier s'écoule. */
function atStopDepth(depth: number, stopDepth: number): boolean {
  return depth >= stopDepth - CEILING_TOLERANCE
}

/** Un palier est engagé dès que le plongeur arrive à moins de cette distance (m) au-dessous. */
const STOP_ARRIVAL = 0.5

export const SAMPLE_STEP = 0.1 // min (6 s)
export const SURFACE_OBSERVATION = 15 // min observées en surface après la plongée

function planKindToSegment(k: PlanSegmentKind): SegmentKind {
  return k === 'stop' ? 'stop' : k === 'safety' ? 'safety' : k === 'descent' ? 'descent' : 'ascent'
}

export interface DiveOptions {
  /**
   * Palier quitté trop tôt : true (mode Loisir) → il reste exigé jusqu'à ce qu'il soit terminé,
   * même si les tissus permettraient de passer au suivant ; false (mode Tech) → il est abandonné
   * dès que les tissus ne l'imposent plus.
   */
  keepUnfinishedStop?: boolean
  /** Plongée successive : état de départ (tissus, oxygène…) au lieu de tissus saturés à l'air en surface */
  start?: DiveStart
}

export function buildDive(profile: ProfileSegment[], s: Settings, finalAscent: FinalAscent, opts: DiveOptions = {}): Dive {
  const segments: Segment[] = []
  let t = 0
  let d = 0
  let tissues = opts.start ? opts.start.tissues.slice() : initialTissues(s)
  // Gaz respiré : le gaz 1 au départ, puis changements automatiques (voir gasPieces)
  let gas = s.fO2

  const push = (kind: SegmentKind, d1: number, duration: number, planned = false) => {
    if (duration <= 1e-9) return
    // En surface, après la plongée, le plongeur respire de l'air
    const g =
      kind === 'surface'
        ? { pieces: [{ d0: d, d1, duration, fO2: F_O2_AIR }], fO2: gas }
        : gasPieces(d, d1, duration, gas, s)
    for (const pc of g.pieces) {
      segments.push({ kind, t0: t, t1: t + pc.duration, d0: pc.d0, d1: pc.d1, tissues0: tissues, planned, fO2: pc.fO2 })
      tissues = updateTissues(tissues, pc.d0, pc.d1, pc.duration, withGas(s, pc.fO2))
      t += pc.duration
    }
    gas = g.fO2
    d = d1
  }
  for (const sg of profile) {
    const depth = Math.max(0, sg.depth)
    const kind: SegmentKind = depth > d ? 'descent' : depth < d ? 'ascent' : 'bottom'
    push(kind, depth, Math.max(0, sg.duration))
  }
  const bottomEnd = t

  // La remontée calculée dépend du suivi du profil saisi (palier de sécurité déjà fait en partie) :
  // le profil saisi est donc échantillonné avant, le reste de la plongée après.
  const dive: Dive = {
    segments,
    samples: [],
    bottomEnd,
    surfaceTime: d > 0 ? Infinity : bottomEnd,
    totalTime: bottomEnd,
    maxDepth: 0,
    finalPlan: null,
    sosTime: null,
    sosReason: null,
    noFlyHours: opts.start && opts.start.interval <= REPETITIVE_WINDOW ? NO_FLY_REPETITIVE : NO_FLY_NO_DECO,
    endTime: null,
    start: opts.start ?? null,
  }
  const sampler = diveSampler(dive, s, opts)
  sampler.run((ts) => ts < bottomEnd - 1e-9)

  let finalPlan: AscentPlan | null = null
  if (finalAscent === 'computer' && d > 0) {
    finalPlan = planAscent(tissues, d, s, 0, gas, sampler.safetyDueAt(bottomEnd))
    for (const sg of finalPlan.segments) push(planKindToSegment(sg.kind), sg.d1, sg.duration, true)
  } else if (d > 0) {
    // Profil ne finissant pas en surface : remontée directe à la vitesse maximale
    push('ascent', 0, d / s.ascentRate)
  }
  const surfaceTime = t
  push('surface', 0, SURFACE_OBSERVATION)

  dive.surfaceTime = surfaceTime
  dive.totalTime = t
  dive.maxDepth = segments.reduce((m, sg) => Math.max(m, sg.d0, sg.d1), 0)
  dive.finalPlan = finalPlan
  const n = Math.round(t / SAMPLE_STEP)
  sampler.run((_, i) => i <= n)

  // Fin de plongée : en surface et plus aucun plafond dépassé
  dive.endTime =
    dive.samples.find((sm) => sm.t >= surfaceTime - 1e-9 && !isAboveCeiling(sm.depth, sm.ceiling))?.t ?? null

  // Plongée avec paliers obligatoires (plafond apparu avant la fin) : interdiction de vol allongée
  const end = dive.endTime ?? Infinity
  if (dive.samples.some((sm) => sm.t <= end && sm.ceiling > 0)) dive.noFlyHours = NO_FLY_DECO

  // Ordinateur encore verrouillé par une plongée précédente : aucun calcul pendant toute la plongée
  if (opts.start && opts.start.lock > 0) {
    dive.sosTime = 0
    dive.sosReason = 'locked'
    dive.noFlyHours = NO_FLY_DECO
    return dive
  }

  // Mode SOS, première des deux causes :
  //  - temps cumulé au-dessus du plafond supérieur à SOS_DELAY ;
  //  - remontée continue à plus de FAST_ASCENT_SPEED sur au moins FAST_ASCENT_DISTANCE,
  //    distance comptée entre FAST_ASCENT_ZONE et la surface.
  let above = 0
  let fastRun = 0
  const zone = (d: number) => Math.min(d, FAST_ASCENT_ZONE)
  for (let i = 0; i < dive.samples.length; i++) {
    const sm = dive.samples[i]
    if (isAboveCeiling(sm.depth, effectiveCeiling(sm))) above += SAMPLE_STEP
    if (i > 0) {
      const prev = dive.samples[i - 1]
      const speed = (prev.depth - sm.depth) / (sm.t - prev.t)
      fastRun = speed > FAST_ASCENT_SPEED + 1e-9 ? fastRun + zone(prev.depth) - zone(sm.depth) : 0
    }
    const reason: SosReason | null =
      fastRun >= FAST_ASCENT_DISTANCE - 1e-9 ? 'fast-ascent' : above > SOS_DELAY + 1e-9 ? 'ceiling' : null
    if (reason) {
      dive.sosTime = sm.t
      dive.sosReason = reason
      dive.noFlyHours = NO_FLY_DECO
      break
    }
  }
  return dive
}

/**
 * Échantillonnage, avec le suivi des paliers lorsque le plongeur gère lui-même sa remontée
 * (profil saisi) : un palier atteint est engagé et doit être fait jusqu'au bout, puis
 * l'ordinateur annonce le suivant. La remontée calculée par l'ordinateur suit déjà son plan.
 * `run` ajoute les échantillons suivants à la plongée tant que la condition est vraie.
 */
function diveSampler(dive: Dive, s: Settings, opts: DiveOptions) {
  let i = 0
  let active: { depth: number; remaining: number } | null = null
  let anchor = 0
  // Toxicité de l'oxygène : cumulée entre deux échantillons avec la ppO₂ moyenne
  let oxygen: OxygenLoad = opts.start ? { ...opts.start.oxygen } : { cns: 0, otu: 0 }
  let prevPpO2 = 0
  // Palier de sécurité : demandé dès que la plongée dépasse SAFETY_STOP_MIN_DEPTH (et de nouveau en entier si
  // elle y revient), décompté dans sa zone une fois les paliers obligatoires faits.
  let safety = 0
  let counting = false
  const step = () => {
    const st = stateAt(dive, i * SAMPLE_STEP, s)
    const ppO2 = ambientPressure(st.depth, s) * st.fO2
    if (i > 0) oxygen = updateOxygen(oxygen, (prevPpO2 + ppO2) / 2, SAMPLE_STEP, st.depth <= 1e-9)
    prevPpO2 = ppO2
    const seg = dive.segments[st.segIndex]
    if (seg?.planned) {
      active = null
    } else {
      if (active && i > 0) {
        if (atStopDepth(st.depth, active.depth)) active.remaining -= SAMPLE_STEP
        if (st.depth > active.depth + s.stopIncrement + 1e-9) active = null // redescendu : nouveau calcul
        else if (active.remaining <= 1e-9) active = null // palier terminé
        else if (!opts.keepUnfinishedStop && !atStopDepth(st.depth, active.depth)) {
          // Mode Tech, palier quitté trop tôt (infraction en cours) : il reste exigé tant que les tissus l'imposent.
          // En mode Loisir, il reste exigé jusqu'à ce que le plongeur y redescende et le termine.
          const first = needsDeco(st.tissues, s) ? planAscent(st.tissues, st.depth, s, anchor, st.fO2, safety).stops[0] : undefined
          if (!first || first.depth < active.depth - 1e-9) active = null
        }
      }
      if (!active && st.t < dive.surfaceTime - 1e-9 && needsDeco(st.tissues, s)) {
        const first = planAscent(st.tissues, st.depth, s, anchor, st.fO2, safety).stops[0]
        if (first && st.depth <= first.depth + STOP_ARRIVAL) {
          active = { depth: first.depth, remaining: first.time }
          anchor = Math.max(anchor, first.depth)
        }
      }
    }
    if (s.safetyStop && st.depth > SAFETY_STOP_MIN_DEPTH + 1e-6) safety = s.safetyStopTime
    // Le temps compte entre deux échantillons qui remplissent tous deux les conditions
    const inZone = safety > 0 && !active && inSafetyZone(st.depth) && !needsDeco(st.tissues, s)
    if (inZone && counting) safety = safety > 1.5 * SAMPLE_STEP ? safety - SAMPLE_STEP : 0
    counting = inZone
    dive.samples.push({
      t: st.t,
      depth: st.depth,
      ceiling: st.ceiling,
      tissues: st.tissues,
      stopDepth: active?.depth ?? 0,
      stopRemaining: active ? Math.max(0, active.remaining) : 0,
      anchor,
      fO2: st.fO2,
      cns: oxygen.cns,
      otu: oxygen.otu,
      safetyRemaining: safety,
    })
  }
  return {
    run(more: (t: number, i: number) => boolean) {
      for (; more(i * SAMPLE_STEP, i); i++) step()
    },
    /** Palier de sécurité restant à l'instant t, qui suit de près le dernier échantillon */
    safetyDueAt: (t: number) => safetyDue(dive, stateAt(dive, t, s), s),
  }
}

/** Palier de sécurité restant (min) à l'instant de `st`, décompté depuis l'échantillon qui le précède. */
function safetyDue(dive: Dive, st: DiveState, s: Settings): number {
  if (!s.safetyStop) return 0
  if (st.depth > SAFETY_STOP_MIN_DEPTH + 1e-6) return s.safetyStopTime
  const sm = dive.samples[Math.min(dive.samples.length - 1, Math.floor(st.t / SAMPLE_STEP + 1e-9))]
  if (!sm) return 0
  const counting = sm.stopDepth <= 0 && inSafetyZone(sm.depth) && inSafetyZone(st.depth) && !needsDeco(st.tissues, s)
  return Math.max(0, sm.safetyRemaining - (counting ? st.t - sm.t : 0))
}

export function segmentIndexAt(dive: Dive, t: number): number {
  const segs = dive.segments
  for (let i = 0; i < segs.length; i++) if (t < segs[i].t1) return i
  return segs.length - 1
}

export interface DiveState {
  t: number
  depth: number
  tissues: Tissues
  segIndex: number
  /** Vitesse verticale (m/min, positive = remontée) */
  verticalSpeed: number
  ceiling: number
  /** Ancre GF figée pendant la remontée planifiée */
  anchor: number
  /** Gaz respiré (fraction d'O₂) */
  fO2: number
}

/** État exact (Schreiner) à l'instant t. */
export function stateAt(dive: Dive, tRaw: number, s: Settings): DiveState {
  const t = Math.min(Math.max(0, tRaw), dive.totalTime)
  if (dive.segments.length === 0) {
    const tissues = dive.start ? dive.start.tissues : initialTissues(s)
    return { t, depth: 0, tissues, segIndex: -1, verticalSpeed: 0, ceiling: ceilingGF(tissues, s), anchor: 0, fO2: s.fO2 }
  }
  const segIndex = segmentIndexAt(dive, t)
  const sg = dive.segments[segIndex]
  const dt = Math.min(t - sg.t0, sg.t1 - sg.t0)
  const frac = sg.t1 > sg.t0 ? dt / (sg.t1 - sg.t0) : 0
  const depth = sg.d0 + (sg.d1 - sg.d0) * frac
  const tissues = updateTissues(sg.tissues0, sg.d0, depth, dt, withGas(s, sg.fO2))
  const verticalSpeed = sg.t1 > sg.t0 ? (sg.d0 - sg.d1) / (sg.t1 - sg.t0) : 0
  const anchor = sg.planned && dive.finalPlan ? dive.finalPlan.anchor : 0
  const ceiling = ceilingGF(tissues, s, anchor)
  return { t, depth, tissues, segIndex, verticalSpeed, ceiling, anchor, fO2: sg.fO2 }
}

// ---------------------------------------------------------------------------
// Ce qu'affiche l'ordinateur à l'instant t
// ---------------------------------------------------------------------------

export interface RemainingStop {
  depth: number
  time: number
  /** Temps de plongée à l'arrivée au palier (min) */
  runtime: number
  /** Palier en cours */
  current: boolean
}

export interface ComputerReadout {
  state: DiveState
  /** pre : avant immersion (mode surface) · dive · surface : mode surface après la plongée */
  phase: 'pre' | 'dive' | 'surface'
  /** Temps passé en surface depuis la fin de la plongée (min), null avant */
  surfaceSince: number | null
  /** Interdiction de vol restante (min), 0 si aucune ; celle des plongées précédentes compte aussi */
  noFlyRemaining: number
  /** Plongée successive : temps passé en surface depuis la plongée précédente (min), null sinon */
  priorInterval: number | null
  /** Temps de désaturation restant (min) si le plongeur reste en surface, 0 si désaturé */
  desat: number
  maxDepth: number
  ndl: number
  deco: boolean
  /** Prochain palier à respecter (obligatoire ou de sécurité) */
  nextStop: { depth: number; time: number; kind: 'deco' | 'safety'; atStop: boolean } | null
  tts: number
  stops: RemainingStop[]
  /** Palier de sécurité restant (aussi intercalé dans une remontée avec paliers) */
  safetyStop: { depth: number; time: number; runtime: number; current: boolean } | null
  ppO2: number
  /** SNC cumulé (fraction : 1 = 100 %) */
  cns: number
  /** OTU cumulées */
  otu: number
  /** GF de surface maximal (%) et compartiment directeur */
  surfGF: number
  leading: number
  gf99: number
  ceilingViolation: boolean
  /** Profondeur du palier quitté avant la fin (le plongeur doit y redescendre), null sinon */
  unfinishedStop: number | null
  /** Temps cumulé passé au-dessus du plafond jusqu'à t (min) */
  violationTime: number
  /**
   * Infraction détectée (plafond dépassé plus de SOS_DELAY ou remontée rapide).
   * En mode Loisir, l'ordinateur se verrouille (SOS) ; en mode Tech, il continue
   * à calculer la désaturation et affiche un avertissement en mode surface.
   */
  sos: boolean
  /** Cause de l'infraction (null tant qu'il n'y en a pas) */
  sosReason: SosReason | null
}

export function readout(dive: Dive, t: number, s: Settings): ComputerReadout {
  const state = stateAt(dive, t, s)
  const seg = dive.segments[state.segIndex]
  // Sans immersion (profil vide ou resté en surface), l'ordinateur reste en mode surface d'avant plongée
  const phase: ComputerReadout['phase'] =
    state.t <= 0 || dive.maxDepth <= 0
      ? 'pre'
      : dive.endTime !== null && state.t >= dive.endTime + SURFACE_MODE_DELAY - 1e-9
        ? 'surface'
        : 'dive'
  const surfaceSince = dive.endTime !== null && state.t >= dive.endTime - 1e-9 ? state.t - dive.endTime : null
  const maxDepth = dive.samples.reduce((m, sm) => (sm.t <= state.t ? Math.max(m, sm.depth) : m), state.depth)
  const pAmb = ambientPressure(state.depth, s)

  let surfGF = -Infinity
  let gf99 = -Infinity
  let leading = 0
  state.tissues.forEach((p, i) => {
    const g = surfaceGF(i, p, s)
    if (g > surfGF) {
      surfGF = g
      leading = i
    }
    gf99 = Math.max(gf99, currentGF(i, p, pAmb))
  })

  const deco = needsDeco(state.tissues, s)

  // Palier engagé à l'instant t (remontée gérée par le plongeur), décompté depuis l'échantillon précédent
  const sm = dive.samples[Math.min(dive.samples.length - 1, Math.max(0, Math.floor(state.t / SAMPLE_STEP + 1e-9)))]
  let activeStop: { depth: number; time: number; atStop: boolean } | null = null
  if (sm && sm.stopDepth > 0 && phase === 'dive' && !seg?.planned) {
    const atStop = atStopDepth(state.depth, sm.stopDepth)
    const time = Math.max(0, sm.stopRemaining - (atStop ? state.t - sm.t : 0))
    if (time > 1e-6) activeStop = { depth: sm.stopDepth, time, atStop }
  }
  const ndl = deco ? 0 : noDecoLimit(state.tissues, state.depth, withGas(s, state.fO2))

  let stops: RemainingStop[] = []
  let tts = 0
  let nextStop: ComputerReadout['nextStop'] = null
  let safetyStop: ComputerReadout['safetyStop'] = null

  if (phase === 'dive' && seg?.planned && seg.kind !== 'surface') {
    // Remontée en cours selon le protocole de l'ordinateur : on suit le plan figé.
    let runtime = state.t
    for (let i = state.segIndex; i < dive.segments.length; i++) {
      const sg = dive.segments[i]
      if (sg.kind === 'surface') break
      const remaining = i === state.segIndex ? sg.t1 - state.t : sg.t1 - sg.t0
      if (sg.kind === 'stop') stops.push({ depth: sg.d0, time: remaining, runtime, current: i === state.segIndex })
      if (sg.kind === 'safety' && !safetyStop)
        safetyStop = { depth: sg.d0, time: remaining, runtime, current: i === state.segIndex }
      runtime += remaining
      tts += remaining
    }
    if (safetyStop?.current) {
      nextStop = { depth: safetyStop.depth, time: safetyStop.time, kind: 'safety', atStop: true }
    } else if (stops.length) {
      const st = stops[0]
      nextStop = { depth: st.depth, time: st.time, kind: 'deco', atStop: st.current }
    } else if (safetyStop) {
      nextStop = { depth: safetyStop.depth, time: safetyStop.time, kind: 'safety', atStop: false }
    }
  } else if (phase === 'dive' && surfaceSince === null) {
    // Calcul en temps réel : « que se passerait-il si je remontais maintenant ? »
    const plan = planAscent(state.tissues, state.depth, s, sm.anchor, state.fO2, safetyDue(dive, state, s))
    tts = plan.tts
    let runtime = state.t
    for (const sg of plan.segments) {
      if (sg.kind === 'stop') stops.push({ depth: sg.d0, time: sg.duration, runtime, current: false })
      if (sg.kind === 'safety') safetyStop = { depth: sg.d0, time: sg.duration, runtime, current: false }
      runtime += sg.duration
    }
    if (activeStop) {
      // Palier engagé : il doit être terminé avant le suivant, quel que soit le calcul des tissus.
      const replaced = stops.filter((st) => st.depth >= activeStop.depth - 1e-9)
      tts += activeStop.time - replaced.reduce((sum, st) => sum + st.time, 0)
      stops = [
        { depth: activeStop.depth, time: activeStop.time, runtime: state.t, current: activeStop.atStop },
        ...stops.filter((st) => st.depth < activeStop.depth - 1e-9),
      ]
      nextStop = { depth: activeStop.depth, time: activeStop.time, kind: 'deco', atStop: activeStop.atStop }
    } else if (stops.length) {
      nextStop = { depth: stops[0].depth, time: stops[0].time, kind: 'deco', atStop: false }
    } else if (safetyStop) {
      safetyStop.current = inSafetyZone(state.depth)
      nextStop = { depth: s.lastStopDepth, time: safetyStop.time, kind: 'safety', atStop: safetyStop.current }
    }
  }
  stops = stops.filter((st) => st.time > 1e-6)

  const ceilingViolation =
    (deco && isAboveCeiling(state.depth, state.ceiling)) || (activeStop !== null && !activeStop.atStop)
  const violationTime =
    dive.samples.filter((x) => x.t <= state.t + 1e-9 && isAboveCeiling(x.depth, effectiveCeiling(x))).length * SAMPLE_STEP
  const sos = dive.sosTime !== null && state.t >= dive.sosTime - 1e-9

  // Sans immersion (profil vide), seule compte l'interdiction héritée des plongées précédentes
  const own = surfaceSince !== null && dive.maxDepth > 0 ? Math.max(0, dive.noFlyHours * 60 - surfaceSince) : 0
  const noFlyRemaining = Math.max(own, (dive.start?.noFly ?? 0) - state.t)

  return {
    state,
    phase,
    surfaceSince,
    noFlyRemaining,
    priorInterval: dive.start ? dive.start.interval + state.t : null,
    desat: desaturationTime(state.tissues, s),
    maxDepth,
    ndl,
    deco,
    nextStop,
    tts,
    stops,
    safetyStop,
    ppO2: pAmb * state.fO2,
    ...oxygenAt(dive, state.t),
    surfGF,
    leading,
    gf99,
    ceilingViolation,
    unfinishedStop: activeStop && !activeStop.atStop ? activeStop.depth : null,
    violationTime,
    sos,
    sosReason: sos ? dive.sosReason : null,
  }
}

/** SNC et OTU à l'instant t, interpolés entre les deux échantillons qui l'encadrent. */
export function oxygenAt(dive: Dive, t: number): OxygenLoad {
  const sm = dive.samples
  if (sm.length === 0) return { cns: 0, otu: 0 }
  const k = Math.min(sm.length - 1, Math.max(0, Math.floor(t / SAMPLE_STEP + 1e-9)))
  const a = sm[k]
  const b = sm[Math.min(sm.length - 1, k + 1)]
  const f = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0
  return { cns: a.cns + (b.cns - a.cns) * f, otu: a.otu + (b.otu - a.otu) * f }
}

/** Premier palier qui serait demandé avec le GF bas (pour info pédagogique). */
export function gfLowFirstStop(tissues: Tissues, s: Settings): number {
  return roundToStop(ceilingFixedGF(tissues, s.gfLow, s), s)
}

/**
 * Début de la phase de désaturation (min) : début de la remontée finale, c'est-à-dire la fin
 * du dernier séjour au fond après lequel le plongeur ne fait plus que remonter (paliers compris)
 * jusqu'à la surface.
 */
export function desaturationStart(dive: Dive): number {
  const sm = dive.samples
  let end = sm.findIndex((x) => x.t >= dive.surfaceTime - 1e-9)
  if (end < 0) end = sm.length - 1
  let j = end
  while (j > 0 && sm[j - 1].depth >= sm[j].depth - 1e-6) j--
  // j : début de la portion sans descente ; on avance jusqu'à la fin du séjour à cette profondeur
  while (j < end && Math.abs(sm[j + 1].depth - sm[j].depth) < 1e-6) j++
  return sm[j]?.t ?? 0
}
