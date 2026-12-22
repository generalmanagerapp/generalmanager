// PV d'assemblée générale : texte type en jaune, reprise des présents et des votes, nettoyage, coupure des lignes.
import test from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/14z-ag.js", "js/14z-ag-pv-modele.js"]);
const E = { id: "a1", type: "ag", date: "2026-06-13", heure: "19h00 - 21h00", lieu: "Gymnase", ag: { quorumOn: true, membres: 40, quorum: 25, resolutions: [{ id: "r1", texte: "Approbation des comptes" }] } };
const cfg = c.agCfg(E);
const P = [{ _id: "p1", pouvoirs: ["A"] }, { _id: "p2", pouvoirs: [] }];
const bloc = (pv, id) => pv.blocs.find((b) => b.id === id);
const txt = (pv, id) => c.pvTexte(bloc(pv, id));

test("sans rien dans l'appli : texte type, tout en jaune", () => {
  const pv = c.pvActualiser(null, E, cfg, [], []);
  assert.equal(txt(pv, "ouv"), "La séance est ouverte le 13/06/2026 à 19h00, Gymnase.");
  assert.equal(txt(pv, "clo"), "La séance est levée à 21h00.");
  assert.match(txt(pv, "odj"), /3\. Approbation des comptes/);
  assert.equal(c.pvReste(pv), pv.blocs.length);
});

test("présents et votes repris de l'appli, sans jaune", () => {
  const pv = c.pvActualiser(null, E, cfg, P, [{ resId: "r1", presenceId: "p1", choix: "pour" }]);
  assert.equal(txt(pv, "presents"), "2 membres présents, 1 pouvoir, soit 3 voix. Quorum non atteint : 3 voix sur 10 nécessaires.");
  assert.equal(txt(pv, "res_r1"), "Approbation des comptes\nVote : 2 pour, 0 contre, 0 abstention. Adoptée.");
  assert.ok(bloc(pv, "presents").auto && !c.pvAVoir(bloc(pv, "presents")));
});

test("un texte corrigé n'est plus jamais remplacé, une rubrique retirée ne revient pas", () => {
  let pv = c.pvActualiser(null, E, cfg, [], []);
  c.pvSaisir(bloc(pv, "presents"), "12 présents.");
  pv.blocs = pv.blocs.filter((b) => b.id !== "elec"); pv.retires = ["elec"];
  pv = c.pvActualiser(pv, E, cfg, P, []);
  assert.equal(txt(pv, "presents"), "12 présents.");
  assert.equal(bloc(pv, "elec"), undefined);
});

test("hors ligne (présents illisibles) : les chiffres déjà repris restent", () => {
  let pv = c.pvActualiser(null, E, cfg, P, []);
  const avant = txt(pv, "presents");
  pv = c.pvActualiser(pv, E, cfg, null, null);
  assert.equal(txt(pv, "presents"), avant);
});

test("résolution retirée des réglages : son bloc part", () => {
  let pv = c.pvActualiser(null, E, cfg, [], []);
  pv = c.pvActualiser(pv, E, c.agCfg({ ag: {} }), [], []);
  assert.equal(bloc(pv, "res_r1"), undefined);
});

test("questions diverses vides : facultatif, rien à valider", () => {
  const pv = c.pvActualiser(null, E, cfg, [], []);
  c.pvSaisir(bloc(pv, "qd"), "");
  assert.equal(c.pvAVoir(bloc(pv, "qd")), false);
  c.pvSaisir(bloc(pv, "pres"), "");
  assert.equal(c.pvAVoir(bloc(pv, "pres")), true);
});

test("ce qui est enregistré est retypé : ni HTML ni valeurs inconnues", () => {
  const pv = c.pvNet({ police: "x", taille: 99, inter: 7, blocs: [{ id: "a\"><img>", t: "sec", al: "evil", runs: [{ x: "<b>", f: "nimporte", s: 500, onclick: 1 }] }, { id: "p", t: "pj", w: 900, ml: 50, n: 99 }] });
  assert.equal(pv.police, "times"); assert.equal(pv.taille, 11); assert.equal(pv.inter, 1.5);
  assert.equal(pv.blocs[0].id, "aimg"); assert.equal(pv.blocs[0].al, "");
  assert.deepEqual(JSON.parse(JSON.stringify(pv.blocs[0].runs)), [{ x: "<b>" }]);
  assert.equal(pv.blocs[1].w, 100); assert.equal(pv.blocs[1].ml, 0); assert.equal(pv.blocs[1].n, 20);
});

test("coupure des lignes : largeur respectée, mot trop long coupé, fin de paragraphe marquée", () => {
  const l = c.pvLignes([{ x: "un deux trois\nabcdefghijklmnop" }], 8, (t) => t.length);
  assert.deepEqual(JSON.parse(JSON.stringify(l.map((x) => [x.m.map((w) => w.x).join(""), x.fin]))),
    [["un deux", false], ["trois", true], ["abcdefgh", false], ["ijklmnop", true]]);
});

test("la police lue à l'écran redonne sa clé", () => {
  assert.equal(c.pvCleCss("\"PV playfair\", serif"), "playfair");
  assert.equal(c.pvCleCss("Arial, Helvetica, sans-serif"), "arial");
  assert.equal(c.pvCleCss("Comic Sans"), "");
});
