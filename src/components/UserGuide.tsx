import { useEffect, useRef } from 'react'

interface Props {
  open: boolean
  /** Section à afficher à l'ouverture (id d'un élément du guide) */
  section?: string
  onClose: () => void
}

/** Fenêtre modale « Mode d'emploi » : utilisation du simulateur et règles de fonctionnement de l'ordinateur. */
export function UserGuide({ open, section, onClose }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
    if (!open) return
    const target = section ? d.querySelector<HTMLElement>(`#${section}`) : null
    if (!target) {
      d.scrollTop = 0
      return
    }
    // Déplie la section concernée, la fait défiler en haut et la met en évidence
    const det = target.closest('details')
    if (det) det.open = true
    target.scrollIntoView({ block: 'start' })
    target.classList.remove('guide-target')
    void target.offsetWidth
    target.classList.add('guide-target')
  }, [open, section])

  return (
    <dialog
      ref={ref}
      className="modal modal-guide"
      aria-labelledby="guide-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose() // clic sur le fond
      }}
    >
      <section className="guide">
        <div className="modal-head">
          <h2 id="guide-title">Mode d'emploi</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Fermer">
            ✕
          </button>
        </div>
        <p className="guide-intro">
          Le simulateur reproduit l'écran d'un ordinateur de plongée au fil d'une plongée que vous décrivez. Saisissez
          un profil, puis faites défiler le temps : l'ordinateur, les graphiques et le protocole de remontée se mettent
          à jour à chaque instant.
        </p>
        <p className="guide-intro">
          Le simulateur peut s'installer comme une application, sur ordinateur ou sur mobile : icône d'installation
          dans la barre d'adresse (Chrome, Edge), « Ajouter à l'écran d'accueil » (Safari sur iPhone et iPad,
          Chrome sur Android). Ouverte dans le navigateur, la page le propose aussi dans un bandeau sous le titre
          (bouton <b>Installer</b>, ou marche à suivre sur iPhone et iPad) ; fermé avec ✕, ce bandeau ne revient
          plus. Il fonctionne ensuite sans connexion ; une nouvelle version publiée est téléchargée
          en arrière-plan et utilisée à l'ouverture suivante.
        </p>

        <h3 className="guide-part">Utiliser le simulateur</h3>

        <details open id="guide-niveau">
          <summary>Interface simple ou avancée</summary>
          <p>
            Le choix <b>Simple / Avancé</b>, en haut de la page à côté du mode d'emploi, règle la quantité d'outils
            affichés (sur un écran étroit, un seul bouton affiche le niveau choisi et passe à l'autre). À la première visite, l'interface est <b>simple</b>, pour débuter : l'ordinateur est en mode
            Loisir, la page montre le profil, sa visualisation et la charge en azote des compartiments à l'instant
            choisi (en % M-value surface). L'interface <b>avancée</b> ajoute le mode Tech et ses facteurs de gradient,
            les plongées successives (section 7), les affichages Pression et Tableau des compartiments, la charge en
            azote au cours du temps, le graphique « Tension d'azote et M-values » (section 6) et les démonstrations du
            mode Tech (GF 10/85, GF 50/85, Tech multigaz). Passer en simple ne perd rien : le mode Tech choisi et la
            série de plongées reviennent en avancé. Les sections marquées « avancé » ne concernent que l'interface
            avancée.
          </p>
          <p>
            Le bouton soleil / lune, juste à côté, choisit le thème de la page : <b>Nuit</b> (sombre) ou{' '}
            <b>Lagon</b> (clair, plus lisible en plein soleil). Tant qu'aucun thème n'a été choisi, la page suit le
            réglage clair ou sombre de l'appareil ; ensuite, le choix est mémorisé. L'écran de l'ordinateur reste noir
            dans les deux thèmes.
          </p>
        </details>

        <details open id="guide-profil">
          <summary>1. Décrire la plongée (profil)</summary>
          <p>
            Le pavé <b>Profil de plongée</b> a trois onglets : <b>Dessin</b> (ouvert par défaut) pour tracer ou
            retoucher le profil à la souris ou au doigt (voir « Dessiner le profil » plus bas), <b>Segments</b> pour
            le saisir segment par segment, et <b>Remontée</b> pour le protocole de remontée (voir la section 5). La
            plongée part toujours de la surface : le segment 1 commence à 0 m. Dans l'onglet Segments, chaque segment
            indique :
          </p>
          <ul>
            <li>
              <b>Prof. finale</b> : la profondeur atteinte à la fin du segment (0 à 100 m) ;
            </li>
            <li>
              <b>Durée</b> : le temps mis pour l'atteindre (en minutes, décimales acceptées) ;
            </li>
            <li>
              <b>Vitesse</b> : pour une descente (↓) ou une remontée (↑), la vitesse du trajet en m/min ;
            </li>
            <li>
              <b>Fin</b> : le temps écoulé depuis la mise à l'eau à la fin du segment (min:s), le même que sur la barre
              de lecture.
            </li>
          </ul>
          <p>
            Selon la profondeur du segment précédent, le segment est une descente (↓), un séjour à profondeur constante
            (= 0) ou une remontée (↑). <b>Durée et vitesse sont liées</b> : modifiez l'une, l'autre se recalcule.
            Quand vous changez la profondeur d'un trajet, sa vitesse est conservée et sa durée recalculée ; un séjour
            qui devient un trajet prend une vitesse par défaut (20 m/min en descente, 10 m/min en remontée, ou la
            vitesse maximale réglée si elle est plus faible). Le trajet suivant garde aussi sa vitesse. La vitesse passe
            en rouge si une remontée dépasse la vitesse maximale réglée, et un avertissement s'affiche sous le tableau.
          </p>
          <p>
            <b>Au clavier</b> : <b>Entrée</b> passe au champ suivant (Maj+Entrée : précédent) et, sur le dernier champ,
            ajoute un segment ; les flèches <b>↑ / ↓</b> ajustent la valeur d'une unité (avec Maj : d'un dixième). Le
            contenu d'un champ est sélectionné quand on y entre, et la virgule comme le point sont acceptés. Sur
            mobile, le pavé numérique s'affiche et les champs sont agrandis.
          </p>
          <p>
            Exemple : « 40 m en 2 min » (vitesse ↓ 20) puis « 40 m en 23 min » décrivent une descente à 20 m/min
            suivie de 23 min au fond à 40 m ; le fond se termine à 25:00.
          </p>
          <p>
            <b>Inutile de saisir la remontée</b> : si le dernier segment ne se termine pas en surface, l'ordinateur
            calcule lui-même la remontée, les paliers obligatoires et le palier de sécurité. Vous pouvez aussi saisir
            votre propre remontée pour voir comment l'ordinateur réagit (remontée trop rapide, palier écourté…).
          </p>
          <p>
            Le bouton <b>+ Ajouter un segment</b> crée un nouveau segment à la dernière profondeur saisie ; ✕ supprime
            un segment et <b>Effacer</b> les supprime tous (la plongée redevient vide). La page s'ouvre toujours sans profil (le pavé « Visualisation de la plongée » invite alors à en définir ou en charger un) : pour retrouver un profil d'une visite à l'autre,
            mémorisez-le (voir la section 2), avec les réglages de l'ordinateur. Vos réglages, eux, sont conservés dans le navigateur.
          </p>
          <h4 id="guide-dessin">Dessiner le profil</h4>
          <p>
            L'onglet <b>Dessin</b> s'ouvre sur une zone vierge, où l'on trace le profil à main levée, à la souris, au doigt ou au stylet : la
            profondeur vers le bas, le temps vers la droite. Tracez de gauche à droite en partant de la surface. Les
            menus <b>Prof. max</b> et <b>Durée</b> règlent l'échelle de la zone (changer d'échelle efface le tracé à
            main levée, pas le profil obtenu). Sur ordinateur, le bouton <b>Agrandir</b> (deux flèches) ouvre la zone en plein écran ; sur
            mobile, <b>Dessiner le profil</b> l'ouvre directement en plein écran.
          </p>
          <p>
            Pour dessiner, partez d'une zone vide (un appui sur un sommet le déplace). Au lever du doigt ou de la
            souris, le tracé est converti en segments, affichés en bleu par-dessus :
          </p>
          <ul>
            <li>les petits tremblements sont gommés, seuls les angles du tracé sont gardés ;</li>
            <li>
              une portion presque horizontale devient un séjour à profondeur constante, à la profondeur moyenne du
              tracé ;
            </li>
            <li>les profondeurs sont arrondies au mètre et les durées au dixième de minute ;</li>
            <li>un tracé qui commence en profondeur est précédé d'une descente depuis la surface ;</li>
            <li>une remontée plus rapide que la vitesse maximale réglée apparaît en rouge.</li>
          </ul>
          <p>
            Sous la zone, un résumé indique le nombre de segments, la durée et la profondeur maximale. Si le tracé
            s'arrête en profondeur, l'ordinateur gérera la remontée, comme pour un profil saisi. <b>Utiliser ce
            profil</b> remplace le profil actuel (ses valeurs restent ajustables dans l'onglet <b>Segments</b>) ;
            <b>Mémoriser</b> l'enregistre sous un titre et l'utilise (voir la section 2) ; <b>Effacer</b> vide la
            zone sans toucher au profil actuel. Le dessin reste affiché après avoir été utilisé ou mémorisé, pour
            être retouché ; il est aussi conservé quand on change d'onglet ou qu'on replie le pavé (jusqu'au
            rechargement de la page).
          </p>
          <p>
            <b>Retoucher le dessin</b> : le profil dessiné s'affiche avec ses sommets (les fins de segments). Faites glisser un sommet pour changer sa
            profondeur et son heure : les deux segments qui s'y rejoignent sont recalculés, et une étiquette indique
            la profondeur et l'heure du sommet. Un sommet reste entre ses voisins ; le dernier peut aller plus loin et
            allonge alors le profil. Pour <b>ajouter un sommet</b>, cliquez (ou appuyez du doigt) sur le tracé
            entre deux sommets : le segment est coupé en deux à cet endroit, et le nouveau sommet peut être déplacé
            aussitôt, sans relâcher. À la souris, un « + » indique où il sera ajouté. Pour <b>retirer un
            sommet</b>, double-cliquez dessus (ou appuyez deux fois rapidement au doigt) : les deux segments
            voisins n'en font plus qu'un. Au clavier, <b>Tab</b> passe d'un sommet à l'autre, les flèches
            le déplacent (← → : 0,1 min, ↑ ↓ : 1 m ; avec Maj : 1 min et 5 m), <b>Suppr</b> le supprime et
            <b>Inser</b> (ou +) ajoute un sommet au milieu du segment suivant. Sous la zone de dessin, une ligne de
            pictogrammes rappelle ces gestes (✥ déplacer, ✕ retirer, ＋ ajouter, ✎ redessiner) ; à la souris, survolez-les pour la
            consigne complète.
          </p>
        </details>

        <details>
          <summary>2. Mémoriser et recharger des profils</summary>
          <p>
            <b>Mémoriser</b>, sous le tableau des segments ou sous la zone de dessin, enregistre le profil sous un
            titre (par exemple « Épave 30 m avec paliers »). Dans l'onglet Dessin, c'est le profil affiché, dessiné
            ou retouché, qui est mémorisé et devient le profil courant. Si ce titre existe déjà, le profil mémorisé est remplacé. Le bouton
            rond <b>Charger un profil</b> (⏏, comme sur un magnétoscope), à côté du bouton lecture sous l'écran de l'ordinateur, ouvre
            la liste des profils : démonstrations puis profils mémorisés, chacun avec une vignette de sa courbe et son gaz : AIR, NX32…, suivi de « +2 » s'il emporte deux gaz de déco (sur mobile, la liste s'ouvre en plein écran). Un
            clic sur un profil le charge et ramène la plongée à son début. Dans la liste, l'icône corbeille au bout de la ligne d'un profil
            mémorisé le supprime, après confirmation (au clavier : touche Suppr).
          </p>
          <p>
            Un profil est mémorisé avec les <b>réglages de l'ordinateur</b> en cours (mode, prudence, gaz, milieu,
            remontée). Quand on le charge, ses réglages remplacent les vôtres le temps du profil, sans les modifier :
            vos réglages reviennent dès que vous chargez un autre profil, dessinez ou effacez le profil. Les
            changements de réglages faits entre-temps ne valent que pour ce profil ; pour les garder avec lui,
            mémorisez-le à nouveau sous le même titre. Les profils mémorisés avant cette fonction n'ont pas de
            réglages : ils s'ouvrent avec les réglages en cours.
          </p>
          <p>
            La liste propose aussi des <b>démonstrations</b>, toujours disponibles et non supprimables. Les durées
            annoncées sont des temps de fond, descente à 20 m/min comprise. Quand un profil s'arrête en profondeur,
            l'ordinateur effectue la fin de la remontée.
          </p>
          <p>
            Chaque démonstration a ses propres <b>réglages</b> : mode Loisir, prudence P1, air, eau de mer au niveau de
            la mer, sauf ceux qu'elle impose (nitrox, prudence, mode Tech et gaz de décompression). Ils remplacent
            vos réglages le temps de la démonstration, sans les modifier : vos réglages reviennent dès que vous chargez
            un de vos profils, dessinez ou effacez le profil. Vous pouvez changer les réglages pendant une
            démonstration pour expérimenter ; ces changements ne sont pas conservés.
          </p>
          <ul>
            <li>
              <b>Plongée longue – 90' à 12 m</b>, à comparer avec <b>Plongée profonde – 13' à 50 m</b> : une plongée longue et peu
              profonde charge les compartiments lents (directeur : compartiment 6), une plongée courte et profonde
              les compartiments rapides (directeur : compartiment 1).
            </li>
            <li>
              <b>NDL dépassé – 16' à 30 m</b> : le NDL atteint zéro à 13:00 ; trois minutes de plus au fond
              suffisent pour un palier obligatoire et une interdiction de vol de 24 h.
            </li>
            <li>
              <b>Profil normal – 35 m puis 15 m</b> et <b>Profil inversé – 15 m puis 35 m</b> : mêmes profondeurs et
              mêmes durées, dans l'ordre inverse. Le profil normal reste sans palier ; le profil inversé finit avec
              un palier obligatoire.
            </li>
            <li>
              <b>Nitrox 32 – 16' à 30 m</b> : même profil que « NDL dépassé », au Nitrox 32 : la plongée reste sans
              palier, au prix d'une ppO₂ et d'un SNC plus élevés.
            </li>
            <li>
              <b>Nitrox 32 trop profond – 15' à 40 m</b> : avec une ppO₂ maximale de 1,4 bar, la MOD (33 m) est
              dépassée : alarme de ppO₂, ppO₂ de 1,61 bar et SNC qui monte vite.
            </li>
            <li>
              <b>Prudence P0 – 20' à 25 m</b> et <b>Prudence P2 – 20' à 25 m</b> : même plongée ; sans palier en P0,
              palier obligatoire en P2.
            </li>
            <li>
              <b>GF 10/85 mal réglé – 25' à 45 m</b> et <b>GF 50/85 – 25' à 45 m</b> : même plongée à l'air en mode
              Tech, même GF haut. Avec un GF bas trop bas, les paliers commencent à 27 m au lieu de 18 m : pendant ces
              paliers profonds, les compartiments lents continuent d'absorber de l'azote (graphique « au cours du
              temps »). La remontée dure 5 minutes de plus et ces compartiments sortent plus chargés ; seuls les
              compartiments rapides, qui désaturent vite de toute façon, sortent un peu moins chargés.
            </li>
            <li>
              <b>Tech multigaz – 20' à 50 m</b> : mode Tech, GF 30/80, Nitrox 50 et oxygène pour la décompression.
              Changements de gaz à la MOD, DTR de 25 min au lieu de 50 min à l'air seul.
            </li>
            <li>
              <b>Alarme de vitesse – 15' à 40 m</b> : remontée à 27 m/min de 35 à 15 m. L'alarme de vitesse se
              déclenche, sans infraction.
            </li>
            <li>
              <b>Alarme de palier – 10' à 60 m</b> : remontée normale jusqu'à 10 m, remontée rapide jusqu'à 2 m, puis
              redescente à 9 m en 1 minute. L'alarme de palier se déclenche, sans infraction.
            </li>
            <li>
              <b>Paliers non exécutés – 10' à 60 m</b> : même début, puis sortie de l'eau sans réimmersion. Le plongeur
              reste plus de 3 minutes au-dessus du plafond : infraction.
            </li>
            <li>
              <b>IPD – 2 remontées depuis 40 m</b> : deux remontées rapides depuis 40 m (de 12 à 22 m/min), chacune suivie d'une
              redescente, puis 5 minutes à 20 m avant la remontée gérée par l'ordinateur. L'alarme de vitesse se
              déclenche à chaque remontée, sans infraction ni palier obligatoire.
            </li>
          </ul>
          <p>
            Pour les démonstrations avec erreur, le graphique « Visualisation de la plongée » surligne les erreurs en
            rouge sur le profil réel et, quand le plongeur gère lui-même sa remontée finale, superpose le protocole de
            référence en pointillés (voir la section 5). Dans « IPD – 2 remontées depuis 40 m », la remontée finale est faite par
            l'ordinateur : seules les erreurs apparaissent.
          </p>
        </details>

        <details>
          <summary>3. Faire défiler la plongée</summary>
          <ul>
            <li>
              <b>▶ / ❚❚</b> : lecture animée ou pause. La vitesse (×1 à ×120) indique combien de minutes de plongée
              s'écoulent par minute réelle.
            </li>
            <li>
              <b>⏮</b> revient au début, <b>−1'</b> et <b>+1'</b> reculent ou avancent d'une minute.
            </li>
            <li>Le curseur permet de se placer à n'importe quel instant.</li>
            <li>
              Les boutons <b>⏮</b> et <b>▶ / ❚❚</b> sont aussi présents sous l'écran de l'ordinateur, suivis du
              bouton <b>Charger un profil</b> et d'un <b>mini profil</b> de la plongée : la partie déjà parcourue est en turquoise et un trait marque l'instant
              courant. Un clic dans le mini profil place le curseur à cet instant.
            </li>
            <li>
              Un clic dans le graphique « Visualisation de la plongée », dans celui des compartiments au cours du temps
              ou sur une courbe du graphique « Tension d'azote et M-values » place aussi le curseur à cet instant.
            </li>
          </ul>
          <p>
            La simulation continue 15 minutes après l'arrivée en surface, pour montrer le passage en mode surface.
          </p>
          <p>
            Astuce : ajouter <code>#t=34&amp;mode=tech</code> à l'adresse de la page ouvre la simulation à 34 min en
            mode Tech.
          </p>
        </details>

        <details>
          <summary>4. Régler l'ordinateur</summary>
          <p>
            L'engrenage ⚙ en haut à droite de l'ordinateur ouvre les réglages. En haut, le <b>mode</b> :{' '}
            <b>Loisir</b> (informations essentielles) ou <b>Tech</b> (GF et informations avancées), choix proposé en
            interface avancée seulement (en simple, l'ordinateur reste en Loisir). Dessous, cinq
            onglets (la fenêtre rouvre le dernier consulté) :
          </p>
          <ul>
            <li>
              <b>Conservatisme</b> : en Loisir, le <b>niveau de prudence</b> P0 Standard (GF 90/90), P1 Prudent (85/85, par
              défaut) ou P2 Très prudent (80/80) ; en Tech, les <b>facteurs de gradient</b> GF bas et GF haut, de 10 à
              100 %. Des GF symétriques sont conseillés à l'air et au nitrox.
            </li>
            <li>
              <b>Gaz</b> : pourcentage d'oxygène de 21 % (air, par défaut) à 100 %, et <b>ppO₂ max</b> (1,2 à 1,6 bar,
              1,4 par défaut), qui fixe la MOD du gaz. En mode Tech, une seconde ppO₂ max, 1,6 bar par défaut, vaut pour les
              gaz de décompression : on la tolère plus haute aux paliers, au repos, qu'au fond. En mode Loisir, un seul gaz. En mode Tech, quatre gaz : le
              gaz 1 (gaz de fond, toujours actif) et trois gaz que l'on active ou désactive ; seuls les gaz actifs comptent
              dans la plongée. Les changements sont automatiques : en remontée, l'ordinateur passe au gaz actif le plus
              riche dès que sa MOD est atteinte ; en redescendant sous sa MOD, il revient à un gaz moins riche. Le plan de
              remontée et la DTR en tiennent compte. Le gaz 1 du mode Tech est le gaz du mode Loisir. La MOD se calcule avec
              la règle usuelle « 10 m = 1 bar » : à 1,6 bar, 22 m pour le nitrox 50, 6 m pour l'oxygène pur (respiré
              dès le palier de 6 m). L'alarme de ppO₂ se déclenche au-delà de la MOD du gaz respiré ; la ppO₂ affichée,
              elle, tient compte de l'eau et de l'altitude (1,62 bar à 6 m en mer à l'oxygène pur).
            </li>
            <li>
              <b>Remontée</b> : <b>vitesse de remontée maximale</b> (3 à 18 m/min, 10 par défaut), <b>dernier
              palier</b> à 3 ou 6 m et <b>palier de sécurité</b> (3 min à la profondeur du dernier palier après une plongée
              de plus de 10 m, activé par défaut).
            </li>
            <li>
              <b>Milieu</b> : <b>eau</b> (mer ou douce) et <b>altitude</b> (niveau de la mer à 2 000 m).
            </li>
            <li>
              <b>Ordinateur</b> : <b>propriétaire</b>, le nom affiché sur l'écran d'accueil sous la version (vide : rien
              n'est affiché). Il est commun à tous les profils et la réinitialisation n'y touche pas.
            </li>
          </ul>
          <p>
            <b>Réinitialiser les réglages</b> revient aux valeurs par défaut. Changer un réglage recalcule
            immédiatement toute la plongée.
          </p>
          <p>
            Le bouton 🔊, en haut de l'ordinateur, active ou coupe les <b>alarmes sonores</b> (activées par défaut).
          </p>
          <p>
            Le bouton ◐, à droite du bouton 🔊, bascule l'écran entre l'habillage <b>couleur</b> (fond noir) et
            l'habillage <b>monochrome</b>, façon écran à cristaux liquides, aux chiffres en police matricielle. En
            monochrome, les avertissements s'affichent en vidéo inverse ; en cas d'alarme, les valeurs en cause et la
            flèche clignotent. Le choix est mémorisé. Dans les deux habillages, chaque information garde toujours la
            même place à l'écran.
          </p>
          <p>
            Le bouton <b>plein écran</b>, à gauche de l'engrenage, affiche l'ordinateur seul, agrandi pour occuper
            tout l'écran ; ses boutons (lecture, retour au début, chargement d'un profil) et les réglages restent
            accessibles. Le même bouton, ou la touche Échap, en sort. Il n'apparaît pas sur les navigateurs qui ne
            permettent pas le plein écran (Safari sur iPhone).
          </p>
        </details>

        <details>
          <summary>5. Lire les graphiques et le protocole</summary>
          <p>
            Un clic sur le titre d'un pavé graphique, ou du pavé « Profil de plongée », le replie ou le déplie (▾ /
            ▸). Sur mobile, les pavés graphiques sont repliés au chargement de la page ; le profil, lui, est toujours
            ouvert au chargement ; la barre de lecture sous « Visualisation de la plongée » reste
            visible même repliée. Le petit bouton <b>?</b> à côté de chaque titre ouvre ce mode d'emploi
            directement à la section qui décrit le pavé.
          </p>
          <ul>
            <li id="guide-visualisation">
              <b>Visualisation de la plongée</b> : la profondeur au cours du temps et le plafond de décompression en
              orange (profondeur à ne pas dépasser en remontant). Les paliers calculés y sont annotés, la période en
              surface est colorée, et une ligne rouge marque l'instant d'une infraction (« SOS » en Loisir,
              « INFRACTION » en Tech). En mode Tech, un point vert marque chaque changement de gaz, avec le nom du
              nouveau gaz.
              <br />
              Quand le plongeur gère lui-même tout ou partie de sa remontée (démonstrations avec erreur de
              procédure, par exemple), le graphique ajoute le <b>protocole de référence</b> en pointillés gris : la
              remontée que l'ordinateur proposait au départ de la remontée finale (petit rond), avec la bonne vitesse
              et ses paliers, annotés en gris italique. Ce départ est la fin du dernier niveau ou de la dernière
              descente sous la zone des paliers : dans une plongée multi-niveau, la référence part donc du dernier
              niveau, avec les tissus chargés par toute la plongée qui précède. Elle est figée à cet instant : après
              une erreur, l'ordinateur recalcule ses paliers, mais la référence montre ce qu'il aurait fallu faire.
              Cliquer sur « Protocole de référence » dans la légende la masque ou l'affiche.
              <br />
              Les <b>erreurs de procédure</b> sont surlignées en rouge sur le profil réel : remontée plus rapide que
              la vitesse maximale réglée, et passages au-dessus du plafond ou d'un palier non terminé (y compris en
              surface, si le plongeur sort avec des paliers dus). Au survol, l'infobulle indique la profondeur de
              référence et l'erreur en cours.
            </li>
            <li id="guide-compartiments">
              <b>Charge en azote des 16 compartiments à …</b> : l'état des compartiments à l'instant choisi, dont le
              temps est rappelé dans le titre. Trois affichages : <b>% M-value surface</b> (par défaut, seul affichage
              en interface simple), pression en bar, ou tableau. En bleu, les compartiments qui absorbent de l'azote ; en vert, ceux qui en éliminent.
              Un « ! » signale un compartiment au-delà de sa limite en surface ; le numéro du compartiment directeur
              est souligné.
            </li>
            <li id="guide-compartiments-temps">
              <b>Charge en azote des 16 compartiments au cours du temps</b> (avancé) : l'évolution de chaque compartiment, du
              plus rapide (clair) au plus lent (foncé), avec la ppN₂ inspirée en tirets. Les compartiments rapides
              suivent vite la profondeur, les lents à peine.
            </li>
            <li>
              <b>Tension d'azote et M-values pendant la phase de désaturation</b> : voir la section suivante.
            </li>
            <li id="guide-protocole">
              <b>Protocole de remontée</b>, dans l'onglet <b>Remontée</b> du pavé « Profil de plongée » : les paliers
              calculés à la fin du profil saisi, dans l'ordre. Une ligne de résumé donne la profondeur et l'heure du
              départ de la remontée et la DTR. En mode Tech, il indique aussi le GF qui permet de quitter chaque palier,
              et, sous le tableau, la MOD des gaz de déco et l'évolution du GF du 1er palier à la surface. L'étiquette de l'onglet résume le protocole sans avoir à l'ouvrir :
              « 34 min » (durée de la remontée finale, paliers compris, comptée depuis son départ : elle ne varie pas avec le curseur, contrairement à la DTR de l'ordinateur), « sans palier », « en surface » (le profil saisi se termine en surface) ou « SOS »
              (ordinateur verrouillé en Loisir).
            </li>
          </ul>
        </details>

        <details id="guide-desaturation">
          <summary>6. Le graphique « Tension d'azote et M-values » (avancé)</summary>
          <p>
            Ce graphique montre comment les compartiments se désaturent pendant la <b>remontée finale</b> : du dernier
            moment au fond jusqu'à l'arrivée en surface. La profondeur est en abscisse, la surface à gauche, donc la
            remontée se lit de droite à gauche. La tension d'azote du compartiment est en ordonnée.
          </p>
          <ul>
            <li>
              <b>Trajectoire</b> (trait plein) : la tension du compartiment au fil de la remontée. La partie déjà
              parcourue à l'instant choisi est en trait plein, la suite est estompée, et un point marque la position
              actuelle. Les paliers apparaissent comme des segments verticaux : la profondeur ne change pas, la tension
              baisse.
            </li>
            <li>
              <b>M-value</b> (tirets) : la tension maximale tolérée par le modèle de Bühlmann.
            </li>
            <li>
              <b>M-value × GF</b>, la M-value réduite par les GF (tirets-points) : la limite réellement appliquée par l'ordinateur (voir
              « Facteurs de gradient » plus bas). Avec des GF différents, une ligne verticale marque le premier palier,
              où s'applique le GF bas.
            </li>
            <li>
              <b>Pression ambiante</b> (pointillés blancs) : au-dessus, le compartiment est sursaturé.
            </li>
            <li>
              <b>ppN₂ inspirée</b> (tirets gris) : au-dessus, le compartiment élimine de l'azote ; en dessous, il en
              absorbe.
            </li>
            <li>
              <b>Sursaturation tolérée</b> (zone verte) : de la pression ambiante (GF 0 %) à la M-value (GF 100 %), c'est la sursaturation que
              le modèle tolère. La M-value réduite se trouve à GF % de la hauteur de cette zone.
            </li>
          </ul>
          <p>
            <b>Filtrer les compartiments</b> : par défaut, le filtre <b>Directeur</b> n'affiche que le compartiment
            directeur et suit automatiquement ses changements au fil de la plongée. <b>Tous</b>, <b>Aucun</b> ou les
            boutons numérotés permettent de choisir soi-même ; un nouveau clic sur « Directeur » rétablit le suivi
            automatique. Le survol d'une courbe affiche la tension, la M-value, la M-value réduite, la pression
            ambiante, la ppN₂ inspirée et le GF99 à cet instant.
          </p>
        </details>

        <details id="guide-serie">
          <summary>7. Enchaîner des plongées successives (avancé)</summary>
          <p>
            Le bandeau <b>Série</b>, en bas du pavé « Visualisation de la plongée », enchaîne plusieurs plongées
            dans la journée. La <b>dernière plongée</b> de la série est toujours la plongée
            en cours, celle que décrit le pavé <b>Profil de plongée</b> (tracée, saisie ou chargée avec ⏏) ; elle est
            repérée par un crayon ✎. Les plongées qui la précèdent montrent l'effet de l'azote qu'elles laissent dans
            les tissus.
          </p>
          <ul>
            <li>
              <b>＋ Plongée précédente</b> (ou ＋ dans le bandeau) ajoute, juste avant la plongée en cours, une copie
              d'un profil mémorisé ou d'une démonstration. Ce n'est possible que si une plongée est chargée ou tracée.
              La copie garde le <b>gaz</b> mémorisé avec son profil (affiché sur la pastille : AIR, NX32…) ; les autres
              réglages de l'ordinateur sont communs à toute la série.
            </li>
            <li>
              L'<b>intervalle de surface</b> entre deux plongées se choisit en cliquant dessus, de 5 min à 24 h (1 h par
              défaut). En dessous de <b>15 min</b>, les deux plongées sont <b>consécutives</b>, comme dans les tables :
              elles comptent comme une seule plongée, simulée d'un seul tenant (remontée, surface, redescente), avec le
              même bloc (gaz de la seconde). L'intervalle s'affiche alors en ambre.
            </li>
            <li>
              Un clic sur une pastille montre cette plongée sur l'ordinateur et dans les graphiques ; le pavé « Profil
              de plongée » modifie toujours la plongée en cours. Le menu ⋯ d'une plongée précédente permet de la
              dupliquer, de la déplacer ou de la supprimer. <b>Vue série</b> déplie, sous les pastilles, l'enchaînement
              complet des plongées (profil réellement suivi, remontée comprise) ; un clic sur une plongée la sélectionne.
            </li>
          </ul>
          <p>
            Chaque plongée part de l'état laissé par la précédente : l'<b>azote résiduel</b> dans les tissus (les
            compartiments rapides se vident en une heure environ, les lents gardent leur azote bien plus longtemps), le{' '}
            <b>SNC</b> (qui diminue de moitié toutes les 90 minutes en surface), les <b>OTU</b> de la journée et
            l'interdiction de vol encore en cours. Avant une plongée successive, l'ordinateur affiche l'intervalle de
            surface écoulé à la place du logo, l'interdiction de vol restante et la désaturation en cours, comme
            en mode surface après une plongée.
          </p>
          <p>
            À retenir : avec le modèle de Bühlmann, une plongée successive sans palier change peu si l'intervalle dépasse
            une heure, car les compartiments qui la limitent sont rapides. L'effet est net sur les plongées longues ou
            avec paliers : remontée plus longue, paliers plus tôt et désaturation allongée par les compartiments lents.
            La série n'est pas mémorisée : elle repart de la seule plongée en cours quand on recharge la page.
          </p>
        </details>

        <h3 className="guide-part">Règles de fonctionnement de l'ordinateur</h3>

        <details>
          <summary>Ce qu'affiche l'écran en plongée</summary>
          <ul>
            <li>
              <b>PROF.</b> et <b>DURÉE</b> : profondeur actuelle et temps écoulé depuis l'immersion. La flèche, au
              centre, indique la descente (▼) ou la remontée (▲), avec la vitesse ; rien ne s'affiche à vitesse nulle.
            </li>
            <li>
              <b>SANS PALIER (NDL)</b> : minutes restantes à cette profondeur avant que des paliers deviennent
              obligatoires. Au-delà de 99 min, l'écran affiche « 99+ ». Sous 5 min, il passe en alerte : en jaune à l'écran couleur,
              libellé en vidéo inverse à l'écran monochrome.
            </li>
            <li>
              <b>PALIER OBLIGATOIRE</b> : profondeur et durée du prochain palier dès que la remontée directe n'est plus
              permise. Une fois le palier atteint, la durée affichée est décomptée.
            </li>
            <li>
              <b>PALIER SÉCURITÉ</b> : compte à rebours du palier de sécurité, que la remontée soit calculée par
              l'ordinateur ou saisie par vous (voir « Palier de sécurité » plus bas).
            </li>
            <li>
              Sous les paliers, une grille de trois colonnes, remplie ligne après ligne :
              <ul>
                <li>
                  <b>DTR</b> (durée totale de remontée jusqu'à la surface, paliers compris), <b>PROF. MAX</b> et{' '}
                  <b>GAZ</b> (gaz respiré : AIR, NX32, O2… ; la case clignote trois fois à chaque changement de gaz),
                  dans les deux modes.
                </li>
                <li>
                  <b>MOD</b> et <b>ppO₂</b> du gaz respiré, et <b>SNC</b> (toxicité de l'oxygène pour le système
                  nerveux central). Pour une plongée à l'air (aucun gaz enrichi en oxygène), MOD et SNC ne s'affichent
                  pas, ni la ppO₂ en Loisir.
                </li>
                <li>
                  En Tech : <b>OTU</b> (toxicité pulmonaire, sauf à l'air), <b>GF99</b> (sursaturation à la profondeur
                  actuelle) et <b>GF SURF.</b> (sursaturation si l'on sortait maintenant).
                </li>
                <li>
                  Le <b>SNC</b> cumule, en pourcentage, la part consommée de la durée d'exposition admise par les
                  tables NOAA à chaque ppO₂ (par exemple 150 min à 1,4 bar, 45 min à 1,6 bar). Sous 0,5 bar il ne
                  progresse plus ; il ne diminue qu'en surface, de moitié toutes les 90 minutes. Il passe en jaune à 80 % et clignote à
                  100 %. Les <b>OTU</b> (unités de toxicité pulmonaire, formule de Lambertsen) s'ajoutent au-dessus de
                  0,5 bar (1 OTU par minute à 1 bar) et ne diminuent pas pendant la plongée ; la case passe en jaune à
                  300, limite courante pour une journée.
                </li>
              </ul>
              En Loisir, la température de l'eau et le niveau de prudence (P0, P1 ou P2) s'affichent en petit dans les
              coins haut gauche et haut droit de la zone centrale. En Tech, la zone centrale est coupée en deux : les
              paliers (ou le NDL) à gauche, à la taille de la profondeur et de la durée ; à droite, un mini-graphique sans
              libellé reprend le graphique « % M-value surface » du pavé des compartiments : une barre par
              compartiment, bleue s'il se charge, verte s'il se désature, jaune au-delà du GF haut ;
              une ligne sous la zone centrale indique la température de l'eau, les GF et l'heure.
            </li>
            <li>
              En haut à droite de l'écran, un <b>témoin de batterie</b> : il reprend le niveau de batterie de votre
              appareil quand le navigateur le permet (Chrome, Edge, Android), sinon il reste fixe. La batterie
              n'intervient pas dans la simulation.
            </li>
            <li>
              La <b>température de l'eau</b> suit un profil fictif : 22 °C jusqu'à 22 m, puis une thermocline la fait
              chuter à 16 °C vers 27 m ; elle baisse ensuite lentement (environ 13 °C à 60 m). L'écran a une ligne
              d'informations de plus en mode Tech.
            </li>
          </ul>
        </details>

        <details>
          <summary>Calcul de la remontée et des paliers</summary>
          <ul>
            <li>
              À chaque instant, l'ordinateur se demande : « que se passerait-il si le plongeur remontait maintenant ? ».
              Il en déduit le NDL, les paliers et la DTR.
            </li>
            <li>Les paliers sont placés tous les 3 m et durent un nombre entier de minutes.</li>
            <li>
              Le premier palier est fixé par le <b>GF bas</b> et dure au moins 1 minute. Le GF autorisé augmente ensuite linéairement jusqu'au{' '}
              <b>GF haut</b> en surface.
            </li>
            <li>
              <b>Un palier commencé doit être fait jusqu'au bout.</b> Dès que le plongeur arrive à un palier,
              l'ordinateur décompte sa durée. Il n'annonce le palier suivant qu'une fois
              ce décompte terminé, même si les tissus permettraient de remonter plus tôt. Le temps ne s'écoule que si
              le plongeur reste à la profondeur du palier ou plus bas. S'il redescend de plus de 3 m sous le palier,
              l'ordinateur l'abandonne et refait son calcul.
            </li>
            <li>
              Si le plongeur quitte le palier trop tôt, l'ordinateur lui demande d'y redescendre, et le temps passé
              au-dessus compte comme une infraction. En mode <b>Loisir</b>, le palier non terminé reste affiché à la
              place du suivant jusqu'à ce que le plongeur y redescende et le termine, même si les tissus
              permettraient de remonter. En mode <b>Tech</b>, il reste exigé tant que les tissus l'imposent encore.
            </li>
            <li>Le dernier palier se fait à 3 m ou à 6 m, selon le réglage.</li>
            <li>
              Pendant la remontée calculée par l'ordinateur, le plan est figé : le plongeur suit les paliers annoncés
              au départ.
            </li>
          </ul>
        </details>

        <details>
          <summary>Facteurs de gradient (GF)</summary>
          <p>
            <b>Le point de départ : la sursaturation.</b> À la remontée, la pression ambiante baisse plus vite que la
            tension d'azote des compartiments. Un compartiment dont la tension dépasse la pression ambiante est{' '}
            <i>sursaturé</i>. Une légère sursaturation est utile : plus l'écart entre la tension du compartiment et la
            ppN₂ inspirée est grand, plus l'azote s'élimine vite. Trop de sursaturation, en revanche, favorise la
            formation de bulles et l'accident de décompression.
          </p>
          <p>
            <b>La M-value.</b> La M-value d'un compartiment est la tension d'azote maximale qu'il tolère selon le
            modèle de Bühlmann. Elle dépend de la pression ambiante : M = P<sub>amb</sub> / b + a, où a et b sont
            propres à chaque compartiment. Bühlmann l'a établie à partir de plongées réelles sans symptômes : c'est
            une limite statistique, pas une frontière de sécurité absolue. Remonter au ras des M-values expose encore
            à un risque non négligeable.
          </p>
          <p>
            <b>Le facteur de gradient.</b> Proposé par Erik Baker, un GF réduit la sursaturation tolérée. Il ne retire
            pas une quantité fixe à la M-value : il ne garde qu'un pourcentage de l'écart entre la pression ambiante
            et la M-value.
          </p>
          <p className="formula">
            M<sub>GF</sub> = P<sub>amb</sub> + GF × (M − P<sub>amb</sub>)
          </p>
          <ul>
            <li>GF = 0 % : aucune sursaturation tolérée, la limite est la pression ambiante.</li>
            <li>GF = 100 % : la M-value de Bühlmann, sans marge.</li>
            <li>GF = 85 % : 85 % de la sursaturation tolérée par le modèle.</li>
          </ul>
          <p>
            Le GF se mesure à partir de la pression ambiante, et non de la ppN₂ inspirée : tant que la tension reste
            sous la pression ambiante, l'azote ne peut pas sortir de solution sous forme de bulles. Entre la ppN₂
            inspirée et la pression ambiante, le compartiment élimine déjà de l'azote sans aucune sursaturation, mais
            lentement.
          </p>
          <p>
            <b>GF bas et GF haut.</b> On règle deux valeurs, notées GF bas/GF haut (par exemple 30/85) :
          </p>
          <ul>
            <li>
              le <b>GF bas</b> s'applique au premier palier et plus profond. Il fixe la profondeur du premier palier :
              plus il est faible, plus ce palier est profond ;
            </li>
            <li>
              le <b>GF haut</b> s'applique à l'arrivée en surface. Il fixe la sursaturation acceptée à la sortie : plus
              il est faible, plus les paliers proches de la surface sont longs ;
            </li>
            <li>
              entre le premier palier et la surface, le GF augmente linéairement avec la remontée.
            </li>
          </ul>
          <p>
            Des GF symétriques (par exemple 85/85) donnent une M-value réduite rectiligne ; des GF asymétriques la font
            plier au premier palier. En mode Loisir, les niveaux P0, P1 et P2 correspondent à des GF symétriques de 90,
            85 et 80 %. En mode Tech, les deux valeurs se règlent librement.
          </p>
          <p>
            <b>Effet sur la remontée.</b> Exemple calculé par le simulateur pour 25 min à 40 m à l'air, sans palier de
            sécurité :
          </p>
          <table className="guide-table">
            <thead>
              <tr><th>GF</th><th>1er palier</th><th>Durée de remontée</th></tr>
            </thead>
            <tbody>
              <tr><td>85/85</td><td>9 m</td><td>30 min</td></tr>
              <tr><td>30/85</td><td>18 m</td><td>34 min</td></tr>
              <tr><td>30/30</td><td>18 m</td><td>2 h 39</td></tr>
              <tr><td>10/10</td><td>24 m</td><td>8 h 19</td></tr>
            </tbody>
          </table>
          <p>
            Un GF bas faible coûte peu de temps, alors qu'un GF haut faible allonge fortement les paliers proches de
            la surface. Tout faire sous la pression ambiante (GF proche de 0) rendrait la remontée interminable : les
            paliers deviendraient très profonds, et à ces profondeurs les compartiments lents continuent d'absorber de
            l'azote. Choisir des GF, c'est donc arbitrer entre marge de sécurité et durée de remontée.
          </p>
          <p>
            <b>Le GF99.</b> En mode Tech, l'ordinateur affiche le GF99 : la sursaturation actuelle du compartiment le
            plus sursaturé, exprimée en pourcentage de l'écart entre pression ambiante et M-value. 0 % ou moins : aucune
            sursaturation ; 100 % : la M-value est atteinte.
          </p>
          <p>
            <b>Le voir dans le simulateur.</b> Le graphique « Tension d'azote et M-values » montre la zone verte de
            sursaturation tolérée, de la pression ambiante (GF 0 %) à la M-value (GF 100 %), et la M-value réduite par
            les GF au milieu. Changez les GF en mode Tech pour voir la droite réduite se déplacer, le premier palier
            changer de profondeur et la durée de remontée évoluer.
          </p>
        </details>

        <details>
          <summary>Palier de sécurité</summary>
          <p>
            S'il est activé, un palier de 3 min est ajouté à la remontée de toute plongée qui a dépassé 10 m, même sans palier
            obligatoire. Il se fait à
            la profondeur du dernier palier : 3 m, ou 6 m si le dernier palier est réglé à 6 m. Lors d'une plongée avec
            paliers, il s'ajoute au dernier palier obligatoire sans le raccourcir.
          </p>
          <p>
            Quand vous saisissez vous-même la remontée, le décompte avance entre 2,4 et 6 m, une fois les paliers
            obligatoires terminés. Il se suspend en dehors de cette zone et repart de 3 min si vous redescendez sous 10 m.
            La DTR tient compte du temps déjà fait. Le palier de sécurité est une recommandation : l'écourter ne déclenche
            ni alarme ni infraction.
          </p>
        </details>

        <details>
          <summary>Alarmes</summary>
          <p>
            Une alarme est à la fois <b>visuelle</b> et <b>sonore</b>. La valeur en cause clignote (en rouge à
            l'écran couleur). Chaque alarme a son propre son, qui se répète tant qu'elle dure. Le son ne retentit que pendant
            la lecture animée (▶), et peut être coupé avec le bouton 🔊.
          </p>
          <ul>
            <li>
              <b>Remontée trop rapide</b> (bips aigus rapprochés) : la vitesse de remontée dépasse la vitesse maximale
              réglée. La flèche ▲ grossit et clignote, et la vitesse clignote (en
              vidéo inverse à l'écran monochrome).
            </li>
            <li>
              <b>Plafond dépassé ou palier non terminé</b> (deux tons alternés) : le plongeur est remonté au-dessus du
              plafond alors que des paliers sont dus, ou a quitté un palier avant la fin de son décompte. Le libellé
              devient <b>▼ REDESCENDRE ▼</b> et le palier à rejoindre clignote.
            </li>
            <li>
              <b>ppO₂ dépassée</b> (bip long) : la profondeur dépasse la MOD du mélange. La profondeur clignote, ainsi
              que la MOD (et la ppO₂ en mode Tech), ou le gaz en mode Loisir à l'air.
            </li>
          </ul>
          <p>Si plusieurs alarmes sont actives, la plus grave l'emporte : plafond, puis vitesse, puis ppO₂.</p>
          <p>
            <b>Entrée en décompression</b> : quand le NDL est épuisé et qu'un palier devient obligatoire, l'ordinateur
            émet une seule fois trois séries de trois bips brefs, et l'affichage « PALIER OBLIGATOIRE » clignote trois
            fois. Ce n'est pas une alarme (rien n'est enfreint), mais un avertissement pour attirer l'attention : la
            plongée n'est plus sans palier. Il ne se déclenche que pendant la lecture animée, pas en déplaçant le
            curseur, et n'est pas joué si une alarme de plafond est déjà en cours.
          </p>
          <p>Le pavé du profil signale aussi à l'avance une remontée trop rapide ou une profondeur au-delà de la MOD.</p>
        </details>

        <details>
          <summary>Infractions et mode SOS</summary>
          <p>L'ordinateur considère qu'il y a infraction dans deux cas :</p>
          <ul>
            <li>
              le plongeur reste au-dessus du plafond, ou d'un palier non terminé, plus de 3 minutes au total pendant la
              plongée (palier non respecté) ;
            </li>
            <li>il remonte à plus de 20 m/min sur au moins 15 m, distance comptée entre 20 m et la surface (remontée rapide).</li>
          </ul>
          <p>La réaction dépend du mode :</p>
          <ul>
            <li>
              <b>Loisir</b> : l'ordinateur se verrouille en mode <b>SOS</b>. Il n'affiche plus que la profondeur et la
              durée, avec « SOS » à la place des paliers, et ne calcule plus de paliers. Il reste verrouillé 48 h après la
              sortie de l'eau : dans une série, les plongées suivantes se font sans calcul, et replonger verrouillé fait
              repartir les 48 h.
            </li>
            <li>
              <b>Tech</b> : l'ordinateur ne se verrouille pas et continue à afficher la procédure de désaturation
              (paliers, DTR). Après la plongée, le mode surface affiche un avertissement{' '}
              <b>INFRACTION</b> avec sa cause, en bas de l'écran.
            </li>
          </ul>
          <p>
            Dans les deux modes, l'interdiction de vol passe à 24 h et le graphique du profil indique l'instant de
            l'infraction.
          </p>
        </details>

        <details>
          <summary>Mode surface et interdiction de vol</summary>
          <ul>
            <li>
              Les écrans de surface, avant comme après la plongée, ont la même disposition : l'heure et
              l'interdiction de vol, l'intervalle de surface, une ligne d'informations, puis la désaturation
              (SATURATION, DESAT et mini graphique de l'azote résiduel, décrits plus bas), affichée seulement tant qu'il
              reste de l'azote résiduel. Avant l'immersion, la
              ligne d'informations est une liste de contrôle des réglages : <b>GAZ</b> (gaz 1, suivi du nombre de gaz
              supplémentaires actifs en mode Tech), <b>MOD</b> du gaz 1 (au nitrox), <b>PRUDENCE</b> (Loisir) ou{' '}
              <b>GF</b> bas/haut (Tech) et <b>ALARMES</b> sonores. Avant une première plongée, le logo, la version
              du simulateur et le propriétaire de l'ordinateur remplacent l'intervalle de surface ; les tissus sont à l'équilibre avec l'air, l'écran
              s'arrête donc à la ligne de réglages. Avant une plongée successive (voir la section 7), l'écran affiche l'intervalle depuis la
              plongée précédente et l'azote qu'elle a laissé. L'horloge est simulée : la première mise à l'eau a lieu à
              l'heure d'ouverture de la page.
            </li>
            <li>
              La plongée se termine à l'arrivée en surface, sauf si des paliers restent dus (plafond encore dépassé).
              L'écran affiche alors <b>EN SURFACE</b> pendant 2 minutes, puis repasse en mode surface.
            </li>
            <li>
              Le mode surface affiche l'<b>intervalle de surface</b> (il clignote trois fois au passage en mode surface
              pendant la lecture) et, en haut à droite, le temps d'<b>interdiction de vol</b> (précédé d'un
              avion ✈) : 12 h après une plongée isolée sans palier obligatoire, 18 h si une autre plongée l'a
              précédée de moins de 24 h, 24 h après une plongée avec paliers ou une infraction (d'après les recommandations
              DAN). Après plusieurs plongées, la plus longue des interdictions en cours
              s'applique. Une ligne résume la dernière plongée : profondeur maximale
              (<b>MAX</b>), <b>DURÉE</b> et, au nitrox, <b>SNC</b> résiduel (il diminue de moitié toutes les 90 minutes).
            </li>
            <li>
              En bas de l'écran, un mini graphique montre l'<b>azote résiduel</b> des 16 compartiments : pour chacun,
              l'azote qu'il contient encore au-delà de l'équilibre avec l'air en surface (du plus rapide, à gauche, au
              plus lent). Les compartiments rapides se vident en une heure environ, les lents gardent leur azote
              pendant des heures : c'est cet azote que la plongée suivante retrouvera. L'échelle est en racine carrée,
              pour que les petites quantités restent visibles ; une barre disparaît quand son compartiment est
              désaturé, et passe en jaune s'il dépasse encore le GF haut. Au-dessus, <b>SATURATION</b> donne le %
              M-value surface du compartiment directeur et <b>DESAT</b> le temps de désaturation : durée, en restant
              en surface, pour que chaque compartiment revienne à moins de 0,02 bar de l'équilibre avec l'air.
              Contrairement à l'interdiction de vol, forfaitaire, ce temps découle du modèle de Bühlmann. Une fois
              tous les compartiments désaturés, ces trois indications disparaissent.
            </li>
          </ul>
        </details>

        <details id="guide-comparatif">
          <summary>Comparaison avec les ordinateurs du marché</summary>
          <p>
            Les règles ci-dessus ne sont pas universelles : chaque fabricant fait ses propres choix (modèle de calcul,
            palier de sécurité, vitesse de remontée, interdiction de vol, verrouillage après une infraction). Un
            comparatif relève ces règles pour huit ordinateurs du marché (Shearwater, Garmin, Suunto, Mares, Scubapro,
            Cressi, Aqualung, Ratio), d'après leurs manuels, face à celles de Déco·Sim.
          </p>
          <p>
            <a
              className="guide-download"
              href={`${import.meta.env.BASE_URL}comparatif-ordinateurs.pdf`}
              download="Deco-Sim-comparatif-ordinateurs.pdf"
            >
              Télécharger le comparatif (PDF, 6 pages)
            </a>
          </p>
          <p>
            Relevé de décembre 2026, à titre indicatif : les fonctions changent avec les mises à jour, et le manuel de
            votre ordinateur fait foi.
          </p>
        </details>

        <p className="disclaimer">
          ⚠ Outil pédagogique : il ne remplace ni une formation, ni le mode d'emploi de votre propre ordinateur, et ne
          doit pas servir à planifier une plongée réelle.
        </p>
      </section>
    </dialog>
  )
}
