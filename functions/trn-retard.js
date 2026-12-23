/* Retard automatique d'un tournoi (functions/index.js : après chaque clôture à la table de marque et toutes les 5 minutes).
   Pure (sans Firebase), testée dans tests/metier/tournoi-retard.test.js.
   - Seuls les matchs PAS COMMENCÉS et les concours à venir bougent, toujours vers plus tard, par pas de 5 minutes.
   - Terrains synchronisés (réglage par défaut) : les matchs prévus à la même heure gardent une heure commune, et une
     rotation ne part jamais avant la fin de la précédente. Sinon chaque terrain avance seul.
   - Un trou dans le planning (pause de midi, terrain libre) absorbe le retard au lieu de le repousser.
   - Repos des équipes, matchs dont dépend une phase finale et concours respectés.
   - debut0 = heure d'origine du match : elle dit de quelle rotation il vient, même après un décalage.
   L'heure est calculée depuis maintenant (jamais « +5 » ajouté à l'aveugle) : relancer le calcul ne décale pas deux fois. */
const { minutes } = require("./trn-decalage");
const hh = (n) => ("0" + Math.floor(n / 60)).slice(-2) + ":" + ("0" + (n % 60)).slice(-2);
const TOLERANCE = 3, PAS = 5, INACTIF = 60;

