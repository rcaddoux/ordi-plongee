import { GasBadge } from './GasBadge'
import { type MouseEvent as ReactMouseEvent, type ReactNode, useEffect, useRef, useState } from 'react'
import { gasLabel } from '../model/buhlmann'
import type { ProfileSegment } from '../model/dive'
import { CONSECUTIVE_LIMIT, type SeriesUnit } from '../model/series'
import { HelpButton } from './HelpButton'
import { ProfileThumb } from './ProfileThumb'
import { type DiveSource, type SeriesState, diveGases, fmtInterval } from './seriesState'

/*
 * Bandeau des plongées successives. La dernière plongée de la série est toujours celle du pavé
 * « Profil de plongée » (dessin, segments ou profil chargé par ⏏) ; les plongées qui la précèdent
 * sont copiées de profils mémorisés ou de démonstrations, avec leur gaz.
 */

const INTERVAL_CHOICES = [5, 10, 15, 30, 45, 60, 90, 120, 180, 240, 360, 480, 720, 1440]

function stats(p: ProfileSegment[]) {
  const depth = Math.max(0, ...p.map((s) => s.depth))
  const time = p.reduce((a, s) => a + s.duration, 0)
  return { depth: Math.round(depth), time: Math.round(time) }
}

interface Props {
  series: SeriesState
  onChange: (s: SeriesState) => void
  /** Mode Tech : les gaz supplémentaires comptent */
  tech: boolean
  /** Plongées réunies dans la plongée sélectionnée (plusieurs pour des plongées consécutives) */
  activeMembers: number[]
  compact?: boolean
  /** Profils mémorisés et démonstrations proposés à l'ajout d'une plongée */
  sources: DiveSource[]
  /** Une plongée est chargée ou tracée : on peut lui ajouter des plongées précédentes */
  canAdd: boolean
  /** Vue de la série (frise des plongées), affichée sous le bandeau par le bouton « Vue série » */
  view?: ReactNode
}

/** Gaz d'une plongée : gaz 1, et le nombre de gaz supplémentaires (Tech) */
function PencilIcon() {
  return (
    <svg
      className="series-pencil"
      viewBox="0 0 24 24"
      width="12"
      height="12"
      aria-hidden="true"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M4 20h4L19 9l-4-4L4 16z" />
    </svg>
  )
}

interface FriezeProps {
  units: SeriesUnit[]
  /** Intervalle de surface (min) avant chaque plongée simulée, à partir de la deuxième */
  intervals: number[]
  /** Plongée simulée sélectionnée */
  active: number
  onSelect: (unit: number) => void
}

