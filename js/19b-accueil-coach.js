/* General Manager © 2026 (generalmanagerapp). Tous droits réservés. Code source protégé : toute copie, modification ou republication est interdite sans autorisation écrite (voir LICENSE et les CGU). */
/* ===== 19b-accueil-coach.js — Accueil du coach (« Mon équipe ») et son menu sur ordinateur =====
   Téléphone Moderne : le haut de l'écran est dessiné par gm3Coach() (js/03e), la liste des joueurs vient d'ici.
   Téléphone Classique et ordinateur : carte du rendez-vous avec ses gestes, joueurs repliés sous « Membres de l'équipe ».
   Ordinateur : deux colonnes (coachColonnes) et menu de gauche GM_DESK_COACH (peint par gmDeskRender, js/03b). */

// Le dirigeant a déjà choisi les équipes de ce coach (Accès coach) : il ne les change pas lui-même.
function coachEquipeImposee(){ var u=window.ASMB_USER; return !!(u&&Array.isArray(u.linkedTeamIds)&&u.linkedTeamIds.length); }
function coachMesNoms(){ var ids=getCoachTeams(); return getTeams().filter(function(t){ return ids.indexOf(t.id)>=0; }).map(function(t){ return t.name; }); }
// Prochain rendez-vous de l'équipe (tous types, ou ceux demandés), sans ceux déjà finis ni les matchs pas encore validés.
function coachProchain(team,types){ return coachProchains(team,types)[0]||null; }
function coachProchains(team,types){
  return getEvents().filter(function(e){ return (!types||types.indexOf(e.type)>=0)&&!e.cancelled&&e.statut!=="attente"&&e.equipe&&!gmRdvFini(e)&&gmEquipeEst(e.equipe,team.name); })
    .sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); });
}

function buildCoachEquipe(){
  var myTeamIds=getCoachTeams(), teamId=getCoachTeam(), teams=getTeams();
  var team=teams.find(function(t){ return t.id===teamId; });
  var ecran=document.getElementById("scr-coach-equipe"), chipsEl=document.getElementById("coach-team-chips");
  if(chipsEl){
    chipsEl.innerHTML="";
    var miennes=teams.filter(function(t){ return myTeamIds.indexOf(t.id)>=0; });
    if(miennes.length>1) miennes.forEach(function(t){
      var b=document.createElement("button");
      b.className="cat-filter"+(t.id===teamId?" on":""); b.textContent=t.name; b.setAttribute("aria-pressed",String(t.id===teamId)); b.setAttribute("data-notr","");
      if(getTodayMatchForTeams([t.name])) b.insertAdjacentHTML("beforeend",'<em class="parent-match-jour">'+authEsc(gmT("Match"))+'</em>');
      b.addEventListener("click",function(){ setCoachTeam(t.id); buildCoachEquipe(); });
      chipsEl.appendChild(b);
    });
  }
  coachColonnes();
  // « Modifier mon équipe » : seulement si le dirigeant n'a rien choisi.
  var choix=document.getElementById("coach-choisir"); if(choix) choix.style.display=coachEquipeImposee()?"none":"";
  if(ecran) ecran.classList.toggle("coach-sans-equipe",!team);
  document.getElementById("coach-eq-logo").innerHTML=clubLogoHtml(80);
  document.getElementById("coach-eq-cat").textContent=(clubLabel("")?clubLabel()+(team?" · ":""):"")+(team?team.cat:"");
  coachTetePc(team); coachRv();
  // Le match du jour repart de zéro, puis les cartes « responsable » et « bénévole » s'ajoutent (un responsable de stage sans équipe voit la sienne).
  // Jour de match : tout l'écran change (js/19e) ; le match d'une autre de ses équipes est signalé sur son bouton.
  var jm=coachMatchJour(team); COACH_PHASE=jm?jm.id+coachPhase(jm):""; if(ecran){ ecran.classList.toggle("coach-jm",!!jm); if(!jm) ecran.classList.remove("coach-jm-tous"); }
  renderMatchdayBanner("coach-matchday-banner",[]);
  if(typeof coachBandeaux==="function") coachBandeaux();
  if(typeof respBandeau==="function") respBandeau("coach-matchday-banner","12px 0 0");
  if(typeof benBandeau==="function") benBandeau("coach-matchday-banner","12px 0 0");
  var el=document.getElementById("coach-eq-members"), resume=document.getElementById("coach-presence-summary");
  if(!team){
    // Rien ne doit rester de l'équipe précédente.
    document.getElementById("coach-next-event").style.display="none";
    var nom=document.getElementById("coach-eq-name"); nom.style.display="block"; nom.textContent="Aucune équipe";
    el.innerHTML=""; document.getElementById("coach-essais").innerHTML="";
    var zone=document.getElementById("coach-convoc-zone"); if(zone) zone.innerHTML="";
    resume.innerHTML='<div class="empty-state" style="padding:20px"><div style="font-size:14px;font-weight:700">Aucune équipe pour le moment</div>'+
      '<div style="font-size:13px;margin-top:6px">Demandez au dirigeant de vous donner votre équipe (Admin, puis Accès coach).</div></div>';
    if(typeof gm3Tetes==="function") gm3Tetes();
    return;
  }
  fillTodayHero("coach-next-event","coach-eq-name",team);
  buildCoachDashboard(resume);
  if(typeof renderEssaisCoach==="function") renderEssaisCoach(team);
  coachMembres(team,el);
  if(typeof gm3Tetes==="function") gm3Tetes();
}

