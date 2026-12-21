/* Alertes « match avancé / retardé » d'un tournoi (fonction trnMatchDecale, functions/index.js).
   Pure (sans Firebase) pour être testée : tests/metier/tournoi-decalage.test.js.
   Compare deux versions de trn_pages (avant / après une écriture du staff) et renvoie, pour chaque match pas
   encore joué dont l'heure de début a bougé d'au moins `seuil` minutes, les équipes concernées. */
function minutes(h) {
  const m = String(h || "").match(/^(\d{1,2}):(\d{2})$/);
  return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null;
}
function trnDecalages(avant, apres, seuil) {
  const s = seuil || 5, out = [];
  if (!avant || !apres) return out;
  const anciens = {};
  (avant.matchs || []).forEach((m) => { if (m && m.id) anciens[m.id] = m; });
  const resolus = apres.resolus || {}, resultats = apres.resultats || {};
  (apres.matchs || []).forEach((m) => {
    if (!m || !m.id || !anciens[m.id]) return;
    const x = resultats[m.id];
    if (x && x.statut === "termine") return;
    const d0 = minutes(anciens[m.id].debut), d1 = minutes(m.debut);
    if (d0 == null || d1 == null || Math.abs(d1 - d0) < s) return;
    const r = resolus[m.id] || {};
    const equipes = [m.a || r.a, m.b || r.b].filter(Boolean);
    if (!equipes.length) return;
    out.push({ matchId: m.id, de: anciens[m.id].debut, vers: m.debut, delta: d1 - d0, equipes, terrain: m.terrain, label: m.label || "" });
  });
  return out;
}
// Le match à annoncer à une équipe : le prochain de ceux qui ont bougé (heure la plus proche).
function trnDecalagePourEquipe(decalages, equipeId) {
  const l = (decalages || []).filter((d) => d.equipes.indexOf(equipeId) >= 0);
  if (!l.length) return null;
  l.sort((a, b) => (minutes(a.vers) - minutes(b.vers)) || String(a.matchId).localeCompare(String(b.matchId)));
  return l[0];
}
module.exports = { trnDecalages, trnDecalagePourEquipe, minutes };
