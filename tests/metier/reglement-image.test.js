// Règlement en image (1.72.0) : seules les photos JPEG saines sont gardées (3 au plus), et un règlement
// uniquement en image publie une phrase d'appel (pour que la case « J'accepte » reste exigée par les règles).
import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const src = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "js", "14b-billetterie.js"), "utf8");
const bloc = src.match(/var EVT_REGL_MARQUEUR[\s\S]*?function evtReglementReduire/)[0].replace("function evtReglementReduire", "");
const { net, texte, marqueur } = new Function(bloc + "; return {net:evtReglementImgsNet, texte:evtReglementTexte, marqueur:EVT_REGL_MARQUEUR};")();
const ok = "data:image/jpeg;base64,AAAA";
describe("règlement en image", () => {
  it("garde 3 JPEG sains au plus et rejette le reste", () => {
    assert.equal(net([ok, ok, ok, ok]).length, 3);
    assert.equal(net(["data:image/png;base64,AA", 'data:image/jpeg;base64,A"B', "javascript:alert(1)", 5, null]).length, 0);
    assert.equal(net("x").length, 0);
  });
  it("refuse une image trop lourde ou un total trop lourd", () => {
    const gros = "data:image/jpeg;base64," + "A".repeat(200000);
    assert.equal(net([gros]).length, 0);
    const moyen = "data:image/jpeg;base64," + "A".repeat(150000);
    assert.equal(net([moyen, moyen, moyen]).length, 2);
  });
  it("texte publié : le texte du club, sinon la phrase d'appel si image, sinon vide", () => {
    assert.equal(texte("abc", [ok]), "abc");
    assert.equal(texte("  ", [ok]), marqueur);
    assert.equal(texte("", []), "");
  });
});
