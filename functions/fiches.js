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

// Attestations : le dirigeant ou la secrétaire du club.
function peutAttester(u, clubId) {
  if (!u || u.clubId !== clubId) return false;
  const r = u.roles || [];
  return r.includes("dirigeant") || (u.titre === "secretaire" && (r.includes("bureau") || r.includes("coach")));
}
// Ce que la secrétaire reçoit d'une inscription : nom, naissance, jours pointés, montant réglé. Rien d'autre.
function enfantAttestation(code, x, ev) {
  const jour = String(ev.date || ""), fin = String(ev.dateFin || ev.date || "");
  let jours = Object.keys(x.presentJ || {}).filter((j) => x.presentJ[j] && /^\d{4}-\d{2}-\d{2}$/.test(j)).sort();
  if (!jours.length && x.present && jour === fin) jours = [jour];
  return { code, prenom: String(x.prenom || ""), nom: String(x.nom || ""), naissance: String(x.naissance || ""), jours, montant: x.paye ? Number(x.montant) || 0 : 0 };
}

// Jours d'un événement, et présence d'un inscrit un jour donné (comme evtPresent, js/14b).
const dansEvenement = (ev, jour) => String(ev.date || "") <= jour && jour <= String(ev.dateFin || ev.date || "");
function absentLe(x, ev, jour) {
  if (x.statut === "annule" || !dansEvenement(ev, jour)) return false;
  const parJour = !!(ev.inscr && ev.inscr.parJour);
  if (parJour && !(x.jours || []).includes(jour)) return false;
  if ((x.presentJ || {})[jour]) return false;
  return !(String(ev.dateFin || ev.date) === ev.date && x.present);
}
const messageAbsent = (enfant, titre) => "Nous n'avons pas vu " + enfant + " aujourd'hui (" + titre + "). Tout va bien ? Merci de nous répondre ici.";
// Prévenir les absents : le dirigeant ou un responsable, stage ou camp.
const peutPrevenir = (u, clubId, uid, ev) => !!ev && (ev.type === "stage" || ev.type === "camp") && peutEnvoyer(u, clubId, uid, Object.assign({}, ev, { type: "stage" }));

module.exports = { dansEvenement, absentLe, messageAbsent, peutPrevenir, peutEnvoyer, parentsParTel, cle, message, peutAttester, enfantAttestation };
