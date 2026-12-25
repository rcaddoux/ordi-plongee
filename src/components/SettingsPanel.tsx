import { DEFAULT_SETTINGS, SAFETY_STOP_MIN_DEPTH, type Settings, gasMod } from '../model/buhlmann'
import { type DisplayMode, REC_PRESETS, type RecPreset } from '../model/modes'
import { fmtNum, pct } from '../format'
import { NumField } from './NumField'

/** Nom d'un mélange pour les réglages : Air, Nitrox 32, Oxygène */
const gasName = (fO2: number) => {
  const p = Math.round(fO2 * 100)
  return p === 21 ? 'Air' : p >= 100 ? 'Oxygène' : `Nitrox ${p}`
}

interface Props {
  s: Settings
  onChange: (s: Settings) => void
  mode: DisplayMode
  recPreset: RecPreset
  onRecPreset: (p: RecPreset) => void
  onMode: (m: DisplayMode) => void
  /** Propriétaire affiché sur l'écran d'accueil : préférence de l'appareil, commune à tous les profils */
  owner: string
  onOwner: (v: string) => void
  /** Interface avancée : choix Loisir / Tech ; en interface simple, l'ordinateur reste en Loisir */
  advanced: boolean
}

/** Longueur maximale du propriétaire (une ligne de l'écran d'accueil) */
export const OWNER_MAX = 32

/** ppO₂ max proposées (bar) */
const PPO2_CHOICES = [1.2, 1.3, 1.4, 1.5, 1.6]

/** Onglets des réglages */
export type SettingsTab = 'calcul' | 'gaz' | 'remontee' | 'milieu' | 'ordinateur'

const TABS: [SettingsTab, string][] = [
  ['calcul', 'Conservatisme'],
  ['gaz', 'Gaz'],
  ['remontee', 'Remontée'],
  ['milieu', 'Milieu'],
  ['ordinateur', 'Ordinateur'],
]

interface TabProps {
  /** Onglet affiché (conservé par la fenêtre d'une ouverture à l'autre) */
  tab: SettingsTab
  onTab: (t: SettingsTab) => void
}

