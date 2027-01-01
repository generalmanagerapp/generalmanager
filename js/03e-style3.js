/* ===== 03e-style3.js — Nouveau style « 3.0 » (téléphone) =====
   html[data-gm3] allume le style (css/gm3.css) : fond en dégradé à la couleur du club, cartes en verre, accueil du
   dirigeant en 3 pages qu'on fait glisser (Pôles, Club, Gestion), ouverture en zoom, glisser vers le bas pour fermer.
   Tous les profils et les pages publiques de l'appli (gm3Public), sur téléphone (les 3 pages : dirigeant seul). Jamais
   sur ordinateur (.gm-desk). La connexion garde son propre style (.auth-salle, css/style.css) ; tournoi, fil, bénévole et buvette : js/00c-pub3.js. Le style est sombre : data-theme="dark" est posé tant qu'il est allumé, sans
   toucher au choix de la personne (localStorage asmb_theme). Depuis la 3.10 : « Mode sombre » décoché = version claire
   (data-gm3="clair", sans data-theme), coché = couleur du club ; pages publiques : couleur du club (« nuit » en sombre). */
var GM3={page:0, prof:0, touche:null, couleurs:null};
var GM3_IC={
  convocation:'<path d="M21 3 10 14M21 3l-7 18-4-7-7-4z"/>',
  bell:'<path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/>',
  cal:'<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M4 11h16M8 3v4M16 3v4"/>',
  chart:'<path d="M5 20V11M12 20V4M19 20v-7"/>', euro:'<path d="M17.2 7a6 7 0 1 0 0 10"/><path d="M13 10h-8m0 4h8"/>',
  haut:'<path d="M12 19V5M6 11l6-6 6 6"/>', bas:'<path d="M12 5v14M6 13l6 6 6-6"/>', lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>', users:'<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.1a4 4 0 0 1 0 7.8M21 21v-2a4 4 0 0 0-3-3.9"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  aide:'<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6M12 17h.01"/>', invit:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M19 8v6M22 11h-6"/>',
  carte:'<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.6-1.6 5.400-1.600 6 0M15 10h3M15 14h3"/>', coupe:'<path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4c0 3 2 4 4 4M16 6h4c0 3-2 4-4 4M12 13v4M8 20h8"/>',
  chrono:'<circle cx="12" cy="13.500" r="7.500"/><path d="M12 13.500V9.500M10 2.500h4"/>', drapeau:'<path d="M5 21V4M5 4h13l-3 4.500 3 4.500H5"/>', fichier:'<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8zM14 3v5h5M9 13h6M9 17h4"/>',
  tasse:'<path d="M5 9h12v7a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM17 11h2a2 2 0 0 1 0 5h-2M9 3v3M13 3v3"/>', etoile:'<path d="M12 3l2.700 5.700 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3 1.200-6.200L3 9.500l6.300-.8z"/>',
  banque:'<path d="M3 10l9-6 9 6M5 10v8M10 10v8M14 10v8M19 10v8M3 21h18"/>', recu:'<path d="M5 3v18l2.500-2 2.300 2 2.200-2 2.200 2 2.300-2 2.500 2V3zM9 8h6M9 12h6"/>', coeur:'<path d="M12 20s-8-5-8-11a4 4 0 0 1 8-2 4 4 0 0 1 8 2c0 6-8 11-8 11z"/>',
  virement:'<path d="M4 8h15M15 4l4 4-4 4M20 16H5M9 12l-4 4 4 4"/>', livre:'<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11"/>',
  photo:'<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.500"/>', billet:'<path d="M3 8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4zM14 6v12"/>',
  sortie:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', maison:'<path d="M3 10.5L12 3l9 7.5M5 9.5V21h14V9.5"/>'
};
function gm3Svg(k){ return '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(GM3_IC[k]||(typeof PLUS_IC!=="undefined"&&PLUS_IC[k])||GM3_IC.chart)+'</svg>'; }
var GM3_PROFILS=["dirigeant","coach","parent","joueur","benevole","bureau"];
function gm3Actif(){ return document.documentElement.hasAttribute("data-gm3"); }
// Pages ouvertes par un lien, sans compte (3.4.0) : même style, à la couleur du club qui a envoyé le lien.
var GM3_PUBLICS=["evt","essai","billet","trn","plateau","trnequipe","marque","entree"];
function gm3Public(id){ return /[?&]inscription=/.test(location.search)?id!=="auth":GM3_PUBLICS.indexOf(id)>=0; }
function gm3Possible(id){
  var h=document.documentElement;
  if(typeof GM_DESK_MQ!=="undefined"&&GM_DESK_MQ&&GM_DESK_MQ.matches) return false; // ordinateur : inchangé, pour tous les profils
  if(h.classList.contains("gm-desk")) return false;
  if(gm3Public(id||gm3EcranId())||id==="role-select") return true;
  if(typeof styleTelClassique==="function"&&styleTelClassique()) return false; // affichage « Classique » choisi (js/03g)
  if(GM3_PROFILS.indexOf(localStorage.getItem("asmb_profile"))<0||h.classList.contains("gm-public")) return false;
  var hors=(typeof GM_SCR_HORS_CLUB!=="undefined"?GM_SCR_HORS_CLUB:[]).concat(typeof SCR_PUBLICS!=="undefined"?SCR_PUBLICS:[],["club-suspendu"]);
  return !id||hors.indexOf(id)<0;
}
function gm3Dirigeant(){ return localStorage.getItem("asmb_profile")==="dirigeant"; }
function gm3EcranId(){ var s=document.querySelector(".scr.on"); return s?s.id.replace(/^scr-/,""):""; }

// Allume ou éteint le style selon le profil, l'écran et l'appareil.
function gm3Maj(id){
  var h=document.documentElement, on=gm3Possible(id||gm3EcranId()), sombre=localStorage.getItem("asmb_theme")==="dark";
  if(on){
    // Mode clair (case « Mode sombre » décochée) : fond clair ; coché : la couleur du club. Les pages
    // ouvertes par un lien gardent la couleur du club (« nuit » si l'appareil est en mode sombre).
    var mode=gm3Public(id||gm3EcranId())?(sombre?"nuit":"jour"):(sombre?"jour":"clair");
    h.setAttribute("data-gm3",mode);
    if(mode==="clair") h.removeAttribute("data-theme"); else h.setAttribute("data-theme","dark");
    if(!gm3Public(id||gm3EcranId())) gm3Entete(); if(gm3Dirigeant()) gm3Monter(); else gm3Demonter();
  } else if(gm3Actif()){
    h.removeAttribute("data-gm3"); h.classList.remove("gm3-accueil","gm3-chez");
    ["--dkg","--ltg","--gm3-a","--gm3-b","--gm3-c"].forEach(function(v){ h.style.removeProperty(v); });
    if(!sombre) h.removeAttribute("data-theme"); else h.setAttribute("data-theme","dark");
    gm3Demonter();
  }
  h.classList.toggle("gm3-public",on&&gm3Public(id||gm3EcranId())); // page ouverte par un lien : ni en-tête ni barre du bas
  if(on) gm3Couleurs();
  if(on) gm3AnnonceClair();
  return on;
}

// Annonce du mode clair (3.10) : une seule fois par appareil, sur un accueil, avec le retour au mode sombre.
var GM3_ANNONCE=null;
function gm3AnnonceClair(){
  if(GM3_ANNONCE||window.GM_DEMO||localStorage.getItem("gm_annonce_clair")) return;
  GM3_ANNONCE=setTimeout(function(){
    GM3_ANNONCE=null; var h=document.documentElement;
    if(!window.ASMB_USER||h.getAttribute("data-gm3")!=="clair"||!(h.classList.contains("gm3-chez")||h.classList.contains("gm3-accueil"))) return;
    if(document.querySelector("#gm-visite,.gm-sheet")||localStorage.getItem("gm_annonce_clair")) return;
    localStorage.setItem("gm_annonce_clair","1");
    var f=gmSheet("Nouveau : le mode clair"), p=document.createElement("p");
    p.textContent="L'appli passe en mode clair. Vous préférez la couleur du club ? Revenez au mode sombre ici, ou plus tard dans les Paramètres.";
    p.style.cssText="margin:0 0 16px;font-size:15px;line-height:1.45;color:var(--txt)";
    var garder=gmBtn("Garder le mode clair","primary",function(){ f.modal.remove(); });
    var sombre=gmBtn("Revenir au mode sombre","ghost",function(){ f.modal.remove(); if(!gmModeSombre()) toggleTheme(); });
    [garder,sombre].forEach(function(b){ b.style.width="100%"; b.style.marginTop="8px"; b.style.minHeight="48px"; });
    f.body.appendChild(p); f.body.appendChild(garder); f.body.appendChild(sombre);
  },1500);
}

// ── Couleurs ──
// La vraie teinte du club : un bleu marine reste marine, une couleur trop claire est foncée pour que le blanc se lise.
function gm3Teintes(hex){
  var x=gmHsl(hex), s=Math.min(x[1],0.72), h=x[1]<0.08?222:x[0], l=Math.max(0.27,Math.min(0.46,x[2])); if(x[1]<0.08) s=0.16;
  return [gmEncreLisible(gmFromHsl(h,s,l)),gmFromHsl(h,s*0.95,Math.min(0.26,l*0.66)),gmFromHsl(h,s*0.9,0.09)];
}
function gm3CouleurClub(){
  var perso=typeof gmMaCouleur==="function"&&!gm3Public(gm3EcranId())?gmMaCouleur():null, c=perso||clubCouleur();
  if(!perso&&window.CURRENT_CLUB&&/^#[0-9a-fA-F]{6}$/.test(window.CURRENT_CLUB.couleurBrute||"")) c=window.CURRENT_CLUB.couleurBrute;
  return c||(typeof AUTH_GM!=="undefined"?AUTH_GM.c1:"#1A2E5A"); // aucun club : couleur de General Manager, comme la connexion
}
function gm3Couleurs(){
  if(!gm3Actif()) return;
  var t=gm3Teintes(gm3CouleurClub()), st=document.getElementById("gm3-couleurs"), x=gmHsl(t[0]);
  if(!st){ st=document.createElement("style"); st.id="gm3-couleurs"; }
  document.head.appendChild(st); // toujours après #club-colors
  st.textContent='html[data-gm3][data-theme="dark"]{--bg:'+t[2]+';--sf:'+gmFromHsl(x[0],x[1]*0.9,0.17)+'}html[data-gm3="clair"]{--bg:#f2f3f7}';
  GM3.couleurs=t; gm3Fond();
}
// Partout la couleur du club, sur les 3 pages comme dans les pôles (décision d'Ahmed, 25/12/2026).
function gm3Fond(){
  var f=document.getElementById("gm3-fond"); if(!f||!GM3.couleurs) return;
  var t=GM3.couleurs, x=gmHsl(t[0]), r=document.documentElement.style;
  if(document.documentElement.getAttribute("data-gm3")==="clair"){ // boutons à la couleur du club, fonds blancs
    r.setProperty("--dkg",t[0]); r.setProperty("--ltg",gmEncreLisible(gmFromHsl(x[0],x[1],0.36))); r.setProperty("--gm3-a","#ffffff"); r.setProperty("--gm3-b","#ffffff"); r.setProperty("--gm3-c","#f2f3f7");
    f.style.background="#f2f3f7"; return;
  }
  // Boutons principaux blancs (texte foncé, css/gm3.css), accents dans la teinte claire du fond.
  r.setProperty("--dkg","#ffffff"); r.setProperty("--ltg",gmFromHsl(x[0],Math.max(x[1],0.35),0.82)); r.setProperty("--gm3-a",t[0]); r.setProperty("--gm3-b",t[1]); r.setProperty("--gm3-c",t[2]);
  f.style.background="linear-gradient(180deg,"+t[0]+" 0%,"+t[1]+" 45%,"+t[2]+" 100%)";
}

// ── Accueil en 3 pages ──
// Les blocs existants sont déplacés dans les pages (rien n'est dupliqué) et remis à leur place quand le style s'éteint.
function gm3Monter(){
  gm3Entete();
  var scr=document.getElementById("scr-portal"); if(!scr||document.getElementById("gm3-pages")) return;
  var onglets=document.createElement("div"); onglets.id="gm3-onglets"; onglets.setAttribute("role","group");
  ["Pôles","Club","Gestion"].forEach(function(n,i){ var b=document.createElement("button"); b.type="button"; b.textContent=n; b.onclick=function(){ gm3Aller(i); }; onglets.appendChild(b); });
  var pages=document.createElement("div"); pages.id="gm3-pages";
  pages.innerHTML='<section></section><section><div id="gm3-club"></div></section><section><div id="gm3-compta"></div></section>';
  GM3.ordre=Array.prototype.filter.call(scr.children,function(e){ return e.id!=="desk-home"; });
  // 1re page : le jour, les premiers pas d'un nouveau club et les pôles. Le reste (chiffres, bandeaux) va dans la 2e.
  var pole=document.getElementById("poleCards"), un=["portal-countdown","home-hero-portal","portal-urgent","gm-premiers-pas","poleCards","portal-suivre","portalLiens"];
  GM3.ordre.forEach(function(e){
    if(e.id==="portal-limite"){ scr.appendChild(e); return; }
    pages.children[un.indexOf(e.id)>=0||e===pole.previousElementSibling?0:1].appendChild(e);
  });
  scr.appendChild(onglets); scr.appendChild(pages);
  pages.addEventListener("scroll",function(){
    var k=Math.round(Math.abs(pages.scrollLeft)/(pages.clientWidth||1)); if(k!==GM3.page){ GM3.page=k; gm3Onglets(); }
  },{passive:true});
  gm3Onglets(); gm3Remplir();
}
function gm3Demonter(){
  var scr=document.getElementById("scr-portal"), p=document.getElementById("gm3-pages"), o=document.getElementById("gm3-onglets");
  if(!p||!scr) return;
  // Les bandeaux arrivés entre-temps sont juste devant leur repère : ils restent à leur place, avant les pôles.
  ["gm3-club","gm3-compta"].forEach(function(id){ var x=document.getElementById(id); if(x) x.remove(); });
  var poles=document.getElementById("poleCards"), titre=poles&&(poles.previousElementSibling||poles);
  Array.prototype.slice.call(p.children[1].children).forEach(function(e){ p.children[0].insertBefore(e,titre); });
  Array.prototype.slice.call(p.children[0].children).forEach(function(e){ scr.insertBefore(e,o); });
  o.remove(); p.remove(); GM3.page=0;
}
function gm3Aller(i){
  var p=document.getElementById("gm3-pages"); if(!p) return;
  var cible=p.children[i], calme=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;
  p.scrollTo({left:cible.offsetLeft-p.children[0].offsetLeft,behavior:calme?"auto":"smooth"});
}
function gm3Onglets(){
  var o=document.getElementById("gm3-onglets"); if(!o) return; document.documentElement.setAttribute("data-gm3-page",String(GM3.page));
  Array.prototype.forEach.call(o.children,function(b,i){ b.classList.toggle("on",i===GM3.page); b.setAttribute("aria-pressed",String(i===GM3.page)); });
}
function gm3Ligne(ic,titre,detail,droite,go,notr){
  var b=document.createElement("button"); b.type="button"; b.className="gm3-ligne"; var n=notr?" data-notr":"";
  b.innerHTML='<span class="gm3-ri">'+ic+'</span><span class="gm3-tx"><b'+n+'>'+authEsc(titre)+'</b>'+(detail?'<small'+n+'>'+authEsc(detail)+'</small>':'')+'</span>'+(droite?'<em data-notr>'+authEsc(droite)+'</em>':'<i aria-hidden="true">›</i>');
  b.addEventListener("click",go); return b;
}
function gm3Verre(l){ var d=document.createElement("div"); d.className="gm3-verre"; l.forEach(function(x){ d.appendChild(x); }); return d; }
function gm3Hero(petit,gros,texte,bouton,go){
  var d=document.createElement("div"); d.className="gm3-hero";
  d.innerHTML='<small>'+petit+'</small><h1 data-notr>'+authEsc(gros)+'</h1><p>'+texte+'</p>';
  if(bouton){ var b=document.createElement("button"); b.type="button"; b.className="gm3-pilule"; b.textContent=bouton; b.onclick=go; d.appendChild(b); }
  return d;
}
// Gestes ronds : ceux du bouton « + » (js/09c), avec les mêmes droits.
function gm3Gestes(ids){
  var d=document.createElement("div"); d.className="gm3-gestes"; if(typeof plusDisponibles!=="function") return d;
  var noms={evenement:"Événement",convocation:"Convoquer",presences:"Présences",message:"Message",depense:"Ticket",recette:"Recette",licence:"Licence"}, dispo=plusDisponibles();
  ids.forEach(function(id){
    var g=typeof id==="string"?dispo.find(function(x){ return x.id===id; }):id; if(!g) return;
    var b=document.createElement("button"); b.type="button"; b.innerHTML='<span>'+gm3Svg(g.id==="recette"?"euro":(g.ic||g.id))+'</span>'+(noms[g.id]||g.label); b.onclick=function(){ g.go(); }; d.appendChild(b);
  });
  return d;
}
function gm3Titre(t,bouton,go){
  var d=document.createElement("div"); d.className="gm3-titre"; d.innerHTML="<span></span>"; d.firstChild.textContent=t;
  if(bouton){ var b=document.createElement("button"); b.type="button"; b.textContent=bouton; b.onclick=go; d.appendChild(b); }
  return d;
}
// Tuiles : [icône, libellé, détail, action]
function gm3Tuiles(l){
  var d=document.createElement("div"); d.className="gm3-tuiles";
  l.forEach(function(x){
    var b=document.createElement("button"); b.type="button"; b.onclick=x[3];
    b.innerHTML='<span class="gm3-ri">'+gm3Svg(x[0])+'</span><span class="gm3-tx"><b>'+authEsc(x[1])+'</b>'+(x[2]?'<small>'+x[2]+'</small>':'')+'</span>'; d.appendChild(b);
  });
  return d;
}
function gm3Prochains(filtre){
  var j=gmAuj();
  return getEvents().filter(function(e){ return !e.cancelled&&e.statut!=="attente"&&e.date&&evtEncoreActif(e,j)&&(!filtre||filtre(e)); }).sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); });
}
function gm3Est3x3(e){ return e.pole==="3x3"||/3\s*[x×]\s*3/i.test(e.titre||""); }
// Sous le nom de chaque pôle : ce qui arrive vraiment, sinon sa description.
function gm3InfosPoles(){
  var f={competition:function(e){ return e.type==="match"&&!gm3Est3x3(e); }, entrainement:function(e){ return e.type==="entrainement"; }, "3x3":function(e){ return e.type!=="entrainement"&&gm3Est3x3(e); },
    evenement:function(e){ return e.type!=="match"&&e.type!=="entrainement"&&!gm3Est3x3(e); }};
  document.querySelectorAll("#poleCards .card[data-ordre]").forEach(function(c){
    var g=f[c.getAttribute("data-ordre")], d=c.querySelector(".cdsc"), e=g&&d&&gm3Prochains(g)[0]; if(!e) return;
    d.setAttribute("data-notr",""); d.textContent=plJourCourt(e.date)+(e.heure?" · "+e.heure:"")+" · "+(e.titre||"");
  });
}
function gm3Remplir(){
  var club=document.getElementById("gm3-club"), compta=document.getElementById("gm3-compta"); if(!club||!compta||!window.ASMB_USER&&!window.GM_DEMO) return;
  gm3InfosPoles();
  // ── Page Club ──
  var saison=getCurrentSeason(), att=getLicences().filter(function(l){ return l.statut&&l.statut!=="validee"&&(!l.saison||l.saison>=saison); }).length, n=getPlayers().length, mod=function(id){ return function(){ openAdminModule(id); }; };
  club.innerHTML="";
  club.appendChild(gm3Hero("Club",String(n),(n>1?"licenciés":"licencié")+(att?", "+att+" <span>"+(att>1?"fiches en attente":"fiche en attente")+"</span>":""),"Voir les licenciés",function(){ showLicenciesList(); }));
  club.appendChild(gm3Gestes(["licence","evenement","convocation","presences","message"]));
  var t=[]; try{ t=rjTaches(); }catch(e){}
  if(t.length){ club.appendChild(gm3Titre("À traiter")); club.appendChild(gm3Verre(t.map(function(x){ return gm3Ligne(authEsc(x.ic),x.lib,x.det||"",String(x.n),function(){ x.go(); }); }))); }
  var al=typeof plCarteAccueil==="function"?plCarteAccueil():""; // bénévoles manquants, conflits de salle, coachs absents
  if(al){ var ad=document.createElement("div"); ad.className="gm3-alertes"; ad.style.padding="0 16px"; ad.innerHTML=al; club.appendChild(ad); }
  var auj=gmAuj(), ev=gm3Prochains().slice(0,4);
  if(ev.length){
    club.appendChild(gm3Titre("À venir","Calendrier",function(){ openCalendrier(); }));
    club.appendChild(gm3Verre(ev.map(function(e){ return gm3Ligne(gm3Svg(e.type==="match"?"coupe":e.type==="entrainement"?"chrono":"drapeau"),e.titre||"—",[evtEnCours(e,auj)?plJourCourt(e.date)+" → "+plJourCourt(e.dateFin):plJourCourt(e.date),e.heure,e.lieu].filter(Boolean).join(" · "),"",function(){ calOuvrirEvenement(e.id); },true); })));
  }
  if(accueilChoix().indexOf("courbe")>=0){ var as=document.createElement("div"); as.style.cssText="padding:0 16px;margin-bottom:22px"; as.innerHTML=buildAssiduiteChartCard(); club.appendChild(as); asPoser(as); }
  club.appendChild(gm3Titre("Gérer le club"));
  club.appendChild(gm3Tuiles([["carte","Licences",getLicences().length+" <span>fiches</span>",mod("licences")],["users","Équipes",String(getTeams().length),mod("equipes")],["user","Joueurs",String(n),mod("inscriptions")],["cal","Planning","",mod("planning")],
    ["fichier","Documents","",mod("documents")],["tasse","Buvette & stock","",mod("inventaire")],["etoile","Sponsors",String(getSponsors().length),mod("sponsors")],["invit","Accès & invitations","",mod("invitations")]]));
  gm3Pastille(t.length+rjAlertes().length);
  // ── Page Gestion ──
  compta.innerHTML="";
  var ouvrir=function(){ COMPTA_FILTERS.compte=""; openAdminModule("comptabilite"); }, on=function(){ return document.getElementById("scr-comptabilite").classList.contains("on"); }, puis=function(f){ return function(){ ouvrir(); if(on()) f(); }; };
  if(!hasPremium()){ compta.appendChild(gm3Hero("Gestion","—","Comptabilité verrouillée (Pack Premium)","Ouvrir la comptabilité",ouvrir)); return; }
  // Comme l'écran Comptabilité : les virements comptent pour le solde de chaque compte (pas pour le total), et la vue pro / club est respectée.
  var tout=comptaVueLignes(getComptabiliteTout()), l=tout.filter(function(x){ return !x.virement; }), signe=function(x){ return (x.type==="depense"?-1:1)*(Number(x.montant)||0); }, somme=function(c){ return l.reduce(function(a,x){ return a+(c(x)?signe(x):0); },0); };
  var mois=gmAuj().slice(0,7), dm=somme(function(x){ return (x.date||"").slice(0,7)===mois&&!x.virement; });
  compta.appendChild(gm3Hero("Gestion",comptaEur(somme(function(){ return true; })),"<span>Solde du club</span> · "+(dm<0?"−":"+")+authEsc(comptaEur(Math.abs(dm)))+" <span>ce mois-ci</span>","Ouvrir la comptabilité",ouvrir));
  compta.appendChild(gm3Gestes(["depense","recette",{id:"sortie",ic:"bas",label:"Dépense",go:puis(function(){ showAddComptaLine(); setComptaType("depense"); })},{id:"facture",ic:"fichier",label:"Facture",go:function(){ factOuvrir(); }},{id:"graph",ic:"chart",label:"Analyse",go:function(){ analyseOuvrir(); }}]));
  var cpt=document.createElement("div"); cpt.className="gm3-comptes";
  COMPTA_COMPTES.forEach(function(c){
    var v=tout.reduce(function(a,x){ return a+(comptaLigneCompte(x)===c?signe(x):0); },0); if(c==="Autre"&&!v) return;
    var b=document.createElement("button"); b.type="button"; b.innerHTML="<small>"+authEsc(c)+"</small><b data-notr>"+authEsc(comptaEur(v))+"</b>";
    b.onclick=function(){ COMPTA_FILTERS.compte=c; openAdminModule("comptabilite"); }; cpt.appendChild(b);
  });
  compta.appendChild(cpt);
  var af=t.filter(function(x){ return x.lib==="Paiements à relancer"; }).map(function(x){ return gm3Ligne(gm3Svg("euro"),x.lib,"",String(x.n),function(){ x.go(); }); });
  var fr=getFactures().filter(function(f){ return factStatut(f)==="retard"; }).length, nf=getNotesFrais().filter(function(x){ return x.statut==="soumise"||x.statut==="arembourser"; }).length;
  if(fr) af.push(gm3Ligne(gm3Svg("fichier"),"Factures en retard","",String(fr),function(){ factOuvrir(); }));
  if(nf) af.push(gm3Ligne(gm3Svg("recu"),"Notes de frais à traiter","",String(nf),function(){ openNotesFrais(); }));
  if(af.length){ compta.appendChild(gm3Titre("À traiter")); compta.appendChild(gm3Verre(af)); }
  var exo=comptaExerciceCourant(); // début d'exercice sans aucune ligne : pas de graphique vide
  if(l.some(function(x){ return x.type==="depense"&&!x.virement&&x.date>=exo.debut&&x.date<=exo.fin; })){ compta.appendChild(gm3Titre("Analyse","Tout voir",function(){ analyseOuvrir(); })); compta.appendChild(analyseApercu()); }
  var der=l.slice().sort(function(a,b){ return (b.date||"").localeCompare(a.date||""); }).slice(0,4);
  if(der.length){
    compta.appendChild(gm3Titre("Derniers mouvements","Tout voir",ouvrir));
    compta.appendChild(gm3Verre(der.map(anaMouvement)));
  }
  var ep=document.createElement("div"); ep.id="gm3-equipe-pro"; ep.style.padding="12px 12px 0"; ep.innerHTML=ppEquipeProHtml(); compta.appendChild(ep);
  compta.appendChild(gm3Titre("Outils"));
  compta.appendChild(gm3Tuiles([["chart","Budget","",puis(function(){ openBudgetPrev(); })],["fichier","Factures",String(getFactures().filter(function(f){ return factStatut(f)!=="annulee"; }).length||""),function(){ factOuvrir(); }],["banque","Relevé bancaire","",puis(function(){ openComptaReleve(); })],["recu","Notes de frais","",function(){ openNotesFrais(); }],
    ["coeur","Reçu fiscal","",puis(function(){ comptaRecus(); })],["virement","Virement entre comptes","",puis(function(){ openComptaVirement(); })],["livre","Comptes annuels","",puis(function(){ openComptaComptes(); })],["livre","Bilan AG","",puis(function(){ openBilanAnnuel(); })]]));
}

