import { describe, expect, test } from 'vitest'
import { waterTemperature } from '../temperature'

describe("température de l'eau", () => {
  test('22 °C de la surface à 22 m', () => {
    for (const d of [0, 5, 15, 22]) expect(waterTemperature(d)).toBe(22)
  })

  test('chute dans la thermocline, puis décroissance lente', () => {
    expect(waterTemperature(24.5)).toBeCloseTo(19, 5)
    expect(waterTemperature(27)).toBeCloseTo(16, 5)
    expect(waterTemperature(60)).toBeGreaterThan(13)
    expect(waterTemperature(60)).toBeLessThan(14)
  })

  test('décroissante avec la profondeur et continue', () => {
    let prev = waterTemperature(0)
    for (let d = 0.1; d <= 100; d += 0.1) {
      const v = waterTemperature(d)
      expect(v).toBeLessThanOrEqual(prev + 1e-12)
      expect(prev - v).toBeLessThan(0.2)
      prev = v
    }
  })
})
