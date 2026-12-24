// Ajout d'un document : la synchro répond avant la fin de l'envoi, la fiche ne doit pas apparaître deux fois.
import { it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

it("un document ajouté n'apparaît qu'une fois dans la liste", async () => {
  const c = charger(["js/15e-documents-club.js"]);
  c.fbReady = true; c.fbDb = {}; c.fbDoc = (_db, coll, id) => coll + "/" + id;
  c.fbSetDoc = (ref, x) => { if (ref.startsWith("club_docs/")) c.localStorage.setItem("asmb_club_docs", JSON.stringify([x])); return Promise.resolve(); };
  c.FileReader = class { readAsDataURL() { this.result = "data:application/pdf;base64,QUJD"; this.onload(); } };
  await c.docsAjouter([{ name: "statuts.pdf", type: "application/pdf", size: 3 }], "autre", false);
  assert.equal(c.getClubDocs().length, 1);
});

it("la version signée remplace l'original ; rien n'est effacé si l'envoi échoue", async () => {
  const c = charger(["js/15e-documents-club.js"]);
  const efface = [], ancien = { id: "a1", name: "statuts.pdf", parts: 2, category: "reglement", publie: true };
  c.localStorage.setItem("asmb_club_docs", JSON.stringify([ancien]));
  c.fbReady = true; c.fbDb = {}; c.fbDoc = (_db, coll, id) => coll + "/" + id;
  c.fbDeleteDoc = (ref) => { efface.push(ref); return Promise.resolve(); };
  c.fbSetDoc = () => Promise.reject(Object.assign(new Error("x"), { code: "unavailable" }));
  c.FileReader = class { readAsDataURL() { this.result = "data:application/pdf;base64,QUJD"; this.onload(); } };
  const signe = { name: "statuts.pdf", type: "application/pdf", size: 3 };
  await c.docsRemplacerParSigne(ancien, signe);
  assert.deepEqual(efface, []); assert.equal(c.getClubDocs().length, 1);
  c.fbSetDoc = () => Promise.resolve();
  await c.docsRemplacerParSigne(ancien, signe);
  assert.deepEqual(efface, ["club_docs_parts/a1_0", "club_docs_parts/a1_1", "club_docs/a1"]);
  const [d, ...reste] = c.getClubDocs();
  assert.equal(reste.length, 0); assert.notEqual(d.id, "a1");
  assert.equal(d.signe, true); assert.equal(d.publie, true); assert.equal(d.category, "reglement");
});
