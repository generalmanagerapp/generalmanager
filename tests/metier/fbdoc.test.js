// Garde-fou : fbDoc() de l'appli attend (base, collection, id…). fbDoc(fbCollection(…)) (identifiant automatique de
// Firestore) lève « Aucun club actif pour accéder à 'undefined' » : l'émargement de l'assemblée générale en est mort (1.70.1).
import { describe, it } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const racine = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
describe("fbDoc", () => {
  it("aucun fbDoc(fbCollection(…)) dans le code", () => {
    const fautes = [];
    for (const d of ["js", "tournoi", "benevole", "fil", "buvette", "tournoi-amitie"]) {
      const dir = path.join(racine, d); if (!fs.existsSync(dir)) continue;
      for (const f of fs.readdirSync(dir)) {
        if (!/\.(js|html)$/.test(f)) continue;
        if (/fbDoc\(\s*(window\.)?fbCollection\(/.test(fs.readFileSync(path.join(dir, f), "utf8"))) fautes.push(d + "/" + f);
      }
    }
    assert.deepStrictEqual(fautes, []);
  });
});
