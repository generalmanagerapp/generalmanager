// 3x3 Series : 7 joueurs nommés, définitifs pour la saison (functions/trn-effectif.js) ; prix par catégorie (js/14fa).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { charger } from "./contexte.js";
const req = createRequire(import.meta.url);
const { effectifAjouter, effectifPlein, effectifMeme, effectifChange } = req("../../functions/trn-effectif.js");
const { trnDoublon } = req("../../functions/trn-doublon.js");
const J = (x) => JSON.parse(JSON.stringify(x));
const sept = ["Adam", "Yanis", "Rayan", "Ilyès", "Sami", "Nael", "Léo"].map((p, i) => ({ p, nf: "Nom" + "abcdefg"[i] }));

describe("Effectif de 7", () => {
  it("7 joueurs différents avec prénom et nom", () => {
    assert.equal(effectifPlein(sept), true);
    assert.equal(effectifPlein(sept.slice(0, 6)), false);
    assert.equal(effectifPlein([...sept.slice(0, 6), { p: "Léo" }]), false);
    assert.equal(effectifPlein([...sept.slice(0, 6), sept[0]]), false);
  });
  it("l'ordre et les accents ne comptent pas, un remplacement oui", () => {
    assert.equal(effectifMeme(sept, [...sept].reverse().map((j) => ({ p: j.p.toUpperCase(), nf: j.nf }))), true);
    const autre = [...sept.slice(0, 6), { p: "Noé", nf: "Autre" }];
    assert.equal(effectifMeme(sept, autre), false);
    assert.equal(effectifChange(autre, [{ equipeId: "q1", joueurs: sept }]), true);
    assert.equal(effectifChange(sept, [{ equipeId: "q1", joueurs: sept }]), false);
    assert.equal(effectifChange(autre, [{ joueurs: sept }]), false); // demande jamais acceptée : ne bloque pas
  });
  it("nom nettoyé, accord photo seulement si coché", () => {
    assert.deepEqual(effectifAjouter([{ n: "", p: "Adam" }], [{ nf: " <Benali> ", im: "oui" }]), [{ n: "", p: "Adam", nf: "Benali", im: false }]);
  });
  it("doublon : des prénoms courants ne suffisent plus quand les noms sont connus", () => {
    const f = { nom: "Loups", cat: "U18 M", tel: "0600000001", joueurs: sept }, autres = sept.map((j) => ({ p: j.p, nf: "Z" + j.nf }));
    assert.deepEqual(trnDoublon(f, [{ id: "a", nom: "Aigles", cat: "U18 M", tel: "0600000002", joueurs: autres }], []), {});
    assert.deepEqual(trnDoublon(f, [{ id: "a", nom: "Aigles", cat: "U18 M", tel: "0600000002", joueurs: [...sept.slice(0, 3), ...autres.slice(3)] }], []), { motif: "joueurs" });
  });
});
describe("Prix par catégorie", () => {
  const c = charger(["js/14e-tournoi.js", "js/14fa-inscription-equipe.js"]);
  it("prix commun ou prix de la catégorie, 0 = gratuit", () => {
    const cats = ["U18 F", "U18 M", "U21 M"], p = { fraisEquipe: 30, prixCat: J(c.trnPrixPublies({ "U21 M": "40", "U18 F": 0, Autre: 5, "U18 M": "" }, cats, 30)) };
    assert.deepEqual(p.prixCat, { "U18 F": 0, "U18 M": 30, "U21 M": 40 });
    assert.deepEqual(cats.map((k) => c.trnPrixDe(p, k)), [0, 30, 40]);
    assert.equal(c.trnPrixUnique(p, cats), false);
    assert.equal(c.trnPrixUnique({ fraisEquipe: 15 }, cats), true);
  });
});
describe("Mes raccourcis", () => {
  const c = charger(["js/20a-raccourcis.js"]), dispo = ["a", "b", "c", "d", "e", "f"], ch = (g, d = ["a", "b", "c"]) => J(c.raccChoix(g, dispo, d, "a"));
  it("choix gardé, ordre compris", () => assert.deepEqual(ch(["c", "a", "f"]), ["c", "a", "f"]));
  it("5 au plus, 3 au moins, jamais sans l'accueil", () => {
    assert.deepEqual(ch(["b", "c", "d", "e", "f"]), ["a", "b", "c", "d", "e"]);
    assert.deepEqual(ch(["b", "c", "d", "e", "f", "a"]), ["b", "c", "d", "e", "a"]);
    assert.deepEqual(ch(["a"]), ["a", "b", "c"]);
    assert.deepEqual(ch(["x", "x", "b"]), ["a", "b", "c"]);
    assert.deepEqual(ch(null), ["a", "b", "c"]);
    assert.deepEqual(J(c.raccChoix(["c", "d", "e", "f"], dispo, ["a", "b", "c"], ["a", "b"])), ["a", "b", "c", "d", "e"]);
  });
});
