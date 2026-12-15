export type DisplayMode = 'loisir' | 'tech'

export type RecPreset = 'P0' | 'P1' | 'P2'

/** Pré-réglages de prudence du mode Loisir (GF bas = GF haut). */
export const REC_PRESETS: Record<RecPreset, { gfLow: number; gfHigh: number; label: string }> = {
  P0: { gfLow: 0.9, gfHigh: 0.9, label: 'Standard' },
  P1: { gfLow: 0.85, gfHigh: 0.85, label: 'Prudent' },
  P2: { gfLow: 0.8, gfHigh: 0.8, label: 'Très prudent' },
}
