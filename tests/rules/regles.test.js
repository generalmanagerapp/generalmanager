// Tests des règles de sécurité Firestore (firestore.rules).
// Lancement : cd tests && npm run test:rules   (voir tests/README.md)
import { describe, it, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import { assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, orderBy, writeBatch, Timestamp, serverTimestamp, deleteField } from "firebase/firestore";
import { getEnv, seed, as, SUPER_ADMIN, futur, SG_EXP } from "./helpers.js";

beforeEach(async () => { await seed(); });
after(async () => { (await getEnv()).cleanup(); });

// ───────────────────────────────────────────────────────────────
describe("Visiteur non connecté", () => {
  it("ne lit ni les clubs, ni les joueurs, ni les comptes", async () => {
    const db = await as(null);
    await assertFails(getDoc(doc(db, "clubs/A")));
    await assertFails(getDoc(doc(db, "clubs/A/players/p1")));
    await assertFails(getDoc(doc(db, "clubs/A/roster/p1")));
    await assertFails(getDoc(doc(db, "users/dirA")));
  });
  it("lit le menu buvette mais pas le matériel", async () => {
    const db = await as(null);
    await assertSucceeds(getDoc(doc(db, "clubs/A/inventaire/buv1")));
    await assertFails(getDoc(doc(db, "clubs/A/inventaire/mat1")));
  });
  it("lit une invitation par son code, sans pouvoir lister les invitations", async () => {
    const db = await as(null);
    await assertSucceeds(getDoc(doc(db, "club_invites/INVCOACH")));
    await assertFails(getDocs(collection(db, "club_invites")));
  });
  it("ne peut rien écrire à la racine ni dans une collection inconnue", async () => {
    const db = await as(null);
    await assertFails(setDoc(doc(db, "pirate/x"), { a: 1 }));
    await assertFails(setDoc(doc(db, "clubs/A/inconnue/x"), { a: 1 }));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Isolation entre clubs", () => {
  it("le dirigeant du club B ne voit rien du club A", async () => {
    const db = await as("dirB");
    await assertFails(getDoc(doc(db, "clubs/A")));
    await assertFails(getDoc(doc(db, "clubs/A/players/p1")));
    await assertFails(getDoc(doc(db, "clubs/A/roster/p1")));
    await assertFails(getDoc(doc(db, "clubs/A/licences/l1")));
    await assertFails(getDoc(doc(db, "clubs/A/comptabilite/c1")));
    await assertFails(getDoc(doc(db, "users/dirA")));
  });
  it("le dirigeant du club B n'écrit rien dans le club A", async () => {
    const db = await as("dirB");
    await assertFails(setDoc(doc(db, "clubs/A/players/x"), { nom: "Intrus" }));
    await assertFails(setDoc(doc(db, "clubs/A/comptabilite/x"), { montant: 1 }));
    await assertFails(setDoc(doc(db, "clubs/A/budgetPrev/budget"), { x: 1 }));
    await assertFails(setDoc(doc(db, "clubs/A/championnats/x"), { division: "X" }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { name: "Piraté" }));
  });
  it("le dirigeant du club B ne peut pas se rattacher au club A", async () => {
    const db = await as("dirB");
    await assertFails(updateDoc(doc(db, "users/dirB"), { clubId: "A" }));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Rôles à l'intérieur d'un club", () => {
  it("parent : voit l'effectif public, pas les fiches complètes ni les licences ni la compta", async () => {
    const db = await as("parentA");
    await assertSucceeds(getDoc(doc(db, "clubs/A/roster/p1")));
    await assertFails(getDoc(doc(db, "clubs/A/players/p1")));
    await assertFails(getDoc(doc(db, "clubs/A/licences/l1")));
    await assertFails(getDoc(doc(db, "clubs/A/comptabilite/c1")));
    await assertFails(getDoc(doc(db, "clubs/A/sponsors/s1")));
  });
  it("parent : n'écrit ni joueurs, ni licences, ni équipes", async () => {
    const db = await as("parentA");
    await assertFails(setDoc(doc(db, "clubs/A/players/x"), { nom: "X" }));
    await assertFails(setDoc(doc(db, "clubs/A/licences/x"), { nom: "X" }));
    await assertFails(setDoc(doc(db, "clubs/A/teams/x"), { nom: "X" }));
  });
  it("coach : gère joueurs et licences, mais pas la compta", async () => {
    const db = await as("coachA");
    await assertSucceeds(getDoc(doc(db, "clubs/A/players/p1")));
    await assertSucceeds(setDoc(doc(db, "clubs/A/licences/l2"), { nom: "Nouveau" }));
    await assertFails(getDoc(doc(db, "clubs/A/comptabilite/c1")));
    await assertFails(setDoc(doc(db, "clubs/A/comptabilite/x"), { montant: 1 }));
  });
  it("dirigeant : accède à la compta et aux sponsors", async () => {
    const db = await as("dirA");
    await assertSucceeds(getDoc(doc(db, "clubs/A/comptabilite/c1")));
    await assertSucceeds(setDoc(doc(db, "clubs/A/comptabilite/c2"), { type: "depense", montant: 10 }));
    await assertSucceeds(getDoc(doc(db, "clubs/A/sponsors/s1")));
    await assertSucceeds(setDoc(doc(db, "clubs/A/budgetPrev/budget"), { subv_2026: [] }));
    await assertSucceeds(setDoc(doc(db, "clubs/A/championnats/DFU18-2_2026-2027"), { division: "DFU18-2" }));
    await assertSucceeds(getDoc(doc(db, "clubs/A/championnats/DFU18-2_2026-2027")));
  });
  it("3x3 : le staff écrit séries et équipes, un parent lit sans écrire, un autre club ne voit rien", async () => {
    for (const col of ["equipes3x3"]) {
      await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/" + col + "/x"), { nom: "S" }));
      await assertSucceeds(getDoc(doc(await as("parentA"), "clubs/A/" + col + "/x")));
      await assertFails(setDoc(doc(await as("parentA"), "clubs/A/" + col + "/x"), { nom: "pirate" }));
      await assertFails(getDoc(doc(await as("dirB"), "clubs/A/" + col + "/x")));
    }
  });
  it("3x3 Series : réservé au club d'origine, même le dirigeant d'un autre club ne peut rien créer ni publier", async () => {
    const e = await getEnv();
    await e.withSecurityRulesDisabled(async (ctx) => { const db = ctx.firestore();
      await setDoc(doc(db, "clubs/asmb"), { name: "ASMB", status: "active", plan: "premium" });
      await setDoc(doc(db, "users/coachO"), { clubId: "asmb", roles: ["coach"], phone: "0600000077" });
      await setDoc(doc(db, "users/parentO"), { clubId: "asmb", roles: ["parent"], phone: "0600000078" }); });
    await assertSucceeds(setDoc(doc(await as("coachO"), "clubs/asmb/series3x3/x"), { nom: "3x3 Series" }));
    await assertSucceeds(getDoc(doc(await as("parentO"), "clubs/asmb/series3x3/x")));
    await assertFails(setDoc(doc(await as("parentO"), "clubs/asmb/series3x3/x"), { nom: "pirate" }));
    for (const u of ["coachA", "dirA"]) await assertFails(setDoc(doc(await as(u), "clubs/A/series3x3/x"), { nom: "S" }));
    const page = (c, serie) => ({ clubId: c, eventId: "z", titre: "T", serie });
    await assertSucceeds(setDoc(doc(await as("coachO"), "trn_pages/asmb__z"), page("asmb", { nom: "3x3 Series" })));
    await assertSucceeds(setDoc(doc(await as("coachA"), "trn_pages/A__z"), page("A", null)));
    await assertFails(setDoc(doc(await as("coachA"), "trn_pages/A__z"), page("A", { nom: "S" })));
  });
  it("championnats : un coach écrit, un parent lit sans écrire", async () => {
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/championnats/c2"), { division: "DF4" }));
    await assertSucceeds(getDoc(doc(await as("parentA"), "clubs/A/championnats/c2")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/championnats/c3"), { division: "X" }));
  });
  it("secrétaire : importe les championnats et écrit les matchs, pas un simple membre du bureau", async () => {
    const sec = await as("secretaireA");
    await assertSucceeds(setDoc(doc(sec, "clubs/A/championnats/c4"), { division: "DM3", phase: "Phase 2" }));
    await assertSucceeds(setDoc(doc(sec, "clubs/A/events/amical1"), { type: "match", amical: true, equipe: "U15" }));
    const bur = await as("bureauA");
    await assertFails(setDoc(doc(bur, "clubs/A/championnats/c5"), { division: "X" }));
    await assertFails(setDoc(doc(bur, "clubs/A/events/amical2"), { type: "match" }));
  });
  it("corbeille : le staff y dépose ce qu'il supprime, seul le dirigeant la lit et la vide", async () => {
    const coachA = await as("coachA");
    const doc1 = { coll: "events", docId: "e9", data: { id: "e9", titre: "Tournoi" }, titre: "Tournoi", supprimeLe: Date.now() };
    await assertSucceeds(setDoc(doc(coachA, "clubs/A/corbeille/events__e9"), doc1));
    await assertFails(getDoc(doc(coachA, "clubs/A/corbeille/events__e9")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/corbeille/events__e10"), doc1));
    await assertFails(setDoc(doc(coachA, "clubs/A/corbeille/events__e11"), { coll: "events" }));
    const dirA = await as("dirA");
    await assertSucceeds(getDoc(doc(dirA, "clubs/A/corbeille/events__e9")));
    await assertSucceeds(deleteDoc(doc(dirA, "clubs/A/corbeille/events__e9")));
  });
  it("images des affiches : le staff et la secrétaire les gardent, un parent ne les voit pas", async () => {
    const dirA = await as("dirA");
    await assertSucceeds(setDoc(doc(dirA, "clubs/A/affiche_images/af1"), { id: "af1", eid: "e1", data: "data:image/jpeg;base64,AAAA" }));
    await assertSucceeds(setDoc(doc(await as("secretaireA"), "clubs/A/affiche_images/af2"), { id: "af2", data: "data:image/jpeg;base64,AAAA" }));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/affiche_images/af1")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/affiche_images/af3"), { id: "af3", data: "x" }));
    await assertFails(setDoc(doc(dirA, "clubs/A/affiche_images/af4"), { id: "af4", data: 12 }));
  });
  it("signature : le président et la secrétaire gardent la leur, personne d'autre ne la lit ni ne l'écrit", async () => {
    const img = "data:image/png;base64,AAAA", dirA = await as("dirA"), sec = await as("secretaireA");
    await assertSucceeds(setDoc(doc(dirA, "clubs/A/signatures/dirA"), { img, cachet: "", nom: "P", le: 1 }));
    await assertSucceeds(setDoc(doc(sec, "clubs/A/signatures/secretaireA"), { img, cachet: img, nom: "S", le: 1 }));
    await assertSucceeds(getDoc(doc(dirA, "clubs/A/signatures/dirA")));
    for (const u of ["secretaireA", "coachA", "parentA", "dirB", null]) await assertFails(getDoc(doc(await as(u), "clubs/A/signatures/dirA")));
    await assertFails(getDoc(doc(dirA, "clubs/A/signatures/secretaireA")));
    await assertFails(getDocs(collection(dirA, "clubs/A/signatures")));
    for (const u of ["secretaireA", "coachA", "parentA"]) await assertFails(setDoc(doc(await as(u), "clubs/A/signatures/dirA"), { img, cachet: "", nom: "X", le: 1 }));
    for (const u of ["coachA", "parentA"]) await assertFails(setDoc(doc(await as(u), "clubs/A/signatures/" + u), { img, cachet: "", nom: "X", le: 1 }));
    await assertFails(setDoc(doc(dirA, "clubs/A/signatures/dirA"), { img: "https://pirate.example/x.png", cachet: "", nom: "P", le: 1 }));
    await assertFails(setDoc(doc(dirA, "clubs/A/signatures/dirA"), { img, cachet: "", nom: "P", le: 1, autre: 1 }));
    await assertFails(deleteDoc(doc(sec, "clubs/A/signatures/dirA")));
    await assertSucceeds(deleteDoc(doc(dirA, "clubs/A/signatures/dirA")));
  });
  it("reprise des papiers : la secrétaire saisit, seul le dirigeant valide, un parent ne voit rien", async () => {
    const sec = await as("secretaireA");
    await assertSucceeds(setDoc(doc(sec, "clubs/A/papiers_scans/p1_1"), { id: "p1_1", dossier: "p1", page: 1, data: "data:image/jpeg;base64,AAAA" }));
    await assertSucceeds(setDoc(doc(sec, "clubs/A/papiers/p1"), { id: "p1", etat: "lu", scans: ["p1_1"], champs: { nom: "X" } }));
    await assertSucceeds(setDoc(doc(sec, "clubs/A/papiers/p1"), { id: "p1", etat: "saisi", scans: ["p1_1"], champs: { nom: "X" } }));
    await assertFails(setDoc(doc(sec, "clubs/A/papiers/p1"), { id: "p1", etat: "valide", scans: ["p1_1"] }));
    await assertFails(setDoc(doc(sec, "clubs/A/papiers_scans/p1_1"), { id: "p1_1", dossier: "p1", data: "autre" }));
    const dirA = await as("dirA");
    await assertSucceeds(setDoc(doc(dirA, "clubs/A/papiers/p1"), { id: "p1", etat: "valide", scans: ["p1_1"] }));
    // Validé : la secrétaire ne peut plus ni le modifier, ni le supprimer, ni effacer son scan.
    await assertFails(setDoc(doc(sec, "clubs/A/papiers/p1"), { id: "p1", etat: "lu" }));
    await assertFails(deleteDoc(doc(sec, "clubs/A/papiers/p1")));
    await assertFails(deleteDoc(doc(sec, "clubs/A/papiers_scans/p1_1")));
    const par = await as("parentA");
    await assertFails(getDoc(doc(par, "clubs/A/papiers/p1")));
    await assertFails(getDoc(doc(par, "clubs/A/papiers_scans/p1_1")));
    await assertFails(setDoc(doc(await as("bureauA"), "clubs/A/papiers/p2"), { id: "p2", etat: "lu" }));
  });
  it("trésorier (bureau + accès compta) : compta oui, sponsors non", async () => {
    const db = await as("tresorierA");
    await assertSucceeds(getDoc(doc(db, "clubs/A/comptabilite/c1")));
    await assertSucceeds(setDoc(doc(db, "clubs/A/comptabilite/c3"), { type: "recette", montant: 5 }));
    await assertFails(getDoc(doc(db, "clubs/A/sponsors/s1")));
  });
  it("formules de partenariat : dirigeant oui, trésorier sans accès sponsors et parent non", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/sponsor_formules/or"), { nom: "Or", montant: 1500 }));
    await assertFails(getDoc(doc(await as("tresorierA"), "clubs/A/sponsor_formules/or")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/sponsor_formules/x"), { nom: "x" }));
  });
  it("factures : dirigeant et trésorier (accès compta) oui, parent non", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/factures/f1"), { numero: "F-2026-001", statut: "brouillon" }));
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/factures/f1")));
    await assertSucceeds(getDoc(doc(await as("tresorierA"), "clubs/A/factures/f1")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/factures/f2"), { numero: "x" }));
  });
  it("dates de lecture : la personne seule, jamais un dirigeant ni un coach", async () => {
    await assertSucceeds(setDoc(doc(await as("parentA"), "lus/parentA"), { v: "{}" }));
    await assertSucceeds(getDoc(doc(await as("parentA"), "lus/parentA")));
    await assertFails(getDoc(doc(await as("dirA"), "lus/parentA")));
    await assertFails(getDoc(doc(await as("coachA"), "lus/parentA")));
    await assertFails(setDoc(doc(await as("coachA"), "lus/parentA"), { v: "{}" }));
    await assertFails(setDoc(doc(await as("parentA"), "lus/parentA"), { v: "{}", autre: 1 }));
  });
  it("plan comptable : dirigeant et trésorier le règlent, coach et parent n'y ont pas accès", async () => {
    const plan = { debutMois: 9, comptes: { "recette|Dons": "7541" }, tresorerie: {} };
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/compta_reglages/plan"), plan));
    await assertSucceeds(setDoc(doc(await as("tresorierA"), "clubs/A/compta_reglages/plan"), plan));
    await assertSucceeds(getDoc(doc(await as("tresorierA"), "clubs/A/compta_reglages/plan")));
    await assertFails(getDoc(doc(await as("coachA"), "clubs/A/compta_reglages/plan")));
    await assertFails(setDoc(doc(await as("parentPermA"), "clubs/A/compta_reglages/plan"), plan));
    await assertFails(setDoc(doc(await as("dirB"), "clubs/A/compta_reglages/plan"), plan));
  });
  it("un parent ne profite jamais d'un accès compta, même posé par erreur", async () => {
    const db = await as("parentPermA");
    await assertFails(getDoc(doc(db, "clubs/A/comptabilite/c1")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Club suspendu", () => {
  it("ses membres perdent l'accès à leurs données", async () => {
    const db = await as("dirS");
    await assertFails(getDoc(doc(db, "clubs/S/roster/x")));
    await assertFails(setDoc(doc(db, "clubs/S/roster/y"), { nom: "Y" }));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Fiche du club (clubs/{id})", () => {
  it("le dirigeant change le nom et la couleur", async () => {
    const db = await as("dirA");
    await assertSucceeds(updateDoc(doc(db, "clubs/A"), { name: "Club A+", couleur: "#1f844b", couleur2: "#1A2E5A" }));
    await assertSucceeds(updateDoc(doc(db, "clubs/A"), { liens: { facebook: "https://www.facebook.com/clubA", boutique: "https://boutique.clubA.fr" } }));
    await assertSucceeds(updateDoc(doc(db, "clubs/A"), { icone: "data:image/png;base64,xx", iconeDe: 1234 }));
    await assertFails(updateDoc(doc(await as("coachA"), "clubs/A"), { icone: "data:image/png;base64,xx", iconeDe: 1234 }));
    // Équipe pro (js/15i-compta-sections.js) : réglage du dirigeant seul.
    await assertSucceeds(updateDoc(doc(db, "clubs/A"), { equipePro: { mode: "section", equipes: ["t1"], societe: "", maj: 1 } }));
    await assertFails(updateDoc(doc(await as("coachA"), "clubs/A"), { equipePro: { mode: "aucune", equipes: [], societe: "", maj: 1 } }));
    await assertSucceeds(updateDoc(doc(db, "clubs/A"), { logo: "data:image/png;base64,xx", facturation: { tva: false }, relances: { n: 3 }, aides: { passSport: true, passRegion: false }, dossier: { v: 1 } }));
    await assertSucceeds(updateDoc(doc(db, "clubs/A"), { zone: "A", departement: "42", lienPaiement: null, cerfa: {} }));
  });
  it("appel vidéo : le dirigeant l'active, un coach non", async () => {
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), { appelVideo: true }));
    await assertFails(updateDoc(doc(await as("coachA"), "clubs/A"), { appelVideo: true }));
  });
  it("coachs des pôles : le dirigeant les choisit, un coach ne peut pas se nommer lui-même", async () => {
    const m = { elite: [{ uid: "coachA", nom: "Karim" }] };
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), { polesCoachs: m }));
    await assertFails(updateDoc(doc(await as("coachA"), "clubs/A"), { polesCoachs: m }));
    await assertFails(updateDoc(doc(await as("dirB"), "clubs/A"), { polesCoachs: m }));
  });
  it("pôles du club : le dirigeant crée/masque, un coach ou un autre club non", async () => {
    const c = { polesCustom: [{ id: "pc_1", name: "Féminin" }], polesMasques: ["3x3"] };
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), c));
    await assertFails(updateDoc(doc(await as("coachA"), "clubs/A"), c));
    await assertFails(updateDoc(doc(await as("dirB"), "clubs/A"), c));
  });
  it("abonnement : le dirigeant gèle, relance et résilie lui-même ; personne d'autre", async () => {
    const fin = Date.now() + 60 * 86400000;
    const gel = { aboGels: [{ debut: Date.now(), fin, mois: 2, par: "dirA" }], aboGelFin: fin, aboNotif: { t: "gel", le: Date.now(), vu: false, detail: "2 mois" } };
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), gel));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), { aboGels: [{ ...gel.aboGels[0], relanceLe: Date.now() }], aboGelFin: 0, aboNotif: { t: "relance", le: Date.now(), vu: false } }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), { aboResiliation: { le: Date.now(), par: "dirA", motif: "", effet: null }, aboNotif: { t: "resiliation", le: Date.now(), vu: false } }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), { aboResiliation: null, aboNotif: { t: "annulation", le: Date.now(), vu: false } }));
    await assertFails(updateDoc(doc(await as("coachA"), "clubs/A"), gel));
    await assertFails(updateDoc(doc(await as("dirB"), "clubs/A"), gel));
    // Le dirigeant ne peut pas marquer lui-même la notification « vue », ni glisser un faux type.
    await assertFails(updateDoc(doc(await as("dirA"), "clubs/A"), { aboNotif: { t: "gel", le: 1, vu: true } }));
    await assertFails(updateDoc(doc(await as("dirA"), "clubs/A"), { aboGelFin: "demain" }));
    await assertSucceeds(updateDoc(doc(await as(SUPER_ADMIN), "clubs/A"), { "aboNotif.vu": true }));
    // Une notification déjà vue ne bloque pas les autres réglages du dirigeant.
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), { couleur: "#1f844b" }));
  });
  it("le dirigeant ne touche pas au pack, au statut, au propriétaire ni à l'échéance", async () => {
    const db = await as("dirA");
    await assertFails(updateDoc(doc(db, "clubs/A"), { plan: "paid" }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { status: "suspended" }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { ownerUid: "coachA" }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { modulesLimites: { compta: true } }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { aboEcheance: futur() }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { premium200Fin: futur() }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { stats: { licences: 0 } }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { licenciesSaisonPassee: 10 }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { aboAvisPour: "2027-01-01" }));
    await assertFails(updateDoc(doc(db, "clubs/A"), { aboRythme: "annuel" }));
  });
  it("le super admin fixe le rythme d'abonnement (mensuel/annuel) d'un indépendant", async () => {
    await assertSucceeds(updateDoc(doc(await as(SUPER_ADMIN), "clubs/A"), { aboRythme: "annuel" }));
  });
  it("le dirigeant ne peut pas prolonger lui-même son essai gratuit", async () => {
    const db = await as("dirA");
    await assertFails(updateDoc(doc(db, "clubs/A"), { trialEndsAt: Timestamp.fromMillis(Date.now() + 365 * 86400000) }));
  });
  it("le dirigeant ne peut pas lever lui-même un délai de régularisation", async () => {
    const db = await as("dirA");
    await assertFails(updateDoc(doc(db, "clubs/A"), { graceUntil: futur(), suspendMotif: null }));
  });
  it("le super admin change le pack et l'échéance", async () => {
    const db = await as(SUPER_ADMIN);
    await assertSucceeds(updateDoc(doc(db, "clubs/A"), { plan: "standard", aboEcheance: futur() }));
  });
  it("seul le super admin crée ou supprime un club", async () => {
    await assertFails(setDoc(doc(await as("dirA"), "clubs/Z"), { name: "Z" }));
    await assertSucceeds(setDoc(doc(await as(SUPER_ADMIN), "clubs/Z"), { name: "Z" }));
    await assertFails(deleteDoc(doc(await as("dirA"), "clubs/A")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Super admin (plateforme)", () => {
  it("ne lit pas les données internes d'un club sans session support", async () => {
    const db = await as(SUPER_ADMIN);
    await assertFails(getDoc(doc(db, "clubs/A/players/p1")));
    await assertFails(getDoc(doc(db, "clubs/A/comptabilite/c1")));
  });
  it("lit les données en lecture seule avec un code support valide du club", async () => {
    const db = await as(SUPER_ADMIN);
    await assertSucceeds(setDoc(doc(db, `clubs/A/support_sessions/${SUPER_ADMIN}`), { code: "SGA", expiresAt: SG_EXP }));
    await assertSucceeds(getDoc(doc(db, "clubs/A/players/p1")));
    await assertFails(setDoc(doc(db, "clubs/A/players/p1"), { nom: "Modifié" }));
  });
  it("gère seul la liste des comptes à supprimer", async () => {
    await assertSucceeds(setDoc(doc(await as(SUPER_ADMIN), "comptes_a_supprimer/x"), { fait: false }));
    await assertFails(getDocs(collection(await as("dirA"), "comptes_a_supprimer")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Comptes utilisateurs", () => {
  it("chacun lit son propre compte, le dirigeant ceux de son club", async () => {
    await assertSucceeds(getDoc(doc(await as("parentA"), "users/parentA")));
    await assertFails(getDoc(doc(await as("parentA"), "users/parent2A")));
    await assertSucceeds(getDoc(doc(await as("dirA"), "users/parentA")));
  });
  it("on ne s'attribue ni rôle, ni club, ni accès, ni titre", async () => {
    const db = await as("parentA");
    await assertFails(updateDoc(doc(db, "users/parentA"), { roles: ["dirigeant"] }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { clubId: "B" }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { permissions: { comptabilite: true } }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { linkedPlayerIds: ["p2"] }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { titre: "Président" }));
  });
  it("couleur personnelle : une couleur #rrggbb ou rien, jamais autre chose", async () => {
    const db = await as("parentA");
    await assertSucceeds(updateDoc(doc(db, "users/parentA"), { maCouleur: "#1d4ed8" }));
    await assertSucceeds(updateDoc(doc(db, "users/parentA"), { maCouleur: null }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { maCouleur: "red" }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { maCouleur: "#1d4ed8;background:url(x)" }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { maCouleur: 12 }));
    await assertFails(updateDoc(doc(await as("parent2A"), "users/parentA"), { maCouleur: "#1d4ed8" }));
  });
  it("mobile de contact : son propre numéro ou rien ; le numéro qui rattache les enfants reste verrouillé", async () => {
    const db = await as("parentA");
    await assertSucceeds(updateDoc(doc(db, "users/parentA"), { mobile: "0612345678" }));
    await assertSucceeds(updateDoc(doc(db, "users/parentA"), { mobile: "+33612345678" }));
    await assertSucceeds(updateDoc(doc(db, "users/parentA"), { mobile: "" }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { mobile: "0612345678?body=x" }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { mobile: 612345678 }));
    await assertFails(updateDoc(doc(db, "users/parentA"), { phone: "0612345678" }));
    await assertFails(updateDoc(doc(await as("parent2A"), "users/parentA"), { mobile: "0612345678" }));
  });
  it("on peut changer son e-mail", async () => {
    await assertSucceeds(updateDoc(doc(await as("parentA"), "users/parentA"), { email: "nouveau@test.fr" }));
  });
  it("un parent ne peut pas changer son numéro pour lire les enfants d'une autre famille", async () => {
    const db = await as("parentA");
    await assertFails(getDoc(doc(db, "clubs/A/rattachements/0622222222")));
    await assertFails(updateDoc(doc(db, "users/parentA"), { phone: "0622222222" }));
  });
  it("le dirigeant ou un coach corrige le numéro d'un parent de son club", async () => {
    await assertSucceeds(updateDoc(doc(await as("dirA"), "users/parentA"), { phone: "0644444444" }));
    await assertSucceeds(updateDoc(doc(await as("coachA"), "users/parent2A"), { phone: "0655555555" }));
    await assertFails(updateDoc(doc(await as("coachA"), "users/parentA"), { roles: ["coach"] }));
    await assertFails(updateDoc(doc(await as("dirB"), "users/parentA"), { phone: "0666666666" }));
  });
  it("un coach ne change ni son propre numéro, ni celui d'un dirigeant ; le dirigeant le peut", async () => {
    await assertFails(updateDoc(doc(await as("coachA"), "users/coachA"), { phone: "0622222222" }));
    await assertFails(updateDoc(doc(await as("coachA"), "users/dirA"), { phone: "0622222222" }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "users/coachA"), { phone: "0644444445" }));
  });
  it("le dirigeant retire l'accès d'un compte de son club (même un autre dirigeant), jamais le sien ni un autre club", async () => {
    await assertFails(deleteDoc(doc(await as("coachA"), "users/parentA")));
    await assertFails(deleteDoc(doc(await as("parentA"), "users/parent2A")));
    await assertFails(deleteDoc(doc(await as("dirB"), "users/parentA")));
    await assertFails(deleteDoc(doc(await as("dirA"), "users/dirA")));
    await assertFails(deleteDoc(doc(await as("dirA"), "users/dirB")));
    await assertSucceeds(deleteDoc(doc(await as("dirA"), "users/parentA")));
    await (await getEnv()).withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "users/dir2A"), { clubId: "A", roles: ["dirigeant"] }));
    await assertSucceeds(deleteDoc(doc(await as("dirA"), "users/dir2A")));
  });
  it("personne d'autre que lui ne retire l'accès du super admin", async () => {
    await (await getEnv()).withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "users/" + SUPER_ADMIN), { clubId: "A", roles: ["dirigeant"] }));
    await assertFails(deleteDoc(doc(await as("dirA"), "users/" + SUPER_ADMIN)));
  });
  it("après retrait, la même personne retrouve un accès avec une nouvelle invitation", async () => {
    await assertSucceeds(deleteDoc(doc(await as("dirA"), "users/coachA")));
    const db = await as("coachA");
    const b = writeBatch(db);
    b.set(doc(db, "users/coachA"), { clubId: "A", roles: ["coach"], inviteCode: "INVCOACH" });
    b.update(doc(db, "club_invites/INVCOACH"), { usedBy: "coachA", usedAt: Timestamp.now() });
    await assertSucceeds(b.commit());
  });
  it("un dirigeant ne quitte son rôle que si un autre dirigeant du club est en place", async () => {
    const db = await as("dirA");
    await assertFails(updateDoc(doc(db, "users/dirA"), { roles: ["coach"] }));
    await assertFails(updateDoc(doc(db, "users/dirA"), { roles: ["coach"], remplacePar: "coachA" }));
    await assertFails(updateDoc(doc(db, "users/dirA"), { roles: ["coach"], remplacePar: "dirB" }));
    await assertFails(updateDoc(doc(db, "users/dirA"), { roles: ["coach"], remplacePar: "dirA" }));
    await assertSucceeds(updateDoc(doc(db, "users/coachA"), { roles: ["coach", "dirigeant"] }));
    await assertSucceeds(updateDoc(doc(db, "users/dirA"), { roles: ["coach"], remplacePar: "coachA" }));
  });
  it("le super admin récupère son rôle de dirigeant sur son compte", async () => {
    const env = await getEnv();
    await env.withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), `users/${SUPER_ADMIN}`), { clubId: "asmb", roles: [] }); });
    await assertSucceeds(updateDoc(doc(await as(SUPER_ADMIN), `users/${SUPER_ADMIN}`), { roles: ["dirigeant"] }));
    await assertFails(updateDoc(doc(await as(SUPER_ADMIN), `users/${SUPER_ADMIN}`), { roles: ["dirigeant"], clubId: "B" }));
  });
  it("le dirigeant donne un accès compta à un membre du bureau", async () => {
    await assertSucceeds(updateDoc(doc(await as("dirA"), "users/coachA"), { permissions: { comptabilite: true } }));
  });
});

