/* General Manager © 2026 (generalmanagerapp). Tous droits réservés. Code source protégé : toute copie, modification ou republication est interdite sans autorisation écrite (voir LICENSE et les CGU). */
/* ===== 19d-accueil-joueur.js — Accueil du joueur, liste de ses présences et des matchs de son équipe =====
   Ordinateur : pas de version à part (décision d'Ahmed, 01/01/2027). Mineur : pas de facture, c'est pour ses parents ; il garde sa carte et sa licence. */

function joueurMajeur(p){ return !!((window.ASMB_USER&&window.ASMB_USER.majeur)||(p&&p.naissance&&ficheAge(p.naissance)>=18)); }
// Il peut jouer en Équipe 1 et en Équipe 2 ; sans équipe : celle de sa catégorie.
function joueurEquipes(p){
  var l=getTeamsForPlayer(p.id); if(l.length) return l;
  var t=getTeams().find(function(x){ return x.cat===p.cat; }); return t?[t]:[];
}
function joueurDesEquipes(e,equipes){ return !!e.equipe&&equipes.some(function(t){ return gmEquipeEst(e.equipe,t.name); }); }

// ── Présences de la saison : entraînements pointés, du plus récent au plus ancien. Une absence prévenue ne compte pas dans le taux. ──
function presenceSaison(pid,equipes){
  var l=getEvents().filter(function(e){ return e.type==="entrainement"&&!e.cancelled&&e.date<=gmAuj()&&e.presences&&e.presences[pid]&&joueurDesEquipes(e,equipes); })
    .sort(function(a,b){ return gmRdvCle(b).localeCompare(gmRdvCle(a)); })
    .map(function(e){ var v=assidValeur(e,pid); return {e:e,st:e.presences[pid]==="retard"?"retard":v===1?"present":v===0?"absent":"excuse"}; });
  var venu=l.filter(function(x){ return x.st==="present"||x.st==="retard"; }).length, compte=l.filter(function(x){ return x.st!=="excuse"; }).length;
  return {liste:l,total:compte,present:venu,pct:compte?Math.round(venu*100/compte):null};
}
function matchsSaison(equipes){
  var l=getEvents().filter(function(e){ return e.type==="match"&&!e.cancelled&&e.statut!=="attente"&&joueurDesEquipes(e,equipes); });
  return {joues:l.filter(function(e){ return gmRdvFini(e); }).sort(function(a,b){ return gmRdvCle(b).localeCompare(gmRdvCle(a)); }),
    avenir:l.filter(function(e){ return !gmRdvFini(e); }).sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); })};
}
function matchIssue(e){ var s=e.score; if(!s||s.asmb==null||s.adv==null) return ""; return Number(s.asmb)>Number(s.adv)?"v":Number(s.asmb)<Number(s.adv)?"d":"n"; }

