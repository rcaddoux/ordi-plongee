import { DEFAULT_SETTINGS, type Settings } from './buhlmann'
import type { ProfileSegment } from './dive'
import type { DisplayMode, RecPreset } from './modes'
import { type ComputerSetup, DEFAULT_SETUP } from './setup'

/** Scénario de démonstration intégré (toujours proposé, non supprimable). */
export interface DemoScenario {
  title: string
  /** Explication pédagogique pour des plongeurs en formation : ce que montre la démonstration */
  description: string
  profile: ProfileSegment[]
  /**
   * Réglages imposés par la démonstration, en plus des réglages par défaut. Le gaz (gaz 1) est
   * toujours précisé : il suit le profil quand la démonstration entre dans une série de plongées.
   */
  setup: { mode?: DisplayMode; recPreset?: RecPreset; settings: Partial<Settings> & Pick<Settings, 'fO2'> }
}

/** Démonstration du mode avancé (elle impose le mode Tech) : absente du menu en mode simple */
export const isAdvancedDemo = (d: DemoScenario) => d.setup.mode === 'tech'

/** Morceau d'explication : texte simple, ou renvoi vers une autre démonstration (`demo` : son titre) */
export type DescriptionPart = { text: string; demo?: string }

/**
 * Découpe une explication en morceaux : un nom entre guillemets qui désigne une démonstration
 * (« Plongée profonde », « GF 50/85 »…, c'est-à-dire le début de son titre, avant le tiret) devient un
 * renvoi vers elle ; les autres passages entre guillemets restent du texte.
 */
export function descriptionParts(description: string): DescriptionPart[] {
  const parts: DescriptionPart[] = []
  let last = 0
  for (const m of description.matchAll(/«\u00a0([^»]+?)\u00a0»/g)) {
    const name = m[1]
    const target = DEMO_SCENARIOS.find((d) => d.title.split(' – ')[0] === name)
    if (!target) continue
    if (m.index > last) parts.push({ text: description.slice(last, m.index) })
    parts.push({ text: m[0], demo: target.title })
    last = m.index + m[0].length
  }
  if (last < description.length) parts.push({ text: description.slice(last) })
  return parts
}

/**
 * Réglages complets d'une démonstration : réglages par défaut (Loisir, prudence P1, air, eau de mer au
 * niveau de la mer) complétés de ceux qu'elle impose. Les réglages personnels de l'utilisateur ne
 * s'appliquent pas, pour que chaque démonstration montre toujours la même chose.
 */
export function demoSetup(demo: DemoScenario): ComputerSetup {
  return {
    mode: demo.setup.mode ?? DEFAULT_SETUP.mode,
    recPreset: demo.setup.recPreset ?? DEFAULT_SETUP.recPreset,
    settings: { ...DEFAULT_SETUP.settings, ...demo.setup.settings },
  }
}

const seg = (list: [number, number][]): ProfileSegment[] => list.map(([depth, duration]) => ({ depth, duration }))

/** Descente à 20 m/min puis fond, pour un temps total (descente comprise) de `time` min. */
const dive = (time: number, depth: number): [number, number][] => [
  [depth, depth / 20],
  [depth, time - depth / 20],
]

/** Gaz respirés (fraction d'O₂) */
const AIR = 0.21
const NX32 = 0.32
/** Mode Tech sans gaz supplémentaire : la plongée se fait entièrement au gaz 1 */
const NO_DECO_GASES = DEFAULT_SETTINGS.decoGases.map((g) => ({ ...g, active: false }))

/** Remontée rapide de démonstration (m/min) */
const FAST = 27

/**
 * Cas de démonstration. Les durées annoncées sont des temps de fond, descente à 20 m/min comprise.
 * Quand le profil saisi s'arrête en profondeur, l'ordinateur calcule et effectue la fin de la remontée.
 */