// ── Carte du rendez-vous (Classique et ordinateur ; en Moderne, c'est gm3Coach) ──
function buildCoachDashboard(el){
  if(!el) return;
  var team=getTeams().find(function(t){ return t.id===getCoachTeam(); }); if(!team) return;
  if(typeof convocCarteCoachAfficher==="function") convocCarteCoachAfficher(el,team);   // Moderne : match de la semaine ; partout : tournoi, absences répétées (js/14t)
  var jm=coachMatchJour(team); if(jm){
    el.innerHTML=coachJourMatch(jm); if(gmDeskOn()||gm3Actif()) return;
    var v=coachVolets(jm,Array.prototype.slice.call(el.children)); el.appendChild(v); return; // téléphone Classique : deux volets (js/19g)
  }
  var e=coachProchain(team);
  // Dessous : le prochain match si le prochain rendez-vous est un entraînement, et l'inverse.
  var suite=e?coachProchain(team,e.type==="match"?["entrainement"]:["match","tournoi"]):null;
  if(!e) el.innerHTML='<div class="coach-rdv"><div class="coach-rdv-p">Prochain rendez-vous</div><div class="coach-rdv-t">Rien de prévu</div><div class="coach-rdv-s">Aucun entraînement ni match à venir pour cette équipe.</div>'+coachGestes(null)+'</div>';
  else el.innerHTML=coachCarte(e,false)+(suite&&suite.id!==e.id?coachCarte(suite,true):"");
}
function coachGestes(e){
  return '<div class="coach-gestes">'+[["coachPresences()","Présences","presences"],["coachConvoquer()","Convoquer","convocation"],["plusMessage()","Message","message"]]
    .map(function(x){ return '<button type="button"'+(x[2]==="convocation"&&coachAConvoquer(e)?' class="fort"':'')+' onclick="'+x[0]+'">'+plusSvg(x[2],20)+'<span>'+x[1]+'</span></button>'; }).join("")+'</div>';
}
function coachAConvoquer(e){ return !!e&&e.type==="match"&&!(e.convocations||[]).length; }
function coachCarte(e,seconde){
  var lib=evtEnCours(e,gmAuj())?"En cours":({match:"Prochain match",entrainement:"Prochain entraînement",tournoi:"Prochain tournoi"}[e.type]||"Prochain événement");
  var d=new Date(e.date+"T12:00:00"), quand=e.date===gmAuj()?"Aujourd'hui":e.date===gmAuj(1)?"Demain":d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
  if(e.dateFin&&e.dateFin>e.date) quand=evtPlageFr(e);
  var rdv=e.type==="match"&&typeof rdvTimeFor==="function"?rdvTimeFor(e):null;
  var h='<div class="coach-rdv"><div class="coach-rdv-p">'+lib+'</div><div class="coach-rdv-t"><span data-noic>'+authEsc(e.titre||"")+'</span></div>'+
    '<div class="coach-rdv-s"><span>'+authEsc(quand)+'</span><span data-notr>'+authEsc([""].concat([e.heure,rdv?"RDV "+rdv.txt:"",e.lieu].filter(Boolean)).join(" · "))+'</span></div>';
  if(coachAConvoquer(e)&&seconde) return h+'<button type="button" class="coach-relance" onclick="showConvocation(\''+gmJs(e.id)+'\')">Préparer la convocation</button></div>';
  if(repConcerne(e)){
    var b=repBilan(e);
    h+='<button type="button" class="coach-nb" onclick="repOuvrir(\''+gmJs(e.id)+'\')">'+[["ok",b.present.length,"Présents"],["non",b.absent.length,"Absents"],["att",b.sans.length,"Sans réponse"]]
      .map(function(x){ return '<span class="'+x[0]+'"><b data-notr>'+x[1]+'</b><small>'+x[2]+'</small></span>'; }).join("")+'</button>';
    if(b.sans.length) h+='<button type="button" class="coach-relance" onclick="coachRelancer(\''+gmJs(e.id)+'\')"><span>Relancer les sans réponse</span> <span data-notr>('+b.sans.length+')</span></button>';
  } else if(!seconde) h+='<div class="coach-rdv-s">Aucun joueur attendu : ajoutez les joueurs à l\'équipe ou envoyez la convocation.</div>';
  return h+(seconde?'':coachGestes(e))+'</div>';
}
function coachRelancer(eid){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var sans=repBilan(e).sans;
  if(sans.length) repRelancer(e,sans); else showToast("Personne à relancer");
}
function coachGeste(id){ var g=PLUS_GESTES.find(function(x){ return x.id===id; }); if(g) g.go(); }
// Le rendez-vous du jour s'ouvre directement ; sinon on choisit dans la liste (js/09c).
function coachDuJour(types){
  var t=getTeams().find(function(x){ return x.id===getCoachTeam(); }), auj=gmAuj();
  var l=t?getEvents().filter(function(e){ return types.indexOf(e.type)>=0&&!e.cancelled&&e.statut!=="attente"&&e.date===auj&&gmEquipeEst(e.equipe,t.name); }):[];
  return l.length===1?l[0]:null;
}
function coachPresences(){ var e=coachDuJour(["entrainement","match"]); if(e) openPresences(e.id); else coachGeste("presences"); }
function coachConvoquer(){
  var t=getTeams().find(function(x){ return x.id===getCoachTeam(); }), m=t&&convocMatchSemaine(t);
  if(m) showConvocation(m.id); else coachGeste("convocation");
}

