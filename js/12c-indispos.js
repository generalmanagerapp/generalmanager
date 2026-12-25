/* ===== 12c-indispos.js — Indisponibilités des coachs et responsables =====
   Chacun (coach, dirigeant) déclare ses absences : à des dates précises ou chaque semaine (certains jours,
   sur une période). Le dirigeant peut aussi les saisir pour quelqu'un d'autre.
   Stockage : clubs/{id}/indispos/{id} = {uid, nom, debut, fin, jours:[0-6], eq:[id d'équipe], par, creeLe}
   (vu par tout le staff, SANS motif) et clubs/{id}/indispos_motifs/{id} = {uid, motif} (vu seulement par
   la personne et les dirigeants : le motif peut être personnel).
   Sert à : un badge sur la carte du planning quand le coach de l'équipe est absent, et les lignes
   « À faire / À surveiller » du dirigeant (absents de la semaine, séances touchées). Jamais bloquant. */

var INDISP_ECOUTE=null, INDISP_ECOUTE_M=null, INDISP_CLUB="";
var INDISP_JOURS=["lun.","mar.","mer.","jeu.","ven.","sam.","dim."];   // index 0 = lundi ; getDay() : 0 = dimanche
function indispRoles(){ return (window.ASMB_USER&&window.ASMB_USER.roles)||[]; }
// Un coach ou dirigeant passé en vue parent, joueur ou bénévole voit ce que voit ce profil : pas les indisponibilités.
function indispStaff(){
  var vue=(typeof localStorage!=="undefined"&&localStorage.getItem("asmb_profile"))||"";
  if(vue==="parent"||vue==="joueur"||vue==="benevole") return false;
  var r=indispRoles(); return r.indexOf("dirigeant")>=0||r.indexOf("coach")>=0;
}
function indispDirigeant(){ return indispRoles().indexOf("dirigeant")>=0; }
function indispMoi(){ return (window.ASMB_USER&&window.ASMB_USER.uid)||""; }
function indispNomMoi(){
  var u=window.ASMB_USER||{}, n=((u.prenom||"")+" "+(u.nom||"")).trim();
  return n||u.email||"Moi";
}
function indispLire(cle){ try{ return JSON.parse(localStorage.getItem(cle)||"null"); }catch(e){ return null; } }
function indispEcrire(cle,val){
  var s=JSON.stringify(val);
  if(localStorage.getItem(cle)===s) return false;
  localStorage.setItem(cle,s); return true;
}
// Écoute en direct (une fois par club). Le motif : le dirigeant lit tout, un coach seulement les siens (règles Firestore).
function indispEcouter(){
  if(!window.fbReady||!window.fbOnSnapshot||!window.fbDb||!window.CURRENT_CLUB_ID||!window.ASMB_USER||!indispStaff()) return;
  if(INDISP_CLUB!==window.CURRENT_CLUB_ID){
    try{ if(INDISP_ECOUTE) INDISP_ECOUTE(); }catch(e){} try{ if(INDISP_ECOUTE_M) INDISP_ECOUTE_M(); }catch(e){}
    INDISP_ECOUTE=null; INDISP_ECOUTE_M=null; INDISP_CLUB=window.CURRENT_CLUB_ID;
  }
  var rafraichir=function(){ if(typeof refreshCurrentScreen==="function") refreshCurrentScreen(); };
  if(!INDISP_ECOUTE){
    try{
      INDISP_ECOUTE=window.fbOnSnapshot(window.fbCollection(window.fbDb,"indispos"),function(snap){
        var l=[]; snap.forEach(function(d){ var v=d.data()||{}; if(v.uid&&v.debut&&v.fin) l.push({id:d.id,uid:String(v.uid),nom:String(v.nom||""),debut:String(v.debut),fin:String(v.fin),jours:Array.isArray(v.jours)?v.jours.map(Number):[],eq:Array.isArray(v.eq)?v.eq.map(String):[]}); });
        if(indispEcrire("gm_indispos_"+INDISP_CLUB,l)) rafraichir();
      },function(){ INDISP_ECOUTE=null; });
    }catch(e){ INDISP_ECOUTE=null; }
  }
  if(!INDISP_ECOUTE_M){
    try{
      var col=window.fbCollection(window.fbDb,"indispos_motifs");
      var q=indispDirigeant()?col:window.fbQuery(col,window.fbWhere("uid","==",indispMoi()));
      INDISP_ECOUTE_M=window.fbOnSnapshot(q,function(snap){
        var m={}; snap.forEach(function(d){ var v=d.data()||{}; if(v.motif) m[d.id]=String(v.motif); });
        if(indispEcrire("gm_indispos_m_"+INDISP_CLUB,m)) rafraichir();
      },function(){ INDISP_ECOUTE_M=null; });
    }catch(e){ INDISP_ECOUTE_M=null; }
  }
}
function getIndispos(){ indispEcouter(); return indispLire("gm_indispos_"+(window.CURRENT_CLUB_ID||""))||[]; }
function getIndisposMotifs(){ return indispLire("gm_indispos_m_"+(window.CURRENT_CLUB_ID||""))||{}; }

