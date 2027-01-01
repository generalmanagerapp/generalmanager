// Paiement HelloAsso d'une inscription à un événement : fonctions pures (test : tests/metier/evt-paiement.test.js).
"use strict";

// Demande venue de la page publique : { action, pid: "clubId__eventId", code } ; le code du billet fait office de secret.
function demande(x) {
  const o = x && typeof x === "object" ? x : {};
  const action = String(o.action || ""), code = String(o.code || "");
  const m = String(o.pid || "").match(/^([A-Za-z0-9-]{1,80}(?:_[A-Za-z0-9-]+)*?)__([A-Za-z0-9_-]{1,80})$/);
  if (!m || (action !== "payer" && action !== "verifier") || !/^[A-Za-z0-9]{6,40}$/.test(code)) return null;
  return { action, clubId: m[1], eventId: m[2], code };
}

// Montant à encaisser en centimes (0 = rien à payer en ligne).
function centimes(b) {
  if (!b || b.statut === "annule" || b.paye === true || b.mode !== "helloasso") return 0;
  const n = Math.round(Number(b.montant) * 100);
  return n >= 100 && n <= 1000000 ? n : 0;
}

// Même écriture que evtMarquerPaye (js/14b) : la référence « Billet <code> » évite le doublon.
function ecriture(code, b, euros, ev, eventId, maintenant) {
  const qui = (String(b.prenom || "") + " " + String(b.nom || "")).trim();
  const jours = Array.isArray(b.jours) && b.jours.length ? " (" + b.jours.length + " jour" + (b.jours.length > 1 ? "s" : "") + ")" : "";
  return {
    id: "ha_" + code, date: new Date(maintenant).toISOString().slice(0, 10), montant: euros, type: "recette", categorie: "Événement",
    motif: (String((ev && ev.titre) || "Événement")) + " · " + qui + jours, tiers: qui, moyen: "CB", reference: "Billet " + code, eventId: String(eventId),
  };
}

module.exports = { demande, centimes, ecriture };
