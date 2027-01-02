# Décisions produit : Affiches, connexion, accueil, thèmes, couleurs, ordinateur

- Affiche « Libre » (`js/14y-affiche-libre.js`, modèle de l'éditeur d'affiche js/14d, 1.52.0) : fond uni ou « Mon image » (affiche faite ailleurs, gardée telle quelle ; format « Comme mon image » = `format:"image"`, proportion de l'image), éléments posés par-dessus (`e.affiche.libre.els`, positions en fractions) : QR code (lien inscription / page du tournoi / lien au choix, fond blanc), photos, textes, logo du club, logo sponsor, tampon COMPLET (visible seulement quand c'est complet). Glisser + poignée du coin. Images (fond, photos) dans `clubs/{id}/affiche_images` (staff + secrétaire), pour retrouver l'affiche sur tous les appareils.
- Connexion « Salle » (js/18-auth.js, 1.54.0) : fond aux couleurs du dernier club ouvert sur l'appareil (`gm_auth_marque`, écrit par `authMarqueGarder()` : nom, sport, couleurs, logo via `iconeClub`), demi-terrain FIBA en filigrane, logo au milieu, formulaire sur carte en verre (`#auth-content.auth-salle` redéfinit `--txt/--mut/--bdr/--dkg` en clair sur fond sombre) ; sans mémoire ou super admin : General Manager marine et doré. Écran de chargement `#gm-boot` (index.html) : logo + ballon qui dribble après 1 s (chaque toucher accélère et rapproche du sol, puis remonte), phrase à 4 s ; il part quand les données du club sont arrivées (1.55.1 : `gmBootFin`, js/13-firestore-sync.js, première réponse de chaque `fsStartSync` + `CURRENT_CLUB`, au moins 1,5 s, au plus 6 s, fondu ; tout de suite pour connexion, Plateforme, pages publiques, démo ou sans synchro) ; relancé à la connexion par `gmChargementDebut()`, retiré pendant la saisie du code de double authentification.
- Accueil déplaçable (1.75.0, `js/03d-accueil-ordre.js`) : appui long (~0,5 s) + glisser sur les cartes des pôles (`data-ordre` posé par `makeCard`) , les 4 chiffres clés (`#chiffresCles`) et les boutons Annuaire/Galerie/Calendrier (`#portalLiens`) ; ordre gardé par appareil dans `gm_accueil_ordre` {poles, liens, chiffres} (`gmOrdreTrier`, `gmOrdreActiver`), pôles Premium verrouillés restent en bas. Test `tests/metier/accueil-ordre.test.js`.
- Rail de navigation (Bento Glass, Carnet illustré, 1.66.0) : `html[data-rail]` = `gauche` / `bas` (droite par défaut, sans attribut), `setRailPos()` (js/21-main.js), mémorisé par appareil (`gm_rail_pos`), boutons `#rail-pos` sous le thème visuel (affichés seulement pour ces deux thèmes). En bas : barre flottante horizontale avec libellés, pas d'appui long pour élargir. CSS en fin de `css/style.css`.
- Lisibilité des thèmes (1.66.1) : en fin de `css/style.css`, règles par attribut de style : en sombre (et Bento) un texte `color:var(--dkg)` est éclairci (`color-mix` 45 % blanc), Épuré sombre met du texte noir sur les fonds `var(--dkg)`, Feuille clair adoucit les boutons sur `var(--bdr)` (encre), Carnet assombrit `color:var(--ltg)` et met du texte foncé sur `background:var(--ltg)`. Les styles posés par `cssText` s'écrivent avec une espace (`background: var(--dkg)`) : prévoir les deux formes. Un nouveau bouton écrit en dur doit rester dans ces formes pour en profiter.
- Version ordinateur (`js/03b-bureau.js`, `03c-bureau-accueil.js`) : menu latéral du dirigeant (≥ 1024 px), agrandi par `zoom` sur `html` pour tous les comptes (×1,1 dès 1366 px, ×1,2 dès 1600 px, css/style.css) : **écrire les unités d'écran `calc(N*var(--vh,1vh))` (idem `--vw`, `--dvh`), jamais `85vh` en dur**, et diviser par `gmZoom()` (js/09) tout `left/top/width` calculé depuis la souris ou `getBoundingClientRect` ; personnalisable et repliable, 5 thèmes par appareil (`gm_desk_theme`). Un écran sans données utilise `gmVide()` (js/09) : titre, à quoi sert l'écran, bouton du premier geste. Paramètres : blocs repliables (`PARAMS_GROUPES`, js/08), le bloc « Zone dangereuse » a été supprimé (les boutons resetAllData/resetComptabilite restent dans le code), 2 colonnes sur ordinateur (`.pgrp.ouvert` = pleine largeur). `paramsOuvrirGroupe(id, section)` ouvre Paramètres sur un bloc (utilisé par « Boutique & réseaux » du menu).
- Couleur du club : par défaut couleurs GM ; le dirigeant choisit 2 couleurs sur une roue HSV (`js/08c-couleur-roue.js`, centre blanc, barre vers le noir), n'importe quelle teinte, champs `couleur`/`couleur2` sur `clubs/{clubId}`. Couleur claire (contraste < 4,5 avec le blanc) : `clubNormaliserCouleurs` garde la vraie couleur en `couleurBrute` (fond de l'en-tête et du bandeau, texte noir, classe `gm-club-clair` + `--club-fond`) et met dans `couleur` une version foncée de la même teinte (`gmEncreLisible`) pour boutons, accents et PDF ; blanc pur = graphite. Elle s'applique à tous les thèmes visuels via `clubThemeVars()` (js/03-nav-portal.js : chaque thème n'a que sa teinte de marque remplacée, jamais ses neutres) et aux PDF (`clubPdfRgb()`). Si un thème a des couleurs en dur dans `css/style.css`, les passer en variables (comme `--carnet-body`, ou le `body` de Bento via `--hdrgrad`). Un nouveau thème visuel doit être ajouté à `clubThemeVars()`. Couleurs du logo (1.53.0) : `gmCouleursLogo()` (js/08c) lit le logo en local (fond transparent ou couleur du bord écartés, teintes regroupées, 4 max) ; Paramètres propose ces couleurs (`couleursLogoBloc`, principale = la plus présente des couleurs vives) et l'envoi d'un logo propose de les appliquer (`couleursLogoProposer`). Le bandeau de mise à jour est sur `--dkg` (couleur principale lisible), jamais `--ltg` (une 2e couleur blanche devenait graphite). Le logo GM (marine/doré, `icon-192.png`) est réservé à la plateforme.
- Couleur personnelle (1.81.0, demande d'Ahmed : les membres doivent pouvoir changer la couleur) : `users/{uid}.maCouleur` (#rrggbb ou null, règle du compte lui-même), choisie dans Paramètres › Apparence (staff) et Paramètres du parent (`.gm-couleur-param`, `gmMaCouleurParams`, js/03-nav-portal.js), copie locale `gm_ma_couleur_<uid>`. `applyClubColor()` la met à la place de la couleur du club (même normalisation : `gmEncreLisible`, fond clair) sauf en mode public ; `clubCouleur()`/`clubPdfRgb()` restent ceux du club (PDF, affiches, pages publiques).

## 3.0 — nouveau style (25/12/2026, en ligne en 3.0.0)

- Téléphone seulement pour l'instant : `js/03e-style3.js` + `css/gm3.css` (`html[data-gm3]`). L'ordinateur n'est pas touché.
- Un seul thème visuel (« on en met qu'un seul ») : les six autres et la barre latérale sont retirés. « Mode sombre » et « Ma couleur » restent.
- Lot 1 : accueil et pôles du dirigeant. Lot 2 : reste des écrans du dirigeant. À faire : lot 3 (coach, parent, joueur, bénévole), lot 4 (connexion, pages publiques, ordinateur).
- Fond : toujours la couleur du club (« met la couleur du club »), dans sa vraie teinte (un marine reste marine) ; plus de couleur par page ni par pôle.
- 3 pages du dirigeant : Pôles (prochain rendez-vous sous chaque pôle), Club, Gestion (« Gestion » et non « Compta », demande d'Ahmed), avec les vraies fonctions.
- Lot 3 : coach, parent, joueur, bénévole (`GM3_CHEZ`, `gm3Tetes()`). Le haut de l'accueil = prochain rendez-vous en grand + gestes ronds ; le logo ouvre le profil. Ordinateur inchangé pour tous (`gm3Possible`). Reste le lot 4 : connexion, pages publiques, ordinateur.

- 25/12 : la maquette Revolut sert de modèle écran par écran (coach, parent, joueur : deux volets à glisser ou réponses puis gestes), à la couleur du club.
- 25/12, idées pour l'étape suivante (captures Revolut sur ordinateur) : page Gestion/compta avec des graphes comme « Outils d'analyse » ; un panneau dépliant « Toutes les rubriques » (comme « Toutes les applications »), qui peut aussi régler les entrées Admin éparpillées.
- Lot 4 (3.4.0, 25/12/2026), téléphone seul (moins de 1024 px), l'ordinateur ne change pas : pages publiques de l'appli (`gm3Public`, classe `gm3-public` : ni en-tête ni barre du bas), pages à part (js/00c-pub3.js + css/pub3.css). Buvette et discussion restent en marine GM : elles ne reçoivent pas la couleur du club. `tournoi-amitie/` et l'espace Indépendant inchangés.
- Site de présentation (dépôt ecole-app/generalmanager-site) : habillage 3.0 essayé puis retiré le 25/12/2026 à la demande d'Ahmed ; il garde son style d'avant.
- Connexion : gardée comme avant le lot 4 (demande d'Ahmed du 25/12/2026, 3.4.1), style « Salle ». Ne pas la rhabiller.
- « Toutes les rubriques » = le panneau dépliant de Revolut **sur ordinateur** (précision d'Ahmed du 26/12/2026) : bouton en bas du menu, panneau à côté, icône + nom + description ; le menu ne garde que les favoris (3.8.0). Sur téléphone, l'écran Admin reste comme avant : ne pas le remplacer.
- « Analyse » (3.8.0) : graphes par mois de l'exercice, téléphone du dirigeant. Montants : + en vert, − en rouge clair. Fond clair gardé sur ordinateur tant qu'il n'a pas choisi.
- Téléphone : deux affichages au choix (demande d'Ahmed, 26/12/2026), « Moderne » (style 3.0, par défaut) et « Classique » (celui d'avant). Réglage par appareil `gm_style_tel`, l'appli se recharge. Les pages publiques gardent le moderne. Tout nouvel écran doit donc rester lisible dans les deux.
- Ordinateur : thème « Moderne » (`nuit`, js/03g, css/bureau-nuit.css), à l'essai **pour Sainté Basket seulement** (`nuitDispo()`), à choisir dans « Thème de la version ordinateur » ; rien ne change tant qu'on ne le choisit pas. S'inspire de l'ergonomie de Revolut, sans son logo, son nom ni ses icônes.
  - Il s'appelle « Moderne » (pas « Nouveau », demande du 26/12). Clair par défaut (le tout noir ne lui plaît pas), sombre au choix ; couleur du club par défaut, modifiable.

- 26/12 (suite) : sur ordinateur, seuls deux thèmes, « Classique » et « Moderne » (les autres sont supprimés). Clair / sombre = la case « Mode sombre » de l'appareil ; couleur = « Ma couleur », gardée sur l'appareil (`gm_desk_couleur`), pas celle du téléphone. Pas de réglages propres au thème Moderne : les paramètres ordinateur restent les mêmes. Analyse n'est pas une rubrique du menu : bouton dans la compta.
- Tablette = ordinateur (1024 px de large, ou 700 × 600) ; seul le téléphone diffère (`GM_DESK_MQ`).
- À faire (demandé le 26/12) : mode clair pour le style « Moderne » du téléphone.
- Abandonné le 26/12 : déplacement des cartes de l'accueil entre zones (« trop galère »).
- 26/12 : thèmes animés (météo, saisons) sur téléphone seulement, rien sur ordinateur ni tablette (`.gm-anim-param`, `taGetSettings`).
- 26/12 : sur ordinateur, ni logo ni nom du club dans la barre du haut (« Mes clubs » s'ouvre depuis le menu de gauche) et pas de réglage « Bouton + ». « Taille du texte » gardée.
- Factures : numéro proposé modifiable (président, secrétaire), doublon refusé avec une fenêtre.

- PC (26/12) : en-tête sans bandeau, pas de flèche retour sur les pages du menu (`gm-page-menu`), sous-titre une fois, Planning en tableau (`planTableau` : les boutons de la carte sont déplacés dans la ligne). Publié en 3.9.0.
- Recherche (26/12) : « tout » (js/09d `rechIndexPlus` + `rechIndexDistant` pour comptes, canaux, essais), grande fenêtre et champ large sur PC. Les ajouts se cherchent sur le titre et le sous-titre seulement (décision du 26/12 : pas le contenu, ni séances ni exercices). Publié en 3.9.0.

## Mode clair téléphone (27/12/2026, 3.10.0)
- « Mode sombre » décoché = clair (`data-gm3="clair"`), coché = couleur du club ; pages publiques : couleur du club.
- Annonce unique au passage, avec le retour au mode sombre (demande d'Ahmed).

## Page du club (27/12/2026)
- Décisions d'Ahmed : tout est réglable par le club ; les dates à venir sont cochées une à une (une nouvelle date est décochée) ; la page est dans « Suivre le club », à côté des réseaux, pour tout le monde.
- Demandé, pas encore codé : relance après un mois sans mise à jour (hors vacances d'été, désactivable).
- 27/12 au soir : style de la maquette validé, mais générique (couleurs de chaque club) ; affiches qui défilent sur le côté dès 4, comme le bandeau de Compétition (remplace le bloc déroulant) ; la page se met à jour seule.
- 29/12 : page du club, automatique par défaut ; en automatique seuls matchs, tournois, plateaux et stages sont publiés seuls (le reste à cocher).
- Accueil du dirigeant (01/01/2027, 3.35.0) : « À traiter » ne compte que ce que le club peut faire (fiches reçues, paiements relançables, essais, chèques arrivés à date, événements proposés) ; une seule source, `rjTaches()`. Une nouvelle tâche s'ajoute là, pas dans un écran.
- Accueil du dirigeant, décisions d'Ahmed du 01/01/2027 : page Club sans les cases « Gérer le club » (déjà dans Admin) ; « À traiter » reste dans Club, rien à ajouter dans Pôles ; rendez-vous du jour non cliquables ; « Page du club » seulement dans Pôles, avec les réseaux.

## Accueil du coach (01/01/2027)
- Téléphone Moderne : modèle validé par Ahmed, ne pas le modifier. Volet de gauche = prochain entraînement + membres ; volet de droite = le match seul (l'ajout d'une liste a été refusé).
- Téléphone Classique : « Membres de l'équipe » replié ; on touche un joueur pour voir Maillot, Licence, Historique. Présences, Convoquer et Message sont dans la carte du rendez-vous.
- Ordinateur : menu de gauche du coach, deux colonnes ; le prochain match s'affiche sous l'entraînement (et l'inverse si le match vient d'abord).
- « Modifier mon équipe » n'apparaît que si le dirigeant n'a donné aucune équipe (Accès coach).
- « Licences » (accueil du coach) : son équipe d'abord, les autres licenciés ensuite. Règle pour toutes les listes à boutons de tri (Ahmed, 01/01/2027) : 1er appui = ordre normal, 2e appui sur le même bouton = ordre inverse, avec une flèche.
- « Classement » (accueil du coach) : classement de son équipe en haut de la page Compétition ; par la barre du bas, il reste à sa place (`COMP_ETAT.haut`).
- Choix d'équipe par un coach sans équipe : seulement celles qui n'ont pas de coach (Accès coach).
- À voir à la section Compétition : un coach peut aujourd'hui convoquer pour toutes les équipes du club.

## Accueil du parent (01/01/2027)
- Un bouton par enfant, chacun avec son propre affichage (refus d'Ahmed de tout regrouper sur une page). Pastille orange = une réponse est attendue pour cet enfant.
- Présent / Absent tout en haut sur téléphone ; « Derniers matchs » replié en Classique.
- Retirés : badge « Licence validée » (déjà sur la carte du joueur) et « Gérer mes équipes » (les équipes viennent des enfants ; gardé seulement pour un compte sans enfant rattaché).
- Ordinateur : menu de gauche et deux colonnes ; le thème Moderne marche aussi pour le coach et le parent (avant : dirigeant seulement).
- Covoiturage « Je peux emmener X enfants » : à faire à la section des matchs.

## Accueil du joueur (01/01/2027)
- Pas de version ordinateur à part (décision d'Ahmed).
- Calendrier, Photos, Message, Matchs et Ma présence en bas de page ; « Se déconnecter » seulement dans Paramètres.
- « Ma présence » et « Matchs de mon équipe » ouvrent la liste de la saison (js/19d), aussi depuis le bilan du parent. Le taux affiché est celui de la saison ; une absence prévenue ne compte pas.
- Mineur : il garde sa carte et sa licence (il peut en avoir besoin) ; pas de facture. Majeur : tout.
- Jour de match et la veille (joueur et parent) : heure de RDV, adresse. Pas de couleur de maillot (Ahmed : « on s'en fout »).
- Listes de la saison : un bloc par mois, seul le dernier est ouvert.
- Règle de style (Ahmed) : Moderne et Classique doivent se distinguer. Une carte encadrée, c'est Classique ; Moderne = façon Revolut (grand chiffre en haut, gestes ronds, blocs sans cadre).

## Coach, jour de match (01/01/2027, demande d'Ahmed : « doit changer entièrement, pas juste un gros bouton orange »)
- Tout l'écran passe en mode match et suit l'heure (js/19e, `coachPhase`) : avant le RDV (heure de RDV, relancer), sur place (joueurs arrivés, pointer), après (saisir le score), terminé (résultat).
- Dessous : seulement les convoqués. « Toute l'équipe » reste accessible.
- Le grand bandeau orange n'existe plus que pour un parent sans enfant rattaché.

- **Jour de match = orange et noir** (décision d'Ahmed, 01/01/2027) : `--jm-fond` (css/style.css). Moderne : tout l'écran (`.jm3-auj`, css/gm3.css), en clair comme en sombre. Classique : en-tête et carte. Coach, joueur et parent, le jour même seulement (pas la veille). Même fond dans les 4 phases du coach.

- **Les réglages suivent le compte, pas l'appareil** (décision d'Ahmed, 02/01/2027, js/18f) : raccourcis, thème, affichage, taille du texte, ordre de l'accueil… dans `users/{uid}.reglages`. Nouveau réglage = l'ajouter à `RC_CLES`. Restent sur l'appareil : notifications, menu PC replié.
- **Barre du bas** : appui long = réglage ; « Revenir aux raccourcis de base ». Le bénévole n'a rien de plus.
- **Bouton +** : aussi pour le bureau ; gestes selon le rôle, « Nouvelle facture » jamais pour un coach ; appui long = choisir ses gestes.
- **Jour de match du coach (téléphone)** : on glisse vers la gauche pour « Pointer et score » (idée d'Ahmed). Le score est un brouillon jusqu'à « Enregistrer le score final ».
- **Recherche (n° 9, 02/01/2027, js/09d)** : ouverte au bureau (secrétaire, trésorier), chacun ne trouve que ce que ses accès permettent. Noms « à l'oreille » (Mohamed = Mohammed) puis une faute de frappe pardonnée s'il n'y a rien. Dernières recherches : 8, effaçables une par une, **sur l'appareil seul** et vidées à la déconnexion (ce sont des noms de personnes et le staff lit les fiches de compte). Bouton « Écrire » : message dans l'appli si la personne a un compte (jamais un joueur mineur), WhatsApp, SMS, e-mail ; rien ne part tout seul.
- **Petit chiffre de la barre du bas (02/01/2027)** : messages non lus sur Communauté (tous les profils), réponses Présent/Absent attendues sur Accueil (parent, joueur). Jamais de notification au coach à chaque réponse (décision d'Ahmed). Dates de lecture suivies d'un appareil à l'autre dans `lus/{uid}`, lisible par la personne seule.
- **Ordinateur et tablette (n° 10, 02/01/2027)** : « Toutes les rubriques » et étoiles pour coach, parent et bureau aussi (une liste par profil : `gm_rub_fav_<profil>`, tout épinglé au départ, sans limite). Dirigeant : carte « Tâches et réunions » sur le tableau de bord ; « Raccourcis » = des gestes (`PLUS_GESTES`), plus des pages. Blocs du tableau de bord fixes (décision d'Ahmed : pas utile de les déplacer).
- **Thèmes (n° 11, 02/01/2027)** : clair, sombre, comme l'appareil, au coucher du soleil de la ville de la personne, ou à ses heures (js/18g ; toujours passer par `gmModeSombre()`). Moderne sur ordinateur **ouvert à tous les clubs** (remplace l'essai réservé à Sainté Basket). Météo animée : allumée au départ (décision d'Ahmed), sur l'accueil de tous les profils en Moderne comme en Classique, teintes visibles sur fond clair, téléphone seulement.
