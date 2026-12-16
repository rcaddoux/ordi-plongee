import { createContext, useContext } from 'react'

/** Ouvre le mode d'emploi, éventuellement sur une section (id d'un élément du guide). */
export const HelpContext = createContext<(section?: string) => void>(() => {})

export const useHelp = () => useContext(HelpContext)