// ── Calcul pur ───────────────────────────────────────────────────────
function indispJourSemaine(date){ var d=new Date(String(date)+"T12:00:00"); return (d.getDay()+6)%7; }   // 0 = lundi
// Cette indisponibilité couvre-t-elle ce jour (AAAA-MM-JJ) ?
function indispCouvre(i,date){
  if(!i||!date||String(date)<i.debut||String(date)>i.fin) return false;
  return !(i.jours&&i.jours.length)||i.jours.indexOf(indispJourSemaine(date))>=0;
}
function indispCourt(date){ try{ return new Date(date+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"short"}); }catch(e){ return date; } }
// Créneaux horaires facultatifs : [{de:"18:00",a:"20:00"}] ; vide = toute la journée
function indispHeureTxt(h){ var m=String(h||"").match(/^(\d{1,2}):(\d{2})$/); return m?(parseInt(m[1],10)+"h"+(m[2]==="00"?"":m[2])):String(h||""); }
function indispCreneauxTxt(i){
  return ((i&&i.creneaux)||[]).map(function(c){ return indispHeureTxt(c.de)+"–"+indispHeureTxt(c.a); }).join(", ");
}
function indispMinutes(h){ var m=String(h||"").trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})?/); return m?parseInt(m[1],10)*60+(m[2]?parseInt(m[2],10):0):null; }   // « 18:30 », « 18h30 », « 18h »
// Cette indisponibilité touche-t-elle ce rendez-vous (durée supposée 2 h) ? Sans créneau ou sans heure : oui.
function indispTouche(i,e){
  var cr=(i&&i.creneaux)||[]; if(!cr.length) return true;
  var h=indispMinutes(e&&e.heure); if(h===null) return true;
  return cr.some(function(c){ var a=indispMinutes(c.de), b=indispMinutes(c.a); return a===null||b===null||(h<b&&h+120>a); });
}
function indispLibelle(i){
  var base=indispLibelleJours(i), c=indispCreneauxTxt(i);
  return c?base+" · "+c:base;
}
function indispLibelleJours(i){
  if(i.jours&&i.jours.length){
    var j=i.jours.slice().sort(function(a,b){return a-b;}).map(function(n){return INDISP_JOURS[n];}).join(", ");
    return "Chaque "+j+" · du "+indispCourt(i.debut)+" au "+indispCourt(i.fin);
  }
  return i.debut===i.fin?"Le "+indispCourt(i.debut):"Du "+indispCourt(i.debut)+" au "+indispCourt(i.fin);
}
function indispAbsentsLe(date,liste){ return (liste||getIndispos()).filter(function(i){ return indispCouvre(i,date); }); }
function indispEquipeDe(e,teams){
  var nom=(typeof eqproNorm==="function"?eqproNorm:function(s){return String(s||"").toLowerCase().trim();})(e&&e.equipe);
  if(!nom) return null;
  var n=(teams||getTeams()).filter(function(t){ return (typeof eqproNorm==="function"?eqproNorm:function(s){return String(s||"").toLowerCase().trim();})(t.name)===nom; });
  return n[0]||null;
}
// Coachs de l'équipe de ce rendez-vous qui sont indisponibles ce jour-là : [{nom}]
function indispAbsentsEvenement(e,liste,teams){
  if(!e||!e.date||e.cancelled||e.statut==="annule") return [];
  var t=indispEquipeDe(e,teams); if(!t) return [];
  var vus={}, r=[];
  indispAbsentsLe(e.date,liste).forEach(function(i){
    if(i.eq.indexOf(String(t.id))<0||vus[i.uid]||!indispTouche(i,e)) return;
    vus[i.uid]=1; r.push({nom:i.nom});
  });
  return r;
}
function indispBadge(e){
  if(!indispStaff()) return "";
  var a=indispAbsentsEvenement(e); if(!a.length) return "";
  return '<div style="margin-top:6px;font-size:11px;font-weight:700;color:#b45309;background:rgba(180,83,9,.1);border-radius:8px;padding:5px 8px;display:inline-block">Indisponible : '+authEsc(a.map(function(x){return x.nom;}).join(", "))+'</div>';
}
// Calendrier : staff indisponible ce jour-là (toutes équipes confondues), sans motif
function indispJourListe(date,liste){
  if(!indispStaff()) return [];
  var teams=getTeams(), vus={}, r=[];
  indispAbsentsLe(date,liste).forEach(function(i){
    var noms=(i.eq||[]).map(function(id){ var t=teams.filter(function(x){return String(x.id)===String(id);})[0]; return t&&t.name; }).filter(Boolean);
    var cle=i.uid+"|"+indispCreneauxTxt(i); if(vus[cle]) return; vus[cle]=1;
    r.push({nom:i.nom,equipes:noms.join(", "),horaires:indispCreneauxTxt(i)});
  });
  return r;
}
function indispJourHtml(date){
  var l=indispJourListe(date); if(!l.length) return "";
  return '<div style="margin:0 0 6px;font-size:11px;font-weight:700;color:#b45309;background:rgba(180,83,9,.1);border-radius:8px;padding:6px 10px">Indisponible : '+
    l.map(function(x){ return '<span data-notr>'+authEsc(x.nom)+'</span>'+(x.equipes?' (<span data-notr>'+authEsc(x.equipes)+'</span>)':'')+(x.horaires?' '+authEsc(x.horaires):''); }).join(", ")+'</div>';
}
// Bouton « Indisponibilité » du calendrier (staff)
// Icônes en trait (pas de police d'icônes dans l'appli)
function indispSvg(k){
  var d={plus:'<path d="M12 5v14M5 12h14"/>',corbeille:'<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',absent:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M9 14l6 5M15 14l-6 5"/>'}[k]||"";
  return '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">'+d+'</svg>';
}
function indispBoutonCalendrier(){
  if(!indispStaff()) return "";
  return '<button type="button" onclick="indispAjouter(function(){ if(typeof buildCalendrier===\'function\') buildCalendrier(); })" class="cat-filter" style="flex:1;display:flex;align-items:center;justify-content:center;gap:6px">'+indispSvg("absent")+'<span>Indisponibilité</span></button>';
}
// Lignes « À faire » du dirigeant : [couleur, texte, bouton, action]
function indispAlertesAFaire(){
  var t=[]; if(!indispDirigeant()) return t;
  var liste=getIndispos(); if(!liste.length) return t;
  var auj=new Date(), jours=[];
  for(var k=0;k<14;k++){ var d=new Date(auj.getFullYear(),auj.getMonth(),auj.getDate()+k); jours.push(d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2)); }
  var teams=getTeams();
  getEvents().filter(function(e){ return e.date>=jours[0]&&e.date<=jours[13]; }).sort(function(a,b){ return String(a.date).localeCompare(String(b.date)); }).forEach(function(e){
    var a=indispAbsentsEvenement(e,liste,teams);
    if(a.length&&t.length<3) t.push(["#b45309","Indisponible "+indispCourt(e.date)+" · "+(e.titre||eventTypeLabel(e.type))+" : "+a.map(function(x){return x.nom;}).join(", "),"Voir","plOuvrirPlanning()"]);
  });
  var sem={}, ds=jours.slice(0,7);
  liste.forEach(function(i){ if(ds.some(function(d){ return indispCouvre(i,d); })) sem[i.uid]=i.nom; });
  var noms=Object.keys(sem).map(function(u){return sem[u];});
  if(noms.length) t.push(["#64748b","Absents cette semaine : "+noms.join(", "),"Détail","indispOuvrir()"]);
  return t;
}

