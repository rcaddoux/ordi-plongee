import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, initialTissues, noDecoLimit, planAscent, schreiner, updateTissues } from '../buhlmann'
import { type ProfileSegment, buildDive, desaturationStart, readout } from '../dive'

/** Descente à 20 m/min puis palier jusqu'à `bottom` min de plongée par niveau. */
const lv = (...levels: [number, number][]): ProfileSegment[] => {
  let d = 0
  return levels.flatMap(([depth, dur]) => {
    const tr = Math.abs(depth - d) / (depth > d ? 20 : 10)
    d = depth
    return [{ depth, duration: tr }, { depth, duration: dur }]
  })
}

const s100 = { ...DEFAULT_SETTINGS, gfLow: 1, gfHigh: 1, safetyStop: false }

describe('Schreiner', () => {
  it('se réduit à Haldane quand R = 0', () => {
    const k = Math.log(2) / 10
    expect(schreiner(1, 3, 0, k, 10)).toBeCloseTo(2, 6)
  })
  it('donne le même résultat en un ou plusieurs pas', () => {
    const t0 = initialTissues(DEFAULT_SETTINGS)
    const a = updateTissues(t0, 0, 40, 2, DEFAULT_SETTINGS)
    const b = updateTissues(updateTissues(t0, 0, 20, 1, DEFAULT_SETTINGS), 20, 40, 1, DEFAULT_SETTINGS)
    a.forEach((v, i) => expect(v).toBeCloseTo(b[i], 9))
  })
})

describe('NDL et paliers', () => {
  it('affiche des NDL plausibles (air, GF 100/100)', () => {
    for (const d of [12, 18, 24, 30, 40]) {
      let t = initialTissues(s100)
      t = updateTissues(t, 0, d, d / 20, s100)
      console.log(`NDL ${d} m GF100:`, noDecoLimit(t, d, s100).toFixed(1))
    }
  })
  it('planifie des paliers pour 40 m / 25 min GF 30/85', () => {
    const s = { ...DEFAULT_SETTINGS, gfLow: 0.3, gfHigh: 0.85 }
    const dive = buildDive(lv([40, 25]), s, 'computer')
    console.log(dive.finalPlan?.stops, 'TTS', dive.finalPlan?.tts.toFixed(1))
    expect(dive.finalPlan?.needsDeco).toBe(true)
    const r = readout(dive, dive.bottomEnd - 1, s)
    console.log('readout fin de fond', r.deco, r.nextStop, r.tts.toFixed(1), r.state.ceiling.toFixed(1))
    const mid = readout(dive, dive.bottomEnd + 5, s)
    console.log('readout remontée', mid.state.depth.toFixed(1), mid.nextStop, mid.tts.toFixed(1))
  })
  it('plongée sans palier 20 m / 30 min', () => {
    const dive = buildDive(lv([20, 30]), DEFAULT_SETTINGS, 'computer')
    const r = readout(dive, 10, DEFAULT_SETTINGS)
    console.log('NDL à 10 min:', r.ndl.toFixed(1), 'plan', dive.finalPlan?.segments)
    expect(dive.finalPlan?.needsDeco).toBe(false)
  })
  it('plan 50 m / 20 min GF 100/100 vs 30/70', () => {
    for (const [lo, hi] of [[1, 1], [0.3, 0.7]]) {
      const s = { ...DEFAULT_SETTINGS, gfLow: lo, gfHigh: hi }
      let t = updateTissues(initialTissues(s), 0, 50, 2.5, s)
      t = updateTissues(t, 50, 50, 17.5, s)
      const p = planAscent(t, 50, s)
      console.log(`GF ${lo}/${hi}`, p.stops.map((x) => `${x.depth}m:${x.time}`).join(' '), 'TTS', p.tts.toFixed(1))
    }
  })
})

describe('Mode SOS', () => {
  it("se déclenche après 3 min cumulées au-dessus du plafond (remontée directe d'une plongée à paliers)", () => {
    const dive = buildDive(lv([40, 25]), DEFAULT_SETTINGS, 'direct')
    expect(dive.sosTime).not.toBeNull()
    const before = readout(dive, dive.sosTime! - 0.5, DEFAULT_SETTINGS)
    const after = readout(dive, dive.sosTime! + 0.1, DEFAULT_SETTINGS)
    expect(before.sos).toBe(false)
    expect(after.sos).toBe(true)
    expect(after.violationTime).toBeGreaterThan(3)
    console.log('SOS à', dive.sosTime?.toFixed(1), 'surface à', dive.surfaceTime.toFixed(1))
  })
  it("ne se déclenche pas quand on suit l'ordinateur", () => {
    for (const levels of [lv([40, 25]), lv([50, 20]), lv([35, 12], [20, 15], [12, 15])]) {
      const dive = buildDive(levels, DEFAULT_SETTINGS, 'computer')
      expect(dive.sosTime).toBeNull()
    }
  })
})

