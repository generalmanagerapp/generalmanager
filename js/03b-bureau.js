/* ===== 03b-bureau.js — Version ordinateur : menu latéral du dirigeant ===== */
// Sur un grand écran (ordinateur et tablette : 1024 px de large, ou 700 × 600), le dirigeant a un menu fixe à gauche au lieu
// de la barre du bas, et le contenu prend la largeur disponible. Sur téléphone,
// rien ne change. Les rubriques ouvrent les écrans existants (mêmes fonctions
// que les tuiles de l'Admin) : il n'y a pas de second écran à maintenir.
// Activé par la classe html.gm-desk (voir css/style.css).

var GM_DESK_MQ=(window.matchMedia?window.matchMedia("(min-width: 1024px), (min-width: 700px) and (min-height: 600px)"):null);
var GM_DESK_ACTIF="accueil";

// Rubriques du menu. mod = module admin (droits et accès limité vérifiés par
// openAdminModule) ; scr = écrans qui allument la rubrique.
var GM_DESK_ITEMS=[
  {id:"accueil", label:"Accueil", grp:"Club", ic:"home", scr:["portal"], go:function(){ navTo("portal"); }},
  {id:"communaute", label:"Communauté", grp:"Club", ic:"chat", scr:["communaute","chat"], go:function(){ navTo("communaute"); }},
  {id:"planning", label:"Planning", grp:"Club", ic:"cal", mod:"planning", scr:["planning"]},
  {id:"equipes", label:"Équipes", grp:"Sportif", ic:"team", mod:"equipes", scr:["equipes"]},
  {id:"inscriptions", label:"Joueurs", grp:"Sportif", ic:"users", mod:"inscriptions", scr:["inscriptions","player-history"]},
  // Pôles du club : seuls ceux ouverts pour ce club (isPoleActive) apparaissent.
  {id:"formation", label:"Formation", grp:"Pôles", ic:"book", pole:"formation", scr:["elite","u13home","cycle","seance"], go:function(){ stack=["portal"]; openPole("formation"); }},
  {id:"competition", label:"Compétition 5x5", grp:"Pôles", ic:"trophy", pole:"competition", scr:["pole-competition"], go:function(){ stack=["portal"]; openPole("competition"); }},
  {id:"entrainement", label:"Entraînements", grp:"Pôles", ic:"chrono", pole:"entrainement", scr:["pole-entrainement"], go:function(){ stack=["portal"]; openPole("entrainement"); }},
  {id:"evenement", label:"Événements", grp:"Pôles", ic:"flag", pole:"evenement", scr:["pole-evenement"], go:function(){ stack=["portal"]; openPole("evenement"); }},
  {id:"elite-academy", label:"Élite Academy", grp:"Pôles", ic:"star", pole:"elite", scr:["pole-elite"], go:function(){ stack=["portal"]; openPole("elite"); }},
  {id:"pole-3x3", label:"3x3", grp:"Pôles", ic:"ball", pole:"3x3", scr:["pole-3x3"], go:function(){ stack=["portal"]; openPole("3x3"); }},
  {id:"basketpourtous", label:"Basket Pour Tous", grp:"Pôles", ic:"users", pole:"basketpourtous", scr:["pole-basketpourtous"], go:function(){ stack=["portal"]; openPole("basketpourtous"); }},
  {id:"basketsante", label:"Basket Santé", grp:"Pôles", ic:"heart", pole:"basketsante", scr:["pole-basketsante"], go:function(){ stack=["portal"]; openPole("basketsante"); }},
  {id:"licences", label:"Licences", grp:"Membres", ic:"card", mod:"licences", scr:["licences","licence-detail"]},
  {id:"invitations", label:"Accès & invitations", grp:"Membres", ic:"key", mod:"invitations", scr:[]},
  {id:"comptabilite", label:"Comptabilité", grp:"Gestion", ic:"euro", mod:"comptabilite", scr:["comptabilite","analyse"]},
  {id:"inventaire", label:"Buvette & stock", grp:"Gestion", ic:"cup", mod:"inventaire", scr:["inventaire"]},
  {id:"sponsors", label:"Sponsors", grp:"Gestion", ic:"star", mod:"sponsors", scr:["sponsors"]},
  {id:"documents", label:"Documents", grp:"Gestion", ic:"file", mod:"documents", scr:["documents"]},
  {id:"notesfrais", label:"Notes de frais", grp:"Gestion", ic:"receipt", mod:"notesfrais", scr:[]},
  {id:"boutique", label:"Boutique & réseaux", grp:"Gestion", ic:"sac", scr:[], go:function(){ paramsOuvrirGroupe("club","liens"); }},
  {id:"admin", label:"Espace Admin", grp:"Réglages", ic:"key", scr:["admin","admin-comm","channel-detail"], go:function(){ navTo("admin"); }},
  {id:"parametres", label:"Paramètres", grp:"Réglages", ic:"gear", scr:["parametres"], go:function(){ stack=["portal"]; openParametres(); }}
];
var GM_DESK_SVG={
  check:'<circle cx="12" cy="12" r="9"/><path d="m8 12 3 3 5-6"/>',
  home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>',
  chat:'<path d="M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.4A8 8 0 1 1 21 12z"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  team:'<path d="M12 2l8 3v6c0 5-3.5 8.5-8 11-4.5-2.5-8-6-8-11V5l8-3z"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.3 3.3-5 6.5-5s5.8 1.7 6.5 5"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3.2 2.3 3.5 5"/>',
  book:'<path d="M12 3 2 8l10 5 10-5-10-5z"/><path d="M6 10.5V16c0 1.5 2.5 3 6 3s6-1.5 6-3v-5.5"/>',
  card:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.6-1.5 1.7-2 3-2s2.4.5 3 2M15 10h3M15 13h3"/>',
  key:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2"/>',
  euro:'<path d="M17 6.5A7 7 0 1 0 17 17.5"/><path d="M4 10h9M4 14h9"/>',
  cup:'<path d="M5 8h12v6a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V8z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17M8 3v2M12 3v2"/>',
  star:'<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9L12 3z"/>',
  file:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
  receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 8h6M9 12h6"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  sac:'<path d="M5 8h14l-1.2 12H6.2L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  trophy:'<path d="M8 4h8v5a4 4 0 0 1-8 0V4z"/><path d="M8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 13v4M8 21h8M10 17h4"/>',
  flag:'<path d="M5 21V4M5 5h11l-2 4 2 4H5"/>',
  chrono:'<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2.5M10 2h4M12 2v3M19 6l1.5-1.5"/>',
  ball:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8"/>',
  heart:'<path d="M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z"/>',
  photo:'<path d="M4 7h3l2-3h6l2 3h3a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.5"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1"/>'
};

