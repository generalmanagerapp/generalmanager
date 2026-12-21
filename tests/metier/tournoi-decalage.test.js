// Alertes « match avancé / retardé » (functions/trn-decalage.js) : pures, sans Firebase.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { trnDecalages, trnDecalagePourEquipe } = createRequire(import.meta.url)("../../functions/trn-decalage.js");
const J = (x) => JSON.parse(JSON.stringify(x));

const page = (matchs, extra = {}) => Object.assign({ matchs, resultats: {}, resolus: {} }, extra);
const m = (id, debut, a, b, o = {}) => Object.assign({ id, debut, a, b, terrain: 1, label: "Poule" }, o);

describe("Alertes de décalage d'un match", () => {
  it("un match décalé d'au moins 5 minutes est signalé avec l'ancienne et la nouvelle heure", () => {
    const d = J(trnDecalages(page([m("1", "10:00", "a", "b")]), page([m("1", "10:20", "a", "b")])));
    assert.equal(d.length, 1);
    assert.equal(d[0].de, "10:00"); assert.equal(d[0].vers, "10:20"); assert.equal(d[0].delta, 20);
    assert.deepEqual(d[0].equipes, ["a", "b"]);
  });
  it("avancé = écart négatif", () => {
    const d = J(trnDecalages(page([m("1", "10:20", "a", "b")]), page([m("1", "10:00", "a", "b")])));
    assert.equal(d[0].delta, -20);
  });
  it("sous le seuil (4 min), aucun changement ou match inconnu : rien", () => {
    assert.equal(trnDecalages(page([m("1", "10:00", "a", "b")]), page([m("1", "10:04", "a", "b")])).length, 0);
    assert.equal(trnDecalages(page([m("1", "10:00", "a", "b")]), page([m("1", "10:00", "a", "b")])).length, 0);
    assert.equal(trnDecalages(page([]), page([m("1", "10:00", "a", "b")])).length, 0);
    assert.equal(trnDecalages(null, page([m("1", "10:00", "a", "b")])).length, 0);
  });
  it("un match déjà joué n'est jamais annoncé", () => {
    const ap = page([m("1", "10:30", "a", "b")], { resultats: { 1: { statut: "termine", sa: 10, sb: 8 } } });
    assert.equal(trnDecalages(page([m("1", "10:00", "a", "b")]), ap).length, 0);
  });
  it("une phase finale : les équipes viennent des équipes résolues", () => {
    const ap = page([m("9", "16:30", null, null, { aRef: "x" })], { resolus: { 9: { a: "a", b: "c" } } });
    const d = J(trnDecalages(page([m("9", "16:00", null, null, { aRef: "x" })]), ap));
    assert.deepEqual(d[0].equipes, ["a", "c"]);
    // finale dont les équipes ne sont pas encore connues : personne à prévenir
    assert.equal(trnDecalages(page([m("9", "16:00", null, null)]), page([m("9", "16:30", null, null)])).length, 0);
  });
  it("pour une équipe : le prochain de ses matchs qui ont bougé", () => {
    const av = page([m("1", "10:00", "a", "b"), m("2", "11:00", "a", "c"), m("3", "10:30", "d", "e")]);
    const ap = page([m("1", "10:20", "a", "b"), m("2", "11:20", "a", "c"), m("3", "10:50", "d", "e")]);
    const dec = trnDecalages(av, ap);
    assert.equal(trnDecalagePourEquipe(dec, "a").matchId, "1");
    assert.equal(trnDecalagePourEquipe(dec, "c").matchId, "2");
    assert.equal(trnDecalagePourEquipe(dec, "zz"), null);
  });
});
