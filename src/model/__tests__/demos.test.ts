import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS } from '../buhlmann'
import { buildDive, readout } from '../dive'
import { DEMO_SCENARIOS } from '../demos'

const s = DEFAULT_SETTINGS
const loisir = (title: string) =>
  buildDive(DEMO_SCENARIOS.find((d) => d.title === title)!.profile, s, 'computer', { keepUnfinishedStop: true })

/** Alarmes rencontrées pendant la plongée */
function alarms(title: string) {
  const dive = loisir(title)
  let fast = false
  let stop = false
  for (let t = 0; t <= dive.totalTime; t += 0.1) {
    const r = readout(dive, t, s)
    if (r.phase === 'dive' && r.state.verticalSpeed > s.ascentRate + 0.05) fast = true
    if (r.ceilingViolation) stop = true
  }
  return { dive, fast, stop }
}

describe('scénarios de démonstration', () => {
  test('les temps annoncés incluent la descente à 20 m/min', () => {
    for (const d of DEMO_SCENARIOS.filter((x) => /^\d+'/.test(x.title))) {
      const [descent, bottom] = d.profile
      expect(descent.depth / descent.duration).toBeCloseTo(20)
      expect(descent.duration + bottom.duration).toBe(Number(d.title.split("'")[0]))
    }
  })

  test.each(["45' / 20m", "15' / 40m", "13' / 50m"])('%s : aucune alarme', (title) => {
    const { dive, fast, stop } = alarms(title)
    expect(dive.sosTime).toBeNull()
    expect(fast || stop).toBe(false)
  })

  test('alarme de vitesse, sans infraction', () => {
    const { dive, fast, stop } = alarms("15' / 40m - Alarme de vitesse")
    expect(fast).toBe(true)
    expect(stop).toBe(false)
    expect(dive.sosTime).toBeNull()
  })

  test('alarme de palier, sans infraction', () => {
    const { dive, stop } = alarms("10' / 60m - Alarme de palier")
    expect(stop).toBe(true)
    expect(dive.sosTime).toBeNull()
  })

  test('IPD x2 40m : remontées rapides, alarme de vitesse sans infraction ni palier', () => {
    const { dive, fast, stop } = alarms('IPD x2 40m')
    expect(fast).toBe(true)
    expect(stop).toBe(false)
    expect(dive.sosTime).toBeNull()
  })

  test('paliers non exécutés : infraction', () => {
    expect(loisir("10' / 60m - Paliers non exécutés").sosReason).toBe('ceiling')
  })
})

describe('profil vide', () => {
  test("l'ordinateur reste en mode surface d'avant plongée, sans alarme", () => {
    const dive = buildDive([], s, 'computer', { keepUnfinishedStop: true })
    for (const t of [0, 1, 5, dive.totalTime]) {
      const r = readout(dive, t, s)
      expect(r.phase).toBe('pre')
      expect(r.ceilingViolation).toBe(false)
    }
    expect(dive.finalPlan).toBeNull()
    expect(dive.sosTime).toBeNull()
  })
})
