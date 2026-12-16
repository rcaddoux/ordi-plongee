import { useEffect, useRef, useState } from 'react'
import { type ProfileSegment, segmentSpeed } from '../model/dive'
import { type Scenario, useScenarios } from '../hooks/useScenarios'
import { DEMO_SCENARIOS } from '../model/demos'

/** Préfixe des valeurs du menu désignant un scénario de démonstration */
const DEMO = 'demo:'

interface Props {
  profile: ProfileSegment[]
  onChange: (profile: ProfileSegment[]) => void
  /** Un scénario (démonstration ou mémorisé) vient d'être chargé */
  onScenarioLoad?: () => void
  /** Profondeur maximale d'utilisation du mélange (m) */
  mod: number
  /** Vitesse de remontée maximale (m/min) */
  maxAscentRate: number
}

export const DEFAULT_PROFILE: ProfileSegment[] = [
  { depth: 40, duration: 2 },
  { depth: 40, duration: 23 },
]

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(v) ? v : lo))

export function ProfileEditor({ profile, onChange, onScenarioLoad, mod, maxAscentRate }: Props) {
  const deepest = Math.max(0, ...profile.map((sg) => sg.depth))
  const update = (i: number, patch: Partial<ProfileSegment>) =>
    onChange(profile.map((sg, j) => (j === i ? { ...sg, ...patch } : sg)))
  const startDepths = profile.map((_, i) => (i === 0 ? 0 : profile[i - 1].depth))
  const lastDepth = profile.at(-1)?.depth ?? 0
  const tooFast = profile.some((sg, i) => -segmentSpeed(startDepths[i], sg) > maxAscentRate + 1e-9)

  const { scenarios, save, remove } = useScenarios()
  const [selected, setSelected] = useState('')
  const [saveOpen, setSaveOpen] = useState(false)

  return (
    <div className="tab-body">
      <div className="scenarios">
        <div className="scenario-row">
          <select
            value={selected}
            aria-label="Scénarios mémorisés"
            onChange={(e) => {
              const v = e.target.value
              const sc = v.startsWith(DEMO)
                ? DEMO_SCENARIOS.find((x) => DEMO + x.title === v)
                : scenarios.find((x) => x.title === v)
              setSelected(v)
              if (sc) {
                onChange(sc.profile.map((sg) => ({ ...sg })))
                onScenarioLoad?.()
              }
            }}
          >
            <option value="">
              Scénarios mémorisés ({scenarios.length + DEMO_SCENARIOS.length})…
            </option>
            <optgroup label="Démonstrations">
              {DEMO_SCENARIOS.map((sc) => (
                <option key={sc.title} value={DEMO + sc.title}>
                  {sc.title}
                </option>
              ))}
            </optgroup>
            {scenarios.length > 0 && (
              <optgroup label="Mes scénarios">
                {scenarios.map((sc) => (
                  <option key={sc.title} value={sc.title}>
                    {sc.title}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
          <button
            className="icon-btn"
            aria-label="Supprimer le scénario sélectionné"
            title="Supprimer le scénario sélectionné"
            disabled={!selected || selected.startsWith(DEMO)}
            onClick={() => {
              if (selected && window.confirm(`Supprimer le scénario « ${selected} » ?`)) {
                remove(selected)
                setSelected('')
              }
            }}
          >
            🗑
          </button>
        </div>
      </div>

      <table className="levels">
        <thead>
          <tr>
            <th>#</th>
            <th>Prof. finale (m)</th>
            <th>Durée (min)</th>
            <th>Vitesse</th>
            <th aria-label="Supprimer" />
          </tr>
        </thead>
        <tbody>
          <tr className="start-row" title="Départ en surface (non modifiable)">
            <td>0</td>
            <td>
              <input type="number" value={0} disabled aria-label="Profondeur du segment 0 (surface)" />
            </td>
            <td>
              <input type="number" value={0} disabled aria-label="Durée du segment 0" />
            </td>
            <td className="speed-cell">—</td>
            <td />
          </tr>
          {profile.map((sg, i) => {
            const v = segmentSpeed(startDepths[i], sg)
            const fast = -v > maxAscentRate + 1e-9
            return (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    max={100}
                    step={0.1}
                    value={sg.depth}
                    aria-label={`Profondeur à la fin du segment ${i + 1}`}
                    onChange={(e) => update(i, { depth: clamp(parseFloat(e.target.value), 0, 100) })}
                  />
                </td>
                <td>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0.1}
                    max={300}
                    step={0.1}
                    value={sg.duration}
                    aria-label={`Durée du segment ${i + 1}`}
                    onChange={(e) => update(i, { duration: clamp(parseFloat(e.target.value), 0.1, 300) })}
                  />
                </td>
                <td className={`speed-cell ${fast ? 'speed-bad' : ''}`}>
                  {Math.abs(v) < 1e-9 ? (
                    <span title="Profondeur constante">= 0</span>
                  ) : v > 0 ? (
                    <span title="Descente (m/min)">↓ {v.toFixed(1)}</span>
                  ) : (
                    <span title={fast ? 'Remontée trop rapide (m/min)' : 'Remontée (m/min)'}>
                      ↑ {(-v).toFixed(1)}
                      {fast ? ' ⚠' : ''}
                    </span>
                  )}
                </td>
                <td>
                  <button
                    className="icon-btn"
                    aria-label={`Supprimer le segment ${i + 1}`}
                    disabled={profile.length <= 1}
                    onClick={() => onChange(profile.filter((_, j) => j !== i))}
                  >
                    ✕
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <div className="profile-actions">
        <button className="btn" onClick={() => onChange([...profile, { depth: lastDepth, duration: 5 }])}>
          + Ajouter un segment
        </button>
        <button className="btn" onClick={() => setSaveOpen(true)}>
          Mémoriser
        </button>
      </div>

      {tooFast && (
        <div className="callout danger">
          ⚠ Au moins une remontée dépasse la vitesse maximale réglée ({maxAscentRate} m/min) : l'ordinateur déclenchera
          l'alarme de vitesse.
        </div>
      )}
      {deepest > mod + 1e-6 && (
        <div className="callout danger">
          ⚠ Profondeur {deepest} m au-delà de la MOD du mélange ({Math.floor(mod)} m) : ppO₂ max dépassée.
        </div>
      )}

      <SaveScenarioDialog
        open={saveOpen}
        initialTitle={selected.startsWith(DEMO) ? selected.slice(DEMO.length) : selected}
        scenarios={scenarios}
        onCancel={() => setSaveOpen(false)}
        onSave={(title) => {
          save(title, profile)
          setSelected(title)
          setSaveOpen(false)
        }}
      />
    </div>
  )
}

interface DialogProps {
  open: boolean
  initialTitle: string
  scenarios: Scenario[]
  onCancel: () => void
  onSave: (title: string) => void
}

/** Fenêtre modale demandant le titre du scénario à mémoriser. */
function SaveScenarioDialog({ open, initialTitle, scenarios, onCancel, onSave }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [title, setTitle] = useState('')
  const clean = title.trim()
  const exists = scenarios.some((sc) => sc.title === clean)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) {
      setTitle(initialTitle)
      d.showModal()
      inputRef.current?.focus()
      inputRef.current?.select()
    }
    if (!open && d.open) d.close()
  }, [open, initialTitle])

  return (
    <dialog
      ref={ref}
      className="modal modal-small"
      aria-labelledby="save-title"
      onClose={onCancel}
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel()
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (clean) onSave(clean)
        }}
      >
        <div className="modal-head">
          <h2 id="save-title">Mémoriser le scénario</h2>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Fermer">
            ✕
          </button>
        </div>
        <label className="field">
          <span>Titre du scénario</span>
          <input
            type="text"
            value={title}
            maxLength={60}
            ref={inputRef}
            placeholder="Ex. : Épave 30 m avec paliers"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {exists && <p className="hint">Un scénario porte déjà ce titre : il sera remplacé.</p>}
        <div className="modal-actions">
          <button type="button" className="btn" onClick={onCancel}>
            Annuler
          </button>
          <button type="submit" className="btn btn-primary" disabled={!clean}>
            {exists ? 'Remplacer' : 'Mémoriser'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
