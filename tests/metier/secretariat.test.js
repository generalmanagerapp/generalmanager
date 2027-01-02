// Secrétariat (js/11e) : liste des adhérents et attestation.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

describe("Secrétariat", () => {
  const c = charger(["js/11e-secretariat.js"], { clubLabel: () => "Club Test", licenceMontantPaye: (l) => l.paye || 0 });
  const fiche = { nom: "Martin", prenom: "Lina", naissance: "2015-03-02", telephone: "0600000000" };
  c.licences = [
    { fiche, saison: "2026-2027", statut: "validee", categorie: "U13", numero: "BC123456", paye: 120 },
    { fiche: { nom: "Ancien" }, saison: "2025-2026", statut: "validee" },
  ];
  it("liste la saison en cours, sans numéro de licence", () => {
    const l = c.secLignesAdherents(c.secAdherents());
    assert.equal(l.length, 1);
    assert.equal(l[0].slice(0, 5).join(), "Martin,Lina,02/03/2015,U13,Validée");
    assert.ok(!JSON.stringify(l).includes("BC123456"));
  });
  it("atteste le nom, la saison et le montant réglé", () => {
    const t = c.secTexteAttestation(c.licences[0], "2026-2027");
    for (const x of ["Club Test", "Lina Martin", "2026-2027", "120,00 €"]) assert.ok(t.includes(x), x);
  });
});

describe("Cartes de l'accueil du dirigeant", () => {
  const c = charger(["js/11e-secretariat.js"]);
  it("par défaut : les chiffres et la courbe, et la carte « Tâches et réunions » d'office (sauf décochée) ; ensuite, son choix", () => {
    c.ASMB_USER = { roles: ["dirigeant"] };
    assert.equal(c.accueilChoix().join(), "licencies,attente,equipes,assiduite,courbe,bureau");
    c.ASMB_USER.accueil = ["cr"];
    assert.equal(c.accueilChoix().join(), "cr,bureau");
    c.ASMB_USER.accueil = ["cr", "sans-bureau"];
    assert.equal(c.accueilChoix().join(), "cr,sans-bureau");
  });
});
