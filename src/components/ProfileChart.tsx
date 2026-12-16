import { type ReactNode, useMemo, useRef, useState } from 'react'
import type { Dive } from '../model/dive'
import { fmtMinSec } from '../format'
import { niceTicks, useWidth } from './useWidth'
import { PanelTitle } from './Collapsible'
import { useCollapsed } from './useCollapsed'

interface Props {
  dive: Dive
  t: number
  onSeek: (t: number) => void
  /** Mode Tech : une infraction ne verrouille pas l'ordinateur */
  tech: boolean
  /** Commandes de lecture affichées sous le graphique */
  children?: ReactNode
}

const H = 260
const M = { top: 16, right: 14, bottom: 30, left: 40 }

export function ProfileChart({ dive, t, onSeek, tech, children }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const [collapsed, toggle] = useCollapsed()
  const [hover, setHover] = useState<number | null>(null)
  const dragging = useRef(false)

  const W = Math.max(280, width)
  const iw = W - M.left - M.right
  const ih = H - M.top - M.bottom
  const maxT = Math.max(1, dive.totalTime)
  const maxD = Math.max(5, Math.ceil((dive.maxDepth * 1.1) / 5) * 5)
  const x = (v: number) => M.left + (v / maxT) * iw
  const y = (d: number) => M.top + (d / maxD) * ih

  const { profilePath, ceilingArea, ceilingLine } = useMemo(() => {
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
    return { profilePath, ceilingArea: area, ceilingLine: line }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dive, W])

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
  const plannedStart = dive.segments.find((sg) => sg.planned)?.t0
  const sampleAt = (tt: number) =>
    dive.samples[Math.min(dive.samples.length - 1, Math.max(0, Math.round(tt / 0.1)))]

  const cur = sampleAt(t)
  const hov = hover !== null ? sampleAt(hover) : null

  const toTime = (clientX: number, el: SVGSVGElement) => {
    const rect = el.getBoundingClientRect()
    const px = ((clientX - rect.left) / rect.width) * W
    return Math.min(maxT, Math.max(0, ((px - M.left) / iw) * maxT))
  }

  return (
    <div className="chart" ref={wrapRef}>
      <div className="chart-head">
        <PanelTitle collapsed={collapsed} onToggle={toggle} help="guide-visualisation">Visualisation de la plongée</PanelTitle>
        {!collapsed && (
        <div className="legend">
          <span className="legend-item">
            <i className="sw sw-line" style={{ background: 'var(--series-1)' }} /> Profondeur
          </span>
          <span className="legend-item">
            <i className="sw sw-area" style={{ background: 'var(--series-2)' }} /> Plafond (zone interdite)
          </span>
        </div>
        )}
      </div>
      {!collapsed && (
        <>
      <svg
        width={W}
        height={H}
        className="chart-svg"
        role="img"
        aria-label="Profil de plongée : profondeur en fonction du temps, avec le plafond de décompression"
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
        <path d={profilePath} fill="none" stroke="var(--series-1)" strokeWidth={2} strokeLinejoin="round" />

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
          <div><i className="sw sw-line" style={{ background: 'var(--series-1)' }} /> {hov.depth.toFixed(1)} m</div>
          <div><i className="sw sw-area" style={{ background: 'var(--series-2)' }} /> plafond {hov.ceiling > 0 ? `${hov.ceiling.toFixed(1)} m` : '—'}</div>
          <div className="tt-hint">cliquer pour s'y placer</div>
        </div>
      )}
        </>
      )}
      {children}
    </div>
  )
}
