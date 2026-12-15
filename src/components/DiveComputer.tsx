import { type Settings, maxOperatingDepth } from '../model/buhlmann'
import { type ComputerReadout, SURFACE_MODE_DELAY } from '../model/dive'
import type { DisplayMode, RecPreset } from '../model/modes'
import { fmtDepth, fmtHourMin, fmtMinCeil, fmtMinSec, pct } from '../format'

interface Props {
  r: ComputerReadout
  s: Settings
  /** Fin de la plongée (null tant qu'elle n'est pas terminée) */
  endTime: number | null
  /** Heure de mise à l'eau (horloge simulée = heure de mise à l'eau + temps écoulé) */
  clockStart: Date
  mode: DisplayMode
  recPreset: RecPreset
  /** Ouvre les réglages de l'ordinateur */
  onSettings: () => void
}

function Cell({ label, value, cls = '' }: { label: string; value: string; cls?: string }) {
  return (
    <div className="lcd-cell">
      <div className="lcd-label">{label}</div>
      <div className={`lcd-mid ${cls}`}>{value}</div>
    </div>
  )
}

/** Écran façon ordinateur de plongée (fond noir, segments lumineux). */
export function DiveComputer({ r, s, endTime, clockStart, mode, recPreset, onSettings }: Props) {
  const gear = (
    <button className="gear-btn" onClick={onSettings} aria-label="Réglages de l'ordinateur" title="Réglages de l'ordinateur">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
        <circle cx="12" cy="12" r="3" />
      </svg>
    </button>
  )
  const { state } = r
  const ascending = state.verticalSpeed > 0.05
  const descending = state.verticalSpeed < -0.05
  const speed = Math.abs(state.verticalSpeed)
  const fastAscent = r.phase === 'dive' && state.verticalSpeed > s.ascentRate + 0.05
  const ppO2Alarm = r.ppO2 > s.maxPpO2 + 1e-9
  const tech = mode === 'tech'
  const mix = s.fO2 === 0.21 ? 'AIR' : `NX${pct(s.fO2)}`
  const mod = maxOperatingDepth(s)

  let mainLabel: string
  let mainValue: string
  let mainUnit = ''
  /** Durée de palier affichée à la taille de la profondeur */
  let unitBig = false
  let mainClass = ''
  if (r.surfaceSince !== null) {
    // Sorti de l'eau : encore en mode plongée pendant SURFACE_MODE_DELAY
    mainLabel = 'EN SURFACE'
    mainValue = fmtMinSec(r.surfaceSince)
  } else if (r.nextStop && r.nextStop.kind === 'deco') {
    mainLabel = r.nextStop.atStop ? 'PALIER EN COURS' : 'PALIER OBLIGATOIRE'
    mainValue = `${r.nextStop.depth}m`
    mainUnit = `${fmtMinCeil(r.nextStop.time)}'`
    unitBig = true
    mainClass = 'lcd-warn'
  } else if (r.nextStop && r.nextStop.kind === 'safety' && r.nextStop.atStop) {
    mainLabel = 'PALIER SÉCURITÉ'
    mainValue = `${r.nextStop.depth}m`
    mainUnit = fmtMinSec(r.nextStop.time)
    unitBig = true
    mainClass = 'lcd-safety'
  } else {
    mainLabel = 'SANS PALIER (NDL)'
    mainValue = r.ndl > 99 ? '99+' : fmtMinCeil(Math.floor(r.ndl))
    mainUnit = "min"
    if (r.ndl < 5) mainClass = 'lcd-warn'
  }

  const diveTime = r.surfaceSince !== null && endTime !== null ? endTime : state.t

  // Infraction : verrouillage en mode Loisir uniquement ; en mode Tech, le calcul continue.
  if (r.sos && !tech) {
    return (
      <div className="computer" role="group" aria-label="Écran de l'ordinateur de plongée (mode SOS)">
        <div className="computer-bezel">
          <div className="computer-brand">
            <span>DÉCO·SIM</span>
            <span className="computer-algo">VERROUILLÉ</span>
            {gear}
          </div>
          <div className="lcd lcd-sos-screen">
            <div className="lcd-row lcd-top">
              <div className="lcd-cell">
                <div className="lcd-label">PROF.</div>
                <div className="lcd-big">
                  {fmtDepth(state.depth)}
                  <span className="lcd-unit">m</span>
                </div>
              </div>
              <div className="lcd-cell lcd-right">
                <div className="lcd-label">DURÉE</div>
                <div className="lcd-big">{fmtMinSec(diveTime)}</div>
              </div>
            </div>
            <div className="lcd-sos" aria-live="assertive">SOS</div>
            <div className="lcd-status">
              <span className="lcd-sos-msg">ORDINATEUR VERROUILLÉ</span>
              <br />
              CALCUL DE DÉCOMPRESSION DÉSACTIVÉ
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (r.phase === 'pre' || r.phase === 'surface') {
    const clock = new Date(clockStart.getTime() + state.t * 60000)
    const after = r.phase === 'surface'
    return (
      <div className="computer" role="group" aria-label="Écran de l'ordinateur de plongée (mode surface)">
        <div className="computer-bezel">
          <div className="computer-brand">
            <span>DÉCO·SIM</span>
            <span className="computer-algo">
              {tech ? `TECH · ${mix} · GF ${pct(s.gfLow)}/${pct(s.gfHigh)}` : `LOISIR · ${mix} · ${recPreset}`}
            </span>
            {gear}
          </div>
          <div className="lcd">
            <div className="lcd-row lcd-top">
              <div className="lcd-cell">
                <div className="lcd-label">HEURE</div>
                <div className="lcd-big">{clock.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</div>
              </div>
              <div className="lcd-cell lcd-right">
                <div className="lcd-label">MODE</div>
                <div className="lcd-mid lcd-surface-tag">SURFACE</div>
              </div>
            </div>
            <div className="lcd-main">
              <div className="lcd-label">INTERVALLE SURFACE</div>
              <div className="lcd-huge">{after && r.surfaceSince !== null ? fmtHourMin(r.surfaceSince) : '--:--'}</div>
            </div>
            <div className={`lcd-nofly ${after && r.noFlyRemaining > 0 ? 'on' : ''}`}>
              <div className="lcd-label">NO FLY</div>
              <div className="lcd-nofly-value">
                ✈ {after && r.noFlyRemaining > 0 ? fmtHourMin(Math.ceil(r.noFlyRemaining)) : '--:--'}
              </div>
            </div>
            <div className="lcd-status" aria-live="polite">
              {after && r.sos && (
                <>
                  <span className="lcd-sos-msg">
                    ⚠ INFRACTION : {r.sosReason === 'fast-ascent' ? 'REMONTÉE RAPIDE' : 'PALIER NON RESPECTÉ'}
                  </span>
                  <br />
                </>
              )}
              {after ? 'PLONGÉE TERMINÉE · DÉSATURATION EN COURS' : "PRÊT À PLONGER · TISSUS À L'ÉQUILIBRE"}
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="computer" role="group" aria-label="Écran de l'ordinateur de plongée">
      <div className="computer-bezel">
        <div className="computer-brand">
          <span>DÉCO·SIM</span>
          <span className="computer-algo">
            {tech ? `TECH · ${mix} · GF ${pct(s.gfLow)}/${pct(s.gfHigh)}` : `LOISIR · ${mix} · ${recPreset}`}
          </span>
          {gear}
        </div>
        <div className="lcd">
          <div className="lcd-row lcd-top">
            <div className="lcd-cell">
              <div className="lcd-label">PROF.</div>
              <div className="lcd-big">
                {fmtDepth(state.depth)}
                <span className="lcd-unit">m</span>
              </div>
            </div>
            <div className="lcd-arrow" aria-label={ascending ? 'Remontée' : descending ? 'Descente' : 'Stable'}>
              {ascending ? '▲' : descending ? '▼' : '•'}
              <div className={`lcd-small ${fastAscent ? 'lcd-alarm' : ''}`}>{speed > 0.05 ? `${speed.toFixed(speed < 10 ? 1 : 0)} m/min` : ''}</div>
            </div>
            <div className="lcd-cell lcd-right">
              <div className="lcd-label">DURÉE</div>
              <div className="lcd-big">{fmtMinSec(diveTime)}</div>
            </div>
          </div>

          <div className={`lcd-main ${mainClass}`}>
            <div className="lcd-label">{mainLabel}</div>
            <div className="lcd-huge">
              {mainValue}
              {mainUnit && <span className={`lcd-huge-unit ${unitBig ? 'lcd-huge-unit-big' : ''}`}>{mainUnit}</span>}
            </div>
          </div>

          <div className="lcd-row lcd-grid">
            <Cell label="DTR" value={r.phase === 'dive' ? `${fmtMinCeil(r.tts)}'` : '--'} />
            {tech && (
              <Cell
                label="PLAFOND"
                value={state.ceiling > 0 ? `${state.ceiling.toFixed(1)}m` : '--'}
                cls={r.ceilingViolation ? 'lcd-alarm' : ''}
              />
            )}
            <Cell label="PROF. MAX" value={`${r.maxDepth.toFixed(1)}m`} />
            {tech && (
              <Cell
                label="GF SURF."
                value={`${Math.max(0, Math.round(r.surfGF))}%`}
                cls={r.surfGF > s.gfHigh * 100 ? 'lcd-warn-text' : ''}
              />
            )}
            {tech && <Cell label="GF99" value={`${Math.max(0, Math.round(r.gf99))}%`} />}
            {tech && <Cell label="ppO₂" value={r.ppO2.toFixed(2)} cls={ppO2Alarm ? 'lcd-alarm' : ''} />}
            {tech && <Cell label="MOD" value={`${Math.floor(mod)}m`} cls={state.depth > mod + 1e-6 ? 'lcd-alarm' : ''} />}
            <Cell label="MÉLANGE" value={mix} />
            <Cell label={tech ? 'GF' : 'PRUDENCE'} value={tech ? `${pct(s.gfLow)}/${pct(s.gfHigh)}` : recPreset} />
          </div>

          <div className="lcd-status" aria-live="polite">
            {r.ceilingViolation && (
              <span className="lcd-alarm">
                {r.unfinishedStop !== null
                  ? `⚠ PALIER ${r.unfinishedStop} m NON TERMINÉ — REDESCENDRE`
                  : '⚠ PLAFOND DÉPASSÉ — REDESCENDRE'}
              </span>
            )}
            {!r.ceilingViolation && fastAscent && <span className="lcd-alarm">⚠ REMONTÉE TROP RAPIDE · MAX {s.ascentRate} m/min</span>}
            {!r.ceilingViolation && !fastAscent && ppO2Alarm && <span className="lcd-alarm">⚠ ppO₂ &gt; {s.maxPpO2.toFixed(1).replace('.', ',')} · MOD {Math.floor(mod)} m</span>}
            {!r.ceilingViolation && !fastAscent && !ppO2Alarm && r.phase === 'dive' && r.deco && (
              <span className="lcd-warn-text">MODE DÉCO · PALIERS OBLIGATOIRES</span>
            )}
            {r.surfaceSince !== null && (
              <span>SORTIE DE L'EAU · MODE SURFACE DANS {fmtMinSec(Math.max(0, SURFACE_MODE_DELAY - r.surfaceSince))}</span>
            )}
            {r.surfaceSince === null && !r.ceilingViolation && !fastAscent && !ppO2Alarm && r.phase === 'dive' && !r.deco && (
              <span>{r.ndl < 5 ? 'NDL < 5 MIN' : 'SANS PALIER'}</span>
            )}

          </div>
        </div>
      </div>
    </div>
  )
}
