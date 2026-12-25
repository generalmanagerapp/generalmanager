// Assemblée générale : quorum, poids des pouvoirs, majorité requise (js/14z-ag.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/14z-ag.js"], { authEsc: (x) => x });
const P = [{ _id: "p1", pouvoirs: ["a", "b"] }, { _id: "p2", pouvoirs: [] }, { _id: "p3", pouvoirs: [] }];
const vote = (p, ch) => ({ presenceId: p, resId: "r1", choix: ch });

describe("Assemblée générale", () => {
  it("majorité par défaut : simple en ordinaire, 2/3 en extraordinaire", () => {
    assert.equal(c.agCfg({ ag: {} }).majorite, "simple");
    assert.equal(c.agCfg({ ag: { nature: "extraordinaire" } }).majorite, "2/3");
    assert.equal(c.agCfg({ ag: { nature: "extraordinaire", majorite: "simple" } }).majorite, "simple");
    assert.equal(c.agCfg({ ag: { majorite: "n'importe" } }).majorite, "simple");
  });
  it("quorum : désactivé par défaut, sinon présents + pouvoirs", () => {
    const q = c.agQuorum(P, c.agCfg({ ag: { quorumOn: true, membres: 20, quorum: 25 } }));
    assert.equal(q.voix, 5); assert.equal(q.besoin, 5); assert.equal(q.atteint, true);
    const sans = c.agQuorum(P, c.agCfg({ ag: { membres: 20, quorum: 25 } }));
    assert.equal(sans.voix, 5); assert.equal(sans.atteint, null);
  });
  it("un vote pèse 1 + ses pouvoirs, la main levée s'ajoute", () => {
    const o = c.agResultat({ id: "r1", mainLevee: { pour: 1, contre: 0, abst: 2 } }, [vote("p1", "pour"), vote("p2", "contre"), vote("inconnu", "pour")], P, "simple");
    assert.equal(o.pour, 4); assert.equal(o.contre, 1); assert.equal(o.abst, 2); assert.equal(o.adoptee, true);
  });
  it("majorités : égalité rejetée, 2/3 et 3/4 atteints pile", () => {
    const r = (pour, contre, maj) => c.agResultat({ id: "r1", mainLevee: { pour, contre, abst: 5 } }, [], [], maj).adoptee;
    assert.equal(r(3, 3, "simple"), false);
    assert.equal(r(4, 2, "2/3"), true);
    assert.equal(r(3, 2, "2/3"), false);
    assert.equal(r(3, 1, "3/4"), true);
    assert.equal(r(5, 2, "3/4"), false);
    assert.equal(r(0, 0, "simple"), false);
  });
  it("majorité absolue : plus de la moitié des présents et représentés, et majorité propre à une résolution", () => {
    const r = (pour, contre, extra) => c.agResultat(Object.assign({ id: "r1", majorite: "absolue" }, extra), [vote("p1", "pour")], P, "simple").adoptee;
    assert.equal(r(), true);                                   // 3 voix sur 5
    assert.equal(c.agResultat({ id: "r1", majorite: "absolue" }, [vote("p2", "pour")], P, "simple").adoptee, false);
    assert.equal(c.agResultat({ id: "r1" }, [vote("p2", "pour")], P, "simple").adoptee, true);
  });
  it("élection à la majorité relative : pouvoirs comptés, main levée, égalité non départagée", () => {
    const res = { id: "r1", candidats: ["Ana", "Ben", "Cléo"], sieges: 1 };
    const o = c.agResultat(res, [vote("p1", "c1"), vote("p2", "c0"), vote("p3", "c0.c1")], P, "simple");
    assert.equal(o.liste[0].nom, "Ben"); assert.equal(o.liste[0].voix, 3); assert.equal(o.liste[0].elu, true);
    assert.equal(o.liste[1].voix, 2); assert.equal(o.liste[1].elu, false);   // un seul choix retenu par bulletin
    const eg = c.agResultat(Object.assign({}, res, { mainLevee: { voix: [2, 2, 0] } }), [], P, "simple");
    assert.equal(eg.egalite, true); assert.equal(eg.liste.filter((x) => x.elu).length, 0);
    const deux = c.agResultat(Object.assign({}, res, { sieges: 2 }), [vote("p1", "c0.c2"), vote("p2", "c2")], P, "simple");
    assert.deepEqual(deux.liste.filter((x) => x.elu).map((x) => x.nom), ["Cléo", "Ana"]);
  });
  it("code de séance : 8 caractères sans confusion, affiché en 2 groupes ; anciens codes à 6 chiffres lisibles", () => {
    for (let k = 0; k < 50; k++) assert.match(c.agCodeNouveau(), /^[A-HJ-NP-Z2-9]{8}$/);
    assert.equal(c.agCodeTxt("ABCD2345"), "ABCD 2345");
    assert.equal(c.agCodeTxt("482913"), "482 913");
  });
  it("heure de fin : proposée d'après « 19h - 21h », ms = date + heure, vide = pas de fermeture", () => {
    assert.equal(c.agHeureFinDefaut({ heure: "19h - 21h" }), "21:00");
    assert.equal(c.agHeureFinDefaut({ heure: "9h30 - 11h15" }), "11:15");
    assert.equal(c.agHeureFinDefaut({ heure: "19h" }), "");
    assert.equal(c.agCfg({ ag: { heureFin: "21:00" } }).heureFin, "21:00");
    assert.equal(c.agCfg({ ag: { heureFin: "n'importe" } }).heureFin, "");
    assert.equal(c.agFinMs({ date: "2026-12-04" }, { heureFin: "21:00" }), new Date(2026, 11, 4, 21, 0, 0).getTime());
    assert.equal(c.agFinMs({ date: "2026-12-04" }, { heureFin: "" }), 0);
    assert.equal(c.agFinMs({ date: "" }, { heureFin: "21:00" }), 0);
  });
});
