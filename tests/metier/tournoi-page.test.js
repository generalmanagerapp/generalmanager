import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";
import { fileURLToPath } from "node:url";
const html=fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)),"../../tournoi/index.html"),"utf8");
const scripts=[...html.matchAll(/<script(?![^>]*src)(?![^>]*type="module")[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
const code=scripts.sort((a,b)=>b.length-a.length)[0];
const store={};
function stub(){ const o=new Proxy(function(){},{get:(t,k)=>{ if(k==="style"||k==="classList"||k==="dataset") return new Proxy({},{get:()=>()=>{},set:()=>true}); if(k==="querySelectorAll") return ()=>[]; if(k==="querySelector") return ()=>null; if(k==="innerHTML"||k==="textContent"||k==="value") return t["_"+String(k)]||""; if(k==="hidden") return false; if(k==="getAttribute") return ()=>null; if(k==="contains") return ()=>true; return ()=>stub(); }, set:(t,k,v)=>{ t["_"+String(k)]=v; if(k==="innerHTML") store[t.id||"?"]=v; return true; }, apply:()=>stub()}); return o; }
const els={};
class El { constructor(){ this.innerHTML=""; this.hidden=true; this.attrs={}; this.cls=new Set(); this.classList={add:(c)=>this.cls.add(c),remove:(c)=>this.cls.delete(c),toggle(){}}; this.style={}; }
  getAttribute(k){ return k in this.attrs?this.attrs[k]:null; } setAttribute(k,v){ this.attrs[k]=String(v); } removeAttribute(k){ delete this.attrs[k]; } addEventListener(){} }
const tvEls={ "tv-sp":new El(), "tv-fin":new El(), "tv-win":new El(), "tv-ann":new El(), tv:new El() };
const document={getElementById:(id)=>{ if(!els[id]){ const e=stub(); els[id]=e; } return els[id]; },querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){},body:{contains:()=>true},documentElement:{style:{setProperty(){}},setAttribute(){},requestFullscreen:null},createElement:()=>stub(),head:stub(),title:""};
let appHtml="";
const appEl={set innerHTML(v){appHtml=v;},get innerHTML(){return appHtml;},style:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},hidden:false};
document.getElementById=(id)=>id==="app"?appEl:tvEls[id]?tvEls[id]:(els[id]||(els[id]=stub()));
const ls={}; 
const win={scrollY:0,scrollTo(){},addEventListener(){},matchMedia:()=>({matches:false}),QRCode:undefined,localStorage:{getItem:k=>ls[k]??null,setItem:(k,v)=>{ls[k]=String(v);},removeItem:k=>{delete ls[k];}}};
const ctx={document,window:win,localStorage:win.localStorage,location:{search:"",hash:"",origin:"https://x",pathname:"/tournoi/",replace(){}},history:{replaceState(){}},navigator:{userAgent:"x"},setInterval(){},setTimeout(){},clearInterval(){},requestAnimationFrame(){},cancelAnimationFrame(){},fetch:()=>Promise.resolve({json:()=>Promise.resolve({ok:true})}),console,Date,Math,JSON,Object,Array,String,Number,Promise,RegExp,Error,Intl,parseInt,parseFloat,isNaN,encodeURIComponent,decodeURIComponent};
ctx.window=Object.assign(ctx.window,ctx); ctx.self=ctx.window;
vm.createContext(ctx);
vm.runInContext(code+"\n;this.TRN=TRN;",ctx);
const P={clubId:"c",eventId:"e",titre:"T",date:new Date().toISOString().slice(0,10),terrains:1,typesTerrains:["int"],equipes:[{id:"a",nom:"Alpha",cat:"U13",club:"X"},{id:"b",nom:"Beta",cat:"U13"},{id:"c",nom:"Gamma",cat:"U13"},{id:"d",nom:"Delta",cat:"U13"}],
 poules:{U13:[{nom:"A",equipes:["a","b"]},{nom:"B",equipes:["c","d"]}]},
 matchs:[{id:"m1",cat:"U13",phase:"poule",poule:"A",label:"Poule A",terrain:1,debut:"10:00",fin:"10:20",a:"a",b:"b"},{id:"m2",cat:"U13",phase:"poule",poule:"B",label:"Poule B",terrain:1,debut:"10:30",fin:"10:50",a:"c",b:"d"},
  {id:"m3",cat:"U13",phase:"finale",label:"Finale",terrain:1,debut:"11:00",fin:"11:20",a:null,b:null,aRef:{r:"rang",rang:1,poule:"A"},bRef:{r:"rang",rang:1,poule:"B"}}],
 resultats:{m1:{sa:12,sb:8,statut:"termine"}},points:null,arriveeOn:true,arriveeLimiteMs:Date.now()+3600000,absentes:[],jourJ:true};

// Page publique du tournoi (tournoi/index.html) exécutée dans un faux navigateur : fiche d'équipe, confirmation
// d'arrivée, fin estimée, alerte d'horaire modifié, règle de départage.
function ouvrir(tab, fav, etat) {
  Object.keys(ls).forEach((k) => delete ls[k]);
  ls["gm_trn_fav_T1"] = fav; ls["gm_trn_codes"] = JSON.stringify({ T1: "ABCDEF" }); ls["gm_trn_tab"] = tab;
  Object.assign(ls, etat || {});
  vm.runInContext('TRN.init("T1")', ctx); if (tab === "equipe") ctx.TRN.equipe(fav, "ABCDEF"); ctx.TRN.donnees(P, {});
  return appHtml;
}
describe("Page publique du tournoi", () => {
  it("fiche d'équipe : parcours, adversaires à venir, chemin vers la finale", () => {
    const h = ouvrir("equipe", "a");
    assert.match(h, /Fiche d'équipe/); assert.match(h, /Parcours/); assert.match(h, /12 – 8/);
    assert.match(h, /Adversaires à venir/); assert.match(h, /Chemin vers la finale/);
  });
  it("confirmation d'arrivée : bouton avant l'heure limite, plus rien d'actif après, ✅ une fois confirmée", () => {
    assert.match(ouvrir("equipe", "a"), /Nous sommes arrivés/);
    assert.doesNotMatch(ouvrir("equipe", "a", { gm_trn_arr_T1_ABCDEF: "1" }), /data-arrivee/);
    assert.match(ouvrir("equipe", "a", { gm_trn_arr_T1_ABCDEF: "1" }), /Arrivée confirmée/);
    const avant = P.arriveeLimiteMs; P.arriveeLimiteMs = Date.now() - 1000;
    try { const h = ouvrir("equipe", "a"); assert.doesNotMatch(h, /data-arrivee/); assert.match(h, /Délai de confirmation dépassé/); } finally { P.arriveeLimiteMs = avant; }
  });
  it("pas de bouton d'arrivée sans code d'équipe, ni pour une autre équipe que celle du code", () => {
    Object.keys(ls).forEach((k) => delete ls[k]);
    ls["gm_trn_fav_T1"] = "a"; ls["gm_trn_tab"] = "equipe";
    vm.runInContext('TRN.init("T1")', ctx); ctx.TRN.donnees(P, {});
    assert.doesNotMatch(appHtml, /data-arrivee/);
    ouvrir("equipe", "a"); // le code ABCDEF est celui de l'équipe a
    ls["gm_trn_fav_T1"] = "b"; ctx.TRN.donnees(P, {}); // l'appareil suit maintenant l'équipe b
    assert.doesNotMatch(appHtml, /data-arrivee/);
  });
  it("fin estimée affichée sur la vue Matchs", () => { assert.match(ouvrir("matchs", "a"), /Fin estimée/); });
  it("horaire modifié : bandeau avec ancienne et nouvelle heure", () => {
    const h = ouvrir("equipe", "c", { gm_trn_vu_T1: JSON.stringify({ m2: "10:00", m3: "11:00" }) });
    assert.match(h, /Horaire modifié/); assert.match(h, /Match retardé/); assert.match(h, /avant 10:00/);
  });
  it("classement : règle de départage affichée sous la poule", () => {
    assert.match(ouvrir("classements", "a"), /Égalité de points : écart de points/);
  });
});

const PNG = "data:image/png;base64,iVBORw0KGgo=";
const avecSponsors = (sp, fn) => { const avant = P.sponsors; P.sponsors = sp; try { return fn(); } finally { P.sponsors = avant; } };
const clore = (ts) => ({ m1: { matchId: "m1", sa: 12, sb: 8, le: ts, statut: "termine" } });
function tvOuvert(sp, live, ter) {
  Object.keys(ls).forEach((k) => delete ls[k]);
  vm.runInContext('TRN.init("T1")', ctx); ctx.TRN.donnees(P, live || {}); ctx.TRN.live(live || {}); ctx.TRN.tvEtat(ter);
  return { sp: tvEls["tv-sp"], fin: tvEls["tv-fin"] };
}
describe("Grand écran : partenaires", () => {
  it("aucun partenaire : affichage classique (rien d'affiché)", () => {
    const t = avecSponsors(undefined, () => tvOuvert());
    assert.equal(t.sp.hidden, true); assert.equal(t.fin.hidden, true);
  });
  it("un seul partenaire : bandeau fixe, pas de défilement ; écran de fin avec lui seul", () => {
    avecSponsors({ duree: 8, clubs: false, items: [{ nom: "Boulangerie Dupont", logo: PNG, t: [] }] }, () => {
      const t = tvOuvert(null, clore(Date.now() - 2000));
      assert.equal(t.sp.hidden, false); assert.match(t.sp.innerHTML, /sp-un/); assert.doesNotMatch(t.sp.innerHTML, /sp-def/);
      assert.equal(t.fin.hidden, false); assert.match(t.fin.innerHTML, /Merci à nos partenaires/); assert.match(t.fin.innerHTML, /Boulangerie Dupont/); assert.match(t.fin.innerHTML, /12 – 8/);
    });
  });
  it("plusieurs partenaires : bandeau qui défile ; l'écran de fin fait tourner les partenaires", () => {
    const sp = { duree: 5, clubs: false, items: [{ nom: "Alpha Sport", logo: "", t: [] }, { nom: "Beta Auto", logo: "", t: [] }] };
    avecSponsors(sp, () => {
      assert.match(tvOuvert().sp.innerHTML, /sp-def/);
      assert.match(tvOuvert(null, clore(Date.now() - 1000)).fin.innerHTML, /Alpha Sport/);
      assert.match(tvOuvert(null, clore(Date.now() - 6000)).fin.innerHTML, /Beta Auto/);
    });
  });
  it("l'écran de fin s'arrête après la durée prévue", () => {
    avecSponsors({ duree: 5, clubs: false, items: [{ nom: "Seul", logo: "", t: [] }] }, () => {
      assert.equal(tvOuvert(null, clore(Date.now() - 6000)).fin.hidden, true);
    });
  });
  it("partenaires par terrain : chaque écran de terrain a les siens", () => {
    const sp = { duree: 5, clubs: false, items: [{ nom: "Pour le terrain 1", logo: "", t: [1] }, { nom: "Pour le terrain 2", logo: "", t: [2] }] };
    avecSponsors(sp, () => {
      assert.match(tvOuvert(null, {}, 1).sp.innerHTML, /Pour le terrain 1/); assert.doesNotMatch(tvOuvert(null, {}, 1).sp.innerHTML, /Pour le terrain 2/);
      assert.match(tvOuvert(null, {}, 2).sp.innerHTML, /Pour le terrain 2/);
    });
  });
  it("sécurité : texte échappé, logo non data:image ou SVG refusé", () => {
    const sp = { duree: 5, clubs: false, items: [{ nom: "<img src=x onerror=alert(1)>", logo: "https://evil.example/x.png", t: [] }, { nom: "Svg", logo: "data:image/svg+xml;base64,PHN2Zz4=", t: [] }] };
    avecSponsors(sp, () => {
      const h = tvOuvert().sp.innerHTML;
      assert.doesNotMatch(h, /<img src=x/); assert.match(h, /&lt;img/); assert.doesNotMatch(h, /evil\.example/); assert.doesNotMatch(h, /svg\+xml/);
    });
  });
});

// ── Écran du vainqueur et annonce du speaker ──
const finalesP = () => ({
  ...P, equipes: [...P.equipes], poules: P.poules,
  matchs: [
    { id: "m1", cat: "U13", phase: "poule", poule: "A", label: "Poule A", terrain: 1, debut: "10:00", fin: "10:20", a: "a", b: "b" },
    { id: "m2", cat: "U13", phase: "poule", poule: "B", label: "Poule B", terrain: 1, debut: "10:30", fin: "10:50", a: "c", b: "d" },
    { id: "m4", cat: "U13", phase: "finale", label: "Petite finale", terrain: 1, debut: "11:00", fin: "11:20", a: "b", b: "d" },
    { id: "m3", cat: "U13", phase: "finale", label: "Finale", terrain: 1, debut: "11:30", fin: "11:50", a: "a", b: "c" },
  ],
  resultats: { m1: { sa: 12, sb: 8, statut: "termine" }, m2: { sa: 9, sb: 7, statut: "termine" }, m4: { sa: 10, sb: 6, statut: "termine" }, m3: { sa: 15, sb: 11, statut: "termine" } },
});
function tvVictoireDe(page, live, ter) {
  Object.keys(ls).forEach((k) => delete ls[k]);
  vm.runInContext('TRN.init("T1")', ctx); ctx.TRN.donnees(page, live || {}); ctx.TRN.live(live || {}); ctx.TRN.tvEtat(ter);
  return { win: tvEls["tv-win"], ann: tvEls["tv-ann"] };
}
describe("Grand écran : vainqueur et annonce", () => {
  it("juste après la finale : écran du vainqueur avec 2e et 3e", () => {
    const p = finalesP(); p.matchs = p.matchs.filter((m) => m.id !== "m4"); delete p.resultats.m4; p.matchs.push({ id: "m5", cat: "U13", phase: "finale", label: "Match pour la 5e place", terrain: 1, debut: "12:00", fin: "12:20", a: "b", b: "d" });
    const t = tvVictoireDe(p, { m3: { matchId: "m3", sa: 15, sb: 11, le: Date.now() - 3000, statut: "termine" } });
    assert.equal(t.win.hidden, false);
    assert.match(t.win.innerHTML, /Finale terminée/); assert.match(t.win.innerHTML, /Vainqueur/); assert.match(t.win.innerHTML, /Alpha/);
    assert.match(t.win.innerHTML, /🥈/);
  });
  it("45 secondes après la finale, l'écran disparaît tant que le tournoi n'est pas terminé", () => {
    const p = finalesP(); delete p.resultats.m4; // la petite finale reste à jouer
    const t = tvVictoireDe(p, { m3: { matchId: "m3", sa: 15, sb: 11, le: Date.now() - 60000, statut: "termine" } });
    assert.equal(t.win.hidden, true);
  });
  it("tournoi entièrement terminé : l'écran reste, avec « Tournoi terminé » et le remerciement", () => {
    const t = tvVictoireDe(finalesP(), { m3: { matchId: "m3", sa: 15, sb: 11, le: Date.now() - 600000, statut: "termine" } });
    assert.equal(t.win.hidden, false); assert.match(t.win.innerHTML, /Tournoi terminé/); assert.match(t.win.innerHTML, /Merci à toutes les équipes/);
  });
  it("annonce du speaker : affichée jusqu'à l'heure prévue, échappée, jamais au-delà de 2 minutes ni périmée", () => {
    const base = finalesP(); delete base.resultats.m3; delete base.resultats.m4;
    const avec = (a) => tvVictoireDe({ ...base, annonce: a }, {}).ann;
    let a = avec({ texte: "<b>Pause</b> de 10 min", jusqua: Date.now() + 20000 });
    assert.equal(a.hidden, false); assert.doesNotMatch(a.innerHTML, /<b>/);
    assert.equal(avec({ texte: "Vieille annonce", jusqua: Date.now() - 1000 }).hidden, true);
    assert.equal(avec({ texte: "Trop longue", jusqua: Date.now() + 3600000 }).hidden, true);
    assert.equal(avec({ texte: "", jusqua: Date.now() + 5000 }).hidden, true);
    assert.equal(avec(undefined).hidden, true);
  });
});

// ── Voix du grand écran ──
describe("Grand écran : voix de l'annonce", () => {
  const dits = [];
  ctx.window.speechSynthesis = ctx.speechSynthesis = { cancel() {}, speak: (u) => dits.push(u.text), getVoices: () => [{ lang: "fr-FR" }] };
  ctx.SpeechSynthesisUtterance = function (t) { this.text = t; };
  const base = () => { const b = finalesP(); delete b.resultats.m3; delete b.resultats.m4; return b; };
  const annonce = (a) => tvVictoireDe({ ...base(), annonce: a }, {});
  it("jamais sans appui sur « Activer le son », même si l'annonce le demande", () => {
    dits.length = 0;
    annonce({ texte: "Pause", jusqua: Date.now() + 20000, le: Date.now(), voix: true });
    assert.equal(dits.length, 0);
  });
  it("son activé : lue une seule fois, seulement si le staff l'a demandé", () => {
    dits.length = 0; ctx.TRN.tvSonBascule(); assert.deepEqual(dits, ["Son activé"]);
    const le = Date.now();
    annonce({ texte: "Remise des prix", jusqua: Date.now() + 20000, le, voix: true });
    annonce({ texte: "Remise des prix", jusqua: Date.now() + 20000, le, voix: true });
    assert.deepEqual(dits, ["Son activé", "Remise des prix"]);
    annonce({ texte: "Sans voix", jusqua: Date.now() + 20000, le: le + 1, voix: false });
    annonce({ texte: "Sans le champ", jusqua: Date.now() + 20000, le: le + 2 });
    annonce({ texte: "Périmée", jusqua: Date.now() - 1000, le: le + 3, voix: true });
    assert.equal(dits.length, 2);
  });
  it("une nouvelle annonce est lue à son tour ; le son coupé, plus rien", () => {
    const n = dits.length; const le = Date.now() + 50;
    annonce({ texte: "Deuxième", jusqua: Date.now() + 20000, le, voix: true }); assert.equal(dits.length, n + 1);
    ctx.TRN.tvSonBascule();
    annonce({ texte: "Troisième", jusqua: Date.now() + 20000, le: le + 1, voix: true }); assert.equal(dits.length, n + 1);
  });
});

// ── Meilleurs marqueurs ──
describe("Page publique : meilleurs marqueurs", () => {
  const avec = (page, live) => { ouvrir("classements", "", {}); ctx.TRN.donnees(page, live || {}); if (live) ctx.TRN.live(live); return appHtml; };
  const joueurs = (n) => [{ n: "7", p: "Karim" }, { n: "9", p: "Sofiane" }].slice(0, n);
  const page = (ex) => ({ ...P, topMarqueurs: true, equipes: P.equipes.map((q) => ({ ...q, joueurs: q.id === "a" || q.id === "b" ? joueurs(2) : [] })), ...ex });
  it("option cochée sans point attribué : le titre est là avec une explication (pas de page muette)", () => {
    const h = avec(page(), {});
    assert.match(h, /Meilleurs marqueurs/); assert.match(h, /dès que des points seront attribués/);
  });
  it("option décochée : rien", () => {
    assert.doesNotMatch(avec({ ...page(), topMarqueurs: false }, {}), /Meilleurs marqueurs/);
  });
  it("points attribués par numéro : classement par moyenne, « Sans n° » ignoré", () => {
    const live = { m1: { matchId: "m1", sa: 12, sb: 8, le: Date.now(), statut: "termine", stats: { a: { "7": { p: 8, f: 1 }, "9": { p: 4, f: 0 }, "?": { p: 0, f: 0 } }, b: { "7": { p: 8, f: 0 } } } } };
    const h = avec(page(), live);
    assert.match(h, /Meilleurs marqueurs/); assert.match(h, /n°7 Karim/); assert.doesNotMatch(h, /n°\? /);
    assert.doesNotMatch(h, /dès que des points seront attribués/);
  });
});


describe("Grand écran : bouton du son", () => {
  it("reste au-dessus de l'écran du vainqueur et de fin de match (pas dans la barre du haut)", () => {
    const barre = html.split('<div class="tv-top">')[1].split('<div class="tv-main">')[0];
    assert.doesNotMatch(barre, /id="tv-son"/);
    const z = (c) => Number(html.match(new RegExp("\\." + c + "\\{[^}]*z-index:(\\d+)"))[1]);
    assert.ok(z("tv-son") > z("tv-win") && z("tv-son") > z("tv-fin") && z("tv-son") > z("tv-ann"));
  });
});

describe("Page publique : 1 contre 1", () => {
  it("score dans une colonne fixe au milieu (aligné d'une ligne à l'autre)", () => {
    assert.match(html, /class="dl" style="display:grid;grid-template-columns:minmax\(0,1fr\) 56px minmax\(0,1fr\)/);
  });
});
