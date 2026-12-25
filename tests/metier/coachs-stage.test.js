import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const g = charger(["js/14o-responsable-evt.js"], {});
const stage = { id: "s1", type: "stage", titre: "Stage", date: "2099-02-27", dateFin: "2099-03-01", coachsDemandes: [{ uid: "c1", nom: "A" }] };
const liste = x => Array.from(x);

test("jours d'un stage : du premier au dernier, changement de mois compris", () => {
  assert.deepEqual(liste(g.coachJours(stage)), ["2099-02-27", "2099-02-28", "2099-03-01"]);
  assert.deepEqual(liste(g.coachJours({ date: "2099-03-05" })), ["2099-03-05"]);
});

test("seul le coach désigné voit la demande, et pas pour un stage passé ou annulé", () => {
  assert.equal(g.coachMesDemandes([stage], "c1", "2099-03-01").length, 1);
  assert.equal(g.coachMesDemandes([stage], "c2", "2099-02-01").length, 0);
  assert.equal(g.coachMesDemandes([stage], "c1", "2099-03-02").length, 0);
  assert.equal(g.coachMesDemandes([{ ...stage, cancelled: true }], "c1", "2099-02-01").length, 0);
  assert.equal(g.coachMesDemandes([{ ...stage, type: "autre" }], "c1", "2099-02-01").length, 0);
});

test("mobile saisi : numéro nettoyé, vide accepté, le reste refusé", () => {
  const a = charger(["js/18-auth.js"], {});
  assert.equal(a.gmMobile("06 12.34-56 78"), "0612345678");
  assert.equal(a.gmMobile("+33 6 12 34 56 78"), "+33612345678");
  assert.equal(a.gmMobile(""), "");
  assert.equal(a.gmMobile("0612?body=x"), null);
});

test("bilan jour par jour", () => {
  const b = g.coachBilan(stage, "c1", { "s1|c1|2099-02-27": "oui", "s1|c1|2099-02-28": "non" });
  assert.deepEqual([liste(b.oui), liste(b.non), liste(b.sans)], [["2099-02-27"], ["2099-02-28"], ["2099-03-01"]]);
  assert.equal(g.coachResume(b), "1 jour oui · 1 non · 1 sans réponse");
  assert.equal(g.coachResume({ oui: ["a", "b", "c"], non: [], sans: ["d"] }), "3 jours oui · 1 sans réponse");
});

test("coachs : qui a répondu reste suivi, même retiré de la liste demandée", () => {
  const e = { ...stage, coachsDemandes: [{ uid: "c2", nom: "B" }] };
  const l = g.coachSuivis(e, { "s1|c1|2099-02-27": "oui", "autre|c3|2099-02-27": "oui" });
  assert.deepEqual(Array.from(l, (c) => c.uid), ["c2", "c1"]);
  assert.equal(g.coachNom({ uid: "c1", nom: "" }, [{ uid: "c1", nom: "Sans nom", email: "a@b.fr" }]), "a@b.fr");
});
test("coachs : la carte se replie quand tous les jours sont répondus", () => {
  const reps = {};
  g.coachJours(stage).forEach((j) => { reps["s1|c1|" + j] = "non"; });
  assert.equal(g.coachToutRepondu(stage, "c1", "2099-02-01", reps), true);
  assert.equal(g.coachToutRepondu(stage, "c2", "2099-02-01", reps), false);
});
