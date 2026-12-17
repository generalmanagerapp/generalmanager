import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const code = fs.readFileSync(new URL("../../js/03d-accueil-ordre.js", import.meta.url), "utf8");
function ctx(ordre) {
  const store = ordre ? { gm_accueil_ordre: JSON.stringify(ordre) } : {};
  const c = { localStorage: { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } }, JSON };
  vm.createContext(c); vm.runInContext(code, c); return { c, store };
}

test("sans ordre gardé, la liste reste telle quelle", () => {
  const { c } = ctx();
  const r = c.gmOrdreTrier("poles", [{ id: "a" }, { id: "b" }], x => x.id);
  assert.deepEqual(r.map(x => x.id), ["a", "b"]);
});
test("l'ordre gardé s'applique, les pôles inconnus passent à la fin", () => {
  const { c } = ctx({ poles: ["c", "a"] });
  const r = c.gmOrdreTrier("poles", [{ id: "a" }, { id: "b" }, { id: "c" }, { id: "d" }], x => x.id);
  assert.deepEqual(r.map(x => x.id), ["c", "a", "b", "d"]);
});
test("l'écriture garde les autres zones", () => {
  const { c, store } = ctx({ liens: ["x"] });
  c.gmOrdreEcrire("poles", ["a"]);
  assert.deepEqual(JSON.parse(store.gm_accueil_ordre), { liens: ["x"], poles: ["a"] });
});
