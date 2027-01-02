# État du projet (à tenir à jour après chaque livraison)

**En cours (branche `section-accueil-affichage`, pas en ligne)** : section « Accueil et affichage » de la liste (n° 1 à 12), à publier EN UNE FOIS, avec le nom de la section en titre de la mise à jour (demande d'Ahmed du 01/01/2027 : une mise en ligne par section, pas par numéro).
n° 1 en ligne (3.35.0). n° 2 (coach, js/19b + jour de match js/19e), n° 3 (parent, js/19c) et n° 4 (joueur, js/19d) codés, à tester. Menus PC par profil : `gmDeskPerso()` (pas de mode PC pour le joueur). n° 5 (bénévole, js/19f) codé, à tester : règle `ben_contacts` et fonctions `benContactsSuivre` / `onBenevoleAbsent` (mission `absent:true` = place libre) partent avec la section. n° 6 (secrétaire et bureau, js/11d) codé, à tester : `bureau_membres` (règle), `onBureauTache` (notification), menu PC `GM_DESK_BUREAU`, démo cachée `?demo=secretaire` / `tresorier`. n° 7 (barre du bas, js/20a ; réglages sur le compte, js/18f) et n° 8 (bouton +, js/09c ; volets du jour de match, js/19g) codés, à tester. R3 (pastille de chiffre sur la barre) : pas codée, réponse attendue ; jamais de notification au coach quand un parent répond. n° 9 (recherche) : topo C1-C4 envoyé, réponses attendues. Plus tard : rôle « Assistant coach » (même affichage et mêmes accès que le coach, seul le nom change ; demande du 02/01/2027). Méthode : UN seul topo à la fois, envoyé au moment où on code le précédent.
n° 9 (recherche, js/09d) et petit chiffre de la barre du bas codés, à tester : règle `lus/{uid}` et fonction `onCompteSupprime` partent avec la section. Correctif 3.35.1 fusionné.
n° 10 (ordinateur et tablette, js/03b, 03c, 03f) codé, à tester.
n° 11 (thèmes, js/18g clair ou sombre automatique, météo animée partout, Moderne PC pour tous) codé, à tester. En attente : raccourcis du tableau de bord PC (il choisit dans 18 exemples), n° 12.
Règles communes ajoutées : `gmEquipeEst(texte,nom)` (jamais `indexOf` sur un nom d'équipe) et `gmRdvFini(e)` (js/01-config.js).

**3.35.1 (01/01/2027)** : Bug « notifications : 20 » : le code de l'erreur était envoyé à la place de son texte.
**3.35.0 (01/01/2027)** : n° 1 de la liste des fonctionnalités, accueil du dirigeant. « À traiter » unique (téléphone, ordinateur, fenêtre du jour : `rjTaches`), soldes par compte avec les virements, jour local (`gmAuj`), tri des heures (`gmRdvCle`, js/01), plusieurs rendez-vous le même jour, premiers pas sur la 1re page, question équipe pro dans Gestion. Ajouté ensuite : bandeaux du jour (`#portal-urgent`) en haut, « À traiter » aussi en Classique, alertes dans la cloche, assiduité sans les absences excusées (`assidValeur`), jamais deux fenêtres à l'ouverture, « Page du club » seulement dans Pôles. Testé Moderne et Classique, clair et sombre. Ordinateur : « Prochains rendez-vous » défile seul, Hebdo (7 j) / Mensuel (30 j) (`deskRv*`, js/03c) ; carte « Assiduité » à deux volets, par semaine / par équipe, visible sur l'accueil téléphone ET ordinateur (demande d'Ahmed : toujours directement visible). Page à tester = `outils/essai/` (comparer.html + app.html). Reste connu : même tri des heures à corriger sur la page du club (js/17j ET functions/page-club.js ensemble, n° 87) ; `toISOString().slice(0,10)` encore dans une trentaine de fichiers (veille entre minuit et 1 h ou 2 h).
**3.34.0 (01/01/2027)** : stages : paiement HelloAsso confirmé (evtPaiement/evtPaieSuivi), départ (evt_depart), envoi des fiches et trace d'ouverture (envoyerFiches, evt_fiches), attestations (attestationStage), rappel la veille, absents (prevenirAbsents), liste d'attente (evt_attente), rappel de clé HelloAsso. Jamais essayé sur téléphone ni avec une vraie clé.
**3.33.0 (01/01/2027)** : facture type lue par l'IA (lireTicket type=modele, clubs.facturation.modele) ; modèle sur mesure = à coder à la demande
**3.32.0 (31/12/2026)** : modèle de facture commun (js/06n), réglages de facturation complétés ; reste : facture type envoyée par un club et lue par l'IA
**3.31.0 (31/12/2026)** : bouton « Voir la facture » sur la fiche de licence (dirigeant, secrétaire), js/06m.
**3.30.0 (31/12/2026)** : cartes de l'accueil du dirigeant au choix (users/{uid}.accueil, js/11e) : bouton en bas de l'accueil et sur sa ligne dans Accès coach.
**3.29.1 (31/12/2026)** : piège des règles : la création publique de `evt_inscrits` est à la limite des 1000 expressions. N'ajouter AUCUNE condition ni champ à la création (ni à la règle publique, ni à l'ajout club) sans test des règles vert ; l'émulateur ne se télécharge pas dans le conteneur, donc tester par une pull request avant main. `playerId` d'un ajout club est posé par une écriture séparée.
**3.29.2 (31/12/2026)** : accès du secrétaire limités au secrétariat (compta/sponsors/inventaire/notes de frais sur case) ; bloc Secrétariat retiré de l'accueil du dirigeant ; chiffres du secrétaire déplaçables.
**3.29.1 (31/12/2026)** : accès du secrétaire limités au secrétariat (compta/sponsors/inventaire/notes de frais sur case) ; bloc Secrétariat retiré de l'accueil du dirigeant ; chiffres du secrétaire déplaçables.
**3.29.0 (31/12/2026)** : ajout au stage par catégorie (js/14ba) et fiche individuelle d'évaluation avec PDF, chiffres ou étoiles (js/14na). Envois SMS/WhatsApp et partage du PDF jamais essayés sur téléphone. À faire : confirmation de paiement HelloAsso pour les stages.
**3.28.0 (31/12/2026)** : secrétariat (js/11e) : comptes rendus, convocation, liste adhérents, attestations, note d'information, démarches. Accueil du dirigeant (onglet Club) et du secrétaire.
**3.27.0 (30/12/2026)** : Secrétaire juste sous le dirigeant (gerant() dans les règles, gmGerant() côté appli)
**3.26.1 (31/12/2026)** : notifications d'inscription retirées (décision d'Ahmed : trop de notifs, le chiffre sur l'accueil suffit). Accueil secrétaire : licences actives, en attente, équipes actives (bureau_chiffres {actives, attente}), sans assiduité ni « licenciés ».
**3.26.0 (31/12/2026)** : bilan de stage pour les parents (page /bilan, fonction `bilanStage`, js/14na) et verrou des inscriptions (copies evt_presences/evt_sante, argent et contacts au dirigeant). À vérifier : le dirigeant ouvre l'appli une fois (rattrapage des copies) ; bilan jamais essayé avec la vraie fonction. À faire : ajout au stage depuis une liste d'enfants par catégorie.
**3.25.1 (30/12/2026)** : Accueil secrétaire : 3 chiffres, notifications d'inscription retirées
**3.25.0 (31/12/2026)** : notification d'inscription (dirigeants + secrétaire, prevenirInscription), chiffres clés sur l'accueil du secrétaire (bureau_chiffres, nombres seulement : fiches de licence toujours fermées à un compte Bureau), bandeau si notifications jamais autorisées.
**3.24.0 (31/12/2026)** : notifications sur tous les appareils, réparation automatique, bandeau d'alerte (voir « Notifications » plus bas).
**3.23.0 (30/12/2026)** : Joueurs du club sur un tournoi (js/14yg, e.trn.club, réponses dans checkins, limite J-3 dans les règles). Reste : planning des matchs sur plusieurs jours.
**3.22.0 (30/12/2026)** : QR « Pour les joueurs » (sans code équipe) sur « Mon équipe » et après inscription ; bouton « S'inscrire » sur la page du club.
**3.21.0 (30/12/2026)** : parents nommés « Famille Nom · Prénom » dans la Communauté (js/16) ; en-têtes en dégradé lisibles en thème sombre (écran des entrées, css/gm3.css).

**3.20.2 (30/12/2026)** : inscription 3x3 Series, case « Le responsable joue dans l'équipe » (joueur 1) ; page en ligne : date d'ouverture au lieu du bouton.
**3.19.1 (30/12/2026)** : coach non responsable = liste des inscrits et des présents en lecture seule (`evtTableauLecture`, js/14b), sans argent ni contacts. Verrou côté règles toujours à faire.

**3.20.1 (30/12/2026)** : accueil coach redessiné à la synchro (`refreshCurrentScreen`), carte responsable même sans équipe, présence coach modifiable sur tous les jours du stage.

**3.20.0 (30/12/2026)** : 3x3 Series, un seul paiement pour tous les stops restants (case dans « Modifier 3x3 Series », à cocher par Ahmed) ; détail dans tournois-3x3.md. Jamais essayé avec une vraie clé HelloAsso.
**3.19.0 (30/12/2026)** : inscriptions d'un événement réservées au dirigeant et aux responsables (`evtAccesInscr`, js/14o) — masque côté appli seulement, à faire : verrouiller aussi dans les règles (evt_inscrits lisible par tout le staff) ; plusieurs responsables ; menus en bulle (js/09h) ; « Mes raccourcis » (js/20a) ; inscription tournoi (js/14fa, 7 joueurs en Series). Noms « Famille … » (js/16) non publiés, pas validés.

**3.18.0 (30/12/2026)** : tous les PDF s'affichent dans l'appli avant partage/enregistrement (`gmVoirPdf`, js/16b ; `doc.save` de jsPDF y mène, js/01). Pages dessinées à la demande.

**3.17.0 (30/12/2026)** : PDF des discussions lus dans l'appli (pdf.js, `gmOuvrirDocument`, js/16b). À essayer sur le téléphone d'Ahmed.

**3.16.0 (29/12/2026)** : Licences, vue « Familles » (js/06o) : regroupement par téléphone/e-mail du responsable ou compte parent, total restant, relance et reçu préremplis. Premier essai, à valider par Ahmed avec ses vraies familles.

**3.15.0 (29/12/2026)** : page du club en mise à jour automatique (matchs, tournois, plateaux, stages cochés seuls) ou manuelle ; rappel aux dirigeants après 30 jours sans changement (hors juillet-août, fonction `pclubRelance`). Canal Coachs : droits vérifiés bons sur l'ordinateur d'Ahmed (10 comptes listés le 29/12) ; panne du téléphone non reproduite, probablement session ancienne (non prouvé) : nouvel essai avec jeton neuf.

**3.14.2 (29/12/2026)** : page du club ouverte dans l'appli sans rechargement (`pclubVoir`/`pclubQuitter`) ; « Retour à l'appli » sur les pages ouvertes depuis l'appli pour qui a un profil (`gmRetourAppli`, et extrait dans buvette/tournoi/benevole) ; bas de la page du club en noir.

**3.14.1 (28/12/2026)** : bouton « Page du club » sur les accueils du dirigeant même page fermée (ouvre les réglages).

**3.14.0 (28/12/2026)** : affiches au toucher d'un jour du calendrier et inscription du joueur confirmée par le parent (js/14d2, collections `participations` et `autorisations`) ; accueil Bureau (js/11d, `bureau_taches`, `bureau_reunions`) ; parent sans enfant bloqué aussi par les règles (`parentSansEnfant`) ; PDF des messages ouvrables ; canal « Coachs » visible par les coachs.
À voir : PDF à essayer sur un vrai téléphone ; joueurs 15-18 ans autonomes (plus tard).

**3.13.0 (27/12/2026)** : page du club au style de la maquette (fond noir, accent à la couleur du club), affiches en carrousel dès 4 (gmDefiler, partagé avec Compétition), mise à jour seule côté serveur (functions/page-club.js : marque `aRefaire`, passage toutes les 5 min et chaque nuit).

**3.12.0 (27/12/2026)** : profils dirigeant/coach/bureau seulement si le compte a le rôle ; parent limité aux équipes de ses enfants (sinon écran d'attente, `gmAttenteClub`, js/19) ; carte « Coachs du pôle » retirée ; sw.js sert la copie de l'appareil après 3,5 s de réseau lent ; blocs essais/réinscriptions repliables ; coach voit les événements du club.
À faire avec Ahmed : durcir les règles (un parent peut encore lire les équipes côté serveur) ; événements par catégorie (maquettes A/B montrées) ; nouveau rôle du bureau (accès en plus + onglet Bureau, à valider) ; équipes « (Démo) » dans le vrai club à nettoyer.

**3.11.1 (27/12/2026)** : page du club, les affiches sont dans un bloc déroulant (fermé au départ).

**3.11.0 (27/12/2026)** : page du club réglable (présentation, adresse, équipes et horaires, 6 affiches, dates cochées une à une, ordre des blocs) et lien dans « Suivre le club » sur tous les accueils. Les dates déjà en ligne disparaissent jusqu'à ce que le club les coche. Reste : relance si la page n'est pas à jour depuis 30 jours (hors été), boutons à la couleur du logo (proposé).

**3.10.0 (27/12/2026)** : mode clair sur téléphone (Moderne) : « Mode sombre » décoché = clair, coché = couleur du club ; annonce affichée une fois (`gm_annonce_clair`, js/03e-style3.js).

Version en ligne : **3.9.0** (26/12 : PC allégé, Planning en tableau, « Toutes les rubriques », Analyse, affichage Moderne / Classique, recherche sur titres et sous-titres). Après publication : Ahmed doit régler le numéro de la prochaine facture. Maquette du mode clair téléphone montrée, pas codée. Avant : **3.8.2** (logo accueil téléphone), **3.8.1** (boutons +3 +4 −1 au concours). Avant : **3.8.0** (paiement HelloAsso obligatoire au choix, clé par club dans `helloasso_cles` ; concours à 3 points avec finale ; **jamais essayé avec une vraie clé HelloAsso**). Avant : **3.7.0** (rappel de cotisation `clubs/{id}/rappels` + onRappelClub ; signaler un message `clubs/{id}/signalements` + onSignalement ; reste : convocation d'AG avec règles des statuts, modèles de formulaires). Avant : **3.6.1** (page publique du club ?vitrine=clubId, js/17j : sponsors ordre/taille, « Devenir partenaire » ; reste à faire, validé le 25/12 : convocation d'AG, rappel de cotisation, modèles de formulaires, bouton signaler dans la discussion). Avant : **3.5.0** (le coach de l'équipe est prévenu d'une demande de séance d'essai, puis de sa confirmation). Avant : **3.4.2** (liste des comptes gardée en direct par gmComptesClub, js/13 ; compteur Factures sans les annulées ; bouton Calendrier du bas masqué sur téléphone). Avant : **3.4.1** (écran de connexion remis comme avant). Avant : **3.4.0** (lot 4 : pages publiques au nouvel affichage sur téléphone). Avant : **3.3.0** (nouvel affichage sur téléphone pour tous les profils, calé sur la maquette ; QR d'inscription sans code avec « Demande d'essai »). Avant : **3.2.0** (séance d'essai : années par équipe et choix du jour d'entraînement). Avant : **3.1.0** (AG : mode diapo, élections, majorité par résolution, ordre du jour ; suite prévue : convocation avec délai, réponse présent/absent et quorum prévu, rappel 7 jours avant par notification, points proposés par les membres). Avant : **2.32.1** (réglages et CERFA dans la recherche). Avant : **2.32.0** (dates d'inscription facultatives). Avant : **2.31.0** (facture de licence famille, tarif à choisir, photo obligatoire en réinscription). Avant : **2.30.0** (carte du joueur et parent rattaché à son enfant par e-mail confirmé, js/06l-carte.js ; à essayer en vrai). Avant : **2.29.0** (PC : calendrier sous les raccourcis, visite auto une seule fois). Avant : **2.28.3** (vue parent/joueur/bénévole d'un compte staff : ni indisponibilités ni messages réservés ; message « parent sans numéro » visible par les dirigeants et la secrétaire, champ `pour:"dirigeants"`). Avant : **2.28.0** (3x3 Series : écart avec le top 8 sur la page en ligne, fiche d'équipe et image à partager, « Relancer les équipes » sur le prochain stop). Avant : **2.27.0** (stage : carte « Réponses des coachs » sur l'accueil, question repliée une fois répondue, liste limitée aux coachs). Avant : **2.26.2** (Accès coach : numéro sous le nom des coachs, ✓ si saisi par le coach lui-même dans Mon compte). Avant : **2.26.1** (barre du bas plus transparente, choix d'Ahmed : 55 %, flou 7 px). Avant : **2.26.0** (barre du bas en pilule flottante façon Instagram, thèmes à barre en bas ; fin de css/style.css). Avant : **2.25.0** (appli installée en vrai plein écran sur Android, demande d'Ahmed : manifestes en « fullscreen », classe `gm-plein` + marge sous la caméra). Avant : **2.24.0** (écran Accès coach en liste + fiche). Avant : **2.23.2** (Android : toucher un élément ne surligne plus de mot). Avant : **2.23.1** (3x3 › Équipes : blocs « Coachs du pôle » et « Joueurs du pôle » retirés, demande d'Ahmed). Avant : **2.23.0** (factures dans la Comptabilité, plus dans Sponsors ; accès et règles = module compta ; client libre possible). Avant : **2.22.0** (suivi des partenaires). Avant : **2.21.0** (icône de déconnexion dès 768 px ; « + Nouvelle facture » dans Factures, « 🧾 Reçu fiscal » en compta, lien « Compléter les informations » réparé). Avant : **2.20.0** (messages programmés). Avant : **2.19.0** (catégories de documents). Avant : **2.18.6** (erreur à l'enregistrement des accès). Avant : **2.18.5** (le document signé remplace l'original). Avant : **2.18.4** (message « Accès limité » visible sur ordinateur). Avant : **2.18.3** (packs et accès limité contrôlés par les règles). Avant : **2.18.2** (audit Cloudflare, lot 2 : confidentialité). Avant : **2.18.1** (audit Cloudflare, lot 1 : failles graves). Avant : **2.18.0** (canaux et contacts d'équipes fermés côté serveur, grand écran). Avant : **2.17.0** (jours d'un stage modifiables, ajout sur place). Avant : **2.16.1** (audit de sécurité, table de marque hors réseau, 7 équipes). Avant : **2.11.0** (23/12 : les deux concours, séparation par catégorie ; avant, 2.10.0 : fiche licence d'un clic et numéro de licence, choix des équipes qui ne remonte plus). Avant : **2.9.0** (23/12/2026 : clic sur Recettes / Dépenses en comptabilité ; 3x3 Series : places, marqueurs, partenaires à l'essai sur le Club Test). Vérifier avec `git log --oneline -5`.

> 22/12 soir : 2.7.0 poussée sur son accord (inscription 3x3 Series, anti-doublon, concours en direct, nouveau logo, règlement). Les fonctions et règles se déploient avec.

## En attente de validation (branche locale `verrou-inscrits`, rien de poussé)
- Verrouillage des inscriptions côté base : contacts, argent et dossiers = dirigeant seul ; coachs = copie `evt_presences` (fonction `onPresenceEvt`) ; responsable = entrées. Règles jamais testées à l'émulateur (bloqué ici) : lire le workflow « Tests automatiques » au premier push. Publier appli + fonction avant/avec les règles, puis le dirigeant ouvre l'appli une fois (rattrapage des billets existants).

## En attente de l'accord d'Ahmed

- Rien à publier. À faire avec lui : scanner une fois le nouveau QR d'inscription et remplacer les anciens imprimés.

## En attente

- Club Test supprimé le 23/12 (données et code).
- Audit du 23/12 (2.16.1), corrigé : invitation joueur fabriquée par un parent (champs verrouillés), code du match retiré de `trn_live` (public), notes des coachs (`evaluations`) réservées au staff, messages sans auteur réservés au staff, un coach ne change plus son numéro ni celui d'un dirigeant/coach/bureau, lecture par IA réservée au staff.
- 2.18.0 : `canalAcces()` (règles) décide qui lit un canal ; `tels` d'un canal réservé tenu par `onCanalModifie` + `canauxNuit` ; notifications filtrées (`functions/canaux.js`). Contacts et codes des équipes dans `trn_prives` (js/14yf). Reste connu : les numéros des membres d'un canal réservé sont dans la fiche du canal, lisible par le club.
- Répétition des 27-28 mars faite en démo (129 matchs, +10 min, forfait, égalités ; téléphone, Jour J, grand écran) : rien ne bloque.
- Audit Cloudflare lancé le 24/12 (24 relecteurs, 54 fichiers sensibles). 2.18.1 = lot 1 : textes glissés dans des champs « chiffre » (page tournoi, table de marque, papiers, stages), code de la caisse hors du stock (`vente`/`offert`), code du billet hors de la page publique (`clubs/{id}/evt_compteurs/{eventId}`), `trn_equipes` fermé au public (tout par `trnPublic`, essais comptés), accès aux enfants par fiche validée seulement (`ficheValideeDe`, `joueurDeFiche`), droits d'un autre club effacés au changement de club, discussion privée jamais avec un mineur, déconnexion complète. `canauxNuit` efface les anciens codes.
- 2.18.2 = lot 2 : motifs d'absence (`absences_motifs`), notes de frais par auteur, bénévole sans données d'enfants, messages (heure serveur, libellé vérifié, pas de numéro, pas d'adresse extérieure), `trn_prives` étendu (`q`/`rep`/`ext`), accès temporaires aux canaux repris, plafonds (IA par club, alertes publiques, fil), `onClubSupprime`. Règle d'inscription publique (`inscription_submissions`) au bord des 1000 expressions : ne rien y ajouter.
- Suite de l'audit : liste dans la conversation du 24/12 (jamais dans ce dépôt, il est public).
- Liens WhatsApp supplémentaires : abandonnés (Ahmed, 23/12).

- **Décision d'Ahmed (23/12) : plus d'étape Club Test.** On vérifie avant (tests métier, Jarvis, essai en démo), on corrige les bugs, puis on pousse directement pour tout le monde.
- 3x3 Series : liste d'attente, meilleurs marqueurs (prénoms seuls, validé) et partenaires ouverts à l'ASMB (2.16.0, 23/12).

- Lien WhatsApp des coachs et numéro de portable : ouverts à tous (2.15.0, 23/12). Essayés en réel sur le Club Test avec le seul compte d'Ahmed.



- Petites retouches : Ahmed veut les regrouper, ne rien pousser avant son « envoie ».
- 3x3 Series essayé en réel sur le Club Test le 23/12 : liste d'attente, marqueurs, partenaires, image à partager OK.
1. **2.7.0 poussée le 22/12** : attend ses retours (vrai téléphone et vraie télé non testés).
2. **2.8.0 poussée le 23/12** sur son accord : journée type des stops, affiches, page en ligne 3x3 Series, image après stop, réinscription, finale à 8, 15 € + HelloAsso. Attend ses retours en vrai.
2. Logos 3x3 Series : secondaire sur les PDF ? Attend sa réponse.
3. Attend Ahmed : bilan 2023 à importer, sens de « CRM », photo de ticket, retour sur le Jour J au verrouillage du téléphone, test d'un vrai lien Play FIBA.

## Où est le code

| Sujet | Fichiers `js/` |
|---|---|
| Licences, inscriptions, papiers | `06*.js` |
| Planning, équipes | `12*.js`, `07-presences.js` |
| Événements, billetterie, entrée | `14-evenements.js`, `14b`, `14c`, `14r`, `14s` |
| Affiches | `14d-affiche.js`, `14u`, `14y-affiche-libre.js` |
| Tournois | `14e` à `14i`, `14y*.js` ; page `tournoi/index.html` |
| 3x3 et 3x3 Series | `17f-serie-3x3.js`, `17g-pole-3x3.js` |
| Compétition, entraînements | `14p-championnats.js`, `17e-entrainements.js` |
| AG, signature, documents | `14z-ag.js`, `14z-ag-pv*.js`, `08e-signature.js`, `15e`, `15j` |
| Compta, sponsors, factures | `15*.js`, `17-sponsors.js`, `17b-factures.js` |
| Communauté, messagerie | `16-communaute.js`, `16b-messagerie.js` |
| Comptes, sécurité, plateforme | `18*.js`, `19-profils.js`, `20*.js`, `firestore.rules` |
| Serveur | `functions/index.js` |

## 3x3 Series (23/12)
- Page permanente, image, réinscription, finale à 8, prix 15 € et bouton HelloAsso : en ligne avec la 2.8.0.
- A vérifier en vrai après la mise en ligne : le lien de la page (Firestore), le partage d'image sur téléphone.

**En ligne avec la 2.11.0** : séparation par catégorie dans « Résultats » d'un stop ; journée Series à 9h00 ; 1 contre 1 à 3 points réglable ; concours à 3 points (+3 par panier) en 1 minute ; « 01/01/1970 » ; faux « Démarrage bloqué ». À voir en vrai : le chrono sur le grand écran. Proposé, sans réponse : pas de décalage automatique au-delà d'1 h.

- Messages programmés (2.20.0, 24/12) : appui long sur envoyer, `js/16c-programmes.js`, `channels|dms/{id}/programmes`, file `messages_programmes`, fonction `messagesProgrammes` (chaque minute), droits revérifiés dans `functions/programmes.js` (à changer en même temps que canalAcces des règles). Pas dans les fils d'événement, texte seul. Liste « Ont déjà écrit ici » retirée.

- Suivi des partenaires (2.22.0, demande d'Ahmed du 24/12, « CRM ») : dans le module Sponsors, `js/17c-crm.js`. Statuts prospect (À contacter), contacte, interesse, actif (Signé), refuse, expire (Ancien). `s.journal`, `s.saisons` ; à relancer = date atteinte, ou convention qui finit sous 30 jours sans contact. Messages pré-remplis seulement.

## Notifications (refaites le 31/12/2026, 3.24.0)
- Cause de la panne : un seul appareil par compte, et un jeton mort effacé par le serveur était redonné tel quel par Firebase à chaque ouverture. Aucun échec n'était noté.
- `push_subscriptions/{uid}.appareils.{id}` (et `plateforme_push`) : un jeton par appareil ; lecture par `entreesDe()` (functions/index.js), calcul dans `functions/appareils.js`. Ne jamais relire `.token` directement ni appeler `getMessaging()` hors de `envoyerSur()`.
- Client `js/22-push.js` : `pushEnregistrer()` prend une adresse neuve si le serveur a retiré l'appareil ; 5 essais ; bandeau rouge `#push-banner` si bloqué, coupé ou en erreur.
- « Tester les notifications » prouve la réception (`data.test` revient par `gm-push`). Journaux Google Cloud : chercher « notif ».
