// Plateau baby : répartition en groupes et tournante des ateliers (js/14xb-plateau-groupes.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/14xb-plateau-groupes.js"], { authEsc: (x) => x });
const liste = [
  { _id: "A", club: "ASMB", enfants: [{ p: "Léo", a: 2020 }, { p: "Ana", a: 2020 }, { p: "Tom", a: 2021 }, { p: "Zoé", a: 2021 }] },
  { _id: "B", club: "Voisin", enfants: [{ p: "Max", a: 2020 }, { p: "Lou", a: 2021 }, { p: "Noé", a: 2021 }] },
];

describe("Plateau baby : groupes", () => {
  it("liste les enfants inscrits et ceux ajoutés sur place", () => {
    const e = c.pgEnfants(liste, [{ cle: "x1", p: "Sam", a: 2020, club: "" }]);
    assert.equal(e.length, 8); assert.equal(e[0].cle, "A#0"); assert.equal(e[7].surPlace, true);
  });
  it("répartit tout le monde une fois, groupes équilibrés, clubs mélangés", () => {
    const e = JSON.parse(JSON.stringify(c.pgEnfants(liste, []))), g = JSON.parse(JSON.stringify(c.pgRepartir(e, 3)));
    assert.equal(g.length, 3);
    assert.deepEqual(g.flat().sort(), e.map((x) => x.cle).sort());
    const tailles = g.map((x) => x.length); assert.ok(Math.max(...tailles) - Math.min(...tailles) <= 1);
    const club = (k) => k.split("#")[0];
    assert.ok(g.filter((x) => x.length > 1).every((x) => new Set(x.map(club)).size > 1), "chaque groupe mélange les clubs");
  });
  it("tournante : chaque groupe passe une fois par atelier, jamais deux groupes au même atelier", () => {
    const r = JSON.parse(JSON.stringify(c.pgTournante(3, 3, "10:00", 10, 2)));
    assert.equal(r.length, 3); assert.equal(r[0].debut, "10:00"); assert.equal(r[1].debut, "10:12"); assert.equal(r[2].fin, "10:34");
    for (let g = 0; g < 3; g++) assert.deepEqual(r.map((x) => x.par[g]).sort(), [0, 1, 2]);
    r.forEach((x) => assert.equal(new Set(x.par).size, 3));
  });
  it("plus de groupes que d'ateliers : des pauses, chaque atelier vu une fois", () => {
    const r = JSON.parse(JSON.stringify(c.pgTournante(4, 2, "09:30", 8, 0)));
    assert.equal(r.length, 4);
    for (let g = 0; g < 4; g++) { const v = r.map((x) => x.par[g]); assert.deepEqual(v.filter((a) => a >= 0).sort(), [0, 1]); }
    r.forEach((x) => { const a = x.par.filter((v) => v >= 0); assert.equal(new Set(a).size, a.length); });
  });
});
