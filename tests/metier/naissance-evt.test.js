// Contrôle de la date de naissance des inscrits aux événements (1.78.0) — evtNaissanceVerif, js/14b-billetterie.js.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/11-admin.js", "js/14b-billetterie.js"]);
// Dates en heure locale (comme evtNaissanceVerif) : en UTC, le test se décalait d'un jour autour de minuit.
const loc = (d) => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const iso = (jours) => { const d = new Date(); d.setDate(d.getDate() + jours); return loc(d); };
const anneesAvant = (n) => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return loc(d); };

describe("Date de naissance d'un inscrit (evtNaissanceVerif)", () => {
  it("date vide ou mal formée : demandée", () => {
    assert.match(c.evtNaissanceVerif(""), /Indiquez/);
    assert.match(c.evtNaissanceVerif("04/05/2016"), /Indiquez/);
  });
  it("aujourd'hui, futur, date qui n'existe pas : refusées", () => {
    assert.match(c.evtNaissanceVerif(iso(0)), /futur/);
    assert.match(c.evtNaissanceVerif(iso(40)), /futur/);
    assert.match(c.evtNaissanceVerif("2016-02-31"), /n'existe pas/);
  });
  it("moins de 2 ans ou 111 ans et plus : refusées, 103 ans et 110 ans passent", () => {
    assert.match(c.evtNaissanceVerif(anneesAvant(0).slice(0, 4) + "-01-01"), /moins de 2 ans/);
    assert.match(c.evtNaissanceVerif(anneesAvant(111)), /plus de 110 ans/);
    assert.equal(c.evtNaissanceVerif(anneesAvant(103)), "");
    assert.equal(c.evtNaissanceVerif(anneesAvant(110)), "");
  });
  it("une date normale passe, avec ou sans catégorie cohérente", () => {
    const n = anneesAvant(10);
    assert.equal(c.evtNaissanceVerif(n), "");
    assert.equal(c.evtNaissanceVerif(n, c.categorieFromNaissance(n)), "");
  });
  it("une catégorie d'écart est tolérée (surclassement), deux ou plus sont refusées", () => {
    const n = anneesAvant(9); // U11 ou U9 selon la saison
    const cat = c.categorieFromNaissance(n);
    assert.equal(cat === "U9" || cat === "U11", true);
    assert.equal(c.evtNaissanceVerif(n, "U13"), cat === "U11" ? "" : "Avec cette date de naissance, la catégorie est U9, et vous avez choisi U13. Corrigez la date ou la catégorie.");
    assert.match(c.evtNaissanceVerif(n, "Senior"), /la catégorie est U\d+, et vous avez choisi Senior/);
    assert.match(c.evtNaissanceVerif(n, "Micro"), /vous avez choisi Micro/);
  });
  it("U17 compte comme U18, U7 comme Baby basket", () => {
    assert.equal(c.EVT_CAT_NIV.U17, c.EVT_CAT_NIV.U18);
    assert.equal(c.EVT_CAT_NIV.U7, c.EVT_CAT_NIV["Baby basket"]);
  });
});
