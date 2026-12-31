/* ===== 13-firestore-sync.js — Synchronisation temps reel et migration Firestore ===== */
// ═══ STEP 3 : SYNC LIVE FIRESTORE (lecture onSnapshot + écriture par doc) ═══
var FS_PREV = {};      // dernier état connu par collection (baseline pour diff écriture)
var FS_UNSUB = {};     // désabonnements onSnapshot
var FS_SYNC_STARTED = false;

function fsArrFromSnap(snap){ var a=[]; snap.forEach(function(d){ a.push(d.data()); }); return a; }

var FS_LSKEY={};
// Collections lancées dont la première réponse n'est pas encore arrivée (écran de chargement, gmBootFin).
var FS_ATTENTE={};
function fsRecu(coll){ if(FS_ATTENTE[coll]){ delete FS_ATTENTE[coll]; gmBootVerifier(); } }
// Comptes du club : une seule écoute gardée ouverte, pour que les écrans (Accès coach, messages, bénévoles…)
// s'ouvrent tout de suite au lieu de redemander la liste au serveur à chaque fois. Rien n'est écrit sur l'appareil.
var COMPTES_CLUB=null;
// Refus du serveur avec une session ancienne : on renouvelle le jeton et on redemande une fois.
function gmComptesDirect(){
  var lire=function(){ return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"users"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID))); };
  return lire().catch(function(e){
    var u=window.fbAuth&&window.fbAuth.currentUser;
    if(!u||!e||e.code!=="permission-denied") throw e;
    return u.getIdToken(true).then(lire);
  });
}
function gmComptesClub(){
  if(window.GM_DEMO||!window.fbOnSnapshot) return gmComptesDirect();
  var cle=window.CURRENT_CLUB_ID+"|"+((window.ASMB_USER&&window.ASMB_USER.uid)||"");
  if(COMPTES_CLUB&&COMPTES_CLUB.cle===cle) return COMPTES_CLUB.snap?Promise.resolve(COMPTES_CLUB.snap):COMPTES_CLUB.attente;
  if(COMPTES_CLUB&&COMPTES_CLUB.stop) COMPTES_CLUB.stop();
  var c=COMPTES_CLUB={cle:cle,snap:null,stop:null,attente:null};
  c.attente=new Promise(function(ok,ko){
    var dernier=null, fini=false;
    function rendre(sn){ c.snap=sn; if(!fini){ fini=true; clearTimeout(secours); ok(sn); } }
    // Hors ligne : la réponse du serveur n'arrive pas, on rend ce que l'appareil connaît (ou la lecture directe).
    var secours=setTimeout(function(){ if(fini) return; if(dernier&&dernier.size){ fini=true; ok(dernier); } else gmComptesDirect().then(function(s){ if(!fini){ fini=true; ok(s); } }).catch(function(e){ fini=true; ko(e); }); },8000);
    c.stop=window.fbOnSnapshot(window.fbQuery(window.fbCollection(window.fbDb,"users"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID)),{includeMetadataChanges:true},function(sn){
      dernier=sn;
      // Une réponse tirée du seul cache peut être partielle : on attend celle du serveur la première fois.
      if(sn.metadata&&sn.metadata.fromCache&&!c.snap) return;
      rendre(sn);
    },function(e){ if(COMPTES_CLUB===c) COMPTES_CLUB=null; clearTimeout(secours); if(!fini){ fini=true; gmComptesDirect().then(ok,function(){ ko(e); }); } });
  });
  return c.attente;
}