// Fenêtre de liste : chiffres en haut, onglets, lignes rangées par mois.
function listeSaison(titre,chiffres,onglets){
  var s=gmSheet(titre), tete=document.createElement("div"), barre=document.createElement("div"), corps=document.createElement("div");
  tete.className="parent-bilan"; tete.classList.add("ls-tete"); tete.innerHTML=chiffres.map(function(x){ return '<div><b data-notr>'+x[0]+'</b><small>'+x[1]+'</small></div>'; }).join("");
  barre.className="ls-onglets"; corps.className="ls-corps";
  function montrer(i){
    [].forEach.call(barre.children,function(b,k){ b.classList.toggle("on",k===i); b.setAttribute("aria-pressed",String(k===i)); });
    var o=onglets[i], mois=[];
    o.lignes.forEach(function(x){ var d=mois[mois.length-1], c=x.date.slice(0,7); if(!d||d.c!==c) mois.push(d={c:c,l:[]}); d.l.push(x); });
    // Un bloc par mois : le premier ouvert, les autres se déplient.
    corps.innerHTML=mois.length?mois.map(function(m,k){
      var nom=new Date(m.c+"-15T12:00:00").toLocaleDateString("fr-FR",{month:"long",year:"numeric"});
      return '<details class="ls-bloc"'+(k?'':' open')+'><summary><span>'+authEsc(nom)+'</span>'+(o.resume?'<small data-notr>'+authEsc(o.resume(m.l))+'</small>':'')+'<b data-notr>'+m.l.length+'</b><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></summary>'+m.l.map(function(x){ return x.html; }).join("")+'</details>';
    }).join(""):'<div class="empty-state"><div style="font-size:13px;color:var(--txt2)">'+o.vide+'</div></div>';
  }
  onglets.forEach(function(o,i){ var b=document.createElement("button"); b.type="button"; b.innerHTML='<span>'+o.nom+'</span> <b data-notr>'+o.lignes.length+'</b>'; b.onclick=function(){ montrer(i); }; barre.appendChild(b); });
  s.body.appendChild(tete); s.body.appendChild(barre); s.body.appendChild(corps); montrer(0);
}
function listePresences(p,equipes){
  var r=presenceSaison(String(p.id),equipes), lib={present:"Présent(e)",retard:"En retard",absent:"Absent(e)",excuse:"Absence prévenue"}, cl={present:"present",retard:"sans",absent:"absent",excuse:"sans"};
  var l=r.liste.map(function(x){
    return {st:x.st,date:x.e.date,html:'<div class="ls-ligne"><div><b data-notr>'+authEsc(plJourCourt(x.e.date))+'</b><small data-notr>'+authEsc([x.e.heure,equipes.length>1?x.e.equipe:x.e.lieu].filter(Boolean).join(" · "))+'</small></div><span class="coach-rep '+cl[x.st]+'">'+lib[x.st]+'</span></div>'};
  });
  var venu=function(x){ return x.st==="present"||x.st==="retard"; };
  listeSaison("Présence aux entraînements",[[r.pct==null?"—":r.pct+" %","Assiduité"],[r.present,"Présences"],[l.length-r.present,"Absences"]],
    [{nom:"Tous",resume:function(x){ return x.filter(venu).length+" / "+x.length; },lignes:l,vide:"Aucun entraînement pointé pour le moment"},{nom:"Présent",lignes:l.filter(venu),vide:"Aucune présence pour le moment"},{nom:"Absent",lignes:l.filter(function(x){ return !venu(x); }),vide:"Aucune absence, bravo !"}]);
}
function listeMatchs(p,equipes){
  var m=matchsSaison(equipes), nb={v:0,d:0,n:0}; m.joues.forEach(function(e){ var i=matchIssue(e); if(i) nb[i]++; });
  function ligne(e,joue){
    var i=joue?matchIssue(e):"", pris=!joue&&p&&(e.convocations||[]).map(String).indexOf(String(p.id))>=0;
    return {date:e.date,i:i,html:'<div class="ls-ligne">'+(joue?'<span class="comp-vd'+(i?' comp-'+i:'')+'" data-notr>'+(i?{v:"V",d:"D",n:"N"}[i]:"?")+'</span>':'')+
      '<div><b data-notr>'+authEsc(joue&&e.score&&e.score.adversaire?e.score.adversaire:(e.titre||"Match"))+'</b><small data-notr>'+authEsc([plJourCourt(e.date),e.heure,joue?"":e.lieu].filter(Boolean).join(" · "))+'</small></div>'+
      (i?'<b class="ls-score" data-notr>'+authEsc(e.score.asmb+" - "+e.score.adv)+'</b>':joue?'<small class="ls-attente">Score à venir</small>':pris?'<span class="coach-rep present">Convoqué(e)</span>':'')+'</div>'};
  }
  listeSaison("Matchs de l'équipe",[[m.joues.length,m.joues.length>1?"Matchs joués":"Match joué"],[nb.v,nb.v>1?"Victoires":"Victoire"],[nb.d,nb.d>1?"Défaites":"Défaite"]].concat(nb.n?[[nb.n,nb.n>1?"Nuls":"Nul"]]:[]),
    [{nom:"Joués",resume:function(l){ var v=l.filter(function(x){ return x.i==="v"; }).length, d=l.filter(function(x){ return x.i==="d"; }).length; return v||d?v+" V · "+d+" D":""; },lignes:m.joues.map(function(e){ return ligne(e,true); }),vide:"Aucun match joué pour le moment"},{nom:"À venir",lignes:m.avenir.map(function(e){ return ligne(e,false); }),vide:"Aucun match à venir"}]);
}
function joueurPresences(){ var p=GM3.joueur; if(p) listePresences(p,joueurEquipes(p)); }
function joueurMatchs(){ var p=GM3.joueur; if(p) listeMatchs(p,joueurEquipes(p)); }

