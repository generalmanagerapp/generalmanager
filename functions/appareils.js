/* Appareils d'un compte abonnés aux notifications (calcul pur, testé dans tests/metier/notifs.test.js).
   Fiche push_subscriptions/{uid} (et plateforme_push/{uid}) :
     appareils : { <id appareil> : { token, langue, muets, nom, maj } }   un par téléphone / ordinateur
     token, langue, muets : ancien format (un seul appareil par compte), encore lu. */
const MAX_APPAREILS = 10;
function appareilsDe(d) {
  d = d || {};
  const vus = new Set(), out = [], ap = d.appareils && typeof d.appareils === "object" ? d.appareils : {};
  Object.keys(ap).map((id) => Object.assign({ id }, ap[id])).filter((a) => a.token && typeof a.token === "string")
    .sort((a, b) => (Number(b.maj) || 0) - (Number(a.maj) || 0)).forEach((a) => {
      if (vus.has(a.token)) return;
      vus.add(a.token);
      out.push({ id: a.id, token: a.token, langue: a.langue || d.langue, muets: Array.isArray(a.muets) ? a.muets : (d.muets || []) });
    });
  if (d.token && !vus.has(d.token)) out.push({ id: "", token: d.token, langue: d.langue, muets: Array.isArray(d.muets) ? d.muets : [] });
  return out.slice(0, MAX_APPAREILS);
}
// Appareils qui portent ce jeton mort : les identifiants à vider, et si l'ancien champ `token` l'est aussi.
function portentJeton(d, token) {
  const ap = (d && d.appareils) || {};
  return { ids: Object.keys(ap).filter((id) => ap[id] && ap[id].token === token), ancien: !!d && d.token === token };
}
const signature = (d) => JSON.stringify([!!(d && d.copieDe), appareilsDe(d).map((a) => [a.token, a.langue || "fr", a.muets]).sort()]);
// Une appli pas encore à jour réécrit la fiche entière avec un seul jeton : les autres appareils seraient perdus.
const appareilsPerdus = (avant, apres) => (avant && avant.appareils && apres && !apres.copieDe && apres.appareils === undefined ? avant.appareils : null);
// Erreurs passagères de Google : on réessaie. Les autres (jeton mort, demande refusée) ne changeraient pas.
const passagere = (c) => ["messaging/internal-error", "messaging/server-unavailable", "messaging/unknown-error", "messaging/quota-exceeded",
  "messaging/message-rate-exceeded", "messaging/device-message-rate-exceeded", "app/network-error", "app/network-timeout"].includes(String(c || ""));
module.exports = { appareilsDe, portentJeton, signature, appareilsPerdus, passagere };