// Bouton « Classement » : la page Compétition, avec le classement de l'équipe en haut. Par la barre du bas, il reste à sa place.
function coachClassement(){
  var t=getTeams().find(function(x){ return x.id===getCoachTeam(); }); navToCoach("competition");
  if(t){ compClassementDe(t.name); compRendre(); var m=document.querySelector(".main"); if(m) m.scrollTop=0; }
}

// ── Joueurs : repliés sous « Membres de l'équipe » (le choix est gardé sur l'appareil) ; toucher un joueur montre ses boutons ──
function coachMembresOuverts(){ try{ return localStorage.getItem("gm_coach_membres")==="1"; }catch(e){ return false; } }
function coachMembresBascule(ouvrir){
  var on=ouvrir===undefined?!coachMembresOuverts():!!ouvrir;
  try{ localStorage.setItem("gm_coach_membres",on?"1":"0"); }catch(e){}
  coachMembresEtat();
}
function coachMembresEtat(){
  var on=coachMembresOuverts(), b=document.getElementById("coach-eq-bascule"), s=document.getElementById("scr-coach-equipe");
  if(b) b.setAttribute("aria-expanded",String(on)); if(s) s.classList.toggle("coach-membres-plies",!on);
}
function coachMembres(team,el){
  var players=getPlayersForTeam(team).slice(), e=coachProchain(team), attendus=e?repAttendus(e):[];
  var nb=document.getElementById("coach-eq-nb"); if(nb) nb.textContent=String(players.length);
  coachMembresEtat();
  if(!players.length){ el.innerHTML='<div class="empty-state"><div style="font-size:13px;font-weight:600">Aucun membre pour le moment</div></div>'; return; }
  var cats=["U7","U9","U11","U13","U15","U17","Senior"], poste=cats.indexOf(team.cat)>=cats.indexOf("U13"), gm3=typeof gm3Actif==="function"&&gm3Actif();
  var ouvert=el.querySelector(".player-card.gm-ouvert"), pidOuvert=ouvert&&ouvert.dataset.pid;
  var licsNum=null;
  // N° de licence affiché sous le nom : celui de la fiche joueur, sinon celui de la licence (import du trombinoscope), retrouvée par le nom.
  function numLicenceAffiche(p){
    var n=String(p.numLicence||"").trim();
    if(n.length>2) return n;
    try{
      if(!licsNum){ licsNum={}; getLicences().forEach(function(l){ var f=l.fiche||{}; var k=impNorm((f.prenom||"")+(f.nom||"")); var v=String(f.numLicenceFFBB||"").trim(); if(k&&v.length>2&&!licsNum[k]) licsNum[k]=v; }); }
      return licsNum[impNorm((p.prenom||"")+(p.nom||""))]||"";
    }catch(err){ return ""; }
  }
  el.innerHTML="";
  players.forEach(function(p){
    var div=document.createElement("div"), pid=String(p.id), numLic=numLicenceAffiche(p);
    div.className="player-card"+(pid===pidOuvert?" gm-ouvert":""); div.dataset.pid=pid;
    var meta=poste?(p.poste&&p.poste!=="---"?p.poste:"Poste non défini"):"";
    var maillot=p.maillot?('<span style="font-size:11px;font-weight:800;color:var(--dkg);background:color-mix(in srgb, var(--ltg) 12%, transparent);padding:2px 8px;border-radius:10px;margin-left:6px">#'+authEsc(p.maillot)+'</span>'):"";
    function bt(f,lib,st){ return '<button type="button" onclick="'+f+'(\''+gmJs(p.id)+'\')" style="padding:5px 10px;border-radius:var(--rx);'+st+';font-size:10px;border:none;cursor:pointer">'+lib+'</button>'; }
    var gris="background:var(--bdr);color:var(--mut);font-weight:600";
    div.innerHTML=joueurAvatarHtml(p,"var(--dkg)")+'<div class="player-info"><div class="player-name">'+authEsc(p.prenom)+" "+authEsc(p.nom)+(typeof annivGateau==="function"?annivGateau(p):"")+maillot+'</div><div class="player-meta">'+authEsc(meta)+'</div>'+
      (numLic?'<div class="player-meta" data-notr style="font-family:monospace;letter-spacing:.5px">'+authEsc(numLic)+'</div>':'')+'</div><div style="display:flex;flex-direction:column;gap:4px">'+
      bt("editPlayerMaillot","Maillot",gris)+bt("editPlayerLicence","Licence",gris+";margin-top:4px")+bt("openPlayerHistory","Historique","background:rgba(27,92,40,.08);color:var(--dkg);font-weight:700;margin-top:4px")+'</div>';
    if(!gm3){
      div.tabIndex=0; div.setAttribute("aria-expanded",String(pid===pidOuvert));
      if(e&&repConcerne(e)&&attendus.indexOf(pid)>=0){
        var st=repStatut(repDe(e.id,pid)), r=document.createElement("span");
        r.className="coach-rep "+(st||"sans"); r.textContent=st==="present"?"Présent(e)":st==="absent"?"Absent(e)":"Sans réponse";
        div.insertBefore(r,div.lastChild);
      }
    }
    el.appendChild(div);
  });
}
function coachCarteBascule(c){
  var ouv=c.classList.contains("gm-ouvert");
  document.querySelectorAll("#coach-eq-members .gm-ouvert").forEach(function(x){ x.classList.remove("gm-ouvert"); x.setAttribute("aria-expanded","false"); });
  if(!ouv){ c.classList.add("gm-ouvert"); c.setAttribute("aria-expanded","true"); }
}
document.addEventListener("click",function(e){
  if(!e.target.closest||(typeof gm3Actif==="function"&&gm3Actif())) return;
  var c=e.target.closest("#coach-eq-members .player-card"); if(c&&!e.target.closest("button,a,input,select,label")) coachCarteBascule(c);
});
document.addEventListener("keydown",function(e){
  if((e.key==="Enter"||e.key===" ")&&e.target.matches&&e.target.matches("#coach-eq-members .player-card")&&!(typeof gm3Actif==="function"&&gm3Actif())){ e.preventDefault(); coachCarteBascule(e.target); }
});

