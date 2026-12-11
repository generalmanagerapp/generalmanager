// Écran de chargement (js/13-firestore-sync.js, gmBootFin) : il attend les données du club,
// au moins 1,5 s, jamais plus de 6 s ; tout de suite pour la connexion et les pages publiques.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
function nouveau() {
  const classes = new Set(["gm-boot"]);
  const html = { classList: { contains: (c) => classes.has(c), add: (...c) => c.forEach((x) => classes.add(x)), remove: (...c) => c.forEach((x) => classes.delete(x)) } };
  let t = 0;
  const c = charger(["js/13-firestore-sync.js"], { performance: { now: () => t }, refreshCurrentScreen: () => {} });
  c.document.documentElement = html;
  c.SCR_PUBLICS = ["evt", "billet"]; c.GM_SCR_HORS_CLUB = ["auth", "plateforme"];
  c.__gmBootT0 = 0;
  const snaps = {};
  c.fbDb = {}; c.fbCollection = (db, coll) => coll;
  c.fbOnSnapshot = (coll, ok, ko) => { snaps[coll] = { ok, ko }; return () => {}; };
  return { c, classes, snaps, temps: (ms) => { t = ms; } };
}

describe("Écran de chargement", () => {
  it("part tout de suite sur la connexion et les pages publiques", () => {
    const { c, classes } = nouveau();
    c.gmBootFin("auth");
    assert.equal(classes.has("gm-boot"), false);
    classes.add("gm-boot"); c.gmBootFin("evt");
    assert.equal(classes.has("gm-boot"), false);
  });
  it("reste tant que les données du club ne sont pas arrivées, puis part en fondu", async () => {
    const { c, classes, snaps, temps } = nouveau();
    c.FS_SYNC_STARTED = true; c.CURRENT_CLUB = { id: "asmb" };
    c.fsStartSync("events", "asmb_events"); c.fsStartSync("teams", "asmb_teams");
    c.gmBootFin("portal"); await attendre(5);
    temps(2000); snaps.events.ok({ forEach() {} });
    assert.equal(classes.has("gm-boot"), true);
    snaps.teams.ko({ code: "permission-denied" });
    assert.equal(classes.has("gm-boot-fin"), true);
    await attendre(450);
    assert.equal(classes.has("gm-boot"), false);
  });
  it("attend au moins 1,5 s même si tout arrive vite", async () => {
    const { c, classes, snaps, temps } = nouveau();
    c.FS_SYNC_STARTED = true; c.CURRENT_CLUB = { id: "asmb" };
    c.fsStartSync("events", "asmb_events");
    c.gmBootFin("portal"); await attendre(5);
    temps(300); snaps.events.ok({ forEach() {} });
    assert.equal(classes.has("gm-boot-fin"), false);
  });
  it("sans synchro (démo, indépendant), rien à attendre", async () => {
    const { c, classes } = nouveau();
    c.gmBootFin("portal"); await attendre(5);
    assert.equal(classes.has("gm-boot"), false);
  });
});
