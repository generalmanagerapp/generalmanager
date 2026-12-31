/* ===== 17j-page-club.js — Page publique du club et « Devenir partenaire » ===== */
// Contenu réglable par le dirigeant : présentation, équipes (horaires du planning), affiches
// (club_pages/{clubId}/affiches/a1..a6), dates cochées une à une, ordre des blocs.
// Le club a un seul lien à diffuser (?vitrine=clubId) : inscription, essai, matchs, événements, sponsors.
// Comme la page d'essai, elle ne lit rien du club : l'appli du dirigeant y recopie ce qui est public
// (club_pages/{clubId}, lisible par son lien). Aucun nom de personne n'y est recopié.
// Les demandes de partenariat arrivent dans clubs/{id}/demandes_partenaire (création seule, sans compte).

var PCLUB_URL="https://generalmanagerapp.fr/?vitrine=";
var PCLUB_PAGE=null, PCLUB_MINUTEUR=null, PCLUB_LOGOS={};

function pclubLien(){ return PCLUB_URL+encodeURIComponent(window.CURRENT_CLUB_ID||""); }
function pclubDirigeant(){ var u=window.ASMB_USER; return !!u&&(u.roles||[]).indexOf("dirigeant")>=0; }
function pclubRef(){ return window.fbDoc(window.fbDb,"club_pages",window.CURRENT_CLUB_ID); }
function pclubCharger(){
  if(!window.fbGetDoc||!window.CURRENT_CLUB_ID) return Promise.resolve(null);
  return window.fbGetDoc(pclubRef()).then(function(s){
    PCLUB_PAGE=(s&&s.exists())?s.data():{actif:false}; return PCLUB_PAGE;
  }).catch(function(){ return null; });
}

// ── Sponsors affichés : les partenaires signés, dans l'ordre et la taille choisis ──
function pclubSponsors(){
  var jour=crmIso(new Date());
  return getSponsors().filter(function(s){ return s.statut==="actif"&&(!s.dateFin||s.dateFin>=jour); }).sort(function(a,b){
    var x=a.page&&a.page.ordre!=null?a.page.ordre:999, y=b.page&&b.page.ordre!=null?b.page.ordre:999;
    return x!==y?x-y:String(a.nom||"").localeCompare(String(b.nom||""));
  });
}
function pclubRegler(id,fn){
  var l=getSponsors(), s=l.find(function(x){ return x.id===id; }); if(!s) return;
  s.page=Object.assign({},s.page||{}); fn(s.page); saveSponsors(l);
}
// Les logos sont réduits avant publication : la page entière tient dans une seule fiche.
function pclubReduire(src){
  if(!src||!/^data:image\//.test(src)) return Promise.resolve(null);
  var cle=src.length+":"+src.slice(-60);
  if(PCLUB_LOGOS[cle]) return Promise.resolve(PCLUB_LOGOS[cle]);
  return new Promise(function(ok){
    var img=new Image();
    img.onload=function(){
      var r=Math.min(1,320/Math.max(img.width||1,img.height||1)), c=document.createElement("canvas");
      c.width=Math.max(1,Math.round(img.width*r)); c.height=Math.max(1,Math.round(img.height*r));
      var g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height);
      var d=c.toDataURL("image/jpeg",0.82);
      if(d.length>60000) d=c.toDataURL("image/jpeg",0.5);
      PCLUB_LOGOS[cle]=d.length<=60000?d:null; ok(PCLUB_LOGOS[cle]);
    };
    img.onerror=function(){ ok(null); };
    img.src=src;
  });
}

