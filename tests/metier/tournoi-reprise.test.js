// Jour J rouvert après un verrouillage du téléphone : gardé 12 h, même compte et même club, sinon rien.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

function monde(uid = "u1", club = "asmb") {
  const c = charger(["js/14e-tournoi.js"], { fbAuth: { currentUser: uid ? { uid } : null }, CURRENT_CLUB_ID: club });
  return c;
}
describe("Reprise du Jour J", () => {
  it("rien de gardé : rien à rouvrir", () => {
    assert.equal(monde().trnRepriseLire(), "");
  });
  it("gardé puis relu pour le même compte et le même club", () => {
    const c = monde(); c.trnRepriseGarder("evt1");
    assert.equal(c.trnRepriseLire(), "evt1");
    c.trnRepriseGarder("");
    assert.equal(c.trnRepriseLire(), "");
  });
  it("autre compte, autre club ou personne de connecté : on ne rouvre rien", () => {
    const c = monde(); c.trnRepriseGarder("evt1");
    c.fbAuth.currentUser = { uid: "u2" }; assert.equal(c.trnRepriseLire(), "");
    c.fbAuth.currentUser = { uid: "u1" }; assert.equal(c.trnRepriseLire(), "evt1");
    c.CURRENT_CLUB_ID = "autre"; assert.equal(c.trnRepriseLire(), "");
    c.CURRENT_CLUB_ID = "asmb"; c.fbAuth.currentUser = null; assert.equal(c.trnRepriseLire(), "");
  });
  it("plus de 12 h, date dans le futur ou contenu abîmé : on ne rouvre rien", () => {
    const c = monde(); c.trnRepriseGarder("evt1");
    const r = JSON.parse(c.localStorage.getItem("gm_trn_reprise"));
    c.localStorage.setItem("gm_trn_reprise", JSON.stringify({ ...r, t: Date.now() - 13 * 3600 * 1000 })); assert.equal(c.trnRepriseLire(), "");
    c.localStorage.setItem("gm_trn_reprise", JSON.stringify({ ...r, t: Date.now() + 3600 * 1000 })); assert.equal(c.trnRepriseLire(), "");
    c.localStorage.setItem("gm_trn_reprise", "{pas du json"); assert.equal(c.trnRepriseLire(), "");
    c.localStorage.setItem("gm_trn_reprise", JSON.stringify({ e: 5, c: "asmb", u: "u1", t: Date.now() })); assert.equal(c.trnRepriseLire(), "");
  });
});
