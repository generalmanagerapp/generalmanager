// Corbeille du club (js/08d-corbeille.js) : ce qui est supprimé est gardé, puis restauré tel quel.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const nouveau = () => {
  const ecrits = [], effaces = [], envoyes = [];
  const c = charger(["js/08d-corbeille.js"], {
    authEsc: (x) => x, showToast: () => {}, refreshCurrentScreen: () => {},
    fsWriteCollection: (coll, arr) => envoyes.push([coll, arr.map((x) => x.id)]),
  });
  c.fbDb = {}; c.fbDoc = (db, coll, id) => coll + "/" + id;
  c.fbSetDoc = (ref, d) => { ecrits.push([ref, d]); return Promise.resolve(); };
  c.fbDeleteDoc = (ref) => { effaces.push(ref); return Promise.resolve(); };
  c.fbAuth = { currentUser: { uid: "u1" } }; c.ASMB_USER = { prenom: "Ahmed" };
  return { c, ecrits, effaces, envoyes };
};

describe("Corbeille", () => {
  it("garde une copie complète de ce qui est supprimé, avec qui et quand", () => {
    const { c, ecrits } = nouveau();
    c.corbMettre("events", { id: "e1", titre: "Tournoi de l'amitié", date: "2026-12-19", trn: { equipes: [1, 2] } });
    assert.equal(ecrits.length, 1);
    const [ref, d] = ecrits[0];
    assert.equal(ref, "corbeille/events__e1");
    assert.equal(d.titre, "Tournoi de l'amitié");
    assert.equal(d.date, "2026-12-19");
    assert.equal(d.parNom, "Ahmed");
    assert.equal(d.data.trn.equipes.length, 2);
  });
  it("ignore les collections sans corbeille et le mode démo", () => {
    const { c, ecrits } = nouveau();
    c.corbMettre("roster", { id: "r1" });
    c.GM_DEMO = true; c.corbMettre("events", { id: "e2" });
    assert.equal(ecrits.length, 0);
  });
  it("un titre lisible selon le type", () => {
    const { c } = nouveau();
    assert.equal(c.corbTitre("licences", { fiche: { prenom: "Léna", nom: "Marchand" } }), "Léna Marchand");
    assert.equal(c.corbTitre("players", { prenom: "Yanis", nom: "Benali" }), "Yanis Benali");
    assert.equal(c.corbTitre("teams", { name: "U13 F" }), "U13 F");
    assert.equal(c.corbTitre("events", {}), "Sans nom");
  });
  it("restaurer remet l'élément avec le même identifiant puis vide la ligne de la corbeille", async () => {
    const { c, envoyes, effaces } = nouveau();
    c.localStorage.setItem("asmb_events", JSON.stringify([{ id: "e5", titre: "Autre" }]));
    await new Promise((ok) => c.corbRestaurer({ coll: "events", docId: "e1", titre: "Tournoi", data: { id: "e1", titre: "Tournoi" } }, ok));
    assert.deepEqual(JSON.parse(c.localStorage.getItem("asmb_events")).map((x) => x.id), ["e5", "e1"]);
    assert.deepEqual(envoyes[0], ["events", ["e5", "e1"]]);
    assert.deepEqual(effaces, ["corbeille/events__e1"]);
  });
  it("déjà revenu (annulé juste après la suppression) : pas de doublon", async () => {
    const { c, envoyes } = nouveau();
    c.localStorage.setItem("asmb_events", JSON.stringify([{ id: "e1", titre: "Tournoi" }]));
    await new Promise((ok) => c.corbRestaurer({ coll: "events", docId: "e1", titre: "Tournoi", data: { id: "e1" } }, ok));
    assert.equal(envoyes.length, 0);
    assert.equal(JSON.parse(c.localStorage.getItem("asmb_events")).length, 1);
  });
});