function fsStartSync(coll, lsKey, requete){
  FS_LSKEY[coll]=lsKey;
  if(FS_UNSUB[coll] || !window.fbDb || !window.fbOnSnapshot) return;
  FS_ATTENTE[coll]=1;
  FS_UNSUB[coll]=window.fbOnSnapshot(
    requete||window.fbCollection(window.fbDb, coll),
    function(snap){
      fsRecu(coll);
      var arr=fsArrFromSnap(snap);
      FS_PREV[coll]=arr.slice();
      localStorage.setItem(lsKey, JSON.stringify(arr));
      if(coll==="championnats" && typeof champSyncPlanning==="function") setTimeout(champSyncPlanning,300);
      // Note de frais reçue → entre en compta chez le dirigeant (js/15h-compta-virements.js).
      if((coll==="notes_frais"||coll==="comptabilite") && typeof ndfSynchroCompta==="function") setTimeout(ndfSynchroCompta,600);
      refreshCurrentScreen();
    },
    function(err){ fsRecu(coll); console.log("sync "+coll+":", (err&&err.code)||err); }
  );
}

// ═══ Écran de chargement (logo du club + ballon, index.html) ═══
// Il ne part plus au premier écran affiché mais quand les données du club sont arrivées
// (première réponse de chaque collection suivie), pour que l'accueil apparaisse complet :
// au moins GM_BOOT_MIN ms depuis son affichage, jamais plus de GM_BOOT_MAX, puis fondu.
// Pages publiques, connexion, Plateforme, démo, ou pas de synchro : il part tout de suite.
var GM_BOOT_MIN=1500, GM_BOOT_MAX=6000, GM_BOOT={attente:false,minuteur:0};
function gmBootRetirer(fondu){
  var h=document.documentElement; GM_BOOT.attente=false; clearTimeout(GM_BOOT.minuteur);
  if(!h.classList.contains("gm-boot")) return;
  if(!fondu){ h.classList.remove("gm-boot","gm-boot-fin"); return; }
  h.classList.add("gm-boot-fin");
  setTimeout(function(){ h.classList.remove("gm-boot","gm-boot-fin"); },420);
}
function gmBootVerifier(){
  if(!GM_BOOT.attente) return;
  var ecoule=performance.now()-(window.__gmBootT0||0);
  if(ecoule>=GM_BOOT_MAX) return gmBootRetirer(true);
  if(Object.keys(FS_ATTENTE).length||!window.CURRENT_CLUB) return;
  if(ecoule>=GM_BOOT_MIN) return gmBootRetirer(true);
  clearTimeout(GM_BOOT.minuteur); GM_BOOT.minuteur=setTimeout(gmBootVerifier,GM_BOOT_MIN-ecoule+20);
}
function gmBootFin(id){
  var h=document.documentElement;
  if(!h.classList.contains("gm-boot")||GM_BOOT.attente) return;
  var publics=(typeof SCR_PUBLICS!=="undefined"?SCR_PUBLICS:[]).concat(typeof GM_SCR_HORS_CLUB!=="undefined"?GM_SCR_HORS_CLUB:[]);
  if(window.GM_DEMO||publics.indexOf(id)>=0) return gmBootRetirer(false);
  GM_BOOT.attente=true;
  // La synchro démarre juste après le premier écran (js/18-auth.js) : sans elle, rien à attendre.
  setTimeout(function(){
    if(!GM_BOOT.attente) return;
    if(!FS_SYNC_STARTED) return gmBootRetirer(false);
    var reste=GM_BOOT_MAX-(performance.now()-(window.__gmBootT0||0));
    setTimeout(function(){ if(GM_BOOT.attente) gmBootRetirer(true); },Math.max(0,reste));
    gmBootVerifier();
  },0);
}

