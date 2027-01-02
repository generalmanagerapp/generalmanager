/* General Manager © 2026 (generalmanagerapp). Tous droits réservés. Code source protégé : toute copie, modification ou republication est interdite sans autorisation écrite (voir LICENSE et les CGU). */
/* ===== 19e-jour-match-coach.js — Accueil du coach le jour du match =====
   Tout l'écran passe en mode match et suit l'heure (coachPhase) :
     avant   → jusqu'à l'heure de RDV : qui vient, qui n'a pas répondu
     place   → du RDV à la fin : pointer les présents
     apres   → match fini, score à saisir
     termine → score saisi, jusqu'à minuit
   Classique et ordinateur : coachJourMatch() dans #coach-presence-summary. Moderne : coachJourMatchHaut() dans l'en-tête (gm3Coach). */

// Match du jour de l'équipe : celui qui n'est pas terminé d'abord, sinon celui sans score, sinon le dernier.
function coachMatchJour(team){
  var l=team?getEvents().filter(function(e){ return e.type==="match"&&!e.cancelled&&e.statut!=="attente"&&e.date===gmAuj()&&gmEquipeEst(e.equipe,team.name); }).sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); }):[];
  return l.find(function(e){ return !gmRdvFini(e)&&!matchIssue(e); })||l.find(function(e){ return !matchIssue(e); })||l[l.length-1]||null;
}
function hmMinutes(t){ var m=/(\d{1,2})\s*[h:]\s*(\d{0,2})/i.exec(String(t||"")); return m?Number(m[1])*60+Number(m[2]||0):null; }
function coachPhase(e,maintenant){
  if(matchIssue(e)) return "termine";
  var d=maintenant||new Date(), rdv=rdvTimeFor(e), deb=hmMinutes(rdv?rdv.txt:e.heure);
  if(gmRdvFini(e,d)) return "apres";
  return deb!=null&&d.getHours()*60+d.getMinutes()>=deb?"place":"avant";
}
function coachConvoques(e){ return repAttendus(e).map(String); }
function coachPointes(e){ var p=e.presences||{}; return coachConvoques(e).filter(function(id){ return p[id]==="present"||p[id]==="retard"; }).length; }
function coachDans(e){
  var rdv=rdvTimeFor(e), m=hmMinutes(rdv?rdv.txt:e.heure), d=new Date(), r=m==null?0:m-d.getHours()*60-d.getMinutes(); if(r<=0) return "";
  return r<60?r+" min":Math.floor(r/60)+" h"+(r%60?" "+(r%60<10?"0":"")+r%60:"");
}
// Ce que dit l'écran selon la phase : titre, grand chiffre, phrase, bouton principal.
function coachMatchInfos(e){
  var ph=coachPhase(e), rdv=rdvTimeFor(e), n=coachConvoques(e).length, sans=repBilan(e).sans.length, conv=(e.convocations||[]).length, id="('"+gmJs(e.id)+"')", s=e.score||{}, i=matchIssue(e), dans=coachDans(e);
  if(ph==="avant") return {ph:ph,petit:"Match aujourd'hui",gros:rdv?rdv.txt:(e.heure||"?"),texte:'<span>RDV sur place</span>'+(dans?' <span>dans</span> <b data-notr data-dans dir="ltr">'+dans+'</b>':''),
    bouton:!conv?["Faire la convocation","showConvocation"+id]:sans?["Relancer les sans réponse","coachRelancer"+id,sans]:["Voir le match","openMatchday"+id]};
  if(ph==="place") return {ph:ph,petit:"Joueurs arrivés",gros:coachPointes(e)+" / "+n,texte:'<span>Début du match</span> <b data-notr>'+authEsc(e.heure||"?")+'</b>',bouton:["Pointer les présents","coachVersPointer"+id]};
  if(ph==="apres") return {ph:ph,petit:"Match terminé",gros:"? - ?",texte:"<span>Le score n'est pas encore saisi</span>",bouton:["Saisir le score","coachVersPointer"+id.replace(")",",'score')")]};
  return {ph:ph,petit:i==="v"?"Victoire":i==="d"?"Défaite":"Match nul",gros:s.asmb+" - "+s.adv,texte:'<span data-notr>'+authEsc(s.adversaire||"")+'</span>',bouton:Object.keys(e.presences||{}).length?["Voir le match","openMatchday"+id]:["Pointer les présents","openPresences"+id]};
}
function coachMatchGestes(e,ph){
  var id="('"+gmJs(e.id)+"')", adr=matchAdresse(e);
  return [["presences","Présences","coachVersPointer"+id],["convocation","Convoquer","showConvocation"+id],
    ph==="avant"&&adr?["iti","Itinéraire","coachItineraire"+id]:["score","Score","coachVersPointer"+id.replace(")",",'score')")],["message","Message","plusMessage()"]];
}
function coachItineraire(id){ var e=getEvents().find(function(x){ return x.id===id; }); if(e) window.open(matchItineraire(e),"_blank","noopener"); }
// Joueurs convoqués : arrivé / pas arrivé une fois pointé, sinon leur réponse. Ceux qui posent question d'abord.
function coachLignes(e){
  var ph=coachPhase(e), pt=e.presences||{}, rang={sans:0,absent:1,present:2};
  return coachConvoques(e).map(function(pid){
    var st=pt[pid], r=repStatut(repDe(e.id,pid)), k=st?(st==="absent"?"absent":"present"):(r||"sans");
    var t=st?(st==="absent"?"Pas là":st==="retard"?"Retard":"Arrivé(e)"):r==="present"?"Présent(e)":r==="absent"?"Absent(e)":"Sans réponse";
    return {id:pid,nom:repNom(pid),k:k,t:t,o:ph!=="avant"&&!st&&r!=="absent"?0:rang[k]};
  }).sort(function(a,b){ return a.o-b.o||a.nom.localeCompare(b.nom); });
}
function coachLignesHtml(e){
  return coachLignes(e).map(function(x){ return '<button type="button" class="jmc-ligne" onclick="ficheRapideOuvrir(\''+gmJs(x.id)+'\')"><span data-notr>'+authEsc(x.nom)+'</span><em class="coach-rep '+x.k+'">'+x.t+'</em></button>'; }).join("");
}
function coachNb(e){
  var n={present:0,absent:0,sans:0}; coachLignes(e).forEach(function(x){ n[x.k]++; }); // mêmes chiffres que la liste (pointage, sinon réponse)
  return [["ok",n.present,"Présents"],["non",n.absent,"Absents"],["att",n.sans,"Sans réponse"]];
}

