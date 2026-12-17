import type { ProfileSegment } from './dive'

/** Point du tracé : temps (min) et profondeur (m). */
export interface SketchPoint {
  t: number
  d: number
}

export interface SketchOptions {
  /** Profondeur maximale de la zone de dessin (m) */
  maxDepth: number
  /** Durée de la zone de dessin (min) */
  maxTime: number
  /** Tolérance de simplification, en fraction de la zone (tremblement de la main) */
  tolerance?: number
}

/** Pente en deçà de laquelle une portion devient un séjour à profondeur constante (m/min). */
const FLAT_SPEED = 1.5
/** Variation de profondeur négligeable (m) : la portion devient un séjour à profondeur constante. */
const FLAT_DELTA = 1.5
/** Durée minimale d'un segment (min) : en dessous, il est fusionné avec ses voisins. */
const MIN_DURATION = 0.2
/** Profondeur sous laquelle le tracé est considéré en surface au départ (m). */
const SURFACE = 1

/** Arrondi au pas `step`, sans résidu flottant (2.9000000000000004 → 2.9) */
const round = (v: number, step: number) => Number((Math.round(v / step) * step).toFixed(6))

/** Distance d'un point à un segment (coordonnées normalisées). */
function distToSegment(p: [number, number], a: [number, number], b: [number, number]) {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  const len2 = dx * dx + dy * dy
  const k = len2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0
  return Math.hypot(p[0] - a[0] - k * dx, p[1] - a[1] - k * dy)
}

/** Simplification de Ramer-Douglas-Peucker : garde les sommets qui s'écartent de plus de `eps`. */
export function simplify(pts: [number, number][], eps: number): [number, number][] {
  if (pts.length < 3) return pts.slice()
  const keep = new Array<boolean>(pts.length).fill(false)
  keep[0] = keep[pts.length - 1] = true
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [i0, i1] = stack.pop()!
    let best = -1
    let far = eps
    for (let i = i0 + 1; i < i1; i++) {
      const dist = distToSegment(pts[i], pts[i0], pts[i1])
      if (dist > far) {
        far = dist
        best = i
      }
    }
    if (best >= 0) {
      keep[best] = true
      stack.push([i0, best], [best, i1])
    }
  }
  return pts.filter((_, i) => keep[i])
}

/**
 * Convertit un tracé à main levée en segments de profil :
 *  1. points remis dans l'ordre du temps (un retour en arrière est ignoré), profondeurs bornées ;
 *  2. simplification (Ramer-Douglas-Peucker) pour ne garder que les angles du tracé ;
 *  3. une portion presque horizontale devient un séjour, à la profondeur moyenne du tracé ;
 *  4. profondeurs arrondies au mètre, temps à 0,1 min ; les segments trop courts sont fusionnés.
 * Le profil part toujours de la surface à 0 min. S'il s'arrête en profondeur, l'ordinateur
 * gère la remontée, comme pour un profil saisi.
 */
export function sketchToProfile(points: SketchPoint[], o: SketchOptions): ProfileSegment[] {
  // 1. Ordre du temps et bornes
  const clean: SketchPoint[] = []
  for (const p of points) {
    const t = Math.max(0, Math.min(o.maxTime, p.t))
    const d = Math.max(0, Math.min(o.maxDepth, p.d))
    if (clean.length && t <= clean[clean.length - 1].t) continue
    clean.push({ t, d })
  }
  if (clean.length < 2) return []
  // Départ : en surface, le tracé commence à la mise à l'eau ; en profondeur, une descente le précède
  if (clean[0].d <= SURFACE) {
    const t0 = clean[0].t
    for (const p of clean) p.t -= t0
    clean[0].d = 0
  } else {
    clean.unshift({ t: 0, d: 0 })
  }

  // 2. Simplification en coordonnées normalisées (la zone de dessin vaut 1 × 1)
  const norm = clean.map((p): [number, number] => [p.t / o.maxTime, p.d / o.maxDepth])
  const kept = simplify(norm, o.tolerance ?? 0.012).map(([x, y]) => ({ t: x * o.maxTime, d: y * o.maxDepth }))

  // 3. Portions : séjour (presque horizontal) ou trajet ; les séjours consécutifs sont fusionnés
  interface Piece {
    t0: number
    t1: number
    d0: number
    d1: number
    flat: boolean
  }
  const pieces: Piece[] = []
  for (let i = 1; i < kept.length; i++) {
    const a = kept[i - 1]
    const b = kept[i]
    const dd = Math.abs(b.d - a.d)
    const flat = dd <= FLAT_DELTA || dd / (b.t - a.t) < FLAT_SPEED
    const prev = pieces[pieces.length - 1]
    if (prev && prev.flat && flat) {
      prev.t1 = b.t
      prev.d1 = b.d
    } else pieces.push({ t0: a.t, t1: b.t, d0: a.d, d1: b.d, flat })
  }
  // Profondeur d'un séjour : moyenne du tracé sur toute sa durée (pondérée par le temps), plutôt que
  // celle des angles retenus, qui peuvent tomber un peu avant la fin d'une descente ou d'une remontée
  const meanDepth = (t0: number, t1: number) => {
    let sum = 0
    let dur = 0
    for (let i = 1; i < clean.length; i++) {
      const a = Math.max(t0, clean[i - 1].t)
      const b = Math.min(t1, clean[i].t)
      if (b <= a) continue
      sum += ((clean[i - 1].d + clean[i].d) / 2) * (b - a)
      dur += b - a
    }
    return dur > 0 ? sum / dur : 0
  }
  for (const pc of pieces) if (pc.flat) pc.d0 = pc.d1 = pc.t0 === 0 && pc.d0 <= SURFACE ? 0 : meanDepth(pc.t0, pc.t1)
  // Sommets : les extrémités des trajets suivent la profondeur des séjours voisins
  const verts: { t: number; d: number }[] = [{ t: 0, d: 0 }]
  pieces.forEach((pc, i) => {
    const next = pieces[i + 1]
    verts.push({ t: pc.t1, d: next?.flat ? next.d0 : pc.d1 })
  })

  // 4. Arrondis (profondeur au mètre, temps à 0,1 min) ; segments trop courts fusionnés
  const segs: ProfileSegment[] = []
  let time = 0
  let depth = 0
  for (const v of verts.slice(1)) {
    const t = round(v.t, 0.1)
    const duration = round(t - time, 0.1)
    if (duration < MIN_DURATION - 1e-9) continue
    const target = Math.round(v.d)
    const last = segs[segs.length - 1]
    const startOfLast = segs.length > 1 ? segs[segs.length - 2].depth : 0
    if (last && target === depth && last.depth === startOfLast) last.duration = round(last.duration + duration, 0.1)
    else segs.push({ depth: target, duration })
    time = t
    depth = target
  }
  // Retour en surface en fin de tracé
  const end = segs[segs.length - 1]
  if (end && end.depth <= SURFACE) end.depth = 0
  // Un séjour en surface à la fin n'apporte rien
  while (segs.length > 1 && segs[segs.length - 1].depth === 0 && segs[segs.length - 2].depth === 0) segs.pop()
  return segs
}

