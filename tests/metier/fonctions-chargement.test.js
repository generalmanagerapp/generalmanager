// functions/index.js se charge en entier (une constante utilisée avant sa déclaration bloquait tout le déploiement le 23/12).
// Les bibliothèques Firebase sont remplacées par des bouchons : le test tourne sans installer functions/node_modules.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
test("le code serveur se charge et garde ses fonctions", () => {
  const require = createRequire(import.meta.url), Module = require("node:module"), avant = Module._load;
  const bouchon = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "x" : k === "then" ? undefined : bouchon), apply: () => bouchon, construct: () => bouchon });
  Module._load = function (nom, ...r) { return nom.startsWith(".") || nom.startsWith("/") || Module.isBuiltin(nom) ? avant.call(this, nom, ...r) : bouchon; };
  try {
    const f = require("../../functions/index.js"), noms = Object.keys(f);
    assert.ok(noms.length > 20, noms.length + " fonctions");
    for (const n of ["onCanalModifie", "canauxNuit", "onChannelMessage", "trnPublic", "evtJours", "onEssaiDemande"]) assert.ok(noms.includes(n), n);
  } finally { Module._load = avant; }
});
