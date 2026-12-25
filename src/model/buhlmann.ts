import { F_N2_AIR, P_H2O, ZHL16C } from './zhl16c'

export type WaterType = 'salt' | 'fresh'

/** Gaz supplémentaire (mode Tech) */
export interface DecoGas {
  /** Fraction d'oxygène (0.5 = nitrox 50) */
  fO2: number
  active: boolean
}

export interface Settings {
  /** Facteur de gradient bas, en fraction (0.3 = 30 %) */
  gfLow: number
  /** Facteur de gradient haut, en fraction (0.85 = 85 %) */
  gfHigh: number
  /** Fraction d'oxygène du gaz 1, gaz de fond (0.21 = air) ; seul gaz du mode Loisir */
  fO2: number
  /**
   * Gaz 2 à 4 (mode Tech) : pris en compte seulement s'ils sont actifs. Changements automatiques :
   * en remontée, passage au gaz actif le plus riche dès que sa MOD est atteinte.
   */
  decoGases: DecoGas[]
  /** Pression partielle d'O2 maximale admise au gaz 1, gaz de fond (bar) : détermine sa MOD */
  maxPpO2: number
  /** Pression partielle d'O2 maximale admise aux gaz 2 à 4, gaz de décompression (bar) */
  maxPpO2Deco: number
  /** Pression atmosphérique en surface (bar) */
  surfacePressure: number
  water: WaterType
  /** Vitesse de remontée maximale (m/min) : utilisée par l'ordinateur et pour l'alarme de vitesse */
  ascentRate: number
  /** Écart entre paliers (m) */
  stopIncrement: number
  /** Profondeur du dernier palier (m) */
  lastStopDepth: number
  /** Palier de sécurité, fait à la profondeur du dernier palier (`lastStopDepth`) */
  safetyStop: boolean
  safetyStopTime: number
}

export const DEFAULT_SETTINGS: Settings = {
  gfLow: 0.85,
  gfHigh: 0.85,
  fO2: 0.21,
  decoGases: [
    { fO2: 0.5, active: false },
    { fO2: 0.8, active: false },
    { fO2: 1, active: false },
  ],
  maxPpO2: 1.4,
  maxPpO2Deco: 1.6,
  surfacePressure: 1.013,
  water: 'salt',
  ascentRate: 10,
  stopIncrement: 3,
  lastStopDepth: 3,
  safetyStop: true,
  safetyStopTime: 3,
}

/** Pression partielle d'azote dans chaque compartiment (bar). */
export type Tissues = number[]

const LN2 = Math.log(2)
const K = ZHL16C.map((c) => LN2 / c.ht)

// ---------------------------------------------------------------------------
// Physique
// ---------------------------------------------------------------------------

/** Variation de pression par mètre d'eau (bar/m). */
export function barPerMeter(s: Settings): number {
  const rho = s.water === 'salt' ? 1025 : 1000
  return (rho * 9.80665) / 1e5
}

export function ambientPressure(depth: number, s: Settings): number {
  return s.surfacePressure + depth * barPerMeter(s)
}

export function depthFromPressure(p: number, s: Settings): number {
  return (p - s.surfacePressure) / barPerMeter(s)
}

/**
 * Profondeur maximale d'utilisation (MOD) d'un mélange pour la ppO2 max réglée (m), avec la règle
 * usuelle des plongeurs et de nombreux ordinateurs : 10 m d'eau = 1 bar, 1 bar en surface.
 * Ainsi l'oxygène pur à 1,6 bar a une MOD de 6 m (le calcul exact en mer donnerait 5,9 m) ;
 * la ppO₂ réelle à la MOD peut dépasser d'environ 1 % la ppO₂ max.
 *
 * La ppO₂ max dépend de l'usage : `maxPpO2` pour le gaz 1 (fond), `maxPpO2Deco` pour les autres.
 * `s` : réglages de la plongée, dont `fO2` est le gaz 1 (et non ceux de `withGas`).
 */
