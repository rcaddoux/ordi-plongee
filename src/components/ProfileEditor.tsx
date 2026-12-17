import { useEffect, useRef, useState } from 'react'
import { type ProfileSegment, segmentSpeed } from '../model/dive'
import type { Scenario } from '../hooks/useScenarios'
import { fmtMinSec } from '../format'
import { NumField } from './NumField'
import { scenarioTitle } from './scenarioValue'
import { setSegmentDepth, travelTime } from '../model/profileEdit'


interface Props {
  profile: ProfileSegment[]
  onChange: (profile: ProfileSegment[]) => void
  /** Scénarios mémorisés et scénario choisi dans le menu (affiché sur le boîtier de l'ordinateur) */
  scenarios: Scenario[]
  selected: string
  /** Mémorise le profil courant sous ce titre */
  onSave: (title: string) => void
  /** Profondeur maximale d'utilisation du mélange (m) */
  mod: number
  /** Vitesse de remontée maximale (m/min) */
  maxAscentRate: number
}

export const DEFAULT_PROFILE: ProfileSegment[] = [
  { depth: 40, duration: 2 },
  { depth: 40, duration: 23 },
]

/** Vitesse de descente par défaut (m/min) d'un segment qui devient une descente */
const DEFAULT_DESCENT_RATE = 20
const EPS = 1e-9

export function ProfileEditor({ profile, onChange, scenarios, selected, onSave, mod, maxAscentRate }: Props) {
  const deepest = Math.max(0, ...profile.map((sg) => sg.depth))
  const update = (i: number, patch: Partial<ProfileSegment>) =>
    onChange(profile.map((sg, j) => (j === i ? { ...sg, ...patch } : sg)))
  const startDepths = profile.map((_, i) => (i === 0 ? 0 : profile[i - 1].depth))
  const lastDepth = profile.at(-1)?.depth ?? 0
  const tooFast = profile.some((sg, i) => -segmentSpeed(startDepths[i], sg) > maxAscentRate + EPS)
  // Temps écoulé à la fin de chaque segment
  const ends = profile.reduce<number[]>((acc, sg) => [...acc, (acc.at(-1) ?? 0) + sg.duration], [])
  const defaultAscentRate = Math.min(10, maxAscentRate)

  // Profil au moment où l'on entre dans un champ de profondeur : les durées recalculées partent de lui,
  // pour qu'une valeur intermédiaire pendant la frappe ne fasse pas perdre la vitesse ou la durée d'origine.
  const snapshot = useRef<ProfileSegment[] | null>(null)

  /** Nouvelle profondeur de fin du segment i : les vitesses des trajets sont conservées, les durées recalculées. */
  const setDepth = (i: number, depth: number) =>
    onChange(
      setSegmentDepth(profile, snapshot.current ?? profile, i, depth, {
        descent: DEFAULT_DESCENT_RATE,
        ascent: defaultAscentRate,
      }),
    )

  // Navigation au clavier : Entrée passe au champ suivant (Maj+Entrée : précédent) ;
  // sur le dernier champ, Entrée ajoute un segment et place le curseur sur sa profondeur.
  const tableRef = useRef<HTMLTableElement>(null)
  const focusNewRow = useRef(false)
  useEffect(() => {
    if (!focusNewRow.current) return
    focusNewRow.current = false
    tableRef.current?.querySelector<HTMLInputElement>('tbody tr:last-child input')?.focus()
  }, [profile.length])
  const addSegment = () => onChange([...profile, { depth: lastDepth, duration: 5 }])
  const onEnter = (input: HTMLInputElement, back: boolean) => {
    const inputs = [...(tableRef.current?.querySelectorAll<HTMLInputElement>('input:not([disabled])') ?? [])]
    const k = inputs.indexOf(input)
    if (back) inputs[k - 1]?.focus()
    else if (k < inputs.length - 1) inputs[k + 1].focus()
    else {
      focusNewRow.current = true
      addSegment()
    }
  }

  const [saveOpen, setSaveOpen] = useState(false)

  return (
    <div className="tab-body">
      <table className="levels" ref={tableRef}>
        <thead>
          <tr>
            <th>#</th>
            <th>Prof. finale (m)</th>
            <th>Durée (min)</th>
            <th title="Vitesse du trajet (m/min)">Vitesse (m/min)</th>
            <th title="Temps écoulé à la fin du segment">Fin</th>
            <th aria-label="Supprimer" />
          </tr>
        </thead>
        <tbody>
          {profile.map((sg, i) => {
            const v = segmentSpeed(startDepths[i], sg)
            const fast = -v > maxAscentRate + EPS
            const delta = sg.depth - startDepths[i]
            return (
              <tr key={i}>
                <td>{i + 1}</td>
                <td>
                  <NumField
                    value={sg.depth}
                    min={0}
                    max={100}
                    ariaLabel={`Profondeur à la fin du segment ${i + 1}`}
                    onFocus={() => (snapshot.current = profile.map((x) => ({ ...x })))}
                    onChange={(d) => setDepth(i, d)}
                    onEnter={onEnter}
                  />
                </td>
                <td>
                  <NumField
                    value={sg.duration}
                    min={0.1}
                    max={300}
                    ariaLabel={`Durée du segment ${i + 1}`}
                    onChange={(d) => update(i, { duration: d })}
                    onEnter={onEnter}
                  />
                </td>
                <td className={`speed-cell ${fast ? 'speed-bad' : ''}`}>
                  {Math.abs(delta) < EPS ? (
                    <span title="Profondeur constante">= 0</span>
                  ) : (
                    <span className="speed-edit">
                      <span aria-hidden="true">{v > 0 ? '↓' : '↑'}</span>
                      <NumField
                        value={Math.abs(v)}
                        min={0.5}
                        max={100}
                        ariaLabel={`Vitesse de ${v > 0 ? 'descente' : 'remontée'} du segment ${i + 1} (m/min)`}
                        title={fast ? 'Remontée trop rapide (m/min)' : v > 0 ? 'Descente (m/min)' : 'Remontée (m/min)'}
                        onChange={(sp) => update(i, { duration: travelTime(delta, sp) })}
                        onEnter={onEnter}
                      />
                    </span>
                  )}
                </td>
                <td className="end-cell">{fmtMinSec(ends[i])}</td>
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
        <button className="btn" onClick={addSegment}>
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
        initialTitle={scenarioTitle(selected)}
        scenarios={scenarios}
        onCancel={() => setSaveOpen(false)}
        onSave={(title) => {
          onSave(title)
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
          <h2 id="save-title">Mémoriser le profil</h2>
          <button type="button" className="icon-btn" onClick={onCancel} aria-label="Fermer">
            ✕
          </button>
        </div>
        <label className="field">
          <span>Titre du profil</span>
          <input
            type="text"
            value={title}
            maxLength={60}
            ref={inputRef}
            placeholder="Ex. : Épave 30 m avec paliers"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        {exists && <p className="hint">Un profil porte déjà ce titre : il sera remplacé.</p>}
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
