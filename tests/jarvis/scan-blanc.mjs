// Scan « écrans blancs » : repasse tous les écrans de la démo dans tous les thèmes visuels (clair / sombre), en français,
// anglais et arabe, avec un club à couleur claire, sur téléphone et ordinateur ; photographie chaque écran
// (SCAN_SORTIE, défaut /tmp/scan) et note les textes quasi invisibles (contraste). L'analyse des images est faite par
// tests/jarvis/scan-blanc.py. Lancement : SCAN_SHARD=0/2 node tests/jarvis/scan-blanc.mjs (2 processus en parallèle).
import { createRequire } from "node:module";
import http from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { join, extname, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";
const { chromium } = createRequire(import.meta.url)("playwright");
const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const SORTIE = process.env.SCAN_SORTIE || "/tmp/scan";
const [SH, NSH] = (process.env.SCAN_SHARD || "0/1").split("/").map(Number);
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
const TEL = { width: 390, height: 844 }, ORDI = { width: 1366, height: 860 };
function serveur() {
  return new Promise((ok) => {
    const s = http.createServer(async (req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname); if (p.endsWith("/")) p += "index.html";
      const f = normalize(join(RACINE, p));
      if (!f.startsWith(RACINE) || !existsSync(f) || statSync(f).isDirectory()) { res.writeHead(404); res.end("404"); return; }
      res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream", "Cache-Control": "no-cache" }); res.end(await readFile(f));
    });
    s.listen(0, "127.0.0.1", () => ok(s));
  });
}
const THEMES = ["moderne", "classique", "epure", "bento", "feuille", "carnet", "editorial"];
const DESK = ["clair", "sombre", "parquet", "club", "tableau"];
const combos = [];
for (const t of THEMES) for (const m of ["clair", "sombre"]) {
  for (const r of ["dirigeant", "coach", "parent", "joueur"]) combos.push({ t, m, r, taille: "tel" });
  combos.push({ t, m, r: "dirigeant", taille: "ordi" });
}
for (const lang of ["ar", "en"]) for (const t of ["moderne", "bento", "epure"]) for (const m of ["clair", "sombre"])
  for (const r of ["dirigeant", "parent"]) combos.push({ t, m, r, taille: "tel", lang });
for (const t of THEMES) for (const col of ["#FFE600", "#FFFFFF"]) for (const r of ["dirigeant", "parent"]) {
  combos.push({ t, m: "clair", r, taille: "tel", col }); if (r === "dirigeant") combos.push({ t, m: "clair", r, taille: "ordi", col });
}
for (const d of DESK) for (const m of ["clair", "sombre"]) combos.push({ t: "moderne", m, r: "dirigeant", taille: "ordi", desk: d });
const miens = combos.filter((_, i) => i % NSH === SH);

// Analyse dans la page : textes visibles dont le contraste avec leur fond est quasi nul.
const ANALYSE = () => {
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
  const rgba = (s) => { const m = s.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; };
  const fond = (el) => {
    let col = [255, 255, 255], inconnu = false; const chain = [];
    for (let e = el; e; e = e.parentElement) chain.push(e);
    for (const e of chain.reverse()) {
      const cs = getComputedStyle(e);
      if (cs.backgroundImage && cs.backgroundImage !== "none") { inconnu = true; }
      const b = rgba(cs.backgroundColor); if (b && b[3] > 0) col = col.map((v, i) => Math.round(b[i] * b[3] + v * (1 - b[3])));
      if (b && b[3] > 0 && cs.backgroundImage === "none") inconnu = false;
    }
    return { col, inconnu };
  };
  const racines = [document.querySelector(".scr.on"), ...[...document.body.children].filter((n) => getComputedStyle(n).position === "fixed" && n.getBoundingClientRect().height > 50 && n.id !== "gm-boot")].filter(Boolean);
  const vus = new Set(), bad = []; let n = 0;
  for (const r of racines) {
    const w = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
    while (w.nextNode()) {
      const t = w.currentNode, txt = t.textContent.trim(); if (txt.length < 2) continue;
      const el = t.parentElement; if (!el || vus.has(el)) continue; vus.add(el);
      const cs = getComputedStyle(el); if (cs.visibility === "hidden" || cs.display === "none" || Number(cs.opacity) < 0.1) continue;
      const rc = el.getBoundingClientRect(); if (rc.width < 4 || rc.height < 4 || rc.bottom < 0 || rc.top > innerHeight || rc.right < 0 || rc.left > innerWidth) continue;
      n++;
      const c = rgba(cs.color); if (!c || c[3] < 0.2) continue;
      const f = fond(el); if (f.inconnu) continue;
      const a = lum(c), b = lum(f.col), ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
      if (ratio < 1.5) bad.push({ txt: txt.slice(0, 40), ratio: Math.round(ratio * 100) / 100, col: cs.color, bg: "rgb(" + f.col.join(",") + ")", el: (el.id ? "#" + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === "string" ? "." + el.className.trim().split(/\s+/)[0] : "")) });
    }
  }
  const on = document.querySelector(".scr.on");
  return { n, nbad: bad.length, bad: bad.slice(0, 4), ecran: on ? on.id : "", nt: on ? on.innerText.trim().length : 0 };
};

