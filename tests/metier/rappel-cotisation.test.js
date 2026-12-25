// Rappel de cotisation : texte de la notification (functions/rappels.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { rappelTexte } = createRequire(import.meta.url)("../../functions/rappels.js");

test("dit le montant restant, ajoute comment payer, ignore les balises", () => {
  const r = rappelTexte("fr", [{ prenom: "Lina<b>", reste: 45 }, { prenom: "Adam", reste: 12.5 }], "Chèque à l'entraînement");
  assert.equal(r.titre, "Cotisation à régler");
  assert.equal(r.corps, "Lina b : il reste 45 € à régler. Adam : il reste 12,50 € à régler. Chèque à l'entraînement");
});
test("suit la langue de l'appareil, le français sinon", () => {
  assert.equal(rappelTexte("de", [{ prenom: "Lina", reste: 10 }]).titre, "Beitrag offen");
  assert.equal(rappelTexte("xx", [{ prenom: "Lina", reste: 10 }]).titre, "Cotisation à régler");
});