function gmDeskEstDirigeant(){
  return localStorage.getItem("asmb_profile")==="dirigeant" && !!window.ASMB_USER;
}
// Menus de gauche du coach (js/19b), du parent (js/19c) et du bureau (js/11d) ; null pour le dirigeant et les autres profils. Le réglage « …-parametres » va en pied de menu.
function gmDeskPerso(){ var p=window.ASMB_USER?localStorage.getItem("asmb_profile"):""; return p==="coach"?GM_DESK_COACH:p==="parent"?GM_DESK_PARENT:p==="bureau"&&typeof GM_DESK_BUREAU!=="undefined"?GM_DESK_BUREAU:null; }
function gmDeskPied(x){ return /-parametres$/.test(x.id); }
function gmDeskOn(){ return document.documentElement.classList.contains("gm-desk"); }
// Écrans qui ont une présentation en tableau sur ordinateur : on les redessine
// quand on passe d'un mode à l'autre (fenêtre agrandie ou réduite).
var GM_DESK_REDESSIN={comptabilite:"buildComptabilite",licences:"buildLicences",inscriptions:"renderPlayers",planning:"buildPlanning","coach-equipe":"buildCoachEquipe","parent-home":"buildParentHome",bureau:"bureauDessiner"};
// Allume ou éteint la version ordinateur selon la largeur et le profil.
function gmDeskSync(){
  var on=!!(GM_DESK_MQ&&GM_DESK_MQ.matches) && (gmDeskEstDirigeant()||!!gmDeskPerso());
  var avant=gmDeskOn();
  document.documentElement.classList.toggle("gm-desk", on);
  document.documentElement.classList.toggle("gm-desk-mini", on&&gmDeskPrefs().mini);
  gmDeskThemeApply();
  if(typeof gm3Maj==="function"&&gm3Actif()!==gm3Possible(gm3EcranId())) gm3Ecran(gm3EcranId());
  if(!on){ document.documentElement.classList.remove("gm-chat2"); if(typeof rubFermer==="function") rubFermer(); }
  if(avant!==on){
    var scr=document.querySelector(".scr.on"), f=scr&&GM_DESK_REDESSIN[scr.id.replace(/^scr-/,"")];
    if(f&&typeof window[f]==="function") try{ window[f](); }catch(e){}
  }
  var side=document.getElementById("gm-side");
  if(!side) return;
  if(on) gmDeskRender(); else side.innerHTML="";
  if(typeof renderDeskHome==="function") renderDeskHome();
}
if(GM_DESK_MQ){
  if(GM_DESK_MQ.addEventListener) GM_DESK_MQ.addEventListener("change", gmDeskSync);
  else if(GM_DESK_MQ.addListener) GM_DESK_MQ.addListener(gmDeskSync);
}

