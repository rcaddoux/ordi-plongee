/**
 * Paramètres du modèle de Bühlmann ZH-L16C pour l'azote (N2).
 *
 * - ht : période (demi-vie) du compartiment, en minutes
 * - a, b : coefficients de la M-value (jeu de données « C »), a en bar
 *
 * M-value (pression tissulaire tolérée) pour une pression ambiante Pamb :
 *   M = Pamb / b + a
 *
 * Le compartiment 1 utilise la variante « 1b » (5 min) comme dans la plupart
 * des implémentations de ZH-L16C (le 4 min d'origine n'a pas de coefficients « C »).
 */
export interface Compartment {
  id: string
  ht: number
  a: number
  b: number
}

export const ZHL16C: Compartment[] = [
  { id: '1b', ht: 5.0, a: 1.1696, b: 0.5578 },
  { id: '2', ht: 8.0, a: 1.0, b: 0.6514 },
  { id: '3', ht: 12.5, a: 0.8618, b: 0.7222 },
  { id: '4', ht: 18.5, a: 0.7562, b: 0.7825 },
  { id: '5', ht: 27.0, a: 0.62, b: 0.8126 },
  { id: '6', ht: 38.3, a: 0.5043, b: 0.8434 },
  { id: '7', ht: 54.3, a: 0.441, b: 0.8693 },
  { id: '8', ht: 77.0, a: 0.4, b: 0.891 },
  { id: '9', ht: 109.0, a: 0.375, b: 0.9092 },
  { id: '10', ht: 146.0, a: 0.35, b: 0.9222 },
  { id: '11', ht: 187.0, a: 0.3295, b: 0.9319 },
  { id: '12', ht: 239.0, a: 0.3065, b: 0.9403 },
  { id: '13', ht: 305.0, a: 0.2835, b: 0.9477 },
  { id: '14', ht: 390.0, a: 0.261, b: 0.9544 },
  { id: '15', ht: 498.0, a: 0.248, b: 0.9602 },
  { id: '16', ht: 635.0, a: 0.2327, b: 0.9653 },
]

/** Pression de vapeur d'eau alvéolaire retenue par Bühlmann (bar). */
export const P_H2O = 0.0627

/** Fraction d'azote de l'air. */
export const F_N2_AIR = 0.7902
