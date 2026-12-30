import { type ReactNode, useEffect, useRef, useState } from 'react'
import { type Settings, availableGases, beyondMod, gasLabel, gasMod, withGas } from '../model/buhlmann'
import { MiniSurfaceGF } from './MiniSurfaceGF'
import { MiniResidualN2 } from './MiniResidualN2'
import { CNS_ALARM, CNS_WARNING, OTU_WARNING } from '../model/oxygen'
import type { ComputerReadout, Dive } from '../model/dive'
import { MiniProfile } from './MiniProfile'
import { AppLogo } from './AppLogo'
import type { DisplayMode, RecPreset } from '../model/modes'
import { fmtDepth, fmtHourMin, fmtMinCeil, fmtMinSec, pct } from '../format'
import { type AlarmKind, playDecoNotice, useAlarmSound } from './alarmSound'
import { waterTemperature } from '../model/temperature'
import { useHostBattery } from './useHostBattery'

/** Niveau du témoin de batterie quand le navigateur ne donne pas celui de l'appareil (fraction) */
const DEFAULT_BATTERY_LEVEL = 0.75

/** Témoin de batterie de l'écran : boîtier, borne et 4 segments allumés selon le niveau */
function BatteryIcon({ level }: { level: number }) {
  const lit = Math.max(0, Math.min(4, Math.round(level * 4)))
  return (
    <svg
      className="lcd-battery"
      viewBox="0 0 22 11"
      width="22"
      height="11"
      role="img"
      aria-label={`Batterie : ${Math.round(level * 100)} %`}
    >
      <rect x="0.75" y="0.75" width="18.5" height="9.5" rx="1.5" className="lcd-battery-case" />
      <rect x="19.75" y="3.5" width="1.75" height="4" rx="0.5" className="lcd-battery-tip" />
      {[0, 1, 2, 3].map((k) => (
        <rect
          key={k}
          x={2.25 + k * 4.2}
          y="2.25"
          width="3.4"
          height="6.5"
          className={k < lit ? 'lcd-battery-on' : 'lcd-battery-off'}
        />
      ))}
    </svg>
  )
}

/** Heure de la montre à l'instant t (min) de la simulation */
const clockAt = (start: Date, t: number) => new Date(start.getTime() + t * 60000)
const fmtClock = (start: Date, t: number) => clockAt(start, t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** Texte des alarmes, lu par les lecteurs d'écran (l'écran les signale visuellement) */
const ALARM_TEXT: Record<AlarmKind, string> = {
  ceiling: 'Alarme : plafond ou palier non respecté, redescendre',
  fast: 'Alarme : remontée trop rapide',
  ppo2: 'Alarme : ppO₂ maximale dépassée',
}

/** Habillage de l'écran : couleur (fond noir) ou monochrome (cristaux liquides). */
export type Skin = 'color' | 'mono'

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
  skin: Skin
  /** Bascule entre les habillages couleur et monochrome */
  onToggleSkin: () => void
  /** Lecture animée en cours : les alarmes sonores ne retentissent que pendant la lecture */
  playing: boolean
  /** Lecture / pause et retour au début (boutons du boîtier) */
  onPlay: (p: boolean) => void
  onRewind: () => void
  /** Plongée et instant courant, pour le mini profil du boîtier */
  dive: Dive
  t: number
  onSeek: (t: number) => void
  /** Alarmes sonores activées */
  sound: boolean
  onToggleSound: () => void
  /** Propriétaire affiché sous la version sur l'écran d'accueil (vide : rien) */
  owner: string
  /** Bouton « Charger un profil » du boîtier, après lecture / pause */
  profileButton?: ReactNode
  /** Plein écran de l'ordinateur (absent quand le navigateur ne le permet pas) */
  fullscreen?: { active: boolean; onToggle: () => void }
}

