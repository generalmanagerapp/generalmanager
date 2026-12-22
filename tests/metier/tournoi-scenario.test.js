// Tournoi : « ce qu'il faut faire » (js/14yf-tournoi-scenario.js), comparé à une vérification exhaustive.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/14e-tournoi.js", "js/14f-tournoi-jourj.js", "js/14yf-tournoi-scenario.js"]);
const eqs = (n) => "abcdef".slice(0, n).split("").map((id) => ({ id, nom: id.toUpperCase(), club: id, cat: "U" }));
const cree = (n, suite = "demis") => J(c.trnMatchsCat("U", eqs(n), { nbPoules: 1, suite, duree: 10 })).matchs;
const M = 12;
const scen = (ms, res, id, n, regle) => J(c.trnScenario({ id, equipes: eqs(n).map((q) => q.id), poule: "A", cat: "U", matchs: ms, res, regle, classer: c.trnClassement, plafond: M }));
const joue = (ms, x, y, sx, sy, res) => { const m = ms.find((k) => k.phase === "poule" && [k.a, k.b].includes(x) && [k.a, k.b].includes(y)); res[m.id] = { statut: "termine", sa: m.a === x ? sx : sy, sb: m.a === x ? sy : sx }; return m; };
const R = (o = {}) => Object.assign({ v: 2, n: 1, d: 1, f: 0, dep: "ecart" }, o);

