// 3x3 Series (js/17f-serie-3x3.js) : barème, classement général, entrée en cours de série, propositions de résultats.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/18-auth.js", "js/14e-tournoi.js", "js/17f-serie-3x3.js"], { fsWriteCollection() {}, getEvents: () => c.evts || [], CURRENT_CLUB_ID: "asmb" });
const serie = (o = {}) => Object.assign({ id: "s", nom: "3x3 Series", niveau: "U18", stops: [{ id: "s1", nom: "Stop 1" }, { id: "s2", nom: "Stop 2" }, { id: "s3", nom: "Stop 3" }],
  equipes: [{ id: "a", nom: "A", entree: "s1" }, { id: "b", nom: "B", entree: "s1" }, { id: "c", nom: "C", entree: "s1" }, { id: "d", nom: "D", entree: "s1" }], resultats: {} }, o);
describe("3x3 Series", () => {
  it("barème d'Ahmed par défaut : 1 + 10 / 7 / 5 / 3, 0 si manqué", () => {
    assert.deepEqual([1, 2, 3, 4, 5, 0, null].map((r) => c.seriePoints({}, r)), [11, 8, 6, 4, 1, 1, 0]);
  });
  it("barème propre à chaque club, valeurs folles bornées", () => {
    assert.equal(c.seriePoints({ part: 2, p1: 20 }, 1), 22); assert.deepEqual(J(c.serieBareme({ part: -5, p1: 9999, p2: "x" })), { part: 0, p1: 100, p2: 7, p3: 5, p4: 3, manque: 0, cv: 2, cf: 1 });
  });
  it("ancien barème sans 4e place : celui de base passe au nouveau, un barème choisi ne bouge pas", () => {
    assert.deepEqual(J(c.serieBareme({ part: 1, p1: 10, p2: 5, p3: 3, manque: 0 })), { part: 1, p1: 10, p2: 7, p3: 5, p4: 3, manque: 0, cv: 2, cf: 1 });
    assert.deepEqual(J(c.serieBareme({ part: 2, p1: 8, p2: 4, p3: 2, manque: 0 })), { part: 2, p1: 8, p2: 4, p3: 2, p4: 0, manque: 0, cv: 2, cf: 1 });
  });
  it("réservé à l'ASMB : un autre club ne lit, n'écrit et ne publie rien", () => {
    c.localStorage.setItem("asmb_series3x3", JSON.stringify([serie()])); c.CURRENT_CLUB_ID = "autre";
    c.saveSeries3([]); assert.equal(c.getSeries3().length, 0); assert.equal(c.seriePublique({ id: "e", f3: { serie: "s" } }), null);
    c.CURRENT_CLUB_ID = "asmb"; assert.equal(c.getSeries3().length, 1); c.localStorage.removeItem("asmb_series3x3");
  });
  it("classement général sur deux stops, équipe absente à 0", () => {
    const l = J(c.serieClassement(serie({ resultats: { s1: { rangs: { a: 1, b: 2, c: 3, d: 0 } }, s2: { rangs: { b: 1, a: 2, d: 3 } } } })));
    assert.deepEqual(l.map((x) => [x.nom, x.total, x.rang]), [["A", 19, 1], ["B", 19, 1], ["D", 7, 3], ["C", 6, 4]]);
    assert.deepEqual(l.find((x) => x.id === "c").detail.map((d) => d.etat), ["joue", "manque", "avenir"]);
  });
  it("concours : +2 à l'équipe du vainqueur, +1 à celle du finaliste", () => {
    const l = J(c.serieClassement(serie({ resultats: { s1: { rangs: { a: 1, b: 2, c: 0 }, concours: { tir: { M: { v: "c", f: "a" } }, duel: { M: { v: "c" } } } } } })));
    assert.deepEqual(l.map((x) => [x.nom, x.total]), [["A", 12], ["B", 8], ["C", 5], ["D", 0]]);
  });
  it("concours lus dans le tournoi : 3 points au score, 1 contre 1 à la finale", () => {
    const e = { trn: { equipes: [{ id: "q1", nom: "Aigles" }, { id: "q2", nom: "Loups" }], concours: [{ nom: "Concours à 3 points", res: [{ n: "Lina", eq: "q2", s: 9 }, { n: "Ana", eq: "q1", s: 12 }] }],
      duel: { tours: [{ bye: "", matchs: [{ a: "q1", b: "q2", sa: 2, sb: 5 }] }] } } };
    assert.deepEqual(J(c.serieConcoursTournoi(e)), { tir: { "": { v: "Aigles", f: "Loups" } }, duel: { "": { v: "Loups", f: "Aigles" } } });
    assert.deepEqual(J(c.serieConcoursTournoi({})), {});
  });
  it("concours : un vainqueur filles et un garçons, rien en cas d'égalité", () => {
    const e = { trn: { equipes: [{ id: "f1", nom: "Aigles", cat: "U18 F" }, { id: "f2", nom: "Loups", cat: "U18 F" }, { id: "m1", nom: "Ours", cat: "U18 M" }, { id: "m2", nom: "Lynx", cat: "U18 M" }],
      concours: [{ nom: "Concours à 3 points", res: [{ n: "Lina", eq: "Aigles", s: 7 }, { n: "Ana", eq: "Loups", s: 9 }, { n: "Sami", eq: "Ours", s: 11 }, { n: "Nael", eq: "Lynx", s: 11 }] }],
      duel: { tours: [{ g: "F", bye: "", matchs: [{ a: "f1", b: "f2", sa: 5, sb: 2 }] }, { g: "M", bye: "", matchs: [{ a: "m1", b: "m2", sa: 1, sb: 3 }] }] } } };
    assert.deepEqual(J(c.serieConcoursTournoi(e)), { tir: { F: { v: "Loups", f: "Aigles" } }, egalite: ["M"], duel: { F: { v: "Aigles", f: "Loups" }, M: { v: "Lynx", f: "Ours" } } });
  });
  it("entrée en cours de série : ni points ni pénalité avant son arrivée", () => {
    const s = serie({ bareme: { manque: 2 }, resultats: { s1: { rangs: { a: 1 } }, s2: { rangs: { e: 1 } } } }); s.equipes.push({ id: "e", nom: "E", entree: "s2" });
    const e = J(c.serieClassement(s)).find((x) => x.id === "e"); assert.equal(e.total, 11); assert.equal(e.detail[0].etat, "avant");
  });
  it("départage : plus de victoires d'abord", () => {
    const l = J(c.serieClassement(serie({ bareme: { part: 0, p1: 10, p2: 5, p3: 5 }, resultats: { s1: { rangs: { a: 1, b: 2, c: 3 } }, s2: { rangs: { c: 2, b: 3 } } } })));
    assert.deepEqual(l.slice(0, 3).map((x) => [x.nom, x.total, x.rang]), [["A", 10, 1], ["B", 10, 2], ["C", 10, 2]]);
  });
  it("dernier stop d'entrée choisi par le club", () => {
    const s = serie({ entreeMax: 2 }); assert.deepEqual(["s1", "s2", "s3", "zz"].map((x) => c.serieEntreeOuverte(s, x)), [true, true, false, false]); assert.equal(c.serieEntreeOuverte(serie(), "s3"), true);
  });
  it("résultats proposés depuis le tournoi : rapprochement par le nom, nouvelles équipes listées", () => {
    const eq = [{ id: "1", nom: " a ", cat: "U18 M" }, { id: "2", nom: "Zé", cat: "U18 M", club: "Z" }, { id: "3", nom: "B", cat: "U18 M" }, { id: "4", nom: "C", cat: "Senior" }];
    const p = J(c.serieProposer(serie(), "s1", eq, [{ rang: 1, id: "2" }, { rang: 2, id: "1" }], ["3"], "U18 M"));
    assert.deepEqual(p.lignes.map((x) => [x.id, x.place]), [["a", 2], ["b", null], ["c", null], ["d", null]]); assert.deepEqual(p.nouvelles, [{ nom: "Zé", club: "Z", genre: "M", cat: "U18 M", place: 1 }]);
    assert.equal(c.serieCatDuStop(serie(), eq), "U18 M"); assert.equal(c.serieCatDuStop(serie({ niveau: "" }), []), "");
  });
  it("un stop ajouté avec une date avant passe en tête, noms et équipes suivent", () => {
    const s = serie({ entreeMax: 2, stops: [{ id: "s1", nom: "Stop 1", date: "2027-03-28" }, { id: "s2", nom: "Stop 2", date: "2027-05-09" }, { id: "s3", nom: "Finale", date: "" }, { id: "s4", nom: "Stop 4", date: "2026-12-19" }] });
    s.equipes[1].entree = "s2";
    const o = J(c.serieOrdonner(s, []));
    assert.deepEqual(o.stops.map((x) => [x.id, x.nom]), [["s4", "Stop 1"], ["s1", "Stop 2"], ["s2", "Stop 3"], ["s3", "Finale"]]);
    assert.deepEqual(o.equipes.slice(0, 2).map((q) => q.entree), ["s4", "s2"]); assert.equal(o.entreeMax, 3);
    assert.deepEqual(J(c.serieOrdonner(o, [])), o);
  });
  it("tournoi classique rattaché à un stop : sa page publique reçoit le classement", () => {
    c.localStorage.setItem("asmb_series3x3", JSON.stringify([serie({ stops: [{ id: "s1", nom: "Stop 1", eventId: "t19" }] })])); c.evts = [{ id: "t19", date: "2026-12-19" }];
    assert.equal(c.seriePublique({ id: "t19" }).stops[0].ici, true); assert.equal(c.seriePublique({ id: "autre" }), null);
  });
  it("équipe entrée plus tard mais présente à un stop antérieur ajouté : proposée et comptée", () => {
    const s = serie({ stops: [{ id: "s0", nom: "Stop 1" }, { id: "s1", nom: "Stop 2" }], equipes: [{ id: "a", nom: "Faucons", entree: "s1" }], resultats: {} });
    assert.equal(J(c.serieProposer(s, "s0", [{ id: "x", nom: "Faucons" }], [{ id: "x", rang: 1 }], [], "")).lignes[0].place, 1);
    s.resultats = { s0: { rangs: { a: 1 } } };
    assert.equal(J(c.serieClassement(s))[0].total, 11);
  });
  it("deux premiers : refusé", () => { assert.deepEqual(J(c.serieDoublons([1, 1, 2, 4, 4, 0, 0, null, 5, 5])), [1, 4]); });
  it("résumé public : aucune donnée en plus, date suivie dans le planning", () => {
    const s = serie({ secret: "0600000000", resultats: { s1: { rangs: { a: 1 } } } }); s.stops[0].eventId = "e1"; s.stops[1].date = "2027-05-09"; s.equipes[0].tel = "0600000000";
    c.localStorage.setItem("asmb_series3x3", JSON.stringify([s])); c.evts = [{ id: "e1", date: "2027-03-28" }];
    const p = J(c.seriePublique({ id: "e1", f3: { serie: "s" } })); assert.deepEqual(p.stops.map((x) => [x.d, x.ici]), [["2027-03-28", true], ["2027-05-09", false], ["", false]]);
    assert.ok(!JSON.stringify(p).includes("0600")); assert.deepEqual(p.l[0], { g: "", r: 1, n: "A", t: 11, p: ["11", "", ""] }); assert.equal(c.seriePublique({ id: "x" }), null);
  });
  it("filles et garçons : deux classements séparés, chacun avec son 1er", () => {
    const s = serie({ equipes: [{ id: "a", nom: "A", genre: "F", entree: "s1" }, { id: "b", nom: "B", genre: "M", entree: "s1" }, { id: "c", nom: "C", genre: "F", entree: "s1" }], resultats: { s1: { rangs: { a: 1, b: 1, c: 2 } } } });
    assert.deepEqual(J(c.serieClassements(s)).map((g) => [g.titre, g.l.map((x) => [x.nom, x.rang, x.total])]), [["Filles", [["A", 1, 11], ["C", 2, 8]]], ["Garçons", [["B", 1, 11]]]]);
  });
  it("même nom en filles et en garçons : chacune reçoit la place de sa catégorie", () => {
    const s = serie({ equipes: [{ id: "f", nom: "Faucons", genre: "F", entree: "s1" }, { id: "m", nom: "Faucons", genre: "M", entree: "s1" }] });
    const eq = [{ id: "1", nom: "Faucons", cat: "U18 F" }, { id: "2", nom: "Faucons", cat: "U18 M" }];
    assert.deepEqual(J(c.serieCatsDuStop(s, eq)).map((g) => [g.g, g.cat]), [["F", "U18 F"], ["M", "U18 M"]]);
    const p = J(c.serieProposer(s, "s1", eq, [{ rang: 2, id: "1" }, { rang: 1, id: "2" }], [], ["U18 F", "U18 M"]));
    assert.deepEqual(p.lignes.map((x) => [x.id, x.place]), [["f", 2], ["m", 1]]); assert.deepEqual(p.nouvelles, []);
  });
  it("catégories du tournoi : filles seules, garçons seuls, mixte, les deux", () => {
    assert.deepEqual(["F", "M", "x", "fm", "fmx", ""].map((g) => J(c.trnCatsEtendre(["U18"], g))), [["U18 F"], ["U18 M"], ["U18"], ["U18 F", "U18 M"], ["U18 F", "U18 M", "U18"], ["U18"]]);
  });
});
