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

- Deux modes d'affichage :
  - **Loisir** : l'ordinateur n'affiche que l'essentiel (profondeur, durée, NDL ou palier, DTR, profondeur max, ppO₂, MOD, mélange, niveau de prudence). Les GF sont remplacés par trois pré-réglages : P0 = 90/90, P1 = 85/85, P2 = 80/80.
  - **Tech** : tous les détails (plafond, GF de surface, GF99, GF bas/haut réglables, 85/85 par défaut ; des GF symétriques sont conseillés à l'air et au nitrox).
- Un palier commencé doit être fait jusqu'au bout : l'ordinateur n'annonce le palier suivant qu'à la fin du décompte. Un palier quitté trop tôt reste exigé (alarme « PALIER … NON TERMINÉ ») et le temps passé au-dessus compte comme une infraction. En mode Loisir, il reste affiché à la place du suivant jusqu'à ce qu'il soit terminé, même si les tissus le permettraient. En mode Tech, il est abandonné dès que les tissus ne l'imposent plus.
- Infractions : le plongeur passe plus de 3 min (cumulées) au-dessus du plafond ou d'un palier non terminé, ou remonte à plus de 20 m/min sur au moins 15 m entre 20 m et la surface. En mode Loisir, l'ordinateur se verrouille en mode SOS et n'affiche plus que la profondeur et la durée. En mode Tech, il continue à calculer la désaturation et affiche un avertissement « INFRACTION » en mode surface. Dans les deux cas, l'interdiction de vol passe à 24 h.
- Mode surface (avant la plongée, et 2 min après la sortie de l'eau) : heure simulée, intervalle de surface, interdiction de vol (« no fly », affichée seulement quand elle est en cours) de 12 h après une plongée sans palier et de 24 h après une plongée avec paliers (recommandations DAN).
- Avertissement « outil pédagogique » dans une fenêtre modale ouverte à chaque chargement de la page.
- Mode d'emploi du simulateur et règles de fonctionnement de l'ordinateur, affiché en pleine page (icône 📖 « Mode d'emploi » en haut à droite) ; un bouton « ? » dans le titre de chaque pavé ouvre directement la section correspondante.
- ppO₂ maximale réglable (1,2 à 1,6 bar), avec la MOD du mélange et une alerte si le profil la dépasse.

- Profil défini segment par segment (profondeur finale + durée ou vitesse, liées) : descentes, paliers et remontées, avec le temps cumulé à la fin de chaque segment et une alerte si une remontée dépasse la vitesse maximale. Changer une profondeur conserve la vitesse des trajets ; saisie au clavier (Entrée pour avancer, ↑ / ↓ pour ajuster, virgule acceptée).
- Après le dernier segment saisi, si le plongeur n'est pas en surface, l'ordinateur calcule la remontée et les paliers.
- Profils mémorisés : un profil peut être mémorisé sous un titre (bouton « Mémoriser ») et rechargé avec le bouton « Charger un profil » du boîtier de l'ordinateur (à côté de lecture), dont la liste illustrée de vignettes propose aussi sept démonstrations intégrées (`src/model/demos.ts`) ; une corbeille sur chaque ligne supprime un profil mémorisé, après confirmation dans une fenêtre modale.
- Visualisation de la plongée : quand le plongeur gère lui-même sa remontée, le protocole de référence (remontée proposée au départ de la remontée finale, c'est-à-dire après le dernier niveau sous la zone des paliers) est tracé en pointillés, et les erreurs de procédure (remontée trop rapide, passage au-dessus du plafond) sont surlignées en rouge sur le profil réel.
- Lecture animée ou curseur temporel : l'écran affiche la profondeur, la durée, le NDL, le palier en cours, la DTR, le plafond, le GF de surface, le GF99 et la ppO₂.
- Onglet « Remontée » du pavé « Profil de plongée » (à côté de l'onglet « Segments ») : protocole de remontée calculé à la fin du profil saisi, avec la DTR ; l'étiquette de l'onglet le résume (« DTR 34' », « sans palier », « SOS »…).
- Réglages de l’ordinateur dans une fenêtre modale, ouverte par l’engrenage en haut à droite de l’ordinateur.
- Alarmes visuelles (cadre et valeur en cause qui clignotent) et sonores (Web Audio, un son par alarme, pendant la lecture ; bouton 🔊 pour les couper).
- Pavés graphiques et pavé « Profil de plongée » repliables individuellement (clic sur le titre) ; les graphiques sont repliés par défaut sur mobile, le profil est toujours ouvert au chargement.
- Température de l’eau affichée (profil fictif : 22 °C jusqu’à 22 m, thermocline, puis lente baisse) ; MOD affichée en Loisir au nitrox.
- Boutons retour au début, lecture / pause et « Charger un profil » sous l’écran de l’ordinateur, avec un mini profil de la plongée (progression, clic pour se placer).
- Deux habillages de l’écran, couleur ou monochrome (cristaux liquides), à basculer avec le bouton ◐ ; le choix est mémorisé.
- Graphique de la charge en azote des 16 compartiments (pression en bar, % de la M-value en surface, ou tableau).
- Graphique de la charge en azote des 16 compartiments au cours du temps, avec la ppN₂ inspirée.
- Graphique de la tension d'azote en fonction de la profondeur pendant la remontée finale, avec la droite des M-values de chaque compartiment et la pression ambiante ; compartiments filtrables.
- Réglages : GF bas/haut, air/nitrox, eau douce/mer, altitude, vitesse de remontée maximale, dernier palier à 3 ou 6 m, palier de sécurité (3 min à la profondeur du dernier palier, aussi ajouté aux plongées avec paliers).
- Ajouter `#t=34&mode=tech` à l'URL pour ouvrir la simulation à 34 min en mode Tech.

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
- Tissus initialement saturés à l'air en surface.
- NDL : temps avant que la remontée directe dépasse la M-value réduite par le GF haut (solution analytique).
- Paliers tous les 3 m, par minutes entières. Le premier palier est déterminé avec le GF bas. Le GF est ensuite interpolé linéairement jusqu'au GF haut en surface.

⚠️ Outil pédagogique : ne pas l'utiliser pour planifier une plongée réelle.
