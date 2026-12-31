// Reprise des papiers (js/06k-papiers.js) : lecture de la réponse de l'IA, droits, validation.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const nouveau = (extra = {}) => {
  const c = charger(["js/06f-import.js", "js/06k-papiers.js"], {
    authEsc: (x) => x, TextDecoder, CATS_LIC: ["U11F", "U13F", "U15M"],
    categorieFromNaissance: (d, g) => (d.startsWith("2014") ? "U13" + g : d.startsWith("2012") ? "U15" + g : null),
    genCode: () => "C" + Math.random().toString(36).slice(2, 7),
    hasPremium: () => true, saveLicences: () => true,
    ...extra,
  });
  c.valides = [];
  c.licValiderCoeur = (lics, i) => { lics[i].statut = "validee"; c.valides.push(lics[i].code); };
  return c;
};
const brut = (o) => JSON.stringify(o);

describe("Lecture de la réponse de l'IA", () => {
  const c = nouveau();
  it("remet les dates, téléphones et e-mails au bon format", () => {
    const r = c.papAnalyser("```json\n" + brut({ nom: "MARCHAND", prenom: "Léna", naissance: "12/03/2014", genre: "Fille",
      telephone: "+33612345678", email: " S.Marchand@Exemple.fr ", charte: true, doute: [] }) + "\n```");
    assert.equal(r.champs.naissance, "2014-03-12");
    assert.equal(r.champs.genre, "F");
    assert.equal(r.champs.telephone, "06 12 34 56 78");
    assert.equal(r.champs.email, "s.marchand@exemple.fr");
    assert.equal(r.charte, true);
  });
  it("la charte est toujours à confirmer par quelqu'un", () => {
    const r = c.papAnalyser(brut({ nom: "A", prenom: "B", naissance: "2014-01-01", genre: "M", charte: true }));
    assert.deepEqual([...r.doute], ["charte"]);
  });
  it("met en jaune ce qui semble faux, manque ou que l'IA signale", () => {
    const r = c.papAnalyser(brut({ nom: "A", prenom: "", naissance: "31/02/1890", telephone: "06 12", email: "pas-un-mail",
      adresse: "3 rue X", doute: ["adresse", "inconnu"] }));
    for (const k of ["prenom", "naissance", "genre", "telephone", "email", "adresse", "charte"]) assert.ok(r.doute.includes(k), k);
    assert.ok(!r.doute.includes("inconnu"));
  });
  it("réponse inutilisable : rien (le papier passe en saisie à la main)", () => {
    assert.equal(c.papAnalyser("désolé, je ne peux pas"), null);
    assert.equal(c.papAnalyser(brut({ adresse: "x" })), null);
    const v = c.papVide();
    assert.ok(v.doute.includes("nom") && v.doute.includes("charte"));
  });
});

describe("Qui fait quoi", () => {
  it("saisie : dirigeant, coach, secrétaire ; pas un membre du bureau ni un parent", () => {
    const c = nouveau();
    const role = (u) => { c.ASMB_USER = u; return c.papPeutSaisir(); };
    assert.equal(role({ roles: ["dirigeant"] }), true);
    assert.equal(role({ roles: ["coach"] }), true);
    assert.equal(role({ roles: ["bureau"], titre: "secretaire" }), true);
    assert.equal(role({ roles: ["bureau"], titre: "bureau" }), false);
    assert.equal(role({ roles: ["parent"] }), false);
  });
  it("seul le dirigeant valide", () => {
    const c = nouveau();
    c.localStorage.setItem("asmb_papiers", JSON.stringify([{ id: "p1", etat: "saisi", scans: ["p1_1"], champs: { nom: "A", prenom: "B", naissance: "2014-01-01", genre: "F" }, charte: true }]));
    c.ASMB_USER = { roles: ["bureau"], titre: "secretaire" };
    assert.equal(c.papValider("p1", true), false);
    assert.equal(c.licences.length, 0);
  });
});

describe("Validation par le dirigeant", () => {
  const dossier = (champs, extra = {}) => ({ id: "p1", etat: "saisi", scans: ["p1_1", "p1_2"], creeParNom: "Nadia", saisiParNom: "Nadia", champs, charte: true, doute: [], ...extra });
  it("crée la licence validée, avec le scan et la charte signée sur papier", () => {
    const c = nouveau();
    c.ASMB_USER = { roles: ["dirigeant"], prenom: "Ahmed", nom: "H" };
    c.compteNom = (u) => u.prenom + " " + u.nom;
    c.localStorage.setItem("asmb_papiers", JSON.stringify([dossier({ nom: "MARCHAND", prenom: "Léna", naissance: "2014-03-12", genre: "F", telephone: "06 12 34 56 78", respNom: "Sophie" })]));
    assert.equal(c.papValider("p1", true), true);
    const l = c.licences[0];
    assert.equal(l.categorie, "U13F");
    assert.equal(l.statut, "validee");
    assert.equal(l.fiche.respNom, "Sophie");
    assert.equal(l.fiche.chartePapier, true);
    assert.deepEqual([...l.fiche.papier.scans], ["p1_1", "p1_2"]);
    assert.equal(l.fiche.papier.saisiPar, "Nadia");
    assert.equal(l.fiche.papier.validePar, "Ahmed H");
    const d = JSON.parse(c.localStorage.getItem("asmb_papiers"))[0];
    assert.equal(d.etat, "valide");
    assert.equal(d.licenceCode, l.code);
  });
  it("catégorie inconnue : licence créée mais laissée « reçue »", () => {
    const c = nouveau();
    c.ASMB_USER = { roles: ["dirigeant"] };
    c.localStorage.setItem("asmb_papiers", JSON.stringify([dossier({ nom: "X", prenom: "Y", naissance: "1990-05-05", genre: "M" })]));
    assert.equal(c.papValider("p1", true), true);
    assert.equal(c.licences[0].statut, "recue");
    assert.equal(c.valides.length, 0);
  });
  it("déjà dans l'appli : la fiche existante est complétée, sans doublon ni écrasement", () => {
    const c = nouveau();
    c.ASMB_USER = { roles: ["dirigeant"] };
    c.licences.push({ id: "l1", code: "EX1", saison: "2026-2027", statut: "recue", fiche: { nom: "Marchand", prenom: "Lena", naissance: "2014-03-12", telephone: "07 00 00 00 00" } });
    c.localStorage.setItem("asmb_papiers", JSON.stringify([dossier({ nom: "MARCHAND", prenom: "Léna", naissance: "2014-03-12", genre: "F", telephone: "06 12 34 56 78", email: "a@b.fr" })]));
    assert.equal(c.papValider("p1", true), true);
    assert.equal(c.licences.length, 1);
    const f = c.licences[0].fiche;
    assert.equal(f.telephone, "07 00 00 00 00");
    assert.equal(f.emailLic, "a@b.fr");
    assert.equal(f.papier.dossier, "p1");
    assert.equal(c.licences[0].statut, "recue");
  });
  it("limite de licences du pack atteinte : rien n'est créé", () => {
    const c = nouveau({ hasPremium: () => false, limiteLicencesClub: () => 60, nbLicencesSaison: () => 60, messageLimiteLicences: () => "Limite" });
    c.ASMB_USER = { roles: ["dirigeant"] };
    c.localStorage.setItem("asmb_papiers", JSON.stringify([dossier({ nom: "A", prenom: "B", naissance: "2014-01-01", genre: "F" })]));
    assert.equal(c.papValider("p1", true), false);
    assert.equal(c.licences.length, 0);
    assert.equal(JSON.parse(c.localStorage.getItem("asmb_papiers"))[0].etat, "saisi");
  });
});
