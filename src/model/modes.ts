import type { Settings } from './buhlmann'

export type DisplayMode = 'loisir' | 'tech'

export type RecPreset = 'P0' | 'P1' | 'P2'

/** Pré-réglages de prudence du mode Loisir (GF bas = GF haut). */
export const REC_PRESETS: Record<RecPreset, { gfLow: number; gfHigh: number; label: string }> = {
  P0: { gfLow: 0.9, gfHigh: 0.9, label: 'Standard' },
  P1: { gfLow: 0.85, gfHigh: 0.85, label: 'Prudent' },
  P2: { gfLow: 0.8, gfHigh: 0.8, label: 'Très prudent' },
}

/**
 * Réglages réellement utilisés par l'ordinateur : en mode Loisir, les GF viennent du pré-réglage de
 * prudence et seul le gaz 1 est utilisé (les gaz 2 à 4 du mode Tech sont ignorés) ; en mode Tech, les
 * réglages tels quels.
 */
export function effectiveSettings(settings: Settings, mode: DisplayMode, recPreset: RecPreset): Settings {
  if (mode === 'tech') return settings
  const { gfLow, gfHigh } = REC_PRESETS[recPreset]
  return { ...settings, gfLow, gfHigh, decoGases: [] }
}
