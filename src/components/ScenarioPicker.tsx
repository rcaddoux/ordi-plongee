import { useEffect, useRef, useState } from 'react'
import type { Scenario } from '../hooks/useScenarios'
import { DEMO_SCENARIOS } from '../model/demos'
import { ConfirmDialog } from './ConfirmDialog'
import { DEMO } from './scenarioValue'
import { ProfileThumb } from './ProfileThumb'
import type { ProfileSegment } from '../model/dive'

interface Props {
  scenarios: Scenario[]
  selected: string
  onSelect: (value: string) => void
  onDelete: (title: string) => void
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  )
}

function OpenIcon() {
  return (
    <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 14l1.45-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.55 6a2 2 0 0 1-1.94 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.93a2 2 0 0 1 1.66.9l.82 1.2a2 2 0 0 0 1.66.9H18a2 2 0 0 1 2 2v2" />
    </svg>
  )
}

/**
 * Bouton « Ouvrir un profil » du boîtier (même style que lecture / pause) et sa liste des profils
 * (démonstrations et profils mémorisés, avec vignette). Liste sur mesure : chaque profil mémorisé a sa corbeille, avec confirmation dans une fenêtre modale.
 * Clavier : ↑ / ↓ pour parcourir, Entrée pour charger, Suppr pour supprimer, Échap pour fermer.
 */
export function ScenarioPicker({ scenarios, selected, onSelect, onDelete }: Props) {
  const [open, setOpen] = useState(false)
  const [toDelete, setToDelete] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  // Fermeture au clic en dehors
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open])

  // À l'ouverture : focus sur le profil choisi (ou le premier)
  useEffect(() => {
    if (!open) return
    const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('.picker-item') ?? [])]
    ;(items.find((b) => b.dataset.value === selected) ?? items[0])?.focus()
  }, [open, selected])

  /** Fermeture au clavier (Échap) : le focus revient sur le bouton */
  const close = () => {
    setOpen(false)
    btnRef.current?.focus()
  }
  const choose = (v: string) => {
    onSelect(v)
    setOpen(false)
  }

  const onListKey = (e: React.KeyboardEvent) => {
    const focused = document.activeElement as HTMLElement | null
    if (e.key === 'Escape') {
      e.preventDefault()
      close()
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && focused?.classList.contains('picker-item')) {
      // Suppr : supprime le profil mémorisé qui a le focus (les démonstrations ne se suppriment pas)
      const v = focused.dataset.value ?? ''
      if (scenarios.some((sc) => sc.title === v)) {
        e.preventDefault()
        setToDelete(v)
      }
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault()
      const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('.picker-item') ?? [])]
      const k = items.indexOf(document.activeElement as HTMLButtonElement)
      const n =
        e.key === 'Home' ? 0
        : e.key === 'End' ? items.length - 1
        : e.key === 'ArrowDown' ? Math.min(items.length - 1, k + 1)
        : Math.max(0, k - 1)
      items[n]?.focus()
    }
  }

  const item = (value: string, title: string, profile: ProfileSegment[], deletable: boolean) => (
    <li key={value} className={`picker-row ${value === selected ? 'on' : ''}`}>
      <button
        type="button"
        className="picker-item"
        data-value={value}
        aria-current={value === selected ? 'true' : undefined}
        onClick={() => choose(value)}
      >
        <ProfileThumb profile={profile} />
        <span className="picker-item-title">{title}</span>
      </button>
      {deletable && (
        <button
          type="button"
          className="picker-del"
          aria-label={`Supprimer le profil « ${title} »`}
          title="Supprimer ce profil"
          onClick={() => setToDelete(title)}
        >
          <TrashIcon />
        </button>
      )}
    </li>
  )

  return (
    <div className="computer-scenarios" ref={rootRef}>
      <button
        type="button"
        ref={btnRef}
        className="hw-btn"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label="Ouvrir un profil"
        title="Ouvrir un profil"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        <OpenIcon />
      </button>
      {open && (
        <div className="picker-pop" ref={listRef} onKeyDown={onListKey}>
          <div className="picker-group">Démonstrations</div>
          <ul>{DEMO_SCENARIOS.map((sc) => item(DEMO + sc.title, sc.title, sc.profile, false))}</ul>
          <div className="picker-group">Mes profils</div>
          {scenarios.length > 0 ? (
            <ul>{scenarios.map((sc) => item(sc.title, sc.title, sc.profile, true))}</ul>
          ) : (
            <p className="picker-empty">Aucun profil mémorisé : utilisez « Mémoriser » sous le tableau des segments.</p>
          )}
        </div>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        title="Supprimer le profil"
        confirmLabel="Supprimer"
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) onDelete(toDelete)
          setToDelete(null)
          setOpen(false)
        }}
      >
        Supprimer définitivement le profil mémorisé « {toDelete} » ?
      </ConfirmDialog>
    </div>
  )
}
