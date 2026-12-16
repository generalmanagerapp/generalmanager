// Tournoi : répartition des joueurs inscrits dans les équipes (js/14i-tournoi-joueurs.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/14i-tournoi-joueurs.js"], { authEsc: (x) => x });
c.CURRENT_CLUB = { name: "ASMB" };
c.clubLabel = () => "ASMB";

const eq = [
  { id: "a", nom: "ASMB 1", club: "ASMB", cat: "U9 F" },
  { id: "b", nom: "ASMB 2", club: "ASMB", cat: "U9 M" },
  { id: "c", nom: "ASMB 3", club: "ASMB", cat: "U11" },
  { id: "d", nom: "ASMB 4", club: "ASMB", cat: "U11" },
  { id: "x", nom: "Andrézieux", club: "ABC", cat: "U11", source: "lien" },
];

describe("Répartition des joueurs du tournoi", () => {
  it("reconnaît catégorie et genre d'une équipe", () => {
    assert.equal(c.trnRepEquipeCat({ cat: "U11 F" }), "U11");
    assert.equal(c.trnRepEquipeGenre({ cat: "U11 F" }), "F");
    assert.equal(c.trnRepEquipeGenre({ cat: "U9", nom: "ASMB garçons" }), "M");
    assert.equal(c.trnRepEquipeGenre({ cat: "U9 mixte" }), null);
    assert.equal(c.trnRepEquipeGenre({ cat: "U11", nom: "ASMB 1" }), null);
  });
  it("ne garde que les équipes du club", () => {
    assert.deepEqual([...c.trnRepNosEquipes(eq)].map((q) => q.id), ["a", "b", "c", "d"]);
  });
  it("place chaque enfant dans une équipe de sa catégorie et de son genre, en équilibrant", () => {
    const enfants = [
      { id: "1", cat: "U9", genre: "F", prenom: "Inès" },
      { id: "2", cat: "U9", genre: "M", prenom: "Lucas" },
      { id: "3", cat: "U11", genre: "M", prenom: "Adam" },
      { id: "4", cat: "U11", genre: "F", prenom: "Jade" },
      { id: "5", cat: "U11", genre: "M", prenom: "Yanis" },
      { id: "6", cat: "U13", genre: "M", prenom: "Noé" },
    ];
    const r = c.trnRepAuto(enfants, c.trnRepNosEquipes(eq), {});
    assert.equal(r["1"], "a");
    assert.equal(r["2"], "b");
    assert.notEqual(r["3"], r["4"]);
    assert.ok(["c", "d"].includes(r["5"]));
    assert.equal(r["6"], undefined);
  });
  it("garde les choix déjà faits", () => {
    const r = c.trnRepAuto([{ id: "1", cat: "U11", genre: "M", prenom: "Adam" }], eq.slice(0, 4), { "1": "d" });
    assert.equal(r["1"], "d");
  });
  it("met les prénoms sur les équipes (initiale si doublon), sans toucher aux joueurs saisis à la main", () => {
    const inscrits = [
      { _id: "T1", prenom: "Lucas", nom: "Durand" },
      { _id: "T2", prenom: "Lucas", nom: "Martin" },
      { _id: "T3", prenom: "Jade", nom: "Petit" },
    ];
    const equipes = [{ id: "c", nom: "ASMB 3", cat: "U11", joueurs: [{ n: "7", p: "Sam" }] }, { id: "d", nom: "ASMB 4", cat: "U11" }];
    let out = c.trnRepAppliquer(equipes, { T1: "c", T2: "c", T3: "d" }, inscrits);
    assert.deepEqual([...out[0].joueurs].map((j) => j.p), ["Sam", "Lucas D.", "Lucas M."]);
    assert.deepEqual([...out[1].joueurs].map((j) => j.p), ["Jade"]);
    out = c.trnRepAppliquer(out, { T3: "c" }, inscrits);
    assert.deepEqual([...out[0].joueurs].map((j) => j.p), ["Sam", "Jade"]);
    assert.equal(out[1].joueurs.length, 0);
  });
  it("texte WhatsApp : prénoms seulement", () => {
    const t = c.trnRepTexte({ titre: "Tournoi de l'amitié" }, eq.slice(0, 2), { T1: "a" }, [{ _id: "T1", prenom: "Inès", nom: "Roche" }]);
    assert.match(t, /\*ASMB 1\* \(1\)\nInès/);
    assert.doesNotMatch(t, /Roche/);
  });
});

describe("Nombre minimum de joueurs (inscription d'équipe par le lien)", () => {
  it("3x3 : 3 ; U9 à U11 : 4 ; au-dessus : 5", () => {
    assert.equal(c.trnJoueursMax("3x3", ""), 4);
    assert.equal(c.trnJoueursMax("U15 M", "3X3 TOURNAMENT"), 4);
    assert.equal(c.trnJoueursMax("U13 M", "Tournoi de Noël"), 15);
    assert.equal(c.trnJoueursMin("U15 M", "3X3 TOURNAMENT"), 3);
    assert.equal(c.trnJoueursMin("U9", "Tournoi de l'amitié"), 4);
    assert.equal(c.trnJoueursMin("U11 F", "Tournoi de Noël"), 4);
    assert.equal(c.trnJoueursMin("U13 M", "Tournoi de Noël"), 5);
    assert.equal(c.trnJoueursMin("Seniors F", ""), 5);
  });
  it("ne compte que les joueurs avec un prénom", () => {
    assert.equal(c.trnJoueursCompte([{ n: "4", p: "Léo" }, { n: "5", p: "" }, { n: "", p: "Inès" }]), 2);
  });
});
