// Lecture d'un ticket (js/15c-compta-ticket.js) : passe par la fonction serveur lireTicket
// (jeton de connexion, photo, catégories), JSON vérifié, quota, aucune clé dans le fichier.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { charger } from "./contexte.js";

const TEXTE = JSON.stringify({ date: new Date().toISOString().slice(0, 10), montant: 12.5, fournisseur: "Decathlon", description: "ballons", categorie: "Matériel sportif", moyen: "CB" });
function app(reponse, appels, connecte = true) {
  const ctrl = function () { this.signal = {}; this.abort = () => {}; };
  return charger(["js/15-compta-inventaire.js", "js/15c-compta-ticket.js"], {
    AbortController: ctrl,
    fbAuth: { currentUser: connecte ? { getIdToken: () => Promise.resolve("JETON") } : null },
    COMPTA_CATS: { depense: ["Matériel sportif", "Autre"], recette: [] },
    fetch: (url, o) => {
      appels.push({ url, auth: o.headers.Authorization, corps: JSON.parse(o.body) });
      return Promise.resolve({ status: reponse.st, json: () => Promise.resolve(reponse.corps) });
    },
  });
}

describe("Photo de ticket → serveur lireTicket", () => {
  it("réponse du serveur : JSON vérifié, jeton et catégories envoyés", async () => {
    const appels = []; const c = app({ st: 200, corps: { ok: true, texte: TEXTE, modele: "m" } }, appels);
    const r = await c.comptaTicketServeur("data:image/jpeg;base64,AAAA");
    assert.equal(r.montant, 12.5); assert.equal(r.fournisseur, "Decathlon"); assert.equal(r.moyen, "CB");
    assert.match(appels[0].url, /lireTicket$/);
    assert.equal(appels[0].auth, "Bearer JETON");
    assert.equal(appels[0].corps.image, "AAAA");
    assert.ok(appels[0].corps.categories.length > 0);
  });
  it("quota atteint (429) : erreur « quota »", async () => {
    const c = app({ st: 429, corps: { erreur: "quota" } }, []);
    await assert.rejects(c.comptaTicketServeur("data:image/jpeg;base64,AAAA"), (e) => e.detail === "quota");
  });
  it("échec de l'IA : détail du serveur", async () => {
    const c = app({ st: 502, corps: { erreur: "ia", detail: "m trop long" } }, []);
    await assert.rejects(c.comptaTicketServeur("data:image/jpeg;base64,AAAA"), (e) => /502.*trop long/.test(e.detail));
  });
  it("pas connecté : aucun appel", async () => {
    const appels = []; const c = app({ st: 200, corps: {} }, appels, false);
    await assert.rejects(c.comptaTicketServeur("data:image/jpeg;base64,AAAA"));
    assert.equal(appels.length, 0);
  });
  it("aucune clé secrète ni OpenRouter dans le fichier", () => {
    const src = readFileSync(new URL("../../js/15c-compta-ticket.js", import.meta.url), "utf8");
    assert.ok(!/sk-or-|sk-ant-|openrouter/i.test(src));
  });
});

describe("Lecture sur le téléphone : texte du ticket → champs", () => {
  const c = () => app({ st: 200, corps: {} }, []);
  // La date du jour : une date à venir est écartée par la lecture.
  const auj = new Date(), an = auj.getFullYear(), mm = String(auj.getMonth() + 1).padStart(2, "0"), dd = String(auj.getDate()).padStart(2, "0"), jj = dd + "/" + mm + "/" + an;
  it("prend le total TTC, pas la TVA ni le hors taxe", () => {
    const r = c().gmTicketDepuisTexte("SURGYS - ST ETIENNE\n" + jj + " - 12:00\n1 ESPRESSO 1,50 1,50 2\nTVA MtTVA Base HT Base TTC\n10% 0,86 8,64 9,50\nSous total 7,00\nTotal T.T.C. 9,50 €\nCARTE BLEU 9,50");
    assert.equal(r.montant, 9.5); assert.equal(r.date, an + "-" + mm + "-" + dd); assert.equal(r.moyen, "CB"); assert.equal(r.fournisseur, "SURGYS - ST ETIENNE");
  });
  it("« à payer » en espèces", () => {
    const r = c().gmTicketDepuisTexte("Boulangerie Martin\nNET A PAYER 12.40\nESPECES 20,00\nRendu 7,60");
    assert.equal(r.montant, 12.4); assert.equal(r.moyen, "Espèces");
  });
  it("aucun total ni date : rien n'est inventé", () => {
    assert.equal(c().gmTicketDepuisTexte("Merci de votre visite\n3,00 2,00"), null);
  });
});