// ── Ce qui est recopié sur la page ──
function pclubJour(){ return essaiJourLocal(new Date()); }
var PCLUB_BLOCS=[["presentation","Présentation"],["equipes","Nos équipes"],["affiches","Affiches"],["dates","À venir"],["sponsors","Sponsors"]];
var PCLUB_MAX_AFFICHES=6;
// Ordre choisi par le club ; un bloc inconnu est ignoré, un bloc oublié va à la fin, affiché.
function pclubBlocs(l){
  var vus={}, r=[];
  (l||[]).forEach(function(b){ if(b&&!vus[b.k]&&PCLUB_BLOCS.some(function(x){ return x[0]===b.k; })){ vus[b.k]=1; r.push({k:b.k,off:b.off===true}); } });
  PCLUB_BLOCS.forEach(function(x){ if(!vus[x[0]]) r.push({k:x[0],off:false}); });
  return r;
}
// Ce qui peut être coché : matchs et événements à venir (jamais les entraînements).
function pclubDatesPossibles(){
  var auj=pclubJour();
  return getEvents().filter(function(e){ return e.type!=="entrainement"&&!e.cancelled&&e.statut!=="attente"&&(e.dateFin||e.date)>=auj; })
    .sort(function(a,b){ return (a.date+(a.heure||""))>(b.date+(b.heure||""))?1:-1; }).slice(0,60);
}
function pclubTitreDate(e){
  if(e.type==="match") return [e.equipe,e.score&&e.score.adversaire].filter(Boolean).join(" · ")||String(e.titre||eventTypeLabel(e.type));
  return String(e.titre||eventTypeLabel(e.type));
}
// Dates recopiées : les cochées ; en mise à jour automatique, aussi les matchs, tournois, plateaux et
// stages que le club n'a pas décochés. Le reste (AG, formation, soirée…) se coche toujours à la main.
var PCLUB_AUTO={match:1,tournoi:1,plateau:1,stage:1};
function pclubDates(choix,auto,exclus){
  var oui={}, non={}; (choix||[]).forEach(function(id){ oui[String(id)]=1; }); (exclus||[]).forEach(function(id){ non[String(id)]=1; });
  return pclubDatesPossibles().filter(function(e){ return oui[String(e.id)]||(auto===true&&PCLUB_AUTO[e.type]===1&&!non[String(e.id)]); }).slice(0,20).map(function(e){
    var d={id:String(e.id),date:e.date,heure:String(e.heure||"").slice(0,30),titre:pclubTitreDate(e).slice(0,100),lieu:String(e.lieu||"").slice(0,100)};
    if(e.inscr&&e.inscr.actif) d.evt=true;
    else if(e.trn&&e.trn.publieLe&&typeof trnPageId==="function"){
      d.trn=String(trnPageId(e.id)).slice(0,120);
      var i=e.trn.inscr||{};
      if(i.ouvert&&(i.cats||[]).length){
        d.inscr={limite:String(i.limite||"")};
        // 3x3 Series à paiement unique : le stop n'ouvre que le lendemain du précédent.
        var s=e.f3&&typeof getSeries3==="function"&&getSeries3().filter(function(z){ return z.id===e.f3.serie; })[0];
        if(s&&s.pass) d.inscr.debut=serieStopDebutMs(s,(s.stops||[]).findIndex(function(z){ return z.eventId===e.id; }),getEvents());
      }
    }
    return d;
  });
}
// Équipes et créneaux d'entraînement des six prochaines semaines. Aucun nom de joueur ni de coach.
function pclubEquipes(cachees){
  var non={}; (cachees||[]).forEach(function(id){ non[String(id)]=1; });
  var auj=pclubJour(), f=new Date(); f.setDate(f.getDate()+42); var fin=essaiJourLocal(f);
  var ent=getEvents().filter(function(e){ return e.type==="entrainement"&&!e.cancelled&&e.date>=auj&&e.date<=fin; });
  return getTeams().filter(function(t){ return !non[String(t.id)]; }).slice(0,30).map(function(t){
    var nom=String(t.name||"").trim(), N=nom.toUpperCase(), vus={};
    ent.forEach(function(e){
      var la=String(e.equipe||"").split(",").some(function(x){ return x.trim().toUpperCase()===N; });
      if(!la) return;
      var d=new Date(e.date+"T12:00:00"); if(isNaN(d)) return;
      var j=(d.getDay()+6)%7, h=String(e.heure||"").slice(0,30); vus[j+"|"+h]={j:j,h:h};
    });
    return {nom:nom.slice(0,60),horaires:Object.keys(vus).map(function(k){ return vus[k]; }).sort(function(a,b){ return a.j-b.j||(a.h>b.h?1:-1); }).slice(0,5)};
  }).filter(function(t){ return t.nom; });
}
function pclubConstruire(reglages){
  var c=window.CURRENT_CLUB||{}, liste=pclubSponsors().filter(function(s){ return !(s.page&&s.page.cache); }).slice(0,12);
  return Promise.all(liste.map(function(s){ return pclubReduire(s.logo); })).then(function(logos){
    // Seulement les offres que le club a enregistrées : jamais les montants d'exemple.
    var formules=(getSponsorFormules()||[]).slice().sort(function(a,b){ return (Number(b.montant)||0)-(Number(a.montant)||0); }).slice(0,8).map(function(f){
      return {nom:String(f.nom||"").slice(0,40),montant:Number(f.montant)||0,contreparties:String(f.contreparties||"").slice(0,400)};
    });
    var choix=(reglages.choix||[]).map(String).slice(0,60);
    var maj=reglages.maj==="manuel"?"manuel":"auto", exclus=(reglages.exclus||[]).map(String).slice(0,60);
    return {
      maj:maj, exclus:exclus, relance:reglages.relance!==false,
      actif:reglages.actif===true, partenaires:reglages.partenaires===true,
      message:String(reglages.message||"").slice(0,200), contact:String(reglages.contact||"").slice(0,25),
      presentation:String(reglages.presentation||"").slice(0,800), adresse:String(reglages.adresse||"").slice(0,120),
      blocs:pclubBlocs(reglages.blocs), choix:choix, equipesCachees:(reglages.equipesCachees||[]).map(String).slice(0,60),
      affiches:(reglages.affiches||[]).filter(function(id){ return /^a[1-6]$/.test(id); }).slice(0,PCLUB_MAX_AFFICHES),
      nom:c.name||"", logo:c.logo||null, couleur:c.couleur||null, couleur2:c.couleur2||null, liens:c.liens||{},
      dates:pclubDates(choix,maj==="auto",exclus), equipes:pclubEquipes(reglages.equipesCachees),
      sponsors:liste.map(function(s,i){ return {nom:String(s.nom||"").slice(0,60),logo:logos[i],grand:!!(s.page&&s.page.grand)}; }),
      formules:reglages.partenaires===true?formules:[]
    };
  });
}
// forcer : le dirigeant a validé lui-même, la date de mise à jour repart même sans changement.
function pclubPublier(reglages,forcer){
  return pclubConstruire(reglages).then(function(page){
    // Rien de neuf : pas d'écriture.
    var avant=Object.assign({},PCLUB_PAGE||{}); delete avant.majLe;
    if(!forcer&&PCLUB_PAGE&&JSON.stringify(avant)===JSON.stringify(page)) return PCLUB_PAGE;
    var nouvelle=Object.assign({},page,{majLe:Date.now()});
    return window.fbSetDoc(pclubRef(),nouvelle).then(function(){
      PCLUB_PAGE=nouvelle; PCLUB_OUVERTE=nouvelle.actif===true; PCLUB_OUVERTE_ID=window.CURRENT_CLUB_ID; return nouvelle;
    });
  });
}
// Appelé quand le planning ou les sponsors changent (et de temps en temps pour le reste).
function pclubMaj(){
  if(typeof clearTimeout!=="function") return;
  clearTimeout(PCLUB_MINUTEUR);
  PCLUB_MINUTEUR=setTimeout(function(){
    if(window.GM_DEMO||!pclubDirigeant()||!window.fbSetDoc||!PCLUB_PAGE||PCLUB_PAGE.actif!==true||PCLUB_PAGE.maj==="manuel") return;
    if(!getEvents().length&&(PCLUB_PAGE.dates||[]).length) return; // planning pas encore chargé
    if(!getTeams().length&&(PCLUB_PAGE.equipes||[]).length) return; // équipes pas encore chargées
    if(!getSponsors().length&&(PCLUB_PAGE.sponsors||[]).length) return; // sponsors pas encore chargés
    pclubPublier(PCLUB_PAGE).catch(function(){});
  },5000);
}
function pclubVerifier(){
  if(window.GM_DEMO||!pclubDirigeant()) return;
  pclubCharger().then(function(p){ if(p) pclubMaj(); });
}
if(typeof setInterval==="function"){ setTimeout(pclubVerifier,25000); setInterval(pclubVerifier,600000); }

