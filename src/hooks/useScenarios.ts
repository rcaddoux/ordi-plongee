import { useCallback, useState } from 'react'
import type { ProfileSegment } from '../model/dive'

export interface Scenario {
  title: string
  profile: ProfileSegment[]
  savedAt: string
}

const KEY = 'ordi-plongee:scenarios'

function read(): Scenario[] {
  try {
    const raw = localStorage.getItem(KEY)
    const list = raw ? (JSON.parse(raw) as Scenario[]) : []
    return Array.isArray(list)
      ? list.filter((sc) => typeof sc?.title === 'string' && Array.isArray(sc.profile) && sc.profile.length)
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
    (title: string, profile: ProfileSegment[]) =>
      update((list) => [
        ...list.filter((sc) => sc.title !== title),
        { title, profile: profile.map((sg) => ({ ...sg })), savedAt: new Date().toISOString() },
      ]),
    [update],
  )
  const remove = useCallback((title: string) => update((list) => list.filter((sc) => sc.title !== title)), [update])

  return { scenarios, save, remove }
}
