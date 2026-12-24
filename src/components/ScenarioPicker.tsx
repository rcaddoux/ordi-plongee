import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Scenario } from '../hooks/useScenarios'
import { DEMO_SCENARIOS, isAdvancedDemo } from '../model/demos'
import { ConfirmDialog } from './ConfirmDialog'
import { DEMO } from './scenarioValue'
import { ProfileThumb } from './ProfileThumb'
import { useMediaQuery } from './useMediaQuery'
import { GasBadge } from './GasBadge'
import { type DiveSource, diveGases } from './seriesState'
import type { ProfileSegment } from '../model/dive'

interface Props {
  scenarios: Scenario[]
  selected: string
  onSelect: (value: string) => void
  onDelete: (title: string) => void
  /** Profils avec leur gaz (démonstrations et profils mémorisés), pour le badge de gaz de chaque ligne */
  sources: DiveSource[]
  /** Interface avancée : toutes les démonstrations ; sinon, sans celles du mode Tech */
  advanced: boolean
}

function TrashIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      width="15"
      height="15"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6" />
      <path d="M10 11v6M14 11v6" />
    </svg>
  )
}

/** Icône « charger » façon magnétoscope (éjection / chargement de cassette : ⏏) */
function LoadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="currentColor">
      <path d="M12 3.5 21 14H3z" />
      <rect x="3" y="17" width="18" height="3.5" rx="0.5" />
    </svg>
  )
}

/**
 * Bouton « Charger un profil » (⏏) du boîtier (même style que lecture / pause) et sa liste des profils
 * (démonstrations et profils mémorisés, avec vignette). Liste sur mesure : chaque profil mémorisé a sa corbeille, avec confirmation dans une fenêtre modale.
 * Clavier : ↑ / ↓ pour parcourir, Entrée pour charger, Suppr pour supprimer, Échap pour fermer.
 * Sur mobile, la liste s'ouvre dans une fenêtre en plein écran (défilement fiable au doigt, fermeture par ✕).
 */
export function ScenarioPicker({ scenarios, selected, onSelect, onDelete, sources, advanced }: Props) {
  const demos = advanced ? DEMO_SCENARIOS : DEMO_SCENARIOS.filter((d) => !isAdvancedDemo(d))
  const gasFor = (title: string, demo: boolean) => sources.find((x) => x.title === title && x.demo === demo)?.gas
  const [open, setOpen] = useState(false)
  const [toDelete, setToDelete] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const mobile = useMediaQuery('(max-width: 820px)')

  // Mobile : la liste est une fenêtre modale en plein écran
  useEffect(() => {
    const d = dialogRef.current
    if (!d) return
    if (open && mobile && !d.open) d.showModal()
    if ((!open || !mobile) && d.open) d.close()
  }, [open, mobile])

  // Ordinateur : fermeture au clic en dehors de la liste déroulante
  useEffect(() => {
    if (!open || mobile) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    return () => document.removeEventListener('pointerdown', onDown)
  }, [open, mobile])

  // À l'ouverture : focus sur le profil choisi (ou le premier)
  useEffect(() => {
    if (!open) return
    const items = [...(listRef.current?.querySelectorAll<HTMLButtonElement>('.picker-item') ?? [])]
    ;(items.find((b) => b.dataset.value === selected) ?? items[0])?.focus()
  }, [open, selected, mobile])

  /** Fermeture au clavier (Échap) : le focus revient sur le bouton */
  // Ordinateur : la liste s'ouvre en dessous ou au-dessus du boîtier, du côté où elle a le plus de place
  const POP_MAX = 440
  const GAP = 10
  const [place, setPlace] = useState<{ up: boolean; maxH: number }>({ up: false, maxH: POP_MAX })
  useLayoutEffect(() => {
    if (!open || mobile) return
    const update = () => {
      const ctrl = btnRef.current?.closest('.computer-controls')
      const list = listRef.current
      if (!ctrl || !list) return
      const r = ctrl.getBoundingClientRect()
      // Agrandissement de l'ordinateur (plein écran) : les places mesurées à l'écran sont ramenées à
      // l'échelle de la liste, qui est agrandie avec lui
      const k = ctrl instanceof HTMLElement && ctrl.offsetWidth ? r.width / ctrl.offsetWidth : 1
      // Place disponible pour la zone qui défile : écart, cadre et marge intérieure de l'enveloppe, marge d'écran
      const chrome = GAP + 10 + 8
      const below = (window.innerHeight - r.bottom) / k - chrome
      const above = r.top / k - chrome
      const want = Math.min(POP_MAX, list.scrollHeight)
      const up = below < want && above > below
      setPlace({ up, maxH: Math.max(120, Math.min(want, up ? above : below)) })
    }
    update()
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, { passive: true })
    return () => {
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update)
    }
  }, [open, mobile, scenarios.length])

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
        e.key === 'Home'
          ? 0
          : e.key === 'End'
            ? items.length - 1
            : e.key === 'ArrowDown'
              ? Math.min(items.length - 1, k + 1)
              : Math.max(0, k - 1)
      items[n]?.focus()
    }
  }

  const item = (value: string, title: string, profile: ProfileSegment[], deletable: boolean, description?: string) => {
    const gas = gasFor(title, !deletable)
    return (
      <li key={value} className={`picker-row ${value === selected ? 'on' : ''}`}>
        <button
          type="button"
          className="picker-item"
          data-value={value}
          title={description}
          aria-current={value === selected ? 'true' : undefined}
          onClick={() => choose(value)}
        >
          <ProfileThumb profile={profile} />
          <span className="picker-item-title">{title}</span>
          {gas && <GasBadge gases={diveGases(gas, true)} className="picker-item-gas" />}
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
  }

  const list = (
    <>
      <div className="picker-group">Démonstrations</div>
      <ul>{demos.map((sc) => item(DEMO + sc.title, sc.title, sc.profile, false, sc.description))}</ul>
      <div className="picker-group">Mes profils</div>
      {scenarios.length > 0 ? (
        <ul>{scenarios.map((sc) => item(sc.title, sc.title, sc.profile, true))}</ul>
      ) : (
        <p className="picker-empty">Aucun profil mémorisé : utilisez « Mémoriser » sous le tableau des segments.</p>
      )}
    </>
  )

  return (
    <div className="computer-scenarios" ref={rootRef}>
      <button
        type="button"
        ref={btnRef}
        className="hw-btn"
        aria-haspopup="true"
        aria-expanded={open}
        aria-label="Charger un profil"
        title="Charger un profil"
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && !open) {
            e.preventDefault()
            setOpen(true)
          }
        }}
      >
        <LoadIcon />
      </button>
      {open && !mobile && (
        // Enveloppe arrondie qui rogne son contenu ; la zone qui défile est en retrait des bords
        <div className={`picker-pop ${place.up ? 'picker-up' : ''}`} onKeyDown={onListKey}>
          <div className="picker-scroll" ref={listRef} style={{ maxHeight: place.maxH }}>
            {list}
          </div>
        </div>
      )}
      <dialog ref={dialogRef} className="modal modal-picker" aria-labelledby="picker-title" onClose={() => setOpen(false)}>
        <div className="modal-head">
          <h2 id="picker-title">Charger un profil</h2>
          <button type="button" className="icon-btn" onClick={close} aria-label="Fermer">
            ✕
          </button>
        </div>
        {open && mobile && (
          <div className="picker-sheet" ref={listRef} onKeyDown={onListKey}>
            {list}
          </div>
        )}
      </dialog>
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
