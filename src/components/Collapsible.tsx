import type { ReactNode } from 'react'
import { HelpButton } from './HelpButton'

/** Titre de pavé cliquable qui replie ou déplie son contenu. */
export function PanelTitle({
  collapsed,
  onToggle,
  children,
  level = 'h3',
  help,
  helpLabel,
}: {
  collapsed: boolean
  onToggle: () => void
  children: ReactNode
  /** Niveau du titre (h3 pour les graphiques, h2 pour les pavés de la colonne de gauche) */
  level?: 'h2' | 'h3'
  /** Section du mode d'emploi liée au pavé (affiche un bouton « ? ») */
  help?: string
  /** Nom du pavé pour l'infobulle du bouton « ? » (par défaut : le titre s'il est textuel) */
  helpLabel?: string
}) {
  const Heading = level
  return (
    <Heading className="panel-title">
      <button className="collapse-btn" aria-expanded={!collapsed} onClick={onToggle}>
        <span className={`chev ${collapsed ? 'chev-closed' : ''}`} aria-hidden="true">
          ▾
        </span>
        {children}
      </button>
      {help && <HelpButton section={help} label={helpLabel ?? (typeof children === 'string' ? children : 'ce pavé')} />}
    </Heading>
  )
}
