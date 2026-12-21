// Menu « Plus » du tournoi (trnMenu) : seules les actions possibles apparaissent, le choix ferme la feuille puis agit.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

function monde() {
  const boutons = [], feuilles = [];
  const el = () => ({ style: {}, children: [], textContent: "", appendChild(x) { this.children.push(x); }, addEventListener(ev, fn) { this.clic = fn; } });
  const document = { addEventListener() {}, getElementById: () => null, querySelectorAll: () => [], createElement: el };
  const c = charger(["js/14e-tournoi.js"], {
    document,
    gmBtn: (label, kind, fn) => { const b = { label, fn }; boutons.push(b); return b; },
    gmSheet: (titre) => { const s = { titre, body: el(), modal: { remove() { s.ferme = true; } } }; feuilles.push(s); return s; },
  });
  return { c, boutons, feuilles };
}
describe("Menu « Plus »", () => {
  it("rien à montrer : pas de bouton", () => {
    const w = monde(); const parent = { appendChild() {} };
    assert.equal(w.c.trnMenu(parent, "Plus ▾", "T", [{ label: "A", ok: false }, { label: "B", ok: 0 }]), null);
  });
  it("les actions possibles seulement ; le choix ferme la feuille puis lance l'action", () => {
    const w = monde(); let fait = "";
    const ajout = []; const parent = { appendChild: (b) => ajout.push(b) };
    w.c.trnMenu(parent, "Plus ▾", "Plus d'outils", [{ label: "A", aide: "aide A", fn: () => { fait = "A"; } }, { label: "B", ok: false, fn: () => { fait = "B"; } }, { label: "C", ok: 1, fn: () => { fait = "C"; } }]);
    assert.equal(ajout.length, 1); assert.equal(w.boutons[0].label, "Plus ▾");
    w.boutons[0].fn();
    const f = w.feuilles[0]; assert.equal(f.titre, "Plus d'outils"); assert.equal(f.body.children.length, 2);
    assert.equal(f.body.children[0].textContent, "A");
    f.body.children[1].clic({ stopPropagation() {} });
    assert.equal(fait, "C"); assert.equal(f.ferme, true);
  });
});
