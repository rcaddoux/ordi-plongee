import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { DEFAULT_SETTINGS, type Settings, maxOperatingDepth, withGas } from './model/buhlmann'
import { type DisplayMode, REC_PRESETS, type RecPreset } from './model/modes'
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
import { scenarioProfile, scenarioTitle } from './components/scenarioValue'
import { useScenarios } from './hooks/useScenarios'
import '@fontsource/dotgothic16/latin-400.css'
import './App.css'

interface Saved {
  settings: Settings
  mode: DisplayMode
  recPreset: RecPreset
  skin: Skin
  sound: boolean
}

const STORAGE_KEY = 'ordi-plongee:v2'

/**
 * Réglages conservés d'une visite à l'autre. Le profil n'en fait pas partie : la page s'ouvre
 * toujours sans profil (zone de dessin vierge) ; les profils mémorisés restent disponibles.
 */
function load(): Saved {
  const fallback: Saved = {
    settings: DEFAULT_SETTINGS,
    mode: 'loisir',
    recPreset: 'P1',
    skin: 'color',
    sound: true,
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return fallback
    const v = JSON.parse(raw) as Partial<Saved>
    return {
      settings: {
        ...DEFAULT_SETTINGS,
        ...v.settings,
        // Réglages d'avant le multigaz : gaz 2 à 4 par défaut
        decoGases:
          Array.isArray(v.settings?.decoGases) && v.settings.decoGases.length === DEFAULT_SETTINGS.decoGases.length
            ? v.settings.decoGases
            : DEFAULT_SETTINGS.decoGases,
        safetyStopTime: DEFAULT_SETTINGS.safetyStopTime,
      },
      mode: v.mode === 'tech' ? 'tech' : 'loisir',
      recPreset: v.recPreset && v.recPreset in REC_PRESETS ? v.recPreset : 'P1',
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
  const [settings, setSettings] = useState<Settings>(initial.settings)
  const [mode, setMode] = useState<DisplayMode>(() => {
    const m = /mode=(loisir|tech)/.exec(window.location.hash)
    return m ? (m[1] as DisplayMode) : initial.mode
  })
  const [recPreset, setRecPreset] = useState<RecPreset>(initial.recPreset)
  const [skin, setSkin] = useState<Skin>(initial.skin)
  const [sound, setSound] = useState(initial.sound)
  const tech = mode === 'tech'
  // En mode Loisir, les GF viennent du pré-réglage P0/P1/P2 ; les réglages Tech sont conservés à part.
  const eff = useMemo<Settings>(
    () =>
      tech
        ? settings
        : // … et un seul gaz : le gaz 1 (les gaz 2 à 4 du mode Tech sont ignorés)
          { ...settings, gfLow: REC_PRESETS[recPreset].gfLow, gfHigh: REC_PRESETS[recPreset].gfHigh, decoGases: [] },
    [tech, settings, recPreset],
  )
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

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ settings, mode, recPreset, skin, sound }))
    } catch {
      // stockage indisponible (navigation privée, iframe) : on continue sans sauvegarde
    }
  }, [settings, mode, recPreset, skin, sound])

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

  const picker = (
    <ScenarioPicker
      scenarios={scenarios}
      selected={selectedScenario}
      onSelect={(v) => {
        setSelectedScenario(v)
        const p = scenarioProfile(v, scenarios)
        if (p) {
          // Nouveau scénario : la plongée revient au début
          setProfile(p)
          setPlaying(false)
          setT(0)
        }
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
            Ordinateur de plongée <span className="title-sub">Bühlmann / ZH-L16C + GF</span>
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
        <div className="col-computer">
          <DiveComputer
            r={r}
            s={eff}
            endTime={dive.endTime}
            clockStart={clockStart}
            mode={mode}
            recPreset={recPreset}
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
          />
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
                        saveScenario(title, profile)
                        setSelectedScenario(title)
                      }}
                      mod={maxOperatingDepth(eff)}
                      maxAscentRate={eff.ascentRate}
                      onClear={() => {
                        // Plus aucun segment : retour à une plongée vide, lecture au début
                        setProfile([])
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
                        saveScenario(title, p)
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
          <ProfileChart dive={dive} t={tc} onSeek={setT} tech={tech} reference={reference} errors={errors}>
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
          <TissueChart tissues={r.state.tissues} depth={r.state.depth} s={withGas(eff, r.state.fO2)} leading={r.leading} tech={tech} t={tc} />
          <TissueTimeChart dive={dive} t={tc} s={eff} onSeek={setT} />
          <DesaturationChart dive={dive} t={tc} s={eff} leading={r.leading} onSeek={setT} />
        </div>
      </main>
      <UserGuide open={guideOpen} section={guideSection} onClose={() => setGuideOpen(false)} />
      <DisclaimerDialog />
      <SettingsDialog
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        s={settings}
        onChange={setSettings}
        mode={mode}
        onMode={setMode}
        recPreset={recPreset}
        onRecPreset={setRecPreset}
      />
    </div>
    </HelpContext.Provider>
  )
}
