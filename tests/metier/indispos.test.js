// Indisponibilités des coachs (js/12c-indispos.js) : quels jours une indisponibilité couvre, et quelles séances elle touche.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

function app(indispos, teams, roles = ["dirigeant"]) {
  return charger(["js/12c-indispos.js"], {
    authEsc: (x) => x, getTeams: () => teams, getIndispos: () => indispos,
    window: { ASMB_USER: { uid: "u1", roles }, CURRENT_CLUB_ID: "A" },
    eqproNorm: (s) => String(s || "").toLowerCase().trim(),
    getCurrentSeason: () => "2026-2027",
  });
}
const ind = (o = {}) => ({ id: "i1", uid: "c1", nom: "Sam B.", debut: "2026-12-10", fin: "2026-12-12", jours: [], eq: ["t1"], ...o });

describe("Indisponibilités : jours couverts", () => {
  it("période : du début à la fin inclus", () => {
    const c = app([], []);
    assert.equal(c.indCouvre(ind(), "2026-12-09"), false);
    assert.equal(c.indCouvre(ind(), "2026-12-10"), true);
    assert.equal(c.indCouvre(ind(), "2026-12-12"), true);
    assert.equal(c.indCouvre(ind(), "2026-12-13"), false);
  });
  it("chaque semaine : seulement les jours choisis (0 = lundi) dans la période", () => {
    const c = app([], []);
    const mardis = ind({ debut: "2026-12-01", fin: "2027-06-30", jours: [1] });
    assert.equal(c.indCouvre(mardis, "2026-12-08"), true);   // mardi
    assert.equal(c.indCouvre(mardis, "2026-12-09"), false);  // mercredi
    assert.equal(c.indCouvre(mardis, "2027-07-06"), false);  // après la fin
  });
  it("libellés lisibles", () => {
    const c = app([], []);
    assert.match(c.indLibelle(ind({ debut: "2026-12-10", fin: "2026-12-10" })), /^Le /);
    assert.match(c.indLibelle(ind({ jours: [1, 3] })), /Chaque mar\., jeu\./);
  });
});

describe("Indisponibilités : séances touchées", () => {
  const teams = [{ id: "t1", name: "U13 Féminin" }, { id: "t2", name: "U15" }];
  it("signale le coach de l'équipe du rendez-vous, pas celui d'une autre équipe", () => {
    const liste = [ind(), ind({ id: "i2", uid: "c2", nom: "Léa D.", eq: ["t2"] })];
    const c = app(liste, teams);
    const ev = { id: "e1", date: "2026-12-11", equipe: "U13 Féminin" };
    assert.equal(c.indAbsentsEvenement(ev, liste, teams).map((x) => x.nom).join(","), "Sam B.");
  });
  it("rien si le jour n'est pas couvert, si l'événement est annulé ou l'équipe inconnue", () => {
    const liste = [ind()];
    const c = app(liste, teams);
    assert.equal(c.indAbsentsEvenement({ date: "2026-12-20", equipe: "U13 Féminin" }, liste, teams).length, 0);
    assert.equal(c.indAbsentsEvenement({ date: "2026-12-11", equipe: "U13 Féminin", cancelled: true }, liste, teams).length, 0);
    assert.equal(c.indAbsentsEvenement({ date: "2026-12-11", equipe: "Autre" }, liste, teams).length, 0);
  });
  it("un parent ne voit aucun badge", () => {
    const c = app([ind()], teams, ["parent"]);
    assert.equal(c.indBadge({ date: "2026-12-11", equipe: "U13 Féminin" }), "");
  });
});
