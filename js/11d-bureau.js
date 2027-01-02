/* ===== 11d-bureau.js — Accueil du Bureau (secrétaire, trésorier, membre du bureau) =====
   Réunion d'abord, puis les chiffres de son titre, les tâches, le secrétariat et ce qui arrive au club.
   Moderne (téléphone) : bureauHaut() ; Classique : des cartes ; ordinateur : deux colonnes et le menu GM_DESK_BUREAU. */
// bureau_taches/{id} {titre, echeance, pour (uid ou "" = tout le bureau), fait, faitPar, faitLe, par, at}
// bureau_reunions/prochaine {titre, date, heure, lieu, ordre, presents:{uid:true|false}} · bureau_membres/{uid} {nom, titre}

var BUREAU_TACHES=[], BUREAU_REUNION=null, BUREAU_CHIFFRES=null, BUREAU_MEMBRES={}, BUREAU_VUE="", BUREAU_LU=false;

function bureauUid(){ return String((window.ASMB_USER&&window.ASMB_USER.uid)||""); }
function bureauCol(c){ return window.fbCollection(window.fbDb,c); }
function bureauRef(c,id){ return window.fbDoc(window.fbDb,c,id); }
function bureauErreur(x){ askAlert("Erreur : "+((x&&x.code)||x)); }
function bureauJour(d){ return new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}); }
function bureauMaj(t){ t=String(t||""); return t.charAt(0).toUpperCase()+t.slice(1); }
function bureauTitreCompte(){ return String((window.ASMB_USER||{}).titre||""); }
function bureauSecretaire(){ return bureauTitreCompte()==="secretaire"; }
function bureauNom(uid){ var m=BUREAU_MEMBRES[uid]; return (m&&m.nom)||"Membre du bureau"; }
function bureauInitiales(n){ return String(n||"?").split(/\s+/).filter(Boolean).slice(0,2).map(function(x){ return x.charAt(0).toUpperCase(); }).join(""); }

function bureauOuvrir(){
  stack=gmGerantDirigeant()?["portal","bureau"]:["bureau"]; showScr("bureau"); bureauDessiner(); bureauCharger(bureauDessiner);
}
function gmGerantDirigeant(){ return localStorage.getItem("asmb_profile")==="dirigeant"; }
function bureauCharger(fini){
  if(!window.fbGetDocs||!window.fbDb) return Promise.resolve();
  var liste=function(c){ return window.fbGetDocs(bureauCol(c)).then(function(s){ var l=[]; s.forEach(function(d){ l.push(Object.assign({},d.data(),{id:d.id})); }); return l; }); };
  return Promise.all([liste("bureau_taches"),liste("bureau_reunions"),liste("bureau_membres").catch(function(){ return []; }),
    bureauSecretaire()?window.fbGetDoc(bureauRef("bureau_chiffres","accueil")).then(function(s){ return (s&&s.exists()&&s.data())||null; }).catch(function(){ return null; }):null]).then(function(r){
    BUREAU_TACHES=r[0]; BUREAU_REUNION=r[1].find(function(x){ return x.id==="prochaine"; })||null; BUREAU_CR=r[1].filter(function(x){ return String(x.id).indexOf("cr_")===0; });
    BUREAU_MEMBRES={}; r[2].forEach(function(m){ BUREAU_MEMBRES[m.id]={nom:m.nom||"",titre:m.titre||""}; }); BUREAU_CHIFFRES=r[3]; BUREAU_LU=true;
    bureauMembresMaj(); if(typeof gmDeskRender==="function"&&gmDeskOn()){ gmDeskRender(); deskBureauPeindre(); } if(fini) fini();
  }).catch(function(){ if(fini) fini(); });
}
// Qui est du bureau : les dirigeants, les comptes Bureau et les coachs avec un titre. Seuls le dirigeant et la secrétaire
// lisent les comptes : ils tiennent la liste à jour ; les autres y mettent seulement leur nom.
function bureauEst(u){ var r=(u&&u.roles)||[]; return r.indexOf("dirigeant")>=0||r.indexOf("bureau")>=0||!!(u&&u.titre&&r.indexOf("coach")>=0); }
function bureauMembresMaj(){
  var u=window.ASMB_USER||{}, moi=bureauUid(); if(!moi||window.SUPPORT_MODE||!bureauEst(u)) return Promise.resolve();
  var ecrire=function(uid,nom,titre){
    var m=BUREAU_MEMBRES[uid]; if(!nom||(m&&m.nom===nom&&m.titre===titre)) return;
    BUREAU_MEMBRES[uid]={nom:nom,titre:titre}; window.fbSetDoc(bureauRef("bureau_membres",uid),{nom:nom.slice(0,60),titre:titre}).catch(function(){});
  };
  var titre=function(x){ return x.titre||((x.roles||[]).indexOf("dirigeant")>=0?"dirigeant":"bureau"); };
  ecrire(moi,compteNom(u),titre(u));
  if(window.GM_DEMO||!gmGerant()||typeof gmComptesClub!=="function") return Promise.resolve();
  return gmComptesClub().then(function(snap){
    var vus={}; snap.forEach(function(d){ var x=d.data()||{}, id=typeof gmUidDoc==="function"?gmUidDoc(d):d.id; if(bureauEst(x)){ vus[id]=1; ecrire(id,compteNom(x),titre(x)); } });
    if(vus[moi]) Object.keys(BUREAU_MEMBRES).forEach(function(id){ if(!vus[id]){ delete BUREAU_MEMBRES[id]; window.fbDeleteDoc(bureauRef("bureau_membres",id)).catch(function(){}); } });
  }).catch(function(){});
}

