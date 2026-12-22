// Retard automatique d'un tournoi (functions/trn-retard.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { charger } from "./contexte.js";
const { trnRetardCalc, resteChrono } = createRequire(import.meta.url)("../../functions/trn-retard.js");
const J = (x) => JSON.parse(JSON.stringify(x));
const h = (s) => { const [a, b] = s.split(":").map(Number); return a * 60 + b; };
const T0 = new Date("2026-12-20T00:00:00").getTime(), ms = (s) => T0 + h(s) * 60000;
const m = (id, debut, terrain, a, b, o = {}) => Object.assign({ id, debut, fin: ("0" + Math.floor((h(debut) + 10) / 60)).slice(-2) + ":" + ("0" + ((h(debut) + 10) % 60)).slice(-2), terrain, a, b, cat: "U18", phase: "poule", poule: "A" }, o);
// Deux terrains, départs communs toutes les 15 min (10 min + 5 de battement).
const base = () => [m("1", "10:00", 1, "a", "b"), m("2", "10:00", 2, "c", "d"), m("3", "10:15", 1, "e", "f"), m("4", "10:15", 2, "g", "h"), m("5", "10:30", 1, "a", "c"), m("6", "10:30", 2, "b", "d")];
const fini = (id, le) => ({ matchId: id, statut: "termine", clotureLe: ms(le), majLe: ms(le) });
const enCours = (id, maj, chrono) => ({ matchId: id, statut: "encours", majLe: ms(maj), duree: 10, pausePer: 0, chrono });
const calc = (t, codes, now) => J(trnRetardCalc(Object.assign({ matchs: base(), battement: 5 }, t), codes, h(now), ms(now)));
const heures = (r) => Object.fromEntries(r.matchs.map((x) => [x.id, x.debut]));

