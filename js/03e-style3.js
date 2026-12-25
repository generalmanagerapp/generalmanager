/* ===== 03e-style3.js — Nouveau style « 3.0 » (téléphone) =====
   html[data-gm3] allume le style (css/gm3.css) : fond en dégradé à la couleur du club, cartes en verre, accueil du
   dirigeant en 3 pages qu'on fait glisser (Pôles, Club, Compta), ouverture en zoom, glisser vers le bas pour fermer.
   Pour l'instant : dirigeant sur téléphone. Jamais sur ordinateur (.gm-desk), ni sur les
   pages publiques, ni sur la connexion. Le style est sombre : data-theme="dark" est posé tant qu'il est allumé, sans
   toucher au choix de la personne (localStorage asmb_theme) ; son mode sombre donne la version nuit (data-gm3="nuit"). */
var GM3={page:0, prof:0, touche:null, couleurs:null};
var GM3_IC={
  bell:'<path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/>',
  cal:'<rect x="4" y="5" width="16" height="16" rx="3"/><path d="M4 11h16M8 3v4M16 3v4"/>',
  chart:'<path d="M5 20V11M12 20V4M19 20v-7"/>', euro:'<path d="M17.2 7a6 7 0 1 0 0 10"/><path d="M13 10h-8m0 4h8"/>',
  haut:'<path d="M12 19V5M6 11l6-6 6 6"/>', bas:'<path d="M12 5v14M6 13l6 6 6-6"/>', lock:'<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21c1-5 15-5 16 0"/>', users:'<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2M16 3.1a4 4 0 0 1 0 7.8M21 21v-2a4 4 0 0 0-3-3.9"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>',
  aide:'<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.6M12 17h.01"/>', invit:'<circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2M19 8v6M22 11h-6"/>',
  sortie:'<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>', maison:'<path d="M3 10.5L12 3l9 7.5M5 9.5V21h14V9.5"/>'
};
function gm3Svg(k){ return '<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+(GM3_IC[k]||(typeof PLUS_IC!=="undefined"&&PLUS_IC[k])||GM3_IC.chart)+'</svg>'; }
function gm3Actif(){ return document.documentElement.hasAttribute("data-gm3"); }
function gm3Possible(id){
  var h=document.documentElement;
  if(localStorage.getItem("asmb_profile")!=="dirigeant"||h.classList.contains("gm-desk")||h.classList.contains("gm-public")) return false;
  var hors=(typeof GM_SCR_HORS_CLUB!=="undefined"?GM_SCR_HORS_CLUB:[]).concat(typeof SCR_PUBLICS!=="undefined"?SCR_PUBLICS:[],["club-suspendu"]);
  return !id||hors.indexOf(id)<0;
}
function gm3EcranId(){ var s=document.querySelector(".scr.on"); return s?s.id.replace(/^scr-/,""):""; }

// Allume ou éteint le style selon le profil, l'écran et l'appareil.
function gm3Maj(id){
  var h=document.documentElement, on=gm3Possible(id||gm3EcranId()), sombre=localStorage.getItem("asmb_theme")==="dark";
  if(on){
    h.setAttribute("data-gm3",sombre?"nuit":"jour"); h.setAttribute("data-theme","dark");
    gm3Monter();
  } else if(gm3Actif()){
    h.removeAttribute("data-gm3"); h.classList.remove("gm3-accueil");
    ["--dkg","--ltg","--gm3-a","--gm3-b","--gm3-c"].forEach(function(v){ h.style.removeProperty(v); });
    if(!sombre) h.removeAttribute("data-theme");
    gm3Demonter();
  }
  if(on) gm3Couleurs();
  return on;
}

// ── Couleurs ──
// La vraie teinte du club : un bleu marine reste marine, une couleur trop claire est foncée pour que le blanc se lise.
function gm3Teintes(hex){
  var x=gmHsl(hex), s=Math.min(x[1],0.72), h=x[1]<0.08?222:x[0], l=Math.max(0.27,Math.min(0.46,x[2])); if(x[1]<0.08) s=0.16;
  return [gmEncreLisible(gmFromHsl(h,s,l)),gmFromHsl(h,s*0.95,Math.min(0.26,l*0.66)),gmFromHsl(h,s*0.9,0.09)];
}
function gm3CouleurClub(){
  var perso=typeof gmMaCouleur==="function"?gmMaCouleur():null, c=perso||clubCouleur();
  if(!perso&&window.CURRENT_CLUB&&/^#[0-9a-fA-F]{6}$/.test(window.CURRENT_CLUB.couleurBrute||"")) c=window.CURRENT_CLUB.couleurBrute;
  return c||"#2f55c0";
}
function gm3Couleurs(){
  if(!gm3Actif()) return;
  var t=gm3Teintes(gm3CouleurClub()), st=document.getElementById("gm3-couleurs"), x=gmHsl(t[0]);
  if(!st){ st=document.createElement("style"); st.id="gm3-couleurs"; }
  document.head.appendChild(st); // toujours après #club-colors
  st.textContent='html[data-gm3][data-theme="dark"]{--bg:'+t[2]+';--sf:'+gmFromHsl(x[0],x[1]*0.9,0.17)+'}';
  GM3.couleurs=t; gm3Fond();
}
// Partout la couleur du club, sur les 3 pages comme dans les pôles (décision d'Ahmed, 25/12/2026).
function gm3Fond(){
  var f=document.getElementById("gm3-fond"); if(!f||!GM3.couleurs) return;
  var t=GM3.couleurs, x=gmHsl(t[0]), r=document.documentElement.style;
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
  ["Pôles","Club","Compta"].forEach(function(n,i){ var b=document.createElement("button"); b.type="button"; b.textContent=n; b.onclick=function(){ gm3Aller(i); }; onglets.appendChild(b); });
  var pages=document.createElement("div"); pages.id="gm3-pages";
  pages.innerHTML='<section></section><section><div id="gm3-club"></div></section><section><div id="gm3-compta"></div></section>';
  GM3.ordre=Array.prototype.filter.call(scr.children,function(e){ return e.id!=="desk-home"; });
  // 1re page : le jour et les pôles. Le reste (chiffres, premiers pas, bandeaux) va dans la 2e.
  var pole=document.getElementById("poleCards"), un=["portal-countdown","home-hero-portal","poleCards","portalLiens"];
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
  var o=document.getElementById("gm3-onglets"); if(!o) return;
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
function gm3Remplir(){
  var club=document.getElementById("gm3-club"), compta=document.getElementById("gm3-compta"); if(!club||!compta||!window.ASMB_USER&&!window.GM_DEMO) return;
  var att=getLicences().filter(function(l){ return l.statut&&l.statut!=="validee"; }).length, n=getPlayers().length;
  club.innerHTML="";
  club.appendChild(gm3Hero("Club",String(n),(n>1?"licenciés":"licencié")+(att?", <span>dont</span> "+att+" <span>en attente</span>":""),"Voir les licenciés",function(){ showLicenciesList(); }));
  club.appendChild(gm3Gestes(["evenement","convocation","presences","message"]));
  var t=[]; try{ t=rjTaches(); }catch(e){}
  if(t.length) club.appendChild(gm3Verre(t.map(function(x){ return gm3Ligne(authEsc(x.ic),x.lib,"",String(x.n),function(){ x.go(); }); })));

  compta.innerHTML="";
  var ouvrir=function(){ openAdminModule("comptabilite"); };
  if(!hasPremium()){ compta.appendChild(gm3Hero("Compta","—","Comptabilité verrouillée (Pack Premium)","Ouvrir la comptabilité",ouvrir)); return; }
  var l=getComptabilite(), solde=l.reduce(function(a,x){ return a+(x.type==="depense"?-1:1)*(Number(x.montant)||0); },0);
  compta.appendChild(gm3Hero("Compta",comptaEur(solde),"Solde du club","Ouvrir la comptabilité",ouvrir));
  var on=function(){ return document.getElementById("scr-comptabilite").classList.contains("on"); };
  compta.appendChild(gm3Gestes(["depense","recette",{id:"sortie",ic:"bas",label:"Dépense",go:function(){ ouvrir(); if(on()){ showAddComptaLine(); setComptaType("depense"); } }},{id:"graph",ic:"chart",label:"Graphiques",go:function(){ ouvrir(); if(on()) openComptaDashboard(); }}]));
  var der=l.slice().sort(function(a,b){ return (b.date||"").localeCompare(a.date||""); }).slice(0,6);
  if(der.length) compta.appendChild(gm3Verre(der.map(function(x){
    var dep=x.type==="depense";
    return gm3Ligne(gm3Svg(dep?"bas":"haut"),x.motif||x.categorie||"—",[x.date?new Date(x.date).toLocaleDateString("fr-FR",{day:"numeric",month:"long"}):"",x.categorie].filter(Boolean).join(" · "),(dep?"−":"+")+comptaEur(Number(x.montant)||0),function(){ ouvrir(); if(on()) showAddComptaLine(x.id); },true);
  })));
  gm3Pastille(t.length);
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
    if(!dep&&!l.virement) b.classList.add("gm3-plus");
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
  var c=e.target.closest("#planningList .event-card,#playerList .player-card"); if(!c||e.target.closest("button,a,input,select,label")) return;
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
  [["gm3-bell","bell","À faire aujourd'hui",function(){ if(rjTaches().length) rjDirigeant(); else showToast("Rien à faire pour l'instant"); }],["gm3-cal","cal","Calendrier",function(){ openCalendrier(); }]].forEach(function(d){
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
  var haut=[lien("gear","Paramètres","Compte, notifications, apparence",openParametres)];
  if((window.GM_MES_CLUBS||[]).length>=2&&!window.SUPPORT_MODE) haut.push(lien("maison","Mes clubs","",mcOuvrir));
  if(voir("hdr-profile-btn")) haut.push(lien("users","Changer de profil","",switchProfile));
  haut.push(lien("invit","Accès & invitations","",function(){ openAdminModule("invitations"); }));
  s.body.appendChild(gm3Verre(haut));
  var bas=[];
  if(typeof visiteLancer==="function") bas.push(lien("aide","Aide sur cet écran","",function(){ visiteLancer(); }));
  if(voir("hdr-gm-btn")) bas.push(lien("chart","Plateforme General Manager","",showPlateformeHome));
  bas.push(lien("sortie","Se déconnecter","",authConfirmLogout));
  s.body.appendChild(gm3Verre(bas));
}

// ── Changement d'écran (appelé par showScr) ──
function gm3Ecran(id){
  var prof=(typeof stack!=="undefined"&&stack.length)||1, avant=GM3.prof; GM3.prof=prof;
  if(!gm3Maj(id)) return;
  document.documentElement.classList.toggle("gm3-accueil",id==="portal");
  var av=document.getElementById("gm3-av"); if(av&&id==="portal"){ av.innerHTML=clubLogoHtml(40); av.classList.toggle("gm3-point",(window.GM_MES_CLUBS||[]).some(function(c){ return c.clubId!==window.CURRENT_CLUB_ID&&c.nonLus>0; })); }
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