// ── Réunion ──
function bureauReunion(){ var r=BUREAU_REUNION; return r&&r.date>=gmAuj()?r:null; }
// Réunion passée sans compte rendu : la secrétaire (ou le dirigeant) peut encore l'écrire.
function bureauCrAFaire(){
  var r=BUREAU_REUNION; if(!r||!r.date||r.date>=gmAuj()||!gmGerant()) return null;
  return BUREAU_CR.some(function(c){ return c.date===r.date; })?null:r;
}
function bureauVenir(oui){
  var r=bureauReunion(); if(!r) return; var p={}; p[bureauUid()]=oui;
  window.fbSetDoc(bureauRef("bureau_reunions","prochaine"),{presents:p},{merge:true}).then(function(){ r.presents=Object.assign({},r.presents,p); bureauDessiner(); }).catch(bureauErreur);
}
function bureauListePresents(r,oui){ var p=(r&&r.presents)||{}; return Object.keys(p).filter(function(k){ return p[k]===oui; }).map(bureauNom).sort(function(a,b){ return a.localeCompare(b); }); }
function bureauBoutonsVenir(r){
  var v=(r.presents||{})[bureauUid()];
  return '<div class="bev-rep"><button type="button" class="'+(v===false?'':'oui')+'" aria-pressed="'+(v===true)+'" onclick="bureauVenir(true)">'+(v===true?'✓ Je viens':'Je viens')+'</button><button type="button" class="'+(v===false?'non-on':'')+'" aria-pressed="'+(v===false)+'" onclick="bureauVenir(false)">Je ne peux pas</button></div>';
}
function bureauQui(r){
  var a=bureauListePresents(r,true), b=bureauListePresents(r,false), l=function(t,x){ return x.length?'<p><b>'+t+'</b> <b data-notr>('+x.length+')</b> <span data-notr>'+authEsc(x.join(", "))+'</span></p>':''; };
  return '<div class="bur-qui">'+(l("Viennent",a)+l("Absents",b)||'<p>Personne n\'a encore répondu.</p>')+'</div>';
}
function bureauCrBouton(){
  var r=bureauCrAFaire(); return r?'<div class="bur-cr"><span><span>Réunion du</span> <span data-notr>'+authEsc(bureauJour(r.date))+'</span></span><button type="button" onclick="bureauCrEcrire()">Écrire le compte rendu</button></div>':'';
}
function bureauCrEcrire(){ var r=bureauReunion()||BUREAU_REUNION; if(r) secRediger({titre:r.titre,date:r.date,presents:bureauListePresents(r,true).join(", "),ordre:r.ordre},bureauDessiner); }
function bureauReunionHtml(){
  var r=bureauReunion(), b=function(t,f){ return '<button type="button" onclick="'+f+'">'+t+'</button>'; };
  return '<section class="bur-bloc bur-reunion"><h3>Prochaine réunion</h3>'+(r?
    '<div class="bur-date" data-notr>'+authEsc(bureauMaj(bureauJour(r.date))+(r.heure?" · "+r.heure.replace(":","h"):""))+'</div><div class="bur-s" data-notr>'+authEsc([r.titre,r.lieu].filter(Boolean).join(" · "))+'</div>'+bureauBoutonsVenir(r)+bureauQui(r):
    '<div class="bur-s">Aucune réunion prévue</div>')+
    '<div class="bur-outils">'+b(r?"Modifier":"Fixer une réunion","bureauReunionForm()")+(r&&gmGerant()?b("Convocation","secConvocation(bureauReunion())")+b("Compte rendu","bureauCrEcrire()"):'')+'</div>'+bureauCrBouton()+'</section>';
}

