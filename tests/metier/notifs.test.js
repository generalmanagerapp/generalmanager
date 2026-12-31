// Notifications : tous les appareils d'un compte, jetons morts, réparation (functions/appareils.js, js/22-push.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
const { appareilsDe, portentJeton, signature, appareilsPerdus, passagere } = createRequire(import.meta.url)("../../functions/appareils.js");
const deux = { token: "vieux", langue: "fr", muets: ["x"], appareils: { tel: { token: "T", langue: "ar", muets: [], maj: 2 }, pc: { token: "P", maj: 1 }, coupe: { token: "", maj: 3 } } };

test("téléphone, ordinateur et ancien abonnement reçoivent tous ; un appareil coupé non", () => {
  assert.deepEqual(appareilsDe(deux).map((a) => [a.id, a.token, a.langue, a.muets]), [["tel", "T", "ar", []], ["pc", "P", "fr", ["x"]], ["", "vieux", "fr", ["x"]]]);
  assert.deepEqual(appareilsDe({ token: "seul" }).map((a) => a.token), ["seul"]);
  assert.deepEqual(appareilsDe({ token: "T", appareils: { tel: { token: "T" } } }).length, 1, "jamais deux fois le même appareil");
  assert.deepEqual(appareilsDe(null), []);
});
test("jeton mort : seul l'appareil concerné est retiré", () => {
  assert.deepEqual(portentJeton(deux, "T"), { ids: ["tel"], ancien: false });
  assert.deepEqual(portentJeton(deux, "vieux"), { ids: [], ancien: true });
});
test("une appli pas à jour qui réécrit la fiche ne fait pas perdre les autres appareils", () => {
  assert.equal(appareilsPerdus(deux, { token: "P2" }), deux.appareils);
  assert.equal(appareilsPerdus(deux, { appareils: {} }), null);
  assert.equal(appareilsPerdus(deux, { token: "P2", copieDe: "autre" }), null);
  assert.equal(appareilsPerdus(deux, null), null);
  assert.equal(signature(deux), signature({ ...deux, updatedAt: 9 }));
  assert.notEqual(signature(deux), signature({ ...deux, token: "neuf" }));
});
test("on réessaie les ratés passagers, pas les refus", () => {
  assert.ok(passagere("messaging/server-unavailable") && passagere("messaging/internal-error"));
  assert.ok(!passagere("messaging/registration-token-not-registered") && !passagere("messaging/invalid-argument"));
});

// Faux Firebase : on déroule l'enregistrement de l'appli.
function appli({ fiche = null, jetons, marque, perm = "granted", off } = {}) {
  const ls = new Map(); if (marque) ls.set("gm_push_marque", JSON.stringify(marque)); if (off) ls.set("gm_push_off", "1");
  ls.set("gm_appareil", "telephone1");
  const w = { ecrits: [], suppr: 0, fiche }; let k = 0;
  const c = vm.createContext({ console, setTimeout, clearTimeout, Promise, crypto: webcrypto, Date, JSON, Math,
    localStorage: { getItem: (x) => (ls.has(x) ? ls.get(x) : null), setItem: (x, v) => ls.set(x, String(v)), removeItem: (x) => ls.delete(x) },
    navigator: { userAgent: "Android", serviceWorker: { ready: Promise.resolve({}) }, onLine: true }, Notification: { permission: perm },
    document: { getElementById: () => null, addEventListener() {}, documentElement: { classList: { add() {} } }, visibilityState: "visible" }, addEventListener() {} });
  c.window = c; c.ASMB_USER = { uid: "u1" }; c.CURRENT_CLUB_ID = "asmb"; c.fbServerTimestamp = () => 0;
  c.fbDoc = (d, ...p) => p.join("/"); c.fbGetDoc = async () => ({ exists: () => !!w.fiche, data: () => w.fiche });
  c.fbSetDoc = async (r, d, o) => { w.ecrits.push([r, d, o]); };
  c.fbMsgDeleteToken = async () => { w.suppr++; k++; }; c.fbMsgGetToken = async () => { const j = jetons[k]; if (j instanceof Error) throw j; return j; };
  vm.runInContext(fs.readFileSync(new URL("../../js/22-push.js", import.meta.url), "utf8"), c);
  return { c, w, ls, ligne: () => w.ecrits.at(-1)[1].appareils.telephone1.token };
}
test("jeton retiré par le serveur : l'appli en prend un neuf au lieu de redonner le mort", async () => {
  const a = appli({ fiche: { appareils: { pc: { token: "P" } } }, jetons: ["mort", "neuf"], marque: { cle: "u1|asmb", token: "mort" } });
  assert.equal(await a.c.pushAutoClub(), true);
  assert.equal(a.w.suppr, 1); assert.equal(a.ligne(), "neuf"); assert.equal(a.w.ecrits[0][2].merge, true, "les autres appareils restent");
});
test("autorisé mais aucun abonnement connu (cas du 31/12) : adresse neuve", async () => {
  const a = appli({ jetons: ["mort", "neuf"] }); await a.c.pushAutoClub(); assert.equal(a.ligne(), "neuf");
});
test("jeton encore connu, premier abonnement ou changement de club : on garde le jeton", async () => {
  const a = appli({ fiche: { appareils: { telephone1: { token: "bon" } } }, jetons: ["bon"], marque: { cle: "u1|asmb", token: "bon" } });
  await a.c.pushAutoClub(); assert.equal(a.w.suppr, 0); assert.equal(a.ligne(), "bon");
  const b = appli({ fiche: { token: "bon" }, jetons: ["bon"] }); await b.c.pushAutoClub(); assert.equal(b.w.suppr, 0);
  const d = appli({ jetons: ["bon"] }); await d.c.pushEnregistrer(true); assert.equal(d.w.suppr, 0);
  const e = appli({ jetons: ["bon"], marque: { cle: "u1|autre", token: "bon" } }); await e.c.pushAutoClub(); assert.equal(e.w.suppr, 0);
});
test("Google en panne : l'appli le sait et réessaiera ; notifications coupées : rien n'est réactivé", async () => {
  const a = appli({ jetons: [new Error("reseau")] }); assert.equal(await a.c.pushAutoClub(), false); assert.equal(a.w.ecrits.length, 0);
  const b = appli({ jetons: ["x"], off: true }); assert.equal(await b.c.pushAutoClub(), true); assert.equal(b.w.ecrits.length, 0); assert.equal(b.c.pushActif(), false);
});
test("jamais autorisées (appli réinstallée, « Plus tard ») : le bandeau le dit, et la croix ne le range qu'un jour", async () => {
  const a = appli({ jetons: ["x"], perm: "default" }), b = { style: {}, kids: [], appendChild(x) { this.kids.push(x); } };
  a.c.document.getElementById = (id) => (id === "push-banner" ? b : null);
  a.c.document.createElement = () => ({ style: {}, addEventListener() {}, setAttribute() {} });
  a.ls.set("gm_push_invite", String(Date.now()));
  assert.equal(await a.c.pushAutoClub(), true); assert.equal(b.style.display, "flex"); assert.match(b.kids[0].textContent, /pas activées/);
  a.ls.set("gm_push_bandeau_jamais", String(Date.now() - 3600000)); a.c.pushBandeau(); assert.equal(b.style.display, "none");
  a.ls.set("gm_push_bandeau_jamais", String(Date.now() - 90000000)); a.c.pushBandeau(); assert.equal(b.style.display, "flex");
});
