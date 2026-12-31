// Bilan de stage : calculs de la page publique /bilan (fonction bilanStage, index.js).
// Mêmes règles que js/14na-bilan-stage.js (tests/metier/bilan-stage.test.js compare les deux).

function joursDuStage(date, dateFin) {
  const a = Date.parse(String(date || "") + "T12:00:00Z"), b = Date.parse(String(dateFin || date || "") + "T12:00:00Z");
  if (isNaN(a)) return [];
  const out = [];
  for (let t = a; t <= (isNaN(b) || b < a ? a : b) && out.length < 31; t += 86400000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
const saisonDe = (jour) => {
  const y = Number(String(jour).slice(0, 4)), m = Number(String(jour).slice(5, 7));
  return m >= 7 ? y + "-" + (y + 1) : (y - 1) + "-" + y;
};
const cleEval = (eid, jour, plusieurs) => (plusieurs ? eid + "__" + jour : eid);
const arrondi = (n) => Math.round(n * 10) / 10;
// Notes d'un jour : null si l'enfant n'a aucune note ce jour-là (absent).
function notesDuJour(scores, cles, criteres) {
  for (const k of cles) {
    const s = scores && scores[k];
    if (s && criteres.some((c) => Number(s[c]) > 0)) {
      const notes = criteres.map((c) => Number(s[c]) || 0);
      return { notes, total: arrondi(notes.reduce((x, y) => x + y, 0)) };
    }
  }
  return null;
}
// evals : { cle: scores } (collection evaluations). Seuls les jours publiés sortent.
function ficheDe({ eventId, date, dateFin, evals, cles, aujourdhui }) {
  const jours = joursDuStage(date, dateFin), plusieurs = jours.length > 1;
  const pub = evals[eventId + "__publie"] || {};
  const criteres = (Array.isArray(pub.criteres) ? pub.criteres : []).map(String).slice(0, 20);
  const publies = jours.filter((j) => (pub.jours || []).includes(j));
  const lignes = publies.map((j) => {
    const n = notesDuJour(evals[cleEval(eventId, j, plusieurs)], cles, criteres);
    return { date: j, notes: n ? n.notes : null, total: n ? n.total : null };
  });
  const notes = lignes.filter((l) => l.notes);
  const fini = publies.length > 0 && (publies.length === jours.length || aujourdhui > (dateFin || date));
  const mots = evals[eventId + "__mots"] || {};
  let mot = null;
  for (const k of cles) if (mots[k] && (mots[k].fort || mots[k].travail)) { mot = { fort: String(mots[k].fort || ""), travail: String(mots[k].travail || "") }; break; }
  return {
    criteres, max: criteres.length * 5, jours: lignes, nbJours: lignes.length, presents: notes.length,
    moyenne: fini && notes.length ? arrondi(notes.reduce((x, l) => x + l.total, 0) / notes.length) : null,
    mot: publies.length ? mot : null,
    etoiles: !!(evals[eventId + "__style"] || {}).etoiles,
  };
}
module.exports = { joursDuStage, saisonDe, cleEval, notesDuJour, ficheDe };
