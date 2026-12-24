import { DESAT_TOLERANCE, type Settings, type Tissues, initialTissues, surfaceGF } from '../model/buhlmann'

interface Props {
  tissues: Tissues
  s: Settings
}

/** Dimensions du dessin (unités du viewBox, étiré à la taille de la cellule) */
const VW = 160
const VH = 56
/** Haut de l'échelle (bar d'azote en excès) : de l'ordre de l'excès des compartiments rapides à la sortie de l'eau */
const FULL_SCALE = 1.2

/**
 * Mini-graphique de l'écran de surface : azote résiduel de chacun des 16 compartiments, c'est-à-dire
 * sa tension d'azote au-delà de l'équilibre avec l'air en surface (la mesure du temps de désaturation).
 * Échelle en racine carrée, pour que l'azote qui reste longtemps dans les compartiments lents se voie
 * encore quand il est faible. Un compartiment revenu à moins de DESAT_TOLERANCE de l'équilibre n'a plus
 * de barre : le graphique est vide quand la désaturation est terminée. Une barre passe en orange si le
 * compartiment dépasse encore le GF haut en surface.
 */
export function MiniResidualN2({ tissues, s }: Props) {
  const eq = initialTissues(s)
  const rows = tissues.map((p, i) => ({ i, excess: p - eq[i], over: surfaceGF(i, p, s) > s.gfHigh * 100 }))
  const band = VW / rows.length
  const bw = band * 0.68
  const h = (excess: number) => Math.sqrt(Math.min(excess, FULL_SCALE) / FULL_SCALE) * VH
  const left = rows.filter((r) => r.excess > DESAT_TOLERANCE)
  return (
    <div className="lcd-mini">
      <svg
        className="lcd-mini-svg"
        viewBox={`0 0 ${VW} ${VH}`}
        preserveAspectRatio="none"
        role="img"
        aria-label={
          left.length
            ? `Azote résiduel : ${left.length} compartiment${left.length > 1 ? 's' : ''} sur 16 pas encore désaturé${left.length > 1 ? 's' : ''}`
            : 'Azote résiduel : tous les compartiments sont désaturés'
        }
      >
        {left.map((r) => (
          <rect
            key={r.i}
            x={band * r.i + (band - bw) / 2}
            y={VH - h(r.excess)}
            width={bw}
            height={h(r.excess)}
            className={r.over ? 'mini-bar mini-over' : 'mini-bar mini-simple'}
          />
        ))}
        {/* Ligne de base : compartiments désaturés */}
        <line x1={0} x2={VW} y1={VH - 0.5} y2={VH - 0.5} className="mini-base" vectorEffect="non-scaling-stroke" />
      </svg>
    </div>
  )
}