// ── La page dans « Suivre le club », en bas de tous les accueils ──
var PCLUB_OUVERTE=false, PCLUB_OUVERTE_ID="";
function pclubLienAccueil(){
  if(!PCLUB_OUVERTE||PCLUB_OUVERTE_ID!==window.CURRENT_CLUB_ID) return "";
  return location.pathname+"?vitrine="+encodeURIComponent(PCLUB_OUVERTE_ID);
}
// Une boîte par accueil, posée juste avant les derniers boutons (ou à la fin).
function pclubBoite(ecran,repere){
  var box=ecran.querySelector(".club-suivre");
  if(!box){ box=document.createElement("div"); box.className="club-suivre"; if(ecran.id==="scr-portal") box.id="portal-suivre"; }
  var r=repere&&ecran.querySelector(repere), avant=r&&(repere.charAt(0)==="#"?r:r.parentNode);
  if(avant){ if(box.nextSibling!==avant) avant.parentNode.insertBefore(box,avant); }
  else if(box.parentNode!==ecran||box.nextSibling) ecran.appendChild(box);
  return box;
}
function pclubSuivre(){
  if(typeof document==="undefined"||!document.querySelector||typeof clubLiensHtml!=="function") return;
  var id=window.CURRENT_CLUB_ID;
  if(id&&id!==PCLUB_OUVERTE_ID&&!window.GM_DEMO&&window.ASMB_USER&&window.fbGetDoc&&window.fbDb){
    PCLUB_OUVERTE_ID=id; PCLUB_OUVERTE=false;
    window.fbGetDoc(pclubRef()).then(function(s){ PCLUB_OUVERTE=!!(s&&s.exists()&&s.data().actif===true); pclubSuivre(); }).catch(function(){ PCLUB_OUVERTE_ID=""; });
  }
  var html=clubLiensHtml(true);
  [["scr-portal","#portalLiens"],["scr-coach-equipe",'[onclick="openCoachTeamPicker()"]'],["joueur-content",""],["benevole-home-body",""]].forEach(function(x){
    var e=document.getElementById(x[0]); if(!e) return;
    var box=pclubBoite(e,x[1]); if(box.innerHTML!==html) box.innerHTML=html;
  });
  var parent=document.getElementById("parent-club-liens"); if(parent&&parent.innerHTML!==html) parent.innerHTML=html;
}

