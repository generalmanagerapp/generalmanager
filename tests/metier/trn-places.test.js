// Places par catégorie et liste d'attente (functions/trn-doublon.js, trnPlace).
import { test } from "node:test";
import { createRequire } from "node:module";
import assert from "node:assert";
const { trnPlace } = createRequire(import.meta.url)("../../functions/trn-doublon.js");

const eq = (n, cat) => Array.from({ length: n }, () => ({ cat }));

test("sans limite : toujours une place", () => {
  assert.deepStrictEqual(trnPlace("U18 F", eq(30, "U18 F"), [], 0, true), {});
});
test("sans liste d'attente : catégorie pleine refusée", () => {
  assert.deepStrictEqual(trnPlace("U18 F", eq(6, "U18 F"), eq(1, "U18 F"), 8, false), {});
  assert.deepStrictEqual(trnPlace("U18 F", eq(6, "U18 F"), eq(2, "U18 F"), 8, false), { complet: true });
});
test("avec liste d'attente : la 9e équipe est n°1, la 10e n°2", () => {
  assert.deepStrictEqual(trnPlace("U18 F", eq(8, "U18 F"), [], 8, true), { attente: 1 });
  assert.deepStrictEqual(trnPlace("U18 F", eq(8, "U18 F"), [{ cat: "U18 F", attente: true }], 8, true), { attente: 2 });
});
test("une place libérée ne passe pas devant la liste d'attente", () => {
  assert.deepStrictEqual(trnPlace("U18 F", eq(7, "U18 F"), [{ cat: "U18 F", attente: true }], 8, true), { attente: 2 });
});
test("les autres catégories ne comptent pas", () => {
  assert.deepStrictEqual(trnPlace("U18 M", eq(8, "U18 F"), [{ cat: "U18 F", attente: true }], 8, true), {});
});