// Minutes restantes d'un match en cours d'après son chrono (même format que trn_matchs.chrono), ou null.
function resteChrono(c, x, nowMs) {
  if (!c || !(Number(c.total) > 0)) return null;
  // Une heure de départ dans le futur ou un reste plus long que la période ne peuvent pas repousser la journée.
  const r = Math.min(Number(c.total), Math.max(0, Number(c.reste) - (c.depuis ? Math.max(0, nowMs - Number(c.depuis)) / 1000 : 0)));
  const dp = Math.max(1, Number(x.duree) || 10) * 60, pp = Math.max(0, Number(x.pausePer) || 0) * 60;
  const apres = Math.max(0, (Number(c.nb) || 1) - (Number(c.per) || 1));
  return Math.ceil((r + apres * dp + (c.pause ? Math.max(0, apres - 1) : apres) * pp) / 60);
}
// t = événement.trn ; codes = documents trn_matchs ; nowMin = minutes depuis minuit (Paris) ; nowMs = horloge.
// Renvoie null (rien à faire) ou {matchs, concours, max, nb}.
function trnRetardCalc(t, codes, nowMin, nowMs) {
  if (!t || t.retardAuto === false || !Array.isArray(t.matchs) || !t.matchs.length || t.matchs.length > 600) return null;
  const etat = {}; (codes || []).forEach((x) => { if (x && x.matchId) etat[x.matchId] = x; });
  const st = (m) => (etat[m.id] && etat[m.id].statut) || "prevu";
  // Le tournoi doit être vraiment en cours : un match lancé ou clos, et de l'activité dans la dernière heure.
  let actif = 0;
  t.matchs.forEach((m) => { const x = etat[m.id]; if (x && x.statut !== "prevu") actif = Math.max(actif, Number(x.majLe) || 0, Number(x.clotureLe) || 0); });
  if (!actif || nowMs - actif > INACTIF * 60000) return null;
  const bat = t.battement != null ? Math.max(0, parseInt(t.battement, 10) || 0) : 5, sync = t.synchro !== false;
  const rm = t.reposMin != null && t.reposMin !== "" ? Math.max(0, parseInt(t.reposMin, 10) || 0) : null;
  const items = [], parId = {}, minDe = (ms) => nowMin - Math.round((nowMs - ms) / 60000);
  t.matchs.forEach((m) => {
    const d = minutes(m.debut), f = minutes(m.fin); if (d == null || f == null) return;
    const s = st(m), x = etat[m.id] || {}, o = { type: "m", ref: m, d, r: minutes(m.debut0) != null ? minutes(m.debut0) : d, f, len: Math.max(1, f - d), s, ter: [Number(m.terrain)], eq: [m.a, m.b].filter(Boolean), nd: d, nf: f };
    if (s === "termine") o.nf = x.clotureLe ? minDe(Number(x.clotureLe)) : f;
    // En cours : fin d'après le chrono (s'il a servi), sinon l'heure prévue, jamais dans le passé.
    else if (s === "encours") { const r = x.chrono && x.chrono.total ? resteChrono(x.chrono, x, nowMs) : null; o.nf = r != null ? nowMin + r : Math.max(nowMin, f); }
    if (s !== "prevu") o.nd = Math.min(d, o.nf);
    items.push(o); parId[m.id] = o;
  });
  (Array.isArray(t.concours) ? t.concours : []).forEach((k) => {
    const d = minutes(k && k.debut), len = Math.max(1, parseInt(k && k.duree, 10) || 20); if (d == null) return;
    items.push({ type: "c", ref: k, d, r: d, f: d + len, len, s: d <= nowMin ? "encours" : "prevu", ter: (k.terrains || []).map(Number), eq: [], nd: d, nf: d + len });
  });
  // Équipes déjà connues d'une phase finale + matchs dont elle dépend.
  const deps = (o) => {
    if (o.type !== "m") return [];
    const l = [];
    if (o.ref.apres) items.forEach((p) => { if (p.type === "m" && o.ref.apres.includes(p.ref.cat)) l.push(p); });
    if (o.ref.phase !== "finale") return l;
    [o.ref.aRef, o.ref.bRef].forEach((r) => {
      if (!r) return;
      if (r.r === "rang") items.forEach((p) => { if (p.type === "m" && p.ref.cat === o.ref.cat && p.ref.phase === "poule" && p.ref.poule === r.poule) l.push(p); });
      else if (parId[r.match]) l.push(parId[r.match]);
    });
    return l;
  };
  const memeTer = (a, b) => !a.ter.length || !b.ter.length || a.ter.some((x) => b.ter.includes(x));
  const repos = (o) => (rm != null ? rm : (sync || t.repos === false) ? 0 : o.len);
  const aVenir = items.filter((o) => o.s === "prevu").sort((a, b) => a.d - b.d || (a.ter[0] || 0) - (b.ter[0] || 0));
  if (!aVenir.some((o) => o.type === "m")) return null;
  const groupes = [];
  aVenir.forEach((o) => { const g = groupes[groupes.length - 1]; if (sync && g && g[0].d === o.d && g[0].r === o.r) g.push(o); else groupes.push([o]); });
  const faits = items.filter((o) => o.s !== "prevu");
  let max = 0, nb = 0;
  groupes.forEach((g) => {
    let retard = 0;
    g.forEach((o) => {
      let v = o.d;
      if (o.type === "m" && nowMin - o.d >= TOLERANCE) v = nowMin;
      const dp = new Set(deps(o));
      faits.forEach((p) => {
        if (p.d > o.d && p.s === "termine") return;
        const avant = p.d < o.d || p.s === "encours", ter = avant && (memeTer(p, o) || (sync && p.type === "m" && o.type === "m" && p.r < o.r));
        const eq = o.eq.some((q) => p.eq.includes(q)) || dp.has(p);
        if (!ter && !eq) return;
        const ecart = Math.max(0, o.d - p.f), besoin = eq ? bat + repos(o) : bat;
        v = Math.max(v, p.nf + Math.min(ecart, besoin));
      });
      if (v - o.d >= TOLERANCE) retard = Math.max(retard, Math.ceil((v - o.d) / PAS) * PAS);
    });
    g.forEach((o) => {
      if (retard) { o.nd = o.d + retard; o.nf = o.f + retard; max = Math.max(max, retard); nb++; }
      faits.push(o);
    });
  });
  if (!nb || Math.max.apply(null, aVenir.map((o) => o.nf)) >= 24 * 60) return null;
  const bouge = new Map(); aVenir.forEach((o) => { if (o.nd !== o.d) bouge.set(o.ref, o); });
  return {
    matchs: t.matchs.map((m) => { const o = bouge.get(m); return o ? Object.assign({}, m, { debut: hh(o.nd), fin: hh(o.nf), debut0: m.debut0 || m.debut }) : m; }),
    concours: (t.concours || []).map((k) => { const o = bouge.get(k); return o ? Object.assign({}, k, { debut: hh(o.nd) }) : k; }),
    max, nb
  };
}
module.exports = { trnRetardCalc, resteChrono };
