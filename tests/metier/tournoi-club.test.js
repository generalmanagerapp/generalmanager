import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const c = vm.createContext({
  trnCatNiv: (k) => { const m = String(k || "").match(/U\s?(\d+)/i); return m ? { 9: 2, 11: 3, 13: 4, 15: 5 }[m[1]] : null; },
  trnGenreCat: (k) => (/ F$/.test(k) ? "F" : / M$/.test(k) ? "M" : ""),
});
vm.runInContext(fs.readFileSync(new URL("../../js/14yg-tournoi-club.js", import.meta.url), "utf8"), c);

test("réponses : limite le soir, 3 jours avant le premier jour concerné", () => {
  const l = new Date(c.tclubLimite({ U13: { d: "2027-04-18" }, U15: { d: "2027-04-17" } }, "2027-04-18"));
  assert.deepEqual([l.getMonth(), l.getDate(), l.getHours()], [3, 14, 23]);
  assert.equal(c.tclubLimite({}, "2027-04-18"), 0);
});
test("catégorie : la sienne, une en dessous (surclassement), sinon non", () => {
  assert.equal(c.tclubEcart({ cat: "U13" }, "U13"), 0);
  assert.equal(c.tclubEcart({ cat: "U11" }, "U13"), 1);
  assert.equal(c.tclubEcart({ cat: "U15" }, "U13"), -1);
  assert.equal(c.tclubEcart({ cat: "U13", genre: "M" }, "U13 F"), -1);
  const e = { trn: { club: { cats: { U13: {} }, dem: { p2: "U13" } } } };
  assert.equal(c.tclubCatDe(e, { id: "p1", cat: "U11" }), "");
  assert.equal(c.tclubCatDe(e, { id: "p2", cat: "U11" }), "U13");
  assert.equal(c.tclubCatDe(e, { id: "p3", cat: "U13" }), "U13");
});
