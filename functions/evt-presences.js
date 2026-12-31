// Ce que le club peut voir d'un billet sans être dirigeant : nom, catégorie, jours, présence.
// Jamais d'argent, de contact ni de date de naissance complète (seulement l'année, pour la catégorie).
function presenceDe(x) {
  if (!x || !x.eventId) return null;
  const d = {
    eventId: String(x.eventId), prenom: String(x.prenom || ""), nom: String(x.nom || ""),
    statut: String(x.statut || "inscrit"), present: x.present || false,
  };
  if (x.cat) d.cat = String(x.cat);
  if (x.genre) d.genre = String(x.genre);
  if (x.naissance) d.annee = String(x.naissance).slice(0, 4);
  if (Array.isArray(x.jours)) d.jours = x.jours;
  if (x.presentJ) d.presentJ = x.presentJ;
  if (x.playerId) d.playerId = String(x.playerId);
  if (/ext/i.test(String(x.tarifNom || ""))) d.ext = true;
  return d;
}
// Ce que le responsable d'un événement voit de la fiche santé : allergies et numéro d'urgence, rien d'autre.
function santeDe(x) {
  const s = x && x.sante;
  if (!x || !x.eventId || !s || (!s.allergies && !s.urgenceTel)) return null;
  return { eventId: String(x.eventId), allergies: String(s.allergies || ""), urgenceNom: String(s.urgenceNom || ""), urgenceTel: String(s.urgenceTel || "") };
}
module.exports = { presenceDe, santeDe };
