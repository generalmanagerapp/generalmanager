/* Lecture d'une page de tournoi Play FIBA 3x3 (fonction lireTournoi3x3). Pure : testée dans tests/metier/fiba-tournoi.test.js.
   Seules les adresses https://play.fiba3x3.com/events/{id} et play.fiba3x3.basketball sont acceptées : le serveur
   n'ouvre jamais une autre adresse, même après une redirection. */
const HOTES = ["play.fiba3x3.com", "play.fiba3x3.basketball", "www.play.fiba3x3.com"];
function fibaAdresse(u) {
  let x; try { x = new URL(String(u || "").trim()); } catch (e) { return ""; }
  if (x.protocol !== "https:" && x.protocol !== "http:") return "";
  if (!HOTES.includes(x.hostname.toLowerCase()) || x.port || x.username || x.password) return "";
  const m = x.pathname.match(/^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?events\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:\/[a-z-]*)?\/?$/i);
  return m ? "https://" + x.hostname.toLowerCase() + "/events/" + m[1].toLowerCase() : "";
}
const MOIS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function decoder(s) {
  return String(s || "").replace(/&#x([0-9a-f]+);/gi, (_, h) => car(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => car(parseInt(d, 10)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
}
function car(n) { return n > 31 && n < 0x110000 ? String.fromCodePoint(n) : " "; }
const net = (s, n) => decoder(s).replace(/<[^>]*>/g, " ").replace(/[<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n);
function fibaLire(html) {
  const h = String(html || "").slice(0, 1500000).replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, " ");
  const og = h.match(/<meta[^>]+property=["']og:title["'][^>]*content=(["'])([\s\S]*?)\1/i) || h.match(/<meta[^>]+content=(["'])([^"']*?)\1[^>]*property=["']og:title["']/i);
  const h1 = h.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i), ti = h.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const brut = [h1 && h1[1], og && og[2], ti && ti[1]].map((x) => net(x, 120)).filter((x) => x && !/^(play\s*)?fiba\s*3x3\.?(com|basketball)?$/i.test(x))[0] || "";
  // Une valeur par ligne : on garde les coupures entre balises.
  const l = decoder(h.replace(/<[^>]+>/g, "\n")).split(/\n+/).map((x) => x.replace(/\s+/g, " ").trim()).filter(Boolean);
  const apres = (re) => { const i = l.findIndex((x) => re.test(x)); return i >= 0 && l[i + 1] ? net(l[i + 1], 140) : ""; };
  const tout = l.join(" \n "), d = (apres(/^date\s*:?$/i) + " \n " + tout).match(/\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? (\d{1,2})(?:\s*[-–]\s*\d{1,2})?,? (20\d{2})\b/i);
  let date = "";
  if (d) { const m = MOIS[d[1].toLowerCase()], j = parseInt(d[2], 10); if (j >= 1 && j <= 31) date = d[3] + "-" + ("0" + m).slice(-2) + "-" + ("0" + j).slice(-2); }
  const px = tout.match(/(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:€|EUR\b|euros?\b)/i);
  return { titre: brut.replace(/\s*[|·-]\s*play\s*fiba.*$/i, "").slice(0, 80), date, lieu: apres(/^location\s*:?$/i).replace(/,\s*France$/i, ""), adresse: apres(/^address\s*:?$/i), prix: px ? Math.round(parseFloat(px[1].replace(",", ".")) * 100) / 100 : null };
}
module.exports = { fibaAdresse, fibaLire };
