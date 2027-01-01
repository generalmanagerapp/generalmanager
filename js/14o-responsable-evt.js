/* ===== 14o-responsable-evt.js — Responsable d'un événement (stage…) =====
 * Le dirigeant / directeur technique désigne, dans la fiche de l'événement, un compte du staff
 * (`ev.responsableUid`, `ev.responsableNom`). Ce responsable gère les inscriptions (liste, validation)
 * ou les délègue (code bénévole d'entrée). Sur son accueil, un bandeau l'envoie vers l'écran des
 * entrées (`evtEntree`) et la liste des inscrits (`evtTableau`) le jour J puis chaque jour jusqu'à
 * la fin de l'événement. Les accès restent ceux des règles Firestore (staff = dirigeant ou coach).
 */
var respUsers=null, respChoix=[];

// Responsables d'un événement. `responsableUid` reste le premier : si une appli pas encore à jour
// l'a changé, la liste `responsables` est périmée et c'est lui qui compte. Fonction pure.
function respUids(e){
  if(!e||!e.responsableUid) return [];
  var l=e.responsables;
  return Array.isArray(l)&&l[0]===e.responsableUid?l:[e.responsableUid];
}

// Inscriptions complètes (contacts, argent, dossiers, réglages) : le dirigeant seul. Les règles Firestore
// l'imposent ; les autres lisent la copie « noms et présences » (evt_presences).
function evtEstDirigeant(){
  var u=window.ASMB_USER||{};
  return (u.roles||[]).indexOf("dirigeant")>=0||(typeof isSuperAdmin==="function"&&isSuperAdmin());
}
function evtAccesInscr(){ return evtEstDirigeant(); }
// Codes bénévoles de l'entrée : le dirigeant ou la secrétaire.
function evtPeutCodes(){
  var u=window.ASMB_USER||{}, r=u.roles||[];
  return evtEstDirigeant()||(u.titre==="secretaire"&&(r.indexOf("bureau")>=0||r.indexOf("coach")>=0));
}
// Responsable : allergies et numéro d'urgence des inscrits (billet → fiche).
function evtLireSante(eid){
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"evt_sante"),window.fbWhere("eventId","==",String(eid))))
    .then(function(sn){ var o={}; sn.forEach(function(d){ o[d.id]=d.data(); }); return o; }).catch(function(){ return {}; });
}
// Pointer les entrées : le dirigeant et les responsables de l'événement.
function evtAccesEntrees(e){
  var u=window.ASMB_USER||{};
  return evtEstDirigeant()||(!!e&&!!u.uid&&respUids(e).indexOf(u.uid)>=0);
}
function evtLireInscrits(eid){
  var coll=evtEstDirigeant()?"evt_inscrits":"evt_presences";
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,coll),window.fbWhere("eventId","==",String(eid))));
}
// Billets créés avant la copie « noms et présences » : le dirigeant la complète, une fois par appareil.
function evtPresencesRattraper(){
  var cle="gm_presences_"+(window.CURRENT_CLUB_ID||"");
  if(window.GM_DEMO||window.SUPPORT_MODE||!window.CURRENT_CLUB_ID||!window.fbGetDocs||!window.fbSetDoc) return;
  if(((window.ASMB_USER&&window.ASMB_USER.roles)||[]).indexOf("dirigeant")<0||localStorage.getItem(cle)) return;
  localStorage.setItem(cle,"1");
  window.fbGetDocs(window.fbCollection(window.fbDb,"evt_inscrits")).then(function(sn){
    var t=[]; sn.forEach(function(d){ var p=evtPresenceDe(d.data()); if(p) t.push(window.fbSetDoc(window.fbDoc(window.fbDb,"evt_presences",d.id),p)); });
    return window.fbGetDocs(window.fbCollection(window.fbDb,"evt_dossiers")).then(function(dos){
      dos.forEach(function(d){
        var x=d.data(), s=x.sante;
        if(x.eventId&&s&&(s.allergies||s.urgenceTel)) t.push(window.fbSetDoc(window.fbDoc(window.fbDb,"evt_sante",d.id),
          {eventId:String(x.eventId),allergies:String(s.allergies||""),urgenceNom:String(s.urgenceNom||""),urgenceTel:String(s.urgenceTel||"")}));
      });
      return Promise.all(t);
    });
  }).catch(function(){ localStorage.removeItem(cle); });
}
// Même contenu que functions/evt-presences.js (test : tests/metier/responsable-evt.test.js). Fonction pure.
function evtPresenceDe(x){
  if(!x||!x.eventId) return null;
  var d={eventId:String(x.eventId),prenom:String(x.prenom||""),nom:String(x.nom||""),statut:String(x.statut||"inscrit"),present:x.present||false};
  if(x.cat) d.cat=String(x.cat);
  if(x.genre) d.genre=String(x.genre);
  if(x.naissance) d.annee=String(x.naissance).slice(0,4);
  if(Array.isArray(x.jours)) d.jours=x.jours;
  if(x.presentJ) d.presentJ=x.presentJ;
  if(x.playerId) d.playerId=String(x.playerId);
  if(/ext/i.test(String(x.tarifNom||""))) d.ext=true;
  return d;
}