// Préférence du menu (par appareil) : menu replié (icônes seules). Les rubriques affichées sont les favoris (js/03f-rubriques.js).
// Tant qu'on n'a rien choisi, le menu est réduit aux icônes sur une tablette tenue debout.
function gmDeskPrefs(){ var p={}; try{ p=JSON.parse(localStorage.getItem("gm_desk_prefs")||"{}")||{}; }catch(e){} return {mini:p.mini===undefined?!!(window.matchMedia&&matchMedia("(max-width:1023px)").matches):!!p.mini}; }
function gmDeskPrefsSave(p){ try{ localStorage.setItem("gm_desk_prefs",JSON.stringify(p)); }catch(e){} }
function gmDeskMini(on){
  var pr=gmDeskPrefs(); pr.mini=(on===undefined)?!pr.mini:!!on; gmDeskPrefsSave(pr);
  document.documentElement.classList.toggle("gm-desk-mini",pr.mini&&gmDeskOn());
  gmDeskRender();
}
function gmDeskVisibleDroits(it){
  if(it.si&&!it.si()) return false;
  if(it.pole && typeof isPoleActive==="function" && !isPoleActive(it.pole)) return false;   // pôle pas ouvert pour ce club
  if(it.mod){
    if(typeof ADMIN_MODULES==="undefined" || !ADMIN_MODULES.some(function(m){return m.id===it.mod;})) return false;
    if(typeof hasModulePermission==="function" && !hasModulePermission(it.mod)) return false;
  }
  return true;
}
function gmDeskBadge(it){
  try{
    if(it.n) return it.n();
    if(it.id==="licences" && typeof getLicences==="function"){
      var cur=getCurrentSeason();
      return getLicences().filter(function(l){ return l.statut==="recue" && (!l.saison||l.saison>=cur); }).length;
    }
  }catch(e){}
  return 0;
}
function gmDeskOuvrir(id){
  var perso=gmDeskPerso(), it=(perso||[]).concat(GM_DESK_ITEMS,RUB_PLUS).find(function(x){return x.id===id;}); if(!it) return;
  if(it.scr.length) GM_DESK_ACTIF=id; // une rubrique qui s'ouvre en fenêtre ne change pas la page affichée
  if(it.go) it.go();
  else { stack=[perso?perso[0].scr[0]:"portal"]; openAdminModule(it.mod); }
  gmDeskRender();
}
// Appelé par showScr : la rubrique de l'écran affiché s'allume.
function gmDeskEcran(scr){
  if(!document.documentElement.classList.contains("gm-desk")){ document.documentElement.classList.remove("gm-chat2"); return; }
  // Messagerie sur 2 colonnes : la liste des canaux reste à gauche de la discussion.
  var deux=(scr==="chat");
  document.documentElement.classList.toggle("gm-chat2",deux);
  if(deux&&typeof buildCommunaute==="function"){
    var cl=document.getElementById("channel-list");
    if(cl&&!cl.querySelector("[onclick],button,.ch-item,.channel-item")) try{ buildCommunaute(); }catch(e){}
  }
  var tous=(gmDeskPerso()||[]).concat(GM_DESK_ITEMS,RUB_PLUS);
  var it=tous.find(function(x){ return x.scr.indexOf(scr)>=0; });
  if(it) GM_DESK_ACTIF=it.id;
  // Page ouverte depuis le menu : pas de flèche retour (les écrans plus profonds la gardent).
  document.documentElement.classList.toggle("gm-page-menu", tous.some(function(x){ return x.scr[0]===scr; }));
  gmDeskRender();
  if(scr==="portal"&&typeof renderDeskHome==="function") renderDeskHome(); // badges et nom du club à jour à chaque écran
}
// Ordinateur : le titre de l'écran est déjà dans l'en-tête, on masque son doublon dans la page.
function gmDeskDedoublonner(){
  try{
    if(!gmDeskOn()) return;
    var scr=document.querySelector(".main>.scr.on"); if(!scr) return;
    var n=function(t){ return (t||"").replace(/\s+/g," ").trim().toLowerCase(); };
    var cibles=[n((document.getElementById("htit")||{}).textContent)];
    var it=GM_DESK_ITEMS.find(function(x){ return x.id===GM_DESK_ACTIF; });
    if(it) cibles.push(n(it.label));
    scr.querySelectorAll(".gm-dup").forEach(function(e){ e.classList.remove("gm-dup"); });
    scr.querySelectorAll(".gm-hero-nu").forEach(function(e){ e.classList.remove("gm-hero-nu"); });
    var vus=0;
    Array.prototype.slice.call(scr.querySelectorAll("div")).forEach(function(d){
      if(vus||d.children.length||!d.textContent.trim()) return;
      if(cibles.indexOf(n(d.textContent))<0) return;
      var r=d.getBoundingClientRect(), r0=scr.getBoundingClientRect();
      if(r.top-r0.top>160) return;
      vus=1;
      var hero=d.closest(".hero");
      if(hero){ if(hero.querySelector("button")) hero.classList.add("gm-hero-nu"); else hero.classList.add("gm-dup"); }
      else d.classList.add("gm-dup");
    });
    // Le sous-titre aussi est déjà dans l'en-tête.
    var sous=n((document.getElementById("hsub")||{}).textContent);
    if(sous) Array.prototype.slice.call(scr.querySelectorAll("div,p")).forEach(function(d){
      if(!d.children.length && n(d.textContent)===sous && d.getBoundingClientRect().top-scr.getBoundingClientRect().top<=160) d.classList.add("gm-dup");
    });
  }catch(e){}
}
// Menu : Accueil, Communauté et les favoris en haut ; « Toutes les rubriques » en bas, qui déplie son panneau à côté.
function gmDeskRender(){
  var side=document.getElementById("gm-side"); if(!side) return;
  var nom=(typeof clubLabel==="function")?clubLabel(""):"", mini=gmDeskPrefs().mini;
  var h='<div class="gs-club">'+(typeof clubLogoHtml==="function"?clubLogoHtml(44):"")+
    '<div class="gs-club-txt"><div class="gs-club-nom">'+authEsc(nom||"Mon club")+'</div>'+
    '<div class="gs-club-sub">Saison '+authEsc((typeof getCurrentSeason==="function")?getCurrentSeason():"")+'</div></div></div><nav class="gs-nav" aria-label="Menu du club">';
  var coach=gmDeskPerso(), pied=coach&&coach.find(gmDeskPied), fav=coach?[]:rubFavoris(), titre=false, grp="";
  gmDeskMenu().forEach(function(it){
    if(coach&&!mini&&it.grp!==grp){ grp=it.grp; h+='<div class="gs-titre">'+authEsc(grp)+'</div>'; }
    if(!titre&&!mini&&fav.indexOf(it.id)>=0){ titre=true; h+='<div class="gs-titre">Favoris</div>'; }
    var n=gmDeskBadge(it), on=it.id===GM_DESK_ACTIF;
    h+='<button type="button" class="gs-item'+(on?" on":"")+'" onclick="gmDeskOuvrir(\''+gmJs(it.id)+'\')"'+(on?' aria-current="page"':'')+(mini?' title="'+authEsc(it.label)+'" aria-label="'+authEsc(it.label)+'"':'')+'>'+
      rubSvg(it.ic,20)+'<span class="gs-lbl">'+authEsc(it.label)+'</span>'+(n?'<span class="gs-badge">'+n+'</span>':'')+'</button>';
  });
  var ouvert=!!document.getElementById("gs-rub");
  h+='</nav><div class="gs-pied">'+'<button type="button" class="gs-item gs-toutes'+(ouvert?" on":"")+'" id="gs-toutes" onclick="rubPanneau()" aria-expanded="'+ouvert+'" title="Toutes les rubriques" aria-label="Toutes les rubriques">'+rubSvg("grid",20)+'<span class="gs-lbl">Toutes les rubriques</span></button>'+
    (coach?'<button type="button" class="gs-item'+(GM_DESK_ACTIF===pied.id?" on":"")+'" onclick="gmDeskOuvrir(\''+pied.id+'\')" title="Paramètres" aria-label="Paramètres">'+rubSvg("gear",20)+'<span class="gs-lbl">Paramètres</span></button>':'')+
    '<button type="button" class="gs-item gs-outil" onclick="gmDeskMini()" title="'+(mini?"Déplier le menu":"Réduire le menu")+'" aria-label="'+(mini?"Déplier le menu":"Réduire le menu")+'" aria-expanded="'+(!mini)+'"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><path d="M9 4v16"/></svg><span class="gs-lbl">'+(mini?"Déplier le menu":"Réduire le menu")+'</span></button></div>';
  side.classList.toggle("gs-coach",!!coach);
  side.innerHTML=h;
  if(typeof mcMajMenu==="function") mcMajMenu();
  setTimeout(gmDeskDedoublonner,80);
}
// Accueil, Communauté, les favoris, et la page affichée quand elle n'est pas un favori (on sait toujours où on est).
function gmDeskMenu(){
  var fav=rubFavoris();
  // Coach, parent, bureau : leur menu garde ses titres ; seules les rubriques épinglées (et la page ouverte) y restent.
  if(gmDeskPerso()) return rubListe(true).filter(function(x){ return /-accueil$/.test(x.id)||x.id==="communaute"||x.id===GM_DESK_ACTIF||fav.indexOf(x.id)>=0; });
  var l=rubListe(true), fixe=function(x){ return x.id==="accueil"||x.id==="communaute"; }, epingle=function(x){ return !fixe(x)&&fav.indexOf(x.id)>=0; };
  // Accueil et Communauté, puis les favoris sous leur titre ; la page ouverte, si elle n'en est pas, à la suite.
  return l.filter(fixe).concat(l.filter(function(x){ return !fixe(x)&&!epingle(x)&&x.id===GM_DESK_ACTIF; }),l.filter(epingle));
}

