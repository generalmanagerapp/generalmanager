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
  const n = g.trnEquipeNet({ nom: "A", tel: "0600000000", joueurs: [{ n: "4", p: "Lina", l: "BC123456", f: "https://play.fiba3x3.com/x" }] });
  assert.equal(JSON.stringify(n.joueurs), JSON.stringify([{ n: "4", p: "Lina" }]));
});

test("course à la finale : l'écart avec le 8e, et le détail stop par stop", () => {
  const d = g.seriePageDonnees([serie], [], "2027-04-01")[0], l = d.cls[0].l, de = n => l.filter(x => x.n === n)[0];
  assert.equal(de("Equipe 0").m, 0, "qualifiée : pas d'écart");
  const coupe = Math.min(...l.filter(x => x.q).map(x => x.t));
  assert.equal(de("Equipe 9").m, coupe, "aucun point : il lui manque tout le total du 8e");
  assert.equal(de("Equipe 0").d.length, 1);
  assert.equal(de("Equipe 0").d[0].p, 1);
  assert.equal(de("Equipe 9").d[0].p, -1, "absente au stop");
});

test("écart au top 8 : rien tant que les places ne sont pas prises", () => {
  const peu = Object.assign({}, serie, { equipes: equipes.slice(0, 5) });
  assert.ok(g.seriePageDonnees([peu], [], "2027-04-01")[0].cls[0].l.every(x => x.m === 0));
});

test("relance : les équipes déjà venues et pas encore inscrites, avec le numéro du stop précédent", () => {
  const s = Object.assign({}, serie, { stops: [{ id: "a", nom: "Stop 1", date: "2027-03-27", eventId: "e1" }, { id: "b", nom: "Stop 2", date: "2027-05-08", eventId: "e2" }, { id: "c", nom: "Finale", date: "2027-06-19", eventId: "" }] });
  const events = [{ id: "e1", trn: { equipes: [{ nom: "Équipe 1", cat: "U18 F", tel: "0611111111", contact: "Sam" }, { nom: "Equipe 1", cat: "U18 M", tel: "0699999999" }] } }];
  const l = g.serieARelancer(s, "b", events, [{ nom: "equipe 0", cat: "U18 F" }]);
  assert.ok(!l.some(x => x.nom === "Equipe 0"), "déjà inscrite");
  assert.ok(!l.some(x => x.nom === "Equipe 9"), "jamais venue");
  const un = l.filter(x => x.nom === "Equipe 1")[0];
  assert.equal(un.tel, "0611111111", "le numéro de la bonne catégorie");
  assert.equal(un.contact, "Sam");
  assert.equal(l.filter(x => x.nom === "Equipe 2")[0].tel, "");
  const fin = g.serieARelancer(s, "c", events, []);
  assert.ok(fin.length > 0 && fin.every(x => x.finale), "pour la finale : les qualifiées seulement");
  assert.ok(!fin.some(x => x.nom === "Equipe 9"));
});
