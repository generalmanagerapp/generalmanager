// « Toutes les rubriques » et « Analyse » (js/03f-rubriques.js) : favoris et calcul des graphes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const c = charger(["js/03f-rubriques.js"], {});
const j = (x) => JSON.parse(JSON.stringify(x));
const ex = { cle: "2026", debut: "2026-09-01", fin: "2027-08-31", label: "2026-2027" };
const L = [
  { date: "2026-09-10", type: "depense", montant: 100, categorie: "Matériel" }, { date: "2026-09-20", type: "recette", montant: 250.5, categorie: "Dons" },
  { date: "2026-10-02", type: "depense", montant: "300", categorie: "Location salle" }, { date: "2026-10-03", type: "depense", montant: 20 },
  { date: "2026-08-31", type: "depense", montant: 999, categorie: "Matériel" }, { type: "depense", montant: 5 }];
test("les 12 mois de l'exercice, saison ou année civile", () => {
  const m = j(c.anaMois(ex)); assert.equal(m.length, 12); assert.deepEqual([m[0], m[4], m[11]], ["2026-09", "2027-01", "2027-08"]);
  assert.equal(c.anaMois({ debut: "2026-01-01", fin: "2026-12-31" }).length, 12);
});
test("dépenses : total, par mois, par catégorie, hors exercice exclu", () => {
  const r = j(c.anaCalcul(L, ex, { type: "depense" }));
  assert.equal(r.total, 420); assert.deepEqual(r.mois.slice(0, 3).map((x) => x.v), [100, 320, 0]);
  assert.deepEqual(r.cats.map((x) => x.nom), ["Location salle", "Matériel", "Autre"]);
});
test("un mois et une catégorie choisis filtrent les mouvements", () => {
  const r = j(c.anaCalcul(L, ex, { type: "depense", mois: "2026-10", cat: "Autre" }));
  assert.equal(r.total, 20); assert.equal(r.lignes.length, 1); assert.equal(r.cats.length, 2);
});
test("résultat : recettes moins dépenses, mois négatif compris", () => {
  const r = j(c.anaCalcul(L, ex, { type: "resultat" })); assert.equal(r.total, -169.5); assert.deepEqual(r.mois.slice(0, 2).map((x) => x.v), [150.5, -320]);
});
test("favoris : ajouter, retirer, 8 au plus", () => {
  assert.deepEqual(j(c.rubFavoriBascule(["a"], "b")), ["a", "b"]); assert.deepEqual(j(c.rubFavoriBascule(["a", "b"], "a")), ["b"]);
  assert.equal(c.rubFavoriBascule(["1", "2", "3", "4", "5", "6", "7", "8"], "9"), null);
});
test("coach, parent, bureau : tout est épinglé au départ, sans limite, une liste par profil", () => {
  const p = charger(["js/03f-rubriques.js"], {});
  const menu = ["c-accueil", "a", "b", "d", "e", "f", "g", "h", "i", "k", "c-parametres"].map((id) => ({ id }));
  p.gmDeskPerso = () => menu; p.gmDeskPied = (x) => /-parametres$/.test(x.id); p.gmDeskVisibleDroits = () => true;
  p.localStorage.setItem("asmb_profile", "coach"); p.localStorage.setItem("gm_rub_fav", '["licences"]');
  assert.equal(p.rubCle(), "gm_rub_fav_coach"); assert.equal(p.rubFavoris().length, 11);
  assert.equal(p.rubListe().length, 9); assert.equal(p.rubListe(true)[0].id, "c-accueil");
  assert.equal(p.rubFavoriBascule(menu.slice(0, 9).map((x) => x.id), "k", true).length, 10);
  p.localStorage.setItem("gm_rub_fav_coach", '["a"]'); assert.deepEqual(j(p.rubFavoris()), ["a"]);
});