export function gasMod(fO2: number, s: Settings): number {
  const maxPpO2 = fO2 === s.fO2 ? s.maxPpO2 : s.maxPpO2Deco
  // Arrondi au millionième : évite 39,999… m (affiché 39 m) pour 1,4 bar et 28 %
  return Math.max(0, Math.round((maxPpO2 / fO2 - 1) * 10 * 1e6) / 1e6)
}

/** Profondeur au-delà de la MOD du gaz respiré : alarme de ppO₂. */
export function beyondMod(depth: number, fO2: number, s: Settings): boolean {
  return depth > gasMod(fO2, s) + 1e-6
}

/** MOD du gaz 1 (gaz de fond). */
export function maxOperatingDepth(s: Settings): number {
  return gasMod(s.fO2, s)
}

/** Réglages avec un autre gaz respiré : `fO2` désigne le mélange respiré dans les calculs. */
export function withGas(s: Settings, fO2: number): Settings {
  return fO2 === s.fO2 ? s : { ...s, fO2 }
}

/** Gaz utilisables : le gaz 1, puis les gaz supplémentaires actifs. */
export function availableGases(s: Settings): number[] {
  return [s.fO2, ...(s.decoGases ?? []).filter((g) => g.active && g.fO2 > 0).map((g) => g.fO2)]
}

const GAS_EPS = 1e-6

/**
 * Gaz le plus riche respirable à `depth` (MOD ≥ depth ; > depth si `strict`), le gaz 1 à défaut.
 */
export function richestGasAt(depth: number, s: Settings, strict = false): number {
  let best: number | null = null
  for (const g of availableGases(s)) {
    const m = gasMod(g, s)
    const ok = strict ? m > depth + GAS_EPS : m >= depth - GAS_EPS
    if (ok && (best === null || g > best)) best = g
  }
  return best ?? s.fO2
}

/** Portion de trajet respirée avec un seul gaz. */
export interface GasPiece {
  d0: number
  d1: number
  duration: number
  fO2: number
}

/**
 * Découpe un trajet de d0 à d1 (durée `t`, vitesse constante) selon les changements de gaz automatiques :
 *  - en remontée, passage au gaz actif le plus riche dès que sa MOD est atteinte (aussi à l'arrivée) ;
 *  - en descente, retour à un gaz moins riche avant de dépasser la MOD du gaz respiré
 *    (le gaz 1 est conservé même au-delà de sa MOD : c'est l'alarme de ppO₂ qui le signale) ;
 *  - à profondeur constante, pas de changement.
 * Renvoie les portions et le gaz respiré à l'arrivée.
 */
export function gasPieces(d0: number, d1: number, t: number, fO2: number, s: Settings): { pieces: GasPiece[]; fO2: number } {
  if (t <= 0) return { pieces: [], fO2 }
  const gases = availableGases(s)
  if (gases.length === 1) return { pieces: [{ d0, d1, duration: t, fO2: s.fO2 }], fO2: s.fO2 }
  const up = d1 < d0 - GAS_EPS
  const down = d1 > d0 + GAS_EPS
  const rate = Math.abs(d1 - d0) / t
  const pieces: GasPiece[] = []
  let d = d0
  let gas = fO2
  let used = 0
  const switchUp = (depth: number) => {
    const g = richestGasAt(depth, s)
    if (g > gas) gas = g
  }
  if (up) switchUp(d)
  if (down && gas !== s.fO2 && gasMod(gas, s) < d - GAS_EPS) gas = richestGasAt(d, s, true)
  for (let guard = 0; guard < 10; guard++) {
    let boundary: number | null = null
    if (up) {
      // MOD du prochain gaz plus riche franchie avant l'arrivée
      for (const g of gases) {
        const m = gasMod(g, s)
        if (g > gas && m < d - GAS_EPS && m > d1 + GAS_EPS) boundary = Math.max(boundary ?? -Infinity, m)
      }
    } else if (down && gas !== s.fO2) {
      const m = gasMod(gas, s)
      if (m >= d - GAS_EPS && m < d1 - GAS_EPS) boundary = m
    }
    if (boundary === null) break
    const duration = Math.abs(boundary - d) / rate
    if (duration > 1e-9) pieces.push({ d0: d, d1: boundary, duration, fO2: gas })
    used += duration
    d = boundary
    if (up) switchUp(d)
    else gas = richestGasAt(d, s, true)
  }
  if (t - used > 1e-9) pieces.push({ d0: d, d1, duration: t - used, fO2: gas })
  if (up) switchUp(d1)
  return { pieces, fO2: gas }
}

