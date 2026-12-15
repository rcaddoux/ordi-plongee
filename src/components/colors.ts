import { ZHL16C } from '../model/zhl16c'

/**
 * Rampe séquentielle à une teinte (bleu) : période courte = clair, période longue = foncé.
 * La période des compartiments est une grandeur ordonnée, d'où une rampe plutôt que 16 teintes.
 */
const RAMP_FROM = [0xc4, 0xe3, 0xff]
const RAMP_TO = [0x1f, 0x5c, 0xb8]

/** Couleur du compartiment i (0 à 15). */
export const rampColor = (i: number) => {
  const f = i / (ZHL16C.length - 1)
  const c = RAMP_FROM.map((v, k) => Math.round(v + (RAMP_TO[k] - v) * f))
  return `rgb(${c[0]},${c[1]},${c[2]})`
}