// ── Accueils du coach, du parent, du joueur et du bénévole ──
// Le haut de l'écran d'origine est remplacé par le prochain rendez-vous en grand et des gestes ronds ; le reste ne bouge pas.
var GM3_CHEZ={coach:"coach-equipe",parent:"parent-home",joueur:"joueur",benevole:"benevole-home"};
function gm3HeroRdv(petit,ev,qui,vide){
  if(!ev) return gm3Hero(petit,vide,"<span>Aucun rendez-vous à venir</span>");
  var lib={match:"Match",entrainement:"Entraînement",tournoi:"Tournoi"}[ev.type]||eventTypeLabel(ev.type);
  var heure=String(ev.heure||"").split(/\s*[-–]\s*/)[0], jour=new Date(ev.date+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
  return gm3Hero(petit,heure||jour,"<span>"+authEsc(lib)+"</span>"+(heure?" · <span>"+authEsc(jour)+"</span>":"")+(qui?'<br><span data-notr>'+authEsc(qui)+"</span>":""));
}
// Coach : deux volets à faire glisser (entraînement, match), avec les réponses, puis les gestes du volet affiché.
function gm3CoachRdv(team,types){
  var auj=gmAuj(), nom=String(team.name).toUpperCase();
  return getEvents().filter(function(e){ return types.indexOf(e.type)>=0&&!e.cancelled&&String(e.equipe||"").toUpperCase().indexOf(nom)>=0&&evtEncoreActif(e,auj); })
    .sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); })[0]||null;
}
// Deux volets à faire glisser en haut de l'écran ; « montrer(i) » change aussi ce qui est dessous.
function gm3Volets(cle,contenus,montrer){
  var piste=document.createElement("div"); piste.className="gm3-volets";
  var points=document.createElement("div"); points.className="gm3-points";
  contenus.forEach(function(l){
    var c=document.createElement("div"); c.className="gm3-volet"; l.forEach(function(x){ c.appendChild(x); });
    piste.appendChild(c); points.appendChild(document.createElement("i"));
  });
  function voir(i){ GM3[cle]=i; [].forEach.call(points.children,function(x,n){ x.className=n===i?"on":""; }); montrer(i); }
  piste.addEventListener("scroll",function(){ var i=Math.round(Math.abs(piste.scrollLeft)/(piste.clientWidth||1)); if(i!==GM3[cle]) voir(i); },{passive:true});
  var i=GM3[cle]||0;
  setTimeout(function(){ if(i) piste.scrollLeft=(document.documentElement.dir==="rtl"?-1:1)*i*piste.clientWidth; voir(i); },0);
  return [points,piste];
}
// Zone ajoutée sous les volets (refaite à chaque affichage).
function gm3Sous(parent,avant){
  var d=document.getElementById("gm3-sous-"+parent.id);
  if(!d){ d=document.createElement("div"); d.id="gm3-sous-"+parent.id; d.className="gm3-sous"; parent.insertBefore(d,avant||null); }
  d.innerHTML=""; return d;
}
function gm3Coach(team,msg){
  var ent=gm3CoachRdv(team,["entrainement"]), mat=gm3CoachRdv(team,["match","tournoi"]), ecran=document.getElementById("scr-coach-equipe");
  function heure(e){ return String(e.heure||"").split(/\s*[-–]\s*/)[0]; }
  function jour(e){ return new Date(e.date+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}); }
  function sur(e,petit,texte){ return gm3Hero(petit,heure(e)||jour(e),(heure(e)?"<span>"+authEsc(jour(e))+"</span> · ":"")+'<span data-notr>'+authEsc(texte)+"</span>"); }
  // Entraînement
  var v0=[];
  if(!ent) v0.push(gm3Hero("Prochain entraînement","—","<span>Aucun entraînement prévu</span>"));
  else {
    v0.push(sur(ent,"Prochain entraînement",team.name));
    if(repConcerne(ent)){
      var b=repBilan(ent), k=document.createElement("button"); k.type="button"; k.className="gm3-comptage";
      k.innerHTML=[[b.present.length,"Présents"],[b.absent.length,"Absents"],[b.sans.length,"Sans réponse"]].map(function(x){ return "<span><b data-notr>"+x[0]+"</b><small>"+x[1]+"</small></span>"; }).join("");
      k.onclick=function(){ repOuvrir(ent.id); }; v0.push(k);
    }
  }
  v0.push(gm3Gestes([{id:"relance",ic:"bell",label:"Relancer",go:function(){
    var sans=ent&&repConcerne(ent)?repBilan(ent).sans:[];
    if(sans.length) repRelancer(ent,sans); else showToast("Personne à relancer");
  }},"presences","convocation",msg]));
  // Match
  var v1=[mat?sur(mat,mat.type==="tournoi"?"Prochain tournoi":"Prochain match",mat.titre||team.name):gm3Hero("Prochain match","—","<span>Aucun match prévu</span>")];
  if(mat){ var pre=document.createElement("button"); pre.type="button"; pre.className="gm3-pilule"; pre.textContent="Préparer la convocation"; var g=plusDisponibles().find(function(x){ return x.id==="convocation"; }); pre.onclick=function(){ if(g) g.go(); }; v1[0].appendChild(pre); }
  v1.push(gm3Gestes(["convocation",{id:"lics",ic:"carte",label:"Licences",go:function(){ showLicenciesList(); }},
    {id:"classement",ic:"chart",label:"Classement",go:function(){ navToCoach("competition"); }},{id:"photos",ic:"photo",label:"Photos",go:function(){ openGalerie(); }}]));
  var bas=gm3Sous(ecran,ecran.querySelector(":scope>.sec"));
  if(mat){
    var l=[], rdv=mat.type==="match"?rdvTimeFor(mat):null;
    l.push(gm3Ligne(gm3Svg("chrono"),rdv?"Rendez-vous "+rdv.txt:(mat.titre||"—"),mat.lieu||"","",function(){ repOuvrir(mat.id); }));
    if(repConcerne(mat)){
      var m=repBilan(mat), n=repAttendus(mat).length;
      l.push(gm3Ligne(gm3Svg("users"),n+(mat.convocations&&mat.convocations.length?" convoqués":" joueurs"),(m.present.length+m.absent.length)+" réponses",m.present.length+" / "+n,function(){ repOuvrir(mat.id); }));
    }
    bas.appendChild(gm3Verre(l));
  }
  return gm3Volets("voletCoach",[v0,v1],function(i){
    ecran.classList.toggle("gm3-v1",i===1); gm3CoachMarques(ent);
  });
}
// Présence d'un joueur aux entraînements pointés de son équipe (%), ou null sans pointage.
function gm3Presence(team,pid){
  var n=0, ok=0;
  assidSeances(team).forEach(function(e){ var st=e.presences[pid]; if(st==null) st=e.presences[String(pid)]; if(st==null) return; n++; if(st==="present"||st==="retard") ok++; });
  return n?Math.round(ok*100/n):null;
}
function gm3Joues(team){
  var auj=gmAuj(), nom=String(team.name).toUpperCase();
  return getEvents().filter(function(e){ return e.type==="match"&&e.date<=auj&&String(e.equipe||"").toUpperCase().indexOf(nom)>=0; }).length;
}
// Réponse de chaque joueur, à côté de son nom, pour le rendez-vous affiché.
function gm3CoachMarques(e){
  [].forEach.call(document.querySelectorAll("#coach-eq-members .player-card[data-pid]"),function(c){
    var m=c.querySelector(".gm3-rep"); if(m) m.remove();
    if(!e||repAttendus(e).indexOf(c.dataset.pid)<0) return;
    var st=repStatut(repDe(e.id,c.dataset.pid));
    m=document.createElement("span"); m.className="gm3-rep "+(st||"sans"); m.setAttribute("data-notr",""); m.textContent=st==="present"?"✓":st==="absent"?"✕":"?";
    c.appendChild(m);
  });
}
function gm3Tetes(){
  if(!gm3Actif()||gm3Dirigeant()) return;
  var p=localStorage.getItem("asmb_profile"), hote=null, l=[], msg={id:"msg",ic:"message",label:"Message",go:function(){ navTo("communaute"); }};
  var cal={id:"cal",ic:"cal",label:"Calendrier",go:function(){ openCalendrier(); }}, photos={id:"photos",ic:"photo",label:"Photos",go:function(){ openGalerie(); }};
  if(p==="coach"){
    hote=document.getElementById("home-hero-coach");
    var eq=getTeams().find(function(t){ return t.id===getCoachTeam(); });
    l=eq?gm3Coach(eq,msg):[gm3Hero("Mon équipe","—","Aucune équipe","Choisir mon équipe",function(){ openCoachTeamPicker(); }),gm3Gestes(["presences","evenement",msg])];
  } else if(p==="parent"){
    hote=document.getElementById("home-hero-parent");
    var et=getTeams().find(function(t){ return t.id===getActiveTeamId(); }); if(!et) return;
    var enfants=getParentChildren().filter(function(c){ return getTeamsForPlayer(c.id).some(function(t){ return t.id===et.id; }); });
    var enf=enfants.map(function(c){ return c.prenom; }).join(", "), ep=getNextEventForTeam(et), ecran=document.getElementById("scr-parent-home"), corps=ecran.lastElementChild;
    var pcts=enfants.map(function(c){ return gm3Presence(et,c.id); }).filter(function(x){ return x!=null; });
    var pct=pcts.length?Math.round(pcts.reduce(function(a,x){ return a+x; },0)/pcts.length):null;
    var liste=gm3Sous(corps,null), rangs=enfants.map(function(c){ return gm3Ligne(gm3Svg("carte"),"Licence · "+c.prenom,"","",function(){ carteOuvrir(c.id); }); });
    rangs.push(gm3Ligne(gm3Svg("cal"),"Toute la saison","Ajouter à mon agenda","",function(){ exportSeasonIcs(); }),
      gm3Ligne(gm3Svg("photo"),"Galerie photos","","",function(){ openGalerie(); }),
      gm3Ligne(gm3Svg("fichier"),"Documents du club","","",function(){ docsParentsOuvrir(); }),
      gm3Ligne(gm3Svg("users"),"Annuaire du club","","",function(){ openAnnuaire(); }));
    liste.appendChild(gm3Verre(rangs));
    l=gm3Volets("voletParent",[
      [gm3HeroRdv(enf?'<span data-notr>'+authEsc(enf)+"</span> · <span>Prochain rendez-vous</span>":"Prochain rendez-vous",ep,[et.name,ep&&ep.lieu].filter(Boolean).join(" · "),enf||et.name)],
      [gm3Hero(enf?'<span data-notr>'+authEsc(enf)+"</span> · <span>La saison</span>":"La saison de l'équipe",pct!=null?pct+" %":String(gm3Joues(et)),pct!=null?"<span>de présence aux entraînements</span>":"<span>matchs joués</span>","Voir les statistiques",function(){ document.getElementById("bni-p-stats").click(); })]
    ],function(i){ ecran.classList.toggle("gm3-v1",i===1); });
  } else if(p==="joueur"){
    hote=document.querySelector("#joueur-content>div:first-child"); if(hote&&!hote.className.match(/gm3-hote/)&&hote.children.length&&hote.querySelector("[data-ma-carte]")) hote=hote.firstElementChild;
    var j=GM3.joueur; if(!j) return;
    var ej=getTeamsForPlayer(j.id), evj=ej.map(getNextEventForTeam).filter(Boolean).sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); })[0];
    var g=[cal,photos,msg]; if(document.querySelector("[data-ma-carte]")) g.unshift({id:"carte",ic:"carte",label:"Ma carte",go:function(){ carteOuvrir(j.id); }});
    l=[gm3HeroRdv("Mon prochain rendez-vous",evj,[ej.map(function(t){ return t.name; }).join(" · "),evj&&evj.lieu].filter(Boolean).join(" · "),j.prenom||"")];
    var zone=document.getElementById("joueur-content"), sous=gm3Sous(zone,null); sous.appendChild(gm3Gestes(g));
    if(ej[0]){
      var mp=gm3Presence(ej[0],j.id), chiffres=[gm3Ligne(gm3Svg("coupe"),"Matchs de mon équipe","Cette saison",String(gm3Joues(ej[0])))];
      if(mp!=null) chiffres.push(gm3Ligne(gm3Svg("chrono"),"Ma présence","Entraînements",mp+" %"));
      sous.appendChild(gm3Verre(chiffres));
    }
  } else if(p==="benevole"){
    hote=document.querySelector("#benevole-home-body>div:first-child");
    var nm=benevMesMissions().length, u=window.ASMB_USER||{};
    l=[gm3Hero("Espace bénévole",u.prenom||clubTitle(),nm?(nm>1?"<span data-notr>"+nm+"</span> <span>missions à venir</span>":"Une mission à venir"):"Aucune mission pour l'instant"),
      gm3Gestes([{id:"buv",ic:"tasse",label:"Caisse buvette",go:function(){ location.href=location.origin+"/buvette/"; }},{id:"bil",ic:"billet",label:"Scanner les billets",go:function(){ benevOutilCode("Code de l'entrée","Code donné par le club",function(c){ return location.origin+"/?entree="+c; }); }},msg])];
  }
  if(!hote) return;
  var t=hote.querySelector(":scope>.gm3-tete"); if(!t){ t=document.createElement("div"); t.className="gm3-tete"; hote.insertBefore(t,hote.firstChild); }
  hote.classList.add("gm3-hote"); t.innerHTML=""; l.forEach(function(x){ t.appendChild(x); });
}

