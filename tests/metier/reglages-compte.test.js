// Les réglages suivent le compte (js/18f).
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const j = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/18f-reglages-compte.js"]);
const cmp = (l, d, a, m) => j(c.rcComparer(l, d, a || [], m !== false));

test("nouveau téléphone : les réglages du compte arrivent", () => {
  assert.deepEqual(cmp({}, { asmb_theme: "dark", inconnu: "x" }), { poser: { asmb_theme: "dark" }, enlever: [], envoyer: [] });
});
test("première fois : ce qui est sur mon téléphone part au compte", () => {
  assert.deepEqual(cmp({ gm_raccourcis: "{}" }, {}), { poser: {}, enlever: [], envoyer: ["gm_raccourcis"] });
});
test("le compte gagne, sauf un changement fait ici et pas encore envoyé", () => {
  assert.deepEqual(cmp({ asmb_theme: "light" }, { asmb_theme: "dark" }).poser, { asmb_theme: "dark" });
  assert.deepEqual(cmp({ asmb_theme: "light" }, { asmb_theme: "dark" }, ["asmb_theme"]), { poser: {}, enlever: [], envoyer: ["asmb_theme"] });
  assert.deepEqual(cmp({ asmb_theme: "dark" }, { asmb_theme: "dark" }, ["asmb_theme"]).envoyer, []);
});
test("appareil d'une autre personne : ses réglages ne passent pas sur mon compte", () => {
  assert.deepEqual(cmp({ gm_raccourcis: "{}", asmb_theme: "dark" }, { asmb_theme: "light" }, ["gm_raccourcis"], false), { poser: { asmb_theme: "light" }, enlever: ["gm_raccourcis"], envoyer: [] });
});

test("messages lus : la lecture la plus récente gagne, jamais de retour en arrière", () => {
  const r = c.rcLusFusion({ "a/1": 100, "a/2": 50 }, { "a/1": 80, "a/2": 90, "b/3": 10 });
  assert.deepStrictEqual(JSON.parse(JSON.stringify(r)), { "a/1": 100, "a/2": 90, "b/3": 10 });
});
