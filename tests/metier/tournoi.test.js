// Tournois (js/14e-tournoi.js) : poules, tous contre tous, phases finales, planning.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/14e-tournoi.js"]);
const eq = (n, cat = "U13 M", club = (i) => "Club " + i) => Array.from({ length: n }, (_, i) => ({ id: cat + "#" + i, nom: "Équipe " + i, club: club(i), cat }));
const cfg = (equipes, o = {}) => c.trnCfg({ trn: Object.assign({ equipes, terrains: 2, debut: "09:00", fin: "18:00", battement: 5 }, o) });

describe("Poules et tous contre tous", () => {
  it("chaque équipe rencontre toutes les autres une seule fois, une fois par tour au plus", () => {
    for (const n of [3, 4, 5, 6, 7]) {
      const ids = Array.from({ length: n }, (_, i) => "t" + i), tours = J(c.trnTours(ids)), vus = new Set();
      for (const t of tours) {
        const dans = t.flat(); assert.equal(new Set(dans).size, dans.length);
        for (const [a, b] of t) vus.add([a, b].sort().join("-"));
      }
      assert.equal(vus.size, (n * (n - 1)) / 2, "n=" + n);
    }
  });
  it("équipes d'un même club réparties dans des poules différentes", () => {
    const e = [...eq(2, "U13 M", () => "ASMB"), ...eq(6, "U13 M").slice(2)];
    const p = J(c.trnPoules(e, 2));
    assert.deepEqual(p.map((x) => x.length), [3, 3]);
    assert.notEqual(p[0].includes(e[0].id), p[0].includes(e[1].id));
  });
  it("formats proposés selon les poules", () => {
    assert.deepEqual(J(c.trnSuitesPossibles(1, 5, 5)), ["aucune", "finale", "demis"]);
    assert.deepEqual(J(c.trnSuitesPossibles(2, 3, 6)), ["aucune", "finale", "demis", "classement"]);
    assert.deepEqual(J(c.trnSuitesPossibles(3, 2, 6)), ["aucune"]);
  });
});

describe("Phases finales", () => {
  it("2 poules + demis + petite finale : croisement 1A-2B / 1B-2A, finale entre vainqueurs", () => {
    const r = J(c.trnMatchsCat("U13 M", eq(8), { nbPoules: 2, suite: "demis", petiteFinale: true, duree: 20 }));
    const f = r.matchs.filter((m) => m.phase === "finale");
    assert.equal(r.matchs.filter((m) => m.phase === "poule").length, 12);
    assert.deepEqual(f.map((m) => m.label), ["Demi-finale 1", "Demi-finale 2", "Petite finale", "Finale"]);
    assert.deepEqual([f[0].aRef, f[0].bRef], [{ r: "rang", poule: "A", rang: 1 }, { r: "rang", poule: "B", rang: 2 }]);
    assert.equal(f[3].aRef.r, "vainq"); assert.equal(f[2].aRef.r, "perd");
    assert.equal(c.trnRefTxt(f[3].aRef, { [f[0].id]: "Demi-finale 1" }), "Vainqueur demi-finale 1");
  });
  it("matchs de classement : un match par rang entre les deux poules", () => {
    const r = J(c.trnMatchsCat("U11", eq(7, "U11"), { nbPoules: 2, suite: "classement", duree: 15 }));
    assert.deepEqual(r.matchs.filter((m) => m.phase === "finale").map((m) => m.label), ["Match pour la 5e place", "Match pour la 3e place", "Finale"]);
  });
  it("format impossible : on retombe sur le classement des poules", () => {
    const r = J(c.trnMatchsCat("U9", eq(6, "U9"), { nbPoules: 3, suite: "demis", duree: 15 }));
    assert.equal(r.suite, "aucune");
    assert.equal(r.matchs.filter((m) => m.phase === "finale").length, 0);
  });
});

describe("Planning", () => {
  const verifier = (g, conf) => {
    const parTerrain = {}, parEquipe = {};
    for (const m of g.matchs) {
      const d = c.trnMin(m.debut), f = c.trnMin(m.fin);
      (parTerrain[m.terrain] ||= []).push([d, f]);
      for (const q of [m.a, m.b]) if (q) (parEquipe[q] ||= []).push([d, f]);
      if (conf.pause) assert.ok(f <= c.trnMin(conf.pause.debut) || d >= c.trnMin(conf.pause.fin), "pendant la pause : " + m.debut);
    }
    for (const l of Object.values(parTerrain)) { l.sort((x, y) => x[0] - y[0]); for (let i = 1; i < l.length; i++) assert.ok(l[i][0] >= l[i - 1][1] + conf.battement, "terrain chevauché"); }
    for (const l of Object.values(parEquipe)) { l.sort((x, y) => x[0] - y[0]); for (let i = 1; i < l.length; i++) assert.ok(l[i][0] >= l[i - 1][1], "équipe sur deux matchs à la fois"); }
    return parEquipe;
  };
  it("la finale est toujours le dernier match de la catégorie, après la petite finale", () => {
    for (const synchro of [true, false]) {
      const conf = { synchro, terrains: 3, cats: { "U13 M": { nbPoules: 2, suite: "demis", petiteFinale: true, duree: 20 }, "U11": { nbPoules: 1, suite: "finale", petiteFinale: true, duree: 15 } } };
      const g = J(c.trnGenerer(cfg([...eq(8), ...eq(5, "U11")], conf)));
      for (const cat of ["U13 M", "U11"]) {
        const f = g.matchs.find((m) => m.cat === cat && m.label === "Finale"), pf = g.matchs.find((m) => m.cat === cat && m.label === "Petite finale");
        assert.ok(c.trnMin(f.debut) >= c.trnMin(pf.fin), cat + " synchro=" + synchro);
      }
    }
  });
  it("deux catégories, pause de midi : pas de chevauchement, repos respecté, finales après les poules", () => {
    const conf = { pause: { debut: "12:00", fin: "13:30" }, cats: { "U13 M": { nbPoules: 2, suite: "demis", petiteFinale: true, duree: 20 }, "U11": { nbPoules: 1, suite: "finale", duree: 15 } } };
    const k = cfg([...eq(8), ...eq(5, "U11")], Object.assign({ synchro: false }, conf)), g = J(c.trnGenerer(k));
    assert.equal(g.matchs.length, 12 + 4 + 10 + 1);
    const parEquipe = verifier(g, Object.assign({ battement: 5 }, conf));
    for (const [id, l] of Object.entries(parEquipe)) for (let i = 1; i < l.length; i++) {
      const duree = id.startsWith("U11") ? 15 : 20;
      assert.ok(l[i][0] - l[i - 1][1] >= 5 + duree, "repos " + id);
    }
    const finPoules = Math.max(...g.matchs.filter((m) => m.cat === "U13 M" && m.phase === "poule").map((m) => c.trnMin(m.fin)));
    const demis = g.matchs.filter((m) => m.label.startsWith("Demi"));
    assert.ok(demis.every((m) => c.trnMin(m.debut) > finPoules));
    const finale = g.matchs.find((m) => m.cat === "U13 M" && m.label === "Finale");
    assert.ok(demis.every((d) => c.trnMin(finale.debut) > c.trnMin(d.fin)));
    assert.equal(g.hors, 0);
  });
  it("journée trop courte : les matchs hors délai sont signalés", () => {
    const g = J(c.trnGenerer(cfg(eq(8), { fin: "10:30", terrains: 1, cats: { "U13 M": { nbPoules: 1, duree: 20 } } })));
    assert.ok(g.hors > 0);
    assert.ok(g.matchs.some((m) => m.hors));
  });
  it("sans repos imposé, le planning est plus court", () => {
    const base = { terrains: 2, cats: { "U13 M": { nbPoules: 1, duree: 20 } } };
    const avec = J(c.trnGenerer(cfg(eq(6), base))), sans = J(c.trnGenerer(cfg(eq(6), Object.assign({ repos: false }, base))));
    assert.ok(c.trnMin(sans.finReelle) <= c.trnMin(avec.finReelle));
  });
});

