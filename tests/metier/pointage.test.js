// Pointage des présences (js/07) : point de départ et pointage à plusieurs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const ctx = (rep = {}) => charger(["js/07-presences.js"], { repDe: (e, p) => rep[p] && { statut: rep[p] }, repStatut: (r) => (r ? (r.statut === "absent" ? "absent" : "present") : "") });
const j = (x) => JSON.parse(JSON.stringify(x));

test("départ : déjà pointé, sinon réponse, sinon présent (entraînement) ou rien (match)", () => {
  const c = ctx({ 2: "absent", 3: "present" }), m = { id: "m", type: "match", presences: { 1: "retard" } };
  assert.deepEqual(["1", "2", "3", "4"].map((p) => c.presenceDepart(m, p)), ["retard", "absent", "", ""]);
  assert.equal(c.presenceDepart({ id: "e", type: "entrainement" }, "4"), "present");
  assert.equal(c.presenceDepart({ id: "e", type: "entrainement" }, "2"), "absent");
});
test("pointage à deux : ce que l'autre a pointé entre-temps reste", () => {
  const c = ctx(), l = (pid, state, touche) => ({ pid, state, touche });
  assert.deepEqual(j(c.presencesFusion({ 1: "absent", 9: "retard" }, [l("1", "present", false), l("2", "present", true), l("3", "", false)])), { 1: "absent", 2: "present", 9: "retard" });
  assert.deepEqual(j(c.presencesFusion({ 1: "present" }, [l("1", "", true)])), {});
});
