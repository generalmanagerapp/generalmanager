// Séance d'essai demandée depuis la page publique : qui prévenir et avec quel texte (calcul pur, testé dans tests/metier/essai-notif.test.js).
// Le prénom et l'heure viennent d'un formulaire public : on n'en garde que des lettres, des chiffres et des repères d'heure.
const LOC = { fr: "fr-FR", en: "en-GB", ar: "ar", es: "es-ES", it: "it-IT", de: "de-DE" };
const prenomPropre = (t) => String(t || "").replace(/[^\p{L}\p{M}' -]/gu, "").trim().slice(0, 30);
const heurePropre = (t) => (/^\d{1,2}\s?[:hH]\s?\d{0,2}(\s?[-–à]\s?\d{1,2}\s?[:hH]\s?\d{0,2})?$/.test(String(t || "").trim()) ? String(t).trim() : "");
// Coachs rattachés à l'équipe ; sans coach rattaché, le dirigeant. comptes : [{uid, roles, linkedTeamIds}].
function essaiDestinataires(comptes, equipeId) {
  const a = (c, r) => (c.roles || []).includes(r), uids = (l) => [...new Set(l.map((c) => c.uid))];
  const coachs = comptes.filter((c) => a(c, "coach") && (c.linkedTeamIds || []).map(String).includes(String(equipeId)));
  return uids(coachs.length ? coachs : comptes.filter((c) => a(c, "dirigeant")));
}
function quand(s, l) {
  if (!s || !/^20\d{2}-\d{2}-\d{2}$/.test(s.date || "")) return "";
  const d = new Date(s.date + "T12:00:00Z"); if (isNaN(d)) return "";
  const h = heurePropre(s.heure);
  return d.toLocaleDateString(LOC[l] || LOC.fr, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }) + (h ? " · " + h : "");
}
const TPL = {
  fr: { t: "Demande de séance d'essai", c: "Séance d'essai confirmée", d: (p, e, q) => `${p} souhaite venir faire un essai avec ${e}${q ? " : " + q : ""}. À confirmer par le club.`, k: (p, e, q) => `${p} vient faire un essai avec ${e}${q ? " : " + q : ""}.` },
  en: { t: "Trial session request", c: "Trial session confirmed", d: (p, e, q) => `${p} would like to try out with ${e}${q ? ": " + q : ""}. To be confirmed by the club.`, k: (p, e, q) => `${p} is coming to try out with ${e}${q ? ": " + q : ""}.` },
  ar: { t: "طلب حصة تجريبية", c: "تم تأكيد الحصة التجريبية", d: (p, e, q) => `${p}: طلب حصة تجريبية مع ${e}${q ? "، " + q : ""}. في انتظار تأكيد النادي.`, k: (p, e, q) => `${p}: حصة تجريبية مع ${e}${q ? "، " + q : ""}.` },
  es: { t: "Solicitud de sesión de prueba", c: "Sesión de prueba confirmada", d: (p, e, q) => `${p} quiere hacer una prueba con ${e}${q ? ": " + q : ""}. Pendiente de confirmar por el club.`, k: (p, e, q) => `${p} viene a hacer una prueba con ${e}${q ? ": " + q : ""}.` },
  it: { t: "Richiesta di allenamento di prova", c: "Allenamento di prova confermato", d: (p, e, q) => `${p} vorrebbe fare una prova con ${e}${q ? ": " + q : ""}. Da confermare dal club.`, k: (p, e, q) => `${p} viene a fare una prova con ${e}${q ? ": " + q : ""}.` },
  de: { t: "Anfrage für ein Probetraining", c: "Probetraining bestätigt", d: (p, e, q) => `${p} möchte ein Probetraining bei ${e} machen${q ? ": " + q : ""}. Vom Verein zu bestätigen.`, k: (p, e, q) => `${p} kommt zum Probetraining bei ${e}${q ? ": " + q : ""}.` }
};
function essaiTexte(l, essai, equipe, confirme) {
  const x = TPL[l] || TPL.fr, p = prenomPropre(essai.prenom) || "?", q = quand(essai.seance, TPL[l] ? l : "fr");
  return { titre: confirme ? x.c : x.t, corps: (confirme ? x.k : x.d)(p, String(equipe || "").slice(0, 40), q) };
}
// Fiche d'inscription ou réinscription reçue : dirigeants et secrétaire. comptes : [{uid, roles, titre}].
function inscriptionDestinataires(comptes) {
  const a = (c, r) => (c.roles || []).includes(r);
  return [...new Set(comptes.filter((c) => a(c, "dirigeant") || (c.titre === "secretaire" && (a(c, "bureau") || a(c, "coach")))).map((c) => c.uid))];
}
const TPL_INS = {
  fr: { t: "Nouvelle inscription reçue", r: "Réinscription reçue", d: (p) => `${p} : fiche à vérifier.` },
  en: { t: "New registration received", r: "Renewal received", d: (p) => `${p}: form to check.` },
  ar: { t: "تم استلام تسجيل جديد", r: "تم استلام تجديد تسجيل", d: (p) => `${p}: استمارة يجب التحقق منها.` },
  es: { t: "Nueva inscripción recibida", r: "Reinscripción recibida", d: (p) => `${p}: ficha por revisar.` },
  it: { t: "Nuova iscrizione ricevuta", r: "Rinnovo ricevuto", d: (p) => `${p}: scheda da verificare.` },
  de: { t: "Neue Anmeldung eingegangen", r: "Wiederanmeldung eingegangen", d: (p) => `${p}: Formular prüfen.` }
};
function inscriptionTexte(l, fiche, re) {
  const x = TPL_INS[l] || TPL_INS.fr;
  return { titre: re ? x.r : x.t, corps: x.d([prenomPropre(fiche && fiche.prenom), prenomPropre(fiche && fiche.nom)].filter(Boolean).join(" ") || "?") };
}
module.exports = { essaiDestinataires, essaiTexte, inscriptionDestinataires, inscriptionTexte };
