// Effectif d'une équipe de 3x3 Series : 7 joueurs nommés, définitifs pour la saison (trn_pages.effectif = 7).
// Même contrôle que js/14fa-inscription-equipe.js, qui n'est qu'un confort : c'est ici qu'il compte.
const { trnCleEquipe } = require("./trn-doublon");
const EFFECTIF = 7;
const cleJoueur = (j) => trnCleEquipe(j && j.p, j && j.nf);
// Nom de famille et accord photo ajoutés aux joueurs déjà nettoyés (même ordre).
function effectifAjouter(propres, bruts) {
  return propres.map((o, i) => {
    const b = bruts[i] || {}, nf = String(b.nf == null ? "" : b.nf).replace(/[<>"]/g, "").trim().slice(0, 30);
    return Object.assign({}, o, nf ? { nf } : {}, { im: b.im === true });
  });
}
const effectifPlein = (l) => Array.isArray(l) && l.length === EFFECTIF && l.every((j) => j && j.p && j.nf) && new Set(l.map(cleJoueur)).size === EFFECTIF;
const effectifMeme = (a, b) => { const x = new Set(a.map(cleJoueur)); return a.length === b.length && b.every((j) => x.has(cleJoueur(j))); };
// Une équipe garde le même nom et la même catégorie d'un stop à l'autre : c'est ce qui la relie à son effectif.
const effectifCle = (serieId, nom, cat) => String(serieId) + "|" + trnCleEquipe(nom, cat);
// connus : fiches trn_equipes de cette équipe. Seules comptent celles que le club a acceptées (equipeId) et complètes.
function effectifChange(joueurs, connus) { const ref = (connus || []).find((q) => q && q.equipeId && effectifPlein(q.joueurs)); return !!ref && !effectifMeme(ref.joueurs, joueurs); }
module.exports = { EFFECTIF, effectifAjouter, effectifPlein, effectifMeme, effectifCle, effectifChange };
