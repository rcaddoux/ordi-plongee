import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS, initialTissues, withGas } from '../buhlmann'
import { NO_FLY_DECO, NO_FLY_NO_DECO, NO_FLY_REPETITIVE, buildDive, readout } from '../dive'
import { effectiveSettings } from '../modes'
import { CONSECUTIVE_LIMIT, buildSeries, consecutiveGroups, previousDiveSettings, stateAfter } from '../series'
import { DEMO_SCENARIOS, demoSetup } from '../demos'
import { DEFAULT_SETUP } from '../setup'

const s = effectiveSettings(DEFAULT_SETTINGS, 'loisir', 'P1')
const nx32 = withGas(s, 0.32)
/** Descente à 20 m/min puis fond, temps total `time` (min) */
const dive = (time: number, depth: number) => [
  { depth, duration: depth / 20 },
  { depth, duration: time - depth / 20 },
]
const in20 = { profile: dive(25, 20), settings: s }
/** Temps sans palier affiché au fond (à 1 min du fond) de la plongée simulée */
const ndlAtBottom = (d: ReturnType<typeof buildDive>, set = s) => readout(d, 2, set).ndl

describe('plongées successives', () => {
  test('une seule plongée : identique au calcul habituel', () => {
    const [unit] = buildSeries([in20], [], true)
    const ref = buildDive(in20.profile, s, 'computer', { keepUnfinishedStop: true })
    expect(unit.dive.samples).toEqual(ref.samples)
    expect(unit.dive.start).toBeNull()
    expect(readout(unit.dive, 0, s).priorInterval).toBeNull()
  })

  test("après 1 h 30, les compartiments lents restent chargés ; les rapides sont presque revenus à la surface", () => {
    const [, second] = buildSeries([in20, in20], [90], true)
    expect(second.dive.start!.interval).toBe(90)
    const fresh = initialTissues(s)
    second.dive.start!.tissues.forEach((p, i) => {
      expect(p, `compartiment ${i + 1}`).toBeGreaterThan(fresh[i] - 1e-3)
      if (i >= 6) expect(p, `compartiment ${i + 1}`).toBeGreaterThan(fresh[i] + 0.02)
    })
  })

  test("après 30 min, l'azote résiduel réduit le temps sans palier de la même plongée (45' à 18 m)", () => {
    const at18 = { profile: dive(45, 18), settings: s }
    const [first, second] = buildSeries([at18, at18], [30], true)
    expect(ndlAtBottom(second.dive)).toBeLessThan(ndlAtBottom(first.dive) - 8)
  })

  test('après 1 h, la même plongée avec paliers (25\' à 40 m) demande une remontée bien plus longue', () => {
    const at40 = { profile: dive(25, 40), settings: s }
    const [first, second] = buildSeries([at40, at40], [60], true)
    const ascent = (d: typeof first.dive) => d.surfaceTime - 25
    expect(ascent(second.dive)).toBeGreaterThan(ascent(first.dive) + 10)
    expect(readout(second.dive, second.dive.surfaceTime, s).desat).toBeGreaterThan(
      readout(first.dive, first.dive.surfaceTime, s).desat + 5 * 60,
    )
  })

  test("après une semaine en surface, la plongée suivante repart comme une première plongée", () => {
    const [first, second] = buildSeries([in20, in20], [7 * 24 * 60], true)
    second.dive.start!.tissues.forEach((p, i) => expect(p).toBeCloseTo(initialTissues(s)[i], 3))
    expect(ndlAtBottom(second.dive)).toBeCloseTo(ndlAtBottom(first.dive), 1)
    expect(second.dive.start!.noFly).toBe(0)
  })

  test("l'écran avant la plongée suivante : intervalle écoulé, interdiction de vol restante", () => {
    const [first, second] = buildSeries([in20, in20], [120], true)
    expect(first.dive.noFlyHours).toBe(NO_FLY_NO_DECO)
    const r = readout(second.dive, 0, s)
    expect(r.phase).toBe('pre')
    expect(r.priorInterval).toBe(120)
    // 12 h depuis la fin de la première plongée, moins les 2 h d'intervalle (à la minute près)
    expect(r.noFlyRemaining).toBeGreaterThan(NO_FLY_NO_DECO * 60 - 121)
    expect(r.noFlyRemaining).toBeLessThan(NO_FLY_NO_DECO * 60 - 119)
    expect(r.desat).toBeGreaterThan(0)
  })

  test("SNC : il diminue de moitié en 90 min de surface, les OTU s'additionnent", () => {
    const deep = { profile: dive(30, 30), settings: nx32 }
    const [first, second] = buildSeries([deep, in20], [90], true)
    const end = readout(first.dive, first.dive.surfaceTime, nx32)
    expect(end.cns).toBeGreaterThan(0.05)
    expect(second.dive.start!.oxygen.cns).toBeCloseTo(end.cns / 2, 3)
    expect(second.dive.start!.oxygen.otu).toBeCloseTo(end.otu, 6)
  })

  test('une plongée précédente multigaz garde ses gaz supplémentaires, même en mode Loisir', () => {
    const tech = DEMO_SCENARIOS.find((d) => d.title.startsWith('Tech multigaz'))!
    const gas = demoSetup(tech).settings
    const prev = previousDiveSettings(DEFAULT_SETUP, { fO2: gas.fO2, decoGases: gas.decoGases })
    expect(DEFAULT_SETUP.mode).toBe('loisir')
    expect(prev.decoGases.filter((g) => g.active).map((g) => g.fO2)).toEqual([0.5, 1])
    // Prudence de la série (P1 en Loisir) ; gaz de la plongée
    expect([prev.gfLow, prev.gfHigh, prev.fO2]).toEqual([0.85, 0.85, 0.21])
    const [first] = buildSeries([{ profile: tech.profile, settings: prev }, in20], [120], true)
    expect(new Set(first.dive.segments.map((sg) => sg.fO2))).toEqual(new Set([0.21, 0.5, 1]))
  })

  test('interdiction de vol : 18 h après des plongées répétées sans palier, 12 h après une plongée isolée', () => {
    const hours = (intervals: number[]) =>
      buildSeries(Array(intervals.length + 1).fill(in20), intervals, true).map((u) => u.dive.noFlyHours)
    expect(hours([120, 24 * 60])).toEqual([NO_FLY_NO_DECO, NO_FLY_REPETITIVE, NO_FLY_REPETITIVE])
    expect(hours([48 * 60])).toEqual([NO_FLY_NO_DECO, NO_FLY_NO_DECO])
    const [, deco] = buildSeries([in20, { profile: dive(25, 40), settings: s }], [120], true)
    expect(deco.dive.noFlyHours).toBe(NO_FLY_DECO)
  })

  test("profil vide : pas d'interdiction de vol, sauf celle héritée de la plongée précédente", () => {
    const empty = { profile: [], settings: s }
    expect(readout(buildSeries([empty], [], true)[0].dive, 0, s).noFlyRemaining).toBe(0)
    const r = readout(buildSeries([in20, empty], [120], true)[1].dive, 0, s)
    expect(r.noFlyRemaining / 60).toBeCloseTo(10, 1)
  })

  test('verrouillage SOS : conservé 48 h en Loisir, repart si on replonge ; jamais en Tech', () => {
    const fast = { profile: [...dive(20, 40), { depth: 0, duration: 1.5 }], settings: s }
    const [first, second, third] = buildSeries([fast, in20, in20], [60, 24 * 60], true)
    expect(first.dive.sosReason).toBe('fast-ascent')
    expect(second.dive.start!.lock).toBe(47 * 60)
    expect(readout(second.dive, 0, s)).toMatchObject({ sos: true, sosReason: 'locked' })
    // La deuxième plongée, faite verrouillée, fait repartir les 48 h
    expect(third.dive.start!.lock).toBe(24 * 60)
    expect(third.dive.sosReason).toBe('locked')
    expect(buildSeries([fast, in20], [49 * 60], true)[1].dive.sosTime).toBeNull()
    expect(buildSeries([fast, in20], [60], false)[1].dive.sosTime).toBeNull()
  })

  test('chaque plongée garde son gaz', () => {
    const units = buildSeries([in20, { profile: dive(25, 20), settings: nx32 }], [60], true)
    expect(units.map((u) => u.settings.fO2)).toEqual([0.21, 0.32])
    expect(units[1].dive.segments[0].fO2).toBe(0.32)
  })
})

