// Affiche : les catégories ont leur case, le lieu et les horaires se saisissent, les images sont bornées.
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const g = charger(["js/14e-tournoi.js", "js/14d-affiche.js"], { fsWriteCollection() {} });
const trn = { id: "1", type: "tournoi", titre: "T", trn: { equipes: [{ id: "a", nom: "A", cat: "U18 F" }] } };
const contenu = (e, maj) => { const st = g.afReglagesDefaut(e); maj && maj(st); return g.afContenu(e, st, null, { interv: [], sponsors: [], fichiers: [{}] }); };

test("catégories : la case décochée les retire, sans dépendre du texte libre", () => {
  assert.match(contenu(trn).texte, /Catégories : U18 F/);
  assert.match(contenu(trn, (st) => { st.show.texte = false; }).texte, /Catégories/);
  assert.equal(contenu(trn, (st) => { st.show.categories = false; }).texte, "");
});

test("lieu et horaires : la saisie de l'affiche remplace celle de l'événement", () => {
  const e = { ...trn, lieu: "Gymnase A", heure: "9h" };
  assert.equal(contenu(e).lieu, "Gymnase A");
  const c = contenu(e, (st) => { st.lieu = "Salle B"; st.horaires = "10h - 12h"; });
  assert.equal(c.lieu, "Salle B");
  assert.equal(c.horaires, "10h - 12h");
});

test("images ajoutées : 3 au maximum, images intégrées seulement", () => {
  const src = "data:image/png;base64,AAAA";
  const l = g.afFichiersNet([{ src: "https://exemple.fr/x.png" }, { src, x: 5, s: 9 }, { src }, { src }, { src }]);
  assert.equal(l.length, 3);
  assert.equal(l[0].s, 1);
  assert.equal(l[0].x, 0);
  const e = { ...trn, affiche: { fichiers: [{ src, x: 0.1, y: 0.2, s: 0.3 }] } };
  assert.equal(contenu(e).fichiers.length, 1);
  assert.equal(contenu(e, (st) => { st.show.fichiers = false; }).fichiers.length, 0);
});