/** Libellé court d'un mélange : AIR, NX32, O2. */
export function gasLabel(fO2: number): string {
  const p = Math.round(fO2 * 100)
  return p === 21 ? 'AIR' : p >= 100 ? 'O2' : `NX${p}`
}

export function fN2(s: Settings): number {
  return 1 - s.fO2
}

/** Pression partielle d'azote inspirée (alvéolaire) à une profondeur donnée. */
export function inspiredN2(depth: number, s: Settings): number {
  return Math.max(0, ambientPressure(depth, s) - P_H2O) * fN2(s)
}

/** Tissus saturés à l'air en surface (avant la plongée). */
export function initialTissues(s: Settings): Tissues {
  const p = (s.surfacePressure - P_H2O) * F_N2_AIR
  return ZHL16C.map(() => p)
}

// ---------------------------------------------------------------------------
// Équation de Schreiner
// ---------------------------------------------------------------------------

/**
 * Équation de Schreiner : pression tissulaire après un temps t (min) pendant
 * lequel la pression inspirée varie linéairement.
 *
 *   P(t) = Pi0 + R·(t − 1/k) − (Pi0 − P0 − R/k)·e^(−k·t)
 *
 * P0 : pression tissulaire initiale, Pi0 : pression inspirée initiale,
 * R : vitesse de variation de la pression inspirée (bar/min), k = ln2 / période.
 * Avec R = 0, on retrouve l'équation de Haldane.
 */
export function schreiner(p0: number, pi0: number, r: number, k: number, t: number): number {
  return pi0 + r * (t - 1 / k) - (pi0 - p0 - r / k) * Math.exp(-k * t)
}

/** Fait évoluer les tissus pendant `t` minutes, la profondeur passant de d0 à d1. */
export function updateTissues(tissues: Tissues, d0: number, d1: number, t: number, s: Settings): Tissues {
  if (t <= 0) return tissues.slice()
  const pi0 = inspiredN2(d0, s)
  const r = ((d1 - d0) / t) * barPerMeter(s) * fN2(s)
  return tissues.map((p, i) => schreiner(p, pi0, r, K[i], t))
}

// ---------------------------------------------------------------------------
// M-values et facteurs de gradient
// ---------------------------------------------------------------------------

/** M-value brute de Bühlmann pour une pression ambiante donnée. */
export function mValue(i: number, pAmb: number): number {
  const c = ZHL16C[i]
  return pAmb / c.b + c.a
}

/** Pression tissulaire maximale tolérée, réduite par un facteur de gradient. */
export function mValueGF(i: number, pAmb: number, gf: number): number {
  return pAmb + gf * (mValue(i, pAmb) - pAmb)
}

/** Pression ambiante minimale tolérée par un compartiment avec un GF donné. */
export function toleratedAmbient(i: number, p: number, gf: number): number {
  const { a, b } = ZHL16C[i]
  return (p - a * gf) / (gf / b + 1 - gf)
}

/** Plafond (m) pour un GF fixe. Peut être négatif (aucun plafond). */
export function ceilingFixedGF(tissues: Tissues, gf: number, s: Settings): number {
  let pMin = -Infinity
  tissues.forEach((p, i) => {
    pMin = Math.max(pMin, toleratedAmbient(i, p, gf))
  })
  return depthFromPressure(pMin, s)
}