describe('Fin de plongée', () => {
  it("n'est pas terminée tant que des paliers restent dus en surface", () => {
    const dive = buildDive(lv([40, 25]), DEFAULT_SETTINGS, 'direct')
    const r = readout(dive, dive.surfaceTime + 1, DEFAULT_SETTINGS)
    expect(r.phase).toBe('dive')
    expect(r.ceilingViolation).toBe(true)
    expect(dive.endTime === null || dive.endTime > dive.surfaceTime + 1).toBe(true)
  })
  it("est terminée dès la sortie quand on a suivi l'ordinateur", () => {
    const dive = buildDive(lv([40, 25]), DEFAULT_SETTINGS, 'computer')
    expect(dive.endTime).toBeCloseTo(dive.surfaceTime, 0)
    expect(readout(dive, dive.surfaceTime + 1, DEFAULT_SETTINGS).phase).toBe('dive')
    expect(readout(dive, dive.surfaceTime + 1, DEFAULT_SETTINGS).surfaceSince).toBeCloseTo(1, 6)
    const surf = readout(dive, dive.surfaceTime + 2.5, DEFAULT_SETTINGS)
    expect(surf.phase).toBe('surface')
    expect(dive.noFlyHours).toBe(24)
    expect(surf.noFlyRemaining).toBeCloseTo(24 * 60 - 2.5, 6)
  })
})

describe('Profil par segments', () => {
  it('déduit descente, palier et remontée des segments saisis', () => {
    const dive = buildDive(
      [
        { depth: 30, duration: 3 },
        { depth: 30, duration: 10 },
        { depth: 15, duration: 3 },
        { depth: 15, duration: 5 },
        { depth: 0, duration: 3 },
      ],
      DEFAULT_SETTINGS,
      'direct',
    )
    expect(dive.segments.slice(0, 5).map((s) => s.kind)).toEqual(['descent', 'bottom', 'ascent', 'bottom', 'ascent'])
    expect(dive.surfaceTime).toBeCloseTo(24, 6)
    expect(readout(dive, 1.5, DEFAULT_SETTINGS).state.depth).toBeCloseTo(15, 6)
    expect(readout(dive, 14, DEFAULT_SETTINGS).state.verticalSpeed).toBeCloseTo(5, 6)
  })
})

describe('SOS remontée rapide', () => {
  const S = DEFAULT_SETTINGS
  it('se déclenche au-delà de 20 m/min sur 15 m entre 20 m et la surface', () => {
    // 25 m/min de 20 m à 0 m : 15 m franchis à 5 m de profondeur
    const dive = buildDive([{ depth: 20, duration: 1 }, { depth: 20, duration: 5 }, { depth: 0, duration: 0.8 }], S, 'computer')
    expect(dive.sosReason).toBe('fast-ascent')
    expect(readout(dive, dive.sosTime!, S).state.depth).toBeCloseTo(5, 0)
  })
  it("transmet la cause de l'infraction à l'affichage, en mode surface aussi", () => {
    const dive = buildDive([{ depth: 20, duration: 1 }, { depth: 20, duration: 5 }, { depth: 0, duration: 0.8 }], S, 'computer')
    expect(readout(dive, dive.sosTime! - 0.2, S).sosReason).toBeNull()
    const surf = readout(dive, dive.endTime! + 5, S)
    expect(surf.phase).toBe('surface')
    expect(surf.sos).toBe(true)
    expect(surf.sosReason).toBe('fast-ascent')
    expect(dive.noFlyHours).toBe(24)
  })
  it('ne se déclenche pas à 20 m/min tout juste', () => {
    const dive = buildDive([{ depth: 20, duration: 1 }, { depth: 20, duration: 5 }, { depth: 0, duration: 1 }], S, 'computer')
    expect(dive.sosTime).toBeNull()
  })
  it('ne compte que la distance entre 20 m et la surface', () => {
    // 40 → 10 m à 30 m/min : seuls 10 m sont dans la zone, puis remontée lente
    const dive = buildDive(
      [{ depth: 40, duration: 2 }, { depth: 40, duration: 3 }, { depth: 10, duration: 1 }, { depth: 0, duration: 2 }],
      S,
      'computer',
    )
    expect(dive.sosReason).not.toBe('fast-ascent')
  })
})

