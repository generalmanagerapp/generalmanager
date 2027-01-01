// Accueil du coach : la bonne équipe, le bon rendez-vous (js/01-config.js, js/14s, js/14t, js/19, js/19b).
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const EQ = [{ id: "a", name: "U13 Filles", cat: "U13", members: ["1", "2"] }, { id: "b", name: "U13 Filles 2", cat: "U13", members: ["3"] }, { id: "c", name: "U15", cat: "U15", members: [] }];
function contexte(events) {
  const c = charger(["js/01-config.js", "js/14s-reponses.js", "js/14t-convocation.js", "js/19b-accueil-coach.js"], { getTeams: () => EQ, getEvents: () => events || [] });
  return c;
}
test("« U13 Filles 2 » n'est pas « U13 Filles »", () => {
  const c = contexte();
  assert.equal(c.gmEquipeEst("U13 Filles 2", "U13 Filles"), false);
  assert.equal(c.gmEquipeEst("U13 Filles 2", "U13 Filles 2"), true);
  assert.equal(c.gmEquipeEst("U13 Filles, U13 Filles 2", "U13 Filles"), true);
  assert.equal(c.gmEquipeEst("u13 filles", "U13 Filles"), true);
  assert.equal(c.gmEquipeEst("U11", "U1"), false);
  assert.equal(c.gmEquipeEst("", "U15"), false);
  assert.equal(c.repEquipe({ equipe: "U13 Filles 2" }).id, "b");
});
test("un rendez-vous fini ne reste pas « prochain »", () => {
  const c = contexte(), a = c.gmAuj(), a14h = new Date(); a14h.setHours(14, 0);
  const f = (h, d) => c.gmRdvFini({ date: d || a, heure: h }, a14h);
  assert.equal(f("10h00 - 12h00"), true);
  assert.equal(f("13h00 - 15h00"), false);
  assert.equal(f("11h30"), true);   // sans heure de fin : 2 h
  assert.equal(f("13h00"), false);
  assert.equal(f(""), false);
  assert.equal(f("22h00 - 1h00"), false);
  assert.equal(f("10h00", c.gmAuj(-1)), true);
  assert.equal(c.gmRdvFini({ date: c.gmAuj(-2), dateFin: c.gmAuj(1), heure: "9h00 - 10h00" }, a14h), false);
});
test("prochain rendez-vous : le plus tôt, sans annulé, sans match en attente, sans l'autre équipe", () => {
  let c = contexte(); const d = c.gmAuj(1);
  c = contexte([{ id: "1", date: d, heure: "10h00", equipe: "U13 Filles" }, { id: "2", date: d, heure: "9h00", equipe: "U13 Filles" }, { id: "3", date: d, heure: "8h00", equipe: "U13 Filles 2" },
    { id: "4", date: d, heure: "7h00", equipe: "U13 Filles", cancelled: true }, { id: "5", date: d, heure: "7h30", equipe: "U13 Filles", statut: "attente", type: "match" }]);
  assert.equal(c.coachProchain(EQ[0]).id, "2");
  assert.equal(c.coachProchain(EQ[2]), null);
});
test("« en retard » compte avec les présents", () => {
  assert.equal(contexte().repStatut({ statut: "retard" }), "present");
});
test("équipes choisies par le dirigeant : le coach ne les change pas", () => {
  const c = contexte(); c.ASMB_USER = { linkedTeamIds: ["a"] }; assert.equal(c.coachEquipeImposee(), true);
  c.ASMB_USER = { linkedTeamIds: [] }; assert.equal(c.coachEquipeImposee(), false);
});
test("licenciés : un 2e appui inverse l'ordre, les infos manquantes restent à la fin", () => {
  const c = charger(["js/01-config.js", "js/11-admin.js", "js/04-formation-ui.js"]);
  const L = [{ nom: "Zola", prenom: "A", cat: "U9", naissance: "2018-01-01" }, { nom: "Amar", prenom: "B", cat: "U13", naissance: "" }, { nom: "Morel", prenom: "C", cat: "U7", naissance: "2020-05-05" }];
  const n = (m, d) => c.licenciesTrier(L, m, d).map((p) => p.nom).join();
  assert.equal(n("nom", false), "Amar,Morel,Zola");
  assert.equal(n("nom", true), "Zola,Morel,Amar");
  assert.equal(n("cat", false), "Morel,Zola,Amar");   // U7, U9, U13 (et non U13, U7, U9)
  assert.equal(n("cat", true), "Amar,Zola,Morel");
  assert.equal(n("naissance", true), "Morel,Zola,Amar");
});
test("choix d'équipe du coach : celles d'un autre coach ne sont plus proposées", () => {
  const c = charger(["js/01-config.js", "js/19-profils.js"]);
  const s = [["moi", { roles: ["coach"], linkedTeamIds: ["x"] }], ["b", { roles: ["coach"], linkedTeamIds: ["a"] }], ["p", { roles: ["parent"], linkedTeamIds: ["c"] }]].map(([id, v]) => ({ id, data: () => v }));
  assert.deepEqual(Object.keys(c.coachEquipesPrises(s, "moi")), ["a"]);
});
