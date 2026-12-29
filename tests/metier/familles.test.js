// Licences vues par famille (js/06o-familles.js).
import { test } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
const __dirname = path.dirname(new URL(import.meta.url).pathname);
const ctx = {
  ficheAge: (n) => 2026 - Number(String(n).slice(0, 4)),
  licEstJoueur: (l) => !l.role || l.role === "joueur",
  licenceStatutPaiement: (l) => (l.montantAttendu == null ? null : l.paye >= l.montantAttendu ? "paye" : "partiel"),
  licenceMontantDu: (l) => Math.max(0, l.montantAttendu - l.paye),
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../../js/06o-familles.js"), "utf8"), ctx);
const lic = (code, prenom, nom, extra = {}, fiche = {}) => ({ code, ...extra, fiche: { prenom, nom, naissance: "2015-01-01", ...fiche } });

test("frères et sœurs réunis par le numéro du responsable, total restant additionné", () => {
  const r = ctx.fmlGrouper([
    lic("a", "Léa", "Martin", { montantAttendu: 150, paye: 50 }, { respTel: "06 39 98 11 22", respNom: "Sophie Martin" }),
    lic("b", "Tom", "Martin", { montantAttendu: 120, paye: 40 }, { respTel: "+33639981122", respNom: "Martin Sophie" }),
  ]);
  assert.equal(r.familles.length, 1);
  assert.equal(r.familles[0].reste, 180);
  assert.equal(r.familles[0].parents.length, 1);
});

test("un numéro bouche-trou ne réunit personne : enfants à relier", () => {
  const r = ctx.fmlGrouper([
    lic("a", "Léa", "Martin", {}, { respTel: "0600000000" }),
    lic("b", "Yanis", "Benali", {}, { respTel: "0600000000" }),
  ]);
  assert.equal(r.familles.length, 0);
  assert.equal(r.orphelins.length, 2);
});

test("le compte parent réunit deux fiches sans numéro commun", () => {
  const r = ctx.fmlGrouper(
    [lic("a", "Léa", "Martin"), lic("b", "Tom", "Durand")],
    [{ prenom: "Sophie", nom: "Martin", linkedPlayerIds: ["1", "2"] }],
    (l) => (l.code === "a" ? "1" : "2")
  );
  assert.equal(r.familles.length, 1);
  assert.equal(r.familles[0].parents[0].nom, "Sophie Martin");
});

test("un adulte seul n'est pas une famille", () => {
  const r = ctx.fmlGrouper([lic("a", "Karim", "B", {}, { naissance: "1990-01-01", telephone: "0639981122" })]);
  assert.equal(r.familles.length + r.orphelins.length, 0);
});
