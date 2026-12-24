import { type ReactNode, useRef, useState } from 'react'
import type { ProfileSegment } from '../model/dive'
import { type SketchPoint, insertVertex, moveVertex, removeVertex, sketchToProfile } from '../model/sketch'
import { fmtMinSec } from '../format'
import { niceTicks, useWidth } from './useWidth'
import { useMediaQuery } from './useMediaQuery'
import type { Scenario } from '../hooks/useScenarios'
import { SaveProfileDialog } from './SaveProfileDialog'

interface Props {
  /** Profil actuel : « Utiliser ce profil » n'est proposé que si le dessin en diffère */
  profile: ProfileSegment[]
  /** Profil dessiné, en cours d'édition (null : le profil actuel est affiché, prêt à être retouché ; [] : zone vierge) */
  draft: ProfileSegment[] | null
  onDraft: (draft: ProfileSegment[] | null) => void
  /** Vitesse de remontée maximale réglée (m/min) : les remontées plus rapides sont en rouge */
  maxAscentRate: number
  /** Remplace le profil par le profil dessiné ou modifié */
  onApply: (profile: ProfileSegment[]) => void
  /** Hauteur de la zone de dessin (px) */
  height?: number
  /** Bouton supplémentaire, à droite des réglages d'échelle */
  extra?: ReactNode
  /** Profils mémorisés (pour signaler un titre déjà pris) et titre proposé */
  scenarios: Scenario[]
  saveTitle: string
  /** Mémorise le profil dessiné ou modifié sous un titre */
  onSave: (title: string, profile: ProfileSegment[]) => void
}

const DEPTHS = [20, 30, 40, 50, 60, 80]
const TIMES = [30, 45, 60, 90, 120]
// Marges minimales : les graduations sont écrites à l'intérieur de la zone de dessin
const M = { top: 1, right: 1, bottom: 1, left: 1 }
/** Rayon de saisie d'un sommet (px) : plus large au doigt */
const HIT = { mouse: 12, touch: 24, mouseLine: 7, touchLine: 14 }
/** Délai maximal entre deux appuis pour un double appui (ms) */
const DOUBLE_TAP_MS = 350

/** Points (temps, profondeur) d'un profil, départ en surface compris. */
function vertices(profile: ProfileSegment[]): [number, number][] {
  const pts: [number, number][] = [[0, 0]]
  let t = 0
  for (const s of profile) {
    t += s.duration
    pts.push([t, s.depth])
  }
  return pts
}

const same = (a: ProfileSegment[], b: ProfileSegment[]) => JSON.stringify(a) === JSON.stringify(b)

/**
 * Plus petite profondeur d'échelle qui contient les profils. Sans profil, 40 m : de la place pour
 * dessiner une plongée courante.
 */
function fitDepth(...lists: ProfileSegment[][]): number {
  const depths = lists.flat().map((s) => s.depth)
  const deepest = depths.length ? Math.max(...depths) : 36
  return DEPTHS.find((d) => d >= deepest * 1.1) ?? DEPTHS[DEPTHS.length - 1]
}

/** Plus petite durée d'échelle qui contient les profils. Sans profil, 60 min. */
function fitTime(...lists: ProfileSegment[][]): number {
  const totals = lists.filter((l) => l.length).map((l) => l.reduce((a, s) => a + s.duration, 0))
  const total = totals.length ? Math.max(...totals) : 57
  return TIMES.find((t) => t >= total * 1.05) ?? TIMES[TIMES.length - 1]
}

/**
 * Zone de dessin du profil :
 *  - tracé à main levée (souris, doigt ou stylet) depuis une zone vide, converti en segments ;
 *  - sommets du profil dessiné déplaçables (glisser), supprimables (double-clic, ou Suppr au clavier),
 *    et ajustables au clavier (flèches).
 * Le profil obtenu est visible en aperçu ; il ne remplace le profil actuel qu'à la validation.
 */