// ── Listes ──
// Comptabilité : une ligne par écriture, regroupées par jour avec le total du jour.
function gm3ComptaListe(el,lignes){
  var jour=null, d=null, tot=0, titre=null;
  function fin(){ if(titre) titre.lastChild.textContent=(tot<0?"−":"+")+comptaEur(Math.abs(tot)); }
  lignes.forEach(function(l){
    var j=l.date||"";
    if(j!==jour){
      fin(); jour=j; tot=0;
      titre=document.createElement("div"); titre.className="gm3-jour"; titre.innerHTML="<span></span><em data-notr></em>";
      titre.firstChild.textContent=j?new Date(j).toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:j.slice(0,4)===String(new Date().getFullYear())?undefined:"numeric"}):"Sans date";
      d=gm3Verre([]); el.appendChild(titre); el.appendChild(d);
    }
    var dep=l.type==="depense", m=Number(l.montant)||0; if(!l.virement) tot+=dep?-m:m;
    var b=gm3Ligne(gm3Svg(dep?"bas":"haut"),l.motif||"—",[l.categorie,l.moyen,l.pointe?"✓ pointé":"",l.justificatif?"📎":""].filter(Boolean).join(" · "),(l.virement?"↔ ":dep?"−":"+")+comptaEur(m),function(){ showAddComptaLine(l.id); });
    if(!l.virement) b.classList.add(dep?"gm3-moins":"gm3-plus");
    b.querySelector("b").setAttribute("data-notr","");
    if(typeof comptaSectionBadge==="function"&&typeof equipeProActif==="function"&&equipeProActif()&&comptaVue()==="tout") b.querySelector(".gm3-tx").insertAdjacentHTML("beforeend",comptaSectionBadge(l));
    d.appendChild(b);
  });
  fin();
}
// Les filtres de la compta tiennent dans un bouton ; ils s'ouvrent quand on le touche.
function gm3ComptaFiltres(el){
  var n=Object.keys(COMPTA_FILTERS).filter(function(k){ return COMPTA_FILTERS[k]; }).length, b=document.createElement("button");
  b.type="button"; b.classList.add("cat-filter","gm3-filtres"); b.innerHTML="<span>Filtres</span>"+(n?" · "+n:"");
  function maj(){ el.classList.toggle("gm3-plie",!GM3.filtres); b.setAttribute("aria-expanded",String(!!GM3.filtres)); }
  b.onclick=function(){ GM3.filtres=!GM3.filtres; maj(); };
  el.insertBefore(b,el.firstChild); maj();
}
// Planning et joueurs : toucher une ligne montre ses boutons (Modifier, Annuler…), une seule ouverte à la fois.
document.addEventListener("click",function(e){
  if(!gm3Actif()||!e.target.closest) return;
  var c=e.target.closest("#planningList .event-card,#playerList .player-card,#coach-eq-members .player-card"); if(!c||e.target.closest("button,a,input,select,label")) return;
  var ouv=c.classList.contains("gm3-deplie");
  document.querySelectorAll(".gm3-deplie").forEach(function(x){ x.classList.remove("gm3-deplie"); });
  if(!ouv) c.classList.add("gm3-deplie");
});

