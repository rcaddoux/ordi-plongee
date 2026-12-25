/**
 * Toxicité de l'oxygène : SNC (système nerveux central, en fraction de la dose maximale) et
 * OTU (« oxygen toxicity units », toxicité pulmonaire).
 */

/** En deçà de cette ppO₂ (bar), l'oxygène ne charge ni le SNC ni les OTU */
export const PPO2_THRESHOLD = 0.5

/** Demi-vie d'élimination du SNC (min) en surface ; en plongée, le SNC ne diminue jamais */
export const CNS_HALF_LIFE = 90

/** Seuils d'affichage : avertissement et alarme du SNC (fraction), avertissement des OTU (dose journalière) */
export const CNS_WARNING = 0.8
export const CNS_ALARM = 1
export const OTU_WARNING = 300

/**
 * Charge du SNC par minute (fraction de la dose maximale) à une ppO₂ donnée : inverse de la durée
 * d'exposition admise par la table NOAA. Deux exponentielles (celles du logiciel Subsurface) reproduisent
 * la table (≈ 300 min à 1,0 bar, 150 min à 1,4 bar, 45 min à 1,6 bar) et la prolongent sans saut
 * au-delà de 1,6 bar.
 */
export function cnsRatePerMin(ppO2: number): number {
  if (ppO2 <= PPO2_THRESHOLD) return 0
  const mbar = ppO2 * 1000
  const perSecond = ppO2 <= 1.5 ? Math.exp(-11.7853 + 0.00193873 * mbar) : Math.exp(-23.6349 + 0.00980829 * mbar)
  return perSecond * 60
}

/** OTU par minute à une ppO₂ donnée (formule de Lambertsen) */
export function otuRatePerMin(ppO2: number): number {
  if (ppO2 <= PPO2_THRESHOLD) return 0
  return Math.pow((ppO2 - PPO2_THRESHOLD) / PPO2_THRESHOLD, 0.83)
}

export interface OxygenLoad {
  /** SNC (fraction : 1 = 100 %) */
  cns: number
  /** OTU cumulées */
  otu: number
}

/**
 * Évolution du SNC et des OTU pendant `t` minutes à la ppO₂ moyenne `ppO2` :
 * charge au-dessus du seuil ; en dessous, élimination du SNC (demi-vie de 90 min) en surface
 * seulement. En plongée, par prudence, le SNC reste acquis.
 */
export function updateOxygen(load: OxygenLoad, ppO2: number, t: number, atSurface: boolean): OxygenLoad {
  if (t <= 0) return load
  if (ppO2 <= PPO2_THRESHOLD) {
    if (!atSurface) return load
    return { cns: load.cns * Math.pow(0.5, t / CNS_HALF_LIFE), otu: load.otu }
  }
  return { cns: load.cns + cnsRatePerMin(ppO2) * t, otu: load.otu + otuRatePerMin(ppO2) * t }
}