function respJourLocal(){ var d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }

// Événements dont je suis responsable et qui sont en cours (du jour J à la dernière date). Fonction pure.
function respMesEvenements(events, uid, auj){
  if(!uid) return [];
  return (events||[]).filter(function(e){
    return respUids(e).indexOf(uid)>=0&&e.date&&e.statut!=="annule"&&auj>=e.date&&auj<=(e.dateFin&&e.dateFin>=e.date?e.dateFin:e.date);
  }).sort(function(a,b){ return String(a.date).localeCompare(String(b.date)); });
}

// Choix dans le formulaire d'événement (comptes dirigeant/coach du club) : menu déroulant à plusieurs choix (js/09h).
function respNom(u){ return ((u.prenom||"")+" "+(u.nom||"")).trim()||u.email||u._uid; }
function respRemplirChoix(uids){
  respChoix=(uids||[]).slice();
  respPeindreChoix();
  if(respUsers!==null||!window.fbGetDocs||!window.fbDb||!window.CURRENT_CLUB_ID) return;
  respUsers=[];
  gmComptesClub().then(function(snap){
    var a=[]; snap.forEach(function(d){ var v=d.data(); v._uid=gmUidDoc(d); if((v.roles||[]).some(function(r){return r==="dirigeant"||r==="coach";})) a.push(v); });
    respUsers=a.sort(function(x,y){ return ((x.prenom||"")+(x.nom||"")).localeCompare((y.prenom||"")+(y.nom||"")); });
    respPeindreChoix();
  }).catch(function(){ respUsers=null; });
}
function respPeindreChoix(){
  var box=document.getElementById("ev-responsables"); if(!box) return;
  var l=(respUsers||[]).slice();
  respChoix.forEach(function(uid){ if(!l.some(function(u){return u._uid===uid;})) l.push({_uid:uid,prenom:"(compte introuvable)",nom:""}); });
  gmListe(box,{multi:true,vide:"Aucun responsable",valeurs:respChoix,
    options:l.map(function(u){ return {v:u._uid,nom:respNom(u),rond:true,notr:true,sous:(u.roles||[]).indexOf("dirigeant")>=0?"Dirigeant":(u.roles||[]).indexOf("coach")>=0?"Coach":""}; }),
    change:function(v){ respChoix=v; }});
}
function respLireChoix(){
  if(!document.getElementById("ev-responsables")||!evtEstDirigeant()) return {uid:undefined};
  // Jamais l'e-mail dans l'événement (lu par tout le club) : un nom, ou « Responsable ».
  var noms=respChoix.map(function(uid){
    var u=(respUsers||[]).filter(function(x){return x._uid===uid;})[0], t=u?respNom(u):"";
    return !t||/@/.test(t)||t===uid?"Responsable":t;
  });
  return {uid:respChoix[0]||"", nom:noms.join(", "), uids:respChoix.slice()};
}

// Bandeau d'accueil : à poser devant le bloc repéré (même principe que benBandeau).
function respBandeau(refId,marge){
  var ref=document.getElementById(refId); if(!ref||!ref.parentNode) return;
  var id="resp-"+refId, box=document.getElementById(id);
  var uid=window.ASMB_USER&&window.ASMB_USER.uid;
  var ms=(typeof getEvents==="function")?respMesEvenements(getEvents(),uid,respJourLocal()):[];
  if(!ms.length){ if(box) box.remove(); return; }
  if(!box){ box=document.createElement("div"); box.id=id; if(!portalUrgent(refId,box)) ref.parentNode.insertBefore(box,ref); }
  box.style.cssText="margin:"+(marge||"0 0 14px")+";padding:14px 16px;border-radius:var(--rs);background:color-mix(in srgb, var(--dkg) 10%, var(--card));border:1.5px solid var(--dkg)";
  box.innerHTML='<div style="font-size:11px;font-weight:900;letter-spacing:.8px;text-transform:uppercase;color:var(--dkg);margin-bottom:6px">🎟️ Vous êtes responsable</div>'+
    ms.map(function(e){
      var eid=gmJs(e.id), insc=!!e.inscr;
      return '<div style="margin-top:8px"><div style="font-size:15px;font-weight:900;color:var(--txt)"><span data-noic>'+authEsc(e.titre||"")+'</span></div>'+
        '<div style="font-size:12px;color:var(--txt2);margin-bottom:8px">'+(typeof evtDateTxt==="function"?authEsc(evtDateTxt(e)):authEsc(e.date))+'</div>'+
        '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
        (insc?'<button type="button" onclick="evtEntree(\''+eid+'\')" style="padding:10px 16px;border-radius:20px;background:var(--dkg);color:#fff;font-size:13px;font-weight:800;border:none;cursor:pointer">🎟️ Entrées du jour</button>':'')+
        '<button type="button" onclick="evtTableau(\''+eid+'\')" style="padding:10px 16px;border-radius:20px;background:var(--card);color:var(--dkg);font-size:13px;font-weight:800;border:1.5px solid var(--dkg);cursor:pointer">📋 Inscrits</button>'+
        (typeof benOuvrir==="function"?'<button type="button" onclick="evtBenOuvrir(\''+eid+'\')" style="padding:10px 16px;border-radius:20px;background:var(--card);color:#E8670A;font-size:13px;font-weight:800;border:1.5px solid #E8670A;cursor:pointer">🙋 Bénévoles'+(typeof benListe==="function"&&benListe(e,evtBenJour(e)).length?' ('+benListe(e,evtBenJour(e)).length+')':'')+'</button>':'')+
        ((e.type==="stage"&&e.evaluationEnabled)?'<button type="button" onclick="openLiveEval(\''+eid+'\')" style="padding:10px 16px;border-radius:20px;background:var(--card);color:var(--dkg);font-size:13px;font-weight:800;border:1.5px solid var(--dkg);cursor:pointer">⭐ Évaluation</button>':'')+
        '</div></div>';
    }).join("");
}
function respBandeaux(){
  evtPresencesRattraper();
  respBandeau("dashboard-dirigeant","0 12px 14px");
  respBandeau("coach-matchday-banner","12px 0 0");
}

