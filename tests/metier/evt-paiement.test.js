import test from "node:test";
import assert from "node:assert";
import { createRequire } from "node:module";
const p = createRequire(import.meta.url)("../../functions/evt-paiement");

test("demande de paiement : seules les formes attendues passent", () => {
  const ok = { action: "payer", pid: "asmb__1767", code: "ABC234" };
  assert.deepStrictEqual(p.demande(ok), { action: "payer", clubId: "asmb", eventId: "1767", code: "ABC234" });
  assert.strictEqual(p.demande({ ...ok, action: "autre" }), null);
  assert.strictEqual(p.demande({ ...ok, code: "a/b" }), null);
  assert.strictEqual(p.demande({ ...ok, pid: "asmb" }), null);
  assert.strictEqual(p.demande(null), null);
});

test("montant : seulement une inscription HelloAsso non payée et non annulée", () => {
  assert.strictEqual(p.centimes({ mode: "helloasso", montant: 12.5 }), 1250);
  assert.strictEqual(p.centimes({ mode: "especes", montant: 12 }), 0);
  assert.strictEqual(p.centimes({ mode: "helloasso", montant: 12, paye: true }), 0);
  assert.strictEqual(p.centimes({ mode: "helloasso", montant: 12, statut: "annule" }), 0);
  assert.strictEqual(p.centimes({ mode: "helloasso", montant: 0 }), 0);
});

test("écriture en compta : même référence que le paiement marqué à la main", () => {
  const e = p.ecriture("ABC234", { prenom: "Lina", nom: "Test", jours: ["a", "b"] }, 20, { titre: "Stage" }, "9", Date.UTC(2027, 0, 1, 12));
  assert.strictEqual(e.reference, "Billet ABC234");
  assert.strictEqual(e.motif, "Stage · Lina Test (2 jours)");
  assert.strictEqual(e.date, "2027-01-01");
});
