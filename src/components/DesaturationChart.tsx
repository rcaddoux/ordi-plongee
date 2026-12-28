import { useMemo, useState } from 'react'
import { ZHL16C } from '../model/zhl16c'
import { type Settings, ambientPressure, currentGF, depthFromPressure, gfAtDepth, inspiredN2, mValue, mValueGF, withGas } from '../model/buhlmann'
import { type Dive, desaturationStart } from '../model/dive'
import { fmtMinSec, fmtNum } from '../format'
import { niceTicks, useWidth } from './useWidth'
import { PanelTitle } from './Collapsible'
import { useCollapsed } from './useCollapsed'
import { rampColor } from './colors'

interface Props {
  dive: Dive
  t: number
  s: Settings
  /** Compartiment directeur à l'instant t */
  leading: number
  onSeek: (t: number) => void
}

const H = 320
const M = { top: 14, right: 18, bottom: 34, left: 44 }
const ALL = ZHL16C.map((_, i) => i)

/**
 * Tension d'azote des compartiments en fonction de la profondeur pendant la remontée finale,
 * avec la droite des M-values de chaque compartiment (diagramme de pression).
 */
export function DesaturationChart({ dive, t, s, leading, onSeek }: Props) {
  const [wrapRef, width] = useWidth<HTMLDivElement>()
  const [collapsed, toggleCollapsed] = useCollapsed()
  // Filtre « Directeur » (par défaut) : suit automatiquement le compartiment directeur à l'instant t.
  // Sinon, sélection manuelle.
  const [followLeading, setFollowLeading] = useState(true)
  const [picked, setPicked] = useState<number[]>(ALL)
  const shown = followLeading ? [leading] : picked
  const setShown = (next: number[]) => {
    setFollowLeading(false)
    setPicked(next)
  }
  const [hover, setHover] = useState<{ i: number; k: number } | null>(null)

  const t0 = useMemo(() => desaturationStart(dive), [dive])
  const phase = useMemo(
    () => dive.samples.filter((sm) => sm.t >= t0 - 1e-9 && sm.t <= dive.surfaceTime + 1e-9),
    [dive, t0],
  )
  const hasPhase = phase.length > 1 && phase[0].depth > 0

  const W = Math.max(280, width)
  const iw = W - M.left - M.right
  const ih = H - M.top - M.bottom
  const maxD = Math.max(5, Math.ceil(((phase[0]?.depth ?? 0) * 1.05) / 5) * 5)
  // Échelle calculée sur tous les compartiments : elle ne change pas avec le filtre ni avec le directeur
  const tensions = phase.flatMap((sm) => sm.tissues)
  const pSurf = ambientPressure(0, s)
  const maxP = Math.max(pSurf * 1.6, ...tensions) * 1.15
  const minP = Math.max(0, Math.floor(Math.min(pSurf, ...tensions) * 2) / 2 - 0.5)
  const x = (d: number) => M.left + (d / maxD) * iw
  const y = (p: number) => M.top + ih - ((p - minP) / (maxP - minP)) * ih

  // Ancre des GF : premier palier (GF bas), du plan de l'ordinateur ou atteint par le plongeur.
  // Plus profond que l'ancre : GF bas ; de l'ancre à la surface : GF interpolé jusqu'au GF haut.
  const anchor = dive.finalPlan?.anchor || Math.max(0, ...phase.map((sm) => sm.anchor))
  const gfLine = (i: number) => {
    const n = 60
    const pts: string[] = []
    for (let k = 0; k <= n; k++) {
      const d = (maxD * k) / n
      const p = mValueGF(i, ambientPressure(d, s), gfAtDepth(d, anchor, s))
      pts.push(`${k ? 'L' : 'M'}${x(d).toFixed(1)},${y(p).toFixed(1)}`)
    }
    return pts.join('')
  }
  const pct = (v: number) => Math.round(v * 100)
  const desatZone = (() => {
    const n = 40
    const top: string[] = []
    for (let k = 0; k <= n; k++) {
      const d = (maxD * k) / n
      const m = Math.max(...shown.map((i) => mValue(i, ambientPressure(d, s))))
      top.push(`${k ? 'L' : 'M'}${x(d).toFixed(1)},${y(m).toFixed(1)}`)
    }
    return `${top.join('')}L${x(maxD).toFixed(1)},${y(ambientPressure(maxD, s)).toFixed(1)}L${x(0).toFixed(1)},${y(pSurf).toFixed(1)}Z`
  })()
  const gfSym = s.gfLow === s.gfHigh
  // ppN₂ inspirée : sur toute la largeur avec le gaz du début de la remontée, puis le long de la remontée
  // (chaque changement de gaz la fait baisser d'un coup)
  const inspiredPath = (() => {
    const g0 = phase[0]?.fO2 ?? s.fO2
    const pts: [number, number][] = [[maxD, inspiredN2(maxD, withGas(s, g0))]]
    for (const sm of phase) pts.push([sm.depth, inspiredN2(sm.depth, withGas(s, sm.fO2))])
    if (phase.length === 0) pts.push([0, inspiredN2(0, s)])
    return pts.map(([d, p], k) => `${k ? 'L' : 'M'}${x(d).toFixed(1)},${y(p).toFixed(1)}`).join('')
  })()

  const paths = useMemo(
    () =>
      ZHL16C.map((_, i) =>
        phase.map((sm, k) => `${k ? 'L' : 'M'}${x(sm.depth).toFixed(1)},${y(sm.tissues[i]).toFixed(1)}`).join(''),
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [phase, W, maxD, maxP, minP],
  )

  // Portion déjà parcourue à l'instant t
  const kNow = t < t0 ? -1 : Math.min(phase.length - 1, Math.round((t - t0) / 0.1))
  const done = (i: number) =>
    phase
      .slice(0, kNow + 1)
      .map((sm, k) => `${k ? 'L' : 'M'}${x(sm.depth).toFixed(1)},${y(sm.tissues[i]).toFixed(1)}`)
      .join('')

  /** Extrémité visible de la droite des M-values (bord droit ou bord haut du graphique). */
  const mEnd = (i: number) => {
    const dRight = maxD
    if (mValue(i, ambientPressure(dRight, s)) <= maxP) return { d: dRight, p: mValue(i, ambientPressure(dRight, s)) }
    const { a, b } = ZHL16C[i]
    const d = depthFromPressure((maxP - a) * b, s)
    return { d, p: maxP }
  }

  const pointer = (e: React.PointerEvent<SVGSVGElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const px = ((e.clientX - rect.left) / rect.width) * W
    const py = ((e.clientY - rect.top) / rect.height) * H
    let best: { i: number; k: number } | null = null
    let dist = 18 * 18 // rayon de capture (px²)
    for (const i of shown) {
      for (let k = 0; k < phase.length; k += 2) {
        const dx = x(phase[k].depth) - px
        const dy = y(phase[k].tissues[i]) - py
        if (dx * dx + dy * dy < dist) {
          dist = dx * dx + dy * dy
          best = { i, k }
        }
      }
    }
    return best
  }

  const toggle = (i: number) =>
    setShown(shown.includes(i) ? shown.filter((j) => j !== i) : [...shown, i].sort((a, b) => a - b))

  const hs = hover ? phase[hover.k] : null
  const hm = hover && hs ? mValue(hover.i, ambientPressure(hs.depth, s)) : 0
  const hgf = hs ? gfAtDepth(hs.depth, anchor, s) : 0
  const hmgf = hover && hs ? mValueGF(hover.i, ambientPressure(hs.depth, s), hgf) : 0

  return (
    <div className="chart" ref={wrapRef}>
      <div className="chart-head">
        <PanelTitle collapsed={collapsed} onToggle={toggleCollapsed} help="guide-desaturation">Tension d'azote et M-values pendant la phase de désaturation</PanelTitle>
      </div>
      {!collapsed && (
        <>
      {/* Légendes courtes ; l'explication complète est en infobulle (et dans le mode d'emploi) */}
      <div className="legend">
        <span className="legend-item" title="Tension d'azote des compartiments, du 1 (période courte) au 16 (période longue)">
          <i className="sw sw-ramp" /> Tension N₂ 1 → 16
        </span>
        <span className="legend-item" title="M-value de chaque compartiment, de la même couleur que sa tension">
          <i className="sw sw-dash-blue" /> M-value
        </span>
        <span className="legend-item" title="M-value réduite par les facteurs de gradient : la limite appliquée par l'ordinateur">
          <i className="sw sw-gf-blue" /> M-value × GF{' '}
          {gfSym ? `${pct(s.gfHigh)} %` : `${pct(s.gfLow)} → ${pct(s.gfHigh)} %`}
        </span>
        <span className="legend-item">
          <i className="sw sw-dot" /> Pression ambiante
        </span>
        <span className="legend-item" title="Sursaturation tolérée : de la pression ambiante (GF 0 %) à la M-value (GF 100 %)">
          <i className="sw sw-area sw-desat" /> Sursaturation tolérée
        </span>
        <span className="legend-item">
          <i className="sw sw-dash" /> ppN₂ inspirée
        </span>
      </div>

      <div className="comp-filter" role="group" aria-label="Compartiments affichés">
        <button className={`chip ${!followLeading && shown.length === ALL.length ? 'on' : ''}`} onClick={() => setShown(ALL)}>
          Tous
        </button>
        <button
          className={`chip ${followLeading ? 'on' : ''}`}
          aria-pressed={followLeading}
          title="Affiche automatiquement le compartiment directeur à l'instant choisi"
          onClick={() => setFollowLeading(true)}
        >
          Directeur <small>({leading + 1})</small>
        </button>
        <button className="chip" onClick={() => setShown([])} disabled={shown.length === 0}>
          Aucun
        </button>
        <span className="comp-sep" aria-hidden="true" />
        {ALL.map((i) => (
          <button
            key={i}
            className={`chip chip-comp ${shown.includes(i) ? 'on' : ''}`}
            aria-pressed={shown.includes(i)}
            title={`Compartiment ${i + 1} (période ${ZHL16C[i].ht} min)`}
            onClick={() => toggle(i)}
          >
            <i className="sw-chip" style={{ background: rampColor(i) }} />
            {i + 1}
          </button>
        ))}
      </div>

      {!hasPhase ? (
        <p className="muted">Pas de remontée à représenter : le profil ne quitte pas la surface.</p>
      ) : (
        <div className="chart-plot">
          <svg
            width={W}
            height={H}
            className="chart-svg"
            role="img"
            aria-label="Tension d'azote des compartiments en fonction de la profondeur pendant la remontée, avec leurs M-values"
            onPointerMove={(e) => setHover(pointer(e))}
            onPointerLeave={() => setHover(null)}
            onPointerDown={(e) => {
              const p = pointer(e)
              if (p) onSeek(phase[p.k].t)
            }}
          >
            <defs>
              <clipPath id="ds-clip">
                <rect x={M.left} y={M.top} width={iw} height={ih} />
              </clipPath>
            </defs>
            {niceTicks(maxP, 6)
              .filter((p) => p >= minP)
              .map((p) => (
                <g key={`p${p}`}>
                  <line x1={M.left} x2={W - M.right} y1={y(p)} y2={y(p)} className="grid" />
                  <text x={M.left - 6} y={y(p) + 4} textAnchor="end" className="axis-text">
                    {fmtNum(p)}
                  </text>
                </g>
              ))}
            {niceTicks(maxD, Math.max(3, Math.floor(iw / 80))).map((d) => (
              <text key={`d${d}`} x={x(d)} y={H - 16} textAnchor={x(d) > W - M.right - 14 ? 'end' : 'middle'} className="axis-text">
                {fmtNum(d)} m
              </text>
            ))}
            <text x={M.left + iw / 2} y={H - 2} textAnchor="middle" className="axis-text">
              profondeur (surface à gauche) — la remontée se lit de droite à gauche
            </text>
            <text x={12} y={M.top + ih / 2} textAnchor="middle" className="axis-text" transform={`rotate(-90 12 ${M.top + ih / 2})`}>
              ppN₂ tissu (bar)
            </text>

            <g clipPath="url(#ds-clip)">
              {/* Sursaturation tolérée : de la pression ambiante (GF 0 %) à la M-value brute (GF 100 %) des
                  compartiments affichés (enveloppe supérieure si plusieurs). La M-value réduite y est placée au
                  pourcentage du GF. */}
              {shown.length > 0 && <path d={desatZone} className="desat-zone" />}
              {/* ppN₂ inspirée le long de la remontée : marche vers le bas à chaque changement de gaz */}
              <path
                d={inspiredPath}
                className="ref-dash"
                fill="none"
              />
              {/* Pression ambiante : au-dessus, le compartiment est sursaturé */}
              <line x1={x(0)} x2={x(maxD)} y1={y(pSurf)} y2={y(ambientPressure(maxD, s))} className="ref-dot" />
              {/* M-values : droites M = Pamb / b + a */}
              {shown.map((i) => (
                <line
                  key={`m${i}`}
                  x1={x(0)}
                  x2={x(maxD)}
                  y1={y(mValue(i, pSurf))}
                  y2={y(mValue(i, ambientPressure(maxD, s)))}
                  stroke={rampColor(i)}
                  strokeWidth={hover?.i === i ? 2 : 1.2}
                  strokeDasharray="6 4"
                  opacity={hover && hover.i !== i ? 0.3 : 0.9}
                />
              ))}
              {/* M-values réduites par les GF : la limite réellement appliquée par l'ordinateur */}
              {shown.map((i) => (
                <path
                  key={`g${i}`}
                  d={gfLine(i)}
                  fill="none"
                  stroke={rampColor(i)}
                  strokeWidth={hover?.i === i ? 2.5 : 1.6}
                  strokeDasharray="12 3 2 3"
                  opacity={hover && hover.i !== i ? 0.3 : 0.95}
                />
              ))}
              {/* Premier palier : en dessous, GF bas ; au-dessus, interpolation jusqu'au GF haut */}
              {anchor > 0 && !gfSym && (
                <g>
                  <line x1={x(anchor)} x2={x(anchor)} y1={M.top} y2={M.top + ih} className="anchor-line" />
                  <text x={x(anchor) + 4} y={M.top + ih - 6} className="axis-text">
                    1er palier {anchor} m · GF {pct(s.gfLow)} %
                  </text>
                </g>
              )}
              {/* Trajectoires : remontée prévue (estompée) puis portion déjà parcourue */}
              {[...shown].reverse().map((i) => (
                <g key={`c${i}`} opacity={hover && hover.i !== i ? 0.3 : 1}>
                  <path d={paths[i]} fill="none" stroke={rampColor(i)} strokeWidth={1.5} opacity={0.35} strokeLinejoin="round" />
                  {kNow >= 1 && (
                    <path d={done(i)} fill="none" stroke={rampColor(i)} strokeWidth={hover?.i === i ? 3 : 2} strokeLinejoin="round" />
                  )}
                </g>
              ))}
            </g>
            {/* Numéros des compartiments au bout de leur droite de M-value */}
            {(() => {
              // Un numéro trop proche du précédent est omis (filtrer pour l'afficher)
              const placed: { lx: number; ly: number }[] = []
              return shown.flatMap((i) => {
                const e = mEnd(i)
                const lx = Math.min(x(e.d), W - M.right) - 3
                const ly = Math.max(y(e.p), M.top) + 11
                if (placed.some((q) => Math.abs(q.lx - lx) < 16 && Math.abs(q.ly - ly) < 12)) return []
                placed.push({ lx, ly })
                return [{ i, lx, ly }]
              })
            })().map(({ i, lx, ly }) => {
              return (
                <text
                  key={`l${i}`}
                  x={lx}
                  y={ly}
                  textAnchor="end"
                  className="axis-text"
                  fill={rampColor(i)}
                  style={{ fill: rampColor(i) }}
                >
                  {i + 1}
                </text>
              )
            })}
            {/* Position à l'instant t */}
            {kNow >= 0 &&
              shown.map((i) => (
                <circle
                  key={`n${i}`}
                  cx={x(phase[kNow].depth)}
                  cy={y(phase[kNow].tissues[i])}
                  r={3.5}
                  fill={rampColor(i)}
                  stroke="var(--surface-1)"
                  strokeWidth={1}
                />
              ))}
            {hover && hs && <circle cx={x(hs.depth)} cy={y(hs.tissues[hover.i])} r={5} fill="none" stroke="var(--text-primary)" strokeWidth={1.5} />}
          </svg>
          {hover && hs && (
            <div className="tooltip" style={{ left: Math.min(W - 230, Math.max(0, x(hs.depth) + 12)), top: 8 }}>
              <div className="tt-title">
                {fmtMinSec(hs.t)} · {fmtNum(hs.depth, 1)} m
              </div>
              <div>
                <i className="sw sw-line" style={{ background: rampColor(hover.i) }} /> Compartiment {hover.i + 1} ({ZHL16C[hover.i].ht}{' '}
                min)
              </div>
              <div>
                Tension : <b>{fmtNum(hs.tissues[hover.i], 3)} bar</b>
              </div>
              <div>M-value : {fmtNum(hm, 3)} bar</div>
              <div>
                M-value × GF {pct(hgf)} % : {fmtNum(hmgf, 3)} bar
              </div>
              <div>Pression ambiante : {fmtNum(ambientPressure(hs.depth, s), 3)} bar</div>
              <div>
                ppN₂ inspirée : {fmtNum(inspiredN2(hs.depth, withGas(s, hs.fO2)), 3)} bar
                {hs.tissues[hover.i] > inspiredN2(hs.depth, withGas(s, hs.fO2)) ? ' · désaturation' : ' · saturation'}
              </div>
              <div>
                Gradient (GF99) :{' '}
                <b>{Math.max(0, Math.round(currentGF(hover.i, hs.tissues[hover.i], ambientPressure(hs.depth, s))))} %</b>
              </div>
              <div className="tt-hint">cliquer pour s'y placer</div>
            </div>
          )}
        </div>
      )}
        </>
      )}
    </div>
  )
}