// ── Jour de match (et la veille) : heure de RDV et adresse. Joueur et parent. Classique et ordinateur : une carte ; Moderne : le haut de l'écran (matchHaut). ──
function matchAdresse(e){ var l=String(e.lieu||"").trim(); return /^(ext[ée]rieur|domicile|ext\.?|dom\.?)$/i.test(l)?"":l; }
function jourDeMatch(equipes){
  var l=matchsSaison(equipes).avenir.filter(function(e){ return e.date===gmAuj()||e.date===gmAuj(1); }); return l[0]||null;
}
function matchPris(e,p){ var c=(e.convocations||[]).map(String); return !c.length||c.indexOf(String(p.id))>=0; }
function matchPasPris(p){ return localStorage.getItem("asmb_profile")==="joueur"?"Tu n'es pas convoqué(e) pour ce match.":"Votre enfant n'est pas convoqué pour ce match."; }
function matchItineraire(e){ return "https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(matchAdresse(e)); }
function jourDeMatchHtml(e,p){
  var rdv=rdvTimeFor(e), adr=matchAdresse(e), parent=localStorage.getItem("asmb_profile")==="parent";
  function info(ic,t,v){ return '<div class="jm-info"><span>'+rubSvg(ic,20)+'</span><div><small>'+t+'</small><b data-notr>'+authEsc(v)+'</b></div></div>'; }
  return '<div class="jm-carte'+(e.date===gmAuj()?' jm-auj':'')+'"><div class="jm-tete"><div class="jm-p">'+(e.date===gmAuj()?"Match aujourd'hui":"Match demain")+'</div><div class="coach-rdv-t"><span data-noic>'+authEsc(e.titre||"Match")+'</span></div>'+
    (matchPris(e,p)?'':'<div class="coach-rdv-s">'+matchPasPris(p)+'</div>')+'</div>'+
    (rdv?info("chrono","RDV sur place",rdv.txt):'')+info("ball","Début du match",e.heure||"?")+(e.lieu?info("flag","Lieu",e.lieu):'')+
    '<div class="parent-outils">'+(adr?'<a href="'+authEsc(matchItineraire(e))+'" target="_blank" rel="noopener">Itinéraire</a>':'')+(e.date===gmAuj()?'<button type="button" onclick="openMatchday(\''+gmJs(e.id)+'\')">Voir le match</button>':'')+
      (parent?'<button type="button" onclick="shareCovoiturage(\''+gmJs(e.id)+'\')">Covoiturage</button>':'')+'</div>'+
    repBoutonsHtml(e,[p])+'</div>';
}
// Moderne : l'heure de RDV en grand, les gestes ronds, la réponse en pastilles pleines.
function matchHaut(e,p,petit){
  var rdv=rdvTimeFor(e), jour=e.date===gmAuj()?"Match aujourd'hui":"Match demain", parent=localStorage.getItem("asmb_profile")==="parent", adr=matchAdresse(e);
  var h=gm3Hero((petit?petit+" · ":"")+'<span>'+jour+'</span>',rdv?rdv.txt:(e.heure||"?"),(rdv?'<span>RDV sur place</span><br>':'')+'<b data-notr>'+authEsc(e.titre||"Match")+'</b>'+(matchPris(e,p)?'':'<br><span>'+matchPasPris(p)+'</span>'));
  h.classList.add("jm3"); if(e.date===gmAuj()) h.classList.add("jm3-auj"); // fond orange et noir de tout l'écran (css/gm3.css)
  var z=document.createElement("div"); z.className="jm3-infos";
  z.innerHTML='<div><small>Début du match</small><b data-notr>'+authEsc(e.heure||"?")+'</b></div>'+(e.lieu?'<div><small>Lieu</small><b data-notr>'+authEsc(e.lieu)+'</b></div>':'');
  var g=[]; if(adr) g.push({id:"iti",ic:"drapeau",label:"Itinéraire",go:function(){ window.open(matchItineraire(e),"_blank","noopener"); }});
  if(e.date===gmAuj()) g.push({id:"voir",ic:"coupe",label:"Voir le match",go:function(){ openMatchday(e.id); }});
  if(parent) g.push({id:"covoit",ic:"users",label:"Covoiturage",go:function(){ shareCovoiturage(e.id); }});
  var l=[h,z], rep=repBoutonsHtml(e,[p]);
  if(rep){ var d=document.createElement("div"); d.className="parent-rep-haut"; d.classList.add("jm3-rep"); d.innerHTML=rep; l.push(d); }
  if(g.length) l.push(gm3Gestes(g));
  return l;
}

function buildJoueurScreen(player){
  var el=document.getElementById("joueur-content"), compte=localStorage.getItem("asmb_profile")==="joueur";
  if(!el.children.length) el.innerHTML=loadingHtml();
  fetchEventsFromCloud().then(function(events){
    var equipes=joueurEquipes(player), majeur=joueurMajeur(player); GM3.joueur=player;
    var html='<div style="text-align:center;margin-bottom:24px;position:relative">'+
      (compte?'':'<button onclick="openJoueurSettings()" aria-label="Paramètres" style="position:absolute;top:0;right:0;width:44px;height:44px;border-radius:50%;background:var(--bdr);border:none;cursor:pointer;color:var(--txt);display:flex;align-items:center;justify-content:center">'+rubSvg("gear",20)+'</button>')+
      '<div style="width:56px;height:56px;border-radius:50%;background:var(--dkg);display:flex;align-items:center;justify-content:center;font-size:22px;color:#fff;margin:0 auto 10px;font-weight:800">'+authEsc((player.prenom||" ")[0])+authEsc((player.nom||" ")[0])+'</div>'+
      '<div style="font-size:17px;font-weight:900;color:var(--txt)">'+authEsc(player.prenom)+' '+authEsc(player.nom)+'</div>'+
      '<div style="font-size:13px;color:var(--txt2);margin-top:2px">'+authEsc([player.cat].concat(equipes.map(function(t){ return t.name; })).filter(Boolean).join(" · "))+'</div></div>';

    var match=jourDeMatch(equipes); if(match) html+=jourDeMatchHtml(match,player);
    // Prochain rendez-vous : le joueur répond lui-même Présent / Absent (celui du match ci-dessus n'est pas répété).
    var prochain=equipes.map(getNextEventForTeam).filter(Boolean).filter(function(e){ return !match||e.id!==match.id; }).sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); })[0]||null;
    if(compte&&prochain){
      var quand=prochain.date===gmAuj()?"Aujourd'hui":prochain.date===gmAuj(1)?"Demain":new Date(prochain.date+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
      html+='<div class="coach-rdv joueur-rdv"><div class="coach-rdv-p">Prochain rendez-vous</div><div class="coach-rdv-t"><span data-noic>'+authEsc(prochain.titre||"")+'</span></div>'+
        '<div class="coach-rdv-s"><span>'+authEsc(quand)+'</span><span data-notr>'+authEsc([""].concat([prochain.heure,prochain.lieu].filter(Boolean)).join(" · "))+'</span></div>'+repBoutonsHtml(prochain,[player])+'</div>';
    } else if(!match&&!prochain) html+='<div class="empty-state"><div style="font-size:13px;font-weight:600">Rien de prévu</div></div>';

    // Sa carte (js/06l-carte.js), si sa fiche est rattachée à ce compte. Sa facture : le joueur majeur seulement.
    if(((window.ASMB_USER&&window.ASMB_USER.linkedPlayerIds)||[]).map(String).indexOf(String(player.id))>=0)
      html+='<button type="button" data-ma-carte onclick="carteOuvrir(\''+gmJs(player.id)+'\')" style="width:100%;min-height:48px;padding:13px 14px;margin-bottom:12px;border-radius:var(--rs);background:var(--card);border:1px solid var(--bdr);color:var(--txt);font-size:13px;font-weight:800;cursor:pointer;text-align:start">🪪 Ma carte</button>';
    if(compte&&majeur) html+='<div id="joueur-factures"></div>';
    html+='<div id="joueur-evts"></div>';
    if(compte){
      var r=presenceSaison(String(player.id),equipes), mj=matchsSaison(equipes).joues.length;
      html+='<div class="joueur-bas"><button type="button" class="joueur-ligne" onclick="joueurMatchs()">'+rubSvg("trophy",20)+'<span>Matchs de mon équipe</span><b data-notr>'+mj+'</b><i aria-hidden="true">›</i></button>'+
        '<button type="button" class="joueur-ligne" onclick="joueurPresences()">'+rubSvg("chrono",20)+'<span>Ma présence</span><b data-notr>'+(r.pct==null?"":r.pct+" %")+'</b><i aria-hidden="true">›</i></button>'+
        '<div class="coach-gestes">'+[["openCalendrier()","cal","Calendrier"],["openGalerie()","photo","Photos"],["navToJoueur(\'communaute\')","chat","Message"]].map(function(x){ return '<button type="button" onclick="'+x[0]+'">'+rubSvg(x[1],20)+'<span>'+x[2]+'</span></button>'; }).join("")+'</div></div>';
    }
    el.innerHTML=html;
    if(compte&&majeur) factLicAccueil("joueur-factures",[player]);
    if(typeof famJoueurBloc==="function") famJoueurBloc(player);
    if(typeof gm3Tetes==="function") gm3Tetes();
    if(!compte) joueurPointage(el,player,events);
    if(typeof pclubSuivre==="function") pclubSuivre();
  });
}
// Accès sans compte joueur (reconnu par son numéro) : pointage du jour, et la sortie en bas de page.
function joueurPointage(el,player,events){
  var z=document.createElement("div"); el.appendChild(z);
  events.filter(function(e){ return e.date===gmAuj()&&!e.cancelled&&eventMatchesPlayer(e,player); }).forEach(function(ev){
    checkExistingCheckin(ev.id,player.id).then(function(existing){
      var card=document.createElement("div"), fait=existing&&(existing.status==="present"||existing.status==="absent"); card.className="coach-rdv";
      card.innerHTML='<div class="coach-rdv-t"><span data-noic>'+authEsc(ev.titre)+'</span></div><div class="coach-rdv-s" data-notr>'+authEsc([ev.heure,ev.lieu].filter(Boolean).join(" · "))+'</div><div style="margin-top:12px">'+
        (fait?checkinBadgeHtml(player.id,ev.id,existing.status):ev.type==="match"?checkinButtonsHtml(player.id,ev.id):'<button onclick="signalerAbsence(\''+gmJs(ev.id)+'\')" style="width:100%;min-height:44px;border-radius:var(--rx);background:rgba(192,57,43,.1);color:#C0392B;font-size:13px;font-weight:700;border:none;cursor:pointer">Signaler une absence</button>')+'</div>';
      z.appendChild(card);
    });
  });
  el.insertAdjacentHTML("beforeend",'<button onclick="logoutUser()" style="margin-top:24px;width:100%;min-height:44px;border-radius:var(--rx);background:var(--bdr);color:var(--txt);font-size:13px;font-weight:700;border:none;cursor:pointer">Se déconnecter</button>');
}