// ── Chiffres, selon le titre ──
function bureauKpis(){
  var t=bureauTitreCompte(), l=[], essai=function(f){ try{ return f(); }catch(e){ return null; } };
  if(t==="secretaire"){
    var staff=isStaffUser(), lics=staff?getLicences():null, s=getCurrentSeason(), srv=BUREAU_CHIFFRES||{};
    var attente=lics?lics.filter(function(x){ return x.statut&&x.statut!=="validee"&&(!x.saison||x.saison>=s); }).length:srv.attente;
    var actives=lics?lics.filter(function(x){ return x.statut==="validee"&&(x.saison||s)===s; }).length:srv.actives;
    l=[["attente",attente,"Licences en attente",staff?showPendingLicences:null,attente>0],["licencies",actives,"Licences actives",staff?showLicenciesList:null],["equipes",getTeams().length,"Équipes actives",showTeamsList]];
  } else {
    if(hasModulePermission("comptabilite")&&hasPremium()){
      l.push(["solde",essai(function(){ return comptaEur(getComptabiliteTout().filter(function(x){ return !x.virement; }).reduce(function(a,x){ return a+(x.type==="depense"?-1:1)*(Number(x.montant)||0); },0)); }),"Solde du club",function(){ openAdminModule("comptabilite"); }]);
      var ret=essai(function(){ return getFactures().filter(function(f){ return factStatut(f)==="retard"; }).length; });
      l.push(["factures",ret,"Factures en retard",function(){ factOuvrir(); },ret>0]);
    }
    if(hasModulePermission("notesfrais")){ var nf=essai(function(){ return getNotesFrais().filter(function(n){ return n.statut==="soumise"; }).length; }); l.push(["frais",nf,"Notes de frais à valider",function(){ openNotesFrais(); },nf>0]); }
  }
  return l;
}
function bureauChiffresEl(){
  var l=bureauKpis(); if(!l.length) return null;
  var g=document.createElement("div"); g.className="bur-kpis"; g.id="bureau-chiffres";
  l.forEach(function(x){
    var c=document.createElement(x[3]?"button":"div"); c.className="bur-kpi"; c.setAttribute("data-ordre",x[0]); if(x[3]){ c.type="button"; c.onclick=function(){ x[3](); }; } if(x[4]) c.classList.add("alerte");
    c.innerHTML='<strong data-notr>'+authEsc(x[1]==null?"—":String(x[1]))+'</strong><em>'+x[2]+'</em>'; g.appendChild(c);
  });
  // Appui long puis glisser pour changer l'ordre, comme chez le dirigeant (js/03d).
  if(bureauSecretaire()&&typeof gmOrdreActiver==="function"){ gmOrdreAppliquer(g,"chiffres"); gmOrdreActiver(g,"chiffres"); }
  return g;
}

