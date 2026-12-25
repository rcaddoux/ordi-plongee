import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS, type Settings, availableGases, beyondMod, gasLabel, gasMod, gasPieces, planAscent } from '../buhlmann'
import { buildDive, type ProfileSegment, readout } from '../dive'

const air = DEFAULT_SETTINGS
/** Tech : gaz 1 à l'air, nitrox 50 actif (MOD 22 m à 1,6 bar), nitrox 80 et O₂ inactifs */
const ean50: Settings = {
  ...air,
  decoGases: [
    { fO2: 0.5, active: true },
    { fO2: 0.8, active: false },
    { fO2: 1, active: false },
  ],
}
const seg = (list: [number, number][]): ProfileSegment[] => list.map(([depth, duration]) => ({ depth, duration }))
const deep = seg([[40, 2], [40, 20]])

describe('gaz', () => {
  test('seuls le gaz 1 et les gaz actifs sont utilisables', () => {
    expect(availableGases(air)).toEqual([0.21])
    expect(availableGases(ean50)).toEqual([0.21, 0.5])
  })

  test('MOD et libellés', () => {
    // Règle 10 m = 1 bar
    expect(gasMod(0.5, air)).toBeCloseTo(22)
    expect(gasMod(1, air)).toBeCloseTo(6)
    expect(gasMod(0.8, air)).toBeCloseTo(10)
    expect(gasMod(0.32, air)).toBeCloseTo(40)
    // ppO₂ max propre à chaque usage : 1,4 bar au fond (gaz 1), 1,6 bar en décompression
    expect(gasMod(0.32, { ...air, fO2: 0.32 })).toBeCloseTo(33.75)
    expect(gasMod(1, { ...air, maxPpO2: 1.2 })).toBeCloseTo(6)
    expect(gasMod(1, { ...air, maxPpO2Deco: 1.4 })).toBeCloseTo(4)
    expect(gasMod(0.21, { ...air, maxPpO2: 1.4 })).toBeCloseTo(56.67, 1)
    // Pas d'erreur d'arrondi flottant : 1,4 / 0,28 → 40 m tout rond
    expect(Math.floor(gasMod(0.28, { ...air, fO2: 0.28, maxPpO2: 1.4 }))).toBe(40)
    expect(Math.floor(gasMod(0.75, { ...air, maxPpO2Deco: 1.2 }))).toBe(6)
    expect(gasLabel(0.21)).toBe('AIR')
    expect(gasLabel(0.32)).toBe('NX32')
    expect(gasLabel(1)).toBe('O2')
  })

  test('remontée : passage au nitrox 50 à sa MOD', () => {
    const { pieces, fO2 } = gasPieces(30, 10, 2, 0.21, ean50)
    expect(pieces).toHaveLength(2)
    expect(pieces[0].fO2).toBe(0.21)
    expect(pieces[0].d1).toBeCloseTo(gasMod(0.5, ean50))
    expect(pieces[1].fO2).toBe(0.5)
    expect(pieces.reduce((t, p) => t + p.duration, 0)).toBeCloseTo(2)
    expect(fO2).toBe(0.5)
  })

  test('descente au-delà de la MOD : retour au gaz 1', () => {
    const { pieces, fO2 } = gasPieces(15, 30, 1.5, 0.5, ean50)
    expect(pieces.map((p) => p.fO2)).toEqual([0.5, 0.21])
    expect(fO2).toBe(0.21)
  })

  test('descente depuis la surface et séjour peu profond : pas de changement', () => {
    expect(gasPieces(0, 40, 2, 0.21, ean50).fO2).toBe(0.21)
    expect(gasPieces(5, 5, 10, 0.21, ean50).fO2).toBe(0.21)
  })

  test('gaz inactif : plongée identique au gaz unique', () => {
    const off = { ...ean50, decoGases: ean50.decoGases.map((g) => ({ ...g, active: false })) }
    const a = buildDive(deep, air, 'computer')
    const b = buildDive(deep, off, 'computer')
    expect(b.totalTime).toBeCloseTo(a.totalTime)
    expect(b.segments.every((sg) => sg.kind === 'surface' || sg.fO2 === 0.21)).toBe(true)
  })

  test('plan de remontée : paliers au nitrox 50, DTR plus courte', () => {
    const dive = buildDive(deep, air, 'computer')
    const sm = dive.samples.find((x) => x.t >= 22 - 1e-9)!
    const withAir = planAscent(sm.tissues, 40, air)
    const with50 = planAscent(sm.tissues, 40, ean50)
    expect(with50.tts).toBeLessThan(withAir.tts)
    for (const st of with50.stops) expect(st.fO2).toBe(st.depth <= gasMod(0.5, ean50) ? 0.5 : 0.21)
  })

  test("plongée : la remontée de l'ordinateur respire le nitrox 50, sans dépasser sa MOD", () => {
    const dive = buildDive(deep, ean50, 'computer')
    const planned = dive.segments.filter((sg) => sg.planned)
    expect(planned.some((sg) => sg.fO2 === 0.5)).toBe(true)
    for (const sg of planned) if (sg.fO2 === 0.5) expect(Math.max(sg.d0, sg.d1)).toBeLessThanOrEqual(gasMod(0.5, ean50) + 1e-6)
    for (let t = 0; t < dive.surfaceTime; t += 0.5) {
      const r = readout(dive, t, ean50)
      expect(beyondMod(r.state.depth, r.state.fO2, ean50)).toBe(false)
      // Règle 10 m = 1 bar : la ppO₂ réelle reste à moins de 1 % de la ppO₂ max
      expect(r.ppO2).toBeLessThanOrEqual((r.state.fO2 === ean50.fO2 ? ean50.maxPpO2 : ean50.maxPpO2Deco) * 1.01)
    }
    // En surface, le plongeur respire de l'air
    expect(dive.segments.at(-1)!.fO2).toBe(0.21)
  })

  test('remontée gérée par le plongeur : changement automatique aussi', () => {
    const dive = buildDive(seg([[40, 2], [40, 20], [21, 2], [21, 5], [0, 3]]), ean50, 'direct')
    const at21 = readout(dive, 25, ean50)
    expect(at21.state.fO2).toBe(0.5)
    expect(readout(dive, 10, ean50).state.fO2).toBe(0.21)
  })
})

describe('oxygène pur', () => {
  const o2: Settings = {
    ...air,
    decoGases: [
      { fO2: 0.5, active: true },
      { fO2: 0.8, active: false },
      { fO2: 1, active: true },
    ],
  }
  test('respiré dès le palier de 6 m, sans alarme de ppO₂', () => {
    const dive = buildDive(seg([[45, 2], [45, 25]]), o2, 'computer')
    const plan = dive.finalPlan!
    const at6 = plan.stops.find((st) => st.depth === 6)
    expect(at6?.fO2).toBe(1)
    for (let t = 0; t < dive.surfaceTime; t += 0.5) {
      const r = readout(dive, t, o2)
      expect(beyondMod(r.state.depth, r.state.fO2, o2)).toBe(false)
    }
  })
})
