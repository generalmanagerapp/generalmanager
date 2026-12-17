// Conditions d'inscription des équipes d'un tournoi (1.79.0) : places par catégorie, année des joueurs,
// joueur en double, liste fermée X jours avant — js/14e-tournoi.js, js/14i-tournoi-joueurs.js.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/11-admin.js", "js/14b-billetterie.js", "js/14e-tournoi.js", "js/14i-tournoi-joueurs.js"]);
const annee = (age) => { const n = new Date(); const debut = n.getMonth() >= 8 ? n.getFullYear() : n.getFullYear() - 1; return String(debut - age); };

describe("Places par catégorie", () => {
  it("seules les catégories proposées avec un nombre ≥ 1 sont gardées", () => {
    assert.deepEqual({ ...c.trnMaxNet({ U9: "8", U11: "", U13: 0, U15: 4 }, ["U9", "U11", "U13"]) }, { U9: 8 });
  });
  it("complet quand les équipes acceptées atteignent le maximum", () => {
    const p = { maxCat: { U9: 2 }, equipes: [{ cat: "U9" }, { cat: "U9" }, { cat: "U11" }] };
    assert.equal(c.trnCatComplete(p, "U9"), true);
    assert.equal(c.trnCatComplete(p, "U11"), false);
    assert.equal(c.trnCatComplete({ equipes: [] }, "U9"), false);
  });
});

describe("Année de naissance des joueurs", () => {
  it("bonne catégorie ou une au-dessus : accepté", () => {
    assert.equal(c.trnAnneeVerif({ p: "Lina", a: annee(10) }, "U11 F"), "");
    assert.equal(c.trnAnneeVerif({ p: "Lina", a: annee(8) }, "U11"), "");
  });
  it("plus âgé que la catégorie ou deux en dessous : refusé", () => {
    assert.match(c.trnAnneeVerif({ p: "Adam", a: annee(12) }, "U11"), /trop âgé/);
    assert.match(c.trnAnneeVerif({ p: "Adam", a: annee(6) }, "U11"), /trop jeune/);
  });
  it("année manquante ou impossible : refusée ; catégorie inconnue : seule l'année compte", () => {
    assert.match(c.trnAnneeVerif({ p: "Adam" }, "U11"), /manquante/);
    assert.match(c.trnAnneeVerif({ p: "Adam", a: String(new Date().getFullYear() + 1) }, "U11"), /impossible/);
    assert.equal(c.trnAnneeVerif({ p: "Adam", a: annee(30) }, "Loisirs"), "");
  });
  it("l'année est gardée par trnJoueursNet, sans changer les joueurs sans année", () => {
    assert.deepEqual(JSON.parse(JSON.stringify(c.trnJoueursNet([{ n: "7", p: "Lina", a: "20x14" }, { n: "4", p: "Inès" }]))), [{ n: "7", p: "Lina", a: "2014" }, { n: "4", p: "Inès" }]);
  });
});

describe("Joueur dans plusieurs équipes", () => {
  it("même prénom (accents ignorés) et même année dans deux équipes : signalé", () => {
    const d = c.trnJoueursEnDouble([
      { nom: "A", joueurs: [{ p: "Inès", a: "2015" }, { p: "Lina", a: "2015" }] },
      { nom: "B", joueurs: [{ p: "ines", a: "2015" }, { p: "Lina", a: "2016" }] },
      { nom: "C", joueurs: [{ p: "Adam" }] }]);
    assert.equal(d.length, 1);
    assert.deepEqual([...d[0].equipes], ["A", "B"]);
  });
});

describe("Liste fermée avant le tournoi", () => {
  it("X jours avant la date de l'événement, 0 sans réglage ou sans date", () => {
    assert.equal(c.trnVerrouMs({ date: "2027-03-10" }, 2), new Date("2027-03-10T00:00:00").getTime() - 2 * 86400000);
    assert.equal(c.trnVerrouMs({ date: "2027-03-10" }, 0), 0);
    assert.equal(c.trnVerrouMs({}, 3), 0);
  });
});
