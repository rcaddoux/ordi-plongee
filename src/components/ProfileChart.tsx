import { type ReactNode, useMemo, useRef, useState } from 'react'
import type { Dive } from '../model/dive'
import { gasLabel } from '../model/buhlmann'
import { type DiveErrors, type ReferenceAscent, referenceDepthAt } from '../model/reference'
import { fmtMinSec, fmtNum } from '../format'
import { niceTicks, useWidth } from './useWidth'
import { PanelTitle } from './Collapsible'
import { useCollapsed } from './useCollapsed'

interface Props {
  dive: Dive
  t: number
  onSeek: (t: number) => void
  /** Mode Tech : une infraction ne verrouille pas l'ordinateur */
  tech: boolean
  /** Protocole de référence (remontée proposée au départ du fond), si le plongeur gère sa remontée */
  reference: ReferenceAscent | null
  /** Erreurs de procédure à surligner sur le profil */
  errors: DiveErrors
  /** Commandes de lecture affichées sous le graphique */
  children?: ReactNode
  /** Fenêtre discrète posée sur le graphique (description de la démonstration) */
  note?: ReactNode
  /** Bouton « Explications » de l'en-tête (démonstration chargée) ; masqué, sans changer la ligne, quand la fenêtre est ouverte */
  noteButton?: { open: boolean; onOpen: () => void }
  /** Bas du pavé : plongées successives (affiché aussi sans profil, pour garder la série accessible) */
  footer?: ReactNode
}

const H = 260
const M = { top: 16, right: 14, bottom: 30, left: 40 }

