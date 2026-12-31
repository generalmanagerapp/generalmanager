// Secrétaire : juste sous le dirigeant (toutes les données, jamais les accès aux comptes).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

describe("Secrétaire", () => {
  const c = charger(["js/06-licences.js", "js/11-admin.js"], { BOOTSTRAP_CLUB_ID: "asmb" });
  const qui = (roles, titre) => { c.ASMB_USER = { roles, titre }; };
  it("ouvre tous les modules accordables, sans les accès, les invitations ni les paramètres", () => {
    qui(["bureau"], "secretaire");
    assert.ok(c.gmGerant() && c.isStaffUser());
    for (const m of ["licences", "fiches", "comptabilite", "sponsors", "inventaire", "documents"]) assert.ok(c.hasModulePermission(m), m);
    for (const m of ["acces", "invitations", "parametres"]) assert.ok(!c.hasModulePermission(m), m);
  });
  it("le titre seul ne suffit pas : ni un parent, ni un trésorier", () => {
    qui(["parent"], "secretaire"); assert.ok(!c.gmGerant() && !c.hasModulePermission("licences"));
    qui(["bureau"], "tresorier"); assert.ok(!c.gmGerant() && !c.hasModulePermission("licences"));
  });
});
