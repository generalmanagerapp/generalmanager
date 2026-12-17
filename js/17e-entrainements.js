/* ===== 17e-entrainements.js — Pôle Entraînements (1.73.0) =====
   Carte « Entraînements » de l'accueil : les séances (événements type "entrainement")
   sortent de la liste Événements. Vue cette semaine / à venir / passés, filtre par équipe,
   et sur chaque séance : présences, modifier, annuler (staff). Les matchs, eux, vivent
   dans Compétition (fiche « Jour de match » avec les mêmes actions). */
var ENT_ETAT={vue:"semaine",equipe:""};

function entAujourdhui(dec){
  var d=new Date(); d.setDate(d.getDate()+(dec||0));
  return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
}
// Séances visibles, filtrées par vue et équipe (le coach ne voit que la sienne).
function entListe(){
  var evs=(typeof getVisibleEvents==="function"?getVisibleEvents():getEvents()).filter(function(e){ return e&&e.type==="entrainement"&&e.date; });
  if(localStorage.getItem("asmb_profile")==="coach"&&typeof getCoachTeam==="function"){
    var t=getTeams().find(function(x){ return x.id===getCoachTeam(); });
    if(t) evs=evs.filter(function(e){ return String(e.equipe||"").toUpperCase().indexOf(t.name.toUpperCase())>=0; });
  }
  if(ENT_ETAT.equipe) evs=evs.filter(function(e){ return String(e.equipe||"").split(",").map(function(x){ return x.trim(); }).indexOf(ENT_ETAT.equipe)>=0; });
  var auj=entAujourdhui(0), fin=entAujourdhui(6);
  if(ENT_ETAT.vue==="semaine") evs=evs.filter(function(e){ return e.date>=auj&&e.date<=fin; });
  else if(ENT_ETAT.vue==="avenir") evs=evs.filter(function(e){ return e.date>=auj; });
  else evs=evs.filter(function(e){ return e.date<auj; });
  evs.sort(function(a,b){ var k=(a.date+(a.heure||""))>(b.date+(b.heure||""))?1:-1; return ENT_ETAT.vue==="passes"?-k:k; });
  return ENT_ETAT.vue==="passes"?evs.slice(0,60):evs;
}
function entDateTxt(e){
  var d=new Date(e.date+"T12:00:00");
  return d.toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short"})+(e.heure?" · "+e.heure:"");
}
function entChoisir(cle,val){ ENT_ETAT[cle]=val; entRendre(); }

