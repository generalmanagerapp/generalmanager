import test from "node:test";
import assert from "node:assert";
import { createRequire } from "node:module";
const f = createRequire(import.meta.url)("../../functions/fiches");

test("envoi des fiches : dirigeant ou responsable du stage seulement", () => {
  const ev = { type: "stage", responsableUid: "c1", responsables: ["c1", "c2"] };
  assert.ok(f.peutEnvoyer({ clubId: "A", roles: ["dirigeant"] }, "A", "d", ev));
  assert.ok(f.peutEnvoyer({ clubId: "A", roles: ["coach"] }, "A", "c2", ev));
  assert.ok(!f.peutEnvoyer({ clubId: "A", roles: ["coach"] }, "A", "c3", ev));
  assert.ok(!f.peutEnvoyer({ clubId: "B", roles: ["dirigeant"] }, "A", "d", ev));
  assert.ok(!f.peutEnvoyer({ clubId: "A", roles: ["coach"] }, "A", "c2", { ...ev, responsableUid: "autre" }));
});

test("parent retrouvé par son numéro ; clé de fiche comme à l'écran", () => {
  const o = f.parentsParTel([{ uid: "j", phone: "06", roles: ["joueur"] }, { uid: "p", phone: "06", roles: ["parent"], prenom: "Sara" }]);
  assert.deepStrictEqual(o["06"], { uid: "p", label: "Sara" });
  assert.strictEqual(f.cle("STG-1", { playerId: 12 }), "12");
  assert.strictEqual(f.cle("STG-1", {}), "i_STG-1");
});

test("attestation : dirigeant ou secrétaire ; seuls nom, jours et montant réglé sortent", () => {
  assert.ok(f.peutAttester({ clubId: "A", roles: ["bureau"], titre: "secretaire" }, "A"));
  assert.ok(!f.peutAttester({ clubId: "A", roles: ["coach"] }, "A"));
  assert.ok(!f.peutAttester({ clubId: "A", roles: ["parent"], titre: "secretaire" }, "A"));
  const ev = { date: "2026-12-29", dateFin: "2026-12-31" };
  const r = f.enfantAttestation("STG-1", { prenom: "Yanis", nom: "B", tel: "06", presentJ: { "2026-12-30": true, "2026-12-29": true }, paye: true, montant: 40 }, ev);
  assert.deepStrictEqual(r.jours, ["2026-12-29", "2026-12-30"]);
  assert.strictEqual(r.montant, 40);
  assert.strictEqual(r.tel, undefined);
  assert.strictEqual(f.enfantAttestation("STG-1", { montant: 40 }, ev).montant, 0);
});

test("absents du jour : inscrit non pointé, le bon jour seulement", () => {
  const ev = { type: "stage", date: "2026-12-29", dateFin: "2026-12-30", inscr: { parJour: true }, responsableUid: "c1" };
  assert.ok(f.absentLe({ jours: ["2026-12-29"] }, ev, "2026-12-29"));
  assert.ok(!f.absentLe({ jours: ["2026-12-30"] }, ev, "2026-12-29"));
  assert.ok(!f.absentLe({ jours: ["2026-12-29"], presentJ: { "2026-12-29": true } }, ev, "2026-12-29"));
  assert.ok(!f.absentLe({ jours: ["2026-12-29"], statut: "annule" }, ev, "2026-12-29"));
  assert.ok(!f.absentLe({ present: true }, { date: "2026-12-29" }, "2026-12-29"));
  assert.ok(f.peutPrevenir({ clubId: "A", roles: ["coach"] }, "A", "c1", { ...ev, type: "camp" }));
  assert.ok(!f.peutPrevenir({ clubId: "A", roles: ["coach"] }, "A", "c9", ev));
});