// ── En-tête de l'accueil : logo (profil), recherche, à faire, calendrier ──
function gm3Entete(){
  var hdr=document.querySelector(".hdr"); if(!hdr||document.getElementById("gm3-av")) return;
  var rech=document.getElementById("hdr-search-btn"); if(rech){ var s=document.createElement("span"); s.className="gm3-rech"; s.textContent="Rechercher"; rech.appendChild(s); }
  var av=document.createElement("button"); av.id="gm3-av"; av.type="button"; av.setAttribute("aria-label","Mon profil"); av.onclick=function(){ gm3Profil(); };
  hdr.insertBefore(av,hdr.firstChild);
  [["gm3-bell","bell","À faire aujourd'hui",function(){ if(rjTaches().length||rjAlertes().length) rjDirigeant(); else showToast("Rien à faire pour l'instant"); }],["gm3-cal","cal","Calendrier",function(){ openCalendrier(); }]].forEach(function(d){
    var b=document.createElement("button"); b.id=d[0]; b.type="button"; b.className="theme-btn"; b.setAttribute("aria-label",d[2]); b.innerHTML=gm3Svg(d[1]); b.onclick=d[3]; hdr.appendChild(b);
  });
}
function gm3Pastille(n){ var b=document.getElementById("gm3-bell"); if(b) b.classList.toggle("gm3-point",n>0); }
function gm3Profil(){
  var u=window.ASMB_USER||{}, s=gmSheet("Mon profil"), voir=function(id){ var b=document.getElementById(id); return !!b&&b.style.display!=="none"; };
  var lien=function(ic,t,d,go){ return gm3Ligne(gm3Svg(ic),t,d,"",function(){ s.modal.remove(); go(); }); };
  var tete=document.createElement("div"); tete.className="gm3-profil";
  tete.innerHTML='<div class="gm3-gros">'+clubLogoHtml(84)+'</div><h3 data-notr>'+authEsc(((u.prenom||"")+" "+(u.nom||"")).trim()||clubTitle())+'</h3><p data-notr>'+authEsc(clubTitle())+'</p>';
  s.body.appendChild(tete);
  var haut=[lien("gear","Paramètres","Compte, notifications, apparence",gm3Dirigeant()||localStorage.getItem("asmb_profile")==="coach"?openParametres:openParentSettings)];
  if((window.GM_MES_CLUBS||[]).length>=2&&!window.SUPPORT_MODE) haut.push(lien("maison","Mes clubs","",mcOuvrir));
  if(voir("hdr-profile-btn")) haut.push(lien("users","Changer de profil","",switchProfile));
  if(gm3Dirigeant()) haut.push(lien("invit","Accès & invitations","",function(){ openAdminModule("invitations"); }));
  s.body.appendChild(gm3Verre(haut));
  // Onglets retirés de la barre du bas (« Mes raccourcis ») : toujours accessibles ici.
  var retires=typeof raccRetires==="function"?raccRetires():[];
  if(retires.length) s.body.appendChild(gm3Verre(retires.map(function(x){ return gm3Ligne(x.ic,x.nom,"","",function(){ s.modal.remove(); x.el.click(); }); })));
  var bas=[];
  if(typeof visiteLancer==="function") bas.push(lien("aide","Aide sur cet écran","",function(){ visiteLancer(); }));
  if(voir("hdr-gm-btn")) bas.push(lien("chart","Plateforme General Manager","",showPlateformeHome));
  bas.push(lien("sortie","Se déconnecter","",localStorage.getItem("asmb_profile")==="joueur"?logoutUser:authConfirmLogout));
  s.body.appendChild(gm3Verre(bas));
}

