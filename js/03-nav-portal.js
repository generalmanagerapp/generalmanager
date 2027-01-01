/* ===== 03-nav-portal.js — Navigation, routage entre ecrans, portail d'accueil ===== */
// ═══ COMPLETION ══════════════════════════════════════════════════
function getDone(){try{return JSON.parse(localStorage.getItem("asmb_done")||"{}");}catch(e){return {};}}
function isDone(cyId,sNum){return !!getDone()[cyId+"-"+sNum];}
function toggleDone(cyId,sNum){
 var d=getDone();d[cyId+"-"+sNum]=!d[cyId+"-"+sNum];
 localStorage.setItem("asmb_done",JSON.stringify(d));
 buildCycle(findCycle(cyId));
 var btn=document.getElementById("done-btn");
 if(btn){var done=isDone(cyId,sNum);btn.textContent=done?"✓ Séance terminée":"○ Marquer comme terminée";btn.className="done-btn"+(done?" active":"");}
}
function cycleProgress(cyId){
 var cy=findCycle(cyId);if(!cy)return null;
 var d=getDone(),done=0;
 cy.seas.forEach(function(s){if(d[cyId+"-"+s.num])done++;});
 return {done:done,total:cy.seas.length};
}

// ═══ NAV ═════════════════════════════════════════════════════════
var stack=["portal"],curCy=null,curSea=null;
// Couleurs et libellés partages pour differencier visuellement les types d'evenement
// (utilise partout ou des evenements sont affiches : Calendrier, onglet Evenements, etc.)
var EVENT_TYPE_COLORS={"match":"#C0392B","entrainement":"#1A2E5A","tournoi":"#E8670A","plateau":"#E8670A","stage":"#8E44AD","formation":"#0B7285","soiree":"#B0306A","ag":"#2E7D5B","autre":"#8E44AD"};
var EVENT_TYPE_LABELS={"match":"Match","entrainement":"Entraînement","tournoi":"Tournoi","plateau":"Plateau baby","stage":"Stage/Camp","formation":"Formation","soiree":"Soirée","ag":"Assemblée générale","autre":"Événement"};
function eventTypeColor(type){ return EVENT_TYPE_COLORS[type]||"#8E44AD"; }
function eventTypeLabel(type){ return EVENT_TYPE_LABELS[type]||(type?type.charAt(0).toUpperCase()+type.slice(1):"Événement"); }

var ROOTS=["portal","benevole-home","plan","admin-login","inscription","communaute","auth","role-select","parent-home","parent-equipe","parent-events","parent-stats","coach-equipe","elite","tutoriel","joueur","plateforme","club-suspendu"];

// Écrans publics, ouverts par un lien sans compte (inscription à un événement,
// billet, entrée bénévole, séance d'essai) : AUCUN élément de l'appli du club
// n'y apparaît (ni barre du bas, ni en-tête, ni bouton retour). Sinon un visiteur
// se retrouve dans l'espace du club en touchant « Accueil ».
var SCR_PUBLICS=["vitrine","evt","billet","entree","essai","trn","plateau","marque","trnequipe","indep"];
// Écrans qui ne sont pas dans un club : jamais de menu latéral du club.
var GM_SCR_HORS_CLUB=["plateforme","auth","role-select"];
function gmModePublic(on){
  document.documentElement.classList.toggle("gm-public",!!on);
  var h=document.querySelector(".hdr"); if(h) h.style.display=on?"none":"";
  var n=document.getElementById("bnav-main"); if(n) n.style.display=on?"none":"";
}
// « Propulsé par General Manager » : petite ligne en bas des écrans publics (vus par les autres clubs
// et le public), lien vers le site d'accueil avec l'origine (?src=), relevée dans la demande d'essai.
var GM_PROPULSE_SRC={vitrine:"inscription",evt:"inscription",billet:"billet",essai:"essai",trn:"tournoi",plateau:"plateau",trnequipe:"equipe"};
var GM_PROPULSE_URL="https://accueil.generalmanagerapp.fr/";
function gmPropulse(id){
  var src=GM_PROPULSE_SRC[id]; if(!src) return;
  var scr=document.getElementById("scr-"+id); if(!scr||scr.querySelector(".gm-propulse")) return;
  var a=document.createElement("a"); a.className="gm-propulse"; a.href=GM_PROPULSE_URL+"?src="+src; a.target="_blank"; a.rel="noopener";
  a.innerHTML='<img src="icon-192.png" alt="" width="20" height="20"><span>Propulsé par</span> <b data-notr>General Manager</b>';
  scr.appendChild(a);
}
// « Retour à l'appli » en haut des pages ouvertes depuis l'appli (la personne a déjà un profil ici).
// La page du club a le sien (js/17j).
function gmRetourAppli(id){
  if(id==="vitrine"||(SCR_PUBLICS.indexOf(id)<0&&id!=="inscription")) return;
  if(id==="inscription"&&!/[?&]inscription=/.test(location.search)) return; // ouverte dans l'appli : ses boutons suffisent
  var scr=document.getElementById("scr-"+id); if(!scr||scr.querySelector(".gm-retour-appli")) return;
  if(!localStorage.getItem("asmb_profile")) return;
  var a=document.createElement("a"); a.className="gm-retour-appli"; a.href=location.pathname; a.textContent="‹ Retour à l'appli";
  scr.insertBefore(a,scr.firstChild);
}
// Même lien pour les écrans plein écran des billets (js/14c), qui ne passent pas par showScr.
function gmRetourAppliHtml(){
  if(!localStorage.getItem("asmb_profile")) return "";
  return '<a class="gm-retour-appli" style="margin-left:0;margin-bottom:8px;width:max-content" href="'+authEsc(location.pathname)+'">‹ Retour à l\'appli</a>';
}
function showScr(id){
 // Premier écran choisi par le routage : fin du démarrage, tout de suite pour la connexion et les pages
 // publiques, une fois les données du club arrivées pour l'appli (gmBootFin, js/13-firestore-sync.js).
 if(typeof gmBootFin==="function") gmBootFin(id); else document.documentElement.classList.remove("gm-boot");
 if(SCR_PUBLICS.indexOf(id)>=0){ gmModePublic(true); try{ gmPropulse(id); }catch(e){} }
 try{ gmRetourAppli(id); }catch(e){}
 var horsClub=GM_SCR_HORS_CLUB.indexOf(id)>=0, etaitHors=document.documentElement.classList.contains("gm-horsclub");
 document.documentElement.classList.toggle("gm-horsclub", horsClub);
 document.documentElement.classList.toggle("gm-connecte", !!window.ASMB_USER && id!=="auth" && SCR_PUBLICS.indexOf(id)<0);
 // Plateforme, connexion et choix du rôle n'appartiennent à aucun club : couleurs GM, pas celles du club du compte.
 if(horsClub!==etaitHors && typeof applyClubColor==="function") applyClubColor();
 // Écran du club ouvert sans passer par l'accueil (super admin : notification touchée depuis la Plateforme) :
 // la barre du bas n'est pas encore construite, on la construit ici.
 if(!horsClub && window.ASMB_USER && SCR_PUBLICS.indexOf(id)<0 && typeof RACC!=="undefined" && !RACC.profil){
   var pr=localStorage.getItem("asmb_profile"); if(pr&&typeof buildBottomNav==="function") buildBottomNav(pr);
 }
 document.querySelectorAll(".scr").forEach(function(s){s.classList.remove("on");});
 var el=document.getElementById("scr-"+id);
 if(el)el.classList.add("on");
  // « Suivre le club » en bas des accueils, posé une fois l'écran construit.
  if(typeof pclubSuivre==="function"&&["portal","coach-equipe","parent-home","joueur","benevole-home"].indexOf(id)>=0) setTimeout(pclubSuivre,0);
 document.querySelectorAll(".bni").forEach(function(b){b.classList.remove("on");});
 var profile=localStorage.getItem("asmb_profile");
 var navKey=null;
 if(profile==="parent"){
   var parentMap={"parent-home":"portal",portal:"portal","parent-equipe":"eq","parent-events":"ev","parent-stats":"stats",communaute:"p-communaute",chat:"p-communaute"};
   navKey=parentMap[id]||"portal";
 } else if(profile==="coach"){
   var coachMap={"coach-equipe":"c-equipe","player-history":"c-equipe",elite:"c-formation",u13home:"c-formation",cycle:"c-formation",seance:"c-formation","pole-competition":"c-competition","pole-evenement":"c-evenements",communaute:"c-communaute",chat:"c-communaute"};
   navKey=coachMap[id]||"c-equipe";
 } else if(profile==="bureau"){
   navKey={calendrier:"c-cal",communaute:"c-communaute",chat:"c-communaute"}[id]||"c-admin";
 } else {
   var map={"auth":"auth","role-select":"role-select","team-picker":"team-picker","parent-equipe":"portal","parent-events":"portal","parent-stats":"portal",portal:"portal",plan:"plan",elite:"plan",u13home:"plan",cycle:"plan",seance:"plan","communaute":"communaute","chat":"communaute","admin-comm":"admin","channel-detail":"admin","parametres":"admin","pole-elite":"portal","pole-competition":"portal","pole-3x3":"portal","pole-evenement":"portal","pole-entrainement":"portal","pole-basketpourtous":"portal","pole-basketsante":"portal","admin-login":"admin",admin:"admin",licences:"admin","licence-detail":"admin",inscriptions:"admin",equipes:"admin",planning:"admin",documents:"admin","live-eval":"admin",inscription:"inscription"};
   navKey=map[id]||(typeof stack!=="undefined"&&stack.indexOf("admin")>=0?"admin":"portal");
 }
 var nb=navKey?document.getElementById("bni-"+navKey):null;
 if(nb)nb.classList.add("on");
 if(typeof raccAllumer==="function") raccAllumer(id);
 document.getElementById("hbk").classList.toggle("show", stack.length>1 && (!ROOTS.includes(id)||(id==="elite"&&window.__gmEliteRetour)) && SCR_PUBLICS.indexOf(id)<0);
 var navEl=document.getElementById("bnav-main");
 if(navEl)navEl.style.display=(id==="role-select"||id==="auth"||id==="plateforme"||SCR_PUBLICS.indexOf(id)>=0)?"none":"flex";
 if(SCR_PUBLICS.indexOf(id)>=0){ var hd=document.querySelector(".hdr"); if(hd) hd.style.display="none"; }
 document.querySelector(".main").scrollTop=0;
 refreshHeaderProfileBtn();
 updateHdr(id);
 if(id==="portal"||id==="parent-home"||id==="coach-equipe"){
   setTimeout(maybeShowDailyThemeAnimation, 60);
 }
 if(typeof gm3Ecran==="function") gm3Ecran(id);
 if(typeof gmDeskEcran==="function") gmDeskEcran(id);
 if(typeof rechMajBouton==="function") rechMajBouton(id);
 if(typeof mcMajEntete==="function") mcMajEntete(id);
 if(typeof rjVerifier==="function") rjVerifier(id);
 if(typeof plusMaj==="function") plusMaj(id);
 if(typeof visiteEcran==="function") visiteEcran(id);
}
// Nom du club actif : jamais de nom de club écrit en dur dans l'interface,
// sinon un autre club verrait « ASMB » dans son propre header.
function clubTitle(){ return (window.CURRENT_CLUB && window.CURRENT_CLUB.name) || ""; }
function clubSubtitle(){ return (window.CURRENT_CLUB && window.CURRENT_CLUB.subtitle) || ""; }

// Remplit les emplacements du nom du club (.js-club-name) et rafraîchit le
// header. Appelé quand la fiche du club est chargée : elle arrive en asynchrone,
// donc ces emplacements restent vides jusque-là plutôt que d'afficher un nom figé.
// Tous les emplacements de logo de l'application, avec leur taille.
var CLUB_LOGO_CIBLES=[["home-logo",44],["hlogo",38],["role-logo",90],
  ["parent-hero-logo",44],["parent-eq-logo",80],["coach-eq-logo",44],["gm3-av",40]];
function applyClubLogo(){
  try{
    CLUB_LOGO_CIBLES.forEach(function(c){
      var el=document.getElementById(c[0]);
      if(el) el.innerHTML=clubLogoHtml(c[1]);
    });
  }catch(e){}
  applyClubColor();
  try{ majIconeAppli(); }catch(e){}
}

