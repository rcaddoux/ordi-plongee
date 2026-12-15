import type { Settings } from '../model/buhlmann'
import type { ComputerReadout, Dive } from '../model/dive'
import { fmtMinSec, pct } from '../format'

interface Props {
  r: ComputerReadout
  dive: Dive
  s: Settings
  tech: boolean
}

/** Section masquable « Protocole de remontée » (en fin de pavé « Profil de plongée ») : paliers calculés à la fin du profil saisi. */
export function AscentPanel({ r, dive, s, tech }: Props) {
  // Verrouillage SOS : mode Loisir uniquement
  const locked = r.sos && !tech
  return (
    <details className="ascent-details" open>
      <summary>Protocole de remontée</summary>
      {locked && <p className="muted">Ordinateur verrouillé (SOS) : aucun protocole de décompression n’est proposé.</p>}
      {r.sos && tech && (
        <p className="callout danger">
          ⚠ Infraction ({r.sosReason === 'fast-ascent' ? 'remontée rapide' : 'palier non respecté'}) : en mode Tech,
          l’ordinateur continue à calculer la désaturation, mais le risque d’accident est accru.
        </p>
      )}
      {!dive.finalPlan && !locked && (
        <p className="muted">Le profil saisi se termine en surface : l’ordinateur n’a pas de remontée à calculer.</p>
      )}
      {dive.finalPlan && !locked && (
        <div className="plan">
          <p className="lead">Paliers calculés à la fin du profil saisi ({fmtMinSec(dive.bottomEnd)}, {dive.finalPlan.segments[0]?.d0 ?? 0} m), dans l’ordre de la remontée :</p>
          {dive.finalPlan.stops.length === 0 ? (
            <p>Aucun palier obligatoire{s.safetyStop ? ' ; palier de sécurité ajouté.' : '.'}</p>
          ) : (
            <table className="data">
              <thead>
                <tr>
                  <th>Palier</th>
                  <th>Durée</th>
                  {tech && <th>GF pour en sortir</th>}
                </tr>
              </thead>
              <tbody>
                {(() => {
                  // Paliers obligatoires et palier de sécurité, dans l'ordre de la remontée
                  const plan = dive.finalPlan
                  let k = 0
                  return plan.segments
                    .filter((sg) => sg.kind === 'stop' || sg.kind === 'safety')
                    .map((sg, n) => {
                      const st = sg.kind === 'stop' ? plan.stops[k++] : null
                      return (
                        <tr key={n}>
                          <td>
                            {sg.d0} m{st ? '' : ' (sécurité)'}
                          </td>
                          <td>{Math.round(sg.duration)} min</td>
                          {tech && <td>{st ? `${pct(st.gf)} %` : '—'}</td>}
                        </tr>
                      )
                    })
                })()}
              </tbody>
            </table>
          )}
          <p className="note">
            DTR : {Math.round(dive.finalPlan.tts)} min.
            {tech && (
              <>
                {' '}Le GF passe linéairement de {pct(s.gfLow)} % au premier palier
            {dive.finalPlan.firstStop ? ` (${dive.finalPlan.firstStop} m)` : ''} à {pct(s.gfHigh)} % en surface.
              </>
            )}
          </p>
        </div>
      )}
    </details>
  )
}
