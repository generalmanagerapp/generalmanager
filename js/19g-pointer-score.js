
/* General Manager © 2026 (generalmanagerapp). Tous droits réservés. Code source protégé : toute copie, modification ou republication est interdite sans autorisation écrite (voir LICENSE et les CGU). */
/* ===== 19g-pointer-score.js — Jour de match du coach, téléphone : on glisse vers la gauche pour pointer et tenir le score =====
   Volet 1 : le match (js/19e). Volet 2 : le score (+1, +2, +3) et un appui par joueur. Idée d'Ahmed, 02/01/2027.
   Le score reste un brouillon sur ce téléphone (gm_score_<match>) jusqu'à « Enregistrer le score final » : c'est là que les
   familles le voient. Les présences partent toutes seules, groupées, 0,8 s après le dernier appui. Ordinateur : pas de volets. */
var COACH_VOLET=0, COACH_PTS={}, COACH_PTS_T=null, COACH_PTS_ID="", COACH_SALE=false;

function coachVolets(e,contenu){
  var z=document.createElement("div"); z.className="jmv"; if(COACH_PTS_ID!==e.id){ coachPointerEnvoyer(); COACH_PTS_ID=e.id; COACH_VOLET=0; }
  z.innerHTML='<div class="jmv-t"><button type="button">Match</button><button type="button">Pointer et score</button></div><div class="gm3-volets"><div class="gm3-volet"></div><div class="gm3-volet"></div></div>';
  var piste=z.lastChild, v=piste.children, t=z.firstChild.children;
  contenu.forEach(function(x){ v[0].appendChild(x); }); v[1].innerHTML=coachPointageHtml(e);
  var haut=function(){ var h=v[COACH_VOLET].offsetHeight; if(h) piste.style.height=h+"px"; };
  var voir=function(i){ COACH_VOLET=i; [0,1].forEach(function(k){ t[k].setAttribute("aria-pressed",String(k===i)); v[k].inert=k!==i; }); var ec=document.getElementById("scr-coach-equipe"); if(ec) ec.classList.toggle("jm-pointer",i===1); haut(); };
  var aller=function(i,doux){ var x=(document.documentElement.dir==="rtl"?-1:1)*i*piste.clientWidth; if(piste.scrollTo) piste.scrollTo({left:x,behavior:doux&&!matchMedia("(prefers-reduced-motion:reduce)").matches?"smooth":"instant"}); else piste.scrollLeft=x; };
  [0,1].forEach(function(k){ t[k].onclick=function(){ voir(k); aller(k,true); }; });
  var fin=null;
  piste.addEventListener("scroll",function(){
    var i=Math.round(Math.abs(piste.scrollLeft)/(piste.clientWidth||1)); clearTimeout(fin);
    fin=setTimeout(function(){ if(i!==COACH_VOLET) voir(i); if(i===0&&COACH_SALE){ COACH_SALE=false; coachPointerEnvoyer(); coachMaj(); } },90);
  },{passive:true});
  z._aller=function(i){ voir(i); aller(i,true); };
  setTimeout(function(){ voir(COACH_VOLET); aller(COACH_VOLET,false); if(window.ResizeObserver){ var o=new ResizeObserver(haut); o.observe(v[0]); o.observe(v[1]); } },0);
  return z;
}
// Boutons « Pointer », « Score » du volet 1 : ils glissent vers le volet 2 (ordinateur : la fenêtre habituelle).
function coachVersPointer(id,quoi){
  var z=document.querySelector("#scr-coach-equipe .jmv");
  if(z&&z.offsetParent&&z._aller) z._aller(1); else if(quoi==="score") editScore(id); else openPresences(id);
}

// ── Score ──
function scoreCle(id){ return "gm_score_"+id; }
function scoreBrouillon(e){
  try{ var b=JSON.parse(localStorage.getItem(scoreCle(e.id))||"null"); if(b&&isFinite(b.a)&&isFinite(b.b)) return {a:Number(b.a),b:Number(b.b),brouillon:true}; }catch(x){}
  var s=e.score||{}; return {a:Number(s.asmb)||0,b:Number(s.adv)||0};
}
function scorePas(){ return ((window.CURRENT_CLUB&&window.CURRENT_CLUB.sport)||"basket")==="basket"?[1,2,3]:[1]; }
function coachScore(id,qui,n){
  var e=getEvents().find(function(x){ return x.id===id; }); if(!e) return;
  var s=scoreBrouillon(e); s[qui]=Math.max(0,Math.min(999,s[qui]+n));
  try{ localStorage.setItem(scoreCle(id),JSON.stringify({a:s.a,b:s.b})); }catch(x){}
  document.querySelectorAll('.jmp-eq b[data-q="'+qui+'"]').forEach(function(b){ b.textContent=s[qui]; });
}
function coachScoreFinal(id){
  var e=getEvents().find(function(x){ return x.id===id; }); if(!e) return;
  var s=scoreBrouillon(e), fini=coachPhase(e)==="apres"||coachPhase(e)==="termine", txt=s.a+" - "+s.b;
  askConfirm((fini?gmT("Les familles verront ce score :"):gmT("Le match n'est pas fini. Enregistrer quand même ce score final :"))+" "+txt,{title:"Score final",confirmText:"Enregistrer"}).then(function(ok){
    if(!ok) return; try{ localStorage.removeItem(scoreCle(id)); }catch(x){}
    coachPointerEnvoyer(); COACH_VOLET=0; COACH_SALE=false;
    scoreEnregistrer(id,{adversaire:(e.score&&e.score.adversaire)||matchAdversaire(e)||"Adversaire",asmb:s.a,adv:s.b});
  });
}

