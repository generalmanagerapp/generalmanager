// Accueil du bénévole (js/19f) : horaires, places libérées, outils réservés à la bonne mission.
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const j = (x) => JSON.parse(JSON.stringify(x));
const ctx = (ev = []) => charger(["js/01-config.js", "js/14g-benevoles.js", "js/14v-benevole-espace.js", "js/19f-accueil-benevole.js"], { getEvents: () => ev, ASMB_USER: { uid: "u1" }, eventTypeLabel: () => "" });

test("horaires : ceux de la mission, sinon ceux de l'événement coupés au bon endroit", () => {
  const c = ctx();
  assert.deepEqual(j(c.benHoraires({ heure: "15h00 - 16h45" }, {})), { debut: "15h00", fin: "16h45" });
  assert.deepEqual(j(c.benHoraires({ heure: "15h00 - 16h45" }, { heure: "13h30", fin: "18h" })), { debut: "13h30", fin: "18h" });
  assert.equal(c.benPlage({ heure: "15h00" }, { heure: "13h30" }), "13h30");
  assert.equal(c.benHeureIn("9h"), "09:00"); assert.equal(c.benHeureOut("09:05"), "9h05"); assert.equal(c.benHeureIn("?"), "");
});
test("une place dont le bénévole ne vient plus redevient libre", () => {
  const c = ctx(), e = { appel: { postes: { Buvette: 2 } }, benevoles: [{ poste: "Buvette", uid: "a", absent: true }, { poste: "Buvette", uid: "b" }] };
  assert.equal(c.benevAppelPlaces(e)[0].reste, 1);
  assert.equal(c.benPresents(e.benevoles).length, 1);
});
test("caisse et scanner : seulement avec la mission qui va avec", () => {
  const c = ctx(), x = (poste, absent) => ({ e: { id: "e" }, m: { id: poste, poste, absent } });
  assert.equal(c.benevOutilOk("caisse", [x("Buvette")]), true);
  assert.equal(c.benevOutilOk("caisse", [x("Arbitrage"), x("Chronométreur")]), false);
  assert.equal(c.benevOutilOk("caisse", [x("Buvette", true)]), false);
  assert.equal(c.benevOutilOk("scan", [x("Accueil")]), true);
});
test("plusieurs missions le même jour : 9h avant 13h30", () => {
  const d = new Date(Date.now() + 2 * 86400000).toLocaleDateString("sv-SE");
  const c = ctx([{ id: "e", date: d, heure: "15h00", benevoles: [{ id: "1", poste: "Buvette", uid: "u1", heure: "13h30" }, { id: "2", poste: "Accueil", uid: "u1", heure: "9h00" }] }]);
  assert.deepEqual(j(c.benevMesMissions().map((x) => x.m.id)), ["2", "1"]);
  assert.deepEqual(j(c.benMesMissions().map((x) => x.m.id)), ["2", "1"]);
});
