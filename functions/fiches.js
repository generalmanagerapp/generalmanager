// Envoi des fiches d'évaluation : fonctions pures (test : tests/metier/fiches.test.js).
"use strict";

// Le dirigeant du club, ou un responsable du stage.
function peutEnvoyer(u, clubId, uid, ev) {
  if (!u || u.clubId !== clubId || !ev || ev.type !== "stage") return false;
  if ((u.roles || []).includes("dirigeant")) return true;
  const r = String(ev.responsableUid || ""), l = ev.responsables;
  if (!r) return false;
  return (Array.isArray(l) && l[0] === r ? l : [r]).includes(uid);
}
// Compte parent par numéro (jamais un compte qui n'a que le rôle joueur).
function parentsParTel(comptes) {
  const o = {};
  for (const c of comptes) {
    const tel = String(c.phone || "");
    if (tel && !o[tel] && (c.roles || []).includes("parent")) o[tel] = { uid: String(c.uid).split("__")[0], label: (String(c.prenom || "") + " " + String(c.nom || "")).trim() || "Parent" };
  }
  return o;
}
// Même clé que l'écran d'évaluation (js/14n) : le joueur du club, sinon le billet.
const cle = (code, x) => (x && x.playerId ? String(x.playerId) : "i_" + code);
const message = (enfant, titre, url) => "La fiche d'évaluation de " + enfant + " (" + titre + ") est disponible :\n" + url;

module.exports = { peutEnvoyer, parentsParTel, cle, message };
