// Règles affichées aux joueurs d'un stop 3x3 Series (js/17h).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const c = charger(["js/17h-regles-3x3.js"], {});
const S = { bareme: { part: 1, p1: 10, p2: 7, p3: 5, p4: 3, manque: 0 }, entree: 2, recompense: "<img src=x>" };

describe("Règles 3x3 Series", () => {
  it("les points suivent le barème, avec l'exemple", () => {
    const h = c.serie3x3ReglesHtml(S);
    assert.match(h, /1re place<\/td><td[^>]*>11</);
    assert.match(h, /= <b>17 points<\/b>/);
    assert.match(h, /jusqu&#39;au stop 2/);
  });
  it("panier en or pour 3x3 Series, 2 points dans le règlement officiel", () => {
    const h = c.serie3x3ReglesHtml(S);
    assert.match(h, /Panier en or/);
    assert.match(h, /la première équipe qui marque 2 points gagne/);
  });
  it("les deux concours, avec leurs points", () => {
    assert.match(c.serie3x3ReglesHtml(S), /Vainqueur : \+2 points à son équipe\. Finaliste : \+1 point\./);
    assert.doesNotMatch(c.serie3x3ReglesHtml({ bareme: { ...S.bareme, cv: 0, cf: 0 } }), /Les 2 concours/);
  });
  it("le texte saisi par le club est échappé", () => {
    assert.doesNotMatch(c.serie3x3ReglesHtml(S), /<img/);
  });
  it("sans texte du club, un stop exige quand même l'engagement ; un tournoi classique non", () => {
    assert.equal(c.serieReglementPublie("", S), c.SERIE_REGL_PHRASE);
    assert.equal(c.serieReglementPublie("Mon texte", S), "Mon texte");
    assert.equal(c.serieReglementPublie("", null), "");
    assert.equal(c.serie3x3ReglesHtml(null), "");
  });
});

describe("3x3 Series : durée réglable et retards", () => {
  const S2 = { bareme: { part: 1, p1: 10, p2: 7, p3: 5, p4: 3, manque: 0 } };
  it("reprend la durée réglée pour le tournoi, 10 minutes par défaut", () => {
    assert.match(c.serie3x3ReglesHtml({ ...S2, duree: "8" }), /8 minutes, chrono qui tourne/);
    assert.match(c.serie3x3ReglesHtml(S2), /10 minutes, chrono qui tourne/);
    assert.doesNotMatch(c.serie3x3ReglesHtml({ ...S2, duree: "<img>" }), /<img/);
  });
  it("annonce le forfait en cas de retard", () => {
    assert.match(c.serie3x3ReglesHtml(S2), /Soyez à l.heure[\s\S]*perdu par forfait/);
  });
});
