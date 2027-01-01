/* General Manager © 2026 (generalmanagerapp). Tous droits réservés. Code source protégé : toute copie, modification ou republication est interdite sans autorisation écrite (voir LICENSE et les CGU). */
/* ===== 19c-accueil-parent.js — Accueil du parent et son menu sur ordinateur =====
   Chaque enfant a son bouton avec son prénom et son propre affichage (parentEnfant). La réponse Présent / Absent est tout en haut :
   dans la carte du prochain rendez-vous (Classique, ordinateur) ou dans le haut de l'écran (Moderne, gm3Tetes, js/03e).
   Ordinateur : deux colonnes (parentColonnes) et menu de gauche GM_DESK_PARENT (peint par gmDeskRender, js/03b). */

// Enfant affiché ; null si aucun enfant n'est rattaché au compte.
function parentEnfant(){
  var l=getParentChildren(), id=""; if(!l.length) return null;
  try{ id=localStorage.getItem("gm_enfant")||""; }catch(e){}
  return l.find(function(c){ return String(c.id)===id&&getTeamsForPlayer(c.id).length; })||l.find(function(c){ return getTeamsForPlayer(c.id).length; })||l[0];
}
function parentChoisir(cid,tid){
  try{ localStorage.setItem("gm_enfant",String(cid)); }catch(e){}
  if(tid) setActiveTeamId(tid);
  buildParentHome();
}
// Un de ses prochains rendez-vous attend une réponse : pastille sur le bouton de l'enfant.
function parentAttend(c){
  return getTeamsForPlayer(c.id).some(function(t){ var e=getNextEventForTeam(t); return !!e&&repConcerne(e)&&repAttendus(e).indexOf(String(c.id))>=0&&!repStatut(repDe(e.id,c.id)); });
}

function buildParentHome(){
  if(typeof bilanCarteParent==="function") bilanCarteParent();
  updateCountdownBanner("parent-countdown");
  if(typeof famVerifierDemandes==="function") setTimeout(famVerifierDemandes,1200);
  var children=getParentChildren(), enfant=parentEnfant(), miens=enfant?[enfant]:[], teamIds=[];
  children.forEach(function(c){ getTeamsForPlayer(c.id).forEach(function(t){ if(teamIds.indexOf(t.id)<0) teamIds.push(t.id); }); });
  if(teamIds.length) saveParentTeamsList(teamIds); else teamIds=getParentTeams();
  var suivies=getTeams().filter(function(t){ return teamIds.indexOf(t.id)>=0; });
  // Avec un enfant rattaché, le match du jour est dans sa carte et sur son bouton : pas de bandeau en plus.
  renderMatchdayBanner("parent-matchday-banner",enfant?[]:suivies.map(function(t){ return t.name; }));
  if(typeof benBandeau==="function") benBandeau("parent-matchday-banner");
  if(!suivies.length){ openTeamPicker(false); return; }
  var siennes=enfant?getTeamsForPlayer(enfant.id):[]; if(!siennes.length) siennes=suivies;
  var activeId=getActiveTeamId(), activeTeam=siennes.find(function(t){ return t.id===activeId; })||siennes[0];
  setActiveTeamId(activeTeam.id);
  parentColonnes(); parentTetePc(enfant,activeTeam); parentRv();

  document.getElementById("parent-hero-logo").innerHTML=clubLogoHtml(44);
  document.getElementById("parent-hero-team").textContent=(clubLabel("")?clubLabel()+" · ":"")+activeTeam.name;
  fillTodayHero("parent-hero-event","parent-date",activeTeam,null,"Aucun entraînement aujourd'hui");
  parentPuces(children,enfant,suivies,activeTeam.id);

  parentPaiement(miens);
  if(typeof renderReinscriptionParent==="function") renderReinscriptionParent();
  if(typeof carteAccueil==="function") carteAccueil();
  if(typeof factLicAccueil==="function") factLicAccueil("parent-factures",miens);
  var lienEl=document.getElementById("parent-club-liens"); if(lienEl&&typeof clubLiensHtml==="function") lienEl.innerHTML=clubLiensHtml(true);
  // « Gérer mes équipes » ne sert qu'à un compte sans enfant rattaché : sinon les équipes viennent des enfants.
  var gerer=document.getElementById("parent-gerer"); if(gerer) gerer.style.display=children.length?"none":"";
  maybeShowPwaHint();

  parentProchain(activeTeam,miens);
  parentMatchs(activeTeam); parentBilan(activeTeam);
  if(typeof gm3Tetes==="function") gm3Tetes();
}