// ── Ordinateur : deux colonnes. Les blocs sont déplacés, puis remis à leur place d'origine sur téléphone. ──
var COACH_COL={a:["coach-matchday-banner","coach-presence-summary","coach-convoc-zone","coach-essais"],b:["coach-eq-bascule","coach-eq-members","coach-rv"]};
var COACH_ORDRE=["coach-matchday-banner","coach-essais","coach-convoc-zone","coach-presence-summary","coach-rv","coach-eq-bascule","coach-eq-members"];
function coachColonnes(){
  var ecran=document.getElementById("scr-coach-equipe"), liens=document.getElementById("coach-liens"); if(!ecran||!liens) return;
  var box=document.getElementById("coach-cols"), pc=typeof gmDeskOn==="function"&&gmDeskOn();
  if(pc===!!box) return;
  if(pc){
    box=document.createElement("div"); box.id="coach-cols"; box.className="dk-cols"; box.innerHTML='<div class="dk-col-a"></div><div class="dk-col-b"></div>';
    ecran.insertBefore(box,liens);
    ["a","b"].forEach(function(c,i){ COACH_COL[c].forEach(function(id){ var x=document.getElementById(id); if(x) box.children[i].appendChild(x); }); });
  } else {
    COACH_ORDRE.forEach(function(id){ var x=document.getElementById(id); if(x) ecran.insertBefore(x,box); });
    box.remove();
  }
}
function coachTetePc(team){
  var t=document.getElementById("coach-tete-pc"); if(!t) return;
  if(!(typeof gmDeskOn==="function"&&gmDeskOn())){ t.innerHTML=""; return; }
  var jour=new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
  t.innerHTML='<div><h1><span'+(team?' data-notr':'')+'>'+authEsc(team?team.name:"Mon équipe")+'</span></h1><div class="dk-sub">'+authEsc(jour.charAt(0).toUpperCase()+jour.slice(1))+'</div></div>'+
    (team?'<div class="dk-head-act"><button type="button" class="dk-cta" onclick="showAddEvent()">+ Événement</button><button type="button" class="dk-cta dk-cta-main" onclick="coachPresences()">Pointer les présences</button></div>':'');
}
// Prochains rendez-vous de toutes ses équipes, comme chez le dirigeant (Hebdo / Mensuel, défilement).
function coachRvEvents(){ var n=coachMesNoms(); return getVisibleEvents().filter(function(e){ return e.equipe&&!gmRdvFini(e)&&n.some(function(x){ return gmEquipeEst(e.equipe,x); }); }); }
function coachRv(){
  var b=document.getElementById("coach-rv"); if(!b) return;
  if(!(typeof gmDeskOn==="function"&&gmDeskOn())){ b.innerHTML=""; return; }
  b.innerHTML='<section class="dk-card" id="dk-rv">'+deskRvHtml(coachRvEvents())+'</section>'; deskRvDefiler();
}

