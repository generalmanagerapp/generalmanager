// Secrétaire : ses modules d'office ; compta, sponsors, inventaire et notes de frais seulement si la case est cochée.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

describe("Secrétaire", () => {
  const c = charger(["js/06-licences.js", "js/11-admin.js"], { BOOTSTRAP_CLUB_ID: "asmb" });
  const qui = (roles, titre, permissions) => { c.ASMB_USER = { roles, titre, permissions }; };
  it("ouvre d'office les modules de secrétariat", () => {
    qui(["bureau"], "secretaire");
    assert.ok(c.gmGerant() && c.isStaffUser());
    for (const m of ["licences", "inscriptions", "fiches", "equipes", "planning", "documents", "communaute"]) assert.ok(c.hasModulePermission(m), m);
  });
  it("ne donne pas la compta, les sponsors, l'inventaire ni les notes de frais sans la case", () => {
    qui(["bureau"], "secretaire");
    for (const m of ["comptabilite", "sponsors", "inventaire", "notesfrais", "acces", "invitations", "parametres"]) assert.ok(!c.hasModulePermission(m), m);
    qui(["bureau"], "secretaire", { comptabilite: true });
    assert.ok(c.hasModulePermission("comptabilite") && !c.hasModulePermission("sponsors"));
  });
  it("le titre seul ne suffit pas : ni un parent, ni un trésorier", () => {
    qui(["parent"], "secretaire"); assert.ok(!c.gmGerant() && !c.hasModulePermission("licences"));
    qui(["bureau"], "tresorier"); assert.ok(!c.gmGerant() && !c.hasModulePermission("licences"));
  });
});
