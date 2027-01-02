# Décisions produit : Licences, papiers, aides, comptes mineurs/majeurs, corbeille, règles générales

- La validation d'une licence n'est **jamais** bloquée par le paiement. Les impayés passent par
  le suivi (montant attendu, relances manuelles SMS/email, suspension **proposée** au dirigeant
  après N relances, jamais automatique ; suspendue = non convocable + accès famille coupé).
- Pas d'envoi d'emails automatiques (pas de Resend) : `mailto:` / `sms:` pré-remplis.
- Email/newsletter : explicitement mis de côté, ne pas le proposer.
- Aides Pass'Sport / Pass'Région (`js/06e-aides.js`) : réglage `clubs/{id}.aides` (dirigeant), recopié dans `inscription_codes/{code}.aides` pour la fiche publique. Pass'Région visible seulement si le club est partenaire, âge ~14-25 et case « lycéen/apprenti AURA » cochée ; on ne stocke jamais le code secret de la carte. L'aide est une part du paiement (`lic.aides`, compte dans `licenceMontantPaye`), statut à saisir → saisi → remboursé, ligne compta avec le n° (`horsPremium` si Standard). Alerte à 10 j et 5 j avant le 31/12/2026. Ne bloque jamais une validation.
- Joueur mineur / majeur : un compte joueur ouvert par un parent (code, `?invite=`) est un **compte enfant** (écrit seulement dans le canal de son équipe, réagit ailleurs, pas de discussion privée). Un joueur de 18 ans et plus peut avoir son **propre compte** : le dirigeant seul l'invite depuis sa fiche licence (« Accès joueur majeur », invitation `role:"joueur"` + `majeur:true`), il crée son compte avec son e-mail et a ensuite les droits d'un adulte (écrit partout, discussions privées avec les adultes). `users/{uid}.majeur` n'est posé que par l'invitation du dirigeant ou par le dirigeant dans Accès coach (règles : `enfantSeul()`, `changes([...,'majeur'])`) ; jamais par le compte. Passage automatique à 18 ans (1.52.0) : fonction de nuit `majeursNuit` (3 h 40) sur les comptes joueur seuls (pas parent/coach/bureau/dirigeant, pas les copies) dont le joueur lié (`linkedPlayerIds[0]`, `players.naissance`) a 18 ans → `majeur:true`, `majeurLe`, `majeurFete:true` ; push au joueur et aux dirigeants ; à l'ouverture suivante `gmFeteMajeur()` (js/18e-majeur.js : cadeau, confettis, nouveaux droits), « Merci » remet `majeurFete:false` (le compte peut écrire ce champ, pas `majeur`). Jamais de retour automatique en mineur ; le dirigeant garde le bouton dans Accès coach.
- Corbeille (`js/08d-corbeille.js`, 1.54.0) : `fsWriteCollection` appelle `corbMettre` avant tout effacement (événements, licences, joueurs, équipes, sponsors, annuaire, inventaire, compta, factures, notes de frais, championnats, papiers) → `clubs/{id}/corbeille/{coll}__{id}` (copie, date, qui) ; Paramètres › Données & saison › Corbeille (dirigeant) restaure avec le même identifiant ; purge à 30 jours (`corbeillePurge`, 4 h 55). Nom du club modifiable (Paramètres › Mon club, `renommerClub` ; Plateforme › « Renommer »).
- Reprise des papiers (`js/06k-papiers.js`, Licences › « Papiers », 1.51.0) : fiches d'adhésion papier signées scannées (photo, images, PDF ; N pages par dossier, même format pour tous), 1re page lue par la fonction `lireFiche` (même mécanique gratuite que `lireTicket` : OpenRouter `:free`, quota `ia_quota/{uid}_fiche` 40/jour, et limite du compte OpenRouter ~50 lectures gratuites/jour partagées avec les tickets → 429 `quota_ia`, fenêtre `gmIaLimite()`). Zéro coût en euros (décision d'Ahmed). Vérification à côté du scan (jaune = à confirmer, charte signée toujours confirmée par un humain), validation par le dirigeant seul (règles `papiers`/`papiers_scans`) → licence créée et validée si la catégorie est connue (`licValiderCoeur`), ou fiche existante complétée (clé nom + prénom + naissance) ; scans joints (`fiche.papier`, `fiche.chartePapier`). Originaux signés gardés au club. Données envoyées à un service d'IA externe : à faire accepter par le président (RGPD).

## Carte du joueur et parent rattaché par e-mail (2.30.0, 25/12)

