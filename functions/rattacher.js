// Rattacher un parent à la fiche de son enfant par son e-mail confirmé (action « rattacher » de clubCompte).
// Seules les fiches validées par le club comptent : une fiche reçue d'un formulaire public ne donne aucun accès.
const norm = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim().replace(/\s+/g, " ").toLowerCase();
const mail = (s) => String(s || "").trim().toLowerCase();
const ficheValidee = (l) => (!l ? null : (l.statut === "validee" ? l.fiche : l.ficheValidee) || null);

// Comme joueurDeFiche (js/06-licences.js) : nom et prénom, départagés par la date de naissance ; au moindre doute, personne.
function joueurDeFiche(joueurs, f) {
  const iso = /^\d{4}-\d{2}-\d{2}$/;
  let l = joueurs.filter((x) => norm(x.prenom) === norm(f.prenom) && norm(x.nom) === norm(f.nom)
    && !(iso.test(x.naissance || "") && iso.test(f.naissance || "") && x.naissance !== f.naissance));
  if (l.length > 1) { const n = l.filter((x) => x.naissance && x.naissance === f.naissance); if (n.length) l = n; }
  return l.length === 1 ? l[0] : null;
}

// Joueurs dont une fiche validée porte cet e-mail (responsable 1 ou 2, ou e-mail de la licence).
// Plus de 6 : adresse générique (celle du club par exemple), on ne rattache personne.
function joueursPourEmail(licences, joueurs, email) {
  const e = mail(email);
  if (!e || e.indexOf("@") < 1) return [];
  const vus = new Map();
  licences.forEach((l) => {
    if (l.role && l.role !== "joueur") return;
    const f = ficheValidee(l);
    if (!f || ![f.respEmail, f.resp2Email, f.emailLic].some((x) => mail(x) === e)) return;
    const p = joueurDeFiche(joueurs, f);
    if (p) vus.set(String(p.id), { id: String(p.id), prenom: String(p.prenom || ""), nom: String(p.nom || "") });
  });
  return vus.size > 6 ? [] : [...vus.values()];
}

module.exports = { joueursPourEmail };