// ── Réglages (dirigeant) ──
function pclubOuvrir(){
  if(!pclubDirigeant()){ askAlert("Seul le dirigeant règle la page du club."); return; }
  var s=gmSheet("Page du club");
  var attente=document.createElement("div"); attente.className="empty-state"; attente.textContent="Chargement…"; s.body.appendChild(attente);
  pclubCharger().then(function(p){
    attente.remove();
    if(!p){ s.body.textContent="Connexion impossible. Réessayez dans un instant."; return; }
    pclubFormulaire(s,p);
  });
}
function pclubCase(parent,texte,coche){
  var l=document.createElement("label"); l.style.cssText="display:flex;gap:10px;align-items:center;font-size:13px;font-weight:700;color:var(--txt);margin-bottom:10px;min-height:32px;cursor:pointer";
  var c=document.createElement("input"); c.type="checkbox"; c.checked=!!coche; c.style.cssText="width:18px;height:18px;flex:0 0 auto";
  var t=document.createElement("span"); t.textContent=texte; l.appendChild(c); l.appendChild(t); parent.appendChild(l);
  return c;
}
function pclubChamp(parent,titre,valeur,max,type){
  var t=document.createElement("div"); t.className="form-label"; t.style.margin="6px 0"; t.textContent=titre; parent.appendChild(t);
  var i=document.createElement("input"); i.className="form-input"; i.type=type||"text"; i.maxLength=max; i.value=valeur||""; i.setAttribute("aria-label",titre); parent.appendChild(i);
  return i;
}
function pclubTitre(parent,texte){
  var t=document.createElement("div"); t.className="form-label"; t.style.margin="18px 0 8px"; t.textContent=texte; parent.appendChild(t); return t;
}
function pclubNote(parent,texte){
  var d=document.createElement("div"); d.style.cssText="font-size:12px;color:var(--mut);line-height:1.5;margin-bottom:8px"; d.textContent=texte; parent.appendChild(d); return d;
}
function pclubPuce(texte,nom,fn,off){
  var x=document.createElement("button"); x.type="button"; x.textContent=texte; x.setAttribute("aria-label",nom); x.disabled=!!off;
  x.style.cssText="min-height:36px;padding:6px 12px;border-radius:18px;border:1px solid var(--bdr);background:transparent;color:var(--txt);font-size:12px;font-weight:700;cursor:pointer;opacity:"+(off?".35":"1");
  x.addEventListener("click",fn); return x;
}
function pclubListeBlocs(zone,blocs){
  zone.innerHTML="";
  blocs.forEach(function(b,i){
    var nom=PCLUB_BLOCS.filter(function(x){ return x[0]===b.k; })[0][1];
    var r=document.createElement("div"); r.style.cssText="display:flex;gap:6px;align-items:center;margin-bottom:6px";
    var n=document.createElement("span"); n.style.cssText="flex:1;min-width:0;font-size:13px;font-weight:700;color:var(--txt)"; n.textContent=nom; r.appendChild(n);
    var bouger=function(pas){ blocs.splice(i,1); blocs.splice(i+pas,0,b); pclubListeBlocs(zone,blocs); };
    r.appendChild(pclubPuce("↑","Monter",function(){ bouger(-1); },i===0));
    r.appendChild(pclubPuce("↓","Descendre",function(){ bouger(1); },i===blocs.length-1));
    r.appendChild(pclubPuce(b.off?"Caché":"Affiché","Afficher ou cacher",function(){ b.off=!b.off; pclubListeBlocs(zone,blocs); }));
    zone.appendChild(r);
  });
}
// Une affiche est réduite avant l'envoi : chaque fiche reste sous la limite de la base.
function pclubReduireAffiche(fichier){
  return new Promise(function(ok,non){
    if(!fichier||!/^image\//.test(fichier.type)) return non();
    var url=URL.createObjectURL(fichier), img=new Image();
    img.onload=function(){
      var essais=[[1000,0.8],[900,0.65],[720,0.55],[560,0.45]], d="";
      for(var i=0;i<essais.length;i++){
        var r=Math.min(1,essais[i][0]/Math.max(img.width||1,img.height||1)), c=document.createElement("canvas");
        c.width=Math.max(1,Math.round(img.width*r)); c.height=Math.max(1,Math.round(img.height*r));
        var g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height);
        d=c.toDataURL("image/jpeg",essais[i][1]); if(d.length<=400000) break;
      }
      URL.revokeObjectURL(url); if(d.length<=400000) ok(d); else non();
    };
    img.onerror=function(){ URL.revokeObjectURL(url); non(); };
    img.src=url;
  });
}
function pclubAfficheRef(id,clubId){ return window.fbDoc(window.fbDb,"club_pages",clubId||window.CURRENT_CLUB_ID,"affiches",id); }
// Première case libre : d'abord une que la page en ligne n'utilise pas.
function pclubCaseLibre(choisies,enLigne){
  var toutes=["a1","a2","a3","a4","a5","a6"], libres=toutes.filter(function(x){ return choisies.indexOf(x)<0; });
  return libres.filter(function(x){ return (enLigne||[]).indexOf(x)<0; })[0]||libres[0]||"";
}
function pclubZoneAffiches(zone,ids,enLigne){
  zone.innerHTML="";
  var g=document.createElement("div"); g.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"; zone.appendChild(g);
  ids.forEach(function(id,i){
    var c=document.createElement("div"); c.style.cssText="width:96px;text-align:center";
    var img=document.createElement("img"); img.alt="Affiche"; img.style.cssText="width:96px;height:136px;object-fit:cover;border-radius:8px;border:1px solid var(--bdr);display:block;margin-bottom:4px"; c.appendChild(img);
    window.fbGetDoc(pclubAfficheRef(id)).then(function(s){ if(s&&s.exists()) img.src=s.data().img; }).catch(function(){});
    c.appendChild(pclubPuce("Retirer","Retirer l'affiche",function(){ ids.splice(i,1); pclubZoneAffiches(zone,ids,enLigne); }));
    g.appendChild(c);
  });
  if(ids.length>=PCLUB_MAX_AFFICHES) return;
  var f=document.createElement("input"); f.type="file"; f.accept="image/*"; f.style.display="none"; zone.appendChild(f);
  var ajout=pclubPuce("Ajouter une affiche","Ajouter une affiche",function(){ f.click(); }); zone.appendChild(ajout);
  f.addEventListener("change",function(){
    var libre=pclubCaseLibre(ids,enLigne); if(!f.files[0]||!libre) return;
    ajout.disabled=true; ajout.textContent="Envoi…";
    pclubReduireAffiche(f.files[0]).then(function(d){ return window.fbSetDoc(pclubAfficheRef(libre),{img:d,at:Date.now()}); })
      .then(function(){ ids.push(libre); pclubZoneAffiches(zone,ids,enLigne); })
      .catch(function(){ ajout.disabled=false; ajout.textContent="Ajouter une affiche"; askAlert("Cette image n'a pas pu être envoyée. Essayez-en une autre."); });
  });
}
// Mode manuel : le planning a-t-il bougé depuis la dernière mise à jour ?
function pclubEnRetard(p){
  var st=function(v){ return JSON.stringify(v||[],function(k,x){ return x&&typeof x==="object"&&!Array.isArray(x)?Object.keys(x).sort().reduce(function(o,c){ o[c]=x[c]; return o; },{}):x; }); };
  return st(pclubDates(p.choix,false))!==st(p.dates)||st(pclubEquipes(p.equipesCachees))!==st(p.equipes);
}
function pclubFormulaire(s,p){
  var b=s.body;
  pclubNote(b,"Un seul lien à partager : le club, ses équipes, ses affiches et ses dates. Il s'ouvre sans compte, et il apparaît en bas des accueils, dans « Suivre le club ».");
  var actif=pclubCase(b,"Page ouverte",p.actif), partenaires=pclubCase(b,"Proposer « Devenir partenaire »",p.partenaires!==false);
  pclubTitre(b,"Mise à jour de la page");
  var mode=p.maj==="manuel"?"manuel":"auto", radios={};
  [["auto","Automatique : la page suit le planning du club"],["manuel","Manuelle : rien ne change sans votre « Mettre à jour »"]].forEach(function(x){
    var c=pclubCase(b,x[1],false); c.type="radio"; c.name="pclub-maj"; c.checked=mode===x[0]; radios[x[0]]=c;
  });
  if(mode==="manuel"&&p.actif&&pclubEnRetard(p)) pclubNote(b,"Le planning a changé : ces changements ne sont pas encore sur la page.");
  var relance=pclubCase(b,"Me rappeler après un mois sans mise à jour (hors été)",p.relance!==false);
  var message=pclubChamp(b,"Phrase sous le nom (facultatif)",p.message,200);
  pclubTitre(b,"Présentation du club (facultatif)");
  var pres=document.createElement("textarea"); pres.className="form-input"; pres.rows=4; pres.maxLength=800; pres.value=p.presentation||""; pres.setAttribute("aria-label","Présentation du club (facultatif)"); b.appendChild(pres);
  var adresse=pclubChamp(b,"Adresse affichée (facultatif)",p.adresse,120);
  var contact=pclubChamp(b,"Téléphone affiché (facultatif)",p.contact,25,"tel");

  pclubTitre(b,"Blocs de la page");
  var blocs=pclubBlocs(p.blocs), zb=document.createElement("div"); b.appendChild(zb); pclubListeBlocs(zb,blocs);

  pclubTitre(b,"Dates à afficher");
  var cochees={}; (p.choix||[]).forEach(function(id){ cochees[String(id)]=1; });
  var dates=pclubDatesPossibles(), cases=[];
  var exclu={}; (p.exclus||[]).forEach(function(id){ exclu[String(id)]=1; });
  var aide=pclubNote(b,"");
  var zd=document.createElement("div"); zd.style.cssText="max-height:260px;overflow-y:auto"; b.appendChild(zd);
  dates.forEach(function(e){
    var jour=new Date(e.date+"T12:00:00").toLocaleDateString("fr-FR",{day:"numeric",month:"short"});
    var c=pclubCase(zd,jour+" · "+pclubTitreDate(e),!!cochees[String(e.id)]); c.parentNode.lastChild.setAttribute("data-notr",""); cases.push([c,String(e.id),PCLUB_AUTO[e.type]===1]);
  });

  pclubTitre(b,"Équipes à afficher");
  var cachees={}; (p.equipesCachees||[]).forEach(function(id){ cachees[String(id)]=1; });
  var equipes=getTeams(), casesEq=[];
  pclubNote(b,equipes.length?"Les jours et heures d'entraînement viennent du planning.":"Aucune équipe pour l'instant.");
  equipes.forEach(function(t){ var c=pclubCase(b,String(t.name||""),!cachees[String(t.id)]); c.parentNode.lastChild.setAttribute("data-notr",""); casesEq.push([c,String(t.id)]); });

  pclubTitre(b,"Affiches");
  var ids=(p.affiches||[]).slice(), za=document.createElement("div"); b.appendChild(za); pclubZoneAffiches(za,ids,p.affiches||[]);

  var enregistrer=null;
  var suivreMode=function(){
    var auto=radios.auto.checked;
    if(auto) cases.forEach(function(x){ if(x[2]&&!exclu[x[1]]) x[0].checked=true; });
    var texte=!dates.length?"Aucun match ni événement à venir dans le planning.":auto?"Les matchs, tournois, plateaux et stages sont cochés seuls. Le reste se coche à la main.":"Cochez ce qui doit apparaître. Une nouvelle date reste décochée.";
    if(aide) aide.textContent=texte;
    if(enregistrer) enregistrer.textContent=auto?"Enregistrer":"Mettre à jour";
  };
  radios.auto.onchange=radios.manuel.onchange=suivreMode;

  pclubTitre(b,"Sponsors affichés");
  var zone=document.createElement("div"); b.appendChild(zone);
  pclubListeSponsors(zone);
  pclubNote(b,"Vos prix s'affichent sur la page seulement après les avoir enregistrés dans « Formules proposées ».");
  var r=gmRow(b);
  r.appendChild(gmBtn("Formules proposées","soft",openSponsorFormules));
  var r2=gmRow(b);
  enregistrer=gmBtn("Enregistrer","primary",function(btn){
    btn.disabled=true;
    var choix=cases.filter(function(x){ return x[0].checked; }).map(function(x){ return x[1]; });
    var exclus=cases.filter(function(x){ return x[2]&&!x[0].checked; }).map(function(x){ return x[1]; });
    var non=casesEq.filter(function(x){ return !x[0].checked; }).map(function(x){ return x[1]; });
    pclubPublier({actif:actif.checked,partenaires:partenaires.checked,message:message.value.trim(),contact:contact.value.trim(),
      presentation:pres.value.trim(),adresse:adresse.value.trim(),blocs:blocs,choix:choix,exclus:exclus,maj:radios.auto.checked?"auto":"manuel",relance:relance.checked,equipesCachees:non,affiches:ids},true).then(function(page){
      // Les affiches retirées sont effacées une fois la page à jour.
      (p.affiches||[]).filter(function(x){ return ids.indexOf(x)<0; }).forEach(function(x){ window.fbDeleteDoc(pclubAfficheRef(x)).catch(function(){}); });
      s.modal.remove(); pclubSuivre();
      if(page.actif) pclubPartager(); else showToast("Page fermée");
    }).catch(function(e){ btn.disabled=false; askAlert("Erreur : "+((e&&e.code)||e)); });
  });
  r2.appendChild(enregistrer); suivreMode();
  if(p.actif) r2.appendChild(gmBtn("Lien et QR code","soft",function(){ s.modal.remove(); pclubPartager(); }));
}
function pclubListeSponsors(zone){
  zone.innerHTML="";
  var l=pclubSponsors();
  if(!l.length){
    var v=document.createElement("div"); v.style.cssText="font-size:12px;color:var(--mut);line-height:1.5;margin-bottom:8px";
    v.textContent="Aucun sponsor signé pour l'instant. Passez un sponsor en « Signé » dans sa fiche pour l'afficher ici.";
    zone.appendChild(v); return;
  }
  l.forEach(function(s,i){
    var c=document.createElement("div"); c.style.cssText="border:1px solid var(--bdr);border-radius:12px;padding:10px;margin-bottom:8px;background:var(--card)";
    var n=document.createElement("div"); n.style.cssText="font-size:13px;font-weight:800;color:var(--txt);margin-bottom:8px"; n.setAttribute("data-notr",""); n.textContent=s.nom||""; c.appendChild(n);
    var r=document.createElement("div"); r.style.cssText="display:flex;gap:6px;flex-wrap:wrap"; c.appendChild(r);
    var bouton=function(texte,nom,fn,off){
      var x=document.createElement("button"); x.type="button"; x.textContent=texte; x.setAttribute("aria-label",nom); x.disabled=!!off;
      x.style.cssText="min-height:36px;padding:6px 12px;border-radius:18px;border:1px solid var(--bdr);background:transparent;color:var(--txt);font-size:12px;font-weight:700;cursor:pointer;opacity:"+(off?".35":"1");
      x.addEventListener("click",function(){ fn(); pclubListeSponsors(zone); }); r.appendChild(x);
    };
    var deplacer=function(pas){
      var ids=l.map(function(y){ return y.id; }); ids.splice(i,1); ids.splice(i+pas,0,s.id);
      var tous=getSponsors();
      ids.forEach(function(id,k){ var y=tous.find(function(z){ return z.id===id; }); if(y) y.page=Object.assign({},y.page||{},{ordre:k}); });
      saveSponsors(tous);
    };
    var reg=s.page||{};
    bouton("↑","Monter",function(){ deplacer(-1); },i===0);
    bouton("↓","Descendre",function(){ deplacer(1); },i===l.length-1);
    bouton(reg.grand?"Grand":"Petit","Changer la taille",function(){ pclubRegler(s.id,function(g){ g.grand=!g.grand; }); });
    bouton(reg.cache?"Caché":"Affiché","Afficher ou cacher",function(){ pclubRegler(s.id,function(g){ g.cache=!g.cache; }); });
    zone.appendChild(c);
  });
}
function pclubPartager(){
  var url=pclubLien(), s=gmSheet("Page du club");
  var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  t.textContent="Mettez ce lien sur Instagram ou affichez le QR code au gymnase.";
  var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
  var box=document.createElement("div"); qr.appendChild(box);
  var u=document.createElement("div"); u.style.cssText="font-size:12px;color:var(--mut);word-break:break-all;margin-bottom:10px"; u.setAttribute("data-notr",""); u.textContent=url;
  s.body.appendChild(t); s.body.appendChild(qr); s.body.appendChild(u);
  if(typeof QRCode!=="undefined") new QRCode(box,{text:url,width:180,height:180}); else qr.style.display="none";
  var r=gmRow(s.body);
  r.appendChild(gmBtn("Copier le lien","primary",function(){ navigator.clipboard.writeText(url).then(function(){ showToast("Lien copié"); },function(){ askAlert(url); }); }));
  r.appendChild(gmBtn("Voir la page","soft",function(){ window.open(url,"_blank","noopener"); }));
}