export const DEMO_SCENARIOS: DemoScenario[] = [
  {
    // À comparer avec « Plongée profonde – 13' à 50 m » : compartiments lents contre compartiments rapides
    title: "Plongée longue – 90' à 12 m",
    description:
      "Une longue plongée tranquille à faible profondeur. À 12 m, l'azote entre lentement dans le corps : le temps sans palier reste confortable tout au long de la plongée et la remontée se fait sans palier obligatoire. Regardez les compartiments qui se chargent le plus : ce sont les compartiments « lents », qui ont le temps de se remplir quand la plongée dure. À comparer avec « Plongée profonde ».",
    profile: seg(dive(90, 12)),
    setup: { settings: { fO2: AIR } },
  },
  {
    title: "Plongée profonde – 13' à 50 m",
    description:
      "Une plongée courte mais profonde. À 50 m, l'azote entre très vite : le temps sans palier fond en quelques minutes et des paliers deviennent obligatoires. Ce sont cette fois les compartiments « rapides » qui se chargent le plus. Bien que la plongée soit presque sept fois plus courte que « Plongée longue », la remontée est bien plus longue et l'interdiction de vol passe à 24 h.",
    profile: seg(dive(13, 50)),
    setup: { settings: { fO2: AIR } },
  },
  {
    // NDL atteint à 13 min (descente comprise) ; 3 min de plus au fond
    title: "NDL dépassé – 16' à 30 m",
    description:
      "Le temps sans palier (NDL) diminue au fil de la plongée et atteint zéro à 13 minutes. En restant seulement 3 minutes de plus au fond, la plongée change de nature : l'ordinateur impose un palier, la remontée s'allonge et l'interdiction de vol passe de 12 h à 24 h. Observez le moment où l'écran passe du temps sans palier à l'annonce du palier. Au Nitrox, la même plongée reste sans palier : voir « Nitrox 32 ».",
    profile: seg(dive(16, 30)),
    setup: { settings: { fO2: AIR } },
  },
  {
    // Même profil que « NDL dépassé », au Nitrox 32
    title: "Nitrox 32 – 16' à 30 m",
    description:
      "Même plongée que « NDL dépassé », mais au Nitrox 32 : le mélange contient moins d'azote, donc le corps en absorbe moins. Le temps sans palier dure plus longtemps et la plongée se termine sans palier obligatoire. En contrepartie, on respire plus d'oxygène : la ppO₂ et le pourcentage SNC, qui mesure l'exposition à l'oxygène, sont plus élevés qu'à l'air.",
    profile: seg(dive(16, 30)),
    setup: { settings: { fO2: NX32 } },
  },
  {
    // ppO₂ max 1,4 : MOD du Nitrox 32 à 33 m, dépassée de 7 m
    title: "Nitrox 32 trop profond – 15' à 40 m",
    description:
      "Chaque Nitrox a une profondeur à ne pas dépasser, la MOD : ici 33 m, avec une ppO₂ maximale de 1,4 bar. À 40 m, l'oxygène devient dangereux : l'ordinateur déclenche l'alarme de ppO₂ et le SNC monte vite. À retenir : avant de plonger au Nitrox, on vérifie sa MOD, et pendant la plongée on reste au-dessus.",
    profile: seg(dive(15, 40)),
    setup: { settings: { fO2: NX32, maxPpO2: 1.4 } },
  },
  {
    // À comparer avec la même plongée en prudence P2
    title: "Prudence P0 – 20' à 25 m",
    description:
      "Le niveau de prudence règle la marge de sécurité de l'ordinateur. En P0, le niveau le plus faible, l'ordinateur accepte de s'approcher davantage des limites du modèle : cette plongée reste sans palier obligatoire, mais de justesse, avec à peine une minute de temps sans palier en réserve. À comparer avec « Prudence P2 ».",
    profile: seg(dive(20, 25)),
    setup: { recPreset: 'P0', settings: { fO2: AIR } },
  },
  {
    // À comparer avec la même plongée en prudence P0
    title: "Prudence P2 – 20' à 25 m",
    description:
      "Même plongée qu'en « Prudence P0 », avec le niveau de prudence le plus élevé. L'ordinateur garde plus de marge : le temps sans palier affiché est plus court d'environ 5 minutes et un palier devient obligatoire vers 17 minutes. Choisir P2 est utile quand on est fatigué, qu'on a froid, qu'on enchaîne plusieurs jours de plongée ou qu'on reprend après une longue pause.",
    profile: seg(dive(20, 25)),
    setup: { recPreset: 'P2', settings: { fO2: AIR } },
  },
  {
    // GF bas trop bas (mode Tech, air) : premier palier à 27 m au lieu de 18 m ; pendant ces paliers
    // profonds, les compartiments lents continuent de se charger : remontée plus longue et compartiments
    // lents plus chargés à la sortie qu'avec GF 50/85 (même GF haut)
    title: "GF 10/85 mal réglé – 25' à 45 m",
    description:
      "En mode Tech, la prudence se règle avec deux « gradient factors » (GF) : le premier décide de la profondeur des premiers paliers, le second de la marge gardée à la sortie. Ici, le premier est réglé trop bas : les paliers commencent dès 27 m. À cette profondeur, les compartiments lents continuent d'absorber de l'azote au lieu d'en éliminer. Résultat : 5 minutes de remontée en plus et des compartiments lents plus chargés à la sortie. À comparer avec « GF 50/85 ».",
    profile: seg(dive(25, 45)),
    setup: { mode: 'tech', settings: { fO2: AIR, decoGases: NO_DECO_GASES, gfLow: 0.1, gfHigh: 0.85 } },
  },
  {
    title: "GF 50/85 – 25' à 45 m",
    description:
      "Même plongée, avec un réglage équilibré : les premiers paliers commencent à 18 m, la remontée est plus courte de 5 minutes et les compartiments lents sortent moins chargés. Des paliers plus profonds ne sont donc pas forcément plus sûrs. Comparez les courbes du graphique « au cours du temps » avec celles de « GF 10/85 mal réglé ».",
    profile: seg(dive(25, 45)),
    setup: { mode: 'tech', settings: { fO2: AIR, decoGases: NO_DECO_GASES, gfLow: 0.5, gfHigh: 0.85 } },
  },
  {
    // Mode Tech, GF 30/80, Nitrox 50 (MOD 22 m) et O₂ (MOD 6 m) comme gaz de décompression
    title: "Tech multigaz – 20' à 50 m",
    description:
      "Une plongée avec paliers, en mode Tech, avec deux gaz de décompression emportés en plus de l'air : un Nitrox 50 et de l'oxygène pur. L'ordinateur indique de changer de gaz dès que la profondeur le permet : à 22 m pour le Nitrox 50, à 6 m pour l'oxygène. Respirer un mélange riche en oxygène pendant les paliers fait sortir l'azote plus vite : 25 minutes de remontée au lieu de 50 à l'air seul.",
    profile: seg(dive(20, 50)),
    setup: {
      mode: 'tech',
      settings: {
        fO2: AIR,
        gfLow: 0.3,
        gfHigh: 0.8,
        decoGases: [
          { fO2: 0.5, active: true },
          { fO2: 0.8, active: false },
          { fO2: 1, active: true },
        ],
      },
    },
  },
  {
    // Mêmes temps aux paliers de profondeur que le profil inversé (6'15 à 35 m, 10' à 15 m), dans l'ordre recommandé
    title: 'Profil normal – 35 m puis 15 m',
    description:
      "La règle classique : on fait d'abord la partie la plus profonde, puis on remonte pour finir moins profond. Pendant la partie à 15 m, les compartiments les plus chargés commencent déjà à éliminer l'azote absorbé au fond. La plongée se termine sans palier obligatoire. À comparer avec « Profil inversé ».",
    profile: seg([
      [35, 1.75],
      [35, 6.25],
      [15, 2],
      [15, 10],
    ]),
    setup: { settings: { fO2: AIR } },
  },
  {
    // Mêmes profondeurs et durées que le profil normal, dans l'ordre inverse
    title: 'Profil inversé – 15 m puis 35 m',
    description:
      "Mêmes profondeurs et mêmes durées que le « Profil normal », mais dans l'ordre inverse : 15 m d'abord, 35 m ensuite. On descend profond alors qu'on est déjà chargé en azote, puis on remonte directement depuis le fond : la plongée finit avec un palier obligatoire et 24 h d'interdiction de vol. C'est pour cela qu'on fait la partie la plus profonde en premier.",
    profile: seg([
      [15, 0.75],
      [15, 10],
      [35, 1],
      [35, 6.25],
    ]),
    setup: { settings: { fO2: AIR } },
  },
  {
    // 40 → 35 m à 10 m/min, puis 35 → 15 m à 27 m/min ; l'ordinateur gère ensuite la remontée
    title: "Alarme de vitesse – 15' à 40 m",
    description:
      "Une remontée trop rapide : de 35 à 15 m à 27 m/min, presque trois fois la vitesse prévue (10 m/min). L'ordinateur déclenche l'alarme de vitesse : la flèche et la vitesse s'affichent en rouge. Remonter trop vite empêche l'azote de s'éliminer progressivement et augmente le risque d'accident de décompression. Dès l'alarme, on ralentit.",
    profile: seg([...dive(15, 40), [35, 0.5], [15, Math.round((20 / FAST) * 100) / 100]]),
    setup: { settings: { fO2: AIR } },
  },
  {
    // 60 → 10 m à 10 m/min, 10 → 2 m à 27 m/min, redescente à 9 m en 1 min ; l'ordinateur termine
    title: "Alarme de palier – 10' à 60 m",
    description:
      "Cette plongée impose des paliers. Le plongeur remonte trop vite jusqu'à 2 m, au-dessus de son palier : l'ordinateur déclenche l'alarme de palier. Il redescend aussitôt à 9 m et termine ses paliers : l'ordinateur ne compte pas d'infraction. Le bon réflexe : redescendre sans attendre sous la profondeur du palier. À comparer avec « Paliers non exécutés ».",
    profile: seg([...dive(10, 60), [10, 5], [2, 0.3], [9, 1]]),
    // 60 m à l'air : ppO₂ max de 1,6 bar, pour ne montrer que l'alarme de palier
    setup: { settings: { fO2: AIR, maxPpO2: 1.6 } },
  },
  {
    // 60 → 10 m à 10 m/min, 10 → 2 m à 27 m/min, puis sortie de l'eau sans réimmersion
    title: "Paliers non exécutés – 10' à 60 m",
    description:
      "Même début que « Alarme de palier », mais le plongeur sort de l'eau sans faire ses paliers. L'ordinateur relève une infraction : il affiche SOS et se verrouille, sans plus calculer de paliers. C'est la situation à éviter absolument, car le risque d'accident de décompression est élevé. Après des paliers manqués, on ne replonge pas et on prévient l'encadrement.",
    profile: seg([...dive(10, 60), [10, 5], [2, 0.3], [0, 0.2]]),
    setup: { settings: { fO2: AIR, maxPpO2: 1.6 } },
  },
  {
    // Deux remontées rapides depuis 40 m, chacune suivie d'une redescente, puis 5 min à 20 m ;
    // l'ordinateur gère ensuite la remontée
    title: 'IPD – 2 remontées depuis 40 m',
    description:
      "Un entraînement à l'intervention sur plongeur en difficulté (IPD) : deux remontées rapides depuis 40 m, chacune suivie d'une redescente, puis quelques minutes à 20 m. L'ordinateur déclenche l'alarme de vitesse à chaque remontée, mais la plongée reste sans palier obligatoire et sans infraction. Ces allers-retours chargent pourtant le plongeur en azote : on limite leur nombre et on termine par une remontée lente.",
    profile: seg([
      [40, 2],
      [40, 1],
      [27, 0.59],
      [6, 1.4],
      [40, 1.7],
      [40, 1],
      [31, 0.47],
      [23, 1],
      [9, 1.17],
      [6, 0.38],
      [20, 0.7],
      [20, 5],
    ]),
    setup: { settings: { fO2: AIR } },
  },
]
