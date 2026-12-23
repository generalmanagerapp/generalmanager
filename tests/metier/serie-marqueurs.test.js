// Meilleurs marqueurs de la saison et partenaires des 3x3 Series (js/17f).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFileSync } from "node:fs";

const ctx = vm.createContext({ window: {}, trnGenreCat: (c) => (/ F$/.test(c) ? "F" : / M$/.test(c) ? "M" : "") });
vm.runInContext(readFileSync(new URL("../../js/17f-serie-3x3.js", import.meta.url), "utf8"), ctx);
const net = (x) => JSON.parse(JSON.stringify(x));

const serie = { equipes: [{ id: "a", nom: "Les Aigles", genre: "F" }, { id: "b", nom: "Les Bisons", genre: "F" }], stops: [{ id: "s1", eventId: "e1" }, { id: "s2", eventId: "e2" }], resultats: {} };
const trn = {
  equipes: [{ id: "q1", nom: "les aigles", cat: "U18 F", joueurs: [{ n: "7", p: "Léa" }] }, { id: "q2", nom: "Inconnue", cat: "U18 F", joueurs: [{ n: "4", p: "Zoé" }] }],
  matchs: [{ id: "m1", a: "q1", b: "q2" }, { id: "m2", a: "q2", b: "q1" }],
  cote: (m, k) => m[k],
  feuilles: { m1: { a: { 7: { p: 6 }, "?": { p: 3 } }, b: { 4: { p: 9 } } }, m2: { b: { 7: { p: 4 } } } },
};

describe("marqueurs de la saison", () => {
  it("cumule les points des seules équipes du classement, prénom seul", () => {
    assert.deepEqual(net(ctx.serieMarqueursStop(serie, { a: 1 }, trn)), [{ eq: "a", n: "7", p: "Léa", pts: 10, m: 2 }]);
  });
  it("additionne d'un stop à l'autre même si le numéro change", () => {
    const s = { ...serie, resultats: { s1: { marq: [{ eq: "a", n: "7", p: "Léa", pts: 10, m: 2 }] }, s2: { marq: [{ eq: "a", n: "9", p: "léa", pts: 5, m: 1 }, { eq: "b", n: "4", p: "Inès", pts: 20, m: 2 }] } } };
    const l = net(ctx.serieMarqueurs(s, "F"));
    assert.deepEqual(l.map((x) => [x.p, x.pts, x.m]), [["Inès", 20, 2], ["Léa", 15, 3]]);
    assert.deepEqual(net(ctx.serieMarqueurs(s, "M")), []);
  });
});

describe("partenaires", () => {
  const ev = (id, noms, on = true) => ({ id, trn: { sponsors: { on, items: noms.map((nom) => ({ nom, logo: "" })) } } });
  it("aucun, puis sans doublon sur tous les stops", () => {
    assert.deepEqual(net(ctx.serieSponsors(serie, [ev("e1", ["A"], false)])), []);
    assert.deepEqual(net(ctx.serieSponsors(serie, [ev("e1", ["Boulangerie"]), ev("e2", ["boulangerie", "Garage"])])).map((x) => x.nom), ["Boulangerie", "Garage"]);
  });
  it("image d'un stop : ses partenaires à lui", () => {
    assert.deepEqual(net(ctx.serieSponsors(serie, [ev("e1", ["A"]), ev("e2", ["B"])], "s2")).map((x) => x.nom), ["B"]);
  });
  it("un logo qui n'est pas une image embarquée est ignoré", () => {
    const e = { id: "e1", trn: { sponsors: { on: true, items: [{ nom: "X", logo: "https://exemple.test/x.png" }] } } };
    assert.equal(ctx.serieSponsors(serie, [e])[0].logo, "");
  });
});
