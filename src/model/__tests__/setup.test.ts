import { describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS } from '../buhlmann'
import { DEFAULT_SETUP, parseSetup } from '../setup'

describe('relecture des réglages enregistrés', () => {
  test('rien ou n’importe quoi : réglages par défaut', () => {
    for (const raw of [undefined, null, 42, 'texte', {}, []]) expect(parseSetup(raw)).toEqual(DEFAULT_SETUP)
  })

  test('réglages complets : relus tels quels', () => {
    const setup = {
      mode: 'tech' as const,
      recPreset: 'P2' as const,
      settings: {
        ...DEFAULT_SETTINGS,
        gfLow: 0.3,
        gfHigh: 0.8,
        fO2: 0.32,
        decoGases: [
          { fO2: 0.5, active: true },
          { fO2: 0.8, active: false },
          { fO2: 1, active: true },
        ],
      },
    }
    expect(parseSetup(JSON.parse(JSON.stringify(setup)))).toEqual(setup)
  })

  test('valeurs invalides ou anciennes : remplacées par défaut, le reste conservé', () => {
    const r = parseSetup({ mode: 'expert', recPreset: 'P9', settings: { fO2: 0.32, decoGases: [{ fO2: 0.5, active: true }] } })
    expect(r.mode).toBe('loisir')
    expect(r.recPreset).toBe('P1')
    expect(r.settings.fO2).toBe(0.32)
    // Ancienne ppO₂ max unique : reprise aussi pour les gaz de décompression
    expect(parseSetup({ settings: { maxPpO2: 1.5 } }).settings).toMatchObject({ maxPpO2: 1.5, maxPpO2Deco: 1.5 })
    // Ancien format (avant le multigaz) : gaz 2 à 4 par défaut
    expect(r.settings.decoGases).toEqual(DEFAULT_SETTINGS.decoGases)
    expect(r.settings.gfHigh).toBe(DEFAULT_SETTINGS.gfHigh)
  })
})