// ═══ ICÔNE DE L'APPLI = LOGO DU CLUB ═════════════════════════════
// Onglet (favicon), icône iPhone et manifeste d'installation prennent le logo
// du club. Sans logo : icônes General Manager d'origine. Une appli DÉJÀ
// installée garde son ancienne icône (le système la fige à l'installation) :
// d'où le tuto de réinstallation (iconeReinstallerTuto) après un changement.
var ICONE_ORIGINE=null;
function majIconeAppli(){
  var head=document.head;
  var lf=head.querySelector('link[rel="icon"]');
  var la=head.querySelector('link[rel="apple-touch-icon"]');
  var lm=head.querySelector('link[rel="manifest"]');
  if(!ICONE_ORIGINE) ICONE_ORIGINE={f:lf&&lf.getAttribute("href"),a:la&&la.getAttribute("href"),m:lm&&(lm.getAttribute("data-orig")||lm.getAttribute("href"))};
  // Nom de l'appli (iPhone, onglet) = nom du club ; sans nom, General Manager.
  var mt=head.querySelector('meta[name="apple-mobile-web-app-title"]');
  // Compte du super admin (Ahmed) : l'icône et le nom de l'appli restent General Manager,
  // même quand il est dans le club ASMB. Les autres comptes gardent le logo/nom de leur club.
  var gm=(typeof isSuperAdmin==="function"&&isSuperAdmin());
  var nomClub=gm?"":(clubLabel("")||"");
  if(mt) mt.setAttribute("content",nomClub||"General Manager");
  document.title=nomClub||"General Manager";
  var logo=gm?null:clubLogo();
  // Mémoire de l'appareil : au prochain lancement (avant la connexion), la page reprend le même
  // manifeste que connectée. Sinon Android voit le nom changer (« ASMB Basket » -> « General Manager »)
  // et demande « Examiner les modifications apportées au nom et à l'icône ».
  try{
    if(typeof authMarqueGarder==="function") authMarqueGarder();
    if(logo&&window.CURRENT_CLUB_ID&&!window.GM_DEMO&&!window.SUPPORT_MODE) localStorage.setItem("gm_app_club",JSON.stringify({id:window.CURRENT_CLUB_ID,v:logo.length,nom:nomClub}));
    else if(!window.GM_DEMO&&!window.SUPPORT_MODE&&(gm||window.CURRENT_CLUB_ID)) localStorage.removeItem("gm_app_club");
  }catch(e){}
  if(!logo){
    if(lf&&ICONE_ORIGINE.f){ lf.setAttribute("href",ICONE_ORIGINE.f); lf.setAttribute("type","image/x-icon"); }
    if(la&&ICONE_ORIGINE.a) la.setAttribute("href",ICONE_ORIGINE.a);
    if(lm&&ICONE_ORIGINE.m) lm.setAttribute("href",ICONE_ORIGINE.m);
    return;
  }
  var img=new Image();
  img.onload=function(){
    // On recadre sur la partie visible du logo (le fichier enregistré est un carré
    // 256 px avec des marges transparentes) : le logo remplit l'icône au lieu de
    // flotter petit au milieu d'un carré blanc.
    var src=document.createElement("canvas"); src.width=img.width; src.height=img.height;
    var sx=src.getContext("2d"); sx.drawImage(img,0,0);
    // Fond du logo : si les 4 coins sont opaques et de même couleur, c'est le fond
    // du logo (on le garde, sur toute l'icône). Sinon le logo est transparent et
    // l'icône l'est aussi. On recadre sur le dessin lui-même.
    var bx=0,by=0,bw=img.width,bh=img.height,fond=null;
    try{
      var W=img.width,H=img.height,d=sx.getImageData(0,0,W,H).data;
      function cl(x,y){ var i=(y*W+x)*4; return [d[i],d[i+1],d[i+2],d[i+3]]; }
      var cs=[cl(0,0),cl(W-1,0),cl(0,H-1),cl(W-1,H-1)], r0=cs[0];
      var ecart=function(c,r){ return Math.abs(c[0]-r[0])+Math.abs(c[1]-r[1])+Math.abs(c[2]-r[2]); };
      if(cs.every(function(c){ return c[3]>=200 && ecart(c,r0)<=48; })) fond=r0;
      var x0=W,y0=H,x1=-1,y1=-1;
      for(var y=0;y<H;y++) for(var x=0;x<W;x++){
        var i=(y*W+x)*4;
        var vis=fond ? (d[i+3]>24 && ecart([d[i],d[i+1],d[i+2]],fond)>48) : d[i+3]>24;
        if(vis){ if(x<x0)x0=x; if(x>x1)x1=x; if(y<y0)y0=y; if(y>y1)y1=y; }
      }
      if(x1>=x0&&y1>=y0){ bx=x0; by=y0; bw=x1-x0+1; bh=y1-y0+1; }
    }catch(e){}
    function carre(px,marge){
      var c=document.createElement("canvas"); c.width=px; c.height=px;
      var x=c.getContext("2d");
      x.imageSmoothingQuality="high";
      if(fond){ x.fillStyle="rgb("+fond[0]+","+fond[1]+","+fond[2]+")"; x.fillRect(0,0,px,px); }
      var zone=px*(1-2*marge), ech=Math.min(zone/bw,zone/bh);
      var w=bw*ech, h=bh*ech;
      x.drawImage(src,bx,by,bw,bh,(px-w)/2,(px-h)/2,w,h);
      return c.toDataURL("image/png");
    }
    var i32=carre(64,0.06), i180=carre(180,0.14), i192=carre(192,0.16), i512=carre(512,0.16);
    iconeEnvoyerAuServeur(i512,logo);
    if(lf){ lf.setAttribute("href",i32); lf.setAttribute("type","image/png"); }
    if(la) la.setAttribute("href",i180);
    if(lm){
      var nom=clubLabel("")||"General Manager";
      var base=location.href.split("#")[0].split("?")[0].replace(/[^\/]*$/,"");
      var man={name:nom,short_name:nom.slice(0,12),description:"Gestion de club sportif",
        start_url:base+"index.html",scope:base,display:"fullscreen",
        background_color:"#f1f4f9",theme_color:clubCouleur()||"#1A2E5A",orientation:"portrait",
        icons:[{src:i192,sizes:"192x192",type:"image/png",purpose:"any"},
               {src:i512,sizes:"512x512",type:"image/png",purpose:"any"}]};
      try{
        var url=URL.createObjectURL(new Blob([JSON.stringify(man)],{type:"application/manifest+json"}));
        lm.setAttribute("href",url);
      }catch(e){}
      iconeManifesteServeur(lm,logo.length);
    }
  };
  img.src=logo;
}

// Manifeste servi par le serveur (fonction iconeClub) : une adresse réelle, que le téléphone peut
// télécharger à l'installation (une image « data: » n'est pas reprise sur Android). On ne l'adopte
// qu'après avoir vérifié qu'il répond ; sinon on garde le manifeste fabriqué par la page.
var ICONE_URL="https://europe-west1-asmb-app.cloudfunctions.net/iconeClub";
function iconeManifesteServeur(lm,v){
  var id=window.CURRENT_CLUB_ID;
  if(!id||!lm||window.GM_DEMO||window.SUPPORT_MODE||!window.fetch||location.hostname!=="generalmanagerapp.fr") return;
  var url=ICONE_URL+"?c="+encodeURIComponent(id)+"&m=1&v="+(Number(v)||0);
  fetch(url,{mode:"cors"}).then(function(r){ if(!r.ok) throw new Error("manifeste"); return r.json(); }).then(function(j){
    if(!j||!j.icons||!j.icons.length) throw new Error("manifeste");
    lm.setAttribute("crossorigin","anonymous");
    lm.setAttribute("href",url);
  }).catch(function(){});
}
// Le dirigeant range l'icône recadrée (512 px) sur la fiche du club : le serveur la sert telle quelle.
// Une seule fois par logo (iconeDe = taille du logo dont elle vient).
function iconeEnvoyerAuServeur(i512,logo){
  var u=window.ASMB_USER, c=window.CURRENT_CLUB;
  if(!u||window.GM_DEMO||window.SUPPORT_MODE||window.__iconeEnvoyee||!c||!window.fbUpdateDoc||!window.fbDb) return;
  if((u.roles||[]).indexOf("dirigeant")<0||c.iconeDe===logo.length||!i512||i512.length>200000) return;
  window.__iconeEnvoyee=true;
  window.fbUpdateDoc(window.fbDoc(window.fbDb,"clubs",window.CURRENT_CLUB_ID),{icone:i512,iconeDe:logo.length})
    .then(function(){ c.icone=i512; c.iconeDe=logo.length; }).catch(function(){ window.__iconeEnvoyee=false; });
}

// Tuto affiché au dirigeant après un changement de logo, et rouvrable depuis
// Paramètres : l'icône de l'appli installée ne change qu'après réinstallation.
function iconeReinstallerTuto(){
  if(typeof isSuperAdmin==="function"&&isSuperAdmin()) return;   // son icône reste General Manager : pas de tuto
  var modal=document.createElement("div");
  modal.className="alert-modal";
  modal.style.cssText="position:fixed;inset:0;background:rgba(10,20,12,.55);z-index:500;display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto";
  var box=document.createElement("div");
  box.style.cssText="background:#fff;border-radius:18px;padding:20px 18px 16px;width:100%;max-width:360px;box-shadow:0 10px 30px rgba(0,0,0,.25)";
  box.addEventListener("click",function(e){ e.stopPropagation(); });
  box.innerHTML='<div style="font-size:16px;font-weight:800;color:var(--txt);text-align:center;margin-bottom:6px">Nouvelle icône : réinstalle l\'appli</div>'+
    '<div style="font-size:12px;color:var(--txt2);text-align:center;line-height:1.45;margin-bottom:12px">Le logo est changé dans l\'appli, mais l\'icône (et le nom du club) sur l\'écran d\'accueil ne change pas toute seule. Il faut supprimer l\'appli puis la réinstaller. <b>Tes données ne sont pas perdues</b> : elles sont dans ton compte. Chaque membre qui veut la nouvelle icône doit faire pareil.</div>'+
    '<div style="font-size:12px;font-weight:800;color:var(--txt);margin:0 0 4px">Android (Chrome)</div>'+
    '<ol class="ios-tuto"><li>Appui long sur l\'icône de l\'appli › <b>Désinstaller</b>.</li>'+
    '<li>Ouvre le site dans <b>Chrome</b> et connecte-toi.</li>'+
    '<li>Menu ⋮ › <b>Installer l\'application</b> (ou « Ajouter à l\'écran d\'accueil »).</li></ol>'+
    '<div style="font-size:12px;font-weight:800;color:var(--txt);margin:10px 0 4px">iPhone (Safari)</div>'+
    '<ol class="ios-tuto"><li>Appui long sur l\'icône › <b>Supprimer l\'app</b>.</li>'+
    '<li>Ouvre le site dans <b>Safari</b> et connecte-toi.</li>'+
    '<li><b>Partager</b> › <b>Sur l\'écran d\'accueil</b> › <b>Ajouter</b>.</li>'+
    '<li>Rouvre l\'appli depuis la nouvelle icône et réactive les notifications dans Paramètres.</li></ol>'+
    '<div style="height:12px"></div>';
  var ok=document.createElement("button");
  ok.textContent="J'ai compris";
  ok.style.cssText="width:100%;padding:12px;border-radius:12px;font-size:14px;font-weight:700;border:none;color:#fff;cursor:pointer;background:var(--dkg)";
  function fin(){ modal.remove(); }
  ok.addEventListener("click",fin); modal.addEventListener("click",fin);
  box.appendChild(ok); modal.appendChild(box); document.body.appendChild(modal);
}

