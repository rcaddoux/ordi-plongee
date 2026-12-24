import { type Settings, inspiredN2, surfaceGF } from '../model/buhlmann'
import type { Tissues } from '../model/buhlmann'

interface Props {
  tissues: Tissues
  depth: number
  /** Réglages avec le gaz respiré (pour savoir si chaque compartiment se charge ou se désature) */
  s: Settings
  /** Compartiment directeur (0 à 15) */
  leading: number
}

/** Dimensions du dessin (unités du viewBox, étiré à la taille de la cellule) */
const VW = 160
const VH = 56

/**
 * Mini-graphique « % M-value surface » de l'écran de l'ordinateur (mode Tech) : pour chacun des
 * 16 compartiments, sursaturation qu'il aurait en surface rapportée à sa M-value. Sans libellé ni repère :
 * la couleur des barres suffit (bleu : se charge, vert : se désature, orange : au-delà du GF haut).
 * Même lecture que le graphique « % M-value surface » du pavé des compartiments. (L'écran de surface
 * montre plutôt l'azote résiduel : voir MiniResidualN2.)
 */
export function MiniSurfaceGF({ tissues, depth, s, leading }: Props) {
  const pi = inspiredN2(depth, s)
  const rows = tissues.map((p, i) => ({ i, sgf: Math.max(0, surfaceGF(i, p, s)), off: p > pi + 0.005 }))
  const vmax = Math.max(110, ...rows.map((r) => r.sgf + 5))
  const y = (v: number) => VH - (v / vmax) * VH
  const band = VW / rows.length
  const bw = band * 0.68
  const gfHigh = s.gfHigh * 100
  const lead = rows[leading]
  return (
    <div className="lcd-mini">
      <svg
        className="lcd-mini-svg"
        viewBox={`0 0 ${VW} ${VH}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={`% M-value surface des 16 compartiments ; directeur : compartiment ${leading + 1}, ${Math.round(lead?.sgf ?? 0)} %`}
      >
        {/* Compartiment à 0 % (arrondi) : pas de barre, plutôt qu'un trait sans hauteur lisible */}
        {rows.filter((r) => Math.round(r.sgf) > 0).map((r) => {
          const top = y(Math.min(r.sgf, vmax))
          const cls = r.sgf > gfHigh ? 'mini-bar mini-over' : r.off ? 'mini-bar mini-off' : 'mini-bar mini-on'
          return (
            <rect
              key={r.i}
              x={band * r.i + (band - bw) / 2}
              y={top}
              width={bw}
              height={VH - top}
              className={`${cls}${r.i === leading ? ' mini-lead' : ''}`}
            />
          )
        })}
      </svg>
    </div>
  )
}
