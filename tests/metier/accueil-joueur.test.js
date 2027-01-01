// Accueil du joueur : présences et matchs de la saison, jour de match (js/19d).
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const EQ = [{ id: "a", name: "U13", members: ["1"] }, { id: "b", name: "U15", members: ["2"] }];
const c0 = charger(["js/01-config.js"]);
const ctx = (ev) => charger(["js/01-config.js", "js/14t-convocation.js", "js/19d-accueil-joueur.js"], { getTeams: () => EQ, getTeamsForPlayer: (id) => EQ.filter((t) => t.members.includes(String(id))), getEvents: () => ev, assidExcusee: undefined });
const E = (id, type, j, plus) => ({ id, type, date: c0.gmAuj(j), heure: "10h00", equipe: "U13", ...plus });

test("présences : retard = présent, autre équipe et annulé ignorés, plus récent d'abord", () => {
  const c = ctx([E("1", "entrainement", -60, { presences: { 1: "present" } }), E("2", "entrainement", -3, { presences: { 1: "retard" } }), E("3", "entrainement", -2, { presences: { 1: "absent" } }),
    E("4", "entrainement", -1, { presences: { 1: "absent" }, cancelled: true }), E("5", "entrainement", -1, { equipe: "U15", presences: { 1: "absent" } }), E("6", "entrainement", 2, {})]);
  const r = c.presenceSaison("1", [EQ[0]]);
  assert.deepEqual([...r.liste].map((x) => x.e.id), ["3", "2", "1"]);
  assert.equal(r.present, 2); assert.equal(r.total, 3); assert.equal(r.pct, 67);
});
test("matchs : joués et à venir séparés, résultat lu dans le score", () => {
  const c = ctx([E("1", "match", -9, { score: { asmb: 50, adv: 40 } }), E("2", "match", -2, {}), E("3", "match", 1, {}), E("4", "match", 1, { statut: "attente" })]);
  const m = c.matchsSaison([EQ[0]]);
  assert.deepEqual([...m.joues].map((e) => e.id), ["2", "1"]); assert.deepEqual([...m.avenir].map((e) => e.id), ["3"]);
  assert.equal(c.matchIssue(m.joues[1]), "v"); assert.equal(c.matchIssue(m.joues[0]), "");
  assert.equal(c.jourDeMatch([EQ[0]]).id, "3");      // la veille aussi
  assert.equal(c.jourDeMatch([EQ[1]]), null);
});
test("« Extérieur » n'est pas une adresse", () => {
  const c = ctx([]); assert.equal(c.matchAdresse({ lieu: "Extérieur" }), ""); assert.equal(c.matchAdresse({ lieu: "Gymnase Diderot" }), "Gymnase Diderot");
});