// ── Menu d'un événement (carte « Prochain événement » de l'accueil) ──
// Entrées, liste des inscrits, évaluation : seulement ce que l'événement propose.
function evtMenuPossible(e){ return !!e&&(!!e.inscr||(e.type==="stage"&&!!e.evaluationEnabled)||(e.type!=="entrainement"&&typeof benOuvrir==="function"&&typeof benEstStaff==="function"&&benEstStaff())); }
function evtMenuOuvrir(eid){
  var e=getEvents().find(function(x){return x.id===eid;}); if(!evtMenuPossible(e)) return;
  var s=gmSheet(e.titre||eventTypeLabel(e.type));
  var info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);margin:-6px 0 12px";
  info.textContent=typeof evtDateTxt==="function"?evtDateTxt(e):e.date; s.body.appendChild(info);
  var row=gmRow(s.body);
  if(e.inscr){
    if(evtAccesEntrees(e)) row.appendChild(gmBtn("🎟️ Entrées","primary",function(){ s.modal.remove(); evtEntree(eid); }));
    if(!evtEstDirigeant()&&evtPeutCodes()) row.appendChild(gmBtn("Code bénévole","soft",function(){ s.modal.remove(); evtCodesBenevoles(eid); }));
    row.appendChild(gmBtn("📋 Liste des inscrits","soft",function(){ s.modal.remove(); evtTableau(eid); }));
  }
  if(coachPeutDemander(e)) row.appendChild(gmBtn("👥 Demander les coachs","soft",function(){ s.modal.remove(); coachOuvrir(eid); }));
  if(e.type==="stage"&&e.evaluationEnabled) row.appendChild(gmBtn("⭐ Évaluation","soft",function(){ s.modal.remove(); openLiveEval(eid); }));
  if(typeof benOuvrir==="function") row.appendChild(gmBtn("🙋 Bénévoles","soft",function(){ s.modal.remove(); evtBenOuvrir(eid); }));
}
// Bénévoles depuis l'accueil : sur un événement de plusieurs jours, on ouvre le jour en cours
// (ou le premier jour s'il n'a pas commencé).
function evtBenJour(e){
  if(!e||!(e.dateFin&&e.dateFin>e.date)) return null;
  var d=new Date(), auj=d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2);
  return (auj>=e.date&&auj<=e.dateFin)?auj:e.date;
}
function evtBenOuvrir(eid){
  var e=getEvents().find(function(x){return x.id===eid;}); if(!e) return;
  var j=evtBenJour(e); if(j) benOuvrir(eid,j); else benOuvrir(eid);
}

// ── Présence des coachs sur un stage ─────────────────────────────────
// Le dirigeant (ou le responsable du stage) coche les coachs : `ev.coachsDemandes=[{uid,nom}]`.
// Chacun répond sur son accueil, jour par jour, dans une fiche de pointage
// checkins/{eventId}_coach_{uid}_{jour}. Les statuts « oui » / « non » sont propres à ces fiches :
// les compteurs de présence des joueurs (present / absent) ne les voient pas.
var COACH_REP={}, COACH_REP_MOI="";   // « eventId|uid|jour » → « oui » | « non »

