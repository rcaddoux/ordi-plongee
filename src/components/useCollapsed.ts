import { useState } from 'react'

/** Affichage mobile : les pavés graphiques sont repliés par défaut. */
const MOBILE_QUERY = '(max-width: 820px)'

/** État replié d'un pavé : replié par défaut en affichage mobile, déplié sinon. */
export function useCollapsed() {
  const [collapsed, setCollapsed] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches,
  )
  return [collapsed, () => setCollapsed((c) => !c)] as const
}
