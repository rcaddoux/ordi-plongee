/**
 * Température de l'eau (°C) en fonction de la profondeur — profil fictif, à but pédagogique :
 *  - 22 °C de la surface à 22 m ;
 *  - thermocline de 22 à 27 m : chute progressive jusqu'à 16 °C ;
 *  - en dessous, lente décroissance vers 13 °C (environ 13,3 °C à 60 m).
 */
export const SURFACE_TEMP = 22
const THERMOCLINE_TOP = 22
const THERMOCLINE_BOTTOM = 27
const BELOW_THERMOCLINE = 16
const DEEP_TEMP = 13

export function waterTemperature(depth: number): number {
  const d = Math.max(0, depth)
  if (d <= THERMOCLINE_TOP) return SURFACE_TEMP
  if (d <= THERMOCLINE_BOTTOM) {
    // Transition douce (smoothstep) à travers la thermocline
    const x = (d - THERMOCLINE_TOP) / (THERMOCLINE_BOTTOM - THERMOCLINE_TOP)
    return SURFACE_TEMP - (SURFACE_TEMP - BELOW_THERMOCLINE) * x * x * (3 - 2 * x)
  }
  return DEEP_TEMP + (BELOW_THERMOCLINE - DEEP_TEMP) * Math.exp(-(d - THERMOCLINE_BOTTOM) / 15)
}