describe('Mode surface', () => {
  it("s'affiche avant la plongée et 2 min après une plongée sans palier (no fly 12 h)", () => {
    const dive = buildDive(lv([18, 20]), DEFAULT_SETTINGS, 'computer')
    expect(readout(dive, 0, DEFAULT_SETTINGS).phase).toBe('pre')
    expect(dive.noFlyHours).toBe(12)
    expect(readout(dive, dive.endTime! + 1.9, DEFAULT_SETTINGS).phase).toBe('dive')
    expect(readout(dive, dive.endTime! + 2, DEFAULT_SETTINGS).phase).toBe('surface')
  })
})

describe('Palier de sécurité dans une plongée avec paliers', () => {
  const seq = (dive: ReturnType<typeof buildDive>) =>
    dive.finalPlan!.segments.filter((sg) => sg.kind === 'stop' || sg.kind === 'safety').map((sg) => `${sg.kind}@${sg.d0}:${sg.duration}`)
  it("s'ajoute à 3 m après le palier obligatoire de 3 m", () => {
    const dive = buildDive(lv([40, 25]), DEFAULT_SETTINGS, 'computer')
    const order = seq(dive)
    console.log(order.join('  '))
    expect(order.at(-1)).toMatch(/^safety@3:3/)
    expect(order.at(-2)).toMatch(/^stop@3/)
    expect(dive.sosTime).toBeNull()
  })
  it('se fait à 6 m, après le palier obligatoire, quand le dernier palier est à 6 m', () => {
    const dive = buildDive(lv([40, 25]), { ...DEFAULT_SETTINGS, lastStopDepth: 6 }, 'computer')
    const order = seq(dive)
    expect(order.at(-1)).toMatch(/^safety@6:3/)
    expect(order.at(-2)).toMatch(/^stop@6/)
  })
  it('se fait à 6 m sans palier obligatoire quand le dernier palier est à 6 m', () => {
    const dive = buildDive(lv([20, 20]), { ...DEFAULT_SETTINGS, lastStopDepth: 6 }, 'computer')
    expect(seq(dive)).toEqual(['safety@6:3'])
  })
  it("est absent quand l'option est désactivée", () => {
    const dive = buildDive(lv([40, 25]), { ...DEFAULT_SETTINGS, safetyStop: false }, 'computer')
    expect(seq(dive).some((x) => x.startsWith('safety'))).toBe(false)
  })
  it('se fait à 3 m pour une plongée sans palier obligatoire', () => {
    const dive = buildDive(lv([20, 20]), DEFAULT_SETTINGS, 'computer')
    expect(seq(dive)).toEqual(['safety@3:3'])
  })
})


describe('Palier commencé', () => {
  const S = DEFAULT_SETTINGS
  const descent = [{ depth: 40, duration: 2 }, { depth: 40, duration: 23 }, { depth: 9, duration: 3.1 }, { depth: 9, duration: 2 }]
  it("doit être fait jusqu'au bout avant d'annoncer le suivant", () => {
    const dive = buildDive([...descent, { depth: 6, duration: 0.3 }, { depth: 6, duration: 10 }], S, 'computer')
    // Arrivée au palier de 6 m à 30,4 min : 7 min annoncées, décomptées jusqu'au bout
    const mid = readout(dive, 35, S)
    expect(mid.nextStop).toMatchObject({ kind: 'deco', depth: 6, atStop: true })
    expect(mid.nextStop!.time).toBeCloseTo(2.4, 0)
    const after = readout(dive, 37.6, S)
    expect(after.nextStop).toMatchObject({ depth: 3, atStop: false })
  })
  it('reste exigé, avec une alarme, quand on le quitte trop tôt', () => {
    const dive = buildDive([...descent, { depth: 6, duration: 0.3 }, { depth: 6, duration: 4 }, { depth: 3, duration: 0.3 }, { depth: 3, duration: 22 }, { depth: 0, duration: 0.3 }], S, 'computer')
    const r = readout(dive, 35, S)
    expect(r.state.depth).toBeCloseTo(3, 1)
    expect(r.nextStop).toMatchObject({ depth: 6, atStop: false })
    expect(r.ceilingViolation).toBe(true)
    expect(r.unfinishedStop).toBe(6)
    expect(r.violationTime).toBeGreaterThan(0)
  })
})

