// ═══ FACTURE DE LICENCE POUR LA FAMILLE ═════════════════════════════
// Les familles ne lisent pas les licences. Le staff publie pour chaque enfant une copie réduite
// (clubs/{clubId}/factures_lic/{licenceId}) : grisée et lisible seulement tant que le club n'a pas
// enregistré le paiement, puis « acquittée » avec signature et cachet, à imprimer ou garder en PDF.
// La notification « Votre facture est prête » part du serveur (functions : onFactureAdhesion).

function factLicTarifPrix(f){
  var d=(f&&typeof dossierClub==="function"&&window.CURRENT_CLUB)?dossierClub():null;
  if(!d||!f.tarif) return null;
  var l=d.tarifs.lignes.find(function(x){return x.label===f.tarif;});
  if(!l) return null;
  return l.prix+d.tarifs.options.reduce(function(t,o){ return t+((f.optionsTarif||[]).indexOf(o.label)>=0?o.prix:0); },0);
}
// Contenu publié pour une licence, ou null s'il n'y a rien à montrer. Sans signature (ajoutée à part).
function factLicDoc(lic,joueur){
  if(!lic||!joueur||(lic.priseEnCharge&&typeof licEstJoueur==="function"&&!licEstJoueur(lic))) return null;
  var f=lic.fiche||{}, statut=licenceStatutPaiement(lic);
  var payee=statut==="paye"||(statut===null&&!!(lic.paiement&&lic.paiement.montant));
  var montant=payee?licenceMontantPaye(lic):(lic.montantAttendu!=null?lic.montantAttendu:factLicTarifPrix(f));
  if(!(montant>0)) return null;
  var p=lic.paiement||{}, fact=(window.CURRENT_CLUB&&window.CURRENT_CLUB.facturation)||{};
  var saison=String(lic.saison||getCurrentSeason());
  var txt=function(v,n){ return String(v==null?"":v).slice(0,n); };
  return {
    playerId:String(joueur.id), saison:txt(saison,12), categorie:txt(lic.categorie||joueur.cat,20),
    typeLicence:lic.typeLicence==="competition"?"competition":"loisir",
    prenom:txt(f.prenom||joueur.prenom,60), nom:txt(f.nom||joueur.nom,80),
    num:"L"+saison.slice(0,4)+"-"+String(lic.id||lic.code).slice(-6),
    montant:Math.round(montant*100)/100, payee:payee,
    date:payee?txt(p.date,30):"", moyen:payee?txt(p.moyen,40):"",
    aides:payee&&typeof aidesTotalLicence==="function"?aidesTotalLicence(lic):0,
    dest:{nom:txt(f.respNom||((f.prenom||joueur.prenom||"")+" "+(f.nom||joueur.nom||"")),100),adresse:txt(f.adresse,300),mail:txt(f.respEmail||f.emailLic,120)},
    club:{nom:txt(clubLabel(),80),adresse:txt(fact.adresse,300),siret:txt(fact.siret,30)}
  };
}
function factLicDocs(){
  var players=getPlayers(), out={};
  if(!players.length||players.some(function(p){return p&&p._roster;})) return null; // fiches pas encore chargées
  getLicences().forEach(function(l){
    var d=factLicDoc(l,joueurDeFiche(players,ficheValideeDe(l)));
    if(d&&l.id!=null) out[String(l.id)]=d;
  });
  return out;
}

