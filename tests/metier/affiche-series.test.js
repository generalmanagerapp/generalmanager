// Affiche 3x3 Series (js/14d, js/17f) : les dates viennent des réglages, listées une à une.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/18-auth.js", "js/14d-affiche.js", "js/14e-tournoi.js", "js/17f-serie-3x3.js"], { fsWriteCollection() {}, getEvents: () => c.evts || [], CURRENT_CLUB_ID: "asmb", gmJourIso: () => "2026-12-22" });

describe("Affiche 3x3 Series", () => {
  it("plusieurs dates : listées, jamais présentées comme une période", () => {
    const d = c.afDates({ date: "2027-03-28", datesListe: ["2027-03-28", "2027-05-09"] });
    assert.equal(d.long, "28 mars · 9 mai 2027");
    assert.equal(d.badge, "2");
  });
  it("à cheval sur deux années, chaque date porte la sienne", () => {
    assert.equal(c.afDates({ date: "2026-12-19", datesListe: ["2026-12-19", "2027-03-28"] }).long, "19 décembre 2026 · 28 mars 2027");
  });
  it("les dates des stops sont relues à chaque ouverture, le QR vise le prochain stop ouvert", () => {
    c.localStorage.setItem("asmb_series3x3", JSON.stringify([{ id: "s", nom: "3x3 Series", stops: [{ id: "a", nom: "Stop 1", date: "2027-03-28", eventId: "e1" }, { id: "b", nom: "Stop 2" }] }]));
    c.evts = [{ id: "e1", date: "2027-04-04", trn: { inscr: { ouvert: true } } }];
    const e = J(c.serieAfficheEvt("s"));
    assert.deepEqual(e.stops, [{ n: "Stop 1", d: "2027-04-04" }, { n: "Stop 2", d: "" }]);
    assert.equal(e.prochainId, "e1");
    assert.ok(c.afLogoSerie(e) === "" || c.afLogoSerie(e) === "img/series3x3.png");
  });
  it("un autre club n'a ni l'affiche ni le logo", () => {
    c.CURRENT_CLUB_ID = "autre";
    assert.equal(c.serieAfficheEvt("s"), null);
    assert.equal(c.afLogoSerie({ f3: { serie: "s" } }), "");
    c.CURRENT_CLUB_ID = "asmb";
  });
});
