import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { type Settings, maxOperatingDepth, withGas } from './model/buhlmann'
import { type DisplayMode, effectiveSettings } from './model/modes'
import { type ComputerSetup, DEFAULT_SETUP, parseSetup } from './model/setup'
import { type ProfileSegment, buildDive, readout } from './model/dive'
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
import { DemoNote, type NotePos } from './components/DemoNote'
import { fullscreenSupported, useFullscreen } from './components/useFullscreen'
import '@fontsource/dotgothic16/latin-400.css'
import './App.css'

interface Saved extends ComputerSetup {
  skin: Skin
  sound: boolean
}

const STORAGE_KEY = 'ordi-plongee:v2'

/**
 * Réglages conservés d'une visite à l'autre. Le profil n'en fait pas partie : la page s'ouvre
 * toujours sans profil (zone de dessin vierge) ; les profils mémorisés restent disponibles.
 */
function load(): Saved {
  const fallback: Saved = { ...DEFAULT_SETUP, skin: 'color', sound: true }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const v = JSON.parse(raw) as Partial<Saved>
    return {
      ...parseSetup(v),
      skin: v.skin === 'mono' ? 'mono' : 'color',
      sound: v.sound !== false,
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
  const active: ComputerSetup = envActive ? profileEnv.setup : ownSetup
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
  // fermée par défaut et à chaque chargement, ouverte par le bouton « Explication » ; on peut la déplacer
  const [descOpen, setDescOpen] = useState(false)
  const [notePos, setNotePos] = useState<NotePos>(null)
  const demoDescription = scenarioDescription(selectedScenario)
  // Réglages réellement utilisés : en Loisir, GF du pré-réglage P0/P1/P2 et un seul gaz
  const eff = useMemo<Settings>(
    () => effectiveSettings(active.settings, active.mode, active.recPreset),
    [active.settings, active.mode, active.recPreset],
  )
  // Colonne de l'ordinateur collante sur grand écran : l'affichage reste visible à côté des graphiques
  const computerColRef = useStickyTop<HTMLDivElement>()
  // Ordinateur en plein écran : le conteneur passe en plein écran, l'ordinateur est agrandi au centre
  const fs = useFullscreen<HTMLDivElement, HTMLDivElement>()
  const canFullscreen = useMemo(() => fullscreenSupported(), [])
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...ownSetup, skin, sound } satisfies Saved))
    } catch {
      // stockage indisponible (navigation privée, iframe) : on continue sans sauvegarde
    }
  }, [ownSetup, skin, sound])

  // Après le dernier segment saisi, l'ordinateur gère la remontée et les paliers.
  // Mode Loisir : un palier quitté trop tôt reste exigé tant qu'il n'est pas terminé.
  const dive = useMemo(() => buildDive(profile, eff, 'computer', { keepUnfinishedStop: !tech }), [profile, eff, tech])
  // Protocole de référence et erreurs de procédure, pour le graphique de visualisation
  const reference = useMemo(() => referenceAscent(dive, eff), [dive, eff])
  const errors = useMemo(() => diveErrors(dive, eff), [dive, eff])
  const tc = Math.min(t, dive.totalTime)
  const r = useMemo(() => readout(dive, tc, eff), [dive, tc, eff])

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
      <header className="app-header">
        <div className="title-row">
          <h1>
            Déco·Sim <span className="title-sub">Bühlmann ZH-L16C + GF</span>
          </h1>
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

      <main className="layout">
        <div className="col-computer" ref={computerColRef}>
          <div className="computer-fs" ref={fs.containerRef}>
          <div className="computer-fs-inner" ref={fs.contentRef}>
          <DiveComputer
            r={r}
            s={eff}
            endTime={dive.endTime}
            clockStart={clockStart}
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
                  <AscentPanel r={r} dive={dive} s={eff} tech={tech} />
                )}
              </>
            )}
          </section>
        </div>
        <div className="col-charts">
          <ProfileChart
            dive={dive}
            t={tc}
            onSeek={setT}
            tech={tech}
            reference={reference}
            errors={errors}
            noteButton={demoDescription ? { open: descOpen, onOpen: () => setDescOpen(true) } : undefined}
            note={
              demoDescription &&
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
            <TissueChart tissues={r.state.tissues} depth={r.state.depth} s={withGas(eff, r.state.fO2)} leading={r.leading} tech={tech} t={tc} />
            <TissueTimeChart dive={dive} t={tc} s={eff} onSeek={setT} />
          </div>
          <DesaturationChart dive={dive} t={tc} s={eff} leading={r.leading} onSeek={setT} />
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
        profileSettings={
          envActive ? { title: scenarioTitle(selectedScenario), demo: isDemo(selectedScenario) } : undefined
        }
      />
    </div>
    </HelpContext.Provider>
  )
}