// ── Tâches ──
function bureauOuvertes(){ return BUREAU_TACHES.filter(function(t){ return !t.fait; }).sort(function(a,b){ return String(a.echeance||"9999").localeCompare(String(b.echeance||"9999"))||(a.at||0)-(b.at||0); }); }
function bureauMiennes(){ var moi=bureauUid(); return bureauOuvertes().filter(function(t){ return t.pour===moi; }); }
function bureauFaites(){ return BUREAU_TACHES.filter(function(t){ return t.fait; }).sort(function(a,b){ return (b.faitLe||b.at||0)-(a.faitLe||a.at||0); }).slice(0,20); }
function bureauCocher(id,fait){
  var t=BUREAU_TACHES.find(function(x){ return x.id===id; }); if(!t) return;
  var d=fait?{fait:true,faitPar:bureauUid(),faitLe:Date.now()}:{fait:false,faitPar:"",faitLe:0};
  window.fbSetDoc(bureauRef("bureau_taches",id),d,{merge:true}).then(function(){ Object.assign(t,d); bureauDessiner(); if(typeof gmDeskRender==="function"&&gmDeskOn()) gmDeskRender(); showToast(fait?"Tâche faite":"Tâche remise à faire"); }).catch(bureauErreur);
}
function bureauVue(v){ BUREAU_VUE=v; bureauDessiner(); }
function bureauTachesHtml(){
  var moi=bureauMiennes(), tous=bureauOuvertes(), faites=bureauFaites(), v=BUREAU_VUE||(moi.length||!tous.length?"moi":"tous"), auj=gmAuj(), l=v==="moi"?moi:v==="tous"?tous:faites;
  var onglet=function(k,t,n){ return '<button type="button" aria-pressed="'+(v===k)+'" onclick="bureauVue(\''+k+'\')"><span>'+t+'</span>'+(n==null?'':' <b data-notr>'+n+'</b>')+'</button>'; };
  return '<section class="bur-bloc bur-taches" id="bureau-taches"><h3>Tâches</h3><div class="bur-onglets">'+onglet("moi","À moi",moi.length)+onglet("tous","Tout le bureau",tous.length)+onglet("faites","Faites")+'</div>'+
    (l.length?l.map(function(t){
      var id=gmJs(t.id), retard=!t.fait&&t.echeance&&t.echeance<auj, qui=t.fait?t.faitPar:t.pour;
      return '<div class="bur-tache'+(t.fait?' faite':'')+'"><button type="button" class="bur-rond" aria-label="'+(t.fait?"Remettre à faire":"Marquer comme faite")+'" onclick="bureauCocher(\''+id+'\','+!t.fait+')">'+(t.fait?'✓':'')+'</button>'+
        '<button type="button" class="bur-t" onclick="bureauTacheForm(\''+id+'\')"><b data-notr>'+authEsc(t.titre||"")+'</b>'+(t.fait?(t.faitPar?'<small><span>Faite par</span> <span data-notr>'+authEsc(bureauNom(t.faitPar))+'</span></small>':''):
          '<small'+(retard?' class="retard"':'')+'>'+[retard?'<span>En retard</span>':'',t.echeance?'<span data-notr>'+authEsc(bureauMaj(bureauJour(t.echeance)))+'</span>':'',v==="moi"?'':t.pour?'<span data-notr>'+authEsc(bureauNom(t.pour))+'</span>':'<span>Tout le bureau</span>'].filter(Boolean).join(" · ")+'</small>')+'</button>'+
        (qui&&v!=="moi"?'<i class="bur-av" data-notr aria-hidden="true">'+authEsc(bureauInitiales(bureauNom(qui)))+'</i>':'')+'</div>';
    }).join(""):'<div class="bur-s">'+(v==="moi"?"Rien à faire pour vous.":v==="tous"?"Aucune tâche en cours.":"Aucune tâche faite pour l'instant.")+'</div>')+
    '<button type="button" class="bur-plus" onclick="bureauTacheForm()">+ Nouvelle tâche</button></section>';
}
function bureauNouvelleTache(){ bureauTacheForm(); }
// Depuis le bouton + : les membres du bureau sont lus d'abord (choix « Pour qui »).
function bureauTacheNouvelle(){ if(BUREAU_LU&&Object.keys(BUREAU_MEMBRES).length) return bureauTacheForm(); bureauCharger(function(){ bureauTacheForm(); }); }
function bureauTacheForm(id){
  var t=id?BUREAU_TACHES.find(function(x){ return x.id===id; }):null, moi=bureauUid(); if(id&&!t) return;
  var gens=Object.keys(BUREAU_MEMBRES).filter(function(u){ return u!==moi; }).sort(function(a,b){ return bureauNom(a).localeCompare(bureauNom(b)); });
  if(t&&t.pour&&t.pour!==moi&&gens.indexOf(t.pour)<0) gens.push(t.pour);
  var s=bureauFeuille(t?"Modifier la tâche":"Nouvelle tâche",[["titre","Tâche","text",t&&t.titre],["pour","Pour qui","choix",t?t.pour||"":moi,[[moi,"Moi"]].concat(gens.map(function(u){ return [u,bureauNom(u),1]; }),[["","Tout le bureau"]])],["echeance","Pour quand","date",t&&t.echeance]],function(o,s){
    if(!o.titre) return askAlert("Écrivez la tâche.");
    var d={titre:o.titre,echeance:o.echeance,pour:o.pour,dernier:moi}, fini=function(){ s.modal.remove(); bureauDessiner(); };
    if(t) return window.fbSetDoc(bureauRef("bureau_taches",t.id),d,{merge:true}).then(function(){ Object.assign(t,d); fini(); }).catch(bureauErreur);
    Object.assign(d,{fait:false,par:moi,at:Date.now()});
    window.fbAddDoc(bureauCol("bureau_taches"),d).then(function(r){ BUREAU_TACHES.push(Object.assign({id:r.id},d)); if(BUREAU_VUE==="faites"||(BUREAU_VUE==="moi"&&d.pour!==moi)) BUREAU_VUE="tous"; fini(); showToast(d.pour&&d.pour!==moi?"Tâche envoyée":"Tâche ajoutée"); }).catch(bureauErreur);
  });
  if(t) s.body.appendChild(gmBtn("Supprimer la tâche","ghost",function(){
    askConfirm("Supprimer cette tâche ?",{confirmText:"Supprimer",danger:true}).then(function(ok){ if(!ok) return;
      window.fbDeleteDoc(bureauRef("bureau_taches",t.id)).then(function(){ BUREAU_TACHES=BUREAU_TACHES.filter(function(x){ return x!==t; }); s.modal.remove(); bureauDessiner(); }).catch(bureauErreur); });
  }));
}

