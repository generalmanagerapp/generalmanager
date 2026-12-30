// Doublons d'équipes d'un tournoi. Une équipe est déjà là si : même nom (sans accents, majuscules, espaces ni
// ponctuation) dans la même catégorie ; même téléphone du responsable (tout le stop pour 3x3 Series, la même
// catégorie sinon) ; ou au moins 3 mêmes prénoms dans la même catégorie.
// trnCleEquipe est la même que dans js/14e-tournoi.js (tests/metier/trn-doublon.test.js).
function trnCleEquipe(nom, cat) {
  const net = (v) => String(v == null ? "" : v).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  const n = net(nom).replace(/[^\p{L}\p{N}]/gu, "") || net(nom).trim();
  return n + "|" + net(cat).replace(/\s+/g, " ").trim();
}
const telNet = (v) => String(v || "").replace(/\D/g, "").replace(/^(0033|33)(?=\d{9}$)/, "0");
// Équipe avec noms de famille (3x3 Series) : on compare les noms complets ; face à une liste de prénoms seuls, il en faut 6.
const nommes = (l) => Array.isArray(l) && l.length > 0 && l.every((j) => j && j.nf);
const complets = (l) => l.map((j) => trnCleEquipe(j.p, j.nf));
const prenoms = (l) => [...new Set((Array.isArray(l) ? l : []).map((j) => trnCleEquipe(j && j.p, "")).filter((x) => x !== "|"))];
// f : demande reçue ; attente : demandes pas encore traitées [{id, nom, cat, tel, code, joueurs}] ; equipes : équipes
// acceptées ; serie : stop d'un 3x3 Series. → { deja } (renvoi par le même responsable), { motif: "nom"|"tel"|"joueurs" }, ou {}.
function trnDoublon(f, attente, equipes, serie) {
  const cle = trnCleEquipe(f.nom, f.cat), tel = telNet(f.tel), cat = trnCleEquipe("", f.cat);
  const moi = (attente || []).find((x) => x && trnCleEquipe(x.nom, x.cat) === cle && telNet(x.tel) === tel);
  if (moi) return { deja: { id: moi.id, code: moi.code || "" } };
  const l = [...(attente || []), ...(equipes || [])].filter(Boolean), memeCat = (q) => trnCleEquipe("", q.cat) === cat;
  if (l.some((q) => trnCleEquipe(q.nom, q.cat) === cle)) return { motif: "nom" };
  if (tel && l.some((q) => telNet(q.tel) === tel && (serie || memeCat(q)))) return { motif: "tel" };
  const mes = prenoms(f.joueurs);
  const pareil = (q) => {
    if (!nommes(f.joueurs)) return prenoms(q.joueurs).filter((p) => mes.includes(p)).length >= 3;
    if (nommes(q.joueurs)) { const c = complets(f.joueurs); return complets(q.joueurs).filter((x) => c.includes(x)).length >= 3; }
    return prenoms(q.joueurs).filter((p) => mes.includes(p)).length >= 6;
  };
  if (l.some((q) => memeCat(q) && pareil(q))) return { motif: "joueurs" };
  return {};
}
// Place d'une nouvelle demande dans sa catégorie. max = nombre d'équipes (0 = pas de limite), acceptees et attente =
// équipes acceptées et demandes pas encore traitées, liste = liste d'attente activée (stop d'un 3x3 Series).
// → {} (il reste une place), { complet: true } ou { attente: n } (n-ième sur la liste d'attente).
// Tant que quelqu'un attend, personne ne passe devant, même si une place vient de se libérer.
function trnPlace(cat, acceptees, attente, max, liste) {
  if (!(max > 0)) return {};
  const demandes = (attente || []).filter((x) => x && x.cat === cat), enListe = demandes.filter((x) => x.attente === true).length;
  const pris = (acceptees || []).filter((q) => q && q.cat === cat).length + demandes.length - enListe;
  if (liste) return pris >= max || enListe ? { attente: enListe + 1 } : {};
  return pris + enListe >= max ? { complet: true } : {};
}
module.exports = { trnCleEquipe, trnDoublon, trnPlace, telNet };
