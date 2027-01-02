// Clair ou sombre automatique (js/18g) : soleil, heures choisies, téléphone.
import { test } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";
const app = () => charger(["js/18g-clair-sombre.js"]);
const PARIS = { lat: 48.8566, lon: 2.3522 };
const min = (iso) => Date.parse(iso) / 60000;

test("coucher et lever du soleil justes à 3 minutes près (Paris, été et hiver)", () => {
  const c = app();
  const coucherEte = c.soleilProchain(Date.parse("2026-06-21T12:00:00Z"), PARIS) / 60000; // 21h58 à Paris
  assert.ok(Math.abs(coucherEte - min("2026-06-21T19:58:00Z")) <= 3, new Date(coucherEte * 60000).toISOString());
  const coucherHiver = c.soleilProchain(Date.parse("2026-12-21T12:00:00Z"), PARIS) / 60000; // 16h56
  assert.ok(Math.abs(coucherHiver - min("2026-12-21T15:56:00Z")) <= 3, new Date(coucherHiver * 60000).toISOString());
  const lever = c.soleilProchain(Date.parse("2026-12-21T00:00:00Z"), PARIS) / 60000; // 8h41
  assert.ok(Math.abs(lever - min("2026-12-21T07:41:00Z")) <= 3, new Date(lever * 60000).toISOString());
});
test("heures choisies, minuit compris", () => {
  const c = app();
  assert.equal(c.heureEntre("23:10", "20:00", "07:00"), true); assert.equal(c.heureEntre("06:59", "20:00", "07:00"), true);
  assert.equal(c.heureEntre("07:00", "20:00", "07:00"), false); assert.equal(c.heureEntre("14:00", "13:00", "15:00"), true);
  assert.equal(c.heureEntre("14:00", "08:00", "08:00"), false);
});
test("rien choisi : le mode fixe d'avant ; réglage abîmé : ignoré", () => {
  const c = app();
  c.localStorage.setItem("asmb_theme", "dark"); assert.equal(c.gmModeSombre(), true);
  c.localStorage.setItem("gm_theme_auto", "nimporte"); assert.equal(c.gmModeSombre(), true);
  c.localStorage.setItem("gm_theme_heures", "x"); assert.deepEqual(Array.from(c.gmThemeHeures()), ["20:00", "07:00"]);
  c.matchMedia = () => ({ matches: false }); c.localStorage.setItem("gm_theme_auto", "tel"); assert.equal(c.gmModeSombre(), false);
});
