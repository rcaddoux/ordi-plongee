import type { ProfileSegment } from '../model/dive'
import type { Scenario } from '../hooks/useScenarios'
import { DEMO_SCENARIOS } from '../model/demos'

/** Préfixe des valeurs du menu désignant un scénario de démonstration */
export const DEMO = 'demo:'

export const isDemo = (value: string) => value.startsWith(DEMO)

/** Titre d'un scénario à partir de la valeur du menu */
export const scenarioTitle = (value: string) => (isDemo(value) ? value.slice(DEMO.length) : value)

/** Profil du scénario désigné par une valeur du menu (démonstration ou scénario mémorisé) */
export function scenarioProfile(value: string, scenarios: Scenario[]): ProfileSegment[] | null {
  const sc = isDemo(value)
    ? DEMO_SCENARIOS.find((x) => DEMO + x.title === value)
    : scenarios.find((x) => x.title === value)
  return sc ? sc.profile.map((sg) => ({ ...sg })) : null
}
