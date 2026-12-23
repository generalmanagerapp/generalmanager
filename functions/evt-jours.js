// Changer les jours d'une inscription à un stage : calcul pur (testé dans tests/metier/evt-jours.test.js).
// insc = billet (evt_inscrits), page = page publique (evt_pages), jours = nouveau choix, auj = AAAA-MM-JJ (Paris).
// Renvoie { erreur } ou { insc: champs du billet, nbJ: compteur par jour }.
function montantJours(tarif, n, total) {
  const pj = Number(tarif && tarif.prix) || 0, fo = Number(tarif && tarif.forfait) || 0;
  return Math.round((fo > 0 && n === total ? fo : pj * n) * 100) / 100;
}
function changerJours({ insc, page, jours, auj }) {
  if (!insc || insc.statut === "annule") return { erreur: "billet" };
  const tous = Array.isArray(page && page.jours) ? page.jours : [];
  if (!page || page.parJour !== true || !tous.length || !Array.isArray(insc.jours)) return { erreur: "sans_jours" };
  if (insc.joursModifLe) return { erreur: "deja" };
  if (tous[tous.length - 1] < auj) return { erreur: "fini" };
  if (!Array.isArray(jours) || !jours.length || jours.length > 14 || jours.some((j) => !tous.includes(j))) return { erreur: "jours" };
  const nv = [...new Set(jours)].sort(), av = insc.jours.slice().sort();
  const ajoutes = nv.filter((j) => !av.includes(j)), retires = av.filter((j) => !nv.includes(j));
  if (!ajoutes.length && !retires.length) return { erreur: "identique" };
  // Un jour passé, ou un jour où l'enfant est déjà venu, ne bouge plus.
  if (ajoutes.concat(retires).some((j) => j < auj) || retires.some((j) => insc.presentJ && insc.presentJ[j])) return { erreur: "passe" };
  const nbJ = Object.assign({}, page.nbJ || {}), places = Number(page.places) || 0;
  const plein = places > 0 && ajoutes.find((j) => (nbJ[j] || 0) >= places);
  if (plein) return { erreur: "complet", jour: plein };
  ajoutes.forEach((j) => { nbJ[j] = (nbJ[j] || 0) + 1; });
  retires.forEach((j) => { nbJ[j] = Math.max(0, (nbJ[j] || 0) - 1); });
  const t = (page.tarifs || [])[insc.tarifIdx];
  if (!t) return { erreur: "tarif" };
  const montant = montantJours(t, nv.length, tous.length), maj = { jours: nv, montant, joursAvant: av };
  // Déjà payé : on garde ce qui a été encaissé, le club voit la différence à régler ou à rendre.
  if (insc.paye) maj.regle = insc.regle != null ? Number(insc.regle) : Number(insc.montant) || 0;
  return { insc: maj, nbJ };
}
module.exports = { changerJours, montantJours };