// Écrit un tableau d'entités : seuls les docs nouveaux/modifiés sont poussés, les retirés sont supprimés
function fsWriteCollection(coll, arr){
  if(!window.fbDb || !window.fbSetDoc) return;
  if(window.SUPPORT_MODE) return; // mode support : lecture seule (aussi imposé par les règles serveur)
  if(window.GM_DEMO) return; // mode démo : tout reste sur l'appareil (js/25-demo.js)
  // Accès limité : consultation seule. La modif locale est annulée (retour à
  // la dernière version synchronisée) et rien n'est envoyé.
  if(typeof limiteEcritureAutorisee==="function" && !limiteEcritureAutorisee(coll)){
    if(FS_PREV[coll] && FS_LSKEY[coll]) localStorage.setItem(FS_LSKEY[coll], JSON.stringify(FS_PREV[coll]));
    var now=Date.now();
    if(!window.__gmLimiteToast || now-window.__gmLimiteToast>8000){
      window.__gmLimiteToast=now;
      if(typeof showToast==="function") showToast("Accès limité : consultation seule, modification non enregistrée");
    }
    return;
  }
  var prev=FS_PREV[coll]||[];
  var prevMap={};
  prev.forEach(function(x){ if(x&&x.id!=null) prevMap[String(x.id)]=JSON.stringify(x); });
  var curIds={};
  (arr||[]).forEach(function(x){
    if(!x||x.id==null) return;
    var k=String(x.id); curIds[k]=1;
    var s=JSON.stringify(x);
    if(prevMap[k]!==s){
      window.fbSetDoc(window.fbDoc(window.fbDb,coll,k), x).catch(function(e){ console.log("write "+coll+"/"+k, (e&&e.code)||e); });
    }
  });
  prev.forEach(function(x){
    if(x&&x.id!=null && !curIds[String(x.id)]){
      // Corbeille du club (js/08d-corbeille.js) : une copie est gardée 30 jours avant l'effacement.
      if(typeof corbMettre==="function") corbMettre(coll,x);
      window.fbDeleteDoc(window.fbDoc(window.fbDb,coll,String(x.id))).catch(function(){});
    }
  });
  // Une vraie copie : avec les mêmes objets, un appelant qui les modifie puis réenregistre ne serait
  // plus vu comme un changement (3x3 Series : le lien stop → tournoi se perdait, d'où des doublons).
  FS_PREV[coll]=JSON.parse(JSON.stringify(arr||[]));
}

// Évaluations : stockées en map {eventId:{playerId:{critère:score}}} → 1 doc par eventId
var FS_PREV_EVAL={};
function fsStartSyncEvaluations(){
  if(FS_UNSUB["evaluations"] || !window.fbDb || !window.fbOnSnapshot) return;
  FS_UNSUB["evaluations"]=window.fbOnSnapshot(
    window.fbCollection(window.fbDb,"evaluations"),
    function(snap){
      var map={};
      snap.forEach(function(d){ var v=d.data(); map[d.id]=(v&&v.scores)?v.scores:{}; });
      FS_PREV_EVAL=JSON.parse(JSON.stringify(map));
      localStorage.setItem("asmb_evaluations", JSON.stringify(map));
      refreshCurrentScreen();
    },
    function(err){ console.log("sync evaluations:", (err&&err.code)||err); }
  );
}
function fsWriteEvaluations(obj){
  if(!window.fbDb || !window.fbSetDoc) return;
  if(typeof limiteEcritureAutorisee==="function" && !limiteEcritureAutorisee("evaluations")) return; // accès limité : consultation seule
  obj=obj||{};
  Object.keys(obj).forEach(function(evId){
    var s=JSON.stringify(obj[evId]);
    if(JSON.stringify(FS_PREV_EVAL[evId])!==s){
      window.fbSetDoc(window.fbDoc(window.fbDb,"evaluations",String(evId)), {scores:obj[evId]}).catch(function(e){ console.log("write eval/"+evId, (e&&e.code)||e); });
    }
  });
  Object.keys(FS_PREV_EVAL).forEach(function(evId){
    if(!(evId in obj)){ window.fbDeleteDoc(window.fbDoc(window.fbDb,"evaluations",String(evId))).catch(function(){}); }
  });
  FS_PREV_EVAL=JSON.parse(JSON.stringify(obj));
}

