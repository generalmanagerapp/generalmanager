/* ===== 11e-secretariat.js — Secrétariat (accueil du Bureau, dirigeant et secrétaire) ===== */
// Comptes rendus de réunion (bureau_reunions/cr_*), convocation, liste des adhérents (Excel),
// attestations (PDF), note d'information (canal Général) et rappels des démarches (bureau_taches).

var BUREAU_CR=[];

function secNomClub(){ return (typeof clubLabel==="function"&&clubLabel())||""; }
function secDateFr(d){ return d?new Date(d+"T12:00:00").toLocaleDateString("fr-FR"):""; }
function secBouton(titre, sous, action){
  var c=document.createElement("button"); c.type="button"; c.className="bur-carte";
  var a=document.createElement("span"); a.textContent=titre; var b=document.createElement("span"); b.textContent=sous;
  c.appendChild(a); c.appendChild(b); c.onclick=action; return c;
}
// Sans liste : tout (écran Bureau). Avec liste : seulement les cartes choisies (accueil du dirigeant).
function secretariatDessiner(el, ids){
  if(!gmGerant()) return;
  // « Bureau » : seulement sur l'accueil du dirigeant, pour ouvrir l'écran des tâches et de la réunion.
  var cartes=(ids?[["bureau","Tâches et réunions","Ouvrir le bureau",bureauOuvrir]]:[]).concat([["cr","Comptes rendus","Réunions passées",secComptesRendus],
   ["adherents","Liste des adhérents","Coordonnées en Excel",secExporterAdherents],
   ["attestations","Attestations","PDF pour les familles",secAttestations],
   ["note","Note d'information","À tout le club",secNote],
   ["demarches","Démarches","Rappels à ne pas oublier",secDemarches]]).filter(function(x){ return !ids||ids.indexOf(x[0])>=0; });
  if(!cartes.length) return;
  el.appendChild(bureauTitre(ids?"Bureau":"Secrétariat"));
  var g=document.createElement("div"); g.className="bur-grille"; g.id="bureau-secretariat";
  cartes.forEach(function(x){ g.appendChild(secBouton(x[1],x[2],x[3])); });
  el.appendChild(g);
}

// Texte en plusieurs pages, avec le nom du club en tête.
function secPdf(titre, blocs, fichier, signature, enData){
  var doc=new window.jspdf.jsPDF(), y=20;
  function ligne(t, taille, gras){
    doc.setFont("helvetica",gras?"bold":"normal"); doc.setFontSize(taille); doc.setTextColor(30,30,30);
    doc.splitTextToSize(String(t),170).forEach(function(l){ if(y>275){ doc.addPage(); y=20; } doc.text(l,20,y); y+=taille*0.5; });
  }
  ligne(secNomClub(),11,true); y+=6; ligne(titre,16,true); y+=4;
  blocs.forEach(function(b){ if(b[0]){ y+=4; ligne(b[0],11,true); } ligne(b[1],11,false); });
  if(signature){ if(y>235){ doc.addPage(); y=20; } y+=12; sigDessiner(doc,signature,110,y); }
  if(enData) return doc.output("datauristring");
  doc.save(fichier);
}
function secSigner(faire){ if(typeof sigAvant==="function") sigAvant(faire); else faire(null); }

