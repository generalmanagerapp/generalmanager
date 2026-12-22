// Écriture des collections (js/13-firestore-sync.js) : un objet modifié après un premier enregistrement doit repartir.
import { it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

it("modifier un objet déjà enregistré puis réenregistrer envoie bien la modification", () => {
  const c = charger(["js/13-firestore-sync.js"]);
  c.fbDb = {}; c.fbDoc = (_db, coll, id) => coll + "/" + id;
  c.fbSetDoc = (ref, x) => { c.ecritures.push([ref, JSON.stringify(x)]); return Promise.resolve(); };
  const serie = { id: "s", stops: [{ id: "s1", eventId: "" }] };
  c.fsWriteCollection("series3x3", [serie]);
  serie.stops[0].eventId = "evt1";
  c.fsWriteCollection("series3x3", [serie]);
  assert.equal(c.ecritures.length, 2);
  assert.match(c.ecritures[1][1], /evt1/);
});