// Re-rendu best-effort de l'écran courant (no-op si non couvert)
function refreshCurrentScreen(){
  try{
    var id=(typeof stack!=="undefined"&&stack.length)?stack[stack.length-1]:null;
    if(!id) return;
    var map={
      portal:window.buildPortal, "coach-equipe":window.buildCoachEquipe, "parent-home":window.buildParentHome, admin:window.buildAdminHome,
      equipes:window.buildTeams, planning:window.buildPlanning, licences:window.buildLicences,
      parametres:window.buildParametres, "live-eval":window.buildLiveEval, inscriptions:window.buildPlayers
    };
    var f=map[id];
    if(typeof f==="function") f();
  }catch(e){ console.log("refresh:", e); }
}

// Un membre ne lit que son propre rattachement : la regle verifie que le numero
// demande est bien celui de son compte.
function chargerMesRattachements(){
  chargerFichesComptes();
  var tel=(localStorage.getItem("asmb_phone")||"").replace(/\s+/g,"");
  if(!tel||!window.fbGetDoc||!window.fbDoc) return;
  window.fbGetDoc(window.fbDoc(window.fbDb,"rattachements",tel)).then(function(s){
    var j=(s&&s.exists()&&s.data().joueurs)||{};
    localStorage.setItem("asmb_mes_joueurs",JSON.stringify(Object.keys(j)));
    // Fiches pour la reinscription en ligne : gardees en memoire seulement.
    window.MES_FICHES=Object.assign(window.MES_FICHES||{},(s&&s.exists()&&s.data().fiches)||{});
    // Parent en attente dont les enfants viennent d'arriver : on rouvre son espace.
    if(Object.keys(j).length&&localStorage.getItem("asmb_profile")==="parent"&&document.querySelector(".gm-att-sortir")&&typeof initProfile==="function") initProfile();
    else refreshCurrentScreen();
  }).catch(function(){});
}
// Enfants rattachés au COMPTE (invitation du club, linkedPlayerIds) : leur fiche est lisible par ce
// compte (firestore.rules, players) ; on garde en mémoire ce qui sert à pré-remplir (date de naissance).
function chargerFichesComptes(){
  var ids=(window.ASMB_USER&&window.ASMB_USER.linkedPlayerIds)||[];
  if(!ids.length||!window.fbGetDoc||!window.fbDoc) return;
  window.MES_FICHES=window.MES_FICHES||{};
  ids.forEach(function(pid){
    if(window.MES_FICHES[pid]&&window.MES_FICHES[pid].naissance) return;
    window.fbGetDoc(window.fbDoc(window.fbDb,"players",String(pid))).then(function(s){
      if(!s||!s.exists()) return;
      var d=s.data()||{};
      window.MES_FICHES[pid]=Object.assign({},window.MES_FICHES[pid]||{},{prenom:d.prenom||"",nom:d.nom||"",naissance:d.naissance||""});
    }).catch(function(){});
  });
}

