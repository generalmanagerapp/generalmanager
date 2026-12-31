/* ===== 11d-bureau.js — Accueil du Bureau : à faire, prochaine réunion, accès ===== */
// bureau_taches/{id} {titre, echeance, fait, par, at} · bureau_reunions/prochaine {titre, date, heure, lieu, presents:{uid:true}}

var BUREAU_TACHES=[], BUREAU_REUNION=null, BUREAU_CHIFFRES=null;

function bureauUid(){ return String((window.ASMB_USER&&window.ASMB_USER.uid)||""); }
function bureauCol(c){ return window.fbCollection(window.fbDb,c); }
function bureauRef(c,id){ return window.fbDoc(window.fbDb,c,id); }
function bureauErreur(x){ askAlert("Erreur : "+((x&&x.code)||x)); }
function bureauJour(d){ return new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}); }

function bureauOuvrir(){
  stack=["bureau"]; showScr("bureau"); bureauDessiner();
  if(!window.fbGetDocs||!window.fbDb) return;
  Promise.all([
    window.fbGetDocs(bureauCol("bureau_taches")).then(function(s){ var l=[]; s.forEach(function(d){ l.push(Object.assign({},d.data(),{id:d.id})); }); BUREAU_TACHES=l; }),
    window.fbGetDocs(bureauCol("bureau_reunions")).then(function(s){ var r=null, cr=[]; s.forEach(function(d){ if(d.id==="prochaine") r=d.data(); else if(d.id.indexOf("cr_")===0) cr.push(Object.assign({},d.data(),{id:d.id})); }); BUREAU_REUNION=r; BUREAU_CR=cr; })
  ]).then(bureauDessiner).catch(function(){});
  if(bureauSecretaire()) window.fbGetDoc(bureauRef("bureau_chiffres","accueil")).then(function(s){ BUREAU_CHIFFRES=(s&&s.exists()&&s.data())||null; bureauDessiner(); }).catch(function(){});
}
function bureauSecretaire(){ return ((window.ASMB_USER||{}).titre)==="secretaire"; }

// Secrétaire : le haut de l'accueil du dirigeant (jour, chiffres clés, événement en cours). Les fiches de licence
// (santé, mineurs) restent fermées à un compte Bureau : le nombre en attente vient du serveur, sans ouvrir la liste.
function bureauAccueilSecretaire(el){
  var auj=new Date().toISOString().slice(0,10), events=getEvents(), staff=isStaffUser(), h=document.createElement("div");
  h.className="bur-hero"; h.id="bureau-hero";
  h.innerHTML='<div class="js-club-name" data-notr></div><div id="bureau-evt" style="display:none"><div id="bureau-evt-title" class="bur-h1" data-notr></div><div id="bureau-evt-sub" class="bur-h2"></div></div>'+
    '<div id="bureau-sans-evt" style="display:none"><div data-line1 class="bur-h1"></div><div data-line2 class="bur-h2"></div></div>';
  h.firstChild.textContent=clubLabel(); el.appendChild(h);
  fillTodayHero("bureau-evt","bureau-sans-evt",null);
  el.appendChild(bureauTitre("Chiffres clés"));
  var g=document.createElement("div"); g.className="bur-grille"; g.id="bureau-chiffres";
  var lics=staff?getLicences():null, saison=getCurrentSeason(), srv=BUREAU_CHIFFRES||{};
  var actives=lics?lics.filter(function(l){ return l.statut==="validee"&&(l.saison||saison)===saison; }).length:srv.actives;
  var attente=lics?lics.filter(function(l){ return l.statut&&l.statut!=="validee"; }).length:srv.attente;
  [[actives,"Licences actives",staff?showLicenciesList:null,"var(--dkg)"],
   [attente,"Licences en attente",staff?showPendingLicences:null,attente>0?"#C2560A":"var(--txt)"],
   [getTeams().length,"Équipes actives",showTeamsList,"var(--txt)"]].forEach(function(x){
    var c=document.createElement(x[2]?"button":"div"); c.className="bur-carte"; if(x[2]){ c.type="button"; c.onclick=x[2]; }
    c.setAttribute("data-ordre",x[1]==="Licences actives"?"licencies":x[1]==="Licences en attente"?"attente":"equipes");
    var n=document.createElement("strong"); n.setAttribute("data-notr",""); n.textContent=x[0]==null?"—":x[0]; n.style.color=x[3];
    var t=document.createElement("em"); t.textContent=x[1]; c.appendChild(n); c.appendChild(t); g.appendChild(c);
  });
  el.appendChild(g);
  // Appui long puis glisser pour changer l'ordre, comme chez le dirigeant (js/03d).
  if(typeof gmOrdreActiver==="function"){ gmOrdreAppliquer(g,"chiffres"); gmOrdreActiver(g,"chiffres"); }
  var ec=document.createElement("div"); ec.innerHTML=dashEnCours(events,auj); el.appendChild(ec);
}

