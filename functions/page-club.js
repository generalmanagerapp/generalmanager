// Page publique du club : ce que le serveur recalcule seul (dates cochées, équipes et horaires) quand un
// coach ou la secrétaire change le planning, sans que le dirigeant ouvre l'appli.
// Mêmes règles que js/17j-page-club.js (pclubDates, pclubEquipes) : tests/metier/page-club.test.js les compare.
const LIBELLES = { match: "Match", entrainement: "Entraînement", tournoi: "Tournoi", plateau: "Plateau baby", stage: "Stage/Camp", formation: "Formation", soiree: "Soirée", ag: "Assemblée générale", autre: "Événement" };
const libelle = (t) => LIBELLES[t] || (t ? t.charAt(0).toUpperCase() + t.slice(1) : "Événement");
const titre = (e) => e.type === "match"
  ? [e.equipe, e.score && e.score.adversaire].filter(Boolean).join(" · ") || String(e.titre || libelle(e.type))
  : String(e.titre || libelle(e.type));
const plusJours = (jour, n) => new Date(Date.parse(jour + "T12:00:00Z") + n * 86400000).toISOString().slice(0, 10);

const AUTO = new Set(["match", "tournoi", "plateau", "stage"]);
function dates(events, choix, auj, clubId, auto, exclus) {
  const oui = new Set((choix || []).map(String)), non = new Set((exclus || []).map(String));
  return events.filter((e) => e.type !== "entrainement" && !e.cancelled && e.statut !== "attente" && (e.dateFin || e.date) >= auj)
    .sort((a, b) => ((a.date + (a.heure || "")) > (b.date + (b.heure || "")) ? 1 : -1)).slice(0, 60)
    .filter((e) => oui.has(String(e.id)) || (auto === true && AUTO.has(e.type) && !non.has(String(e.id)))).slice(0, 20).map((e) => {
      const d = { id: String(e.id), date: e.date, heure: String(e.heure || "").slice(0, 30), titre: titre(e).slice(0, 100), lieu: String(e.lieu || "").slice(0, 100) };
      if (e.inscr && e.inscr.actif) d.evt = true;
      else if (e.trn && e.trn.publieLe) d.trn = (clubId + "__" + e.id).slice(0, 120);
      return d;
    });
}

// `avant` : les équipes déjà sur la page, pour garder le même ordre.
function equipes(events, teams, cachees, auj, avant) {
  const non = new Set((cachees || []).map(String)), fin = plusJours(auj, 42);
  const rang = new Map((avant || []).map((t, i) => [t.nom, i]));
  const ent = events.filter((e) => e.type === "entrainement" && !e.cancelled && e.date >= auj && e.date <= fin);
  return teams.filter((t) => !non.has(String(t.id))).slice(0, 30).map((t) => {
    const nom = String(t.name || "").trim(), N = nom.toUpperCase(), vus = {};
    ent.forEach((e) => {
      if (!String(e.equipe || "").split(",").some((x) => x.trim().toUpperCase() === N)) return;
      const d = new Date(e.date + "T12:00:00Z"); if (isNaN(d)) return;
      const j = (d.getUTCDay() + 6) % 7, h = String(e.heure || "").slice(0, 30); vus[j + "|" + h] = { j, h };
    });
    return { nom: nom.slice(0, 60), horaires: Object.values(vus).sort((a, b) => a.j - b.j || (a.h > b.h ? 1 : -1)).slice(0, 5) };
  }).filter((t) => t.nom).sort((a, b) => (rang.has(a.nom) ? rang.get(a.nom) : 999) - (rang.has(b.nom) ? rang.get(b.nom) : 999));
}

// Ce qui a changé sur la page (null : rien à écrire).
const stable = (v) => JSON.stringify(v, (k, x) => (x && typeof x === "object" && !Array.isArray(x)
  ? Object.keys(x).sort().reduce((o, c) => { o[c] = x[c]; return o; }, {}) : x));
function miseAJour(page, events, teams, auj, clubId) {
  if (page.maj === "manuel") return null; // le dirigeant valide lui-même
  const neuf = {}, d = dates(events, page.choix, auj, clubId, true, page.exclus), q = equipes(events, teams, page.equipesCachees, auj, page.equipes);
  if (stable(d) !== stable(page.dates || [])) neuf.dates = d;
  if (stable(q) !== stable(page.equipes || [])) neuf.equipes = q;
  return Object.keys(neuf).length ? neuf : null;
}
// Faut-il rappeler au dirigeant que sa page n'a pas changé depuis un mois ? Jamais en juillet et août ;
// le mois repart au 1er septembre et après chaque rappel.
const MOIS = 30 * 86400000;
function aRelancer(page, maintenant) {
  if (!page || page.actif !== true || page.relance === false) return false;
  const d = new Date(maintenant), m = d.getUTCMonth();
  if (m === 6 || m === 7) return false;
  const rentree = Date.UTC(m >= 8 ? d.getUTCFullYear() : d.getUTCFullYear() - 1, 8, 1);
  return maintenant - Math.max(Number(page.majLe) || 0, Number(page.relanceLe) || 0, rentree) >= MOIS;
}

module.exports = { dates, equipes, miseAJour, aRelancer };
