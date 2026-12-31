import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Settings, maxOperatingDepth, withGas } from './model/buhlmann'
import { type DisplayMode, effectiveSettings } from './model/modes'
import { type ComputerSetup, DEFAULT_SETUP, parseSetup } from './model/setup'
import { type ProfileSegment, readout } from './model/dive'
import { diveErrors, referenceAscent } from './model/reference'
import { DiveComputer } from './components/DiveComputer'
import { ProfileChart } from './components/ProfileChart'
import { TissueChart } from './components/TissueChart'
import { TissueTimeChart } from './components/TissueTimeChart'
import { DesaturationChart } from './components/DesaturationChart'
import { ProfileEditor } from './components/ProfileEditor'
import { AscentPanel } from './components/AscentPanel'
import { SketchTab } from './components/SketchTab'
import { ascentSummary } from './components/ascentSummary'
import { HelpButton } from './components/HelpButton'
import type { Skin } from './components/DiveComputer'
import { unlockAudio } from './components/alarmSound'
import { DisclaimerDialog } from './components/DisclaimerDialog'
import { PanelTitle } from './components/Collapsible'
import { SettingsDialog } from './components/SettingsDialog'
import { TimeControls } from './components/TimeControls'
import { UserGuide } from './components/UserGuide'
import { HelpContext } from './components/helpContext'
import { ScenarioPicker } from './components/ScenarioPicker'
import { DEMO, isDemo, scenarioDescription, scenarioProfile, scenarioSetup, scenarioTitle } from './components/scenarioValue'
import { useScenarios } from './hooks/useScenarios'
import { useStickyTop } from './components/useStickyTop'
import { useMediaQuery } from './components/useMediaQuery'
import { DemoNote, type NotePos } from './components/DemoNote'
import { fullscreenSupported, useFullscreen } from './components/useFullscreen'
import { SeriesBar, SeriesFrieze } from './components/SeriesBar'
import { InstallBanner } from './components/InstallBanner'
import { type ThemeChoice, parseThemeChoice, useTheme } from './components/theme'
import { CURRENT_DIVE, type DiveSource, type SeriesState, gasOf, initialSeries } from './components/seriesState'
import { DEMO_SCENARIOS, demoSetup } from './model/demos'
import { OWNER_MAX } from './components/SettingsPanel'
import { buildSeries, previousDiveSettings } from './model/series'
import '@fontsource/dotgothic16/latin-400.css'
import './App.css'

interface Saved extends ComputerSetup {
  skin: Skin
  sound: boolean
  /** Propriétaire affiché sur l'écran d'accueil de l'ordinateur */
  owner: string
  /** Interface simple (débutants) ou avancée */
  level: UiLevel
  /** Thème de l'interface (Nuit, Lagon, ou celui de l'appareil) */
  theme: ThemeChoice
}

/**
 * Niveau de l'interface. Simple : ordinateur en Loisir, sans plongées successives, graphiques avancés ni
 * démonstrations du mode Tech. Rien n'est perdu : les réglages Tech et la série reviennent en mode avancé.
 */
type UiLevel = 'simple' | 'advanced'
/** Série réduite à la plongée en cours (mode simple) */
const SOLO_SERIES = initialSeries()

const STORAGE_KEY = 'ordi-plongee:v2'
const DEFAULT_OWNER = 'R. CADDOUX - CLICHY PLONGÉE'

/**
 * Réglages conservés d'une visite à l'autre. Le profil n'en fait pas partie : la page s'ouvre
 * toujours sans profil (zone de dessin vierge) ; les profils mémorisés restent disponibles.
 */
function load(): Saved {
  // Première visite : interface simple
  const fallback: Saved = { ...DEFAULT_SETUP, skin: 'color', sound: true, owner: DEFAULT_OWNER, level: 'simple', theme: 'auto' }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const v = JSON.parse(raw) as Partial<Saved>
    return {
      ...parseSetup(v),
      skin: v.skin === 'mono' ? 'mono' : 'color',
      sound: v.sound !== false,
      owner: typeof v.owner === 'string' ? v.owner.slice(0, OWNER_MAX) : DEFAULT_OWNER,
      // Réglages enregistrés avant l'existence des niveaux : l'interface complète, comme jusque-là
      level: v.level === 'simple' ? 'simple' : 'advanced',
      theme: parseThemeChoice(v.theme),
    }
  } catch {
    return fallback
  }
}

