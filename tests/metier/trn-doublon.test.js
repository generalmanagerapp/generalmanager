// Une équipe ne s'inscrit qu'une fois par catégorie (functions/trn-doublon.js et js/14e).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const { trnCleEquipe, trnDoublon } = createRequire(import.meta.url)("../../functions/trn-doublon.js");
const src = readFileSync(new URL("../../js/14e-tournoi.js", import.meta.url), "utf8");
const client = new Function(src.match(/function trnCleEquipe\(nom,cat\)\{[\s\S]*?\n\}/)[0] + "; return trnCleEquipe;")();
const f = { nom: "Les Aigles", cat: "U18 M", tel: "06 11 22 33 44" };

describe("Doublon d'équipe", () => {
  it("majuscules, accents, espaces et ponctuation ne comptent pas", () => {
    for (const n of ["les aigles", "LES  AIGLES", "Les-Aiglés !"]) assert.equal(trnCleEquipe(n, "U18 M"), trnCleEquipe(f.nom, f.cat));
    assert.notEqual(trnCleEquipe(f.nom, "U18 F"), trnCleEquipe(f.nom, f.cat));
    assert.notEqual(trnCleEquipe("نسور", "U18 M"), trnCleEquipe("أسود", "U18 M"));
  });
  it("appli et serveur calculent la même clé", () => {
    for (const n of ["Les Aiglés !", "BC 42", "نسور", "!!!"]) assert.equal(client(n, "U18 M"), trnCleEquipe(n, "U18 M"));
  });
  const att = [{ id: "a", nom: "les aigles", cat: "U18 M", tel: "0611223344", code: "K7P2XR", joueurs: [{ p: "Adam" }, { p: "Yanis" }, { p: "Ilyès" }] }];
  const autre = { nom: "Les Loups", cat: "U18 M", tel: "0699999999", joueurs: [{ p: "Sami" }, { p: "Nael" }, { p: "Rayan" }] };
  it("même responsable et même nom : renvoi ; même nom chez un autre : refus", () => {
    assert.deepEqual(trnDoublon(f, att, []), { deja: { id: "a", code: "K7P2XR" } });
    assert.deepEqual(trnDoublon({ ...autre, nom: "Les Aigles" }, att, []), { motif: "nom" });
    assert.deepEqual(trnDoublon(f, [], [{ nom: "LES AIGLES", cat: "U18 M" }]), { motif: "nom" });
    assert.deepEqual(trnDoublon(autre, att, []), {});
  });
  it("même téléphone : tout le stop en 3x3 Series, la même catégorie sinon (+33 reconnu)", () => {
    const d = { ...autre, tel: "+33 6 11 22 33 44" };
    assert.deepEqual(trnDoublon(d, att, [], false), { motif: "tel" });
    assert.deepEqual(trnDoublon({ ...d, cat: "U18 F" }, att, [], false), {});
    assert.deepEqual(trnDoublon({ ...d, cat: "U18 F" }, att, [], true), { motif: "tel" });
  });
  it("trois mêmes prénoms dans la catégorie : la même équipe sous un autre nom", () => {
    assert.deepEqual(trnDoublon({ ...autre, joueurs: [{ p: "ilyes" }, { p: "ADAM" }, { p: "Yanis" }] }, att, []), { motif: "joueurs" });
    assert.deepEqual(trnDoublon({ ...autre, joueurs: [{ p: "Adam" }, { p: "Yanis" }, { p: "Rayan" }] }, att, []), {});
  });
});
