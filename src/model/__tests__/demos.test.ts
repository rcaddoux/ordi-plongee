import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS } from '../buhlmann'
import { buildDive, readout } from '../dive'
import { DEMO_SCENARIOS, demoSetup, descriptionParts } from '../demos'
import { DEFAULT_SETUP } from '../setup'
import { effectiveSettings } from '../modes'

const demo = (title: string) => DEMO_SCENARIOS.find((d) => d.title === title)!
/** Réglages réellement utilisés par l'ordinateur pendant une démonstration */
const settingsOf = (title: string) => {
  const e = demoSetup(demo(title))
  return effectiveSettings(e.settings, e.mode, e.recPreset)
}
/** Plongée d'une démonstration, avec ses propres réglages (comme dans l'application) */
const run = (title: string) =>
  buildDive(demo(title).profile, settingsOf(title), 'computer', {
    keepUnfinishedStop: demoSetup(demo(title)).mode !== 'tech',
  })

/** Alarmes rencontrées pendant la plongée */
function alarms(title: string) {
  const s = settingsOf(title)
  const dive = run(title)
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
    // Titres « Thème – 13' à 50 m » : durée annoncée = descente + fond, à la profondeur annoncée
    const announced = DEMO_SCENARIOS.filter((x) => /– \d+' à \d+ m$/.test(x.title))
    expect(announced.length).toBeGreaterThan(0)
    for (const d of announced) {
      const [, time, depth] = /– (\d+)' à (\d+) m$/.exec(d.title)!.map(Number)
      const [descent, bottom] = d.profile
      expect(descent.depth).toBe(depth)
      expect(descent.depth / descent.duration).toBeCloseTo(20)
      expect(descent.duration + bottom.duration).toBe(time)
    }
  })

  test.each(["Plongée longue – 90' à 12 m", "Plongée profonde – 13' à 50 m", "NDL dépassé – 16' à 30 m"])('%s : aucune alarme', (title) => {
    const { dive, fast, stop } = alarms(title)
    expect(dive.sosTime).toBeNull()
    expect(fast || stop).toBe(false)
  })

  test('alarme de vitesse, sans infraction', () => {
    const { dive, fast, stop } = alarms("Alarme de vitesse – 15' à 40 m")
    expect(fast).toBe(true)
    expect(stop).toBe(false)
    expect(dive.sosTime).toBeNull()
  })

  test('alarme de palier, sans infraction', () => {
    const { dive, stop } = alarms("Alarme de palier – 10' à 60 m")
    expect(stop).toBe(true)
    expect(dive.sosTime).toBeNull()
  })

  test('IPD – 2 remontées depuis 40 m : remontées rapides, alarme de vitesse sans infraction ni palier', () => {
    const { dive, fast, stop } = alarms('IPD – 2 remontées depuis 40 m')
    expect(fast).toBe(true)
    expect(stop).toBe(false)
    expect(dive.sosTime).toBeNull()
  })

  test('paliers non exécutés : infraction', () => {
    expect(run("Paliers non exécutés – 10' à 60 m").sosReason).toBe('ceiling')
  })
})

/** Instant du premier passage en décompression pendant le profil saisi (null si jamais) */
function firstDeco(title: string) {
  const s = settingsOf(title)
  const dive = run(title)
  for (let t = 0; t < dive.bottomEnd; t += 0.05) if (readout(dive, t, s).deco) return t
  return null
}

/** Compartiment directeur (numéro 1 à 16) en fin de profil saisi */
const leadingAtBottomEnd = (title: string) => {
  const dive = run(title)
  return readout(dive, dive.bottomEnd - 1e-6, settingsOf(title)).leading + 1
}

/** Temps passé à chaque profondeur de palier du profil (segments à profondeur constante) */
function timeAtDepth(title: string) {
  const profile = DEMO_SCENARIOS.find((d) => d.title === title)!.profile
  const out: Record<number, number> = {}
  let prev = 0
  for (const sg of profile) {
    out[sg.depth] = (out[sg.depth] ?? 0) + (sg.depth === prev ? sg.duration : 0)
    prev = sg.depth
  }
  return out
}

