// Tournoi : prévision de la journée et leviers (js/14ye-tournoi-prevision.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/14e-tournoi.js", "js/14ye-tournoi-prevision.js"]);
const eq = (n, cat) => Array.from({ length: n }, (_, i) => ({ id: cat + i, nom: "E" + i, club: "C" + i, cat }));
const cfg = (o = {}) => c.trnCfg({ trn: Object.assign({ equipes: [...eq(8, "U18"), ...eq(5, "U13")], terrains: 2, debut: "09:00", fin: "18:00", battement: 5, cats: { U18: { nbPoules: 2, suite: "demis", duree: 10 }, U13: { nbPoules: 1, suite: "finale", duree: 10 } } }, o) });
const fin = (m) => c.trnPrevision(c.trnPrevModifier(cfg(), m)).fin;
describe("Prévision de la journée", () => {
  it("la prévision est exactement le planning généré ensuite", () => {
    const p = J(c.trnPrevision(cfg())), g = c.trnGenerer(cfg());
    assert.equal(p.finTxt, g.finReelle); assert.equal(p.matchs, g.matchs.length); assert.deepEqual([p.min, p.max], [3, 4]); assert.equal(p.cats.length, 2);
  });
  it("leviers : un terrain de plus finit plus tôt, des matchs plus longs ou un concours plus tard", () => {
    const b = fin({});
    assert.ok(fin({ terrains: 3 }) < b); assert.ok(fin({ duree: 2 }) > b); assert.ok(fin({ battement: 3 }) < b); assert.ok(fin({ concours: 1 }) >= b + 15);
    assert.ok(fin({ poules: { U18: 1 } }) > b);
  });
  it("changer le nombre de poules garde une suite possible", () => {
    const n = c.trnPrevModifier(cfg(), { poules: { U18: 3 } }); assert.equal(n.cats.U18.suite, "aucune");
    assert.equal(c.trnPrevModifier(cfg(), { poules: { U18: 1 } }).cats.U18.suite, "demis");
  });
  it("les réglages d'origine ne sont pas modifiés", () => { const a = cfg(), av = JSON.stringify(a); c.trnPrevModifier(a, { terrains: 4, duree: 3, concours: 2, poules: { U18: 1 } }); assert.equal(JSON.stringify(a), av); });
  it("moins de 2 équipes : pas de prévision", () => { assert.equal(c.trnPrevision(cfg({ equipes: eq(1, "U9") })), null); });
  it("inscriptions closes seulement après la date limite", () => {
    const x = cfg({ inscr: { ouvert: true, cats: ["U18"], limite: "2026-12-10" } });
    assert.equal(c.trnPrevisionClos(x, new Date("2026-12-10T20:00:00").getTime()), false); assert.equal(c.trnPrevisionClos(x, new Date("2026-12-11T08:00:00").getTime()), true);
  });
});
