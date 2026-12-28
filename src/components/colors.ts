import { ZHL16C } from '../model/zhl16c'

/**
 * Rampe séquentielle à une teinte (bleu) : période courte = clair, période longue = foncé.
 * La période des compartiments est une grandeur ordonnée, d'où une rampe plutôt que 16 teintes.
 * Les deux extrémités viennent du thème (--ramp-from, --ramp-to) : la rampe s'adapte au fond clair ou sombre.
 */
/** Couleur du compartiment i (0 à 15). */
export const rampColor = (i: number) => {
  const pct = Math.round((i / (ZHL16C.length - 1)) * 100)
  return `color-mix(in srgb, var(--ramp-to) ${pct}%, var(--ramp-from))`
}
