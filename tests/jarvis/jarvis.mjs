// Jarvis, le robot de l'appli : ouvre la vraie appli dans Chrome (sans écran), en mode démo, et passe partout
// avant chaque mise en ligne. Si un écran plante, reste vide ou si un fichier ne se charge pas,
// il échoue : la mise en ligne est bloquée (.github/workflows/pages.yml, job « jarvis ») et une capture de l'écran
// fautif est gardée dans tests/jarvis/captures/.
//   - 5 profils de la démo (dirigeant, coach, parent, joueur, bénévole) × téléphone et ordinateur
//   - dirigeant : barre du bas, chaque module de l'Espace Admin, chaque pôle, Paramètres ;
//     sur ordinateur, chaque rubrique du menu latéral
//   - pages publiques : tournoi, buvette, bénévole, fil d'événement, formulaire d'inscription
//   - réseau qui coupe juste après une mise à jour (le bug du 31/10/2026)
//   - en CI, les morceaux tournent en parallèle sur plusieurs machines (JARVIS_PART, voir plus bas)
// Firebase n'est jamais contacté : la démo remplace Firestore, firebase-init.js est remplacé
// par un module vide. Lancement : cd tests && npm run jarvis
import { createRequire } from "node:module";
import http from "node:http";
import { readFile, mkdir, rm } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import { join, extname, dirname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(import.meta.url)("playwright"); // installé dans tests/ (CI) ou global
const RACINE = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CAPTURES = join(RACINE, "tests", "jarvis", "captures");
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8", ".png": "image/png", ".jpg": "image/jpeg",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
const STUB_FB = "window.__gmRobot=1;";
const STUB_FB_SW = "self.firebase=self.firebase||{initializeApp:function(){},messaging:function(){return{onBackgroundMessage:function(){}}}};";
const TELEPHONE = { width: 390, height: 844 }, ORDI = { width: 1366, height: 860 };

// ── Petit serveur du site (comme GitHub Pages : 404 en HTML) ─────────────────
function serveur() {
  return new Promise((ok) => {
    const s = http.createServer(async (req, res) => {
      let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
      if (p.endsWith("/")) p += "index.html";
      const f = normalize(join(RACINE, p));
      if (!f.startsWith(RACINE) || !existsSync(f) || statSync(f).isDirectory()) {
        res.writeHead(404, { "Content-Type": "text/html" }); res.end("<!doctype html><h1>404</h1>"); return;
      }
      res.writeHead(200, { "Content-Type": TYPES[extname(f)] || "application/octet-stream", "Cache-Control": "no-cache" });
      res.end(await readFile(f));
    });
    s.listen(0, "127.0.0.1", () => ok(s));
  });
}

// ── Mode « données hostiles » (JARVIS_HOSTILE=1, cd tests && npm run jarvis:hostile) ──────────────
// Tout ce qu'une personne peut écrire dans la démo (prénoms, noms, titres, lieux, messages…) reçoit une
// balise piégée. Si un écran l'affiche sans l'échapper (authEsc, js/18-auth.js), la balise s'exécute :
// Jarvis le voit et dit où. À lancer après avoir touché à un affichage ; ne bloque pas la mise en ligne.
const HOSTILE = !!process.env.JARVIS_HOSTILE;
function empoisonner() {
  const PIEGE = `'"><img src=data:, onerror="(window.__xss=window.__xss||[]).push(this.parentNode?this.parentNode.outerHTML.slice(0,260):'?')">`;
  const CHAMPS = /^(prenom|nom|titre|lieu|adresse|notes?|name|label|text|texte|pseudo|respNom|resp2Nom|urgenceNom|playerName|motif|tiers|emetteur|adversaire|description|question|message|clubOrigine|poste|salle|depart|fileName|objet|libelle|commentaire|ville|certMedecin)$/;
  const marche = (v, cle) => {
    if (typeof v === "string") return (CHAMPS.test(cle || "") && v && v.indexOf("__xss") < 0) ? v + PIEGE : v;
    if (Array.isArray(v)) return v.map((x) => marche(x, cle));
    if (v && typeof v === "object") { const o = {}; for (const k in v) o[k] = marche(v[k], k); return o; }
    return v;
  };
  const lire = Storage.prototype.getItem;
  Storage.prototype.getItem = function (k) {
    const brut = lire.call(this, k);
    if (!brut || !/^(asmb_|gm_demo_db)/.test(k) || !/^[\[{]/.test(brut)) return brut;
    try { return JSON.stringify(marche(JSON.parse(brut), "")); } catch (e) { return brut; }
  };
}

const echecs = [], notes = [], vus = [];
let nVerifs = 0;
let nCaptures = 0;
async function capture(page, nom) {
  try { await mkdir(CAPTURES, { recursive: true }); await page.screenshot({ path: join(CAPTURES, (++nCaptures) + "-" + nom.replace(/[^a-z0-9]+/gi, "-") + ".png"), fullPage: false }); } catch (e) { /* page fermée */ }
}
async function echec(page, ou, quoi) {
  echecs.push(ou + " : " + quoi);
  console.log("  ✗ " + ou + " : " + quoi);
  await capture(page, ou);
}

async function nouvelOnglet(navigateur, base, taille, { sw = false } = {}) {
  const ctx = await navigateur.newContext({ viewport: taille, locale: "fr-FR", timezoneId: "Europe/Paris", serviceWorkers: sw ? "allow" : "block" });
  await ctx.route("**/js/firebase-init.js*", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: STUB_FB }));
  await ctx.route("**/firebasejs/**/*-compat.js", (r) => r.fulfill({ status: 200, contentType: "text/javascript", body: STUB_FB_SW }));
  // Erreurs que pageerror ne voit pas : promesses rejetées sans catch (code asynchrone), avec la pile
  // pour savoir quel fichier est en cause (comme l'alerte « Nouveau bug » de l'appli, js/00b-erreurs.js).
  await ctx.addInitScript(() => {
    window.addEventListener("unhandledrejection", (ev) => {
      const r = ev.reason;
      console.error("JARVIS-REJET " + String((r && r.message) || r) + " @ " + String((r && r.stack) || "").split("\n").slice(1, 3).join(" ").replace(/\s+/g, " "));
    });
  });
  if (HOSTILE) await ctx.addInitScript(empoisonner);
  const page = await ctx.newPage();
  const journal = { erreurs: [], fichiers: [] };
  page.on("pageerror", (e) => journal.erreurs.push((String(e && e.message || e) + " @ " + String(e && e.stack || "").split("\n").slice(1, 3).join(" ").replace(/\s+/g, " ")).slice(0, 400)));
  page.on("console", (m) => { const t = m.text(); if (t.startsWith("JARVIS-REJET ") && !/Failed to fetch|NetworkError|net::ERR|AbortError/i.test(t)) journal.erreurs.push(t.slice(13, 413)); });
  page.on("response", (r) => {
    const u = r.url();
    if (u.startsWith(base) && r.status() >= 400 && !/favicon/.test(u)) journal.fichiers.push(r.status() + " " + u.slice(base.length));
  });
  page.on("requestfailed", (r) => {
    const u = r.url();
    if (u.startsWith(base) && !/favicon/.test(u)) journal.fichiers.push("échec " + u.slice(base.length) + " (" + (r.failure() || {}).errorText + ")");
  });
  return { ctx, page, journal };
}

// Vérifie l'état après une action : pas d'erreur, fichiers chargés, écran non vide.
async function verifier(page, journal, ou, { contenuMin = 15 } = {}) {
  await page.waitForTimeout(700);
  nVerifs++;
  const err = journal.erreurs.splice(0), fic = journal.fichiers.splice(0);
  if (HOSTILE) {
    const xss = await page.evaluate(() => { const x = window.__xss || []; window.__xss = []; return x; }).catch(() => []);
    for (const x of [...new Set(xss)]) await echec(page, ou, "TEXTE NON ÉCHAPPÉ → " + x.replace(/\s+/g, " "));
    // L'inverse : un texte échappé deux fois s'affiche avec ses « &lt; » en clair.
    const double = await page.evaluate(() => { const m = document.body.innerText.match(/.{0,40}&(lt|gt|quot|amp);.{0,20}/); return m ? m[0] : ""; }).catch(() => "");
    if (double) await echec(page, ou, "TEXTE ÉCHAPPÉ DEUX FOIS → " + double.replace(/\s+/g, " "));
  }
  for (const e of err) await echec(page, ou, "erreur « " + e + " »");
  for (const f of fic) await echec(page, ou, "fichier " + f);
  const etat = await page.evaluate(() => {
    const on = document.querySelector(".scr.on");
    const txt = on ? on.innerText.trim() : "";
    const bandeau = document.getElementById("gm-reprise");
    // Fenêtre ouverte par l'action (feuille, dialogue) : c'est elle qu'on juge.
    const fen = !document.body.querySelector(":scope > [data-robot-base]") ? null : [...document.body.children].filter((n) => !n.hasAttribute("data-robot-base") && n.id !== "gm-reprise"
      && getComputedStyle(n).position === "fixed" && n.offsetParent !== null || (!n.hasAttribute("data-robot-base") && getComputedStyle(n).position === "fixed" && n.getBoundingClientRect().height > 50)).pop();
    return { ecran: on ? on.id : "", n: txt.length, reprise: bandeau ? bandeau.innerText : "",
      fenetre: fen ? (fen.className || fen.id || fen.tagName) : "", nf: fen ? fen.innerText.trim().length : 0, tf: fen ? fen.innerText.trim().slice(0, 80) : "" };
  });
  if (etat.fenetre) {
    if (etat.nf < contenuMin) await echec(page, ou, "fenêtre « " + etat.fenetre + " » vide");
    // (en mode hostile, le piège affiché en clair contient « onerror » : c'est justement le bon résultat)
    if (/erreur|error|undefined|NaN|null\b/i.test(HOSTILE ? etat.tf.replace(/'"><img[\s\S]*$/, "") : etat.tf)) await echec(page, ou, "fenêtre « " + etat.tf.replace(/\s+/g, " ") + " »");
  } else if (!etat.ecran) await echec(page, ou, "aucun écran affiché");
  else if (etat.n < contenuMin) await echec(page, ou, "écran « " + etat.ecran + " » vide (" + etat.n + " caractères)");
  if (etat.reprise) await echec(page, ou, "message de chargement raté affiché");
  vus.push(ou + " → " + (etat.fenetre ? "fenêtre « " + etat.tf.split("\n")[0] + " » (" + etat.nf + ")" : etat.ecran + " (" + etat.n + ")"));
  return etat;
}

// Ferme ce qui peut rester ouvert (feuilles, dialogues) avant l'action suivante.
async function fermer(page) {
  await page.evaluate(() => {
    [...document.body.children].forEach((n) => { if (!n.hasAttribute("data-robot-base") && getComputedStyle(n).position === "fixed") n.remove(); });
  }).catch(() => {});
  await page.keyboard.press("Escape").catch(() => {});
}

async function ouvrirDemo(page, journal, base, profil, ou) {
  await page.goto(base + "/index.html?demo=" + profil + (/ordinateur/.test(ou) ? "&serie=1" : ""), { waitUntil: "load" });
  try {
    await page.waitForFunction(() => { const on = document.querySelector(".scr.on"); return on && on.innerText.trim().length > 40; }, null, { timeout: 15000 });
  } catch (e) { /* vérifié juste après */ }
  return verifier(page, journal, ou + " · démarrage", { contenuMin: 40 });
}

async function action(page, journal, ou, code, arg) {
  await page.evaluate(() => { for (const n of document.body.children) n.setAttribute("data-robot-base", ""); });
  try { await page.evaluate(code, arg); }
  catch (e) { await echec(page, ou, "action impossible : " + String(e.message).split("\n")[0].slice(0, 200)); return; }
  await verifier(page, journal, ou);
  await fermer(page);
}

// Visite guidée (js/09g-visite.js) : sur chaque écran du dirigeant, chaque bulle doit tenir dans l'écran,
// à côté de l'élément montré (sans le cacher), flèche pointée dessus.
const VISITE_OUVRIR = {
  portal: () => { window.stack = ["portal"]; window.navTo("portal"); }, admin: () => { window.stack = ["portal"]; window.navTo("admin"); },
  calendrier: () => { window.stack = ["portal"]; window.openCalendrier(); }, communaute: () => { window.stack = ["portal"]; window.navTo("communaute"); },
  parametres: () => { window.stack = ["portal"]; window.openParametres(); }, "pole-evenement": () => { window.stack = ["portal"]; window.openPole("evenement"); },
  "pole-competition": () => { window.stack = ["portal"]; window.openPole("competition"); },
  "pole-entrainement": () => { window.stack = ["portal"]; window.openPole("entrainement"); },
  "pole-3x3": () => { window.stack = ["portal"]; window.openPole("3x3"); },
  papiers: () => { window.stack = ["admin", "licences"]; window.papOuvrir(); }, analyse: () => { window.stack = ["portal"]; window.analyseOuvrir(); },
  "admin-comm": () => { window.stack = ["admin"]; window.openAdminModule("communaute"); },
};
const VISITE_OUVRIR_PARENT = {
  "parent-home": () => window.navToParent("home"), "parent-equipe": () => window.navToParent("equipe"),
  "parent-stats": () => window.navToParent("stats"), "parent-events": () => window.navToParent("events"),
  communaute: () => window.navToParent("communaute"),
};
const VISITE_OUVRIR_JOUEUR = {
  joueur: () => window.navToJoueur("home"), communaute: () => window.navToJoueur("communaute"),
};
const VISITE_OUVRIR_COACH = {
  "coach-equipe": () => window.navToCoach("equipe"), elite: () => window.navToCoach("formation"),
  "pole-competition": () => window.navToCoach("competition"), "pole-evenement": () => window.navToCoach("evenements"),
  communaute: () => window.navToCoach("communaute"),
};
async function visites(page, journal, ou, libTaille) {
  const role = await page.evaluate(() => window.visiteRole ? window.visiteRole() : "");
  const ecrans = await page.evaluate(() => Object.keys(window.visitesDuRole ? window.visitesDuRole() : {}));
  const OUV = role === "coach" ? VISITE_OUVRIR_COACH : role === "parent" ? VISITE_OUVRIR_PARENT : role === "joueur" ? VISITE_OUVRIR_JOUEUR : VISITE_OUVRIR;
  if (!ecrans.length) { await echec(page, ou, "visite guidée absente"); return; }
  let vues = 0;
  for (const id of ecrans) {
    if (libTaille === "ordinateur" && (id === "admin" || id === "admin-comm" || id === "analyse")) continue; // pas d'Espace Admin sur ordinateur (menu latéral)
    if (role !== "dirigeant" && !OUV[id]) { await echec(page, ou, "visite « " + id + " » : écran coach inconnu de Jarvis (VISITE_OUVRIR_COACH)"); continue; }
    const ouvrir = OUV[id] ? OUV[id].toString() : `() => { window.stack = ["admin"]; window.openAdminModule(${JSON.stringify(id)}); }`;
    await page.evaluate((f) => { (0, eval)("(" + f + ")")(); }, ouvrir).catch(() => {});
    await page.waitForTimeout(500);
    const n = await page.evaluate((k) => { window.visiteLancer(k); return window.VISITE ? window.VISITE.etapes.length : 0; }, id);
    if (!n) { notes.push(ou + " : visite « " + id + " » sans élément à montrer"); continue; }
    for (let i = 0; i < n; i++) {
      await page.waitForTimeout(450);
      let pb = await page.evaluate(() => window.visiteVerifier());
      // Machine chargée : la bulle peut encore glisser vers sa place. Un vrai défaut est toujours là une seconde après.
      if (pb) { await page.waitForTimeout(1100); pb = await page.evaluate(() => window.visiteVerifier()); }
      if (pb) await echec(page, ou + " › visite " + id, pb);
      await page.evaluate(() => { const b = document.querySelector("#gm-visite .gv-suiv"); if (b) b.click(); });
      vues++;
    }
    await page.waitForTimeout(250);
    if (await page.evaluate(() => !!window.VISITE)) await echec(page, ou + " › visite " + id, "« Terminé » ne ferme pas la visite");
  }
  nVerifs += vues;
  for (const e of journal.erreurs.splice(0)) await echec(page, ou + " › visite guidée", "erreur « " + e + " »");
}

async function profil(navigateur, base, nom, taille, libTaille) {
  const ou = nom + " (" + libTaille + ")";
  console.log("• " + ou);
  const { ctx, page, journal } = await nouvelOnglet(navigateur, base, taille);
  try {
    await ouvrirDemo(page, journal, base, nom, ou);
    // Barre du bas (téléphone)
    {
      const boutons = await page.$$eval("#bnav-main .bni", (bs) => bs.filter((b) => b.offsetParent !== null).map((b) => b.id).filter(Boolean));
      if (!boutons.length && libTaille === "téléphone") await echec(page, ou, "barre du bas vide");
      if (nom === "joueur" && boutons.join() !== "bni-j-home,bni-j-communaute,bni-j-params") await echec(page, ou, "barre du compte enfant : " + boutons.join(", ") + " (attendu : Accueil, Communauté, Paramètres)");
      if (nom === "benevole" && boutons.join() !== "bni-b-home,bni-b-communaute,bni-b-params") await echec(page, ou, "barre du bénévole : " + boutons.join(", ") + " (attendu : Accueil, Communauté, Paramètres)");
      for (const id of boutons) await action(page, journal, ou + " › " + id, (i) => document.getElementById(i).click(), id);
    }
    if (nom !== "dirigeant") {
      // Un compte non dirigeant ne doit jamais atteindre l'Espace Admin par la navigation du dirigeant.
      const ecran = await page.evaluate(() => { try { window.navTo("admin"); } catch (e) {} const on = document.querySelector(".scr.on"); return on ? on.id : ""; });
      if (ecran === "scr-admin") await echec(page, ou, "l'Espace Admin s'ouvre pour ce profil");
    }
    if (["coach", "parent", "secretaire", "tresorier"].includes(nom) && libTaille === "ordinateur") {
      // Menu de gauche du coach (js/19b) et du parent (js/19c) : chaque rubrique, puis retour à l'accueil sur deux colonnes.
      const ids = await page.evaluate(() => window.gmDeskMenu().map((x) => x.id).concat(window.gmDeskPerso().filter(window.gmDeskPied).map((x) => x.id)));
      if (ids.length < 10) await echec(page, ou, "menu incomplet : " + ids.join(", "));
      for (const id of ids) await action(page, journal, ou + " › menu " + id, (i) => window.gmDeskOuvrir(i), id);
      await action(page, journal, ou + " › menu accueil", () => window.gmDeskOuvrir(window.gmDeskPerso()[0].id));
      if (!(await page.evaluate(() => !!document.querySelector("#scr-coach-equipe.on #coach-cols .coach-rdv, #scr-parent-home.on #parent-cols .parent-carte, #scr-bureau.on .bur-pc .bur-taches")))) await echec(page, ou, "accueil : pas de carte du rendez-vous");
    }
    if (nom === "secretaire" || nom === "tresorier") {
      // Bureau (js/11d) : réponse à la réunion, tâche cochée puis décochée, chaque onglet, les fenêtres.
      await action(page, journal, ou + " › bureau", async () => {
        window.navToCoach("bureau"); const attendre = (ms) => new Promise((r) => setTimeout(r, ms)); await attendre(300);
        window.bureauVenir(true); await attendre(150);
        if (!/Viennent/.test(document.getElementById("bureau-content").textContent)) throw new Error("la réunion ne dit pas qui vient");
        const n = window.bureauMiennes().length; if (!n) throw new Error("aucune tâche à moi dans la démo");
        const id = window.bureauMiennes()[0].id; window.bureauCocher(id, true); await attendre(150);
        if (window.bureauMiennes().length !== n - 1) throw new Error("la tâche cochée reste à faire");
        window.bureauVue("faites"); window.bureauCocher(id, false); await attendre(150); window.bureauVue("tous"); window.bureauVue("moi");
        if (window.bureauMiennes().length !== n) throw new Error("la tâche décochée ne revient pas");
      });
      for (const f of ["bureauTacheForm", "bureauReunionForm", ...(nom === "secretaire" ? ["secComptesRendus", "secAttestations", "secDemarches", "secNote", "bureauCrEcrire"] : [])])
        await action(page, journal, ou + " › " + f, (x) => window[x](), f);
    }
    if (nom === "dirigeant") {
      if (libTaille === "ordinateur") {
        const ids = await page.evaluate(() => (window.GM_DESK_ITEMS || []).map((x) => x.id));
        if (!ids.length) await echec(page, ou, "menu ordinateur introuvable");
        const nRub = await page.evaluate(() => { window.rubFermer(); window.rubPanneau(); const n = document.querySelectorAll("#gs-rub .gr-ligne").length; window.rubFermer(); return n; });
        if (nRub < 15) await echec(page, ou, "panneau « Toutes les rubriques » : " + nRub + " rubriques");
        for (const id of ids) await action(page, journal, ou + " › menu " + id, (i) => window.gmDeskOuvrir(i), id);
        // Thème « Moderne » (Sainté Basket) : son accueil et l'Analyse, puis retour au thème d'avant.
        const avant = await page.evaluate(() => { const v = window.GM_DEMO_SERIE; window.GM_DEMO_SERIE = true; return v; });
        await action(page, journal, ou + " › moderne accueil", () => { window.gmDeskThemeSet("nuit"); window.gmDeskOuvrir("accueil"); });
        if (!(await page.evaluate(() => document.querySelectorAll("#desk-home .nu-table tbody tr").length))) await echec(page, ou, "moderne : pas de mouvements à l'accueil");
        await action(page, journal, ou + " › moderne analyse", () => window.analyseOuvrir());
        if (!(await page.evaluate(() => !!document.querySelector("#scr-analyse.on .gm3-graphe")))) await echec(page, ou, "moderne : pas de graphe dans Analyse");
        await action(page, journal, ou + " › moderne sombre", () => { window.toggleTheme(); window.gmDeskOuvrir("accueil"); });
        await page.evaluate(() => window.toggleTheme());
        await page.evaluate((v) => { window.gmDeskThemeSet("defaut"); window.GM_DEMO_SERIE = v; }, avant);
      } else {
        const mods = await page.evaluate(() => (window.ADMIN_MODULES || []).map((m) => m.id));
        for (const id of mods) await action(page, journal, ou + " › admin " + id, (i) => { window.stack = ["admin"]; window.openAdminModule(i); }, id);
        for (const pole of ["formation", "competition", "3x3", "entrainement", "evenement"])
          await action(page, journal, ou + " › pôle " + pole, (p) => { window.stack = ["portal"]; window.openPole(p); }, pole);
        await action(page, journal, ou + " › paramètres", () => { window.stack = ["portal"]; window.openParametres(); });
      }
      // Pôle 3x3 : chaque onglet et chaque fenêtre.
      // 3x3 Series (réservé à l'ASMB) : parcouru sur ordinateur (?serie=1), et vérifié absent sur téléphone.
      const avecSerie = await page.evaluate(() => window.serieDispo());
      if (avecSerie !== (libTaille === "ordinateur")) await echec(page, ou, "3x3 Series au mauvais endroit");
      for (const t of ["agenda", ...(avecSerie ? ["serie"] : []), "equipes", "resultats"])
        await action(page, journal, ou + " › 3x3 " + t, (x) => { window.stack = ["portal"]; window.openPole("3x3"); document.querySelector("[data-f3=onglet][data-v=" + x + "]").click(); }, t);
      for (const [nom3, fn, arg] of [["j'organise", "f3Organiser"], ["je participe", "f3Participer"], ["chercher", "f3Chercher"], ["convoquer", "f3Convoquer", ["demo-3x3-2"]],
        ...(avecSerie ? [["Series", "f3SerieEditer", ["demo-serie"]], ["équipes Series", "f3SerieEquipes", ["demo-serie"]], ["résultats du stop", "f3ValiderStop", ["demo-serie", "st1"]]] : []), ["équipe", "f3EquipeEditer", ["demo-eq3a"]]])
        await action(page, journal, ou + " › 3x3 " + nom3, ([f, a]) => window[f](...(a || [])), [fn, arg]);
      // Chaque tournoi s'ouvre vraiment (une fenêtre restée vide = erreur), et le Jour J est repris.
      await action(page, journal, ou + " › ouvrir les tournois", () => {
        const l = window.getEvents().filter((e) => e.type === "tournoi");
        if (!l.length) throw new Error("aucun tournoi dans la démo");
        for (const e of l) {
          document.querySelectorAll(".gm-sheet").forEach((x) => (x.closest(".modal-overlay") || x).remove());
          window.trnOuvrir(e.id);
          const sh = [...document.querySelectorAll(".gm-sheet")].pop();
          if (!sh || !/Équipes|Jour J|Planning/.test(sh.textContent)) throw new Error("le tournoi « " + e.titre + " » s'ouvre vide");
        }
        document.querySelectorAll(".gm-sheet").forEach((x) => (x.closest(".modal-overlay") || x).remove());
      });
      // La fête des 18 ans : le cadeau s'ouvre, « Merci » ferme.
      await action(page, journal, ou + " › fête des 18 ans", () => {
        window.gmFeteMajeur();
        document.getElementById("f18-cadeau").click();
        if (!document.querySelector("#gm-fete18.ouvert")) throw new Error("le cadeau ne s'ouvre pas");
        document.getElementById("f18-ok").click();
      });
      // Affiche « Libre » : fond uni, éléments ajoutés et choisis, puis « Mon image » sans image.
      await action(page, journal, ou + " › affiche libre", () => {
        const ev = window.getEvents().find((x) => x.inscr) || window.getEvents()[0];
        if (!ev) throw new Error("aucun événement dans la démo");
        window.evtAffiche(ev.id);
        const b = [...document.querySelectorAll("#af-ctrl button")].find((x) => x.textContent === "Libre");
        if (!b) throw new Error("modèle « Libre » absent");
        b.click();
        if (document.getElementById("af-libre").style.display === "none") throw new Error("réglages du modèle Libre cachés");
        for (const t of ["qr", "photo", "txt", "logo", "stamp", "sponsor"]) document.querySelector("#af-libre [data-ajout='" + t + "']").click();
        if (!document.getElementById("af-libre-el")) throw new Error("réglages de l'élément choisi absents");
        [...document.querySelectorAll("#af-libre button")].find((x) => x.textContent === "Mon image").click();
        const cv = document.getElementById("af-cv");
        if (!cv || !cv.width) throw new Error("l'affiche ne se dessine pas");
        document.getElementById("af-x").click();
      });
      // Planning › Réglages : vacances, rendez-vous, salle fermée, vue par défaut.
      await action(page, journal, ou + " › réglages du planning", async () => {
        window.planReglagesOuvrir();
        const sh = document.querySelector(".gm-sheet");
        if (!sh || !/Vacances et jours fériés/.test(sh.textContent)) throw new Error("réglages du club absents pour le dirigeant");
        if (!/Salle fermée/.test(sh.textContent)) throw new Error("bloc « Salle fermée » absent");
        [...sh.querySelectorAll("button")].find((x) => x.textContent === "Enregistrer").click();
        await new Promise((r) => setTimeout(r, 200));
        if (document.querySelector(".gm-sheet")) throw new Error("la fenêtre ne se ferme pas à l'enregistrement");
      });
      // Assemblée générale : émargement (quorum), votes des résolutions, réglages.
      await action(page, journal, ou + " › assemblée générale", async () => {
        const evs = window.getEvents();
        if (!evs.find((e) => e.id === "jarvis-ag")) { evs.push({ id: "jarvis-ag", type: "ag", titre: "AG Jarvis", date: "2026-12-20", heure: "10:00", ag: { quorumOn: true, membres: 20, quorum: 25, maxPouvoirs: 2, resolutions: [{ id: "r1", texte: "Approbation des comptes" }] } }); window.saveEvents(evs); }
        if (!window.agBoutonCarte(window.getEvents().find((e) => e.id === "jarvis-ag"))) throw new Error("bouton « Émargement · votes » absent de la carte");
        window.agOuvrir("jarvis-ag");
        for (let i = 0; i < 30 && !/Quorum/.test((document.querySelector(".gm-sheet") || {}).textContent || ""); i++) await new Promise((r) => setTimeout(r, 50));
        const sh = document.querySelector(".gm-sheet");
        if (!sh || !/Quorum : 0 \/ 5 voix/.test(sh.textContent)) throw new Error("quorum de l'AG absent");
        [...sh.querySelectorAll("button")].find((x) => x.textContent === "Votes").click();
        if (!/Résolution 1/.test(sh.textContent)) throw new Error("résolutions de l'AG absentes");
        [...sh.querySelectorAll("button")].find((x) => x.textContent === "Réglages").click();
        [...sh.querySelectorAll("button")].find((x) => x.textContent === "Enregistrer").click();
        sh.remove();
      });
      // PV d'assemblée générale : texte type à valider, mise en forme, pièce jointe déplaçable.
      await action(page, journal, ou + " › PV d'AG", async () => {
        const attendre = async (cond, quoi) => { for (let i = 0; i < 60; i++) { if (cond()) return; await new Promise((r) => setTimeout(r, 50)); } throw new Error(quoi); };
        window.agOuvrir("jarvis-ag");
        const onglet = [...document.querySelectorAll(".gm-sheet button")].find((b) => b.textContent === "PV");
        if (!onglet) throw new Error("onglet « PV » absent");
        onglet.click();
        await attendre(() => document.querySelector("#pv-ecran .pv-carte"), "le PV ne s'ouvre pas");
        const o = document.getElementById("pv-ecran"), bt = (t) => [...o.querySelectorAll("button")].find((b) => b.textContent === t);
        if (!o.querySelector("textarea.jaune")) throw new Error("texte type non surligné");
        for (const id of ["pres", "sec"]) { const t = o.querySelector("[data-id=" + id + "] textarea"); t.value = "Jarvis Durand"; t.dispatchEvent(new Event("input")); }
        [...o.querySelectorAll(".pv-pied .pv-b")].filter((b) => b.style.display !== "none").forEach((b) => b.click());
        if (!o.querySelector(".pv-alerte.fini")) throw new Error("il reste du jaune après validation : " + o.querySelector(".pv-alerte").textContent);
        bt("+ Ajouter une rubrique").click();
        o.querySelector("[data-id^=x] .pv-lien.rouge").click();
        bt("Voir le PV").click();
        if (!o.querySelector(".pv-feuille .pv-sec p[contenteditable]")) throw new Error("feuille du PV absente");
        o.querySelectorAll(".pv-barre .pv-rang")[1].querySelectorAll("button").forEach((b) => b.click());
        const sel = o.querySelectorAll(".pv-barre select");
        sel[0].value = "garamond"; sel[0].dispatchEvent(new Event("change"));
        sel[1].value = "14"; sel[1].dispatchEvent(new Event("change"));
        if (!/garamond/.test(o.querySelector(".pv-feuille").style.fontFamily)) throw new Error("police non appliquée");
        const c = document.createElement("canvas"); c.width = 40; c.height = 20;
        const image = await new Promise((r) => c.toBlob(r, "image/png")), dt = new DataTransfer();
        dt.items.add(new File([image], "photo.png", { type: "image/png" }));
        const champ = o.querySelector(".pv-barre input[type=file]"); champ.files = dt.files; champ.dispatchEvent(new Event("change"));
        await attendre(() => o.querySelector(".pv-pj img"), "pièce jointe absente");
        o.querySelector(".pv-pj button").click();
        if (o.querySelector(".pv-pj")) throw new Error("pièce jointe non retirée");
        bt("‹ Corriger").click();
        o.querySelector(".pv-retour").click();
        if (document.getElementById("pv-ecran")) throw new Error("le PV ne se ferme pas");
        document.querySelectorAll(".gm-sheet").forEach((x) => x.remove());
      });
      // Compétition : recherche des poules du club à la FFBB (nom du club, poules à confirmer).
      await action(page, journal, ou + " › poules du club (FFBB)", async () => {
        window.ffbbDecouvrir();
        for (let i = 0; i < 30 && !/Nom du club à la FFBB/.test((document.querySelector(".gm-sheet") || {}).textContent || ""); i++) await new Promise((r) => setTimeout(r, 50));
        const sh = document.querySelector(".gm-sheet");
        if (!sh || !/Nom du club à la FFBB/.test(sh.textContent)) throw new Error("fenêtre « Poules du club sur la FFBB » absente");
        if (!sh.querySelector("#ffbb-nom")) throw new Error("champ du nom du club absent");
        if (![...sh.querySelectorAll("button")].find((x) => x.textContent === "Chercher les poules")) throw new Error("bouton « Chercher les poules » absent");
        sh.remove();
      });
      // Tournoi : les joueurs inscrits par le lien sont répartis dans les équipes du club (prénoms seulement).
      await action(page, journal, ou + " › répartir les joueurs du tournoi", async () => {
        window.trnRepartir("demo-tournoi");
        for (let i = 0; i < 40 && !document.querySelector(".gm-sheet select.form-select"); i++) await new Promise((r) => setTimeout(r, 50));
        const bt = (t) => [...document.querySelectorAll(".gm-sheet button")].find((b) => b.textContent === t);
        if (!bt("Répartir pour moi")) throw new Error("bouton « Répartir pour moi » absent");
        bt("Répartir pour moi").click();
        const vides = [...document.querySelectorAll(".gm-sheet select.form-select")].filter((x) => !x.value).length;
        if (vides) throw new Error(vides + " joueur(s) sans équipe après la répartition automatique");
        bt("Enregistrer").click();
        const eq = window.getEvents().find((x) => x.id === "demo-tournoi").trn.equipes;
        const q0 = eq.find((q) => q.id === "demo-q0");
        if (!q0.joueurs || !q0.joueurs.length) throw new Error("aucun prénom sur l'équipe U9 F");
        if (q0.joueurs.some((j) => /Démo/.test(j.p))) throw new Error("le nom de famille apparaît sur l'équipe");
        if ((eq.find((q) => q.id === "demo-q8").joueurs || []).length) throw new Error("un joueur du club placé dans une équipe invitée");
      });
      // Reprise des papiers : chaque onglet s'affiche (données de la démo : un papier à vérifier, un à valider).
      await action(page, journal, ou + " › reprise des papiers", () => {
        window.stack = ["admin", "licences"]; window.papOuvrir();
        for (const o of ["scan", "verif", "valid", "suivi"]) {
          window.papOnglet(o);
          if (!document.querySelector(".pap-tab[data-tab='" + o + "'].on")) throw new Error("onglet « " + o + " » absent");
        }
        window.papOnglet("verif");
        if (!document.querySelector("#pap-form .pap-f.doute")) throw new Error("papier de la démo sans case en jaune");
        if (!document.getElementById("pap-go").disabled) throw new Error("bouton de validation actif malgré les cases en jaune");
      });
    }
    // Style 3.0 (js/03e-style3.js) : tous les profils sur téléphone (trois pages chez le dirigeant, prochain rendez-vous chez les autres), profil ; rien sur ordinateur.
    await action(page, journal, ou + " › style 3.0", async () => {
      const voulu = !matchMedia("(min-width: 1024px)").matches;
      if (localStorage.getItem("asmb_profile") === "dirigeant") window.navTo("portal");
      if (window.gm3Actif() !== voulu) throw new Error("style 3.0 " + (voulu ? "éteint" : "allumé"));
      if (!voulu) return;
      if (localStorage.getItem("asmb_profile") !== "dirigeant") {
        const h = document.querySelector(".gm3-hote > .gm3-tete, .scr.on .bur-mod > .gm3-tete");
        const gestes = h ? h.closest(".scr").querySelectorAll(".gm3-gestes button, .gm3-sous .gm3-ligne, .bur-tache").length : 0;
        if (!h || !h.querySelector("h1").textContent.trim() || gestes < 3) throw new Error("haut de l'accueil vide");
        window.gm3Profil();
        return;
      }
      const p = document.getElementById("gm3-pages");
      if (p.children.length !== 3 || !p.children[0].querySelector("#poleCards .card") || !p.children[1].querySelector("h1") || !p.children[2].querySelector("h1")) throw new Error("page de l'accueil vide");
      window.gm3Profil();
    });
    // Jour de match du coach (js/19e) : les quatre phases de l'écran.
    if (nom === "coach") for (const ph of ["avant", "place", "apres", "termine"]) await action(page, journal, ou + " › jour de match " + ph, (p) => {
      const eq = window.getTeams().find((t) => t.id === window.getCoachTeam()), l = window.getEvents().filter((e) => e.id !== "jarvis-jm"), vraie = window.__phase || (window.__phase = window.coachPhase);
      l.push({ id: "jarvis-jm", type: "match", titre: eq.name + " vs Jarvis", date: window.gmAuj(), heure: "15h00", lieu: "Gymnase Démo", equipe: eq.name, convocations: eq.members.slice(0, 8), presences: {}, score: p === "termine" ? { adversaire: "Jarvis", asmb: 50, adv: 40 } : null });
      localStorage.setItem("asmb_events", JSON.stringify(l)); window.coachPhase = () => p; window.navToCoach("equipe");
      const ok = [...document.querySelectorAll("#scr-coach-equipe .jmc-main, #scr-coach-equipe .jm3-main button")].some((b) => b.offsetParent);
      localStorage.setItem("asmb_events", JSON.stringify(l.filter((e) => e.id !== "jarvis-jm"))); window.coachPhase = vraie;
      if (!ok) throw new Error("écran du jour de match absent");
    }, ph);
    // Listes de la saison (js/19d) : présences et matchs, chez le joueur et chez le parent.
    if (nom === "joueur" || nom === "parent") for (const quoi of ["presences", "matchs"]) await action(page, journal, ou + " › liste " + quoi, async (q) => {
      const j = localStorage.getItem("asmb_profile") === "joueur";
      if (j) { window.navToJoueur("home"); for (let i = 0; i < 60 && !document.querySelector(".joueur-bas"); i++) await new Promise((r) => setTimeout(r, 50)); }
      else window.navToParent("home");
      if (q === "presences") (j ? window.joueurPresences : () => window.parentListe(q))(); else (j ? window.joueurMatchs : () => window.parentListe(q))();
      if (!document.querySelector(".gm-sheet .ls-ligne")) throw new Error("liste vide : " + q);
      document.querySelectorAll(".gm-sheet .ls-onglets button").forEach((b) => b.click());
      document.querySelectorAll(".gm-sheet").forEach((x) => x.remove());
    }, quoi);
    // Carte joueur (js/06l-carte.js) : depuis l'accueil de la famille, ou depuis la fiche côté club.
    if (nom === "parent" || nom === "joueur" || nom === "dirigeant") await action(page, journal, ou + " › carte joueur", async () => {
      if (localStorage.getItem("asmb_profile") === "dirigeant") { window.ficheRapideOuvrir("demo-u13-j0"); document.getElementById("fr-carte").click(); }
      else {
        const joueur = localStorage.getItem("asmb_profile") === "joueur";
        if (joueur) window.navToJoueur("home"); else window.navToParent("home");
        const ou = joueur ? "#joueur-content [data-ma-carte]" : "#parent-cartes button";
        for (let i = 0; i < 60 && !document.querySelector(ou); i++) await new Promise((r) => setTimeout(r, 50));
        const b = document.querySelector(ou);
        if (!b) throw new Error("bouton de la carte absent de l'accueil");
        b.click();
      }
      for (let i = 0; i < 40 && !document.querySelector(".gm-sheet [data-carte]"); i++) await new Promise((r) => setTimeout(r, 50));
      if (!document.querySelector(".gm-sheet [data-carte]")) throw new Error("carte du joueur absente");
      const f = document.getElementById("modal-fiche-view"); if (f) f.style.display = "none";
    });
    if (nom === "dirigeant" || nom === "coach" || nom === "parent" || nom === "joueur") await visites(page, journal, ou, libTaille);
    // Fenêtres du jour : « À faire aujourd'hui » (dirigeant), « Match demain » (parent).
    await action(page, journal, ou + " › fenêtre du jour", () => {
      const p = localStorage.getItem("asmb_profile");
      if (p === "dirigeant") { window.rjTaches(); window.rjDirigeant(); }
      if (p === "parent") window.rjParent();
      const m = document.getElementById("rj-modale"); if (m) m.remove();
    });
    if (nom === "dirigeant" || nom === "coach") {
      // Nouvel entraînement : la case « Répéter chaque semaine » annonce le nombre créé.
      await action(page, journal, ou + " › répéter chaque semaine", () => {
        window.showAddEvent("entrainement");
        const box = document.getElementById("ev-rep-box");
        if (!box || box.style.display === "none") throw new Error("case Répéter absente");
        const d = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
        document.getElementById("ev-date").value = d;
        const c = document.getElementById("ev-rep-on"); c.checked = true; c.dispatchEvent(new Event("change"));
        box.querySelector('[data-rep="4"]').click();
        if (window.evRepDates(d, "4").length !== 4) throw new Error("4 semaines ≠ 4 dates");
        if (!/4/.test(document.getElementById("ev-modal-btn").textContent)) throw new Error("bouton sans le nombre");
        window.closeModal("modal-event-full");
      });
      // Supprimer un entraînement d'une série : choix « celui-ci / les suivants / toute la série ».
      await action(page, journal, ou + " › supprimer une série", () => {
        const avant = window.getEvents().slice(), base = "jv" + Date.now(), t0 = Date.now();
        const serie = [0, 1, 2, 3].map((i) => ({ id: base + "-r" + i, titre: "Test série", type: "entrainement", date: new Date(t0 + (i + 1) * 7 * 86400000).toISOString().slice(0, 10), equipe: "", recurrent: true, serieId: base, presences: {} }));
        window.saveEvents(avant.concat(serie));
        window.deleteEvent(serie[1].id);
        const f = document.querySelector(".gm-sheet");
        if (!f) throw new Error("le choix de suppression d'une série ne s'ouvre pas");
        const b = [...f.querySelectorAll("button")];
        const suiv = b.find((x) => /Celui-ci et les suivants \(3\)/.test(x.textContent));
        if (!suiv || !b.some((x) => /Toute la série \(4\)/.test(x.textContent))) throw new Error("boutons de suppression de série incomplets");
        suiv.click();
        const reste = window.getEvents().filter((e) => e.serieId === base).length;
        window.saveEvents(avant);
        document.querySelectorAll("#toast-stack > div").forEach((x) => x.remove());
        if (reste !== 1) throw new Error("« Celui-ci et les suivants » a laissé " + reste + " événement(s) au lieu de 1");
      });
      // Affiche d'un match (avant-match et résultat) : l'écran s'ouvre et dessine l'image.
      await action(page, journal, ou + " › affiche du match", () => {
        const m = window.getEvents().find((e) => e.type === "match");
        if (!m) return;
        window.afficheMatch(m.id);
        const cv = document.getElementById("afm-cv");
        if (!cv || !cv.width) throw new Error("l'affiche du match ne s'affiche pas");
        document.getElementById("afm-ecran").remove();
      });
    }
    // Plusieurs clubs : avec 2 clubs, le titre de l'en-tête devient un menu « Mes clubs ».
    await action(page, journal, ou + " › mes clubs", () => {
      const ecran = { dirigeant: "portal", coach: "coach-equipe", parent: "parent-home", joueur: "joueur", benevole: "benevole-home", bureau: "bureau" }[localStorage.getItem("asmb_profile")] || "portal";
      window.stack = [ecran]; window.showScr(ecran);
      window.GM_MES_CLUBS = [{ clubId: window.CURRENT_CLUB_ID, nom: "Club", roles: ["dirigeant"] }, { clubId: "autre", nom: "Autre club", roles: ["parent"], nonLus: 3 }];
      window.mcMajEntete(ecran);
      const h = document.querySelector(".hdr .hinfo");
      if (window.MC_ECRANS.indexOf(ecran) >= 0) {
        if (!h.classList.contains("gm-mc")) throw new Error("menu Mes clubs absent de l'en-tête");
        if (!h.classList.contains("gm-mc-nl")) throw new Error("point rouge des notifications absent");
        h.click();
        if (!document.querySelector(".gm-sheet")) throw new Error("Mes clubs ne s'ouvre pas");
        document.querySelector(".gm-sheet").remove();
      }
      window.GM_MES_CLUBS = []; window.mcMajEntete(ecran);
    });
    if (nom === "dirigeant" || nom === "coach") {
      // Recherche partout (loupe) : on tape 2 lettres, la fenêtre doit montrer des résultats.
      await action(page, journal, ou + " › recherche", () => {
        const b = document.getElementById("hdr-search-btn");
        if (!b || b.style.display === "none") throw new Error("loupe absente de l'en-tête");
        b.click();
        const i = document.getElementById("rech-input"); i.value = "an"; i.dispatchEvent(new Event("input"));
      });
      if (nom === "dirigeant") {
        // Compta : la fenêtre « Virement entre comptes » doit s'ouvrir (Premium en démo), puis on la ferme.
        await action(page, journal, ou + " › virement entre comptes", () => {
          if (typeof window.hasPremium === "function" && !window.hasPremium()) return;
          window.openComptaVirement();
          if (!document.getElementById("vir-de")) throw new Error("fenêtre virement absente");
          document.querySelector(".gm-sheet").remove();
        });
        // Taille du texte (Paramètres) : « Très grand » agrandit l'affichage, puis on revient à Normal.
        await action(page, journal, ou + " › taille du texte", () => {
          const avant = window.gmZoom();
          localStorage.setItem("gm_taille_texte", "1.3"); window.gmZoomAppliquer();
          const apres = window.gmZoom();
          localStorage.removeItem("gm_taille_texte"); window.gmZoomAppliquer();
          if (!(apres > avant)) throw new Error("la taille du texte ne change pas l'affichage");
          if (Math.abs(window.gmZoom() - avant) > 0.001) throw new Error("retour à Normal raté");
        });
        // Pôles du club : la fenêtre « Gérer les pôles » s'ouvre (ordinateur) et liste les pôles, puis on la ferme.
        await action(page, journal, ou + " › gérer les pôles", () => {
          if (typeof window.polesClubGerable !== "function" || !window.polesClubGerable()) return;
          window.polesClubGerer();
          const m = document.getElementById("modal-poles-club");
          if (!m || !m.textContent.includes("Gérer les pôles")) throw new Error("fenêtre des pôles absente");
          m.remove();
        });
        // Composition d'équipe : sur un match d'une équipe seniors de la démo, l'écran doit s'ouvrir avec le terrain.
        await action(page, journal, ou + " › composition d'équipe", () => {
          const ev = window.getEvents().find((e) => window.compoBoutonCarte(e));
          if (!ev) return;
          const t = window.compoEquipe(ev);
          if (!window.compoActive(t)) return;
          window.compoOuvrir(ev.id);
          if (!window.compoEtat) return;
          if (!document.getElementById("compo-cour")) throw new Error("terrain de la composition absent");
          document.getElementById("compo-ecran").remove(); window.compoEtat = null;
        });
        // Bilan d'un stage : écran Évaluer, classement, envoi aux parents.
        await action(page, journal, ou + " › bilan du stage", async () => {
          const fenetre = () => [...document.querySelectorAll(".gm-sheet")].pop();
          window.stack = ["portal"]; window.openLiveEval("demo-stage-ts");
          for (let i = 0; i < 50 && !document.getElementById("live-eval-bilan"); i++) await new Promise((r) => setTimeout(r, 100));
          if (!document.getElementById("live-eval-bilan")) throw new Error("bloc du bilan absent");
          for (let i = 0; i < 50 && !document.querySelector("#live-eval-players > div button"); i++) await new Promise((r) => setTimeout(r, 100));
          window.bilanVoirClassement();
          if (!/présent \d\/\d/.test((fenetre() || {}).textContent || "")) throw new Error("classement vide");
          document.querySelector(".bilan-ligne").click();
          if (!/Voir son PDF/.test((fenetre() || {}).textContent || "")) throw new Error("fiche individuelle absente");
          window.bilanFermer();
          window.bilanFermer();
          window.bilanEnvoyer();
          if (!/WhatsApp/.test((fenetre() || {}).textContent || "")) throw new Error("envoi aux parents : aucun bouton WhatsApp");
          window.bilanFermer();
        });
        // Écran du club ouvert depuis une notification, sans passer par l'accueil : la barre se construit quand même.
        await action(page, journal, ou + " › barre du bas sans accueil", async () => {
          window.RACC.profil = ""; window.RACC.items = []; document.getElementById("bnav-main").innerHTML = "";
          window.stack = ["portal", "communaute"]; window.showScr("communaute");
          if (document.querySelectorAll("#bnav-main .bni").length < 3 || !window.RACC.items.length) throw new Error("barre du bas absente");
        });
        // Ajout au stage par catégorie : liste des licenciés, puis retour.
        await action(page, journal, ou + " › ajout par catégorie", async () => {
          const ev = window.getEvents().find((e) => e.id === "demo-stage-ts");
          window.evtjAjouter(ev, { jours: [] }, () => {});
          const f = () => [...document.querySelectorAll(".gm-sheet")].pop();
          for (let i = 0; i < 50 && !(f() && f().querySelector("input[type=checkbox]")); i++) await new Promise((r) => setTimeout(r, 100));
          if (!f() || !f().querySelector("input[type=checkbox]")) throw new Error("liste des licenciés vide");
          f().remove();
        });
        // Plaquette du coach : sur un match, l'écran plein écran doit s'ouvrir avec le terrain et les pions.
        await action(page, journal, ou + " › plaquette", () => {
          const ev = window.getEvents().find((e) => window.plqBoutonCarte(e));
          if (!ev) return;
          window.plqOuvrir(ev.id);
          if (!document.querySelector("#plq-court svg")) throw new Error("terrain de la plaquette absent");
          if (!document.querySelector("#plq-stage .plq-ballon")) throw new Error("ballon de la plaquette absent");
          window.plqFermer();
          if (document.getElementById("plq-ecran")) throw new Error("la plaquette ne se ferme pas");
        });
        // Plateau baby : la fenêtre du club (compteur d'équipes, clubs inscrits) puis la page publique et son formulaire.
        await action(page, journal, ou + " › plateau baby", async () => {
          const ev = window.getEvents().find((e) => e.type === "plateau");
          if (!ev) return;
          window.plateauOuvrir(ev.id);
          for (let i = 0; i < 50 && !/clubs? inscrits/i.test((document.querySelector(".gm-sheet") || {}).textContent || ""); i++) await new Promise((r) => setTimeout(r, 100));
          const t = (document.querySelector(".gm-sheet") || {}).textContent || "";
          if (!/8 \/ 12/.test(t) || !/Basket Club Voisin/.test(t)) throw new Error("plateau : compteur ou clubs inscrits absents");
          const bg = [...document.querySelectorAll(".gm-sheet button")].find((x) => x.textContent === "Groupes & ateliers");
          if (!bg) throw new Error("plateau : bouton « Groupes & ateliers » absent");
          bg.click();
          const shs = document.querySelectorAll(".gm-sheet"), sg = shs[shs.length - 1];
          [...sg.querySelectorAll("button")].find((x) => x.textContent === "Répartir automatiquement").click();
          await new Promise((r) => setTimeout(r, 200));
          if (!/Groupe rouge/.test(sg.textContent)) throw new Error("plateau : répartition en groupes absente");
          [...sg.querySelectorAll("button")].find((x) => x.textContent === "+ Ajouter un atelier").click();
          if (!sg.querySelector("table")) throw new Error("plateau : tournante des ateliers absente");
          document.querySelectorAll(".gm-sheet").forEach((x) => x.remove());
          window.showPlateauPublic("demo__" + ev.id);
          for (let i = 0; i < 50 && !/Inscrire mon club/.test((document.getElementById("plateau-public-content") || {}).textContent || ""); i++) await new Promise((r) => setTimeout(r, 100));
          const b = [...document.querySelectorAll("#plateau-public-content button")].find((x) => /Inscrire mon club/.test(x.textContent));
          if (!b) throw new Error("page publique du plateau : bouton d'inscription absent");
          b.click();
          if (!document.getElementById("pl-club") || !document.getElementById("pl-eq")) throw new Error("formulaire d'inscription du plateau absent");
          document.querySelector(".gm-sheet").remove();
          window.gmModePublic(false); window.stack = ["portal"]; window.showScr("portal");
        });
      }
      if (libTaille === "téléphone") {
        // Bouton + : il doit être sur l'accueil, s'ouvrir, puis chaque geste disponible doit marcher.
        await action(page, journal, ou + " › bouton +", (n) => {
          window.stack = [{ coach: "coach-equipe", bureau: "bureau", secretaire: "bureau", tresorier: "bureau" }[n] || "portal"]; window.showScr(window.stack[0]);
          const b = document.getElementById("gm-plus-fab");
          if (!b || b.style.display === "none") throw new Error("bouton + absent de l'accueil");
          b.click();
        }, nom);
        const gestes = await page.evaluate(() => window.plusDisponibles().map((g) => g.id));
        for (const g of gestes) await action(page, journal, ou + " › geste " + g, (x) => {
          const n = localStorage.getItem("asmb_profile"); window.stack = [{ coach: "coach-equipe", bureau: "bureau", secretaire: "bureau", tresorier: "bureau" }[n] || "portal"]; window.showScr(window.stack[0]);
          window.PLUS_GESTES.find((y) => y.id === x).go();
        }, g);
      }
    }
  } catch (e) {
    await echec(page, ou, "Jarvis interrompu : " + String(e.message).split("\n")[0]);
  }
  await ctx.close();
}

async function pagesPubliques(navigateur, base) {
  console.log("• pages publiques");
  const { ctx, page, journal } = await nouvelOnglet(navigateur, base, TELEPHONE);
  const pages = [["tournoi", "/tournoi/index.html"], ["buvette", "/buvette/index.html"], ["bénévole", "/benevole/index.html"],
    ["fil", "/fil/index.html"], ["bilan du stage", "/bilan/index.html?e=ROBOT__ROBOT"], ["inscription", "/index.html?inscription=ROBOT"], ["présence du tournoi", "/tournoi-amitie/index.html"], ["page du club", "/index.html?vitrine=ROBOT"]];
  for (const [nom, url] of pages) {
    if (!existsSync(join(RACINE, url.split("?")[0]))) { await echec(page, "page " + nom, "fichier absent"); continue; }
    await page.goto(base + url, { waitUntil: "load" }).catch(() => {});
    await page.waitForTimeout(2500);
    const err = journal.erreurs.splice(0), fic = journal.fichiers.splice(0);
    for (const e of err) await echec(page, "page " + nom, "erreur « " + e + " »");
    for (const f of fic) await echec(page, "page " + nom, "fichier " + f);
    const n = await page.evaluate(() => document.body ? document.body.innerText.trim().length : 0);
    if (n < 10) await echec(page, "page " + nom, "page vide");
  }
  await ctx.close();
}

// Le bug du 31/10/2026 : mise à jour, puis réseau qui coupe sur un script au lancement suivant.
async function reseauCoupe(navigateur, base) {
  console.log("• réseau coupé juste après une mise à jour");
  const ou = "réseau coupé";
  const { ctx, page, journal } = await nouvelOnglet(navigateur, base, TELEPHONE, { sw: true });
  try {
    await ouvrirDemo(page, journal, base, "dirigeant", ou + " (1er lancement)");
    await page.waitForFunction(() => navigator.serviceWorker && navigator.serviceWorker.controller, null, { timeout: 15000 }).catch(() => {});
    await ctx.route("**/version.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: '{"v":"9999999999"}' }));
    await page.reload({ waitUntil: "load" });
    await page.waitForTimeout(6000); // le nouveau service worker remplit sa réserve
    const scripts = await page.$$eval('script[src^="js/"]', (s) => s.map((x) => x.getAttribute("src")));
    const cible = scripts[Math.floor(scripts.length * 0.7)];
    await ctx.route("**/" + cible + "*", (r) => r.abort());
    journal.erreurs.length = 0; journal.fichiers.length = 0;
    await page.reload({ waitUntil: "load" });
    await page.waitForTimeout(5000);
    const err = journal.erreurs.splice(0);
    journal.fichiers.splice(0); // l'échec réseau est voulu ici
    for (const e of err) await echec(page, ou, "erreur « " + e + " » (fichier coupé : " + cible + ")");
    const etat = await page.evaluate(() => { const on = document.querySelector(".scr.on"); return { n: on ? on.innerText.trim().length : 0, reprise: !!document.getElementById("gm-reprise") }; });
    if (etat.n < 40 && !etat.reprise) await echec(page, ou, "écran bloqué sans message (fichier coupé : " + cible + ")");
    notes.push("réseau coupé sur " + cible + " : " + (etat.n >= 40 ? "appli affichée depuis la réserve" : "message « Réessayer »"));
  } catch (e) {
    await echec(page, ou, "Jarvis interrompu : " + String(e.message).split("\n")[0]);
  }
  await ctx.close();
}

// JARVIS_PART = morceaux à passer (séparés par des virgules), pour les répartir sur plusieurs machines en parallèle :
// dirigeant-tel, dirigeant-ordi, coach, parent, joueur, benevole (ou <profil>-tel / <profil>-ordi), divers (petits écrans,
// pages publiques, réseau coupé). Sans rien : tout (comme avant).
const PARTS = (process.env.JARVIS_PART || "").split(",").map((x) => x.trim()).filter(Boolean);
const veut = (p) => !PARTS.length || PARTS.includes(p);
const t0 = Date.now();
await rm(CAPTURES, { recursive: true, force: true });
const srv = await serveur();
const base = "http://127.0.0.1:" + srv.address().port;
const navigateur = await chromium.launch();
try {
  for (const nom of ["dirigeant", "coach", "parent", "joueur", "benevole", "secretaire", "tresorier"]) {
    if (veut(nom) || veut(nom + "-tel")) await profil(navigateur, base, nom, TELEPHONE, "téléphone");
    if (veut(nom) || veut(nom + "-ordi")) await profil(navigateur, base, nom, ORDI, "ordinateur");
  }
  // Visite guidée sur des écrans plus petits (petit téléphone, fenêtre basse d'ordinateur) : rien coupé au milieu.
  if (veut("divers")) for (const [taille, lib] of [[{ width: 375, height: 667 }, "petit téléphone"], [{ width: 800, height: 600 }, "fenêtre basse"]]) {
    const ou = "dirigeant (" + lib + ")";
    console.log("• " + ou + " · visite guidée");
    const { ctx, page, journal } = await nouvelOnglet(navigateur, base, taille);
    try { await ouvrirDemo(page, journal, base, "dirigeant", ou); await fermer(page); await visites(page, journal, ou, "téléphone"); }
    finally { await ctx.close(); }
  }
  if (veut("divers")) await pagesPubliques(navigateur, base);
  if (veut("divers")) await reseauCoupe(navigateur, base);
} finally {
  await navigateur.close();
  srv.close();
}
if (process.env.ROBOT_DETAIL) for (const v of vus) console.log("  ✓ " + v);
for (const n of notes) console.log("  · " + n);
console.log("  " + nVerifs + " écrans vérifiés");
const duree = Math.round((Date.now() - t0) / 1000);
if (echecs.length) {
  console.log("\n✗ Jarvis : " + echecs.length + " problème(s) en " + duree + " s — mise en ligne bloquée");
  if (process.env.GITHUB_ACTIONS) for (const e of echecs.slice(0, 30)) console.log("::error title=Jarvis::" + e.replace(/%/g, "%25").replace(/\n/g, " "));
  process.exit(1);
}
console.log("\n✓ Jarvis : tout est bon (" + duree + " s)");
