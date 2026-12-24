// Suivi des partenaires (js/17c-crm.js) : qui relancer, et l'historique gardé d'une saison à l'autre.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/01-config.js", "js/17c-crm.js"]);

describe("À relancer", () => {
  const jour = "2027-06-10";
  it("date de relance atteinte", () => {
    assert.equal(c.crmARelancer({ statut: "prospect", relance: "2027-06-10" }, jour), "relance");
    assert.equal(c.crmARelancer({ statut: "prospect", relance: "2027-06-11" }, jour), "");
  });
  it("convention qui se termine dans les 30 jours, tant que personne n'a été contacté", () => {
    const s = { statut: "actif", dateFin: "2027-06-30" };
    assert.equal(c.crmARelancer(s, jour), "fin");
    assert.equal(c.crmARelancer({ ...s, journal: [{ d: "2027-06-05" }] }, jour), "");
    assert.equal(c.crmARelancer({ ...s, journal: [{ d: "2026-09-01" }] }, jour), "fin");
    assert.equal(c.crmARelancer({ ...s, dateFin: "2027-12-31" }, jour), "");
    assert.equal(c.crmARelancer({ statut: "refuse", dateFin: "2027-06-01" }, jour), "");
  });
});

describe("Saison par saison", () => {
  it("un renouvellement garde l'année d'avant", () => {
    const avant = { statut: "actif", dateDebut: "2026-09-01", montant: 500 };
    const apres = c.crmPreparer(avant, { statut: "actif", dateDebut: "2027-09-01", montant: 800 });
    assert.deepEqual(Array.from(apres.saisons, (x) => x.saison + ":" + x.montant), ["2027-2028:800", "2026-2027:500"]);
  });
  it("un refus sans date revient dans un an ; les paiements sont comptés par saison", () => {
    assert.match(c.crmPreparer(null, { statut: "refuse" }).relance, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(c.crmRecu([{ date: "2026-10-01", montant: 200 }, { date: "2027-10-01", montant: 50 }], "2026-2027"), 200);
  });
});