describe("Jour J : classements et qualifiés", () => {
  const c2 = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js"]);
  const m = (id, a, b, poule = "A") => ({ id, cat: "U13", phase: "poule", poule, a, b });
  const fin = (sa, sb, o = {}) => Object.assign({ sa, sb, statut: "termine" }, o);
  it("victoire 2 pts, défaite 1 pt, forfait 0 pt", () => {
    const ms = [m("1", "A", "B"), m("2", "B", "C"), m("3", "A", "C")];
    const l = J(c2.trnClassement(["A", "B", "C"], ms, { 1: fin(30, 20), 2: fin(0, 20, { forfait: "a" }), 3: fin(25, 27) }));
    const pts = Object.fromEntries(l.map((x) => [x.id, x.pts]));
    assert.deepEqual(pts, { A: 3, B: 1, C: 4 });
    assert.deepEqual(l.map((x) => x.id), ["C", "A", "B"]);
  });
  it("égalité de points : la confrontation directe départage, avant l'écart général", () => {
    // A bat B de 1 point, B écrase C, C bat A de 1 : A, B, C à 5 pts ; entre elles, 3 pts chacune → écart entre elles
    const ms = [m("1", "A", "B"), m("2", "B", "C"), m("3", "C", "A"), m("4", "A", "D"), m("5", "B", "D"), m("6", "C", "D")];
    const res = { 1: fin(41, 40), 2: fin(60, 30), 3: fin(50, 49), 4: fin(40, 10), 5: fin(40, 39), 6: fin(40, 39) };
    const l = J(c2.trnClassement(["A", "B", "C", "D"], ms, res));
    assert.deepEqual(l.map((x) => x.id), ["B", "A", "C", "D"]); // écart entre elles : B +29, A 0, C -29
    assert.ok(l.every((x, i) => i === 3 || x.pts === 5));
  });
  it("demi-finales puis finale : les équipes apparaissent dès qu'on les connaît", () => {
    const e = Array.from({ length: 8 }, (_, i) => ({ id: "t" + i, nom: "T" + i, club: "C" + i, cat: "U13" }));
    const cfg = c.trnCfg({ trn: { equipes: e, cats: { U13: { nbPoules: 2, suite: "demis", duree: 20 } } } });
    const g = J(c2.trnGenerer(cfg)), res = {};
    assert.equal(Object.keys(J(c2.trnResoudre(g.matchs, g.poules, res))).length, 0);
    for (const x of g.matchs.filter((x) => x.poule === "A")) res[x.id] = fin(x.a < x.b ? 50 : 40, x.a < x.b ? 40 : 50);
    let r = J(c2.trnResoudre(g.matchs, g.poules, res));
    const d1 = g.matchs.find((x) => x.label === "Demi-finale 1"), d2 = g.matchs.find((x) => x.label === "Demi-finale 2"), f = g.matchs.find((x) => x.label === "Finale");
    const pa = g.poules.U13[0].equipes.slice().sort();
    assert.equal(r[d1.id].a, pa[0]); assert.equal(r[d1.id].b, null); assert.equal(r[d2.id].b, pa[1]);
    for (const x of g.matchs.filter((x) => x.poule === "B")) res[x.id] = fin(x.a < x.b ? 50 : 40, x.a < x.b ? 40 : 50);
    res[d1.id] = fin(60, 50); res[d2.id] = fin(40, 45);
    r = J(c2.trnResoudre(g.matchs, g.poules, res));
    assert.equal(r[f.id].a, r[d1.id].a); assert.equal(r[f.id].b, r[d2.id].b);
  });
  it("code de match : 6 caractères sans 0/O/1/I/L", () => {
    for (let i = 0; i < 50; i++) assert.match(c2.trnCodeMatch(), /^[A-HJ-NP-Z2-9]{6}$/);
    assert.equal(c2.trnCodeNet(" k7p-2xr "), "K7P2XR");
  });
});

