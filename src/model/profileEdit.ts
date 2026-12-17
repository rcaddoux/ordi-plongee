import type { ProfileSegment } from './dive'

const EPS = 1e-9
const round2 = (v: number) => Math.round(v * 100) / 100

/** Durée d'un trajet de |delta| m à la vitesse donnée (min), arrondie au centième et bornée à [0,1 ; 300]. */
export const travelTime = (delta: number, speed: number) => Math.min(300, Math.max(0.1, round2(Math.abs(delta) / speed)))

/**
 * Change la profondeur de fin du segment i en conservant les vitesses des trajets.
 * `snap` est le profil au moment où la saisie a commencé : les durées en partent, pour qu'une valeur
 * intermédiaire pendant la frappe ne fasse pas perdre la vitesse ou la durée d'origine.
 * - segment i : vitesse d'origine s'il était déjà un trajet dans le même sens, sinon vitesse par défaut
 *   (descente / remontée) ; redevenu un séjour à profondeur constante, il reprend sa durée d'origine ;
 * - segment i+1 (son départ change) : vitesse conservée s'il reste un trajet dans le même sens, sinon durée inchangée.
 */
export function setSegmentDepth(
  profile: ProfileSegment[],
  snap: ProfileSegment[],
  i: number,
  depth: number,
  rates: { descent: number; ascent: number },
): ProfileSegment[] {
  if (snap.length !== profile.length) snap = profile
  const start = (p: ProfileSegment[], k: number) => (k === 0 ? 0 : p[k - 1].depth)
  const next = profile.map((sg) => ({ ...sg }))
  next[i].depth = depth

  const sDelta = snap[i].depth - start(snap, i)
  const nDelta = depth - start(profile, i)
  if (Math.abs(nDelta) < EPS) next[i].duration = snap[i].duration
  else if (Math.abs(sDelta) > EPS && Math.sign(sDelta) === Math.sign(nDelta))
    next[i].duration = travelTime(nDelta, Math.abs(sDelta) / snap[i].duration)
  else next[i].duration = travelTime(nDelta, nDelta > 0 ? rates.descent : rates.ascent)

  if (i + 1 < profile.length) {
    const s1 = snap[i + 1].depth - snap[i].depth
    const n1 = next[i + 1].depth - depth
    if (Math.abs(s1) > EPS && Math.abs(n1) > EPS && Math.sign(s1) === Math.sign(n1))
      next[i + 1].duration = travelTime(n1, Math.abs(s1) / snap[i + 1].duration)
  }
  return next
}