function initFirestoreSync(){
  if(FS_SYNC_STARTED || !window.fbDb) return;
  FS_SYNC_STARTED=true;
  // Le trombinoscope descend chez tout le monde ; la fiche complete, seulement
  // chez le staff. Sans ce partage, un parent recevrait dates de naissance,
  // telephones et notes de tous les enfants du club.
  // Un bénévole (ce rôle seul) ne reçoit pas la liste des enfants.
  var rolesIci=(window.ASMB_USER&&window.ASMB_USER.roles)||[];
  if(!(rolesIci.length===1&&rolesIci[0]==="benevole")) fsStartSync("roster","asmb_roster");
  if(typeof isStaffUser==="function" && isStaffUser()) fsStartSync("players","asmb_players");
  else chargerMesRattachements();
  fsStartSync("teams","asmb_teams");
  // Dirigeant : la liste des comptes est demandée d'avance, « Accès coach » s'ouvre alors sans attendre.
  if(fsIsDirigeant && typeof setTimeout==="function") setTimeout(function(){ gmComptesClub().catch(function(){}); },4000);
  // Signature du président ou du secrétaire : lue d'avance pour que le partage du PDF reste immédiat.
  if(typeof sigCharger==="function") sigCharger().catch(function(){});
  // Reserve au staff : ces fiches contiennent des donnees de sante et des
  // photos de mineurs, elles n'ont pas a descendre sur l'appareil d'un parent.
  if(typeof isStaffUser==="function" && isStaffUser()) fsStartSync("licences","asmb_licences");
  // Reprise des papiers (js/06k-papiers.js) : dirigeant, coachs, secrétaire, accès « licences ».
  if(typeof papPeutSaisir==="function" && papPeutSaisir()) fsStartSync("papiers","asmb_papiers");
  // Stats de match : réservées au staff (chaque parent ne verra plus tard que celles de son enfant).
  if(typeof isStaffUser==="function" && isStaffUser()) fsStartSync("match_stats","asmb_match_stats");
  fsStartSync("events","asmb_events");
  if(typeof trnpSync==="function") trnpSync();   // contacts des équipes de tournoi : staff seul
  if(typeof serieDispo==="function"&&serieDispo()) fsStartSync("series3x3","asmb_series3x3");   // ASMB seulement
  fsStartSync("equipes3x3","asmb_equipes3x3");   // pôle 3x3 (js/17f)
  fsStartSync("championnats","asmb_championnats");   // championnats suivis (classement visible de tous les membres)
  if(typeof docsClubSync==="function") docsClubSync();   // documents du club : tout pour le bureau, le publié seulement pour les autres
  fsStartSync("annuaire","asmb_annuaire");
  // Notes de frais : toutes pour le dirigeant et l'accès comptabilité, les siennes pour les autres (règles comprises).
  var ndfU=window.ASMB_USER||{}, ndfMail=(window.fbAuth&&window.fbAuth.currentUser&&window.fbAuth.currentUser.email)||ndfU.email||"";
  if((ndfU.roles||[]).indexOf("dirigeant")>=0||(ndfU.permissions||{}).comptabilite||window.SUPPORT_MODE) fsStartSync("notes_frais","asmb_notes_frais");
  else if((ndfU.roles||[]).some(function(r){ return r==="coach"||r==="bureau"; })&&ndfMail) fsStartSync("notes_frais","asmb_notes_frais",window.fbQuery(window.fbCollection(window.fbDb,"notes_frais"),window.fbWhere("demandeurEmail","==",ndfMail)));
  // Notes des coachs sur les enfants : staff seul (règles comprises). Une copie d'une ancienne version est retirée.
  if(typeof isStaffUser==="function" && isStaffUser()) fsStartSyncEvaluations();
  else localStorage.removeItem("asmb_evaluations");
  // Démarre la synchro pour le dirigeant, mais aussi pour tout coach/bureau
  // à qui l'accès a été accordé individuellement (permissions.<id>=true) —
  // sinon sa carte Admin s'ouvrirait sur une liste vide tant qu'aucune
  // écriture locale n'a eu lieu. Même règle que côté Firestore (hasPermission).
  var fsUser=window.ASMB_USER, fsRoles=(fsUser&&fsUser.roles)||[], fsPerms=(fsUser&&fsUser.permissions)||{};
  var fsIsDirigeant=fsRoles.indexOf("dirigeant")>=0;
  if(fsIsDirigeant || fsPerms.comptabilite) { fsStartSync("comptabilite","asmb_comptabilite"); fsStartSync("factures","asmb_factures"); }
  if(fsIsDirigeant || fsPerms.inventaire) fsStartSync("inventaire","asmb_inventaire");
  if(fsIsDirigeant || fsPerms.sponsors){ fsStartSync("sponsors","asmb_sponsors"); fsStartSync("sponsor_formules","asmb_sponsor_formules"); }
  fetchCycleOverridesFromCloud();
  if(typeof fetchAnimAttachmentsFromCloud==="function") fetchAnimAttachmentsFromCloud();
  if(window.fbGetDoc){
    window.fbGetDoc(window.fbDoc(window.fbDb,"app_data","season")).then(function(snap){
      if(snap && snap.exists() && snap.data().value){
        localStorage.setItem("asmb_current_season", snap.data().value);
        applySeasonLabels();
      }
    }).catch(function(){});
  }
}