// ── Demandes de partenariat reçues (écran Sponsors) ──
function pclubDemandes(){
  var scr=document.getElementById("scr-sponsors"), liste=document.getElementById("sp-list"); if(!scr||!liste) return;
  var box=document.getElementById("sp-demandes");
  if(!box){ box=document.createElement("div"); box.id="sp-demandes"; liste.parentNode.insertBefore(box,liste); }
  box.innerHTML="";
  if(window.GM_DEMO||!window.fbGetDocs||!window.fbDb) return;
  window.fbGetDocs(window.fbCollection(window.fbDb,"demandes_partenaire")).then(function(snap){
    var l=[]; snap.forEach(function(d){ var v=d.data(); v._id=d.id; l.push(v); });
    l.sort(function(a,b){ return ((b.at&&b.at.toMillis)?b.at.toMillis():0)-((a.at&&a.at.toMillis)?a.at.toMillis():0); });
    box.innerHTML="";
    l.forEach(function(x){ box.appendChild(pclubDemandeCarte(x)); });
  }).catch(function(){});
}
function pclubDemandeCarte(x){
  var c=document.createElement("div"); c.style.cssText="margin:10px 12px 0;border:1.5px solid #E8670A;border-radius:var(--rs);padding:12px;background:var(--card)";
  c.innerHTML='<div style="font-size:11px;font-weight:800;color:#E8670A;margin-bottom:4px">Demande de partenariat</div>'+
    '<div data-notr style="font-size:14px;font-weight:800;color:var(--txt)">'+authEsc(x.entreprise||"")+'</div>'+
    '<div data-notr style="font-size:12px;color:var(--mut);line-height:1.5">'+authEsc([x.nom,x.tel,x.offre].filter(Boolean).join(" · "))+(x.message?"<br>"+authEsc(x.message):"")+'</div>';
  var r=gmRow(c);
  var effacer=function(){ return window.fbDeleteDoc(window.fbDoc(window.fbDb,"demandes_partenaire",x._id)); };
  r.appendChild(gmBtn("Ajouter au suivi","primary",function(btn){
    btn.disabled=true;
    var l=getSponsors(), f=(typeof sponsorFormulesListe==="function"?sponsorFormulesListe():[]).filter(function(y){ return y.nom===x.offre; })[0];
    var fiche=crmPreparer(null,{nom:String(x.entreprise||"").slice(0,60),statut:"prospect",contactNom:String(x.nom||"").slice(0,60),contactTel:String(x.tel||"").slice(0,20),contactEmail:"",
      montant:f&&f.montant?f.montant:null,dateDebut:"",dateFin:"",relance:crmIso(new Date()),logo:null,document:null,notes:String(x.message||"").slice(0,300),typePart:"sponsoring",
      contreparties:f&&f.contreparties?f.contreparties:"",formule:f?f.nom:""});
    fiche.id=Date.now().toString(); l.push(fiche); saveSponsors(l); buildSponsors();
    effacer().catch(function(){}); c.remove(); showToast("Ajouté au suivi");
  }));
  if(x.tel) r.appendChild(gmBtn("Appeler","soft",function(){ window.location.href="tel:"+String(x.tel).replace(/[^\d+]/g,""); }));
  r.appendChild(gmBtn("Supprimer","ghost",function(){
    askConfirm("Supprimer cette demande ?",{danger:true,confirmText:"Supprimer"}).then(function(ok){ if(ok) effacer().then(function(){ c.remove(); }).catch(function(e){ askAlert("Erreur : "+((e&&e.code)||e)); }); });
  }));
  return c;
}