/** Temps cumulés (min) aux sommets du profil, départ en surface (0) compris. */
function vertexTimes(profile: ProfileSegment[]): number[] {
  const times = [0]
  for (const s of profile) times.push(round(times[times.length - 1] + s.duration, 0.1))
  return times
}

/** Écart minimal entre deux sommets (min). */
const MIN_GAP = 0.1

/**
 * Déplace le sommet `i` (1 = fin du premier segment) au temps `t` et à la profondeur `d`.
 * Le temps reste entre les sommets voisins, la profondeur entre 0 et `maxDepth` ; arrondis au
 * dixième de minute et au mètre. Les durées des deux segments voisins sont recalculées, le reste
 * du profil glisse avec le sommet si c'est le dernier.
 */
export function moveVertex(profile: ProfileSegment[], i: number, t: number, d: number, maxDepth: number): ProfileSegment[] {
  if (i < 1 || i > profile.length) return profile
  const times = vertexTimes(profile)
  const lo = times[i - 1] + MIN_GAP
  const hi = i < profile.length ? times[i + 1] - MIN_GAP : Infinity
  const tt = round(Math.max(lo, Math.min(hi, t)), 0.1)
  const dd = Math.max(0, Math.min(maxDepth, Math.round(d)))
  const out = profile.map((s) => ({ ...s }))
  out[i - 1] = { depth: dd, duration: round(tt - times[i - 1], 0.1) }
  if (i < profile.length) out[i].duration = round(times[i + 1] - tt, 0.1)
  return out
}

/**
 * Supprime le sommet `i` : les deux segments qui s'y rejoignent n'en font plus qu'un (même fin,
 * durée cumulée). Le dernier sommet supprimé raccourcit le profil. Le profil garde au moins un segment.
 */
export function removeVertex(profile: ProfileSegment[], i: number): ProfileSegment[] {
  if (i < 1 || i > profile.length || profile.length <= 1) return profile
  if (i === profile.length) return profile.slice(0, -1)
  const merged = { depth: profile[i].depth, duration: round(profile[i - 1].duration + profile[i].duration, 0.1) }
  return [...profile.slice(0, i - 1), merged, ...profile.slice(i + 1)]
}

/**
 * Ajoute un sommet sur le segment `k` (0 = premier segment), à l'instant `t` : le segment est coupé
 * en deux, le nouveau sommet étant sur le tracé (profondeur interpolée, arrondie au mètre). Renvoie
 * null si `t` est trop près d'une extrémité du segment (moins de 0,1 min).
 */
export function insertVertex(profile: ProfileSegment[], k: number, t: number): ProfileSegment[] | null {
  if (k < 0 || k >= profile.length) return null
  const times = vertexTimes(profile)
  const t0 = times[k]
  const t1 = times[k + 1]
  const tt = round(t, 0.1)
  if (tt < t0 + MIN_GAP - 1e-9 || tt > t1 - MIN_GAP + 1e-9) return null
  const d0 = k === 0 ? 0 : profile[k - 1].depth
  const d1 = profile[k].depth
  const d = Math.round(d0 + ((d1 - d0) * (tt - t0)) / (t1 - t0))
  return [
    ...profile.slice(0, k),
    { depth: d, duration: round(tt - t0, 0.1) },
    { depth: d1, duration: round(t1 - tt, 0.1) },
    ...profile.slice(k + 1),
  ]
}
