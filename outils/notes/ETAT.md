# État du projet (à tenir à jour après chaque livraison)

Version en ligne : **2.4.0** (22/12/2026). Vérifier avec `git log --oneline -5`.

## En attente

1. Signature : initiales tapées au moment de signer. Proposé : imprimées sous la signature et en paraphe sur chaque page. Peut-être déjà lancé dans une autre conversation : vérifier `git log`.
2. PV d'AG (onglet dans l'écran AG, rempli par le secrétaire ou le dirigeant) : présenté, attend « go ».
3. Logos 3x3 Series : principal sur la page publique et le grand écran, secondaire sur les PDF ? Attend sa réponse.
4. Attend Ahmed : détails concours à 3 points et 1 contre 1 (ne pas coder avant), bilan 2023 à importer, sens de « CRM », photo de ticket, retour sur le Jour J au verrouillage du téléphone, test d'un vrai lien Play FIBA.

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
| AG, signature, documents | `14z-ag.js`, `08e-signature.js`, `15e`, `15j` |
| Compta, sponsors, factures | `15*.js`, `17-sponsors.js`, `17b-factures.js` |
| Communauté, messagerie | `16-communaute.js`, `16b-messagerie.js` |
| Comptes, sécurité, plateforme | `18*.js`, `19-profils.js`, `20*.js`, `firestore.rules` |
| Serveur | `functions/index.js` |
