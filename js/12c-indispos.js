/* ===== 12c-indispos.js — Indisponibilités des coachs et responsables =====
   Chacun (coach, dirigeant) déclare ses absences : à des dates précises ou chaque semaine (certains jours,
   sur une période). Le dirigeant peut aussi les saisir pour quelqu'un d'autre.
   Stockage : clubs/{id}/indispos/{id} = {uid, nom, debut, fin, jours:[0-6], eq:[id d'équipe], par, creeLe}
   (vu par tout le staff, SANS motif) et clubs/{id}/indispos_motifs/{id} = {uid, motif} (vu seulement par
   la personne et les dirigeants : le motif peut être personnel).
   Sert à : un badge sur la carte du planning quand le coach de l'équipe est absent, et les lignes
   « À faire / À surveiller » du dirigeant (absents de la semaine, séances touchées). Jamais bloquant. */

var IND_ECOUTE=null, IND_ECOUTE_M=null, IND_CLUB="";
var IND_JOURS=["lun.","mar.","mer.","jeu.","ven.","sam.","dim."];   // index 0 = lundi ; getDay() : 0 = dimanche
function indRoles(){ return (window.ASMB_USER&&window.ASMB_USER.roles)||[]; }
function indStaff(){ var r=indRoles(); return r.indexOf("dirigeant")>=0||r.indexOf("coach")>=0; }
function indDirigeant(){ return indRoles().indexOf("dirigeant")>=0; }
function indMoi(){ return (window.ASMB_USER&&window.ASMB_USER.uid)||""; }
function indNomMoi(){
  var u=window.ASMB_USER||{}, n=((u.prenom||"")+" "+(u.nom||"")).trim();
  return n||u.email||"Moi";
}
function indLire(cle){ try{ return JSON.parse(localStorage.getItem(cle)||"null"); }catch(e){ return null; } }
function indEcrire(cle,val){
  var s=JSON.stringify(val);
  if(localStorage.getItem(cle)===s) return false;
  localStorage.setItem(cle,s); return true;
}
// Écoute en direct (une fois par club). Le motif : le dirigeant lit tout, un coach seulement les siens (règles Firestore).
function indEcouter(){
  if(!window.fbReady||!window.fbOnSnapshot||!window.fbDb||!window.CURRENT_CLUB_ID||!window.ASMB_USER||!indStaff()) return;
  if(IND_CLUB!==window.CURRENT_CLUB_ID){
    try{ if(IND_ECOUTE) IND_ECOUTE(); }catch(e){} try{ if(IND_ECOUTE_M) IND_ECOUTE_M(); }catch(e){}
    IND_ECOUTE=null; IND_ECOUTE_M=null; IND_CLUB=window.CURRENT_CLUB_ID;
  }
  var rafraichir=function(){ if(typeof refreshCurrentScreen==="function") refreshCurrentScreen(); };
  if(!IND_ECOUTE){
    try{
      IND_ECOUTE=window.fbOnSnapshot(window.fbCollection(window.fbDb,"indispos"),function(snap){
        var l=[]; snap.forEach(function(d){ var v=d.data()||{}; if(v.uid&&v.debut&&v.fin) l.push({id:d.id,uid:String(v.uid),nom:String(v.nom||""),debut:String(v.debut),fin:String(v.fin),jours:Array.isArray(v.jours)?v.jours.map(Number):[],eq:Array.isArray(v.eq)?v.eq.map(String):[]}); });
        if(indEcrire("gm_indispos_"+IND_CLUB,l)) rafraichir();
      },function(){ IND_ECOUTE=null; });
    }catch(e){ IND_ECOUTE=null; }
  }
  if(!IND_ECOUTE_M){
    try{
      var col=window.fbCollection(window.fbDb,"indispos_motifs");
      var q=indDirigeant()?col:window.fbQuery(col,window.fbWhere("uid","==",indMoi()));
      IND_ECOUTE_M=window.fbOnSnapshot(q,function(snap){
        var m={}; snap.forEach(function(d){ var v=d.data()||{}; if(v.motif) m[d.id]=String(v.motif); });
        if(indEcrire("gm_indispos_m_"+IND_CLUB,m)) rafraichir();
      },function(){ IND_ECOUTE_M=null; });
    }catch(e){ IND_ECOUTE_M=null; }
  }
}
function getIndispos(){ indEcouter(); return indLire("gm_indispos_"+(window.CURRENT_CLUB_ID||""))||[]; }
function getIndisposMotifs(){ return indLire("gm_indispos_m_"+(window.CURRENT_CLUB_ID||""))||{}; }

