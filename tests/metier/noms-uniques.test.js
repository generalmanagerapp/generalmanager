// Tous les scripts partagent la portée globale : deux fonctions du même nom, et la dernière chargée écrase l'autre
// sans erreur (2.8.0 : la réinscription 3x3 a écrasé la reprise du Jour J, plus aucun tournoi ne s'ouvrait).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const racine = new URL("../../", import.meta.url);
const scripts = [...readFileSync(new URL("index.html", racine), "utf8").matchAll(/<script src="(js\/[^"?]+\.js)/g)].map(m => m[1]);
const DOUBLONS_CONNUS = ["refreshCurrentScreen"]; // 13-firestore-sync puis 21-main : la seconde sert.

test("aucune fonction globale déclarée deux fois", () => {
  assert.ok(scripts.length > 50);
  const vu = {}, doublons = [];
  for (const f of scripts) for (const m of readFileSync(new URL(f, racine), "utf8").matchAll(/^(?:async )?function ([A-Za-z0-9_$]+)\s*\(/gm)) {
    if (vu[m[1]] && !DOUBLONS_CONNUS.includes(m[1])) doublons.push(m[1] + " : " + vu[m[1]] + " et " + f);
    vu[m[1]] = f;
  }
  assert.deepEqual(doublons, []);
});