// ── Publication (staff) ─────────────────────────────────────────────
var FACT_PUB={club:null,docs:null,occupe:false,encore:false};
function factLicCle(d){ var c=Object.assign({},d); delete c.sig; delete c.maj; delete c.silencieux; return JSON.stringify(c,Object.keys(c).sort())+JSON.stringify(c.club); }
function publierFacturesLic(){
  if(window.GM_DEMO||!window.fbDb||!window.fbGetDocs||!window.CURRENT_CLUB_ID) return;
  if(typeof isStaffUser!=="function"||!isStaffUser()) return;
  if(FACT_PUB.occupe){ FACT_PUB.encore=true; return; }
  var club=window.CURRENT_CLUB_ID;
  FACT_PUB.occupe=true;
  var lu=FACT_PUB.club===club&&FACT_PUB.docs?Promise.resolve():
    window.fbGetDocs(window.fbCollection(window.fbDb,"factures_lic")).then(function(snap){
      var docs={}; snap.forEach(function(s){ docs[s.id]=s.data(); }); FACT_PUB.docs=docs; FACT_PUB.club=club;
    });
  lu.then(function(){ return typeof sigCharger==="function"?sigCharger().catch(function(){return null;}):null; }).then(function(sig){
    var voulus=factLicDocs(); if(!voulus||window.CURRENT_CLUB_ID!==club) return;
    var ecritures=[];
    Object.keys(voulus).forEach(function(id){
      var d=voulus[id], av=FACT_PUB.docs[id];
      if(d.payee){
        if(av&&av.sig) d.sig=av.sig;
        else if(sig&&(sig.img||sig.cachet)) d.sig={img:sig.img||"",cachet:sig.cachet||"",nom:String(sig.nom||"").slice(0,80)};
      }
      if(av&&factLicCle(av)===factLicCle(d)&&!!av.sig===!!d.sig) return;
      // Ancien paiement publié pour la première fois : pas de notification.
      d.silencieux=!av&&d.payee&&!(Date.now()-new Date(d.date).getTime()<4*86400000);
      d.maj=Date.now();
      ecritures.push(window.fbSetDoc(window.fbDoc(window.fbDb,"factures_lic",id),d).then(function(){ FACT_PUB.docs[id]=d; }).catch(function(){}));
    });
    Object.keys(FACT_PUB.docs).forEach(function(id){
      if(!voulus[id]) ecritures.push(window.fbDeleteDoc(window.fbDoc(window.fbDb,"factures_lic",id)).then(function(){ delete FACT_PUB.docs[id]; }).catch(function(){}));
    });
    return Promise.all(ecritures);
  }).catch(function(e){ console.log("factures_lic:",e&&e.code); }).then(function(){
    FACT_PUB.occupe=false;
    if(FACT_PUB.encore){ FACT_PUB.encore=false; publierFacturesLic(); }
  });
}

