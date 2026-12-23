// Canaux : à qui part une notification, et quels canaux montrent un aperçu à tout le club (functions/canaux.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { canalOuvert, canalNotifie, canalTels } = createRequire(import.meta.url)("../../functions/canaux.js");
test("canal ouvert : Général, tout le club, équipe ; jamais Coachs, réservé ou événement", () => {
  assert.deepEqual([canalOuvert("general", {}), canalOuvert("x", { clubWide: true }), canalOuvert("x", { teamId: "t" }), canalOuvert("t1", {}, true)], [true, true, true, true]);
  assert.deepEqual([canalOuvert("coaches", {}), canalOuvert("general", { members: ["06"] }), canalOuvert("evt_1", { evt: true, clubWide: true }), canalOuvert("x", null)], [false, false, false, false]);
});
test("notification : le canal Coachs ne part jamais aux familles", () => {
  const p = { roles: ["parent"], linkedPlayerIds: ["p1"] };
  assert.equal(canalNotifie(p, "coaches", false, []), false);
  assert.equal(canalNotifie({ roles: ["coach"] }, "coaches", false, []), true);
  assert.equal(canalNotifie(p, "general", true, []), true);
  assert.equal(canalNotifie(p, "tU11", true, ["p1", "p2"]), true);
  assert.equal(canalNotifie(p, "tU18", true, ["p9"]), false);
  assert.equal(canalNotifie({ roles: ["parent"] }, "tU18", true, ["p9"]), true); // enfant inconnu du compte : on prévient
  assert.equal(canalNotifie({ roles: ["benevole"], canaux: ["general"] }, "tU18", true, []), false);
  assert.equal(canalNotifie(undefined, "general", true, []), false);
});
test("numéros d'un canal réservé : mêmes chiffres que ceux du compte, sans doublon", () => {
  assert.deepEqual(canalTels([{ phone: "06 11 11 11 11" }, "0611111111", { phone: "" }, null, { phone: "+33 6.22" }]), ["0611111111", "+33622"]);
});
