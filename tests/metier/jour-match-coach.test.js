// Accueil du coach le jour du match : bon match, bonne phase (js/19e).
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const EQ = [{ id: "a", name: "U13 Filles", members: ["1"] }, { id: "b", name: "U13 Filles 2", members: [] }];
const ctx = (ev) => charger(["js/01-config.js", "js/14-evenements.js", "js/19d-accueil-joueur.js", "js/19e-jour-match-coach.js"], { getTeams: () => EQ, getEvents: () => ev || [], planRdvMinutes: () => 60, addEventListener: () => {}, setInterval: () => 0 });
const a = (h, m = 0) => { const d = new Date(); d.setHours(h, m, 0, 0); return d; };

test("phases : avant, sur place, après, terminé", () => {
  const c = ctx(), e = { id: "m", type: "match", date: c.gmAuj(), heure: "15h00", equipe: "U13 Filles" };
  assert.equal(c.coachPhase(e, a(13, 59)), "avant");
  assert.equal(c.coachPhase(e, a(14)), "place");      // heure de RDV
  assert.equal(c.coachPhase(e, a(16, 59)), "place");
  assert.equal(c.coachPhase(e, a(17)), "apres");      // 2 h après le début
  assert.equal(c.coachPhase({ ...e, score: { asmb: 50, adv: 40 } }, a(13)), "termine");
});
test("match du jour : pas celui d'une autre équipe, ni annulé, ni en attente", () => {
  const d = ctx().gmAuj(), m = (id, x) => ({ id, type: "match", date: d, heure: "15h00", equipe: "U13 Filles", ...x });
  assert.equal(ctx([m("1", { equipe: "U13 Filles 2" }), m("2", { cancelled: true }), m("3", { statut: "attente" })]).coachMatchJour(EQ[0]), null);
  assert.equal(ctx([m("1", { heure: "0h00", score: { asmb: 1, adv: 2 } }), m("2", { heure: "23h59" })]).coachMatchJour(EQ[0]).id, "2");
});
test("adversaire proposé à la saisie du score", () => {
  const c = ctx();
  assert.equal(c.matchAdversaire({ titre: "U13 Filles vs BC Roanne", equipe: "U13 Filles" }), "BC Roanne");
  assert.equal(c.matchAdversaire({ titre: "BC Roanne vs U13 Filles", equipe: "U13 Filles" }), "BC Roanne");
  assert.equal(c.matchAdversaire({ titre: "Plateau", equipe: "U13 Filles" }), "");
});