/**
 * GF applicable à une profondeur : interpolation linéaire entre GF bas
 * (au premier palier, « ancre ») et GF haut (en surface).
 */
export function gfAtDepth(depth: number, anchor: number, s: Settings): number {
  if (anchor <= 0) return s.gfHigh
  if (depth >= anchor) return s.gfLow
  return s.gfHigh + ((s.gfLow - s.gfHigh) * Math.max(0, depth)) / anchor
}

function okAt(tissues: Tissues, depth: number, gf: number, s: Settings): boolean {
  const pAmb = ambientPressure(depth, s) + 1e-9
  return tissues.every((p, i) => toleratedAmbient(i, p, gf) <= pAmb)
}

/** Arrondit un plafond à la profondeur de palier supérieure. */
export function roundToStop(ceiling: number, s: Settings): number {
  if (ceiling <= 0) return 0
  return Math.max(s.lastStopDepth, Math.ceil(ceiling / s.stopIncrement - 1e-9) * s.stopIncrement)
}

/** Une désaturation avec paliers est-elle nécessaire (remontée directe interdite au GF haut) ? */
export function needsDeco(tissues: Tissues, s: Settings): boolean {
  return ceilingFixedGF(tissues, s.gfHigh, s) > 0
}

/**
 * Plafond (m) avec GF variable entre GF bas (à l'ancre) et GF haut (surface).
 * Si `anchor` n'est pas fourni, l'ancre est le premier palier déduit du GF bas.
 */
export function ceilingGF(tissues: Tissues, s: Settings, anchor?: number): number {
  if (!needsDeco(tissues, s)) return 0
  const hi = Math.max(0, ceilingFixedGF(tissues, s.gfLow, s))
  const lo = Math.max(0, ceilingFixedGF(tissues, s.gfHigh, s))
  // Ancre continue (plafond GF bas non arrondi) pour éviter les sauts du plafond affiché
  const anc = Math.max(anchor ?? 0, hi)
  for (let d = lo; d < hi; d += 0.05) {
    if (okAt(tissues, d, gfAtDepth(d, anc, s), s)) return d
  }
  return hi
}

/**
 * Temps sans palier (NDL) à profondeur constante : durée avant que la
 * remontée directe en surface dépasse la M-value réduite par le GF haut.
 * Solution analytique de l'équation de Haldane pour chaque compartiment.
 */
export function noDecoLimit(tissues: Tissues, depth: number, s: Settings): number {
  const pi = inspiredN2(depth, s)
  let ndl = Infinity
  tissues.forEach((p, i) => {
    const limit = mValueGF(i, s.surfacePressure, s.gfHigh)
    if (p >= limit) {
      ndl = 0
      return
    }
    if (pi <= limit) return // ce compartiment n'atteindra jamais la limite
    const t = -Math.log((limit - pi) / (p - pi)) / K[i]
    ndl = Math.min(ndl, t)
  })
  return ndl
}

/** GF de surface d'un compartiment (%) : sursaturation en surface rapportée à la M-value. */
export function surfaceGF(i: number, p: number, s: Settings): number {
  const ps = s.surfacePressure
  return ((p - ps) / (mValue(i, ps) - ps)) * 100
}

/**
 * Écart (bar) à l'équilibre avec l'air en surface en deçà duquel un compartiment est considéré
 * comme désaturé : la tension résiduelle ne pèse plus sur la plongée suivante.
 */
export const DESAT_TOLERANCE = 0.02

/**
 * Temps de désaturation (min) : durée, en surface à l'air, pour que chaque compartiment revienne
 * à moins de DESAT_TOLERANCE de l'équilibre. Calcul exact par l'équation de Haldane (pression
 * inspirée constante) ; 0 si tous les compartiments sont déjà désaturés.
 */
export function desaturationTime(tissues: Tissues, s: Settings): number {
  const pi = (s.surfacePressure - P_H2O) * F_N2_AIR
  return tissues.reduce((t, p, i) => {
    const excess = p - pi
    return excess > DESAT_TOLERANCE ? Math.max(t, Math.log(excess / DESAT_TOLERANCE) / K[i]) : t
  }, 0)
}

