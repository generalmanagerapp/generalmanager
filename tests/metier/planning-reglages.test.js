// Réglages du planning (js/12d-planning-reglages.js) : jours fériés, vacances, salle fermée, rendez-vous.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/01-config.js", "js/14q-tirage-table.js", "js/12d-planning-reglages.js"]);
const club = (r) => { c.window.CURRENT_CLUB = { planReglages: r }; };

describe("Jours fériés", () => {
  it("Pâques et les fêtes mobiles", () => {
    const f = c.planFeries(2027);
    assert.equal(f["2027-03-29"], "Lundi de Pâques");
    assert.equal(f["2027-05-06"], "Ascension");
    assert.equal(f["2027-05-17"], "Lundi de Pentecôte");
    assert.equal(f["2027-11-11"], "11 novembre");
  });
});

describe("Pas d'entraînement pendant les vacances", () => {
  it("vacances de Noël et jour férié sautés seulement si le réglage est coché", () => {
    club({ vacances: false, zone: "A" });
    assert.equal(c.planJourOff("2026-12-22"), "");
    club({ vacances: true, zone: "A" });
    assert.match(c.planJourOff("2026-12-22"), /Vacances/);
    assert.match(c.planJourOff("2027-05-06"), /Férié/);
    assert.equal(c.planJourOff("2027-01-12"), "");
    assert.ok(c.planSauterCreneau("2026-12-22", "entrainement", "Gymnase"));
    assert.equal(c.planSauterCreneau("2026-12-22", "match", "Gymnase"), "");
  });
  it("salle fermée : toutes les dates de la période, pour cette salle seulement", () => {
    club({ fermetures: [{ lieu: "Gymnase Giraudet", du: "2027-01-10", au: "2027-01-20", motif: "Travaux" }] });
    assert.match(c.planSauterCreneau("2027-01-12", "match", " gymnase  GIRAUDET "), /Salle fermée/);
    assert.equal(c.planSauterCreneau("2027-01-21", "entrainement", "Gymnase Giraudet"), "");
    assert.equal(c.planSauterCreneau("2027-01-12", "entrainement", "Salle Mendès"), "");
  });
});

describe("Rendez-vous avant le match", () => {
  it("catégorie, puis domicile / extérieur, sinon rien (réglage de l'appareil)", () => {
    c.window.getTeams = () => [{ name: "U11M-1", cat: "U11" }];
    c.getTeams = c.window.getTeams;
    club({ rdv: { dom: 40, ext: 70, cats: { U11: 30 } } });
    assert.equal(c.planRdvMinutes({ equipe: "U11M-1", lieu: "Domicile" }), 30);
    assert.equal(c.planRdvMinutes({ equipe: "U15F-1", lieu: "Domicile · Giraudet" }), 40);
    assert.equal(c.planRdvMinutes({ equipe: "U15F-1", lieu: "Roanne" }), 70);
    club({});
    assert.equal(c.planRdvMinutes({ equipe: "U15F-1", lieu: "Roanne" }), null);
  });
});
