import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS as s } from '../buhlmann'
import { type ProfileSegment, buildDive, readout } from '../dive'
import { referenceAscent } from '../reference'

const seg = (list: [number, number][]): ProfileSegment[] => list.map(([depth, duration]) => ({ depth, duration }))
const build = (list: [number, number][], set = s) => buildDive(seg(list), set, 'computer', { keepUnfinishedStop: true })
const safetyTime = (d: ReturnType<typeof build>) =>
  d.segments.filter((x) => x.kind === 'safety').reduce((sum, x) => sum + x.t1 - x.t0, 0)

describe('palier de sécurité', () => {
  test('seulement si la plongée a dépassé 10 m', () => {
    expect(safetyTime(build([[5, 1], [5, 20]]))).toBe(0)
    expect(safetyTime(build([[10, 1], [10, 20]]))).toBe(0)
    expect(safetyTime(build([[11, 1], [11, 20]]))).toBeCloseTo(3)
    // Fin du profil à 8 m, après un passage à 20 m : le palier reste dû
    expect(safetyTime(build([[20, 1], [20, 10], [8, 1.2], [8, 10]]))).toBeCloseTo(3)
  })

  test('remontée saisie : décompté à 5 m, puis terminé', () => {
    // Arrivée à 5 m à 21,3 min ; la zone commence à 6 m, 0,1 min plus tôt
    const d = build([[18, 1], [18, 19], [5, 1.3], [5, 6], [0, 0.5]])
    const mid = readout(d, 22.8, s)
    expect(mid.nextStop).toMatchObject({ kind: 'safety', atStop: true })
    expect(mid.nextStop!.time).toBeCloseTo(1.4, 0)
    const done = readout(d, 26, s)
    expect(done.nextStop).toBeNull()
    expect(done.safetyStop).toBeNull()
    expect(done.tts).toBeCloseTo(0.5)
  })

  test("décompte continu d'un instant à l'autre", () => {
    const d = build([[18, 1], [18, 19], [5, 1.3], [5, 6], [0, 0.5]])
    let prev = readout(d, 21.4, s).nextStop!.time
    for (let t = 21.4; t < 24; t += 0.03) {
      const time = readout(d, t, s).nextStop?.time ?? 0
      expect(time).toBeLessThanOrEqual(prev + 1e-9)
      expect(prev - time).toBeLessThan(0.15)
      prev = time
    }
  })

  test('suspendu hors de la zone, repart en entier sous 10 m', () => {
    const paused = build([[18, 1], [18, 19], [5, 1.3], [5, 1], [8, 0.3], [8, 5]])
    const at8 = readout(paused, 27, s)
    expect(at8.nextStop).toMatchObject({ kind: 'safety', atStop: false })
    expect(at8.nextStop!.time).toBeGreaterThan(1.5)
    expect(at8.nextStop!.time).toBeLessThan(2)
    const again = build([[18, 1], [18, 19], [5, 1.3], [5, 1], [12, 0.7], [12, 5]])
    expect(readout(again, 27, s).nextStop!.time).toBe(3)
  })

  test("l'ordinateur ne fait que le reste d'un palier commencé", () => {
    expect(safetyTime(build([[18, 1], [18, 19], [5, 1.3], [5, 1]]))).toBeCloseTo(1.9, 1)
    expect(safetyTime(build([[18, 1], [18, 19], [5, 1.3], [5, 5]]))).toBe(0)
  })

  test("l'omettre n'est pas une infraction ; désactivé, il n'est jamais demandé", () => {
    const d = build([[18, 1], [18, 19], [0, 1.8]])
    expect(d.sosTime).toBeNull()
    expect(readout(d, 21.75, s).ceilingViolation).toBe(false)
    expect(safetyTime(build([[18, 1], [18, 19]], { ...s, safetyStop: false }))).toBe(0)
  })

  test('avec des paliers obligatoires : décompté seulement une fois ceux-ci terminés', () => {
    const d = build([[30, 1.5], [30, 14.5], [3, 2.7], [3, 20], [0, 0.3]])
    const kinds = [...Array(190)].map((_, k) => readout(d, 18.8 + k * 0.1, s).nextStop?.kind ?? null)
    expect(kinds[0]).toBe('deco')
    expect(kinds.indexOf('safety')).toBeGreaterThan(kinds.lastIndexOf('deco'))
    expect(kinds.filter((k) => k === 'safety').length).toBeGreaterThan(27)
    expect(kinds.at(-1)).toBeNull()
  })

  test('protocole de référence : palier dû depuis un dernier niveau à 8 m', () => {
    const d = build([[20, 1], [20, 10], [8, 1.2], [8, 10], [0, 0.8]])
    expect(referenceAscent(d, s)!.plan.segments.some((x) => x.kind === 'safety')).toBe(true)
  })
})