// ── Licences à traiter (secrétaire, ordinateur) et ce qui arrive au club ──
function bureauLicencesHtml(){
  if(!bureauSecretaire()||!isStaffUser()) return "";
  var s=getCurrentSeason(), l=getLicences().filter(function(x){ return x.statut&&x.statut!=="validee"&&(!x.saison||x.saison>=s); }).sort(function(a,b){ return (b.statut==="recue")-(a.statut==="recue"); });
  return '<section class="bur-bloc"><h3>Licences à traiter</h3>'+(l.length?l.slice(0,6).map(function(x){
    var f=x.fiche||{}, nom=((f.prenom||"")+" "+(f.nom||"")).trim();
    return '<div class="bur-lic"><div><b'+(nom?' data-notr':'')+'>'+authEsc(nom||"Fiche non remplie")+'</b><small>'+(x.categorie?'<span data-notr>'+authEsc(x.categorie)+'</span> · ':'')+'<span>'+(x.statut==="recue"?"Fiche reçue, à valider":"La famille doit remplir la fiche")+'</span></small></div><button type="button" onclick="bureauLicence(\''+gmJs(x.code)+'\')">Ouvrir</button></div>';
  }).join("")+(l.length>6?'<button type="button" class="bur-plus" onclick="openAdminModule(\'licences\')">Tout voir</button>':''):'<div class="bur-s">Tout est à jour.</div>')+'</section>';
}
function bureauLicence(code){ stack=["bureau"]; openLicenceDetail(code); }
function bureauVenirHtml(){
  var l=getVisibleEvents().filter(function(e){ return !e.cancelled&&!gmRdvFini(e); }).sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); }).slice(0,4);
  return l.length?'<section class="bur-bloc"><h3>À venir au club</h3>'+l.map(function(e){ return '<div class="bur-lic"><div><b data-notr>'+authEsc(e.titre||"")+'</b><small data-notr>'+authEsc([bureauMaj(bureauJour(e.date)),e.heure,e.lieu].filter(Boolean).join(" · "))+'</small></div></div>'; }).join("")+
    '<button type="button" class="bur-plus" onclick="navToCoach(\'calendrier\')">Calendrier</button></section>':'';
}
function bureauAccesEl(){
  var vus={licences:bureauSecretaire(),comptabilite:!bureauSecretaire(),notesfrais:!bureauSecretaire()};
  var acces=ADMIN_MODULES.filter(function(m){ return BUREAU_GRANTABLE.indexOf(m.id)>=0&&hasModulePermission(m.id)&&!(vus[m.id]&&bureauKpis().length); }); if(!acces.length||gmGerantDirigeant()) return null;
  var z=document.createElement("section"); z.className="bur-bloc"; z.innerHTML="<h3>Vos accès</h3>"; var g=document.createElement("div"); g.className="bur-grille"; z.appendChild(g);
  acces.forEach(function(m){ var c=document.createElement("button"); c.type="button"; c.className="bur-carte"; c.innerHTML='<span>'+authEsc(m.name)+'</span>'; c.onclick=function(){ stack=["bureau"]; openAdminModule(m.id); }; g.appendChild(c); });
  return z;
}
function bureauTitre(t){ var h=document.createElement("div"); h.className="evts-mois"; h.textContent=t; return h; }

