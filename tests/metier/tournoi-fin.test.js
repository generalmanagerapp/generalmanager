// Bilan de fin de journée et écran du speaker (js/14yc-tournoi-fin.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/18-auth.js", "js/14e-tournoi.js", "js/14f-tournoi-jourj.js", "js/14yc-tournoi-fin.js"]);
const equipes = [
  { id: "a", nom: "Alpha", cat: "U13", joueurs: [{ n: "4", p: "Léa" }, { n: "9", p: "Tom" }] },
  { id: "b", nom: "Beta <i>", cat: "U13", joueurs: [] }, { id: "c", nom: "Gamma", cat: "U13" }, { id: "d", nom: "Delta", cat: "U13" },
];
const cfg = (extra = {}) => ({
  equipes, points: null, typesTerrains: ["int"], sponsors: { on: true, items: [{ nom: "Boulangerie <b>Dupont</b>" }, { nom: "Garage Martin" }] },
  poules: { U13: [{ nom: "A", equipes: ["a", "b"] }, { nom: "B", equipes: ["c", "d"] }] },
  matchs: [
    { id: "m1", cat: "U13", phase: "poule", poule: "A", label: "Poule A", terrain: 1, debut: "10:00", a: "a", b: "b" },
    { id: "m2", cat: "U13", phase: "poule", poule: "B", label: "Poule B", terrain: 1, debut: "10:30", a: "c", b: "d" },
    { id: "m3", cat: "U13", phase: "finale", label: "Finale", terrain: 1, debut: "11:30", a: null, b: null, aRef: { r: "rang", rang: 1, poule: "A" }, bRef: { r: "rang", rang: 1, poule: "B" } },
  ], ...extra,
});
const R = (sa, sb, statut = "termine", forfait = "") => ({ sa, sb, statut, forfait });

describe("Bilan de la journée", () => {
  it("chiffres : matchs joués, points marqués (hors forfaits), forfaits", () => {
    const b = J(c.trnBilanDonnees(cfg(), { m1: R(12, 8), m2: R(20, 0, "termine", "d") }, {}));
    assert.equal(b.equipes, 4); assert.equal(b.matchsTotal, 3); assert.equal(b.matchsJoues, 2); assert.equal(b.points, 20); assert.equal(b.forfaits, 1);
  });
  it("classement de poule et vainqueur de la finale (équipes qualifiées résolues)", () => {
    const res = { m1: R(12, 8), m2: R(9, 7), m3: R(15, 11) };
    const b = J(c.trnBilanDonnees(cfg(), res, { m3: { a: "a", b: "c" } }));
    assert.equal(b.parCat[0].fini, true);
    assert.deepEqual(b.parCat[0].podium.map((x) => x.nom), ["Alpha", "Gamma"]);
    assert.equal(b.parCat[0].poules[0].lignes[0].nom, "Alpha");
    assert.deepEqual(b.partenaires.length, 2);
  });
  it("catégorie pas finie : pas de vainqueur", () => {
    const b = J(c.trnBilanDonnees(cfg(), { m1: R(12, 8) }, {}));
    assert.equal(b.parCat[0].fini, false); assert.deepEqual(b.parCat[0].podium, []);
  });
});

describe("Écran du speaker", () => {
  const html = (res) => c.trnSpeakerHtml({ c: cfg(), res, resolus: {} });
  it("prochains matchs avec les joueurs, partenaires à citer", () => {
    const h = html({ m2: R(12, 8) });
    assert.match(h, /À suivre/); assert.match(h, /4 Léa, 9 Tom/); assert.match(h, /Derniers résultats/); assert.match(h, /Partenaires à citer/); assert.match(h, /Garage Martin/);
  });
  it("sécurité : noms d'équipes et de partenaires échappés", () => {
    const h = html({});
    assert.doesNotMatch(h, /<i>/); assert.doesNotMatch(h, /<b>Dupont/); assert.match(h, /&lt;i&gt;/);
  });
  it("sans partenaire réglé : message d'aide", () => {
    const h = c.trnSpeakerHtml({ c: cfg({ sponsors: { on: false, items: [] } }), res: {}, resolus: {} });
    assert.match(h, /Aucun partenaire réglé/);
  });
});

describe("Annonce du grand écran", () => {
  it("texte coupé à 140 caractères, 30 s par défaut ; vide = retirer", async () => {
    const a = J(await c.trnAnnoncer("e1", "x".repeat(300)));
    assert.equal(a.texte.length, 140); assert.ok(Math.abs(a.jusqua - a.le - 30000) < 50);   // deux lectures de l'heure : 1 ms d'écart possible
    assert.equal(await c.trnAnnoncer("e1", "   "), null);
  });
  it("la voix n'est demandée que si on dit true (jamais par un autre type de valeur)", async () => {
    assert.equal((await c.trnAnnoncer("e1", "Pause", 30, true)).voix, true);
    assert.equal((await c.trnAnnoncer("e1", "Pause", 30)).voix, false);
    assert.equal((await c.trnAnnoncer("e1", "Pause", 30, "oui")).voix, false);
  });
});
