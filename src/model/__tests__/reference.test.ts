import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS } from '../buhlmann'
import { buildDive, type ProfileSegment } from '../dive'
import { DEMO_SCENARIOS } from '../demos'
import { diveErrors, referenceAscent, referenceDepthAt } from '../reference'

const s = DEFAULT_SETTINGS
const build = (profile: ProfileSegment[]) => buildDive(profile, s, 'computer', { keepUnfinishedStop: true })
const demo = (title: string) => build(DEMO_SCENARIOS.find((d) => d.title === title)!.profile)
const seg = (list: [number, number][]) => list.map(([depth, duration]) => ({ depth, duration }))

describe('protocole de référence', () => {
  test("absent quand l'ordinateur gère toute la remontée", () => {
    for (const t of ["Plongée longue – 90' à 12 m", "Plongée profonde – 13' à 50 m", "NDL dépassé – 16' à 30 m"]) expect(referenceAscent(demo(t), s)).toBeNull()
  })

  test.each([
    ["Alarme de vitesse – 15' à 40 m", 15, 40],
    ["Alarme de palier – 10' à 60 m", 10, 60],
    ["Paliers non exécutés – 10' à 60 m", 10, 60],
  ])('%s : part de la fin du fond', (title, t0, depth) => {
    const ref = referenceAscent(demo(title), s)!
    expect(ref.t0).toBeCloseTo(t0)
    expect(ref.depth).toBe(depth)
    expect(ref.points.at(-1)![1]).toBe(0)
    expect(ref.plan.tts).toBeGreaterThan(depth / s.ascentRate)
  })

  test('multi-niveau : part de la fin du dernier niveau, avec les tissus chargés par le premier', () => {
    const dive = build(seg([[40, 2], [40, 13], [20, 2], [20, 10], [5, 1.5], [0, 0.5]]))
    const ref = referenceAscent(dive, s)!
    expect(ref.t0).toBeCloseTo(27)
    expect(ref.depth).toBe(20)
    expect(referenceDepthAt(ref, 27)).toBe(20)
    expect(referenceDepthAt(ref, 26)).toBeNull()
  })

  test('un palier ou une redescente au palier ne compte pas comme un niveau', () => {
    const dive = build(seg([[30, 1.5], [30, 20], [6, 2.4], [6, 3], [3, 0.3], [3, 3], [0, 0.3]]))
    expect(referenceAscent(dive, s)!.depth).toBe(30)
  })
})

describe('erreurs de procédure', () => {
  test('plongée suivie par l’ordinateur : aucune erreur', () => {
    const e = diveErrors(demo("NDL dépassé – 16' à 30 m"), s)
    expect(e.fastAscents).toHaveLength(0)
    expect(e.aboveCeiling).toHaveLength(0)
  })
  test('remontée trop rapide et paliers non exécutés', () => {
    const e = diveErrors(demo("Paliers non exécutés – 10' à 60 m"), s)
    expect(e.fastAscents.length).toBeGreaterThan(0)
    expect(e.aboveCeiling.length).toBeGreaterThan(0)
  })
})