// ── Dessin ──
function bureauDessiner(){
  var el=document.getElementById("bureau-content"), ecran=document.getElementById("scr-bureau"); if(!el||!ecran||!ecran.classList.contains("on")) return;
  var pc=gmDeskOn(), mod=!pc&&gm3Actif(), haut=document.getElementById("main-scroll"), y=haut?haut.scrollTop:0;
  el.innerHTML=""; el.className=pc?"bur-pc":mod?"bur-mod":"bur-tel";
  var poser=function(z,x){ if(!x) return; if(typeof x==="string") z.insertAdjacentHTML("beforeend",x); else z.appendChild(x); };
  var secretariat=function(z){ if(!gmGerant()) return; var b=document.createElement("section"); b.className="bur-bloc"; secretariatDessiner(b); z.appendChild(b); };
  if(pc){
    var u=window.ASMB_USER||{}, t=BUREAU_TITRES[u.titre], jour=bureauMaj(new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}));
    el.innerHTML='<div class="dk-head"><div><h1><span>Bonjour</span>'+(u.prenom?' <span data-notr>'+authEsc(u.prenom)+'</span>':'')+'</h1><div class="dk-sub"><span>'+(gmGerantDirigeant()?"Dirigeant":t?t.label:"Membre du bureau")+'</span> · <span>'+authEsc(jour)+'</span></div></div>'+
      '<div class="dk-head-act">'+(gmGerant()?'<button type="button" class="dk-cta" onclick="secNote()">Note d\'information</button>':'')+'<button type="button" class="dk-cta dk-cta-main" onclick="bureauTacheForm()">+ Nouvelle tâche</button></div></div>';
    poser(el,bureauChiffresEl());
    var c=document.createElement("div"); c.className="dk-cols"; c.innerHTML='<div class="dk-col-a"></div><div class="dk-col-b"></div>'; el.appendChild(c);
    poser(c.firstChild,bureauTachesHtml()); poser(c.firstChild,bureauLicencesHtml());
    poser(c.lastChild,bureauReunionHtml()); secretariat(c.lastChild); poser(c.lastChild,bureauVenirHtml());
  } else {
    if(mod){ var tete=document.createElement("div"); tete.className="gm3-tete"; bureauHaut().forEach(function(x){ tete.appendChild(x); }); el.appendChild(tete); } else poser(el,bureauReunionHtml());
    poser(el,bureauChiffresEl()); poser(el,bureauTachesHtml()); secretariat(el); poser(el,bureauVenirHtml()); poser(el,bureauAccesEl());
  }
  if(haut) haut.scrollTop=y;
}
// Moderne : la réunion en grand, sans carte.
function bureauHaut(){
  var r=bureauReunion(), d=r&&new Date(r.date+"T12:00:00"), j=r&&Math.round((d-new Date(gmAuj()+"T12:00:00"))/864e5);
  var h=r?gm3Hero("Prochaine réunion",j===0?gmT("Aujourd'hui"):j===1?gmT("Demain"):d.toLocaleDateString("fr-FR",{day:"numeric",month:"short"}),'<b data-notr>'+authEsc([j>1?bureauMaj(d.toLocaleDateString("fr-FR",{weekday:"long"})):"",r.heure&&r.heure.replace(":","h")].filter(Boolean).join(" · "))+'</b>'+(r.lieu?'<br><span data-notr>'+authEsc(r.lieu)+'</span>':'')):
    gm3Hero("Bureau",(window.ASMB_USER||{}).prenom||clubTitle(),"<span>Aucune réunion prévue</span>");
  var l=[h], z;
  if(r){ z=document.createElement("div"); z.className="bev3-rep"; z.innerHTML=bureauBoutonsVenir(r)+bureauQui(r); l.push(z); }
  if(bureauCrAFaire()){ z=document.createElement("div"); z.className="bur-mcr"; z.innerHTML=bureauCrBouton(); l.push(z); }
  var g=[{id:"reu",ic:"cal",label:r?"Modifier":"Fixer une réunion",go:bureauReunionForm}];
  if(r&&gmGerant()) g.push({id:"conv",ic:"convocation",label:"Convocation",go:function(){ secConvocation(r); }},{id:"cr",ic:"fichier",label:"Compte rendu",go:bureauCrEcrire});
  g.push({id:"msg",ic:"message",label:"Message",go:function(){ navToCoach("communaute"); }});
  l.push(gm3Gestes(g)); return l;
}