// ── Calcul pur ───────────────────────────────────────────────────────
function indJourSemaine(date){ var d=new Date(String(date)+"T12:00:00"); return (d.getDay()+6)%7; }   // 0 = lundi
// Cette indisponibilité couvre-t-elle ce jour (AAAA-MM-JJ) ?
function indCouvre(i,date){
  if(!i||!date||String(date)<i.debut||String(date)>i.fin) return false;
  return !(i.jours&&i.jours.length)||i.jours.indexOf(indJourSemaine(date))>=0;
}
function indCourt(date){ try{ return new Date(date+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"short"}); }catch(e){ return date; } }
function indLibelle(i){
  if(i.jours&&i.jours.length){
    var j=i.jours.slice().sort(function(a,b){return a-b;}).map(function(n){return IND_JOURS[n];}).join(", ");
    return "Chaque "+j+" · du "+indCourt(i.debut)+" au "+indCourt(i.fin);
  }
  return i.debut===i.fin?"Le "+indCourt(i.debut):"Du "+indCourt(i.debut)+" au "+indCourt(i.fin);
}
function indAbsentsLe(date,liste){ return (liste||getIndispos()).filter(function(i){ return indCouvre(i,date); }); }
function indEquipeDe(e,teams){
  var nom=(typeof eqproNorm==="function"?eqproNorm:function(s){return String(s||"").toLowerCase().trim();})(e&&e.equipe);
  if(!nom) return null;
  var n=(teams||getTeams()).filter(function(t){ return (typeof eqproNorm==="function"?eqproNorm:function(s){return String(s||"").toLowerCase().trim();})(t.name)===nom; });
  return n[0]||null;
}
// Coachs de l'équipe de ce rendez-vous qui sont indisponibles ce jour-là : [{nom}]
function indAbsentsEvenement(e,liste,teams){
  if(!e||!e.date||e.cancelled||e.statut==="annule") return [];
  var t=indEquipeDe(e,teams); if(!t) return [];
  var vus={}, r=[];
  indAbsentsLe(e.date,liste).forEach(function(i){
    if(i.eq.indexOf(String(t.id))<0||vus[i.uid]) return;
    vus[i.uid]=1; r.push({nom:i.nom});
  });
  return r;
}
function indBadge(e){
  if(!indStaff()) return "";
  var a=indAbsentsEvenement(e); if(!a.length) return "";
  return '<div style="margin-top:6px;font-size:11px;font-weight:700;color:#b45309;background:rgba(180,83,9,.1);border-radius:8px;padding:5px 8px;display:inline-block">Indisponible : '+authEsc(a.map(function(x){return x.nom;}).join(", "))+'</div>';
}
// Lignes « À faire » du dirigeant : [couleur, texte, bouton, action]
function indAlertesAFaire(){
  var t=[]; if(!indDirigeant()) return t;
  var liste=getIndispos(); if(!liste.length) return t;
  var auj=new Date(), jours=[];
  for(var k=0;k<14;k++){ var d=new Date(auj.getFullYear(),auj.getMonth(),auj.getDate()+k); jours.push(d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2)); }
  var teams=getTeams();
  getEvents().filter(function(e){ return e.date>=jours[0]&&e.date<=jours[13]; }).sort(function(a,b){ return String(a.date).localeCompare(String(b.date)); }).forEach(function(e){
    var a=indAbsentsEvenement(e,liste,teams);
    if(a.length&&t.length<3) t.push(["#b45309","Indisponible "+indCourt(e.date)+" · "+(e.titre||eventTypeLabel(e.type))+" : "+a.map(function(x){return x.nom;}).join(", "),"Voir","plOuvrirPlanning()"]);
  });
  var sem={}, ds=jours.slice(0,7);
  liste.forEach(function(i){ if(ds.some(function(d){ return indCouvre(i,d); })) sem[i.uid]=i.nom; });
  var noms=Object.keys(sem).map(function(u){return sem[u];});
  if(noms.length) t.push(["#64748b","Absents cette semaine : "+noms.join(", "),"Détail","indOuvrir()"]);
  return t;
}

