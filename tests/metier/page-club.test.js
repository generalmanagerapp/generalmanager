// Page publique du club : le serveur (functions/page-club.js) recalcule comme l'appli (js/17j-page-club.js).
import { test } from "node:test";
import assert from "node:assert";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { createRequire } from "node:module";
const __dirname = path.dirname(new URL(import.meta.url).pathname);
const serveur = createRequire(import.meta.url)("../../functions/page-club");

function appli(events, teams) {
  const window = { CURRENT_CLUB_ID: "A" };
  const ctx = { window, console, setTimeout() {}, location: { pathname: "/" }, getEvents: () => events, getTeams: () => teams };
  vm.createContext(ctx);
  const lire = (f) => fs.readFileSync(path.join(__dirname, "../..", f), "utf8");
  vm.runInContext(lire("js/17j-page-club.js"), ctx);
  const nav = lire("js/03-nav-portal.js");
  vm.runInContext(nav.match(/^var EVENT_TYPE_LABELS=.*$/m)[0] + "\n" + nav.match(/^function eventTypeLabel.*$/m)[0], ctx);
  vm.runInContext(lire("js/06c-essais.js").match(/^function essaiJourLocal.*$/m)[0], ctx);
  vm.runInContext("function trnPageId(e){ return window.CURRENT_CLUB_ID+'__'+e; }", ctx);
  return ctx;
}
const jour = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
const events = [
  { id: "m1", type: "match", date: jour(3), heure: "14:00", equipe: "U11", score: { adversaire: "Voisins" } },
  { id: "t1", type: "tournoi", date: jour(5), titre: "Tournoi", trn: { publieLe: 1 } },
  { id: "s1", type: "stage", date: jour(8), inscr: { actif: true } },
  { id: "x1", type: "match", date: jour(4), cancelled: true },
  { id: "v1", type: "match", date: jour(-2) },
  { id: "e1", type: "entrainement", date: jour(2), heure: "17:00", equipe: "U11, U13" },
  { id: "e2", type: "entrainement", date: jour(9), heure: "17:00", equipe: "u11" },
];
const teams = [{ id: "a", name: "U11" }, { id: "b", name: "U13" }, { id: "c", name: "Cachée" }];
const choix = ["m1", "t1", "s1", "x1", "v1"];
const net = (v) => JSON.parse(JSON.stringify(v));

test("serveur et appli recopient les mêmes dates et les mêmes équipes", () => {
  const a = appli(events, teams);
  assert.deepStrictEqual(serveur.dates(events, choix, jour(0), "A"), net(a.pclubDates(choix)));
  assert.deepStrictEqual(serveur.equipes(events, teams, ["c"], jour(0)), net(a.pclubEquipes(["c"])));
});
test("rien n'est écrit quand rien ne change ; une date non cochée n'apparaît pas", () => {
  const page = { choix, equipesCachees: ["c"], maj: "manuel" };
  assert.strictEqual(serveur.miseAJour(page, events, teams, jour(0), "A"), null);
  page.maj = "auto";
  Object.assign(page, serveur.miseAJour(page, events, teams, jour(0), "A"));
  assert.strictEqual(serveur.miseAJour(page, events, [...teams].reverse(), jour(0), "A"), null);
  const plus = events.concat({ id: "n1", type: "match", date: jour(1) });
  // Automatique : le nouveau match apparaît seul, sauf s'il est décoché ; une AG jamais.
  assert.ok(serveur.miseAJour(page, plus, teams, jour(0), "A").dates.some((d) => d.id === "n1"));
  assert.strictEqual(serveur.miseAJour({ ...page, exclus: ["n1"] }, plus, teams, jour(0), "A"), null);
  assert.strictEqual(serveur.miseAJour(page, events.concat({ id: "g1", type: "ag", date: jour(1) }), teams, jour(0), "A"), null);
  const a = appli(plus, teams);
  assert.deepStrictEqual(serveur.dates(plus, choix, jour(0), "A", true, []), net(a.pclubDates(choix, true, [])));
});
test("relance après un mois sans mise à jour, jamais l'été, désactivable", () => {
  const le = (a, m, j) => Date.UTC(a, m - 1, j), page = { actif: true, majLe: le(2026, 11, 1) };
  assert.ok(serveur.aRelancer(page, le(2026, 12, 29)));
  assert.ok(!serveur.aRelancer({ ...page, relance: false }, le(2026, 12, 29)));
  assert.ok(!serveur.aRelancer({ ...page, relanceLe: le(2026, 12, 20) }, le(2026, 12, 29)));
  assert.ok(!serveur.aRelancer(page, le(2027, 7, 15)));
  assert.ok(!serveur.aRelancer({ actif: true, majLe: le(2027, 5, 1) }, le(2027, 9, 10)));
});