// ── Changement d'écran (appelé par showScr) ──
function gm3Ecran(id){
  var prof=(typeof stack!=="undefined"&&stack.length)||1, avant=GM3.prof; GM3.prof=prof;
  if(!gm3Maj(id)) return;
  var h=document.documentElement, chez=gm3Dirigeant()?"portal":GM3_CHEZ[localStorage.getItem("asmb_profile")];
  h.classList.toggle("gm3-accueil",id==="portal"&&gm3Dirigeant());
  h.classList.toggle("gm3-chez",id===chez);
  var av=document.getElementById("gm3-av"); if(av&&id===chez){ av.innerHTML=clubLogoHtml(40); av.classList.toggle("gm3-point",(window.GM_MES_CLUBS||[]).some(function(c){ return c.clubId!==window.CURRENT_CLUB_ID&&c.nonLus>0; })); gm3Tetes(); }
  gm3Fond();
  var el=document.getElementById("scr-"+id), t=GM3.touche; if(!el||id==="chat") return;
  el.classList.remove("gm3-ouvre","gm3-revient");
  if(prof>avant&&t&&Date.now()-t.quand<700){ el.style.transformOrigin=t.x+"px "+t.y+"px"; void el.offsetWidth; el.classList.add("gm3-ouvre"); }
  else if(prof<avant){ el.style.transformOrigin=""; void el.offsetWidth; el.classList.add("gm3-revient"); }
}
document.addEventListener("animationend",function(e){ if(/^gm3-/.test(e.animationName)&&e.target.classList){ e.target.classList.remove("gm3-ouvre","gm3-revient"); e.target.style.transformOrigin=""; } });
document.addEventListener("click",function(e){
  var m=document.getElementById("main-scroll"); if(!m||!e.isTrusted) return; var r=m.getBoundingClientRect();
  GM3.touche={x:e.clientX-r.left,y:e.clientY-r.top+m.scrollTop,quand:Date.now()};
},true);

