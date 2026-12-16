import { DEFAULT_SETTINGS, type Settings, maxOperatingDepth } from '../model/buhlmann'
import { type DisplayMode, REC_PRESETS, type RecPreset } from '../model/modes'
import { pct } from '../format'

interface Props {
  s: Settings
  onChange: (s: Settings) => void
  mode: DisplayMode
  recPreset: RecPreset
  onRecPreset: (p: RecPreset) => void
  onMode: (m: DisplayMode) => void
}

export function SettingsPanel({ s, onChange, mode, onMode, recPreset, onRecPreset }: Props) {
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => onChange({ ...s, [k]: v })

  return (
    <div className="tab-body">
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

      {mode === 'loisir' && (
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
            P0 → P2 : de moins en moins de temps sans palier, des paliers plus longs. Passez en mode Tech pour régler
            finement le calcul.
          </p>
        </div>
      )}

      {mode === 'tech' && (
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
        {s.gfLow !== s.gfHigh ? (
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

      <div className="gf-title settings-section">Autres paramètres</div>
      <div className="grid2">
        <label className="field">
          <span>Gaz</span>
          <select value={s.fO2} onChange={(e) => set('fO2', Number(e.target.value))}>
            <option value={0.21}>Air (21 % O₂)</option>
            <option value={0.28}>Nitrox 28</option>
            <option value={0.3}>Nitrox 30</option>
            <option value={0.32}>Nitrox 32</option>
            <option value={0.36}>Nitrox 36</option>
            <option value={0.4}>Nitrox 40</option>
          </select>
        </label>
        <label className="field">
          <span>ppO₂ max (MOD {Math.floor(maxOperatingDepth(s))} m)</span>
          <select value={s.maxPpO2} onChange={(e) => set('maxPpO2', Number(e.target.value))}>
            {[1.2, 1.3, 1.4, 1.5, 1.6].map((v) => (
              <option key={v} value={v}>
                {v.toFixed(1).replace('.', ',')} bar
              </option>
            ))}
          </select>
        </label>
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
        <label className="field">
          <span>Dernier palier</span>
          <select value={s.lastStopDepth} onChange={(e) => set('lastStopDepth', Number(e.target.value))}>
            <option value={3}>3 m</option>
            <option value={6}>6 m</option>
          </select>
        </label>
        <label className="field">
          <span>Remontée max (m/min)</span>
          <input type="number" min={3} max={18} value={s.ascentRate} onChange={(e) => set('ascentRate', Math.min(18, Math.max(3, Number(e.target.value) || 3)))} />
        </label>
      </div>
      <label className="check">
        <input type="checkbox" checked={s.safetyStop} onChange={(e) => set('safetyStop', e.target.checked)} />
        Palier de sécurité {s.safetyStopTime} min à {s.lastStopDepth} m (profondeur du dernier palier) (y compris pendant une remontée avec paliers)
      </label>
      <button className="btn btn-ghost" onClick={() => { onChange(DEFAULT_SETTINGS); onRecPreset('P1') }}>
        Réinitialiser les réglages
      </button>
    </div>
  )
}