describe("Plusieurs clubs (copie du compte dans un autre club)", () => {
  // coachA est aussi parent au club B : sa copie users/coachA__B est écrite par le serveur.
  const copie = async () => (await getEnv()).withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), "users/coachA__B"), { clubId: "B", roles: ["parent"], copie: true, copieDe: "coachA", phone: "0600000000" });
    await setDoc(doc(ctx.firestore(), "users/coachA/clubs/B"), { nom: "Club B", roles: ["parent"] });
  });
  it("le dirigeant du club B voit la copie et change ses accès, jamais ses marques de copie", async () => {
    await copie();
    await assertSucceeds(getDoc(doc(await as("dirB"), "users/coachA__B")));
    await assertSucceeds(updateDoc(doc(await as("dirB"), "users/coachA__B"), { roles: ["parent", "coach"] }));
    await assertFails(updateDoc(doc(await as("dirB"), "users/coachA__B"), { copieDe: "parentA" }));
    await assertFails(updateDoc(doc(await as("dirB"), "users/coachA__B"), { clubId: "A" }));
    await assertSucceeds(deleteDoc(doc(await as("dirB"), "users/coachA__B")));
  });
  it("le club A ne voit pas la copie du club B, la personne ne la modifie pas", async () => {
    await copie();
    await assertFails(getDoc(doc(await as("dirA"), "users/coachA__B")));
    await assertFails(updateDoc(doc(await as("coachA"), "users/coachA__B"), { roles: ["dirigeant"] }));
    await assertFails(setDoc(doc(await as("coachA"), "users/coachA__A"), { clubId: "A", roles: ["dirigeant"], copie: true, copieDe: "coachA" }));
  });
  it("une copie ne donne aucun accès aux données du club B (seule la fiche active compte)", async () => {
    await copie();
    await assertFails(getDoc(doc(await as("coachA"), "clubs/B")));
  });
  it("« Mes clubs » : la personne lit sa liste, personne n'y écrit", async () => {
    await copie();
    await assertSucceeds(getDoc(doc(await as("coachA"), "users/coachA/clubs/B")));
    await assertFails(getDoc(doc(await as("dirB"), "users/coachA/clubs/B")));
    await assertFails(setDoc(doc(await as("coachA"), "users/coachA/clubs/S"), { nom: "Club S", roles: ["dirigeant"] }));
  });
  it("on ne se pose pas soi-même une marque de copie", async () => {
    await assertFails(updateDoc(doc(await as("parentA"), "users/parentA"), { copieDe: "dirA" }));
  });
});

describe("Documents du club (publiés aux parents ou réservés au bureau)", () => {
  const fiche = { id: "n1", name: "Charte.pdf", publie: true, octets: 5000, parts: 1 };
  it("un parent lit un document publié et son fichier, jamais un document réservé", async () => {
    const db = await as("parentA");
    await assertSucceeds(getDoc(doc(db, "clubs/A/club_docs/dpub")));
    await assertSucceeds(getDoc(doc(db, "clubs/A/club_docs_parts/dpub_0")));
    await assertFails(getDoc(doc(db, "clubs/A/club_docs/dpriv")));
    await assertFails(getDoc(doc(db, "clubs/A/club_docs_parts/dpriv_0")));
  });
  it("un parent peut lister seulement avec le filtre publié", async () => {
    const db = await as("parentA");
    await assertSucceeds(getDocs(query(collection(db, "clubs/A/club_docs"), where("publie", "==", true))));
    await assertFails(getDocs(collection(db, "clubs/A/club_docs")));
  });
  it("un parent n'écrit ni ne supprime rien", async () => {
    const db = await as("parentA");
    await assertFails(setDoc(doc(db, "clubs/A/club_docs/n1"), fiche));
    await assertFails(setDoc(doc(db, "clubs/A/club_docs/dpub"), { ...fiche, id: "dpub", publie: false }));
    await assertFails(deleteDoc(doc(db, "clubs/A/club_docs/dpub")));
    await assertFails(setDoc(doc(db, "clubs/A/club_docs_parts/n1_0"), { n: 0, data: "x" }));
  });
  it("le dirigeant lit tout, publie, retire, supprime", async () => {
    const db = await as("dirA");
    await assertSucceeds(getDoc(doc(db, "clubs/A/club_docs/dpriv")));
    await assertSucceeds(getDocs(collection(db, "clubs/A/club_docs")));
    await assertSucceeds(setDoc(doc(db, "clubs/A/club_docs_parts/n1_0"), { n: 0, data: "QUJD" }));
    await assertSucceeds(setDoc(doc(db, "clubs/A/club_docs/n1"), fiche));
    await assertSucceeds(setDoc(doc(db, "clubs/A/club_docs/dpriv"), { id: "dpriv", name: "PV bureau.pdf", publie: true, octets: 1000, parts: 1 }));
    await assertSucceeds(deleteDoc(doc(db, "clubs/A/club_docs/n1")));
  });
  it("refuse un fichier de plus de 3 Mo ou un morceau trop gros", async () => {
    const db = await as("dirA");
    await assertFails(setDoc(doc(db, "clubs/A/club_docs/gros"), { ...fiche, id: "gros", octets: 4000000 }));
    await assertFails(setDoc(doc(db, "clubs/A/club_docs_parts/gros_0"), { n: 0, data: "x".repeat(950000) }));
    await assertFails(setDoc(doc(db, "clubs/A/club_docs_parts/gros_0"), { n: 0, data: "x", autre: 1 }));
  });
  it("un compte bureau avec l'accès Documents gère tout, un autre club rien", async () => {
    await assertSucceeds(getDoc(doc(await as("docsA"), "clubs/A/club_docs/dpriv")));
    await assertSucceeds(setDoc(doc(await as("docsA"), "clubs/A/club_docs/n2"), { ...fiche, id: "n2" }));
    await assertFails(getDoc(doc(await as("dirB"), "clubs/A/club_docs/dpub")));
    await assertFails(getDoc(doc(await as(null), "clubs/A/club_docs/dpub")));
  });
});

// ───────────────────────────────────────────────────────────────
// ───────────────────────────────────────────────────────────────
describe("Invitations", () => {
  async function rejoindre(uid, code, data) {
    const db = await as(uid);
    const b = writeBatch(db);
    b.set(doc(db, `users/${uid}`), { clubId: "A", roles: ["coach"], inviteCode: code, ...data });
    b.update(doc(db, `club_invites/${code}`), { usedBy: uid, usedAt: Timestamp.now() });
    return b.commit();
  }
  it("une invitation valide crée le compte et se consomme", async () => {
    await assertSucceeds(rejoindre("nouveau1", "INVCOACH", {}));
  });
  it("le numéro du compte est celui de l'invitation, pas un numéro choisi", async () => {
    const db = await as("famille1");
    const ok = writeBatch(db);
    ok.set(doc(db, "users/famille1"), { clubId: "A", roles: ["parent"], inviteCode: "INVPARENT", phone: "0633333333" });
    ok.update(doc(db, "club_invites/INVPARENT"), { usedBy: "famille1", usedAt: Timestamp.now() });
    await assertSucceeds(ok.commit());
  });
  it("on ne peut pas rejoindre avec le numéro d'une autre famille", async () => {
    const db = await as("famille2");
    const b = writeBatch(db);
    b.set(doc(db, "users/famille2"), { clubId: "A", roles: ["parent"], inviteCode: "INVPARENT", phone: "0622222222" });
    b.update(doc(db, "club_invites/INVPARENT"), { usedBy: "famille2", usedAt: Timestamp.now() });
    await assertFails(b.commit());
  });
  it("les fiches joueur rattachées sont celles de l'invitation, jamais d'autres", async () => {
    const creer = async (uid, plus) => {
      const db = await as(uid);
      const b = writeBatch(db);
      b.set(doc(db, `users/${uid}`), { clubId: "A", roles: ["parent"], inviteCode: "INVENF", phone: "0655555555", ...plus });
      b.update(doc(db, "club_invites/INVENF"), { usedBy: uid, usedAt: Timestamp.now() });
      return b.commit();
    };
    await assertFails(creer("curieux1", { linkedPlayerIds: ["p1", "p2"] }));
    await assertFails(creer("curieux2", { linkedPlayerIds: ["p2"] }));
    await assertFails(creer("curieux3", { linkedPlayerIds: ["p1"], linkedTeamIds: ["t1"] }));
    await assertSucceeds(creer("famille3", { linkedPlayerIds: ["p1"], linkedTeamIds: [] }));
  });
  it("un coach ne se donne pas lui-même une équipe ; le dirigeant, oui", async () => {
    await assertFails(updateDoc(doc(await as("coachA"), "users/coachA"), { linkedTeamIds: ["t9"] }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "users/coachA"), { linkedTeamIds: ["t9"] }));
  });
  it("une invitation ne sert qu'une fois", async () => {
    await assertSucceeds(rejoindre("nouveau1", "INVCOACH", {}));
    await assertFails(rejoindre("nouveau2", "INVCOACH", {}));
  });
  it("une invitation expirée est refusée", async () => {
    await assertFails(rejoindre("nouveau1", "INVOLD", {}));
  });
  it("on ne peut pas se donner un autre rôle que celui de l'invitation", async () => {
    await assertFails(rejoindre("nouveau1", "INVCOACH", { roles: ["dirigeant"] }));
  });
  it("on ne peut pas s'ajouter des accès en acceptant l'invitation", async () => {
    await assertFails(rejoindre("nouveau1", "INVCOACH", { permissions: { comptabilite: true } }));
  });
  async function ajouterRole(uid, code, data) {
    const db = await as(uid);
    const b = writeBatch(db);
    b.update(doc(db, `users/${uid}`), { roles: ["parent", "coach"], permissions: {}, linkedPlayerIds: [], inviteCode: code, ...data });
    b.update(doc(db, `club_invites/${code}`), { usedBy: uid, usedAt: Timestamp.now() });
    return b.commit();
  }
  it("un compte existant du club ajoute le rôle de l'invitation (parent qui devient coach)", async () => {
    await assertSucceeds(ajouterRole("parentA", "INVCOACH", {}));
    const d = await getDoc(doc(await as("parentA"), "users/parentA"));
    assert.deepEqual(d.data().roles, ["parent", "coach"]);
  });
  it("refusé : autre rôle que l'invitation, accès non accordés, élève non rattaché, invitation déjà utilisée", async () => {
    await assertFails(ajouterRole("parentA", "INVCOACH", { roles: ["parent", "dirigeant"] }));
    await assertFails(ajouterRole("parentA", "INVCOACH", { permissions: { comptabilite: true } }));
    await assertFails(ajouterRole("parentA", "INVCOACH", { linkedPlayerIds: ["p2"] }));
    await assertSucceeds(ajouterRole("parentA", "INVCOACH", {}));
    await assertFails(ajouterRole("parent2A", "INVCOACH", {}));
  });
  it("ajouter un rôle sans consommer l'invitation est refusé", async () => {
    const db = await as("parentA");
    await assertFails(updateDoc(doc(db, "users/parentA"), { roles: ["parent", "coach"], permissions: {}, linkedPlayerIds: [], inviteCode: "INVCOACH" }));
  });
  it("bénévole : le compte reçoit les canaux de l'invitation, pas d'autres", async () => {
    const db = await as("benev1");
    const ok = writeBatch(db);
    ok.set(doc(db, "users/benev1"), { clubId: "A", roles: ["benevole"], inviteCode: "INVBEN", phone: "0644444444", canaux: ["general", "evenements"] });
    ok.update(doc(db, "club_invites/INVBEN"), { usedBy: "benev1", usedAt: Timestamp.now() });
    await assertSucceeds(ok.commit());
    const db2 = await as("benev2");
    const b = writeBatch(db2);
    b.set(doc(db2, "users/benev2"), { clubId: "A", roles: ["benevole"], inviteCode: "INVBEN", phone: "0644444444", canaux: ["general", "dirigeants"] });
    b.update(doc(db2, "club_invites/INVBEN"), { usedBy: "benev2", usedAt: Timestamp.now() });
    await assertFails(b.commit());
  });
  it("le dirigeant peut inviter un bénévole, un parent non", async () => {
    const inv = { clubId: "A", role: "benevole", usedBy: null, expiresAt: futur(), canauxIds: ["general"] };
    await assertSucceeds(setDoc(doc(await as("dirA"), "club_invites/BEN2"), { ...inv, createdBy: "dirA" }));
    await assertFails(setDoc(doc(await as("parentA"), "club_invites/BEN3"), { ...inv, createdBy: "parentA" }));
  });
  it("un parent ne peut pas créer une invitation de coach", async () => {
    const db = await as("parentA");
    await assertFails(setDoc(doc(db, "club_invites/PIRATE"), { clubId: "A", role: "coach", usedBy: null, expiresAt: futur(), createdBy: "parentA" }));
  });
  it("un parent ouvre l'accès de son enfant, pas celui d'un autre", async () => {
    const db = await as("parentA");
    const base = { clubId: "A", role: "joueur", usedBy: null, expiresAt: futur(), createdBy: "parentA" };
    await assertSucceeds(setDoc(doc(db, "club_invites/J1"), { ...base, playerId: "p1" }));
    await assertFails(setDoc(doc(db, "club_invites/J2"), { ...base, playerId: "p2" }));
  });
  it("un parent ne glisse rien d'autre dans l'invitation de son enfant (autres fiches, numéro, accès, canaux, durée)", async () => {
    const db = await as("parentA");
    const base = { clubId: "A", clubName: "Club A", role: "joueur", playerId: "p1", usedBy: null, expiresAt: futur(), createdBy: "parentA", createdAt: serverTimestamp() };
    await assertSucceeds(setDoc(doc(db, "club_invites/K0"), base));
    const pieges = [{ playerIds: ["p2"] }, { tel: "0622222222" }, { grantedPermissions: { licences: true } }, { canauxIds: ["dirigeants"] },
      { expiresAt: Timestamp.fromMillis(Date.now() + 60 * 86400000) }, { playerId: ["p1"] }];
    for (const [i, x] of pieges.entries()) await assertFails(setDoc(doc(db, "club_invites/K" + (i + 1)), { ...base, ...x }));
  });
  it("joueur majeur : seul le dirigeant ouvre son compte ; un parent ne peut pas poser majeur:true", async () => {
    const base = { clubId: "A", role: "joueur", majeur: true, playerId: "p1", usedBy: null, expiresAt: futur() };
    await assertSucceeds(setDoc(doc(await as("dirA"), "club_invites/MAJ1"), { ...base, createdBy: "dirA" }));
    await assertFails(setDoc(doc(await as("parentA"), "club_invites/MAJ2"), { ...base, createdBy: "parentA" }));
    await assertFails(setDoc(doc(await as("coachA"), "club_invites/MAJ3"), { ...base, createdBy: "coachA" }));
    await assertFails(setDoc(doc(await as("dirB"), "club_invites/MAJ4"), { ...base, clubId: "A", createdBy: "dirB" }));
  });
  it("le compte joueur majeur reprend le champ de l'invitation, et personne ne se le donne", async () => {
    const creer = async (uid, code, plus) => {
      const db = await as(uid);
      const b = writeBatch(db);
      b.set(doc(db, `users/${uid}`), { clubId: "A", roles: ["joueur"], inviteCode: code, linkedPlayerIds: ["p1"], ...plus });
      b.update(doc(db, `club_invites/${code}`), { usedBy: uid, usedAt: Timestamp.now() });
      return b.commit();
    };
    await assertFails(creer("malin1", "INVMAJ", {}));                      // invitation majeure : le champ doit être posé
    await assertSucceeds(creer("adulte1", "INVMAJ", { majeur: true }));
    await assertFails(creer("malin2", "INVMAJ", { majeur: false }));
  });
  it("un compte enfant ne peut pas se passer en majeur ; le dirigeant le peut", async () => {
    await assertFails(updateDoc(doc(await as("joueurA"), "users/joueurA"), { majeur: true }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "users/joueurA"), { majeur: true }));
  });
});

describe("Stats de match", () => {
  it("le staff lit et écrit, un parent ni l'un ni l'autre, un visiteur non plus", async () => {
    const stats = { id: "ev1", eventId: "ev1", joueurs: ["p1"], evts: [] };
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/match_stats/ev1"), stats));
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/match_stats/ev1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/match_stats/ev1")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/match_stats/ev2"), stats));
    await assertFails(getDoc(doc(await as(null), "clubs/A/match_stats/ev1")));
  });
  it("le dirigeant d'un autre club n'y touche pas", async () => {
    await assertFails(setDoc(doc(await as("dirB"), "clubs/A/match_stats/ev1"), { id: "ev1" }));
  });
});

