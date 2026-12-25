import { DEFAULT_SETTINGS, type Settings } from './buhlmann'
import { type DisplayMode, REC_PRESETS, type RecPreset } from './modes'

/** Réglages complets de l'ordinateur : mode, prudence (Loisir) et réglages de calcul. */
export interface ComputerSetup {
  mode: DisplayMode
  recPreset: RecPreset
  settings: Settings
}

/** Réglages par défaut : Loisir, prudence P1, réglages de calcul par défaut. */
export const DEFAULT_SETUP: ComputerSetup = { mode: 'loisir', recPreset: 'P1', settings: DEFAULT_SETTINGS }

/**
 * Relecture de réglages enregistrés (navigateur, profils mémorisés) : valeurs manquantes ou invalides
 * remplacées par les réglages par défaut, pour rester compatible avec les anciennes versions.
 */
export function parseSetup(raw: unknown): ComputerSetup {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<{ mode: unknown; recPreset: unknown; settings: Partial<Settings> }>
  const s = v.settings && typeof v.settings === 'object' ? v.settings : {}
  return {
    mode: v.mode === 'tech' ? 'tech' : 'loisir',
    recPreset: typeof v.recPreset === 'string' && v.recPreset in REC_PRESETS ? (v.recPreset as RecPreset) : 'P1',
    settings: {
      ...DEFAULT_SETTINGS,
      ...s,
      // Réglages d'avant la ppO₂ max de décompression : la valeur unique d'alors valait pour tous les gaz
      maxPpO2Deco: s.maxPpO2Deco ?? s.maxPpO2 ?? DEFAULT_SETTINGS.maxPpO2Deco,
      // Réglages d'avant le multigaz : gaz 2 à 4 par défaut
      decoGases:
        Array.isArray(s.decoGases) && s.decoGases.length === DEFAULT_SETTINGS.decoGases.length
          ? s.decoGases
          : DEFAULT_SETTINGS.decoGases,
      safetyStopTime: DEFAULT_SETTINGS.safetyStopTime,
    },
  }
}