describe('plongées consécutives (moins de 15 min)', () => {
  test('regroupement selon les intervalles', () => {
    expect(CONSECUTIVE_LIMIT).toBe(15)
    expect(consecutiveGroups(4, [10, 60, 14])).toEqual([[0, 1], [2, 3]])
    expect(consecutiveGroups(3, [15, 15])).toEqual([[0], [1], [2]])
  })

  test("une seule plongée d'un seul tenant : remontée, surface, puis seconde immersion", () => {
    const units = buildSeries([in20, in20], [10], true)
    expect(units).toHaveLength(1)
    const merged = units[0]
    expect(merged.members).toEqual([0, 1])
    // La première immersion remonte en surface, y reste 10 min, puis redescend ; la plongée n'est pas
    // terminée à la première sortie
    const surfaced = merged.dive.samples.filter((x) => x.depth === 0 && x.t > 1 && x.t < merged.dive.surfaceTime)
    expect(surfaced.length * 0.1).toBeGreaterThan(9.5)
    expect(merged.dive.endTime!).toBeGreaterThan(55)
    expect(merged.dive.maxDepth).toBe(20)
  })

  test('à la redescente, même charge en azote que la première plongée suivie de 10 min de surface', () => {
    const [merged] = buildSeries([in20, in20], [10], true)
    const first = buildDive(in20.profile, s, 'computer', { keepUnfinishedStop: true })
    const expected = stateAfter(first, s, 10).tissues
    const atRedescent = readout(merged.dive, first.surfaceTime + 10, s).state.tissues
    atRedescent.forEach((p, i) => expect(p).toBeCloseTo(expected[i], 9))
  })

  test('plongées consécutives puis successive : la troisième hérite de la plongée réunie', () => {
    const units = buildSeries([in20, in20, in20], [5, 120], true)
    expect(units.map((u) => u.members)).toEqual([[0, 1], [2]])
    expect(units[1].dive.start!.interval).toBe(120)
  })
})
