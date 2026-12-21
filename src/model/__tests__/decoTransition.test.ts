import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS, type Settings, planAscent } from '../buhlmann'
import { type ProfileSegment, buildDive, readout } from '../dive'
import { DEMO_SCENARIOS, demoSetup } from '../demos'
import { effectiveSettings } from '../modes'

/**
 * Cohérence de l'ordinateur au passage du NDL aux paliers obligatoires : dès que le NDL est nul, un
 * palier obligatoire est affiché, et la DTR ne baisse pas (le palier de sécurité n'est pas perdu).
 */

const seg = (list: [number, number][]): ProfileSegment[] => list.map(([depth, duration]) => ({ depth, duration }))
const STEP = 0.05

const loisir = (preset: 'P0' | 'P1' | 'P2', over: Partial<Settings> = {}) =>
  effectiveSettings({ ...DEFAULT_SETTINGS, ...over }, 'loisir', preset)
const CONFIGS: [string, Settings][] = [
  ['Loisir P0', loisir('P0')],
  ['Loisir P1', loisir('P1')],
  ['Loisir P2', loisir('P2')],
  ['Loisir P1, Nitrox 32', loisir('P1', { fO2: 0.32 })],
  ['Loisir P1, dernier palier à 6 m', loisir('P1', { lastStopDepth: 6 })],
  ['Loisir P1, sans palier de sécurité', loisir('P1', { safetyStop: false })],
  ['Tech GF 30/80', effectiveSettings({ ...DEFAULT_SETTINGS, gfLow: 0.3, gfHigh: 0.8 }, 'tech', 'P1')],
]
const DEPTHS = [18, 25, 30, 35, 40, 50]

/** Plongée carrée : descente à 20 m/min puis fond, assez long pour franchir le NDL */
const square = (depth: number) => seg([[depth, depth / 20], [depth, 40]])

describe('passage du NDL aux paliers obligatoires', () => {
  test.each(CONFIGS)('%s : NDL nul ⇒ palier obligatoire affiché ; GF symétriques : DTR jamais en baisse au fond', (_, s) => {
    for (const depth of DEPTHS) {
      const dive = buildDive(square(depth), s, 'computer', { keepUnfinishedStop: true })
      let prevTts = -Infinity
      for (let t = depth / 20 + STEP; t < dive.bottomEnd; t += STEP) {
        const r = readout(dive, t, s)
        const where = `${depth} m à ${t.toFixed(2)} min`
        if (r.deco) expect(r.nextStop?.kind, where).toBe('deco')
        if (r.ndl === 0) expect(r.deco, where).toBe(true)
        // Au fond, les compartiments se chargent : la DTR ne peut que croître. Pas avec des GF asymétriques :
        // quand le premier palier s'approfondit, le GF interpolé devient plus tolérant aux paliers suivants,
        // et la DTR peut baisser d'une minute (propriété de la méthode, pas un défaut).
        if (s.gfLow === s.gfHigh) expect(r.tts, where).toBeGreaterThanOrEqual(prevTts - 1e-9)
        prevTts = r.tts
      }
    }
  })

  test('démonstrations : NDL nul ⇒ palier obligatoire affiché, à chaque instant du profil saisi', () => {
    for (const d of DEMO_SCENARIOS) {
      const e = demoSetup(d)
      const s = effectiveSettings(e.settings, e.mode, e.recPreset)
      const dive = buildDive(d.profile, s, 'computer', { keepUnfinishedStop: e.mode !== 'tech' })
      for (let t = 0; t < dive.bottomEnd; t += STEP) {
        const r = readout(dive, t, s)
        if (r.phase === 'dive' && r.deco) expect(r.nextStop?.kind, `${d.title} à ${t.toFixed(2)} min`).toBe('deco')
      }
    }
  })

  test('juste après le NDL, le plan garde un palier obligatoire de 1 min et le palier de sécurité', () => {
    const s = loisir('P1')
    const dive = buildDive(square(30), s, 'computer', { keepUnfinishedStop: true })
    // Premier instant où le NDL est nul : le plafond est minuscule et s'efface pendant la remontée
    let t = 1.5
    while (readout(dive, t, s).ndl > 0) t += 0.01
    const r = readout(dive, t, s)
    expect(r.state.ceiling).toBeLessThan(0.5)
    const plan = planAscent(r.state.tissues, r.state.depth, s, r.state.anchor, r.state.fO2)
    expect(plan.stops).toEqual([expect.objectContaining({ depth: 3, time: 1 })])
    expect(plan.segments.filter((sg) => sg.kind === 'safety')).toHaveLength(1)
    // Remontée 30 → 3 m (2,7 min), palier 1 min, palier de sécurité 3 min, 3 → 0 m (0,3 min)
    expect(plan.tts).toBeCloseTo(7, 6)
  })
})