// ── Écrans ───────────────────────────────────────────────────────────
function indispIdNouveau(){ return "i"+Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
function indispBloque(){
  if(typeof isLimite==="function"&&isLimite()){ askAlert("Accès limité : les indisponibilités sont en consultation seule."); return true; }
  return false;
}
function indispSupprimer(i,refaire){
  askConfirm("Supprimer cette indisponibilité ?").then(function(ok){
    if(!ok) return;
    var m=getIndisposMotifs();
    var p=[window.fbDeleteDoc(window.fbDoc(window.fbDb,"indispos",i.id))];
    if(m[i.id]) p.push(window.fbDeleteDoc(window.fbDoc(window.fbDb,"indispos_motifs",i.id)));
    Promise.all(p).then(function(){ refaire(); }).catch(function(e){ askAlert("Suppression impossible ("+((e&&e.code)||"réseau")+")."); });
  });
}
function indispLigne(i,motifs,peutSupprimer,refaire){
  var l=document.createElement("div"); l.style.cssText="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--bdr)";
  var t=document.createElement("div"); t.style.cssText="flex:1;min-width:0";
  var a=document.createElement("div"); a.style.cssText="font-size:13px;font-weight:700;color:var(--txt)"; a.setAttribute("data-notr",""); a.textContent=i.nom;
  var b=document.createElement("div"); b.style.cssText="font-size:12px;color:var(--mut);margin-top:2px"; b.textContent=indispLibelle(i);
  t.appendChild(a); t.appendChild(b);
  if(motifs[i.id]){ var m=document.createElement("div"); m.style.cssText="font-size:12px;color:var(--txt2);margin-top:2px"; m.setAttribute("data-notr",""); m.textContent=motifs[i.id]; t.appendChild(m); }
  l.appendChild(t);
  if(peutSupprimer){
    var x=document.createElement("button"); x.type="button"; x.textContent="Supprimer";
    x.style.cssText="flex:none;font-size:11px;font-weight:700;border:1px solid var(--bdr);border-radius:10px;padding:6px 10px;background:var(--card);color:var(--red,#c0392b);cursor:pointer";
    x.addEventListener("click",function(){ indispSupprimer(i,refaire); }); l.appendChild(x);
  }
  return l;
}
function indispOuvrir(){
  if(!indispStaff()){ return; }
  var s=gmSheet("Indisponibilités"), b=s.body;
  function dessiner(){
    b.innerHTML="";
    var liste=getIndispos().filter(function(i){ return i.fin>=indispAujourdhui(); }).sort(function(x,y){ return x.debut.localeCompare(y.debut); });
    var motifs=getIndisposMotifs(), dir=indispDirigeant(), moi=indispMoi();
    var bt=gmBtn("+ Ajouter une indisponibilité","primary",function(){ if(indispBloque()) return; indispAjouter(function(){ dessiner(); }); });
    bt.style.cssText+=";width:100%;margin-bottom:12px"; b.appendChild(bt);
    var mes=liste.filter(function(i){ return i.uid===moi; }), autres=liste.filter(function(i){ return i.uid!==moi; });
    var h1=document.createElement("div"); h1.style.cssText="font-size:13px;font-weight:800;margin:4px 0"; h1.textContent="Mes indisponibilités"; b.appendChild(h1);
    if(!mes.length){ var v=document.createElement("div"); v.style.cssText="font-size:12px;color:var(--mut);padding:6px 0"; v.textContent="Aucune pour l'instant."; b.appendChild(v); }
    mes.forEach(function(i){ b.appendChild(indispLigne(i,motifs,true,dessiner)); });
    var h2=document.createElement("div"); h2.style.cssText="font-size:13px;font-weight:800;margin:16px 0 4px"; h2.textContent=dir?"Le reste du staff":"Les autres coachs"; b.appendChild(h2);
    var note=document.createElement("div"); note.style.cssText="font-size:11.5px;color:var(--mut);margin-bottom:4px;line-height:1.4";
    note.textContent=dir?"Vous voyez aussi les motifs. Les autres coachs voient seulement les dates.":"Vous voyez les dates, pas les motifs : ils restent entre la personne et les dirigeants.";
    b.appendChild(note);
    if(!autres.length){ var v2=document.createElement("div"); v2.style.cssText="font-size:12px;color:var(--mut);padding:6px 0"; v2.textContent="Personne d'autre n'est indisponible."; b.appendChild(v2); }
    autres.forEach(function(i){ b.appendChild(indispLigne(i,motifs,dir,dessiner)); });
  }
  dessiner();
}
function indispAujourdhui(){ var d=new Date(); return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
function indispFinSaison(){
  var s=(typeof getCurrentSeason==="function"?getCurrentSeason():"")||"", m=String(s).match(/(\d{4})\D+(\d{4})/);
  return (m?m[2]:String(new Date().getFullYear()+1))+"-06-30";
}
// Formulaire. Le dirigeant peut choisir une autre personne du staff (liste lue dans users du club).
function indispAjouter(apres){
  var s=gmSheet("Nouvelle indisponibilité"), b=s.body;
  var cibles=[{uid:indispMoi(),nom:indispNomMoi(),eq:(window.ASMB_USER&&window.ASMB_USER.linkedTeamIds)||[]}];
  var etat={cible:0,mode:"dates",jours:[],debut:indispAujourdhui(),fin:indispAujourdhui(),motif:"",creneaux:[]};
  function champ(lib,el){ var w=document.createElement("div"); w.style.cssText="margin-bottom:12px"; var l=document.createElement("div"); l.style.cssText="font-size:12px;font-weight:700;color:var(--mut);margin-bottom:4px"; l.textContent=lib; w.appendChild(l); w.appendChild(el); return w; }
  function dessiner(){
    b.innerHTML="";
    if(indispDirigeant()&&cibles.length>1){
      var sel=document.createElement("select"); sel.className="form-input"; sel.style.width="100%";
      cibles.forEach(function(c,k){ var o=document.createElement("option"); o.value=k; o.textContent=(k===0?"Moi":c.nom); o.setAttribute("data-notr",""); if(k===etat.cible) o.selected=true; sel.appendChild(o); });
      sel.addEventListener("change",function(){ etat.cible=parseInt(sel.value,10)||0; });
      b.appendChild(champ("Pour",sel));
    }
    var r=document.createElement("div"); r.style.cssText="display:flex;gap:8px;margin-bottom:12px";
    [["dates","Dates précises"],["semaine","Chaque semaine"]].forEach(function(o){
      var on=etat.mode===o[0], bt=document.createElement("button"); bt.type="button"; bt.textContent=o[1];
      bt.style.cssText="flex:1;padding:11px;border-radius:var(--rx);font-weight:800;font-size:12.5px;cursor:pointer;border:1.5px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)");
      bt.addEventListener("click",function(){
        etat.mode=o[0];
        if(o[0]==="semaine"&&etat.fin===etat.debut) etat.fin=indispFinSaison();
        if(o[0]==="dates"&&etat.fin>etat.debut&&etat.fin===indispFinSaison()) etat.fin=etat.debut;
        dessiner();
      });
      r.appendChild(bt);
    });
    b.appendChild(r);
    if(etat.mode==="semaine"){
      var jr=document.createElement("div"); jr.style.cssText="display:flex;gap:6px;flex-wrap:wrap";
      INDISP_JOURS.forEach(function(nom,n){
        var on=etat.jours.indexOf(n)>=0, bt=document.createElement("button"); bt.type="button"; bt.textContent=nom;
        bt.style.cssText="padding:9px 12px;border-radius:20px;font-size:12px;font-weight:700;cursor:pointer;border:1.5px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)");
        bt.addEventListener("click",function(){ var i=etat.jours.indexOf(n); if(i>=0) etat.jours.splice(i,1); else etat.jours.push(n); dessiner(); });
        jr.appendChild(bt);
      });
      b.appendChild(champ("Quels jours",jr));
    }
    var d1=document.createElement("input"); d1.type="date"; d1.className="form-input"; d1.style.width="100%"; d1.value=etat.debut;
    d1.addEventListener("change",function(){ etat.debut=d1.value; if(etat.mode==="dates"&&(!etat.fin||etat.fin<etat.debut)) etat.fin=etat.debut; });
    var d2=document.createElement("input"); d2.type="date"; d2.className="form-input"; d2.style.width="100%"; d2.value=etat.fin;
    d2.addEventListener("change",function(){ etat.fin=d2.value; });
    b.appendChild(champ(etat.mode==="semaine"?"À partir du":"Du",d1)); b.appendChild(champ(etat.mode==="semaine"?"Jusqu'au":"Au",d2));
    var cw=document.createElement("div");
    if(!etat.creneaux.length){ var tj=document.createElement("div"); tj.style.cssText="padding:10px;border-radius:8px;background:var(--bdr);font-size:13px;color:var(--mut);margin-bottom:6px"; tj.textContent="Toute la journée"; cw.appendChild(tj); }
    etat.creneaux.forEach(function(c,k){
      var lg=document.createElement("div"); lg.style.cssText="display:flex;align-items:center;gap:8px;margin-bottom:6px";
      var a=document.createElement("input"); a.type="time"; a.className="form-input"; a.style.cssText="flex:1;min-width:0"; a.value=c.de;
      a.addEventListener("change",function(){ c.de=a.value; });
      var t=document.createElement("span"); t.style.cssText="font-size:12px;color:var(--mut)"; t.textContent="à";
      var z=document.createElement("input"); z.type="time"; z.className="form-input"; z.style.cssText="flex:1;min-width:0"; z.value=c.a;
      z.addEventListener("change",function(){ c.a=z.value; });
      var x=document.createElement("button"); x.type="button"; x.setAttribute("aria-label","Retirer ce créneau"); x.style.cssText="width:36px;height:36px;flex:none;border-radius:8px;border:1px solid var(--bdr);background:var(--card);color:var(--mut);cursor:pointer"; x.style.display="flex"; x.style.alignItems="center"; x.style.justifyContent="center"; x.innerHTML=indispSvg("corbeille");
      x.addEventListener("click",function(){ etat.creneaux.splice(k,1); dessiner(); });
      lg.appendChild(a); lg.appendChild(t); lg.appendChild(z); lg.appendChild(x); cw.appendChild(lg);
    });
    if(etat.creneaux.length<4){
      var pl=document.createElement("button"); pl.type="button"; pl.style.cssText="width:100%;padding:10px;border-radius:var(--rx);border:1.5px dashed var(--bdr);background:var(--card);color:var(--txt);font-size:12.5px;font-weight:700;cursor:pointer;display:flex;align-items:center;justify-content:center;gap:6px";
      pl.innerHTML=indispSvg("plus"); var pt=document.createElement("span"); pt.textContent="Ajouter un créneau horaire"; pl.appendChild(pt);
      pl.addEventListener("click",function(){ etat.creneaux.push(etat.creneaux.length?{de:"20:00",a:"21:00"}:{de:"18:00",a:"20:00"}); dessiner(); });
      cw.appendChild(pl);
    }
    b.appendChild(champ("Horaires",cw));
    var mo=document.createElement("input"); mo.className="form-input"; mo.style.width="100%"; mo.maxLength=120; mo.value=etat.motif;
    mo.placeholder="Facultatif";
    mo.addEventListener("input",function(){ etat.motif=mo.value; });
    b.appendChild(champ("Motif (vu seulement par la personne et les dirigeants)",mo));
    var ok=gmBtn("Enregistrer","primary",function(){
      var c=cibles[etat.cible]||cibles[0], debut=etat.debut, fin=etat.fin||etat.debut;
      if(!debut){ askAlert("Choisissez une date de début."); return; }
      if(fin<debut){ askAlert("La date de fin est avant le début."); return; }
      if(etat.mode==="semaine"&&!etat.jours.length){ askAlert("Choisissez au moins un jour."); return; }
      for(var q=0;q<etat.creneaux.length;q++){ var cq=etat.creneaux[q]; if(!cq.de||!cq.a||cq.a<=cq.de){ askAlert("Un créneau horaire est incomplet : l'heure de fin doit suivre le début."); return; } }
      var id=indispIdNouveau(), motif=String(etat.motif||"").trim().slice(0,120);
      var data={uid:c.uid,nom:String(c.nom).slice(0,60),debut:debut,fin:fin,jours:etat.mode==="semaine"?etat.jours.slice().sort(function(x,y){return x-y;}):[],eq:(c.eq||[]).map(String).slice(0,12),par:indispMoi(),creeLe:Date.now()};
      if(etat.creneaux.length) data.creneaux=etat.creneaux.map(function(x){ return {de:x.de,a:x.a}; });
      window.fbSetDoc(window.fbDoc(window.fbDb,"indispos",id),data).then(function(){
        return motif?window.fbSetDoc(window.fbDoc(window.fbDb,"indispos_motifs",id),{uid:c.uid,motif:motif}):null;
      }).then(function(){ s.modal.remove(); showToast("Indisponibilité enregistrée"); if(apres) apres(); })
        .catch(function(e){ askAlert("Enregistrement impossible ("+((e&&e.code)||"réseau")+")."); });
    });
    ok.style.cssText+=";width:100%;margin-top:6px"; b.appendChild(ok);
  }
  dessiner();
  // Dirigeant : la liste du staff vient des comptes du club.
  if(indispDirigeant()&&window.fbGetDocs&&window.fbQuery){
    window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"users"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID))).then(function(snap){
      snap.forEach(function(d){
        var v=d.data()||{}, r=v.roles||[];
        if(d.id===indispMoi()||(r.indexOf("coach")<0&&r.indexOf("dirigeant")<0)) return;
        var nom=((v.prenom||"")+" "+(v.nom||"")).trim()||v.email||"Sans nom";
        cibles.push({uid:d.id,nom:nom,eq:v.linkedTeamIds||[]});
      });
      if(document.body.contains(b)) dessiner();
    }).catch(function(){});
  }
}
// Paramètres › Mes indisponibilités
function indispResume(){
  var moi=indispMoi(), n=getIndispos().filter(function(i){ return i.uid===moi&&i.fin>=indispAujourdhui(); }).length;
  return n?n+" indisponibilité"+(n>1?"s":"")+" à venir":"Aucune indisponibilité à venir";
}
function indispPeindreParams(){ var el=document.getElementById("ind-resume"); if(el) el.textContent=indispResume(); }