// ── La page ouverte depuis l'appli : sans recharger, « retour » ramène à l'écran quitté ──
var PCLUB_RETOUR=null;
function pclubVoir(){
  var el=document.getElementById("vitrine-content"), clubId=window.CURRENT_CLUB_ID;
  if(!el||!clubId) return;
  var main=document.querySelector(".main");
  PCLUB_RETOUR={ecran:gmEcranCourant(),y:window.scrollY||0,my:main?main.scrollTop:0};
  el.innerHTML='<div class="pclub"><p class="pclub-mot">Chargement…</p></div>';
  showScr("vitrine"); window.scrollTo(0,0); if(main) main.scrollTop=0;
  var dire=function(t){ el.innerHTML='<div class="pclub">'+(PCLUB_RETOUR||localStorage.getItem("asmb_profile")?'<a class="pclub-retour" href="#" onclick="pclubQuitter();return false">‹ Retour à l\'appli</a>':'')+'<p class="pclub-mot">'+authEsc(t)+'</p></div>'; };
  window.fbGetDoc(pclubRef()).then(function(snap){
    if(!PCLUB_RETOUR) return; // déjà reparti
    if(!snap.exists()||snap.data().actif!==true){ dire("Cette page n'est pas ouverte. Vérifiez le lien reçu."); return; }
    pclubRendre(el,snap.data(),clubId);
    window.fbGetDoc(window.fbDoc(window.fbDb,"essai_pages",clubId)).then(function(es){ pclubEtats(es.exists()?es.data():{},clubId); }).catch(function(){});
  }).catch(function(){ if(PCLUB_RETOUR) dire("Connexion impossible. Réessayez dans un instant."); });
}
// true si la page était ouverte dans l'appli (le geste retour s'arrête là).
function pclubQuitter(){
  var r=PCLUB_RETOUR; if(!r||gmEcranCourant()!=="vitrine") return false;
  PCLUB_RETOUR=null;
  gmModePublic(false); showScr(r.ecran);
  var main=document.querySelector(".main"); if(main) main.scrollTop=r.my;
  window.scrollTo(0,r.y);
  return true;
}