describe('ce que montrent les démonstrations', () => {
  test('NDL dépassé : NDL atteint à 13:00, palier obligatoire et vol interdit 24 h', () => {
    const title = "NDL dépassé – 16' à 30 m"
    const d = firstDeco(title)!
    expect(d).toBeGreaterThan(12.75)
    expect(d).toBeLessThanOrEqual(13)
    const dive = run(title)
    expect(dive.finalPlan!.needsDeco).toBe(true)
    expect(dive.noFlyHours).toBe(24)
    expect(dive.sosTime).toBeNull()
  })

  test("Plongée longue : sans palier, compartiment 6 directeur ; Plongée profonde – 13' à 50 m : compartiment 1", () => {
    expect(firstDeco("Plongée longue – 90' à 12 m")).toBeNull()
    expect(run("Plongée longue – 90' à 12 m").noFlyHours).toBe(12)
    expect(leadingAtBottomEnd("Plongée longue – 90' à 12 m")).toBe(6)
    expect(leadingAtBottomEnd("Plongée profonde – 13' à 50 m")).toBe(1)
    const deco = firstDeco("Plongée profonde – 13' à 50 m")!
    expect(deco).toBeGreaterThan(5.5)
    expect(deco).toBeLessThan(6.5)
  })

  test('profil inversé : mêmes temps aux mêmes profondeurs, mais palier obligatoire', () => {
    const normal = 'Profil normal – 35 m puis 15 m'
    const inverse = 'Profil inversé – 15 m puis 35 m'
    expect(timeAtDepth(inverse)).toEqual(timeAtDepth(normal))
    expect(firstDeco(normal)).toBeNull()
    expect(run(normal).noFlyHours).toBe(12)
    expect(firstDeco(inverse)).not.toBeNull()
    expect(run(inverse).finalPlan!.needsDeco).toBe(true)
    expect(run(inverse).noFlyHours).toBe(24)
  })
})

/** Lecture de l'ordinateur à l'instant t d'une démonstration */
const at = (title: string, t: number) => readout(run(title), t, settingsOf(title))