// ───────────────────────────────────────────────────────────────
// ───────────────────────────────────────────────────────────────
describe("Caisse buvette (sans compte, avec code du jour)", () => {
  const vente = (id, viaCode = "BUVA") => ({ id, viaCode, benevole: "Sam", date: "2026-10-11", t: 1, mode: "especes", total: 4, lignes: [] });
  const vendre = async (db, id, stock, code) => { const b = writeBatch(db); b.set(doc(db, "clubs/A/buvette_ventes/" + id), vente(id, code)); b.update(doc(db, "clubs/A/inventaire/" + (stock.fiche || "buv1")), stock.maj); return b.commit(); };
  it("le stock baisse seulement avec la vente, et le code n'y est jamais écrit", async () => {
    const db = await as(null);
    await assertSucceeds(vendre(db, "v1", { maj: { qte: 9, vente: "v1" } }));
    if (JSON.stringify((await getDoc(doc(db, "clubs/A/inventaire/buv1"))).data()).includes("BUVA")) throw new Error("code dans le stock");
    await assertFails(updateDoc(doc(db, "clubs/A/inventaire/buv1"), { qte: 8, vente: "v1" }));          // vente déjà enregistrée
    await assertFails(updateDoc(doc(db, "clubs/A/inventaire/buv1"), { qte: 8, vente: "inconnue" }));
    await assertFails(updateDoc(doc(db, "clubs/A/inventaire/buv1"), { qte: 8, viaCode: "BUVA" }));       // ancienne façon
    await assertFails(vendre(db, "v2", { maj: { qte: 8, vente: "v2", viaCode: "BUVA" } }));
  });
  it("vente complète comme la page l'envoie : 15 articles, recette et trace en une fois ; article offert pareil", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (ctx) => { for (let i = 0; i < 15; i++) await setDoc(doc(ctx.firestore(), "clubs/A/inventaire/art" + i), { categorie: "buvette", nom: "A" + i, prix: 1, qte: 20, viaCode: "BUVA" }); });
    const db = await as(null), b = writeBatch(db), id = "1798060671000abcd";
    for (let i = 0; i < 15; i++) b.update(doc(db, "clubs/A/inventaire/art" + i), { qte: 19, vente: id, viaCode: deleteField() });
    b.set(doc(db, "clubs/A/comptabilite/" + id), { horsPremium: false, id, date: "2026-12-24", montant: 15, type: "recette", categorie: "Buvette/Événements", motif: "Vente caisse buvette en ligne : 1× A0", tiers: "Sam", moyen: "Espèces", compte: "Caisse buvette", reference: "Caisse buvette en ligne", pointe: false, justificatif: null, viaCode: "BUVA" });
    b.set(doc(db, "clubs/A/buvette_ventes/" + id), { ...vente(id), service: "", total: 15, lignes: [{ name: "A0", qty: 1, price: 1 }] });
    await assertSucceeds(b.commit());
    const o = writeBatch(db);
    o.update(doc(db, "clubs/A/inventaire/art0"), { qte: 18, offert: "o9", viaCode: deleteField() });
    o.set(doc(db, "clubs/A/buvette_offerts/o9"), { id: "o9", viaCode: "BUVA", benevole: "Sam", service: "", date: "2026-12-24", t: 1, pour: "Léa M.", lignes: [], valeur: 1 });
    await assertSucceeds(o.commit());
  });
  it("ne peut pas changer un prix ni toucher au matériel", async () => {
    const db = await as(null);
    await assertFails(vendre(db, "v3", { maj: { prix: 0, vente: "v3" } }));
    await assertFails(vendre(db, "v4", { fiche: "mat1", maj: { qte: 0, vente: "v4" } }));
  });
  it("un code expiré ou d'un autre club est refusé", async () => {
    const db = await as(null);
    await assertFails(vendre(db, "v5", { maj: { qte: 9, vente: "v5" } }, "BUVOLD"));
    await assertFails(vendre(db, "v6", { maj: { qte: 9, vente: "v6" } }, "BUVL"));
  });
  it("crée une recette buvette positive, jamais une dépense ni un montant négatif", async () => {
    const db = await as(null);
    const ok = { type: "recette", categorie: "Buvette/Événements", montant: 12, viaCode: "BUVA" };
    await assertSucceeds(setDoc(doc(db, "clubs/A/comptabilite/v1"), ok));
    await assertFails(setDoc(doc(db, "clubs/A/comptabilite/v2"), { ...ok, montant: -12 }));
    await assertFails(setDoc(doc(db, "clubs/A/comptabilite/v3"), { ...ok, type: "depense" }));
    await assertFails(setDoc(doc(db, "clubs/A/comptabilite/v4"), { ...ok, piece: "001" }));
    await assertFails(setDoc(doc(db, "clubs/A/comptabilite/v5"), { ...ok, date: 12 }));
    await assertFails(updateDoc(doc(db, "clubs/A/comptabilite/c1"), { montant: 0, viaCode: "BUVA" }));
  });
  it("enregistre une vente dans le journal", async () => {
    const db = await as(null);
    await assertSucceeds(setDoc(doc(db, "clubs/A/buvette_ventes/x"), { id: "x", viaCode: "BUVA", benevole: "Sam", date: "2026-10-11", t: 1, mode: "especes", total: 4, lignes: [] }));
  });
  it("équipe de caisse et offerts : seuls ces deux champs du code bougent", async () => {
    const db = await as(null);
    await assertSucceeds(updateDoc(doc(db, "buvette_codes/BUVA"), { equipe: [{ n: "Sam L.", d: 1 }] }));
    await assertSucceeds(updateDoc(doc(db, "buvette_codes/BUVA"), { offerts: { "sam l.": { total: 1 } } }));
    await assertFails(updateDoc(doc(db, "buvette_codes/BUVA"), { expiresAt: futur() }));
    await assertFails(updateDoc(doc(db, "buvette_codes/BUVA"), { clubId: "L" }));
    await assertFails(updateDoc(doc(db, "buvette_codes/BUVOLD"), { equipe: [] }));
    await assertFails(updateDoc(doc(db, "buvette_codes/BUVA"), { equipe: new Array(201).fill({ n: "x" }) }));
  });
  it("produits offerts : réglage lisible sans compte, écrit par le dirigeant ; la caisse ajoute seulement", async () => {
    const vis = await as(null);
    await assertSucceeds(getDoc(doc(vis, "clubs/A/buvette_reglages/main")));
    await assertFails(setDoc(doc(vis, "clubs/A/buvette_reglages/main"), { mode: "personne", max: 2, maj: 1 }));
    const dir = await as("dirA");
    await assertSucceeds(setDoc(doc(dir, "clubs/A/buvette_reglages/main"), { mode: "personne", max: 2, maj: 1 }));
    await assertFails(setDoc(doc(dir, "clubs/A/buvette_reglages/main"), { mode: "autre", max: 2, maj: 1 }));
    await assertFails(setDoc(doc(dir, "clubs/A/buvette_reglages/main"), { mode: "produit", max: 99, maj: 1 }));
    const of = { id: "o1", viaCode: "BUVA", benevole: "Sam", service: "s1", date: "2026-11-10", t: 1, pour: "Léa M.", lignes: [], valeur: 1.5 };
    await assertSucceeds(setDoc(doc(vis, "clubs/A/buvette_offerts/o1"), of));
    await assertFails(setDoc(doc(vis, "clubs/A/buvette_offerts/o2"), { ...of, id: "o2", viaCode: "BUVOLD" }));
    await assertFails(setDoc(doc(vis, "clubs/A/buvette_offerts/o3"), { ...of, id: "o3", tel: "0600000000" }));
    await assertFails(getDoc(doc(vis, "clubs/A/buvette_offerts/o1")));
    await assertSucceeds(getDoc(doc(dir, "clubs/A/buvette_offerts/o1")));
  });
  it("créneaux de caisse : la caisse crée un créneau et pose sa fin, rien d'autre", async () => {
    const vis = await as(null);
    const sv = { id: "s1", viaCode: "BUVA", benevole: "Sam L.", date: "2026-11-10", debut: 1 };
    await assertSucceeds(setDoc(doc(vis, "clubs/A/buvette_services/s1"), sv));
    await assertSucceeds(updateDoc(doc(vis, "clubs/A/buvette_services/s1"), { fin: 2 }));
    await assertFails(updateDoc(doc(vis, "clubs/A/buvette_services/s1"), { benevole: "Autre" }));
    await assertFails(setDoc(doc(vis, "clubs/A/buvette_services/s2"), { ...sv, id: "s2", viaCode: "BUVOLD" }));
    await assertFails(getDoc(doc(vis, "clubs/A/buvette_services/s1")));
  });
  it("procédure de la caisse : lisible sans compte, écrite par le dirigeant seul", async () => {
    const vis = await as(null);
    const ok = { blocs: [{ titre: "Allumage", etapes: [{ texte: "Compter le fond de caisse" }] }], maj: 1 };
    await assertSucceeds(getDoc(doc(vis, "clubs/A/buvette_procedure/main")));
    await assertFails(setDoc(doc(vis, "clubs/A/buvette_procedure/main"), ok));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/buvette_procedure/main"), ok));
    const dir = await as("dirA");
    await assertSucceeds(setDoc(doc(dir, "clubs/A/buvette_procedure/main"), ok));
    await assertFails(setDoc(doc(dir, "clubs/A/buvette_procedure/main"), { ...ok, tel: "0600000000" }));
    await assertFails(setDoc(doc(dir, "clubs/A/buvette_procedure/main"), { blocs: "x", maj: 1 }));
  });
  it("abonnement gelé : caisse buvette fermée pendant le gel", async () => {
    const db = await as(null);
    await assertFails(updateDoc(doc(db, "clubs/G/inventaire/buv1"), { qte: 4, viaCode: "BUVG" }));
  });
  it("club en accès limité sans module buvette : caisse fermée", async () => {
    const db = await as(null);
    await assertFails(updateDoc(doc(db, "clubs/L/inventaire/buv1"), { qte: 4, viaCode: "BUVL" }));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Fils d'événements", () => {
  const msgs = (db, id, ...c) => getDocs(query(collection(db, `clubs/A/channels/${id}/messages`), ...c));
  const h = (n) => Timestamp.fromMillis(Date.now() + n * 3600000);
  it("le dirigeant et les coachs lisent tout le fil, avant comme après", async () => {
    await assertSucceeds(msgs(await as("dirA"), "evt1"));
    await assertSucceeds(msgs(await as("coachA"), "evtFini"));
  });
  it("un participant lit de son arrivée à la fin, avec les bornes dans sa requête", async () => {
    const db = await as("parentA");
    const r = await assertSucceeds(msgs(db, "evt1", where("ts", ">=", h(-1)), where("ts", "<=", h(23))));
    assert.deepEqual(r.docs.map((d) => d.id), ["pendant"]);
  });
  it("un participant ne peut pas relire l'historique d'avant son arrivée", async () => {
    const db = await as("parentA");
    await assertFails(msgs(db, "evt1"));
    await assertFails(msgs(db, "evt1", where("ts", ">=", h(-6)), where("ts", "<=", h(23))));
    await assertFails(getDoc(doc(db, "clubs/A/channels/evt1/messages/avant")));
  });
  it("une fois l'événement fini, il ne lit rien de plus que ce qui précède la fin", async () => {
    const db = await as("parentA");
    await assertSucceeds(msgs(db, "evtFini", where("ts", ">=", h(-72)), where("ts", "<=", h(-25))));
    await assertFails(msgs(db, "evtFini", where("ts", ">=", h(-72)), where("ts", "<=", h(0))));
    await assertFails(getDoc(doc(db, "clubs/A/channels/evtFini/messages/apres")));
  });
  it("une personne qui n'est pas dans le fil ne lit rien", async () => {
    const db = await as("parent2A");
    await assertFails(msgs(db, "evt1", where("ts", ">=", h(-1)), where("ts", "<=", h(23))));
    await assertFails(getDoc(doc(db, "clubs/A/channels/evt1/messages/pendant")));
  });
  it("un participant écrit pendant l'événement, plus après ; un intrus n'écrit jamais", async () => {
    await assertSucceeds(addDoc(collection(await as("parentA"), "clubs/A/channels/evt1/messages"), { senderUid: "parentA", text: "Présent", ts: serverTimestamp() }));
    await assertFails(addDoc(collection(await as("parentA"), "clubs/A/channels/evtFini/messages"), { senderUid: "parentA", text: "Trop tard", ts: serverTimestamp() }));
    await assertFails(addDoc(collection(await as("parent2A"), "clubs/A/channels/evt1/messages"), { senderUid: "parent2A", text: "Intrus", ts: serverTimestamp() }));
    await assertSucceeds(addDoc(collection(await as("coachA"), "clubs/A/channels/evtFini/messages"), { senderUid: "coachA", text: "Coach", ts: serverTimestamp() }));
  });
  it("un parent ne peut pas s'ajouter lui-même à un fil", async () => {
    await assertFails(updateDoc(doc(await as("parent2A"), "clubs/A/channels/evt1"), { tels: ["0611111111", "0622222222"] }));
  });
  it("les accès des personnes sans compte (fil_acces) restent réservés au serveur", async () => {
    await assertFails(getDoc(doc(await as("dirA"), "clubs/A/fil_acces/STG-12345")));
    await assertFails(setDoc(doc(await as("dirA"), "clubs/A/fil_acces/STG-12345"), { depuis: 1 }));
    await assertFails(setDoc(doc(await as(null), "clubs/A/fil_acces/STG-12345"), { depuis: 1 }));
  });
  it("un canal ordinaire n'est pas touché", async () => {
    await assertSucceeds(msgs(await as("parent2A"), "ch1"));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Communauté", () => {
  it("un membre écrit dans un canal de son club", async () => {
    const db = await as("parentA");
    await assertSucceeds(addDoc(collection(db, "clubs/A/channels/ch1/messages"), { senderUid: "parentA", text: "Merci", ts: serverTimestamp() }));
  });
  it("un message sans auteur vient du staff seulement, pas d'un parent", async () => {
    await assertFails(addDoc(collection(await as("parentA"), "clubs/A/channels/ch1/messages"), { pseudo: "Le dirigeant", text: "Match annulé", ts: serverTimestamp() }));
    await assertFails(addDoc(collection(await as("parentA"), "clubs/A/channels/ch1/messages"), { senderUid: null, pseudo: "Coach", text: "Match annulé", ts: serverTimestamp() }));
    await assertSucceeds(addDoc(collection(await as("coachA"), "clubs/A/channels/ch1/messages"), { pseudo: "Coach", text: "Rappel", ts: serverTimestamp() }));
  });
  it("un message ne ment pas sur son auteur ni sur son heure", async () => {
    const env = async (u, o) => addDoc(collection(await as(u), "clubs/A/channels/ch1/messages"), { senderUid: u, pseudo: "Sam", text: "x", ts: serverTimestamp(), ...o });
    await assertFails(env("parentA", { badge: { code: "dirigeant", label: "Dirigeant", emoji: "" } }));
    await assertFails(env("parentA", { badge: { label: "Dirigeant" } }));
    await assertFails(env("parentA", { senderPhone: "0622222222" }));
    await assertFails(env("parentA", { ts: Timestamp.fromMillis(Date.now() + 86400000) }));
    await assertFails(env("parentA", { type: "media", mediaUrl: "https://exemple.fr/x.png" }));
    await assertFails(env("parentA", { type: "convocation", eventId: "e1", players: [] }));
    await assertSucceeds(env("parentA", { type: "media", mediaUrl: "data:image/jpeg;base64,/9j/4AAQ", badge: null }));
    await assertSucceeds(env("coachA", { badge: { code: "coach", label: "Coach", emoji: "" }, type: "convocation" }));
    await assertFails(updateDoc(doc(await as("parentA"), "users/parentA"), { badge: "dirigeant" }));
  });
  it("canal du staff, canal réservé, bénévole : chacun ne lit et n'écrit que ses canaux", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (ctx) => { const d = ctx.firestore(), p = (x, v) => setDoc(doc(d, "clubs/A/" + x), v);
      await p("channels/coaches", { name: "Coachs" }); await p("channels/coaches/messages/m", { senderUid: "coachA", text: "Interne", ts: Timestamp.now() });
      await p("channels/res", { name: "Réservé", members: [{ phone: "06 11 11 11 11" }], tels: ["0611111111"] }); await p("channels/res/messages/m", { senderUid: "dirA", text: "Privé", ts: Timestamp.now() });
      await p("channels/tU15/messages/m", { senderUid: "coachA", text: "U15", ts: Timestamp.now() });
      await setDoc(doc(d, "users/benA"), { clubId: "A", roles: ["benevole"], phone: "0644444444", canaux: ["general"] }); });
    const lire = async (u, c) => getDocs(query(collection(await as(u), `clubs/A/channels/${c}/messages`), orderBy("ts")));
    const ecrire = async (u, c) => addDoc(collection(await as(u), `clubs/A/channels/${c}/messages`), { senderUid: u, text: "x", ts: serverTimestamp() });
    for (const u of ["dirA", "coachA"]) { await assertSucceeds(lire(u, "coaches")); await assertSucceeds(ecrire(u, "coaches")); }
    for (const u of ["parentA", "joueurA", "benA"]) { await assertFails(lire(u, "coaches")); await assertFails(ecrire(u, "coaches")); }
    await assertFails(updateDoc(doc(await as("parentA"), "clubs/A/channels/coaches/messages/m"), { reactions: { "👍": ["parentA"] } }));
    await assertSucceeds(lire("dirA", "res")); await assertSucceeds(lire("parentA", "res")); await assertSucceeds(ecrire("parentA", "res"));
    for (const u of ["parent2A", "coachA", "benA"]) { await assertFails(lire(u, "res")); await assertFails(ecrire(u, "res")); }
    await assertSucceeds(lire("parentA", "tU15")); await assertSucceeds(lire("parentA", "general"));
    await assertSucceeds(lire("benA", "general")); await assertFails(lire("benA", "tU15"));
    await assertFails(lire("dirB", "general"));
    // Un coach hors du canal réservé ne peut ni l'ouvrir ni le supprimer pour le lire ensuite ; le dirigeant oui.
    const co = await as("coachA");
    await assertFails(updateDoc(doc(co, "clubs/A/channels/res"), { members: [] }));
    await assertFails(updateDoc(doc(co, "clubs/A/channels/res"), { tels: ["0622222222"] }));
    await assertFails(updateDoc(doc(co, "clubs/A/channels/res"), { clubWide: true }));
    await assertFails(deleteDoc(doc(co, "clubs/A/channels/res")));
    await assertSucceeds(updateDoc(doc(co, "clubs/A/channels/res"), { name: "Réservé 2" }));
    await (await getEnv()).withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), "clubs/A/channels/neuf"), { name: "Neuf", members: [{ phone: "0611111111" }] }); });
    await assertFails(lire("parentA", "neuf")); await assertFails(lire("parent2A", "neuf")); // liste pas encore prête : fermé
  });
  it("bénévole seul : ni la liste des enfants, ni leurs réponses, ni les photos ; ses propres réponses oui", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (ctx) => { const d = ctx.firestore();
      await setDoc(doc(d, "users/benB"), { clubId: "A", roles: ["benevole"], phone: "0645454545" });
      await setDoc(doc(d, "clubs/A/roster/px"), { id: "px", prenom: "Léa" }); await setDoc(doc(d, "clubs/A/checkins/e1_px"), { eventId: "e1", playerId: "px", status: "absent" });
      await setDoc(doc(d, "clubs/A/checkins/e1_ben_benB_m1"), { eventId: "e1", benUid: "benB", status: "present" }); });
    const b = await as("benB");
    await assertFails(getDocs(collection(b, "clubs/A/roster"))); await assertFails(getDocs(collection(b, "clubs/A/checkins"))); await assertFails(getDocs(collection(b, "clubs/A/gallery")));
    await assertSucceeds(getDocs(query(collection(b, "clubs/A/checkins"), where("benUid", "==", "benB"))));
    await assertSucceeds(getDocs(collection(await as("parentA"), "clubs/A/roster"))); await assertSucceeds(getDocs(collection(await as("parentA"), "clubs/A/checkins")));
  });
  it("membres du bureau : lus par le bureau, chacun écrit son nom, la liste par le staff", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), "users/burZ"), { clubId: "A", roles: ["bureau"], titre: "tresorier", phone: "0648484848" }); });
    const b = await as("burZ"), m = { nom: "Karim", titre: "tresorier" };
    await assertSucceeds(setDoc(doc(b, "clubs/A/bureau_membres/burZ"), m));
    await assertFails(setDoc(doc(b, "clubs/A/bureau_membres/dirA"), m)); await assertFails(setDoc(doc(b, "clubs/A/bureau_membres/burZ"), { ...m, tel: "1" }));
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/bureau_membres/x1"), m)); await assertSucceeds(getDocs(collection(b, "clubs/A/bureau_membres")));
    await assertFails(getDocs(collection(await as("parentA"), "clubs/A/bureau_membres")));
  });
  it("responsable sur place : lu par les bénévoles placés et le staff, écrit par le staff", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (ctx) => { const d = ctx.firestore();
      await setDoc(doc(d, "users/benC"), { clubId: "A", roles: ["benevole"], phone: "0646464646" }); await setDoc(doc(d, "users/benD"), { clubId: "A", roles: ["benevole"], phone: "0647474747" }); });
    const c = { nom: "Karim", tel: "0600000000", uids: ["benC"] }, l = (db) => getDocs(query(collection(db, "clubs/A/ben_contacts"), where("uids", "array-contains", "benC")));
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/ben_contacts/e1"), c));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/ben_contacts/e2"), { ...c, autre: 1 }));
    await assertFails(setDoc(doc(await as("benC"), "clubs/A/ben_contacts/e1"), { ...c, tel: "1" }));
    await assertSucceeds(getDoc(doc(await as("benC"), "clubs/A/ben_contacts/e1"))); await assertSucceeds(l(await as("benC")));
    await assertFails(getDoc(doc(await as("benD"), "clubs/A/ben_contacts/e1"))); await assertFails(getDoc(doc(await as("parentA"), "clubs/A/ben_contacts/e1")));
  });
  it("motif d'absence : l'encadrement et la famille de l'enfant seulement", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), "users/parentM"), { clubId: "A", roles: ["parent"], phone: "0677777777", linkedPlayerIds: ["pm"] }); });
    const m = (o = {}) => ({ eventId: "e1", playerId: "pm", motif: "Fièvre", ts: serverTimestamp(), ...o });
    await assertSucceeds(setDoc(doc(await as("parentM"), "clubs/A/absences_motifs/e1_pm"), m()));
    await assertSucceeds(getDoc(doc(await as("parentM"), "clubs/A/absences_motifs/e1_pm")));
    await assertSucceeds(getDocs(collection(await as("coachA"), "clubs/A/absences_motifs")));
    for (const u of ["parent2A", "joueurA", "dirB", null]) await assertFails(getDoc(doc(await as(u), "clubs/A/absences_motifs/e1_pm")));
    await assertFails(setDoc(doc(await as("parent2A"), "clubs/A/absences_motifs/e2_pm"), m({ eventId: "e2" })));
  });
  it("notes de frais : chacun les siennes, le statut au dirigeant", async () => {
    const env = await getEnv(), co = env.authenticatedContext("coachA", { email: "coach@a.fr" }).firestore();
    const n = (o = {}) => ({ id: "n1", demandeurEmail: "coach@a.fr", statut: "soumise", montant: 12, ...o });
    await env.withSecurityRulesDisabled(async (ctx) => { await setDoc(doc(ctx.firestore(), "clubs/A/notes_frais/autre"), n({ id: "autre", demandeurEmail: "x@a.fr" })); });
    await assertSucceeds(setDoc(doc(co, "clubs/A/notes_frais/n1"), n()));
    await assertSucceeds(getDocs(query(collection(co, "clubs/A/notes_frais"), where("demandeurEmail", "==", "coach@a.fr"))));
    await assertFails(getDocs(collection(co, "clubs/A/notes_frais"))); await assertFails(getDoc(doc(co, "clubs/A/notes_frais/autre")));
    await assertFails(updateDoc(doc(co, "clubs/A/notes_frais/n1"), { statut: "arembourser" }));
    await assertFails(setDoc(doc(co, "clubs/A/notes_frais/n2"), n({ id: "n2", demandeurEmail: "x@a.fr" })));
    await assertFails(setDoc(doc(co, "clubs/A/notes_frais/n3"), n({ id: "n3", statut: "arembourser" })));
    await assertSucceeds(updateDoc(doc(co, "clubs/A/notes_frais/n1"), { montant: 15 }));
    await assertSucceeds(getDocs(collection(await as("dirA"), "clubs/A/notes_frais")));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A/notes_frais/n1"), { statut: "arembourser" }));
    await assertFails(updateDoc(doc(co, "clubs/A/notes_frais/n1"), { montant: 99 }));
  });
  it("liste d'entrée d'un bénévole : illisible après expiration", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (ctx) => { const d = ctx.firestore(); for (const [k, t] of [["ABCD-2345", 3600000], ["WXYZ-2345", -3600000]]) await setDoc(doc(d, "evt_entrees/" + k), { clubId: "A", eventId: "e1", liste: [], presents: {}, payes: {}, expiresAt: Timestamp.fromMillis(Date.now() + t) }); });
    await assertSucceeds(getDoc(doc(await as(null), "evt_entrees/ABCD-2345"))); await assertFails(getDoc(doc(await as(null), "evt_entrees/WXYZ-2345")));
    await assertSucceeds(getDoc(doc(await as("dirA"), "evt_entrees/WXYZ-2345")));
  });
  it("contacts des équipes de tournoi : staff seul", async () => {
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/trn_prives/e1"), { q: { q1: { tel: "0612345678" } } }, { merge: true }));
    await assertSucceeds(getDocs(collection(await as("dirA"), "clubs/A/trn_prives")));
    for (const u of ["parentA", "joueurA", "dirB", null]) { await assertFails(getDoc(doc(await as(u), "clubs/A/trn_prives/e1"))); await assertFails(setDoc(doc(await as(u), "clubs/A/trn_prives/e2"), { q: {} })); }
  });
  it("les notes des coachs sur les enfants : staff seul", async () => {
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/evaluations/ev1"), { scores: { p1: { tir: 3 } } }));
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/evaluations/ev1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/evaluations/ev1")));
    await assertFails(getDocs(collection(await as("parentA"), "clubs/A/evaluations")));
  });
  it("un parent ne peut ni modifier ni supprimer le message d'un coach", async () => {
    const db = await as("parentA");
    await assertFails(updateDoc(doc(db, "clubs/A/channels/ch1/messages/m1"), { text: "Entraînement annulé", edited: true }));
    await assertFails(updateDoc(doc(db, "clubs/A/channels/ch1/messages/m1"), { deleted: true, deletedBy: "vous" }));
  });
  it("un parent réagit au message d'un coach et répond à une convocation", async () => {
    const db = await as("parentA");
    await assertSucceeds(updateDoc(doc(db, "clubs/A/channels/ch1/messages/m1"), { reactions: { "👍": ["parentA"] } }));
    await assertSucceeds(updateDoc(doc(db, "clubs/A/channels/ch1/messages/m1"), { "responses.p1": "present" }));
  });
  it("on modifie son message pendant 2 minutes, pas après", async () => {
    const db = await as("parentA");
    await assertSucceeds(updateDoc(doc(db, "clubs/A/channels/ch1/messages/mRecent"), { text: "Bonjour", edited: true }));
    await assertFails(updateDoc(doc(db, "clubs/A/channels/ch1/messages/mVieux"), { text: "Modifié", edited: true }));
  });
  it("on supprime son propre message à tout moment, contenu effacé", async () => {
    const db = await as("parentA");
    await assertSucceeds(updateDoc(doc(db, "clubs/A/channels/ch1/messages/mVieux"), { deleted: true, deletedBy: "vous", text: "" }));
  });
  it("on ne se fait pas passer pour un admin en supprimant", async () => {
    const db = await as("parentA");
    await assertFails(updateDoc(doc(db, "clubs/A/channels/ch1/messages/mVieux"), { deleted: true, deletedByAdmin: true, text: "" }));
  });
  it("chacun note sa propre lecture, pas celle des autres", async () => {
    const db = await as("parentA");
    await assertSucceeds(setDoc(doc(db, "clubs/A/channels/ch1/reads/parentA"), { uid: "parentA", ts: Timestamp.now() }));
    await assertFails(setDoc(doc(db, "clubs/A/channels/ch1/reads/coachA"), { uid: "coachA", ts: Timestamp.now() }));
    await assertSucceeds(getDoc(doc(db, "clubs/A/channels/ch1/reads/parentA")));
  });
  it("on ne poste pas au nom de quelqu'un d'autre", async () => {
    const db = await as("parentA");
    await assertFails(setDoc(doc(db, "clubs/A/channels/ch1/messages/m3"), { senderUid: "coachA", text: "Match annulé" }));
  });
  it("le dirigeant modère n'importe quel message", async () => {
    const db = await as("dirA");
    await assertSucceeds(updateDoc(doc(db, "clubs/A/channels/ch1/messages/m1"), { deleted: true, deletedByAdmin: true }));
  });
  it("un coach n'est pas admin d'office : il ne supprime pas le message d'un autre", async () => {
    const db = await as("coachA");
    await assertFails(updateDoc(doc(db, "clubs/A/channels/ch1/messages/mRecent"), { deleted: true, deletedByAdmin: true, text: "" }));
    await assertFails(deleteDoc(doc(db, "clubs/A/channels/ch1/messages/mRecent")));
  });
  it("un coach nommé admin du canal par le dirigeant peut modérer", async () => {
    await (await getEnv()).withSecurityRulesDisabled((ctx) => updateDoc(doc(ctx.firestore(), "clubs/A/channels/ch1"), { admins: ["coachA"] }));
    const db = await as("coachA");
    await assertSucceeds(updateDoc(doc(db, "clubs/A/channels/ch1/messages/mRecent"), { deleted: true, deletedByAdmin: true, text: "" }));
  });
  it("seul le dirigeant nomme les admins d'un canal", async () => {
    await assertFails(updateDoc(doc(await as("coachA"), "clubs/A/channels/ch1"), { admins: ["coachA"] }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A/channels/ch1"), { admins: ["coachA"] }));
    // Un coach garde le droit de modifier le reste de la fiche du canal.
    await assertSucceeds(updateDoc(doc(await as("coachA"), "clubs/A/channels/ch1"), { desc: "Infos" }));
  });
  it("un parent ne crée ni ne supprime un canal", async () => {
    const db = await as("parentA");
    await assertFails(setDoc(doc(db, "clubs/A/channels/ch2"), { nom: "Pirate" }));
    await assertFails(deleteDoc(doc(db, "clubs/A/channels/ch1/messages/m1")));
  });
});

describe("Synchro FFBB", () => {
  it("le staff crée sa demande (sans champs de réponse), pas un parent ni un autre club", async () => {
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/ffbb_demandes/d1"), { action: "trouver", numeros: ["1"], uid: "coachA", at: Timestamp.now() }));
    await assertSucceeds(getDoc(doc(await as("coachA"), "clubs/A/ffbb_demandes/d1")));
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/ffbb_demandes/d1b"), { action: "equipes_pro", nom: "ASVEL", uid: "coachA", at: Timestamp.now() }));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/ffbb_demandes/d2"), { action: "trouver", uid: "coachA", ok: true }));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/ffbb_demandes/d3"), { action: "trouver", uid: "parentA" }));
    await assertFails(setDoc(doc(await as("dirB"), "clubs/A/ffbb_demandes/d4"), { action: "trouver", uid: "dirB" }));
  });
  it("les parents lisent les championnats (classement)", async () => {
    await assertSucceeds(getDoc(doc(await as("parentA"), "clubs/A/championnats/c2")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Test de notification du club", () => {
  it("chacun crée et lit son propre test, pas celui d'un autre ni d'un autre club", async () => {
    await assertSucceeds(setDoc(doc(await as("parentA"), "clubs/A/push_ping/t1"), { at: Timestamp.now(), uid: "parentA" }));
    await assertSucceeds(setDoc(doc(await as("parentA"), "clubs/A/push_ping/t1b"), { at: Timestamp.now(), uid: "parentA", appareil: "a1b2" }));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/push_ping/t1c"), { at: Timestamp.now(), uid: "parentA", appareil: "x".repeat(41) }));
    await assertSucceeds(getDoc(doc(await as("parentA"), "clubs/A/push_ping/t1")));
    await assertFails(getDoc(doc(await as("parent2A"), "clubs/A/push_ping/t1")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/push_ping/t2"), { at: Timestamp.now(), uid: "parent2A" }));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/push_ping/t3"), { at: Timestamp.now(), uid: "parentA", ok: true }));
    await assertFails(setDoc(doc(await as("dirB"), "clubs/A/push_ping/t4"), { at: Timestamp.now(), uid: "dirB" }));
  });
});

describe("Discussions privées", () => {
  it("les deux personnes lisent et écrivent, personne d'autre", async () => {
    await assertSucceeds(getDoc(doc(await as("parentA"), "clubs/A/dms/dirA__parentA/messages/d1")));
    await assertSucceeds(addDoc(collection(await as("parentA"), "clubs/A/dms/dirA__parentA/messages"), { senderUid: "parentA", text: "Merci", ts: Timestamp.now() }));
    await assertFails(getDoc(doc(await as("coachA"), "clubs/A/dms/dirA__parentA/messages/d1")));
    await assertFails(getDoc(doc(await as("parent2A"), "clubs/A/dms/dirA__parentA")));
    await assertFails(addDoc(collection(await as("coachA"), "clubs/A/dms/dirA__parentA/messages"), { senderUid: "coachA", text: "Intrus" }));
  });
  it("on liste ses propres discussions", async () => {
    const db = await as("parentA");
    await assertSucceeds(getDocs(query(collection(db, "clubs/A/dms"), where("memberUids", "array-contains", "parentA"))));
  });
  it("seul le staff ouvre une discussion, à deux et en en faisant partie", async () => {
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/dms/coachA__parent2A"), { memberUids: ["coachA", "parent2A"] }));
    // Jamais avec un joueur mineur, ni avec quelqu'un d'un autre club.
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/dms/coachA__joueurA"), { memberUids: ["coachA", "joueurA"] }));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/dms/coachA__dirB"), { memberUids: ["coachA", "dirB"] }));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/dms/parentA__parent2A"), { memberUids: ["parentA", "parent2A"] }));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/dms/dirA__parent2A"), { memberUids: ["dirA", "parent2A"] }));
  });
  it("« supprimer » = masquer pour soi : on écrit son propre reads, jamais celui d'un autre, et rien n'est effaçable côté client", async () => {
    await assertSucceeds(setDoc(doc(await as("parentA"), "clubs/A/dms/dirA__parentA/reads/parentA"), { uid: "parentA", masque: true, masqueAt: Timestamp.now() }, { merge: true }));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/dms/dirA__parentA/reads/dirA"), { uid: "dirA", masque: true }, { merge: true }));
    await assertFails(deleteDoc(doc(await as("parentA"), "clubs/A/dms/dirA__parentA")));
    await assertFails(deleteDoc(doc(await as("parentA"), "clubs/A/dms/dirA__parentA/messages/d1")));
  });
  it("le staff voit les comptes de son club, pas un parent", async () => {
    await assertSucceeds(getDocs(query(collection(await as("coachA"), "users"), where("clubId", "==", "A"))));
    await assertFails(getDocs(query(collection(await as("parentA"), "users"), where("clubId", "==", "A"))));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Demandes d'essai (formulaire public du site)", () => {
  const ok = () => ({ club: "US Firminy Basket", sport: "basket", ville: "Firminy", licencies: 180, couleur: "#1f844b", couleur2: "#1A2E5A", nom: "Karim B.", tel: "0612345678", email: "", statut: "nouvelle", at: serverTimestamp() });
  it("un visiteur dépose une demande valide", async () => {
    await assertSucceeds(addDoc(collection(await as(null), "demandes_essai"), ok()));
  });
  it("réseaux sociaux et boutique facultatifs, mais rien d'autre dedans", async () => {
    const db = await as(null);
    await assertSucceeds(addDoc(collection(db, "demandes_essai"), { ...ok(), liens: { instagram: "https://www.instagram.com/usfb", boutique: "https://shop.usfb.fr" } }));
    await assertFails(addDoc(collection(db, "demandes_essai"), { ...ok(), liens: { plan: "premium" } }));
    await assertFails(addDoc(collection(db, "demandes_essai"), { ...ok(), liens: { site: "x".repeat(300) } }));
    await assertFails(addDoc(collection(db, "demandes_essai"), { ...ok(), liens: "https://x.fr" }));
  });
  it("champ inconnu, numéro invalide, statut forcé ou date choisie : refusé", async () => {
    const db = await as(null);
    await assertFails(addDoc(collection(db, "demandes_essai"), { ...ok(), plan: "premium" }));
    await assertFails(addDoc(collection(db, "demandes_essai"), { ...ok(), tel: "06 12" }));
    await assertFails(addDoc(collection(db, "demandes_essai"), { ...ok(), statut: "validee" }));
    await assertFails(addDoc(collection(db, "demandes_essai"), { ...ok(), at: Timestamp.now() }));
    await assertFails(addDoc(collection(db, "demandes_essai"), { ...ok(), couleur: "red" }));
    await assertFails(addDoc(collection(db, "demandes_essai"), { ...ok(), club: "x".repeat(200) }));
  });
  it("personne d'autre que le super admin ne lit les demandes", async () => {
    await assertFails(getDocs(collection(await as(null), "demandes_essai")));
    await assertFails(getDocs(collection(await as("dirA"), "demandes_essai")));
    await assertSucceeds(getDocs(collection(await as(SUPER_ADMIN), "demandes_essai")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Avis des dirigeants à la plateforme", () => {
  const avis = (uid, clubId) => ({ clubId, clubName: "Club", uid, email: "", message: "Super appli", statut: "nouveau", ts: serverTimestamp() });
  it("dirigeant et parent envoient un avis pour leur club, jamais pour un autre", async () => {
    await assertSucceeds(addDoc(collection(await as("dirA"), "avis_plateforme"), avis("dirA", "A")));
    await assertSucceeds(addDoc(collection(await as("parentA"), "avis_plateforme"), avis("parentA", "A")));
    await assertFails(addDoc(collection(await as("parentA"), "avis_plateforme"), avis("dirA", "A")));
    await assertFails(addDoc(collection(await as("dirA"), "avis_plateforme"), avis("dirA", "B")));
  });
  it("seul le super admin lit les avis", async () => {
    await assertFails(getDocs(collection(await as("dirA"), "avis_plateforme")));
    await assertSucceeds(getDocs(collection(await as(SUPER_ADMIN), "avis_plateforme")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Fiches d'inscription publiques", () => {
  const PHOTO = "data:image/jpeg;base64," + "A".repeat(200);
  const mineur = { prenom: "Léa", nom: "Martin", naissance: "2015-03-08", genre: "F", photo: PHOTO, adresse: "1 rue du Parc, 42000 Saint-Étienne",
    respNom: "Nadia Martin", respLien: "Mère", respTel: "0612345678", respEmail: "nadia@exemple.fr", urgenceNom: "Karim Martin", urgenceTel: "0698765432" };
  const majeur = { prenom: "Yanis", nom: "Ben", naissance: "1995-06-01", genre: "M", photo: PHOTO, adresse: "2 rue Haute, 42000 Saint-Étienne",
    telephone: "0611223344", emailLic: "yanis@exemple.fr", urgenceNom: "Sara Ben", urgenceTel: "0655443322" };
  const fiche = (extra = {}) => ({ code: "INSA", typeLicence: "Jeune", fiche: mineur, status: "nouvelle", ...extra });
  it("lien du club (QR) : créé par le staff du club, fiche déposée sans compte, contrôlée comme les autres", async () => {
    const lien = { licenceId: null, typeLicence: null, club: true, nom: "Club A", clubId: "A", aides: null, dossier: null };
    await assertFails(setDoc(doc(await as(null), "inscription_codes/CLUB_A"), lien));
    await assertFails(setDoc(doc(await as("parentA"), "inscription_codes/CLUB_A"), lien));
    await assertSucceeds(setDoc(doc(await as("dirA"), "inscription_codes/CLUB_A"), lien));
    const db = await as(null);
    await assertSucceeds(getDoc(doc(db, "inscription_codes/CLUB_A")));
    await assertSucceeds(setDoc(doc(db, "clubs/A/inscription_submissions/q1"), fiche({ code: "CLUB_A", typeLicence: "loisir" })));
    await assertFails(setDoc(doc(db, "clubs/B/inscription_submissions/q2"), fiche({ code: "CLUB_A" })));
    await assertFails(setDoc(doc(db, "clubs/A/inscription_submissions/q3"), fiche({ code: "CLUB_A", fiche: { ...mineur, photo: "" } })));
    await assertFails(setDoc(doc(db, "clubs/A/licences/q4"), { code: "X", statut: "recue" }));
  });
  it("dépôt possible avec le code du club, lecture réservée au staff", async () => {
    await assertSucceeds(setDoc(doc(await as(null), "clubs/A/inscription_submissions/f1"), fiche()));
    await assertFails(setDoc(doc(await as(null), "clubs/B/inscription_submissions/f2"), fiche()));
    await assertFails(getDoc(doc(await as(null), "clubs/A/inscription_submissions/f1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/inscription_submissions/f1")));
    await assertSucceeds(getDoc(doc(await as("coachA"), "clubs/A/inscription_submissions/f1")));
  });
  it("dépôt borné : pas de champ en plus, statut fixe, fiche limitée", async () => {
    const db = await as(null);
    await assertFails(setDoc(doc(db, "clubs/A/inscription_submissions/g1"), fiche({ pirate: "x" })));
    await assertFails(setDoc(doc(db, "clubs/A/inscription_submissions/g2"), fiche({ status: "importee" })));
    await assertFails(setDoc(doc(db, "clubs/A/inscription_submissions/g3"), fiche({ fiche: "texte" })));
    await assertFails(setDoc(doc(db, "clubs/A/inscription_submissions/g4"), { code: "INSA", status: "nouvelle" }));
    const grosse = {}; for (let i = 0; i < 151; i++) grosse["k" + i] = "x";
    await assertFails(setDoc(doc(db, "clubs/A/inscription_submissions/g5"), fiche({ fiche: grosse })));
    await assertSucceeds(setDoc(doc(db, "clubs/A/inscription_submissions/g6"), fiche({ typeLicence: null })));
  });
  it("champs obligatoires contrôlés par le serveur (mineur, majeur, date, photo)", async () => {
    const db = await as(null);
    const sans = (base, k) => { const f = { ...base }; delete f[k]; return fiche({ fiche: f }); };
    await assertSucceeds(addDoc(collection(db, "clubs/A/inscription_submissions"), fiche({ fiche: majeur })));
    await assertSucceeds(addDoc(collection(db, "clubs/A/inscription_submissions"), fiche({ fiche: { ...majeur, naissance: "1962-03-09" } })));
    for (const k of ["prenom", "nom", "naissance", "genre", "photo", "adresse", "respNom", "respLien", "respTel", "respEmail", "urgenceNom", "urgenceTel"])
      await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), sans(mineur, k)));
    for (const k of ["telephone", "emailLic"]) await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), sans(majeur, k)));
    // Majeur : pas besoin de responsable légal ; mineur : pas besoin de son propre e-mail.
    await assertSucceeds(addDoc(collection(db, "clubs/A/inscription_submissions"), sans(mineur, "emailLic")));
    await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), fiche({ fiche: { ...mineur, adresse: "   " } })));
    await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), fiche({ fiche: { ...mineur, naissance: "2031-01-01" } })));
    await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), fiche({ fiche: { ...mineur, naissance: "2015-02-30" } })));
    await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), fiche({ fiche: { ...mineur, photo: "https://x.example/p.jpg" } })));
    await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), fiche({ fiche: { ...mineur, notes: "x".repeat(2100) } })));
    await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), fiche({ fiche: { ...mineur, surclassement: true } })));
    await assertSucceeds(addDoc(collection(db, "clubs/A/inscription_submissions"), fiche({ fiche: { ...mineur, surclassement: true, certificat: PHOTO, certDate: "2026-09-01" } })));
    // Le staff qui dépose pour quelqu'un reste libre.
    await assertSucceeds(addDoc(collection(await as("coachA"), "clubs/A/inscription_submissions"), fiche({ fiche: { nom: "Léa" } })));
  });
  it("dossier du club : charte, santé et autorisations exigées par le serveur", async () => {
    await setDoc(doc(await as("dirA"), "inscription_codes/INSD"), { clubId: "A",
      dossier: { v: 1, charte: { titre: "Charte", texte: "Respect" }, sante: { actif: true, questions: ["Q1"] }, autorisations: [{ titre: "Photos", texte: "", type: "choix" }] } });
    const db = await as(null);
    const ok = { ...mineur, charteLue: true, questionnaireSanteNon: true, attestationSante: true, autorisations: [{ t: "Photos", v: "oui" }] };
    const d = (f) => ({ code: "INSD", typeLicence: null, fiche: f, status: "nouvelle" });
    await assertSucceeds(addDoc(collection(db, "clubs/A/inscription_submissions"), d(ok)));
    await assertSucceeds(addDoc(collection(db, "clubs/A/inscription_submissions"), d({ ...ok, questionnaireSanteNon: false, attestationSante: false })));
    await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), d({ ...ok, charteLue: false })));
    await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), d({ ...ok, attestationSante: false })));
    await assertFails(addDoc(collection(db, "clubs/A/inscription_submissions"), d({ ...ok, autorisations: [] })));
  });
});