// ── Convocation et compte rendu ──
function secConvocation(r){
  var t=r.titre+"\n"+bureauJour(r.date)+(r.heure?" · "+r.heure:"")+(r.lieu?" · "+r.lieu:"")+(r.ordre?"\n\nOrdre du jour :\n"+r.ordre:"")+"\n\n"+secNomClub();
  if(navigator.share) return navigator.share({text:t}).catch(function(){});
  navigator.clipboard.writeText(t).then(function(){ showToast("Convocation copiée"); });
}
function secRediger(r, apres){
    bureauFeuille("Compte rendu",[["titre","Titre","text",r.titre||"Réunion du bureau"],["date","Date","date",r.date],["presents","Présents","textarea",r.presents],["ordre","Ordre du jour","textarea",r.ordre],["texte","Ce qui a été décidé","textarea",r.texte]],function(o,s){
      if(!o.titre||!o.date) return askAlert("Indiquez un titre et une date.");
      var id=r.id||("cr_"+o.date+"_"+Date.now()), d={titre:o.titre,date:o.date,presents:o.presents,ordre:o.ordre,texte:o.texte,par:bureauUid(),at:Date.now()};
      window.fbSetDoc(bureauRef("bureau_reunions",id),d).then(function(){
        BUREAU_CR=BUREAU_CR.filter(function(x){ return x.id!==id; }).concat([Object.assign({id:id},d)]);
        s.modal.remove(); showToast("Compte rendu enregistré"); if(apres) apres();
      }).catch(bureauErreur);
    });
}
function secCrPdf(c){
  secSigner(function(sg){
    secPdf("Compte rendu : "+c.titre,[["Date",secDateFr(c.date)],["Présents",c.presents||"-"],["Ordre du jour",c.ordre||"-"],["Décisions",c.texte||"-"]],"compte-rendu-"+c.date+".pdf",sg);
  });
}
// Relus à l'ouverture : on peut venir de l'accueil du dirigeant, sans être passé par le Bureau.
function secComptesRendus(){
  if(!window.fbGetDocs||!window.fbDb) return secListeCr();
  window.fbGetDocs(bureauCol("bureau_reunions")).then(function(s){
    var l=[]; s.forEach(function(d){ if(d.id.indexOf("cr_")===0) l.push(Object.assign({},d.data(),{id:d.id})); }); BUREAU_CR=l; secListeCr();
  }).catch(secListeCr);
}
function secListeCr(){
  var s=gmSheet("Comptes rendus");
  var rouvrir=function(){ s.modal.remove(); secListeCr(); };
  s.body.appendChild(gmBtn("+ Nouveau compte rendu","primary",function(){ secRediger({date:new Date().toISOString().slice(0,10)},rouvrir); }));
  var l=BUREAU_CR.slice().sort(function(a,b){ return a.date<b.date?1:-1; });
  if(!l.length){ var v=document.createElement("div"); v.className="bur-vide"; v.style.marginTop="14px"; v.textContent="Aucun compte rendu pour le moment"; s.body.appendChild(v); }
  l.forEach(function(c){
    var d=document.createElement("div"); d.className="bur-carte"; d.style.marginTop="10px";
    d.innerHTML='<b data-notr></b><div class="bur-vide" data-notr></div>';
    d.firstChild.textContent=c.titre; d.lastChild.textContent=secDateFr(c.date);
    var r=gmRow(d);
    r.appendChild(gmBtn("PDF","primary",function(){ secCrPdf(c); }));
    r.appendChild(gmBtn("Modifier","ghost",function(){ secRediger(c,rouvrir); }));
    s.body.appendChild(d);
  });
}

// ── Liste des adhérents ──
function secAdherents(){
  var saison=getCurrentSeason();
  return getLicences().filter(function(l){ return l.fiche&&(l.saison||saison)===saison; })
    .sort(function(a,b){ return String(a.fiche.nom||"").localeCompare(String(b.fiche.nom||""),"fr"); });
}
function secLignesAdherents(liste){
  return liste.map(function(l){ var f=l.fiche||{};
    return [f.nom||"",f.prenom||"",secDateFr(f.naissance),l.categorie||"",l.statut==="validee"?"Validée":"En attente",f.telephone||"",f.emailLic||l.email||"",f.respNom||"",f.respTel||"",f.respEmail||"",[f.adresse,f.cp,f.ville].filter(Boolean).join(" ")];
  });
}
function secExporterAdherents(){
  var l=secAdherents(); if(!l.length) return askAlert("Aucune fiche à exporter.");
  exporterXlsx(clubSlug()+"_adherents_"+exportDateStr()+".xlsx",[{nom:"Adhérents",entetes:["Nom","Prénom","Naissance","Catégorie","Fiche","Téléphone","E-mail","Responsable","Tél responsable","E-mail responsable","Adresse"],lignes:secLignesAdherents(l)}]);
}

