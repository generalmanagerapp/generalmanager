// Accueil du bureau (js/11d) : tâches, réunion, membres ; et la purge d'un club n'oublie aucune collection.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { charger } from "./contexte.js";
const j = (x) => JSON.parse(JSON.stringify(x));
const ctx = (u = {}) => { const c = charger(["js/01-config.js", "js/11d-bureau.js"], { ASMB_USER: { uid: "moi", roles: ["bureau"], ...u }, BUREAU_TITRES: {} }); c.BUREAU_CR = []; return c; };

test("tâches : les miennes, toutes, les faites ; la plus urgente d'abord", () => {
  const c = ctx();
  c.BUREAU_TACHES = [{ id: "1", pour: "moi", echeance: "2027-02-01" }, { id: "2", pour: "moi", echeance: "2027-01-05" }, { id: "3", pour: "x" }, { id: "4", pour: "" }, { id: "5", pour: "moi", fait: true, faitLe: 2 }, { id: "6", fait: true, faitLe: 9 }];
  assert.deepEqual(j(c.bureauMiennes().map((t) => t.id)), ["2", "1"]);
  assert.deepEqual(j(c.bureauOuvertes().map((t) => t.id)), ["2", "1", "3", "4"]);
  assert.deepEqual(j(c.bureauFaites().map((t) => t.id)), ["6", "5"]);
});
test("réunion : qui vient, qui ne vient pas ; passée sans compte rendu, la secrétaire peut l'écrire", () => {
  const c = ctx({ titre: "secretaire" });
  c.BUREAU_MEMBRES = { a: { nom: "Zoé" }, b: { nom: "Ali" } };
  assert.deepEqual(j(c.bureauListePresents({ presents: { a: true, b: true, c: false } }, true)), ["Ali", "Zoé"]);
  assert.deepEqual(j(c.bureauListePresents({ presents: { a: true, c: false } }, false)), ["Membre du bureau"]);
  c.BUREAU_REUNION = { date: "2020-01-01" };
  assert.equal(c.bureauReunion(), null); assert.ok(c.bureauCrAFaire());
  c.BUREAU_CR = [{ id: "cr_1", date: "2020-01-01" }]; assert.equal(c.bureauCrAFaire(), null);
  c.BUREAU_CR = []; c.ASMB_USER.titre = "tresorier"; assert.equal(c.bureauCrAFaire(), null);
});
test("membres du bureau : dirigeant, compte Bureau, coach avec un titre", () => {
  const c = ctx(), e = (roles, titre) => c.bureauEst({ roles, titre });
  assert.deepEqual([e(["dirigeant"]), e(["bureau"]), e(["coach"], "tresorier"), e(["coach"]), e(["parent"], "tresorier")], [true, true, true, false, false]);
});
test("suppression d'un club : toutes ses collections sont effacées", () => {
  const lire = (f) => readFileSync(new URL("../../" + f, import.meta.url), "utf8");
  const r = lire("firestore.rules"), ici = [...r.slice(r.indexOf("match /clubs/{clubId}")).matchAll(/^      match \/(\w+)\/\{/gm)].map((m) => m[1]);
  const liste = /CLUB_SOUS_COLLECTIONS=\[([\s\S]*?)\]/.exec(lire("js/20b-plateforme.js"))[1];
  assert.deepEqual([...new Set(ici)].filter((c) => !["channels", "dms"].includes(c) && !liste.includes('"' + c + '"')), []); // ces deux-là : purgeCanaux()
});
