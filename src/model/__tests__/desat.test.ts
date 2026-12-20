import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS, desaturationTime, initialTissues } from '../buhlmann'
import { type ProfileSegment, buildDive, readout } from '../dive'

const prof = (depth: number, bottom: number): ProfileSegment[] => [
  { depth, duration: depth / 20 },
  { depth, duration: bottom },
]

describe('Temps de désaturation', () => {
  it('est nul avant la plongée', () => {
    expect(desaturationTime(initialTissues(DEFAULT_SETTINGS), DEFAULT_SETTINGS)).toBe(0)
  })
  it('est de l’ordre de la journée après une plongée loisir et décroît en surface', () => {
    const dive = buildDive(prof(30, 25), DEFAULT_SETTINGS, 'computer')
    const a = readout(dive, dive.endTime! + 3, DEFAULT_SETTINGS)
    const b = readout(dive, dive.endTime! + 13, DEFAULT_SETTINGS)
    expect(a.desat).toBeGreaterThan(8 * 60)
    expect(a.desat).toBeLessThan(48 * 60)
    expect(b.desat).toBeLessThan(a.desat)
  })
  it('augmente avec la durée de la plongée', () => {
    const short = buildDive(prof(20, 20), DEFAULT_SETTINGS, 'computer')
    const long = buildDive(prof(20, 60), DEFAULT_SETTINGS, 'computer')
    const d = (dv: typeof short) => readout(dv, dv.endTime! + 3, DEFAULT_SETTINGS).desat
    expect(d(long)).toBeGreaterThan(d(short))
  })
})
