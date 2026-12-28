// Pas d'enfant rattaché = pas d'accès parent, quelles que soient les équipes posées sur le compte.
import test from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import vm from "node:vm";
const src = fs.readFileSync(new URL("../../js/19-profils.js", import.meta.url), "utf8");
const bloc = src.slice(src.indexOf("function gmParentLibre"), src.indexOf("// ── Parent sans équipe"));
function parent(user, parNumero) {
  const ctx = { window: { ASMB_USER: user }, localStorage: { getItem: (k) => k === "asmb_mes_joueurs" ? parNumero || "[]" : JSON.stringify(["t1", "t2"]) },
    getTeams: () => [{ id: "t1", members: ["j1"] }, { id: "t2", members: [] }], getRoster: () => [{ id: "j1" }] };
  vm.createContext(ctx); vm.runInContext(bloc, ctx);
  return JSON.parse(JSON.stringify(ctx.getParentTeams()));
}
test("sans enfant : aucune équipe, même posée par le club ou pour un coach", () => {
  assert.deepStrictEqual(parent({ roles: ["parent"], linkedTeamIds: ["t1", "t2"] }), []);
  assert.deepStrictEqual(parent({ roles: ["parent", "coach"], linkedTeamIds: ["t1"] }), []);
  assert.deepStrictEqual(parent({ roles: ["parent", "bureau"], linkedTeamIds: ["t1"] }), []);
});
test("avec un enfant : son équipe seulement", () => {
  assert.deepStrictEqual(parent({ roles: ["parent"], linkedPlayerIds: ["j1"], linkedTeamIds: ["t2"] }), ["t1"]);
});
test("rattaché par son numéro : l'équipe de l'enfant est ouverte", () => {
  assert.deepStrictEqual(parent({ roles: ["parent"] }, '["j1"]'), ["t1"]);
});
