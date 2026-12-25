# Simulateur d'ordinateur de plongée (outil pédagogique)

Application React + TypeScript (Vite) pour apprendre à lire un ordinateur de plongée.
Fonctionne dans un navigateur desktop ou mobile, et s'installe comme une application (PWA) utilisable hors ligne.

## Lancer

```bash
npm install
npm run dev      # développement : http://localhost:5173
npm run build    # version statique dans dist/
npx vitest run   # tests du moteur de calcul
```

## Fonctionnalités

**Profil de plongée**
- La page s'ouvre sans profil, avec une invitation à en définir ou en charger un dans « Visualisation de la plongée » (seuls les réglages sont conservés d'une visite à l'autre) ; les profils mémorisés et les démonstrations se chargent avec le bouton ⏏.
- Onglet « Dessin » (par défaut) : profil tracé à main levée (souris, doigt, stylet) et converti en segments (`src/model/sketch.ts`) ; sommets déplaçables, ajoutés d'un clic sur le tracé, supprimés d'un double-clic (ou double appui), ajustables au clavier ; profil utilisable ou mémorisable directement.
- Onglet « Segments » : saisie segment par segment (profondeur finale, durée ou vitesse liées), temps cumulé, alerte de vitesse de remontée ; saisie au clavier possible ; bouton « Effacer » pour tout supprimer.
- Si le profil ne finit pas en surface, l'ordinateur calcule et effectue la remontée. L'onglet « Remontée » détaille ce protocole et la DTR.
- Profils mémorisés (avec les réglages de l'ordinateur, appliqués le temps du profil) et seize démonstrations (`src/model/demos.ts`), chargés depuis le bouton ⏏ du boîtier. Chaque démonstration a ses réglages (Loisir P1 à l'air par défaut, ou nitrox, prudence, mode Tech et gaz de déco qu'elle impose), appliqués le temps de la démonstration sans modifier ceux de l'utilisateur.

**Ordinateur**
- Interface simple (par défaut à la première visite : ordinateur en Loisir, profil, visualisation et charge des compartiments) ou avancée (mode Tech, plongées successives, graphiques détaillés, démonstrations Tech), au choix en haut de la page.
- Deux modes :
  - **Loisir** : affichage essentiel, prudence P0/P1/P2 (GF 90/90, 85/85, 80/80).
  - **Tech** : plafond, GF de surface, GF99, GF réglables.
- Paliers à terminer avant le suivant ; alarmes visuelles et sonores (vitesse, palier, ppO₂), et trois séries de bips brefs au passage du NDL aux paliers obligatoires.
- Infractions (plus de 3 min au-dessus du plafond, ou remontée rapide) : verrouillage SOS en Loisir (48 h, plongées suivantes comprises), avertissement en Tech, interdiction de vol portée à 24 h.
- Mode surface : heure, intervalle de surface (ou, avant la plongée, logo, version et propriétaire réglable), interdiction de vol (12 h, 18 h pour des plongées répétées ou 24 h, d'après DAN), et tant qu'il reste de l'azote résiduel : saturation, temps de désaturation et mini-graphique de l'azote résiduel des 16 compartiments.
- Plongées successives (`src/model/series.ts`) : série de N plongées en bas de « Visualisation de la plongée », plongées précédentes choisies parmi les profils mémorisés et les démonstrations (chacune avec son gaz), intervalles de surface réglables ; chaque plongée part de l'azote résiduel et de la toxicité O₂ laissés par la précédente. Moins de 15 min d'intervalle : plongée consécutive, calculée comme une seule plongée.
- Lecture animée, mini-profil cliquable, habillage couleur ou LCD monochrome, température de l'eau.
- Gaz : nitrox de 21 à 100 % ; un seul gaz en Loisir, quatre en Tech (gaz 2 à 4 actifs ou non), changements automatiques à la MOD, gaz affiché à l'écran et sur les graphiques.
- Toxicité de l'oxygène : SNC % (tables NOAA, demi-vie 90 min en surface) et OTU (Lambertsen), avec alerte à 80 % / 100 % et 300 OTU.
- Réglages : GF, ppO₂ max au fond et en décompression (MOD), eau douce ou de mer, altitude, vitesse de remontée, dernier palier à 3 ou 6 m, palier de sécurité (plongées de plus de 10 m).

**Graphiques**
- Profil et plafond. Quand le plongeur gère sa remontée, protocole de référence en pointillés et erreurs de procédure en rouge.
- Charge en azote des 16 compartiments : à l'instant choisi, au cours du temps, et tension d'azote face aux M-values pendant la remontée.
- Pavés repliables ; un curseur temporel commun.

**Interface**
- Comparatif PDF avec huit ordinateurs du marché, téléchargeable depuis le mode d'emploi : source `docs/comparatif-ordinateurs.html`, PDF `public/comparatif-ordinateurs.pdf` régénéré par `npm run comparatif` (Chrome requis).
- Mode d'emploi en pleine page, avec un bouton « ? » par pavé ; avertissement « outil pédagogique » à l'ouverture.
- Desktop et mobile ; application installable utilisable hors ligne (PWA).
- `#t=34&mode=tech` dans l'URL ouvre la simulation à 34 min en mode Tech.

## Application installable (PWA)

Le plugin `vite-plugin-pwa` (configuré dans `vite.config.ts`) génère au build le manifeste (`manifest.webmanifest`) et un service worker Workbox qui met en cache tous les fichiers du site (`sw.js`) : l'application s'installe depuis le navigateur et fonctionne hors ligne. Après une publication, la nouvelle version est téléchargée en arrière-plan et prise en compte à l'ouverture suivante. Les icônes sont dans `public/` : `icon.svg` (source, aussi utilisée comme favicon), `pwa-192x192.png`, `pwa-512x512.png` (aussi en icône « maskable ») et `apple-touch-icon.png` (iOS). Les PNG se régénèrent à partir de `icon.svg` en cas de modification. Le service worker n'est pas actif avec `npm run dev` ; pour le tester, utiliser `npm run build` puis `npm run preview`.

## Modèle

| Fichier | Contenu |
|---|---|
| `src/model/zhl16c.ts` | Périodes et coefficients a/b de Bühlmann ZH-L16C (compartiment 1b = 5 min) |
| `src/model/buhlmann.ts` | Équation de Schreiner, M-values, facteurs de gradient, plafond, NDL, calcul des paliers |
| `src/model/dive.ts` | Construction du profil, état exact à l'instant t, valeurs affichées par l'ordinateur |
| `src/model/reference.ts` | Protocole de référence (départ de la remontée finale) et erreurs de procédure |

- Pression de vapeur d'eau alvéolaire : 0,0627 bar.
- Tissus initialement saturés à l'air en surface (première plongée) ; intervalle de surface respiré à l'air à la pression de surface.
- NDL : temps avant que la remontée directe dépasse la M-value réduite par le GF haut (solution analytique).
- Paliers tous les 3 m, par minutes entières. Le premier palier est déterminé avec le GF bas. Le GF est ensuite interpolé linéairement jusqu'au GF haut en surface.

⚠️ Outil pédagogique : ne pas l'utiliser pour planifier une plongée réelle.
