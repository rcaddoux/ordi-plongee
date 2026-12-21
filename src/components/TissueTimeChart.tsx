import { useMemo, useRef, useState } from 'react'
import { ZHL16C } from '../model/zhl16c'
import { type Settings, inspiredN2, withGas } from '../model/buhlmann'
import type { Dive } from '../model/dive'
import { fmtMinSec, fmtNum } from '../format'
import { niceTicks, useWidth } from './useWidth'
import { PanelTitle } from './Collapsible'
import { useCollapsed } from './useCollapsed'
import { rampColor } from './colors'

interface Props {
  dive: Dive
  t: number
  s: Settings
  onSeek: (t: number) => void
}

const H = 280
const M = { top: 14, right: 14, bottom: 30, left: 44 }

/** Charge en azote des 16 compartiments au cours de la plongée. */
export function TissueTimeChart({ dive, t, s, onSeek }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const [collapsed, toggle] = useCollapsed()
  const [hover, setHover] = useState<{ t: number; i: number } | null>(null)
  const dragging = useRef(false)

  const W = Math.max(280, width)
  const iw = W - M.left - M.right
  const ih = H - M.top - M.bottom
  const maxT = Math.max(1, dive.totalTime)
  const all = dive.samples.flatMap((sm) => sm.tissues)
  const maxP = Math.max(...all, ...dive.samples.map((sm) => inspiredN2(sm.depth, withGas(s, sm.fO2)))) * 1.05
  const minP = Math.max(0, Math.floor(Math.min(...all) * 2) / 2)
  const x = (v: number) => M.left + (v / maxT) * iw
  const y = (p: number) => M.top + ih - ((p - minP) / (maxP - minP)) * ih

  const { paths, inspired } = useMemo(() => {
    const paths = ZHL16C.map((_, i) =>
      dive.samples.map((sm, k) => `${k ? 'L' : 'M'}${x(sm.t).toFixed(1)},${y(sm.tissues[i]).toFixed(1)}`).join(''),
    )
    const inspired = dive.samples
      .map((sm, k) => `${k ? 'L' : 'M'}${x(sm.t).toFixed(1)},${y(Math.max(minP, inspiredN2(sm.depth, withGas(s, sm.fO2)))).toFixed(1)}`)
      .join('')
    return { paths, inspired }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dive, s, W, maxP, minP])

  const sampleAt = (tt: number) =>
    dive.samples[Math.min(dive.samples.length - 1, Math.max(0, Math.round(tt / 0.1)))]
  const cur = sampleAt(t)

  const pointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    const py = ((e.clientY - rect.top) / rect.height) * H
    const tt = Math.min(maxT, Math.max(0, ((px - M.left) / iw) * maxT))
    const sm = sampleAt(tt)
    // compartiment dont la courbe passe le plus près du pointeur
    let best = 0
    sm.tissues.forEach((p, i) => {
      if (Math.abs(y(p) - py) < Math.abs(y(sm.tissues[best]) - py)) best = i
    })
    return { tt, best }
  }

  const hs = hover ? sampleAt(hover.t) : null

  return (
    <div className="chart" ref={wrapRef}>
      <div className="chart-head">
        <PanelTitle collapsed={collapsed} onToggle={toggle} help="guide-compartiments-temps">Charge en azote des 16 compartiments au cours du temps</PanelTitle>
      </div>
      {!collapsed && (
        <>
      <div className="legend">
        <span className="legend-item">
          <i className="sw sw-ramp" /> Compartiments 1 → 16 (période courte → longue)
        </span>
        <span className="legend-item">
          <i className="sw sw-dash" /> ppN₂ inspirée
        </span>
      </div>
      <div className="chart-plot">
        <svg
          width={W}
          height={H}
          className="chart-svg"
          role="img"
          aria-label="Pression d'azote des 16 compartiments en fonction du temps"
          onPointerDown={(e) => {
            dragging.current = true
            e.currentTarget.setPointerCapture(e.pointerId)
            onSeek(pointer(e).tt)
          }}
          onPointerMove={(e) => {
            const { tt, best } = pointer(e)
            setHover({ t: tt, i: best })
            if (dragging.current) onSeek(tt)
          }}
          onPointerUp={() => (dragging.current = false)}
          onPointerLeave={() => setHover(null)}
        >
          <defs>
            <clipPath id="tt-clip">
              <rect x={M.left} y={M.top} width={iw} height={ih} />
            </clipPath>
          </defs>
          <rect x={x(dive.surfaceTime)} y={M.top} width={x(maxT) - x(dive.surfaceTime)} height={ih} className="band band-surface" />
          {niceTicks(maxP, 6)
            .filter((p) => p >= minP)
            .map((p) => (
              <g key={`p${p}`}>
                <line x1={M.left} x2={W - M.right} y1={y(p)} y2={y(p)} className="grid" />
                <text x={M.left - 6} y={y(p) + 4} textAnchor="end" className="axis-text">{fmtNum(p)}</text>
              </g>
            ))}
          {niceTicks(maxT, Math.max(3, Math.floor(iw / 70))).map((m) => (
            <text key={`t${m}`} x={x(m)} y={H - 10} textAnchor={x(m) > W - M.right - 14 ? 'end' : 'middle'} className="axis-text">
              {m}'
            </text>
          ))}
          <text x={12} y={M.top + ih / 2} textAnchor="middle" className="axis-text" transform={`rotate(-90 12 ${M.top + ih / 2})`}>
            ppN₂ tissu (bar)
          </text>

          <g clipPath="url(#tt-clip)">
            <path d={inspired} className="ref-dash" fill="none" />
            {/* les compartiments lents dessous, les rapides dessus */}
            {ZHL16C.map((_, k) => ZHL16C.length - 1 - k).map((i) => (
              <path
                key={i}
                d={paths[i]}
                fill="none"
                stroke={rampColor(i)}
                strokeWidth={hover?.i === i ? 3 : 1.5}
                strokeLinejoin="round"
                opacity={hover && hover.i !== i ? 0.35 : 1}
              />
            ))}
          </g>

          <line x1={x(t)} x2={x(t)} y1={M.top} y2={H - M.bottom} className="cursor" />
          {cur.tissues.map((p, i) => (
            <circle key={i} cx={x(t)} cy={y(p)} r={3} fill={rampColor(i)} stroke="var(--surface-1)" strokeWidth={1} />
          ))}
          {hover && <line x1={x(hover.t)} x2={x(hover.t)} y1={M.top} y2={H - M.bottom} className="crosshair" />}
        </svg>
        {hover && hs && (
          <div className="tooltip" style={{ left: Math.min(W - 210, Math.max(0, x(hover.t) + 12)), top: 8 }}>
            <div className="tt-title">
              {fmtMinSec(hs.t)} · {fmtNum(hs.depth, 1)} m
            </div>
            <div>
              <i className="sw sw-line" style={{ background: rampColor(hover.i) }} /> Compartiment {hover.i + 1} (
              {ZHL16C[hover.i].ht} min) : <b>{fmtNum(hs.tissues[hover.i], 3)} bar</b>
            </div>
            <div>ppN₂ inspirée : {fmtNum(inspiredN2(hs.depth, withGas(s, hs.fO2)), 3)} bar</div>
            <div className="tt-hint">cliquer pour s'y placer</div>
          </div>
        )}
      </div>
        </>
      )}
    </div>
  )
}
