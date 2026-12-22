// Doublons d'équipes d'un tournoi : même nom (sans accents, majuscules, espaces ni ponctuation) dans la même
// catégorie. Même clé que trnCleEquipe (js/14e-tournoi.js), vérifiée par tests/metier/trn-doublon.test.js.
function trnCleEquipe(nom, cat) {
  const net = (v) => String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const n = net(nom).replace(/[^\p{L}\p{N}]/gu, "") || net(nom).trim();
  return n + "|" + net(cat).replace(/\s+/g, " ").trim();
}
// f : demande reçue ; attente : demandes pas encore traitées [{id, nom, cat, tel, code}] ; equipes : équipes acceptées.
// → { deja } renvoi par le même responsable (même téléphone), { doublon: true }, ou {}.
function trnDoublon(f, attente, equipes) {
  const cle = trnCleEquipe(f.nom, f.cat), tel = (v) => String(v || "").replace(/\D/g, "");
  const memes = (attente || []).filter((x) => x && trnCleEquipe(x.nom, x.cat) === cle);
  const moi = memes.find((x) => tel(x.tel) === tel(f.tel));
  if (moi) return { deja: { id: moi.id, code: moi.code || "" } };
  if (memes.length || (equipes || []).some((q) => q && trnCleEquipe(q.nom, q.cat) === cle)) return { doublon: true };
  return {};
}
module.exports = { trnCleEquipe, trnDoublon };
