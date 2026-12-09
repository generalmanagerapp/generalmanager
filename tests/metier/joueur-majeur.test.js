// Joueur mineur / majeur (js/16-communaute.js) : le compte enfant n'écrit que dans le canal de son équipe, le majeur partout.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

function app(majeur, equipes = ["t1"]) {
  const ls = { asmb_profile: "joueur" };
  return charger(["js/16-communaute.js"], {
    window: { ASMB_USER: { uid: "j1", roles: ["joueur"], majeur, linkedPlayerIds: ["p1"] }, CURRENT_CLUB_ID: "A", addEventListener() {}, removeEventListener() {} },
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem() {}, removeItem() {} },
    getTeams: () => equipes.map((id) => ({ id, members: ["p1"] })), setInterval: () => 0, clearInterval() {},
  });
}
describe("Joueur mineur et joueur majeur", () => {
  it("le mineur est en lecture seule hors du canal de son équipe", () => {
    const c = app(false);
    assert.equal(c.chatEnfantLectureSeule({ id: "general" }), true);
    assert.equal(c.chatEnfantLectureSeule({ id: "t1", teamId: "t1" }), false);
  });
  it("le majeur écrit partout, comme un adulte", () => {
    const c = app(true);
    assert.equal(c.chatEnfantLectureSeule({ id: "general" }), false);
    assert.equal(c.chatEnfantLectureSeule({ id: "t2", teamId: "t2" }), false);
  });
});
