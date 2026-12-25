import { type Settings, availableGases, gasLabel, gasMod } from '../model/buhlmann'
import type { ComputerReadout, Dive } from '../model/dive'
import { fmtMinSec, pct } from '../format'

interface Props {
  r: ComputerReadout
  dive: Dive
  s: Settings
  tech: boolean
}

/** Onglet « Remontée » du pavé « Profil de plongée » : protocole de remontée calculé à la fin du profil saisi. */
export function AscentPanel({ r, dive, s, tech }: Props) {
  // Verrouillage SOS : mode Loisir uniquement
  const locked = r.sos && !tech
  /** Plusieurs gaz actifs (mode Tech) : le gaz de chaque palier est indiqué */
  const gases = availableGases(s)
  const multi = gases.length > 1
  return (
    <div className="ascent-panel" id="ascent-tabpanel" role="tabpanel" aria-labelledby="tab-ascent">
      {locked && (
        <p className="muted">
          Ordinateur verrouillé (SOS){r.sosReason === 'locked' ? ' depuis une infraction à une plongée précédente' : ''} : aucun
          protocole de décompression n’est proposé.
        </p>
      )}
      {r.sos && tech && (
        <p className="callout danger">
          ⚠ Infraction ({r.sosReason === 'fast-ascent' ? 'remontée rapide' : 'palier non respecté'}) : en mode Tech,
          l’ordinateur continue à calculer la désaturation, mais le risque d’accident est accru.
        </p>
      )}
      {dive.maxDepth <= 0 && (
        <p className="muted">Aucun profil : dessinez-le dans l’onglet Dessin, saisissez-le dans l’onglet Segments ou chargez-en un avec le bouton ⏏ de l’ordinateur.</p>
      )}
      {!dive.finalPlan && !locked && dive.maxDepth > 0 && (
        <p className="muted">Le profil saisi se termine en surface : l’ordinateur n’a pas de remontée à calculer.</p>
      )}
      {dive.finalPlan && !locked && (
        <div className="plan">
          {/* Résumé : départ de la remontée calculée (fin du profil saisi) et sa durée ; l'explication est dans le « ? » */}
          <p className="lead ascent-summary">
            <span>
              Départ <b>{dive.finalPlan.segments[0]?.d0 ?? 0} m</b> à <b>{fmtMinSec(dive.bottomEnd)}</b>
            </span>
            <span>
              DTR <b>{Math.round(dive.finalPlan.tts)} min</b>
            </span>
          </p>
          {dive.finalPlan.stops.length === 0 ? (
            <p>Aucun palier obligatoire{dive.finalPlan.segments.some((sg) => sg.kind === 'safety') ? ' ; palier de sécurité ajouté.' : '.'}</p>
          ) : (
            <table className="data">
              <thead>
                <tr>
                  <th>Palier</th>
                  <th>Durée</th>
                  {multi && <th>Gaz</th>}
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
                          {multi && <td>{gasLabel(sg.fO2)}</td>}
                          {tech && <td>{st ? `${pct(st.gf)} %` : '—'}</td>}
                        </tr>
                      )
                    })
                })()}
              </tbody>
            </table>
          )}
          {(multi || tech) && (
            <p className="note ascent-extra">
              {multi && (
                <span>
                  Gaz à la MOD :{' '}
                  {gases
                    .slice(1)
                    .map((g) => `${gasLabel(g)} à ${Math.floor(gasMod(g, s))} m`)
                    .join(', ')}
                </span>
              )}
              {tech && (
                <span>
                  GF {pct(s.gfLow)} % au 1er palier{dive.finalPlan.firstStop ? ` (${dive.finalPlan.firstStop} m)` : ''} → {pct(s.gfHigh)} % en
                  surface
                </span>
              )}
            </p>
          )}
        </div>
      )}
    </div>
  )
}
