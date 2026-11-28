// Plateau baby (js/14x-plateau.js) : enfants saisis, places restantes, code d'inscription.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/14x-plateau.js"], { gmJs: (x) => x, getEvents: () => [], CURRENT_CLUB_ID: "A" });
const an = new Date().getFullYear();

describe("Plateau baby", () => {
  it("bouton sur les plateaux seulement", () => {
    assert.match(c.plateauBoutonCarte({ id: "e1", type: "plateau" }), /plateauOuvrir/);
    assert.equal(c.plateauBoutonCarte({ id: "e1", type: "tournoi" }), "");
    assert.equal(c.plateauBoutonCarte({ id: "e1", type: "match" }), "");
  });
  it("année de naissance : entière, pas dans le futur, pas trop ancienne", () => {
    assert.equal(c.plateauAnneeOk(an - 6), true);
    assert.equal(c.plateauAnneeOk(an), true);
    assert.equal(c.plateauAnneeOk(an + 1), false);
    assert.equal(c.plateauAnneeOk(an - 40), false);
    assert.equal(c.plateauAnneeOk(NaN), false);
  });
  it("enfants : lignes vides ignorées, prénom coupé à 30, année lue en nombre", () => {
    const l = c.plateauEnfantsNet([{ p: "  Léo ", a: String(an - 6) }, { p: "", a: "" }, { p: "x".repeat(50), a: String(an - 7) }]);
    assert.equal(l.length, 2);
    assert.equal(JSON.stringify(l[0]), JSON.stringify({ p: "Léo", a: an - 6 }));
    assert.equal(l[1].p.length, 30);
  });
  it("enfants : erreur si aucun, sans prénom ou avec une année invalide", () => {
    assert.match(c.plateauEnfantsErreur([]), /au moins un enfant/);
    assert.match(c.plateauEnfantsErreur([{ p: "", a: an - 6 }]), /prénom/);
    assert.match(c.plateauEnfantsErreur([{ p: "Léo", a: 1800 }]), /Année/);
    assert.equal(c.plateauEnfantsErreur([{ p: "Léo", a: an - 6 }]), "");
  });
  it("places restantes en toutes lettres, Complet quand le maximum est atteint", () => {
    assert.match(c.plateauPlacesTxt({ max: 12, nb: 8 }), /4 places restantes sur 12/);
    assert.match(c.plateauPlacesTxt({ max: 12, nb: 11 }), /1 place restante/);
    assert.match(c.plateauPlacesTxt({ max: 12, nb: 12 }), /Complet/);
  });
  it("code d'inscription au format attendu par les règles Firestore", () => {
    for (let i = 0; i < 50; i++) assert.match(c.plateauCode(), /^PLT-[0-9]{5}-[A-HJ-NP-Z2-9]{4}$/);
  });
  it("lien public : une page par date (clubId__eventId)", () => {
    assert.equal(c.plateauLien("e9"), "https://generalmanagerapp.fr/?plateau=A__e9");
  });
  it("totaux : clubs, équipes, enfants", () => {
    const t = c.plateauTotaux([{ equipes: 2, enfants: [1, 2, 3] }, { equipes: 1, enfants: [1] }]);
    assert.equal(JSON.stringify([t.clubs, t.equipes, t.enfants]), "[2,3,4]");
  });
});
