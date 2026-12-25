import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS, type Settings } from '../buhlmann'
import { buildDive, readout } from '../dive'
import { CNS_HALF_LIFE, cnsRatePerMin, otuRatePerMin, updateOxygen } from '../oxygen'

/** Durée d'exposition admise (min) à une ppO₂ : inverse de la charge par minute */
const limit = (ppO2: number) => 1 / cnsRatePerMin(ppO2)

describe('SNC', () => {
  test.each([
    [0.6, 720],
    [1.0, 300],
    [1.2, 210],
    [1.4, 150],
    [1.6, 45],
  ])('ppO₂ %s bar : limite NOAA ≈ %s min (à 10 % près)', (ppO2, minutes) => {
    expect(limit(ppO2)).toBeGreaterThan(minutes * 0.9)
    expect(limit(ppO2)).toBeLessThan(minutes * 1.1)
  })

  test('nul sous 0,5 bar, continu et croissant au-delà', () => {
    expect(cnsRatePerMin(0.5)).toBe(0)
    expect(cnsRatePerMin(0.21)).toBe(0)
    let prev = 0
    for (let p = 0.55; p <= 2; p += 0.05) {
      expect(cnsRatePerMin(p)).toBeGreaterThan(prev)
      prev = cnsRatePerMin(p)
    }
    // Pas de saut au changement de formule (1,5 bar)
    expect(cnsRatePerMin(1.5001) / cnsRatePerMin(1.5)).toBeLessThan(1.05)
  })

  test('élimination en surface : demi-vie de 90 min', () => {
    const after = updateOxygen({ cns: 0.4, otu: 50 }, 0.21, CNS_HALF_LIFE, true)
    expect(after.cns).toBeCloseTo(0.2)
    expect(after.otu).toBe(50)
  })

  test('en plongée, le SNC ne diminue pas, même sous 0,5 bar', () => {
    expect(updateOxygen({ cns: 0.4, otu: 50 }, 0.3, CNS_HALF_LIFE, false)).toEqual({ cns: 0.4, otu: 50 })
    // 30 min à 33 m au Nitrox 32, puis 60 min à 4 m (ppO₂ 0,45 bar)
    const nx: Settings = { ...DEFAULT_SETTINGS, fO2: 0.32 }
    const d = buildDive([{ depth: 33, duration: 2 }, { depth: 33, duration: 28 }, { depth: 4, duration: 3 }, { depth: 4, duration: 60 }], nx, 'computer')
    expect(readout(d, 93, nx).cns).toBeCloseTo(readout(d, 34, nx).cns, 9)
  })
})

describe('OTU', () => {
  test('1 OTU par minute à 1 bar, rien sous 0,5 bar', () => {
    expect(otuRatePerMin(1)).toBeCloseTo(1)
    expect(otuRatePerMin(0.5)).toBe(0)
    expect(updateOxygen({ cns: 0, otu: 0 }, 1, 60, false).otu).toBeCloseTo(60)
  })

  test('formule de Lambertsen à 1,6 bar', () => {
    expect(otuRatePerMin(1.6)).toBeCloseTo(Math.pow(2.2, 0.83))
  })
})

describe('plongée', () => {
  const nx32: Settings = { ...DEFAULT_SETTINGS, fO2: 0.32 }
  const dive = buildDive(
    [
      { depth: 33, duration: 2 },
      { depth: 33, duration: 40 },
    ],
    nx32,
    'computer',
  )

  test('NX32 à 33 m pendant 40 min : SNC ≈ 26 %, OTU ≈ 65', () => {
    // ppO₂ ≈ 1,39 bar : limite NOAA ≈ 150 min ; 1,6 OTU/min
    const r = readout(dive, 42, nx32)
    expect(r.cns).toBeGreaterThan(0.22)
    expect(r.cns).toBeLessThan(0.32)
    expect(r.otu).toBeGreaterThan(58)
    expect(r.otu).toBeLessThan(75)
  })

  test("croît pendant la plongée, puis le SNC décroît en surface (pas les OTU)", () => {
    const atEnd = readout(dive, dive.surfaceTime, nx32)
    const later = readout(dive, dive.totalTime, nx32)
    expect(atEnd.cns).toBeGreaterThan(readout(dive, 20, nx32).cns)
    expect(later.cns).toBeLessThan(atEnd.cns)
    expect(later.otu).toBeCloseTo(atEnd.otu)
  })

  test("à l'air à 20 m (ppO₂ 0,63 bar) : charge faible", () => {
    const airDive = buildDive([{ depth: 20, duration: 1 }, { depth: 20, duration: 40 }], DEFAULT_SETTINGS, 'computer')
    const r = readout(airDive, 41, DEFAULT_SETTINGS)
    expect(r.cns).toBeLessThan(0.08)
    expect(r.otu).toBeLessThan(15)
  })
})