// ── Attestations ──
function secTexteAttestation(l, saison){
  var f=l.fiche||{}, paye=typeof licenceMontantPaye==="function"?Number(licenceMontantPaye(l))||0:0;
  return "Je soussigné(e), représentant(e) de "+secNomClub()+", atteste que "+(f.prenom||"")+" "+(f.nom||"")+
    (f.naissance?", né(e) le "+secDateFr(f.naissance)+",":"")+" est adhérent(e) du club pour la saison "+saison+"."+
    (paye>0?"\n\nMontant réglé : "+paye.toFixed(2).replace(".",",")+" €.":"")+
    "\n\nAttestation établie pour servir et valoir ce que de droit.";
}
function secAttestations(){
  var s=gmSheet("Attestations"), saison=getCurrentSeason();
  var onglets=gmRow(s.body);
  onglets.appendChild(gmBtn("Adhésion","primary",function(){}));
  onglets.appendChild(gmBtn("Stages et camps","soft",function(){ s.modal.remove(); secAttStages(); }));
  var tous=secAdherents().filter(function(l){ return l.statut==="validee"; });
  var i=document.createElement("input"); i.className="form-input"; i.type="search"; i.placeholder="Rechercher un nom"; s.body.appendChild(i);
  var liste=document.createElement("div"); s.body.appendChild(liste);
  function dessiner(){
    liste.innerHTML="";
    var q=i.value.trim().toLowerCase(), l=tous.filter(function(x){ return !q||((x.fiche.prenom||"")+" "+(x.fiche.nom||"")).toLowerCase().indexOf(q)>=0; });
    if(!l.length){ var v=document.createElement("div"); v.className="bur-vide"; v.style.marginTop="14px"; v.textContent="Aucune licence validée trouvée"; liste.appendChild(v); }
    l.slice(0,30).forEach(function(x){
      var b=document.createElement("button"); b.type="button"; b.className="bur-carte"; b.style.marginTop="8px"; b.setAttribute("data-notr","");
      b.textContent=(x.fiche.nom||"")+" "+(x.fiche.prenom||"");
      b.onclick=function(){ secSigner(function(sg){ secPdf("Attestation d'adhésion",[["",secTexteAttestation(x,saison)],["","Fait le "+new Date().toLocaleDateString("fr-FR")]],"attestation-"+String(x.fiche.nom||"").replace(/[^A-Za-z0-9]+/g,"-")+".pdf",sg); }); };
      liste.appendChild(b);
    });
  }
  i.oninput=dessiner; dessiner();
}

// ── Attestations de stage : la liste vient du serveur (fonction attestationStage), sans ouvrir les inscriptions ──
var SEC_ATT_URL="https://europe-west1-asmb-app.cloudfunctions.net/attestationStage";
function secAttAppel(corps){
  var u=window.fbAuth&&window.fbAuth.currentUser;
  if(!u||window.GM_DEMO) return Promise.reject(new Error("connexion"));
  return u.getIdToken().then(function(j){
    return fetch(SEC_ATT_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+j},body:JSON.stringify(Object.assign({clubId:window.CURRENT_CLUB_ID},corps))});
  }).then(function(r){ return r.json().then(function(d){ if(!r.ok) throw new Error(d.erreur||""); return d; }); });
}
function secTexteStage(x,ev){
  var du=secDateFr(ev.date), au=secDateFr(ev.dateFin||ev.date);
  return "Je soussigné(e), représentant(e) de "+secNomClub()+", atteste que "+x.prenom+" "+x.nom+
    (x.naissance?", né(e) le "+secDateFr(x.naissance)+",":"")+" a participé au stage « "+ev.titre+" » "+(du===au?"le "+du:"du "+du+" au "+au)+"."+
    "\n\nJours présents : "+x.jours.map(secDateFr).join(", ")+"."+
    (x.montant>0?"\n\nMontant réglé : "+x.montant.toFixed(2).replace(".",",")+" €.":"")+
    "\n\nAttestation établie pour servir et valoir ce que de droit.";
}
// Le même contenu que secPdf, rendu en adresse « data: » pour partir dans la messagerie.
function secPdfStage(x,ev,sg,envoyer){
  var blocs=[["",secTexteStage(x,ev)],["","Fait le "+new Date().toLocaleDateString("fr-FR")]];
  return secPdf("Attestation de stage",blocs,"attestation-"+String(x.nom).replace(/[^A-Za-z0-9]+/g,"-")+".pdf",sg,envoyer);
}
function secAttStages(){
  var s=gmSheet("Attestations");
  var onglets=gmRow(s.body);
  onglets.appendChild(gmBtn("Adhésion","soft",function(){ s.modal.remove(); secAttestations(); }));
  onglets.appendChild(gmBtn("Stages et camps","primary",function(){}));
  var jour=new Date().toLocaleDateString("fr-CA");
  var l=getEvents().filter(function(e){ return (e.type==="stage"||e.type==="camp")&&e.date&&e.date<=jour; })
    .sort(function(a,b){ return String(b.date).localeCompare(String(a.date)); }).slice(0,20);
  if(!l.length){ var v=document.createElement("div"); v.className="bur-vide"; v.style.marginTop="14px"; v.textContent="Aucun stage passé"; s.body.appendChild(v); return; }
  l.forEach(function(ev){
    var b=document.createElement("button"); b.type="button"; b.className="bur-carte"; b.style.marginTop="8px"; b.setAttribute("data-notr","");
    b.textContent=ev.titre+" · "+secDateFr(ev.date);
    b.onclick=function(){ s.modal.remove(); secAttEnfants(ev); };
    s.body.appendChild(b);
  });
}
function secAttEnfants(ev){
  var s=gmSheet("Attestations");
  var t=document.createElement("div"); t.style.cssText="font-size:14px;font-weight:800;color:var(--txt);margin-bottom:8px"; t.setAttribute("data-notr",""); t.textContent=ev.titre; s.body.appendChild(t);
  var etat=document.createElement("div"); etat.className="bur-vide"; etat.textContent="Chargement…"; s.body.appendChild(etat);
  secAttAppel({action:"enfants",eventId:String(ev.id)}).then(function(d){
    etat.remove();
    if(!d.enfants.length){ var v=document.createElement("div"); v.className="bur-vide"; v.textContent="Aucun inscrit"; s.body.appendChild(v); }
    d.enfants.forEach(function(x){
      var c=gmCard(); c.style.marginBottom="8px"; s.body.appendChild(c);
      var n=document.createElement("div"); n.style.cssText="font-size:14px;font-weight:800;color:var(--txt)"; n.setAttribute("data-notr",""); n.textContent=x.nom+" "+x.prenom; c.appendChild(n);
      var p=document.createElement("div"); p.style.cssText="font-size:11px;color:var(--mut)"; p.setAttribute("data-notr","");
      p.textContent=x.jours.length?x.jours.map(secDateFr).join(", ")+(x.montant>0?" · "+x.montant.toFixed(2).replace(".",",")+" €":""):gmT("Pas pointé présent"); c.appendChild(p);
      if(!x.jours.length) return;
      var r=gmRow(c);
      r.appendChild(gmBtn("PDF","soft",function(){ secSigner(function(sg){ secPdfStage(x,ev,sg); }); }));
      r.appendChild(gmBtn("Envoyer au parent","primary",function(btn){
        secSigner(function(sg){
          btn.disabled=true;
          secAttAppel({action:"envoyer",eventId:String(ev.id),code:x.code,pdf:secPdfStage(x,ev,sg,true)}).then(function(rep){
            if(!rep.surAppli){ btn.disabled=false; return askAlert("Ce parent n'est pas sur l'appli : générez le PDF et envoyez-le vous-même."); }
            btn.textContent=gmT("✓ Envoyé");
          }).catch(function(){ btn.disabled=false; askAlert("L'envoi n'a pas fonctionné. Réessayez."); });
        });
      }));
    });
  }).catch(function(){ etat.textContent=window.GM_DEMO?"En démo, rien n'est envoyé.":"La liste n'a pas pu être chargée."; });
}