// Jours du stage, du premier au dernier (31 au plus). Fonction pure.
function coachJours(e){
  if(!e||!e.date) return [];
  var fin=(e.dateFin&&e.dateFin>e.date)?e.dateFin:e.date, l=[], d=new Date(e.date+"T12:00:00");
  for(var i=0;i<31;i++){
    var j=d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
    if(j>fin) break;
    l.push(j); d.setDate(d.getDate()+1);
  }
  return l;
}
// Stages à venir ou en cours où l'on m'attend une réponse. Fonction pure.
function coachMesDemandes(events, uid, auj){
  if(!uid) return [];
  return (events||[]).filter(function(e){
    return e&&e.type==="stage"&&!e.cancelled&&e.statut!=="annule"&&e.statut!=="attente"&&e.date&&(e.dateFin&&e.dateFin>e.date?e.dateFin:e.date)>=auj
      &&(e.coachsDemandes||[]).some(function(c){ return c.uid===uid; });
  }).sort(function(a,b){ return String(a.date).localeCompare(String(b.date)); });
}
// Réponse d'un coach sur l'ensemble des jours. Fonction pure : { oui:[jours], non:[jours], sans:[jours] }.
function coachBilan(e, uid, reps){
  var b={oui:[],non:[],sans:[]};
  coachJours(e).forEach(function(j){ var r=reps[e.id+"|"+uid+"|"+j]; b[r==="oui"||r==="non"?r:"sans"].push(j); });
  return b;
}
// Réponses mélangées, en clair : « 3 jours oui · 1 sans réponse ».
function coachResume(b){
  var t=function(x){ return typeof gmT==="function"?gmT(x):x; }, l=[];
  if(b.oui.length) l.push(b.oui.length+" "+t(b.oui.length>1?"jours oui":"jour oui"));
  if(b.non.length) l.push(b.non.length+" "+t(b.oui.length?"non":b.non.length>1?"jours non":"jour non"));
  if(b.sans.length) l.push(b.sans.length+" "+t("sans réponse"));
  return l.join(" · ");
}
function coachMoi(){ return (window.ASMB_USER&&window.ASMB_USER.uid)||""; }
function coachPeutDemander(e){
  if(!e||e.type!=="stage") return false;
  var r=(window.ASMB_USER&&window.ASMB_USER.roles)||[];
  return r.indexOf("dirigeant")>=0||(!!coachMoi()&&respUids(e).indexOf(coachMoi())>=0);
}
function coachJourTxt(j){
  try{ var t=new Date(j+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short"}); return t.charAt(0).toUpperCase()+t.slice(1); }catch(x){ return j; }
}
function coachCharger(champ,valeur){
  if(!window.fbGetDocs||!window.fbDb||!window.CURRENT_CLUB_ID) return Promise.resolve();
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"checkins"),window.fbWhere(champ,"==",valeur))).then(function(snap){
    snap.forEach(function(d){ var c=d.data()||{}; if(c.source==="coach") COACH_REP[c.eventId+"|"+c.coachUid+"|"+c.jour]=c.status; });
  }).catch(function(){});
}
function coachRepondre(eid,jours,statut){
  var uid=coachMoi(); if(!uid||!window.fbSetDoc) return;
  Promise.all(jours.map(function(j){
    return window.fbSetDoc(window.fbDoc(window.fbDb,"checkins",eid+"_coach_"+uid+"_"+j),
      {eventId:eid,coachUid:uid,jour:j,status:statut,source:"coach",ts:window.fbServerTimestamp()}).then(function(){ COACH_REP[eid+"|"+uid+"|"+j]=statut; });
  })).then(function(){ coachBandeaux(); showToast("Réponse envoyée"); })
    .catch(function(e){ coachBandeaux(); askAlert("Erreur : "+((e&&e.code)||e)); });
}
function coachTousLesJours(eid,statut){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var auj=respJourLocal(); coachRepondre(eid,coachJours(e).filter(function(j){ return j>=auj; }),statut);
}
function coachBoutonRep(eid,jour,statut,actif){
  var oui=statut==="oui", c=oui?"#1F8A4C":"#C0392B";
  return '<button type="button" aria-pressed="'+(actif?"true":"false")+'" onclick="coachRepondre(\''+gmJs(eid)+'\',[\''+gmJs(jour)+'\'],\''+statut+'\')" style="min-width:52px;min-height:40px;border-radius:var(--rx);font:inherit;font-size:13px;font-weight:800;cursor:pointer;border:1.5px solid '+(actif?c:"var(--bdr)")+';background:'+(actif?c:"var(--card)")+';color:'+(actif?"#fff":c)+'">'+(oui?"✓":"✗")+'</button>';
}
// Bandeau d'accueil « Le club te demande » (même principe que respBandeau).
// Une fois tous les jours répondus, le stage tient sur une ligne ; on la touche pour changer.
var COACH_DEPLIE={};
function coachToutRepondu(e,uid,auj,reps){
  var jours=coachJours(e).filter(function(j){ return j>=auj; });
  return jours.length>0&&jours.every(function(j){ var r=reps[e.id+"|"+uid+"|"+j]; return r==="oui"||r==="non"; });
}
function coachDeplier(eid){ COACH_DEPLIE[eid]=!COACH_DEPLIE[eid]; coachBandeaux(); }
function coachLigneRepondu(e){
  return '<button type="button" onclick="coachDeplier(\''+gmJs(e.id)+'\')" style="display:flex;align-items:center;gap:8px;width:100%;min-height:40px;margin-top:4px;background:none;border:none;padding:0;font:inherit;text-align:left;cursor:pointer;color:var(--txt)">'+
    '<span data-notr style="flex:1;min-width:0;font-size:14px;font-weight:800;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+authEsc(e.titre||"")+'</span>'+
    '<span style="font-size:11.5px;font-weight:800;color:#1F8A4C">✓ Répondu</span><span style="font-size:11.5px;font-weight:800;color:var(--dkg)">Modifier</span></button>';
}
function coachBandeau(refId,marge){
  var ref=document.getElementById(refId); if(!ref||!ref.parentNode) return;
  var id="coach-dem-"+refId, box=document.getElementById(id), uid=coachMoi(), auj=respJourLocal();
  var ms=(typeof getEvents==="function")?coachMesDemandes(getEvents(),uid,auj):[];
  if(!ms.length){ if(box) box.remove(); return; }
  if(!box){
    box=document.createElement("div"); box.id=id;
    // Au-dessus du titre de section qui précède, pas entre ce titre et son contenu.
    var avant=ref.previousElementSibling; if(!(avant&&avant.classList&&avant.classList.contains("sec"))) avant=ref;
    if(!portalUrgent(refId,box)) ref.parentNode.insertBefore(box,avant);
  }
  box.style.cssText="margin:"+(marge||"0 0 14px")+";padding:14px 16px;border-radius:var(--rs);background:color-mix(in srgb, var(--dkg) 10%, var(--card));border:1.5px solid var(--dkg)";
  var aRepondre=ms.some(function(e){ return !coachToutRepondu(e,uid,auj,COACH_REP); });
  box.innerHTML=(aRepondre?'<div style="font-size:11px;font-weight:900;letter-spacing:.8px;text-transform:uppercase;color:var(--dkg);margin-bottom:6px">Seras-tu présent au stage ?</div>':'')+
    ms.map(function(e){
      if(!coachToutRepondu(e,uid,auj,COACH_REP)) return coachBlocStage(e,uid,auj);
      return coachLigneRepondu(e)+(COACH_DEPLIE[e.id]?coachBlocStage(e,uid,auj):"");
    }).join("");
}
function coachBlocStage(e,uid,auj){
      // Tous les jours du stage, passés compris : le coach corrige sa présence tant que le stage n'est pas fini.
      var jours=coachJours(e);
      return '<div style="margin-top:8px"><div style="font-size:15px;font-weight:900;color:var(--txt)"><span data-noic data-notr>'+authEsc(e.titre||"")+'</span></div>'+
        jours.map(function(j){
          var r=COACH_REP[e.id+"|"+uid+"|"+j];
          return '<div style="display:flex;align-items:center;gap:8px;margin-top:6px"><div style="flex:1;font-size:13px;font-weight:700;color:var(--txt2)">'+authEsc(coachJourTxt(j))+'</div>'+coachBoutonRep(e.id,j,"oui",r==="oui")+coachBoutonRep(e.id,j,"non",r==="non")+'</div>';
        }).join("")+
        (jours.filter(function(j){ return j>=auj; }).length>1?'<button type="button" onclick="coachTousLesJours(\''+gmJs(e.id)+'\',\'oui\')" style="margin-top:8px;padding:9px 14px;border-radius:20px;background:var(--dkg);color:#fff;font-size:12px;font-weight:800;border:none;cursor:pointer">✓ Présent tous les jours</button>':'')+
        '</div>';
}
// ── Suivi sur l'accueil du dirigeant ou du responsable du stage ───────
// Les personnes demandées, plus toutes celles qui ont répondu (même retirées de la liste depuis).
function coachSuivis(e,reps){
  var l=(e.coachsDemandes||[]).map(function(c){ return {uid:c.uid,nom:c.nom}; }), vu={};
  l.forEach(function(c){ vu[c.uid]=1; });
  var jours=coachJours(e);
  Object.keys(reps).forEach(function(k){
    var p=k.split("|"); if(p[0]!==String(e.id)||vu[p[1]]||jours.indexOf(p[2])<0) return;
    vu[p[1]]=1; l.push({uid:p[1],nom:""});
  });
  return l;
}
// Nom d'une personne : son compte, sinon celui noté dans la demande, sinon son e-mail.
// L'e-mail n'est jamais enregistré dans l'événement, que tout le club lit.
function coachNom(c,comptes){
  var k=(comptes||[]).filter(function(x){ return x.uid===c.uid; })[0];
  if(k&&k.nom&&k.nom!=="Sans nom") return k.nom;
  if(c.nom&&c.nom!=="Sans nom"&&c.nom!=="Coach") return c.nom;
  return (k&&k.email)||"Coach";
}
function coachEtat(e,uid){
  var b=coachBilan(e,uid,COACH_REP), n=coachJours(e).length;
  return b.sans.length===n?["Pas de réponse","var(--mut)"]
    :b.oui.length===n?["✓ Présent","#1F8A4C"]
    :b.non.length===n?["✗ Absent","#C0392B"]:[coachResume(b),"#B45309"];
}
function coachJoursPuces(e,uid){
  var det=document.createElement("div"); det.style.cssText="display:flex;flex-wrap:wrap;gap:5px;margin-top:7px";
  coachJours(e).forEach(function(j){
    var st=COACH_REP[e.id+"|"+uid+"|"+j], p=document.createElement("span");
    p.style.cssText="font-size:10.5px;font-weight:800;border-radius:8px;padding:3px 7px;"+(st==="oui"?"background:rgba(31,138,76,.14);color:#1F8A4C":st==="non"?"background:rgba(192,57,43,.12);color:#C0392B":"background:var(--bdr);color:var(--mut)");
    p.textContent=(st==="oui"?"✓ ":st==="non"?"✗ ":"? ")+coachJourTxt(j); det.appendChild(p);
  });
  return det;
}
var COACH_CHARGE={}, COACH_COMPTES=[];
function coachASuivre(){
  var auj=respJourLocal();
  return (typeof getEvents==="function"?getEvents():[]).filter(function(e){
    return coachPeutDemander(e)&&!e.cancelled&&e.statut!=="annule"&&e.statut!=="attente"&&e.date&&(e.dateFin&&e.dateFin>e.date?e.dateFin:e.date)>=auj&&(e.coachsDemandes||[]).length;
  });
}
function coachSuivi(refId,marge){
  var ref=document.getElementById(refId); if(!ref||!ref.parentNode) return;
  var id="coach-suivi-"+refId, box=document.getElementById(id), evs=coachASuivre();
  if(!evs.length){ if(box) box.remove(); return; }
  if(!box){
    box=document.createElement("div"); box.id=id;
    var avant=ref.previousElementSibling; if(!(avant&&avant.classList&&avant.classList.contains("sec"))) avant=ref;
    if(!portalUrgent(refId,box)) ref.parentNode.insertBefore(box,avant);
  }
  box.style.cssText="margin:"+(marge||"0 0 14px");
  box.innerHTML="";
  evs.forEach(function(e){
    var gens=coachSuivis(e,COACH_REP), n=gens.filter(function(c){ return coachBilan(e,c.uid,COACH_REP).sans.length<coachJours(e).length; }).length;
    var cle="suivi-"+e.id, ouvert=!!COACH_DEPLIE[cle];
    var carte=gmCard(); carte.style.padding="4px 14px"; carte.style.marginBottom="8px";
    var tete=document.createElement("button"); tete.type="button"; tete.setAttribute("aria-expanded",ouvert?"true":"false");
    tete.style.cssText="display:flex;align-items:center;gap:10px;width:100%;min-height:48px;background:none;border:none;padding:4px 0;font:inherit;text-align:left;cursor:pointer;color:var(--txt)";
    tete.innerHTML='<span style="flex:1;min-width:0"><span style="display:block;font-size:13.5px;font-weight:800">Réponses des coachs</span><span data-notr style="display:block;font-size:11.5px;color:var(--mut);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+authEsc(e.titre||"")+'</span></span>'+
      '<span data-notr style="font-size:14px;font-weight:900;color:var(--dkg)">'+n+' / '+gens.length+'</span><span aria-hidden="true" style="color:var(--mut)">'+(ouvert?"⌄":"›")+'</span>';
    tete.addEventListener("click",function(){ coachDeplier(cle); });
    carte.appendChild(tete);
    if(ouvert){
      gens.forEach(function(c){
        var etat=coachEtat(e,c.uid), l=document.createElement("div"); l.style.cssText="border-top:1px solid var(--bdr);padding:8px 0";
        var h=document.createElement("div"); h.style.cssText="display:flex;align-items:center;gap:8px";
        var nom=document.createElement("div"); nom.style.cssText="flex:1;min-width:0;font-size:13px;font-weight:800;color:var(--txt);overflow:hidden;text-overflow:ellipsis"; nom.textContent=coachNom(c,COACH_COMPTES); nom.setAttribute("data-notr","");
        var t=document.createElement("div"); t.style.cssText="font-size:11.5px;font-weight:800;color:"+etat[1]; t.textContent=etat[0];
        h.appendChild(nom); h.appendChild(t);
        var compte=COACH_COMPTES.filter(function(x){ return x.uid===c.uid; })[0];
        if(coachBilan(e,c.uid,COACH_REP).sans.length&&compte&&compte.phone&&c.uid!==coachMoi()){
          var sms=gmBtn("📱 SMS","soft",function(){ coachSms(e,compte); }); sms.style.flex="0 0 auto"; h.appendChild(sms);
        }
        l.appendChild(h);
        if(coachJours(e).length>1&&coachBilan(e,c.uid,COACH_REP).sans.length<coachJours(e).length) l.appendChild(coachJoursPuces(e,c.uid));
        carte.appendChild(l);
      });
      var g=gmBtn("Choisir à qui demander","soft",function(){ coachOuvrir(e.id); }); g.style.margin="4px 0 10px"; carte.appendChild(g);
    }
    box.appendChild(carte);
  });
}
function coachSuiviCharger(peindre){
  // Au plus une lecture toutes les 30 s par stage.
  var t=Date.now(), a=coachASuivre().filter(function(e){ return t-(COACH_CHARGE[e.id]||0)>30000; });
  if(!a.length||!window.fbGetDocs||!window.CURRENT_CLUB_ID) return;
  a.forEach(function(e){ COACH_CHARGE[e.id]=t; });
  Promise.all([benChargerComptes()].concat(a.map(function(e){ return coachCharger("eventId",e.id); }))).then(function(r){ COACH_COMPTES=r[0]||[]; peindre(); });
}
function coachBandeaux(){
  var uid=coachMoi(), cle=(window.CURRENT_CLUB_ID||"")+"|"+uid;
  function peindre(){
    coachBandeau("dashboard-dirigeant","12px 12px 14px"); coachBandeau("coach-matchday-banner","12px 12px 0");
    coachSuivi("dashboard-dirigeant","12px 12px 14px"); coachSuivi("coach-matchday-banner","12px 12px 0");
    coachFeuillePeindre();
  }
  peindre();
  coachSuiviCharger(peindre);
  if(!uid||COACH_REP_MOI===cle||!window.fbGetDocs||!window.CURRENT_CLUB_ID) return;
  if(!coachMesDemandes(getEvents(),uid,respJourLocal()).length) return;
  COACH_REP_MOI=cle;
  coachCharger("coachUid",uid).then(peindre);
}