/** GF actuel d'un compartiment (%) à la pression ambiante courante (« GF99 »). */
export function currentGF(i: number, p: number, pAmb: number): number {
  return ((p - pAmb) / (mValue(i, pAmb) - pAmb)) * 100
}

// ---------------------------------------------------------------------------
// Protocole de remontée / désaturation
// ---------------------------------------------------------------------------

/** Le palier de sécurité n'est demandé que si la plongée a dépassé cette profondeur (m). */
export const SAFETY_STOP_MIN_DEPTH = 10
/** Zone (m) où le palier de sécurité est décompté ; en dehors, le décompte est suspendu. */
export const SAFETY_STOP_ZONE = { min: 2.4, max: 6 }

export function inSafetyZone(depth: number): boolean {
  return depth >= SAFETY_STOP_ZONE.min - 1e-6 && depth <= SAFETY_STOP_ZONE.max + 1e-6
}

/** Durée du palier de sécurité à faire (min) en partant de `depth`, sans autre information sur la plongée. */
function safetyDueAt(depth: number, s: Settings): number {
  return s.safetyStop && depth > SAFETY_STOP_MIN_DEPTH + 1e-6 ? s.safetyStopTime : 0
}

/** Vitesse (m/min) pour redescendre au palier quand le plafond a été dépassé. */
const RETURN_TO_STOP_RATE = 10

export type PlanSegmentKind = 'ascent' | 'descent' | 'stop' | 'safety'

export interface PlanSegment {
  kind: PlanSegmentKind
  d0: number
  d1: number
  duration: number
  /** Gaz respiré (au départ du segment) */
  fO2: number
}

export interface PlanStop {
  depth: number
  /** Durée du palier (min) */
  time: number
  /** GF appliqué pour quitter ce palier */
  gf: number
  /** Gaz respiré pendant le palier */
  fO2: number
}

export interface AscentPlan {
  needsDeco: boolean
  stops: PlanStop[]
  segments: PlanSegment[]
  /** Durée totale de remontée (DTR / TTS), min */
  tts: number
  /** Profondeur du premier palier obligatoire (0 si aucun) */
  firstStop: number
  /** Ancre utilisée pour l'interpolation des GF */
  anchor: number
}

/**
 * Calcule le protocole de remontée à partir de l'état tissulaire actuel.
 * Paliers par minutes entières, tous les `stopIncrement` mètres. `gasIn` : gaz respiré au départ
 * (le gaz 1 par défaut) ; les changements de gaz se font automatiquement (voir `gasPieces`).
 * `safetyDue` : durée restante du palier de sécurité (min), 0 s'il est fait ou n'est pas demandé.
 */
