import type { ComputerReadout, Dive } from '../model/dive'

/** Résumé court du protocole de remontée, affiché dans l'étiquette de l'onglet « Remontée ». */
export function ascentSummary(r: ComputerReadout, dive: Dive, tech: boolean): string {
  if (dive.maxDepth <= 0) return 'aucun profil'
  if (r.sos && !tech) return 'SOS'
  const plan = dive.finalPlan
  if (!plan) return 'en surface'
  if (plan.stops.length === 0) return 'sans palier'
  return `DTR ${Math.round(plan.tts)}'`
}
