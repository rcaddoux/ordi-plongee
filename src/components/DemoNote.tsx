import { useRef } from 'react'
import { descriptionParts } from '../model/demos'

/** Position de la fenêtre dans le graphique (px, depuis le coin haut gauche) ; null : centrée */
export type NotePos = { x: number; y: number } | null

interface Props {
  title: string
  text: string
  pos: NotePos
  onMove: (pos: NotePos) => void
  onClose: () => void
  /** Charge la démonstration citée dans l'explication (titre complet) */
  onOpenDemo: (title: string) => void
}

/**
 * Explication d'une démonstration : fenêtre discrète posée sur « Visualisation de la plongée »,
 * déplaçable en la tirant par son titre, fermable.
 */
export function DemoNote({ title, text, pos, onMove, onClose, onOpenDemo }: Props) {
  const ref = useRef<HTMLElement>(null)
  const drag = useRef<{ dx: number; dy: number } | null>(null)

  const onPointerDown = (e: React.PointerEvent) => {
    const box = ref.current
    const parent = box?.offsetParent as HTMLElement | null
    if (!box || !parent || (e.target as HTMLElement).closest('button')) return
    const r = box.getBoundingClientRect()
    drag.current = { dx: e.clientX - r.left, dy: e.clientY - r.top }
    e.currentTarget.setPointerCapture(e.pointerId)
    e.preventDefault()
  }
  const onPointerMove = (e: React.PointerEvent) => {
    const box = ref.current
    const parent = box?.offsetParent as HTMLElement | null
    if (!drag.current || !box || !parent) return
    const p = parent.getBoundingClientRect()
    // La fenêtre reste entière dans le pavé
    const x = Math.min(Math.max(0, e.clientX - p.left - drag.current.dx), p.width - box.offsetWidth)
    const y = Math.min(Math.max(0, e.clientY - p.top - drag.current.dy), p.height - box.offsetHeight)
    onMove({ x: Math.round(x), y: Math.round(y) })
  }
  const onPointerUp = () => {
    drag.current = null
  }

  return (
    <aside
      ref={ref}
      className="demo-note"
      aria-label="Explication de la démonstration"
      style={pos ? { left: pos.x, top: pos.y, transform: 'none' } : undefined}
    >
      <div
        className="demo-note-head"
        title="Tirer pour déplacer"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <p className="demo-note-title">{title}</p>
        <button type="button" className="demo-note-close" onClick={onClose} aria-label="Fermer l'explication" title="Fermer">
          ✕
        </button>
      </div>
      <p>
        {descriptionParts(text).map((part, i) =>
          part.demo ? (
            <button
              key={i}
              type="button"
              className="demo-note-link"
              onClick={() => onOpenDemo(part.demo!)}
              title={`Charger la démonstration « ${part.demo} »`}
            >
              {part.text}
            </button>
          ) : (
            part.text
          ),
        )}
      </p>
    </aside>
  )
}
