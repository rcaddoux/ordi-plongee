import { describe, expect, it } from 'vitest'
import { setSegmentDepth, travelTime } from '../profileEdit'

const rates = { descent: 20, ascent: 10 }

describe('setSegmentDepth', () => {
  it('conserve la vitesse de descente quand la profondeur change', () => {
    const p = [{ depth: 40, duration: 2 }, { depth: 40, duration: 23 }]
    const r = setSegmentDepth(p, p, 0, 30, rates)
    expect(r[0]).toEqual({ depth: 30, duration: 1.5 })
    // le séjour suivant devient une descente 30 → 40 : sa durée est conservée
    expect(r[1].duration).toBe(23)
  })

  it('applique la vitesse par défaut quand un séjour devient un trajet, et rend sa durée s’il redevient un séjour', () => {
    const snap = [{ depth: 40, duration: 2 }, { depth: 40, duration: 23 }]
    const mid = setSegmentDepth(snap, snap, 1, 30, rates)
    expect(mid[1]).toEqual({ depth: 30, duration: 1 }) // remontée de 10 m à 10 m/min
    const back = setSegmentDepth(mid, snap, 1, 40, rates)
    expect(back[1]).toEqual({ depth: 40, duration: 23 })
  })

  it('conserve la vitesse du trajet suivant dont le départ change', () => {
    const p = [{ depth: 40, duration: 2 }, { depth: 40, duration: 20 }, { depth: 0, duration: 4 }]
    const r = setSegmentDepth(p, p, 1, 30, rates)
    expect(r[2].duration).toBe(3) // 30 m à 10 m/min
  })

  it('bornes de durée', () => {
    expect(travelTime(1, 20)).toBe(0.1)
    expect(travelTime(-10, 7)).toBe(1.43)
  })
})
