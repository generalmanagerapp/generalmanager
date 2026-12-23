// Jours d'un stage : une seule modification par la famille (serveur), modifications libres du club (js/14b-jours.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { charger } from "./contexte.js";
const { changerJours } = createRequire(import.meta.url)("../../functions/evt-jours.js");
const J = (x) => JSON.parse(JSON.stringify(x));
const jrs = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"];
const page = (o = {}) => ({ parJour: true, jours: jrs, places: 2, nbJ: { "2026-12-28": 1, "2026-12-29": 1, "2026-12-30": 2 }, tarifs: [{ nom: "Ext", prix: 10, forfait: 35 }], actif: false, ...o });
const insc = (o = {}) => ({ statut: "inscrit", jours: jrs.slice(0, 2), tarifIdx: 0, montant: 20, paye: false, ...o });
const go = (jours, i = {}, p = {}, auj = "2026-12-24") => changerJours({ insc: insc(i), page: page(p), jours, auj });

test("famille : jours, prix et compteurs suivent, même inscriptions fermées", () => {
  const r = go([jrs[1], jrs[3]]);
  assert.deepEqual(r.insc, { jours: [jrs[1], jrs[3]], montant: 20, joursAvant: jrs.slice(0, 2) });
  assert.deepEqual(r.nbJ, { [jrs[0]]: 0, [jrs[1]]: 1, [jrs[2]]: 2, [jrs[3]]: 1 });
  assert.equal(go(jrs, {}, { places: 0 }).insc.montant, 35);
});
test("famille : une seule fois, et rien d'interdit ne passe", () => {
  assert.equal(go([jrs[3]], { joursModifLe: 1 }).erreur, "deja");
  assert.equal(go([jrs[0], jrs[2]]).erreur, "complet");
  assert.equal(go(jrs.slice(0, 2)).erreur, "identique");
  assert.equal(go(["2027-01-01"]).erreur, "jours");
  assert.equal(go([]).erreur, "jours");
  assert.equal(go(null).erreur, "jours");
  assert.equal(go([jrs[3]], { statut: "annule" }).erreur, "billet");
  assert.equal(go([jrs[3]], {}, {}, "2027-01-02").erreur, "fini");
  assert.equal(go([jrs[1]], {}, {}, "2026-12-29").erreur, "passe");
  assert.equal(go([jrs[0], jrs[3]], { presentJ: { [jrs[1]]: 5 } }, {}, "2026-12-29").erreur, "passe");
  assert.equal(go([jrs[0], jrs[3]], {}, {}, "2026-12-29").insc.jours.length, 2);
});
test("déjà payé : la somme encaissée est gardée pour régler la différence", () => {
  assert.equal(go([jrs[1]], { paye: true }).insc.regle, 20);
});
test("club : change les jours sans limite de places, la différence s'affiche puis disparaît", () => {
  const g = charger(["js/14b-billetterie.js", "js/14b-jours.js"], {});
  const c = J(g.evtjCalcul(insc({ paye: true, joursModifLe: 1 }), page(), [jrs[0], jrs[1], jrs[2]]));
  assert.deepEqual(c.insc, { jours: jrs.slice(0, 3), montant: 30, regle: 20 });
  assert.equal(c.nbJ[jrs[2]], 3);
  assert.equal(g.evtjEcart({ paye: true, montant: 30, regle: 20 }), 10);
  assert.equal(g.evtjEcart({ paye: true, montant: 30 }), 0);
  assert.equal(J(g.evtjCalcul({ ...insc({ paye: true }), ...c.insc }, page(), jrs.slice(0, 2))).insc.regle, null);
});
test("club : dirigeant et responsable de l'événement seulement", () => {
  const g = charger(["js/14b-billetterie.js", "js/14b-jours.js"], {});
  const p = (u) => { g.window.ASMB_USER = u; return g.evtjPeut({ responsableUid: "r1" }); };
  assert.deepEqual([p({ uid: "d", roles: ["dirigeant"] }), p({ uid: "r1", roles: ["coach"] }), p({ uid: "c2", roles: ["coach"] }), p({ roles: ["coach"] })], [true, true, false, false]);
});