describe("Équipe absente : forfait général", () => {
  const j = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js"]);
  const e4 = eq(4, "U11");
  const conf = cfg(e4, { cats: { U11: { nbPoules: 1, suite: "finale", duree: 15 } } });
  const g = j.trnGenerer(conf);
  const poule = g.matchs.filter((m) => m.phase === "poule");
  it("ses matchs non joués sont perdus 20-0 et elle a 0 point par forfait", () => {
    const abs = e4[3].id, res = {};
    // un match déjà joué avant son départ reste tel quel
    const joue = poule.find((m) => m.a === abs || m.b === abs);
    res[joue.id] = { sa: 30, sb: 10, statut: "termine" };
    const ap = J(j.trnAppliquerAbsentes(g.matchs, g.poules, res, [abs]));
    assert.deepEqual(ap.res[joue.id], { sa: 30, sb: 10, statut: "termine" });
    poule.filter((m) => m !== joue && (m.a === abs || m.b === abs)).forEach((m) => {
      const r = ap.res[m.id], cote = m.a === abs ? "a" : "b";
      assert.equal(r.forfait, cote); assert.equal(cote === "a" ? r.sb : r.sa, 20);
    });
  });
  it("qualifiée en finale : l'adversaire gagne par forfait", () => {
    const abs = e4[0].id, res = {};
    // l'équipe absente a tout gagné en poule, puis s'en va
    poule.forEach((m) => { res[m.id] = m.a === abs ? { sa: 20, sb: 0, statut: "termine" } : m.b === abs ? { sa: 0, sb: 20, statut: "termine" } : { sa: 10, sb: 8, statut: "termine" }; });
    const ap = J(j.trnAppliquerAbsentes(g.matchs, g.poules, res, [abs]));
    const f = g.matchs.find((m) => m.label === "Finale"), r = ap.res[f.id], qui = ap.resolus[f.id];
    assert.ok(qui.a === abs || qui.b === abs);
    assert.equal(r.statut, "termine"); assert.equal(r.forfait, qui.a === abs ? "a" : "b");
  });
  it("sans absente : rien ne change", () => {
    const ap = J(j.trnAppliquerAbsentes(g.matchs, g.poules, {}, []));
    assert.deepEqual(ap.res, {});
  });
});

