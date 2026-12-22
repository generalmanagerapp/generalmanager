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