// ── Menu de gauche sur ordinateur ──
function coachAller(f){ return function(){ stack=["coach-equipe"]; f(); }; }
var GM_DESK_COACH=[
  {id:"c-accueil",label:"Accueil",grp:"Mon équipe",ic:"home",scr:["coach-equipe"],go:function(){ navToCoach("equipe"); }},
  {id:"c-joueurs",label:"Joueurs",grp:"Mon équipe",ic:"users",scr:[],go:function(){ navToCoach("equipe"); coachMembresBascule(true); var b=document.getElementById("coach-eq-bascule"); if(b){ b.scrollIntoView({block:"start"}); b.focus({preventScroll:true}); } }},
  {id:"c-presences",label:"Présences",grp:"Mon équipe",ic:"chrono",scr:[],go:function(){ coachPresences(); }},
  {id:"c-convocations",label:"Convocations",grp:"Mon équipe",ic:"card",scr:[],go:function(){ coachConvoquer(); }},
  {id:"planning",label:"Planning",grp:"Terrain",ic:"cal",scr:["calendrier"],go:coachAller(function(){ openCalendrier(); })},
  {id:"competition",label:"Compétition",grp:"Terrain",ic:"trophy",pole:"competition",scr:["pole-competition"],go:function(){ navToCoach("competition"); }},
  {id:"formation",label:"Formation",grp:"Terrain",ic:"book",pole:"formation",scr:["elite","u13home","cycle","seance"],go:function(){ navToCoach("formation"); }},
  {id:"communaute",label:"Communauté",grp:"Club",ic:"chat",scr:["communaute","chat"],go:function(){ navToCoach("communaute"); }},
  {id:"evenement",label:"Événements",grp:"Club",ic:"flag",pole:"evenement",scr:["pole-evenement"],go:function(){ navToCoach("evenements"); }},
  {id:"documents",label:"Documents",grp:"Club",ic:"file",scr:[],go:function(){ docsParentsOuvrir(); }},
  {id:"c-annuaire",label:"Annuaire",grp:"Club",ic:"team",scr:["annuaire"],go:coachAller(function(){ openAnnuaire(); })},
  {id:"c-photos",label:"Photos",grp:"Club",ic:"photo",scr:["galerie"],go:coachAller(function(){ openGalerie(); })},
  {id:"c-frais",label:"Notes de frais",grp:"Club",ic:"receipt",scr:[],go:function(){ openNotesFrais(); }},
  {id:"c-gestion",label:"Gestion",grp:"Club",ic:"key",scr:["admin","admin-comm"],si:function(){ return BUREAU_GRANTABLE.some(function(id){ return hasModulePermission(id); }); },go:function(){ navToCoach("admin"); }},
  {id:"c-parametres",label:"Paramètres",grp:"Club",ic:"gear",scr:["parametres"],go:coachAller(function(){ openParametres(); })} // en pied de menu
];