// ── Côté famille ────────────────────────────────────────────────────
function factLicCharger(joueur){
  if(window.GM_DEMO){
    var l=factLicDocs()||{};
    return Promise.resolve(Object.keys(l).map(function(k){return l[k];}).filter(function(d){return d.playerId===String(joueur.id);}));
  }
  if(!window.fbDb||!window.fbGetDocs) return Promise.resolve([]);
  var q=window.fbQuery(window.fbCollection(window.fbDb,"factures_lic"),window.fbWhere("playerId","==",String(joueur.id)));
  return window.fbGetDocs(q).then(function(snap){ var t=[]; snap.forEach(function(s){t.push(s.data());}); return t; },function(){ return []; });
}
function factLicAccueil(boiteId,joueurs){
  var boite=document.getElementById(boiteId); if(!boite) return;
  var tour=boite._tour=(boite._tour||0)+1;
  Promise.all((joueurs||[]).map(factLicCharger)).then(function(listes){
    if(boite._tour!==tour) return;
    var docs=[].concat.apply([],listes).sort(function(a,b){ return String(b.saison).localeCompare(String(a.saison)); });
    boite.innerHTML="";
    docs.forEach(function(d){
      var b=document.createElement("button");
      b.type="button"; b.setAttribute("data-facture",d.payee?"prete":"attente");
      b.style.cssText="display:flex;align-items:center;gap:10px;width:100%;text-align:left;padding:13px 14px;margin-bottom:10px;border-radius:var(--rs);background:var(--card);border:1px solid var(--bdr);color:var(--txt);cursor:pointer"+(d.payee?"":";opacity:.55");
      b.innerHTML='<span style="flex:1;min-width:0"><span style="display:block;font-size:13px;font-weight:800">Facture '+authEsc(d.saison)+' · <span data-notr>'+authEsc(d.prenom)+'</span></span>'+
        '<span style="display:block;font-size:11.5px;color:var(--mut);margin-top:2px">'+(d.payee?"Acquittée, prête à enregistrer":"En attente de validation par le club")+'</span></span>'+
        '<b style="white-space:nowrap" data-notr>'+factLicEuros(d.montant)+'</b>';
      b.addEventListener("click",function(){ factLicOuvrir(d); });
      boite.appendChild(b);
    });
  });
}
function factLicEuros(n){ return (Number(n)||0).toFixed(2).replace(".",",")+" €"; }
// Le document lui-même reste en français (pièce à remettre à un organisme).
// Ce qui est imprimé, à partir de la copie publiée : même modèle que les autres factures du club.
function factLicModele(d){
  var dest=d.dest||{}, joueur=((d.prenom||"")+" "+(d.nom||"")).trim();
  var lignes=factAdresseLignes(dest.adresse); if(dest.mail) lignes.push(dest.mail);
  var jour=function(v){ return v&&!isNaN(new Date(v))?new Date(v).toLocaleDateString("fr-FR"):""; };
  return {
    num:d.num, date:jour(d.date)||new Date().toLocaleDateString("fr-FR"), echeance:"Comptant",
    client:{nom:dest.nom||joueur, lignes:lignes}, emetteur:d.club,
    lignes:[{d:"Licence "+d.saison+" — "+joueur+(d.categorie?" ("+d.categorie+")":"")+(d.typeLicence==="competition"?", compétition":", loisir"), q:1, pu:d.montant}],
    tva:false, payee:d.payee?{date:jour(d.date)}:null, mode:d.moyen||"", sig:d.payee?d.sig:null,
    mentions:d.payee&&d.aides?[["Dont aides",factMontant(d.aides)+" (Pass'Sport, Pass'Région)"]]:[]
  };
}
// Aperçu à l'écran, dans le style du PDF.
function factLicHtml(d){
  var m=factLicModele(d), em=factEmetteur(m.emetteur), mo=factModeleNet(factInfosClub().modele)||{}, c=factCouleur(mo), coul="rgb("+c.join(",")+")";
  var logo=factLogoImage(), sig=m.sig;
  var img=function(src){ return typeof sigImgOk==="function"&&sigImgOk(src)?'<img src="'+authEsc(src)+'" alt="" style="max-height:70px;max-width:35%">':''; };
  var col=function(titre,nom,lignes){
    return '<div style="flex:1;min-width:0;border-left:3px solid '+coul+';padding-left:8px;overflow-wrap:anywhere"><div style="font-size:10px;font-weight:800;color:'+coul+'">'+titre+'</div>'+
      '<div style="font-weight:800">'+authEsc(nom)+'</div>'+lignes.map(function(l){ return '<div style="font-size:11px">'+authEsc(Array.isArray(l)?l[0]+" : "+l[1]:l)+'</div>'; }).join("")+'</div>';
  };
  var ligne=function(a,b){ return b?'<div style="display:flex;justify-content:space-between;gap:10px;font-size:12px"><span>'+a+'</span><b>'+authEsc(b)+'</b></div>':''; };
  return '<div data-notr style="background:#fff;color:#0b1226;padding:16px;font-size:13px;line-height:1.5">'+
    '<div style="display:flex;justify-content:space-between;gap:10px;align-items:center;border-bottom:2px solid '+coul+';padding-bottom:10px">'+
      (logo?'<img src="'+authEsc(logo)+'" alt="" style="width:64px;height:64px;object-fit:contain">':'<span></span>')+
      '<div style="text-align:right"><div style="font-size:20px;font-weight:800;color:'+coul+'">'+authEsc(mo.titre||"FACTURE")+'</div><div style="font-weight:800">N° '+authEsc(m.num)+'</div><div style="font-size:11px">'+authEsc(m.date)+'</div></div></div>'+
    '<div style="display:flex;gap:10px;margin:12px 0">'+col("ÉMETTEUR",em.nom,em.lignes)+col("DESTINATAIRE",m.client.nom,m.client.lignes)+'</div>'+
    '<div style="background:'+coul+';color:#fff;font-size:10px;font-weight:800;padding:8px">DÉSIGNATION</div>'+
    '<div style="padding:8px;border-bottom:1px solid #cbd5e1">'+authEsc(m.lignes[0].d)+'</div>'+
    '<div style="display:flex;justify-content:space-between;margin:10px 0;padding:8px;border-top:2px solid '+coul+';border-bottom:2px solid '+coul+';background:#f1f5f9;color:'+coul+';font-weight:800"><span>'+(d.payee?"Montant réglé":"Net à payer")+'</span><span>'+factLicEuros(d.montant)+'</span></div>'+
    '<div style="font-size:11px;font-style:italic;text-align:right">TVA non applicable, art. 293 B du CGI.</div>'+
    (d.payee?'<div style="margin-top:10px">'+ligne("Mode de paiement",m.mode)+ligne("Date du paiement",m.payee.date)+m.mentions.map(function(x){return ligne(x[0],x[1]);}).join("")+'</div>'+
      '<div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-end;margin-top:12px"><div style="border:2px solid #13863A;color:#13863A;border-radius:8px;padding:4px 14px;font-weight:800;letter-spacing:1px">ACQUITTÉE</div>'+
      (sig?img(sig.cachet)+img(sig.img):'')+'</div>'+(sig&&sig.nom?'<div style="text-align:right;font-size:11px">'+authEsc(sig.nom)+'</div>':''):
      '<div style="margin-top:10px;color:#889">Paiement pas encore validé par le club : ce document n\'est pas un justificatif.</div>')+
  '</div>';
}
// Depuis la fiche de licence (dirigeant, secrétaire) : la même facture que la famille.
function factLicPourStaff(lic){
  if(!lic) return null;
  return factLicDoc(lic,(lic.fiche&&joueurDeFiche(getPlayers(),lic.fiche))||{id:""});
}
function factLicStaffOuvrir(code){
  var lic=getLicences().find(function(l){ return l.code===code; }), d=factLicPourStaff(lic); if(!d) return;
  var ouvrir=function(){ factLicOuvrir(d,"Facture"); };
  if(window.GM_DEMO||!window.fbDb||!window.fbGetDoc) return ouvrir();
  // La signature et le cachet sont posés sur la copie publiée.
  window.fbGetDoc(window.fbDoc(window.fbDb,"factures_lic",String(lic.id))).then(function(s){
    var p=s.exists()?s.data():null; if(p&&p.payee&&d.payee&&p.sig) d.sig=p.sig; ouvrir();
  }).catch(ouvrir);
}
function factLicOuvrir(d, titre){
  var s=gmSheet(titre||(d.payee?"Ma facture":"Facture en attente"));
  var v=document.createElement("div");
  v.style.cssText="border:1px solid var(--bdr);border-radius:var(--rs);overflow:hidden"+(d.payee?"":";filter:grayscale(1);opacity:.6;user-select:none");
  v.innerHTML=factLicHtml(d);
  s.body.appendChild(v);
  if(!d.payee) return;
  var b=gmBtn("Télécharger la facture (PDF)","primary",function(){
    if(typeof window.jspdf==="undefined"){ askAlert("Chargement du générateur PDF, réessayez dans quelques secondes."); return; }
    facturePdfModele(factLicModele(d)).save(factNomFichier(d.num,d.prenom+" "+d.nom));
  });
  b.style.cssText+=";width:100%;padding:14px;border-radius:var(--rx);margin-top:14px";
  s.body.appendChild(b);
}