function openLiveEval(eventId){
  currentEvalEventId=eventId;
  // Stage de plusieurs jours : on évalue jour par jour, aujourd'hui par défaut (sinon le 1er jour).
  var evO=getEvents().find(function(e){return e.id===eventId;}), js=evO?evalJoursStage(evO):[];
  var auj=new Date(); auj=auj.getFullYear()+"-"+String(auj.getMonth()+1).padStart(2,"0")+"-"+String(auj.getDate()).padStart(2,"0");
  evalJour=js.length?(js.indexOf(auj)>=0?auj:js[0]):null;
  delete evalInscrits[eventId];
  stack.push("live-eval");showScr("live-eval");
  buildLiveEval();
  evalChargerInscrits(eventId);
}

function buildLiveEval(){
  var ev=getEvents().find(function(e){return e.id===currentEvalEventId;});
  if(!ev)return;
  document.getElementById("live-eval-title").textContent=ev.titre;
  document.getElementById("live-eval-sub").textContent=ev.date+(ev.heure?" · "+ev.heure:"");

  var jours=evalJoursStage(ev);
  if(jours.length&&jours.indexOf(evalJour)<0) evalJour=jours[0];
  if(!jours.length) evalJour=null;
  // Sélecteur de jour (stage de plusieurs jours)
  var lbEl=document.getElementById("live-eval-leaderboard");
  var jbar=document.getElementById("live-eval-jours");
  if(!jbar){ jbar=document.createElement("div"); jbar.id="live-eval-jours"; lbEl.parentNode.insertBefore(jbar,lbEl.previousElementSibling); }
  jbar.style.cssText=jours.length?"display:flex;gap:6px;overflow-x:auto;padding:0 12px 10px;scrollbar-width:none":"display:none";
  jbar.innerHTML=jours.map(function(j){
    return '<button onclick="evalChoisirJour(\''+gmJs(j)+'\')" style="padding:8px 14px;border-radius:20px;border:1.5px solid '+(j===evalJour?'var(--dkg)':'var(--bdr)')+';background:'+(j===evalJour?'var(--dkg)':'var(--card)')+';color:'+(j===evalJour?'#fff':'var(--txt)')+';font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap;flex-shrink:0">'+authEsc(typeof evtJourTxt==="function"?evtJourTxt(j):j)+'</button>';
  }).join("");
  var players=evalParticipants(ev,evalInscrits[currentEvalEventId]||[],evalJour,getPlayers());
  bilanBloc(ev);
  var allEvals=getAllEvaluations();
  var evalForEvent=allEvals[evalCleCourante()]||{};
  var criteria=getEvalCriteria();

  function totalFor(playerId){
    var scores=evalForEvent[playerId]||{};
    return criteria.reduce(function(sum,c){return sum+(scores[c]||0);},0);
  }

  // Leaderboard
  var sorted=players.slice().sort(function(a,b){return totalFor(b.key)-totalFor(a.key);});
  var lb=document.getElementById("live-eval-leaderboard");
  lb.innerHTML="";
  if(!players.length){
    lb.innerHTML='<div style="font-size:12px;color:var(--mut);line-height:1.5">'+(evalInscrits[currentEvalEventId]===null?'Chargement des inscrits…':'Aucun participant'+(evalJour?' ce jour-là':'')+'. Les inscrits apparaissent ici une fois pointés à l’écran Entrée.')+'</div>';
  }
  sorted.forEach(function(p,i){
    var row=document.createElement("div");
    row.style.cssText="display:flex;align-items:center;gap:10px;padding:7px 0;cursor:pointer";
    row.addEventListener("click",function(){evalAllerFiche(p.key);});
    var initials=(p.prenom||"?").charAt(0).toUpperCase()+(p.nom||"?").charAt(0).toUpperCase();
    row.innerHTML='<div style="width:20px;font-size:13px;font-weight:900;color:'+(i===0?"#F5A623":"var(--mut)")+';text-align:center">'+(i+1)+'</div>'+
      '<div style="width:28px;height:28px;border-radius:50%;background:var(--dkg);color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0">'+authEsc(initials)+'</div>'+
      '<div style="flex:1;font-size:12.5px;font-weight:700;color:var(--txt)">'+authEsc((p.prenom+' '+p.nom).trim())+(p.ext?' <span style="font-size:9px;font-weight:800;color:var(--mut);border:1px solid var(--bdr);border-radius:8px;padding:1px 6px;margin-left:4px">EXT.</span>':'')+'</div>'+
      '<div style="font-size:13px;font-weight:900;color:var(--ltg)">'+totalFor(p.key).toFixed(1)+'</div>';
    lb.appendChild(row);
  });

  // Player cards
  var list=document.getElementById("live-eval-players");
  list.innerHTML="";
  players.forEach(function(p){
    var scores=evalForEvent[p.key]||{};
    var card=document.createElement("div");
    card.setAttribute("data-evkey",String(p.key));
    card.style.cssText="margin:0 12px 10px;background:var(--card);border:1px solid var(--bdr);border-radius:var(--r);padding:14px;box-shadow:0 2px 12px var(--shadow)";
    var hdr=document.createElement("div");
    hdr.style.cssText="display:flex;align-items:center;gap:10px;margin-bottom:10px";
    var initials=(p.prenom||"?").charAt(0).toUpperCase()+(p.nom||"?").charAt(0).toUpperCase();
    hdr.innerHTML='<div style="width:28px;height:28px;border-radius:50%;background:var(--dkg);color:#fff;font-size:11px;font-weight:800;display:flex;align-items:center;justify-content:center;flex-shrink:0">'+authEsc(initials)+'</div>'+
      '<div style="flex:1;font-size:13.5px;font-weight:800;color:var(--txt)">'+authEsc((p.prenom+' '+p.nom).trim())+(p.ext?' <span style="font-size:9px;font-weight:800;color:var(--mut);border:1px solid var(--bdr);border-radius:8px;padding:1px 6px;margin-left:4px">EXTÉRIEUR</span>':'')+'</div>'+
      '<div style="font-size:13px;font-weight:900;color:var(--ltg);background:color-mix(in srgb, var(--ltg) 12%, transparent);padding:3px 10px;border-radius:12px">'+totalFor(p.key).toFixed(1)+' pts</div>';
    card.appendChild(hdr);
    bilanBoutonMot(card,p);
    criteria.forEach(function(c,ci){
      var row=document.createElement("div");
      row.style.cssText="display:flex;align-items:center;gap:8px;margin-bottom:8px";
      var lbl=document.createElement("div");
      lbl.style.cssText="width:82px;font-size:11.5px;font-weight:700;color:var(--txt);flex-shrink:0";
      lbl.textContent=c;
      row.appendChild(lbl);
      row.appendChild(evalStarsWrap(p.key,c,scores[c]));
      card.appendChild(row);
    });
    list.appendChild(card);
  });
}

