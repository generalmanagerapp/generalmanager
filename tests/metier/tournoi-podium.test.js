// Classement final (trnPodium) : places d'après les matchs de classement, et copie identique dans tournoi/index.html.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { charger } from "./contexte.js";

const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/14f-tournoi-jourj.js"]);
const eqDe = (m, k) => m[k];
const M = (id, label, a, b, phase = "finale") => ({ id, cat: "U13", phase, label, a, b });
const R = (sa, sb, statut = "termine") => ({ sa, sb, statut });

describe("Classement final d'une catégorie", () => {
  it("finale = places 1-2, petite finale = 3-4, match pour la 5e place = 5-6", () => {
    const ms = [M("f", "Finale", "a", "b"), M("pf", "Petite finale", "c", "d"), M("m5", "Match pour la 5e place", "e", "g")];
    const p = J(c.trnPodium(ms, { f: R(10, 8), pf: R(5, 9), m5: R(7, 6) }, "U13", eqDe));
    assert.deepEqual(p, [{ rang: 1, id: "a" }, { rang: 2, id: "b" }, { rang: 3, id: "d" }, { rang: 4, id: "c" }, { rang: 5, id: "e" }, { rang: 6, id: "g" }]);
  });
  it("rien tant que le match n'est pas clôturé, ni en cas d'égalité, ni si une équipe n'est pas connue", () => {
    const ms = [M("f", "Finale", "a", "b")];
    assert.deepEqual(J(c.trnPodium(ms, { f: R(3, 1, "encours") }, "U13", eqDe)), []);
    assert.deepEqual(J(c.trnPodium(ms, { f: R(4, 4) }, "U13", eqDe)), []);
    assert.deepEqual(J(c.trnPodium([M("f", "Finale", "a", null)], { f: R(4, 1) }, "U13", eqDe)), []);
  });
  it("ne mélange pas les catégories ; demi-finales et poules ne classent pas", () => {
    const ms = [M("f", "Finale", "a", "b"), { id: "g", cat: "U15", phase: "finale", label: "Finale", a: "x", b: "y" }, M("d", "Demi-finale 1", "a", "c"), M("p", "Poule A", "a", "b", "poule")];
    const p = J(c.trnPodium(ms, { f: R(2, 1), g: R(5, 4), d: R(9, 1), p: R(9, 1) }, "U13", eqDe));
    assert.deepEqual(p.map((x) => x.id), ["a", "b"]);
  });
  it("catégorie terminée : tous les matchs clôturés", () => {
    const ms = [M("f", "Finale", "a", "b"), M("p", "Poule A", "a", "b", "poule")];
    assert.equal(c.trnCatTerminee(ms, { f: R(2, 1), p: R(1, 0) }, "U13"), true);
    assert.equal(c.trnCatTerminee(ms, { f: R(2, 1) }, "U13"), false);
    assert.equal(c.trnCatTerminee([], {}, ""), false);
  });
  it("la copie de tournoi/index.html est identique à celle de js/14f-tournoi-jourj.js", () => {
    const src = fs.readFileSync(new URL("../../js/14f-tournoi-jourj.js", import.meta.url), "utf8");
    const page = fs.readFileSync(new URL("../../tournoi/index.html", import.meta.url), "utf8");
    for (const nom of ["trnPodium", "trnCatTerminee"]) {
      const prend = (t) => { const i = t.indexOf("function " + nom + "("); let n = 0, j = t.indexOf("{", i); const d = j; for (; j < t.length; j++) { if (t[j] === "{") n++; else if (t[j] === "}" && --n === 0) break; } return t.slice(i, j + 1).replace(/\s+/g, " ").trim(); };
      assert.equal(prend(page), prend(src), nom);
    }
  });
});
