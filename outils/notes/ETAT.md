# État du projet (à tenir à jour après chaque livraison)

Version en ligne : **2.7.0** (22/12/2026). Vérifier avec `git log --oneline -5`.

> 22/12 soir : 2.7.0 poussée sur son accord (inscription 3x3 Series, anti-doublon, concours en direct, nouveau logo, règlement). Les fonctions et règles se déploient avec.

## En attente

1. **2.7.0 poussée le 22/12** : attend ses retours (vrai téléphone et vraie télé non testés).
2. **2.8.0 codée, commits locaux, PAS poussée** (il a dit « pousse pas tout de suite » le 23/12) : journée type des stops 3x3 Series + affiches (lieu/horaires saisissables, case Catégories, 3 images à placer). Attend son « pousse ».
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
- Page permanente, image, réinscription, finale à 8, prix 15 € et bouton HelloAsso codés, commités en local avec la 2.8.0, PAS poussés.
- A vérifier en vrai après la mise en ligne : le lien de la page (Firestore), le partage d'image sur téléphone.
