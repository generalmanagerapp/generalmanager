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
function factLicHtml(d){
  var c=d.club||{}, sig=d.payee?d.sig:null;
  var ligne=function(a,b){ return b?'<tr><td style="padding:7px 0;color:#667">'+a+'</td><td style="padding:7px 0;text-align:right;font-weight:700">'+authEsc(b)+'</td></tr>':''; };
  var img=function(src){ return typeof sigImgOk==="function"&&sigImgOk(src)?'<img src="'+authEsc(src)+'" alt="" style="max-height:90px;max-width:45%">':''; };
  return '<div data-notr style="background:#fff;color:#1a2438;padding:20px;font-size:13px;line-height:1.5">'+
    '<div style="font-size:17px;font-weight:800">'+authEsc(c.nom)+'</div>'+
    (c.adresse?'<div style="white-space:pre-line">'+authEsc(c.adresse)+'</div>':'')+
    (c.siret?'<div>SIRET '+authEsc(c.siret)+'</div>':'')+
    '<div style="margin:16px 0 8px;padding-bottom:8px;border-bottom:2px solid #1A2E5A;font-size:16px;font-weight:800">Facture de licence n° '+authEsc(d.num)+'</div>'+
    '<table style="width:100%;border-collapse:collapse">'+
      ligne("Licencié(e)",d.prenom+" "+d.nom)+ligne("Saison",d.saison)+ligne("Catégorie",d.categorie)+
      ligne("Type",d.typeLicence==="competition"?"Compétition":"Loisir")+
      (d.payee?ligne("Date du paiement",d.date&&!isNaN(new Date(d.date))?new Date(d.date).toLocaleDateString("fr-FR"):"")+ligne("Moyen de paiement",d.moyen)+
        ligne("Dont aides (Pass'Sport, Pass'Région)",d.aides?factLicEuros(d.aides):""):'')+
      '<tr><td style="padding:12px 0;font-size:15px;font-weight:800;border-top:1px solid #ccd">'+(d.payee?"Montant réglé":"Montant")+'</td><td style="padding:12px 0;text-align:right;font-size:17px;font-weight:800;border-top:1px solid #ccd">'+factLicEuros(d.montant)+'</td></tr>'+
    '</table>'+
    (d.payee?'<div style="margin-top:14px;display:inline-block;border:2px solid #13863A;color:#13863A;border-radius:8px;padding:4px 14px;font-weight:800;letter-spacing:1px">ACQUITTÉE</div>':
      '<div style="margin-top:14px;color:#889">Paiement pas encore validé par le club : ce document n\'est pas un justificatif.</div>')+
    (sig?'<div style="margin-top:14px;display:flex;justify-content:flex-end;gap:12px;align-items:flex-end">'+img(sig.cachet)+img(sig.img)+'</div>'+
      (sig.nom?'<div style="text-align:right">'+authEsc(sig.nom)+'</div>':''):'')+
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
  var b=gmBtn("Imprimer ou enregistrer en PDF","primary",function(){
    var w=window.open("","_blank"); if(!w){ askAlert("Autorisez l'ouverture d'une nouvelle fenêtre pour imprimer."); return; }
    w.document.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Facture '+authEsc(d.num)+'</title></head><body style="margin:0;font-family:system-ui,sans-serif">'+factLicHtml(d)+'</body></html>');
    w.document.close();
    setTimeout(function(){ w.print(); },400);
  });
  b.style.cssText+=";width:100%;padding:14px;border-radius:var(--rx);margin-top:14px";
  s.body.appendChild(b);
}
