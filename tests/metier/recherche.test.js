// Recherche (js/09d) : noms mal écrits, dernières recherches, qui peut chercher, à qui on peut écrire.
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

function app() {
  const c = charger(["js/09d-recherche.js"]);
  c.CURRENT_CLUB_ID = "asmb";
  c.rechEtat = { q: "", sel: 0, items: [], comptes: {}, index: ["Mohammed Benali", "Yassine Kaci", "Sophie Martin", "Lucas Petit", "Louis Morel", "Facture 2024"].map((t) => ({ grp: "licences", titre: t })) };
  return c;
}
const titres = (c, q) => Array.from(c.rechTrouver(q), (x) => x.titre);

test("un nom écrit autrement est trouvé", () => {
  const c = app();
  assert.deepStrictEqual(titres(c, "Mohamed"), ["Mohammed Benali"]);
  assert.deepStrictEqual(titres(c, "yacine"), ["Yassine Kaci"]);
  assert.deepStrictEqual(titres(c, "sofie"), ["Sophie Martin"]);
  assert.deepStrictEqual(titres(c, "benali mohamed"), ["Mohammed Benali"]);
  assert.deepStrictEqual(titres(c, "lucsa"), ["Lucas Petit"]);
});
test("pas de devinette sur un nombre ni un mot court, l'exact reste seul", () => {
  const c = app();
  assert.deepStrictEqual(titres(c, "2025"), []);
  assert.deepStrictEqual(titres(c, "lui"), []);
  assert.deepStrictEqual(titres(c, "lucas"), ["Lucas Petit"]);
});
test("dernières recherches : sans doublon, 8 au plus, effaçables, par club", () => {
  const c = app(); c.rechPeindre = () => {};
  for (let i = 0; i < 10; i++) c.rechRecentAjouter("nom " + i);
  c.rechRecentAjouter("NOM 5");
  assert.strictEqual(c.rechRecents().length, 8);
  assert.strictEqual(c.rechRecents()[0], "NOM 5");
  c.rechRecentOter(0);
  assert.strictEqual(c.rechRecents().length, 7);
  c.CURRENT_CLUB_ID = "autre";
  assert.strictEqual(c.rechRecents().length, 0);
  c.CURRENT_CLUB_ID = "asmb"; c.rechRecentsVider();
  assert.strictEqual(c.rechRecents().length, 0);
});
test("écrire : pas de SMS sur un fixe, message dans l'appli seulement avec un compte", () => {
  const c = app(); c.isStaffUser = () => true; c.ASMB_USER = { uid: "moi" };
  const t = (it) => Array.from(c.rechEcrireChoix(it), (x) => x.t);
  assert.deepStrictEqual(t({ titre: "A", tel: "04 77 00 00 00" }), []);
  assert.deepStrictEqual(t({ titre: "A", tel: "+33 6 12 34 56 78", mail: "a@b.fr" }), ["WhatsApp", "SMS", "E-mail"]);
  c.rechEtat.comptes["0612345678"] = { uid: "u1", label: "Parent" };
  assert.deepStrictEqual(t({ titre: "A", tel: "06 12 34 56 78" }), ["Message dans l'appli", "WhatsApp", "SMS"]);
  assert.deepStrictEqual(t({ titre: "moi", uid: "moi" }), []);
});
