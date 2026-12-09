// Visite guidée (js/09g-visite.js) : la bulle se place à côté de l'élément montré, centrée dessus, jamais hors de l'écran.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { charger } from "./contexte.js";

const c = charger(["js/09g-visite.js"]);
const V = { w: 390, h: 844 }, B = { w: 330, h: 170 };
const dans = (p, b = B) => p.x >= 12 && p.y >= 12 && p.x + b.w <= V.w - 12 && p.y + b.h <= V.h - 12;
const centre = (z, p) => p.x + p.fl; // abscisse de la pointe de la flèche

describe("Visite guidée : placement de la bulle", () => {
  it("sous un bouton en haut, centrée dessus, flèche vers le haut", () => {
    const z = { x: 150, y: 100, w: 90, h: 40 }, p = c.visitePlacer(z, B, V, 60);
    assert.equal(p.cote, "bas"); assert.ok(p.y >= z.y + z.h); assert.ok(dans(p));
    assert.equal(centre(z, p), z.x + z.w / 2);
  });
  it("au-dessus d'un élément en bas de l'écran (barre du bas)", () => {
    const z = { x: 300, y: 780, w: 70, h: 50 }, p = c.visitePlacer(z, B, V, 60);
    assert.equal(p.cote, "haut"); assert.ok(p.y + B.h <= z.y); assert.ok(dans(p));
  });
  it("élément collé au bord droit : la bulle reste dans l'écran, la flèche pointe quand même dessus", () => {
    const z = { x: 330, y: 120, w: 50, h: 40 }, p = c.visitePlacer(z, B, V, 60);
    assert.ok(dans(p)); assert.equal(centre(z, p), Math.min(z.x + z.w / 2, p.x + B.w - 22));
  });
  it("ne passe jamais sous l'en-tête", () => {
    const z = { x: 20, y: 300, w: 350, h: 400 }, p = c.visitePlacer(z, B, V, 70);
    assert.ok(p.y >= 70); assert.ok(dans(p));
  });
  it("sur ordinateur (grand écran) aussi", () => {
    const W = { w: 1366, h: 860 }, z = { x: 1140, y: 100, w: 190, h: 50 }, p = c.visitePlacer(z, B, W, 66);
    assert.equal(p.cote, "bas"); assert.ok(p.x + B.w <= W.w - 12); assert.equal(centre(z, p), z.x + z.w / 2);
  });
});

describe("Visite guidée : contenu", () => {
  it("chaque écran a 1 à 10 étapes courtes, sans texte dans les sélecteurs", () => {
    for (const [id, l] of Object.entries(c.VISITES_ROLES).flatMap(([r, m]) => Object.entries(m).map(([k, v]) => [r + ":" + k, v]))) {
      assert.ok(l.length >= 1 && l.length <= 10, id + " : " + l.length + " étapes");
      for (const e of l) {
        assert.ok(e.sel && e.t && e.d, id + " : étape incomplète");
        assert.ok(e.t.length <= 32, id + " : titre trop long « " + e.t + " »");
        assert.ok(e.d.length <= 125, id + " : texte trop long « " + e.d + " »");
        assert.doesNotMatch(e.sel, /:contains|has-text/, id + " : sélecteur basé sur un texte");
      }
    }
  });
  it("chaque profil a ses visites, le coach compris", () => {
    assert.ok(Object.keys(c.VISITES_ROLES.coach).includes("coach-equipe"));
    assert.ok(Object.keys(c.VISITES_ROLES.parent).includes("parent-home"));
    assert.ok(Object.keys(c.VISITES_ROLES.joueur).includes("joueur"));
    assert.ok(Object.keys(c.VISITES_ROLES.dirigeant).includes("licences"));
  });
  it("le bouton « ? » existe dans l'en-tête et showScr prévient la visite", () => {
    assert.match(readFileSync(new URL("../../index.html", import.meta.url), "utf8"), /id="hdr-aide-btn"[^>]*onclick="visiteLancer\(\)"/);
    assert.match(readFileSync(new URL("../../js/03-nav-portal.js", import.meta.url), "utf8"), /visiteEcran\(id\)/);
  });
});
