import type { ProfileSegment } from '../model/dive'
import type { Scenario } from '../hooks/useScenarios'
import { DEMO_SCENARIOS, demoSetup } from '../model/demos'
import type { ComputerSetup } from '../model/setup'

/** Préfixe des valeurs du menu désignant un scénario de démonstration */
export const DEMO = 'demo:'

export const isDemo = (value: string) => value.startsWith(DEMO)

/** Titre d'un scénario à partir de la valeur du menu */
export const scenarioTitle = (value: string) => (isDemo(value) ? value.slice(DEMO.length) : value)

/** Démonstration désignée par une valeur du menu (undefined pour un profil mémorisé) */
const scenarioDemo = (value: string) =>
  isDemo(value) ? DEMO_SCENARIOS.find((x) => DEMO + x.title === value) : undefined

/** Description pédagogique de la démonstration désignée (undefined pour un profil mémorisé) */
export const scenarioDescription = (value: string) => scenarioDemo(value)?.description

/**
 * Réglages attachés à une valeur du menu : ceux de la démonstration, ou ceux mémorisés avec le profil
 * (null pour un profil mémorisé sans réglages : les réglages en cours s'appliquent).
 */
export function scenarioSetup(value: string, scenarios: Scenario[]): ComputerSetup | null {
  const demo = scenarioDemo(value)
  if (demo) return demoSetup(demo)
  return scenarios.find((x) => x.title === value)?.setup ?? null
}

/** Profil du scénario désigné par une valeur du menu (démonstration ou scénario mémorisé) */
export function scenarioProfile(value: string, scenarios: Scenario[]): ProfileSegment[] | null {
  const sc = isDemo(value) ? scenarioDemo(value) : scenarios.find((x) => x.title === value)
  return sc ? sc.profile.map((sg) => ({ ...sg })) : null
}
