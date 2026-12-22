// Tournoi : équipes d'une phase finale choisies à la main (js/14yd-tournoi-finales.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js", "js/14yd-tournoi-finales.js"]);
const eqs = ["a", "b", "c", "d", "e"].map((id) => ({ id, nom: id.toUpperCase(), club: id, cat: "U18" }));
const g = J(c.trnMatchsCat("U18", eqs, { nbPoules: 1, suite: "demis", petiteFinale: true, duree: 10 }));
const poules = { U18: g.poules }, rang = { a: 1, b: 2, c: 3, d: 4, e: 5 };
const res = {}; g.matchs.filter((m) => m.phase === "poule").forEach((m) => { res[m.id] = { statut: "termine", sa: rang[m.a] < rang[m.b] ? 10 : 5, sb: rang[m.a] < rang[m.b] ? 5 : 10 }; });
const D1 = "U18|D1", D2 = "U18|D2", F = "U18|F", PF = "U18|PF";
const poser = (ms, st, id, a, b, r = res) => J(c.trnFinalesPoser(ms, poules, r, st, id, a, b));
const qui = (ms, id, r = res) => J(c.trnResoudre(ms, poules, r))[id];
describe("Équipes de phase finale choisies à la main", () => {
  it("départ automatique : 1-4 et 2-3", () => { assert.deepEqual(qui(g.matchs, D1), { a: "a", b: "d" }); assert.deepEqual(qui(g.matchs, D2), { a: "b", b: "c" }); });
  it("équipe non qualifiée qui prend une place : l'autre côté reste automatique, pas d'échange", () => {
    const p = poser(g.matchs, {}, D1, "a", "e");
    assert.deepEqual(qui(p.matchs, D1), { a: "a", b: "e" }); assert.equal(p.echanges.length, 0);
    assert.equal(p.matchs.find((m) => m.id === D1).a, null);
  });
  it("équipe déjà dans l'autre demie : échange, chacune ne joue qu'une fois", () => {
    const p = poser(g.matchs, {}, D1, "a", "c");
    assert.deepEqual(qui(p.matchs, D1), { a: "a", b: "c" }); assert.deepEqual(qui(p.matchs, D2), { a: "b", b: "d" });
  });
  it("double échange : les deux équipes viennent de l'autre demie", () => {
    const p = poser(g.matchs, {}, D1, "b", "c"), t = [qui(p.matchs, D1), qui(p.matchs, D2)].flatMap((x) => [x.a, x.b]).sort();
    assert.deepEqual(t, ["a", "b", "c", "d"]);
  });
  it("la suite suit : le vainqueur de la demie changée va en finale", () => {
    const p = poser(g.matchs, {}, D1, "a", "e"), r = { ...res, [D1]: { statut: "termine", sa: 3, sb: 9 }, [D2]: { statut: "termine", sa: 9, sb: 3 } };
    assert.deepEqual(qui(p.matchs, F, r), { a: "e", b: "b" }); assert.deepEqual(qui(p.matchs, PF, r), { a: "a", b: "c" });
  });
  it("finale et petite finale s'échangent", () => {
    const r = { ...res, [D1]: { statut: "termine", sa: 9, sb: 3 }, [D2]: { statut: "termine", sa: 9, sb: 3 } };
    const p = poser(g.matchs, { [D1]: "termine", [D2]: "termine" }, F, "a", "c", r);
    assert.deepEqual(qui(p.matchs, F, r), { a: "a", b: "c" }); assert.deepEqual(qui(p.matchs, PF, r), { a: "d", b: "b" });
  });
  it("refus : match commencé, même équipe, match de poule, autre demie commencée", () => {
    assert.ok(poser(g.matchs, { [D1]: "encours" }, D1, "a", "e").erreur); assert.ok(poser(g.matchs, {}, D1, "a", "a").erreur);
    assert.ok(poser(g.matchs, {}, g.matchs[0].id, "a", "e").erreur); assert.ok(poser(g.matchs, { [D2]: "encours" }, D1, "a", "c").erreur);
    assert.ok(poser(g.matchs, {}, D1, "a", "").erreur);
  });
  it("retour au calcul automatique", () => {
    const p = poser(g.matchs, {}, D1, "a", "e"); assert.deepEqual(qui(J(c.trnFinalesAutomatique(p.matchs, D1)), D1), { a: "a", b: "d" });
  });
});
