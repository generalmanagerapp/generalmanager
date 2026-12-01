// Icônes en trait (js/03c-icones.js) : découpe d'un texte en morceaux texte / emoji remplaçable.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/03c-icones.js"], {});

describe("Icônes en trait", () => {
  it("rien à remplacer : null", () => {
    assert.equal(c.gmIcSegments("Bonjour tout le monde"), null);
    assert.equal(c.gmIcSegments(""), null);
  });
  it("un emoji connu devient une icône, le texte autour reste", () => {
    const s = c.gmIcSegments("🔒 Accès limité");
    assert.equal(s.length, 2);
    assert.equal(s[0].i, "lock");
    assert.equal(s[0].e, "🔒");
    assert.equal(s[1].t, " Accès limité");
  });
  it("variante ❤️ (avec sélecteur) et couleur de peau 👍🏼 : un seul morceau", () => {
    assert.equal(c.gmIcSegments("❤️").length, 1);
    assert.equal(c.gmIcSegments("👍🏼").length, 1);
    assert.equal(c.gmIcSegments("👍🏼")[0].i, "thumb-up");
  });
  it("famille 👨‍👩‍👧 : un seul groupe", () => {
    const s = c.gmIcSegments("👨‍👩‍👧");
    assert.equal(s.length, 1);
    assert.equal(s[0].i, "users-group");
  });
  it("le ballon est plein, les réactions rieuses restent des emojis", () => {
    assert.equal(c.gmIcSegments("🏀")[0].i, "ball-plein");
    assert.equal(c.gmIcSegments("😂 🙏 🔥"), null);
  });
  it("plusieurs emojis dans une phrase, dans l'ordre", () => {
    const s = c.gmIcSegments("✅ Payé · ❌ Non · 📅 Demain");
    assert.equal(JSON.stringify(s.filter((x) => x.i).map((x) => x.i)), JSON.stringify(["circle-check", "circle-x", "calendar-event"]));
  });
  it("chaque emoji de la carte a un dessin", () => {
    for (const e of ["✓", "✕", "📄", "📷", "🔔", "⚠", "📍", "⚙", "🏆", "🎉", "🧾", "🛒", "🚀", "🟣", "⬜"]) {
      const s = c.gmIcSegments(e);
      assert.ok(s && s[0].i, e);
      assert.ok(c.gmIcSvg(s[0].i, s[0].c).includes("<svg"), e);
    }
  });
});