// ── Page publique (?vitrine=clubId), sans compte ──
function showClubPublic(clubId){
  clubId=String(clubId||"").replace(/[^a-z0-9-]/gi,"").slice(0,60);
  var nav=document.getElementById("bnav-main"); if(nav) nav.style.display="none";
  stack=["vitrine"]; showScr("vitrine");
  var el=document.getElementById("vitrine-content"); if(!el) return;
  el.innerHTML='<div class="pclub"><p class="pclub-mot">Chargement…</p></div>';
  var tours=0;
  (function attendre(){
    var dire=function(t){ el.innerHTML='<div class="pclub"><p class="pclub-mot">'+authEsc(t)+'</p></div>'; };
    if(!window.fbGetDoc||!window.fbDb){ if(tours++<60){ setTimeout(attendre,100); return; } dire("Connexion impossible. Réessayez dans un instant."); return; }
    window.fbGetDoc(window.fbDoc(window.fbDb,"club_pages",clubId)).then(function(snap){
      if(!snap.exists()||snap.data().actif!==true){ dire("Cette page n'est pas ouverte. Vérifiez le lien reçu."); return; }
      var p=snap.data();
      window.CURRENT_CLUB_ID=clubId;
      window.CURRENT_CLUB={id:clubId,name:p.nom||"",logo:(typeof p.logo==="string"&&/^data:image\//.test(p.logo))?p.logo:null,couleur:p.couleur||null,couleur2:p.couleur2||null,liens:p.liens||{}};
      if(typeof applyClubColor==="function") applyClubColor();
      try{ document.title=p.nom||"Club"; }catch(e){}
      pclubRendre(el,p,clubId);
      // Essais et réinscriptions, s'ils sont activés.
      window.fbGetDoc(window.fbDoc(window.fbDb,"essai_pages",clubId)).then(function(es){
        pclubEtats(es.exists()?es.data():{},clubId);
      }).catch(function(){});
    }).catch(function(){ dire("Connexion impossible. Réessayez dans un instant."); });
  })();
}
// Essais et réinscriptions : une ligne apparaît seulement quand le club l'a activée.
function pclubEtats(e,clubId){
  var z=document.getElementById("pclub-etats"); if(!z) return;
  var ligne=function(titre,texte,lien){
    return '<a class="pclub-ligne pclub-etat" href="'+authEsc(lien)+'"><div><b>'+titre+'</b><span>'+texte+'</span></div><em>Ouvert</em></a>';
  };
  var h=(e.actif===true?ligne("Séance d'essai","Demander une séance gratuite",location.pathname+"?essai="+encodeURIComponent(clubId)):"")+
    (e.reinsc===true?ligne("Réinscription","Déjà inscrit : connectez-vous à l'appli",location.pathname):"");
  z.innerHTML=h?'<div class="pclub-bloc">'+h+'</div>':"";
}
function pclubDate(iso){
  var d=new Date(iso+"T12:00:00"); if(isNaN(d)) return "";
  return '<b>'+authEsc(d.toLocaleDateString("fr-FR",{weekday:"short"}))+'</b><span>'+authEsc(d.toLocaleDateString("fr-FR",{day:"numeric",month:"short"}))+'</span>';
}
var PCLUB_JOURS=["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"];
// La 2e couleur du club (sinon la 1re), éclaircie jusqu'à rester lisible sur le fond noir de la page.
function pclubAccent(c2,c1){
  var lum=function(x){ var n=[1,3,5].map(function(i){ var v=parseInt(x.substr(i,2),16)/255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4); }); return 0.2126*n[0]+0.7152*n[1]+0.0722*n[2]; };
  var ok=function(x){ return /^#[0-9a-fA-F]{6}$/.test(x||""); };
  // Une couleur neutre (blanc, gris) en 2e n'apporte rien : on préfère alors la 1re.
  var vive=function(x){ var n=[1,3,5].map(function(i){ return parseInt(x.substr(i,2),16); }); return Math.max.apply(null,n)-Math.min.apply(null,n)>40; };
  var c=[c2,c1].filter(function(x){ return ok(x)&&vive(x); })[0]||[c2,c1].filter(ok)[0]||"#c6f432";
  for(var i=0;i<20&&(lum(c)+0.05)/(lum("#111111")+0.05)<5;i++){
    c="#"+[1,3,5].map(function(k){ var v=parseInt(c.substr(k,2),16); return Math.round(v+(255-v)*0.15).toString(16).padStart(2,"0"); }).join("");
  }
  return c;
}
function pclubRendre(el,p,clubId){
  var base=location.pathname, id=encodeURIComponent(clubId), auj=pclubJour();
  var lignes=function(l){ return '<div class="pclub-bloc">'+l.join("")+'</div>'; };
  var bloc={
    presentation:function(){ return p.presentation?'<h2>Le club</h2><p class="pclub-texte" data-notr>'+authEsc(p.presentation)+'</p>':''; },
    equipes:function(){
      var l=(p.equipes||[]).map(function(t){
        var h=(t.horaires||[]).map(function(x){ return '<span>'+authEsc(PCLUB_JOURS[x.j]||"")+(x.h?' <em data-notr>'+authEsc(x.h)+'</em>':'')+'</span>'; }).join("");
        return '<div class="pclub-equipe"><b data-notr>'+authEsc(t.nom)+'</b><div>'+h+'</div></div>';
      });
      return l.length?'<h2>Nos équipes</h2>'+lignes(l):'';
    },
    affiches:function(){ return (p.affiches||[]).length?'<div id="pclub-affiches-bloc" style="display:none"><h2>Les affiches</h2><div class="pclub-affiches" id="pclub-affiches"></div></div>':''; },
    dates:function(){
      var l=(p.dates||[]).filter(function(d){ return d.date>=auj; }).map(function(d){
        var lien=d.evt?base+"?evt="+encodeURIComponent(clubId+"__"+d.id):d.trn?base+"?trn="+encodeURIComponent(d.trn):"";
        var dedans='<div class="pclub-date">'+pclubDate(d.date)+'</div><div data-notr><b>'+authEsc(d.titre)+'</b><span>'+authEsc([d.heure,d.lieu].filter(Boolean).join(" · "))+'</span></div>';
        // Inscriptions d'équipes ouvertes : la ligne mène au formulaire.
        var ins=!d.evt&&d.trn&&d.inscr&&!(d.inscr.limite&&d.inscr.limite<auj)&&!(Number(d.inscr.debut)>Date.now());
        if(ins) lien+="&inscrire=1";
        return lien?'<a class="pclub-ligne" href="'+authEsc(lien)+'">'+dedans+(ins?'<em class="pclub-inscr">S\'inscrire</em>':'<i>›</i>')+'</a>':'<div class="pclub-ligne">'+dedans+'</div>';
      });
      return l.length?'<h2>À venir</h2>'+lignes(l):'';
    },
    sponsors:function(){
      var l=(p.sponsors||[]).map(function(s){
        var logo=typeof s.logo==="string"&&/^data:image\//.test(s.logo);
        return '<div class="pclub-sp'+(s.grand?" grand":"")+'">'+(logo?'<img src="'+authEsc(s.logo)+'" alt="'+authEsc(s.nom)+'">':'<span data-notr>'+authEsc(s.nom)+'</span>')+'</div>';
      });
      var h=l.length?'<h2>Ils nous soutiennent</h2><div class="pclub-sps">'+l.join("")+'</div>':'';
      if(p.partenaires===true) h+='<button type="button" id="pclub-devenir" class="pclub-devenir">Devenir partenaire</button><div id="pclub-form"></div>';
      return h;
    }
  };
  var accent=pclubAccent(p.couleur2,p.couleur);
  var logoClub=window.CURRENT_CLUB.logo;
  var retour=""; try{ if(localStorage.getItem("asmb_profile")) retour='<a class="pclub-retour" href="'+authEsc(base)+'">‹ Retour à l\'appli</a>'; }catch(e){}
  if(PCLUB_RETOUR) retour='<a class="pclub-retour" href="'+authEsc(base)+'" onclick="pclubQuitter();return false">‹ Retour à l\'appli</a>';
  var h='<div class="pclub" style="--pc-a:'+accent+'">'+retour+
    (logoClub?'<img class="pclub-logo" src="'+authEsc(logoClub)+'" alt="">':'')+
    '<h1 data-notr>'+authEsc(p.nom||"")+'</h1>'+(p.message?'<p class="pclub-mot" data-notr>'+authEsc(p.message)+'</p>':'')+
    '<div class="pclub-boutons"><a class="pclub-plein" href="'+authEsc(base+"?inscription=1&club="+id)+'">S\'inscrire</a>'+
    '</div><div id="pclub-etats"></div>';
  pclubBlocs(p.blocs).forEach(function(x){ if(!x.off) h+=bloc[x.k](); });
  var tel=String(p.contact||"").replace(/[^\d+]/g,"");
  if(p.adresse) h+='<p class="pclub-mot pclub-adresse" data-notr>'+authEsc(p.adresse)+'</p>';
  if(tel) h+='<div class="pclub-boutons"><a href="'+authEsc("tel:"+tel)+'">Nous appeler · <span data-notr>'+authEsc(p.contact)+'</span></a></div>';
  h+='<div class="pclub-liens">'+clubLiensHtml()+'</div>';
  if(p.majLe) h+='<p class="pclub-maj">Page mise à jour le <span>'+authEsc(new Date(p.majLe).toLocaleDateString("fr-FR",{day:"numeric",month:"long",year:"numeric"}))+'</span></p>';
  el.innerHTML=h+'</div>';
  var b=document.getElementById("pclub-devenir");
  if(b) b.addEventListener("click",function(){ b.style.display="none"; pclubFormPartenaire(p); });
  pclubRendreAffiches(p,clubId);
}
// Jusqu'à trois affiches : côte à côte. Au-delà : elles défilent. Toucher une affiche l'agrandit.
function pclubRendreAffiches(p,clubId){
  var zone=document.getElementById("pclub-affiches"); if(!zone) return;
  Promise.all((p.affiches||[]).map(function(id){
    return window.fbGetDoc(pclubAfficheRef(id,clubId)).then(function(s){
      var src=s&&s.exists()&&s.data().img; return (typeof src==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(src))?src:null;
    }).catch(function(){ return null; });
  })).then(function(l){
    l=l.filter(Boolean); if(!l.length||!zone.isConnected) return;
    var bloc=document.getElementById("pclub-affiches-bloc"); if(bloc) bloc.style.display="";
    var html=l.map(function(src){ return '<button type="button"><img src="'+authEsc(src)+'" alt=""></button>'; }).join("");
    zone.addEventListener("click",function(e){ var b=e.target.closest&&e.target.closest("button"); if(b) pclubZoom(b.firstChild.src); });
    if(l.length>3){ zone.classList.add("defile"); gmDefiler(zone,html,l.length,0); }
    else{ zone.style.gridTemplateColumns="repeat("+Math.max(2,l.length)+",minmax(0,1fr))"; zone.innerHTML=html; }
    Array.prototype.forEach.call(zone.querySelectorAll("button"),function(b){ b.setAttribute("aria-label","Agrandir l'affiche"); });
  });
}
function pclubZoom(src){
  var z=document.createElement("button"); z.type="button"; z.id="pclub-zoom"; z.setAttribute("aria-label","Fermer");
  var img=document.createElement("img"); img.src=src; img.alt=""; z.appendChild(img);
  z.addEventListener("click",function(){ z.remove(); });
  document.body.appendChild(z);
}
function pclubFormPartenaire(p){
  var z=document.getElementById("pclub-form"); if(!z) return;
  var champ=function(id,titre,max,type){ return '<label for="'+id+'">'+titre+'</label><input id="'+id+'" maxlength="'+max+'" type="'+(type||"text")+'">'; };
  var offres=(p.formules||[]).map(function(f,i){
    return '<label class="pclub-offre"><input type="radio" name="pclub-offre" value="'+i+'"><span><b data-notr>'+authEsc(f.nom)+(f.montant?" · "+Number(f.montant).toFixed(0)+" €":"")+'</b>'+(f.contreparties?'<small data-notr>'+authEsc(f.contreparties)+'</small>':'')+'</span></label>';
  }).join("");
  z.innerHTML='<div class="pclub-bloc pclub-form"><h2>Devenir partenaire</h2>'+offres+
    champ("pclub-ent","Entreprise",60)+champ("pclub-nom","Votre nom",60)+champ("pclub-tel","Votre téléphone",20,"tel")+
    '<label for="pclub-msg">Un message pour le club (facultatif)</label><textarea id="pclub-msg" rows="2" maxlength="300"></textarea>'+
    '<input id="pclub-hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-5000px;width:1px;height:1px;opacity:0">'+
    '<button type="button" id="pclub-envoyer">Envoyer ma demande</button>'+
    '<small>Vos coordonnées servent uniquement au club pour vous recontacter.</small></div>';
  document.getElementById("pclub-envoyer").addEventListener("click",function(){
    var btn=this, v=function(id){ return String((document.getElementById(id)||{}).value||"").trim(); };
    var merci=function(){ z.innerHTML='<div class="pclub-bloc pclub-form"><h2>Merci, c\'est envoyé. Le club vous rappelle.</h2></div>'; };
    if(v("pclub-hp")){ merci(); return; }
    var tel=v("pclub-tel").replace(/[\s.\-()]/g,"");
    if(v("pclub-ent").length<2) return askAlert("Indiquez l'entreprise.");
    if(v("pclub-nom").length<2) return askAlert("Indiquez votre nom.");
    if(!/^[+]?[0-9]{9,15}$/.test(tel)) return askAlert("Numéro de téléphone invalide.");
    var choix=z.querySelector('input[name="pclub-offre"]:checked'), f=choix?(p.formules||[])[Number(choix.value)]:null;
    btn.disabled=true;
    window.fbAddDoc(window.fbCollection(window.fbDb,"demandes_partenaire"),{
      entreprise:v("pclub-ent").slice(0,60), nom:v("pclub-nom").slice(0,60), tel:tel, offre:f?String(f.nom).slice(0,40):"",
      message:v("pclub-msg").slice(0,300), statut:"nouvelle", at:window.fbServerTimestamp()
    }).then(merci).catch(function(){ btn.disabled=false; askAlert("Envoi impossible. Réessayez dans un instant."); });
  });
}