export function planAscent(
  tissues: Tissues,
  depth: number,
  s: Settings,
  anchorIn = 0,
  gasIn = s.fO2,
  safetyDue = safetyDueAt(depth, s),
): AscentPlan {
  let t = tissues.slice()
  let d = depth
  let gas = gasIn
  // Le palier de sécurité se fait à la profondeur du dernier palier (3 ou 6 m)
  const safetyDepth = s.lastStopDepth
  const segments: PlanSegment[] = []
  const stops: PlanStop[] = []

  const move = (to: number) => {
    if (Math.abs(to - d) < 1e-9) {
      d = to // arrondi : déjà à cette profondeur
      return
    }
    const up = to < d
    const duration = Math.abs(d - to) / (up ? s.ascentRate : RETURN_TO_STOP_RATE)
    const g = gasPieces(d, to, duration, gas, s)
    for (const p of g.pieces) t = updateTissues(t, p.d0, p.d1, p.duration, withGas(s, p.fO2))
    segments.push({ kind: up ? 'ascent' : 'descent', d0: d, d1: to, duration, fO2: gas })
    gas = g.fO2
    d = to
  }
  const stay = (kind: PlanSegmentKind, duration: number) => {
    t = updateTissues(t, d, d, duration, withGas(s, gas))
    const last = segments[segments.length - 1]
    if (last && last.kind === kind && last.d0 === d && last.fO2 === gas) last.duration += duration
    else segments.push({ kind, d0: d, d1: d, duration, fO2: gas })
  }
  const finish = (anchor: number, firstStop: number): AscentPlan => ({
    needsDeco: stops.length > 0,
    stops,
    segments,
    tts: segments.reduce((sum, sg) => sum + sg.duration, 0),
    firstStop,
    anchor,
  })

  if (!needsDeco(t, s)) {
    // Déjà moins profond que le palier de sécurité, mais encore dans sa zone : il se termine sur place
    if (safetyDue > 0 && (depth > safetyDepth || inSafetyZone(depth))) {
      move(Math.min(depth, safetyDepth))
      stay('safety', safetyDue)
    }
    move(0)
    return finish(0, 0)
  }

  // 1. Recherche du premier palier (GF bas), en réévaluant pendant la remontée.
  //    La remontée directe étant interdite, le premier palier n'est jamais moins profond que le dernier
  //    palier : sans ce plancher, l'azote éliminé pendant la remontée pouvait effacer un petit plafond, et
  //    l'ordinateur affichait un NDL nul sans aucun palier obligatoire (juste après le passage du NDL).
  const firstStopFloor = (tt: Tissues) => Math.max(s.lastStopDepth, roundToStop(ceilingFixedGF(tt, s.gfLow, s), s))
  let target = firstStopFloor(t)
  let safetyDone = safetyDue <= 0
  if (target > d) move(target) // plafond violé : redescendre au palier
  while (target < d) {
    // Palier de sécurité plus profond que le premier palier obligatoire, ou à la profondeur actuelle
    // (`<=` : déjà à sa profondeur, il ne doit pas être sauté)
    if (!safetyDone && target < safetyDepth && safetyDepth <= d + 1e-9) {
      // Le palier de sécurité est plus profond que le premier palier obligatoire : on le fait en passant
      move(safetyDepth)
      stay('safety', safetyDue)
      safetyDone = true
    } else {
      move(target)
    }
    const again = firstStopFloor(t)
    if (again < target) target = again
  }
  const firstStop = d
  const anchor = Math.max(anchorIn, firstStop)

  // 2. Paliers successifs : on quitte un palier quand le prochain respecte le GF interpolé.
  //    Si le palier de sécurité est activé, il s'ajoute sans modifier les paliers obligatoires :
  //    à la fin du palier obligatoire de même profondeur (3 m), ou en passant à sa profondeur.
  // Le premier palier (fixé par le GF bas) dure au moins 1 min. Sans cela, avec des GF asymétriques,
  // il peut durer 0 min juste après s'être approfondi (le GF interpolé devient plus tolérant aux paliers
  // suivants) : le palier affiché alternerait entre deux profondeurs (18 m → 15 m → 18 m).
  // Uniquement pour un plan neuf : en cours de remontée (ancre fournie), le premier palier est déjà fait.
  let forceFirst = anchorIn <= 0
  let guard = 0
  while (d > 0 && guard < 2000) {
    const next = d <= s.lastStopDepth ? 0 : Math.max(s.lastStopDepth, d - s.stopIncrement)
    const safetyHere = !safetyDone && next < safetyDepth && safetyDepth <= d + 1e-9
    const gfNext = gfAtDepth(next, anchor, s)
    let waited = 0
    while ((!okAt(t, next, gfNext, s) || (forceFirst && waited === 0)) && guard < 2000) {
      stay('stop', 1)
      waited += 1
      guard++
    }
    forceFirst = false
    if (waited > 0) stops.push({ depth: d, time: waited, gf: gfNext, fO2: gas })
    if (safetyHere) {
      move(safetyDepth)
      stay('safety', safetyDue)
      safetyDone = true
    }
    move(next)
  }
  return finish(anchor, firstStop)
}