// ── Thèmes de la version ordinateur (par appareil, gm_desk_theme) ─────
// « Par défaut » garde l'habillage visuel choisi dans Paramètres ; les autres
// n'agissent que sur grand écran (html[data-desk-theme], css/style.css).
var GM_DESK_THEMES={
  defaut:{label:"Classique",desc:"L'affichage habituel",menu:"#FFFFFF",fond:"#F5F6FA",acc:"var(--dkg)"},
  nuit:{label:"Moderne",desc:"À l'essai, votre club seulement",menu:"#ffffff",fond:"#e6ebf7",acc:"#27427f",si:function(){ return nuitDispo(); }}
};
function gmDeskTheme(){
  var t=null; try{ t=localStorage.getItem("gm_desk_theme"); }catch(e){}
  return GM_DESK_THEMES[t]&&(!GM_DESK_THEMES[t].si||GM_DESK_THEMES[t].si())?t:"defaut";
}
function gmDeskThemeApply(){
  var t=gmDeskTheme(), h=document.documentElement;
  if(gmDeskOn()&&t!=="defaut") h.setAttribute("data-desk-theme",t); else h.removeAttribute("data-desk-theme");
  // Clair ou sombre : la case « Mode sombre » de cet appareil, comme pour l'affichage classique.
  if(gmDeskOn()){ if(gmModeSombre()) h.setAttribute("data-theme","dark"); else h.removeAttribute("data-theme"); }
  if(typeof nuitActive==="function"&&nuitActive()){ h.setAttribute("data-nu",gmModeSombre()?"sombre":"clair"); nuitCouleurs(); } else h.removeAttribute("data-nu");
}
function gmDeskThemeSet(t){
  if(!GM_DESK_THEMES[t]) t="defaut";
  try{ localStorage.setItem("gm_desk_theme",t); }catch(e){}
  gmDeskThemeApply(); gmDeskThemeBuild(); gmDeskRender(); renderDeskHome();
  if(typeof paramsResume==="function"&&document.getElementById("params-resume-apparence")) document.getElementById("params-resume-apparence").textContent=paramsResume("apparence");
}
// Sélecteur dans Paramètres › Apparence (visible seulement sur ordinateur).
function gmDeskThemeBuild(){
  [document.getElementById("desk-theme-picker")].concat([].slice.call(document.querySelectorAll("[data-dt]"))).forEach(function(box){ if(box) gmDeskThemePeindre(box); });
}
function gmDeskThemePeindre(box){
  var cur=gmDeskTheme(); box.innerHTML="";
  Object.keys(GM_DESK_THEMES).filter(function(k){ return !GM_DESK_THEMES[k].si||GM_DESK_THEMES[k].si(); }).forEach(function(k){
    var th=GM_DESK_THEMES[k], b=document.createElement("button");
    b.type="button"; b.className="dt-sw"+(k===cur?" on":""); b.setAttribute("aria-pressed",k===cur?"true":"false");
    b.innerHTML='<div class="dt-mini" aria-hidden="true"><i style="background:'+authEsc(th.menu)+'"></i><b style="background:'+authEsc(th.fond)+'"></b><i style="width:14%;background:'+authEsc(th.acc)+'"></i></div><span>'+authEsc(th.label)+'</span><small><span data-noic>'+authEsc(th.desc)+'</span></small>';
    b.addEventListener("click",function(){ gmDeskThemeSet(k); });
    box.appendChild(b);
  });
  box.parentElement.style.display=box.children.length>1?"":"none"; // un seul affichage : rien à choisir
}