/** Bandeau de la série : une pastille par plongée, l'intervalle de surface entre deux. */
export function SeriesBar({ series, onChange, tech, activeMembers, compact, sources, canAdd, view }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const track = useRef<HTMLDivElement>(null)
  // Fenêtre ouverte (menu d'une plongée ou choix d'un intervalle), placée dans le bandeau
  // hors de la piste qui défile, pour ne pas être coupée
  const [pop, setPop] = useState<{
    kind: 'menu' | 'interval' | 'add'
    i: number
    x: number
  } | null>(null)
  const menu = pop?.kind === 'menu' ? pop.i : null
  const editInterval = pop?.kind === 'interval' ? pop.i : null
  const adding = pop?.kind === 'add'
  const openPop = (kind: 'menu' | 'interval' | 'add', i: number, e: ReactMouseEvent<HTMLElement>) => {
    if (pop?.kind === kind && pop.i === i) return setPop(null)
    const bar = root.current!.getBoundingClientRect()
    const a = e.currentTarget.getBoundingClientRect()
    // Menu calé sur le bord droit du bouton ; choix d'intervalle gardé dans la largeur du bandeau
    setPop({
      kind,
      i,
      x:
        kind !== 'interval'
          ? Math.max(kind === 'add' ? 280 : 140, a.right - bar.left)
          : Math.max(0, Math.min(a.left - bar.left, bar.width - 340)),
    })
  }
  const { dives, intervals, active, seriesView } = series

  // La plongée en cours, à droite, reste visible quand la série déborde (mobile)
  useEffect(() => {
    if (track.current) track.current.scrollLeft = track.current.scrollWidth
  }, [series.dives.length])

  useEffect(() => {
    if (!pop) return
    const onDown = (e: PointerEvent) => {
      if (!(e.target as Element).closest('.series-pop, .series-pop-anchor')) {
        setPop(null)
      }
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPop(null)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [pop])

  const nextId = () => Math.max(...dives.map((d) => d.id)) + 1
  const add = (src: DiveSource) => {
    setPop(null)
    onChange({
      ...series,
      // Insérée juste avant la plongée en cours, qui garde son intervalle
      dives: [
        ...dives.slice(0, -1),
        { id: nextId(), title: src.title, profile: src.profile.map((sg) => ({ ...sg })), gas: src.gas },
        dives.at(-1)!,
      ],
      intervals: [...intervals.slice(0, Math.max(0, dives.length - 2)), 60, ...intervals.slice(Math.max(0, dives.length - 2))],
      active: dives.length, // la plongée en cours reste sélectionnée
      seriesView: false,
    })
  }
  const duplicate = (i: number) => {
    const d = [...dives]
    d.splice(i + 1, 0, { ...dives[i], id: nextId() })
    const iv = [...intervals]
    iv.splice(i, 0, 60)
    onChange({ ...series, dives: d, intervals: iv, active: i + 1 })
    setPop(null)
  }
  const remove = (i: number) => {
    const d = dives.filter((_, k) => k !== i)
    // L'intervalle qui suivait la plongée retirée est conservé (celui de la plongée en cours en particulier)
    const iv = [...intervals]
    iv.splice(i === 0 ? 0 : i - 1, 1)
    onChange({
      ...series,
      dives: d,
      intervals: iv,
      active: i < active ? active - 1 : Math.min(active, d.length - 1),
      seriesView: d.length > 1 && seriesView,
    })
    setPop(null)
  }
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir
    const d = [...dives]
    ;[d[i], d[j]] = [d[j], d[i]]
    onChange({ ...series, dives: d, active: j })
    setPop(null)
  }

  const saved = sources.filter((x) => !x.demo)
  const demos = sources.filter((x) => x.demo)
  const sourceItem = (x: DiveSource) => (
    <button type="button" role="menuitem" key={(x.demo ? 'd:' : 's:') + x.title} onClick={() => add(x)} title={x.title}>
      <ProfileThumb profile={x.profile} w={40} h={16} />
      <span className="series-src-title">{x.title}</span>
      <GasBadge gases={diveGases(x.gas, true)} className="series-src-gas" />
    </button>
  )
  const addPop = adding && canAdd && (
    <div className="series-pop series-menu series-add-list" style={{ left: pop!.x }} role="menu" aria-label="Ajouter une plongée">
      <div className="series-pop-title">Plongée précédant la plongée en cours</div>
      {saved.length > 0 && <div className="series-src-group">Profils mémorisés</div>}
      {saved.map(sourceItem)}
      <div className="series-src-group">Démonstrations</div>
      {demos.map(sourceItem)}
    </div>
  )
  const addButton = (label: string, aria?: string) => (
    <button
      type="button"
      className="series-add series-pop-anchor"
      aria-label={aria}
      aria-expanded={adding}
      disabled={!canAdd}
      title={canAdd ? undefined : "Chargez ou tracez d'abord la plongée à étudier"}
      onClick={(e) => openPop('add', 0, e)}
    >
      {label}
    </button>
  )

  // Une seule plongée : le bandeau se réduit à un bouton
  if (dives.length === 1) {
    return (
      <div className={`series-panel${compact ? ' compact' : ''}`}>
        <div className="series-bar series-bar-solo" ref={root}>
          {addButton('＋ Plongée précédente', 'Ajouter une plongée avant la plongée en cours')}
          {addPop}
        </div>
      </div>
    )
  }

  return (
    <div className={`series-panel${compact ? ' compact' : ''}`}>
      <div className="series-bar" ref={root}>
        <span className="series-label">Série</span>
        {!compact && <HelpButton section="guide-serie" label="Aide : plongées successives" />}
        <div className="series-track" ref={track} role="tablist" aria-label="Plongées de la série">
          {dives.map((dv, i) => {
            const st = stats(dv.profile)
            const on = activeMembers.includes(i)
            const current = i === dives.length - 1
            return (
              <div className="series-item" key={dv.id}>
                {current && (
                  <span className="series-gap series-gap-add">
                    {addButton('＋', 'Ajouter une plongée avant la plongée en cours')}
                  </span>
                )}
                {i > 0 && (
                  <span className={`series-gap${intervals[i - 1] < CONSECUTIVE_LIMIT ? ' consecutive' : ''}`}>
                    <button
                      type="button"
                      className="series-interval series-pop-anchor"
                      aria-label={`Intervalle de surface avant la plongée ${i + 1} : ${fmtInterval(intervals[i - 1])}${
                        intervals[i - 1] < CONSECUTIVE_LIMIT ? ', plongée consécutive' : ''
                      }`}
                      title={
                        intervals[i - 1] < CONSECUTIVE_LIMIT
                          ? 'Moins de 15 min en surface : plongée consécutive. Les deux immersions comptent comme une seule plongée, avec le même bloc (gaz de la seconde).'
                          : undefined
                      }
                      aria-expanded={editInterval === i - 1}
                      onClick={(e) => openPop('interval', i - 1, e)}
                    >
                      {fmtInterval(intervals[i - 1])}
                      {intervals[i - 1] < CONSECUTIVE_LIMIT && !compact && ' · consécutive'}
                    </button>
                  </span>
                )}
                <span className={`series-pill${on ? ' on' : ''}${current ? ' current' : ''}`}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={on}
                    className="series-pill-main"
                    onClick={() => onChange({ ...series, active: i })}
                    title={`${current ? 'Plongée en cours (pavé « Profil de plongée ») : ' : ''}${dv.title || 'profil tracé'} · ${st.depth} m · ${st.time}' · ${diveGases(
                      dv.gas,
                      tech || !current,
                    )
                      .map(gasLabel)
                      .join(' + ')}`}
                  >
                    {!compact && <ProfileThumb profile={dv.profile} w={44} h={18} />}
                    <span className="series-num">{i + 1}</span>
                    {current && <PencilIcon />}
                    {compact ? (
                      <span className="series-meta">{st.depth} m</span>
                    ) : (
                      <span className="series-name">{dv.title ? dv.title.split(' – ')[0] : 'Profil tracé'}</span>
                    )}
                    {!compact && <GasBadge gases={diveGases(dv.gas, tech || !current)} />}
                  </button>
                  {!current && (
                    <button
                      type="button"
                      className="series-more series-pop-anchor"
                      aria-label={`Actions sur la plongée ${i + 1}`}
                      aria-expanded={menu === i}
                      onClick={(e) => openPop('menu', i, e)}
                    >
                      ⋯
                    </button>
                  )}
                </span>
              </div>
            )
          })}
        </div>
        <button
          type="button"
          className={`series-view${seriesView ? ' on' : ''}`}
          aria-pressed={seriesView}
          onClick={() => onChange({ ...series, seriesView: !seriesView })}
        >
          Vue série
        </button>
        {editInterval !== null && (
          <div className="series-pop" style={{ left: pop!.x }} role="dialog" aria-label="Intervalle de surface">
            <div className="series-pop-title">Intervalle de surface</div>
            <div className="series-pop-note">Moins de 15 min : plongée consécutive (une seule plongée)</div>
            <div className="series-pop-grid">
              {INTERVAL_CHOICES.map((m) => (
                <button
                  type="button"
                  key={m}
                  className={`chip${intervals[editInterval] === m ? ' on' : ''}`}
                  onClick={() => {
                    const iv = [...intervals]
                    iv[editInterval] = m
                    onChange({ ...series, intervals: iv })
                    setPop(null)
                  }}
                >
                  {fmtInterval(m)}
                </button>
              ))}
            </div>
          </div>
        )}
        {addPop}
        {menu !== null && (
          <div className="series-pop series-menu" style={{ left: pop!.x }} role="menu">
            <button type="button" role="menuitem" onClick={() => duplicate(menu)}>
              Dupliquer
            </button>
            <button type="button" role="menuitem" disabled={menu === 0} onClick={() => move(menu, -1)}>
              Avancer
            </button>
            <button type="button" role="menuitem" disabled={menu >= dives.length - 2} onClick={() => move(menu, 1)}>
              Reculer
            </button>
            <button type="button" role="menuitem" className="danger" onClick={() => remove(menu)}>
              Supprimer
            </button>
          </div>
        )}
      </div>
      {seriesView && view && <div className="series-view-body">{view}</div>}
    </div>
  )
}

/** Vue de la série : les plongées enchaînées (profil réellement suivi), intervalles représentés par une coupure. */
export function SeriesFrieze({ units, intervals, active, onSelect }: FriezeProps) {
  const W = 1000
  const H = 150
  const top = 22
  const bottom = 30
  const cut = 70
  // Profil de chaque plongée jusqu'à l'arrivée en surface (remontée calculée comprise)
  const pieces = units.map((u) => {
    const pts = u.dive.samples.filter((x) => x.t <= u.dive.surfaceTime + 1e-9).map((x) => [x.t, x.depth] as [number, number])
    return pts.length > 1
      ? pts
      : ([
          [0, 0],
          [1, 0],
        ] as [number, number][])
  })
  const durations = pieces.map((p) => p[p.length - 1][0] || 1)
  const totalDive = durations.reduce((a, b) => a + b, 0)
  const avail = W - cut * (pieces.length - 1) - 20
  const maxD = Math.max(10, ...units.map((u) => u.dive.maxDepth))
  const y = (d: number) => top + (d / maxD) * (H - top - bottom)
  const widths = durations.map((d) => (d / totalDive) * avail)
  const out = pieces.map((pts, i) => {
    const w = widths[i]
    // Début de la plongée : marge, plongées précédentes et coupures
    const x0 = 10 + widths.slice(0, i).reduce((a, b) => a + b, 0) + cut * i
    const x = (t: number) => x0 + (t / durations[i]) * w
    const m = units[i].members.map((k) => k + 1)
    const o = {
      path: pts.map(([t, d], k) => `${k ? 'L' : 'M'}${x(t).toFixed(1)},${y(d).toFixed(1)}`).join(''),
      x0,
      x1: x0 + w,
      label: m.length > 1 ? `Plongées ${m[0]}–${m[m.length - 1]}` : `Plongée ${m[0]}`,
    }
    return o
  })
  return (
    <div className="series-frieze">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Vue de la série de plongées">
        <line x1={0} x2={W} y1={y(0)} y2={y(0)} className="frieze-surface" />
        {out.map((o, i) => (
          <g key={i} className={`frieze-unit${i === active ? ' on' : ''}`} onClick={() => onSelect(i)}>
            <rect x={o.x0 - 6} y={0} width={o.x1 - o.x0 + 12} height={H} className="frieze-hit" />
            <path d={o.path} className="frieze-dive" vectorEffect="non-scaling-stroke" />
            {i > 0 && (
              <line
                x1={o.x0 - cut / 2}
                x2={o.x0 - cut / 2}
                y1={top - 6}
                y2={H - bottom + 4}
                className="frieze-cut"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </g>
        ))}
      </svg>
      <div className="frieze-labels">
        {out.map((o, i) => (
          <span key={i}>
            {i > 0 && (
              <span className="frieze-gap" style={{ left: `${((o.x0 - cut / 2) / W) * 100}%` }}>
                {fmtInterval(intervals[i - 1])}
              </span>
            )}
            <button
              type="button"
              className={`frieze-name${i === active ? ' on' : ''}`}
              style={{ left: `${((o.x0 + o.x1) / 2 / W) * 100}%` }}
              onClick={() => onSelect(i)}
            >
              {o.label}
            </button>
          </span>
        ))}
      </div>
    </div>
  )
}
