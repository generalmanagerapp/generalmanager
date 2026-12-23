import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const g = charger(["js/14e-tournoi.js"], { fsWriteCollection() {} });
const equipes = ["U18 F", "U21 M"].flatMap((c, j) => [0, 1].map(i => ({ id: "e" + j + i, nom: c + i, cat: c })));
const stop = (trn, date) => ({ id: "s", type: "tournoi", date: date || "2099-03-28", f3: { role: "organise", serie: "x" }, trn: Object.assign({ equipes }, trn) });
const h = c => [c.cats["U18 F"].debut || "", c.cats["U18 F"].fin || "", c.cats["U21 M"].debut || "", c.cats["U21 M"].fin || ""];

test("stop Series à venir : U18 9h00-13h50, U21 14h15-19h05 par défaut, même déjà réglé sans horaires", () => {
  assert.deepEqual(h(g.trnCfg(stop())), ["09:00", "13:50", "14:15", "19:05"]);
  assert.deepEqual(h(g.trnCfg(stop({ cats: { "U18 F": { duree: 10, debut: "", fin: "" } }, matchs: [{ id: "m" }] }))), ["09:00", "13:50", "14:15", "19:05"]);
});

test("horaires modifiés ou supprimés : ce qui est enregistré l'emporte", () => {
  const c = g.trnCfg(stop({ creneaux: { u18: { debut: "", fin: "" }, u21: { debut: "14:00", fin: "18:00" } } }));
  assert.deepEqual(h(c), ["", "", "14:00", "18:00"]);
});

test("ni les tournois classiques, ni les stops passés", () => {
  const classique = stop(); classique.f3 = null;
  assert.equal(g.trnCfg(classique).creneaux, null);
  assert.equal(g.trnCfg(stop({}, "2020-01-01")).creneaux, null);
});

test("événement noté à 10h00 : la journée commence quand même à l'horaire U18 (9h00)", () => {
  const e = stop(); e.heure = "10:00";
  assert.equal(g.trnCfg(e).debut, "09:00");
  e.f3 = null; assert.equal(g.trnCfg(e).debut, "10:00");
});