export default function App() {
  const initial = useMemo(() => load(), [])
  const [profile, setProfile] = useState<ProfileSegment[]>([])
  // Réglages de l'utilisateur (enregistrés) ; `#mode=` dans l'adresse impose le mode au chargement
  const [ownSetup, setOwnSetup] = useState<ComputerSetup>(() => {
    const m = /mode=(loisir|tech)/.exec(window.location.hash)
    const { settings, mode, recPreset } = initial
    return { settings, recPreset, mode: m ? (m[1] as DisplayMode) : mode }
  })
  const [skin, setSkin] = useState<Skin>(initial.skin)
  const [sound, setSound] = useState(initial.sound)
  const [owner, setOwner] = useState(initial.owner)
  const [level, setLevel] = useState<UiLevel>(initial.level)
  const advanced = level === 'advanced'
  const [themeChoice, setThemeChoice] = useState<ThemeChoice>(initial.theme)
  const theme = useTheme(themeChoice)
  const [t, setT] = useState(() => {
    const m = /t=([\d.]+)/.exec(window.location.hash)
    return m ? Number(m[1]) : 0
  })
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(10)
  const [guideOpen, setGuideOpen] = useState(false)
  const [guideSection, setGuideSection] = useState<string | undefined>()
  const openGuide = useCallback((section?: string) => {
    setGuideSection(section)
    setGuideOpen(true)
  }, [])
  // Pavé « Profil de plongée » : repliable, toujours ouvert au chargement (y compris sur mobile)
  const [profileCollapsed, setProfileCollapsed] = useState(false)
  // Onglet du pavé « Profil de plongée » : saisie des segments ou protocole de remontée
  // Scénarios mémorisés : menu sur le boîtier de l'ordinateur, mémorisation depuis le pavé « Profil de plongée »
  const { scenarios, save: saveScenario, remove: removeScenario } = useScenarios()
  const [selectedScenario, setSelectedScenario] = useState('')
  const [profileTab, setProfileTab] = useState<'segments' | 'sketch' | 'ascent'>('sketch')
  // Profil dessiné dans l'onglet Dessin : conservé quand on change d'onglet ou qu'on replie le pavé
  const [sketchDraft, setSketchDraft] = useState<ProfileSegment[] | null>(null)
  // Horloge simulée : la mise à l'eau a lieu à l'heure d'ouverture de la page
  const [clockStart] = useState(() => {
    const d = new Date()
    d.setSeconds(0, 0)
    return d
  })
  const [settingsOpen, setSettingsOpen] = useState(false)
  // Démonstration ou profil mémorisé chargé avec ses réglages : ils remplacent temporairement ceux de
  // l'utilisateur, qui restent enregistrés et reviennent dès qu'on charge un autre profil, dessine ou
  // efface. Les modifications faites entre-temps ne valent que pour ce profil (« Mémoriser » à nouveau
  // les conserve avec lui). `owner` : valeur du menu du profil auquel ces réglages appartiennent.
  const [profileEnv, setProfileEnv] = useState<{ owner: string; setup: ComputerSetup } | null>(null)
  const envActive = profileEnv !== null && profileEnv.owner === selectedScenario
  const chosen: ComputerSetup = envActive ? profileEnv.setup : ownSetup
  // Mode simple : ordinateur en Loisir, sans toucher au mode choisi (il revient en mode avancé)
  const active: ComputerSetup = useMemo(
    () => (advanced || chosen.mode === 'loisir' ? chosen : { ...chosen, mode: 'loisir' }),
    [advanced, chosen],
  )
  const updateSetup = (patch: Partial<ComputerSetup>) => {
    if (envActive) setProfileEnv({ owner: profileEnv.owner, setup: { ...profileEnv.setup, ...patch } })
    else setOwnSetup((cur) => ({ ...cur, ...patch }))
  }
  /**
   * Profil mémorisé avec les réglages en cours : s'ils étaient ceux d'un profil chargé (démonstration ou
   * profil mémorisé), ils restent en place, attachés au nouveau profil ; sinon, les réglages de
   * l'utilisateur restent actifs.
   */
  const keepEnvFor = (title: string) => {
    if (envActive) setProfileEnv({ owner: title, setup: profileEnv.setup })
  }
  const tech = active.mode === 'tech'
  // Explication de la démonstration chargée, en fenêtre discrète sur « Visualisation de la plongée » :
  // fermée par défaut et à chaque chargement, ouverte par le bouton « Explications » ; on peut la déplacer
  const [descOpen, setDescOpen] = useState(false)
  const [notePos, setNotePos] = useState<NotePos>(null)
  const demoDescription = scenarioDescription(selectedScenario)
  // Réglages réellement utilisés : en Loisir, GF du pré-réglage P0/P1/P2 et un seul gaz
  const eff = useMemo<Settings>(
    () => effectiveSettings(active.settings, active.mode, active.recPreset),
    [active.settings, active.mode, active.recPreset],
  )
  // Colonne de l'ordinateur collante sur grand écran : l'affichage reste visible à côté des graphiques
  const { ref: computerColRef, headerRef } = useStickyTop<HTMLDivElement>()
  // Ordinateur en plein écran : le conteneur passe en plein écran, l'ordinateur est agrandi au centre
  const fs = useFullscreen<HTMLDivElement, HTMLDivElement>()
  const canFullscreen = useMemo(() => fullscreenSupported(), [])
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...ownSetup, skin, sound, owner, level, theme: themeChoice } satisfies Saved))
    } catch {
      // stockage indisponible (navigation privée, iframe) : on continue sans sauvegarde
    }
  }, [ownSetup, skin, sound, owner, level, themeChoice])

  // Plongées successives : les plongées précédentes (copies de profils mémorisés ou de démonstrations,
  // avec leur gaz) puis la plongée en cours, celle du pavé « Profil de plongée », toujours la dernière.
  // Les réglages de l'ordinateur sont communs à la série ; chaque plongée a son gaz.
  const [seriesState, setSeriesState] = useState<SeriesState>(initialSeries)
  const series: SeriesState = useMemo(
    () => ({
      ...(advanced ? seriesState : SOLO_SERIES),
      dives: (advanced ? seriesState : SOLO_SERIES).dives.map((d) =>
        d.id === CURRENT_DIVE ? { ...d, title: scenarioTitle(selectedScenario), profile, gas: gasOf(active.settings) } : d,
      ),
    }),
    [advanced, seriesState, selectedScenario, profile, active.settings],
  )
  const diveSources: DiveSource[] = useMemo(
    () => [
      // Profil mémorisé sans réglages (anciennes versions) : gaz des réglages en cours
      ...scenarios.map((x) => ({ title: x.title, profile: x.profile, gas: gasOf((x.setup ?? ownSetup).settings), demo: false })),
      ...DEMO_SCENARIOS.map((x) => ({ title: x.title, profile: x.profile, gas: gasOf(demoSetup(x).settings), demo: true })),
    ],
    [scenarios, ownSetup],
  )
  // Après le dernier segment saisi, l'ordinateur gère la remontée et les paliers.
  // Mode Loisir : un palier quitté trop tôt reste exigé tant qu'il n'est pas terminé.
  const units = useMemo(
    () =>
      buildSeries(
        series.dives.map((d) => ({
          profile: d.profile,
          settings:
            d.id === CURRENT_DIVE ? eff : previousDiveSettings(active, d.gas),
        })),
        series.intervals,
        !tech,
      ),
    [series, eff, active, tech],
  )
  // Plongée simulée montrée par l'ordinateur et les graphiques : celle qui contient la plongée sélectionnée
  const unitIndex = Math.max(0, units.findIndex((u) => u.members.includes(series.active)))
  const unit = units[unitIndex]
  const dive = unit.dive
  /** Réglages de la plongée montrée (gaz de la plongée) */
  const ds = unit.settings
  /** La plongée montrée n'est pas la plongée en cours : le pavé « Profil de plongée » modifie une autre plongée */
  const viewingPrevious = !unit.members.includes(series.dives.length - 1)
  // Heure de mise à l'eau : celle d'ouverture de la page pour la première plongée, puis décalée des
  // plongées et intervalles précédents
  const unitClock = useMemo(() => {
    let offset = 0
    for (let k = 0; k < unitIndex; k++) offset += units[k].dive.surfaceTime + series.intervals[units[k + 1].members[0] - 1]
    return new Date(clockStart.getTime() + offset * 60000)
  }, [units, unitIndex, series.intervals, clockStart])
  /** Changer de plongée : la lecture revient au début */
  const changeSeries = (next: SeriesState) => {
    const before = units.findIndex((u) => u.members.includes(series.active))
    setSeriesState(next)
    if (next.active !== series.active || before !== unitIndex) {
      setPlaying(false)
      setT(0)
    }
  }
  const mobile = useMediaQuery('(max-width: 820px)')
  // Vue de la série, dans le pavé de la série : un clic sur une plongée la sélectionne
  const seriesFrieze = (
    <SeriesFrieze
      units={units}
      intervals={units.slice(1).map((u) => series.intervals[u.members[0] - 1])}
      active={unitIndex}
      onSelect={(k) => changeSeries({ ...series, active: units[k].members[units[k].members.length - 1] })}
    />
  )
  // Protocole de référence et erreurs de procédure, pour le graphique de visualisation
  const reference = useMemo(() => referenceAscent(dive, ds), [dive, ds])
  const errors = useMemo(() => diveErrors(dive, ds), [dive, ds])
  const tc = Math.min(t, dive.totalTime)
  const r = useMemo(() => readout(dive, tc, ds), [dive, tc, ds])

  // Lecture animée : `speed` minutes de plongée par minute réelle
  const last = useRef<number | null>(null)
  /** Lecture / pause (barre de temps et boutons de l'ordinateur sur mobile) */
  const handlePlay = (p: boolean) => {
    if (p && tc >= dive.totalTime) setT(0)
    // Le son n'est permis qu'après une action de l'utilisateur
    if (p) unlockAudio()
    setPlaying(p)
  }

  useEffect(() => {
    if (!playing) return
    let raf = 0
    const tick = (now: number) => {
      const prev = last.current ?? now
      last.current = now
      setT((cur) => {
        const next = cur + ((now - prev) / 60000) * speed
        if (next >= dive.totalTime) {
          setPlaying(false)
          return dive.totalTime
        }
        return next
      })
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => {
      cancelAnimationFrame(raf)
      last.current = null
    }
  }, [playing, speed, dive.totalTime])

  /** Charge un profil du menu (démonstration ou profil mémorisé), avec ses réglages */
  const loadScenario = (v: string) => {
    setSelectedScenario(v)
    // Démonstration ou profil mémorisé avec réglages : ses propres réglages, repris tels quels à chaque
    // chargement (profil mémorisé sans réglages : ceux de l'utilisateur)
    const setup = scenarioSetup(v, scenarios)
    setProfileEnv(setup ? { owner: v, setup } : null)
    const p = scenarioProfile(v, scenarios)
    if (p) {
      // Nouveau scénario : la plongée revient au début, et la zone de dessin le montre
      setProfile(p)
      setSketchDraft(null)
      setPlaying(false)
      setT(0)
    }
  }
  const picker = (
    <ScenarioPicker
      scenarios={scenarios}
      selected={selectedScenario}
      sources={diveSources}
      advanced={advanced}
      onSelect={(v) => {
        loadScenario(v)
        setDescOpen(false)
      }}
      onDelete={(title) => {
        removeScenario(title)
        setSelectedScenario('')
      }}
    />
  )
  return (
    <HelpContext.Provider value={openGuide}>
    <div className="app">
      <header className="app-header" ref={headerRef}>
        <div className="title-row">
          <h1>
            Déco·Sim <span className="title-sub">Bühlmann ZH-L16C + GF</span>
          </h1>
          {/* Niveau de l'interface : simple pour débuter, avancé pour tout l'outil */}
          <div className="seg level-switch" role="radiogroup" aria-label="Niveau de l'interface">
            {(
              [
                ['simple', 'Simple', 'Interface pour débuter : mode Loisir, graphiques essentiels'],
                ['advanced', 'Avancé', 'Tout l’outil : mode Tech, plongées successives, graphiques détaillés'],
              ] as const
            ).map(([k, label, hint]) => (
              <button key={k} role="radio" aria-checked={level === k} className={level === k ? 'on' : ''} title={hint} onClick={() => setLevel(k)}>
                {label}
              </button>
            ))}
          </div>
          {/* Mobile : un seul bouton, qui affiche le niveau courant et passe à l'autre (même rôle que ci-dessus) */}
          <button
            type="button"
            className="level-toggle"
            onClick={() => setLevel(advanced ? 'simple' : 'advanced')}
            aria-label={advanced ? 'Interface avancée : passer à l’interface simple' : 'Interface simple : passer à l’interface avancée'}
            title={advanced ? 'Passer à l’interface simple' : 'Passer à l’interface avancée'}
          >
            {advanced ? 'Avancé' : 'Simple'}
          </button>
          {/* Thème : passe de Nuit (sombre) à Lagon (clair) et inversement ; le choix est mémorisé */}
          <button
            className="guide-link theme-btn"
            onClick={() => setThemeChoice(theme === 'nuit' ? 'lagon' : 'nuit')}
            aria-label={theme === 'nuit' ? 'Passer au thème clair' : 'Passer au thème sombre'}
            title={theme === 'nuit' ? 'Thème clair (Lagon)' : 'Thème sombre (Nuit)'}
          >
            {theme === 'nuit' ? (
              // Soleil
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="4" />
                <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
              </svg>
            ) : (
              // Lune
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
              </svg>
            )}
          </button>
          <button
            className="guide-link"
            onClick={() => openGuide()}
            aria-label="Mode d'emploi"
            title="Mode d'emploi"
          >
            {/* Livre ouvert */}
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2z" />
              <path d="M22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />
            </svg>
            <span className="guide-label" aria-hidden="true">
              Mode d'emploi
            </span>
          </button>
        </div>
      </header>
      <InstallBanner />

      <main className="layout">
        <div className="col-computer" ref={computerColRef}>
          <div className="computer-fs" ref={fs.containerRef}>
          <div className="computer-fs-inner" ref={fs.contentRef}>
          <DiveComputer
            r={r}
            s={ds}
            endTime={dive.endTime}
            clockStart={unitClock}
            mode={active.mode}
            recPreset={active.recPreset}
            onSettings={() => setSettingsOpen(true)}
            skin={skin}
            onToggleSkin={() => setSkin((k) => (k === 'mono' ? 'color' : 'mono'))}
            playing={playing}
            onPlay={handlePlay}
            onRewind={() => setT(0)}
            dive={dive}
            t={tc}
            onSeek={setT}
            sound={sound}
            owner={owner}
            onToggleSound={() => {
              if (!sound) unlockAudio()
              setSound(!sound)
            }}
            profileButton={picker}
            fullscreen={canFullscreen ? { active: fs.active, onToggle: fs.toggle } : undefined}
          />
          </div>
          </div>
          <section className="panel panel-profile">
            <PanelTitle level="h2" help="guide-profil" collapsed={profileCollapsed} onToggle={() => setProfileCollapsed((c) => !c)}>
              Profil de plongée
            </PanelTitle>
            {!profileCollapsed && (
              <>
                {viewingPrevious && (
                  // Plongée précédente affichée : ce pavé modifie toujours la plongée en cours
                  <p className="series-notice">
                    L'ordinateur et les graphiques montrent la plongée {unit.members.map((k) => k + 1).join(' et ')}. Ce
                    pavé modifie la plongée en cours (plongée {series.dives.length}).{' '}
                    <button type="button" className="demo-note-link" onClick={() => changeSeries({ ...series, active: series.dives.length - 1, seriesView: false })}>
                      Voir la plongée en cours
                    </button>
                  </p>
                )}
                <div className="profile-tabs">
                  <div className="seg" role="tablist" aria-label="Contenu du pavé">
                    <button
                      id="tab-sketch"
                      role="tab"
                      aria-selected={profileTab === 'sketch'}
                      aria-controls="sketch-tabpanel"
                      className={profileTab === 'sketch' ? 'on' : ''}
                      onClick={() => setProfileTab('sketch')}
                    >
                      Dessin
                    </button>
                    <button
                      id="tab-segments"
                      role="tab"
                      aria-selected={profileTab === 'segments'}
                      aria-controls="segments-tabpanel"
                      className={profileTab === 'segments' ? 'on' : ''}
                      onClick={() => setProfileTab('segments')}
                    >
                      Segments
                    </button>
                    <button
                      id="tab-ascent"
                      role="tab"
                      aria-selected={profileTab === 'ascent'}
                      aria-controls="ascent-tabpanel"
                      title="Protocole de remontée : durée de la remontée finale, paliers compris"
                      className={profileTab === 'ascent' ? 'on' : ''}
                      onClick={() => setProfileTab('ascent')}
                    >
                      Remontée · <span className="tab-summary">{ascentSummary(r, dive, tech)}</span>
                    </button>
                  </div>
                  {profileTab === 'ascent' && <HelpButton section="guide-protocole" label="Protocole de remontée" />}
                  {profileTab === 'sketch' && <HelpButton section="guide-dessin" label="Dessiner le profil" />}
                </div>
                {profileTab === 'segments' ? (
                  <div id="segments-tabpanel" role="tabpanel" aria-labelledby="tab-segments">
                    <ProfileEditor
                      profile={profile}
                      onChange={setProfile}
                      scenarios={scenarios}
                      selected={selectedScenario}
                      onSave={(title) => {
                        saveScenario(title, profile, active)
                        keepEnvFor(title)
                        setSelectedScenario(title)
                      }}
                      mod={maxOperatingDepth(eff)}
                      maxAscentRate={eff.ascentRate}
                      onClear={() => {
                        // Plus aucun segment : retour à une plongée vide, lecture au début
                        setProfile([])
                        setSketchDraft(null)
                        setSelectedScenario('')
                        setPlaying(false)
                        setT(0)
                      }}
                    />
                  </div>
                ) : profileTab === 'sketch' ? (
                  <div id="sketch-tabpanel" role="tabpanel" aria-labelledby="tab-sketch">
                    <SketchTab
                      profile={profile}
                      maxAscentRate={eff.ascentRate}
                      onApply={(p) => {
                        // Profil dessiné ou modifié : remplace le profil actuel
                        setProfile(p)
                        setSelectedScenario('')
                        setPlaying(false)
                        setT(0)
                      }}
                      draft={sketchDraft}
                      onDraft={setSketchDraft}
                      scenarios={scenarios}
                      saveTitle={scenarioTitle(selectedScenario)}
                      onSave={(title, p) => {
                        // Mémorisé depuis le dessin : le profil est aussi utilisé
                        saveScenario(title, p, active)
                        keepEnvFor(title)
                        setSelectedScenario(title)
                        if (p !== profile) {
                          setProfile(p)
                          setPlaying(false)
                          setT(0)
                        }
                      }}
                    />
                  </div>
                ) : (
                  <AscentPanel r={r} dive={dive} s={ds} tech={tech} />
                )}
              </>
            )}
          </section>
        </div>
        <div className="col-charts">
          <ProfileChart
            dive={dive}
            // Plongées successives, en bas du pavé (pastilles réduites sur mobile)
            footer={advanced && <SeriesBar series={series} onChange={changeSeries} tech={tech} activeMembers={unit.members} sources={diveSources} canAdd={profile.length > 0} view={seriesFrieze} compact={mobile} />}
            t={tc}
            onSeek={setT}
            tech={tech}
            reference={reference}
            errors={errors}
            // L'explication porte sur la démonstration chargée, c'est-à-dire la plongée en cours
            noteButton={demoDescription && !viewingPrevious ? { open: descOpen, onOpen: () => setDescOpen(true) } : undefined}
            note={
              demoDescription &&
              !viewingPrevious &&
              descOpen && (
                <DemoNote
                  title={scenarioTitle(selectedScenario)}
                  text={demoDescription}
                  pos={notePos}
                  onMove={setNotePos}
                  onClose={() => setDescOpen(false)}
                  // Démonstration citée : chargée à la place, l'explication reste ouverte sur la nouvelle
                  onOpenDemo={(title) => loadScenario(DEMO + title)}
                />
              )
            }
          >
            <TimeControls
              t={tc}
              total={dive.totalTime}
              playing={playing}
              speed={speed}
              onSeek={setT}
              onPlay={handlePlay}
              onSpeed={setSpeed}
            />
          </ProfileChart>
          {/* Charge à l'instant et au cours du temps : côte à côte quand la place le permet */}
          <div className="charts-pair">
            <TissueChart
              tissues={r.state.tissues}
              depth={r.state.depth}
              s={withGas(ds, r.state.fO2)}
              leading={r.leading}
              tech={tech}
              t={tc}
              simple={!advanced}
            />
            {advanced && <TissueTimeChart dive={dive} t={tc} s={ds} onSeek={setT} />}
          </div>
          {advanced && <DesaturationChart dive={dive} t={tc} s={ds} leading={r.leading} onSeek={setT} />}
        </div>
      </main>
      <UserGuide open={guideOpen} section={guideSection} onClose={() => setGuideOpen(false)} />
      <DisclaimerDialog />
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        s={active.settings}
        onChange={(v) => updateSetup({ settings: v })}
        mode={active.mode}
        onMode={(v) => updateSetup({ mode: v })}
        recPreset={active.recPreset}
        onRecPreset={(v) => updateSetup({ recPreset: v })}
        owner={owner}
        onOwner={setOwner}
        advanced={advanced}
        profileSettings={
          envActive ? { title: scenarioTitle(selectedScenario), demo: isDemo(selectedScenario) } : undefined
        }
      />
    </div>
    </HelpContext.Provider>
  )
}
