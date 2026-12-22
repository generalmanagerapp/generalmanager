// Lecture d'un tournoi Play FIBA 3x3 (functions/fiba-tournoi.js).
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const { fibaAdresse, fibaLire } = createRequire(import.meta.url)("../../functions/fiba-tournoi.js");
const ID = "e12569a7-3fba-4f75-9ef4-fc07a0c4b47a";
describe("Lien Play FIBA 3x3", () => {
  it("adresses acceptées", () => {
    for (const u of ["https://play.fiba3x3.com/events/" + ID, "http://play.fiba3x3.basketball/events/" + ID + "/", " https://play.fiba3x3.com/fr/events/" + ID + "?x=1#y "]) assert.match(fibaAdresse(u), new RegExp("^https://play\\.fiba3x3\\.(com|basketball)/events/" + ID + "$"));
  });
  it("tout le reste est refusé (autre site, adresse interne, port, identifiants, autre page)", () => {
    for (const u of ["", "x", "https://evil.com/events/" + ID, "https://play.fiba3x3.com.evil.com/events/" + ID, "https://play.fiba3x3.com@evil.com/events/" + ID, "http://169.254.169.254/events/" + ID, "http://localhost/events/" + ID,
      "https://play.fiba3x3.com:8080/events/" + ID, "https://a:b@play.fiba3x3.com/events/" + ID, "file:///etc/passwd", "javascript:alert(1)", "https://play.fiba3x3.com/events", "https://play.fiba3x3.com/events/../x", "https://play.fiba3x3.com/players/" + ID]) assert.equal(fibaAdresse(u), "", u);
  });
  it("titre, date, lieu, adresse et prix", () => {
    const r = fibaLire('<html><head><title>OPEN | Play FIBA 3x3</title><script>var a="Jan 1, 2020"</script></head><body><h1>OPEN PLUS 2000 PARIS &quot;FEMININ&quot;</h1><p>FEE : 100,00 € per Team</p><table><tr><td>Date</td><td>Jun 18, 2022</td></tr><tr><td><b>Location</b></td><td>Paris, France</td></tr><tr><td>Address</td><td>Place de la Bastille</td></tr></table></body></html>');
    assert.deepEqual(r, { titre: 'OPEN PLUS 2000 PARIS "FEMININ"', date: "2022-06-18", lieu: "Paris", adresse: "Place de la Bastille", prix: 100 });
  });
  it("page vide ou piégée : rien d'inventé, aucune balise", () => {
    assert.deepEqual(fibaLire(""), { titre: "", date: "", lieu: "", adresse: "", prix: null });
    const r = fibaLire("<h1>&lt;img src=x onerror=alert(1)&gt; Open</h1><td>Location</td><td>&lt;script&gt;x&lt;/script&gt;Lyon</td>"); assert.ok(!/[<>]/.test(JSON.stringify(r)));
  });
});