// Boutons du haut : un par enfant (et par équipe s'il joue dans deux), sinon un par équipe suivie.
function parentPuces(children,enfant,suivies,activeId){
  var box=document.getElementById("parent-team-chips"); box.innerHTML="";
  function puce(nom,on,go){ var b=document.createElement("button"); b.type="button"; b.className="cat-filter"+(on?" on":""); b.setAttribute("aria-pressed",String(on)); b.setAttribute("data-notr",""); b.textContent=nom; b.onclick=go; box.appendChild(b); return b; }
  if(!children.length){ suivies.forEach(function(t){ puce(t.name,t.id===activeId,function(){ setActiveTeamId(t.id); buildParentHome(); }); }); return; }
  children.forEach(function(c){
    var l=getTeamsForPlayer(c.id), moi=enfant&&String(enfant.id)===String(c.id);
    (l.length?l:[null]).forEach(function(t){
      var b=puce(c.prenom||"Mon enfant",!!(moi&&(!t||t.id===activeId)),function(){
        if(t) parentChoisir(c.id,t.id); else askAlert("Le club n'a pas encore mis cet enfant dans une équipe.");
      });
      if(l.length>1) b.textContent+=" · "+t.name;
      b.insertAdjacentHTML("afterbegin",'<span class="parent-av" aria-hidden="true">'+authEsc((c.prenom||"?").charAt(0).toUpperCase())+'</span>');
      if(t&&getTodayMatchForTeams([t.name])) b.insertAdjacentHTML("beforeend",'<em class="parent-match-jour">'+authEsc(gmT("Match"))+'</em>');
      if(t&&!moi&&parentAttend(c)) b.insertAdjacentHTML("beforeend",'<i class="parent-pastille" title="'+authEsc(gmT("Réponse attendue"))+'"></i>');
    });
  });
}