// Le chiffre d'une case d'accès : [valeur, légende].
function bureauChiffre(id){
  if(id==="comptabilite"){
    if(!hasPremium()) return ["🔒","Premium"];
    var s=getComptabilite().reduce(function(t,l){ return t+(l.type==="depense"?-1:1)*(Number(l.montant)||0); },0);
    return [evtPrix(Math.round(s*100)/100),"Solde"];
  }
  if(id==="sponsors") return [String(getSponsors().filter(function(x){ return SP_ETAPES_EN_COURS.indexOf(x.statut)>=0; }).length),"En cours"];
  if(id==="notesfrais") return [String(getNotesFrais().filter(function(n){ return n.statut==="soumise"; }).length),"À valider"];
  return ["",getAdminCount(id)];
}

function bureauTitre(t){ var h=document.createElement("div"); h.className="evts-mois"; h.textContent=t; return h; }
function bureauDessiner(){
  var el=document.getElementById("bureau-content"); if(!el) return;
  el.innerHTML="";
  var auj=new Date().toISOString().slice(0,10);

  if(bureauSecretaire()) bureauAccueilSecretaire(el);

  el.appendChild(bureauTitre("À faire"));
  var liste=document.createElement("div"); liste.className="bur-carte";
  var taches=BUREAU_TACHES.filter(function(t){ return !t.fait; }).sort(function(a,b){ return String(a.echeance||"9999")<String(b.echeance||"9999")?-1:1; });
  if(!taches.length){ var v=document.createElement("div"); v.className="bur-vide"; v.textContent="Rien à faire pour le moment"; liste.appendChild(v); }
  taches.forEach(function(t){
    var l=document.createElement("div"); l.className="bur-tache";
    var retard=t.echeance&&t.echeance<auj;
    l.innerHTML='<button type="button" aria-label="Fait"></button><div><b data-notr>'+authEsc(t.titre||"")+'</b>'+(t.echeance?'<span'+(retard?' class="retard"':'')+'>'+(retard?'<span>En retard</span> · ':'')+authEsc(bureauJour(t.echeance))+'</span>':'')+'</div>';
    l.querySelector("button").onclick=function(){
      window.fbSetDoc(bureauRef("bureau_taches",t.id),{fait:true},{merge:true}).then(function(){ t.fait=true; bureauDessiner(); }).catch(bureauErreur);
    };
    liste.appendChild(l);
  });
  el.appendChild(liste);
  var plus=gmBtn("+ Nouvelle tâche","primary",bureauNouvelleTache); plus.style.cssText+=";width:100%;margin-top:8px"; el.appendChild(plus);

  el.appendChild(bureauTitre("Prochaine réunion"));
  var r=BUREAU_REUNION&&BUREAU_REUNION.date>=auj?BUREAU_REUNION:null, carte=document.createElement("div"); carte.className="bur-carte"; carte.classList.add("bur-reunion");
  if(r){
    var viens=!!(r.presents&&r.presents[bureauUid()]), nb=Object.keys(r.presents||{}).filter(function(k){ return r.presents[k]; }).length;
    carte.innerHTML='<div><b data-notr>'+authEsc(r.titre||"")+'</b><span data-notr>'+authEsc(bureauJour(r.date)+(r.heure?" · "+r.heure:"")+(r.lieu?" · "+r.lieu:""))+'</span><span><span data-notr>'+nb+'</span> <span>présents</span></span></div>';
    var b=gmBtn(viens?"✓ Je viens":"Je viens",viens?"primary":"ghost",function(){
      var p={}; p[bureauUid()]=!viens;
      window.fbSetDoc(bureauRef("bureau_reunions","prochaine"),{presents:p},{merge:true}).then(function(){ r.presents=Object.assign({},r.presents,p); bureauDessiner(); }).catch(bureauErreur);
    });
    carte.appendChild(b);
    if(gmGerant()){
      var rang=gmRow(carte);
      rang.appendChild(gmBtn("Convocation","ghost",function(){ secConvocation(r); }));
      rang.appendChild(gmBtn("Compte rendu","ghost",function(){ secRediger({titre:r.titre,date:r.date,presents:r.presents,ordre:r.ordre}); }));
    }
  } else { carte.innerHTML='<div class="bur-vide">Aucune réunion prévue</div>'; }
  el.appendChild(carte);
  var fixer=gmBtn(r?"Changer la réunion":"Fixer une réunion","ghost",bureauReunionForm); fixer.style.cssText+=";width:100%;margin-top:8px"; el.appendChild(fixer);

  if(typeof secretariatDessiner==="function") secretariatDessiner(el);

  var acces=ADMIN_MODULES.filter(function(m){ return BUREAU_GRANTABLE.indexOf(m.id)>=0&&hasModulePermission(m.id); });
  if(acces.length){
    el.appendChild(bureauTitre("Vos accès"));
    var g=document.createElement("div"); g.className="bur-grille";
    acces.forEach(function(m){
      var c=document.createElement("button"); c.type="button"; c.className="bur-carte";
      var x=["",""]; try{ x=bureauChiffre(m.id); }catch(e){}
      c.innerHTML='<span>'+authEsc(m.name)+'</span>'+(x[0]?'<strong data-notr>'+authEsc(x[0])+'</strong>':'')+'<span>'+authEsc(x[1])+'</span>';
      c.onclick=function(){ openAdminModule(m.id); };
      g.appendChild(c);
    });
    el.appendChild(g);
  }
}