describe("Codes d'inscription (index public)", () => {
  it("un code se lit avec son lien, mais la liste complète est fermée", async () => {
    await assertSucceeds(getDoc(doc(await as(null), "inscription_codes/INSA")));
    await assertFails(getDocs(collection(await as(null), "inscription_codes")));
    await assertFails(getDocs(query(collection(await as("parentA"), "inscription_codes"), where("clubId", "==", "A"))));
  });
  it("le staff liste les codes de SON club seulement", async () => {
    await assertSucceeds(getDocs(query(collection(await as("coachA"), "inscription_codes"), where("clubId", "==", "A"))));
    await assertFails(getDocs(query(collection(await as("coachA"), "inscription_codes"), where("clubId", "==", "B"))));
    await assertFails(getDocs(collection(await as("coachA"), "inscription_codes")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Réinscriptions en ligne", () => {
  const demande = (uid, playerId, saison) => ({ auteurUid: uid, playerId, saison, statut: "nouvelle", typeLicence: "loisir", fiche: { prenom: "Lucas", nom: "Martin", naissance: "2015-03-08", reglementAccepte: true, photo: "data:image/jpeg;base64," + "A".repeat(200) }, ts: serverTimestamp() });
  const ouvrir = async (ouvert) => setDoc(doc(await as("dirA"), "clubs/A/app_data/reinscriptions"), { ouvert, saison: "2027-2028" });

  it("sans photo : refusée", async () => {
    await ouvrir(true);
    const d = demande("parentA", "p1", "2027-2028");
    delete d.fiche.photo;
    await assertFails(addDoc(collection(await as("parentA"), "clubs/A/reinscriptions"), d));
  });
  it("après la date de clôture du club : refusée", async () => {
    await ouvrir(true);
    await updateDoc(doc(await as("dirA"), "clubs/A"), { dossier: { dates: { auMs: 1000 } } });
    await assertFails(addDoc(collection(await as("parentA"), "clubs/A/reinscriptions"), demande("parentA", "p1", "2027-2028")));
  });
  it("fermées : aucun parent ne peut réinscrire", async () => {
    await ouvrir(false);
    await assertFails(addDoc(collection(await as("parentA"), "clubs/A/reinscriptions"), demande("parentA", "p1", "2027-2028")));
  });
  it("ouvertes : le parent réinscrit SON enfant, pour la saison annoncée seulement", async () => {
    await ouvrir(true);
    const db = await as("parentA");
    await assertSucceeds(addDoc(collection(db, "clubs/A/reinscriptions"), demande("parentA", "p1", "2027-2028")));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), demande("parentA", "p2", "2027-2028")));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), demande("parentA", "p1", "2030-2031")));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), demande("parent2A", "p1", "2027-2028")));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), { ...demande("parentA", "p1", "2027-2028"), statut: "importee" }));
    await assertFails(addDoc(collection(await as("dirB"), "clubs/A/reinscriptions"), demande("dirB", "p1", "2027-2028")));
  });
  it("fiche contrôlée par le serveur : date réelle, champs connus, tailles limitées", async () => {
    await ouvrir(true);
    const db = await as("parentA");
    const d = demande("parentA", "p1", "2027-2028");
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), { ...d, fiche: { ...d.fiche, naissance: "2030-01-01" } }));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), { ...d, fiche: { ...d.fiche, naissance: "2015-02-31" } }));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), { ...d, fiche: { ...d.fiche, nom: "" } }));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), { ...d, fiche: { ...d.fiche, pirate: "x" } }));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), { ...d, fiche: { ...d.fiche, adresse: "x".repeat(400) } }));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), { ...d, typeLicence: "pro" }));
    await assertFails(addDoc(collection(db, "clubs/A/reinscriptions"), { ...d, licenceId: "L1" }));
  });
  it("le parent relit ses demandes, pas celles des autres ; le staff les traite", async () => {
    await ouvrir(true);
    await assertSucceeds(setDoc(doc(await as("parentA"), "clubs/A/reinscriptions/r1"), demande("parentA", "p1", "2027-2028")));
    await assertSucceeds(setDoc(doc(await as("parent2A"), "clubs/A/reinscriptions/r2"), demande("parent2A", "p2", "2027-2028")));
    const db = await as("parentA");
    await assertSucceeds(getDocs(query(collection(db, "clubs/A/reinscriptions"), where("auteurUid", "==", "parentA"))));
    await assertFails(getDoc(doc(db, "clubs/A/reinscriptions/r2")));
    await assertFails(getDocs(collection(db, "clubs/A/reinscriptions")));
    await assertFails(updateDoc(doc(db, "clubs/A/reinscriptions/r1"), { statut: "importee" }));
    await assertSucceeds(getDocs(collection(await as("coachA"), "clubs/A/reinscriptions")));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A/reinscriptions/r1"), { statut: "importee" }));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Séances d'essai (page publique du club)", () => {
  const page = (actif) => ({ actif, nom: "Club A", equipes: [{ id: "t1", nom: "U11", creneaux: "Mercredi 14h" }] });
  const demande = () => ({ equipeId: "t1", equipeNom: "U11", prenom: "Léo", naissance: "2016-05-04", parentNom: "Nadia K.", tel: "0612345678", message: "", statut: "nouvelle", at: serverTimestamp() });

  it("seul le dirigeant publie la page ; tout le monde la lit par son lien, personne ne liste", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "essai_pages/A"), page(true)));
    await assertFails(setDoc(doc(await as("coachA"), "essai_pages/A"), page(false)));
    await assertSucceeds(setDoc(doc(await as("secretaireA"), "essai_pages/A"), page(true)));
    await assertSucceeds(setDoc(doc(await as("secretaireA"), "clubs/A/app_data/reinscriptions"), { ouvert: true, saison: "2027-2028", majLe: 1 }));
    await assertFails(setDoc(doc(await as("dirB"), "essai_pages/A"), page(false)));
    await assertSucceeds(getDoc(doc(await as(null), "essai_pages/A")));
    await assertFails(getDocs(collection(await as(null), "essai_pages")));
  });
  it("page ouverte : un visiteur dépose une demande valide, rien d'autre", async () => {
    await setDoc(doc(await as("dirA"), "essai_pages/A"), page(true));
    const db = await as(null);
    await assertSucceeds(addDoc(collection(db, "clubs/A/essais"), demande()));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), plan: "x" }));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), tel: "06" }));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), naissance: "04/05/2016" }));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), statut: "planifie" }));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), message: "x".repeat(400) }));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), naissance: "2035-05-04" }));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), naissance: "2016-02-31" }));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), naissance: "1900-01-01" }));
    // Jour choisi par la famille sur la page (facultatif), au format attendu.
    await assertSucceeds(addDoc(collection(db, "clubs/A/essais"), { ...demande(), seance: { date: "2027-01-06", heure: "18h00 - 19h30", lieu: "Gymnase" } }));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), seance: { date: "demain", heure: "", lieu: "" } }));
    await assertFails(addDoc(collection(db, "clubs/A/essais"), { ...demande(), seance: { date: "2027-01-06", heure: "", lieu: "", plan: "x" } }));
  });
  it("page fermée, absente ou club suspendu : refus", async () => {
    await setDoc(doc(await as("dirA"), "essai_pages/A"), page(false));
    await assertFails(addDoc(collection(await as(null), "clubs/A/essais"), demande()));
    await assertFails(addDoc(collection(await as(null), "clubs/B/essais"), demande()));
    await assertFails(addDoc(collection(await as(null), "clubs/S/essais"), demande()));
  });
  it("lecture et suivi réservés au staff du club", async () => {
    await setDoc(doc(await as("dirA"), "essai_pages/A"), page(true));
    await assertSucceeds(setDoc(doc(await as(null), "clubs/A/essais/e1"), demande()));
    await assertFails(getDoc(doc(await as(null), "clubs/A/essais/e1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/essais/e1")));
    await assertSucceeds(getDoc(doc(await as("coachA"), "clubs/A/essais/e1")));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A/essais/e1"), { statut: "planifie" }));
    await assertFails(updateDoc(doc(await as("parentA"), "clubs/A/essais/e1"), { statut: "planifie" }));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Événements à inscription (stage, tournoi, soirée)", () => {
  const page = (o = {}) => ({ clubId: "A", eventId: "e1", actif: true, titre: "Camp", places: 2, nb: 0,
    tarifs: [{ nom: "Licencié", prix: 40, pour: "lic" }, { nom: "Extérieur", prix: 55, pour: "ext" }], ...o });
  const insc = (o = {}) => ({ eventId: "e1", prenom: "Léo", nom: "Kaci", naissance: "2016-05-04", tel: "0612345678",
    clubOrigine: "", tarifIdx: 1, tarifNom: "Extérieur", montant: 55, mode: "helloasso",
    statut: "inscrit", paye: false, present: false, source: "public", at: serverTimestamp(), ...o });
  async function inscrire(db, code, data, nb) {
    const b = writeBatch(db);
    b.set(doc(db, "clubs/A/evt_inscrits/" + code), data);
    b.set(doc(db, "clubs/A/evt_compteurs/e1"), { dernier: code }); b.update(doc(db, "evt_pages/A__e1"), { nb });
    return b.commit();
  }
  beforeEach(async () => { await setDoc(doc(await as("dirA"), "evt_pages/A__e1"), page()); });

  it("le staff publie la page de son club, pas d'un autre ; tout le monde la lit", async () => {
    await assertFails(setDoc(doc(await as("dirB"), "evt_pages/A__e2"), page({ eventId: "e2" })));
    await assertFails(setDoc(doc(await as("parentA"), "evt_pages/A__e2"), page({ eventId: "e2" })));
    await assertSucceeds(getDoc(doc(await as(null), "evt_pages/A__e1")));
    await assertFails(getDocs(collection(await as(null), "evt_pages")));
  });
  it("un visiteur s'inscrit avec le bon prix et le compteur monte de 1", async () => {
    await assertSucceeds(inscrire(await as(null), "STG-12345-AB7K", insc(), 1));
  });
  it("code long (non devinable) accepté, suffixe mal formé refusé", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "STG-12346-AB7K", insc(), 1));
    await assertFails(inscrire(db, "STG-12340", insc(), 2)); // ancien code court (vieille version de l'appli) : refusé
    await assertFails(inscrire(db, "STG-12347-AB0K", insc(), 2));
    await assertFails(inscrire(db, "STG-12348-ABCDE", insc(), 2));
  });
  it("refusé : mauvais prix, code mal formé, compteur faux, champ en trop, déjà payé", async () => {
    const db = await as(null);
    await assertFails(inscrire(db, "STG-11111-AB7K", insc({ montant: 40 }), 1));
    await assertFails(inscrire(db, "XYZ-11111", insc(), 1));
    await assertFails(inscrire(db, "STG-11112-AB7K", insc(), 2));
    await assertFails(inscrire(db, "STG-11113-AB7K", insc({ plan: "x" }), 1));
    await assertFails(inscrire(db, "STG-11114-AB7K", insc({ paye: true }), 1));
    await assertFails(setDoc(doc(db, "clubs/A/evt_inscrits/STG-11115-AB7K"), insc()));
    await assertFails(updateDoc(doc(db, "evt_pages/A__e1"), { nb: 1 }));
    await assertFails(updateDoc(doc(db, "evt_pages/A__e1"), { nb: 1, dernier: "STG-99999-AB7K" }));
    await assertFails(setDoc(doc(db, "clubs/A/evt_compteurs/e1"), { dernier: "STG-99999-AB7K" }));
  });
  it("le code du billet n'est jamais lisible du public", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "STG-12349-AB7K", insc(), 1));
    const p = (await getDoc(doc(db, "evt_pages/A__e1"))).data();
    if (JSON.stringify(p).includes("STG-12349")) throw new Error("code du billet sur la page publique");
    for (const u of [null, "parentA", "dirB"]) await assertFails(getDoc(doc(await as(u), "clubs/A/evt_compteurs/e1")));
    // Rejouer le compteur avec le même billet : refusé.
    const b = writeBatch(db); b.set(doc(db, "clubs/A/evt_compteurs/e1"), { dernier: "STG-12349-AB7K" }); b.update(doc(db, "evt_pages/A__e1"), { nb: 2 });
    await assertFails(b.commit());
  });
  it("date de naissance : future, inexistante, moins de 2 ans ou 111 ans et plus refusée ; 103 ans et 110 ans acceptés", async () => {
    await setDoc(doc(await as("dirA"), "evt_pages/A__e1"), page({ places: 10 }));
    const db = await as(null);
    const iso = (j) => new Date(Date.now() + j * 86400000).toISOString().slice(0, 10);
    await assertFails(inscrire(db, "STG-31111-AB7K", insc({ naissance: iso(30) }), 1));
    await assertFails(inscrire(db, "STG-31112-AB7K", insc({ naissance: iso(0) }), 1));
    await assertSucceeds(inscrire(db, "STG-31114-AB7K", insc({ naissance: iso(-4000) }), 1));
    await assertFails(inscrire(db, "STG-31113-AB7K", insc({ naissance: "2016-02-31" }), 2));
    await assertFails(inscrire(db, "STG-31115-AB7K", insc({ naissance: iso(-300) }), 2));
    await assertFails(inscrire(db, "STG-31116-AB7K", insc({ naissance: "1900-01-01" }), 2));
    await assertFails(inscrire(db, "STG-31120-AB7K", insc({ naissance: iso(-41000) }), 2)); // ~112 ans
    await assertSucceeds(inscrire(db, "STG-31121-AB7K", insc({ naissance: iso(-37800) }), 2)); // ~103 ans
    await assertSucceeds(inscrire(db, "STG-31122-AB7K", insc({ naissance: iso(-40000) }), 3)); // ~109,5 ans
    // Nés avant 1970 : acceptés (un timestamp d'avant 1970 faisait échouer l'évaluation).
    await assertSucceeds(inscrire(db, "STG-31123-AB7K", insc({ naissance: "1965-06-15" }), 4));
    await assertSucceeds(inscrire(db, "STG-31124-AB7K", insc({ naissance: "1969-12-31" }), 5));
    await assertFails(inscrire(db, "STG-31125-AB7K", insc({ naissance: "1965-02-29" }), 6));
    await assertFails(inscrire(db, "STG-31126-AB7K", insc({ naissance: "1965-13-01" }), 6));
    // Catégorie incohérente avec la date (plus d'une catégorie d'écart) : refusée sans compte.
    const n = new Date(), saison = n.getMonth() >= 8 ? n.getFullYear() : n.getFullYear() - 1;
    const ne10 = (saison - 10) + "-05-04"; // U11 cette saison
    await assertFails(inscrire(db, "STG-31117-AB7K", insc({ naissance: ne10, cat: "U18" }), 2));
    await assertFails(inscrire(db, "STG-31118-AB7K", insc({ naissance: ne10, cat: "Baby basket" }), 2));
    await assertSucceeds(inscrire(db, "STG-31119-AB7K", insc({ naissance: ne10, cat: "U13" }), 6));
  });
  it("règlement : sans compte, l'inscription doit l'accepter quand l'événement en a un", async () => {
    await setDoc(doc(await as("dirA"), "evt_pages/A__e1"), page({ reglement: "Règlement du camp" }));
    const db = await as(null);
    await assertFails(inscrire(db, "STG-21111-AB7K", insc(), 1));
    await assertFails(inscrire(db, "STG-21112-AB7K", insc({ reglementOk: false }), 1));
    await assertSucceeds(inscrire(db, "STG-21113-AB7K", insc({ reglementOk: true }), 1));
  });
  it("fille ou garçon (tournoi) : F ou M seulement", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "TRN-12390-AB7K", insc({ genre: "F" }), 1));
    await assertSucceeds(inscrire(db, "TRN-12391-AB7K", insc({ genre: "M" }), 2));
    await setDoc(doc(await as("dirA"), "evt_pages/A__e1"), page({ places: 0, nb: 2 }));
    await assertFails(inscrire(db, "TRN-12392-AB7K", insc({ genre: "X" }), 3));
    await assertFails(inscrire(db, "TRN-12393-AB7K", insc({ genre: 1 }), 3));
  });
  it("e-mail facultatif : accepté s'il est court", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "STG-12397-AB7K", insc({ email: "parent@test.fr" }), 1));
    await assertFails(inscrire(db, "STG-12396-AB7K", insc({ email: "x".repeat(120) + "@test.fr" }), 2));
  });
  it("catégorie de l'enfant : texte court accepté, trop long refusé", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "STG-12399-AB7K", insc({ cat: "U13" }), 1));
    await assertFails(inscrire(db, "STG-12398-AB7K", insc({ cat: "U13-un-texte-beaucoup-trop-long" }), 2));
  });
  it("tarif gratuit : mode « gratuit » seulement si le prix est 0", async () => {
    await updateDoc(doc(await as("dirA"), "evt_pages/A__e1"), { tarifs: [{ nom: "Gratuit", prix: 0, pour: "tous" }, { nom: "Extérieur", prix: 55, pour: "ext" }] });
    const db = await as(null);
    await assertFails(inscrire(db, "SOI-60001-AB7K", insc({ tarifIdx: 1, mode: "gratuit" }), 1));
    await assertSucceeds(inscrire(db, "SOI-60002-AB7K", insc({ tarifIdx: 0, tarifNom: "Gratuit", montant: 0, mode: "gratuit" }), 1));
  });
  it("complet : plus d'inscription au-delà des places", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "STG-20001-AB7K", insc(), 1));
    await assertSucceeds(inscrire(db, "STG-20002-AB7K", insc(), 2));
    await assertFails(inscrire(db, "STG-20003-AB7K", insc(), 3));
  });
  it("stage : prénom et nom du responsable obligatoires pour une inscription publique", async () => {
    await updateDoc(doc(await as("dirA"), "evt_pages/A__e1"), { type: "stage" });
    const db = await as(null);
    await assertFails(inscrire(db, "STG-25001-AB7K", insc(), 1));
    await assertFails(inscrire(db, "STG-25002-AB7K", insc({ respPrenom: "Sara", respNom: "" }), 1));
    await assertSucceeds(inscrire(db, "STG-25003-AB7K", insc({ respPrenom: "Sara", respNom: "Kaci" }), 1));
    // Le staff n'est pas concerné.
    await assertSucceeds(inscrire(await as("dirA"), "STG-25004-AB7K", insc(), 2));
  });
  it("page fermée : refus", async () => {
    await updateDoc(doc(await as("dirA"), "evt_pages/A__e1"), { actif: false });
    await assertFails(inscrire(await as(null), "STG-30001-AB7K", insc(), 1));
  });
  it("un parent inscrit SON enfant (relié à sa fiche), pas celui d'un autre", async () => {
    const db = await as("parentA");
    await assertSucceeds(inscrire(db, "STG-40001-AB7K", insc({ tarifIdx: 0, tarifNom: "Licencié", montant: 40, playerId: "p1", auteurUid: "parentA", source: "app" }), 1));
    await assertFails(inscrire(db, "STG-40002-AB7K", insc({ tarifIdx: 0, tarifNom: "Licencié", montant: 40, playerId: "p2", auteurUid: "parentA", source: "app" }), 2));
    await assertSucceeds(getDoc(doc(db, "clubs/A/evt_inscrits/STG-40001-AB7K")));
  });
  it("coach : noms et présences seulement ; le responsable pointe l'entrée, sans lire la fiche", async () => {
    await assertSucceeds(inscrire(await as(null), "STG-80001-AB7K", insc(), 1));
    const dir = await as("dirA"), coach = await as("coachA"), ref = "clubs/A/evt_inscrits/STG-80001-AB7K";
    await setDoc(doc(dir, "clubs/A/events/e1"), { id: "e1", type: "stage" });
    await setDoc(doc(dir, "clubs/A/evt_presences/STG-80001-AB7K"), { eventId: "e1", prenom: "Léo", nom: "Kaci", statut: "inscrit", present: false });
    await assertSucceeds(getDoc(doc(coach, "clubs/A/evt_presences/STG-80001-AB7K")));
    await assertFails(getDoc(doc(coach, ref)));
    await assertFails(updateDoc(doc(coach, ref), { present: 1 }));
    // Un coach ne se désigne pas lui-même.
    await assertFails(updateDoc(doc(coach, "clubs/A/events/e1"), { responsableUid: "coachA" }));
    await assertFails(setDoc(doc(coach, "clubs/A/events/e9"), { id: "e9", responsableUid: "coachA" }));
    await setDoc(doc(dir, "clubs/A/evt_sante/STG-80001-AB7K"), { eventId: "e1", allergies: "arachide", urgenceNom: "Sara", urgenceTel: "0611111111" });
    const sante = () => getDocs(query(collection(coach, "clubs/A/evt_sante"), where("eventId", "==", "e1")));
    await assertFails(sante());
    await updateDoc(doc(dir, "clubs/A/events/e1"), { responsableUid: "coachA", responsables: ["coachA"] });
    await assertSucceeds(sante());
    // Départ de l'enfant : écrit avec le code du billet, une fois ; lu par le dirigeant et le responsable.
    const dep = (o = {}) => ({ eventId: "e1", seul: false, par: "Mère", at: serverTimestamp(), ...o });
    const visiteur = await as(null), depRef = "clubs/A/evt_depart/STG-80001-AB7K";
    await assertFails(setDoc(doc(visiteur, "clubs/A/evt_depart/STG-00000-XXXX"), dep()));
    await assertFails(setDoc(doc(visiteur, depRef), dep({ eventId: "e2" })));
    await assertFails(setDoc(doc(visiteur, depRef), dep({ paye: true })));
    await assertSucceeds(setDoc(doc(visiteur, depRef), dep()));
    await assertFails(setDoc(doc(visiteur, depRef), dep({ par: "Autre" })));
    await assertFails(getDoc(doc(visiteur, depRef)));
    await assertSucceeds(getDocs(query(collection(coach, "clubs/A/evt_depart"), where("eventId", "==", "e1"))));
    // Fiches envoyées / ouvertes : écrites par les fonctions seules, lues par le dirigeant et le responsable.
    await assertFails(setDoc(doc(dir, "clubs/A/evt_fiches/e1__i_1"), { eventId: "e1", cle: "i_1", ouvertLe: 1 }));
    await assertSucceeds(getDocs(query(collection(coach, "clubs/A/evt_fiches"), where("eventId", "==", "e1"))));
    await assertFails(setDoc(doc(dir, "mes_fiches/coachA"), { items: {} }));
    await assertFails(getDoc(doc(dir, "mes_fiches/coachA")));
    await assertFails(getDoc(doc(coach, "fiches_jetons/abc")));
    // Liste d'attente : seulement quand la page l'a ouverte ; le dirigeant la lit, pas le coach.
    const att = { eventId: "e1", prenom: "Lina", nom: "B", tel: "0611111111", at: serverTimestamp() };
    await assertFails(setDoc(doc(visiteur, "clubs/A/evt_attente/a1"), att));
    await setDoc(doc(dir, "evt_pages/A__e1"), { clubId: "A", eventId: "e1", attente: true }, { merge: true });
    await assertSucceeds(setDoc(doc(visiteur, "clubs/A/evt_attente/a2"), { ...att, at: serverTimestamp() }));
    await assertFails(getDoc(doc(coach, "clubs/A/evt_attente/a2")));
    await assertSucceeds(getDoc(doc(dir, "clubs/A/evt_attente/a2")));
    await assertSucceeds(updateDoc(doc(coach, ref), { present: 1 }));
    await assertFails(getDoc(doc(coach, ref)));
    await assertFails(updateDoc(doc(coach, ref), { paye: true }));
    await assertFails(updateDoc(doc(coach, ref), { present: 1, montant: 0 }));
  });
  it("dossier du participant : créé avec l'inscription, lu par le dirigeant seul", async () => {
    await updateDoc(doc(await as("dirA"), "evt_pages/A__e1"), { dossier: { sante: true, signature: true, photo: false, docs: [], purgeLe: "2026-11-05" } });
    const dos = (o = {}) => ({ eventId: "e1", sante: { allergies: "", infos: "", urgenceNom: "Mère", urgenceTel: "0611111111" },
      signature: "data:image/png;base64," + "A".repeat(120), signataire: "Mère", mineur: true, purgeLe: "2026-11-05", at: serverTimestamp(), ...o });
    async function avecDossier(db, code, d, nb) {
      const b = writeBatch(db);
      b.set(doc(db, "clubs/A/evt_inscrits/" + code), insc());
      b.set(doc(db, "clubs/A/evt_compteurs/e1"), { dernier: code }); b.update(doc(db, "evt_pages/A__e1"), { nb });
      b.set(doc(db, "clubs/A/evt_dossiers/" + code), d);
      return b.commit();
    }
    const db = await as(null);
    await assertSucceeds(avecDossier(db, "STG-70001-AB7K", dos(), 1));
    await assertFails(avecDossier(db, "STG-70002-AB7K", dos({ purgeLe: "2099-01-01" }), 2));
    await assertFails(avecDossier(db, "STG-70003-AB7K", dos({ extra: 1 }), 2));
    // Signature demandée : obligatoire, avec le nom de la personne qui signe.
    await assertFails(avecDossier(db, "STG-70006-AB7K", dos({ signature: "" }), 2));
    await assertFails(avecDossier(db, "STG-70007-AB7K", dos({ signataire: "" }), 2));
    const sansSig = dos(); delete sansSig.signature;
    await assertFails(avecDossier(db, "STG-70008-AB7K", sansSig, 2));
    await assertFails(setDoc(doc(db, "clubs/A/evt_dossiers/STG-70001-AB7K"), dos())); // déjà rempli : pas de remplacement
    // Dossier demandé : une inscription sans dossier est refusée…
    await assertFails(inscrire(db, "STG-70004-AB7K", insc(), 2));
    // …sauf saisie par le staff, qui peut ensuite le faire compléter par la famille (lien « compléter le dossier »).
    await assertSucceeds(inscrire(await as("dirA"), "STG-70005-AB7K", insc(), 2));
    await assertSucceeds(setDoc(doc(db, "clubs/A/evt_dossiers/STG-70005-AB7K"), dos()));
    await assertFails(setDoc(doc(db, "clubs/A/evt_dossiers/STG-79999-AB7K"), dos())); // pas d'inscription : refusé
    await assertFails(getDoc(doc(db, "clubs/A/evt_dossiers/STG-70001-AB7K")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/evt_dossiers/STG-70001-AB7K")));
    await assertFails(getDoc(doc(await as("coachA"), "clubs/A/evt_dossiers/STG-70001-AB7K")));
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/evt_dossiers/STG-70001-AB7K")));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A/evt_dossiers/STG-70001-AB7K"), { sante: deleteField() }));
  });
  it("documents du club : le dirigeant les écrit, le coach les lit, le parent non", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/docs_club/d1"), { titre: "Règlement", texte: "…", ordre: 0 }));
    await assertSucceeds(getDoc(doc(await as("coachA"), "clubs/A/docs_club/d1")));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/docs_club/d2"), { titre: "x", texte: "y" }));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/docs_club/d1")));
  });
  it("seul le staff lit la liste et marque le paiement", async () => {
    await assertSucceeds(inscrire(await as(null), "STG-50001-AB7K", insc(), 1));
    await assertFails(getDoc(doc(await as(null), "clubs/A/evt_inscrits/STG-50001-AB7K")));
    await assertFails(getDoc(doc(await as("parent2A"), "clubs/A/evt_inscrits/STG-50001-AB7K")));
    await assertFails(getDocs(collection(await as("coachA"), "clubs/A/evt_inscrits")));
    await assertSucceeds(getDocs(collection(await as("dirA"), "clubs/A/evt_inscrits")));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A/evt_inscrits/STG-50001-AB7K"), { paye: true }));
    await assertFails(updateDoc(doc(await as("parentA"), "clubs/A/evt_inscrits/STG-50001-AB7K"), { paye: true }));
    // La famille ne change jamais ses jours en direct (fonction evtJours) ; le club ajoute un enfant, inscriptions fermées ou non.
    await assertFails(updateDoc(doc(await as("parentA"), "clubs/A/evt_inscrits/STG-50001-AB7K"), { jours: ["2027-02-22"] }));
    const ajout = (uid, o = {}) => ({ eventId: "ferme1", prenom: "Léo", nom: "Test", naissance: "2015-03-02", tel: "0612345678", tarifIdx: 0, tarifNom: "Ext", montant: 10, mode: "especes",
      statut: "inscrit", paye: false, present: false, source: "club", auteurUid: uid, at: serverTimestamp(), ...o });
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/evt_inscrits/STG-50010-AB7K"), ajout("coachA")));
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/evt_inscrits/STG-50010-AB7K"), ajout("dirA")));
    // Ajout par catégorie : la fiche du joueur est rattachée juste après la création.
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/evt_inscrits/STG-50010-AB7K"), { playerId: "12" }, { merge: true }));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/evt_inscrits/STG-50011-AB7K"), ajout("parentA")));
    await assertFails(setDoc(doc(await as(null), "clubs/A/evt_inscrits/STG-50012-AB7K"), ajout("x")));
    await assertFails(setDoc(doc(await as("dirB"), "clubs/A/evt_inscrits/STG-50013-AB7K"), ajout("dirB")));
    await assertFails(setDoc(doc(await as("dirA"), "clubs/A/evt_inscrits/STG-50014-AB7K"), ajout("dirA", { joursModifLe: 1 })));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Soirée : réservation par famille", () => {
  const page = (o = {}) => ({ clubId: "A", eventId: "s1", actif: true, titre: "Soirée du club", type: "soiree", resa: true, places: 10, nb: 0,
    tarifs: [{ nom: "Adulte", prix: 15, pour: "tous" }, { nom: "Enfant", prix: 8, pour: "tous" }], ...o });
  const resa = (o = {}) => ({ eventId: "s1", prenom: "Nadia", nom: "Kaci", tel: "0612345678", tarifIdx: 0, tarifNom: "2 Adulte, 1 Enfant",
    qte: { 0: 2, 1: 1 }, personnes: 3, montant: 38, mode: "especes", statut: "inscrit", paye: false, present: false, source: "public", at: serverTimestamp(), ...o });
  async function reserver(db, code, data, nb) {
    const b = writeBatch(db);
    b.set(doc(db, "clubs/A/evt_inscrits/" + code), data);
    b.set(doc(db, "clubs/A/evt_compteurs/s1"), { dernier: code }); b.update(doc(db, "evt_pages/A__s1"), { nb });
    return b.commit();
  }
  beforeEach(async () => { await setDoc(doc(await as("dirA"), "evt_pages/A__s1"), page()); });
  it("une famille réserve pour 3 personnes : bon prix, compteur +3, sans date de naissance", async () => {
    await assertSucceeds(reserver(await as(null), "SOI-12345-AB7K", resa(), 3));
  });
  it("refusé : prix faux, total de personnes faux, compteur +1, places dépassées, tarif inexistant, naissance", async () => {
    const db = await as(null);
    await assertFails(reserver(db, "SOI-11111-AB7K", resa({ montant: 30 }), 3));
    await assertFails(reserver(db, "SOI-11112-AB7K", resa({ personnes: 2 }), 2));
    await assertFails(reserver(db, "SOI-11113-AB7K", resa(), 1));
    await assertFails(reserver(db, "SOI-11114-AB7K", resa({ qte: { 0: 10, 1: 1 }, personnes: 11, montant: 158 }), 11));
    await assertFails(reserver(db, "SOI-11115-AB7K", resa({ qte: { 0: 2, 2: 1 }, personnes: 3, montant: 30 }), 3));
    await assertFails(reserver(db, "SOI-11116-AB7K", resa({ naissance: "2016-05-04" }), 3));
  });
  it("hors soirée, les quantités sont refusées", async () => {
    await setDoc(doc(await as("dirA"), "evt_pages/A__s1"), page({ resa: false, type: "stage" }));
    await assertFails(reserver(await as(null), "STG-22222-AB7K", resa({ naissance: "2016-05-04" }), 3));
  });
});

