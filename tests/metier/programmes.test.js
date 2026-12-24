// Messages programmés : délai demandé côté appli, et droits revérifiés au moment de l'envoi (functions/programmes.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { charger } from "./contexte.js";

const { peutEncoreEcrire } = createRequire(import.meta.url)("../../functions/programmes.js");
const c = charger(["js/16c-programmes.js"]);

describe("Programmer un message", () => {
  const maintenant = new Date("2026-12-24T23:00:00").getTime();
  it("15 minutes minimum, un an maximum", () => {
    assert.match(c.progErreur(c.progInstant("2026-12-24", "23:14"), maintenant), /15 minutes/);
    assert.equal(c.progErreur(c.progInstant("2026-12-24", "23:15"), maintenant), "");
    assert.match(c.progErreur(c.progInstant("2028-01-01", "10:00"), maintenant), /an maximum/);
    assert.ok(c.progErreur(c.progInstant("", ""), maintenant));
  });
});

describe("Droits revérifiés à l'envoi", () => {
  const base = { coll: "channels", convId: "general", uid: "u1", club: { plan: "premium" }, conv: {}, maintenant: Date.now() };
  const ok = (compte, plus) => peutEncoreEcrire({ ...base, compte, ...plus });
  it("compte retiré : rien ne part", () => assert.equal(ok(null), false));
  it("parent sur un canal ouvert, pas sur le canal des coachs", () => {
    assert.equal(ok({ roles: ["parent"] }), true);
    assert.equal(ok({ roles: ["parent"] }, { convId: "coachs" }), false);
  });
  it("canal réservé : sorti de la liste = plus d'envoi", () => {
    const conv = { members: ["06"], tels: ["06"] };
    assert.equal(ok({ roles: ["coach"], phone: "06" }, { conv }), true);
    assert.equal(ok({ roles: ["coach"], phone: "07" }, { conv }), false);
  });
  it("accès limité : messagerie fermée sauf si la plateforme l'a ouverte", () => {
    assert.equal(ok({ roles: ["dirigeant"] }, { club: { plan: "limite" } }), false);
    assert.equal(ok({ roles: ["dirigeant"] }, { club: { plan: "limite", modulesLimites: { messagerie: true } } }), true);
  });
  it("discussion privée : membres seulement ; joueur mineur seul : son équipe", () => {
    assert.equal(ok({ roles: ["coach"] }, { coll: "dms", conv: { memberUids: ["u2", "u3"] } }), false);
    assert.equal(ok({ roles: ["joueur"] }), false);
  });
});