describe("Retard automatique du tournoi", () => {
  it("à l'heure : rien ne bouge", () => { assert.equal(calc({}, [fini("1", "10:10"), fini("2", "10:11")], "10:12"), null); });
  it("terrains synchronisés : un seul match déborde, les deux terrains repartent ensemble", () => {
    const r = calc({}, [enCours("1", "10:18"), fini("2", "10:10")], "10:18");
    assert.deepEqual(heures(r), { 1: "10:00", 2: "10:00", 3: "10:25", 4: "10:25", 5: "10:40", 6: "10:40" });
  });
  it("terrains indépendants : seul le terrain en retard (et ses équipes) est décalé", () => {
    const r = calc({ synchro: false, repos: false }, [enCours("1", "10:18"), fini("2", "10:10"), enCours("4", "10:16")], "10:18"), x = heures(r);
    assert.equal(x[3], "10:25"); assert.equal(x[4], "10:15"); assert.equal(x[5], "10:40"); assert.equal(x[6], "10:30");
  });
  it("relancer le calcul ne décale pas deux fois", () => {
    const codes = [enCours("1", "10:18"), fini("2", "10:10")], r = calc({}, codes, "10:18");
    assert.equal(calc({ matchs: r.matchs }, codes, "10:18"), null); assert.equal(calc({ matchs: r.matchs }, codes, "10:20"), null);
  });
  it("le chrono de la table annonce la fin avant même le dépassement", () => {
    const r = calc({}, [enCours("1", "10:09", { total: 600, reste: 600, depuis: ms("10:08"), per: 1, nb: 1 }), fini("2", "10:09")], "10:10");
    assert.equal(heures(r)[3], "10:25");
  });
  it("un trou (pause de midi) absorbe le retard", () => {
    const l = base(); l[4] = m("5", "11:30", 1, "a", "c"); l[5] = m("6", "11:30", 2, "b", "d");
    const x = heures(calc({ matchs: l }, [enCours("1", "10:18"), fini("2", "10:10")], "10:18"));
    assert.equal(x[3], "10:25"); assert.equal(x[5], "11:30"); assert.equal(x[6], "11:30");
  });
  it("moins de 3 minutes : toléré", () => { assert.equal(calc({}, [fini("1", "10:12"), fini("2", "10:12")], "10:12"), null); });
  it("jamais avancé, jamais touché aux matchs joués ou en cours", () => {
    const r = calc({}, [fini("1", "10:05"), fini("2", "10:05")], "10:06"); assert.equal(r, null);
  });
  it("match prévu mais pas lancé : la suite glisse", () => {
    const r = calc({}, [fini("1", "10:10"), fini("2", "10:10")], "10:20"); assert.equal(heures(r)[3], "10:20"); assert.equal(heures(r)[5], "10:35");
  });
  it("concours : il attend la fin du match et repousse la suite", () => {
    const l = base(); l[4] = m("5", "10:50", 1, "a", "c"); l[5] = m("6", "10:50", 2, "b", "d");
    const r = calc({ matchs: l, concours: [{ id: "k", nom: "3 points", debut: "10:30", duree: 15, terrains: [] }] }, [enCours("1", "10:18"), fini("2", "10:10")], "10:18");
    assert.equal(r.concours[0].debut, "10:40"); assert.equal(heures(r)[5], "11:00");
  });
  it("phase finale : attend le dernier match de sa poule, sur un autre terrain", () => {
    const l = [m("1", "10:00", 1, "a", "b"), m("F", "10:15", 2, null, null, { phase: "finale", poule: undefined, aRef: { r: "rang", poule: "A", rang: 1 }, bRef: { r: "rang", poule: "A", rang: 2 } })];
    assert.equal(heures(calc({ matchs: l, synchro: false, repos: false }, [enCours("1", "10:20")], "10:20")).F, "10:25");
  });
  it("sécurités : option coupée, tournoi pas commencé, plus d'activité depuis une heure", () => {
    const codes = [enCours("1", "10:18"), fini("2", "10:10")];
    assert.equal(calc({ retardAuto: false }, codes, "10:18"), null); assert.equal(calc({}, [], "10:40"), null); assert.equal(calc({}, codes, "11:30"), null);
  });
  it("reste d'un chrono en plusieurs périodes", () => {
    assert.equal(resteChrono({ total: 600, reste: 300, depuis: null, per: 1, nb: 2 }, { duree: 10, pausePer: 2 }, 0), 17);
    assert.equal(resteChrono({ total: 120, reste: 60, depuis: null, per: 1, nb: 2, pause: true }, { duree: 10, pausePer: 2 }, 0), 11);
  });
  // Vrais plannings générés, retards au hasard : jamais deux matchs en même temps pour un terrain ou une équipe.
  it("300 journées au hasard : aucun chevauchement, départs communs gardés, ordre gardé", () => {
    const c = charger(["js/14e-tournoi.js"]); let g = 7; const rnd = () => (g = (g * 48271) % 2147483647) / 2147483647;
    for (let n = 0; n < 300; n++) {
      const eqs = Array.from({ length: 5 + Math.floor(rnd() * 8) }, (_, i) => ({ id: "q" + i, nom: "E" + i, club: "C" + i, cat: i % 2 && n % 3 ? "U18" : "U13" }));
      const sync = rnd() > .4, t = { equipes: eqs, terrains: 1 + Math.floor(rnd() * 3), debut: "09:00", fin: "20:00", battement: 5, synchro: sync, repos: rnd() > .5, pause: rnd() > .5 ? { debut: "11:00", fin: "12:00" } : null,
        cats: { U18: { nbPoules: 1, suite: "demis", duree: 10 }, U13: { nbPoules: 1, suite: "finale", duree: 8 } }, concours: rnd() > .6 ? [{ id: "k", nom: "K", debut: "10:30", duree: 20, terrains: [] }] : [] };
      const pl = J(c.trnGenerer(c.trnCfg({ trn: t }))).matchs; t.matchs = pl;
      const joues = Math.floor(pl.length * rnd() * .7), codes = [];
      for (let i = 0; i <= joues && i < pl.length; i++) codes.push(i < joues ? fini(pl[i].id, pl[i].fin) : null);
      const k = pl[joues]; if (!k) continue;
      const now = h(k.fin) + Math.floor(rnd() * 25), nowS = ("0" + Math.floor(now / 60)).slice(-2) + ":" + ("0" + (now % 60)).slice(-2);
      codes[joues] = enCours(k.id, nowS);
      const r = J(trnRetardCalc(t, codes, now, ms(nowS))); if (!r) continue;
      const libres = r.matchs.filter((x) => !codes.some((y) => y.matchId === x.id));
      const items = libres.map((x) => ({ d: h(x.debut), f: h(x.fin), ter: x.terrain, eq: [x.a, x.b].filter(Boolean), id: x.id }));
      for (let i = 0; i < items.length; i++) {
        assert.ok(items[i].d >= h(pl.find((x) => x.id === items[i].id).debut), "avancé");
        for (let j = i + 1; j < items.length; j++) {
          const x = items[i], y = items[j], croise = x.d < y.f && y.d < x.f;
          if (croise) { assert.notEqual(x.ter, y.ter, "terrain " + n); assert.ok(!x.eq.some((q) => y.eq.includes(q)), "équipe " + n); }
          const ox = pl.find((z) => z.id === x.id), oy = pl.find((z) => z.id === y.id);
          if (sync && ox.debut === oy.debut) assert.equal(x.d, y.d, "départ commun " + n);
        }
      }
      const enCoursFin = now; items.filter((x) => x.ter === k.terrain).forEach((x) => assert.ok(x.d + 2 >= enCoursFin, "part avant la fin du match en cours"));
      assert.equal(trnRetardCalc(Object.assign({}, t, { matchs: r.matchs, concours: r.concours }), codes, now, ms(nowS)), null, "pas stable " + n);
    }
  });
});