describe("Événements : jours au choix (prix par jour, forfait)", () => {
  const J = ["2026-10-19", "2026-10-20", "2026-10-21"];
  const page = (o = {}) => ({ clubId: "A", eventId: "e1", actif: true, titre: "Stage", places: 2, nb: 0, nbJ: {},
    parJour: true, jours: J, tarifs: [{ nom: "Extérieur", prix: 20, forfait: 50, pour: "ext" }], ...o });
  const insc = (jours, montant, o = {}) => ({ eventId: "e1", prenom: "Léo", nom: "Kaci", naissance: "2016-05-04", tel: "0612345678",
    clubOrigine: "", tarifIdx: 0, tarifNom: "Extérieur", montant, jours, mode: "cb",
    statut: "inscrit", paye: false, present: false, source: "public", at: serverTimestamp(), ...o });
  async function inscrire(db, code, data, nb, nbJ) {
    const b = writeBatch(db);
    b.set(doc(db, "clubs/A/evt_inscrits/" + code), data);
    b.set(doc(db, "clubs/A/evt_compteurs/e1"), { dernier: code }); b.update(doc(db, "evt_pages/A__e1"), nbJ ? { nb, nbJ } : { nb });
    return b.commit();
  }
  beforeEach(async () => { await setDoc(doc(await as("dirA"), "evt_pages/A__e1"), page()); });

  it("prix = jours × tarif, forfait quand tous les jours sont pris", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "STG-70001-AB7K", insc([J[0], J[2]], 40), 1, { [J[0]]: 1, [J[2]]: 1 }));
    await assertSucceeds(inscrire(db, "STG-70002-AB7K", insc(J, 50), 2, { [J[0]]: 2, [J[1]]: 1, [J[2]]: 2 }));
  });
  it("refusé : mauvais total, jour inconnu, doublon, aucun jour, forfait avec moins de jours", async () => {
    const db = await as(null);
    await assertFails(inscrire(db, "STG-71001-AB7K", insc([J[0], J[1]], 20), 1, { [J[0]]: 1, [J[1]]: 1 }));
    await assertFails(inscrire(db, "STG-71002-AB7K", insc(["2026-10-30"], 20), 1, { "2026-10-30": 1 }));
    await assertFails(inscrire(db, "STG-71003-AB7K", insc([J[0], J[0]], 40), 1, { [J[0]]: 1 }));
    await assertFails(inscrire(db, "STG-71004-AB7K", insc([], 0), 1));
    await assertFails(inscrire(db, "STG-71005-AB7K", insc([J[0], J[1]], 50), 1, { [J[0]]: 1, [J[1]]: 1 }));
  });
  it("un billet sans jours est refusé quand le choix des jours est actif", async () => {
    const sansJours = insc([J[0]], 20); delete sansJours.jours;
    await assertFails(inscrire(await as(null), "STG-72001-AB7K", sansJours, 1));
  });
  it("les compteurs par jour ne bougent que pour les jours du billet", async () => {
    const db = await as(null);
    await assertFails(inscrire(db, "STG-73001-AB7K", insc([J[0]], 20), 1, { [J[1]]: 1 }));
  });
  it("les places ne bloquent pas le total quand on compte par jour", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "STG-74001-AB7K", insc([J[0]], 20), 1, { [J[0]]: 1 }));
    await assertSucceeds(inscrire(db, "STG-74002-AB7K", insc([J[1]], 20), 2, { [J[0]]: 1, [J[1]]: 1 }));
    await assertSucceeds(inscrire(db, "STG-74003-AB7K", insc([J[2]], 20), 3, { [J[0]]: 1, [J[1]]: 1, [J[2]]: 1 }));
  });
  it("sans choix des jours, un billet avec des jours est refusé", async () => {
    await updateDoc(doc(await as("dirA"), "evt_pages/A__e1"), { parJour: false, jours: [] });
    await assertFails(inscrire(await as(null), "STG-75001-AB7K", insc([J[0]], 20), 1));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Planning public d'un tournoi", () => {
  const page = (o = {}) => Object.assign({ clubId: "A", eventId: "t1", titre: "Tournoi de Noël", equipes: [{ id: "q1", nom: "ASMB 1", cat: "U13 M" }], matchs: [] }, o);
  it("le staff du club publie et met à jour, tout le monde lit", async () => {
    await assertSucceeds(setDoc(doc(await as("coachA"), "trn_pages/A__t1"), page()));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "trn_pages/A__t1"), { titre: "Tournoi de Noël U13" }));
    await assertSucceeds(getDoc(doc(await as(null), "trn_pages/A__t1")));
  });
  it("ni un autre club, ni un parent, ni un visiteur n'écrivent ; l'id suit le club", async () => {
    await setDoc(doc(await as("dirA"), "trn_pages/A__t1"), page());
    await assertFails(setDoc(doc(await as("dirB"), "trn_pages/A__t2"), page({ eventId: "t2" })));
    await assertFails(setDoc(doc(await as("parentA"), "trn_pages/A__t2"), page({ eventId: "t2" })));
    await assertFails(updateDoc(doc(await as(null), "trn_pages/A__t1"), { titre: "X" }));
    // Annonce du speaker sur le grand écran : le staff seul peut la poser, jamais le public ni un autre club.
    await assertSucceeds(setDoc(doc(await as("dirA"), "trn_pages/A__t1"), { clubId: "A", eventId: "t1", annonce: { texte: "Pause", jusqua: Date.now() + 30000 } }, { merge: true }));
    await assertFails(setDoc(doc(await as(null), "trn_pages/A__t1"), { clubId: "A", eventId: "t1", annonce: { texte: "Faux", jusqua: Date.now() + 30000 } }, { merge: true }));
    await assertFails(setDoc(doc(await as("dirB"), "trn_pages/A__t1"), { clubId: "A", eventId: "t1", annonce: { texte: "Faux", jusqua: Date.now() + 30000 } }, { merge: true }));
    await assertFails(setDoc(doc(await as("parentA"), "trn_pages/A__t1"), { clubId: "A", eventId: "t1", annonce: { texte: "Faux", jusqua: Date.now() + 30000 } }, { merge: true }));
    await assertFails(setDoc(doc(await as("dirA"), "trn_pages/B__t3"), page({ eventId: "t3" })));
    await assertFails(updateDoc(doc(await as("dirA"), "trn_pages/A__t1"), { clubId: "B" }));
  });
});

describe("Plateau baby : inscription des clubs par le lien", () => {
  const page = (o = {}) => Object.assign({ clubId: "A", eventId: "p1", type: "plateau", titre: "Plateau baby", max: 6, ouvert: true, nb: 0 }, o);
  const insc = (o = {}) => Object.assign({ clubId: "A", eventId: "p1", club: "BC Voisin", contact: "Coach Sam", tel: "06 12 34 56 78", email: "sam@club.fr",
    equipes: 2, enfants: [{ p: "Léo", a: 2018 }, { p: "Inès", a: 2019 }], at: serverTimestamp() }, o);
  async function inscrire(db, code, data, nb) {
    const b = writeBatch(db);
    b.set(doc(db, "plateau_inscriptions/" + code), data);
    b.update(doc(db, "plateau_pages/A__p1"), { nb, dernier: code });
    return b.commit();
  }
  beforeEach(async () => { await setDoc(doc(await as("dirA"), "plateau_pages/A__p1"), page()); });

  it("le staff publie la page de son club, pas d'un autre ; tout le monde la lit sans la lister", async () => {
    await assertFails(setDoc(doc(await as("dirB"), "plateau_pages/A__p2"), page({ eventId: "p2" })));
    await assertFails(setDoc(doc(await as("parentA"), "plateau_pages/A__p2"), page({ eventId: "p2" })));
    await assertSucceeds(getDoc(doc(await as(null), "plateau_pages/A__p1")));
    await assertFails(getDocs(collection(await as(null), "plateau_pages")));
  });
  it("un club s'inscrit sans compte et le compteur monte du nombre d'équipes", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "PLT-10001-ABCD", insc(), 2));
    await assertSucceeds(inscrire(db, "PLT-10002-ABCD", insc({ club: "AS Nord", equipes: 3 }), 5));
  });
  it("e-mail du responsable obligatoire par le lien public", async () => {
    const db = await as(null);
    await assertFails(inscrire(db, "PLT-15001-ABCD", insc({ email: "" }), 2));
    await assertFails(inscrire(db, "PLT-15002-ABCD", insc({ email: "pas-un-mail" }), 2));
    const sans = insc(); delete sans.email;
    await assertFails(inscrire(db, "PLT-15003-ABCD", sans, 2));
  });
  it("jamais au-delà du maximum d'équipes", async () => {
    const db = await as(null);
    await assertSucceeds(inscrire(db, "PLT-20001-ABCD", insc({ equipes: 5 }), 5));
    await assertFails(inscrire(db, "PLT-20002-ABCD", insc({ equipes: 2 }), 7));
    await assertSucceeds(inscrire(db, "PLT-20003-ABCD", insc({ equipes: 1 }), 6));
  });
  it("refusé : compteur faux, inscription sans compteur, plateau fermé", async () => {
    const db = await as(null);
    await assertFails(inscrire(db, "PLT-30001-ABCD", insc({ equipes: 2 }), 1));
    await assertFails(setDoc(doc(db, "plateau_inscriptions/PLT-30002-ABCD"), insc()));
    await updateDoc(doc(await as("dirA"), "plateau_pages/A__p1"), { ouvert: false });
    await assertFails(inscrire(db, "PLT-30003-ABCD", insc(), 2));
  });
  it("le staff du club organisateur ajoute un club à la main, même fermé ou complet ; pas un autre club", async () => {
    await updateDoc(doc(await as("dirA"), "plateau_pages/A__p1"), { ouvert: false });
    const dirA = await as("dirA");
    await assertSucceeds(inscrire(dirA, "PLT-45001-ABCD", insc({ club: "Mon club", equipes: 5 }), 5));
    await assertSucceeds(inscrire(dirA, "PLT-45002-ABCD", insc({ club: "Mon club 2", equipes: 3 }), 8));
    await assertFails(inscrire(await as("dirB"), "PLT-45003-ABCD", insc({ club: "Intrus" }), 10));
    await assertFails(inscrire(await as(null), "PLT-45004-ABCD", insc({ club: "Public" }), 10));
  });
  it("refusé : équipes hors 1 à 10, téléphone invalide, code de billet invalide, champ inconnu", async () => {
    const db = await as(null);
    await assertFails(inscrire(db, "PLT-40001-ABCD", insc({ equipes: 0 }), 0));
    await assertFails(inscrire(db, "PLT-40002-ABCD", insc({ tel: "abc" }), 2));
    await assertFails(inscrire(db, "XXX-40003", insc(), 2));
    await assertFails(inscrire(db, "PLT-40004-ABCD", insc({ extra: 1 }), 2));
  });
  it("le public ne change que le compteur : ni le maximum, ni l'ouverture", async () => {
    const db = await as(null);
    await assertFails(updateDoc(doc(db, "plateau_pages/A__p1"), { max: 99 }));
    await assertFails(updateDoc(doc(db, "plateau_pages/A__p1"), { ouvert: false }));
    await assertFails(updateDoc(doc(db, "plateau_pages/A__p1"), { nb: 1 }));
  });
  it("les inscriptions (contact des coachs) ne sont lisibles que par le staff du club", async () => {
    await inscrire(await as(null), "PLT-50001-ABCD", insc(), 2);
    await assertSucceeds(getDoc(doc(await as("dirA"), "plateau_inscriptions/PLT-50001-ABCD")));
    await assertSucceeds(getDocs(query(collection(await as("dirA"), "plateau_inscriptions"), where("clubId", "==", "A"))));
    await assertFails(getDoc(doc(await as(null), "plateau_inscriptions/PLT-50001-ABCD")));
    await assertFails(getDoc(doc(await as("dirB"), "plateau_inscriptions/PLT-50001-ABCD")));
    await assertFails(getDoc(doc(await as("parentA"), "plateau_inscriptions/PLT-50001-ABCD")));
  });
  it("seul le staff retire une inscription et rend les places", async () => {
    await inscrire(await as(null), "PLT-60001-ABCD", insc(), 2);
    await assertFails(deleteDoc(doc(await as(null), "plateau_inscriptions/PLT-60001-ABCD")));
    const dirA = await as("dirA");   // une seule connexion : un lot ne mélange pas deux instances Firestore
    const b = writeBatch(dirA);
    b.delete(doc(dirA, "plateau_inscriptions/PLT-60001-ABCD"));
    b.update(doc(dirA, "plateau_pages/A__p1"), { nb: 0 });
    await assertSucceeds(b.commit());
  });
});

describe("Tournoi : table de marque (code du match + PIN, par la fonction trnMarque)", () => {
  const match = (o = {}) => Object.assign({ clubId: "A", eventId: "t1", matchId: "U13|PA1", nomA: "ASMB 1", nomB: "Firminy", sa: 0, sb: 0, statut: "prevu" }, o);
  beforeEach(async () => { await setDoc(doc(await as("coachA"), "trn_matchs/K7P2XR"), match()); });
  it("sans compte : ni lecture, ni score, ni direct (même avec le code du match)", async () => {
    const db = await as(null);
    await assertFails(getDoc(doc(db, "trn_matchs/K7P2XR")));
    await assertFails(updateDoc(doc(db, "trn_matchs/K7P2XR"), { sa: 12, sb: 8, statut: "encours", majLe: 1 }));
    await assertFails(setDoc(doc(db, "trn_live/A__t1__U13|PA1"), { clubId: "A", eventId: "t1", matchId: "U13|PA1", sa: 0, sb: 0, code: "K7P2XR", statut: "encours", le: 2 }));
    await assertFails(getDocs(query(collection(db, "trn_matchs"), where("eventId", "==", "t1"))));
    await assertFails(setDoc(doc(db, "trn_matchs/ZZZZZZ"), match()));
  });
  it("le staff lit, rouvre un match clôturé et déclare un forfait ; un autre club non", async () => {
    await assertSucceeds(getDoc(doc(await as("coachA"), "trn_matchs/K7P2XR")));
    await assertSucceeds(getDocs(query(collection(await as("dirA"), "trn_matchs"), where("clubId", "==", "A"), where("eventId", "==", "t1"))));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "trn_matchs/K7P2XR"), { statut: "encours" }));
    await assertSucceeds(updateDoc(doc(await as("coachA"), "trn_matchs/K7P2XR"), { sa: 20, sb: 0, statut: "termine", forfait: "b" }));
    await assertFails(updateDoc(doc(await as("dirB"), "trn_matchs/K7P2XR"), { statut: "encours" }));
    await assertFails(getDoc(doc(await as("dirB"), "trn_matchs/K7P2XR")));
  });
  it("PIN de la table : staff du club seul, jamais lisible sans compte", async () => {
    await assertSucceeds(getDoc(doc(await as("dirA"), "trn_pins/A__t1")));
    await assertFails(getDoc(doc(await as("dirB"), "trn_pins/A__t1")));
    await assertSucceeds(setDoc(doc(await as("dirA"), "trn_pins/A__t1"), { clubId: "A", eventId: "t1", pin: "4821", le: 1 }));
    await assertSucceeds(getDoc(doc(await as("coachA"), "trn_pins/A__t1")));
    await assertSucceeds(updateDoc(doc(await as("coachA"), "trn_pins/A__t1"), { pin: "0007", le: 2 }));
    await assertFails(getDoc(doc(await as(null), "trn_pins/A__t1")));
    await assertFails(getDoc(doc(await as("dirB"), "trn_pins/A__t1")));
    await assertFails(updateDoc(doc(await as("dirA"), "trn_pins/A__t1"), { pin: "12" }));
    await assertFails(setDoc(doc(await as("dirA"), "trn_pins/A__t2x"), { clubId: "A", eventId: "t1", pin: "1234" }));
    await assertFails(getDoc(doc(await as("dirA"), "trn_pin_essais/ip_x")));
    await assertFails(getDoc(doc(await as("dirA"), "trn_rappels/x")));
    await assertFails(setDoc(doc(await as(null), "trn_rappels/x"), { pid: "A__t1", token: "t".repeat(30) }));
  });
});

describe("Tournoi : résultat publié (trn_live)", () => {
  const ID = "trn_live/A__t1__U13|PA1";
  it("tout le monde lit le direct ; le staff publie, corrige, déclare un forfait et retire ; un autre club non", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), ID), { clubId: "A", eventId: "t1", matchId: "U13|PA1", sa: 6, sb: 1, statut: "encours", le: 1, chrono: { total: 600, reste: 420, depuis: 1, per: 1, nb: 2, pause: false } }));
    await assertSucceeds(getDocs(query(collection(await as(null), "trn_live"), where("clubId", "==", "A"), where("eventId", "==", "t1"))));
    await assertFails(setDoc(doc(await as("dirA"), ID), { clubId: "A", eventId: "t1", matchId: "U13|PA1", sa: 6, sb: 1, statut: "encours", le: 1, chrono: { triche: 1 } }));
    await assertSucceeds(setDoc(doc(await as("dirA"), ID), { clubId: "A", eventId: "t1", matchId: "U13|PA1", sa: 20, sb: 0, forfait: "b", le: 2 }));
    await assertFails(setDoc(doc(await as("dirB"), ID), { clubId: "A", eventId: "t1", matchId: "U13|PA1", sa: 0, sb: 20, le: 3 }));
    await assertSucceeds(setDoc(doc(await as("dirA"), "trn_live/A__t1__U11_U13|PA1"), { clubId: "A", eventId: "t1", matchId: "U11/U13|PA1", sa: 9, sb: 4, le: 4 }));
    await assertFails(deleteDoc(doc(await as(null), ID)));
    await assertSucceeds(deleteDoc(doc(await as("coachA"), ID)));
  });
});

describe("Tournoi : joueurs des équipes (code « Mon équipe ») et stats", () => {
  const page = (o = {}) => Object.assign({ clubId: "A", eventId: "t1", titre: "Tournoi", inscrOuvertes: true, catsInscr: ["U13 M"] }, o);
  const eqDoc = (o = {}) => Object.assign({ clubId: "A", eventId: "t1", inscId: "i1", nom: "BC Firminy", cat: "U13 M", joueurs: [{ n: "7", p: "Lina" }], majLe: 1 }, o);
  beforeEach(async () => { await setDoc(doc(await as("dirA"), "trn_pages/A__t1"), page()); });
  it("sans compte, rien en direct : ni lecture (même avec le code), ni création, ni modification ; le staff du club seul", async () => {
    const db = await as(null), dir = await as("dirA");
    await assertFails(setDoc(doc(db, "trn_equipes/K7P2XR"), eqDoc()));
    await assertSucceeds(setDoc(doc(dir, "trn_equipes/K7P2XR"), eqDoc()));
    for (const u of [null, "parentA", "dirB"]) {
      await assertFails(getDoc(doc(await as(u), "trn_equipes/K7P2XR")));
      await assertFails(updateDoc(doc(await as(u), "trn_equipes/K7P2XR"), { joueurs: [], majLe: 2 }));
      await assertFails(updateDoc(doc(await as(u), "trn_equipes/K7P2XR"), { presente: true, presenteLe: 5 }));
    }
    await assertSucceeds(getDoc(doc(dir, "trn_equipes/K7P2XR")));
    await assertSucceeds(updateDoc(doc(dir, "trn_equipes/K7P2XR"), { verrou: true, equipeId: "q1", presente: true, presenteLe: 5 }));
    await assertFails(setDoc(doc(dir, "trn_equipes/abc"), eqDoc()));
    await assertFails(getDoc(doc(db, "trn_places/A__t1")));
    await assertFails(setDoc(doc(db, "trn_places/A__t1"), { le: 1 }));
  });
  it("inscription avec joueurs et code acceptée ; direct avec stats par joueur (staff)", async () => {
    const db = await as(null);
    await assertFails(setDoc(doc(db, "trn_inscriptions/i9"), { clubId: "A", eventId: "t1", nom: "BC Firminy", club: "BC Firminy", cat: "U13 M", contact: "Marc D.", tel: "0612345678", email: "marc@club.fr", at: 1, joueurs: [{ n: "7", p: "Lina" }], code: "K7P2XR" }));
    await assertSucceeds(setDoc(doc(await as("coachA"), "trn_live/A__t1__U13|PA1"), { clubId: "A", eventId: "t1", matchId: "U13|PA1", sa: 4, sb: 1, code: "M4TCH2", le: 3, stats: { a: { "7": { p: 4, f: 1 } }, b: {} } }));
  });
});

describe("Tournoi : inscription d'une équipe par le lien", () => {
  const ins = (o = {}) => Object.assign({ clubId: "A", eventId: "t1", nom: "BC Firminy U13", club: "BC Firminy", cat: "U13 M", contact: "Marc D.", tel: "0611223344", email: "marc@club.fr", at: 1 }, o);
  const page = (o = {}) => Object.assign({ clubId: "A", eventId: "t1", titre: "Tournoi", inscrOuvertes: true, catsInscr: ["U13 M", "U11"] }, o);
  it("aucune écriture directe, même inscriptions ouvertes : tout passe par la fonction (anti-doublon)", async () => {
    await setDoc(doc(await as("dirA"), "trn_pages/A__t1"), page());
    await assertFails(setDoc(doc(await as(null), "trn_inscriptions/i1"), ins()));
    await assertFails(setDoc(doc(await as("parentA"), "trn_inscriptions/i2"), ins()));
    await assertFails(setDoc(doc(await as("dirA"), "trn_inscriptions/i3"), ins()));
  });
  it("date limite : la liste « Mon équipe » ne s'écrit plus après", async () => {
    await setDoc(doc(await as("dirA"), "trn_pages/A__t1"), page({ inscrFinMs: Date.now() - 1000 }));
    await assertFails(setDoc(doc(await as(null), "trn_equipes/K7P2XR"), { clubId: "A", eventId: "t1", inscId: "i1", nom: "BC", cat: "U13 M", joueurs: [], majLe: 1 }));
  });
});

