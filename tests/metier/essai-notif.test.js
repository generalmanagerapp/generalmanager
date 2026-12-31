// Séance d'essai : qui est prévenu et avec quel texte (functions/essais.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { essaiDestinataires, essaiTexte, inscriptionDestinataires, inscriptionTexte } = createRequire(import.meta.url)("../../functions/essais.js");
const comptes = [{ uid: "d", roles: ["dirigeant"] }, { uid: "c1", roles: ["coach"], linkedTeamIds: ["t1"] }, { uid: "c2", roles: ["coach"], linkedTeamIds: ["t2", "t1"] }, { uid: "c3", roles: ["coach"] }, { uid: "p", roles: ["parent"], linkedTeamIds: ["t1"] }];
test("les coachs de l'équipe, sinon le dirigeant", () => {
  assert.deepEqual(essaiDestinataires(comptes, "t1"), ["c1", "c2"]);
  assert.deepEqual(essaiDestinataires(comptes, "t9"), ["d"]);
});
test("texte : à confirmer puis confirmé, avec le jour", () => {
  const e = { prenom: "Léa", tel: "0611223344", seance: { date: "2026-12-29", heure: "18:00" } };
  assert.equal(essaiTexte("fr", e, "U11 M1").corps, "Léa souhaite venir faire un essai avec U11 M1 : mardi 29 décembre · 18:00. À confirmer par le club.");
  assert.equal(essaiTexte("fr", e, "U11 M1", true).corps, "Léa vient faire un essai avec U11 M1 : mardi 29 décembre · 18:00.");
  assert.equal(essaiTexte("fr", { prenom: "Léa" }, "U11 M1").corps, "Léa souhaite venir faire un essai avec U11 M1. À confirmer par le club.");
  for (const l of ["en", "ar", "es", "it", "de"]) assert.ok(essaiTexte(l, e, "U11 M1").corps.includes("Léa") && !essaiTexte(l, e, "U11 M1").corps.includes("0611"), l);
});
test("formulaire public : ni lien ni texte libre dans la notification", () => {
  const c = essaiTexte("fr", { prenom: "Gagnez http://x.fr/1", seance: { date: "2026-12-29", heure: "voir www.x.fr" } }, "U11").corps;
  assert.ok(!/[/:]{2}|www|\.fr/.test(c), c);
});
test("inscription reçue : dirigeants et secrétaire, jamais un coach ni un parent ; texte public nettoyé", () => {
  const l = [{ uid: "d", roles: ["dirigeant"] }, { uid: "s", roles: ["bureau"], titre: "secretaire" }, { uid: "t", roles: ["bureau"], titre: "tresorier" }, { uid: "c", roles: ["coach"] }, { uid: "x", roles: ["parent"], titre: "secretaire" }, { uid: "s", roles: ["bureau"], titre: "secretaire" }];
  assert.deepEqual(inscriptionDestinataires(l), ["d", "s"]);
  assert.equal(inscriptionTexte("fr", { prenom: "Léa", nom: "Exemple" }).corps, "Léa Exemple : fiche à vérifier.");
  assert.equal(inscriptionTexte("fr", {}, true).titre, "Réinscription reçue");
  assert.ok(!/[/:]{2}/.test(inscriptionTexte("fr", { prenom: "http://x.fr" }).corps));
});
