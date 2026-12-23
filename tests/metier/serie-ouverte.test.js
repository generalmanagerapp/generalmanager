// 3x3 Series : places limitées et liste d'attente chez Sainte Basket (et le Club Test), jamais ailleurs.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const c = charger(["js/18-auth.js", "js/14e-tournoi.js", "js/17f-serie-3x3.js"], { fsWriteCollection() {}, getEvents: () => [], CURRENT_CLUB_ID: "asmb" });
c.seriePublique = (e) => !!(e && e.serie);

describe("3x3 Series ouverte au club", () => {
  it("un stop a 8 places par catégorie chez Sainte Basket", () => {
    assert.equal(c.serieStopListe({ serie: 1 }), true);
    assert.equal(c.serieMaxCats({ serie: 1 }, {}, ["U18 M"])["U18 M"], 8);
  });
  it("un autre club n'a ni limite ni liste d'attente", () => {
    c.CURRENT_CLUB_ID = "autre";
    assert.equal(c.serieStopListe({ serie: 1 }), false);
    c.CURRENT_CLUB_ID = "asmb";
  });
});