// ── Note d'information : publiée dans le canal Général (notification comme tout message) ──
function secNote(){
  bureauFeuille("Note d'information",[["titre","Titre","text"],["texte","Message","textarea"]],function(o,s){
    if(!o.titre||!o.texte) return askAlert("Indiquez un titre et un message.");
    askConfirm("Envoyer cette note à tout le club ?").then(function(ok){
      if(!ok) return;
      var p=Object.assign({text:"📢 "+o.titre+"\n\n"+o.texte,pseudo:clubPseudo("Secrétariat"),ts:window.fbServerTimestamp(),likeUsers:[],heartUsers:[]},typeof mySenderMeta==="function"?mySenderMeta():{});
      window.fbAddDoc(window.fbCollection(window.fbDb,"channels","general","messages"),p).then(function(){ s.modal.remove(); showToast("Note envoyée"); }).catch(bureauErreur);
    });
  },"Envoyer");
}

// ── Démarches : ajoutées aux tâches, avec leur échéance ──
var SEC_DEMARCHES=["Déclarer en préfecture les changements de dirigeants (sous 3 mois)","Renouveler l'assurance du club","Renouveler l'affiliation à la fédération","Envoyer les convocations de l'assemblée générale","Déposer les demandes de subventions","Réserver les créneaux des gymnases"];
function secDemarches(){
  var s=gmSheet("Démarches"), champs=[];
  SEC_DEMARCHES.forEach(function(t){
    var l=document.createElement("label"); l.className="bur-champ"; var n=document.createElement("span"); n.textContent=t;
    var i=document.createElement("input"); i.className="form-input"; i.type="date"; l.appendChild(n); l.appendChild(i); s.body.appendChild(l); champs.push([t,i]);
  });
  var ok=gmBtn("Ajouter à mes tâches","primary",function(){
    var choisies=champs.filter(function(c){ return c[1].value; });
    if(!choisies.length) return askAlert("Mettez une date sur au moins une démarche.");
    Promise.all(choisies.map(function(c){
      var t={titre:c[0],echeance:c[1].value,pour:bureauUid(),fait:false,par:bureauUid(),at:Date.now()};
      return window.fbAddDoc(bureauCol("bureau_taches"),t).then(function(d){ BUREAU_TACHES.push(Object.assign({id:d.id},t)); });
    })).then(function(){ s.modal.remove(); showToast("Tâches ajoutées au Bureau"); bureauDessiner(); }).catch(bureauErreur);
  });
  ok.style.cssText+=";width:100%;margin-top:14px"; s.body.appendChild(ok);
}