describe("Entrée d'un événement : code bénévole", () => {
  const fin = (j) => Timestamp.fromMillis(Date.now() + j * 86400000);
  const entree = (o = {}) => ({ clubId: "A", eventId: "e1", titre: "Camp", liste: [{ c: "STG-12345", p: "Léo", n: "Kaci" }],
    presents: {}, payes: {}, expiresAt: fin(1), ...o });
  beforeEach(async () => { await setDoc(doc(await as("dirA"), "evt_entrees/ABCD-EFGH"), entree()); });

  it("seul le staff du club crée un code ; format imposé", async () => {
    await assertFails(setDoc(doc(await as("coachA"), "evt_entrees/WXYZ-2344"), entree()));
    await assertSucceeds(setDoc(doc(await as("secretaireA"), "evt_entrees/WXYZ-2343"), entree()));
    await assertSucceeds(setDoc(doc(await as("dirA"), "evt_entrees/WXYZ-2345"), entree()));
    await assertFails(setDoc(doc(await as("dirB"), "evt_entrees/WXYZ-2346"), entree()));
    await assertFails(setDoc(doc(await as("parentA"), "evt_entrees/WXYZ-2347"), entree()));
    await assertFails(setDoc(doc(await as("dirA"), "evt_entrees/court"), entree()));
  });
  it("le bénévole sans compte lit la liste par son code, sans pouvoir lister", async () => {
    const db = await as(null);
    await assertSucceeds(getDoc(doc(db, "evt_entrees/ABCD-EFGH")));
    await assertFails(getDocs(collection(db, "evt_entrees")));
  });
  it("le bénévole coche présents et paiements, rien d'autre", async () => {
    const db = await as(null);
    await assertSucceeds(updateDoc(doc(db, "evt_entrees/ABCD-EFGH"), { "presents.STG-12345": Date.now() }));
    await assertSucceeds(updateDoc(doc(db, "evt_entrees/ABCD-EFGH"), { "payes.STG-12345": Date.now() }));
    await assertFails(updateDoc(doc(db, "evt_entrees/ABCD-EFGH"), { liste: [] }));
    await assertFails(updateDoc(doc(db, "evt_entrees/ABCD-EFGH"), { expiresAt: fin(30) }));
    await assertFails(deleteDoc(doc(db, "evt_entrees/ABCD-EFGH")));
  });
  it("code expiré : plus aucune écriture du bénévole", async () => {
    await updateDoc(doc(await as("dirA"), "evt_entrees/ABCD-EFGH"), { expiresAt: fin(-1) });
    await assertFails(updateDoc(doc(await as(null), "evt_entrees/ABCD-EFGH"), { "presents.STG-12345": Date.now() }));
  });
  it("le staff liste, actualise et révoque les codes de son club", async () => {
    await assertSucceeds(getDocs(query(collection(await as("dirA"), "evt_entrees"), where("clubId", "==", "A"))));
    await assertFails(getDocs(query(collection(await as("dirB"), "evt_entrees"), where("clubId", "==", "A"))));
    await assertFails(updateDoc(doc(await as("coachA"), "evt_entrees/ABCD-EFGH"), { liste: [] }));
    await assertFails(getDocs(query(collection(await as("coachA"), "evt_entrees"), where("clubId", "==", "A"))));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "evt_entrees/ABCD-EFGH"), { liste: [] }));
    // La secrétaire lit les codes et crée les siens ; révoquer reste au dirigeant.
    await assertSucceeds(getDocs(query(collection(await as("secretaireA"), "evt_entrees"), where("clubId", "==", "A"))));
    await assertFails(deleteDoc(doc(await as("secretaireA"), "evt_entrees/ABCD-EFGH")));
    await assertSucceeds(deleteDoc(doc(await as("dirA"), "evt_entrees/ABCD-EFGH")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Indépendant : compte client par lien, fiches, séances, réservations", () => {
  const compte = (o = {}) => Object.assign({ email: "j@x.fr", phone: "", roles: ["client"], clubId: "I", joinCode: "ABCD-EFGH",
    linkedPlayerIds: [], linkedTeamIds: [], permissions: {}, titre: null, createdAt: serverTimestamp() }, o);
  it("un visiteur crée son compte client avec le lien actif de l'indépendant", async () => {
    await assertSucceeds(setDoc(doc(await as("newC"), "users/newC"), compte()));
  });
  it("refusé : lien désactivé, lien d'un club, autre rôle, autre structure, numéro posé, accès en plus", async () => {
    const db = await as("newC");
    await assertFails(setDoc(doc(db, "users/newC"), compte({ joinCode: "KPQR-STUV" })));
    await assertFails(setDoc(doc(db, "users/newC"), compte({ joinCode: "AAAA-BBBB", clubId: "A" })));
    await assertFails(setDoc(doc(db, "users/newC"), compte({ roles: ["dirigeant"] })));
    await assertFails(setDoc(doc(db, "users/newC"), compte({ clubId: "A" })));
    await assertFails(setDoc(doc(db, "users/newC"), compte({ phone: "0611111111" })));
    await assertFails(setDoc(doc(db, "users/newC"), compte({ permissions: { comptabilite: true } })));
    await assertFails(setDoc(doc(db, "users/autre"), compte()));
  });
  it("fiche client : le client crée et corrige la sienne ; l'indépendant la lit ; les autres non", async () => {
    const cli = await as("cliI");
    await assertSucceeds(setDoc(doc(cli, "clubs/I/indep_clients/cliI"), { prenom: "Julie", nom: "Durand", naissance: "1992-03-12", tel: "0612345678", email: "j@x.fr", note: "", createdAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(cli, "clubs/I/indep_clients/cliI"), { tel: "0699999999" }));
    await assertFails(updateDoc(doc(cli, "clubs/I/indep_clients/cliI"), { actif: false }));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_clients/cli3I"), { prenom: "X", nom: "Y", createdAt: serverTimestamp() }));
    await assertFails(getDoc(doc(cli, "clubs/I/indep_clients/cli2I")));
    await assertSucceeds(getDoc(doc(await as("dirI"), "clubs/I/indep_clients/cli2I")));
    await assertFails(getDoc(doc(await as("dirA"), "clubs/I/indep_clients/cli2I")));
    await assertFails(getDoc(doc(cli, "clubs/I/indep_notes/cli2I")));
    await assertSucceeds(setDoc(doc(await as("dirI"), "clubs/I/indep_notes/cli2I"), { texte: "Genou fragile" }));
  });
  it("créneaux : les clients lisent, seul l'indépendant écrit ; un autre club ne lit pas", async () => {
    await assertSucceeds(getDoc(doc(await as("cliI"), "clubs/I/indep_creneaux/cr1")));
    await assertFails(updateDoc(doc(await as("cliI"), "clubs/I/indep_creneaux/cr1"), { places: 30 }));
    await assertSucceeds(updateDoc(doc(await as("dirI"), "clubs/I/indep_creneaux/cr1"), { places: 14 }));
    await assertSucceeds(setDoc(doc(await as("dirI"), "clubs/I/indep_seances/cr1_2026-10-20"), { annulee: true }));
    await assertFails(getDoc(doc(await as("dirA"), "clubs/I/indep_creneaux/cr1")));
  });
  it("réservation : le client gère la sienne, jamais celle d'un autre ni sa présence", async () => {
    const cli = await as("cliI");
    const resa = (o = {}) => Object.assign({ seance: "cr1_2026-10-20", date: "2026-10-20", uid: "cliI", statut: "absent", nom: "Julie D.", at: serverTimestamp() }, o);
    await assertSucceeds(setDoc(doc(cli, "clubs/I/indep_resas/cr1_2026-10-20__cliI"), resa()));
    await assertSucceeds(setDoc(doc(cli, "clubs/I/indep_resas/cr1_2026-10-20__cliI"), { statut: "vient", at: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_resas/cr1_2026-10-20__cliI"), { present: true }, { merge: true }));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_resas/cr1_2026-10-21__cliI"), resa()));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_resas/cr1_2026-10-20__cli2I"), resa({ uid: "cli2I" })));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_resas/cr1_2026-10-20__cli2I"), { statut: "absent", at: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_resas/x__cliI"), resa({ seance: "x", statut: "peut-etre" })));
    await assertSucceeds(setDoc(doc(await as("dirI"), "clubs/I/indep_resas/cr1_2026-10-20__cli2I"), { present: true }, { merge: true }));
  });
  it("annonces : l'indépendant publie, les clients lisent sans écrire ; un autre club ne lit pas", async () => {
    const annonce = (o = {}) => Object.assign({ texte: "Séance annulée jeudi", cible: "cr1", seance: "cr1_2026-10-22", seanceDate: "2026-10-22", createdAt: serverTimestamp() }, o);
    await assertSucceeds(setDoc(doc(await as("dirI"), "clubs/I/indep_annonces/an2"), annonce()));
    await assertFails(setDoc(doc(await as("dirI"), "clubs/I/indep_annonces/an3"), annonce({ texte: "" })));
    await assertFails(setDoc(doc(await as("dirI"), "clubs/I/indep_annonces/an3"), annonce({ texte: "x".repeat(1001) })));
    await assertFails(setDoc(doc(await as("dirI"), "clubs/I/indep_annonces/an3"), annonce({ extra: 1 })));
    await assertFails(setDoc(doc(await as("cliI"), "clubs/I/indep_annonces/an4"), annonce()));
    await assertFails(updateDoc(doc(await as("cliI"), "clubs/I/indep_annonces/an1"), { texte: "piraté" }));
    await assertSucceeds(getDoc(doc(await as("cliI"), "clubs/I/indep_annonces/an1")));
    await assertFails(getDoc(doc(await as("dirA"), "clubs/I/indep_annonces/an1")));
    await assertSucceeds(deleteDoc(doc(await as("dirI"), "clubs/I/indep_annonces/an2")));
  });
  it("réponses aux annonces : 👍🏼/👎🏼 pour soi ou son enfant ; lues par le compte qui répond et l'indépendant seulement", async () => {
    const cli = await as("cliI"), par = await as("parI");
    const rep = (o = {}) => Object.assign({ annonce: "an1", uid: "cliI", owner: "cliI", val: "up", nom: "Julie D.", at: serverTimestamp() }, o);
    await assertSucceeds(setDoc(doc(cli, "clubs/I/indep_reactions/an1__cliI"), rep()));
    await assertSucceeds(setDoc(doc(cli, "clubs/I/indep_reactions/an1__cliI"), { val: "down", at: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_reactions/an1__cliI"), { val: "peut-etre", at: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_reactions/an1__cliI"), { owner: "cli2I", at: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_reactions/an1__cli2I"), rep({ uid: "cli2I" })));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_reactions/an1__cli2I"), { val: "down", at: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_reactions/an1__e_lina01"), rep({ uid: "e_lina01" })));
    await assertSucceeds(setDoc(doc(par, "clubs/I/indep_reactions/an1__e_lina01"), rep({ uid: "e_lina01", owner: "parI", nom: "Lina B." })));
    await assertFails(setDoc(doc(par, "clubs/I/indep_reactions/an1__e_tom002"), rep({ uid: "e_tom002", owner: "parI" })));
    await assertSucceeds(getDocs(query(collection(cli, "clubs/I/indep_reactions"), where("owner", "==", "cliI"))));
    await assertFails(getDocs(collection(cli, "clubs/I/indep_reactions")));
    await assertFails(getDoc(doc(cli, "clubs/I/indep_reactions/an1__cli2I")));
    await assertSucceeds(getDocs(collection(await as("dirI"), "clubs/I/indep_reactions")));
    await assertFails(getDocs(collection(await as("dirA"), "clubs/I/indep_reactions")));
  });
  it("discussion privée : le client ouvre SON fil et y écrit ; personne d'autre ne le lit sauf l'indépendant", async () => {
    const cli = await as("cliI"), dir = await as("dirI");
    const fil = (o = {}) => Object.assign({ nom: "Julie D.", dernier: "Salut coach", dernierTs: serverTimestamp(), dernierDe: "client" }, o);
    const msg = (o = {}) => Object.assign({ de: "client", auteur: "cliI", texte: "Salut coach", createdAt: serverTimestamp() }, o);
    await assertSucceeds(setDoc(doc(cli, "clubs/I/indep_discussions/cliI"), fil()));
    await assertSucceeds(setDoc(doc(cli, "clubs/I/indep_discussions/cliI/messages/m1"), msg()));
    await assertSucceeds(setDoc(doc(cli, "clubs/I/indep_discussions/cliI/messages/m2"), msg({ texte: "", img: "data:image/jpeg;base64,/9j/4AAQ" })));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_discussions/cliI/messages/m3"), msg({ texte: "" })));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_discussions/cliI/messages/m3"), msg({ texte: "x".repeat(1001) })));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_discussions/cliI/messages/m3"), msg({ de: "coach" })));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_discussions/cliI/messages/m3"), msg({ auteur: "cli2I" })));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_discussions/cli2I/messages/m3"), msg()));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_discussions/cli2I"), fil()));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_discussions/cliI/messages/m1"), { texte: "modifié" }, { merge: true }));
    await assertFails(deleteDoc(doc(cli, "clubs/I/indep_discussions/cliI/messages/m1")));
    await assertSucceeds(getDocs(collection(cli, "clubs/I/indep_discussions/cliI/messages")));
    await assertFails(getDocs(collection(cli, "clubs/I/indep_discussions/cli2I/messages")));
    await assertFails(getDoc(doc(cli, "clubs/I/indep_discussions/cli2I")));
    await assertSucceeds(getDocs(collection(dir, "clubs/I/indep_discussions/cliI/messages")));
    await assertFails(getDoc(doc(await as("dirA"), "clubs/I/indep_discussions/cliI")));
  });
  it("discussion privée : l'indépendant répond et marque lu ; le client ne se fait pas passer pour lui", async () => {
    const cli2 = await as("cli2I"), dir = await as("dirI");
    await assertSucceeds(setDoc(doc(dir, "clubs/I/indep_discussions/cli2I/messages/m1"), { de: "coach", auteur: "dirI", texte: "Séance jeudi ?", createdAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(dir, "clubs/I/indep_discussions/cli2I"), { dernier: "Séance jeudi ?", dernierTs: serverTimestamp(), dernierDe: "coach" }));
    await assertFails(updateDoc(doc(dir, "clubs/I/indep_discussions/cli2I"), { dernier: "x", dernierTs: serverTimestamp(), dernierDe: "client" }));
    await assertSucceeds(updateDoc(doc(dir, "clubs/I/indep_discussions/cli2I"), { luCoach: serverTimestamp() }));
    await assertSucceeds(setDoc(doc(dir, "clubs/I/indep_discussions/cliI"), { nom: "Julie D.", dernier: "Bonjour", dernierTs: serverTimestamp(), dernierDe: "coach" }));
    await assertFails(setDoc(doc(cli2, "clubs/I/indep_discussions/cli2I/messages/m2"), { de: "coach", auteur: "cli2I", texte: "Je suis le coach", createdAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(cli2, "clubs/I/indep_discussions/cli2I"), { luClient: serverTimestamp() }));
    await assertFails(updateDoc(doc(cli2, "clubs/I/indep_discussions/cli2I"), { luCoach: serverTimestamp() }));
    await assertFails(updateDoc(doc(cli2, "clubs/I/indep_discussions/cli2I"), { dernier: "x", dernierTs: serverTimestamp(), dernierDe: "coach" }));
    await assertSucceeds(deleteDoc(doc(dir, "clubs/I/indep_discussions/cli2I/messages/m0")));
  });
  it("argent : l'indépendant écrit les lignes ; le client lit les siennes (et celles de ses enfants), jamais celles d'un autre", async () => {
    const dir = await as("dirI"), cli = await as("cliI"), cli2 = await as("cli2I");
    const ligne = (o = {}) => Object.assign({ type: "seance", uid: "cliI", compte: "cliI", date: "2026-10-20", montant: 25, statut: "du", libelle: "Cross-training", createdAt: serverTimestamp() }, o);
    await assertSucceeds(setDoc(doc(dir, "clubs/I/indep_lignes/s_cr1_2026-10-20__cliI"), ligne()));
    await assertSucceeds(setDoc(doc(dir, "clubs/I/indep_lignes/p_pass1"), ligne({ type: "pass", date: "2026-10-17", debut: "2026-10-17", fin: "2027-04-17", seances: 10, usages: [], montant: 200, statut: "paye", mode: "virement", datePaiement: "2026-10-17" })));
    await assertSucceeds(updateDoc(doc(dir, "clubs/I/indep_lignes/p_pass1"), { usages: ["cr1_2026-10-20"] }));
    await assertSucceeds(updateDoc(doc(dir, "clubs/I/indep_lignes/s_cr1_2026-10-20__cliI"), { statut: "paye", mode: "especes", datePaiement: "2026-10-20" }));
    await assertFails(setDoc(doc(dir, "clubs/I/indep_lignes/x1"), ligne({ montant: -5 })));
    await assertFails(setDoc(doc(dir, "clubs/I/indep_lignes/x2"), ligne({ statut: "offert" })));
    await assertFails(setDoc(doc(dir, "clubs/I/indep_lignes/x3"), ligne({ mode: "bitcoin" })));
    await assertFails(setDoc(doc(dir, "clubs/I/indep_lignes/x4"), ligne({ date: "20/10/2026" })));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_lignes/x5"), ligne()));
    await assertFails(updateDoc(doc(cli, "clubs/I/indep_lignes/s_cr1_2026-10-20__cliI"), { statut: "paye" }));
    await assertFails(deleteDoc(doc(cli, "clubs/I/indep_lignes/s_cr1_2026-10-20__cliI")));
    await assertSucceeds(getDocs(query(collection(cli, "clubs/I/indep_lignes"), where("compte", "==", "cliI"))));
    await assertFails(getDocs(collection(cli, "clubs/I/indep_lignes")));
    await assertFails(getDoc(doc(cli, "clubs/I/indep_lignes/s_cr1_2026-10-20__cli2I")));
    await assertSucceeds(getDoc(doc(cli2, "clubs/I/indep_lignes/s_cr1_2026-10-20__e_tom002")));
    await assertSucceeds(getDocs(collection(dir, "clubs/I/indep_lignes")));
    await assertFails(getDocs(collection(await as("dirA"), "clubs/I/indep_lignes")));
    await assertSucceeds(deleteDoc(doc(dir, "clubs/I/indep_lignes/s_cr1_2026-10-20__cliI")));
  });
  it("présences : l'indépendant les écrit et les lit, ni un client ni un club", async () => {
    const dir = await as("dirI"), cli = await as("cliI");
    const pr = (o = {}) => Object.assign({ pid: "cliI", compte: "cliI", date: "2026-10-20", seance: "cr1_2026-10-20" }, o);
    await assertSucceeds(setDoc(doc(dir, "clubs/I/indep_presences/cr1_2026-10-20__cliI"), pr()));
    await assertFails(setDoc(doc(dir, "clubs/I/indep_presences/x1"), pr({ date: "20/10/2026" })));
    await assertFails(setDoc(doc(dir, "clubs/I/indep_presences/x2"), pr({ extra: 1 })));
    await assertSucceeds(getDocs(collection(dir, "clubs/I/indep_presences")));
    await assertFails(getDocs(collection(cli, "clubs/I/indep_presences")));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_presences/x3"), pr()));
    await assertFails(getDocs(collection(await as("dirA"), "clubs/I/indep_presences")));
    await assertSucceeds(deleteDoc(doc(dir, "clubs/I/indep_presences/cr1_2026-10-20__cliI")));
  });
  it("reçus : l'indépendant écrit l'émetteur et le compteur, le client les lit, personne d'autre", async () => {
    const dir = await as("dirI"), cli = await as("cliI");
    await assertSucceeds(setDoc(doc(dir, "clubs/I/indep_reglages/recus"), { raison: "KS Training", siret: "12345678901234", adresse: "1 rue X", contact: "0600000000", annee: 2026, n: 3 }));
    await assertFails(setDoc(doc(dir, "clubs/I/indep_reglages/recus"), { raison: "KS", siret: "123456789012345678", annee: 2026, n: 3 }));
    await assertFails(setDoc(doc(dir, "clubs/I/indep_reglages/recus"), { raison: "KS", siret: "12345678901234", interdit: true }));
    await assertSucceeds(getDoc(doc(cli, "clubs/I/indep_reglages/recus")));
    await assertFails(setDoc(doc(cli, "clubs/I/indep_reglages/recus"), { raison: "Faux", siret: "12345678901234", annee: 2026, n: 0 }));
    await assertFails(getDoc(doc(await as("dirA"), "clubs/I/indep_reglages/recus")));
    await assertSucceeds(setDoc(doc(dir, "clubs/I/indep_lignes/r1"), { type: "seance", uid: "cliI", compte: "cliI", date: "2026-10-20", montant: 25, statut: "paye", mode: "especes", datePaiement: "2026-10-20", libelle: "Cross", recuNum: "R-2026-0004", recuLe: "2026-10-20", recuNom: "Julie Durand", recuPour: "", recusAnnules: ["R-2026-0002"] }));
    await assertFails(setDoc(doc(dir, "clubs/I/indep_lignes/r2"), { type: "seance", uid: "cliI", compte: "cliI", date: "2026-10-20", montant: 25, statut: "paye", recuNum: "R-2026-0004-trop-long-pour-etre-valide" }));
  });
  it("lien : l'indépendant le crée et le coupe ; un club ou un client non ; personne ne liste", async () => {
    const lien = (o = {}) => Object.assign({ clubId: "I", clubName: "KS Training", couleur: "#0e7c7b", actif: true, createdBy: "dirI", createdAt: serverTimestamp() }, o);
    await assertSucceeds(setDoc(doc(await as("dirI"), "indep_liens/WXYZ-2345"), lien()));
    await assertFails(setDoc(doc(await as("dirI"), "indep_liens/wxyz"), lien()));
    await assertFails(setDoc(doc(await as("dirA"), "indep_liens/QRST-2345"), lien({ clubId: "A", createdBy: "dirA" })));
    await assertSucceeds(updateDoc(doc(await as("dirI"), "indep_liens/ABCD-EFGH"), { actif: false }));
    await assertFails(updateDoc(doc(await as("cliI"), "indep_liens/KPQR-STUV"), { actif: true }));
    await assertSucceeds(getDoc(doc(await as(null), "indep_liens/KPQR-STUV")));
    await assertFails(getDocs(collection(await as(null), "indep_liens")));
    await assertSucceeds(getDocs(query(collection(await as("dirI"), "indep_liens"), where("clubId", "==", "I"))));
  });
  it("mineurs : le parent crée la fiche de son enfant (autorisation cochée), la modifie et la lit ; les autres non", async () => {
    const par = await as("parI");
    const enf = (o = {}) => Object.assign({ prenom: "Yanis", nom: "B", naissance: "2016-09-30", note: "Asthme léger", parentUid: "parI", mineur: true, autorisation: true, createdAt: serverTimestamp() }, o);
    await assertSucceeds(setDoc(doc(par, "clubs/I/indep_clients/e_yanis03"), enf()));
    await assertSucceeds(updateDoc(doc(par, "clubs/I/indep_clients/e_lina01"), { note: "Allergie aux noix" }));
    await assertFails(updateDoc(doc(par, "clubs/I/indep_clients/e_lina01"), { parentUid: "cli2I" }));
    await assertFails(updateDoc(doc(par, "clubs/I/indep_clients/e_lina01"), { actif: false }));
    await assertFails(updateDoc(doc(par, "clubs/I/indep_clients/e_tom002"), { note: "x" }));
    await assertSucceeds(getDoc(doc(par, "clubs/I/indep_clients/e_lina01")));
    await assertSucceeds(getDocs(query(collection(par, "clubs/I/indep_clients"), where("parentUid", "==", "parI"))));
    await assertFails(getDoc(doc(par, "clubs/I/indep_clients/e_tom002")));
    await assertFails(getDoc(doc(await as("cliI"), "clubs/I/indep_clients/e_lina01")));
    await assertSucceeds(getDoc(doc(await as("dirI"), "clubs/I/indep_clients/e_lina01")));
    await assertFails(getDoc(doc(await as("dirA"), "clubs/I/indep_clients/e_lina01")));
  });
  it("mineurs : refusé sans autorisation parentale, pour le compte d'un autre, hors format d'identifiant ou avec un champ en trop", async () => {
    const par = await as("parI");
    const enf = (o = {}) => Object.assign({ prenom: "Yanis", nom: "B", naissance: "2016-09-30", note: "", parentUid: "parI", mineur: true, autorisation: true, createdAt: serverTimestamp() }, o);
    await assertFails(setDoc(doc(par, "clubs/I/indep_clients/e_yanis03"), enf({ autorisation: false })));
    await assertFails(setDoc(doc(par, "clubs/I/indep_clients/e_yanis03"), enf({ parentUid: "cli2I" })));
    await assertFails(setDoc(doc(par, "clubs/I/indep_clients/cli9I"), enf()));
    await assertFails(setDoc(doc(par, "clubs/I/indep_clients/e_yanis03"), enf({ naissance: "" })));
    await assertFails(setDoc(doc(par, "clubs/I/indep_clients/e_yanis03"), enf({ tel: "0600000000" })));
    await assertFails(setDoc(doc(await as(null), "clubs/I/indep_clients/e_yanis03"), enf()));
    await assertFails(setDoc(doc(await as("dirA"), "clubs/I/indep_clients/e_yanis03"), enf()));
  });
  it("mineurs : le parent réserve et prévient pour ses enfants, jamais pour ceux d'un autre ni pour la présence", async () => {
    const par = await as("parI");
    const resa = (o = {}) => Object.assign({ seance: "cr1_2026-10-20", date: "2026-10-20", uid: "e_lina01", statut: "vient", nom: "Lina B.", at: serverTimestamp() }, o);
    await assertSucceeds(setDoc(doc(par, "clubs/I/indep_resas/cr1_2026-10-20__e_lina01"), resa()));
    await assertSucceeds(setDoc(doc(par, "clubs/I/indep_resas/cr1_2026-10-20__e_lina01"), { statut: "absent", at: serverTimestamp() }, { merge: true }));
    await assertFails(setDoc(doc(par, "clubs/I/indep_resas/cr1_2026-10-20__e_lina01"), { present: true }, { merge: true }));
    await assertFails(setDoc(doc(par, "clubs/I/indep_resas/cr1_2026-10-20__e_tom002"), resa({ uid: "e_tom002", nom: "Tom A." })));
    await assertFails(setDoc(doc(par, "clubs/I/indep_resas/cr1_2026-10-20__e_lina01x"), resa({ uid: "e_lina01x" })));
    await assertFails(setDoc(doc(await as("cliI"), "clubs/I/indep_resas/cr1_2026-10-20__e_lina01"), resa()));
    await assertSucceeds(setDoc(doc(await as("dirI"), "clubs/I/indep_resas/cr1_2026-10-20__e_lina01"), { present: true }, { merge: true }));
  });
  it("l'indépendant ne change pas le type de sa structure", async () => {
    await assertFails(updateDoc(doc(await as("dirI"), "clubs/I"), { type: "club" }));
    await assertSucceeds(updateDoc(doc(await as("dirI"), "clubs/I"), { name: "KS Training Pro" }));
  });
});

describe("Pass bénévole (ben_pass)", () => {
  const CODE = "ABCD-EFGH-JKMN";
  const pass = (o = {}) => ({ clubId: "A", clubName: "Club A", benId: "v1", nom: "Léa Martin", actif: true, missions: [{ id: "b1", poste: "Buvette" }], reponses: {}, majLe: 1, ...o });
  beforeEach(async () => { await setDoc(doc(await as("dirA"), "ben_pass/" + CODE), pass()); });

  it("le staff crée un pass, pas un parent ni un autre club", async () => {
    await assertSucceeds(setDoc(doc(await as("coachA"), "ben_pass/WXYZ-2345-6789"), pass()));
    await assertFails(setDoc(doc(await as("parentA"), "ben_pass/QRST-2345-6789"), pass()));
    await assertFails(setDoc(doc(await as("dirB"), "ben_pass/KLMN-2345-6789"), pass()));
  });
  it("un code mal formé ou un champ en trop est refusé", async () => {
    await assertFails(setDoc(doc(await as("dirA"), "ben_pass/abc"), pass()));
    await assertFails(setDoc(doc(await as("dirA"), "ben_pass/WXYZ-2345-6789"), pass({ tel: "0600000000" })));
  });
  it("lisible par son code, pas listable par un visiteur", async () => {
    await assertSucceeds(getDoc(doc(await as(null), "ben_pass/" + CODE)));
    await assertFails(getDocs(collection(await as(null), "ben_pass")));
  });
  it("le visiteur ne change que ses réponses oui/non", async () => {
    const v = await as(null);
    await assertSucceeds(updateDoc(doc(v, "ben_pass/" + CODE), { reponses: { b1: "oui" } }));
    await assertFails(updateDoc(doc(v, "ben_pass/" + CODE), { reponses: { b1: "peut-être" } }));
    await assertFails(updateDoc(doc(v, "ben_pass/" + CODE), { missions: [] }));
    await assertFails(updateDoc(doc(v, "ben_pass/" + CODE), { actif: false }));
    await assertFails(deleteDoc(doc(v, "ben_pass/" + CODE)));
  });
  it("pass désactivé : plus de réponse possible", async () => {
    await updateDoc(doc(await as("dirA"), "ben_pass/" + CODE), { actif: false });
    await assertFails(updateDoc(doc(await as(null), "ben_pass/" + CODE), { reponses: { b1: "oui" } }));
  });
  it("le staff met à jour les missions mais ne change pas de club", async () => {
    await assertSucceeds(updateDoc(doc(await as("coachA"), "ben_pass/" + CODE), { missions: [] }));
    await assertFails(updateDoc(doc(await as("dirB"), "ben_pass/" + CODE), { missions: [{ id: "x", poste: "Autre" }] }));
    await assertFails(updateDoc(doc(await as("dirA"), "ben_pass/" + CODE), { clubId: "B" }));
  });
  it("carnet de bénévoles réservé au staff du club", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/benevoles/v1"), { nom: "Léa", code: CODE, actif: true }));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/benevoles/v1")));
    await assertFails(setDoc(doc(await as("dirB"), "clubs/A/benevoles/v2"), { nom: "X" }));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Alertes push de la Plateforme", () => {
  it("le super admin gère son abonnement, personne d'autre", async () => {
    await assertSucceeds(setDoc(doc(await as(SUPER_ADMIN), "plateforme_push/" + SUPER_ADMIN), { token: "t" }));
    await assertSucceeds(getDoc(doc(await as(SUPER_ADMIN), "plateforme_push/" + SUPER_ADMIN)));
    await assertFails(setDoc(doc(await as("dirA"), "plateforme_push/dirA"), { token: "t" }));
    await assertFails(getDoc(doc(await as(null), "plateforme_push/" + SUPER_ADMIN)));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Parrainage entre clubs", () => {
  it("code : lu par tous, créé par le dirigeant de son club seulement, jamais modifié par un club", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "parrain_codes/ASMB-7K2Q"), { clubId: "A", nom: "Club A", creeLe: 1 }));
    await assertSucceeds(getDoc(doc(await as(null), "parrain_codes/ASMB-7K2Q")));
    await assertFails(setDoc(doc(await as("dirA"), "parrain_codes/ASMB-7K2Q"), { clubId: "A", nom: "Autre", creeLe: 2 }));
    await assertFails(setDoc(doc(await as("dirA"), "parrain_codes/BBBB-7K2Q"), { clubId: "B", nom: "Club B", creeLe: 1 }));
    await assertFails(setDoc(doc(await as(null), "parrain_codes/CCCC-7K2Q"), { clubId: "A", nom: "x", creeLe: 1 }));
    await assertFails(getDocs(collection(await as("dirA"), "parrain_codes")));
  });
  it("le dirigeant pose son code sur sa fiche, mais jamais ses filleuls ni ses mois gagnés", async () => {
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), { parrainCode: "ASMB-7K2Q" }));
    await assertFails(updateDoc(doc(await as("dirA"), "clubs/A"), { parrainMois: 5 }));
    await assertFails(updateDoc(doc(await as("dirA"), "clubs/A"), { parrainePar: "B" }));
    await assertFails(updateDoc(doc(await as("dirA"), "clubs/A"), { "filleuls.x": { etat: "abonne" } }));
  });
  it("réglages du planning : le dirigeant seul", async () => {
    const r = { vacances: true, zone: "A", rdv: { dom: 45, ext: 60, cats: { U11: 30 } }, fermetures: [] };
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A"), { planReglages: r }));
    await assertFails(updateDoc(doc(await as("coachA"), "clubs/A"), { planReglages: r }));
  });
  it("demande d'essai : code de parrainage au bon format seulement", async () => {
    const dem = (x) => ({ club: "Nouveau club", sport: "basket", nom: "Karim", tel: "0612345678", statut: "nouvelle", at: serverTimestamp(), ...x });
    await assertSucceeds(addDoc(collection(await as(null), "demandes_essai"), dem({ parrain: "ASMB-7K2Q" })));
    await assertFails(addDoc(collection(await as(null), "demandes_essai"), dem({ parrain: "n'importe quoi" })));
    await assertSucceeds(addDoc(collection(await as(null), "demandes_essai"), dem({ src: "tournoi" })));
    await assertFails(addDoc(collection(await as(null), "demandes_essai"), dem({ src: "<script>" })));
  });
});