// ── Glisser vers le bas pour fermer (fenêtre, pôle ou écran ouvert) ──
// Jamais depuis un champ, une zone déjà descendue ou un formulaire commencé.
function gm3Commence(zone){
  return Array.prototype.some.call(zone.querySelectorAll("input,textarea"),function(i){
    return i.type==="checkbox"||i.type==="radio"?i.checked!==i.defaultChecked:(i.type!=="search"&&i.offsetParent!==null&&i.value!==i.defaultValue);
  });
}
function gm3Tirable(cible){
  if(!gm3Actif()||!cible||!cible.closest||cible.closest("input,textarea,select,canvas,[contenteditable='true'],#gm-visite,.leaflet-container,.gm-ordre-leve")) return null;
  for(var e=cible;e&&e!==document.body;e=e.parentElement){ if(e.scrollTop>0) return null; if(getComputedStyle(e).touchAction==="none") return null; }
  var f=gmFenetresOuvertes(), h=f[f.length-1];
  if(h){
    var p=h.firstElementChild; if(!p||!p.contains(cible)||Math.abs(p.getBoundingClientRect().bottom-innerHeight)>4||gm3Commence(p)) return null;
    return {el:p,fin:function(){ gmFermerFenetre(h); }};
  }
  var s=cible.closest(".scr.on"); if(!s||gm3Commence(s)) return null;
  var id=gm3EcranId(), hbk=document.getElementById("hbk"); if(id==="portal"||id==="chat") return null;
  return {el:s,fin:function(){ if(hbk.classList.contains("show")) hbk.click(); else navTo("portal"); }};
}
(function(){
  var g=null, net=function(el){ el.style.transition=el.style.transform=el.style.opacity=el.style.borderRadius=""; };
  document.addEventListener("touchstart",function(e){
    g=null; if(e.touches.length!==1||!gm3Actif()) return;
    var c=gm3Tirable(e.target); if(c) g={c:c,x:e.touches[0].clientX,y:e.touches[0].clientY,t:Date.now(),d:0,tire:false};
  },{passive:true});
  document.addEventListener("touchmove",function(e){
    if(!g) return; var dx=Math.abs(e.touches[0].clientX-g.x), d=e.touches[0].clientY-g.y;
    if(!g.tire){ if(dx<8&&Math.abs(d)<8) return; if(d<=0||dx>d){ g=null; return; } g.tire=true; g.c.el.style.transition="none"; }
    if(e.cancelable) e.preventDefault();
    g.d=Math.max(0,d); g.c.el.style.transform="translateY("+g.d+"px) scale("+(1-Math.min(g.d,400)/4000)+")"; g.c.el.style.borderRadius=Math.min(36,g.d/3)+"px";
  },{passive:false});
  function lacher(annule){
    var x=g; g=null; if(!x||!x.tire) return;
    var el=x.c.el, vite=x.d/Math.max(1,Date.now()-x.t);
    el.style.transition="transform .22s ease-out,opacity .22s ease-out";
    if(annule!==true&&(x.d>120||(vite>0.55&&x.d>50))){
      el.style.transform="translateY(70%)"; el.style.opacity="0";
      setTimeout(function(){ net(el); x.c.fin(); },210);
    } else { el.style.transform=""; el.style.borderRadius=""; setTimeout(function(){ net(el); },230); }
  }
  document.addEventListener("touchend",function(){ lacher(); }); document.addEventListener("touchcancel",function(){ lacher(true); });
})();
// Le fond est posé une fois pour toutes (caché quand le style est éteint).
(function(){ var f=document.createElement("div"); f.id="gm3-fond"; f.setAttribute("aria-hidden","true"); document.body.insertBefore(f,document.body.firstChild); })();
