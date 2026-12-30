// 3x3 Series : un seul paiement pour tous les stops restants (prix selon le stop d'arrivée).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { charger } from "./contexte.js";
const { effectifPlein, effectifDe, passConnu, effectifChange } = createRequire(import.meta.url)("../../functions/trn-effectif.js");
const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/18-auth.js", "js/14e-tournoi.js", "js/17f-serie-3x3.js"], { fsWriteCollection() {}, getEvents: () => [], CURRENT_CLUB_ID: "asmb" });
const joueurs = (n) => Array.from({ length: n }, (_, i) => ({ p: "P" + i, nf: "N" + i }));
const fiche = (o) => Object.assign({ equipeId: "q1", pass: true, tel: "0612345678", eventId: "e2", joueurs: joueurs(7) }, o);
const stops = ["2026-12-19", "2027-03-28", "2027-05-09", "2027-06-27"].map((d, i) => ({ id: "s" + i, date: d, eventId: "e" + i }));
const serie = (o) => Object.assign({ pass: true, finale: 0, stops }, o);
const jour = (ms) => { const d = new Date(ms); return [d.getDate(), d.getMonth() + 1]; };

describe("3x3 Series : paiement unique", () => {
  it("100, 70, 40, 20 € selon le stop d'arrivée, 4 joueurs au 4e, ouverture le lendemain du précédent", () => {
    const l = stops.map((s) => c.seriePass(serie(), s.eventId, []));
    assert.deepEqual(l.map((x) => x.prix), [100, 70, 40, 20]);
    assert.deepEqual(l.map((x) => x.joueurs), [7, 7, 7, 4]);
    assert.equal(l[0].debutMs, 0);
    assert.deepEqual(l.slice(2).map((x) => jour(x.debutMs)), [[29, 3], [10, 5]]);
  });
  it("finale gratuite ; série sans paiement unique ou tournoi inconnu : rien", () => {
    assert.equal(c.seriePass(serie({ finale: 8 }), "e3", []).prix, 0);
    assert.equal(c.seriePass(serie({ pass: false }), "e1", []), null);
    assert.equal(c.seriePass(serie(), "x", []), null);
  });
  it("effectif demandé : 7, ou 4 seulement au paiement unique", () => {
    assert.equal(effectifDe({ effectif: 7 }), 7);
    assert.equal(effectifDe({ effectif: 4, passSerie: true }), 4);
    assert.equal(effectifDe({ effectif: 4 }), 0);
    assert.ok(effectifPlein(joueurs(4), 4) && !effectifPlein(joueurs(4)) && !effectifPlein(joueurs(5), 4));
  });
  it("ne repaie pas : acceptée à un autre stop avec le même téléphone", () => {
    assert.ok(passConnu([fiche()], "0612345678", "e3"));
  });
  it("repaie : autre téléphone, pas acceptée, sans paiement unique, même stop", () => {
    for (const [f, tel, ev] of [[fiche(), "0699999999", "e3"], [fiche({ equipeId: "" }), "0612345678", "e3"], [fiche({ pass: undefined }), "0612345678", "e3"], [fiche(), "0612345678", "e2"], [fiche({ tel: "" }), "", "e3"]])
      assert.ok(!passConnu([f], tel, ev));
  });
  it("une équipe de 4 acceptée garde ses 4 joueurs", () => {
    const f = [fiche({ joueurs: joueurs(4) })];
    assert.ok(!effectifChange(joueurs(4), f));
    assert.ok(effectifChange(joueurs(7), f));
  });
});
