import { gasLabel } from '../model/buhlmann'

/** Badge du gaz d'une plongée : gaz 1, suivi du nombre de gaz supplémentaires (liste complète en infobulle) */
export function GasBadge({ gases, className = '' }: { gases: number[]; className?: string }) {
  const main = gasLabel(gases[0])
  const nitrox = Math.round(gases[0] * 100) !== 21
  return (
    <span className={`series-gas${nitrox ? ' nitrox' : ''} ${className}`} title={gases.map(gasLabel).join(' + ')}>
      {main}
      {gases.length > 1 && ` +${gases.length - 1}`}
    </span>
  )
}