export function SettingsPanel({ s, onChange, mode, onMode, recPreset, onRecPreset, owner, onOwner, advanced, tab, onTab }: Props & TabProps) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...s, [k]: v })
  // Flèches gauche / droite, Début / Fin : passage d'un onglet à l'autre (motif « tabs » WAI-ARIA)
  const onTabKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const i = TABS.findIndex(([k]) => k === tab)
    const j =
      e.key === 'ArrowRight' ? (i + 1) % TABS.length
      : e.key === 'ArrowLeft' ? (i + TABS.length - 1) % TABS.length
      : e.key === 'Home' ? 0
      : e.key === 'End' ? TABS.length - 1
      : -1
    if (j < 0) return
    e.preventDefault()
    onTab(TABS[j][0])
    document.getElementById(`settings-tab-${TABS[j][0]}`)?.focus()
  }

  return (
    <div className="tab-body">
      {!advanced && (
        <p className="hint settings-level-note">
          Interface simple : l'ordinateur est en mode Loisir. Passez en <b>Avancé</b> (en haut de la page) pour le mode
          Tech et ses facteurs de gradient.
        </p>
      )}
      {advanced && (
        <div className="gf-block">
          <div className="gf-title" id="mode-label">Mode de fonctionnement</div>
          <div className="mode-switch" role="radiogroup" aria-labelledby="mode-label">
            {(
              [
                ['loisir', 'Loisir', 'Informations essentielles'],
                ['tech', 'Tech', 'GF et informations avancées'],
              ] as const
            ).map(([k, label, sub]) => (
              <button key={k} role="radio" aria-checked={mode === k} className={mode === k ? 'on' : ''} onClick={() => onMode(k)}>
                <b>{label}</b>
                <small>{sub}</small>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="seg settings-tabs" role="tablist" aria-label="Catégories de réglages">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            id={`settings-tab-${k}`}
            role="tab"
            aria-selected={tab === k}
            aria-controls="settings-tabpanel"
            tabIndex={tab === k ? 0 : -1}
            className={tab === k ? 'on' : ''}
            onClick={() => onTab(k)}
            onKeyDown={onTabKey}
          >
            {label}
          </button>
        ))}
      </div>

      <div id="settings-tabpanel" role="tabpanel" aria-labelledby={`settings-tab-${tab}`} className="settings-tabpanel">
        {tab === 'calcul' && mode === 'loisir' && (
          <div className="gf-block">
            <div className="gf-title">Niveau de prudence</div>
            <div className="chips">
              {(Object.keys(REC_PRESETS) as RecPreset[]).map((k) => (
                <button key={k} className={`chip ${recPreset === k ? 'on' : ''}`} onClick={() => onRecPreset(k)}>
                  {k} <small>{REC_PRESETS[k].label}</small>
                </button>
              ))}
            </div>
            <p className="hint">
              P0 → P2 : de moins en moins de temps sans palier, des paliers plus longs.
              {advanced && ' Passez en mode Tech pour régler finement le calcul.'}
            </p>
          </div>
        )}
        {tab === 'calcul' && mode === 'tech' && (
          <div className="gf-block">
            <div className="gf-title">
              Facteurs de gradient <b>{pct(s.gfLow)}/{pct(s.gfHigh)}</b>
            </div>
            <label className="range">
              <span>GF bas : {pct(s.gfLow)} %</span>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={pct(s.gfLow)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100
                  onChange({ ...s, gfLow: v, gfHigh: Math.max(v, s.gfHigh) })
                }}
              />
            </label>
            <label className="range">
              <span>GF haut : {pct(s.gfHigh)} %</span>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={pct(s.gfHigh)}
                onChange={(e) => {
                  const v = Number(e.target.value) / 100
                  onChange({ ...s, gfHigh: v, gfLow: Math.min(v, s.gfLow) })
                }}
              />
            </label>
            <p className="hint">
              GF bas fixe la profondeur du premier palier (plus il est bas, plus on s'arrête profond). GF haut fixe la
              sursaturation acceptée en sortie (plus il est bas, plus les paliers peu profonds sont longs).
            </p>
            {s.decoGases.some((g) => g.active) ? (
              // Plongée multigaz (gaz de décompression actifs) : GF asymétriques d'usage, pas de conseil
              null
            ) : s.gfLow !== s.gfHigh ? (
              <div className="callout info">
                <b>Conseil :</b> pour les plongées à l'air ou au nitrox, des GF symétriques (GF bas = GF haut, par exemple
                85/85) sont préférables. Ce n'est qu'une recommandation : les GF asymétriques restent utilisables.
                <div className="callout-actions">
                  <button className="btn btn-sm" onClick={() => onChange({ ...s, gfLow: s.gfHigh })}>
                    Passer en {pct(s.gfHigh)}/{pct(s.gfHigh)}
                  </button>
                </div>
              </div>
            ) : (
              <p className="hint">✓ GF symétriques, conseillés pour les plongées à l'air ou au nitrox.</p>
            )}
          </div>
        )}

        {tab === 'gaz' && (
          <>
            <div className="gf-block">
              <div className="gf-title" id="gas-label">{mode === 'tech' ? 'Gaz' : 'Gaz respiré'}</div>
              <table className="gas-table" aria-labelledby="gas-label">
                <thead>
                  <tr>
                    {mode === 'tech' && <th scope="col">Gaz</th>}
                    {mode === 'tech' && <th scope="col">Actif</th>}
                    <th scope="col">% O₂</th>
                    <th scope="col">Mélange</th>
                    <th scope="col">MOD</th>
                  </tr>
                </thead>
                <tbody>
                  {(mode === 'tech'
                    ? [{ fO2: s.fO2, active: true }, ...s.decoGases]
                    : [{ fO2: s.fO2, active: true }]
                  ).map((g, i) => (
                    <tr key={i} className={g.active ? '' : 'gas-off'}>
                      {mode === 'tech' && <td className="gas-num">{i + 1}{i === 0 && <small> fond</small>}</td>}
                      {mode === 'tech' && (
                        <td>
                          <input
                            type="checkbox"
                            role="switch"
                            className="switch"
                            checked={g.active}
                            disabled={i === 0}
                            aria-label={i === 0 ? 'Gaz 1 : toujours actif' : `Gaz ${i + 1} actif`}
                            title={i === 0 ? 'Le gaz de fond est toujours actif' : undefined}
                            onChange={(e) =>
                              onChange({
                                ...s,
                                decoGases: s.decoGases.map((x, k) => (k === i - 1 ? { ...x, active: e.target.checked } : x)),
                              })
                            }
                          />
                        </td>
                      )}
                      <td>
                        <NumField
                          className="gas-pct"
                          value={pct(g.fO2)}
                          min={21}
                          max={100}
                          ariaLabel={mode === 'tech' ? `Gaz ${i + 1} : pourcentage d'oxygène` : "Pourcentage d'oxygène"}
                          onChange={(v) => {
                            const f = Math.round(v) / 100
                            if (i === 0) set('fO2', f)
                            else onChange({ ...s, decoGases: s.decoGases.map((x, k) => (k === i - 1 ? { ...x, fO2: f } : x)) })
                          }}
                        />
                      </td>
                      <td className="gas-name">{gasName(g.fO2)}</td>
                      <td className="gas-mod">{Math.floor(gasMod(g.fO2, s))} m</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="hint">
                {mode === 'tech'
                  ? "Les gaz actifs sont pris automatiquement : en remontée, le plus riche dès que sa MOD est atteinte ; en redescendant sous sa MOD, retour à un gaz moins riche. Le gaz 1 sert à la descente et au fond."
                  : 'Air par défaut (21 %). En mode Tech, jusqu\'à trois gaz de plus pour la remontée.'}
              </p>
            </div>
            <div className="grid2">
              <label className="field">
                <span>ppO₂ max{mode === 'tech' ? ' au fond (gaz 1)' : ''}</span>
                <select value={s.maxPpO2} onChange={(e) => set('maxPpO2', Number(e.target.value))}>
                  {PPO2_CHOICES.map((v) => (
                    <option key={v} value={v}>
                      {fmtNum(v, 1)} bar
                    </option>
                  ))}
                </select>
              </label>
              {mode === 'tech' && (
                <label className="field">
                  <span>ppO₂ max en déco (gaz 2 à 4)</span>
                  <select value={s.maxPpO2Deco} onChange={(e) => set('maxPpO2Deco', Number(e.target.value))}>
                    {PPO2_CHOICES.map((v) => (
                      <option key={v} value={v}>
                        {fmtNum(v, 1)} bar
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          </>
        )}

        {tab === 'remontee' && (
          <>
            <div className="grid2">
              <label className="field">
                <span>Remontée max (m/min)</span>
                <input type="number" min={3} max={18} value={s.ascentRate} onChange={(e) => set('ascentRate', Math.min(18, Math.max(3, Number(e.target.value) || 3)))} />
              </label>
              <label className="field">
                <span>Dernier palier</span>
                <select value={s.lastStopDepth} onChange={(e) => set('lastStopDepth', Number(e.target.value))}>
                  <option value={3}>3 m</option>
                  <option value={6}>6 m</option>
                </select>
              </label>
            </div>
            <label className="check">
              <input
                type="checkbox"
                role="switch"
                className="switch"
                checked={s.safetyStop}
                onChange={(e) => set('safetyStop', e.target.checked)}
              />
              Palier de sécurité de {s.safetyStopTime} min (plongées de plus de {SAFETY_STOP_MIN_DEPTH} m)
            </label>
          </>
        )}

        {tab === 'milieu' && (
          <div className="grid2">
            <label className="field">
              <span>Eau</span>
              <select value={s.water} onChange={(e) => set('water', e.target.value as Settings['water'])}>
                <option value="salt">Mer</option>
                <option value="fresh">Douce</option>
              </select>
            </label>
            <label className="field">
              <span>Altitude</span>
              <select value={s.surfacePressure} onChange={(e) => set('surfacePressure', Number(e.target.value))}>
                <option value={1.013}>Niveau de la mer (1,013 bar)</option>
                <option value={0.95}>~ 550 m (0,95 bar)</option>
                <option value={0.9}>~ 1 000 m (0,90 bar)</option>
                <option value={0.8}>~ 2 000 m (0,80 bar)</option>
              </select>
            </label>
          </div>
        )}

        {tab === 'ordinateur' && (
          <>
            <label className="field">
              <span>Propriétaire</span>
              <input
                type="text"
                value={owner}
                maxLength={OWNER_MAX}
                placeholder="Nom, club…"
                onChange={(e) => onOwner(e.target.value)}
              />
            </label>
            <p className="hint">
              Affiché sur l'écran d'accueil, sous la version. Laissez vide pour ne rien afficher. Ce réglage est commun à
              tous les profils et n'est pas touché par la réinitialisation.
            </p>
          </>
        )}
      </div>

      <button className="btn btn-ghost" onClick={() => { onChange(DEFAULT_SETTINGS); onRecPreset('P1') }}>
        Réinitialiser les réglages
      </button>
    </div>
  )
}