// Couleur du club : une feuille de style ajoutée après la principale. Elle remplace seulement la teinte de marque
// de l'appli, jamais ses neutres ni ses formes.
//   --dkg = couleur principale (boutons, sélection)   --ltg = accent
//   --hdrgrad = fond de l'en-tête
// Chaque entrée : [variables en clair, variables en mode sombre].
function clubThemeVars(c,c2){
  var cl=gmMix(c,0.42);
  // Couleur secondaire : elle sert d'accent et termine les dégradés.
  var a=c2||c, aD=c2?gmMix(c2,0.42):cl, deg=clubDegrade(c,c2);
  return {
    "moderne":[ "--dkg:"+c+";--ltg:"+a+";--hdrgrad:"+deg, "--dkg:"+c+";--ltg:"+aD+";--hdrgrad:"+deg ]
  };
}
// Couleur personnelle (1.81.0, demande d'Ahmed) : users/{uid}.maCouleur, choisie par chaque compte dans ses Paramètres.
// Elle remplace la couleur du club sur SON appli seulement (tous ses appareils) ; PDF, affiches et pages publiques
// gardent la couleur du club. Copie locale gm_ma_couleur_<uid> pour l'appliquer dès le démarrage.
var GM_MES_COULEURS=["#1d4ed8","#0891b2","#0d9488","#16a34a","#65a30d","#ca8a04","#ea580c","#dc2626","#db2777","#9333ea","#4f46e5","#334155"];
// Ordinateur et tablette ont leur propre couleur (gm_desk_couleur, gardée sur l'appareil) ; le téléphone garde users.maCouleur.
function gmSurGrandEcran(){ return !!(window.GM_DESK_MQ&&GM_DESK_MQ.matches); }
function gmMaCouleur(){
  var u=window.ASMB_USER; if(!u||!u.uid||document.documentElement.classList.contains("gm-public")) return null;
  var v=u.maCouleur;
  if(gmSurGrandEcran()){ v=null; try{ v=localStorage.getItem("gm_desk_couleur"); }catch(e){} }
  else if(v===undefined){ try{ v=localStorage.getItem("gm_ma_couleur_"+u.uid); }catch(e){} }
  return (typeof v==="string"&&/^#[0-9a-fA-F]{6}$/.test(v))?v.toLowerCase():null;
}
function gmMaCouleurChoisir(v){
  var u=window.ASMB_USER; if(!u||!u.uid) return;
  v=(typeof v==="string"&&/^#[0-9a-fA-F]{6}$/.test(v))?v.toLowerCase():null;
  if(gmSurGrandEcran()){
    try{ if(v) localStorage.setItem("gm_desk_couleur",v); else localStorage.removeItem("gm_desk_couleur"); }catch(e){}
    applyClubColor(); gmMaCouleurParams(); if(typeof gmDeskThemeApply==="function") gmDeskThemeApply(); return;
  }
  u.maCouleur=v;
  try{ if(v) localStorage.setItem("gm_ma_couleur_"+u.uid,v); else localStorage.removeItem("gm_ma_couleur_"+u.uid); }catch(e){}
  applyClubColor(); gmMaCouleurParams();
  if(!window.GM_DEMO&&window.fbUpdateDoc&&window.fbDb) window.fbUpdateDoc(window.fbDoc(window.fbDb,"users",u.uid),{maCouleur:v}).catch(function(){ showToast("Couleur gardée sur cet appareil (connexion ?)"); });
}
function gmMaCouleurParams(){
  var cs=document.querySelectorAll(".gm-couleur-param"), cur=gmMaCouleur();
  for(var i=0;i<cs.length;i++){
    var box=cs[i]; box.innerHTML="";
    var aide=box.previousElementSibling;
    if(aide&&aide.tagName!=="BUTTON") aide.textContent=gmSurGrandEcran()?"Pour vous seulement, sur cet appareil. Le téléphone a sa propre couleur.":"Pour vous seulement, sur votre téléphone. L'ordinateur a sa propre couleur.";
    var club=document.createElement("button"); club.type="button"; club.textContent="Couleurs du club";
    club.style.cssText="width:100%;padding:11px;border-radius:var(--rx);cursor:pointer;font-weight:800;font-size:13px;margin-bottom:10px;"+(!cur?"background:var(--dkg);color:#fff;border:2px solid var(--dkg)":"background:var(--card);color:var(--txt);border:2px solid var(--bdr)");
    club.onclick=function(){ gmMaCouleurChoisir(null); };
    box.appendChild(club);
    var g=document.createElement("div"); g.style.cssText="display:grid;grid-template-columns:repeat(6,1fr);gap:10px;justify-items:center";
    GM_MES_COULEURS.forEach(function(hx){
      var b=document.createElement("button"); b.type="button"; b.setAttribute("aria-label",hx); b.setAttribute("data-notr","");
      var on=cur===hx;
      b.style.cssText="width:38px;height:38px;border-radius:50%;cursor:pointer;background:"+hx+";border:3px solid "+(on?"var(--txt)":"transparent")+";box-shadow:0 0 0 1px var(--bdr)";
      if(on) b.innerHTML='<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l5 5 9-10"/></svg>';
      b.onclick=function(){ gmMaCouleurChoisir(hx); };
      g.appendChild(b);
    });
    box.appendChild(g);
  }
}
function applyClubColor(){
  try{
    var old=document.getElementById("club-colors");
    var hors=document.documentElement.classList.contains("gm-horsclub");
    var c=hors?null:clubCouleur(), perso=hors?null:gmMaCouleur(), c2p;
    if(perso){ c=gmCouleurClaire(perso)?CLUB_GRAPHITE:gmEncreLisible(perso); c2p=null; }
    document.documentElement.classList.toggle("gm-clubcolor",!!c);
    var fond=perso?(gmContrasteBlancHex(perso)<4.5?perso:null):(c && typeof clubFondClair==="function" ? clubFondClair() : null);
    document.documentElement.classList.toggle("gm-club-clair",!!fond);
    if(fond) document.documentElement.style.setProperty("--club-fond",fond); else document.documentElement.style.removeProperty("--club-fond");
    // Texte secondaire (sous-titres) sur le fond du club : le gris ardoise si il reste lisible (blanc, couleurs très claires), sinon l'encre foncée (vert, jaune, orange…).
    var sub2="#5b6578";
    if(fond && typeof gmLuminance==="function"){ var lf=gmLuminance(fond), ls=gmLuminance("#5b6578"); if((Math.max(lf,ls)+0.05)/(Math.min(lf,ls)+0.05)<4.5) sub2="#14141f"; }
    if(fond) document.documentElement.style.setProperty("--club-sub",sub2); else document.documentElement.style.removeProperty("--club-sub");
    // Version teintée pour les thèmes ordinateur sombres (même idée que le mode sombre des thèmes).
    if(c) document.documentElement.style.setProperty("--club-dk",gmMix(c,0.3)); else document.documentElement.style.removeProperty("--club-dk");
    if(!c){ if(old) old.remove(); if(typeof gm3Couleurs==="function") gm3Couleurs(); return; }
    var st=old||document.createElement("style");
    st.id="club-colors";
    var css="", tv=clubThemeVars(c,perso?c2p:((typeof clubCouleur2==="function")?clubCouleur2():null));
    Object.keys(tv).forEach(function(t){
      var sel='html:root';
      if(tv[t][0]) css+=sel+'{'+tv[t][0]+'}';
      if(tv[t][1]) css+=sel.replace('html','html[data-theme="dark"]')+'{'+tv[t][1]+'}';
    });
    st.textContent=css;
    if(!old) document.head.appendChild(st);
    if(typeof gm3Couleurs==="function") gm3Couleurs();
  }catch(e){}
}

function applyClubLabels(){
  var n=clubTitle();
  try{
    document.querySelectorAll(".js-club-name").forEach(function(el){ el.textContent=n; });
    applyClubLogo();
    if(typeof bandeauLimiteAccueil==="function") bandeauLimiteAccueil();
    if(typeof stack!=="undefined" && stack.length) updateHdr(stack[stack.length-1]);
    if(typeof gmDeskSync==="function") gmDeskSync();
  }catch(e){}
}

function updateHdr(id){
 var t=document.getElementById("htit"),s=document.getElementById("hsub");
 var club=clubTitle();
 var map={"analyse":["Analyse",""],"auth":["Connexion",""],"plateforme":["Plateforme","General Manager · Clubs"],"club-suspendu":["Accès suspendu",""],"role-select":["Bienvenue",""],"joueur":["Espace Joueur","Pointage du jour"],"team-picker":["Mes équipes","Sélection"],"parent-equipe":["Équipe",""],"parent-events":["Événements",""],"parent-stats":["Stats",""],"parent-params":["Paramètres","Mes préférences"],"coach-equipe":["Mon équipe",""],"parent-home":[club,clubSubtitle()],"benevole-home":[club,"Espace bénévole"],"matchday":["Jour de match",""],"annuaire":["Annuaire","Contacts du club"],"galerie":["Galerie","Photos du club"],"calendrier":["Calendrier","Semaine · Entraînements et matchs"],"classement":["Classement","Poule · Position du club"],portal:[club,clubSubtitle()],elite:["Pôle Formation","Planification"],u13home:["U13 Féminin","Saison "+getCurrentSeason()],cycle:curCy?[curCy.sh,curCy.p]:["Cycle",""],seance:curSea?["Séance "+curSea.num,curSea.t]:["Séance",""],"pole-elite":["Élite Academy","Sessions · Participants"],"pole-competition":["Compétition 5x5","Équipes · Matchs · Joueurs"],"pole-3x3":["3x3","Équipes · Tournois"],"pole-evenement":["Événements","Organisation · Tournois"],"pole-entrainement":["Entraînements","Séances · Présences"],"pole-basketpourtous":["Basket Pour Tous","Groupes · Séances"],"pole-basketsante":["Basket Santé","Groupes · Séances"],"parametres":["Paramètres","Configuration"],"admin-comm":["Communauté","Gestion des canaux"],"channel-detail":["Membres","Gestion des accès"],"communaute":["Communauté",club?(club+" · Messagerie"):"Messagerie"],"chat":[currentChannelData?currentChannelData.name:"Chat",currentChannelData?currentChannelData.desc:""],"admin-login":["Connexion","Espace Responsables"],admin:["Espace Admin",club?(club+" · Responsables"):"Responsables"],bureau:["Bureau",bureauProfilLabel((window.ASMB_USER||{}).titre)||"Membre du bureau"],licences:["Licences","Suivi des fiches"],"licence-detail":["Détail fiche","Licence du club"],inscriptions:["Inscriptions","Gestion des joueurs"],equipes:["Équipes","Composition et staff"],planning:["Planning","Salles · Créneaux · Matchs"],"live-eval":["Évaluation",""],"player-history":["Historique joueur",""],documents:["Documents","Fichiers et formulaires"],comptabilite:["Comptabilité","Recettes · Dépenses"],inventaire:["Inventaire","Buvette · Matériel"]};
 var v=map[id]||[club,""];t.textContent=v[0];s.textContent=v[1];
 // Sur ordinateur, le nom du club est déjà en tête du menu : la barre du haut ne le répète pas.
 if(t.parentNode) t.parentNode.classList.toggle("gm-htit-club",v[0]===club);
 // La Plateforme n'appartient à aucun club : le logo générique du header
 // (celui du club "maison" du super admin) n'a rien à y faire, sinon on
 // dirait que c'est le logo de la plateforme elle-même.
 var hlogoEl=document.getElementById("hlogo");
 if(hlogoEl) hlogoEl.style.display=(id==="plateforme")?"none":"";
}
function goBack(){
 if(stack[stack.length-1]==="chat"&&typeof chatRetourFil==="function"&&chatRetourFil()) return;
 stack.pop();var prev=stack[stack.length-1];
 if(prev==="cycle"){showScr("cycle");buildCycle(curCy);}
 else if(prev==="admin"){buildAdminHome();showScr("admin");}
 else if(prev==="analyse"){showScr("analyse");analyseDessiner();}
 else if(prev==="admin-comm"){buildAdminComm();showScr("admin-comm");}
 else if(prev==="parametres"){buildParametres();showScr("parametres");}
 else if(prev&&prev.startsWith("pole-")){showScr(prev);}
 else if(prev==="communaute"){buildCommunaute();showScr("communaute");if(chatUnsubscribe){chatUnsubscribe();chatUnsubscribe=null;}if(typingUnsubscribe){typingUnsubscribe();typingUnsubscribe=null;}}
 else showScr(prev);
}
function navTo(id){
 // L'Espace Admin n'est ouvert qu'au dirigeant (coach/bureau passent par navToCoach, avec leurs cases).
 if(id==="admin"&&localStorage.getItem("asmb_profile")!=="dirigeant") return;
 stack=["portal"]; window.__gmEliteRetour=false;
 if(id==="admin"){stack.push("admin");buildAdminHome();showScr("admin");}
 else if(id==="inscription"){stack.push("inscription");showScr("inscription");buildInscriptionPublic();}
 else if(id==="communaute"){stack.push("communaute");showScr("communaute");buildCommunaute();}
 else{stack.push(id);showScr(id);}
}

// ═══ BUILD ═══════════════════════════════════════════════════════
function cycleNum(cy){return cy.id>=100?(cy.id%10):cy.id;}

// Icônes en trait (pôles et rubriques admin) : teinte douce, trait 1,8, marine éclairci pour rester lisible.
// Les pôles créés par le club gardent leur emoji. Ballon (3x3) plein adouci.
var POLE_ICONES={formation:"book",elite:"star",competition:"trophy","3x3":"ball",entrainement:"chrono",evenement:"flag",basketpourtous:"mains",basketsante:"heart"};
var ADMIN_ICONES={invitations:"key",parametres:"gear",communaute:"chat",licences:"card",inscriptions:"file",equipes:"users",planning:"cal",documents:"dossier",acces:"key",avis:"ampoule",fiches:"boite",comptabilite:"piece",sponsors:"star",notesfrais:"receipt",inventaire:"colis",bureau:"dossier"};
var GM_ICONES_EXTRA={
  // « heart-handshake » des icônes Tabler (licence MIT, Paweł Kuna).
  mains:'<path d="M19.5 12.572l-7.5 7.428l-7.5 -7.428a5 5 0 1 1 7.5 -6.566a5 5 0 1 1 7.5 6.572"/><path d="M12 6l-3.293 3.293a1 1 0 0 0 0 1.414l.543 .543c.69 .69 1.81 .69 2.5 0l1 -1a3.182 3.182 0 0 1 4.5 0l2.25 2.25M12.5 15.5l2 2M15 13l2 2" style="fill:none"/>',
  dossier:'<path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>',
  ampoule:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>',
  boite:'<path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-6z"/><path d="M3 13h5l1 2h6l1-2h5" style="fill:none"/>',
  piece:'<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5A4.5 4.5 0 1 0 15.5 15.5M7.5 11h6M7.5 13.5h6" style="fill:none"/>',
  colis:'<path d="M3 7.5 12 3l9 4.5v9L12 21l-9-4.5v-9z"/><path d="M3 7.5 12 12l9-4.5M12 12v9" style="fill:none"/>'
};
var GM_ICONES_SANS_FOND={key:'<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3M14 9l2 2" style="fill:none"/>',
  gear:'<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" style="fill:none"/>',
  card:'<rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="9" cy="11" r="2"/><path d="M6 16c.6-1.5 1.7-2 3-2s2.4.5 3 2M15 10h3M15 13h3" style="fill:none"/>',
  file:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6z"/><path d="M14 3v6h6M8 13h8M8 17h5" style="fill:none"/>',
  cal:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18" style="fill:none"/>',
  receipt:'<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z"/><path d="M9 8h6M9 12h6" style="fill:none"/>',
  users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.3 3.3-5 6.5-5s5.8 1.7 6.5 5z"/><path d="M16 4.5a3.5 3.5 0 0 1 0 7M18 15c2 .6 3.2 2.3 3.5 5" style="fill:none"/>'};
var GM_ICONE_TEINTES={"#1a2e5a":["#3B5FA8","#3B5FA8"],"#5a76aa":["#4a68a0","#5a76aa"]};
// Renvoie {svg, fond} pour la clé d'icône et la couleur (hex #rrggbb ou var(--ltg)), ou null.
function gmIconeTrait(k,couleur){
  var c=String(couleur||"").trim(); if(c==="var(--ltg)") c="#2E7D32";
  if(!k||!/^#[0-9a-fA-F]{6}$/.test(c)) return null;
  var corps=GM_ICONES_SANS_FOND[k]||GM_ICONES_EXTRA[k]||(typeof GM_DESK_SVG!=="undefined"?GM_DESK_SVG[k]:"");
  if(!corps) return null;
  var t=GM_ICONE_TEINTES[c.toLowerCase()]||[c,c], trait=t[0], base=t[1];
  if(k==="ball") corps='<circle cx="12" cy="12" r="9" style="fill:'+trait+'59"/><path d="M3 12h18M12 3v18M5.6 5.6c3 3 3 9.8 0 12.8M18.4 5.6c-3 3-3 9.8 0 12.8" style="fill:none"/>';
  return {fond:base+"26",svg:'<svg viewBox="0 0 24 24" width="26" height="26" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="stroke:'+trait+';fill:'+base+'33">'+corps+'</svg>'};
}

// ═══ Icônes des canaux (Communauté) : trait, choisies par le dirigeant ═════════════
// Dessins : icônes Tabler (licence MIT, Paweł Kuna) ; joueurs qui dribblent : dessin maison.
// Un canal stocke « ti:<clé> » ; un ancien emoji est converti à l'affichage (rien n'est modifié dans la base).
var CANAL_ICONES={
  'ball-basketball':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M5.65 5.65l12.7 12.7"/><path d="M5.65 18.35l12.7 -12.7"/><path d="M12 3a9 9 0 0 0 9 9"/><path d="M3 12a9 9 0 0 1 9 9"/>',
  'trophy':'<path d="M8 21l8 0"/><path d="M12 17l0 4"/><path d="M7 4l10 0"/><path d="M17 4v8a5 5 0 0 1 -10 0v-8"/><path d="M3 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M17 9a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/>',
  'medal':'<path d="M12 4v3m-4 -3v6m8 -6v6"/><path d="M12 18.5l-3 1.5l.5 -3.5l-2 -2l3 -.5l1.5 -3l1.5 3l3 .5l-2 2l.5 3.5l-3 -1.5"/>',
  'flag':'<path d="M5 5a5 5 0 0 1 7 0a5 5 0 0 0 7 0v9a5 5 0 0 1 -7 0a5 5 0 0 0 -7 0v-9"/><path d="M5 21v-7"/>',
  'stopwatch':'<path d="M5 13a7 7 0 1 0 14 0a7 7 0 0 0 -14 0"/><path d="M14.5 10.5l-2.5 2.5"/><path d="M17 8l1 -1"/><path d="M14 3h-4"/>',
  'run':'<path d="M11.007 5a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M4 17l5 1l.75 -1.5"/><path d="M15 21v-4l-4 -3l1 -6"/><path d="M7 12v-3l5 -1l3 3l3 1"/>',
  'users':'<path d="M5 7a4 4 0 1 0 8 0a4 4 0 1 0 -8 0"/><path d="M3 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/><path d="M21 21v-2a4 4 0 0 0 -3 -3.85"/>',
  'users-group':'<path d="M10 13a2 2 0 1 0 4 0a2 2 0 0 0 -4 0"/><path d="M8 21v-1a2 2 0 0 1 2 -2h4a2 2 0 0 1 2 2v1"/><path d="M15 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0"/><path d="M17 10h2a2 2 0 0 1 2 2v1"/><path d="M5 5a2 2 0 1 0 4 0a2 2 0 0 0 -4 0"/><path d="M3 13v-1a2 2 0 0 1 2 -2h2"/>',
  'shield':'<path d="M12 3a12 12 0 0 0 8.5 3a12 12 0 0 1 -8.5 15a12 12 0 0 1 -8.5 -15a12 12 0 0 0 8.5 -3"/>',
  'star':'<path d="M12 17.75l-6.172 3.245l1.179 -6.873l-5 -4.867l6.9 -1l3.086 -6.253l3.086 6.253l6.9 1l-5 4.867l1.179 6.873l-6.158 -3.245"/>',
  'speakerphone':'<path d="M18 8a3 3 0 0 1 0 6"/><path d="M10 8v11a1 1 0 0 1 -1 1h-1a1 1 0 0 1 -1 -1v-5"/><path d="M12 8l4.524 -3.77a.9 .9 0 0 1 1.476 .692v12.156a.9 .9 0 0 1 -1.476 .692l-4.524 -3.77h-8a1 1 0 0 1 -1 -1v-4a1 1 0 0 1 1 -1h8"/>',
  'message-circle':'<path d="M3 20l1.3 -3.9c-2.324 -3.437 -1.426 -7.872 2.1 -10.374c3.526 -2.501 8.59 -2.296 11.845 .48c3.255 2.777 3.695 7.266 1.029 10.501c-2.666 3.235 -7.615 4.215 -11.574 2.293l-4.7 1"/>',
  'calendar-event':'<path d="M4 7a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v12a2 2 0 0 1 -2 2h-12a2 2 0 0 1 -2 -2l0 -12"/><path d="M16 3l0 4"/><path d="M8 3l0 4"/><path d="M4 11l16 0"/><path d="M8 15h2v2h-2l0 -2"/>',
  'bell':'<path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3h-16a4 4 0 0 0 2 -3v-3a7 7 0 0 1 4 -6"/><path d="M9 17v1a3 3 0 0 0 6 0v-1"/>',
  'clipboard-list':'<path d="M9 5h-2a2 2 0 0 0 -2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2 -2v-12a2 2 0 0 0 -2 -2h-2"/><path d="M9 5a2 2 0 0 1 2 -2h2a2 2 0 0 1 2 2a2 2 0 0 1 -2 2h-2a2 2 0 0 1 -2 -2"/><path d="M9 12l.01 0"/><path d="M13 12l2 0"/><path d="M9 16l.01 0"/><path d="M13 16l2 0"/>',
  'shirt':'<path d="M15 4l6 2v5h-3v8a1 1 0 0 1 -1 1h-10a1 1 0 0 1 -1 -1v-8h-3v-5l6 -2a3 3 0 0 0 6 0"/>',
  'bus':'<path d="M4 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M16 17a2 2 0 1 0 4 0a2 2 0 1 0 -4 0"/><path d="M4 17h-2v-11a1 1 0 0 1 1 -1h14a5 7 0 0 1 5 7v5h-2m-4 0h-8"/><path d="M16 5l1.5 7l4.5 0"/><path d="M2 10l15 0"/><path d="M7 5l0 5"/><path d="M12 5l0 5"/>',
  'map-pin':'<path d="M9 11a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/><path d="M17.657 16.657l-4.243 4.243a2 2 0 0 1 -2.827 0l-4.244 -4.243a8 8 0 1 1 11.314 0"/>',
  'camera':'<path d="M5 7h1a2 2 0 0 0 2 -2a1 1 0 0 1 1 -1h6a1 1 0 0 1 1 1a2 2 0 0 0 2 2h1a2 2 0 0 1 2 2v9a2 2 0 0 1 -2 2h-14a2 2 0 0 1 -2 -2v-9a2 2 0 0 1 2 -2"/><path d="M9 13a3 3 0 1 0 6 0a3 3 0 0 0 -6 0"/>',
  'gift':'<path d="M3 9a1 1 0 0 1 1 -1h16a1 1 0 0 1 1 1v2a1 1 0 0 1 -1 1h-16a1 1 0 0 1 -1 -1l0 -2"/><path d="M12 8l0 13"/><path d="M19 12v7a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-7"/><path d="M7.5 8a2.5 2.5 0 0 1 0 -5a4.8 8 0 0 1 4.5 5a4.8 8 0 0 1 4.5 -5a2.5 2.5 0 0 1 0 5"/>',
  'mood-kid':'<path d="M3 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0"/><path d="M9 10l.01 0"/><path d="M15 10l.01 0"/><path d="M9.5 15a3.5 3.5 0 0 0 5 0"/><path d="M12 3a2 2 0 0 0 0 4"/>',
  'heart-handshake':'<path d="M19.5 12.572l-7.5 7.428l-7.5 -7.428a5 5 0 1 1 7.5 -6.566a5 5 0 1 1 7.5 6.572"/><path d="M12 6l-3.293 3.293a1 1 0 0 0 0 1.414l.543 .543c.69 .69 1.81 .69 2.5 0l1 -1a3.182 3.182 0 0 1 4.5 0l2.25 2.25"/><path d="M12.5 15.5l2 2"/><path d="M15 13l2 2"/>',
  'currency-euro':'<path d="M17.2 7a6 7 0 1 0 0 10"/><path d="M13 10h-8m0 4h8"/>',
  'tools-kitchen-2':'<path d="M19 3v12h-5c-.023 -3.681 .184 -7.406 5 -12m0 12v6h-1v-3m-10 -14v17m-3 -17v3a3 3 0 1 0 6 0v-3"/>',
  'lock':'<path d="M5 13a2 2 0 0 1 2 -2h10a2 2 0 0 1 2 2v6a2 2 0 0 1 -2 2h-10a2 2 0 0 1 -2 -2v-6"/><path d="M11 16a1 1 0 1 0 2 0a1 1 0 0 0 -2 0"/><path d="M8 11v-4a4 4 0 1 1 8 0v4"/>',
  'joueur-vert':'<circle cx="10" cy="5" r="2"/><path d="M10 7.5 11 13"/><path d="M10.4 9 14 11.5l2.5 3M10.4 9 7 11"/><path d="M11 13l-2.5 4.5L6 20.5M11 13l2 4-1.5 4"/><circle cx="17.5" cy="18" r="2.5"/><path d="M15 18h5M17.5 15.5v5"/>',
  'joueur-violet':'<circle cx="10" cy="5" r="2"/><path d="M10 7.5 11 13"/><path d="M10.4 9 14 11.5l2.5 3M10.4 9 7 11"/><path d="M11 13l-2.5 4.5L6 20.5M11 13l2 4-1.5 4"/><circle cx="17.5" cy="18" r="2.5"/><path d="M15 18h5M17.5 15.5v5"/>'
};
var CANAL_ICONES_ORDRE=["ball-basketball", "trophy", "medal", "flag", "stopwatch", "run", "users", "users-group", "shield", "star", "speakerphone", "message-circle", "calendar-event", "bell", "clipboard-list", "shirt", "bus", "map-pin", "camera", "gift", "mood-kid", "heart-handshake", "currency-euro", "tools-kitchen-2", "joueur-vert", "joueur-violet"];
var CANAL_JOUEURS={"joueur-vert":"#1D9E75","joueur-violet":"#7F77DD"};
var CANAL_EMOJI={"🏀": "ball-basketball", "📅": "calendar-event", "🗓": "calendar-event", "🔒": "lock", "📣": "speakerphone", "📢": "speakerphone", "💬": "message-circle", "🏆": "trophy", "🥇": "medal", "🏅": "medal", "🚩": "flag", "🏁": "flag", "⭐": "star", "🌟": "star", "🛡": "shield", "👥": "users", "👨‍👩‍👧": "users-group", "👨‍👩‍👧‍👦": "users-group", "🎉": "gift", "🎁": "gift", "🚌": "bus", "🚐": "bus", "🚗": "bus", "📍": "map-pin", "📷": "camera", "📸": "camera", "👕": "shirt", "🎽": "shirt", "📋": "clipboard-list", "📝": "clipboard-list", "🔔": "bell", "💶": "currency-euro", "💰": "currency-euro", "🍔": "tools-kitchen-2", "🍕": "tools-kitchen-2", "🍽": "tools-kitchen-2", "🏃": "run", "⏱": "stopwatch", "🤝": "heart-handshake", "👶": "mood-kid", "🧒": "mood-kid"};
function canalIconeCle(icon){
  icon=String(icon||"").trim();
  if(icon.indexOf("ti:")===0){ var k=icon.slice(3); if(CANAL_ICONES[k]) return k; }
  return CANAL_EMOJI[icon.replace(/\uFE0F/g,"")]||"message-circle";
}
function canalIconeCouleur(k){ return CANAL_JOUEURS[k]||"var(--dkg)"; }
function canalIconeFond(k){ return "color-mix(in srgb, "+canalIconeCouleur(k)+" 15%, transparent)"; }
// Dessin SVG de l'icône d'un canal (jamais de texte saisi : clés et chemins fixes).
function canalIconeHtml(icon,px){
  var k=canalIconeCle(icon), c=canalIconeCouleur(k), n=px||26;
  return '<svg viewBox="0 0 24 24" width="'+n+'" height="'+n+'" fill="none" stroke="'+c+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+CANAL_ICONES[k]+'</svg>';
}

// Ouvre WhatsApp avec un texte (et un numéro facultatif). Sur iPhone, un lien https://wa.me ouvert
// en « nouvel onglet » laisse un navigateur intégré à l'écran blanc : on passe par le schéma whatsapp://
// (ouvre l'appli directement), avec wa.me en secours si l'appli ne s'ouvre pas.
function gmWhatsApp(txt,tel){
  var num=tel?String(tel).replace(/[^\d+]/g,"").replace(/^0/,"33").replace(/^\+/,""):"";
  var q="text="+encodeURIComponent(txt||"");
  var web="https://wa.me/"+num+"?"+q;
  var ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  if(!ios){ window.open(web,"_blank","noopener"); return; }
  var t0=Date.now();
  window.location.href="whatsapp://send?"+(num?"phone="+num+"&":"")+q;
  setTimeout(function(){ if(!document.hidden&&Date.now()-t0<2500) window.location.href=web; },1200);
}
function makeCard(p,onclick){
 var d=document.createElement("div");
 if(p.ready&&p.id!=null) d.setAttribute("data-ordre",String(p.id));
 d.className="card"+(p.ready?"":" locked");
 d.style.borderLeftColor=p.color||"var(--dkg)";
 if(p.ready&&onclick)d.onclick=onclick;
 var ic=(p.icon&&p.icon.trim())?p.icon:((p.name||p.title||"?").trim().charAt(0).toUpperCase());
 var it=(!p.custom&&typeof p.id==="string")?gmIconeTrait(POLE_ICONES[p.id],p.color):null;
 d.innerHTML='<div class="ci"><div class="cicon" style="background:'+(it?it.fond:authEsc(p.color||"var(--dkg)"))+'">'+(it?it.svg:authEsc(ic))+'</div><div class="cinfo"><div class="ctit">'+(authEsc(p.name||p.title))+'</div><div class="csub">'+(authEsc(p.sub||""))+'</div><div class="cdsc">'+(authEsc(p.desc||""))+'</div></div><div class="carr">'+(p.ready?"›":"")+'</div></div>';
  return d;
}

function bandeauLimiteAccueil(){
  var scr=document.getElementById("scr-portal"); if(!scr) return;
  var b=document.getElementById("portal-limite"); if(b) b.remove();
  if(typeof isLimite!=="function" || !isLimite() || isSuperAdmin() ) return;
  b=document.createElement("div"); b.id="portal-limite";
  b.style.cssText="margin:10px 12px;background:#8a4500;color:#fff;border-radius:var(--rs);padding:12px 14px";
  var gel=(typeof aboGelActif==="function")&&aboGelActif();
  var motif=(window.CURRENT_CLUB&&window.CURRENT_CLUB.suspendMotif)||"";
  b.innerHTML=gel
    ?'<div style="font-size:13px;font-weight:800">⏸ Abonnement gelé jusqu\'au '+aboDateTxt(gel.fin)+'</div><div style="font-size:11px;line-height:1.4;margin-top:2px">Accès limité : consultation seule. Vos données sont conservées.</div>'
    :'<div style="font-size:13px;font-weight:800">🔒 Accès limité</div><div style="font-size:11px;line-height:1.4;margin-top:2px">Consultation seule. Vos données sont conservées. Contactez-nous pour réactiver le club.'+(motif?'<br><i>Motif : '+authEsc(motif)+'</i>':'')+'</div>';
  scr.insertBefore(b,scr.firstChild); // tout en haut, téléphone et ordinateur (exclu du masquage de .gm-desk, css/style.css)
}
// Boutons Annuaire / Galerie / Calendrier de l'accueil : remis dans l'ordre gardé.
function gmOrdreLiens(){
  var c=document.getElementById("portalLiens"); if(!c) return;
  var o=(typeof gmOrdreLire==="function"?gmOrdreLire():{}).liens;
  if(o&&o.length){ o.slice().reverse().forEach(function(k){ var b=c.querySelector('[data-ordre="'+k+'"]'); if(b) c.insertBefore(b,c.firstChild); }); }
  if(typeof gmOrdreActiver==="function") gmOrdreActiver(c,"liens");
}
// Ce qui concerne la personne aujourd'hui (responsable, bénévole, présence au stage) : tout en haut de l'accueil du dirigeant, sous la date.
// Avant, ces bandeaux tombaient sous « Gérer le club », hors de vue.
function portalUrgent(refId,box){
  var z=refId==="dashboard-dirigeant"?document.getElementById("portal-urgent"):null; if(!z) return false;
  z.appendChild(box); return true;
}
function buildPortal(){
  try{ bandeauLimiteAccueil(); }catch(e){}
  if(typeof benBandeau==="function") benBandeau("dashboard-dirigeant","0 12px 14px");
  if(typeof actBandeau==="function") actBandeau("dashboard-dirigeant");
  if(typeof respBandeaux==="function") respBandeaux();
  if(typeof coachBandeaux==="function") coachBandeaux();
  var el=document.getElementById("poleCards");if(!el)return;el.innerHTML="";
  (typeof gmOrdreTrier==="function"?gmOrdreTrier("poles",activePoles(),function(p){ return String(p.id); }):activePoles()).forEach(function(p){el.appendChild(makeCard(p,function(){openPole(p.id);}));});
  if(typeof gmOrdreActiver==="function") gmOrdreActiver(el,"poles");
  gmOrdreLiens();
  // Pôles Premium : visibles mais verrouillés, tout en bas (donner envie de passer Premium)
  if(typeof polesVerrouilles==="function" && ((window.ASMB_USER&&window.ASMB_USER.roles)||[]).indexOf("dirigeant")>=0){
    polesVerrouilles().forEach(function(p){
      var c=makeCard(Object.assign({},p,{sub:"🔒 Premium · "+(p.sub||"")}),null);
      c.classList.add("locked"); c.style.cursor="pointer"; c.removeAttribute("data-ordre");
      c.onclick=function(){ askAlert(p.name+" fait partie de la formule Premium.\n\nElle est ouverte pendant l'essai de 30 jours. Contactez-nous pour passer en Premium : vos données restent conservées."); };
      el.appendChild(c);
    });
  }
  if(typeof polesClubBouton==="function") polesClubBouton(el);
  buildDashboard();
  if(typeof renderDeskHome==="function") renderDeskHome();
  if(typeof gm3Remplir==="function") gm3Remplir();
  if(typeof ppAfficher==="function") ppAfficher();
  if(typeof helloassoRappel==="function") setTimeout(helloassoRappel,1500);
}

// Un événement qui dure (date → dateFin) reste « à venir » jusqu'à son dernier jour.
function evtEncoreActif(e,todayStr){ return ((e.dateFin&&e.dateFin>e.date?e.dateFin:e.date)||"")>=todayStr; }
// L'événement a lieu ce jour-là (un jour précis, ou n'importe quel jour de date → dateFin).
function evtSurJour(e,jour){ return !!e&&e.date<=jour&&((e.dateFin&&e.dateFin>e.date)?e.dateFin:e.date)>=jour; }
function evtEnCours(e,todayStr){ return !!(e.dateFin&&e.dateFin>e.date&&e.date<=todayStr&&e.dateFin>=todayStr); }
function evtDateFr(d){ var p=(d||"").split("-"); return p.length===3?(p[2]+"/"+p[1]+"/"+p[0]):(d||""); }
function evtPlageFr(e){ return (e.dateFin&&e.dateFin>e.date)?("du "+evtDateFr(e.date)+" au "+evtDateFr(e.dateFin)):evtDateFr(e.date); }
function updateCountdownBanner(bannerId){
  var el=document.getElementById(bannerId);if(!el)return;
  var events=getEvents();
  var todayStr=gmAuj();
  var in14=gmAuj(14);
  var big=events.filter(function(e){return e.type==="tournoi"&&evtEncoreActif(e,todayStr)&&e.date<=in14;}).sort(function(a,b){return a.date>b.date?1:-1;})[0];
  if(!big){el.style.display="none";return;}
  var diffDays=Math.max(0,Math.ceil((new Date(big.date)-new Date(todayStr))/86400000));
  var txt=evtEnCours(big,todayStr)?"En cours jusqu'au "+evtDateFr(big.dateFin)+" : "+big.titre:diffDays===0?"Aujourd'hui : "+big.titre:(diffDays===1?"Demain : "+big.titre:"J-"+diffDays+" avant "+big.titre);
 el.textContent=txt;
 el.style.display="block";
}

function buildCoachDashboard(el){
  el=el||document.getElementById("coach-presence-summary")||document.getElementById("dashboard-dirigeant");
  if(!el)return;
  var teamId=getCoachTeam();
  var team=getTeams().find(function(t){return t.id===teamId;});
  if(!team){el.innerHTML='<div class="empty-state" style="padding:20px"><div style="font-size:13px;font-weight:600">Aucune équipe assignée</div></div>';return;}
  if(typeof convocCarteCoachAfficher==="function") convocCarteCoachAfficher(el,team);   // match de la semaine (js/14t)

  var players=(team.members&&team.members.length)?getPlayers().filter(function(p){return team.members.indexOf(p.id)>=0;}):getPlayers().filter(function(p){return p.cat===team.cat;});

  var todayStr=gmAuj();
  var upcoming=getEvents().filter(function(e){
    if(e.cancelled||!evtEncoreActif(e,todayStr))return false;
    var eq=(e.equipe||"").toUpperCase();
    return eq.indexOf(team.name.toUpperCase())>=0;
  }).sort(function(a,b){return a.date>b.date?1:-1;})[0];

  if(!upcoming){
    el.innerHTML='<div class="empty-state" style="padding:20px"><div style="font-size:13px;font-weight:600">Aucun événement à venir pour '+authEsc(team.name)+'</div></div>';
    return;
  }

  var typeLabels={match:"Prochain match",entrainement:"Prochain entraînement",tournoi:"Prochain tournoi"};
  var upLabel=evtEnCours(upcoming,todayStr)?"En cours":(typeLabels[upcoming.type]||"Prochain événement");
  var dateFr=evtPlageFr(upcoming);

  el.innerHTML=loadingHtml("Chargement des présences…");

  if(!window.fbReady){window.addEventListener("fb-ready",function(){buildCoachDashboard(el);},{once:true});return;}
  // Pas encore de club actif (connexion en cours) : on ne lit rien, l'écran se refait au rafraîchissement.
  if(!window.CURRENT_CLUB_ID) return;

  Promise.resolve().then(function(){ return window.fbGetDocs(window.fbCollection(window.fbDb,"checkins")); }).then(function(snap){
    var statusByPlayer={};
    snap.forEach(function(d){
      var data=d.data();
      if(data.eventId===upcoming.id)statusByPlayer[data.playerId]=data.status;
    });
    var present=[],absent=[],noResponse=[];
    players.forEach(function(p){
      var st=statusByPlayer[p.id];
      if(st==="present")present.push(p);
      else if(st==="absent"||st==="retard")absent.push(p);
      else noResponse.push(p);
    });

    var rows=players.map(function(p){
      var st=statusByPlayer[p.id];
      var lbl=st==="present"?"Présent(e)":(st==="absent"?"Absent(e)":(st==="retard"?"En retard":"Sans réponse"));
      var cls=st==="present"?"st-ok":(st==="absent"||st==="retard"?"st-no":"st-wait");
      var colBg=st==="present"?"color-mix(in srgb, var(--ltg) 12%, transparent)":(st==="absent"||st==="retard"?"rgba(192,57,43,.12)":"rgba(232,103,10,.12)");
      var colTxt=st==="present"?"var(--ltg)":(st==="absent"||st==="retard"?"#C0392B":"#E8670A");
      var initials=(p.prenom||"?").charAt(0).toUpperCase()+(p.nom||"?").charAt(0).toUpperCase();
      return '<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border-radius:var(--rx);background:var(--bg)">'+
        '<div style="width:32px;height:32px;border-radius:50%;background:var(--dkg);color:#fff;font-size:12px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0">'+authEsc(initials)+'</div>'+
        '<div style="flex:1;font-size:12.5px;font-weight:700;color:var(--txt)">'+authEsc(p.prenom)+' '+authEsc(p.nom)+'</div>'+
        '<div style="font-size:10.5px;font-weight:700;padding:4px 9px;border-radius:20px;background:'+colBg+';color:'+colTxt+'">'+lbl+'</div></div>';
    }).join("");

    var relanceBtn=noResponse.length?('<button onclick="relancerSansReponse(\''+gmJs(upcoming.id)+'\')" style="width:100%;padding:11px;border-radius:var(--rx);background:rgba(232,103,10,.1);color:#E8670A;font-size:12px;font-weight:700;border:none;cursor:pointer;margin-top:12px">🔔 Relancer les sans réponse ('+noResponse.length+')</button>'):"";

    el.innerHTML='<div style="margin:0 0 10px;background:var(--card);border:1px solid var(--bdr);border-left:4px solid var(--dkg);border-radius:var(--r);padding:14px;box-shadow:0 2px 12px var(--shadow)">'+
      '<div style="font-size:10px;font-weight:700;color:var(--mut);text-transform:uppercase;letter-spacing:1px;margin-bottom:4px">'+upLabel+'</div>'+
      '<div style="font-size:14px;font-weight:800;color:var(--txt)"><span data-noic>'+authEsc(upcoming.titre)+'</span></div>'+
      '<div style="font-size:11px;color:var(--mut);margin-top:2px">'+authEsc(dateFr)+(authEsc(upcoming.heure?" · "+upcoming.heure:""))+'</div>'+
      '<div style="display:flex;gap:8px;margin-top:12px">'+
        '<div style="flex:1;text-align:center;border-radius:var(--rs);padding:8px 4px;font-weight:800;background:color-mix(in srgb, var(--ltg) 12%, transparent);color:var(--ltg)"><b style="display:block;font-size:18px">'+present.length+'</b><span style="font-size:9.5px;font-weight:600;text-transform:uppercase;letter-spacing:.5px">Présents</span></div>'+
        '<div style="flex:1;text-align:center;border-radius:var(--rs);padding:8px 4px;font-weight:800;background:rgba(192,57,43,.12);color:#C0392B"><b style="display:block;font-size:18px">'+absent.length+'</b><span style="font-size:9.5px;font-weight:600;text-transform:uppercase;letter-spacing:.5px">Absents</span></div>'+
        '<div style="flex:1;text-align:center;border-radius:var(--rs);padding:8px 4px;font-weight:800;background:rgba(232,103,10,.12);color:#E8670A"><b style="display:block;font-size:18px">'+noResponse.length+'</b><span style="font-size:9.5px;font-weight:600;text-transform:uppercase;letter-spacing:.5px">Sans réponse</span></div>'+
      '</div>'+
      '<div style="margin-top:12px;display:flex;flex-direction:column;gap:8px">'+rows+'</div>'+
      relanceBtn+
    '</div>';
  }).catch(function(e){
    el.innerHTML='<div class="empty-state" style="padding:20px"><div style="font-size:13px;font-weight:600;color:#C0392B">Erreur de chargement des présences</div></div>';
    console.log("buildCoachDashboard:",e);
  });
}

function relancerSansReponse(eventId){
  if(!window.fbReady){askAlert("Connexion en cours, patientez et réessayez");return;}
  var ev=getEvents().find(function(e){return e.id===eventId;});
  if(!ev)return;
  var teamId=getCoachTeam();
  var team=getTeams().find(function(t){return t.id===teamId;});
  if(!team)return;
  var players=(team.members&&team.members.length)?getPlayers().filter(function(p){return team.members.indexOf(p.id)>=0;}):getPlayers().filter(function(p){return p.cat===team.cat;});

  if(!window.CURRENT_CLUB_ID) return;
  Promise.resolve().then(function(){ return window.fbGetDocs(window.fbCollection(window.fbDb,"checkins")); }).then(function(snap){
    var responded={};
    snap.forEach(function(d){var data=d.data();if(data.eventId===eventId)responded[data.playerId]=true;});
    var noResponse=players.filter(function(p){return !responded[p.id];});
    if(!noResponse.length){showToast("Tout le monde a répondu !");buildCoachDashboard();return;}
    var noms=noResponse.map(function(p){return p.prenom+" "+p.nom;}).join(", ");
    var channelId=findChannelForTeamText(ev.equipe);
    if(!channelId){askAlert("Aucun canal trouvé pour cette équipe");return;}
    // Texte brut + \n : le chat échappe le HTML (authEsc) et affiche les retours à la ligne.
    var msg="🔔 Rappel de présence\nMerci de confirmer votre présence à \""+ev.titre+"\" ("+ev.date+(ev.heure?" · "+ev.heure:"")+").\nEn attente de réponse : "+noms;
    window.fbAddDoc(window.fbCollection(window.fbDb,"channels",channelId,"messages"),{
      text:msg,pseudo:clubPseudo("Coach"),ts:window.fbServerTimestamp(),likeUsers:[],heartUsers:[]
    }).then(function(){
      showToast("Relance envoyée dans le canal !");
    }).catch(function(e){
      askAlert("La relance n'a pas pu être envoyée : "+((e&&e.code)||e));
    });
  }).catch(function(e){
    askAlert("Impossible de vérifier les réponses : "+((e&&e.code)||e));
  });
}

// Morceaux partagés par l'accueil du dirigeant et celui de la secrétaire (js/11d).
function dashAssiduite(events,todayStr){
 var d30str=gmAuj(-30), ok=0, tot=0;
 events.filter(function(e){return e.presences&&e.date>=d30str&&e.date<=todayStr;})
  .forEach(function(e){Object.keys(e.presences).forEach(function(k){var v=assidValeur(e,k);if(v===null)return;tot++;ok+=v;});});
 return tot?Math.round(ok/tot*100):null;
}
function dashEnCours(events,todayStr){
  var html="";
  var enCoursL=events.filter(function(e){return !e.cancelled&&evtEnCours(e,todayStr);}).sort(function(a,b){return a.dateFin>b.dateFin?1:-1;});
  enCoursL.forEach(function(ev){
    var cl=(typeof evtMenuOuvrir==="function"&&evtMenuPossible(ev));
    html+='<div'+(cl?' role="button" onclick="evtMenuOuvrir(\''+authEsc(ev.id)+'\')"':'')+' style="margin-top:10px;background:var(--card);border:1px solid var(--bdr);border-radius:18px;padding:14px;box-shadow:0 2px 8px var(--shadow);display:flex;align-items:center;gap:12px'+(cl?';cursor:pointer':'')+'">'+
      '<div style="width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg,#E8670A,#c2410c);display:flex;align-items:center;justify-content:center;flex-shrink:0"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/></svg></div>'+
      '<div style="flex:1;min-width:0"><div style="font-size:10px;font-weight:700;color:#E8670A;text-transform:uppercase;letter-spacing:1px;margin-bottom:3px">En cours</div>'+
      '<div style="font-size:13px;font-weight:700;color:var(--txt)"><span data-noic>'+authEsc(ev.titre)+'</span></div>'+
      '<div style="font-size:11px;color:var(--mut);margin-top:2px">'+authEsc(evtPlageFr(ev))+'</div></div>'+(cl?'<div style="font-size:18px;color:var(--mut)">›</div>':'')+'</div>';
  });
  return html;
}

function buildDashboard(){
 var el=document.getElementById("dashboard-dirigeant");if(!el)return;
 updateCountdownBanner("portal-countdown");
 if(localStorage.getItem("asmb_profile")==="coach"){buildCoachDashboard(el);return;}

 var players=getPlayers();
 var CATS_ALL=["Micro","Baby basket","U7","U9","U11","U13","U15","U17","U18","U21","Senior","Loisir","3x3"];
 var byCat={};
 CATS_ALL.forEach(function(c){byCat[c]=0;});
 players.forEach(function(p){if(byCat.hasOwnProperty(p.cat))byCat[p.cat]++;});
 var topCat=CATS_ALL.reduce(function(a,b){return byCat[a]>byCat[b]?a:b;},CATS_ALL[0]);

 var licences=getLicences();
 var licencesEnAttente=licences.filter(function(l){return l.statut&&l.statut!=="validee";}).length;

 var teams=getTeams();

 var events=getEvents();
 var todayStr=gmAuj();
 var upcoming=events.filter(function(e){return !e.cancelled&&e.statut!=="attente"&&evtEncoreActif(e,todayStr)&&!evtEnCours(e,todayStr);}).sort(function(a,b){return gmRdvCle(a).localeCompare(gmRdvCle(b));})[0];

 var avgPresence=dashAssiduite(events,todayStr);

 var html='<div id="chiffresCles" style="display:grid;grid-template-columns:1fr 1fr;gap:10px">';

  html+='<div data-ordre="licencies" onclick="showLicenciesList()" style="cursor:pointer;background:var(--card);border:1px solid var(--bdr);border-radius:var(--rs);padding:14px;box-shadow:0 2px 8px var(--shadow)">'+
    '<div style="font-size:22px;font-weight:900;color:var(--dkg)">'+players.length+'</div>'+
    '<div style="font-size:10px;color:var(--mut);margin-top:2px">Licenciés'+(authEsc(topCat&&byCat[topCat]>0?" · "+topCat+" majoritaire":""))+'</div></div>';

  html+='<div data-ordre="attente" onclick="showPendingLicences()" style="cursor:pointer;background:var(--card);border:1px solid var(--bdr);border-radius:var(--rs);padding:14px;box-shadow:0 2px 8px var(--shadow)">'+
    '<div style="font-size:22px;font-weight:900;color:'+(licencesEnAttente>0?"#E8670A":"var(--ltg)")+'">'+licencesEnAttente+'</div>'+
    '<div style="font-size:10px;color:var(--mut);margin-top:2px">Licences en attente</div></div>';

  html+='<div data-ordre="equipes" onclick="showTeamsList()" style="cursor:pointer;background:var(--card);border:1px solid var(--bdr);border-radius:var(--rs);padding:14px;box-shadow:0 2px 8px var(--shadow)">'+
    '<div style="font-size:22px;font-weight:900;color:var(--txt)">'+teams.length+'</div>'+
    '<div style="font-size:10px;color:var(--mut);margin-top:2px">Équipes actives</div></div>';

  html+='<div data-ordre="assiduite" onclick="showAssiduiteChart()" style="cursor:pointer;background:var(--card);border:1px solid var(--bdr);border-radius:var(--rs);padding:14px;box-shadow:0 2px 8px var(--shadow)">'+
    '<div style="font-size:22px;font-weight:900;color:var(--txt)">'+(avgPresence!==null?avgPresence+"%":"—")+'</div>'+
    '<div style="font-size:10px;color:var(--mut);margin-top:2px">Assiduité 30 derniers jours</div></div>';

  html+='</div>';
  var moderne=typeof gm3Actif==="function"&&gm3Actif(); // style 3.0 : « À traiter » et « À venir » les montrent déjà, en haut de la page Club
  if(!moderne) html+=rjCarteAccueil(); // « À traiter », comme en Moderne
  if(!moderne&&typeof plCarteAccueil==="function") html+=plCarteAccueil(); // bénévoles J-7, conflits de salle (js/12b)

  if(!moderne) html+=dashEnCours(events,todayStr);
  if(upcoming&&!moderne){
    var typeLabels={match:"Prochain match",entrainement:"Prochain entraînement",tournoi:"Prochain tournoi"};
    var upcomingLabel=typeLabels[upcoming.type]||"Prochain événement";
    var upDateFr=evtPlageFr(upcoming);
    var upCliq=(typeof evtMenuOuvrir==="function"&&evtMenuPossible(upcoming));
    html+='<div'+(upCliq?' role="button" onclick="evtMenuOuvrir(\''+authEsc(upcoming.id)+'\')"':'')+' style="margin-top:10px;background:var(--card);border:1px solid var(--bdr);border-radius:18px;padding:14px;box-shadow:0 2px 8px var(--shadow);display:flex;align-items:center;gap:12px'+(upCliq?';cursor:pointer':'')+'">'+
      '<div style="width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg,var(--dkg),#2a4680);display:flex;align-items:center;justify-content:center;flex-shrink:0">'+
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M12 3v18M3 12h18"/></svg></div>'+
      '<div style="flex:1;min-width:0">'+
        '<div style="font-size:10px;font-weight:700;color:var(--mut);text-transform:uppercase;letter-spacing:1px;margin-bottom:3px">'+upcomingLabel+'</div>'+
        '<div style="font-size:13px;font-weight:700;color:var(--txt)"><span data-noic>'+authEsc(upcoming.titre)+'</span></div>'+
        '<div style="font-size:11px;color:var(--mut);margin-top:2px">'+authEsc(upDateFr)+(authEsc(upcoming.heure?" · "+upcoming.heure:""))+'</div></div>'+(upCliq?'<div style="font-size:18px;color:var(--mut)">›</div>':'')+'</div>';
  }

  if(!moderne) html+=buildAssiduiteChartCard(); // en Moderne, la carte est plus haut dans la page Club (js/03e)

  var homonymes=(typeof detecterHomonymes==="function")?detecterHomonymes():[];
  if(homonymes.length){
    var noms=homonymes.map(function(g){return g[0].prenom+" "+g[0].nom+" ("+g.length+")";}).join(", ");
    html='<div onclick="showLicenciesList()" style="cursor:pointer;margin-bottom:10px;background:rgba(232,103,10,.1);border:1px solid rgba(232,103,10,.3);border-radius:var(--rs);padding:12px 14px">'+
      '<div style="font-size:11.5px;font-weight:700;color:#E8670A">⚠️ '+homonymes.length+' homonyme'+(homonymes.length>1?"s":"")+' détecté'+(homonymes.length>1?"s":"")+' dans les licenciés</div>'+
      '<div style="font-size:10.5px;color:var(--mut);margin-top:3px">'+authEsc(noms)+' — vérifiez que les rattachements (photo, téléphone, accès parent) correspondent à la bonne personne.</div></div>'+html;
  }

  el.innerHTML=html;
  asPoser(el);
  if(typeof accueilCartes==="function") accueilCartes(el); // cartes choisies par le dirigeant (js/11e)
  var gc=document.getElementById("chiffresCles");
  if(gc&&typeof gmOrdreActiver==="function"&&typeof gmOrdreAppliquer==="function"){ gmOrdreAppliquer(gc,"chiffres"); gmOrdreActiver(gc,"chiffres"); }

  fillTodayHero("portal-next-event","portal-no-event",null);
}

// Carte "Évolution de l'assiduité" : % de présence par semaine sur les 8
// dernières semaines, calculé à partir des vraies présences enregistrées
// (jamais de données inventées : si moins de 2 semaines ont des données,
// on affiche un état vide plutôt qu'un graphique trompeur).
function assiduiteHebdo(nbSemaines){
  var events=getEvents().filter(function(e){return e.presences&&Object.keys(e.presences).length;});
  var now=new Date();
  var jour=now.getDay()||7; // lundi=1 ... dimanche=7
  var lundiCourant=new Date(now);lundiCourant.setDate(now.getDate()-jour+1);lundiCourant.setHours(0,0,0,0);
  var semaines=[];
  for(var i=nbSemaines-1;i>=0;i--){
    var deb=new Date(lundiCourant);deb.setDate(lundiCourant.getDate()-i*7);
    var fin=new Date(deb);fin.setDate(deb.getDate()+6);
    var numSemaine=Math.ceil((((deb-new Date(deb.getFullYear(),0,1))/86400000)+new Date(deb.getFullYear(),0,1).getDay()+1)/7);
    semaines.push({deb:deb,fin:fin,num:numSemaine,present:0,total:0});
  }
  events.forEach(function(e){
    var ed=new Date(e.date+"T00:00:00");
    semaines.forEach(function(s){
      if(ed>=s.deb&&ed<=s.fin){
        Object.keys(e.presences).forEach(function(k){var v=assidValeur(e,k);if(v===null)return;s.total++;s.present+=v;});
      }
    });
  });
  return semaines.map(function(s){return {num:s.num,pct:s.total?Math.round(s.present/s.total*100):null};});
}

// Assiduité par équipe sur 30 jours, de la plus basse à la plus haute (celle à regarder en premier).
function assiduiteEquipes(){
  var auj=gmAuj(), debut=gmAuj(-30), evs=getEvents().filter(function(e){ return !e.cancelled&&e.date>=debut&&e.date<=auj&&e.presences&&Object.keys(e.presences).length; });
  return getTeams().map(function(t){
    var ok=0, tot=0;
    evs.forEach(function(e){ if(assidMatchEquipe(e,t)) Object.keys(e.presences).forEach(function(k){ var v=assidValeur(e,k); if(v!==null){ tot++; ok+=v; } }); });
    return {nom:t.name,pct:tot?Math.round(ok/tot*100):null};
  }).filter(function(x){ return x.pct!==null; }).sort(function(x,y){ return x.pct-y.pct; });
}
// Carte « Assiduité » (téléphone et ordinateur) : deux volets qu'on fait glisser, par semaine puis par équipe. AS_VOLET = volet affiché, gardé quand l'accueil se redessine.
var AS_VOLET=0;
function asAller(b,i){ var p=b.closest(".as-carte").querySelector(".as-piste"); p.scrollTo({left:(document.documentElement.dir==="rtl"?-1:1)*i*p.clientWidth,behavior:window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"}); }
function asVoir(p){
  if(!p.clientWidth) return;
  AS_VOLET=Math.round(Math.abs(p.scrollLeft)/p.clientWidth);
  Array.prototype.forEach.call(p.parentNode.querySelectorAll(".as-seg button"),function(b,i){ b.classList.toggle("on",i===AS_VOLET); b.setAttribute("aria-pressed",String(i===AS_VOLET)); });
}
function asPoser(zone){ Array.prototype.forEach.call((zone||document).querySelectorAll(".as-piste"),function(p){ if(AS_VOLET&&p.clientWidth) p.scrollLeft=(document.documentElement.dir==="rtl"?-1:1)*AS_VOLET*p.clientWidth; asVoir(p); }); }
function buildAssiduiteChartCard(id){
  var pts=assiduiteHebdo(8).filter(function(p){return p.pct!==null;}), eq=assiduiteEquipes(), vide=function(t){ return '<div class="as-vide">'+t+'</div>'; };
  var seg=["Par semaine","Par équipe"].map(function(t,i){ return '<button type="button" class="'+(i===AS_VOLET?"on":"")+'" aria-pressed="'+(i===AS_VOLET)+'" onclick="asAller(this,'+i+')">'+t+'</button>'; }).join("");
  var courbe;
  if(pts.length<2) courbe=vide("Pas assez d'historique pour tracer une courbe");
  else {
    var w=320,h=84,n=pts.length,c=pts.map(function(p,i){ return (6+i/(n-1)*(w-12)).toFixed(1)+","+(h-4-p.pct/100*(h-10)).toFixed(1); });
    var der=pts[n-1], dif=der.pct-pts[n-2].pct;
    courbe='<div class="as-chiffre"><b data-notr>'+der.pct+' %</b> <span>la dernière semaine pointée</span>'+(dif?' <em data-notr class="'+(dif>0?"plus":"moins")+'">'+(dif>0?"+":"−")+Math.abs(dif)+'</em>':"")+'</div>'+
      '<svg width="100%" height="'+h+'" viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" aria-hidden="true">'+
      '<polygon points="'+c.join(" ")+" "+(w-6)+","+h+" 6,"+h+'" fill="var(--courbe,var(--dkg))" opacity=".10"/>'+
      '<polyline points="'+c.join(" ")+'" fill="none" stroke="var(--courbe,var(--dkg))" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/></svg>'+
      '<div class="as-bas" data-notr>'+pts.map(function(p){ return '<span>S'+p.num+'</span>'; }).join("")+'</div>';
  }
  var barres=eq.length?'<div class="as-equipes">'+eq.map(function(x){ return '<div><span data-notr>'+authEsc(x.nom)+'</span><i><u style="width:'+x.pct+'%;background:'+assidCouleur(x.pct)+'"></u></i><b data-notr>'+x.pct+' %</b></div>'; }).join("")+'</div>':vide("Aucune présence pointée ces 30 derniers jours");
  return '<div '+(id===false?"":'id="carte-assiduite" ')+'class="as-carte"><div class="as-tete"><b>Assiduité</b><div class="as-seg" role="group">'+seg+'</div></div>'+
    '<div class="as-piste" onscroll="asVoir(this)"><div class="as-volet">'+courbe+'</div><div class="as-volet">'+barres+'</div></div></div>';
}

function fillTodayHero(eventElId,noEventElId,teamFilter,fallbackLine1,fallbackLine2){
  var heroEvent=document.getElementById(eventElId);
  var heroNoEvent=document.getElementById(noEventElId);
  if(!heroEvent||!heroNoEvent)return;
  var todayStr=gmAuj();
  function deLEquipe(e){ return !teamFilter||(e.equipe||"").toUpperCase().indexOf(teamFilter.name.toUpperCase())>=0; }
  var todaysEvents=getEvents().filter(function(e){
    if(!evtSurJour(e,todayStr)||e.cancelled||e.statut==="attente")return false; // un stage compte chacun de ses jours
    return deLEquipe(e);
  }).sort(function(a,b){ return gmHeureCle(a).localeCompare(gmHeureCle(b)); });
  var todayLabel=new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
  todayLabel=todayLabel.charAt(0).toUpperCase()+todayLabel.slice(1);
  if(todaysEvents.length){
    var titleEl=heroEvent.querySelector("[id$='-title']");
    var subEl=heroEvent.querySelector("[id$='-sub']");
    var n=todaysEvents.length, e0=todaysEvents[0];
    if(n===1){
      if(titleEl)titleEl.textContent=e0.titre||"";
      if(subEl)subEl.innerHTML="<span>Aujourd'hui</span><span data-notr>"+authEsc([""].concat([e0.heure,e0.lieu].filter(Boolean)).join(" · "))+"</span>";
    } else { // plusieurs : le nombre en grand, puis une ligne par rendez-vous (4 au plus)
      if(titleEl)titleEl.innerHTML='<span data-notr>'+n+"</span> <span>rendez-vous aujourd'hui</span>";
      if(subEl)subEl.innerHTML=todaysEvents.slice(0,4).map(function(e){ return '<div data-notr style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.6">'+authEsc([String(e.heure||"").split(/\s*[-–]\s*/)[0],e.titre].filter(Boolean).join(" · "))+"</div>"; }).join("")+
        (n>4?'<div data-notr style="line-height:1.6">+ '+(n-4)+"</div>":"");
    }
    heroEvent.style.display="flex";
    heroNoEvent.style.display="none";
  } else {
    heroEvent.style.display="none";
    heroNoEvent.style.display="block";
    var line1El=heroNoEvent.querySelector("[data-line1]");
    var line2El=heroNoEvent.querySelector("[data-line2]");
    if(line1El)line1El.textContent=fallbackLine1||todayLabel;
    if(line2El){
      var suite=fallbackLine2?null:getEvents().filter(function(e){ return e.date>todayStr&&!e.cancelled&&e.statut!=="attente"&&deLEquipe(e); }).sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); })[0];
      line2El.innerHTML="<span>"+authEsc(fallbackLine2||"Aucun rendez-vous aujourd'hui")+"</span>"+(suite?'<div style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.6"><span>Prochain</span> : <span data-notr>'+authEsc([plJourCourt(suite.date),String(suite.heure||"").split(/\s*[-–]\s*/)[0],suite.titre].filter(Boolean).join(" · "))+"</span></div>":"");
    }
    if(!line1El&&!line2El)heroNoEvent.textContent=(fallbackLine1||todayLabel)+(fallbackLine2?" · "+fallbackLine2:"");
  }
}


// ═══ BOUTON RETOUR DU TÉLÉPHONE (Android, geste retour) ═══════════
// Sans entrée d'historique, le retour Android ferme l'appli. On garde une
// entrée « garde » en haut de l'historique ; à chaque retour :
//   1. une fenêtre est ouverte → on la ferme ;
//   2. on est dans un sous-écran → même effet que la flèche ← de l'en-tête ;
//   3. on est sur un onglet du bas → retour à l'Accueil ;
//   4. à l'Accueil → « Appuyez encore pour quitter », le 2e appui ferme l'appli.
// Les pages publiques (billet, inscription par lien…) gardent le retour normal.
var GM_RETOUR={sortie:0,ignore:false};
function gmFenetresOuvertes(){
  var out=[], W=window.innerWidth, H=window.innerHeight;
  Array.prototype.forEach.call(document.body.children,function(el){
    if(el.id==="bnav-main"||el.id==="toast-stack"||el.tagName==="SCRIPT"||el.classList.contains("hdr")) return;
    if(el.querySelector&&el.querySelector(".scr")) return;
    var cs=getComputedStyle(el);
    if(cs.position!=="fixed"||cs.display==="none"||cs.visibility==="hidden"||cs.pointerEvents==="none") return;
    var r=el.getBoundingClientRect();
    if(r.width<W*0.9||r.height<H*0.8) return;
    out.push({el:el,z:parseInt(cs.zIndex,10)||0});
  });
  return out.sort(function(a,b){ return a.z-b.z; }).map(function(x){ return x.el; });
}
function gmFermerFenetre(el){
  var btns=Array.prototype.filter.call(el.querySelectorAll("button"),function(b){ return b.offsetParent!==null; });
  var x=btns.filter(function(b){ return /^\s*[✕×✖]\s*$/.test(b.textContent); })[0];
  if(x){ x.click(); }
  else if(el.classList.contains("confirm-modal")||el.classList.contains("prompt-modal")||el.classList.contains("gm-sheet")){ el.click(); }
  else{
    var a=btns.filter(function(b){ return /^\s*(Annuler|Fermer|Retour|Plus tard)\s*$/i.test(b.textContent); })[0];
    if(a) a.click();
    else if(el.id) el.style.display="none";
    else el.click();
  }
  // Rien n'a réagi : on retire la fenêtre (sauf celles de la page, qu'on masque).
  if(document.body.contains(el)&&getComputedStyle(el).display!=="none"){
    if(el.id) el.style.display="none"; else el.remove();
  }
}
function gmEcranCourant(){ var s=document.querySelector(".scr.on"); return s?s.id.replace(/^scr-/,""):""; }
function gmArmerRetour(){
  if(document.documentElement.classList.contains("gm-public")) return;
  if(!(history.state&&history.state.gmGarde)){ try{ history.pushState({gmGarde:1},""); }catch(e){} }
}
// Après un retour traité par l'appli, on remet la personne sur l'entrée de garde. On AVANCE d'un cran
// (l'entrée existe encore devant) au lieu d'en créer une neuve : sur Android, une entrée créée sans geste
// de la personne (dans l'événement « retour ») est sautée par le retour suivant, et deux retours rapprochés
// (fermer une photo puis quitter la conversation) faisaient quitter l'appli.
function gmRetourReprendre(){
  if(history.state&&history.state.gmGarde) return;
  GM_RETOUR.ignore=true;
  try{ history.forward(); }catch(e){ GM_RETOUR.ignore=false; gmArmerRetour(); return; }
  setTimeout(function(){ if(GM_RETOUR.ignore){ GM_RETOUR.ignore=false; gmArmerRetour(); } },400); // rien devant : on en pose une
}
// Un « retour » : renvoie true si quelque chose a été fait (fenêtre fermée,
// écran précédent, retour à l'Accueil), false si on est déjà à l'Accueil.
function gmActionRetour(){
  var f=gmFenetresOuvertes();
  if(f.length){ gmFermerFenetre(f[f.length-1]); return true; }
  if(typeof pclubQuitter==="function"&&pclubQuitter()) return true; // page du club ouverte dans l'appli
  if(document.documentElement.classList.contains("gm-public")) return false;
  var hbk=document.getElementById("hbk");
  if(hbk&&hbk.classList.contains("show")&&getComputedStyle(hbk).display!=="none"){ hbk.click(); return true; }
  var nav=document.getElementById("bnav-main");
  var acc=nav&&Array.prototype.filter.call(nav.querySelectorAll(".bni"),function(b){ return b.offsetParent!==null; })[0];
  if(acc&&!acc.classList.contains("on")&&["auth","role-select","plateforme","club-suspendu"].indexOf(gmEcranCourant())<0){ acc.click(); return true; }
  return false;
}
if(window.addEventListener) window.addEventListener("popstate",function(){
  if(GM_RETOUR.ignore){ GM_RETOUR.ignore=false; return; } // retour provoqué par gmRetourReprendre
  if(gmActionRetour()){ gmRetourReprendre(); return; }
  if(document.documentElement.classList.contains("gm-public")) return;
  var now=Date.now();
  if(now-GM_RETOUR.sortie<2500) return; // 2e appui rapproché : on laisse fermer
  GM_RETOUR.sortie=now;
  if(typeof showToast==="function") showToast("Appuyez encore sur retour pour quitter");
  // Le garde n'est pas remis tout de suite : le prochain retour ferme l'appli.
  setTimeout(function(){ if(Date.now()-GM_RETOUR.sortie>=2400) gmRetourReprendre(); },2500);
});

// ── iPhone, appli installée : glisser depuis le bord gauche = retour ──
// Apple ne donne pas le geste retour aux applis web installées ; on le refait :
// un doigt posé contre le bord gauche, tiré vers la droite. Une flèche suit le
// doigt ; au-delà du seuil, on lâche = retour (mêmes règles que sur Android).
function gmIosInstallee(){
  var ios=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  var standalone=window.navigator.standalone===true||(window.matchMedia&&window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches);
  return ios&&standalone;
}
function gmGlisserRetour(){
  var BORD=24, SEUIL=80, g=null, fl=null;
  function fleche(){
    if(fl) return fl;
    fl=document.createElement("div");
    fl.style.cssText="position:fixed;left:0;top:50%;width:44px;height:44px;margin-top:-22px;border-radius:50%;background:var(--dkg);color:#fff;display:flex;align-items:center;justify-content:center;font-size:22px;font-weight:900;z-index:700;pointer-events:none;box-shadow:0 4px 14px rgba(0,0,0,.25);opacity:0;transform:translateX(-50px)";
    fl.textContent="←"; document.body.appendChild(fl); return fl;
  }
  function cacher(){ if(fl){ fl.style.transition="transform .18s,opacity .18s"; fl.style.opacity="0"; fl.style.transform="translateX(-50px)"; } }
  document.addEventListener("touchstart",function(e){
    if(e.touches.length!==1){ g=null; return; }
    var t=e.touches[0];
    g=(t.clientX<=BORD)?{x:t.clientX,y:t.clientY,t:Date.now(),dx:0,actif:false}:null;
  },{passive:true});
  document.addEventListener("touchmove",function(e){
    if(!g) return;
    var t=e.touches[0], dx=t.clientX-g.x, dy=Math.abs(t.clientY-g.y);
    if(!g.actif){
      if(dy>20&&dy>dx){ g=null; return; } // geste vertical : on laisse défiler
      if(dx<12) return;
      g.actif=true;
    }
    g.dx=dx;
    var f=fleche(), k=Math.min(1,dx/SEUIL);
    f.style.transition="none"; f.style.opacity=String(0.35+0.65*k);
    f.style.transform="translateX("+Math.round(-50+Math.min(dx,SEUIL)*0.9)+"px) scale("+(k>=1?1.1:0.9)+")";
    if(e.cancelable) e.preventDefault();
  },{passive:false});
  document.addEventListener("touchend",function(){
    if(!g) return;
    var ok=g.actif&&g.dx>=SEUIL; g=null; cacher();
    if(ok) gmActionRetour();
  },{passive:true});
  document.addEventListener("touchcancel",function(){ g=null; cacher(); },{passive:true});
}
if(gmIosInstallee()) gmGlisserRetour();
// Chrome ignore les entrées d'historique créées sans geste : on (ré)arme au toucher.
["pointerdown","keydown"].forEach(function(t){ document.addEventListener(t,gmArmerRetour,true); });

// Lancement avant la connexion : même nom et même icône que la dernière fois (voir majIconeAppli).
(function(){
  try{
    if(window.GM_DEMO||location.hostname!=="generalmanagerapp.fr"||/[?&]demo/.test(location.search)||sessionStorage.getItem("gm_demo")==="1") return;
    var m=JSON.parse(localStorage.getItem("gm_app_club")||"null");
    if(!m||!m.id) return;
    var lm=document.head.querySelector('link[rel="manifest"]');
    if(!lm) return;
    lm.setAttribute("data-orig",lm.getAttribute("href"));
    lm.setAttribute("crossorigin","anonymous");
    lm.setAttribute("href",ICONE_URL+"?c="+encodeURIComponent(m.id)+"&m=1&v="+(Number(m.v)||0));
    if(m.nom){
      document.title=m.nom;
      var mt=document.head.querySelector('meta[name="apple-mobile-web-app-title"]');
      if(mt) mt.setAttribute("content",m.nom);
    }
  }catch(e){}
})();
