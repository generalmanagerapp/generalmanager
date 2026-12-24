// Messages programmés : au moment d'envoyer, la personne a-t-elle toujours le droit d'écrire ici ?
// (même règle que firestore.rules : canalAcces / dansLaDiscussion, moduleOuvert, joueur mineur seul)
function enLimite(c, maintenant) {
  const fin = c.trialEndsAt && c.trialEndsAt.toMillis ? c.trialEndsAt.toMillis() : 0;
  return c.plan === "limite" || (c.plan === "trial" && fin > 0 && maintenant > fin + 86400000)
    || (typeof c.aboGelFin === "number" && c.aboGelFin > maintenant);
}
function peutEncoreEcrire({ coll, convId, uid, compte, club, conv, equipe, equipeExiste, maintenant }) {
  if (!compte || !conv) return false;
  if (coll === "dms") return (conv.memberUids || []).includes(uid);
  if (enLimite(club || {}, maintenant) && !((club.modulesLimites || {}).messagerie === true)) return false;
  if (conv.evt) return false;
  const roles = compte.roles || [], a = (r) => roles.includes(r);
  const joueurs = compte.linkedPlayerIds || [], membres = (equipe && equipe.members) || [];
  const monEquipe = membres.some((m) => joueurs.includes(m));
  if (a("joueur") && compte.majeur !== true && !a("parent") && !a("coach") && !a("dirigeant") && !a("bureau") && !monEquipe) return false;
  if (a("dirigeant")) return true;
  if ((conv.members || []).length > 0) {
    const tel = String(compte.phone || "").replace(/\s+/g, "");
    return (tel !== "" && (conv.tels || []).includes(tel)) || monEquipe;
  }
  return a("coach") || a("bureau") || (a("benevole") && (compte.canaux || []).includes(convId))
    || ((a("parent") || a("joueur")) && (["general", "evenements"].includes(convId) || conv.clubWide === true
      || (typeof conv.teamId === "string" && conv.teamId !== "") || !!equipeExiste));
}
module.exports = { peutEncoreEcrire, enLimite };