export function SketchPad({
  profile,
  draft,
  onDraft,
  maxAscentRate,
  onApply,
  height = 260,
  extra,
  scenarios,
  saveTitle,
  onSave,
}: Props) {
  // Sans dessin en cours, la zone montre le profil actuel (démonstration, segments…), retouchable
  const work = draft ?? profile
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  // Échelle initiale : la plus petite qui contient le profil actuel et le dessin conservé
  const [maxDepth, setMaxDepth] = useState(() => fitDepth(profile, work))
  const [maxTime, setMaxTime] = useState(() => fitTime(profile, work))
  // Nouveau profil chargé (démonstration, profil mémorisé, segments effacés) pendant que la zone est
  // affichée : l'échelle s'ajuste à ce profil, qu'elle doive s'agrandir ou se réduire. Un profil venant
  // du dessin lui-même (« Utiliser ce profil ») garde l'échelle du dessin.
  const [shownProfile, setShownProfile] = useState(profile)
  if (shownProfile !== profile) {
    setShownProfile(profile)
    if (draft === null) {
      setMaxDepth(fitDepth(profile))
      setMaxTime(fitTime(profile))
    }
  }
  const [stroke, setStroke] = useState<SketchPoint[]>([])
  /** Geste en cours : tracé, ou déplacement du sommet n° `vertex` */
  const [gesture, setGesture] = useState<{ kind: 'draw' } | { kind: 'drag'; vertex: number } | null>(null)
  const [hover, setHover] = useState<number | null>(null)
  /** Survol du tracé à la souris : emplacement du sommet qu'un clic ajouterait */
  const [addHint, setAddHint] = useState<{ t: number; d: number } | null>(null)
  const [saveOpen, setSaveOpen] = useState(false)
  /** Écran tactile : l'aide parle d'appuis plutôt que de clics */
  const coarse = useMediaQuery('(pointer: coarse)')
  /** Gestes d'édition du tracé : pictogramme de l'effet, geste en bref, phrase complète */
  const tips = coarse
    ? [
        { icon: '✥', short: 'glisser', full: 'Glissez un sommet pour le déplacer' },
        { icon: '✕', short: 'double appui', full: 'Touchez un sommet deux fois pour le supprimer' },
        { icon: '＋', short: 'appui sur le tracé', full: 'Touchez le tracé pour ajouter un sommet' },
        { icon: '✎', short: 'zone vide', full: 'Redessinez en partant d’une zone vide' },
      ]
    : [
        { icon: '✥', short: 'glisser', full: 'Glissez un sommet pour le déplacer' },
        { icon: '✕', short: 'double-clic', full: 'Double-cliquez sur un sommet pour le supprimer' },
        { icon: '＋', short: 'clic sur le tracé', full: 'Cliquez sur le tracé pour ajouter un sommet' },
        { icon: '✎', short: 'zone vide', full: 'Redessinez en partant d’une zone vide' },
      ]
  /** Dernier appui sur un sommet au doigt ou au stylet, pour reconnaître le double appui */
  const lastTap = useRef<{ vertex: number; time: number } | null>(null)
  /** Instant du dernier appui non souris (le navigateur peut ensuite émuler un double-clic) */
  const lastTouch = useRef(-Infinity)

  const W = Math.max(260, width)
  const H = height
  const iw = W - M.left - M.right
  const ih = H - M.top - M.bottom
  const depthTicks = niceTicks(maxDepth, 5)
  const timeTicks = niceTicks(maxTime, Math.max(3, Math.floor(iw / 60)))
  const x = (t: number) => M.left + (t / maxTime) * iw
  const y = (d: number) => M.top + (d / maxDepth) * ih

  const toPoint = (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>): SketchPoint => {
    const r = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - r.left) / r.width) * W
    const py = ((e.clientY - r.top) / r.height) * H
    return { t: ((px - M.left) / iw) * maxTime, d: ((py - M.top) / ih) * maxDepth }
  }

  const pts = vertices(work)
  /** Sommet sous le pointeur (le départ en surface n'est pas déplaçable) */
  const hitVertex = (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>, radius: number) => {
    const p = toPoint(e)
    let best: number | null = null
    let dist = radius
    pts.forEach(([t, d], i) => {
      if (i === 0) return
      const dd = Math.hypot(x(t) - x(p.t), y(d) - y(p.d))
      if (dd <= dist) {
        dist = dd
        best = i
      }
    })
    return best
  }
  /** Point du tracé sous le pointeur, entre deux sommets : segment `k` et instant `t` (projection) */
  const hitSegment = (e: React.PointerEvent<SVGSVGElement>, radius: number) => {
    const p = toPoint(e)
    const px = x(p.t)
    const py = y(p.d)
    let best: { k: number; t: number; d: number } | null = null
    let dist = radius
    for (let k = 0; k + 1 < pts.length; k++) {
      const [ax, ay] = [x(pts[k][0]), y(pts[k][1])]
      const [bx, by] = [x(pts[k + 1][0]), y(pts[k + 1][1])]
      const len2 = (bx - ax) ** 2 + (by - ay) ** 2
      const f = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * (bx - ax) + (py - ay) * (by - ay)) / len2)) : 0
      const dd = Math.hypot(px - ax - f * (bx - ax), py - ay - f * (by - ay))
      if (dd <= dist) {
        dist = dd
        const [t0, d0] = pts[k]
        const [t1, d1] = pts[k + 1]
        best = { k, t: t0 + f * (t1 - t0), d: d0 + f * (d1 - d0) }
      }
    }
    return best
  }

  const edit = (next: ProfileSegment[]) => onDraft(next)
  /** Le profil dessiné diffère du profil actuel : il peut être utilisé */
  const changed = draft !== null && draft.length > 0 && !same(draft, profile)

  const path = (list: [number, number][]) =>
    list.map(([t, d], i) => `${i ? 'L' : 'M'}${x(t).toFixed(1)},${y(d).toFixed(1)}`).join('')
  const total = work.reduce((a, s) => a + s.duration, 0)
  const deepest = Math.max(0, ...work.map((s) => s.depth))
  const dragged = gesture?.kind === 'drag' ? gesture.vertex : null
  const active = dragged ?? hover

  const onVertexKey = (i: number) => (e: React.KeyboardEvent) => {
    const [t, d] = pts[i]
    const big = e.shiftKey
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [big ? -1 : -0.1, 0],
      ArrowRight: [big ? 1 : 0.1, 0],
      ArrowUp: [0, big ? -5 : -1],
      ArrowDown: [0, big ? 5 : 1],
    }
    if (moves[e.key]) {
      e.preventDefault()
      const [dt, dd] = moves[e.key]
      edit(moveVertex(work, i, t + dt, d + dd, maxDepth))
    } else if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault()
      edit(removeVertex(work, i))
    } else if (e.key === 'Insert' || e.key === '+') {
      // Ajout d'un sommet au milieu du segment suivant (ou précédent pour le dernier sommet)
      e.preventDefault()
      const k = i < work.length ? i : i - 1
      const inserted = insertVertex(work, k, (pts[k][0] + pts[k + 1][0]) / 2)
      if (inserted) edit(inserted)
    }
  }

  return (
    <div className="sketch">
      <div className="sketch-opts">
        <label title="Profondeur maximale de la zone de dessin">
          Prof. max
          <select
            value={maxDepth}
            onChange={(e) => {
              // Changer d'échelle efface le tracé à main levée (il n'aurait plus la même signification)
              setMaxDepth(Number(e.target.value))
              setStroke([])
            }}
          >
            {DEPTHS.map((d) => (
              <option key={d} value={d}>{d} m</option>
            ))}
          </select>
        </label>
        <label>
          Durée
          <select
            value={maxTime}
            onChange={(e) => {
              setMaxTime(Number(e.target.value))
              setStroke([])
            }}
          >
            {TIMES.map((t) => (
              <option key={t} value={t}>{t} min</option>
            ))}
          </select>
        </label>
        {extra}
      </div>
      <div className="sketch-area" ref={wrapRef}>
        <svg
          width={W}
          height={H}
          className={`sketch-svg${active !== null ? ' sketch-grab' : ''}${addHint ? ' sketch-adding' : ''}${dragged !== null ? ' sketch-grabbing' : ''}`}
          aria-label="Zone de dessin du profil de plongée : profondeur vers le bas, temps vers la droite"
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.preventDefault()
            e.currentTarget.setPointerCapture(e.pointerId)
            const v = hitVertex(e, e.pointerType === 'touch' ? HIT.touch : HIT.mouse)
            if (e.pointerType !== 'mouse') lastTouch.current = e.timeStamp
            if (v !== null) {
              // Double appui (doigt, stylet) : suppression du sommet ; à la souris, c'est le double-clic
              if (e.pointerType !== 'mouse') {
                const prev = lastTap.current
                lastTap.current = { vertex: v, time: e.timeStamp }
                if (prev && prev.vertex === v && e.timeStamp - prev.time < DOUBLE_TAP_MS) {
                  lastTap.current = null
                  edit(removeVertex(work, v))
                  return
                }
              }
              setGesture({ kind: 'drag', vertex: v })
              setStroke([])
              return
            }
            // Appui sur le tracé, entre deux sommets : ajout d'un sommet, aussitôt déplaçable
            const s = hitSegment(e, e.pointerType === 'touch' ? HIT.touchLine : HIT.mouseLine)
            const inserted = s && insertVertex(work, s.k, s.t)
            if (s && inserted) {
              edit(inserted)
              setGesture({ kind: 'drag', vertex: s.k + 1 })
              setAddHint(null)
              setStroke([])
            } else {
              setGesture({ kind: 'draw' })
              setStroke([toPoint(e)])
            }
          }}
          onPointerMove={(e) => {
            if (!gesture) {
              if (e.pointerType === 'mouse') {
                const v = hitVertex(e, HIT.mouse)
                setHover(v)
                const s = v === null ? hitSegment(e, HIT.mouseLine) : null
                setAddHint(s && insertVertex(work, s.k, s.t) ? { t: s.t, d: s.d } : null)
              }
              return
            }
            const p = toPoint(e)
            if (gesture.kind === 'draw') setStroke((s) => [...s, p])
            else edit(moveVertex(work, gesture.vertex, p.t, p.d, maxDepth))
          }}
          onPointerUp={() => {
            // Fin du tracé : conversion en segments, qui deviennent le profil en cours d'édition
            if (gesture?.kind === 'draw') {
              const converted = sketchToProfile(stroke, { maxDepth, maxTime })
              if (converted.length) edit(converted)
              else setStroke([]) // simple clic : rien à convertir
            }
            setGesture(null)
          }}
          onPointerCancel={() => setGesture(null)}
          onPointerLeave={() => {
            setHover(null)
            setAddHint(null)
          }}
          onDoubleClick={(e) => {
            // Double-clic émulé après un double appui tactile : déjà traité au pointerdown
            if (e.timeStamp - lastTouch.current < 800) return
            const v = hitVertex(e, HIT.mouse + 4)
            if (v !== null) edit(removeVertex(work, v))
          }}
        >
          <rect x={M.left} y={M.top} width={iw} height={ih} className="sketch-bg" />
          {depthTicks.map((d) => (
            <line key={`d${d}`} x1={M.left} x2={W - M.right} y1={y(d)} y2={y(d)} className="grid" />
          ))}
          {timeTicks.map((m) => (
            <line key={`t${m}`} x1={x(m)} x2={x(m)} y1={M.top} y2={H - M.bottom} className="grid grid-v" />
          ))}
          {stroke.length > 1 && <path d={path(stroke.map((p) => [p.t, p.d]))} className="sketch-stroke" />}
          {gesture?.kind !== 'draw' && work.length > 0 && (
            <>
              <path d={path(pts)} className="sketch-result" />
              {pts.slice(1).map(([t, d], i) => {
                const [t0, d0] = pts[i]
                const fast = (d0 - d) / (t - t0) > maxAscentRate + 1e-6
                return fast ? (
                  <line key={`f${i}`} x1={x(t0)} y1={y(d0)} x2={x(t)} y2={y(d)} className="sketch-fast" />
                ) : null
              })}
            </>
          )}
          {/* Graduations écrites dans la zone, au-dessus du tracé (halo) mais sous les sommets */}
          <g className="sketch-axis">
            {depthTicks.map((d) => (
              <text key={`d${d}`} x={M.left + 5} y={d === 0 ? y(d) + 13 : y(d) - 4} className="axis-text">{d} m</text>
            ))}
            {timeTicks.filter((m) => m > 0).map((m) => {
              const edge = x(m) > W - M.right - 14
              return (
                <text key={`t${m}`} x={edge ? x(m) - 4 : x(m)} y={H - M.bottom - 6} textAnchor={edge ? 'end' : 'middle'} className="axis-text">{m}'</text>
              )
            })}
          </g>
          {gesture?.kind !== 'draw' && work.length > 0 && (
            <>
              {pts.map(([t, d], i) =>
                i === 0 ? (
                  <circle key={i} cx={x(t)} cy={y(d)} r={3} className="sketch-vertex sketch-vertex-fixed" />
                ) : (
                  <circle
                    key={i}
                    cx={x(t)}
                    cy={y(d)}
                    r={active === i ? 6.5 : 5}
                    className={`sketch-vertex sketch-vertex-edit${active === i ? ' on' : ''}`}
                    tabIndex={0}
                    role="button"
                    aria-label={`Sommet ${i} : ${d} m à ${fmtMinSec(t)}. Flèches pour déplacer, Suppr pour supprimer, Inser pour ajouter un sommet après.`}
                    onKeyDown={onVertexKey(i)}
                    onFocus={() => setHover(i)}
                    onBlur={() => setHover(null)}
                  />
                ),
              )}
              {addHint && !gesture && (
                <g className="sketch-add" pointerEvents="none">
                  <circle cx={x(addHint.t)} cy={y(addHint.d)} r={6} />
                  <path d={`M${x(addHint.t) - 3},${y(addHint.d)}h6M${x(addHint.t)},${y(addHint.d) - 3}v6`} />
                </g>
              )}
              {active !== null && pts[active] && (
                <text
                  x={Math.min(x(pts[active][0]) + 10, W - M.right - 4)}
                  y={Math.max(y(pts[active][1]) - 10, M.top + 12)}
                  textAnchor={x(pts[active][0]) + 90 > W - M.right ? 'end' : 'start'}
                  className="sketch-tip"
                >
                  {pts[active][1]} m · {fmtMinSec(pts[active][0])}
                </text>
              )}
            </>
          )}
          {work.length === 0 && stroke.length === 0 && (
            <text x={M.left + iw / 2} y={M.top + ih / 2 - 14} textAnchor="middle" className="sketch-hint">
              <tspan x={M.left + iw / 2}>Dessinez le profil de gauche à droite,</tspan>
              <tspan x={M.left + iw / 2} dy="1.3em">en partant de la surface</tspan>
              <tspan x={M.left + iw / 2} dy="1.6em" className="sketch-hint-small">
                converti en segments au lever {coarse ? 'du doigt' : 'de la souris'}
              </tspan>
            </text>
          )}
        </svg>
      </div>
      {/* Gestes d'édition, une fois un profil tracé (avant, la consigne est dans la zone de dessin) : une ligne
          de pictogrammes, la phrase complète en infobulle et pour les lecteurs d'écran */}
      {work.length > 0 && (
        <p className="sketch-tips" aria-label={tips.map((g) => g.full).join(' ; ')}>
          {tips.map((g) => (
            <span key={g.icon} className="sketch-gesture" title={g.full} aria-hidden="true">
              <span className="sketch-gesture-icon">{g.icon}</span>
              {g.short}
            </span>
          ))}
        </p>
      )}
      <div className="sketch-foot">
        <span className="sketch-summary" aria-live="polite">
          {work.length > 0
            ? `${work.length} segment${work.length > 1 ? 's' : ''} · ${fmtMinSec(total)} · ${deepest} m max${
                work[work.length - 1].depth > 0 ? ' · remontée par l’ordinateur' : ''
              }`
            : ''}
        </span>
        <div className="sketch-actions">
          <button
            type="button"
            className="btn"
            disabled={work.length === 0 && stroke.length === 0}
            onClick={() => {
              setStroke([])
              onDraft([])
            }}
          >
            Effacer
          </button>
          <button type="button" className="btn" disabled={work.length === 0} onClick={() => setSaveOpen(true)}>
            Mémoriser
          </button>
          <button type="button" className="btn btn-primary" disabled={!changed} onClick={() => onApply(work)}>
            Utiliser ce profil
          </button>
        </div>
      </div>
      <SaveProfileDialog
        open={saveOpen}
        initialTitle={saveTitle}
        scenarios={scenarios}
        onCancel={() => setSaveOpen(false)}
        onSave={(title) => {
          setSaveOpen(false)
          onSave(title, work)
        }}
      />
    </div>
  )
}
