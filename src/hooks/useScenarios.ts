import { useCallback, useState } from 'react'
import type { ProfileSegment } from '../model/dive'
import { type ComputerSetup, parseSetup } from '../model/setup'

export interface Scenario {
  title: string
  profile: ProfileSegment[]
  /**
   * Réglages de l'ordinateur au moment de la mémorisation, appliqués le temps du profil quand on le
   * charge. Absents des profils mémorisés avant cette fonction : les réglages en cours s'appliquent.
   */
  setup?: ComputerSetup
  savedAt: string
}

const KEY = 'ordi-plongee:scenarios'

function read(): Scenario[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as Scenario[]) : []
    return Array.isArray(list)
      ? list
          .filter((sc) => typeof sc?.title === 'string' && Array.isArray(sc.profile) && sc.profile.length)
          .map((sc) => (sc.setup ? { ...sc, setup: parseSetup(sc.setup) } : sc))
      : []
  } catch {
    return []
  }
}

function write(list: Scenario[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list))
  } catch {
    // stockage indisponible : les scénarios restent en mémoire pour la session
  }
}

/** Scénarios (profils titrés) mémorisés dans le navigateur. */
export function useScenarios() {
  const [scenarios, setScenarios] = useState<Scenario[]>(read)

  const update = useCallback((fn: (list: Scenario[]) => Scenario[]) => {
    setScenarios((cur) => {
      const next = fn(cur).sort((a, b) => a.title.localeCompare(b.title, 'fr'))
      write(next)
      return next
    })
  }, [])

  const save = useCallback(
    (title: string, profile: ProfileSegment[], setup: ComputerSetup) =>
      update((list) => [
        ...list.filter((sc) => sc.title !== title),
        {
          title,
          profile: profile.map((sg) => ({ ...sg })),
          setup: structuredClone(setup),
          savedAt: new Date().toISOString(),
        },
      ]),
    [update],
  )
  const remove = useCallback((title: string) => update((list) => list.filter((sc) => sc.title !== title)), [update])

  return { scenarios, save, remove }
}
