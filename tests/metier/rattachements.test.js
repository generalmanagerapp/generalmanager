// Qui accède à quel enfant : seule une fiche validée par le club relie un téléphone à un joueur (js/06-licences.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const J = (x) => JSON.parse(JSON.stringify(x));
function app(licences, players) {
  const ecrits = {};
  const c = charger(["js/06-licences.js"], { isStaffUser: () => true, getPlayers: () => players, getCurrentSeason: () => "2026-2027", fbDb: {},
    fbDoc: (d, col, id) => col + "/" + id, fbSetDoc: (r, d) => { ecrits[r] = J(d); return Promise.resolve(); }, fbDeleteDoc: () => Promise.resolve() });
  c.CURRENT_CLUB_ID = "A"; c.isStaffUser = () => true;
  c.localStorage.setItem("asmb_licences", JSON.stringify(licences));
  c.publierRattachements(); return { c, ecrits };
}
const lea = { id: "p1", prenom: "Léa", nom: "Martin", naissance: "2015-01-02" }, tom = { id: "p2", prenom: "Tom", nom: "Durand", naissance: "2014-03-03" };
const fiche = (o) => Object.assign({ prenom: "Léa", nom: "Martin", naissance: "2015-01-02", respTel: "06 11 11 11 11" }, o);
test("fiche validée : le téléphone est relié à l'enfant", () => {
  assert.deepEqual(app([{ id: 1, statut: "validee", fiche: fiche() }], [lea, tom]).ecrits["rattachements/0611111111"].playerIds, ["p1"]);
});
test("fiche reçue d'un formulaire : aucun accès avant la validation, l'ancien accès continue", () => {
  assert.deepEqual(app([{ id: 1, statut: "recue", fiche: fiche({ prenom: "Tom", nom: "Durand", naissance: "2014-03-03", respTel: "0699999999" }) }], [lea, tom]).ecrits, {});
  const e = app([{ id: 1, statut: "recue", fiche: fiche({ respTel: "0699999999" }), ficheValidee: { prenom: "Léa", nom: "Martin", naissance: "2015-01-02", respTel: "0611111111" } }], [lea, tom]).ecrits;
  assert.deepEqual(Object.keys(e), ["rattachements/0611111111"]);
});
test("homonymes ou date différente : personne n'est relié au mauvais enfant", () => {
  const j2 = { id: "p3", prenom: "Léa", nom: "Martin", naissance: "2010-09-09" };
  const { c } = app([], [lea, j2]);
  assert.equal(c.joueurDeFiche([lea, j2], fiche()).id, "p1");
  assert.equal(c.joueurDeFiche([lea, j2], fiche({ naissance: "" })), null);
  assert.equal(c.joueurDeFiche([lea], fiche({ naissance: "2001-01-01" })), null);
  assert.equal(c.joueurDeFiche([{ id: "x", prenom: "léa", nom: "MARTIN" }], fiche()).id, "x");
});
test("numéro piégé : ignoré, sans casser l'enregistrement des autres", () => {
  const e = app([{ id: 1, statut: "validee", fiche: fiche({ respTel: "__proto__", telephone: "constructor", resp2Tel: "0622222222" }) }], [lea]).ecrits;
  assert.deepEqual(Object.keys(e), ["rattachements/0622222222"]);
});
