// Anniversaires (js/09f-anniversaire.js) : âge du jour, 29 février, gâteau.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const code = fs.readFileSync(new URL('../../js/09f-anniversaire.js', import.meta.url), 'utf8');
function charger(jour) {
  const RealDate = Date;
  const faux = class extends RealDate {
    constructor(...a) { if (a.length) super(...a); else super(jour); }
    static now() { return new RealDate(jour).getTime(); }
  };
  const ctx = { Date: faux, window: {}, document: {}, localStorage: { getItem() { return null; }, setItem() {} }, console };
  vm.createContext(ctx);
  vm.runInContext(code + '\n;this.annivAge=annivAge;this.annivGateau=annivGateau;', ctx);
  return ctx;
}

test("âge le jour J, 0 les autres jours", () => {
  const c = charger('2026-12-02T10:00:00');
  assert.equal(c.annivAge('2013-12-02'), 13);
  assert.equal(c.annivAge('2013-12-03'), 0);
  assert.equal(c.annivAge(''), 0);
  assert.equal(c.annivAge('pas une date'), 0);
});
test("né un 29 février : fêté le 28 les années non bissextiles, le 29 les bissextiles", () => {
  assert.equal(charger('2026-02-28T10:00:00').annivAge('2012-02-29'), 14);
  assert.equal(charger('2026-03-01T10:00:00').annivAge('2012-02-29'), 0);
  assert.equal(charger('2028-02-29T10:00:00').annivAge('2012-02-29'), 16);
  assert.equal(charger('2028-02-28T10:00:00').annivAge('2012-02-29'), 0);
});
test("gâteau seulement le jour J et avec une date", () => {
  const c = charger('2026-12-02T10:00:00');
  assert.match(c.annivGateau({ naissance: '2013-12-02' }), /🎂/);
  assert.equal(c.annivGateau({ naissance: '2013-12-05' }), '');
  assert.equal(c.annivGateau({}), '');
  assert.equal(c.annivGateau(null), '');
});