function entRendre(){
  var el=document.getElementById("entrainement-content"); if(!el) return;
  var staff=(typeof isStaffUser!=="function")||isStaffUser();
  var liste=entListe();
  var cnt=document.getElementById("entrainement-count");
  if(cnt) cnt.textContent=liste.length+" séance"+(liste.length>1?"s":"");
  var puce=function(v,lib){
    var on=ENT_ETAT.vue===v;
    return '<button type="button" class="ent-vue" data-vue="'+v+'" onclick="entChoisir(\'vue\',\''+v+'\')" style="padding:7px 14px;border-radius:20px;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0;border:1.5px solid '+(on?"var(--dkg)":"var(--bdr)")+';background:'+(on?"var(--dkg)":"var(--card)")+';color:'+(on?"#fff":"var(--mut)")+'">'+lib+'</button>';
  };
  var coach=localStorage.getItem("asmb_profile")==="coach";
  var opts='<option value="">Toutes les équipes</option>'+getTeams().map(function(t){ return '<option value="'+authEsc(t.name)+'"'+(ENT_ETAT.equipe===t.name?" selected":"")+'>'+authEsc(t.name)+'</option>'; }).join("");
  var h='<div id="ent-barre" style="padding:12px 12px 8px;display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--bdr)">'+
    (staff?'<button type="button" id="ent-btn-creneau" onclick="showAddCreneau()" style="padding:7px 14px;border-radius:20px;background:var(--dkg);border:1.5px solid var(--dkg);color:#fff;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0">+ Créneau</button>':'')+
    puce("semaine","Cette semaine")+puce("avenir","À venir")+puce("passes","Passés")+'</div>'+
    (coach?'':'<div style="padding:8px 12px 0"><select id="ent-equipe" class="form-select" aria-label="Équipe" onchange="entChoisir(\'equipe\',this.value)">'+opts+'</select></div>')+
    '<div id="ent-liste" style="padding:8px 0 90px">';
  if(!liste.length){
    h+=(typeof gmVide==="function")?gmVide({icone:"agenda",titre:ENT_ETAT.vue==="passes"?"Aucune séance passée":"Aucun entraînement prévu",texte:"Les créneaux d'entraînement de chaque équipe apparaissent ici, avec l'appel des présences.",bouton:staff?{label:"Ajouter un créneau",action:"showAddCreneau()"}:null}):'<div class="empty-state">Aucun entraînement</div>';
  }
  var jour="";
  liste.forEach(function(e){
    if(e.date!==jour){
      jour=e.date;
      var d=new Date(e.date+"T12:00:00");
      h+='<div class="sec" style="padding-top:10px">'+authEsc(d.toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}))+'</div>';
    }
    var nb=e.presences?Object.keys(e.presences).length:0;
    var btn='padding:6px 12px;border-radius:20px;font-size:11px;font-weight:700;border:none;cursor:pointer;margin:8px 6px 0 0;';
    h+='<div class="event-card ent-carte"'+(e.cancelled?' style="opacity:.6"':'')+'>'+
      '<div style="display:flex;align-items:center;gap:8px;margin-bottom:3px"><span style="font-size:11px;color:var(--mut)">'+authEsc(e.heure||"")+'</span>'+
      (e.cancelled?'<span style="font-size:10px;font-weight:700;padding:2px 8px;border-radius:20px;background:rgba(192,57,43,.12);color:var(--red)">Annulé</span>':'')+'</div>'+
      '<div style="font-size:14px;font-weight:800;color:var(--txt)"><span data-noic>'+authEsc(e.equipe||e.titre||"")+'</span></div>'+
      (e.lieu?'<div style="font-size:11px;color:var(--mut);margin-top:2px"><span data-noic>'+authEsc(e.lieu)+'</span></div>':'')+
      (staff&&!e.cancelled?'<div>'+
        '<button type="button" onclick="openPresences(\''+gmJs(e.id)+'\')" style="'+btn+'background:color-mix(in srgb, var(--ltg) 14%, transparent);color:var(--ltg)">✓ Présences'+(nb?" ("+nb+")":"")+'</button>'+
        '<button type="button" onclick="editEventDateTime(\''+gmJs(e.id)+'\')" style="'+btn+'background:var(--bdr);color:var(--mut)">Modifier</button>'+
        '<button type="button" onclick="cancelEvent(\''+gmJs(e.id)+'\')" style="'+btn+'background:rgba(192,57,43,.1);color:var(--red)">Annuler</button>'+
      '</div>':'')+
    '</div>';
  });
  el.innerHTML=h+'</div>';
}

// Appelé à chaque changement des événements (buildRealEventsList) : rafraîchit ce qui est à l'écran.
function entRendreSiVisible(){
  var s=document.getElementById("scr-pole-entrainement");
  if(s&&s.classList.contains("on")) entRendre();
  var md=document.getElementById("scr-matchday");
  if(md&&md.classList.contains("on")&&window.__gmMatchdayId){
    var ev=getEvents().find(function(e){ return e.id===window.__gmMatchdayId; });
    if(!ev){ window.__gmMatchdayId=null; if(typeof goBack==="function") goBack(); }
    else if(typeof buildMatchday==="function") buildMatchday(ev.id);
  }
  var cp=document.getElementById("scr-pole-competition");
  if(cp&&cp.classList.contains("on")&&typeof compRendre==="function") compRendre();
}