// ── Prochain rendez-vous, avec la réponse ──
function parentProchain(team,miens){
  var box=document.getElementById("parent-next-event"), gm3=typeof gm3Actif==="function"&&gm3Actif(), h="";
  var jm=miens[0]?jourDeMatch([team]):null, e=jm?parentSuivant(team,jm):getNextEventForTeam(team);
  if(jm&&!gm3) h=jourDeMatchHtml(jm,miens[0]);
  if(!e) h+=gm3||jm?"":'<div class="parent-carte"><div class="coach-rdv-t">Rien de prévu</div><div class="coach-rdv-s">Aucun événement à venir</div></div>';
  else {
    var d=new Date(e.date+"T12:00:00"), quand=e.date===gmAuj()?"Aujourd'hui":e.date===gmAuj(1)?"Demain":d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
    if(e.dateFin&&e.dateFin>e.date) quand=evtPlageFr(e);
    var rep=repBoutonsHtml(e,miens), match=e.type==="match", rdv=match?rdvTimeFor(e):null;
    var lib={match:"Match",entrainement:"Entraînement",tournoi:"Tournoi"}[e.type]||eventTypeLabel(e.type);
    var bt=function(f,t){ return '<button type="button" onclick="'+f+'(\''+gmJs(e.id)+'\')">'+t+'</button>'; };
    var outils=(rep?'':bt("signalerAbsence","Signaler une absence"))+
      (match&&e.lieu?'<a href="https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(e.lieu)+'" target="_blank" rel="noopener">Itinéraire</a>':'')+
      (match?bt("exportEventIcs","Agenda")+bt("shareCovoiturage","Covoiturage"):'');
    // Moderne : l'heure, le lieu et la réponse sont déjà en haut ; la carte ne garde que ce qui manque.
    if(!gm3||!rep||jm) h+='<div class="parent-carte"><div class="coach-rdv-p">'+authEsc(lib)+'</div><div class="coach-rdv-t"><span data-noic>'+authEsc(e.titre||"")+'</span></div>'+
      '<div class="coach-rdv-s"><span>'+authEsc(quand)+'</span><span data-notr>'+authEsc([""].concat([e.heure,e.lieu].filter(Boolean)).join(" · "))+'</span></div>'+parentRdvSalle(rdv)+rep+(outils?'<div class="parent-outils">'+outils+'</div>':'')+'</div>';
    else if(outils||rdv) h+='<div class="parent-carte">'+parentRdvSalle(rdv)+'<div class="parent-outils">'+outils+'</div></div>';
  }
  // Convocation du match (dès que le coach l'a envoyée), en plus du prochain rendez-vous (js/14t).
  if(typeof convocCarteParent==="function") h+=convocCarteParent(miens,jm?jm.id:e&&e.id);
  if(typeof tclubCartesParent==="function") h+=tclubCartesParent(miens);
  box.innerHTML=h;
}
// Le rendez-vous qui vient avec le match du jour ou du lendemain (entraînement de la veille, par exemple).
function parentSuivant(team,jm){ return coachProchains(team).filter(function(e){ return e.id!==jm.id; })[0]||null; }
function parentRdvSalle(rdv){ return (rdv?'<div class="parent-salle"><span>RDV sur place à</span> <b data-notr>'+authEsc(rdv.txt)+'</b></div>':''); }
// Moderne : réponse Présent / Absent sous l'heure du prochain rendez-vous (appelé par gm3Tetes).
function parentRepHaut(e,enfant){
  var h=e&&enfant?repBoutonsHtml(e,[enfant]):""; if(!h) return null;
  var d=document.createElement("div"); d.className="parent-rep-haut"; d.innerHTML=h; return d;
}

// ── Derniers matchs (repliés) et présence de l'enfant ──
function parentMatchsOuverts(){ try{ return localStorage.getItem("gm_parent_matchs")==="1"; }catch(e){ return false; } }
function parentMatchsBascule(){ try{ localStorage.setItem("gm_parent_matchs",parentMatchsOuverts()?"0":"1"); }catch(e){} parentMatchsEtat(); }
function parentMatchsEtat(){
  var on=parentMatchsOuverts(); document.getElementById("parent-lm-bascule").setAttribute("aria-expanded",String(on));
  document.getElementById("scr-parent-home").classList.toggle("parent-matchs-plies",!on);
}
function parentMatchs(team){
  var l=getLastMatchesForTeam(team), el=document.getElementById("parent-last-matches");
  document.getElementById("parent-lm-nb").textContent=String(l.length); parentMatchsEtat();
  el.innerHTML=l.length?l.map(function(m){
    var v=m.score.asmb>m.score.adv?"v":(m.score.asmb<m.score.adv?"d":"n");
    return '<div class="parent-match"><span class="comp-vd comp-'+v+'">'+{v:"V",d:"D",n:"N"}[v]+'</span><div data-notr><b>'+authEsc([clubLabel(),m.score.asmb,"-",m.score.adv,m.score.adversaire].join(" "))+'</b><small>'+authEsc(plJourCourt(m.date))+'</small></div></div>';
  }).join(""):'<div class="empty-state" style="padding:20px"><div style="font-size:13px;color:var(--txt2)">Aucun match joué pour le moment</div></div>';
}
function parentBilan(team){
  var s=getChildPresenceStats(team)||getTeamPresenceStats(team), joues=gm3Joues(team), c=[], f=parentEnfant()?"parentListe('presences')":"";
  if(s.total) c.push([s.pct+" %","Assiduité",f],[s.present,"Présences",f],[s.total,"Séances",f]);
  c.push([joues,joues>1?"Matchs joués":"Match joué","parentListe('matchs')"]);
  document.getElementById("parent-stats").innerHTML='<div class="parent-bilan">'+c.map(function(x){ return x[2]?'<button type="button" onclick="'+x[2]+'"><b data-notr>'+x[0]+'</b><small>'+x[1]+'</small></button>':'<div><b data-notr>'+x[0]+'</b><small>'+x[1]+'</small></div>'; }).join("")+'</div>';
}
function parentListe(quoi){
  var c=parentEnfant(), t=getTeams().filter(function(x){ return x.id===getActiveTeamId(); });
  if(quoi==="matchs") listeMatchs(c,t); else if(c) listePresences(c,t);
}
// Lien de paiement du club (HelloAsso…) : seulement tant que la facture de la saison n'est pas acquittée.
function parentPaiement(enfants){
  var box=document.getElementById("parent-paiement"), lien=clubLienPaiement(); if(!box) return;
  if(!lien||!enfants.length){ box.innerHTML=""; return; }
  var cle=box._cle=String(enfants[0].id)+"|"+(window.CURRENT_CLUB_ID||"");
  Promise.all(enfants.map(factLicCharger)).then(function(listes){
    if(box._cle!==cle) return;
    var saison=getCurrentSeason(), paye=listes.every(function(l){ return l.some(function(d){ return d.payee&&String(d.saison)>=saison; }); });
    box.innerHTML=paye?"":'<a class="parent-payer" href="'+authEsc(gmUrl(lien))+'" target="_blank" rel="noopener">Payer la licence en ligne</a>';
  }).catch(function(){});
}
// Présence de l'enfant affiché dans cette équipe (et non de toute l'équipe) ; sans enfant rattaché : null.
function getChildPresenceStats(team){
  var c=parentEnfant(); if(!c||!getTeamsForPlayer(c.id).some(function(t){ return t.id===team.id; })) return null;
  var r=presenceSaison(String(c.id),[team]); return {total:r.total,present:r.present,pct:r.pct||0};
}

// ── Ordinateur : deux colonnes. Un repère garde la place de chaque bloc, pour le remettre sur téléphone. ──
var PARENT_COL={a:["parent-matchday-banner","parent-reinscription","parent-next-event","parent-rv"],b:["parent-cartes","parent-paiement","parent-factures","parent-bilan-t","parent-stats","parent-lm-bascule","parent-last-matches"]};
function parentColonnes(){
  var corps=document.getElementById("parent-corps"); if(!corps) return;
  var box=document.getElementById("parent-cols"), pc=gmDeskOn(); if(pc===!!box) return;
  if(pc){
    box=document.createElement("div"); box.id="parent-cols"; box.className="dk-cols"; box.innerHTML='<div class="dk-col-a"></div><div class="dk-col-b"></div>'; box._places=[];
    ["a","b"].forEach(function(c,i){ PARENT_COL[c].forEach(function(id){ var x=document.getElementById(id); if(!x) return; var r=document.createComment(id); x.parentNode.insertBefore(r,x); box._places.push([r,x]); box.children[i].appendChild(x); }); });
    corps.insertBefore(box,corps.firstChild);
  } else { box._places.forEach(function(p){ p[0].parentNode.replaceChild(p[1],p[0]); }); box.remove(); }
}
function parentTetePc(enfant,team){
  var t=document.getElementById("parent-tete-pc"); if(!t) return;
  if(!gmDeskOn()){ t.innerHTML=""; return; }
  var jour=new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
  t.innerHTML='<div><h1 data-notr>'+authEsc(enfant?enfant.prenom||team.name:team.name)+'</h1><div class="dk-sub"><span data-notr>'+authEsc(enfant?team.name+" · ":"")+'</span><span>'+authEsc(jour)+'</span></div></div>'+
    '<div class="dk-head-act"><button type="button" class="dk-cta" onclick="exportSeasonIcs()">Ajouter à mon agenda</button>'+'</div>';
}
function parentRvEvents(){
  var c=parentEnfant(), n=(c?getTeamsForPlayer(c.id):getTeams().filter(function(t){ return t.id===getActiveTeamId(); })).map(function(t){ return t.name; });
  return getVisibleEvents().filter(function(e){ return e.equipe&&!gmRdvFini(e)&&n.some(function(x){ return gmEquipeEst(e.equipe,x); }); });
}
function parentRv(){
  var b=document.getElementById("parent-rv"); if(!b) return;
  if(!gmDeskOn()){ b.innerHTML=""; return; }
  b.innerHTML='<section class="dk-card" id="dk-rv">'+deskRvHtml(parentRvEvents())+'</section>'; deskRvDefiler();
}

// Rendez-vous touché dans une liste (coach, parent) : sa fiche, avec la réponse du parent ou les réponses de l'équipe.
function rdvFiche(id){
  var e=getEvents().find(function(x){ return x.id===id; }); if(!e) return;
  if(e.type==="match"){ openMatchday(id); return; }
  var s=gmSheet(e.titre||eventTypeLabel(e.type)), d=new Date(e.date+"T12:00:00"), c=localStorage.getItem("asmb_profile")==="parent"?parentEnfant():null, b=document.createElement("div");
  b.innerHTML='<div style="font-size:15px;color:var(--txt);line-height:1.5"><span>'+authEsc(e.dateFin&&e.dateFin>e.date?evtPlageFr(e):d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}))+'</span><span data-notr>'+authEsc([""].concat([e.heure,e.lieu].filter(Boolean)).join(" · "))+'</span></div>';
  s.body.appendChild(b);
  var peindre=function(){ var h=c?repBoutonsHtml(e,[c]):""; if(!h) return; var z=document.createElement("div"); z.innerHTML=h; z.addEventListener("click",function(ev){ if(ev.target.closest("button")) s.modal.remove(); }); b.appendChild(z); };
  peindre();
  if(localStorage.getItem("asmb_profile")==="coach"&&repConcerne(e)) s.body.appendChild(gmBtn("Voir les réponses","primary",function(){ s.modal.remove(); repOuvrir(id); }));
}

