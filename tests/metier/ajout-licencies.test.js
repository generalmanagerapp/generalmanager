// Ajout au stage par catégorie (js/14ba-ajout-licencies.js) : qui est proposé, avec quoi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const ctx = { evalNorm: (s) => String(s || "").toLowerCase() };
vm.createContext(ctx);
vm.runInContext(readFileSync(new URL("../../js/14ba-ajout-licencies.js", import.meta.url), "utf8"), ctx);

test("téléphone et naissance viennent de la fiche, le déjà inscrit est signalé", () => {
  const players = [{ id: 1, prenom: "Ana", nom: "B", cat: "U9" }, { id: 2, prenom: "Lou", nom: "A", cat: "U11", naissance: "2016-02-03" },
    { id: 3, prenom: "Sus", nom: "C", cat: "U9", suspendu: true }, { id: 4, prenom: "Max", nom: "D", cat: "U9" }];
  const l = ctx.ajlCandidats(players, { 1: { naissance: "2018-05-06", respTel: "06 11 22 33 44" } }, [{ playerId: "2" }, { prenom: "Max", nom: "D", statut: "annule" }]);
  assert.equal(JSON.stringify(l.map((p) => [p.id, p.tel, p.naissance, p.inscrit])),
    JSON.stringify([["2", "", "2016-02-03", true], ["1", "0611223344", "2018-05-06", false], ["4", "", "", false]]));
});