describe('réglages des démonstrations', () => {
  test("référence : Loisir, P1, réglages par défaut ; une démonstration à l'air sans autre réglage la suit", () => {
    expect(DEFAULT_SETUP).toEqual({ mode: 'loisir', recPreset: 'P1', settings: DEFAULT_SETTINGS })
    expect(demoSetup(demo("NDL dépassé – 16' à 30 m"))).toEqual(DEFAULT_SETUP)
  })

  test('gaz : précisé par chaque démonstration ; air partout sauf les nitrox et le multigaz', () => {
    const nitrox = ["Nitrox 32 – 16' à 30 m", "Nitrox 32 trop profond – 15' à 40 m"]
    for (const d of DEMO_SCENARIOS) {
      expect(d.setup.settings.fO2, d.title).toBe(nitrox.includes(d.title) ? 0.32 : 0.21)
      const extra = demoSetup(d).settings.decoGases.filter((g) => g.active).length
      expect(extra, d.title).toBe(d.title.startsWith('Tech multigaz') ? 2 : 0)
    }
  })

  test('Nitrox 32 : même profil que « NDL dépassé », mais sans palier', () => {
    const nx = "Nitrox 32 – 16' à 30 m"
    const air = "NDL dépassé – 16' à 30 m"
    expect(demo(nx).profile).toEqual(demo(air).profile)
    expect(settingsOf(nx).fO2).toBe(0.32)
    expect(Math.floor(at(nx, 3).ndl)).toBe(16)
    expect(Math.floor(at(air, 3).ndl)).toBe(9)
    expect(firstDeco(nx)).toBeNull()
    expect(run(nx).noFlyHours).toBe(12)
    const end = (title: string) => at(title, run(title).totalTime)
    expect(Math.round(end(nx).cns * 100)).toBe(8)
    expect(Math.round(end(air).cns * 100)).toBe(3)
  })

  test('Nitrox 32 trop profond : MOD dépassée, ppO₂ 1,61 bar, SNC au-delà de 30 %', () => {
    const title = "Nitrox 32 trop profond – 15' à 40 m"
    const r = at(title, 10)
    expect(r.ppO2).toBeCloseTo(1.61, 2)
    expect(at(title, 15 - 1e-6).cns).toBeGreaterThan(0.3)
    expect(run(title).finalPlan!.stops.map((st) => st.depth)).toEqual([3])
  })

  test('Prudence P0 / P2 : même plongée, sans palier en P0, palier en P2 dès 16:48', () => {
    const p0 = "Prudence P0 – 20' à 25 m"
    const p2 = "Prudence P2 – 20' à 25 m"
    expect(demo(p0).profile).toEqual(demo(p2).profile)
    expect([settingsOf(p0).gfHigh, settingsOf(p2).gfHigh]).toEqual([0.9, 0.8])
    expect(Math.floor(at(p0, 3).ndl)).toBe(18)
    expect(Math.floor(at(p2, 3).ndl)).toBe(13)
    expect(firstDeco(p0)).toBeNull()
    expect(run(p0).noFlyHours).toBe(12)
    expect(firstDeco(p2)).toBeCloseTo(16.8, 1)
    expect(run(p2).noFlyHours).toBe(24)
  })

  test('GF 10/85 mal réglé : paliers profonds, remontée plus longue, compartiments lents plus chargés', () => {
    const bad = "GF 10/85 mal réglé – 25' à 45 m"
    const good = "GF 50/85 – 25' à 45 m"
    expect(demo(bad).profile).toEqual(demo(good).profile)
    expect([settingsOf(bad).gfHigh, settingsOf(good).gfHigh]).toEqual([0.85, 0.85])
    const [db, dg] = [run(bad), run(good)]
    expect(db.finalPlan!.stops[0].depth).toBe(27)
    expect(dg.finalPlan!.stops[0].depth).toBe(18)
    const end = (d: typeof db) => d.endTime ?? d.totalTime
    expect(end(db) - end(dg)).toBeGreaterThanOrEqual(4)
    // Compartiments lents (8 à 16) plus chargés à la sortie, compartiments rapides (1 à 4) moins chargés
    const tb = at(bad, end(db)).state.tissues
    const tg = at(good, end(dg)).state.tissues
    for (let i = 7; i < 16; i++) expect(tb[i]).toBeGreaterThan(tg[i])
    for (let i = 0; i < 4; i++) expect(tb[i]).toBeLessThan(tg[i])
  })

  test('chaque démonstration a une description pédagogique courte, distincte des autres', () => {
    for (const d of DEMO_SCENARIOS) {
      expect(d.description.length, d.title).toBeGreaterThan(150)
      expect(d.description.length, d.title).toBeLessThan(560)
    }
    expect(new Set(DEMO_SCENARIOS.map((d) => d.description)).size).toBe(DEMO_SCENARIOS.length)
  })

  test('les renvois entre explications sont des liens, réciproques, sans altérer le texte', () => {
    const links = new Map<string, string[]>()
    for (const d of DEMO_SCENARIOS) {
      const parts = descriptionParts(d.description)
      expect(parts.map((x) => x.text).join('')).toBe(d.description)
      links.set(d.title, parts.filter((x) => x.demo).map((x) => x.demo!))
    }
    // Chaque démonstration citée existe et cite en retour celle qui la cite
    for (const [from, targets] of links) for (const to of targets) expect(links.get(to), `${from} → ${to}`).toContain(from)
    expect(links.get("Prudence P2 – 20' à 25 m")).toEqual(["Prudence P0 – 20' à 25 m"])
    // Un mot entre guillemets qui n'est pas une démonstration reste du texte
    expect(descriptionParts('les compartiments «\u00a0lents\u00a0»')).toEqual([{ text: 'les compartiments «\u00a0lents\u00a0»' }])
  })

  test('Tech multigaz : premier palier à 21 m, DTR 25 min avec les gaz, 50 min à l’air seul', () => {
    const title = "Tech multigaz – 20' à 50 m"
    const dive = run(title)
    expect(dive.finalPlan!.stops[0].depth).toBe(21)
    expect(Math.round(dive.finalPlan!.tts)).toBe(25)
    expect(new Set(dive.finalPlan!.stops.map((st) => st.fO2))).toEqual(new Set([0.5, 1]))
    const airOnly = buildDive(demo(title).profile, { ...settingsOf(title), decoGases: [] }, 'computer')
    expect(Math.round(airOnly.finalPlan!.tts)).toBe(50)
    expect(Math.round(at(title, dive.totalTime).cns * 100)).toBe(26)
  })
})

describe('profil vide', () => {
  test("l'ordinateur reste en mode surface d'avant plongée, sans alarme", () => {
    const s = DEFAULT_SETTINGS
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