describe("Liste de présence du Tournoi de l'amitié", () => {
  it("compteur anti-abus fermé à tous (serveur seul)", async () => {
    await assertFails(getDoc(doc(await as(SUPER_ADMIN), "presence_essais/inscr_x")));
    await assertFails(setDoc(doc(await as(null), "presence_essais/inscr_x"), { n: 0 }));
  });
});

// ───────────────────────────────────────────────────────────────
describe("RIB de la Plateforme", () => {
  it("le super admin l'écrit, les dirigeants le lisent, les autres non", async () => {
    await assertSucceeds(setDoc(doc(await as(SUPER_ADMIN), "plateforme_config/rib"), { iban: "FR7630006000011234567890189" }));
    await assertSucceeds(getDoc(doc(await as("dirA"), "plateforme_config/rib")));
    await assertFails(getDoc(doc(await as("parentA"), "plateforme_config/rib")));
    await assertFails(getDoc(doc(await as(null), "plateforme_config/rib")));
    await assertFails(setDoc(doc(await as("dirA"), "plateforme_config/rib"), { iban: "x" }));
  });
});

describe("Comptabilité de la Plateforme", () => {
  it("réservée au super admin, invisible pour les clubs", async () => {
    await assertSucceeds(setDoc(doc(await as(SUPER_ADMIN), "pf_compta/l1"), { montant: 200, type: "abonnement" }));
    await assertSucceeds(getDoc(doc(await as(SUPER_ADMIN), "pf_compta/l1")));
    await assertFails(getDoc(doc(await as("dirA"), "pf_compta/l1")));
    await assertFails(getDoc(doc(await as(null), "pf_compta/l1")));
    await assertFails(setDoc(doc(await as("dirA"), "pf_compta/l2"), { montant: 1 }));
    await assertFails(setDoc(doc(await as("dirA"), "pf_compta/_config"), { siret: "x" }));
  });
});

describe("Test d'alerte Plateforme", () => {
  it("seul le super admin crée un test, avec le seul champ at", async () => {
    await assertSucceeds(addDoc(collection(await as(SUPER_ADMIN), "plateforme_ping"), { at: new Date() }));
    await assertFails(addDoc(collection(await as(SUPER_ADMIN), "plateforme_ping"), { at: new Date(), x: 1 }));
    await assertSucceeds(addDoc(collection(await as(SUPER_ADMIN), "plateforme_ping"), { at: new Date(), type: "comptage" }));
    await assertSucceeds(addDoc(collection(await as(SUPER_ADMIN), "plateforme_ping"), { at: new Date(), type: "ffbb_test" }));
    await assertFails(addDoc(collection(await as(SUPER_ADMIN), "plateforme_ping"), { at: new Date(), type: "autre" }));
    await assertFails(addDoc(collection(await as("dirA"), "plateforme_ping"), { at: new Date() }));
    await assertSucceeds(addDoc(collection(await as(SUPER_ADMIN), "plateforme_ping"), { at: new Date(), type: "sauvegarde" }));
    await assertFails(addDoc(collection(await as(SUPER_ADMIN), "plateforme_ping"), { at: new Date(), type: "autre" }));
    await assertFails(addDoc(collection(await as("dirA"), "plateforme_ping"), { at: new Date(), type: "sauvegarde" }));
  });
});

describe("Alerte des bugs (erreurs_app, erreurs_sig)", () => {
  const err = (plus) => Object.assign({ msg: "x is not a function", src: "/js/16-communaute.js", ligne: 12, col: 4, pile: "at f", page: "/", v: "1793", club: "A", role: "parent", ua: "Mozilla", at: serverTimestamp() }, plus || {});
  it("tout appareil dépose une erreur bornée, même sans compte ; seul le super admin lit", async () => {
    await assertSucceeds(addDoc(collection(await as(null), "erreurs_app"), err()));
    await assertSucceeds(addDoc(collection(await as("parentA"), "erreurs_app"), { msg: "boom", at: serverTimestamp() }));
    await assertFails(addDoc(collection(await as(null), "erreurs_app"), err({ msg: "a".repeat(301) })));
    await assertFails(addDoc(collection(await as(null), "erreurs_app"), err({ pile: "a".repeat(1501) })));
    await assertFails(addDoc(collection(await as(null), "erreurs_app"), err({ autre: 1 })));
    await assertFails(addDoc(collection(await as(null), "erreurs_app"), err({ at: new Date(2020, 0, 1) })));
    await assertFails(addDoc(collection(await as(null), "erreurs_app"), err({ msg: "" })));
    await assertFails(getDocs(collection(await as("dirA"), "erreurs_app")));
    await assertSucceeds(getDocs(collection(await as(SUPER_ADMIN), "erreurs_app")));
  });
  it("erreurs_sig : lu et effacé par le super admin seul, jamais écrit par un client", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), "erreurs_sig/s1"), { msg: "boom", n: 1 }); });
    await assertFails(getDoc(doc(await as("dirA"), "erreurs_sig/s1")));
    await assertFails(setDoc(doc(await as(SUPER_ADMIN), "erreurs_sig/s2"), { msg: "x" }));
    await assertSucceeds(getDoc(doc(await as(SUPER_ADMIN), "erreurs_sig/s1")));
    await assertSucceeds(deleteDoc(doc(await as(SUPER_ADMIN), "erreurs_sig/s1")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Stats de match d'un joueur (stats_joueurs)", () => {
  const fiche = (pid) => ({ pid, saison: "2026-2027", matchs: [{ eventId: "e1", date: "2026-10-10", nous: 50, eux: 40, ligne: { pts: 12 } }] });
  it("le staff publie, le parent rattaché lit son enfant seulement", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/stats_joueurs/p1"), fiche("p1")));
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/stats_joueurs/p2"), fiche("p2")));
    await assertSucceeds(getDoc(doc(await as("parentA"), "clubs/A/stats_joueurs/p1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/stats_joueurs/p2")));
    await assertSucceeds(getDoc(doc(await as("parent2A"), "clubs/A/stats_joueurs/p2")));
    await assertSucceeds(getDoc(doc(await as("coachA"), "clubs/A/stats_joueurs/p1")));
  });
  it("un parent ne publie rien, un autre club ne lit rien", async () => {
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/stats_joueurs/p1"), fiche("p1")));
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/stats_joueurs/p1"), fiche("p1")));
    await assertFails(getDoc(doc(await as("dirB"), "clubs/A/stats_joueurs/p1")));
    await assertFails(getDocs(collection(await as("parentA"), "clubs/A/stats_joueurs")));
  });
});


// ───────────────────────────────────────────────────────────────
describe("Joueur mineur (compte enfant) dans la Communauté", () => {
  const msg = (uid) => ({ senderUid: uid, text: "Salut", ts: serverTimestamp() });
  it("écrit dans le canal de son équipe seulement", async () => {
    const db = await as("joueurA");
    await assertSucceeds(addDoc(collection(db, "clubs/A/channels/canalU13/messages"), msg("joueurA")));
    await assertSucceeds(addDoc(collection(db, "clubs/A/channels/tU13/messages"), msg("joueurA")));
    await assertFails(addDoc(collection(db, "clubs/A/channels/general/messages"), msg("joueurA")));
    await assertFails(addDoc(collection(db, "clubs/A/channels/tU15/messages"), msg("joueurA")));
  });
  it("dans le Général : lit et réagit avec un emoji", async () => {
    const db = await as("joueurA");
    await assertSucceeds(getDoc(doc(db, "clubs/A/channels/general/messages/g1")));
    await assertSucceeds(updateDoc(doc(db, "clubs/A/channels/general/messages/g1"), { reactions: { "👍": ["joueurA"] } }));
  });
  it("un parent écrit toujours dans le Général", async () => {
    await assertSucceeds(addDoc(collection(await as("parentA"), "clubs/A/channels/general/messages"), msg("parentA")));
  });
  it("joueur majeur : écrit dans le Général comme un adulte", async () => {
    await assertSucceeds(addDoc(collection(await as("joueurMajeurA"), "clubs/A/channels/general/messages"), msg("joueurMajeurA")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Fiche joueur lue par le compte rattaché", () => {
  it("l'enfant (ou son compte) lit sa propre fiche, pas celle d'un autre", async () => {
    await assertSucceeds(getDoc(doc(await as("joueurA"), "clubs/A/players/p1")));
    await assertFails(getDoc(doc(await as("joueurA"), "clubs/A/players/p2")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/players/p1")));
    await assertFails(getDocs(collection(await as("joueurA"), "clubs/A/players")));
  });
});

describe("Appel à bénévoles (ben_inscriptions)", () => {
  const ins = (uid) => ({ eventId: "e1", poste: "Marqueur", uid, nom: "Léa D", ts: serverTimestamp() });
  it("un membre crée et retire sa propre inscription, pas celle d'un autre", async () => {
    await assertSucceeds(setDoc(doc(await as("parentA"), "clubs/A/ben_inscriptions/e1_parentA_marqueur"), ins("parentA")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/ben_inscriptions/e1_dirA_marqueur"), ins("dirA")));
    await assertSucceeds(deleteDoc(doc(await as("parentA"), "clubs/A/ben_inscriptions/e1_parentA_marqueur")));
  });
  it("pas de champ en trop, pas de modification, un autre membre ne lit pas", async () => {
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/ben_inscriptions/x1"), { ...ins("parentA"), statut: "ok" }));
    await setDoc(doc(await as("parentA"), "clubs/A/ben_inscriptions/e1_parentA_marqueur"), ins("parentA"));
    await assertFails(updateDoc(doc(await as("parentA"), "clubs/A/ben_inscriptions/e1_parentA_marqueur"), { poste: "Buvette" }));
    await assertFails(getDoc(doc(await as("parent2A"), "clubs/A/ben_inscriptions/e1_parentA_marqueur")));
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/ben_inscriptions/e1_parentA_marqueur")));
    await assertSucceeds(deleteDoc(doc(await as("dirA"), "clubs/A/ben_inscriptions/e1_parentA_marqueur")));
  });
  it("refus d'un parent : seulement en son nom", async () => {
    const ref = (db, uid, idUid) => setDoc(doc(db, `clubs/A/checkins/e1_refus_${idUid}_m1`), { eventId: "e1", missionId: "m1", benUid: uid, status: "refus", source: "parent_refus", ts: serverTimestamp() });
    await assertFails(ref(await as("parentA"), "dirA", "dirA"));
    await assertFails(ref(await as("parentA"), "parentA", "dirA"));
    await assertSucceeds(ref(await as("parentA"), "parentA", "parentA"));
  });
  it("présent/absent : un parent ne répond que pour ses enfants, le staff pour tous", async () => {
    const rep = (db, pid, id) => setDoc(doc(db, `clubs/A/checkins/${id || "e1_" + pid}`), { eventId: "e1", playerId: pid, status: "absent", source: "parent", ts: serverTimestamp() });
    await assertSucceeds(rep(await as("parentA"), "p1"));
    await assertFails(rep(await as("parentA"), "p2"));
    await assertFails(rep(await as("parent2A"), "p1"));
    await assertFails(rep(await as("parentA"), "p1", "e1_p2"));
    await assertSucceeds(rep(await as("joueurA"), "p1"));
    await assertFails(rep(await as("joueurA"), "p2"));
    await assertSucceeds(rep(await as("coachA"), "p2"));
    await assertSucceeds(rep(await as("dirA"), "p3"));
  });
  it("présent/absent : on ne modifie ni ne retire la réponse d'un autre enfant", async () => {
    await setDoc(doc(await as("coachA"), "clubs/A/checkins/e1_p2"), { eventId: "e1", playerId: "p2", status: "present", ts: serverTimestamp() });
    await assertFails(updateDoc(doc(await as("parentA"), "clubs/A/checkins/e1_p2"), { status: "absent" }));
    await assertFails(deleteDoc(doc(await as("parentA"), "clubs/A/checkins/e1_p2")));
    await setDoc(doc(await as("parentA"), "clubs/A/checkins/e1_p1"), { eventId: "e1", playerId: "p1", status: "present", ts: serverTimestamp() });
    await assertSucceeds(deleteDoc(doc(await as("parentA"), "clubs/A/checkins/e1_p1")));
  });
  it("tournoi du club : après la date limite, seul l'encadrement change la réponse", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (c) => { const d = c.firestore();
      await setDoc(doc(d, "clubs/A/events/901"), { id: 901, trn: { club: { lim: Date.now() - 60000 } } });
      await setDoc(doc(d, "clubs/A/events/902"), { id: 902, trn: { club: { lim: Date.now() + 3600000 } } }); });
    const rep = async (qui, ev) => setDoc(doc(await as(qui), `clubs/A/checkins/${ev}_p1`), { eventId: ev, playerId: "p1", status: "present", ts: serverTimestamp() });
    await assertSucceeds(rep("parentA", "902"));
    await assertFails(rep("parentA", "901"));
    await assertSucceeds(rep("coachA", "901"));
    await assertFails(deleteDoc(doc(await as("parentA"), "clubs/A/checkins/901_p1")));
  });
  it("réponse de bénévole : seulement la sienne", async () => {
    const ben = (db, uid, idUid) => setDoc(doc(db, `clubs/A/checkins/e1_ben_${idUid}_m1`), { eventId: "e1", missionId: "m1", benUid: uid, status: "present", source: "benevole", ts: serverTimestamp() });
    await assertSucceeds(ben(await as("parentA"), "parentA", "parentA"));
    await assertFails(ben(await as("parentA"), "parent2A", "parent2A"));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/checkins/e1_p2"), { eventId: "e1", benUid: "parentA", status: "absent" }));
  });

});

describe("Fiches d'observation EAD (observateurs/{uid}/matchs)", () => {
  const fiche = { id: "m1", updatedAt: 1, date: "2026-11-22", info: {}, cur: 0, p: [{}, {}] };
  it("l'observateur lit et écrit ses fiches, personne d'autre", async () => {
    await assertSucceeds(setDoc(doc(await as("parentA"), "observateurs/parentA/matchs/m1"), fiche));
    await assertSucceeds(getDoc(doc(await as("parentA"), "observateurs/parentA/matchs/m1")));
    await assertFails(getDoc(doc(await as("dirA"), "observateurs/parentA/matchs/m1")));
    await assertFails(setDoc(doc(await as("dirA"), "observateurs/parentA/matchs/m2"), fiche));
    await assertFails(setDoc(doc(await as("parentA"), "observateurs/parentA/matchs/m3"), { ...fiche, role: "admin" }));
    await assertSucceeds(deleteDoc(doc(await as("parentA"), "observateurs/parentA/matchs/m1")));
  });
});

describe("Indisponibilités des coachs", () => {
  const fiche = (uid) => ({ uid, nom: "X", debut: "2026-12-20", fin: "2026-12-21", jours: [], eq: [], par: uid, creeLe: 2 });
  it("le staff voit les dates, pas un parent ni un autre club", async () => {
    await assertSucceeds(getDoc(doc(await as("coach2A"), "clubs/A/indispos/i1")));
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/indispos/i1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/indispos/i1")));
    await assertFails(getDoc(doc(await as("dirB"), "clubs/A/indispos/i1")));
  });
  it("chacun écrit les siennes, le dirigeant écrit pour tous", async () => {
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/indispos/i2"), fiche("coachA")));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/indispos/i3"), fiche("coach2A")));
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/indispos/i4"), fiche("coach2A")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/indispos/i5"), fiche("parentA")));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/indispos/i6"), { ...fiche("coachA"), motif: "secret" }));
  });
  it("créneaux horaires : 4 au plus", async () => {
    const cr = (n) => Array.from({ length: n }, (_, k) => ({ de: "1" + k + ":00", a: "1" + k + ":30" }));
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/indispos/i9"), { ...fiche("coachA"), creneaux: cr(4) }));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/indispos/i10"), { ...fiche("coachA"), creneaux: cr(5) }));
  });
  it("un coach ne modifie ni ne supprime celles d'un autre", async () => {
    await assertFails(updateDoc(doc(await as("coach2A"), "clubs/A/indispos/i1"), { fin: "2026-12-30" }));
    await assertFails(deleteDoc(doc(await as("coach2A"), "clubs/A/indispos/i1")));
    await assertSucceeds(updateDoc(doc(await as("coachA"), "clubs/A/indispos/i1"), { fin: "2026-12-13" }));
    await assertSucceeds(deleteDoc(doc(await as("dirA"), "clubs/A/indispos/i1")));
  });
  it("le motif reste à la personne et au dirigeant", async () => {
    await assertSucceeds(getDoc(doc(await as("coachA"), "clubs/A/indispos_motifs/i1")));
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/indispos_motifs/i1")));
    await assertFails(getDoc(doc(await as("coach2A"), "clubs/A/indispos_motifs/i1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/indispos_motifs/i1")));
    await assertSucceeds(setDoc(doc(await as("coach2A"), "clubs/A/indispos_motifs/i7"), { uid: "coach2A", motif: "Famille" }));
    await assertFails(setDoc(doc(await as("coach2A"), "clubs/A/indispos_motifs/i8"), { uid: "coachA", motif: "Faux" }));
  });
});

describe("Poules du club trouvées à la FFBB (ffbb_decouvertes)", () => {
  const D = { pouleId: "123", nom: "SAINTE BASKET", num: 1, nb: 6, etat: "nouveau" };
  const mettre = async () => (await getEnv()).withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "clubs/A/ffbb_decouvertes/123__1"), D));
  it("le dirigeant et la secrétaire lisent et valident ; un coach, un parent ou un autre club non", async () => {
    await mettre();
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/ffbb_decouvertes/123__1")));
    await assertSucceeds(getDoc(doc(await as("secretaireA"), "clubs/A/ffbb_decouvertes/123__1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/ffbb_decouvertes/123__1")));
    await assertFails(getDoc(doc(await as("coachA"), "clubs/A/ffbb_decouvertes/123__1")));
    await assertFails(getDoc(doc(await as("dirB"), "clubs/A/ffbb_decouvertes/123__1")));
    await assertSucceeds(updateDoc(doc(await as("secretaireA"), "clubs/A/ffbb_decouvertes/123__1"), { etat: "lie", champId: "U11_2026", equipeGm: "U11" }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "clubs/A/ffbb_decouvertes/123__1"), { etat: "ignore" }));
  });
  it("seule la Function crée ou supprime ; les autres champs ne se modifient pas", async () => {
    await assertFails(setDoc(doc(await as("dirA"), "clubs/A/ffbb_decouvertes/9__1"), D));
    await mettre();
    await assertFails(updateDoc(doc(await as("dirA"), "clubs/A/ffbb_decouvertes/123__1"), { pouleId: "999" }));
    await assertFails(updateDoc(doc(await as("dirA"), "clubs/A/ffbb_decouvertes/123__1"), { etat: "n'importe quoi" }));
    await assertFails(deleteDoc(doc(await as("dirA"), "clubs/A/ffbb_decouvertes/123__1")));
  });
});

describe("Assemblée générale (ag_pages / ag_presences / ag_votes)", () => {
  const SIG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk";
  const pres = (o) => Object.assign({ clubId: "A", eventId: "ag1", nom: "Karim Benali", pouvoirs: ["Sofia R"], signature: SIG, mode: "perso", jeton: "ABCDEFGH12", at: serverTimestamp() }, o || {});
  const vote = (o) => Object.assign({ clubId: "A", eventId: "ag1", presenceId: "p1", resId: "r1", choix: "pour", jeton: "ABCDEFGH12", at: serverTimestamp() }, o || {});
  it("page : lue par tous, écrite par le staff du club seul", async () => {
    await assertFails(setDoc(doc(await as("dirB"), "ag_pages/A__ag1"), { clubId: "A", eventId: "ag1", actif: true }));
    await assertFails(setDoc(doc(await as(null), "ag_pages/A__ag1"), { clubId: "A", eventId: "ag1", actif: true }));
    await assertFails(setDoc(doc(await as("dirA"), "ag_pages/A__autre"), { clubId: "A", eventId: "ag1", actif: true }));
    await assertSucceeds(setDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { clubId: "A", eventId: "ag1", actif: false, maxPouvoirs: 2 }));
    await assertSucceeds(getDoc(doc(await as(null), "ag_pages/A__ag1")));
  });
  it("signature : refusée émargement fermé, acceptée ouvert, champs et pouvoirs contrôlés", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { clubId: "A", eventId: "ag1", actif: false, maxPouvoirs: 2 }));
    await assertFails(setDoc(doc(await as(null), "ag_presences/p0"), pres()));
    await assertSucceeds(updateDoc(doc(await as("coachA"), "ag_pages/A__ag1"), { actif: true }));
    await assertSucceeds(setDoc(doc(await as(null), "ag_presences/p1"), pres()));
    await assertFails(setDoc(doc(await as(null), "ag_presences/p2"), pres({ pouvoirs: ["a1", "b2", "c3"] })));
    await assertFails(setDoc(doc(await as(null), "ag_presences/p3"), pres({ signature: "javascript:alert(1)" })));
    await assertFails(setDoc(doc(await as(null), "ag_presences/p4"), pres({ nom: "X" })));
    await assertFails(setDoc(doc(await as(null), "ag_presences/p5"), pres({ triche: 1 })));
    await assertFails(getDoc(doc(await as(null), "ag_presences/p1")));
    await assertFails(getDoc(doc(await as("dirB"), "ag_presences/p1")));
    await assertSucceeds(getDocs(query(collection(await as("dirA"), "ag_presences"), where("clubId", "==", "A"), where("eventId", "==", "ag1"))));
  });
  it("liens courts : créés par le staff du club pour ses propres pages, jamais lisibles par le public", async () => {
    const lien = (o) => Object.assign({ clubId: "A", u: "/tournoi/?t=A__123", le: 1 }, o || {});
    await assertSucceeds(setDoc(doc(await as("dirA"), "liens_courts/K3F9ZA"), lien()));
    await assertFails(setDoc(doc(await as("dirA"), "liens_courts/K3F9ZB"), lien({ u: "/?plateau=B__9" })));      // page d'un autre club
    await assertFails(setDoc(doc(await as("dirB"), "liens_courts/K3F9ZC"), lien()));                           // staff d'un autre club
    await assertFails(setDoc(doc(await as(null), "liens_courts/K3F9ZD"), lien()));                             // public
    await assertFails(setDoc(doc(await as("dirA"), "liens_courts/K3F9ZE"), lien({ u: "https://evil.example/?x=A__1" })));
    await assertFails(setDoc(doc(await as("dirA"), "liens_courts/k3f9z"), lien()));                            // code invalide
    await assertFails(setDoc(doc(await as("dirA"), "liens_courts/K3F9ZF"), lien({ extra: 1 })));
    await assertFails(getDoc(doc(await as(null), "liens_courts/K3F9ZA")));
    await assertFails(getDoc(doc(await as("dirA"), "liens_courts/K3F9ZA")));
    await assertFails(setDoc(doc(await as("dirA"), "liens_courts/K3F9ZA"), lien({ u: "/?evt=A__2" })));         // jamais modifié
  });
  it("code de séance : exigé dès qu'il existe, illisible pour le public, changeable", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { clubId: "A", eventId: "ag1", actif: true, maxPouvoirs: 2 }));
    await assertFails(getDoc(doc(await as(null), "ag_codes/A__ag1")));
    await assertFails(setDoc(doc(await as(null), "ag_codes/A__ag1"), { clubId: "A", eventId: "ag1", code: "111111" }));
    await assertFails(setDoc(doc(await as("dirB"), "ag_codes/A__ag1"), { clubId: "A", eventId: "ag1", code: "111111" }));
    await assertSucceeds(setDoc(doc(await as("dirA"), "ag_codes/A__ag1"), { clubId: "A", eventId: "ag1", code: "482913" }));
    await assertSucceeds(getDoc(doc(await as("dirA"), "ag_codes/A__ag1")));
    await assertFails(setDoc(doc(await as(null), "ag_presences/c0"), pres()));
    await assertFails(setDoc(doc(await as(null), "ag_presences/c1"), pres({ code: "000000" })));
    await assertFails(setDoc(doc(await as(null), "ag_presences/c2"), pres({ code: 482913 })));
    await assertSucceeds(setDoc(doc(await as(null), "ag_presences/c3"), pres({ code: "482913" })));
    await assertSucceeds(setDoc(doc(await as("dirA"), "ag_codes/A__ag1"), { clubId: "A", eventId: "ag1", code: "777777" }));
    await assertFails(setDoc(doc(await as(null), "ag_presences/c4"), pres({ code: "482913" })));
    await assertSucceeds(setDoc(doc(await as(null), "ag_presences/c5"), pres({ code: "777777" })));
  });
  it("PV d'AG : le dirigeant et la secrétaire seuls, qui lit aussi présents et votes", async () => {
    const pv = { eventId: "ag1", type: "pv", blocs: [], retires: [], police: "times", taille: 11, inter: 1.5, le: 1, par: "x" };
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/ag_pv/ag1"), pv));
    await assertSucceeds(setDoc(doc(await as("secretaireA"), "clubs/A/ag_pv/ag1__pj1_0"), { eventId: "ag1", type: "part", data: "data:image/jpeg;base64,AAAA", le: 1 }));
    await assertSucceeds(getDoc(doc(await as("secretaireA"), "clubs/A/ag_pv/ag1")));
    await assertFails(setDoc(doc(await as("dirA"), "clubs/A/ag_pv/ag1"), { ...pv, extra: 1 }));
    for (const u of ["coachA", "parentA", "dirB", null]) {
      await assertFails(getDoc(doc(await as(u), "clubs/A/ag_pv/ag1")));
      await assertFails(setDoc(doc(await as(u), "clubs/A/ag_pv/ag1"), pv));
    }
    await assertSucceeds(getDocs(query(collection(await as("secretaireA"), "ag_presences"), where("clubId", "==", "A"), where("eventId", "==", "ag1"))));
    await assertSucceeds(getDocs(query(collection(await as("secretaireA"), "ag_votes"), where("clubId", "==", "A"), where("eventId", "==", "ag1"))));
    await assertFails(getDocs(query(collection(await as("parentA"), "ag_presences"), where("clubId", "==", "A"), where("eventId", "==", "ag1"))));
    await assertSucceeds(deleteDoc(doc(await as("secretaireA"), "clubs/A/ag_pv/ag1__pj1_0")));
  });
  it("heure de fin : plus de signature après finMs", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { clubId: "A", eventId: "ag1", actif: true, maxPouvoirs: 2, finMs: Date.now() - 60000 }));
    await assertFails(setDoc(doc(await as(null), "ag_presences/f1"), pres()));
    await assertSucceeds(setDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { clubId: "A", eventId: "ag1", actif: true, maxPouvoirs: 2, finMs: Date.now() + 3600000 }));
    await assertSucceeds(setDoc(doc(await as(null), "ag_presences/f2"), pres()));
  });
  it("clôture : plus de signature ni de retrait ; rouvrir laisse une trace", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { clubId: "A", eventId: "ag1", actif: true, maxPouvoirs: 2 }));
    await assertSucceeds(setDoc(doc(await as(null), "ag_presences/k1"), pres()));
    // clôturée ne peut pas rester ouverte
    await assertFails(updateDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { cloture: true, clotureLe: Date.now() }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { actif: false, cloture: true, clotureLe: Date.now() }));
    await assertFails(setDoc(doc(await as(null), "ag_presences/k2"), pres()));
    await assertFails(deleteDoc(doc(await as("dirA"), "ag_presences/k1")));
    await assertFails(updateDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { actif: true }));
    // rouvrir sans trace : refusé ; avec trace : accepté
    await assertFails(updateDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { cloture: false }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { cloture: false, reouvertures: [Date.now()] }));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { actif: true }));
    await assertSucceeds(deleteDoc(doc(await as("dirA"), "ag_presences/k1")));
  });
  it("vote : seulement la résolution ouverte, avec le bon jeton, une seule fois", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { clubId: "A", eventId: "ag1", actif: true, maxPouvoirs: 2 }));
    await assertSucceeds(setDoc(doc(await as(null), "ag_presences/p1"), pres()));
    await assertFails(setDoc(doc(await as(null), "ag_votes/p1__r1"), vote()));
    await assertSucceeds(updateDoc(doc(await as("dirA"), "ag_pages/A__ag1"), { voteOuvert: "r1" }));
    await assertFails(setDoc(doc(await as(null), "ag_votes/p1__r1"), vote({ jeton: "FAUXJETON1" })));
    await assertFails(setDoc(doc(await as(null), "ag_votes/p1__r2"), vote({ resId: "r2" })));
    await assertFails(setDoc(doc(await as(null), "ag_votes/p1__r1"), vote({ choix: "n'importe" })));
    await assertFails(setDoc(doc(await as(null), "ag_votes/autre"), vote()));
    await assertSucceeds(setDoc(doc(await as(null), "ag_votes/p1__r1"), vote()));
    await assertFails(setDoc(doc(await as(null), "ag_votes/p1__r1"), vote({ choix: "contre" })));
    await assertFails(getDoc(doc(await as(null), "ag_votes/p1__r1")));
    await assertSucceeds(getDoc(doc(await as("coachA"), "ag_votes/p1__r1")));
    await assertSucceeds(deleteDoc(doc(await as("dirA"), "ag_presences/p1")));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Galerie et demandes pour rejoindre une équipe (1.79.2)", () => {
  const IMG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQ==";
  const photo = (uid) => ({ uid, url: IMG, caption: "", uploadedBy: "Nadia", ts: serverTimestamp() });
  const req = (uid) => ({ uid, phone: "0612345678", childName: "Léo", teamIds: ["t1"], teamNames: "U11", status: "pending", ts: serverTimestamp() });

  it("galerie : un membre ajoute SA photo, jamais pour un autre ni autre chose qu'une image", async () => {
    const db = await as("parentA");
    await assertSucceeds(addDoc(collection(db, "clubs/A/gallery"), photo("parentA")));
    await assertFails(addDoc(collection(db, "clubs/A/gallery"), photo("parent2A")));
    await assertFails(addDoc(collection(db, "clubs/A/gallery"), { ...photo("parentA"), url: "https://pirate.example/x.png" }));
    await assertFails(addDoc(collection(db, "clubs/A/gallery"), { ...photo("parentA"), pirate: true }));
    await assertFails(addDoc(collection(await as("dirB"), "clubs/A/gallery"), photo("dirB")));
  });
  it("galerie : un membre ne modifie ni ne retire la photo d'un autre ; le staff si", async () => {
    await assertSucceeds(setDoc(doc(await as("parent2A"), "clubs/A/gallery/g1"), photo("parent2A")));
    const db = await as("parentA");
    await assertFails(setDoc(doc(db, "clubs/A/gallery/g1"), { deleted: true }, { merge: true }));
    await assertFails(updateDoc(doc(db, "clubs/A/gallery/g1"), { url: IMG }));
    await assertFails(deleteDoc(doc(db, "clubs/A/gallery/g1")));
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/gallery/g1"), { deleted: true }, { merge: true }));
    await assertSucceeds(deleteDoc(doc(await as("dirA"), "clubs/A/gallery/g1")));
  });
  it("demandes : le parent crée la sienne, ne voit et ne touche que la sienne ; le staff décide", async () => {
    await assertSucceeds(setDoc(doc(await as("parent2A"), "clubs/A/joinRequests/j2"), req("parent2A")));
    const db = await as("parentA");
    await assertSucceeds(setDoc(doc(db, "clubs/A/joinRequests/j1"), req("parentA")));
    await assertFails(addDoc(collection(db, "clubs/A/joinRequests"), req("parent2A")));
    await assertFails(addDoc(collection(db, "clubs/A/joinRequests"), { ...req("parentA"), status: "accepted" }));
    await assertFails(addDoc(collection(db, "clubs/A/joinRequests"), { ...req("parentA"), childName: "x".repeat(60) }));
    await assertSucceeds(getDoc(doc(db, "clubs/A/joinRequests/j1")));
    await assertFails(getDoc(doc(db, "clubs/A/joinRequests/j2")));
    await assertFails(getDocs(collection(db, "clubs/A/joinRequests")));
    await assertFails(updateDoc(doc(db, "clubs/A/joinRequests/j2"), { status: "rejected" }));
    await assertFails(updateDoc(doc(db, "clubs/A/joinRequests/j1"), { status: "accepted" }));
    await assertFails(deleteDoc(doc(db, "clubs/A/joinRequests/j2")));
    await assertSucceeds(getDocs(collection(await as("coachA"), "clubs/A/joinRequests")));
    await assertSucceeds(updateDoc(doc(await as("coachA"), "clubs/A/joinRequests/j1"), { status: "accepted" }));
  });
});