const srv = await serveur(); const base = "http://127.0.0.1:" + srv.address().port;
const nav = await chromium.launch();
await mkdir(SORTIE, { recursive: true });
const resultats = []; let k = 0;
const slug = (s) => s.replace(/[^a-z0-9]+/gi, "-").slice(0, 60);
for (const c of miens) {
  const nom = [c.r, c.taille, c.t, c.m, c.lang || "fr", c.col ? "col" + c.col.slice(1) : "", c.desk ? "desk" + c.desk : ""].filter(Boolean).join("_");
  const ctx = await nav.newContext({ viewport: c.taille === "ordi" ? ORDI : TEL, locale: c.lang === "ar" ? "ar" : "fr-FR", serviceWorkers: "block" });
  await ctx.route("**/js/firebase-init.js*", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "window.__gmRobot=1;" }));
  await ctx.route("**/firebasejs/**/*-compat.js", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: "self.firebase={};" }));
  await ctx.addInitScript((c) => {
    try {
      localStorage.setItem("asmb_visual_theme", c.t);
      if (c.m === "sombre") localStorage.setItem("asmb_theme", "dark"); else localStorage.removeItem("asmb_theme");
      if (c.lang) { localStorage.setItem("gm_langue", c.lang); localStorage.setItem("gm_langue_choix", "1"); }
      if (c.desk) localStorage.setItem("gm_desk_theme", c.desk);
    } catch (e) {}
  }, c);
  const page = await ctx.newPage(); const erreurs = [];
  page.on("pageerror", (e) => erreurs.push(String(e.message).slice(0, 200)));
  try {
    await page.goto(base + "/index.html?demo=" + c.r, { waitUntil: "load" });
    await page.waitForFunction(() => { const on = document.querySelector(".scr.on"); return on && on.innerText.trim().length > 40; }, null, { timeout: 15000 }).catch(() => {});
    if (c.col) await page.evaluate((col) => { window.CURRENT_CLUB = clubNormaliserCouleurs(Object.assign(window.CURRENT_CLUB, { couleur: col, couleur2: col === "#FFFFFF" ? "#FFFFFF" : "#FFFFFF" })); applyClubColor(); }, c.col).catch(() => {});
    await page.waitForTimeout(600);
    const etapes = [["accueil", () => {}]];
    const btns = await page.$$eval("#bnav-main .bni", (bs) => bs.filter((b) => b.offsetParent !== null).map((b) => b.id).filter(Boolean));
    if (c.taille === "tel") for (const id of btns) etapes.push(["bas-" + id, (i) => document.getElementById(i).click(), id]);
    if (c.r === "dirigeant") {
      if (c.taille === "ordi") {
        const ids = await page.evaluate(() => (window.GM_DESK_ITEMS || []).map((x) => x.id));
        for (const id of ids) etapes.push(["menu-" + id, (i) => window.gmDeskOuvrir(i), id]);
      } else {
        const mods = await page.evaluate(() => (window.ADMIN_MODULES || []).map((m) => m.id));
        for (const id of mods) etapes.push(["admin-" + id, (i) => { window.stack = ["admin"]; window.openAdminModule(i); }, id]);
        for (const p of ["formation", "competition", "evenement"]) etapes.push(["pole-" + p, (x) => { window.stack = ["portal"]; window.openPole(x); }, p]);
        etapes.push(["params", () => { window.stack = ["portal"]; window.openParametres(); }]);
      }
    }
    for (const [lib, fn, arg] of etapes) {
      await page.evaluate(() => { for (const n of document.body.children) n.setAttribute("data-robot-base", ""); });
      try { await page.evaluate(fn, arg); } catch (e) { resultats.push({ nom, lib, err: "action impossible " + String(e.message).slice(0, 100) }); continue; }
      await page.waitForTimeout(450);
      const a = await page.evaluate(ANALYSE).catch((e) => ({ err: String(e.message).slice(0, 100) }));
      const img = join(SORTIE, (++k) + "_" + SH + "_" + slug(nom + "_" + lib) + ".jpg");
      await page.screenshot({ path: img, type: "jpeg", quality: 55 }).catch(() => {});
      resultats.push({ nom, lib, img, ...a, erreurs: erreurs.splice(0) });
      await page.evaluate(() => { [...document.body.children].forEach((n) => { if (!n.hasAttribute("data-robot-base") && getComputedStyle(n).position === "fixed") n.remove(); }); }).catch(() => {});
    }
  } catch (e) { resultats.push({ nom, lib: "combo", err: String(e.message).slice(0, 150) }); }
  await ctx.close();
  await writeFile(join(SORTIE, "resultats_" + SH + ".json"), JSON.stringify(resultats));
  console.log("• " + nom + " (" + resultats.length + " écrans)");
}
await nav.close(); srv.close();
console.log("fini : " + resultats.length + " écrans");