// Bouton de la carte du stage, dans la liste des événements.
function coachBoutonCarte(e){
  if(!coachPeutDemander(e)) return "";
  var n=Array.isArray(e.coachsDemandes)?e.coachsDemandes.length:0;
  return '<button type="button" onclick="coachOuvrir(\''+gmJs(e.id)+'\')" style="margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:var(--dkg);color:#fff;font-size:11px;font-weight:800;border:none;cursor:pointer">'+(n?"👥 Présence des coachs ("+n+")":"👥 Demander les coachs")+'</button>';
}

// SMS pré-rempli au coach, avec le numéro de son compte : lui seul le saisit (« Mon compte »).
function coachSms(ev,compte){
  var texte="Bonjour, peux-tu me dire dans l'appli si tu es présent au stage « "+(ev.titre||"")+" » ("+(typeof evtDateTxt==="function"?evtDateTxt(ev):ev.date)+") ? La question est sur ton accueil. Merci !";
  window.location.href="sms:"+String(compte.phone).replace(/[^+0-9]/g,"")+"?&body="+encodeURIComponent(texte);
}

// Lien à partager sur WhatsApp : ./?club=<id>&stage=<id>.
function coachLien(ev){ return location.origin+location.pathname+"?club="+encodeURIComponent(window.CURRENT_CLUB_ID||"")+"&stage="+encodeURIComponent(ev.id); }
function coachWhatsApp(ev){
  gmWhatsApp("Coachs, qui vient au stage « "+(ev.titre||"")+" » ("+(typeof evtDateTxt==="function"?evtDateTxt(ev):ev.date)+") ? Réponds ici : "+coachLien(ev));
}
function coachFeuillePeindre(){
  var box=document.getElementById("coach-lien-box"); if(!box) return;
  var e=getEvents().find(function(x){ return String(x.id)===box.getAttribute("data-ev"); });
  if(e) box.innerHTML=coachBlocStage(e,coachMoi(),respJourLocal());
}
function coachFeuille(e){
  var s=gmSheet("Seras-tu présent au stage ?");
  var box=document.createElement("div"); box.id="coach-lien-box"; box.setAttribute("data-ev",String(e.id)); s.body.appendChild(box);
  coachFeuillePeindre();
  coachCharger("coachUid",coachMoi()).then(coachFeuillePeindre);
}
// Arrivée par le lien : on attend la connexion et la synchro, puis on pose la question.
function coachLienOuvrir(){
  var id=""; try{ id=sessionStorage.getItem("gm_stage_lien")||""; }catch(x){}
  if(!id) return;
  var essais=0, iv=setInterval(function(){
    var on=document.querySelector(".scr.on");
    if(!coachMoi()||!on||/^scr-(auth|login|connexion|invite)/.test(on.id)) return;
    essais++;
    var e=getEvents().find(function(x){ return String(x.id)===id; });
    var pret=e&&coachMesDemandes([e],coachMoi(),respJourLocal()).length;
    if(!pret&&essais<15) return;
    clearInterval(iv);
    try{ sessionStorage.removeItem("gm_stage_lien"); }catch(x){}
    if(pret) coachFeuille(e);
    else askAlert("Aucune question pour toi sur ce stage. Demande au dirigeant de t'ajouter.");
  },700);
}
(function(){
  try{
    var q=new URLSearchParams(location.search), id=q.get("stage");
    if(id===null) return;
    q.delete("stage"); var r=q.toString(); history.replaceState(null,"",location.pathname+(r?"?"+r:"")+location.hash);
    if(/^[\w-]{1,40}$/.test(id)) sessionStorage.setItem("gm_stage_lien",id);
  }catch(x){}
  try{ coachLienOuvrir(); }catch(x){}
})();

