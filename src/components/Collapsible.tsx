import type { ReactNode } from 'react'

/** Titre de pavé cliquable qui replie ou déplie son contenu. */
export function PanelTitle({
  collapsed,
  onToggle,
  children,
  level = 'h3',
}: {
  collapsed: boolean
  onToggle: () => void
  children: ReactNode
  /** Niveau du titre (h3 pour les graphiques, h2 pour les pavés de la colonne de gauche) */
  level?: 'h2' | 'h3'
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
    </Heading>
  )
}
