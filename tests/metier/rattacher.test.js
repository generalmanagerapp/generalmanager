// Parent rattaché à son enfant par e-mail confirmé (functions/rattacher.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { joueursPourEmail } = createRequire(import.meta.url)("../../functions/rattacher.js");

const joueurs = [{ id: "p1", prenom: "Léa", nom: "Martin", naissance: "2014-03-02" }, { id: "p2", prenom: "Tom", nom: "Martin", naissance: "2016-01-01" }];
const fiche = (o) => ({ prenom: "Lea", nom: "MARTIN", naissance: "2014-03-02", ...o });

test("e-mail d'un responsable ou de la licence, sans tenir compte des majuscules", () => {
  for (const champ of ["respEmail", "resp2Email", "emailLic"]) {
    const r = joueursPourEmail([{ statut: "validee", fiche: fiche({ [champ]: "Parent@Mail.fr " }) }], joueurs, "parent@mail.fr");
    assert.deepEqual(r, [{ id: "p1", prenom: "Léa", nom: "Martin" }]);
  }
});
test("une fiche pas encore validée ne donne aucun accès ; la précédente validée reste", () => {
  const recue = { statut: "recue", fiche: fiche({ respEmail: "x@mail.fr" }) };
  assert.deepEqual(joueursPourEmail([recue], joueurs, "x@mail.fr"), []);
  const renouvellement = { ...recue, ficheValidee: fiche({ respEmail: "ancien@mail.fr" }) };
  assert.deepEqual(joueursPourEmail([renouvellement], joueurs, "x@mail.fr"), []);
  assert.equal(joueursPourEmail([renouvellement], joueurs, "ancien@mail.fr").length, 1);
});
test("e-mail vide, fiche d'un coach, ou adresse partagée par trop d'enfants : personne", () => {
  assert.deepEqual(joueursPourEmail([{ statut: "validee", fiche: fiche({ respEmail: "" }) }], joueurs, ""), []);
  assert.deepEqual(joueursPourEmail([{ statut: "validee", role: "coach", fiche: fiche({ emailLic: "c@mail.fr" }) }], joueurs, "c@mail.fr"), []);
  const sept = Array.from({ length: 7 }, (_, i) => ({ id: "j" + i, prenom: "E" + i, nom: "Club" }));
  const lics = sept.map((p) => ({ statut: "validee", fiche: { prenom: p.prenom, nom: p.nom, respEmail: "club@mail.fr" } }));
  assert.deepEqual(joueursPourEmail(lics, sept, "club@mail.fr"), []);
});
