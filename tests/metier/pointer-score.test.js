// Jour de match, volet « Pointer et score » (js/19g) et gestes du bouton + selon le rôle (js/09c).
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const j = (x) => JSON.parse(JSON.stringify(x));

test("score : brouillon sur le téléphone, jamais sous zéro, sans toucher au match", () => {
  const ev = { id: "m", score: null }, c = charger(["js/01-config.js", "js/19g-pointer-score.js"], { getEvents: () => [ev] });
  c.coachScore("m", "a", 3); c.coachScore("m", "a", 2); c.coachScore("m", "b", -1);
  assert.deepEqual(j(c.scoreBrouillon(ev)), { a: 5, b: 0, brouillon: true }); assert.equal(ev.score, null);
});
test("pointage : un 2e appui enlève, et seul ce qui est touché part", () => {
  const ev = { id: "m", presences: { 1: "absent", 9: "retard" } }; let envois = 0;
  const c = charger(["js/01-config.js", "js/07-presences.js", "js/19g-pointer-score.js"], { getEvents: () => [ev], saveEvents: () => envois++, coachConvoques: () => ["1", "2", "3"], repDe: () => null, repStatut: () => "" });
  c.COACH_PTS_ID = "m"; c.coachPointer("m", "2", "present"); c.coachPointer("m", "3", "present"); c.coachPointer("m", "3", "present");
  c.coachPointerEnvoyer(); c.coachPointerEnvoyer();
  assert.deepEqual(j(ev.presences), { 1: "absent", 2: "present", 9: "retard" }); assert.equal(envois, 1);
});
test("bouton + : « Nouvelle facture » jamais pour un coach, même avec l'accès Comptabilité", () => {
  const gestes = (profil, titre, droits) => { const c = charger(["js/01-config.js", "js/09c-bouton-plus.js"], { ASMB_USER: { titre }, hasModulePermission: (m) => droits.includes(m), hasPremium: () => true }); c.gmGerant = () => titre === "secretaire"; c.localStorage.setItem("asmb_profile", profil); return j(c.plusDisponibles().map((g) => g.id)); };
  const tout = ["comptabilite", "licences"];
  assert.equal(gestes("coach", "", tout).includes("facture"), false);
  assert.equal(gestes("dirigeant", "", tout).includes("facture"), true);
  assert.deepEqual(gestes("bureau", "tresorier", ["comptabilite"]), ["depense", "recette", "tache", "facture", "notefrais"]);
  assert.deepEqual(gestes("bureau", "secretaire", ["licences"]), ["licence", "evenement", "tache", "note", "notefrais"]);
});
