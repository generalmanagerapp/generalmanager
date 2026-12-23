// Canaux de la Communauté : qui voit quoi (calcul pur, testé dans tests/metier/canaux.test.js). Même règle que firestore.rules.
const tel = (t) => String(t || "").replace(/[^0-9+]/g, "");
const canalTels = (members) => [...new Set((Array.isArray(members) ? members : []).map((m) => tel(typeof m === "string" ? m : m && m.phone)).filter(Boolean))];
// Canal lisible par toutes les familles (Général, Événements, « tout le club », canal d'équipe) : ni réservé, ni du staff.
function canalOuvert(id, ch, nomEquipe) {
  if (!ch || ch.evt || (Array.isArray(ch.members) && ch.members.length)) return false;
  return ["general", "evenements"].includes(id) || ch.clubWide === true || !!ch.teamId || !!nomEquipe;
}
// Cette personne reçoit-elle la notification d'un message de ce canal (non réservé) ?
function canalNotifie(u, id, ouvert, membresEquipe) {
  if (!u) return false;
  const r = u.roles || [], a = (x) => r.includes(x);
  if (a("dirigeant") || a("coach") || a("bureau")) return true;
  if (a("benevole") && (u.canaux || []).includes(id)) return true;
  if (!ouvert || !(a("parent") || a("joueur"))) return false;
  const enfants = (u.linkedPlayerIds || []).map(String);
  return !membresEquipe.length || !enfants.length || enfants.some((p) => membresEquipe.includes(p));
}
module.exports = { canalOuvert, canalNotifie, canalTels };