// ── Classique et ordinateur ──
function coachJourMatch(e){
  var x=coachMatchInfos(e), l=coachLignesHtml(e);
  return '<div class="jmc jmc-'+x.ph+'"><div class="jmc-haut"><div class="jmc-petit">'+x.petit+'</div><div class="jmc-gros" data-notr>'+authEsc(x.gros)+'</div><div class="jmc-texte">'+x.texte+'</div>'+
      '<div class="jmc-titre" data-notr>'+authEsc(e.titre||"")+'</div><div class="jmc-lieu" data-notr>'+authEsc([e.heure,e.lieu].filter(Boolean).join(" · "))+'</div></div>'+
    '<div class="jmc-corps"><button type="button" class="jmc-main" onclick="'+x.bouton[1]+'"><span>'+x.bouton[0]+'</span>'+(x.bouton[2]?' <b data-notr>('+x.bouton[2]+')</b>':'')+'</button>'+
      '<div class="coach-gestes">'+coachMatchGestes(e,x.ph).map(function(g){ return '<button type="button" onclick="'+g[2]+'">'+gm3Svg({presences:"presences",convocation:"convocation",iti:"drapeau",score:"coupe",message:"message"}[g[0]])+'<span>'+g[1]+'</span></button>'; }).join("")+'</div></div></div>'+
    '<div class="jmc-liste"><div class="jmc-lt"><b>Convoqués</b>'+(l?coachNb(e).map(function(n){ return '<span class="'+n[0]+'"><b data-notr>'+n[1]+'</b> <small>'+n[2]+'</small></span>'; }).join(""):"")+'</div>'+(l||'<div class="coach-rdv-s">La convocation n\'est pas encore faite.</div>')+'</div>';
}
// ── Moderne : grand chiffre, bande d'infos, bouton plein, gestes ronds, liste sans cadres ──
function coachJourMatchHaut(e){
  var x=coachMatchInfos(e), h=gm3Hero("<span>"+x.petit+"</span>",x.gros,x.texte+'<br><b data-notr>'+authEsc(e.titre||"")+'</b>'); h.classList.add("jm3","jm3-auj");
  function bloc(c,html){ var d=document.createElement("div"); d.className=c; d.innerHTML=html; return d; }
  var g=gm3Gestes(coachMatchGestes(e,x.ph).map(function(y){ return {id:y[0]==="score"?"coupe":y[0],ic:{iti:"drapeau",score:"coupe"}[y[0]],label:y[1],go:function(){ coachMatchGeste(y[0],e.id); }}; }));
  var l=[h,bloc("jm3-main",'<button type="button" onclick="'+x.bouton[1]+'"><span>'+x.bouton[0]+'</span>'+(x.bouton[2]?' <b data-notr>('+x.bouton[2]+')</b>':'')+'</button>'),g,
    bloc("jm3-infos",[["Début du match",e.heure||"?"]].concat(e.lieu?[["Lieu",e.lieu]]:[]).map(function(i){ return '<div><small>'+i[0]+'</small><b data-notr>'+authEsc(i[1])+'</b></div>'; }).join(""))];
  var lignes=coachLignesHtml(e);
  if(lignes) l.push(bloc("jm3-liste",'<div class="jmc-lt"><b>Convoqués</b>'+coachNb(e).map(function(n){ return '<span class="'+n[0]+'"><b data-notr>'+n[1]+'</b> <small>'+n[2]+'</small></span>'; }).join("")+'</div>'+lignes));
  var tous=bloc("jm3-tous",'<button type="button"><span>Toute l\'équipe</span><i aria-hidden="true">›</i></button>');
  tous.firstChild.onclick=function(){ document.getElementById("scr-coach-equipe").classList.toggle("coach-jm-tous"); }; l.push(tous);
  return [coachVolets(e,l)];
}
function coachMatchGeste(k,id){ if(k==="presences") coachVersPointer(id); else if(k==="convocation") showConvocation(id); else if(k==="iti") coachItineraire(id); else if(k==="score") coachVersPointer(id,"score"); else plusMessage(); }

// L'écran suit l'heure : le décompte se met à jour, et tout se redessine quand on change de phase.
var COACH_PHASE="";
function coachMaj(){ var s=document.getElementById("scr-coach-equipe"); if(s&&s.classList.contains("on")) buildCoachEquipe(); }
function coachHorloge(){
  var s=document.getElementById("scr-coach-equipe"); if(!s||!s.classList.contains("on")||document.hidden) return;
  var e=coachMatchJour(getTeams().find(function(t){ return t.id===getCoachTeam(); })), cle=e?e.id+coachPhase(e):"";
  if(cle!==COACH_PHASE){ buildCoachEquipe(); return; }
  if(e) s.querySelectorAll("[data-dans]").forEach(function(x){ x.textContent=coachDans(e); });
}
if(typeof document!=="undefined"&&document.addEventListener){ setInterval(coachHorloge,30000); document.addEventListener("visibilitychange",coachHorloge); }
