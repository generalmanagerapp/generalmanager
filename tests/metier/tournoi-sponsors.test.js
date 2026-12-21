// Partenaires du grand écran (js/14yb-tournoi-sponsors.js) : validation et publication.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const J = (x) => JSON.parse(JSON.stringify(x));
const c = charger(["js/14e-tournoi.js", "js/14yb-tournoi-sponsors.js"]);
const PNG = "data:image/png;base64,iVBORw0KGgo=";

describe("Partenaires du grand écran", () => {
  it("par défaut : désactivé, durée 8 s, aucun partenaire", () => {
    assert.deepEqual(J(c.trnSponsorsNet(undefined)), { on: false, duree: 8, clubs: false, items: [] });
    assert.equal(c.trnSponsorsPub(undefined), null);
  });
  it("la durée reste entre 5 et 20 secondes", () => {
    assert.equal(c.trnSponsorsNet({ duree: 1 }).duree, 5);
    assert.equal(c.trnSponsorsNet({ duree: 99 }).duree, 20);
    assert.equal(c.trnSponsorsNet({ duree: "12" }).duree, 12);
  });
  it("seules les images data: png/jpeg/webp sont gardées (ni lien externe, ni SVG, ni script)", () => {
    const l = J(c.trnSponsorsNet({ on: true, items: [
      { nom: "A", logo: PNG }, { nom: "B", logo: "https://evil.example/a.png" }, { nom: "C", logo: "data:image/svg+xml;base64,PHN2Zz4=" },
      { nom: "D", logo: "javascript:alert(1)" }, { nom: "E", logo: 'data:image/png;base64,AAAA" onerror="x' }] }).items);
    assert.equal(l.length, 5);
    assert.equal(l[0].logo, PNG);
    l.slice(1).forEach((x) => assert.equal(x.logo, ""));
  });
  it("un partenaire sans nom ni logo est retiré ; terrains nettoyés ; 12 partenaires au plus", () => {
    const items = Array.from({ length: 20 }, (_, i) => ({ nom: "P" + i, t: ["1", 1, 13, "x", 2] }));
    const n = J(c.trnSponsorsNet({ on: true, items: items.concat([{ nom: "", logo: "" }]) }).items);
    assert.equal(n.length, 12);
    assert.deepEqual(n[0].t, [1, 2]);
  });
  it("logo trop lourd refusé, total plafonné", () => {
    const gros = "data:image/png;base64," + "A".repeat(70000);
    assert.equal(c.trnSponsorsNet({ items: [{ nom: "X", logo: gros }] }).items[0].logo, "");
    const moyen = "data:image/png;base64," + "A".repeat(50000);
    const l = c.trnSponsorsNet({ items: Array.from({ length: 10 }, (_, i) => ({ nom: "P" + i, logo: moyen })) }).items;
    assert.ok(l.filter((x) => x.logo).length <= 7);
  });
  it("publication : rien si désactivé ou vide, sinon durée + partenaires", () => {
    assert.equal(c.trnSponsorsPub({ on: false, items: [{ nom: "A" }] }), null);
    assert.equal(c.trnSponsorsPub({ on: true, items: [] }), null);
    const p = J(c.trnSponsorsPub({ on: true, duree: 10, clubs: true, items: [{ nom: "A", logo: PNG, t: [2] }] }));
    assert.deepEqual(p, { duree: 10, clubs: true, items: [{ nom: "A", logo: PNG, t: [2] }] });
  });
  it("logos d'équipes : petits et valides seulement", () => {
    const l = J(c.trnEquipeLogosPub([{ id: "a", logo: PNG }, { id: "b", logo: "http://x/y.png" }, { id: "c", logo: "data:image/png;base64," + "A".repeat(20000) }, { id: "d" }]));
    assert.deepEqual(l, { a: PNG });
  });
  it("trnCfg garde les partenaires réglés", () => {
    const cfg = c.trnCfg({ trn: { sponsors: { on: true, duree: 7, items: [{ nom: "A" }] } } });
    assert.equal(cfg.sponsors.on, true); assert.equal(cfg.sponsors.duree, 7); assert.equal(cfg.sponsors.items.length, 1);
  });
});