// Touche un nom dans le classement : on descend directement sur sa fiche de notation.
function evalAllerFiche(key){
  var cards=document.querySelectorAll("#live-eval-players [data-evkey]"), el=null;
  for(var i=0;i<cards.length;i++){ if(cards[i].getAttribute("data-evkey")===String(key)){ el=cards[i]; break; } }
  if(!el)return;
  try{ el.scrollIntoView({behavior:"smooth",block:"center"}); }catch(e){ el.scrollIntoView(); }
  el.style.transition="box-shadow .3s, border-color .3s";
  el.style.borderColor="var(--dkg)"; el.style.boxShadow="0 0 0 3px color-mix(in srgb, var(--dkg) 35%, transparent)";
  setTimeout(function(){ el.style.borderColor=""; el.style.boxShadow=""; },1400);
}

function evalStarsWrap(playerId,critName,val){
  val=val||0;
  var wrap=document.createElement("div");
  wrap.style.cssText="display:flex;gap:2px";
  for(var i=1;i<=5;i++){
    var frac=Math.max(0,Math.min(1,val-(i-1)));
    var box=document.createElement("span");
    box.style.cssText="position:relative;display:inline-block;width:20px;height:20px;font-size:19px;line-height:1;cursor:pointer";
    var bg=document.createElement("span");
    bg.textContent="★";
    bg.style.cssText="position:absolute;top:0;left:0;color:var(--bdr)";
    var fg=document.createElement("span");
    fg.textContent="★";
    fg.style.cssText="position:absolute;top:0;left:0;color:#F5A623;overflow:hidden;width:"+(frac*100)+"%;white-space:nowrap";
    box.appendChild(bg);box.appendChild(fg);
    box.addEventListener("click",(function(starIdx){
      return function(ev){setEvalStar(ev,playerId,critName,starIdx);};
    })(i));
    wrap.appendChild(box);
  }
  return wrap;
}