describe("Scénario pour la finale", () => {
  it("l'exemple d'Ahmed : 3e, il faut gagner d'une marge précise pour passer 2e", () => {
    const ms = cree(4, "finale"), res = {};
    joue(ms, "a", "b", 10, 5, res); joue(ms, "a", "c", 10, 4, res); joue(ms, "a", "d", 12, 2, res); joue(ms, "b", "d", 9, 4, res); joue(ms, "c", "d", 4, 6, res);
    // b : 1 v, 1 d (écart 0) ; c : 0 v, 2 d (écart -8) ; d : 1 v 2 d (écart -13). Reste b-c.
    const s = scen(ms, res, "c", 4, R()); assert.equal(s.mode, "dernier"); assert.equal(s.adv, "b");
    const deux = s.cibles.find((x) => x.rang === 2); assert.equal(deux.etat, "marge"); assert.equal(deux.sur, 5);
    assert.equal(s.cibles.find((x) => x.rang === 1).etat, "impossible");
    const t = J(c.trnScenarioPhrases(s, (i) => i.toUpperCase())); assert.ok(t.some((p) => /Gagnez de \{n\} points ou plus/.test(p.t) && p.v.n === 5 && p.v.adv === "B"));
  });
  it("déjà qualifié / plus possible", () => {
    const ms = cree(4, "finale"), res = {};
    joue(ms, "a", "b", 10, 5, res); joue(ms, "a", "c", 10, 4, res); joue(ms, "a", "d", 10, 2, res); joue(ms, "b", "c", 10, 2, res); joue(ms, "c", "d", 10, 5, res);
    assert.equal(scen(ms, res, "a", 4, R()).cibles[0].etat, "assure"); assert.equal(scen(ms, res, "a", 4, R()).mode, "attente");
    assert.equal(scen(ms, res, "d", 4, R()).cibles[0].etat, "impossible");
  });
  it("il dépend des autres : le match à surveiller est nommé", () => {
    const ms = cree(4, "finale"), res = {};
    joue(ms, "a", "b", 10, 9, res); joue(ms, "c", "a", 10, 9, res); joue(ms, "a", "d", 12, 0, res); joue(ms, "b", "c", 10, 9, res);
    const s = scen(ms, res, "a", 4, R()); assert.equal(s.mode, "attente");
    assert.ok(s.cibles.every((x) => x.etat !== "impossible"));
  });
  it("destinations : demies pour les 4 premiers, adversaire indiqué", () => {
    const s = scen(cree(5), {}, "a", 5, R()); assert.deepEqual(s.dest.map((d) => [d.rang, d.label, d.titre]), [[1, "Demi-finale 1", true], [2, "Demi-finale 2", true], [3, "Demi-finale 2", true], [4, "Demi-finale 1", true]]);
    assert.equal(s.qualif, 4);
  });
  it("petite finale et matchs de classement ne comptent pas comme un objectif", () => {
    const ms = J(c.trnMatchsCat("U", eqs(5), { nbPoules: 1, suite: "finale", petiteFinale: true, duree: 10 })).matchs;
    assert.equal(scen(ms, {}, "a", 5, R()).qualif, 2);
  });
  it("début de tournoi : nombre de victoires, réponse rapide", () => {
    const t = Date.now(), s = scen(cree(5), {}, "a", 5, R()); assert.ok(Date.now() - t < 2500, "trop lent : " + (Date.now() - t));
    assert.equal(s.mode, "encore"); assert.equal(s.cibles.find((x) => x.rang === 1).vSur, 4);
  });
  it("trop de matchs : aucune promesse", () => { const s = scen(cree(6), {}, "a", 6, R()); assert.equal(s.mode, "tot"); assert.equal(J(c.trnScenarioPhrases(s, String)).length, 1); });

  // Vérité : tous les scores possibles des autres matchs (écarts 1 à M, points marqués variés), poules au hasard.
  it("150 fins de poule au hasard : « assuré » et « possible » vérifiés par force brute, 2 règles", () => {
    let g = 11; const rnd = () => (g = (g * 48271) % 2147483647) / 2147483647; let nMarge = 0, nDep = 0;
    for (let k = 0; k < 150; k++) {
      const n = 4 + (k % 2), ms = cree(n, "finale"), pm = ms.filter((m) => m.phase === "poule"), res = {}, regle = R({ dep: k % 3 ? "ecart" : "direct" });
      const ordre = pm.map((m) => [rnd(), m]).sort((x, y) => x[0] - y[0]).map((x) => x[1]), libres = ordre.slice(0, 2);
      ordre.slice(2).forEach((m) => { const e = 1 + Math.floor(rnd() * M), w = e + Math.floor(rnd() * (M + 1 - e)); res[m.id] = { statut: "termine", sa: rnd() < .5 ? w : w - e, sb: 0 }; res[m.id].sb = res[m.id].sa === w ? w - e : w; });
      for (const { id } of eqs(n)) {
        const nous = libres.filter((m) => [m.a, m.b].includes(id)); if (nous.length !== 1) continue;
        const s = scen(ms, res, id, n, regle), autre = libres.find((m) => m !== nous[0]), sc = [];
        for (let e = 1; e <= M; e++) for (const w of new Set([e, Math.min(M, e + 3), M])) sc.push([w, w - e], [w - e, w]);
        const rg = (pour, contre, x) => { const m = nous[0], r = { ...res, [m.id]: { statut: "termine", sa: m.a === id ? pour : contre, sb: m.a === id ? contre : pour }, [autre.id]: { statut: "termine", sa: x[0], sb: x[1] } }; return c.trnClassement(eqs(n).map((q) => q.id), pm, r, regle).find((z) => z.id === id).rang; };
        for (const ci of s.cibles) {
          const pire = (mg) => Math.max(...sc.flatMap((x) => [0, M - Math.abs(mg)].map((b) => rg(b + Math.max(mg, 0), b + Math.max(-mg, 0), x))));
          const mieux = (mg) => Math.min(...sc.flatMap((x) => [0, M - Math.abs(mg)].map((b) => rg(b + Math.max(mg, 0), b + Math.max(-mg, 0), x))));
          if (ci.sur !== null) { nMarge++; assert.ok(pire(ci.sur) <= ci.rang, "promesse fausse " + k + id); const av = ci.sur === 1 ? -1 : ci.sur - 1; if (av >= -M) assert.ok(pire(av) > ci.rang, "marge trop haute " + k + id); }
          else { nDep++; assert.ok(pire(M) > ci.rang, "raté " + k + id); }
          if (ci.possible === null) assert.ok(mieux(M) > ci.rang, "dit impossible à tort " + k + id); else assert.ok(mieux(ci.possible) <= ci.rang, "dit possible à tort " + k + id);
        }
      }
    }
    assert.ok(nMarge > 60 && nDep > 20, nMarge + "/" + nDep);
  });
  it("250 poules à moitié jouées, suites tirées au sort : aucune promesse démentie, aucun « plus possible » faux", () => {
    let g = 23; const rnd = () => (g = (g * 48271) % 2147483647) / 2147483647, score = () => { const e = 1 + Math.floor(rnd() * M), b = Math.floor(rnd() * (M + 1 - e)); return rnd() < .5 ? [b + e, b] : [b, b + e]; };
    const vu = {};
    for (let k = 0; k < 250; k++) {
      const n = 4 + (k % 3), pm = cree(n, "finale"), poule = pm.filter((m) => m.phase === "poule"), res = {}, regle = R({ dep: k % 2 ? "ecart" : "direct" });
      const l = poule.map((m) => [rnd(), m]).sort((x, y) => x[0] - y[0]).map((x) => x[1]), nb = 2 + Math.floor(rnd() * 5); l.slice(nb).forEach((m) => { const [sa, sb] = score(); res[m.id] = { statut: "termine", sa, sb }; });
      for (const { id } of eqs(n)) {
        const s = scen(pm, res, id, n, regle); if (!s.cibles) continue;
        for (let t = 0; t < 25; t++) {
          const r = { ...res }; let marge = 0, v = 0;
          l.slice(0, nb).forEach((m) => { const [sa, sb] = score(); r[m.id] = { statut: "termine", sa, sb }; const mg = m.a === id ? sa - sb : m.b === id ? sb - sa : 0; if (mg) marge = mg; if (mg > 0) v++; });
          const rang = c.trnClassement(eqs(n).map((q) => q.id), poule, r, regle).find((z) => z.id === id).rang;
          for (const x of s.cibles) {
            vu[s.mode + x.etat] = 1; const ou = "poule " + k + " " + id + " place " + x.rang + " " + JSON.stringify(x);
            if (x.etat === "assure") assert.ok(rang <= x.rang, ou); if (x.etat === "impossible") assert.ok(rang > x.rang, ou);
            if (x.sur != null && marge >= x.sur) assert.ok(rang <= x.rang, "marge " + ou); if (x.possible != null && marge < x.possible) assert.ok(rang > x.rang, "possible " + ou);
            if (x.vSur != null && v >= x.vSur) assert.ok(rang <= x.rang, "victoires " + ou); if (x.vMin != null && v < x.vMin) assert.ok(rang > x.rang, "min " + ou);
            if (rang <= x.rang) x.aide.forEach((a) => { const m = poule.find((z) => z.id === a.match); assert.equal(r[m.id].sa > r[m.id].sb ? m.a : m.b, a.gagne, "aide " + ou); });
          }
        }
      }
    }
    assert.ok(Object.keys(vu).length >= 9, Object.keys(vu).join());
  });
});
