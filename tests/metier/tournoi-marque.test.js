// Table de marque (js/14f-tournoi-jourj.js, showMarque) : score, annulation visible, « J'ai un souci ».
// Mini-DOM : on lit le HTML produit et on rejoue les appuis sur les boutons.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

function monde(matchExtra = {}, reponses = {}) {
  const appels = [], hand = {};
  let html = "";
  const noeud = (cle, extra = {}) => Object.assign({ style: {}, textContent: "", focus() {}, value: "", addEventListener(ev, fn) { if (ev === "click") hand[cle] = fn; } }, extra);
  const el = {
    get innerHTML() { return html; },
    set innerHTML(h) { html = h; Object.keys(hand).forEach((k) => delete hand[k]); },
    querySelectorAll(sel) {
      const attr = (/\[data-([a-z]+)\]/.exec(sel) || [])[1]; if (!attr) return [];
      const re = new RegExp('data-' + attr + '="([^"]*)"', "g"), out = []; let m;
      while ((m = re.exec(html))) {
        const tag = html.slice(html.lastIndexOf("<button", m.index), html.indexOf(">", m.index));
        const cote = (/data-cote="([^"]*)"/.exec(tag) || [])[1];
        out.push(noeud(attr + ":" + (cote ? cote + ":" : "") + m[1], { dataset: { [attr]: m[1], cote } }));
      }
      return out;
    },
  };
  const doc = {
    addEventListener() {}, createElement() { return { style: {}, appendChild() {}, addEventListener() {} }; }, head: { appendChild() {} },
    querySelectorAll() { return []; },
    getElementById(id) { if (id === "marque-content") return el; if (id === "gm-mq-css") return null; return html.includes('id="' + id + '"') ? noeud(id) : null; },
  };
  const match = Object.assign({ matchId: "m1", terrain: 2, cat: "U11", label: "Poule A", debut: "10:00", nomA: "Les Lions", nomB: "<b>Aigles</b>", joueursA: [{ n: "7", p: "Léa" }], joueursB: [], sa: 0, sb: 0, statut: "avenir", duree: 10, periodes: 1, phase: "poule" }, matchExtra);
  const fetch = (url, opts) => {
    const d = JSON.parse(opts.body); appels.push(d);
    const rep = reponses[d.action] || { status: 200, body: { ok: true, match } };
    return Promise.resolve({ ok: rep.status === 200, json: () => Promise.resolve(rep.body) });
  };
  const alertes = [], toasts = [];
  const c = charger(["js/18-auth.js", "js/14e-tournoi.js", "js/14f-tournoi-jourj.js"], { document: doc, fetch, setInterval: () => 0, clearInterval() {}, showScr() {}, stack: [], askAlert: (m) => { alertes.push(m); return Promise.resolve(); }, showToast: (m) => toasts.push(m), askPrompt: () => Promise.resolve(null) });
  return { c, el, hand, appels, alertes, toasts, html: () => html };
}
const attendre = () => new Promise((r) => setTimeout(r, 20));

describe("Table de marque", () => {
  it("affiche un gros score, un bouton +1 +2 +3 + faute par équipe et l'annulation (désactivée au départ)", async () => {
    const w = monde(); w.c.showMarque("ABCDEF"); await attendre();
    const h = w.html();
    assert.match(h, /class="mq-score">0</); assert.equal((h.match(/data-act="1"/g) || []).length, 2); assert.equal((h.match(/data-act="f"/g) || []).length, 2);
    assert.match(h, /id="mq-undo"[^>]*disabled/); assert.match(h, /Terrain 2/); assert.match(h, /J'ai un souci/);
    assert.doesNotMatch(h, /<b>Aigles/); assert.match(h, /&lt;b&gt;Aigles/);
  });
  it("un point : le score monte, l'annulation dit quelle action elle annule, puis le score redescend", async () => {
    const w = monde({ joueursA: [] }); w.c.showMarque("ABCDEF"); await attendre();
    w.hand["act:a:2"](); await attendre();
    assert.match(w.html(), /class="mq-score">2</); assert.match(w.html(), /\+2 · Les Lions/);
    w.hand["mq-undo"](); await attendre();
    assert.match(w.html(), /class="mq-score">0</);
  });
  it("« J'ai un souci » : motif dans la liste, envoyé au serveur avec le code du match", async () => {
    const w = monde({}, { souci: { status: 200, body: { ok: true, prevenus: 2 } } });
    w.c.showMarque("ABCDEF"); await attendre();
    w.hand["mq-souci"](); assert.match(w.html(), /Prévenir le responsable du tournoi \(terrain 2\)/);
    w.hand["motif:chrono"](); await attendre();
    const a = w.appels.find((x) => x.action === "souci");
    assert.deepEqual({ action: a.action, code: a.code, motif: a.motif }, { action: "souci", code: "ABCDEF", motif: "chrono" });
    assert.ok(w.toasts.includes("Le responsable est prévenu"));
    assert.doesNotMatch(w.html(), /Prévenir le responsable/);
  });
  it("souci refusé (trop rapproché) : message clair, le panneau reste utilisable", async () => {
    const w = monde({}, { souci: { status: 429, body: { erreur: "attendre" } } });
    w.c.showMarque("ABCDEF"); await attendre(); w.hand["mq-souci"](); w.hand["motif:score"](); await attendre();
    assert.match(w.alertes.join(" "), /vient déjà d'être prévenu/);
  });
});

// Score gardé sur le téléphone de la table quand le réseau est coupé (js/14f, trnMarqueCopie).
import { charger as chargerMarque } from "./contexte.js";
(await import("node:test")).test("table de marque : la copie hors réseau n'est reprise que si le score du serveur n'a pas bougé", async () => {
  const assert = (await import("node:assert/strict")).default;
  const g = chargerMarque(["js/14f-tournoi-jourj.js"], {});
  const garder = (o) => g.trnMarqueGarder("ABCDEF", Object.assign({ sa: 12, sb: 9, stats: { a: {}, b: {} }, vu: [10, 9] }, o));
  garder(); assert.equal(g.trnMarqueCopie("ABCDEF", [10, 9]).sa, 12);
  garder(); assert.equal(g.trnMarqueCopie("ABCDEF", [15, 9]), null);
  assert.equal(g.trnMarqueCopie("ABCDEF", [10, 9]), null);
  garder({ le: Date.now() - 13 * 3600000 }); assert.equal(g.trnMarqueCopie("ABCDEF", [10, 9]), null);
  garder({ sa: 9999 }); assert.equal(g.trnMarqueCopie("ABCDEF", [10, 9]), null);
});