- Décision d'Ahmed : la famille complète la carte, le club aussi quand il manque quelque chose ; rattachement **automatique** après confirmation de l'e-mail (pas de validation par le coach).
- La fiche du club l'emporte sur la carte. La photo de la carte ne va **jamais** au trombinoscope (autorisation photo à part).
- Rattachement : seulement l'e-mail **du compte**, confirmé, comparé aux fiches **validées** (jamais un formulaire public en attente) ; plus de 6 enfants pour une adresse = personne.
- Carte lue et écrite par le staff et le compte rattaché à ce joueur (règles `cartes`, `cartes_ffbb`) ; effacée avec le joueur par `corbeillePurge`.

## Facture de licence, tarif, photo (25/12)

- Décision d'Ahmed : la famille (parent d'un mineur, ou joueur majeur) retire sa facture elle-même. Grisée et en lecture seule tant que le club n'a pas enregistré le paiement (ni « acquittée », ni signature, ni cachet) ; ensuite acquittée, avec signature et cachet de qui a validé (s'il en a enregistré un dans Mon compte), et notification à la famille. Paiement partiel = reste grisée.
- Copie publiée par le staff dans `factures_lic` (js/06m), les familles ne lisent jamais `licences`.
- Photo obligatoire aussi à la réinscription (contrôlée par les règles). Tarif à choisir sur la fiche, ligne de l'année de naissance signalée.
- Dates d'inscription facultatives (25/12, idée reprise d'AssoConnect) : `dossier.dates`. Page publique fermée hors dates ; fiche publique envoyée hors dates = gardée et marquée `horsDelai` (fonction, la règle est pleine) ; réinscription refusée par les règles.

- Séance d'essai (3.2.0, demande d'Ahmed du 25/12/2026) : la page publique montre les années de naissance par équipe et les prochains entraînements (`essai_pages.equipes[].seances`, recopiés du planning par l'appli du dirigeant, 8 semaines) ; la famille choisit un jour (`essais.seance`), le club confirme par SMS. Sans entraînement au planning : créneaux écrits et rappel par le club comme avant.
- Séance d'essai : notification au coach de l'équipe (3.5.0, demande d'Ahmed du 25/12/2026), à la demande puis quand le club confirme ou change le jour (`onEssaiDemande`, functions/essais.js). Sans coach rattaché : le dirigeant. 10 par heure et par club (formulaire public). Prénom seul, jamais le téléphone.

## QR « S'inscrire » du club (25/12/2026)

- Le QR n'ouvre plus jamais la page du dirigeant et ne demande plus de code : `?inscription=1&club=<id>` ouvre la fiche vierge, à la couleur du club, même sur un téléphone connecté.
- Un code fixe par club, `inscription_codes/CLUB_<id>` (écrit quand on affiche le QR et à chaque enregistrement de licences). Mêmes contrôles serveur que les autres fiches ; aucune règle ajoutée.
- La fiche arrive dans « Fiches reçues » (comptée dans « À traiter ») ; « Créer la licence » la met à valider. Doublon signalé. Rien n'entre dans les licences sans ce geste, car le formulaire est public.

## Accès parent et profils (27/12/2026)
- Un parent ne suit que les équipes de ses enfants rattachés (ou posées sur son compte) ; pas de choix libre d'équipe.
- Profils dirigeant, coach, bureau : seulement si le compte a le rôle.
- Message « parent sans numéro » : une seule fois par compte.
- Pas de coachs de pôle (retiré à la demande d'Ahmed).

## Secrétaire : ses compétences de secrétaire (décision d'Ahmed, 31/12/2026, remplace « juste sous le dirigeant »)

- D'office : licences et fiches (santé comprise), inscriptions, équipes, planning, documents, communauté (`BUREAU_TITRES.secretaire.autoCheck` et `hasPermission` dans les règles).
- Comptabilité, sponsors, inventaire, notes de frais : seulement si le dirigeant coche la case.
- Comptes et accès, réglages du club : dirigeant. Abonnement : super admin.
- Bloc « Secrétariat » (js/11e) sur l'écran Bureau : comptes rendus, convocation, export des adhérents (sans numéros de licence), attestations PDF, note d'information, démarches. Pas sur l'accueil du dirigeant.

Accueil du dirigeant (31/12/2026) : il choisit ses cartes (chiffres, courbe, secrétariat) ; secrétariat décoché par défaut.

## Accueil du bureau (décision d'Ahmed, 02/01/2027, js/11d)

- Réunion en haut, avec les noms de qui vient et qui ne vient pas. Date ou heure changée = chacun répond à nouveau.
- Tâche : pour soi, quelqu'un du bureau (il est prévenu) ou tout le bureau ; « À moi », « Tout le bureau », « Faites » (décochable).
- Chiffres selon le titre : secrétaire = licences et équipes ; trésorier = solde, factures en retard, notes de frais.
- « Démarches » reste. Vrai mode PC avec menu à gauche pour tous les comptes du bureau.
- Coach avec un titre : il choisit aussi le profil Bureau. Dirigeant : ses tâches dans « À traiter », carte « Tâches et réunions » à cocher dans « Modifier mon accueil ».
