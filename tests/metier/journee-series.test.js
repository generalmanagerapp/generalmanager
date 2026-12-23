// Journée type d'un stop 3x3 Series : quarts, U21 à 14h15, concours après les demies, filles et garçons en alternance.
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const g = charger(["js/14e-tournoi.js"], { fsWriteCollection() {} });
const equipes = (cats) => cats.flatMap((c, i) => Array.from({ length: 8 }, (_, k) => ({ id: i + "_" + k, nom: c + " " + (k + 1), cat: c })));
const stop = (cats, trn = {}) => ({ id: "1", type: "tournoi", f3: { role: "organise", serie: "se1", stop: "s1" }, trn: { equipes: equipes(cats), terrains: 2, battement: 3, ...trn } });
const TOUT = ["U18 F", "U18 M", "U21 F", "U21 M"];
const finales = (m) => m.label === "Finale" || m.label === "Petite finale";

test("journée type : horaires, concours après les demies, finales ensuite", () => {
  const c = g.trnCfg(stop(TOUT)), r = g.trnGenerer(c);
  assert.equal(c.battement, 2);
  assert.equal(c.cats["U21 F"].debut, "14:15");
  assert.equal(c.cats["U18 F"].suite, "quarts");
  assert.equal(r.matchs.length, 80);
  assert.equal(r.hors, 0);
  assert.equal(r.avert.length, 0);
  assert.equal(JSON.stringify(r.concours.map((k) => [k.id, k.debut, k.duree])), JSON.stringify([["tir", "12:36", 30], ["duel", "13:06", 20], ["tir2", "17:51", 30], ["duel2", "18:21", 20]]));
  for (const [age, debut] of [["U18", "13:26"], ["U21", "18:41"]]) {
    const f = r.matchs.filter((m) => m.cat.startsWith(age) && finales(m));
    assert.equal(f.map((m) => m.debut).sort()[0], debut);
  }
  assert.equal(r.finReelle, "19:03");
  assert.ok(r.matchs.every((m) => m.min === undefined));
});

test("journée type : un terrain filles, un terrain garçons, inversés au match suivant", () => {
  const r = g.trnGenerer(g.trnCfg(stop(TOUT)));
  const par = {};
  r.matchs.forEach((m) => { (par[m.debut] = par[m.debut] || []).push(m); });
  const slots = Object.keys(par).sort().map((h) => par[h].sort((a, b) => a.terrain - b.terrain).map((m) => m.cat.slice(-1)));
  assert.ok(slots.every((s) => s.length === 2 && s[0] !== s[1]), JSON.stringify(slots));
  for (let i = 1; i < 12; i++) assert.notEqual(slots[i][0], slots[i - 1][0]);
});

test("journée type : réglages enregistrés respectés, anciens tournois et tournois classiques inchangés", () => {
  const perso = g.trnCfg(stop(TOUT, { journee: 1, battement: 3, concours: [], alterne: false }));
  assert.equal(perso.battement, 3);
  assert.equal(perso.concours.length, 0);
  assert.equal(perso.alterne, false);
  const ancien = g.trnCfg(stop(TOUT, { matchs: [{ id: "x" }] }));
  assert.equal(ancien.journee, false);
  assert.equal(ancien.battement, 3);
  assert.equal(ancien.concours.length, 0);
  assert.equal(ancien.cats["U18 F"].suite, "demis");
  const classique = g.trnCfg({ id: "2", type: "tournoi", trn: { equipes: equipes(TOUT), terrains: 2 } });
  assert.equal(classique.journee, false);
  assert.equal(classique.battement, 5);
  assert.equal(classique.alterne, false);
});

test("journée type : un stop U18 seul a un 3 points et un 1 contre 1 sans précision d'âge", () => {
  const r = g.trnGenerer(g.trnCfg(stop(["U18 F", "U18 M"])));
  assert.equal(r.concours.map((k) => k.nom).join("|"), "Concours à 3 points|Concours 1 contre 1");
});

test("journée type à 7 équipes : 4 matchs de poule chacune, les U18 finissent avant les U21", () => {
  const e = stop(TOUT); e.trn.equipes = e.trn.equipes.filter((q) => !/ 8$/.test(q.nom));
  const r = g.trnGenerer(g.trnCfg(e)), nb = {};
  r.matchs.filter((m) => m.phase === "poule").forEach((m) => { nb[m.a] = (nb[m.a] || 0) + 1; nb[m.b] = (nb[m.b] || 0) + 1; });
  assert.equal(Object.keys(nb).length, 28);
  assert.ok(Object.values(nb).every((n) => n === 4), JSON.stringify(nb));
  assert.equal(r.hors, 0);
  assert.ok(r.matchs.filter((m) => m.cat.startsWith("U18")).every((m) => m.fin <= "14:15"));
  const classique = g.trnGenerer(g.trnCfg({ id: "2", type: "tournoi", trn: { equipes: equipes(["U13"]).slice(0, 7), terrains: 2 } }));
  assert.equal(classique.matchs.filter((m) => m.phase === "poule").length, 21);
});
