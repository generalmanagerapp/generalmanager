import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const g = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js", "js/17f-serie-3x3.js", "js/17i-serie-page.js"], { fsWriteCollection() {} });
const equipes = Array.from({ length: 10 }, (_, i) => ({ id: "e" + i, nom: "Equipe " + i, genre: "F", entree: "a" }));
const rangs = Object.fromEntries(equipes.map((q, i) => [q.id, i < 4 ? i + 1 : 0]));
const serie = { id: "s", nom: "3x3 Series", niveau: "U18", saison: "2026-2027", equipes,
  stops: [{ id: "a", nom: "Stop 1", date: "2027-03-27", eventId: "" }, { id: "b", nom: "Stop 2", date: "2027-05-08", eventId: "" }],
  resultats: { a: { le: "x", rangs: Object.fromEntries(Object.entries(rangs).slice(0, 9)) } } };

test("prix de base : 15 €, modifiable, gratuit possible", () => {
  assert.equal(g.serieFrais(null), 15);
  assert.equal(g.serieFrais({ frais: 12 }), 12);
  assert.equal(g.serieFrais({ frais: 0 }), 0);
});

test("finale : le dernier stop, les 8 premiers des stops précédents", () => {
  assert.equal(g.serieFinaleId(serie), "b");
  assert.equal(g.serieFinaleId(Object.assign({}, serie, { finale: 0 })), "");
  const q = g.serieQualif(serie, "F");
  assert.equal(q.filter(x => x.nom === "Equipe 0")[0].q, true);
  assert.equal(q.filter(x => x.nom === "Equipe 9")[0].q, false, "absente : pas de point, pas de finale");
});

test("lien de paiement : HelloAsso seulement", () => {
  assert.equal(g.trnLienPaie(" https://www.helloasso.com/associations/asmb/evenements/3x3 "), "https://www.helloasso.com/associations/asmb/evenements/3x3");
  for (const mauvais of ["javascript:alert(1)", "http://www.helloasso.com/x", "https://helloasso.com.pirate.fr/x", "https://www.helloasso.com/x\"><img>", "https://pirate.fr/?https://helloasso.com/"])
    assert.equal(g.trnLienPaie(mauvais), "", mauvais);
});

test("page permanente : classements et podiums, aucune donnée personnelle", () => {
  const avec = Object.assign({}, serie, { equipes: equipes.map(q => Object.assign({ tel: "0600000000", joueurs: ["Ali"] }, q)) });
  const d = g.seriePageDonnees([avec], [], "2027-04-01");
  assert.equal(d.length, 1);
  assert.equal(d[0].stops[0].fait, true);
  assert.equal(d[0].stops[0].pod.F.map(x => x.n).join(), "Equipe 0,Equipe 1,Equipe 2");
  assert.equal(d[0].stops[1].fin, true);
  const txt = JSON.stringify(d);
  assert.ok(!/0600000000|Ali/.test(txt));
});

test("réinscription : ni licence ni profil FIBA gardés sur le téléphone", () => {
  const n = g.trnRepriseNet({ nom: "A", tel: "0600000000", joueurs: [{ n: "4", p: "Lina", l: "BC123456", f: "https://play.fiba3x3.com/x" }] });
  assert.equal(JSON.stringify(n.joueurs), JSON.stringify([{ n: "4", p: "Lina" }]));
});