// ── Cartes de l'accueil du dirigeant : ajoutées ou retirées par lui, gardées sur son compte (users/{uid}.accueil) ──
var ACCUEIL_CARTES=[["licencies","Licenciés"],["attente","Licences en attente"],["equipes","Équipes actives"],["assiduite","Assiduité 30 derniers jours"],["courbe","Évolution de l'assiduité"],
  ["bureau","Tâches et réunions"],["cr","Comptes rendus"],["adherents","Liste des adhérents"],["attestations","Attestations"],["note","Note d'information"],["demarches","Démarches"]];
var ACCUEIL_DEFAUT=["licencies","attente","equipes","assiduite","courbe","bureau"];
function accueilChoix(){
  var u=window.ASMB_USER||{}; if(Array.isArray(u.accueil)) return accueilAvecBureau(u.accueil);
  try{ var l=JSON.parse(localStorage.getItem("gm_accueil_cartes")||"null"); if(Array.isArray(l)) return accueilAvecBureau(l); }catch(e){}
  return ACCUEIL_DEFAUT;
}
// Carte « Tâches et réunions » d'office, même pour un choix fait avant qu'elle existe ; « sans-bureau » = décochée exprès.
function accueilAvecBureau(l){ return l.indexOf("bureau")>=0||l.indexOf("sans-bureau")>=0?l:l.concat("bureau"); }
function accueilEnregistrer(ids){
  var u=window.ASMB_USER; if(!u) return;
  u.accueil=ids;
  try{ localStorage.setItem("gm_accueil_cartes",JSON.stringify(ids)); }catch(e){}
  if(window.GM_DEMO||!u.uid||!window.fbUpdateDoc||!window.fbDb) return;
  window.fbUpdateDoc(window.fbDoc(window.fbDb,"users",u.uid),{accueil:ids}).catch(bureauErreur);
}
function accueilCartes(el){
  if((((window.ASMB_USER||{}).roles)||[]).indexOf("dirigeant")<0) return;
  var ids=accueilChoix();
  Array.prototype.slice.call(el.querySelectorAll("#chiffresCles>[data-ordre]")).forEach(function(c){ if(ids.indexOf(c.getAttribute("data-ordre"))<0) c.remove(); });
  var courbe=el.querySelector("#carte-assiduite"); if(courbe&&ids.indexOf("courbe")<0) courbe.remove();
  secretariatDessiner(el, ids);
  var b=gmBtn("Modifier mon accueil","ghost",accueilModifier); b.id="accueil-modifier"; b.style.cssText+=";width:100%;margin-top:12px"; el.appendChild(b);
}
// Affichage « Moderne » du téléphone : les 4 chiffres sont déjà en haut de la page Club, leurs cases n'auraient aucun effet.
function accueilCartesVisibles(){
  var moderne=typeof gm3Actif==="function"&&gm3Actif();
  return ACCUEIL_CARTES.filter(function(x){ return !moderne||["licencies","attente","equipes","assiduite"].indexOf(x[0])<0; });
}
function accueilModifier(){
  var s=gmSheet("Modifier mon accueil"), ids=accueilChoix(), cases={};
  accueilCartesVisibles().forEach(function(x){
    var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:12px;padding:11px 2px;border-bottom:1px solid var(--bdr);font-size:14px;font-weight:700;color:var(--txt);cursor:pointer";
    var c=document.createElement("input"); c.type="checkbox"; c.checked=ids.indexOf(x[0])>=0; c.style.cssText="width:22px;height:22px;accent-color:var(--dkg);flex:none";
    var t=document.createElement("span"); t.textContent=x[1]; l.appendChild(c); l.appendChild(t); s.body.appendChild(l); cases[x[0]]=c;
  });
  var ok=gmBtn("Enregistrer","primary",function(){
    accueilEnregistrer(ACCUEIL_CARTES.map(function(x){ return x[0]; }).filter(function(id){ return cases[id]?cases[id].checked:ids.indexOf(id)>=0; }).concat(cases.bureau&&!cases.bureau.checked?["sans-bureau"]:[]));
    s.modal.remove(); buildPortal();
  });
  ok.style.cssText+=";width:100%;margin-top:14px"; s.body.appendChild(ok);
}