// ── Pointage ──
function pointageEtat(e,pid){ return COACH_PTS_ID===e.id&&Object.prototype.hasOwnProperty.call(COACH_PTS,pid)?COACH_PTS[pid]:(e.presences||{})[pid]||""; }
function coachPointer(id,pid,etat){
  var e=getEvents().find(function(x){ return x.id===id; }); if(!e) return;
  COACH_PTS[pid]=pointageEtat(e,pid)===etat?"":etat; COACH_SALE=true; coachPointagePeindre(e);
  clearTimeout(COACH_PTS_T); COACH_PTS_T=setTimeout(coachPointerEnvoyer,800);
}
function coachPointerTous(id){
  var e=getEvents().find(function(x){ return x.id===id; }); if(!e) return;
  coachConvoques(e).forEach(function(p){ if(!pointageEtat(e,p)&&repStatut(repDe(id,p))!=="absent") COACH_PTS[p]="present"; });
  COACH_SALE=true; coachPointagePeindre(e); clearTimeout(COACH_PTS_T); COACH_PTS_T=setTimeout(coachPointerEnvoyer,800);
}
function coachPointerEnvoyer(){
  clearTimeout(COACH_PTS_T); var k=Object.keys(COACH_PTS); if(!k.length||!COACH_PTS_ID) return;
  var evs=getEvents(), e=evs.find(function(x){ return x.id===COACH_PTS_ID; }), pts=COACH_PTS; COACH_PTS={}; if(!e) return;
  e.presences=presencesFusion(e.presences,k.map(function(p){ return {pid:p,state:pts[p],touche:true}; }));
  saveEvents(evs);
}
function coachPointagePeindre(e){
  document.querySelectorAll(".jmp-l[data-p]").forEach(function(l){ var st=pointageEtat(e,l.getAttribute("data-p")); l.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed",String(b.getAttribute("data-s")===st)); }); });
  var n=coachConvoques(e).filter(function(p){ var s=pointageEtat(e,p); return s==="present"||s==="retard"; }).length;
  document.querySelectorAll(".jmp-n").forEach(function(x){ x.textContent=n+" / "+coachConvoques(e).length; });
}
var JMP_IC={present:'<path d="m5 12.5 4.5 4.5L19 7.5"/>',retard:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',absent:'<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>'};
function coachPointageHtml(e){
  var s=scoreBrouillon(e), id=gmJs(e.id), adv=(e.score&&e.score.adversaire)||matchAdversaire(e);
  var eq=function(q,nom,val){ return '<div class="jmp-eq"><span'+(nom?' data-notr':'')+'>'+(nom?authEsc(nom):(q==="a"?"Nous":"Adversaire"))+'</span><b data-notr data-q="'+q+'">'+val+'</b><div>'+scorePas().map(function(n){ return '<button type="button" data-notr onclick="coachScore(\''+id+'\',\''+q+'\','+n+')">+'+n+'</button>'; }).join("")+'<button type="button" class="moins" aria-label="Enlever un point" data-notr onclick="coachScore(\''+id+'\',\''+q+'\',-1)">−1</button></div></div>'; };
  var l=coachConvoques(e).map(function(p){ return {id:p,nom:repNom(p),r:repStatut(repDe(e.id,p))}; }).sort(function(a,b){ return a.nom.localeCompare(b.nom); });
  var n=l.filter(function(x){ var t=pointageEtat(e,x.id); return t==="present"||t==="retard"; }).length;
  return '<div class="jmp-score"><div class="jmp-eqs">'+eq("a","",s.a)+eq("b",adv,s.b)+'</div><button type="button" class="jmp-ok" onclick="coachScoreFinal(\''+id+'\')">Enregistrer le score final</button></div>'+
    '<div class="jmp-liste"><div class="jmp-t"><b><span>Joueurs arrivés</span> <span class="jmp-n" data-notr>'+n+' / '+l.length+'</span></b>'+(l.length?'<button type="button" onclick="coachPointerTous(\''+id+'\')">Tous présents</button>':'')+'</div>'+
    (l.map(function(x){
      var st=pointageEtat(e,x.id);
      return '<div class="jmp-l" data-p="'+authEsc(x.id)+'"><div><b data-notr>'+authEsc(x.nom)+'</b>'+(x.r==="absent"?'<small>A répondu absent</small>':'')+'</div>'+
        [["present","Présent"],["retard","Retard"],["absent","Absent"]].map(function(b){ return '<button type="button" class="pr-b '+b[0]+'" data-s="'+b[0]+'" aria-label="'+b[1]+'" aria-pressed="'+(st===b[0])+'" onclick="coachPointer(\''+id+'\',\''+gmJs(x.id)+'\',\''+b[0]+'\')"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+JMP_IC[b[0]]+'</svg></button>'; }).join("")+'</div>';
    }).join("")||'<div class="coach-rdv-s">La convocation n\'est pas encore faite.</div>')+'</div>';
}
if(typeof document!=="undefined"&&document.addEventListener){ document.addEventListener("visibilitychange",function(){ if(document.hidden) coachPointerEnvoyer(); }); if(window.addEventListener) window.addEventListener("pagehide",coachPointerEnvoyer); }
