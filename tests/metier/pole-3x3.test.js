// Pôle 3x3 (js/17g-pole-3x3.js) et réglages 3x3 du moteur de tournoi (js/14e, js/14i).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { charger } from "./contexte.js";
const { trnRetardCalc } = createRequire(import.meta.url)("../../functions/trn-retard.js");
const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/18-auth.js", "js/14e-tournoi.js", "js/14f-tournoi-jourj.js", "js/14i-tournoi-joueurs.js", "js/17f-serie-3x3.js", "js/17g-pole-3x3.js"], { fsWriteCollection() {} });
const eqs = (l) => l.flatMap(([cat, n]) => Array.from({ length: n }, (_, i) => ({ id: cat + i, nom: cat + " " + i, club: cat + i, cat })));
const ev = (l, o = {}) => { const e = J(c.f3Tournoi(Object.assign({ titre: "Open", date: "2027-03-28", heure: "10:00", niveaux: ["U18", "Senior"], terrains: 3 }, o))); e.trn.equipes = eqs(l); return e; };
describe("Tournoi 3x3 organisé par le club", () => {
  it("événement complet : titre 3x3, à part du tournoi classique, inscription avec licence ou FIBA", () => {
    const e = ev([], { inscription: true, ids: true, genres: "fm", frais: "20", f3ter: "nimporte" });
    assert.equal(e.titre, "3x3 · Open"); assert.equal(e.type, "tournoi"); assert.equal(e.f3.role, "organise"); assert.equal(e.trn.f3ter, "");
    assert.deepEqual(e.trn.inscr.cats, ["U18 F", "U18 M", "Senior F", "Senior M"]); assert.ok(e.trn.inscr.ouvert && e.trn.inscr.ids && e.trn.inscr.frais === 20);
    assert.equal(c.f3Titre("Tournoi 3 x 3 été"), "Tournoi 3 x 3 été"); assert.equal(ev([], { niveaux: [], inscription: true }).trn.inscr.ouvert, false);
  });
  it("réglages 3x3 par défaut : 10 min, pas d'exclusion, demies ; un réglage du club n'est jamais écrasé", () => {
    const e = ev([["U18", 5], ["Senior", 3]]), k = c.trnCfg(e); assert.equal(c.trnConfCat(k, "U18").duree, 10); assert.equal(c.trnConfCat(k, "U18").fautes, 0); assert.equal(k.cats.U18.suite, "demis"); assert.equal(k.cats.Senior.suite, "finale");
    e.trn.cats = { U18: { duree: 8, suite: "aucune" } }; assert.equal(c.trnConfCat(c.trnCfg(e), "U18").duree, 8);
    assert.equal(c.trnConfCat(c.trnCfg({ trn: { equipes: eqs([["U18", 5]]) } }), "U18").duree, 20, "tournoi classique inchangé");
  });
  it("chacun ses terrains", () => {
    const g = J(c.trnGenerer(c.trnCfg(ev([["U18", 5], ["Senior", 4]], { f3ter: "separe" }))));
    assert.ok(g.matchs.every((m) => (m.cat === "U18" ? m.terrain <= 2 : m.terrain === 3)));
    assert.deepEqual(J(c.trnF3Terrains("separe", "U18", ["U18", "U21"], 4)), [], "un seul groupe : tous les terrains");
  });
  it("l'un après l'autre : le deuxième groupe attend la fin du premier, même après un recalcul ou un retard", () => {
    for (const ordre of ["junior", "senior"]) {
      const cfg = c.trnCfg(ev([["U18", 5], ["Senior", 4]], { f3ter: ordre })), g = J(c.trnGenerer(cfg)), un = ordre === "junior" ? "U18" : "Senior";
      const ok = (l) => assert.ok(Math.max(...l.filter((m) => m.cat === un).map((m) => c.trnMin(m.fin))) <= Math.min(...l.filter((m) => m.cat !== un).map((m) => c.trnMin(m.debut))), ordre);
      ok(g.matchs); ok(J(c.trnReplanifier(Object.assign({}, cfg, { matchs: g.matchs }), [g.matchs[0].id], "10:20")).matchs);
      const t0 = Date.now(), now = c.trnMin(g.matchs[0].fin) + 12, r = J(trnRetardCalc({ matchs: g.matchs, battement: 3 }, [{ matchId: g.matchs[0].id, statut: "encours", majLe: t0 }], now, t0)); ok(r.matchs);
    }
  });
  it("un règlement pour tous ou un par groupe", () => {
    assert.equal(c.f3Reglement("un", " A ", "J", "S"), "A"); assert.equal(c.f3Reglement("deux", "A", "J", "S"), "JUNIORS\nJ\n\nSENIORS\nS"); assert.ok(c.f3Reglement("deux", "", "x".repeat(5000), "y".repeat(5000)).length <= 4000);
  });
  it("équipes du club engagées : ajoutées une fois, mises à jour, retirées, les autres ne bougent pas", () => {
    const pl = [1, 2, 3, 4, 5].map((i) => ({ id: "p" + i, prenom: "P" + i, nom: "Secret", maillot: i })), q = [{ id: "e1", nom: "Nous", niveau: "U18" }], ext = [{ id: "x", nom: "Eux", cat: "Senior" }];
    const a = J(c.f3EquipesTournoi(ext, [{ id: "e1", convoq: ["p1", "p2", "p3"] }], q, pl, ["Senior", "U18 M"], "Club"));
    assert.equal(a.length, 2); assert.equal(a[1].cat, "U18 M"); assert.deepEqual(a[1].joueurs[0], { n: "1", p: "P1" }); assert.ok(!JSON.stringify(a).includes("Secret"));
    const b = J(c.f3EquipesTournoi(a, [{ id: "e1", convoq: ["p4", "p5", "p1"] }], q, pl, ["Senior", "U18 M"], "Club")); assert.equal(b.length, 2); assert.equal(b[1].id, a[1].id); assert.equal(b[1].joueurs[0].p, "P4");
    assert.deepEqual(J(c.f3EquipesTournoi(b, [], q, pl, [], "Club")), ext);
  });
});
describe("Licence FFBB ou profil FIBA", () => {
  const j = (o) => Object.assign({ n: "4", p: "Léo" }, o);
  it("l'un des deux suffit, un numéro farfelu est refusé", () => {
    assert.equal(c.trnIdsVerif([j({ l: "vt 123456" })]), ""); assert.equal(c.trnIdsVerif([j({ f: "https://play.fiba3x3.com/players/x" })]), "");
    assert.match(c.trnIdsVerif([j({})]), /Léo/); assert.match(c.trnIdsVerif([j({ l: "ABCDEFG", f: "Léo" })]), /vérifier/); assert.match(c.trnIdsVerif([j({ l: "12" })]), /vérifier/);
  });
  it("jamais dans l'événement ni sur la page : trnJoueursNet les retire", () => { assert.deepEqual(J(c.trnJoueursNet([j({ l: "VT123456", f: "Léo F" })])), [{ n: "4", p: "Léo" }]); });
  it("un changement du staff ne perd pas les numéros déjà reçus", () => {
    const r = J(c.trnIdsGarder([{ n: "9", p: "léo" }, { n: "5", p: "Neuf" }], [j({ l: "VT123456" }), { n: "5", p: "Tom", l: "VT999999" }])); assert.equal(r[0].l, "VT123456"); assert.equal(r[1].l, undefined);
  });
});