// ── Packs et accès limité : le serveur refuse ce que l'appli refuse déjà ─────
describe("Packs côté serveur (2.18.3)", () => {
  const ecrit = async (club, chemin, d) => setDoc(doc(await as("dir" + club), "clubs/" + club + "/" + chemin), d);
  const page = (c, plus) => ({ clubId: c, eventId: "e9", actif: true, nb: 0, tarifs: [{ nom: "Adulte", prix: 5 }], ...plus });

  it("accès limité (pack limité, gel, essai fini) : consultation seule, sauf les licences", async () => {
    for (const c of ["L", "G", "E"]) {
      for (const col of ["teams", "events", "championnats", "equipes3x3", "evaluations", "match_stats", "stats_joueurs", "annuaire", "inventaire", "sponsors", "sponsor_formules"])
        await assertFails(ecrit(c, col + "/x1", { id: "x1", nom: "Test" }));
    }
    // Sans réglage de la plateforme, les licences restent ouvertes.
    for (const c of ["G", "E"]) for (const col of ["licences", "players", "roster"]) await assertSucceeds(ecrit(c, col + "/x1", { id: "x1", nom: "Test" }));
    await assertFails(ecrit("L", "licences/x1", { id: "x1" })); // modulesLimites du club L : rien d'ouvert
  });
  it("accès limité : on lit et on supprime toujours ses données", async () => {
    await (await getEnv()).withSecurityRulesDisabled((x) => setDoc(doc(x.firestore(), "clubs/E/teams/t1"), { id: "t1" }));
    const db = await as("dirE");
    await assertSucceeds(getDoc(doc(db, "clubs/E/teams/t1")));
    await assertSucceeds(deleteDoc(doc(db, "clubs/E/teams/t1")));
  });
  it("club qui paie, essai en cours, essai fini depuis moins d'un jour : rien n'est bloqué", async () => {
    for (const c of ["A", "T", "M"]) {
      for (const col of ["teams", "events", "licences", "players", "match_stats", "inventaire", "sponsors", "factures", "comptabilite", "budgetPrev", "compta_reglages", "facturation_compteur"])
        await assertSucceeds(ecrit(c, col + "/x1", { id: "x1", nom: "Test" }));
      await assertSucceeds(setDoc(doc(await as("dir" + c), "evt_pages/" + c + "__e9"), page(c, { parJour: true, helloasso: "https://www.helloasso.com/x", tarifs: [1, 2, 3] })));
    }
  });
  it("Standard : le quotidien marche, la compta visible, les factures et le budget sont refusés", async () => {
    for (const col of ["teams", "events", "licences", "players", "roster", "championnats", "match_stats", "inventaire", "sponsors", "sponsor_formules"])
      await assertSucceeds(ecrit("B", col + "/x1", { id: "x1", nom: "Test" }));
    for (const col of ["factures", "budgetPrev", "compta_reglages", "facturation_compteur"]) await assertFails(ecrit("B", col + "/x1", { id: "x1" }));
    await assertFails(ecrit("B", "comptabilite/c1", { id: "c1", montant: 10 }));
    await assertSucceeds(ecrit("B", "comptabilite/c2", { id: "c2", montant: 10, horsPremium: true }));
    await assertFails(updateDoc(doc(await as("dirB"), "clubs/B/comptabilite/c2"), { horsPremium: false }));
    await assertSucceeds(updateDoc(doc(await as("dirB"), "clubs/B/comptabilite/c2"), { montant: 12 }));
  });
  it("Standard : lignes d'avant le changement de pack corrigées et supprimées sans blocage", async () => {
    await (await getEnv()).withSecurityRulesDisabled((x) => setDoc(doc(x.firestore(), "clubs/B/comptabilite/v1"), { id: "v1", montant: 5 }));
    const db = await as("dirB");
    await assertSucceeds(setDoc(doc(db, "clubs/B/comptabilite/v1"), { id: "v1", montant: 6, piece: "2026-1" }));
    await assertSucceeds(deleteDoc(doc(db, "clubs/B/comptabilite/v1")));
  });
  it("Standard : billetterie simple oui ; jours au choix, HelloAsso et 3 tarifs non", async () => {
    const db = await as("dirB"), r = doc(db, "evt_pages/B__e9");
    await assertFails(setDoc(r, page("B", { parJour: true })));
    await assertFails(setDoc(r, page("B", { helloasso: "https://www.helloasso.com/x" })));
    await assertFails(setDoc(r, page("B", { tarifs: [1, 2, 3] })));
    await assertSucceeds(setDoc(r, page("B", { helloasso: "", parJour: false })));
    await assertFails(updateDoc(r, { parJour: true }));
    await assertSucceeds(updateDoc(r, { actif: false }));
    // Page réglée du temps du Premium : elle reste modifiable telle quelle.
    await (await getEnv()).withSecurityRulesDisabled((x) => setDoc(doc(x.firestore(), "evt_pages/B__e10"), { ...page("B", { parJour: true, tarifs: [1, 2, 3], helloasso: "https://www.helloasso.com/x" }), eventId: "e10" }));
    await assertSucceeds(updateDoc(doc(db, "evt_pages/B__e10"), { actif: false }));
  });
  it("Standard : pas de Jour J du tournoi", async () => {
    const m = (c) => ({ clubId: c, eventId: "t9", matchId: "m1", statut: "prevu", sa: 0, sb: 0 });
    await assertFails(setDoc(doc(await as("dirB"), "trn_matchs/ABCDEF"), m("B")));
    await assertSucceeds(setDoc(doc(await as("dirA"), "trn_matchs/ABCDEG"), m("A")));
    const pin = (c) => ({ clubId: c, eventId: "t9", pin: "1234", actif: true, le: Date.now() });
    await assertFails(setDoc(doc(await as("dirB"), "trn_pins/B__t9"), pin("B")));
  });
  it("limite de licences atteinte : plus de nouveau joueur cette saison, le reste continue", async () => {
    await (await getEnv()).withSecurityRulesDisabled((x) => Promise.all([updateDoc(doc(x.firestore(), "clubs/B"), { licencesPlein: "2026-2027" }), setDoc(doc(x.firestore(), "clubs/B/licences/l1"), { id: "l1", saison: "2026-2027" })]));
    await assertFails(ecrit("B", "licences/n1", { id: "n1", saison: "2026-2027" }));
    await assertFails(ecrit("B", "licences/n2", { id: "n2" }));
    await assertSucceeds(ecrit("B", "licences/n3", { id: "n3", saison: "2026-2027", role: "coach" }));
    await assertSucceeds(ecrit("B", "licences/n4", { id: "n4", saison: "2027-2028" }));
    await assertSucceeds(ecrit("B", "licences/l1", { id: "l1", saison: "2026-2027", statut: "validee" }));
    await assertFails(updateDoc(doc(await as("dirB"), "clubs/B"), { licencesPlein: "" }));
  });
  it("gel : ni faux gel passé, ni gel trop long, ni historique réécrit", async () => {
    const now = Date.now(), J = 86400000, r = doc(await as("dirA"), "clubs/A");
    const g = (debut, fin) => ({ debut, fin, mois: 1, par: "dirA" });
    await assertFails(updateDoc(r, { aboGels: [g(now - 60 * J, now + 30 * J)], aboGelFin: now + 30 * J }));
    await assertFails(updateDoc(r, { aboGels: [g(now, now + 200 * J)], aboGelFin: now + 200 * J }));
    await assertFails(updateDoc(r, { aboGels: [g(now, now + 30 * J)], aboGelFin: 0 }));
    await assertFails(updateDoc(r, { aboGels: [g(now, now + 30 * J), g(now, now + 30 * J)], aboGelFin: now + 30 * J }));
    await assertFails(updateDoc(r, { aboGelFin: now + 30 * J }));
    await assertSucceeds(updateDoc(r, { aboGels: [g(now, now + 30 * J)], aboGelFin: now + 30 * J }));
    await assertFails(updateDoc(r, { aboGelFin: 0 }));
    await assertFails(updateDoc(r, { aboGels: [], aboGelFin: 0 }));
    await assertSucceeds(updateDoc(r, { aboGels: [{ ...g(now, now + 30 * J), relanceLe: now }], aboGelFin: 0 }));
    // Deuxième gel : le premier ne bouge plus.
    await assertFails(updateDoc(r, { aboGels: [{ ...g(now, now + 60 * J), relanceLe: now }, g(now, now + 30 * J)], aboGelFin: now + 30 * J }));
    await assertSucceeds(updateDoc(r, { aboGels: [{ ...g(now, now + 30 * J), relanceLe: now }, g(now, now + 30 * J)], aboGelFin: now + 30 * J }));
  });
  it("indépendant : en Standard, les pass oui ; paiements suivis et reçus non", async () => {
    await (await getEnv()).withSecurityRulesDisabled((x) => updateDoc(doc(x.firestore(), "clubs/I"), { plan: "standard" }));
    const db = await as("dirI"), l = (plus) => ({ type: "seance", uid: "cliI", compte: "cliI", date: "2026-10-20", montant: 20, statut: "du", libelle: "Séance", ...plus });
    await assertFails(setDoc(doc(db, "clubs/I/indep_lignes/z1"), l()));
    await assertSucceeds(setDoc(doc(db, "clubs/I/indep_lignes/z2"), l({ montant: 0, statut: "pass" })));
    await assertSucceeds(setDoc(doc(db, "clubs/I/indep_lignes/z3"), l({ type: "pass", statut: "paye", mode: "", datePaiement: "2026-10-20", usages: [] })));
    await assertSucceeds(updateDoc(doc(db, "clubs/I/indep_lignes/z3"), { usages: ["cr1_2026-10-20"] }));
    await assertFails(updateDoc(doc(db, "clubs/I/indep_lignes/z3"), { recuNum: "2026-001" }));
  });
});

describe("Messages programmés", () => {
  const dans = (min) => Timestamp.fromMillis(Date.now() + min * 60000);
  const prog = (uid, plus) => ({ senderUid: uid, pseudo: "P", text: "Rappel", envoiAt: dans(60), ...plus });
  it("on programme pour soi, 15 minutes à l'avance ; personne d'autre ne lit", async () => {
    const db = await as("parentA"), col = "clubs/A/dms/dirA__parentA/programmes";
    await assertSucceeds(setDoc(doc(db, col, "p1"), prog("parentA")));
    await assertFails(setDoc(doc(db, col, "p2"), prog("dirA")));
    await assertFails(setDoc(doc(db, col, "p3"), prog("parentA", { envoiAt: dans(5) })));
    await assertFails(setDoc(doc(db, col, "p4"), prog("parentA", { ts: Timestamp.now() })));
    await assertSucceeds(getDocs(query(collection(db, col), where("senderUid", "==", "parentA"))));
    await assertFails(getDoc(doc(await as("dirA"), col, "p1")));
    await assertSucceeds(updateDoc(doc(db, col, "p1"), { envoiAt: dans(120), text: "Autre" }));
    await assertFails(updateDoc(doc(db, col, "p1"), { envoiAt: dans(2) }));
    await assertFails(updateDoc(doc(db, col, "p1"), { senderUid: "dirA" }));
    await assertFails(setDoc(doc(await as("coachA"), col, "p5"), prog("coachA")));
    await assertSucceeds(deleteDoc(doc(db, col, "p1")));
  });
  it("canal : mêmes droits que pour écrire ; la file d'envoi est fermée", async () => {
    await assertSucceeds(setDoc(doc(await as("parentA"), "clubs/A/channels/general/programmes/q1"), prog("parentA")));
    await assertFails(setDoc(doc(await as("dirB"), "clubs/A/channels/general/programmes/q2"), prog("dirB")));
    await assertFails(getDoc(doc(await as("dirA"), "messages_programmes/x")));
    await assertFails(setDoc(doc(await as("dirA"), "messages_programmes/x"), { envoiAt: dans(1) }));
  });
});

// ───────────────────────────────────────────────────────────────
describe("Carte joueur (cartes, cartes_ffbb)", () => {
  const rattacher = async () => (await getEnv()).withSecurityRulesDisabled(async (ctx) => {
    await updateDoc(doc(ctx.firestore(), "users/parentA"), { linkedPlayerIds: ["p1"] });
  });
  const photo = "data:image/jpeg;base64,AAAA";
  it("le parent rattaché complète et lit la carte de SON enfant seulement", async () => {
    await rattacher();
    const db = await as("parentA");
    await assertSucceeds(setDoc(doc(db, "clubs/A/cartes/p1"), { photo, num: "BC123", naissance: "2014-03-02", maj: 1 }));
    await assertSucceeds(setDoc(doc(db, "clubs/A/cartes/p1"), { ffbb: "pdf", maj: 2 }, { merge: true }));
    await assertSucceeds(setDoc(doc(db, "clubs/A/cartes_ffbb/p1"), { data: "data:application/pdf;base64,AAAA", maj: 1 }));
    await assertSucceeds(getDoc(doc(db, "clubs/A/cartes/p1")));
    await assertSucceeds(getDoc(doc(db, "clubs/A/cartes_ffbb/p1")));
    await assertFails(getDoc(doc(db, "clubs/A/cartes/p2")));
    await assertFails(setDoc(doc(db, "clubs/A/cartes/p2"), { num: "X", maj: 1 }));
    await assertFails(getDoc(doc(db, "clubs/A/cartes_ffbb/p2")));
  });
  it("refuse un champ inconnu, une photo qui n'est pas une image et un document d'un autre type", async () => {
    await rattacher();
    const db = await as("parentA");
    await assertFails(setDoc(doc(db, "clubs/A/cartes/p1"), { licence: "ok" }));
    await assertFails(setDoc(doc(db, "clubs/A/cartes/p1"), { photo: "https://exemple.fr/x.jpg" }));
    await assertFails(setDoc(doc(db, "clubs/A/cartes_ffbb/p1"), { data: "data:text/html;base64,AAAA" }));
  });
  it("le staff lit et complète ; un parent non rattaché, un autre club et un visiteur ne voient rien", async () => {
    await assertSucceeds(setDoc(doc(await as("coachA"), "clubs/A/cartes/p1"), { photo, maj: 1 }));
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/cartes/p1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/cartes/p1")));
    await assertFails(getDoc(doc(await as("dirB"), "clubs/A/cartes/p1")));
    await assertFails(getDoc(doc(await as(null), "clubs/A/cartes/p1")));
  });
});

describe("facture de licence", () => {
  const fac = { playerId: "p1", saison: "2026-2027", montant: 150, payee: false };
  it("le staff publie, le parent lit la facture de SON enfant seulement et n'écrit rien", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/factures_lic/l1"), fac));
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/factures_lic/l2"), { ...fac, playerId: "p2" }));
    await assertSucceeds(getDoc(doc(await as("parentA"), "clubs/A/factures_lic/l1")));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/factures_lic/l2")));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/factures_lic/l1"), { ...fac, payee: true }));
  });
  it("la facture porte le destinataire", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/factures_lic/l1"), { ...fac, dest: { nom: "Famille Test", adresse: "", mail: "" } }));
  });
  it("pas de signature sur une facture non payée", async () => {
    await assertFails(setDoc(doc(await as("dirA"), "clubs/A/factures_lic/l1"), { ...fac, sig: { img: "", cachet: "" } }));
  });
});

describe("Page du club et demandes de partenariat", () => {
  const demande = () => ({ entreprise: "Garage Dupont", nom: "Jean Dupont", tel: "0612345678", offre: "Or", message: "", statut: "nouvelle", at: serverTimestamp() });
  const ouvrir = async (data) => (await getEnv()).withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), "club_pages", "A"), data); });
  it("seul le dirigeant écrit la page, tout le monde la lit par son lien", async () => {
    await assertSucceeds(setDoc(doc(await as("dirA"), "club_pages", "A"), { actif: true, partenaires: true }));
    await assertSucceeds(getDoc(doc(await as(null), "club_pages", "A")));
    await assertFails(setDoc(doc(await as("coachA"), "club_pages", "A"), { actif: true }));
    await assertFails(setDoc(doc(await as(null), "club_pages", "A"), { actif: true }));
  });
  it("affiches : le dirigeant seul les écrit, le public les lit quand la page est ouverte", async () => {
    const ref = async (qui, id = "a1") => doc(await as(qui), "club_pages", "A", "affiches", id);
    const bonne = { img: "data:image/jpeg;base64,/9j/AAAA", at: 1 };
    await ouvrir({ actif: true });
    await assertSucceeds(setDoc(await ref("dirA"), bonne));
    await assertFails(setDoc(await ref("coachA"), bonne));
    await assertFails(setDoc(await ref(null), bonne));
    await assertFails(setDoc(await ref("dirA", "a7"), bonne));
    await assertFails(setDoc(await ref("dirA"), { ...bonne, img: "data:image/svg+xml;base64,AAAA" }));
    await assertFails(setDoc(await ref("dirA"), { ...bonne, nom: "x" }));
    await assertSucceeds(getDoc(await ref(null)));
    await ouvrir({ actif: false });
    await assertFails(getDoc(await ref(null)));
  });
  it("un visiteur dépose une demande quand le club la propose, et ne peut pas la relire", async () => {
    await ouvrir({ actif: true, partenaires: true });
    const db = await as(null);
    await assertSucceeds(addDoc(collection(db, "clubs", "A", "demandes_partenaire"), demande()));
    await assertFails(addDoc(collection(db, "clubs", "A", "demandes_partenaire"), { ...demande(), statut: "actif" }));
    await assertFails(addDoc(collection(db, "clubs", "A", "demandes_partenaire"), { ...demande(), tel: "abc" }));
    await assertFails(addDoc(collection(db, "clubs", "A", "demandes_partenaire"), { ...demande(), montant: 5 }));
    await assertFails(getDocs(collection(db, "clubs", "A", "demandes_partenaire")));
    await assertSucceeds(getDocs(collection(await as("dirA"), "clubs", "A", "demandes_partenaire")));
    await assertFails(getDocs(collection(await as("parentA"), "clubs", "A", "demandes_partenaire")));
  });
  it("pas de demande si la page est fermée ou sans « Devenir partenaire »", async () => {
    await ouvrir({ actif: true, partenaires: false });
    await assertFails(addDoc(collection(await as(null), "clubs", "A", "demandes_partenaire"), demande()));
    await ouvrir({ actif: false, partenaires: true });
    await assertFails(addDoc(collection(await as(null), "clubs", "A", "demandes_partenaire"), demande()));
  });
});

describe("Signalement d'un message", () => {
  it("un membre envoie la référence seule, sous son nom ; seul le dirigeant lit", async () => {
    const s = { convId: "c1", prive: false, msgId: "m1", motif: "", par: "parentA", at: serverTimestamp() };
    await assertSucceeds(setDoc(doc(await as("parentA"), "clubs/A/signalements/m1_parentA"), s));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/signalements/m2_parentA"), { ...s, msgId: "m2", texte: "faux" }));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/signalements/m3_dirA"), { ...s, msgId: "m3", par: "dirA" }));
    await assertFails(getDoc(doc(await as("coachA"), "clubs/A/signalements/m1_parentA")));
    await assertSucceeds(getDoc(doc(await as("dirA"), "clubs/A/signalements/m1_parentA")));
  });
});
describe("Rappel de cotisation", () => {
  it("envoi demandé par le dirigeant (ou accès Licences), jamais par les familles ni le coach seul", async () => {
    const r = { type: "cotisation", items: [{ playerId: "1", prenom: "Lina", reste: 45 }], comment: "", par: "dirA", at: serverTimestamp() };
    await assertSucceeds(setDoc(doc(await as("dirA"), "clubs/A/rappels/r1"), r));
    await assertFails(setDoc(doc(await as("parentA"), "clubs/A/rappels/r2"), { ...r, par: "parentA" }));
    await assertFails(setDoc(doc(await as("coachA"), "clubs/A/rappels/r3"), { ...r, par: "coachA" }));
    await assertFails(setDoc(doc(await as("dirA"), "clubs/A/rappels/r4"), { ...r, envoyes: 3 }));
    await assertFails(getDoc(doc(await as("parentA"), "clubs/A/rappels/r1")));
  });
});

describe("Clé HelloAsso d'un club", () => {
  it("n'est lisible ni modifiable par personne, dirigeant compris", async () => {
    for (const qui of ["dirA", null]) {
      const db = await as(qui);
      await assertFails(getDoc(doc(db, "helloasso_cles/A")));
      await assertFails(setDoc(doc(db, "helloasso_cles/A"), { secret: "x" }));
    }
  });
});

describe("Participation demandée par un joueur, confirmée par le parent", () => {
  const d = (uid, statut) => ({ playerId: "p1", eventId: "e1", uid, prenom: "Emma", statut, at: 1 });
  const famille = (uid, roles) => (async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), "users/" + uid), { clubId: "A", roles, linkedPlayerIds: ["p1"] });
    });
    return as(uid);
  })();
  it("l'enfant demande, ne peut ni refuser ni s'autoriser ; le parent répond", async () => {
    const enfant = await famille("joueurA", ["joueur"]);
    await assertFails(setDoc(doc(enfant, "clubs/A/participations/p2__e1"), { ...d("joueurA", "attente"), playerId: "p2" }));
    await assertFails(setDoc(doc(enfant, "clubs/A/participations/p1__e1"), d("joueurA", "refusee")));
    await assertSucceeds(setDoc(doc(enfant, "clubs/A/participations/p1__e1"), d("joueurA", "attente")));
    await assertFails(deleteDoc(doc(enfant, "clubs/A/participations/p1__e1")));
    await assertFails(setDoc(doc(enfant, "clubs/A/autorisations/p1"), { seul: true, tel: "0600000000", par: "joueurA" }));
    const parent = await famille("parentA", ["parent"]);
    await assertSucceeds(getDoc(doc(parent, "clubs/A/participations/p1__e1")));
    await assertSucceeds(updateDoc(doc(parent, "clubs/A/participations/p1__e1"), { statut: "refusee" }));
    await assertSucceeds(setDoc(doc(parent, "clubs/A/autorisations/p1"), { seul: true, tel: "0600000000", par: "parentA" }));
    await assertSucceeds(getDoc(doc(enfant, "clubs/A/autorisations/p1")));
    await assertSucceeds(deleteDoc(doc(parent, "clubs/A/participations/p1__e1")));
  });
});

describe("Bureau : tâches et réunion", () => {
  it("dirigeant et membres du bureau seulement", async () => {
    await (await getEnv()).withSecurityRulesDisabled(async (c) => {
      await setDoc(doc(c.firestore(), "users/burA"), { clubId: "A", roles: ["bureau"] });
    });
    for (const u of ["dirA", "burA"]) {
      await assertSucceeds(setDoc(doc(await as(u), "clubs/A/bureau_taches/t_" + u), { titre: "x", fait: false }));
      await assertSucceeds(setDoc(doc(await as(u), "clubs/A/bureau_reunions/prochaine"), { titre: "r", date: "2027-01-05" }));
    }
    for (const u of ["parentA", "joueurA", "coachA", "dirB", null]) await assertFails(getDoc(doc(await as(u), "clubs/A/bureau_taches/t_dirA")));
    await (await getEnv()).withSecurityRulesDisabled((c) => setDoc(doc(c.firestore(), "clubs/A/bureau_chiffres/accueil"), { attente: 2 }));
    await assertSucceeds(getDoc(doc(await as("secretaireA"), "clubs/A/bureau_chiffres/accueil")));
    for (const u of ["parentA", "coachA", "dirB", null]) await assertFails(getDoc(doc(await as(u), "clubs/A/bureau_chiffres/accueil")));
    await assertFails(setDoc(doc(await as("secretaireA"), "clubs/A/bureau_chiffres/accueil"), { attente: 0 }));
  });
});

describe("Parent sans enfant rattaché", () => {
  it("ne lit ni effectif, ni équipes, ni événements ; un numéro ou un compte rattaché rouvre", async () => {
    const poser = async (data) => (await getEnv()).withSecurityRulesDisabled(async (c) => { await setDoc(doc(c.firestore(), "users/seulA"), { clubId: "A", ...data }); });
    await poser({ roles: ["parent"], phone: "0699999999" });
    for (const col of ["roster", "teams", "events"]) await assertFails(getDocs(collection(await as("seulA"), "clubs/A/" + col)));
    await poser({ roles: ["parent"], linkedPlayerIds: ["p1"] });
    await assertSucceeds(getDocs(collection(await as("seulA"), "clubs/A/teams")));
    await poser({ roles: ["parent"], phone: "0611111111" });
    await assertSucceeds(getDocs(collection(await as("seulA"), "clubs/A/events")));
    await poser({ roles: ["parent", "benevole"] });
    await assertSucceeds(getDocs(collection(await as("seulA"), "clubs/A/events")));
  });
});

describe("Secrétaire : ses modules d'office, pas la compta", () => {
  it("lit les licences ; compta, sponsors et inventaire restent fermés sans la case", async () => {
    const sec = await as("secretaireA");
    await assertSucceeds(getDocs(collection(sec, "clubs/A/licences")));
    await assertFails(getDocs(collection(sec, "clubs/A/comptabilite")));
    await assertFails(getDocs(collection(sec, "clubs/A/sponsors")));
    await assertFails(setDoc(doc(sec, "clubs/A/inventaire/i9"), { id: "i9", nom: "Ballon" }));
  });
});
