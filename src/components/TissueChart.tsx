import { useLayoutEffect, useRef, useState } from 'react'
import { ZHL16C } from '../model/zhl16c'
import {
  type Settings,
  type Tissues,
  ambientPressure,
  currentGF,
  inspiredN2,
  mValue,
  mValueGF,
  surfaceGF,
} from '../model/buhlmann'
import { niceTicks, useWidth } from './useWidth'
import { PanelTitle } from './Collapsible'
import { useCollapsed } from './useCollapsed'
import { fmtMinSec, fmtNum } from '../format'

interface Props {
  tissues: Tissues
  depth: number
  s: Settings
  leading: number
  tech: boolean
  /** Temps écoulé depuis le début de la plongée (min) */
  t: number
  /** Interface simple : vue « % M-value surface » seule, sans les onglets Pression et Tableau */
  simple?: boolean
}

type Mode = 'pressure' | 'gf' | 'table'

interface Row {
  i: number
  p: number
  pi: number
  m0: number
  limit: number
  sgf: number
  gf99: number
  state: 'on' | 'off' | 'eq'
  over: boolean
}

const H = 250
const M = { top: 18, right: 12, bottom: 34, left: 44 }

export function TissueChart({ tissues, depth, s, leading, tech, t, simple = false }: Props) {
  const [chosenMode, setMode] = useState<Mode>('gf')
  // Le choix fait en mode avancé est gardé et revient avec lui
  const mode: Mode = simple ? 'gf' : chosenMode
  const limitName = tech ? `GF haut (${Math.round(s.gfHigh * 100)} %)` : 'Limite de prudence'
  const [hover, setHover] = useState<number | null>(null)
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const [collapsed, toggle] = useCollapsed()
  // Hauteur du graphique (légende comprise), mesurée hors tableau : le tableau la reprend et défile,
  // pour que le pavé ne change pas de taille en passant d'un onglet à l'autre.
  const bodyRef = useRef<HTMLDivElement>(null)
  const [bodyH, setBodyH] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = bodyRef.current
    if (!el || mode === 'table') return
    const ro = new ResizeObserver(() => setBodyH(Math.round(el.getBoundingClientRect().height)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [mode, collapsed])

  const pAmb = ambientPressure(depth, s)
  const pi = inspiredN2(depth, s)
  const rows: Row[] = tissues.map((p, i) => {
    const limit = mValueGF(i, s.surfacePressure, s.gfHigh)
    const diff = pi - p
    return {
      i,
      p,
      pi,
      m0: mValue(i, s.surfacePressure),
      limit,
      sgf: surfaceGF(i, p, s),
      gf99: currentGF(i, p, pAmb),
      state: Math.abs(diff) < 0.005 ? 'eq' : diff > 0 ? 'on' : 'off',
      over: p > limit,
    }
  })

  const W = Math.max(280, width)
  const iw = W - M.left - M.right
  const ih = H - M.top - M.bottom
  const n = rows.length
  const band = iw / n
  const bw = Math.max(6, band - 4) // 2px d'écart de chaque côté

  const maxP = Math.max(...rows.map((r) => Math.max(r.p, r.m0)), pi, pAmb) * 1.05
  const maxGF = Math.max(110, ...rows.map((r) => r.sgf + 5))
  const vmax = mode === 'gf' ? maxGF : maxP
  const val = (r: Row) => (mode === 'gf' ? Math.max(0, r.sgf) : r.p)
  const y = (v: number) => M.top + ih - (v / vmax) * ih
  const xc = (i: number) => M.left + band * i + band / 2

  const color = (r: Row) => (r.state === 'off' ? 'var(--series-3)' : 'var(--series-1)')
  const hv = hover !== null ? rows[hover] : null

  return (
    <div className="chart" ref={wrapRef}>
      <div className="chart-head">
        <PanelTitle collapsed={collapsed} onToggle={toggle} help="guide-compartiments" helpLabel="Charge en azote des 16 compartiments">Charge en azote des 16 compartiments à {fmtMinSec(t)}</PanelTitle>
        {!collapsed && !simple && (
        <div className="seg" role="tablist" aria-label="Mode d'affichage">
          {(
            [
              ['pressure', 'Pression (bar)'],
              ['gf', '% M-value surface'],
              ['table', 'Tableau'],
            ] as const
          ).map(([k, label]) => (
            <button key={k} role="tab" aria-selected={mode === k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}>
              {label}
            </button>
          ))}
        </div>
        )}
      </div>

      {!collapsed && (
        <div
          className="chart-body"
          ref={bodyRef}
          style={mode === 'table' && bodyH !== null ? { height: bodyH } : undefined}
        >
      {mode !== 'table' && (
        <>
          <div className="legend">
            <span className="legend-item"><i className="sw sw-bar" style={{ background: 'var(--series-1)' }} /> Saturation (absorbe N₂)</span>
            <span className="legend-item"><i className="sw sw-bar" style={{ background: 'var(--series-3)' }} /> Désaturation (élimine N₂)</span>
            {mode === 'pressure' ? (
              <>
                <span className="legend-item"><i className="sw sw-tick" /> Limite en surface ({tech ? 'M-value × GF haut' : 'prudence'})</span>
                <span className="legend-item"><i className="sw sw-dash" /> ppN₂ inspirée</span>
              </>
            ) : (
              <>
                <span className="legend-item"><i className="sw sw-dash" /> {limitName}</span>
                <span className="legend-item"><i className="sw sw-solid" /> M-value (100 %)</span>
              </>
            )}
          </div>
          <div className="chart-plot">
            <svg width={W} height={H} className="chart-svg" role="img" aria-label="Diagramme en barres de la charge en azote par compartiment">
              {niceTicks(vmax, 5).map((v) => (
                <g key={v}>
                  <line x1={M.left} x2={W - M.right} y1={y(v)} y2={y(v)} className="grid" />
                  <text x={M.left - 6} y={y(v) + 4} textAnchor="end" className="axis-text">
                    {mode === 'gf' ? `${v}%` : fmtNum(v, 1)}
                  </text>
                </g>
              ))}

              {rows.map((r) => {
                const v = val(r)
                const top = y(v)
                const h = Math.max(0, y(0) - top)
                const x0 = xc(r.i) - bw / 2
                const rad = Math.min(4, bw / 2, h)
                // barre arrondie seulement côté données (haut), ancrée à la base
                const d = `M${x0},${y(0)}V${top + rad}Q${x0},${top} ${x0 + rad},${top}H${x0 + bw - rad}Q${x0 + bw},${top} ${x0 + bw},${top + rad}V${y(0)}Z`
                return (
                  <g key={r.i} opacity={hover === null || hover === r.i ? 1 : 0.55}>
                    <path d={d} fill={color(r)} />
                    {mode === 'pressure' && (
                      <line x1={x0 - 1} x2={x0 + bw + 1} y1={y(r.limit)} y2={y(r.limit)} className="limit-tick" />
                    )}
                    {r.over && (
                      <text x={xc(r.i)} y={Math.min(top, mode === 'pressure' ? y(r.limit) : top) - 4} textAnchor="middle" className="over-label">!</text>
                    )}
                    <text x={xc(r.i)} y={H - M.bottom + 14} textAnchor="middle" className={`axis-text ${r.i === leading ? 'leading' : ''}`}>
                      {r.i + 1}
                    </text>
                  </g>
                )
              })}

              {mode === 'pressure' ? (
                <line x1={M.left} x2={W - M.right} y1={y(pi)} y2={y(pi)} className="ref-dash" />
              ) : (
                <>
                  <line x1={M.left} x2={W - M.right} y1={y(s.gfHigh * 100)} y2={y(s.gfHigh * 100)} className="ref-dash" />
                  <line x1={M.left} x2={W - M.right} y1={y(100)} y2={y(100)} className="ref-solid" />
                </>
              )}
              <text x={M.left + iw / 2} y={H - 4} textAnchor="middle" className="axis-text">
                compartiment (période 5 → 635 min) · souligné : directeur
              </text>

              {/* zones de survol plus larges que les barres */}
              {rows.map((r) => (
                <rect
                  key={`h${r.i}`}
                  x={M.left + band * r.i}
                  y={M.top}
                  width={band}
                  height={ih}
                  fill="transparent"
                  onPointerEnter={() => setHover(r.i)}
                  onPointerLeave={() => setHover(null)}
                  onPointerDown={() => setHover(r.i)}
                />
              ))}
            </svg>
            {hv && (
              <div className="tooltip" style={{ left: Math.min(W - 210, Math.max(0, xc(hv.i) + 12)), top: 10 }}>
                <div className="tt-title">
                  Compartiment {hv.i + 1} · {ZHL16C[hv.i].ht} min
                </div>
                <div>ppN₂ tissu : <b>{fmtNum(hv.p, 3)} bar</b></div>
                <div>ppN₂ inspirée : {fmtNum(hv.pi, 3)} bar</div>
                <div>a = {ZHL16C[hv.i].a} · b = {ZHL16C[hv.i].b}</div>
                <div>M-value surface : {fmtNum(hv.m0, 3)} bar</div>
                <div>{tech ? 'Limite GF haut' : 'Limite de prudence'} : {fmtNum(hv.limit, 3)} bar</div>
                <div>% M-value surface : {Math.round(hv.sgf)} %</div>
                <div>
                  {hv.state === 'on' ? '▲ saturation' : hv.state === 'off' ? '▼ désaturation' : '= équilibre'}
                  {hv.over ? ' · ⚠ au-delà de la limite' : ''}
                </div>
              </div>
            )}
          </div>
        </>
      )}

      {mode === 'table' && (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>#</th>
                <th>Période</th>
                <th>a</th>
                <th>b</th>
                <th>ppN₂ tissu</th>
                <th>M₀ surface</th>
                <th>% M₀</th>
                {tech && <th>GF99</th>}
                <th>État</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.i} className={r.i === leading ? 'leading-row' : ''}>
                  <td>{ZHL16C[r.i].id}</td>
                  <td>{ZHL16C[r.i].ht}'</td>
                  <td>{fmtNum(ZHL16C[r.i].a, 4)}</td>
                  <td>{fmtNum(ZHL16C[r.i].b, 4)}</td>
                  <td>{fmtNum(r.p, 3)}</td>
                  <td>{fmtNum(r.m0, 3)}</td>
                  <td>{Math.round(r.sgf)} %</td>
                  {tech && <td>{Math.round(r.gf99)} %</td>}
                  <td>
                    {r.state === 'on' ? '▲' : r.state === 'off' ? '▼' : '='}
                    {r.over ? ' ⚠' : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="note">
            ppN₂ inspirée actuelle : {fmtNum(pi, 3)} bar · pression ambiante : {fmtNum(pAmb, 3)} bar. Ligne surlignée :
            compartiment directeur (le plus proche de sa M-value en surface).
          </p>
        </div>
      )}
        </div>
      )}
    </div>
  )
}