// ── Écrans ───────────────────────────────────────────────────────────
function indIdNouveau(){ return "i"+Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
function indBloque(){
  if(typeof isLimite==="function"&&isLimite()){ askAlert("Accès limité : les indisponibilités sont en consultation seule."); return true; }
  return false;
}
function indSupprimer(i,refaire){
  askConfirm("Supprimer cette indisponibilité ?").then(function(ok){
    if(!ok) return;
    var m=getIndisposMotifs();
    var p=[window.fbDeleteDoc(window.fbDoc(window.fbDb,"indispos",i.id))];
    if(m[i.id]) p.push(window.fbDeleteDoc(window.fbDoc(window.fbDb,"indispos_motifs",i.id)));
    Promise.all(p).then(function(){ refaire(); }).catch(function(e){ askAlert("Suppression impossible ("+((e&&e.code)||"réseau")+")."); });
  });
}
function indLigne(i,motifs,peutSupprimer,refaire){
  var l=document.createElement("div"); l.style.cssText="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--bdr)";
  var t=document.createElement("div"); t.style.cssText="flex:1;min-width:0";
  var a=document.createElement("div"); a.style.cssText="font-size:13px;font-weight:700;color:var(--txt)"; a.setAttribute("data-notr",""); a.textContent=i.nom;
  var b=document.createElement("div"); b.style.cssText="font-size:12px;color:var(--mut);margin-top:2px"; b.textContent=indLibelle(i);
  t.appendChild(a); t.appendChild(b);
  if(motifs[i.id]){ var m=document.createElement("div"); m.style.cssText="font-size:12px;color:var(--txt2);margin-top:2px"; m.setAttribute("data-notr",""); m.textContent=motifs[i.id]; t.appendChild(m); }
  l.appendChild(t);
  if(peutSupprimer){
    var x=document.createElement("button"); x.type="button"; x.textContent="Supprimer";
    x.style.cssText="flex:none;font-size:11px;font-weight:700;border:1px solid var(--bdr);border-radius:10px;padding:6px 10px;background:var(--card);color:var(--red,#c0392b);cursor:pointer";
    x.addEventListener("click",function(){ indSupprimer(i,refaire); }); l.appendChild(x);
  }
  return l;
}
function indOuvrir(){
  if(!indStaff()){ return; }
  var s=gmSheet("Indisponibilités"), b=s.body;
  function dessiner(){
    b.innerHTML="";
    var liste=getIndispos().filter(function(i){ return i.fin>=indAujourdhui(); }).sort(function(x,y){ return x.debut.localeCompare(y.debut); });
    var motifs=getIndisposMotifs(), dir=indDirigeant(), moi=indMoi();
    var bt=gmBtn("+ Ajouter une indisponibilité","primary",function(){ if(indBloque()) return; indAjouter(function(){ dessiner(); }); });
    bt.style.cssText+=";width:100%;margin-bottom:12px"; b.appendChild(bt);
    var mes=liste.filter(function(i){ return i.uid===moi; }), autres=liste.filter(function(i){ return i.uid!==moi; });
    var h1=document.createElement("div"); h1.style.cssText="font-size:13px;font-weight:800;margin:4px 0"; h1.textContent="Mes indisponibilités"; b.appendChild(h1);
    if(!mes.length){ var v=document.createElement("div"); v.style.cssText="font-size:12px;color:var(--mut);padding:6px 0"; v.textContent="Aucune pour l'instant."; b.appendChild(v); }
    mes.forEach(function(i){ b.appendChild(indLigne(i,motifs,true,dessiner)); });
    var h2=document.createElement("div"); h2.style.cssText="font-size:13px;font-weight:800;margin:16px 0 4px"; h2.textContent=dir?"Le reste du staff":"Les autres coachs"; b.appendChild(h2);
    var note=document.createElement("div"); note.style.cssText="font-size:11.5px;color:var(--mut);margin-bottom:4px;line-height:1.4";
    note.textContent=dir?"Vous voyez aussi les motifs. Les autres coachs voient seulement les dates.":"Vous voyez les dates, pas les motifs : ils restent entre la personne et les dirigeants.";
    b.appendChild(note);
    if(!autres.length){ var v2=document.createElement("div"); v2.style.cssText="font-size:12px;color:var(--mut);padding:6px 0"; v2.textContent="Personne d'autre n'est indisponible."; b.appendChild(v2); }
    autres.forEach(function(i){ b.appendChild(indLigne(i,motifs,dir,dessiner)); });
  }
  dessiner();
}
function indAujourdhui(){ var d=new Date(); return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
function indFinSaison(){
  var s=(typeof getCurrentSeason==="function"?getCurrentSeason():"")||"", m=String(s).match(/(\d{4})\D+(\d{4})/);
  return (m?m[2]:String(new Date().getFullYear()+1))+"-06-30";
}
// Formulaire. Le dirigeant peut choisir une autre personne du staff (liste lue dans users du club).
function indAjouter(apres){
  var s=gmSheet("Nouvelle indisponibilité"), b=s.body;
  var cibles=[{uid:indMoi(),nom:indNomMoi(),eq:(window.ASMB_USER&&window.ASMB_USER.linkedTeamIds)||[]}];
  var etat={cible:0,mode:"dates",jours:[],debut:indAujourdhui(),fin:indAujourdhui(),motif:""};
  function champ(lib,el){ var w=document.createElement("div"); w.style.cssText="margin-bottom:12px"; var l=document.createElement("div"); l.style.cssText="font-size:12px;font-weight:700;color:var(--mut);margin-bottom:4px"; l.textContent=lib; w.appendChild(l); w.appendChild(el); return w; }
  function dessiner(){
    b.innerHTML="";
    if(indDirigeant()&&cibles.length>1){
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
        if(o[0]==="semaine"&&etat.fin===etat.debut) etat.fin=indFinSaison();
        if(o[0]==="dates"&&etat.fin>etat.debut&&etat.fin===indFinSaison()) etat.fin=etat.debut;
        dessiner();
      });
      r.appendChild(bt);
    });
    b.appendChild(r);
    if(etat.mode==="semaine"){
      var jr=document.createElement("div"); jr.style.cssText="display:flex;gap:6px;flex-wrap:wrap";
      IND_JOURS.forEach(function(nom,n){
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
    var mo=document.createElement("input"); mo.className="form-input"; mo.style.width="100%"; mo.maxLength=120; mo.value=etat.motif;
    mo.placeholder="Facultatif";
    mo.addEventListener("input",function(){ etat.motif=mo.value; });
    b.appendChild(champ("Motif (vu seulement par la personne et les dirigeants)",mo));
    var ok=gmBtn("Enregistrer","primary",function(){
      var c=cibles[etat.cible]||cibles[0], debut=etat.debut, fin=etat.fin||etat.debut;
      if(!debut){ askAlert("Choisissez une date de début."); return; }
      if(fin<debut){ askAlert("La date de fin est avant le début."); return; }
      if(etat.mode==="semaine"&&!etat.jours.length){ askAlert("Choisissez au moins un jour."); return; }
      var id=indIdNouveau(), motif=String(etat.motif||"").trim().slice(0,120);
      var data={uid:c.uid,nom:String(c.nom).slice(0,60),debut:debut,fin:fin,jours:etat.mode==="semaine"?etat.jours.slice().sort(function(x,y){return x-y;}):[],eq:(c.eq||[]).map(String).slice(0,12),par:indMoi(),creeLe:Date.now()};
      window.fbSetDoc(window.fbDoc(window.fbDb,"indispos",id),data).then(function(){
        return motif?window.fbSetDoc(window.fbDoc(window.fbDb,"indispos_motifs",id),{uid:c.uid,motif:motif}):null;
      }).then(function(){ s.modal.remove(); showToast("Indisponibilité enregistrée"); if(apres) apres(); })
        .catch(function(e){ askAlert("Enregistrement impossible ("+((e&&e.code)||"réseau")+")."); });
    });
    ok.style.cssText+=";width:100%;margin-top:6px"; b.appendChild(ok);
  }
  dessiner();
  // Dirigeant : la liste du staff vient des comptes du club.
  if(indDirigeant()&&window.fbGetDocs&&window.fbQuery){
    window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"users"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID))).then(function(snap){
      snap.forEach(function(d){
        var v=d.data()||{}, r=v.roles||[];
        if(d.id===indMoi()||(r.indexOf("coach")<0&&r.indexOf("dirigeant")<0)) return;
        var nom=((v.prenom||"")+" "+(v.nom||"")).trim()||v.email||"Sans nom";
        cibles.push({uid:d.id,nom:nom,eq:v.linkedTeamIds||[]});
      });
      if(document.body.contains(b)) dessiner();
    }).catch(function(){});
  }
}
// Paramètres › Mes indisponibilités
function indResume(){
  var moi=indMoi(), n=getIndispos().filter(function(i){ return i.uid===moi&&i.fin>=indAujourdhui(); }).length;
  return n?n+" indisponibilité"+(n>1?"s":"")+" à venir":"Aucune indisponibilité à venir";
}
function indPeindreParams(){ var el=document.getElementById("ind-resume"); if(el) el.textContent=indResume(); }