function setEvalStar(ev,playerId,critName,fullVal){
  var rect=ev.currentTarget.getBoundingClientRect();
  var half=(ev.clientX-rect.left)<rect.width/2;
  var val=half?fullVal-0.5:fullVal;
  var allEvals=getAllEvaluations();
  var cle=evalCleCourante();
  if(!allEvals[cle])allEvals[cle]={};
  if(!allEvals[cle][playerId])allEvals[cle][playerId]={};
  var current=allEvals[cle][playerId][critName]||0;
  allEvals[cle][playerId][critName]=(current===val)?0:val;
  saveAllEvaluations(allEvals);
  buildLiveEval();
}

function showEvalCriteriaModal(){
  renderEvalCritList();
  document.getElementById("modal-eval-criteria").style.display="flex";
}
function renderEvalCritList(){
  var criteria=getEvalCriteria();
  var el=document.getElementById("eval-crit-list");
  el.innerHTML="";
  criteria.forEach(function(c,i){
    var row=document.createElement("div");
    row.style.cssText="display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--bdr)";
    var input=document.createElement("input");
    input.value=c;input.setAttribute("data-i",i);
    input.style.cssText="flex:1;border:none;background:none;font-size:13px;font-weight:700;color:var(--txt);outline:none";
    var rm=document.createElement("button");
    rm.textContent="✕";
    rm.style.cssText="width:24px;height:24px;border-radius:50%;background:rgba(192,57,43,.1);color:var(--red);border:none;cursor:pointer;font-size:11px";
    rm.onclick=function(){row.remove();};
    row.appendChild(input);row.appendChild(rm);
    el.appendChild(row);
  });
}
function addEvalCriterion(){
  var el=document.getElementById("eval-crit-list");
  var row=document.createElement("div");
  row.style.cssText="display:flex;align-items:center;gap:8px;padding:9px 0;border-bottom:1px solid var(--bdr)";
  var input=document.createElement("input");
  input.value="Nouveau critère";
  input.style.cssText="flex:1;border:none;background:none;font-size:13px;font-weight:700;color:var(--txt);outline:none";
  var rm=document.createElement("button");
  rm.textContent="✕";
  rm.style.cssText="width:24px;height:24px;border-radius:50%;background:rgba(192,57,43,.1);color:var(--red);border:none;cursor:pointer;font-size:11px";
  rm.onclick=function(){row.remove();};
  row.appendChild(input);row.appendChild(rm);
  el.appendChild(row);
}
function saveEvalCriteriaFromModal(){
  var inputs=document.querySelectorAll("#eval-crit-list input");
  var criteria=Array.from(inputs).map(function(inp){return inp.value.trim();}).filter(Boolean);
  if(!criteria.length){askAlert("Au moins un critère est requis");return;}
  saveEvalCriteria(criteria);
  closeModal("modal-eval-criteria");
  buildLiveEval();
}