// Petit formulaire en feuille : champs [clé, libellé, type].
function bureauFeuille(titre, champs, valider, bouton){
  var s=gmSheet(titre), v={};
  champs.forEach(function(c){
    var l=document.createElement("label"); l.className="bur-champ"; var n=document.createElement("span"); n.textContent=c[1];
    var i=document.createElement(c[2]==="textarea"?"textarea":"input"); i.className="form-input"; if(c[2]==="textarea"){ i.rows=4; i.maxLength=4000; } else { i.type=c[2]; if(c[2]==="text") i.maxLength=100; } i.value=c[3]||"";
    l.appendChild(n); l.appendChild(i); s.body.appendChild(l); v[c[0]]=i;
  });
  var ok=gmBtn(bouton||"Enregistrer","primary",function(){ var o={}; Object.keys(v).forEach(function(k){ o[k]=v[k].value.trim(); }); valider(o,s); });
  ok.style.cssText+=";width:100%;margin-top:14px"; s.body.appendChild(ok);
}
function bureauNouvelleTache(){
  bureauFeuille("Nouvelle tâche",[["titre","Tâche","text"],["echeance","Échéance","date"]],function(o,s){
    if(!o.titre) return askAlert("Écrivez la tâche.");
    var t={titre:o.titre,echeance:o.echeance,fait:false,par:bureauUid(),at:Date.now()};
    window.fbAddDoc(bureauCol("bureau_taches"),t).then(function(d){ BUREAU_TACHES.push(Object.assign({id:d.id},t)); s.modal.remove(); bureauDessiner(); }).catch(bureauErreur);
  });
}
function bureauReunionForm(){
  var r=BUREAU_REUNION||{};
  bureauFeuille("Réunion",[["titre","Titre","text",r.titre||"Réunion du bureau"],["date","Date","date",r.date],["heure","Heure","time",r.heure],["lieu","Lieu","text",r.lieu],["ordre","Ordre du jour","textarea",r.ordre]],function(o,s){
    if(!o.titre||!o.date) return askAlert("Indiquez un titre et une date.");
    var d={titre:o.titre,date:o.date,heure:o.heure,lieu:o.lieu,ordre:o.ordre,presents:{}};
    window.fbSetDoc(bureauRef("bureau_reunions","prochaine"),d).then(function(){ BUREAU_REUNION=d; s.modal.remove(); bureauDessiner(); }).catch(bureauErreur);
  });
}