function Cell({ label, value, cls = '' }: { label: string; value: string; cls?: string }) {
  return (
    <div className="lcd-cell">
      <div className="lcd-label">{label}</div>
      <div className={`lcd-mid ${cls}`}>
        <span>{value}</span>
      </div>
    </div>
  )
}

/** Écran façon ordinateur de plongée : couleur (fond noir) ou monochrome (cristaux liquides). */
export function DiveComputer({
  r,
  s,
  endTime,
  clockStart,
  mode,
  recPreset,
  onSettings,
  skin,
  onToggleSkin,
  playing,
  onPlay,
  onRewind,
  dive,
  t,
  onSeek,
  sound,
  onToggleSound,
  owner,
  profileButton,
  fullscreen,
}: Props) {
  const mono = skin === 'mono'
  const skinLabel = mono ? 'Écran couleur' : 'Écran monochrome (cristaux liquides)'
  const soundLabel = sound ? 'Couper les alarmes sonores' : 'Activer les alarmes sonores'
  const fsLabel = fullscreen?.active ? 'Quitter le plein écran' : 'Ordinateur en plein écran'
  const gear = (
    <>
      <button className="gear-btn" onClick={onToggleSound} aria-label={soundLabel} title={soundLabel} aria-pressed={sound}>
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M11 5 6 9H2v6h4l5 4z" fill="currentColor" />
          {sound ? <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" /> : <path d="m16 9 6 6M22 9l-6 6" />}
        </svg>
      </button>
      <button className="gear-btn" onClick={onToggleSkin} aria-label={skinLabel} title={skinLabel} aria-pressed={mono}>
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="9" />
          <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
        </svg>
      </button>
      {fullscreen && (
        <button
          className="gear-btn"
          onClick={fullscreen.onToggle}
          aria-label={fsLabel}
          title={fsLabel}
          aria-pressed={fullscreen.active}
        >
          <svg
            viewBox="0 0 24 24"
            width="18"
            height="18"
            aria-hidden="true"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            {fullscreen.active ? (
              <path d="M9 3v4a2 2 0 0 1-2 2H3M21 9h-4a2 2 0 0 1-2-2V3M3 15h4a2 2 0 0 1 2 2v4M15 21v-4a2 2 0 0 1 2-2h4" />
            ) : (
              <path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" />
            )}
          </svg>
        </button>
      )}
      <button className="gear-btn" onClick={onSettings} aria-label="Réglages de l'ordinateur" title="Réglages de l'ordinateur">
        <svg
          viewBox="0 0 24 24"
          width="18"
          height="18"
          aria-hidden="true"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
          <circle cx="12" cy="12" r="3" />
        </svg>
      </button>
    </>
  )
  // Boutons du boîtier, sous l'écran
  const controls = (
    <div className="computer-controls">
      <button className="hw-btn" onClick={onRewind} aria-label="Revenir au début" title="Début">
        ⏮
      </button>
      <button
        className="hw-btn"
        onClick={() => onPlay(!playing)}
        aria-label={playing ? 'Pause' : 'Lecture'}
        title={playing ? 'Pause' : 'Lecture'}
      >
        {playing ? '❚❚' : '▶'}
      </button>
      {profileButton}
      <MiniProfile dive={dive} t={t} onSeek={onSeek} />
    </div>
  )

  const { state } = r
  const ascending = state.verticalSpeed > 0.05
  const descending = state.verticalSpeed < -0.05
  const speed = Math.abs(state.verticalSpeed)
  const fastAscent = r.phase === 'dive' && state.verticalSpeed > s.ascentRate + 0.05
  // Alarme de ppO₂ : au-delà de la MOD du gaz respiré (règle 10 m = 1 bar, voir gasMod)
  const ppO2Alarm = beyondMod(state.depth, state.fO2, s)
  const tech = mode === 'tech'
  const inDive = !(r.sos && !tech) && r.phase !== 'pre' && r.phase !== 'surface'
  /** Alarme prioritaire : plafond ou palier, puis vitesse, puis ppO₂ */
  const alarm: AlarmKind | null = !inDive
    ? null
    : r.ceilingViolation
      ? 'ceiling'
      : fastAscent
        ? 'fast'
        : ppO2Alarm
          ? 'ppo2'
          : null
  useAlarmSound(alarm, sound && playing)
  const hostBattery = useHostBattery()

  // Passage du NDL aux paliers obligatoires pendant la lecture : trois séries de bips brefs et
  // affichage principal qui clignote trois fois. Rien lors d'un déplacement du curseur.
  const deco = inDive && r.nextStop?.kind === 'deco'
  const [decoNotice, setDecoNotice] = useState(false)
  const prevDeco = useRef({ deco, t })
  const noticeTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    const prev = prevDeco.current
    prevDeco.current = { deco, t }
    const forward = t > prev.t && t - prev.t < 1
    if (!deco || prev.deco || !playing || !forward || r.ceilingViolation) return
    if (sound) playDecoNotice()
    setDecoNotice(true)
    window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setDecoNotice(false), 2400)
  }, [deco, t, playing, sound, r.ceilingViolation])
  useEffect(() => () => window.clearTimeout(noticeTimer.current), [])

  /** Gaz respiré : en plongée, celui du moment (changements automatiques) ; sinon le gaz 1 */
  const gas = inDive ? state.fO2 : s.fO2
  // Changement de gaz pendant la lecture : la case GAZ clignote trois fois
  const [gasNotice, setGasNotice] = useState(false)
  const prevGas = useRef({ gas, t })
  const gasTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    const prev = prevGas.current
    prevGas.current = { gas, t }
    const forward = t > prev.t && t - prev.t < 1
    if (gas === prev.gas || !playing || !forward || !inDive) return
    setGasNotice(true)
    window.clearTimeout(gasTimer.current)
    gasTimer.current = window.setTimeout(() => setGasNotice(false), 2400)
  }, [gas, t, playing, inDive])
  useEffect(() => () => window.clearTimeout(gasTimer.current), [])

  // Passage en mode surface pendant la lecture : l'intervalle de surface clignote trois fois
  const surfaceMode = r.phase === 'surface'
  const [surfaceNotice, setSurfaceNotice] = useState(false)
  const prevSurface = useRef({ surfaceMode, t })
  const surfaceTimer = useRef<number | undefined>(undefined)
  useEffect(() => {
    const prev = prevSurface.current
    prevSurface.current = { surfaceMode, t }
    const forward = t > prev.t && t - prev.t < 1
    if (!surfaceMode || prev.surfaceMode || !playing || !forward) return
    setSurfaceNotice(true)
    window.clearTimeout(surfaceTimer.current)
    surfaceTimer.current = window.setTimeout(() => setSurfaceNotice(false), 2400)
  }, [surfaceMode, t, playing])
  useEffect(() => () => window.clearTimeout(surfaceTimer.current), [])

  const mix = gasLabel(gas)
  /**
   * Plongée à l'air : aucun gaz utilisable n'est enrichi en oxygène. MOD, SNC et OTU sont alors masqués ;
   * OTU n'apparaît qu'en mode Tech.
   */
  const airOnly = availableGases(s).every((g) => Math.round(g * 100) === 21)
  const temp = `${Math.round(waterTemperature(state.depth))}°C`
  const mod = gasMod(gas, s)
  const ppO2Cell = <Cell label="ppO₂" value={r.ppO2.toFixed(2)} cls={ppO2Alarm ? 'lcd-alarm' : ''} />
  // Toxicité de l'oxygène : avertissement à 80 % de SNC (300 OTU), alarme clignotante à 100 % de SNC
  const cnsCell = (
    <Cell
      label="SNC"
      value={`${Math.round(r.cns * 100)}%`}
      cls={r.cns >= CNS_ALARM ? 'lcd-alarm' : r.cns >= CNS_WARNING ? 'lcd-warn-text' : ''}
    />
  )
  const otuCell = <Cell label="OTU" value={`${Math.round(r.otu)}`} cls={r.otu >= OTU_WARNING ? 'lcd-warn-text' : ''} />
  const modCell = <Cell label="MOD" value={`${Math.floor(mod)}m`} cls={beyondMod(state.depth, gas, s) ? 'lcd-alarm' : ''} />
  /** Lignes de la grille d'informations (3 colonnes) : fixent la hauteur de l'écran pour ce mode */
  const gridRows = tech ? 3 : 2
  const rootClass = `computer lcd-rows-${gridRows}${mono ? ' skin-mono' : ''}${tech ? ' mode-tech' : ''}`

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
    mainLabel = 'PALIER OBLIGATOIRE'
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
    mainUnit = 'min'
    if (r.ndl < 5) mainClass = 'lcd-warn'
  }

  if (r.ceilingViolation) {
    // Alarme de plafond : le libellé invite à redescendre, la consigne clignote
    mainLabel = '▼ REDESCENDRE ▼'
    if (!r.nextStop || r.nextStop.kind !== 'deco') {
      mainValue = `${Math.ceil(state.ceiling)}m`
      mainUnit = ''
    }
    mainClass = 'lcd-warn lcd-main-alarm'
  }

  const diveTime = r.surfaceSince !== null && endTime !== null ? endTime : state.t

  /**
   * Témoin de batterie, en haut à droite de l'écran : niveau de l'appareil hôte quand le navigateur le
   * fournit, sinon niveau fixe. La batterie n'intervient pas dans la simulation.
   */
  const battery = <BatteryIcon level={hostBattery ?? DEFAULT_BATTERY_LEVEL} />

  /** Contenu de la zone centrale : libellé (palier, NDL, alarme) et consigne */
  const mainContent = (
    <>
      <div className="lcd-label">{mainLabel}</div>
      <div className={`lcd-huge ${alarm === 'ceiling' ? 'lcd-alarm' : ''}`}>
        {mainValue}
        {mainUnit && <span className={`lcd-huge-unit ${unitBig ? 'lcd-huge-unit-big' : ''}`}>{mainUnit}</span>}
      </div>
    </>
  )

  // Infraction : verrouillage en mode Loisir uniquement ; en mode Tech, le calcul continue.
  if (r.sos && !tech) {
    return (
      <div className={rootClass} role="group" aria-label="Écran de l'ordinateur de plongée (mode SOS)">
        <div className="computer-bezel">
          <div className="computer-brand">
            <span>DÉCO·SIM</span>
            <span className="computer-algo">VERROUILLÉ</span>
            {gear}
          </div>
          <div className="lcd lcd-sos-screen">
            {battery}
            <div className="lcd-row lcd-top">
              <div className="lcd-cell">
                <span className="sr-only">Profondeur</span>
                <div className="lcd-big">
                  {fmtDepth(state.depth)}
                  <span className="lcd-unit">m</span>
                </div>
              </div>
              <div className="lcd-cell lcd-right">
                <span className="sr-only">Durée de plongée</span>
                <div className="lcd-big">{fmtMinSec(diveTime)}</div>
              </div>
            </div>
            {/* SOS à la place des paliers, à la même taille */}
            <div className="lcd-main">
              <div className="lcd-label">&nbsp;</div>
              <div className="lcd-huge lcd-sos" aria-live="assertive">
                SOS
              </div>
            </div>
            <div className="lcd-status">
              <span className="lcd-sos-msg">ORDINATEUR VERROUILLÉ</span>
              <br />
              {r.sosReason === 'locked' ? 'INFRACTION À LA PLONGÉE PRÉCÉDENTE' : 'CALCUL DE DÉCOMPRESSION DÉSACTIVÉ'}
            </div>
          </div>
          {controls}
        </div>
      </div>
    )
  }

  if (r.phase === 'pre' || r.phase === 'surface') {
    const clock = clockAt(clockStart, state.t)
    const after = r.phase === 'surface'
    // Intervalle de surface : depuis la fin de cette plongée, ou, avant une plongée successive, depuis la
    // plongée précédente
    const sinceLast = after ? r.surfaceSince : r.priorInterval
    // Plus d'azote résiduel : ni saturation, ni désaturation, ni mini graphique (la ligne d'infos devient la dernière)
    const residual = r.desat > 0
    const lastRow = residual ? '' : ' lcd-last-row'
    const interval = fmtHourMin(sinceLast ?? 0).split(':')
    /** Saturation du compartiment directeur (% M-value surface), nulle une fois sous la pression ambiante */
    const surfSat = Math.max(0, Math.round(r.surfGF))
    const gases = availableGases(s)
    // Gabarit unique des écrans de surface, avant comme après la plongée :
    //  1. heure et interdiction de vol ;
    //  2. intervalle de surface (logo avant une première plongée) ;
    //  3. une ligne : résumé de la plongée terminée, ou liste de contrôle des réglages avant la plongée ;
    //  4. désaturation : saturation du directeur, temps restant et azote résiduel des compartiments ;
    //  5. en Tech, après une infraction, le rappel de l'infraction.
    return (
      <div className={rootClass} role="group" aria-label="Écran de l'ordinateur de plongée (mode surface)">
        <div className="computer-bezel">
          <div className="computer-brand">
            <span>DÉCO·SIM</span>
            <span className="computer-algo">{tech ? 'TECH' : 'LOISIR'}</span>
            {gear}
          </div>
          <div className="lcd">
            {battery}
            {/* Témoin d'interdiction de vol, à gauche de la batterie */}
            {r.noFlyRemaining > 0 && (
              <svg className="lcd-nofly-icon" viewBox="0 0 16 11" width="16" height="11" aria-hidden="true">
                <path d="M15 5.5C15 4.8 14.4 4.7 13.8 4.7H10L6.6 0.5H5.2L7.4 4.7H3.6L2.4 3H1.4L2 5.5L1.4 8H2.4L3.6 6.3H7.4L5.2 10.5H6.6L10 6.3H13.8C14.4 6.3 15 6.2 15 5.5Z" />
              </svg>
            )}
            <div className="lcd-row lcd-top">
              <div className="lcd-cell">
                <div className="lcd-big">
                  <span className="sr-only">Heure </span>
                  {clock.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
              {/* Interdiction de vol : affichée seulement quand elle est en cours */}
              <div className="lcd-cell lcd-right">
                {r.noFlyRemaining > 0 && (
                  <div className="lcd-big lcd-nofly-value">
                    <span className="sr-only">Interdiction de vol </span>
                    {fmtHourMin(Math.ceil(r.noFlyRemaining))}
                  </div>
                )}
              </div>
            </div>
            {sinceLast !== null ? (
              <div className={`lcd-main${surfaceNotice ? ' lcd-main-notice' : ''}`}>
                <div className="lcd-label">INTERVALLE SURFACE</div>
                <div className="lcd-huge">
                  {/* Pendant la lecture, les deux-points battent la seconde, comme une montre */}
                  {interval[0]}
                  <span className={playing ? 'lcd-colon-blink' : ''}>:</span>
                  {interval[1]}
                </div>
              </div>
            ) : (
              // Pas d'intervalle de surface (avant une première plongée) : logo, nom et version de l'application
              <div className="lcd-main lcd-logo">
                <AppLogo />
                <div className="lcd-logo-text">
                  <div className="lcd-logo-name">DÉCO·SIM</div>
                  <div className="lcd-logo-version">v{__APP_VERSION__}</div>
                  {owner && <div className="lcd-logo-owner">{owner}</div>}
                </div>
              </div>
            )}
            {after ? (
              // Résumé de la dernière plongée, et SNC résiduel au nitrox
              <div className={`lcd-info lcd-lastdive${lastRow}`} aria-label="Dernière plongée">
                <span>
                  <span className="lcd-label">MAX</span>
                  {r.maxDepth.toFixed(1)}m
                </span>
                <span>
                  <span className="lcd-label">DURÉE</span>
                  {Math.floor(diveTime)}'
                </span>
                {!airOnly && (
                  <span className={r.cns >= CNS_WARNING ? 'lcd-warn-text' : ''}>
                    <span className="lcd-label">SNC</span>
                    {Math.round(r.cns * 100)}%
                  </span>
                )}
              </div>
            ) : (
              // Avant la plongée : liste de contrôle des réglages, sur une ligne comme le résumé de plongée
              <div className={`lcd-info lcd-lastdive lcd-predive${lastRow}`} aria-label="Réglages avant la plongée">
                <span>
                  <span className="lcd-label">GAZ</span>
                  {gases.length > 1 ? `${gasLabel(s.fO2)}+${gases.length - 1}` : gasLabel(s.fO2)}
                </span>
                {!airOnly && (
                  <span>
                    <span className="lcd-label">MOD</span>
                    {Math.floor(gasMod(s.fO2, s))}m
                  </span>
                )}
                {tech ? (
                  <span>
                    <span className="lcd-label">GF</span>
                    {pct(s.gfLow)}/{pct(s.gfHigh)}
                  </span>
                ) : (
                  <span>
                    <span className="lcd-label">PRUDENCE</span>
                    {recPreset}
                  </span>
                )}
                <span>
                  <span className="lcd-label">ALARMES</span>
                  {sound ? 'ON' : 'OFF'}
                </span>
              </div>
            )}
            {/* Désaturation : saturation du directeur, temps restant et azote résiduel des 16 compartiments ;
                rien quand il ne reste plus d'azote résiduel (même tolérance que le temps de désaturation) */}
            {residual && (
              <div className="lcd-surface-mini">
                <div className="lcd-surface-head">
                  <span className={surfSat > s.gfHigh * 100 ? 'lcd-warn-text' : ''}>
                    <span className="lcd-label">SATURATION</span>
                    {surfSat}%
                  </span>
                  <span>
                    <span className="lcd-label">DESAT</span>
                    {fmtHourMin(Math.ceil(r.desat))}
                  </span>
                </div>
                <MiniResidualN2 tissues={state.tissues} s={s} />
              </div>
            )}
            {/* Infraction (mode Tech seulement : en Loisir, l'ordinateur est verrouillé) ; ligne réservée avant la
                plongée aussi, pour que le mini graphique garde la même taille */}
            {tech && (
              <div className="lcd-infraction">
                {after && r.sos && (
                  <>
                    <span className="lcd-sos-msg">⚠ INFRACTION</span>{' '}
                    {r.sosReason === 'fast-ascent' ? 'REMONTÉE RAPIDE' : 'PALIER NON RESPECTÉ'}
                  </>
                )}
              </div>
            )}
          </div>
          {controls}
        </div>
      </div>
    )
  }

  return (
    <div className={rootClass} role="group" aria-label="Écran de l'ordinateur de plongée">
      <div className="computer-bezel">
        <div className="computer-brand">
          <span>DÉCO·SIM</span>
          <span className="computer-algo">
            {/* Gaz et conservatisme sont affichés à l'écran : seul le mode figure sur la bordure */}
            {tech ? 'TECH' : 'LOISIR'}
          </span>
          {gear}
        </div>
        <div className="lcd">
          {battery}
          <div className="lcd-row lcd-top lcd-top-3">
            <div className="lcd-cell">
              <span className="sr-only">Profondeur</span>
              <div className={`lcd-big ${alarm === 'ppo2' ? 'lcd-alarm' : ''}`}>
                {fmtDepth(state.depth)}
                <span className="lcd-unit">m</span>
              </div>
            </div>
            <div
              className={`lcd-arrow ${fastAscent ? 'lcd-arrow-alarm' : ''}`}
              aria-label={ascending ? 'Remontée' : descending ? 'Descente' : 'Stable'}
            >
              <span className={fastAscent ? 'lcd-alarm' : ''}>{ascending ? '▲' : descending ? '▼' : '\u00a0'}</span>
              <div className={`lcd-small ${fastAscent ? 'lcd-alarm' : ''}`}>
                {speed > 0.05 ? `${speed.toFixed(speed < 10 ? 1 : 0)} m/min` : ''}
              </div>
            </div>
            <div className="lcd-cell lcd-right">
              <span className="sr-only">Durée de plongée</span>
              <div className="lcd-big">{fmtMinSec(diveTime)}</div>
            </div>
          </div>

          {tech ? (
            <>
              {/* Tech : zone centrale en deux moitiés, paliers (ou NDL) à gauche, mini-graphique « % M-value surface » à droite */}
              <div className={`lcd-main lcd-main-split ${mainClass}${decoNotice && deco ? ' lcd-main-notice' : ''}`}>
                <div className="lcd-main-left">{mainContent}</div>
                <div className="lcd-main-right">
                  <MiniSurfaceGF tissues={state.tissues} depth={state.depth} s={withGas(s, state.fO2)} leading={r.leading} />
                </div>
              </div>
              {/* Tech : ligne d'informations entre la zone centrale et la grille */}
              <div className="lcd-info">
                <span title="Température de l'eau">
                  <span className="sr-only">Température de l'eau </span>
                  {temp}
                </span>
                <span title="Facteurs de gradient">
                  <span className="sr-only">Facteurs de gradient </span>
                  GF {pct(s.gfLow)}/{pct(s.gfHigh)}
                </span>
                <span title="Heure actuelle">
                  <span className="sr-only">Heure </span>
                  {fmtClock(clockStart, state.t)}
                </span>
              </div>
            </>
          ) : (
            <div className={`lcd-main ${mainClass}${decoNotice && deco ? ' lcd-main-notice' : ''}`}>
              {/* Loisir : température et prudence dans les coins de la zone centrale, pour alléger la grille */}
              <span className="lcd-corner lcd-corner-l" title="Température de l'eau">
                {temp}
              </span>
              <span className="lcd-corner lcd-corner-r" title="Niveau de prudence">
                {recPreset}
              </span>
              {mainContent}
            </div>
          )}

          {/* Grille d'informations (3 colonnes), remplie ligne après ligne, sans trou :
              1. DTR, PROF. MAX, GAZ (identique dans les deux modes) ;
              2. MOD, ppO₂, SNC — à l'air, seule la ppO₂ reste (en Tech) ;
              3. (Tech) OTU, GF99, GF SURF. */}
          <div className="lcd-row lcd-grid">
            <Cell label="DTR" value={r.phase === 'dive' ? `${fmtMinCeil(r.tts)}'` : '--'} />
            <Cell label="PROF. MAX" value={`${r.maxDepth.toFixed(1)}m`} />
            {/* À l'air, la case GAZ porte seule l'alarme de ppO₂ (MOD masquée) */}
            <Cell label="GAZ" value={mix} cls={airOnly && ppO2Alarm ? 'lcd-alarm' : gasNotice ? 'lcd-notice' : ''} />
            {!airOnly && modCell}
            {/* ppO₂ entre MOD et SNC dans les deux modes (en Loisir, seulement au nitrox) */}
            {(tech || !airOnly) && ppO2Cell}
            {!airOnly && cnsCell}
            {tech && !airOnly && otuCell}
            {tech && <Cell label="GF99" value={`${Math.max(0, Math.round(r.gf99))}%`} />}
            {tech && (
              <Cell
                label="GF SURF."
                value={`${Math.max(0, Math.round(r.surfGF))}%`}
                cls={r.surfGF > s.gfHigh * 100 ? 'lcd-warn-text' : ''}
              />
            )}
          </div>

          <div className="sr-only" aria-live="assertive">
            {alarm ? ALARM_TEXT[alarm] : ''}
          </div>
        </div>
        {controls}
      </div>
    </div>
  )
}