describe('Palier non terminé, mode Loisir', () => {
  const S = DEFAULT_SETTINGS
  const early = [
    { depth: 40, duration: 2 }, { depth: 40, duration: 23 }, { depth: 9, duration: 3.1 }, { depth: 9, duration: 2 },
    { depth: 6, duration: 0.3 }, { depth: 6, duration: 4 }, { depth: 3, duration: 0.3 }, { depth: 3, duration: 22 }, { depth: 0, duration: 0.3 },
  ]
  it("reste affiché à la place du suivant, même quand les tissus le permettent", () => {
    const tech = buildDive(early, S, 'computer')
    const loisir = buildDive(early, S, 'computer', { keepUnfinishedStop: true })
    // 2 min après avoir quitté le palier de 6 m : le mode Tech l'a abandonné, pas le mode Loisir
    expect(readout(tech, 36.5, S).nextStop).toMatchObject({ depth: 3 })
    const r = readout(loisir, 36.5, S)
    expect(r.nextStop).toMatchObject({ depth: 6, atStop: false })
    expect(r.unfinishedStop).toBe(6)
    expect(r.stops[0].depth).toBe(6) // le palier de 3 m ne vient qu'après
    // Au-delà de 3 min au-dessus du palier : infraction (SOS en Loisir)
    expect(loisir.sosReason).toBe('ceiling')
    expect(tech.sosTime).toBeNull()
  })
  it('se termine quand le plongeur y redescend', () => {
    const back = [...early.slice(0, 7), { depth: 3, duration: 1 }, { depth: 6, duration: 0.3 }, { depth: 6, duration: 5 }]
    const dive = buildDive(back, S, 'computer', { keepUnfinishedStop: true })
    // Quitté avec ~3 min restantes, de retour à 6 m vers 35,6 min : terminé vers 38,6 min
    expect(readout(dive, 37, S).nextStop).toMatchObject({ depth: 6, atStop: true })
    expect(readout(dive, 39.2, S).nextStop).toMatchObject({ depth: 3, atStop: false })
    expect(dive.sosTime).toBeNull()
  })
})

describe('Profondeur du premier palier affichée', () => {
  it("ne fait que s'approfondir au fond, puis remonter pendant la remontée (GF asymétriques)", () => {
    for (const [gfLow, gfHigh] of [[0.3, 0.85], [0.3, 0.7], [0.2, 0.85], [0.5, 0.8]]) {
      const S = { ...DEFAULT_SETTINGS, gfLow, gfHigh }
      const dive = buildDive([{ depth: 60, duration: 2 }, { depth: 60, duration: 10 }], S, 'computer')
      const depths = (t0: number, t1: number) => {
        const out: number[] = []
        for (let t = t0; t <= t1; t += 0.1) {
          const ns = readout(dive, t, S).nextStop
          if (ns?.kind === 'deco') out.push(ns.depth)
        }
        return out
      }
      const bottom = depths(0, dive.bottomEnd)
      const ascent = depths(dive.bottomEnd, dive.surfaceTime)
      bottom.forEach((d, i) => i && expect(d).toBeGreaterThanOrEqual(bottom[i - 1]))
      ascent.forEach((d, i) => i && expect(d).toBeLessThanOrEqual(ascent[i - 1]))
    }
  })
})

describe('Phase de désaturation', () => {
  const S = DEFAULT_SETTINGS
  it("commence à la fin du fond quand l'ordinateur gère la remontée", () => {
    const dive = buildDive([{ depth: 40, duration: 2 }, { depth: 40, duration: 20 }], S, 'computer')
    expect(desaturationStart(dive)).toBeCloseTo(22, 1)
  })
  it('inclut les paliers et niveaux intermédiaires saisis, après la dernière descente', () => {
    const dive = buildDive(
      [{ depth: 30, duration: 2 }, { depth: 30, duration: 10 }, { depth: 15, duration: 2 }, { depth: 20, duration: 1 }, { depth: 20, duration: 5 }, { depth: 10, duration: 2 }, { depth: 10, duration: 5 }],
      S,
      'computer',
    )
    expect(desaturationStart(dive)).toBeCloseTo(20, 1)
  })
})
