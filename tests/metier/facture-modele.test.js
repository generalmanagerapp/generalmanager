// Modèle de facture (js/06n-facture-modele.js) : totaux des lignes, et style relevé sur une facture type (rien d'autre ne passe).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/06n-facture-modele.js"]);
const json = (v) => JSON.parse(JSON.stringify(v));

describe("Totaux de la facture", () => {
  it("les lignes s'additionnent, quantité × prix", () => {
    assert.deepEqual(json(c.factTotaux({ lignes: [{ q: 1, pu: 500 }, { q: 12, pu: 18.5 }] })), { ht: 722, tva: 0, ttc: 722 });
  });
  it("la TVA se calcule sur la somme", () => {
    assert.deepEqual(json(c.factTotaux({ lignes: [{ q: 2, pu: 50 }], tva: true, taux: 20 })), { ht: 100, tva: 20, ttc: 120 });
  });
});

describe("Style relevé par l'IA", () => {
  it("seuls les réglages connus sont gardés", () => {
    assert.deepEqual(json(c.factModeleNet({ couleur: "#AA0000", logo: "droite", tableau: "clair", titre: "Facture", iban: "x", autre: 1 })),
      { couleur: "#aa0000", logo: "droite", tableau: "clair", titre: "FACTURE" });
  });
  it("valeurs inventées, IBAN ou numéro recopiés : écartés", () => {
    assert.equal(c.factModeleNet({ couleur: "rouge", logo: "bas", tableau: 3, titre: "FACTURE 2015", mention: "IBAN FR76 1027 8072" }), null);
  });
});