// Écran du dirigeant : qui vient, et le choix des coachs à qui demander.
function coachOuvrir(eid){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e||!coachPeutDemander(e)) return;
  var s=gmSheet("Présence des coachs");
  var info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);margin:-6px 0 10px";
  info.textContent=(e.titre||"")+" · "+(typeof evtDateTxt==="function"?evtDateTxt(e):e.date); s.body.appendChild(info);
  var liste=document.createElement("div"); s.body.appendChild(liste);
  liste.textContent="Chargement…";
  Promise.all([benChargerComptes(),coachCharger("eventId",eid)]).then(function(r){ rendre(r[0]); });
  function rendre(comptes){
    var ev=getEvents().find(function(x){ return x.id===eid; })||e, dem=ev.coachsDemandes||[];
    liste.innerHTML="";
    var jours=coachJours(ev), gens=coachSuivis(ev,COACH_REP);
    COACH_COMPTES=comptes;
    gens.forEach(function(c){
      var b=coachBilan(ev,c.uid,COACH_REP), etat=coachEtat(ev,c.uid);
      var d=gmCard(); d.style.padding="10px 12px"; d.style.marginBottom="6px";
      var h=document.createElement("div"); h.style.cssText="display:flex;align-items:center;gap:8px";
      var n=document.createElement("div"); n.style.cssText="flex:1;min-width:0;font-size:13.5px;font-weight:800;color:var(--txt);overflow:hidden;text-overflow:ellipsis"; n.textContent=coachNom(c,comptes); n.setAttribute("data-notr","");
      var t=document.createElement("div"); t.style.cssText="font-size:11.5px;font-weight:800;color:"+etat[1]; t.textContent=etat[0];
      h.appendChild(n); h.appendChild(t);
      var compte=comptes.filter(function(x){ return x.uid===c.uid; })[0];
      if(b.sans.length&&compte&&compte.phone&&c.uid!==coachMoi()){
        var sms=gmBtn("📱 SMS","soft",function(){ coachSms(ev,compte); }); sms.style.flex="0 0 auto"; h.appendChild(sms);
      }
      d.appendChild(h);
      if(jours.length>1&&b.sans.length<jours.length) d.appendChild(coachJoursPuces(ev,c.uid));
      liste.appendChild(d);
    });
    if(gens.length){
      var tot=document.createElement("div"); tot.style.cssText="font-size:12px;color:var(--txt2);font-weight:700;margin:6px 0 2px;line-height:1.6";
      jours.forEach(function(j){
        var n=gens.filter(function(c){ return COACH_REP[ev.id+"|"+c.uid+"|"+j]==="oui"; }).length;
        var l=document.createElement("div"); l.textContent=coachJourTxt(j)+" : "+n+" / "+gens.length+" présent(s)"; tot.appendChild(l);
      });
      liste.appendChild(tot);
    }
    gmSection(liste,"À qui demander ?");
    var staff=comptes.filter(function(c){ return (c.roles||[]).indexOf("coach")>=0||dem.some(function(d){ return d.uid===c.uid; }); });
    if(!staff.length){ var v=document.createElement("div"); v.style.cssText="font-size:12.5px;color:var(--mut)"; v.textContent="Aucun compte coach dans le club."; liste.appendChild(v); return; }
    var cases=staff.map(function(c){
      var lab=document.createElement("label"); lab.style.cssText="display:flex;align-items:center;gap:10px;padding:9px 2px;font-size:13.5px;font-weight:700;color:var(--txt);cursor:pointer";
      var cb=document.createElement("input"); cb.type="checkbox"; cb.value=c.uid; cb.style.cssText="width:19px;height:19px;accent-color:var(--dkg)";
      // Qui a déjà répondu reste coché : un seul « Demander » le remet dans la liste.
      cb.checked=gens.some(function(d){ return d.uid===c.uid; });
      var sp=document.createElement("span"); sp.textContent=coachNom(c,comptes); sp.setAttribute("data-notr","");
      lab.appendChild(cb); lab.appendChild(sp); liste.appendChild(lab);
      return {cb:cb,c:c};
    });
    function demander(){
      var choix=cases.filter(function(x){ return x.cb.checked; }).map(function(x){ return {uid:x.c.uid,nom:String(x.c.nom&&x.c.nom!=="Sans nom"?x.c.nom:"Coach").slice(0,60)}; });
      var evs=getEvents(), i=evs.findIndex(function(x){ return x.id===eid; }); if(i<0) return null;
      evs[i].coachsDemandes=choix; saveEvents(evs);
      showToast(choix.length?"Demande envoyée":"Demande retirée");
      rendre(comptes); coachBandeaux();
      if(typeof buildRealEventsList==="function") buildRealEventsList();
      return evs[i];
    }
    var actions=gmRow(liste);
    actions.appendChild(gmBtn("Demander","primary",demander));
    actions.appendChild(gmBtn("💬 WhatsApp","soft",function(){
      // Personne de coché : le lien va au groupe, on demande à tous.
      if(!cases.some(function(x){ return x.cb.checked; })) cases.forEach(function(x){ x.cb.checked=true; });
      var ev2=demander(); if(ev2) coachWhatsApp(ev2);
    }));
  }
}