export function ProfileChart({ dive, t, onSeek, tech, reference, errors, children, note, noteButton, footer }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const [collapsed, toggle] = useCollapsed()
  const [hover, setHover] = useState<number | null>(null)
  const [showRef, setShowRef] = useState(true)
  const dragging = useRef(false)
  const ref = showRef ? reference : null
  /** Aucun profil défini : le graphique laisse place à une invitation */
  const empty = dive.maxDepth <= 0

  const W = Math.max(280, width)
  const iw = W - M.left - M.right
  const ih = H - M.top - M.bottom
  const maxT = Math.max(1, dive.totalTime, reference?.points.at(-1)?.[0] ?? 0)
  const maxD = Math.max(5, Math.ceil((dive.maxDepth * 1.1) / 5) * 5)
  const x = (v: number) => M.left + (v / maxT) * iw
  const y = (d: number) => M.top + (d / maxD) * ih

  const { profilePath, ceilingArea, ceilingLine, errorPath, refPath } = useMemo(() => {
    const pts = dive.segments.flatMap((sg, i) =>
      i === 0 ? [[sg.t0, sg.d0], [sg.t1, sg.d1]] : [[sg.t1, sg.d1]],
    )
    const profilePath = pts.map(([tt, d], i) => `${i ? 'L' : 'M'}${x(tt).toFixed(1)},${y(d).toFixed(1)}`).join('')
    // Plafond : zones contiguës où il est > 0
    let area = ''
    let line = ''
    let run: { t: number; c: number }[] = []
    const flush = () => {
      if (run.length > 1) {
        const top = run.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.c).toFixed(1)}`).join('')
        line += top
        area += `M${x(run[0].t).toFixed(1)},${y(0)}` + top.replace(/^M/, 'L') + `L${x(run[run.length - 1].t).toFixed(1)},${y(0)}Z`
      }
      run = []
    }
    for (const sm of dive.samples) {
      if (sm.ceiling > 0) run.push({ t: sm.t, c: sm.ceiling })
      else flush()
    }
    flush()
    // Erreurs de procédure : remontées trop rapides et passages au-dessus du plafond
    const seg = (t0: number, d0: number, t1: number, d1: number) =>
      `M${x(t0).toFixed(1)},${y(d0).toFixed(1)}L${x(t1).toFixed(1)},${y(d1).toFixed(1)}`
    let errorPath = errors.fastAscents.map((sg) => seg(sg.t0, sg.d0, sg.t1, sg.d1)).join('')
    for (const r of errors.aboveCeiling) {
      const pts = dive.samples.filter((sm) => sm.t >= r.t0 - 1e-9 && sm.t <= r.t1 + 1e-9)
      if (pts.length === 1) pts.push(pts[0])
      errorPath += pts.map((sm, i) => `${i ? 'L' : 'M'}${x(sm.t).toFixed(1)},${y(sm.depth).toFixed(1)}`).join('')
    }
    const refPath = reference
      ? reference.points.map(([tt, d], i) => `${i ? 'L' : 'M'}${x(tt).toFixed(1)},${y(d).toFixed(1)}`).join('')
      : ''
    return { profilePath, ceilingArea: area, ceilingLine: line, errorPath, refPath }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dive, W, reference, errors, maxT])

  // Étiquettes de paliers, sans chevauchement (on garde la première de chaque groupe)
  const stopLabels: typeof dive.segments = []
  let lastX = -Infinity
  for (const sg of dive.segments) {
    if (sg.kind !== 'stop' && sg.kind !== 'safety') continue
    const cx = x((sg.t0 + sg.t1) / 2)
    if (cx - lastX < 46) continue
    stopLabels.push(sg)
    lastX = cx
  }
  // Changements de gaz (mode Tech, plusieurs gaz actifs) : point sur la courbe et nom du nouveau gaz
  const gasSwitches = dive.segments.filter(
    (sg, i) => i > 0 && sg.kind !== 'surface' && sg.fO2 !== dive.segments[i - 1].fO2,
  )
  // Paliers du protocole de référence (en retrait, sous la courbe en pointillés)
  const refLabels: { t: number; depth: number; time: number }[] = []
  if (ref) {
    let lastRef = -Infinity
    let tt = ref.t0
    for (const p of ref.plan.segments) {
      const mid = tt + p.duration / 2
      tt += p.duration
      if (p.kind !== 'stop' && p.kind !== 'safety') continue
      if (x(mid) - lastRef < 46) continue
      // Palier déjà étiqueté sur le profil réel au même endroit : inutile de le répéter
      if (stopLabels.some((sg) => sg.d0 === p.d0 && Math.abs(x((sg.t0 + sg.t1) / 2) - x(mid)) < 46)) continue
      refLabels.push({ t: mid, depth: p.d0, time: p.duration })
      lastRef = x(mid)
    }
  }
  const hasErrors = errors.fastAscents.length > 0 || errors.aboveCeiling.length > 0
  const plannedStart = dive.segments.find((sg) => sg.planned)?.t0
  const sampleAt = (tt: number) =>
    dive.samples[Math.min(dive.samples.length - 1, Math.max(0, Math.round(tt / 0.1)))]

  const cur = sampleAt(t)
  const hov = hover !== null ? sampleAt(hover) : null
  const hovRef = ref && hover !== null ? referenceDepthAt(ref, hover) : null
  const hovFast = hover !== null && errors.fastAscents.some((sg) => hover >= sg.t0 && hover < sg.t1)
  const hovAbove = hover !== null && errors.aboveCeiling.some((r) => hover >= r.t0 - 0.05 && hover <= r.t1 + 0.05)

  const toTime = (clientX: number, el: SVGSVGElement) => {
    const rect = el.getBoundingClientRect()
    const px = ((clientX - rect.left) / rect.width) * W
    return Math.min(maxT, Math.max(0, ((px - M.left) / iw) * maxT))
  }

  return (
    <div className="chart" ref={wrapRef}>
      <div className="chart-head">
        <PanelTitle collapsed={collapsed} onToggle={toggle} help="guide-visualisation">Visualisation de la plongée</PanelTitle>
        {!collapsed && !empty && noteButton && (
          <button
            type="button"
            className={`demo-note-open${noteButton.open ? ' is-hidden' : ''}`}
            onClick={noteButton.onOpen}
            title="Afficher l'explication de la démonstration"
            aria-hidden={noteButton.open || undefined}
            tabIndex={noteButton.open ? -1 : undefined}
          >
            Explications
          </button>
        )}
        {!collapsed && !empty && (
        <div className="legend">
          <span className="legend-item">
            <i className="sw sw-line" style={{ background: 'var(--series-1)' }} /> {reference ? 'Profil réel' : 'Profondeur'}
          </span>
          <span className="legend-item">
            <i className="sw sw-area" style={{ background: 'var(--series-2)' }} /> Plafond (zone interdite)
          </span>
          {reference && (
            <button
              type="button"
              className={`legend-item legend-toggle ${showRef ? '' : 'legend-off'}`}
              aria-pressed={showRef}
              title={showRef ? 'Masquer le protocole de référence' : 'Afficher le protocole de référence'}
              onClick={() => setShowRef((v) => !v)}
            >
              <i className="sw sw-ref" /> Protocole de référence
            </button>
          )}
          {hasErrors && (
            <span className="legend-item">
              <i className="sw sw-line" style={{ background: 'var(--critical)' }} /> Erreur de procédure
            </span>
          )}
        </div>
        )}
      </div>
      {!collapsed && empty && (
        <div className="chart-empty" style={{ minHeight: H }}>
          <p className="chart-empty-title">Aucun profil de plongée</p>
          <p>
            Dessinez le profil ou saisissez ses segments dans le pavé « Profil de plongée », ou chargez un profil
            mémorisé ou une démonstration avec le bouton ⏏ de l'ordinateur.
          </p>
        </div>
      )}
      {!collapsed && !empty && (
        <>
      <svg
        width={W}
        height={H}
        className="chart-svg"
        role="img"
        aria-label={`Profil de plongée : profondeur en fonction du temps, avec le plafond de décompression${reference ? ' et le protocole de référence' : ''}${hasErrors ? ', erreurs de procédure surlignées en rouge' : ''}`}
        onPointerDown={(e) => {
          dragging.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
          onSeek(toTime(e.clientX, e.currentTarget))
        }}
        onPointerMove={(e) => {
          const tt = toTime(e.clientX, e.currentTarget)
          setHover(tt)
          if (dragging.current) onSeek(tt)
        }}
        onPointerUp={() => (dragging.current = false)}
        onPointerLeave={() => setHover(null)}
      >
        {/* zones : remontée calculée et surface */}
        {plannedStart !== undefined && (
          <rect x={x(plannedStart)} y={M.top} width={x(dive.surfaceTime) - x(plannedStart)} height={ih} className="band" />
        )}
        <rect x={x(dive.surfaceTime)} y={M.top} width={x(maxT) - x(dive.surfaceTime)} height={ih} className="band band-surface" />
        <text x={x(dive.surfaceTime) + 4} y={H - M.bottom - 6} className="axis-text">surface</text>

        {niceTicks(maxD, 5).map((d) => (
          <g key={`d${d}`}>
            <line x1={M.left} x2={W - M.right} y1={y(d)} y2={y(d)} className="grid" />
            <text x={M.left - 6} y={y(d) + 4} textAnchor="end" className="axis-text">{d} m</text>
          </g>
        ))}
        {niceTicks(maxT, Math.max(3, Math.floor(iw / 70))).map((m) => (
          <text key={`t${m}`} x={x(m)} y={H - 10} textAnchor={x(m) > W - M.right - 14 ? 'end' : 'middle'} className="axis-text">{m}'</text>
        ))}

        <path d={ceilingArea} fill="var(--series-2)" opacity={0.22} />
        <path d={ceilingLine} fill="none" stroke="var(--series-2)" strokeWidth={2} />
        {ref && <path d={refPath} className="ref-path" />}
        <path d={profilePath} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" />
        {hasErrors && <path d={errorPath} className="error-path" />}
        {ref && (
          <circle cx={x(ref.t0)} cy={y(ref.depth)} r={3.5} className="ref-start">
            <title>Départ de la remontée finale</title>
          </circle>
        )}
        {refLabels.map((l, i) => (
          <text key={`r${i}`} x={x(l.t)} y={y(l.depth) + 16} textAnchor="middle" className="stop-label ref-label">
            {l.depth}m·{Math.round(l.time)}'
          </text>
        ))}

        {gasSwitches.map((sg, i) => (
          <g key={`g${i}`} className="gas-switch" pointerEvents="none">
            <circle cx={x(sg.t0)} cy={y(sg.d0)} r={3.5} />
            <text x={x(sg.t0) - 6} y={y(sg.d0) - 7} textAnchor="end">
              {gasLabel(sg.fO2)}
            </text>
          </g>
        ))}

        {stopLabels.map((sg, i) => (
          <text key={i} x={x((sg.t0 + sg.t1) / 2)} y={y(sg.d0) + 16} textAnchor="middle" className="stop-label">
            {sg.d0}m·{Math.round(sg.t1 - sg.t0)}'
          </text>
        ))}

        {dive.sosTime !== null && (
          <g>
            <line x1={x(dive.sosTime)} x2={x(dive.sosTime)} y1={M.top} y2={H - M.bottom} className="sos-line" />
            <text x={x(dive.sosTime) + 4} y={M.top + 12} className="sos-text">{tech ? 'INFRACTION' : 'SOS'}</text>
          </g>
        )}

        {/* curseur */}
        <line x1={x(t)} x2={x(t)} y1={M.top} y2={H - M.bottom} className="cursor" />
        <circle cx={x(t)} cy={y(cur.depth)} r={5} fill="var(--series-1)" stroke="var(--surface-1)" strokeWidth={2} />

        {hov && hover !== null && (
          <g pointerEvents="none">
            <line x1={x(hover)} x2={x(hover)} y1={M.top} y2={H - M.bottom} className="crosshair" />
          </g>
        )}
      </svg>
      {hov && hover !== null && (
        <div
          className="tooltip"
          style={{ left: Math.min(W - 150, Math.max(0, x(hover) + 10)), top: 40 }}
        >
          <div className="tt-title">{fmtMinSec(hov.t)}</div>
          <div><i className="sw sw-line" style={{ background: 'var(--series-1)' }} /> {fmtNum(hov.depth, 1)} m</div>
          <div><i className="sw sw-area" style={{ background: 'var(--series-2)' }} /> plafond {hov.ceiling > 0 ? `${fmtNum(hov.ceiling, 1)} m` : '—'}</div>
          {hovRef !== null && <div><i className="sw sw-ref" /> référence {fmtNum(hovRef, 1)} m</div>}
          {hovFast && <div className="tt-error">⚠ remontée trop rapide</div>}
          {hovAbove && <div className="tt-error">⚠ au-dessus du plafond</div>}
          <div className="tt-hint">cliquer pour s'y placer</div>
        </div>
      )}
        </>
      )}
      {!empty && children}
      {!collapsed && footer && <div className="chart-footer">{footer}</div>}
      {!collapsed && !empty && note}
    </div>
  )
}
