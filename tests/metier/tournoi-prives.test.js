// Contacts des équipes de tournoi : jamais dans l'événement, rien de perdu (js/14yf-tournoi-prives.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const J = (x) => JSON.parse(JSON.stringify(x));
function monde(roles = ["dirigeant"], refus = false) {
  const ecrits = [], evts = [{ id: "e1", type: "tournoi", trn: { equipes: [{ id: "q1", nom: "Lions", contact: "Sam", tel: "0612345678", email: "s@x.fr", code: "ABC234" }, { id: "q2", nom: "Faucons" }] } }, { id: "e2", type: "match" }];
  const g = charger(["js/14e-tournoi.js", "js/14yf-tournoi-prives.js"], { getEvents: () => J(evts), saveEvents(l) { evts.splice(0, evts.length, ...J(l)); ordre.push("evt"); }, ASMB_USER: { uid: "u", roles }, fbDb: {},
    fbDoc: (d, c, id) => c + "/" + id, fbSetDoc: (r, d, o) => { if (refus) return Promise.reject({ code: "permission-denied" }); ecrits.push([r, J(d), J(o)]); ordre.push("prive"); return Promise.resolve(); }, FS_PREV: { events: [] } });
  const ordre = []; g.window.ASMB_USER = { uid: "u", roles };
  return { g, evts, ecrits, ordre };
}
const prive = /0612345678|s@x\.fr|ABC234|Sam/;
test("ancien tournoi : copie d'abord, nettoyage ensuite, et le staff voit tout comme avant", async () => {
  const { g, evts, ecrits, ordre } = monde(); g.TRNP_CHARGE = true;
  assert.equal(await g.trnpMigrer(), 1);
  assert.deepEqual(ordre, ["prive", "evt"]);
  assert.ok(!prive.test(JSON.stringify(evts)));
  assert.deepEqual(ecrits[0], ["trn_prives/e1", { q: { q1: { contact: "Sam", tel: "0612345678", email: "s@x.fr", code: "ABC234" } } }, { merge: true }]);
  const q = J(g.trnCfg(evts[0]).equipes); assert.equal(q[0].tel, "0612345678"); assert.equal(q[0].code, "ABC234"); assert.equal(q[1].tel, undefined);
});
test("copie refusée : l'événement n'est pas touché", async () => {
  const { g, evts } = monde(["dirigeant"], true); g.TRNP_CHARGE = true;
  assert.equal(await g.trnpMigrer(), 0); assert.ok(prive.test(JSON.stringify(evts)));
});
test("équipe acceptée ou modifiée : le contact part à part, une équipe inchangée ne réécrit rien", async () => {
  const { g, evts, ecrits } = monde(); g.TRNP_CHARGE = true; await g.trnpMigrer();
  g.trnSauver("e1", { equipes: g.trnCfg(evts[0]).equipes.concat([{ id: "q3", nom: "Ours", tel: "0699999999" }]) });
  assert.ok(!/0699999999|0612345678/.test(JSON.stringify(evts))); assert.deepEqual(ecrits.at(-1)[1], { q: { q3: { tel: "0699999999" } } });
  const n = ecrits.length; g.trnSauver("e1", { equipes: g.trnCfg(evts[0]).equipes }); assert.equal(ecrits.length, n);
  assert.equal(J(g.trnCfg(evts[0]).equipes)[2].tel, "0699999999");
});
test("une famille ne migre rien et ne garde aucune copie", async () => {
  const { g, ecrits } = monde(["parent"]); g.localStorage.setItem("asmb_trn_prives", '{"e1":{}}'); g.TRNP_CHARGE = true;
  assert.equal(await g.trnpMigrer(), 0); g.trnpSync(); assert.equal(g.localStorage.getItem("asmb_trn_prives"), null); assert.equal(ecrits.length, 0);
});
test("années de naissance, répartition (codes de billets) et contacts d'invités : hors de l'événement, rien de perdu", async () => {
  const { g, evts, ecrits } = monde();
  evts.push({ id: "e3", type: "stage", creePar: "dir@club.fr", participantsExternes: [{ nom: "Zoé", contact: "0688888888" }], trn: { equipes: [{ id: "q9", nom: "Ours", joueurs: [{ n: "7", p: "Lina", a: "2014" }, { n: "8", p: "Tom" }] }], repart: { "TRN-12345-AB7K": "q9" } } });
  g.TRNP_CHARGE = true; await g.trnpMigrer();
  const e = evts.find((x) => x.id === "e3"), txt = JSON.stringify(e);
  assert.ok(!/2014|TRN-12345|0688888888|dir@club/.test(txt), txt);
  assert.equal(J(g.trnCfg(e).equipes)[0].joueurs[0].a, "2014"); assert.equal(J(g.trnCfg(e).equipes)[0].joueurs[1].a, undefined);
  assert.equal(J(g.trnCfg(e).equipes)[0].ans, undefined);
  assert.deepEqual(J(g.trnRepart(e)), { "TRN-12345-AB7K": "q9" });
  assert.deepEqual(J(g.trnpExternes(e)), [{ nom: "Zoé", contact: "0688888888" }]);
  // Nouvelle répartition : elle remplace l'ancienne en entier.
  g.trnSauver("e3", { equipes: g.trnCfg(e).equipes, repart: { "TRN-99999-AB7K": "q9" } }, true);
  assert.deepEqual(J(g.trnRepart(evts.find((x) => x.id === "e3"))), { "TRN-99999-AB7K": "q9" });
  assert.deepEqual(ecrits.at(-1), ["trn_prives/e3", { rep: { "TRN-99999-AB7K": "q9" } }, { mergeFields: ["rep"] }]);
});
