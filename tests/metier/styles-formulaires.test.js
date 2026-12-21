// Les styles AUTH_* servent aussi dans des fenêtres claires : jamais de blanc en dur (texte invisible).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const js = fs.readFileSync(new URL("../../js/18-auth.js", import.meta.url), "utf8");
describe("Champs Mon compte / e-mail", () => {
  for (const nom of ["AUTH_LBL", "AUTH_INP"]) {
    it(nom + " suit le thème (pas de blanc en dur)", () => {
      const v = js.match(new RegExp("var " + nom + "='([^']*)'"))[1];
      assert.doesNotMatch(v, /#fff|rgba\(255,255,255/);
      assert.match(v, /color:var\(--txt/);
    });
  }
});