describe("Réglages de génération (1.57.0)", () => {
  const mn = (h) => c.trnMin(h);
  it("horaire et terrains par catégorie", () => {
    const k = cfg([...eq(4, "U9"), ...eq(4, "U11")], { terrains: 4, cats: {
      U9: { nbPoules: 1, duree: 10, terrains: [1, 2] },
      U11: { nbPoules: 1, duree: 10, debut: "10:00", terrains: [3, 4] } } });
    const g = J(c.trnGenerer(k));
    for (const m of g.matchs) {
      if (m.cat === "U9") assert.ok([1, 2].includes(m.terrain), "U9 sur T1-2");
      if (m.cat === "U11") { assert.ok([3, 4].includes(m.terrain), "U11 sur T3-4"); assert.ok(mn(m.debut) >= mn("10:00")); }
    }
  });
  it("fin propre à une catégorie : matchs hors délai signalés", () => {
    const g = J(c.trnGenerer(cfg(eq(6, "U9"), { terrains: 1, cats: { U9: { nbPoules: 1, duree: 20, fin: "10:00" } } })));
    assert.ok(g.hors > 0);
  });
  it("repos minimum en minutes entre deux matchs d'une équipe", () => {
    const g = J(c.trnGenerer(cfg(eq(4), { terrains: 2, battement: 0, reposMin: 30, cats: { "U13 M": { nbPoules: 1, duree: 10 } } })));
    const parEq = {};
    for (const m of g.matchs) for (const q of [m.a, m.b]) (parEq[q] = parEq[q] || []).push(m);
    for (const l of Object.values(parEq)) {
      l.sort((x, y) => mn(x.debut) - mn(y.debut));
      for (let i = 1; i < l.length; i++) assert.ok(mn(l[i].debut) - mn(l[i - 1].fin) >= 30);
    }
    assert.equal(c.trnCfg({ trn: { reposMin: "" } }).reposMin, null);
  });
  it("les équipes choisies jouent le premier match", () => {
    const e = eq(6), k = cfg(e, { terrains: 1, premiers: [e[4].id, e[5].id], cats: { "U13 M": { nbPoules: 1, duree: 10 } } });
    const g = J(c.trnGenerer(k)), m0 = g.matchs[0];
    assert.ok([m0.a, m0.b].includes(e[4].id) || [m0.a, m0.b].includes(e[5].id));
  });
  it("toutes les places : 2 poules de 4 + demis → matchs pour la 5e et la 7e place, avant la finale", () => {
    const r = J(c.trnMatchsCat("U13 M", eq(8), { nbPoules: 2, suite: "demis", petiteFinale: true, duree: 20, toutes: true }));
    const f = r.matchs.filter((m) => m.phase === "finale").map((m) => m.label);
    assert.deepEqual(f, ["Match pour la 5e place", "Match pour la 7e place", "Demi-finale 1", "Demi-finale 2", "Petite finale", "Finale"]);
    const r1 = J(c.trnMatchsCat("U9", eq(7, "U9"), { nbPoules: 1, suite: "finale", petiteFinale: true, duree: 10, toutes: true }));
    assert.deepEqual(r1.matchs.filter((m) => m.phase === "finale").map((m) => m.label), ["Match pour la 5e place", "Petite finale", "Finale"]);
    const sans = J(c.trnMatchsCat("U13 M", eq(8), { nbPoules: 2, suite: "aucune", duree: 20, toutes: true }));
    assert.equal(sans.matchs.filter((m) => m.phase === "finale").length, 0);
  });
  it("petite finale impossible (3 équipes, une poule) ou suite impossible : un avertissement, sans planning cassé", () => {
    const a = J(c.trnMatchsCat("U9", eq(3, "U9"), { nbPoules: 1, suite: "finale", petiteFinale: true, duree: 10 }));
    assert.equal(a.matchs.filter((m) => m.label === "Petite finale").length, 0);
    assert.equal(a.avert.length, 1);
    assert.match(a.avert[0], /pas de petite finale possible avec 3 équipes/);
    const b = J(c.trnMatchsCat("U9", eq(4, "U9"), { nbPoules: 1, suite: "finale", petiteFinale: true, duree: 10 }));
    assert.equal(b.avert.length, 0);
    assert.equal(b.matchs.filter((m) => m.label === "Petite finale").length, 1);
    const d = J(c.trnMatchsCat("U9", eq(3, "U9"), { nbPoules: 1, suite: "demis", petiteFinale: true, duree: 10 }));
    assert.match(d.avert[0], /suite choisie n'est pas possible/);
    const g = J(c.trnGenerer(cfg(eq(3, "U9"), { terrains: 1, cats: { U9: { nbPoules: 1, suite: "finale", petiteFinale: true, duree: 10 } } })));
    assert.equal(g.avert.length, 1);
  });
  it("le planning complet reste jouable avec toutes les places", () => {
    const g = J(c.trnGenerer(cfg(eq(8), { terrains: 2, cats: { "U13 M": { nbPoules: 2, suite: "demis", duree: 12, toutes: true } } })));
    const fin = g.matchs.find((m) => m.label === "Finale"), cl = g.matchs.filter((m) => /place/.test(m.label));
    assert.equal(cl.length, 2);
    assert.ok(cl.every((m) => mn(m.debut) >= Math.max(...g.matchs.filter((x) => x.phase === "poule").map((x) => mn(x.fin)))));
    assert.ok(fin);
  });
});

describe("Points et départage", () => {
  const c3 = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js"]);
  const m = (id, a, b) => ({ id, cat: "U13", phase: "poule", poule: "A", a, b });
  const fin = (sa, sb, o = {}) => Object.assign({ sa, sb, statut: "termine" }, o);
  it("points réglables (victoire 3, défaite 0)", () => {
    const l = J(c3.trnClassement(["x", "y"], [m("1", "x", "y")], { 1: fin(30, 20) }, { v: 3, n: 1, d: 0, f: 0 }));
    assert.deepEqual(l.map((s) => [s.id, s.pts]), [["x", 3], ["y", 0]]);
  });
  it("égalité de points : écart général d'abord ou match entre elles d'abord", () => {
    // x bat y de 1 ; y écrase z, z bat x de 2 → x, y, z à 1 victoire chacun.
    const ms = [m("1", "x", "y"), m("2", "y", "z"), m("3", "z", "x")];
    const res = { 1: fin(31, 30), 2: fin(60, 20), 3: fin(32, 30) };
    const ecart = J(c3.trnClassement(["x", "y", "z"], ms, res, { dep: "ecart" })).map((s) => s.id);
    assert.equal(ecart[0], "y");
    const def = J(c3.trnClassement(["x", "y", "z"], ms, res)).map((s) => s.id);
    assert.equal(def.length, 3);
    assert.deepEqual(def, ecart); // sans réglage, le départage par l'écart est celui par défaut
    const direct = J(c3.trnClassement(["x", "y", "z"], ms, res, { dep: "direct" })).map((s) => s.id);
    assert.equal(direct.length, 3);
    assert.equal(c3.trnPointsNet({ v: "4", dep: "ecart" }).v, 4);
    assert.equal(c3.trnPointsNet({}).dep, "ecart");
    assert.equal(c3.trnPointsNet({ dep: "direct" }).dep, "direct");
    assert.equal(c3.trnPointsNet({ dep: "n'importe quoi" }).dep, "ecart");
  });
  it("4 équipes à 1 victoire chacune : l'écart de points général fait le classement", () => {
    // a bat b 50-40, b bat c 41-40, c bat d 70-20, d bat a 31-30 : 3 pts chacune, c a le meilleur écart
    const ms = [m("1", "a", "b"), m("2", "b", "c"), m("3", "c", "d"), m("4", "d", "a")];
    const res = { 1: fin(50, 40), 2: fin(41, 40), 3: fin(70, 20), 4: fin(31, 30) };
    const l = J(c3.trnClassement(["a", "b", "c", "d"], ms, res));
    assert.ok(l.every((x) => x.pts === 3));
    const diffs = l.map((x) => x.diff);
    assert.deepEqual(diffs, diffs.slice().sort((p, q) => q - p)); // trié par écart décroissant
    assert.equal(l[0].id, "c");
    assert.ok(l.every((x) => x.egal === true)); // toutes départagées
  });
  it("une équipe seule à son nombre de points n'est pas marquée « départagée »", () => {
    const ms = [m("1", "a", "b")];
    const l = J(c3.trnClassement(["a", "b", "c"], ms, { 1: fin(30, 20) }));
    assert.equal(l.find((x) => x.id === "a").egal, undefined);
  });
  it("la règle de départage s'écrit en toutes lettres selon le réglage", () => {
    assert.match(c3.trnRegleTxt(null), /écart de points, puis points marqués/);
    assert.match(c3.trnRegleTxt({ dep: "direct" }), /matchs entre les équipes concernées/);
  });
});

describe("Chrono de la table de marque", () => {
  const c4 = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js"]);
  it("temps restant : arrêté, en marche, jamais négatif", () => {
    assert.equal(c4.trnChronoReste({ total: 600, reste: 420, depuis: null }, 5000), 420);
    assert.equal(c4.trnChronoReste({ total: 600, reste: 420, depuis: 1000 }, 21000), 400);
    assert.equal(c4.trnChronoReste({ total: 600, reste: 10, depuis: 1 }, 60000), 0);
    assert.equal(c4.trnChronoTxt(425.2), "07:06");
    assert.deepEqual(J(c4.trnChronoNet({ total: 600 })), { total: 600, reste: 600, depuis: null, per: 1, nb: 1, pause: false });
  });
});

describe("Périodes du match", () => {
  const c5 = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js"]);
  it("durée totale = périodes + pauses, utilisée par le planning", () => {
    const k = cfg(eq(4), { cats: { "U13 M": { nbPoules: 1, duree: 5, periodes: 4, pausePer: 1 } } });
    const cc = J(c5.trnConfCat(k, "U13 M"));
    assert.equal(cc.duree, 23); assert.equal(cc.dureePer, 5); assert.equal(cc.periodes, 4);
    const g = J(c5.trnGenerer(k));
    assert.ok(g.matchs.every((m) => c5.trnMin(m.fin) - c5.trnMin(m.debut) === 23));
    assert.equal(J(c5.trnConfCat(cfg(eq(4), { cats: { "U13 M": { duree: 12 } } }), "U13 M")).duree, 12);
  });
  it("chrono : période → pause (part seule) → période suivante (attend) → fin", () => {
    const m = { duree: 5, periodes: 2, pausePer: 1 };
    const p1 = { total: 300, reste: 0, depuis: null, per: 1, nb: 2, pause: false };
    const pz = J(c5.trnChronoSuite(p1, m, 1000));
    assert.deepEqual(pz, { total: 60, reste: 60, depuis: 1000, per: 1, nb: 2, pause: true });
    const p2 = J(c5.trnChronoSuite(pz, m, 2000));
    assert.deepEqual(p2, { total: 300, reste: 300, depuis: null, per: 2, nb: 2, pause: false });
    assert.equal(c5.trnChronoSuite(p2, m, 3000), null);
    assert.equal(c5.trnChronoLib(pz), "Pause · période 2 ensuite");
  });
});

describe("Rotations : tous les terrains en même temps", () => {
  const mn = (h) => c.trnMin(h);
  it("4 U9 F + 7 U9 G sur 2 terrains : les deux terrains jouent à chaque rotation, aucune équipe deux fois", () => {
    const k = cfg([...eq(4, "U9 F"), ...eq(7, "U9 G")], { terrains: 2, debut: "12:30", fin: "16:00", battement: 5,
      cats: { "U9 F": { nbPoules: 1, duree: 10 }, "U9 G": { nbPoules: 1, duree: 8 } } });
    const g = J(c.trnGenerer(k));
    const rot = {};
    for (const m of g.matchs) (rot[m.debut] = rot[m.debut] || []).push(m);
    const l = Object.values(rot);
    assert.equal(l.length, Math.ceil(27 / 2));
    assert.ok(l.slice(0, -1).every((r) => r.length === 2));
    for (const r of l) { const eqs = r.flatMap((m) => [m.a, m.b]); assert.equal(new Set(eqs).size, eqs.length); }
    assert.equal(g.hors, 0);
  });
  it("repos réglé en minutes : strictement respecté", () => {
    const g = J(c.trnGenerer(cfg(eq(5), { terrains: 2, battement: 0, reposMin: 20, cats: { "U13 M": { nbPoules: 1, duree: 10 } } })));
    const par = {};
    for (const m of g.matchs) for (const q of [m.a, m.b]) (par[q] = par[q] || []).push(m);
    for (const x of Object.values(par)) { x.sort((a, b) => mn(a.debut) - mn(b.debut)); for (let i = 1; i < x.length; i++) assert.ok(mn(x[i].debut) - mn(x[i - 1].fin) >= 20); }
  });
});

describe("QR code de la table de marque", () => {
  const c6 = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js"]);
  it("lit le lien du match, ou un code tapé, et refuse tout autre lien", () => {
    assert.equal(c6.trnCodeDepuisQr("https://generalmanagerapp.fr/?marque=k7p2xr"), "K7P2XR");
    assert.equal(c6.trnCodeDepuisQr(" K7P-2XR "), "K7P2XR");
    assert.equal(c6.trnCodeDepuisQr("https://exemple.fr/abcdef"), "");
    assert.equal(c6.trnCodeDepuisQr("ABC"), "");
  });
});

describe("Concours dans le planning", () => {
  const mn = (h) => c.trnMin(h);
  const deux = [...eq(4, "U11 F"), ...eq(4, "U11 M")];
  const chevauche = (g, t, s, e) => g.matchs.filter((m) => (t == null || m.terrain === t) && mn(m.debut) < e && mn(m.fin) > s).length;
  it("normalise les concours : heure obligatoire, durée bornée, terrains valides", () => {
    const l = J(c.trnConcoursNet([{ nom: "  ", debut: "14:30", duree: "20", terrains: ["2", 2, "x", 99] }, { nom: "sans heure" }, { debut: "10:00", duree: 5000 }]));
    assert.equal(l.length, 2);
    assert.deepEqual(l[0], { id: "c0", nom: "Concours", debut: "14:30", duree: 20, terrains: [2], res: [] });
    assert.equal(l[1].duree, 240);
  });
  for (const synchro of [true, false]) {
    it("aucun match ne chevauche un concours sur tous les terrains (synchro " + synchro + ")", () => {
      const g = J(c.trnGenerer(cfg(deux, { synchro, concours: [{ id: "a", debut: "10:00", duree: 20 }] })));
      assert.equal(g.matchs.length, 12);
      assert.equal(chevauche(g, null, 600, 620), 0);
    });
    it("un concours sur un seul terrain laisse l'autre jouer (synchro " + synchro + ")", () => {
      const g = J(c.trnGenerer(cfg(deux, { synchro, concours: [{ id: "a", debut: "10:00", duree: 20, terrains: [1] }] })));
      assert.equal(g.matchs.length, 12);
      assert.equal(chevauche(g, 1, 600, 620), 0);
    });
  }
  it("rallonger le concours repousse la fin ; le raccourcir la ramène", () => {
    const fin = (d) => mn(J(c.trnGenerer(cfg(deux, { concours: [{ id: "a", debut: "10:00", duree: d }] }))).finReelle);
    assert.ok(fin(40) > fin(20));
    assert.ok(fin(20) >= fin(5));
  });
  it("replanifier garde les matchs joués en place et évite le concours", () => {
    const g = J(c.trnGenerer(cfg(deux, {})));
    const c2 = cfg(deux, { matchs: g.matchs, poules: g.poules, concours: [{ id: "a", debut: "10:00", duree: 20 }] });
    const figes = g.matchs.slice(0, 2).map((m) => m.id);
    const r = J(c.trnReplanifier(c2, figes, "09:25"));
    assert.equal(r.matchs.length, 12);
    for (const id of figes) { const a = g.matchs.find((m) => m.id === id), b = r.matchs.find((m) => m.id === id); assert.equal(b.debut, a.debut); assert.equal(b.terrain, a.terrain); }
    assert.equal(chevauche(r, null, 600, 620), 0);
    const apres = r.matchs.filter((m) => !figes.includes(m.id));
    assert.ok(apres.every((m) => mn(m.debut) >= mn("09:25")));
  });
});

describe("Filles / garçons et décalage", () => {
  it("lit le genre à la fin du nom de la catégorie", () => {
    assert.equal(c.trnGenreCat("U11 F"), "F");
    assert.equal(c.trnGenreCat("U13 Garçons"), "M");
    assert.equal(c.trnGenreCat("Seniors féminines"), "F");
    assert.equal(c.trnGenreCat("U9"), "");
    assert.equal(c.trnGenreCat("3x3"), "");
    assert.equal(c.trnCatBase("U15 filles"), "U15");
  });
  it("étend les niveaux en catégories filles / garçons (/ mixte)", () => {
    assert.deepEqual(J(c.trnCatsEtendre(["U9", "U11 F"], "fm")), ["U9 F", "U9 M", "U11 F"]);
    assert.deepEqual(J(c.trnCatsEtendre(["U11"], "fmx")), ["U11 F", "U11 M", "U11"]);
    assert.deepEqual(J(c.trnCatsEtendre(["U11", "U13"], "")), ["U11", "U13"]);
  });
  it("regroupe les catégories publiées par niveau pour le formulaire", () => {
    const g = J(c.trnCatsGrouper(["U9", "U11 F", "U11 M"]));
    assert.deepEqual(g.map((x) => x.niv), ["U9", "U11"]);
    assert.deepEqual(g[1].opts.map((o) => o.g), ["F", "M"]);
  });
  it("décale les matchs pas commencés et les concours à venir, pas les autres", () => {
    const c2 = cfg(eq(4), { matchs: [{ id: "a", debut: "09:00", fin: "09:20" }, { id: "b", debut: "09:25", fin: "09:45" }], concours: [{ id: "k1", debut: "08:30", duree: 20 }, { id: "k2", debut: "11:00", duree: 20 }] });
    const r = J(c.trnDecalerCalc(c2, ["a"], 15, c.trnMin("09:10")));
    assert.equal(r.matchs[0].debut, "09:00");
    assert.equal(r.matchs[1].debut, "09:40");
    assert.equal(r.matchs[1].fin, "10:00");
    assert.equal(r.concours[0].debut, "08:30");
    assert.equal(r.concours[1].debut, "11:15");
  });
});

describe("Résultats des concours", () => {
  it("classe par score, ex æquo au même rang, sans score à la fin", () => {
    const l = J(c.trnConcoursClassement([{ n: "A", s: 5 }, { n: "B", s: "8" }, { n: "C", s: 5 }, { n: "D" }, { n: "", s: 9 }, { n: "E", s: "3,5" }]));
    assert.deepEqual(l.map((x) => x.n), ["B", "A", "C", "E", "D"]);
    assert.deepEqual(l.map((x) => x.rang), [1, 2, 2, 4, null]);
  });
  it("garde les résultats dans la configuration du concours", () => {
    const k = J(c.trnConcoursNet([{ id: "k", debut: "14:00", duree: 15, res: [{ n: "  Léa ", eq: "U11 F", s: "12" }] }]))[0];
    assert.deepEqual(k.res, [{ n: "Léa", eq: "U11 F", s: 12 }]);
  });
});

describe("Passer en une poule en cours de tournoi", () => {
  const prepare = (n, conf) => { const k = cfg(eq(n), { cats: { "U13 M": Object.assign({ nbPoules: 2, duree: 10 }, conf) } }), g = J(c.trnGenerer(k)); return c.trnCfg({ trn: Object.assign({}, k, { equipes: eq(n), cats: { "U13 M": Object.assign({ nbPoules: 2, duree: 10 }, conf) }, matchs: g.matchs, poules: g.poules }) }); };
  it("garde les matchs de poule (mêmes ids), ajoute les duels manquants, une seule poule", () => {
    const k = prepare(8, {}), poules0 = k.matchs.filter((m) => m.phase === "poule");
    assert.equal(poules0.length, 12);
    const joues = poules0.slice(0, 4).map((m) => m.id);
    const r = J(c.trnFusionnerPoulesCalc(k, "U13 M", joues));
    assert.equal(r.erreur, undefined);
    const pm = r.matchs.filter((m) => m.phase === "poule");
    assert.equal(pm.length, 28);
    assert.equal(r.ajoutes, 16); assert.equal(r.gardes, 12); assert.equal(r.joues, 4);
    poules0.forEach((m) => assert.ok(pm.some((x) => x.id === m.id && x.a === m.a && x.b === m.b)));
    assert.equal(new Set(pm.map((m) => m.id)).size, 28);
    assert.equal(new Set(pm.map((m) => [m.a, m.b].sort().join("~"))).size, 28);
    assert.ok(pm.every((m) => m.poule === "A"));
    assert.equal(r.poule.equipes.length, 8);
    assert.equal(r.format.nbPoules, 1);
  });
  it("refuse si un match de phase finale a déjà commencé", () => {
    const k = prepare(8, { suite: "demis" }), fin = k.matchs.find((m) => m.phase === "finale");
    assert.ok(fin);
    const r = J(c.trnFusionnerPoulesCalc(k, "U13 M", [fin.id]));
    assert.ok(r.erreur);
  });
  it("refait la phase finale pour une poule (une finale entre le 1er et le 2e)", () => {
    const k = prepare(8, { suite: "finale" });
    const r = J(c.trnFusionnerPoulesCalc(k, "U13 M", []));
    const f = r.matchs.find((m) => m.label === "Finale");
    assert.deepEqual(f.aRef, { r: "rang", poule: "A", rang: 1 });
    assert.deepEqual(f.bRef, { r: "rang", poule: "A", rang: 2 });
  });
  it("une équipe ne joue pas deux fois le même tour parmi les matchs ajoutés", () => {
    const k = prepare(8, {}), r = J(c.trnFusionnerPoulesCalc(k, "U13 M", []));
    const parTour = {};
    r.matchs.filter((m) => m.phase === "poule").forEach((m) => { (parTour[m.tour] = parTour[m.tour] || []).push(m.a, m.b); });
    Object.values(parTour).forEach((l) => assert.equal(new Set(l).size, l.length));
  });
});

describe("Concours 1 contre 1", () => {
  const seq = (...v) => { let i = 0; return () => v[i++ % v.length]; };
  it("nombre pair : tout le monde joue, pas de qualifié d'office", () => {
    const r = J(c.trnDuelTirer(["a", "b", "c", "d"], { a: 1, b: 2, c: 3, d: 4 }, {}, seq(0.1, 0.5, 0.9)));
    assert.equal(r.bye, ""); assert.equal(r.matchs.length, 2);
    assert.deepEqual([...r.matchs.flatMap((m) => [m.a, m.b])].sort(), ["a", "b", "c", "d"]);
  });
  it("nombre impair : l'équipe la mieux classée passe d'office", () => {
    const r = J(c.trnDuelTirer(["a", "b", "c"], { a: 3, b: 1, c: 2 }, {}, seq(0.3, 0.7)));
    assert.equal(r.bye, "b"); assert.equal(r.matchs.length, 1);
    assert.ok(!r.matchs[0].a.includes("b") && r.matchs[0].b !== "b");
  });
  it("qualifié d'office : pas deux fois si un autre est dispo", () => {
    const r = J(c.trnDuelTirer(["a", "b", "c"], { a: 1, b: 2, c: 3 }, { a: 1 }, seq(0.2)));
    assert.equal(r.bye, "b");
  });
  it("sans classement : un tirage valide quand même", () => {
    const r = J(c.trnDuelTirer(["a", "b", "c", "d", "e"], {}, {}, seq(0.4)));
    assert.equal(r.matchs.length, 2); assert.ok(r.bye);
  });
  it("état : tour fini, restants, champion", () => {
    const d = c.trnDuelNet({ reps: { a: { p: "A" }, b: { p: "B" }, c: { p: "C" } }, tours: [{ bye: "c", matchs: [{ a: "a", b: "b", sa: 3, sb: 1 }] }] });
    let e = J(c.trnDuelEtat(d));
    assert.equal(e.fini, true); assert.deepEqual(e.restants.sort(), ["a", "c"]); assert.equal(e.champion, "");
    d.tours.push({ bye: "", matchs: [{ a: "a", b: "c", sa: 2, sb: 3 }] });
    e = J(c.trnDuelEtat(d)); assert.equal(e.champion, "c");
  });
  it("pas de vainqueur sans score ni en cas d'égalité", () => {
    assert.equal(c.trnDuelGagnant({ a: "a", b: "b", sa: null, sb: null }), "");
    assert.equal(c.trnDuelGagnant({ a: "a", b: "b", sa: 2, sb: 2 }), "");
    assert.equal(c.trnDuelGagnant({ a: "a", b: "b", sa: 1, sb: 3 }), "b");
  });
  it("trnDuelNet nettoie les données", () => {
    const d = J(c.trnDuelNet({ reps: { a: { p: "  Lina ", n: "7" }, b: { p: "" } }, tours: [{ matchs: [{ a: "a", b: "b", sa: "3", sb: "x" }] }] }));
    assert.deepEqual(Object.keys(d.reps), ["a"]); assert.equal(d.tours[0].matchs[0].sa, 3); assert.equal(d.tours[0].matchs[0].sb, null);
  });
});

describe("Recalculer la suite : durée des réglages", () => {
  it("une durée périmée gardée sur un match ne gonfle pas le planning", () => {
    const k = cfg(eq(6), { cats: { "U13 M": { nbPoules: 1, duree: 10 } } }), g = J(c.trnGenerer(k));
    const k2 = c.trnCfg({ trn: Object.assign({}, k, { matchs: g.matchs.map((m, i) => (i === 3 ? Object.assign({}, m, { duree: 150 }) : m)), poules: g.poules, formats: g.formats }) });
    const r = J(c.trnReplanifier(k2, [], "09:00"));
    assert.ok(r.matchs.every((m) => c.trnMin(m.fin) - c.trnMin(m.debut) === 10));
    assert.ok(c.trnMin(r.finReelle) < 14 * 60);
  });
});

describe("Limiter les matchs par équipe", () => {
  const prep = () => { const k = cfg(eq(10), { cats: { "U13 M": { nbPoules: 1, duree: 10 } } }), g = J(c.trnGenerer(k)); return c.trnCfg({ trn: Object.assign({}, k, { matchs: g.matchs, poules: g.poules, formats: g.formats }) }); };
  it("chaque équipe joue au plus N matchs, joués gardés, phase finale intacte", () => {
    const k = prep(), pm = k.matchs.filter((m) => m.phase === "poule"), joue = pm.slice(0, 5).map((m) => m.id);
    assert.equal(pm.length, 45);
    const r = J(c.trnLimiterCalc(k, "U13 M", joue, 5));
    const np = r.matchs.filter((m) => m.phase === "poule"), nb = {};
    np.forEach((m) => { nb[m.a] = (nb[m.a] || 0) + 1; nb[m.b] = (nb[m.b] || 0) + 1; });
    assert.ok(Object.values(nb).every((n) => n <= 5));
    joue.forEach((id) => assert.ok(np.some((m) => m.id === id)));
    assert.equal(r.matchs.length - np.length, k.matchs.length - 45);
    assert.equal(r.retires, 45 - np.length);
    assert.ok(np.length >= 20);
  });
  it("refuse s'il n'y a rien à retirer", () => { assert.ok(J(c.trnLimiterCalc(prep(), "U13 M", [], 20)).erreur); });
});

describe("Quarts de finale", () => {
  it("1 poule de 8 : 4 quarts, 2 demis, petite finale, finale, bien croisés", () => {
    const r = J(c.trnMatchsCat("U13 M", eq(8), { nbPoules: 1, suite: "quarts", petiteFinale: true, duree: 20 }));
    const f = r.matchs.filter((m) => m.phase === "finale");
    assert.equal(r.suite, "quarts");
    assert.deepEqual(f.map((m) => m.label), ["Quart de finale 1", "Quart de finale 2", "Quart de finale 3", "Quart de finale 4", "Demi-finale 1", "Demi-finale 2", "Petite finale", "Finale"]);
    assert.deepEqual([f[0].aRef.rang, f[0].bRef.rang], [1, 8]);
    assert.deepEqual([f[1].aRef.rang, f[1].bRef.rang], [4, 5]);
  });
  it("2 poules de 4 : quarts 1A-4B ; pas de quarts avec 2 poules de 3", () => {
    const r = J(c.trnMatchsCat("U13 M", eq(8), { nbPoules: 2, suite: "quarts", duree: 20 }));
    assert.equal(r.matchs.filter((m) => m.label.startsWith("Quart")).length, 4);
    const r2 = J(c.trnMatchsCat("U13 M", eq(6), { nbPoules: 2, suite: "quarts", duree: 20 }));
    assert.equal(r2.suite, "aucune");
  });
  it("planning : un quart est joué avant sa demi-finale", () => {
    const k = cfg(eq(8), { cats: { "U13 M": { nbPoules: 1, suite: "quarts", duree: 10 } } }), g = J(c.trnGenerer(k)), t = (l) => c.trnMin(g.matchs.find((m) => m.label === l).debut);
    assert.ok(t("Quart de finale 1") < t("Demi-finale 1") && t("Demi-finale 1") < t("Finale"));
  });
});

describe("Heures réelles des matchs joués", () => {
  it("un match prévu à 19h mais clôturé à 16h40 prend son heure réelle ; un match à l'heure ne bouge pas", () => {
    const k = cfg(eq(4), { cats: { "U13 M": { nbPoules: 1, duree: 20 } } }), g = J(c.trnGenerer(k)), cf = c.trnCfg({ trn: Object.assign({}, k, { matchs: g.matchs, poules: g.poules, formats: g.formats }) });
    const m0 = cf.matchs.find((m) => m.phase === "poule"), m1 = cf.matchs.filter((m) => m.phase === "poule")[1];
    m0.debut = "19:00"; m0.fin = "19:20";
    const clot = new Date(); clot.setHours(16, 40, 0, 0);
    const r = J(c.trnHeuresReelles(cf, [{ matchId: m0.id, statut: "termine", clotureLe: clot.getTime() }, { matchId: m1.id, statut: "termine", clotureLe: new Date().setHours(Math.floor(c.trnMin(m1.fin) / 60), c.trnMin(m1.fin) % 60, 0, 0) }], 16 * 60 + 45));
    assert.deepEqual(r[m0.id], { debut: "16:20", fin: "16:40" });
    assert.equal(r[m1.id], undefined);
  });
});

describe("Présence des équipes confirmée par le coach", () => {
  const c4 = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js"]);
  const eq = [{ id: "a", code: "AAAAAA" }, { id: "b", code: "BBBBBB" }, { id: "c" }];
  it("heure limite : jour de l'événement + HH:MM, rien si désactivé ou sans date", () => {
    const e = { date: "2026-12-20", trn: { arrivee: { on: true, limite: "08:45" } } };
    assert.equal(c4.trnArriveeLimiteMs(e), new Date("2026-12-20T08:45:00").getTime());
    assert.equal(c4.trnArriveeLimiteMs({ date: "2026-12-20", trn: { arrivee: { on: false, limite: "08:45" } } }), 0);
    assert.equal(c4.trnArriveeLimiteMs({ trn: { arrivee: { on: true, limite: "08:45" } } }), 0);
    assert.equal(c4.trnArriveeLimiteMs({ date: "2026-12-20", trn: { arrivee: { on: true, limite: "25:99" } } }), 0);
  });
  it("réglage nettoyé : heure invalide refusée, activation seulement si true", () => {
    assert.deepEqual(J(c4.trnArriveeNet({ on: "oui", limite: "ab" })), { on: false, limite: "", armeLe: 0 });
    assert.deepEqual(J(c4.trnArriveeNet({ on: true, limite: "09:15", armeLe: 5 })), { on: true, limite: "09:15", armeLe: 5 });
  });
  it("après l'heure limite, seules les équipes ni confirmées ni déjà absentes sont mises absentes", () => {
    const lim = 1000, arme = 500;
    assert.deepEqual(J(c4.trnArriveeManquantes(eq, { a: 900 }, ["c"], lim, 1001, arme)), ["b"]);
    assert.deepEqual(J(c4.trnArriveeManquantes(eq, {}, [], lim, 999, arme)), []); // avant la limite : rien
    assert.deepEqual(J(c4.trnArriveeManquantes(eq, {}, [], 0, 5000, arme)), []); // pas d'heure limite : rien
  });
  it("activé après l'heure limite (ou sans date d'activation) : personne n'est retiré", () => {
    assert.deepEqual(J(c4.trnArriveeManquantes(eq, {}, [], 1000, 2000, 1500)), []);
    assert.deepEqual(J(c4.trnArriveeManquantes(eq, {}, [], 1000, 2000, 0)), []);
    assert.deepEqual(J(c4.trnArriveeManquantes(eq, {}, [], 1000, 2000, 1000)), []);
  });
  it("une équipe rétablie (présente) n'est pas remise absente", () => {
    assert.deepEqual(J(c4.trnArriveeManquantes(eq, { a: 1, b: 1100, c: 1 }, [], 1000, 5000, 500)), []);
  });
  it("les confirmations des coachs (trn_equipes.presente) sont recopiées, sans écraser une présence déjà notée", () => {
    const docs = { AAAAAA: { presente: true, presenteLe: 700 }, BBBBBB: { presente: false } };
    assert.deepEqual(J(c4.trnArriveeFusion(eq, {}, docs)), { a: 700 });
    assert.equal(c4.trnArriveeFusion(eq, { a: 100 }, docs), null);
    assert.equal(c4.trnArriveeFusion(eq, {}, {}), null);
  });
});

describe("Concours à 3 points : finale à 2", () => {
  const r = (n, s, o = {}) => Object.assign({ n, eq: "E" + n, s }, o);
  const noms = (l) => J(l).map((x) => x.n);
  it("les 2 meilleurs vont en finale, le score de finale décide", () => {
    const res = [r("a", 21), r("b", 18), r("c", 12)];
    assert.deepEqual(noms(c.trnConcoursFinale(res).finalistes), ["a", "b"]);
    res[0].f = 9; res[1].f = 15;
    assert.equal(c.trnConcoursFinale(res).champion.n, "b");
    assert.deepEqual(noms(c.trnConcoursClassement(res)), ["b", "a", "c"]);
  });
  it("égalité pour la 2e place : barrage de tous les ex æquo avant la finale", () => {
    const res = [r("a", 21), r("b", 15), r("c", 15)];
    assert.deepEqual(noms(c.trnConcoursFinale(res).barrage), ["b", "c"]);
    assert.equal(c.trnConcoursFinale(res).finalistes.length, 0);
    res[1].q = 3;
    assert.equal(c.trnConcoursFinale(res).finalistes.length, 0);
    res[2].q = 7;
    assert.deepEqual(noms(c.trnConcoursFinale(res).finalistes), ["a", "c"]);
    res[1].q = 7;
    assert.equal(c.trnConcoursFinale(res).finalistes.length, 0);
  });
  it("égalité en finale : barrage de finale", () => {
    const res = [r("a", 21, { f: 12 }), r("b", 18, { f: 12 })];
    assert.equal(c.trnConcoursFinale(res).champion, null);
    assert.equal(c.trnConcoursFinale(res).barrageFinale.length, 2);
    assert.deepEqual(J(c.trnConcoursClassement(res)).map((x) => x.rang), [1, 1]);
    res[0].fb = 3; res[1].fb = 4;
    assert.equal(c.trnConcoursFinale(res).champion.n, "b");
  });
  it("paniers à 3 et 4 points : 1, 2 et 5 sont impossibles", () => {
    assert.deepEqual([0, 3, 4, 6, 7, 11].filter(c.trnScoreTirValide), [0, 3, 4, 6, 7, 11]);
    assert.deepEqual([1, 2, 5, 3.5, -3].filter(c.trnScoreTirValide), []);
  });
});
