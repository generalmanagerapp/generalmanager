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