// ── Menu de gauche sur ordinateur ──
function parentAller(f){ return function(){ stack=["parent-home"]; f(); }; }
var GM_DESK_PARENT=[
  {id:"p-accueil",label:"Accueil",grp:"Mon enfant",ic:"home",scr:["parent-home"],go:function(){ navToParent("home"); }},
  {id:"p-equipe",label:"Équipe",grp:"Mon enfant",ic:"team",scr:["parent-equipe"],go:function(){ navToParent("equipe"); }},
  {id:"p-stats",label:"Statistiques",grp:"Mon enfant",ic:"trophy",scr:["parent-stats"],go:function(){ navToParent("stats"); }},
  {id:"evenement",label:"Événements",grp:"Rendez-vous",ic:"flag",scr:["parent-events"],go:function(){ navToParent("events"); }},
  {id:"planning",label:"Calendrier",grp:"Rendez-vous",ic:"cal",scr:["calendrier"],go:parentAller(function(){ openCalendrier(); })},
  {id:"communaute",label:"Communauté",grp:"Club",ic:"chat",scr:["communaute","chat"],go:function(){ navToParent("communaute"); }},
  {id:"documents",label:"Documents",grp:"Club",ic:"file",scr:[],go:function(){ docsParentsOuvrir(); }},
  {id:"p-annuaire",label:"Annuaire",grp:"Club",ic:"users",scr:["annuaire"],go:parentAller(function(){ openAnnuaire(); })},
  {id:"p-photos",label:"Photos",grp:"Club",ic:"photo",scr:["galerie"],go:parentAller(function(){ openGalerie(); })},
  {id:"p-parametres",label:"Paramètres",grp:"Club",ic:"gear",scr:["parent-params"],go:parentAller(function(){ openParentSettings(); })} // en pied de menu
];