// Petit formulaire en feuille : champs [clé, libellé, type, valeur, choix]. choix : [valeur, texte, nom de personne ?].
function bureauFeuille(titre, champs, valider, bouton){
  var s=gmSheet(titre), v={};
  champs.forEach(function(c){
    var l=document.createElement("label"); l.className="bur-champ"; var n=document.createElement("span"); n.textContent=c[1];
    var i=document.createElement(c[2]==="textarea"?"textarea":c[2]==="choix"?"select":"input"); i.className="form-input";
    if(c[2]==="choix") c[4].forEach(function(o){ var x=document.createElement("option"); x.value=o[0]; x.textContent=o[1]; if(o[2]) x.setAttribute("data-notr",""); i.appendChild(x); });
    else if(c[2]==="textarea"){ i.rows=4; i.maxLength=4000; } else { i.type=c[2]; if(c[2]==="text") i.maxLength=100; }
    i.value=c[3]||"";
    l.appendChild(n); l.appendChild(i); s.body.appendChild(l); v[c[0]]=i;
  });
  var ok=gmBtn(bouton||"Enregistrer","primary",function(){ var o={}; Object.keys(v).forEach(function(k){ o[k]=v[k].value.trim(); }); valider(o,s); });
  ok.style.cssText+=";width:100%;margin-top:14px"; s.body.appendChild(ok);
  return s;
}
function bureauReunionForm(){
  var a=bureauReunion(), r=a||{titre:(BUREAU_REUNION||{}).titre,heure:(BUREAU_REUNION||{}).heure,lieu:(BUREAU_REUNION||{}).lieu};
  var ecrire=function(){
    var s=bureauFeuille(a?"Modifier la réunion":"Fixer une réunion",[["titre","Titre","text",r.titre||"Réunion du bureau"],["date","Date","date",r.date],["heure","Heure","time",r.heure],["lieu","Lieu","text",r.lieu],["ordre","Ordre du jour","textarea",r.ordre]],function(o,s){
      if(!o.titre||!o.date) return askAlert("Indiquez un titre et une date.");
      if(o.date<gmAuj()) return askAlert("Cette date est déjà passée.");
      // Même jour et même heure : les réponses restent. Sinon chacun répond à nouveau.
      var d={titre:o.titre,date:o.date,heure:o.heure,lieu:o.lieu,ordre:o.ordre,presents:a&&a.date===o.date&&(a.heure||"")===o.heure?(a.presents||{}):{}};
      window.fbSetDoc(bureauRef("bureau_reunions","prochaine"),d).then(function(){ BUREAU_REUNION=Object.assign({id:"prochaine"},d); s.modal.remove(); bureauDessiner(); }).catch(bureauErreur);
    });
    if(a&&gmGerantDirigeant()) s.body.appendChild(gmBtn("Annuler la réunion","ghost",function(){
      askConfirm("Annuler cette réunion ?",{confirmText:"Annuler la réunion",cancelText:"Garder",danger:true}).then(function(ok){ if(!ok) return;
        window.fbDeleteDoc(bureauRef("bureau_reunions","prochaine")).then(function(){ BUREAU_REUNION=null; s.modal.remove(); bureauDessiner(); }).catch(bureauErreur); });
    }));
  };
  // La réunion passée n'a pas de compte rendu : elle serait perdue en fixant la suivante.
  if(bureauCrAFaire()) return askConfirm("La dernière réunion n'a pas de compte rendu. Fixer la suivante quand même ?",{confirmText:"Fixer la suivante"}).then(function(ok){ if(ok) ecrire(); });
  ecrire();
}

