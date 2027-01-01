// Accueil du dirigeant : date locale, tri des heures, liste « À traiter ».
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

test("9h passe avant 10h, quelle que soit l'écriture de l'heure", () => {
  const c = charger(["js/01-config.js"]);
  const l = ["10h00", "9h00 - 16h00", "09:30", "18h15 - 19h30", ""].map((h) => ({ date: "2027-01-05", heure: h }));
  l.sort((a, b) => c.gmRdvCle(a).localeCompare(c.gmRdvCle(b)));
  assert.deepEqual(l.map((x) => x.heure), ["", "9h00 - 16h00", "09:30", "10h00", "18h15 - 19h30"]);
});

test("la date du jour suit l'heure du téléphone", () => {
  const c = charger(["js/01-config.js"]), d = new Date(), deux = (n) => String(n).padStart(2, "0");
  assert.equal(c.gmAuj(), d.getFullYear() + "-" + deux(d.getMonth() + 1) + "-" + deux(d.getDate()));
  assert.ok(c.gmAuj(7) > c.gmAuj());
});

test("« À traiter » : ce que le club peut faire, rien de plus", () => {
  const c = charger(["js/01-config.js", "js/09e-rappels-jour.js"], {
    getLicences: () => [{ statut: "recue" }, { statut: "envoyee" }, { statut: "validee", p: "impaye" }, { statut: "validee", p: "impaye", relance: true }],
    licenceStatutPaiement: (l) => l.p || "paye", licencePeutRelancer: (l) => !l.relance,
    hasModulePermission: () => true, ESSAIS_NOUVEAUX: 2, chqPeutCompta: () => true, chqEuro: (v) => v + " €",
    chqTous: () => [{ c: { statut: "attente", encaissement: "2020-01-01", montant: 40 } }, { c: { statut: "attente", encaissement: "2999-01-01", montant: 9 } }, { c: { statut: "depose", encaissement: "2020-01-01", montant: 9 } }],
    getEvents: () => [], getPendingEvents: () => [{ id: "a", date: "2999-01-01" }, { id: "b", date: "2020-01-01" }],
    evtEncoreActif: (e, j) => e.date >= j,
  });
  const t = Object.fromEntries([...c.rjTaches()].map((x) => [x.lib, x]));
  assert.equal(t["Licences à valider"].n, 1);
  assert.equal(t["Paiements à relancer"].n, 1);
  assert.equal(t["Demandes de séance d'essai"].n, 2);
  assert.equal(t["Chèques à déposer en banque"].n, 1);
  assert.equal(t["Chèques à déposer en banque"].det, "40 €");
  assert.equal(t["Événements proposés par un coach"].n, 1);
});

test("assiduité : un retard compte présent, une absence excusée ne compte pas", () => {
  const c = charger(["js/01-config.js", "js/14t-convocation.js"]);
  const e = { id: "e", presences: { a: "present", b: "retard", c: "absent", d: "absent" }, excuses: { c: true, d: false } };
  assert.deepEqual(["a", "b", "c", "d"].map((k) => c.assidValeur(e, k)), [1, 1, null, 0]);
});
