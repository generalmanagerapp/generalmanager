# General Manager (repo `generalmanagerapp/generalmanager`) — conventions du projet

PWA multi-clubs (test client : ASMB Basket). Vanilla JS sans bundler, Firebase Firestore
(projet `asmb-app`), déployée sur GitHub Pages (`generalmanagerapp.fr`).
Architecture JS et ordre de chargement : voir `js/README.md` (à lire avant d'ajouter un module).
L'utilisateur (Ahmed, dirigeant du club) écrit en français décontracté : réponses directes,
peu d'explications, et on **présente l'idée avant de coder** les fonctionnalités non triviales.

## Avant chaque push

1. `node --check` sur chaque fichier JS modifié. Pour `js/firebase-init.js` (module ES) :
   `cp js/firebase-init.js /tmp/x.mjs && node --check /tmp/x.mjs`.
2. Après toute modif de `firestore.rules` : le nombre de `{` et de `}` doit être identique
   (`python3 -c "s=open('firestore.rules').read(); print(s.count('{'), s.count('}'))"`).
   Adapter/ajouter le test dans `tests/rules/regles.test.js` ; GitHub les relance au push
   (workflow « Tests automatiques », résultat lisible via l'API check-runs/annotations).
   La fiche `clubs/{clubId}` est en liste blanche pour le dirigeant : tout nouveau champ
   qu'il doit pouvoir modifier y est ajouté.
   Règles métier (packs, licences, accès limité) : `tests/metier/` (`cd tests && npm run test:metier`),
   à compléter quand on touche à ces règles.
3. Après toute modif d'`index.html` : nombre de `<div` = nombre de `</div>`.
4. JSON valides : `changelog.json` et `version.json`.
5. Jarvis, le robot (`cd tests && npm run jarvis`, ~1 min 30) : ouvre l'appli en mode démo (dirigeant, coach,
   parent, joueur × téléphone/ordinateur), passe sur tous les écrans, les pages publiques et simule un réseau
   coupé après une mise à jour. **La mise en ligne du site passe par lui** (`.github/workflows/pages.yml` :
   tests métier → Jarvis → GitHub Pages) : s'il échoue, le site n'est pas publié ; captures dans
   l'artefact « captures-jarvis-<morceau> » (en CI, Jarvis tourne en 5 morceaux en parallèle : `JARVIS_PART`, voir `.github/workflows/pages.yml`). Un nouvel écran ou module = l'ajouter au parcours de Jarvis s'il
   n'est pas atteint par la barre du bas, `ADMIN_MODULES` ou `GM_DESK_ITEMS`.
   Nouvel écran du dirigeant ou du coach = lui donner sa visite guidée dans `VISITES` / `VISITES_COACH` (js/09g-visite.js, sélecteurs sans texte,
   textes traduits) ; Jarvis vérifie que chaque bulle tient dans l'écran et pointe sur son élément.

## Traductions (à chaque mise à jour)

L'appli est traduite en anglais, arabe (droite à gauche), espagnol, italien, allemand
(`js/00-i18n.js`, dictionnaires `i18n/<langue>.json`, mode d'emploi `i18n/LISEZMOI.md`).
**Tout texte ajouté ou modifié dans le périmètre (`i18n/perimetre.json`) doit être traduit
dans les 5 langues avant le push** : `node outils/i18n.js manquants` → traduire →
`node outils/i18n.js fusionner lot.json` → `manquants` doit répondre 0
(le test `tests/metier/i18n.test.js` échoue sinon). Ce que les gens écrivent n'est jamais
traduit (`data-notr`, messages). Les dates « fr-FR » en toutes lettres suivent la langue ;
les formats chiffrés restent français (données enregistrées).
Vocabulaire « adhérent / adhésion » réservé à l'ASMB : `node outils/vocab-asmb.js` après tout nouveau texte contenant « licence » (voir `i18n/LISEZMOI.md`).
Pages publiques (tournoi, buvette, bénévole) : `window.GM_I18N_BASE="../"` puis `../js/00-i18n.js`.
Notifications push : l'appareil enregistre sa langue dans `push_subscriptions/{uid}.langue`
(js/22-push.js) ; `functions/index.js` traduit les textes fixes (`NOTIF_TXT`, `tn()`,
`envoyerParLangue()`), jamais ce que les gens écrivent. Alertes Plateforme : en français.
PDF : restent en français pour l'instant (décision du 25/10/2026 : clubs en France ; à traduire
si l'appli part à l'étranger, sauf documents officiels ; l'arabe demandera une police dédiée).
Contenu pédagogique (js/02*-formation-*, 04-formation-ui, 05*-anim-*, ~450 Ko) : reste en français tant qu'aucun club/coach non francophone n'en a besoin (décision du 25/10/2026) ; à traduire en 6-8 lots si le besoin arrive, vocabulaire basket à faire relire par un coach.

## Version et changelog (seulement si du code client change)

- `date +%s` → mettre la même valeur dans `js/21-main.js` (`APP_VERSION`) **et** `version.json` (jeton technique de mise à jour, invisible).
- Numéro lisible, **versionnage sémantique** `MAJEUR.MINEUR.CORRECTIF` (départ 1.0.0 le 02/11/2026) : `APP_SEMVER` dans `js/21-main.js`, `semver` dans `version.json` **et** dans l'entrée de tête du changelog (test `tests/metier/version.test.js`). Correctif/détail = dernier nombre (1.0.1) ; nouveauté visible = milieu (1.1.0) ; grosse étape décidée par Ahmed = majeur (2.0.0). Affiché dans Paramètres, le bandeau de mise à jour et les Nouveautés.
- Ajouter en tête de `changelog.json` : `{v, semver, titre, points:[{roles:[...], texte:"..."}]}`. Un changement qui ne touche que les données de la démo : `"demo": true` sur l'entrée (jamais affichée).
- Pas de bump pour un changement de règles Firestore seul ou de doc.

## Git

Toujours de **nouveaux commits** (jamais d'amend), puis `git push origin main`.
Le push affiche « repository moved » : normal, il réussit quand même.
Messages en français, sans casser le style des commits existants.

## Sécurité et données

- **Tout texte saisi par un utilisateur** passe par `authEsc()` avant d'aller dans `innerHTML`
  ou dans un attribut entre guillemets doubles (`value`, `src`...). Les fiches d'inscription viennent d'un formulaire public.
  Trois cas où `authEsc()` ne suffit pas (js/18-auth.js) : une valeur dans la chaîne d'un gestionnaire
  (`onclick="f('…')"`, même un identifiant) → `gmJs()` ; l'adresse d'un lien (`href`, `window.open`) → `authEsc(gmUrl(…))`
  (jamais de `javascript:`) ; un fragment HTML déjà construit ne se ré-échappe pas.
  Contrôle : `cd tests && npm run jarvis:hostile` (Jarvis avec des noms piégés dans la démo : il dit quel écran
  affiche un texte sans l'échapper) et `node outils/audit-xss.js` (liste les valeurs non échappées, fichier par fichier).
- Lecture de ticket en secours (1.97.0, `gmTicketLocal`, js/15c) : si `lireTicket` échoue, Tesseract sur le téléphone (versions figées, `GM_TESS_SRI` = empreinte de tesseract.min.js ; worker et moteur viennent de jsdelivr sans empreinte possible).
- Accès web (1.20.0) : scripts cdnjs avec `integrity` (index.html : jsPDF, QR code ; à la demande : SheetJS `js/23-export.js`, JSZip `js/06g-photos.js`) → changer de version = recalculer l'empreinte sha384 (cdnjs est bloqué depuis le conteneur : calculer dans le navigateur du PC). Anti-encadrement en tête d'`index.html` (l'appli ne s'affiche pas dans un iframe d'un autre site, sauf `?inscription=`). Case « Ordinateur partagé » à la connexion (`gm_ordi_partage`, persistance session dans `js/firebase-init.js`). Aussi avec `integrity` : Leaflet (`js/14h-tournoi-plan.js`, `tournoi/index.html`) et jsQR (`js/14c-entree.js`). App Check : Firestore **appliqué** ; Authentication reste en **Surveillance** exprès (l'appliquer casserait les liens « mot de passe oublié » servis par `asmb-app.firebaseapp.com` et le contrôle du mot de passe de l'action `secours`, qui n'envoient pas de jeton). Alertes sécurité au super admin (fonction `securite`) : double authentification retirée par code de secours, 5 essais de code en 1 h.
- Collections Firestore : le code utilise `window.fbCollection` / `window.fbDoc`, qui préfixent
  automatiquement `clubs/{clubId}/...`. Seules les collections de `GLOBAL_COLLECTIONS`
  (`js/firebase-init.js`) sont globales. Une nouvelle collection de club = une règle dans
  `firestore.rules`.
- Pattern de stockage : `getXxx()` / `saveXxx()` écrivent dans `localStorage` **et** appellent
  `fsWriteCollection(nom, tableau)` ; la synchro temps réel est enregistrée dans
  `initFirestoreSync()` (`js/13-firestore-sync.js`).
- **Seul le dirigeant** peut écrire dans le document `clubs/{clubId}`. Une donnée qu'un
  trésorier/bureau délégué doit pouvoir modifier ne doit donc pas y vivre : sous-collection
  à part avec sa propre règle (exemple : `facturation_compteur`).

## Accès délégué (comptabilité, inventaire, sponsors)

Profils du bureau (`BUREAU_TITRES`, js/11-admin.js) : Trésorier et Secrétaire (un seul par club), Membre du bureau (plusieurs). Attribués par le dirigeant seul (`users/{uid}.titre`) ; ils pré-cochent des accès de départ tirés de la grille « Qui fait quoi », l'accès réel reste celui des cases. Seuls comptabilité, inventaire et sponsors ont une barrière côté règles ; les autres cases pilotent l'affichage. Exception : le titre Secrétaire écrit les matchs et championnats (`secretaire()` dans les règles).

Le dirigeant peut donner l'accès à un module admin à un compte bureau/coach
(`users/{uid}.permissions.<id>=true`). Toute nouvelle fonction d'un de ces modules doit
respecter ça des deux côtés : `hasPermission(clubId,'<id>')` dans `firestore.rules` **et**
`hasModulePermission('<id>')` côté client, et la synchro live (`fsStartSync`) doit démarrer
pour ces comptes, pas seulement pour le rôle `dirigeant`.

## Avant de coder : lire seulement ce qui concerne la demande

1. `outils/notes/ETAT.md` : version en ligne, ce qui est en attente, où est le code.
2. Le fichier de décisions du sujet touché (pas les autres) :

| Sujet | Fichier dans `outils/notes/` |
|---|---|
| Packs, accès limité, abonnement, parrainage, facturation, version Indépendant | `abonnement-packs.md` |
| Licences, papiers, aides, comptes mineurs/majeurs, corbeille, règles générales | `licences-comptes.md` |
| Événements, inscriptions publiques, dossiers, fils, liens courts, plateau baby, bénévoles | `evenements.md` |
| Tournois (classiques et 3x3), 3x3 Series, liste de présence, affiche Series | `tournois-3x3.md` |
| Assemblée générale, signature, documents, PDF | `ag-documents.md` |
| Compétition, FFBB, planning, entraînements | `competition-planning.md` |
| Affiches, connexion, accueil, thèmes, couleurs, ordinateur | `apparence.md` |
| E-mails de connexion Firebase | `emails-connexion.md` |

Chercher avec `grep` dans le code plutôt que lire des fichiers entiers ; `js/README.md` : seulement la partie du module touché (en entier avant d'ajouter un module).

Nouvelle décision produit = une entrée dans le fichier du sujet, **pas ici**. Après chaque livraison, mettre `ETAT.md` à jour.

## Règles produit à ne jamais casser

- La validation d'une licence n'est jamais bloquée par le paiement.
- Pas d'e-mails automatiques (`mailto:` / `sms:` pré-remplis) ; pas de newsletter.
- Tout contrôle d'une donnée envoyée par le public existe côté serveur (règles ou fonction), pas seulement sur la page.
- Santé, numéros de licence et profils FIBA : staff seul, jamais sur une page publique ni dans un événement.
- Images de signature : jamais en `localStorage`.
- 3x3 Series : nom propre, réservé à l'ASMB.
- Packs : `clubs/{id}.plan` écrit par le super admin seul ; Premium contrôlé par `hasPremium()`.
- Lecture par IA : zéro coût en euros (modèles gratuits).

## Sauvegarde

Toute la base est exportée chaque nuit (fonction `sauvegardeNuit`, bucket `asmb-app-sauvegardes`, 30 jours). Restauration et suivi : `SAUVEGARDE.md`.

## Pièges connus

- Pas de `import`/`export` : tout partage la portée globale, l'ordre des `<script>` compte,
  `21-main.js` reste le dernier.
- Un nouveau fichier JS doit être ajouté dans `index.html`, dans `PRECACHE` (`sw.js`) **et** décrit dans `js/README.md`.
  Le test `tests/metier/demarrage.test.js` échoue si un script d'index.html manque au précache ou ne se lit pas
  (un script oublié était remplacé par la page d'accueil quand le réseau flanchait juste après une mise à jour).
- jsPDF est déjà chargé globalement (`window.jspdf.jsPDF`) ; l'export Excel charge SheetJS à la
  demande (`js/23-export.js`).
- App Check (Fraud Defense) : clé de site en place dans `js/firebase-init.js` et
  `buvette/index.html` (et `tournoi/index.html`). Firestore doit rester en mode **Monitor** quelques jours avant de passer
  en **Enforced** dans la console Firebase (voir `APP_CHECK_SETUP.md`), jamais directement.