// ── Menu de gauche (ordinateur) ──
function bureauAller(f){ return function(){ stack=["bureau"]; f(); }; }
function bureauVers(id){ return function(){ if(!document.getElementById("scr-bureau").classList.contains("on")) bureauOuvrir(); setTimeout(function(){ var b=document.querySelector(id); if(b) b.scrollIntoView({block:"start",behavior:"smooth"}); },80); }; }
var GM_DESK_BUREAU=[
  {id:"b-accueil",label:"Accueil",grp:"Mon bureau",ic:"home",scr:["bureau"],go:function(){ navToCoach("bureau"); }},
  {id:"b-taches",label:"Tâches",grp:"Mon bureau",ic:"check",scr:[],go:bureauVers("#bureau-taches"),n:function(){ return bureauMiennes().length; }},
  {id:"b-reunions",label:"Réunions",grp:"Mon bureau",ic:"users",scr:[],go:bureauVers(".bur-reunion")},
  {id:"licences",label:"Licences",grp:"Secrétariat",ic:"card",mod:"licences",scr:["licences","licence-detail"]},
  {id:"inscriptions",label:"Joueurs",grp:"Secrétariat",ic:"users",mod:"inscriptions",scr:["inscriptions","player-history"]},
  {id:"equipes",label:"Équipes",grp:"Secrétariat",ic:"team",mod:"equipes",scr:["equipes"]},
  {id:"b-cr",label:"Comptes rendus",grp:"Secrétariat",ic:"book",scr:[],si:function(){ return gmGerant(); },go:function(){ secComptesRendus(); }},
  {id:"b-att",label:"Attestations",grp:"Secrétariat",ic:"receipt",scr:[],si:function(){ return gmGerant(); },go:function(){ secAttestations(); }},
  {id:"comptabilite",label:"Comptabilité",grp:"Gestion",ic:"euro",mod:"comptabilite",scr:["comptabilite","analyse"]},
  {id:"factures",label:"Factures",grp:"Gestion",ic:"receipt",mod:"comptabilite",scr:[],go:function(){ factOuvrir(); }},
  {id:"notesfrais",label:"Notes de frais",grp:"Gestion",ic:"receipt",mod:"notesfrais",scr:[]},
  {id:"inventaire",label:"Buvette & stock",grp:"Gestion",ic:"cup",mod:"inventaire",scr:["inventaire"]},
  {id:"sponsors",label:"Sponsors",grp:"Gestion",ic:"star",mod:"sponsors",scr:["sponsors"]},
  {id:"planning",label:"Planning",grp:"Club",ic:"cal",mod:"planning",scr:["planning"]},
  {id:"b-cal",label:"Calendrier",grp:"Club",ic:"cal",scr:["calendrier"],go:function(){ navToCoach("calendrier"); }},
  {id:"documents",label:"Documents",grp:"Club",ic:"file",mod:"documents",scr:["documents"]},
  {id:"communaute",label:"Communauté",grp:"Club",ic:"chat",scr:["communaute","chat"],go:function(){ navToCoach("communaute"); }},
  {id:"b-annuaire",label:"Annuaire",grp:"Club",ic:"team",scr:["annuaire"],go:bureauAller(function(){ openAnnuaire(); })},
  {id:"b-parametres",label:"Paramètres",grp:"Club",ic:"gear",scr:["parametres"],go:bureauAller(function(){ openParametres(); })} // en pied de menu
];
