import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const ha = createRequire(import.meta.url)("../../functions/helloasso.js");

const cle = { slug: "asmb", id: "identifiant123", secret: "secretsecret123", test: false };
const intent = (etat, montant, insc) => ({ metadata: { insc }, order: { id: 9, payments: [{ state: etat, amount: montant }] } });

function serveur(reponses) {
  return async (url) => {
    if (url.endsWith("/oauth2/token")) return { ok: true, json: async () => ({ access_token: "t" }) };
    const r = reponses[url.split("/").pop()];
    return r ? { ok: true, json: async () => r } : { ok: false, status: 500 };
  };
}

describe("HelloAsso", () => {
  it("refuse une saisie qui sortirait de l'adresse prévue", () => {
    assert.equal(ha.cleNette(Object.assign({}, cle, { slug: "a/../b" })), null);
    assert.equal(ha.cleNette(Object.assign({}, cle, { id: "x" })), null);
    assert.equal(ha.cleNette(Object.assign({}, cle, { slug: "https://www.helloasso.com/associations/mon-club/adhesions" })).slug, "mon-club");
  });
  it("ne valide qu'un paiement autorisé, du bon montant, pour la bonne inscription", () => {
    assert.equal(ha.commandePayee(intent("Authorized", 4000, "A"), 4000, "A"), true);
    assert.equal(ha.commandePayee(intent("Refused", 4000, "A"), 4000, "A"), false);
    assert.equal(ha.commandePayee(intent("Authorized", 100, "A"), 4000, "A"), false);
    assert.equal(ha.commandePayee(intent("Authorized", 4000, "B"), 4000, "A"), false);
    assert.equal(ha.commandePayee({ metadata: { insc: "A" } }, 4000, "A"), false);
  });
  it("ne conclut pas « pas payé » quand HelloAsso ne répond pas", async () => {
    await assert.rejects(ha.verifier(cle, ["1"], 4000, "A", serveur({})), /helloasso_injoignable/);
    assert.equal(await ha.verifier(cle, ["1", "2"], 4000, "A", serveur({ 2: intent("Authorized", 4000, "A") })), "9");
    assert.equal(await ha.verifier(cle, ["1"], 4000, "A", serveur({ 1: { metadata: { insc: "A" } } })), "");
  });
  it("refuse une adresse de paiement qui n'est pas chez HelloAsso", async () => {
    const f = async (url) => ({ ok: true, json: async () => (url.endsWith("token") ? { access_token: "t" } : { id: 1, redirectUrl: "https://exemple.fr/payer" }) });
    await assert.rejects(ha.creer(cle, { montant: 4000, nom: "x", meta: {} }, f), /helloasso_paiement/);
  });
});
