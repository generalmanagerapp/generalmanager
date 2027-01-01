/* ===== 14b-billetterie.js — Événements à inscription : stage/camp, tournoi, soirée ===== */
// Le staff ouvre les inscriptions d'un événement (tarifs licencié / extérieur,
// modes de paiement, places, date limite). Une page publique evt_pages/{clubId__eventId}
// (globale, lisible par son lien) permet aux extérieurs de s'inscrire SANS compte :
// ils n'entrent jamais dans l'appli. Les parents inscrivent leur enfant depuis
// l'appli (relié à sa fiche joueur). Chaque inscription = un billet
// clubs/{id}/evt_inscrits/{CODE} (STG-12345, TRN-…, SOI-…), avec QR code.
// Le compteur nb de la page monte dans la même écriture (règles : jamais au-delà des places).
// Paiement : espèces, chèque, CB sur place ou lien HelloAsso. Jamais bloquant ;
// « Paiement reçu » ajoute la recette en comptabilité (comme les licences).

var EVT_URL_BASE="https://generalmanagerapp.fr/?evt=";
// ── Liens courts (generalmanagerapp.fr/t/CODE) ───────────────────────
// gmLienCourtSync(url) : lien court déjà créé sur cet appareil, sinon l'adresse longue (et on le crée en arrière-plan).
// gmLienCourtPret([urls]) : promesse, attend (2,5 s au plus) que les liens courts existent, avant d'ouvrir une fenêtre de partage.
var GM_LC_CLE="gm_liens_courts", GM_LC_BASE="https://generalmanagerapp.fr/t/", GM_LC_EN_COURS={};
function gmLcLire(){ try{ return JSON.parse(localStorage.getItem(GM_LC_CLE)||"{}")||{}; }catch(e){ return {}; } }
function gmLcRel(url){ var m=/^https:\/\/generalmanagerapp\.fr(\/(?:tournoi\/)?\?.*)$/.exec(String(url||"")); return m?m[1]:""; }
function gmLcCode(){ var A="ABCDEFGHJKLMNPQRSTUVWXYZ23456789", a=new Uint8Array(6), s=""; try{ (window.crypto||crypto).getRandomValues(a); }catch(e){ for(var i=0;i<6;i++) a[i]=Math.floor(Math.random()*256); } for(var j=0;j<6;j++) s+=A[a[j]%A.length]; return s; }
function gmLienCourtCreer(url){
  var rel=gmLcRel(url), cid=window.CURRENT_CLUB_ID, T=gmLcLire();
  if(!rel||!cid||window.GM_DEMO||!window.fbSetDoc||!window.fbDoc||rel.indexOf(cid+"__")<0) return Promise.resolve("");
  var cle=cid+"|"+rel; if(T[cle]) return Promise.resolve(T[cle]);
  if(GM_LC_EN_COURS[cle]) return GM_LC_EN_COURS[cle];
  var essai=function(n){
    var code=gmLcCode();
    return window.fbSetDoc(window.fbDoc(window.fbDb,"liens_courts",code),{clubId:cid,u:rel,le:Date.now()}).then(function(){
      var t=gmLcLire(); t[cle]=code; try{ localStorage.setItem(GM_LC_CLE,JSON.stringify(t)); }catch(e){} return code;
    },function(){ return n>0?essai(n-1):""; });
  };
  var p=essai(2).catch(function(){ return ""; }).then(function(c){ delete GM_LC_EN_COURS[cle]; return c; });
  GM_LC_EN_COURS[cle]=p; return p;
}
function gmLienCourtSync(url){
  var rel=gmLcRel(url); if(!rel||!window.CURRENT_CLUB_ID) return url;
  var c=gmLcLire()[window.CURRENT_CLUB_ID+"|"+rel];
  if(c) return GM_LC_BASE+c;
  gmLienCourtCreer(url); return url;
}
function gmLienCourtPret(urls){
  var tous=Promise.all((urls||[]).map(function(u){ return gmLienCourtCreer(u).catch(function(){ return ""; }); }));
  return Promise.race([tous,new Promise(function(r){ setTimeout(r,2500); })]).then(function(){});
}
var EVT_PREFIX={stage:"STG",tournoi:"TRN",soiree:"SOI"};
// Inscriptions en ligne : tous les événements du club, sauf les matchs et entraînements
// (convocations). Tournoi : les équipes extérieures passent par l'outil 🏆 Tournoi ; ce lien-ci
// sert aux joueurs du club (« Inscription des joueurs »), répartis ensuite dans les équipes
// du tournoi par le dirigeant (trnRepartir, js/14i-tournoi-joueurs.js).
var EVT_TYPES_INSCR=["stage","soiree","formation","autre","tournoi"];
// Genre demandé dans le formulaire (Fille / Garçon) : réglage inscr.genre, par défaut pour les tournois.
function evtGenreDemande(e){ var i=(e&&e.inscr)||{}; return i.genre!=null?!!i.genre:!!(e&&e.type==="tournoi"); }
function evtGenreTxt(g){ return g==="F"?"Fille":g==="M"?"Garçon":""; }
// Affiche : tous les événements sauf matchs et entraînements.
var EVT_TYPES_AFFICHE=["stage","tournoi","soiree","formation","autre","plateau"];
// Soirée : réservation par famille (adultes, enfants…), un seul billet pour la réservation.
// Standard / Premium (événements) : en Standard, 2 tarifs au plus, pas de jours au choix,
// pas de HelloAsso ni de suivi « payé » (donc pas d'écriture en compta). Ce qui existe déjà
// est conservé et continue de marcher sur la page publique.
function evtPrem(){ return typeof hasPremium!=="function"||hasPremium(); }
var EVT_TARIFS_STANDARD=2;
function evtResa(x){ return !!x&&(x.resa===true||x.type==="soiree"); }
var EVT_RESA_MAX=20;
var EVT_MODES={especes:"Espèces",cheque:"Chèque",cb:"CB sur place",helloasso:"HelloAsso"};
var EVT_MODES_COMPTA={especes:"Espèces",cheque:"Chèque",cb:"CB",helloasso:"CB"};

function evtPageId(eid){ return (window.CURRENT_CLUB_ID||"")+"__"+eid; }
function evtLien(eid){ var u=EVT_URL_BASE+encodeURIComponent(evtPageId(eid)); return typeof gmLienCourtSync==="function"?gmLienCourtSync(u):u; }
// Code du billet : PRÉFIXE-12345-ABCD. Les 4 caractères en plus (alphabet sans 0/O/1/I)
// rendent le code impossible à deviner (~3 milliards de combinaisons par type, contre
// 100 000 avant). Les anciens billets sans suffixe restent valables partout.
var EVT_CODE_ALPHA="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function evtCode(type){
  var n=""; for(var i=0;i<5;i++) n+=Math.floor(Math.random()*10);
  var s="", r=null;
  try{ r=new Uint32Array(4); (window.crypto||self.crypto).getRandomValues(r); }catch(e){ r=null; }
  for(var j=0;j<4;j++) s+=EVT_CODE_ALPHA.charAt((r?r[j]:Math.floor(Math.random()*4294967296))%EVT_CODE_ALPHA.length);
  return (EVT_PREFIX[type]||"EVT")+"-"+n+"-"+s;
}
function evtPrix(p){ p=Number(p)||0; return (Math.round(p*100)/100).toString().replace(".",",")+" €"; }
function evtTarifTxt(p){ return Number(p)>0?evtPrix(p):"Gratuit"; }
function evtDateTxt(e){
  function f(iso){ var d=new Date(iso+"T12:00:00"); return isNaN(d)?(iso||""):d.toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"long"}); }
  if(!e||!e.date) return "";
  return f(e.date)+(e.dateFin&&e.dateFin!==e.date?" → "+f(e.dateFin):"")+(e.heure?" · "+e.heure:"");
}
// ── Jours au choix (stage sur plusieurs jours) ──────────────────────
// Quand « les familles choisissent leurs jours » est activé, le tarif est « par jour »
// (forfait facultatif pour tous les jours) et chaque billet porte la liste de ses jours.
function evtJoursPlage(date, fin){
  if(!date) return [];
  var d=new Date(date+"T12:00:00"); if(isNaN(d)) return [];
  var f=new Date(((fin&&fin>date)?fin:date)+"T12:00:00"), out=[];
  for(var i=0;i<14&&d<=f;i++){ out.push(d.toISOString().slice(0,10)); d.setDate(d.getDate()+1); }
  return out;
}
function evtJourTxt(iso, long){
  var d=new Date(iso+"T12:00:00");
  return isNaN(d)?String(iso||""):d.toLocaleDateString("fr-FR",long?{weekday:"long",day:"numeric",month:"long"}:{weekday:"short",day:"numeric",month:"short"});
}
function evtMontant(t, jours, total){
  var n=(jours||[]).length; if(!n||!t) return 0;
  var pj=Number(t.prix)||0, fo=Number(t.forfait)||0;
  return Math.round(((fo>0&&n===total)?fo:pj*n)*100)/100;
}
function evtJoursTxt(jours, total){
  if(!jours||!jours.length) return "";
  if(total&&jours.length===total&&total>1) return "Tous les jours";
  return jours.map(function(j){ return evtJourTxt(j); }).join(", ");
}
function evtTotalTxt(t, sel, total){
  var m=evtMontant(t,sel,total), n=sel.length;
  if(!n) return "Choisissez au moins un jour";
  if(!(m>0)) return "Gratuit · "+n+" jour"+(n>1?"s":"");
  var fo=Number(t.forfait)||0;
  return (fo>0&&n===total?"Forfait tous les jours : ":"Total : ")+evtPrix(m)+(fo>0&&n===total?"":" · "+n+" jour"+(n>1?"s":""));
}
function evtComplet(p){
  return !!(p.resa?(p.places&&(p.nb||0)>=p.places):p.parJour?(p.places>0&&(p.jours||[]).length>0&&(p.jours||[]).every(function(j){ return ((p.nbJ||{})[j]||0)>=p.places; })):(p.places&&(p.nb||0)>=p.places));
}
// Cases à cocher des jours (page publique et appli) ; un jour complet est grisé.
function evtSelecteurJours(host, page, sel, onChange){
  var jours=page.jours||[], nbJ=page.nbJ||{}, places=page.places||0;
  function plein(j){ return places>0&&(nbJ[j]||0)>=places; }
  function peindre(){
    host.innerHTML="";
    var libres=jours.filter(function(j){return !plein(j);});
    var tous=libres.length>1&&libres.every(function(j){return sel.indexOf(j)>=0;});
    if(libres.length>1){
      var bt=document.createElement("button"); bt.type="button";
      bt.style.cssText="margin-bottom:8px;padding:8px 14px;border-radius:20px;font-size:12px;font-weight:800;cursor:pointer;border:1.5px solid var(--dkg);background:"+(tous?"var(--dkg)":"var(--card)")+";color:"+(tous?"#fff":"var(--dkg)");
      bt.textContent=tous?"✓ Tous les jours":"Tous les jours";
      bt.addEventListener("click",function(){ sel.length=0; if(!tous) libres.forEach(function(j){ sel.push(j); }); peindre(); onChange(); });
      host.appendChild(bt);
    }
    jours.forEach(function(j){
      var on=sel.indexOf(j)>=0, full=plein(j);
      var b=document.createElement("button"); b.type="button"; b.disabled=full;
      b.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;text-align:left;padding:11px 14px;margin-bottom:6px;border-radius:var(--rs);cursor:"+(full?"not-allowed":"pointer")+";border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"color-mix(in srgb, var(--dkg) 8%, var(--card))":"var(--card)")+";color:var(--txt);opacity:"+(full?".45":"1");
      var a=document.createElement("span"); a.style.cssText="font-size:14px;font-weight:800;text-transform:capitalize"; a.textContent=(on?"✓ ":"")+evtJourTxt(j,true);
      var c=document.createElement("span"); c.style.cssText="font-size:11px;font-weight:700;color:"+(full?"var(--red)":"var(--mut)");
      c.textContent=full?"Complet":(places>0?Math.max(0,places-(nbJ[j]||0))+" place"+(places-(nbJ[j]||0)>1?"s":""):"");
      b.appendChild(a); b.appendChild(c);
      b.addEventListener("click",function(){ var k=sel.indexOf(j); if(k>=0) sel.splice(k,1); else sel.push(j); sel.sort(); peindre(); onChange(); });
      host.appendChild(b);
    });
  }
  peindre();
}
function evtPlacesTxt(places, nb){
  if(!places) return "";
  var r=Math.max(0,places-(nb||0));
  if(r===0) return "Complet";
  return r===1?"Dernière place !":r+" places restantes";
}
function evtOuvertes(e){
  var i=e&&e.inscr; if(!i||!i.actif) return false;
  var auj=new Date().toISOString().slice(0,10);
  if(i.limite && i.limite<auj) return false;
  return (e.dateFin||e.date||auj)>=auj;
}
// Catégorie d'un inscrit : saisie (extérieurs) ou connue par sa fiche joueur (licenciés du club).
var EVT_CATS=["Micro","Baby basket","U7","U9","U11","U13","U15","U18","U21","Senior"];
// Contrôle de la date de naissance d'un inscrit (lien public, appli, dossier à compléter) : "" si elle tient la route,
// sinon le message à montrer. Date d'aujourd'hui ou du futur, moins de 2 ans, 111 ans et plus = refusée (110 ans passent : un grand-parent peut s'inscrire à une soirée).
// Avec une catégorie : une catégorie d'écart est tolérée (surclassement), au-delà on demande de corriger.
var EVT_CAT_NIV={"Micro":0,"Baby basket":1,"U7":1,"U9":2,"U11":3,"U13":4,"U15":5,"U17":6,"U18":6,"U21":7,"Senior":7};
function evtNaissanceVerif(naiss,cat){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(naiss||"")) return "Indiquez la date de naissance.";
  var d=new Date(naiss+"T12:00:00"), n=new Date();
  if(isNaN(d)||d.getDate()!==parseInt(naiss.slice(8,10),10)||d.getMonth()+1!==parseInt(naiss.slice(5,7),10)) return "Cette date de naissance n'existe pas : vérifiez-la.";
  if(naiss>=n.getFullYear()+"-"+String(n.getMonth()+1).padStart(2,"0")+"-"+String(n.getDate()).padStart(2,"0")) return "La date de naissance est aujourd'hui ou dans le futur : vérifiez-la.";
  var a=n.getFullYear()-d.getFullYear();
  if(n.getMonth()<d.getMonth()||(n.getMonth()===d.getMonth()&&n.getDate()<d.getDate())) a--;
  if(a<2) return "Cette date de naissance donne moins de 2 ans : vérifiez-la.";
  if(a>110) return "Cette date de naissance donne plus de 110 ans : vérifiez-la.";
  if(cat&&typeof categorieFromNaissance==="function"){
    var c=categorieFromNaissance(naiss);
    if(c&&EVT_CAT_NIV[c]!=null&&EVT_CAT_NIV[cat]!=null&&Math.abs(EVT_CAT_NIV[c]-EVT_CAT_NIV[cat])>1)
      return "Avec cette date de naissance, la catégorie est "+c+", et vous avez choisi "+cat+". Corrigez la date ou la catégorie.";
  }
  return "";
}
function evtCat(x){
  if(x&&x.cat) return String(x.cat);
  if(x&&x.playerId&&typeof getPlayers==="function"){
    var p=getPlayers().find(function(q){ return String(q.id)===String(x.playerId); });
    if(p&&p.cat) return String(p.cat);
  }
  return "";
}
function evtNorm(s){ return String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z]/g,""); }
function evtPeutCompta(){
  var dir=((window.ASMB_USER&&window.ASMB_USER.roles)||[]).indexOf("dirigeant")>=0;
  var ok=dir||(typeof hasModulePermission==="function"&&hasModulePermission("comptabilite"));
  return ok && typeof FS_PREV!=="undefined" && !!FS_PREV.comptabilite;
}

// ── Bouton sur la carte d'événement (staff) ─────────────────────────
function evtBoutonCarte(e){
  var h="", code=e.inscr&&evtPeutCodes()&&!evtEstDirigeant()?"<button onclick=\"evtCodesBenevoles('"+gmJs(e.id)+"')\" style=\"margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:color-mix(in srgb, var(--dkg) 10%, transparent);color:var(--dkg);font-size:10px;font-weight:700;border:none;cursor:pointer\">Code bénévole</button>":"";
  if(typeof isStaffUser==="function"&&!isStaffUser()) return code;
  h=code;
  if(e.f3&&e.f3.role==="participe") return h; // tournoi 3x3 d'un autre organisateur : rien à inscrire ni à afficher ici
  if(EVT_TYPES_INSCR.indexOf(e.type)>=0&&!evtAccesInscr(e)){
    if(e.inscr) h+="<button onclick=\"evtTableau('"+gmJs(e.id)+"')\" style=\"margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:var(--dkg);color:#fff;font-size:10px;font-weight:700;border:none;cursor:pointer\">Inscrits</button>";
  }
  else if(EVT_TYPES_INSCR.indexOf(e.type)>=0){
    var on=e.inscr&&e.inscr.actif;
    h+="<button onclick=\"evtTableau('"+gmJs(e.id)+"')\" style=\"margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:"+(on?"var(--dkg)":"color-mix(in srgb, var(--dkg) 10%, transparent)")+";color:"+(on?"#fff":"var(--dkg)")+";font-size:10px;font-weight:700;border:none;cursor:pointer\">"+(e.type==="tournoi"?(on?"Joueurs inscrits":"Inscription des joueurs"):on?(evtResa(e)?"Réservations":"Inscriptions"):(evtResa(e)?"Ouvrir les réservations":"Ouvrir les inscriptions"))+"</button>";
  }
  if(EVT_TYPES_AFFICHE.indexOf(e.type)<0) return h;
  return h+(typeof evtAffiche==="function"?"<button onclick=\"evtAffiche('"+gmJs(e.id)+"')\" style=\"margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:color-mix(in srgb, var(--dkg) 10%, transparent);color:var(--dkg);font-size:10px;font-weight:700;border:none;cursor:pointer\">🖼️ Affiche</button>":"");
}

// ── Réglages des inscriptions (staff) ───────────────────────────────
function evtConfigurer(eid){
  var events=getEvents();
  var e=events.find(function(x){return x.id===eid;}); if(!e) return;
  if(!evtAccesInscr(e)){ showToast("Réservé au dirigeant et aux responsables de l'événement"); return; }
  var i=e.inscr||{};
  var resa=evtResa(e);
  var tarifs=(i.tarifs&&i.tarifs.length)?i.tarifs.map(function(t){return Object.assign({gratuit:!(Number(t.prix)>0)},t);})
    :(resa?[{nom:"Adulte",prix:"",pour:"tous"},{nom:"Enfant (moins de 12 ans)",prix:"",pour:"tous"}]
      :e.type==="tournoi"?[{nom:"Joueur du club",prix:0,gratuit:true,pour:"tous"}]
      :[{nom:"Licencié du club",prix:"",pour:"lic"},{nom:"Extérieur",prix:"",pour:"ext"}]);
  if(resa) tarifs=tarifs.slice(0,4);
  var modes=i.modes||["especes","cheque","cb"];
  var trnJ=e.type==="tournoi";
  var s=gmSheet((trnJ?"Inscription des joueurs · ":"Inscriptions · ")+(e.titre||eventTypeLabel(e.type)));
  var intro=document.createElement("div");
  intro.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:6px";
  intro.textContent=trnJ
    ?"Un lien à envoyer aux parents des joueurs du club : nom, prénom, date de naissance, fille ou garçon. La catégorie se calcule toute seule. Vous répartissez ensuite les joueurs dans les équipes du tournoi."
    :resa
    ?"Chaque famille réserve pour plusieurs personnes (adultes, enfants…) depuis l'appli ou par le lien, sans compte. Une seule réservation = un seul billet avec QR code, scanné à l'entrée."
    :"Les familles du club inscrivent leur enfant depuis l'appli. Les extérieurs passent par un lien ou une affiche, sans créer de compte. Chaque inscrit reçoit un billet avec QR code.";
  s.body.appendChild(intro);
  var lab=document.createElement("label");
  lab.style.cssText="display:flex;align-items:center;gap:10px;padding:12px 0;font-size:14px;font-weight:700;color:var(--txt);cursor:pointer";
  var cbA=document.createElement("input"); cbA.type="checkbox"; cbA.checked=i.actif!==false;
  cbA.style.cssText="width:20px;height:20px;accent-color:var(--dkg)";
  lab.appendChild(cbA); lab.appendChild(document.createTextNode(resa?"Réservations ouvertes":"Inscriptions ouvertes"));
  s.body.appendChild(lab);
  var labG=document.createElement("label");
  labG.style.cssText="display:flex;align-items:center;gap:10px;padding:4px 0 12px;font-size:14px;font-weight:700;color:var(--txt);cursor:pointer";
  var cbG=document.createElement("input"); cbG.type="checkbox"; cbG.checked=evtGenreDemande(e);
  cbG.style.cssText="width:20px;height:20px;accent-color:var(--dkg)";
  labG.appendChild(cbG); labG.appendChild(document.createTextNode("Demander fille ou garçon"));
  if(!resa) s.body.appendChild(labG);

  var jr=resa?[]:evtJoursPlage(e.date,e.dateFin), parJour=!!(i.parJour&&jr.length>1);
  var lj=document.createElement("label");
  lj.style.cssText="display:flex;align-items:flex-start;gap:10px;padding:10px 12px;margin-bottom:6px;border:1px solid var(--bdr);border-radius:var(--rs);background:var(--card);cursor:"+(jr.length>1?"pointer":"default")+(jr.length>1?"":";opacity:.7");
  var prem=evtPrem(), jLock=!prem&&!parJour;
  var cbJ=document.createElement("input"); cbJ.type="checkbox"; cbJ.checked=parJour; cbJ.disabled=jr.length<2||jLock; cbJ.style.cssText="width:20px;height:20px;accent-color:var(--dkg);flex-shrink:0;margin-top:1px";
  var tj=document.createElement("div");
  tj.innerHTML='<div style="font-size:14px;font-weight:800;color:var(--txt)">Les familles choisissent leurs jours'+(jLock?' <span style="font-size:11px;color:#b7791f">🔒 Premium</span>':'')+'</div>'+
    '<div style="font-size:12px;color:var(--mut);line-height:1.4;margin-top:2px">'+(jr.length>1
      ? authEsc("Du "+evtJourTxt(jr[0])+" au "+evtJourTxt(jr[jr.length-1])+" ("+jr.length+" jours) : chacun coche les jours qui l'intéressent, ou prend tous les jours. Le tarif devient « par jour », avec un forfait facultatif pour tous les jours.")
      : "Pour proposer plusieurs jours, mettez une date de fin à l'événement (« du … au … »), puis revenez ici.")+'</div>';
  lj.appendChild(cbJ); lj.appendChild(tj); if(!resa) s.body.appendChild(lj);
  if(jLock&&jr.length>1) lj.addEventListener("click",function(ev){ ev.preventDefault(); askPremiumRequis("Inscription jour par jour"); });
  cbJ.addEventListener("change",function(){ parJour=cbJ.checked; peindreTarifs(); iP.placeholder=parJour?"Places par jour (vide = illimité)":"Places (vide = illimité)"; });
  gmSection(s.body,"Tarifs",resa?"Prix par personne (4 tarifs au plus) : la famille choisit combien de places de chaque tarif. « Gratuit » possible.":"Prix différents pour les licenciés du club et les extérieurs, ou « Gratuit ». Avec le choix des jours, le prix est par jour.");
  var tBox=document.createElement("div"); s.body.appendChild(tBox);
  function peindreTarifs(){
    tBox.innerHTML="";
    tarifs.forEach(function(t,idx){
      var r=document.createElement("div"); r.style.cssText="display:flex;gap:6px;margin-bottom:6px;align-items:center";
      var n=document.createElement("input"); n.className="form-input"; n.maxLength=40; n.value=t.nom||""; n.placeholder="Nom du tarif"; n.style.flex="2";
      n.addEventListener("input",function(){ t.nom=n.value; });
      var p=document.createElement("input"); p.className="form-input"; p.type="number"; p.min="0"; p.step="0.5"; p.value=t.gratuit?"":t.prix; p.placeholder=t.gratuit?"0":(parJour?"€ / jour":"€"); p.disabled=!!t.gratuit; p.style.cssText="flex:1;min-width:64px";
      p.addEventListener("input",function(){ t.prix=p.value; });
      var gr=document.createElement("button"); gr.type="button"; gr.textContent="Gratuit"; gr.setAttribute("aria-pressed",t.gratuit?"true":"false");
      gr.style.cssText="flex-shrink:0;padding:8px 10px;border-radius:20px;font-size:11px;font-weight:800;cursor:pointer;border:1.5px solid "+(t.gratuit?"var(--grn)":"var(--bdr)")+";background:"+(t.gratuit?"var(--grn)":"var(--card)")+";color:"+(t.gratuit?"#fff":"var(--mut)");
      gr.addEventListener("click",function(){ t.gratuit=!t.gratuit; if(t.gratuit) t.prix=0; peindreTarifs(); majModes(); });
      var w=document.createElement("select"); w.className="form-select"; w.style.cssText="flex:1.3;min-width:90px";
      [["lic","Licenciés"],["ext","Extérieurs"],["tous","Tous"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; if((t.pour||"tous")===o[0]) op.selected=true; w.appendChild(op); });
      w.addEventListener("change",function(){ t.pour=w.value; });
      r.appendChild(n); r.appendChild(p); r.appendChild(gr); if(!resa) r.appendChild(w);
      if(parJour&&!t.gratuit){
        var fo=document.createElement("input"); fo.className="form-input"; fo.type="number"; fo.min="0"; fo.step="0.5"; fo.value=t.forfait||""; fo.placeholder="Forfait tous les jours (facultatif)"; fo.setAttribute("aria-label","Forfait tous les jours");
        fo.style.cssText="flex:1 1 100%;order:9";
        fo.addEventListener("input",function(){ t.forfait=fo.value; });
        r.style.flexWrap="wrap"; r.appendChild(fo);
      }
      if(tarifs.length>1){
        var x=document.createElement("button"); x.type="button"; x.textContent="✕"; x.setAttribute("aria-label","Retirer ce tarif");
        x.style.cssText="border:none;background:none;color:var(--red);font-size:14px;cursor:pointer;padding:6px";
        x.addEventListener("click",function(){ tarifs.splice(idx,1); peindreTarifs(); });
        r.appendChild(x);
      }
      tBox.appendChild(r);
    });
    if(tarifs.length<(resa?4:6)){
      var tLock=!prem&&tarifs.length>=EVT_TARIFS_STANDARD;
      var add=document.createElement("button"); add.type="button"; add.textContent="+ Ajouter un tarif"+(tLock?" 🔒 Premium":"");
      add.style.cssText="border:none;background:none;color:"+(tLock?"#b7791f":"var(--dkg)")+";font-size:12px;font-weight:700;cursor:pointer;padding:4px 0";
      add.addEventListener("click",function(){ if(tLock) return askPremiumRequis("Plus de "+EVT_TARIFS_STANDARD+" tarifs"); tarifs.push({nom:"",prix:"",pour:"tous"}); peindreTarifs(); majModes(); });
      tBox.appendChild(add);
    }
  }
  function majModes(){}
  peindreTarifs();

  var paySec=document.createElement("div"); s.body.appendChild(paySec);
  gmSection(paySec,"Paiement","Le paiement ne bloque jamais l'inscription : vous le marquez reçu ensuite.");
  var mBox=document.createElement("div"); mBox.style.cssText="display:flex;flex-wrap:wrap;gap:8px";
  var mCbs={};
  Object.keys(EVT_MODES).forEach(function(k){
    var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--txt);padding:6px 10px;border:1px solid var(--bdr);border-radius:20px;cursor:pointer";
    var c=document.createElement("input"); c.type="checkbox"; c.checked=modes.indexOf(k)>=0; c.style.accentColor="var(--dkg)";
    var verrou=k==="helloasso"&&!prem&&!c.checked;
    l.appendChild(c); l.appendChild(document.createTextNode(EVT_MODES[k]+(verrou?" 🔒":""))); mBox.appendChild(l); mCbs[k]=c;
    if(verrou){ c.disabled=true; l.style.opacity=".75"; l.addEventListener("click",function(ev){ ev.preventDefault(); askPremiumRequis("Paiement HelloAsso"); }); }
  });
  paySec.appendChild(mBox);
  var ha=document.createElement("input"); ha.className="form-input"; ha.type="url"; ha.maxLength=300;
  ha.placeholder="Lien HelloAsso (https://www.helloasso.com/…)"; ha.value=i.helloasso||""; ha.style.marginTop="8px";
  paySec.appendChild(ha);
  majModes=function(){ paySec.style.display=tarifs.every(function(t){return t.gratuit;})?"none":"block"; };
  majModes();
  function majHa(){ ha.style.display=mCbs.helloasso.checked?"block":"none"; }
  mCbs.helloasso.addEventListener("change",majHa); majHa();

  gmSection(s.body,"Places et date limite");
  var pl=document.createElement("div"); pl.style.cssText="display:flex;gap:8px";
  var iP=document.createElement("input"); iP.className="form-input"; iP.type="number"; iP.min="0"; iP.max="5000"; iP.placeholder=resa?"Places (personnes, vide = illimité)":(parJour?"Places par jour (vide = illimité)":"Places (vide = illimité)"); iP.value=i.places||""; iP.style.flex="1";
  var iL=document.createElement("input"); iL.className="form-input"; iL.type="date"; iL.value=i.limite||""; iL.style.flex="1"; iL.setAttribute("aria-label","Date limite d'inscription");
  pl.appendChild(iP); pl.appendChild(iL); s.body.appendChild(pl);
  var labA=document.createElement("label"); labA.style.cssText="display:flex;align-items:center;gap:10px;margin:8px 0;font-size:13px;font-weight:700;color:var(--txt);cursor:pointer";
  var cbAtt=document.createElement("input"); cbAtt.type="checkbox"; cbAtt.checked=!!i.attente; cbAtt.style.cssText="width:20px;height:20px;accent-color:var(--dkg)";
  labA.appendChild(cbAtt); labA.appendChild(document.createTextNode("Liste d'attente quand c'est complet"));
  if(!resa) s.body.appendChild(labA);

  // Dossier du participant (photo, santé, documents, signature) : js/14r-dossier-evt.js
  var dosHost=document.createElement("div"); s.body.appendChild(dosHost);
  var dosEtat=(!resa&&typeof dosConfigSection==="function")?dosConfigSection(dosHost,i.dossier,e.type==="stage"):null;

  // Réservation de soirée : programme seul. Sinon : programme et règlement dans un seul champ.
  var prog=null, pr=null;
  if(resa){
    gmSection(s.body,"Programme (facultatif)","Affiché sur la page d'inscription.");
    prog=document.createElement("textarea"); prog.className="form-input"; prog.rows=3; prog.maxLength=4000;
    prog.value=i.programme||""; s.body.appendChild(prog);
  } else pr=evtProgRegChamp(s.body,{programme:i.programme,programmeImgs:i.programmeImgs,reglement:i.reglement,reglementImgs:i.reglementImgs});

  var row=gmRow(s.body);
  row.appendChild(gmBtn("Enregistrer","primary",function(b){
    var tf=tarifs.filter(function(t){return String(t.nom||"").trim();}).map(function(t){
      return {nom:String(t.nom).trim().slice(0,40), prix:t.gratuit?0:Math.max(0,Math.round((parseFloat(String(t.prix).replace(",","."))||0)*100)/100), pour:t.pour||"tous"};
    });
    tf.forEach(function(t,k){ var fo=parJour?Math.max(0,Math.round((parseFloat(String(tarifs.filter(function(x){return String(x.nom||"").trim();})[k].forfait).replace(",","."))||0)*100)/100):0; if(fo>0&&t.prix>0) t.forfait=fo; });
    if(!tf.length){ askAlert("Ajoutez au moins un tarif."); return; }
    var toutGratuit=tf.every(function(t){return !(t.prix>0);});
    var md=toutGratuit?[]:Object.keys(mCbs).filter(function(k){return mCbs[k].checked;});
    if(!toutGratuit && !md.length){ askAlert("Choisissez au moins un mode de paiement."); return; }
    var lienHa=ha.value.trim();
    if(!toutGratuit && md.indexOf("helloasso")>=0 && !/^https:\/\/([a-z0-9-]+\.)*helloasso\.com\//i.test(lienHa)){ askAlert("Collez le lien HelloAsso de l'événement (il commence par https://www.helloasso.com/)."); return; }
    var inscr={
      actif:cbA.checked, tarifs:tf, modes:md, helloasso:md.indexOf("helloasso")>=0?lienHa.slice(0,300):"",
      parJour:parJour, places:Math.max(0,parseInt(iP.value,10)||0), limite:iL.value||"", programme:pr?pr.programme():prog.value.trim().slice(0,4000), programmeImgs:pr?pr.programmeImgs():[], reglement:pr?pr.reglement():"", reglementImgs:pr?pr.reglementImgs():[], majLe:Date.now(),
      dossier:dosEtat?dosEtat.get():(i.dossier||null), genre:!resa&&cbG.checked, attente:!resa&&cbAtt.checked
    };
    b.disabled=true;
    evtPublierPage(e, inscr).then(function(){
      var evs=getEvents(); var k=evs.findIndex(function(x){return x.id===eid;});
      if(k>=0){ evs[k].inscr=inscr; saveEvents(evs); }
      s.modal.remove();
      if(typeof buildRealEventsList==="function") buildRealEventsList();
      evtTableau(eid);
    }).catch(function(err){ b.disabled=false; askAlert("Erreur : "+((err&&err.code)||err)); });
  }));
}
// ── Règlement d'un événement (tournoi, stage…) : texte libre du club, lu et accepté à l'inscription ──
// Lit un fichier de règlement : PDF (texte, pas un scan) ou fichier texte → texte à relire et corriger.
function evtReglementLireFichier(f){
  if(!f) return Promise.reject(new Error("no_file"));
  var nom=String(f.name||"").toLowerCase();
  if(/\.pdf$/.test(nom)||f.type==="application/pdf"){
    return f.arrayBuffer().then(function(buf){
      return chargerPdfjs().then(function(){ return window.pdfjsLib.getDocument({data:buf,isEvalSupported:false}).promise; });
    }).then(function(pdf){
      var pages=[], n=Math.min(pdf.numPages,30), i=1;
      function suite(){
        if(i>n) return Promise.resolve(pages.join("\n\n"));
        return pdf.getPage(i++).then(function(pg){ return pg.getTextContent(); }).then(function(tc){
          pages.push(impPdfLignesPage(tc.items).map(function(l){ return l.items.map(function(m){ return m.s; }).join(" "); }).join("\n"));
          return suite();
        });
      }
      return suite();
    });
  }
  if(/\.(txt|md)$/.test(nom)||/^text\//.test(f.type||"")) return f.text();
  return Promise.reject(new Error("bad_format"));
}
// Photo(s) du règlement : l'IA (fonction serveur lireReglement, comme les tickets) recopie le texte, à relire.
var EVT_REGL_URL="https://europe-west1-asmb-app.cloudfunctions.net/lireReglement";
function evtReglementLirePhoto(file){
  if(!navigator.onLine) return Promise.reject(new Error("offline"));
  if(window.GM_DEMO) return new Promise(function(ok){ setTimeout(function(){ ok("1. Tenue de sport obligatoire.\n2. Respect des arbitres et des adversaires.\n3. Toute équipe absente est forfait."); },1200); });
  var cu=window.fbAuth&&window.fbAuth.currentUser;
  if(!cu) return Promise.reject(new Error("no_login"));
  return comptaTicketReduire(file,1800,0.7).then(function(dataUrl){
    var ctrl=window.AbortController?new AbortController():null, t=setTimeout(function(){ if(ctrl) ctrl.abort(); },110000);
    return cu.getIdToken().then(function(jeton){
      return fetch(EVT_REGL_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+jeton},
        body:JSON.stringify({image:String(dataUrl).split(",")[1]||""}),signal:ctrl?ctrl.signal:undefined});
    }).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return {st:r.status,j:j}; }); })
    .then(function(o){
      clearTimeout(t);
      if(o.st===429) throw new Error("quota");
      if(o.st!==200||!o.j.ok) throw new Error("server");
      return String(o.j.texte||"");
    },function(e){ clearTimeout(t); throw (e&&(e.message==="quota"||e.message==="server"))?e:new Error(e&&e.name==="AbortError"?"slow":"network"); });
  });
}
// Modèle proposé (bouton « Modèle : règlement 3x3 ») : résumé du règlement officiel, modifiable.
var EVT_REGLEMENT_3X3="RÈGLEMENT 3x3 (résumé du règlement officiel FIBA, traduit par la FFBB)\n\n1. Terrain : un demi-terrain, un seul panier.\n2. Équipes : 3 joueurs sur le terrain + 1 remplaçant, soit 4 joueurs au maximum par équipe.\n3. Durée : 10 minutes. Le match s'arrête dès qu'une équipe atteint 21 points. Sinon, l'équipe qui a le plus de points au bout des 10 minutes gagne.\n4. Égalité : prolongation, la première équipe qui marque 2 points gagne.\n5. Points : 1 point pour un tir dans l'arc, 2 points derrière l'arc, 1 point par lancer franc.\n6. Ballon à ressortir : après un panier encaissé, un rebond défensif ou une interception, le ballon doit repasser derrière l'arc avant de tirer.\n7. Tir : 12 secondes maximum pour tirer après avoir pris le ballon. Après un panier, le jeu continue sans pause.\n8. Fautes : jusqu'à 6 fautes d'équipe, aucune sanction. De la 7e à la 9e, 2 lancers francs. À partir de la 10e, 2 lancers francs et la possession. Un joueur n'est pas exclu à cause du nombre de ses fautes.\n9. Remplacements : quand le ballon est mort, avant la remise en jeu.\n10. Fair-play : respect des arbitres, des adversaires et des organisateurs.\n\nLe règlement officiel complet fait foi : fiba3x3.basketball/rules";
// Règlement en image : jusqu'à 3 photos (JPEG réduit, ~150 Ko chacune) gardées dans la config et publiées sur la page.
var EVT_REGL_MARQUEUR="Règlement : voir l'image ci-dessous.";
function evtReglementImgsNet(a){
  var tot=0;
  return (Array.isArray(a)?a:[]).filter(function(x){ return typeof x==="string"&&x.length<=200000&&/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(x); }).slice(0,3).filter(function(x){ tot+=x.length; return tot<=330000; });
}
// Texte publié : le texte du club, ou une phrase d'appel si le règlement n'est qu'en image (la case d'acceptation reste exigée).
function evtReglementTexte(texte,imgs){
  texte=String(texte||"").trim().slice(0,4000);
  return texte||(evtReglementImgsNet(imgs).length?EVT_REGL_MARQUEUR:"");
}
function evtReglementReduire(file){
  var essais=[[1400,0.6],[1200,0.5],[1000,0.45],[900,0.4]], i=0;
  return (function suite(){
    return comptaTicketReduire(file,essais[i][0],essais[i][1]).then(function(d){
      if(d.length<=190000||i>=essais.length-1) return d;
      i++; return suite();
    });
  })();
}
function evtReglementChamp(host,texte,titre,imgsInit){
  gmSection(host,titre||"Règlement (facultatif)","Écris-le ici ou importe un fichier. Il s'affiche sur la page d'inscription : la personne doit cocher qu'elle l'a lu et qu'elle l'accepte.");
  var ta=document.createElement("textarea"); ta.className="form-input"; ta.rows=8; ta.maxLength=4000; ta.value=texte||"";
  ta.placeholder="Ex : tenue, forfait, fair-play, durée des matchs…"; host.appendChild(ta);
  var fi=document.createElement("input"); fi.type="file"; fi.accept=".pdf,.txt,.md,application/pdf,text/plain"; fi.style.display="none"; host.appendChild(fi);
  var info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);margin-top:6px"; 
  var ph=document.createElement("input"); ph.type="file"; ph.accept="image/*"; ph.multiple=true; ph.style.display="none"; host.appendChild(ph);
  var im=document.createElement("input"); im.type="file"; im.accept="image/*"; im.multiple=true; im.style.display="none"; host.appendChild(im);
  var imgs=evtReglementImgsNet(imgsInit), vign=document.createElement("div"); vign.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px";
  function peindre(){
    vign.innerHTML="";
    imgs.forEach(function(src,k){
      var w=document.createElement("div"); w.style.cssText="position:relative";
      var g=document.createElement("img"); g.src=src; g.alt=""; g.style.cssText="height:90px;border-radius:8px;border:1px solid var(--bdr);display:block";
      var x=document.createElement("button"); x.type="button"; x.textContent="✕"; x.setAttribute("aria-label","Retirer l'image");
      x.style.cssText="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:none;background:var(--red);color:#fff;font-size:11px;cursor:pointer";
      x.addEventListener("click",function(){ imgs.splice(k,1); peindre(); });
      w.appendChild(g); w.appendChild(x); vign.appendChild(w);
    });
  }
  peindre();
  im.addEventListener("change",function(){
    var fs=Array.prototype.slice.call(im.files||[]); im.value=""; if(!fs.length) return;
    if(imgs.length>=3){ info.style.color="var(--red)"; info.textContent="3 images au maximum."; return; }
    fs=fs.slice(0,3-imgs.length); info.style.color="var(--mut)"; info.textContent="Préparation de l'image…";
    (function suite(i){
      if(i>=fs.length){ info.textContent="Image jointe : elle s'affichera telle quelle sur la fiche d'inscription."; return; }
      evtReglementReduire(fs[i]).then(function(d){
        if(d.length>200000){ info.style.color="var(--red)"; info.textContent="Image trop lourde : essaie une photo moins détaillée."; return suite(i+1); }
        imgs.push(d); peindre(); suite(i+1);
      }).catch(function(){ info.style.color="var(--red)"; info.textContent="Image illisible : choisis une photo."; });
    })(0);
  });
  ta.imgs=function(){ return imgs.slice(); };
  function ajouter(t,msg){
    t=String(t||"").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
    if(!t) return false;
    ta.value=(ta.value.trim()?ta.value.trim()+"\n\n":"")+t;
    var long=ta.value.length>4000; if(long) ta.value=ta.value.slice(0,4000);
    info.style.color=long?"var(--red)":"var(--mut)";
    info.textContent=long?"Le règlement est long : il a été coupé à 4000 caractères. Relis-le.":msg;
    return true;
  }
  ph.addEventListener("change",function(){
    var fs=Array.prototype.slice.call(ph.files||[],0,6); ph.value=""; if(!fs.length) return;
    var i=0, ok=0;
    (function suite(){
      if(i>=fs.length){ if(ok) { info.style.color="var(--mut)"; if(ta.value.length<=4000) info.textContent="Photo lue par l'IA : relis le texte et corrige les erreurs avant d'enregistrer."; } return; }
      info.style.color="var(--mut)"; info.textContent="Lecture de la photo… (jusqu'à 1 minute)";
      evtReglementLirePhoto(fs[i++]).then(function(t){
        if(ajouter(t,"Photo lue par l'IA : relis le texte et corrige les erreurs avant d'enregistrer.")) ok++;
        else { info.style.color="var(--red)"; info.textContent="Aucun texte lu sur cette photo."; }
        suite();
      }).catch(function(e){
        var m=e&&e.message;
        info.style.color="var(--red)";
        info.textContent=m==="quota"?"Limite de lecture du jour atteinte : réessaie demain ou écris le texte.":
          m==="offline"?"Pas de connexion : réessaie avec du réseau.":
          m==="slow"?"Lecture trop longue : réessaie avec une photo plus nette.":
          "Lecture impossible : réessaie ou écris le texte.";
      });
    })();
  });
  fi.addEventListener("change",function(){
    var f=fi.files&&fi.files[0]; fi.value=""; if(!f) return;
    info.textContent="Lecture du fichier…"; info.style.color="var(--mut)";
    evtReglementLireFichier(f).then(function(t){
      if(!ajouter(t,"Règlement importé : relis-le et corrige si besoin.")){ info.style.color="var(--red)"; info.textContent="Aucun texte trouvé : ce PDF est peut-être une photo. Utilise « Photo du règlement »."; }
    }).catch(function(e){ info.style.color="var(--red)"; info.textContent=(e&&e.message==="bad_format")?"Choisis un fichier PDF ou texte (.txt).":"Lecture impossible : colle le texte dans la zone."; });
  });
  var rb=gmRow(host);
  rb.appendChild(gmBtn("Joindre l'image du règlement","primary",function(){ im.click(); }));
  rb.appendChild(gmBtn("Photo du règlement","soft",function(){ ph.click(); }));
  rb.appendChild(gmBtn("Importer un fichier (PDF, texte)","soft",function(){ fi.click(); }));
  rb.appendChild(gmBtn("Modèle : règlement 3x3","soft",function(){
    function poser(){ ta.value=EVT_REGLEMENT_3X3; info.style.color="var(--mut)"; info.textContent="Modèle 3x3 inséré : relis-le et modifie-le si besoin."; }
    if(ta.value.trim()&&ta.value.trim()!==EVT_REGLEMENT_3X3) askConfirm("Remplacer le règlement actuel par le modèle 3x3 ?",{confirmText:"Remplacer"}).then(function(ok){ if(ok) poser(); });
    else poser();
  }));
  host.appendChild(vign);
  host.appendChild(info);
  return ta;
}
// ── Programme et règlement dans un seul champ (1.74.0) ──
// Deux onglets (Programme / Règlement) sur une même zone, boutons communs dessous ; à chaque import
// (image, photo lue par l'IA, fichier), l'appli demande si c'est le programme ou le règlement.
function evtPrDemander(){
  return new Promise(function(ok){
    var s=gmSheet("C'est le programme ou le règlement ?"), fini=false;
    var t=document.createElement("div"); t.style.cssText="font-size:13px;color:var(--txt2);line-height:1.45;margin-bottom:12px";
    t.textContent="Le règlement doit être accepté (case à cocher) ; le programme est seulement affiché.";
    s.body.appendChild(t);
    var r=gmRow(s.body);
    function choisir(v){ if(fini) return; fini=true; s.modal.remove(); ok(v); }
    r.appendChild(gmBtn("Programme","primary",function(){ choisir("programme"); }));
    r.appendChild(gmBtn("Règlement","primary",function(){ choisir("reglement"); }));
    var obs=new MutationObserver(function(){ if(!document.body.contains(s.modal)){ obs.disconnect(); if(!fini){ fini=true; ok(null); } } });
    obs.observe(document.body,{childList:true});
  });
}
function evtProgRegChamp(host,init){
  init=init||{};
  gmSection(host,"Programme et règlement (facultatif)","Affichés sur la page d'inscription. Le règlement doit être accepté par une case à cocher.");
  var onglets=document.createElement("div"); onglets.style.cssText="display:flex;gap:6px;margin-bottom:8px"; host.appendChild(onglets);
  var zones={}, info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);margin-top:6px";
  var actif="programme";
  function zone(cle,max,ph,texte,imgs){
    var w=document.createElement("div");
    var ta=document.createElement("textarea"); ta.className="form-input"; ta.rows=7; ta.maxLength=max; ta.placeholder=ph; ta.value=texte||"";
    var v=document.createElement("div"); v.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-top:8px";
    w.appendChild(ta); w.appendChild(v); host.appendChild(w);
    var z={w:w,ta:ta,v:v,imgs:evtReglementImgsNet(imgs)};
    z.peindre=function(){
      v.innerHTML="";
      z.imgs.forEach(function(src,k){
        var c=document.createElement("div"); c.style.cssText="position:relative";
        var g=document.createElement("img"); g.src=src; g.alt=""; g.style.cssText="height:90px;border-radius:8px;border:1px solid var(--bdr);display:block";
        var x=document.createElement("button"); x.type="button"; x.textContent="✕"; x.setAttribute("aria-label","Retirer l'image");
        x.style.cssText="position:absolute;top:-6px;right:-6px;width:22px;height:22px;border-radius:50%;border:none;background:var(--red);color:#fff;font-size:11px;cursor:pointer";
        x.addEventListener("click",function(){ z.imgs.splice(k,1); z.peindre(); });
        c.appendChild(g); c.appendChild(x); v.appendChild(c);
      });
    };
    z.peindre(); zones[cle]=z; return z;
  }
  zone("programme",4000,"Ex : horaires, déroulé de la journée, ce qu'il faut apporter…",init.programme,init.programmeImgs);
  zone("reglement",4000,"Ex : tenue, forfait, fair-play, durée des matchs…",init.reglement,init.reglementImgs);
  var btnsO={};
  function montrer(cle){
    actif=cle;
    Object.keys(zones).forEach(function(k){ zones[k].w.style.display=k===cle?"":"none"; });
    Object.keys(btnsO).forEach(function(k){ var on=k===cle, b=btnsO[k];
      b.style.background=on?"var(--dkg)":"var(--card)"; b.style.color=on?"#fff":"var(--mut)"; b.style.borderColor=on?"var(--dkg)":"var(--bdr)"; });
  }
  [["programme","Programme"],["reglement","Règlement"]].forEach(function(o){
    var b=document.createElement("button"); b.type="button"; b.textContent=o[1];
    b.style.cssText="flex:1;padding:8px 10px;border-radius:20px;border:1.5px solid var(--bdr);font-size:12px;font-weight:700;cursor:pointer";
    b.addEventListener("click",function(){ montrer(o[0]); }); btnsO[o[0]]=b; onglets.appendChild(b);
  });
  montrer(init.reglement&&!init.programme?"reglement":"programme");
  function ajouter(cle,t,msg){
    var ta=zones[cle].ta;
    t=String(t||"").replace(/[ \t]+\n/g,"\n").replace(/\n{3,}/g,"\n\n").trim();
    if(!t) return false;
    ta.value=(ta.value.trim()?ta.value.trim()+"\n\n":"")+t;
    var long=ta.value.length>4000; if(long) ta.value=ta.value.slice(0,4000);
    info.style.color=long?"var(--red)":"var(--mut)";
    info.textContent=long?"Le texte est long : il a été coupé à 4000 caractères. Relis-le.":msg;
    return true;
  }
  function fichierInput(accept,multi,fn){
    var i=document.createElement("input"); i.type="file"; i.accept=accept; i.multiple=!!multi; i.style.display="none"; host.appendChild(i);
    i.addEventListener("change",function(){ var fs=Array.prototype.slice.call(i.files||[]); i.value=""; if(fs.length) fn(fs); });
    return i;
  }
  var cible=null;
  function demanderPuis(input){ evtPrDemander().then(function(c){ if(!c) return; cible=c; montrer(c); input.click(); }); }
  var inImg=fichierInput("image/*",true,function(fs){
    var z=zones[cible||actif];
    if(z.imgs.length>=3){ info.style.color="var(--red)"; info.textContent="3 images au maximum."; return; }
    fs=fs.slice(0,3-z.imgs.length); info.style.color="var(--mut)"; info.textContent="Préparation de l'image…";
    (function suite(i){
      if(i>=fs.length){ info.textContent="Image jointe : elle s'affichera telle quelle sur la fiche d'inscription."; return; }
      evtReglementReduire(fs[i]).then(function(d){
        if(d.length>200000){ info.style.color="var(--red)"; info.textContent="Image trop lourde : essaie une photo moins détaillée."; return suite(i+1); }
        z.imgs.push(d); z.imgs=evtReglementImgsNet(z.imgs); z.peindre(); suite(i+1);
      }).catch(function(){ info.style.color="var(--red)"; info.textContent="Image illisible : choisis une photo."; });
    })(0);
  });
  var inPhoto=fichierInput("image/*",true,function(fs){
    var cle=cible||actif; fs=fs.slice(0,6); var i=0;
    (function suite(){
      if(i>=fs.length) return;
      info.style.color="var(--mut)"; info.textContent="Lecture de la photo… (jusqu'à 1 minute)";
      evtReglementLirePhoto(fs[i++]).then(function(t){
        if(!ajouter(cle,t,"Photo lue par l'IA : relis le texte et corrige les erreurs avant d'enregistrer.")){ info.style.color="var(--red)"; info.textContent="Aucun texte lu sur cette photo."; }
        suite();
      }).catch(function(e){
        var m=e&&e.message; info.style.color="var(--red)";
        info.textContent=m==="quota"?"Limite de lecture du jour atteinte : réessaie demain ou écris le texte.":m==="offline"?"Pas de connexion : réessaie avec du réseau.":m==="slow"?"Lecture trop longue : réessaie avec une photo plus nette.":"Lecture impossible : réessaie ou écris le texte.";
      });
    })();
  });
  var inFich=fichierInput(".pdf,.txt,.md,application/pdf,text/plain",false,function(fs){
    var cle=cible||actif; info.textContent="Lecture du fichier…"; info.style.color="var(--mut)";
    evtReglementLireFichier(fs[0]).then(function(t){
      if(!ajouter(cle,t,"Texte importé : relis-le et corrige si besoin.")){ info.style.color="var(--red)"; info.textContent="Aucun texte trouvé : ce PDF est peut-être une photo. Joins-le comme image."; }
    }).catch(function(e){ info.style.color="var(--red)"; info.textContent=(e&&e.message==="bad_format")?"Choisis un fichier PDF ou texte (.txt).":"Lecture impossible : colle le texte dans la zone."; });
  });
  var rb=gmRow(host);
  rb.appendChild(gmBtn("Joindre une image","primary",function(){ demanderPuis(inImg); }));
  rb.appendChild(gmBtn("Lire une photo","soft",function(){ demanderPuis(inPhoto); }));
  rb.appendChild(gmBtn("Importer un fichier (PDF, texte)","soft",function(){ demanderPuis(inFich); }));
  rb.appendChild(gmBtn("Modèle : règlement 3x3","soft",function(){
    montrer("reglement"); var ta=zones.reglement.ta;
    function poser(){ ta.value=EVT_REGLEMENT_3X3; info.style.color="var(--mut)"; info.textContent="Modèle 3x3 inséré : relis-le et modifie-le si besoin."; }
    if(ta.value.trim()&&ta.value.trim()!==EVT_REGLEMENT_3X3) askConfirm("Remplacer le règlement actuel par le modèle 3x3 ?",{confirmText:"Remplacer"}).then(function(ok){ if(ok) poser(); });
    else poser();
  }));
  host.appendChild(info);
  return {
    programme:function(){ return zones.programme.ta.value.trim().slice(0,4000); },
    programmeImgs:function(){ return evtReglementImgsNet(zones.programme.imgs); },
    reglement:function(){ return zones.reglement.ta.value.trim().slice(0,4000); },
    reglementImgs:function(){ return evtReglementImgsNet(zones.reglement.imgs); }
  };
}
// Programme affiché sur la page publique : texte puis images.
function evtProgrammeHtml(p){
  var imgs=evtReglementImgsNet(p.programmeImgs);
  if(!p.programme&&!imgs.length) return "";
  return '<div style="margin-bottom:14px">'+(p.programme?'<div data-notr style="font-size:13px;color:var(--txt2);line-height:1.5;white-space:pre-line">'+authEsc(p.programme)+'</div>':'')+
    imgs.map(function(x){ return '<img src="'+authEsc(x)+'" alt="Programme" style="display:block;width:100%;height:auto;margin-top:8px;border:1px solid var(--bdr);border-radius:var(--rs)">'; }).join("")+'</div>';
}
// Page publique : le règlement (défilant) + case obligatoire. Renvoie {ok()}.
function evtReglementPublic(host,texte,imgs){
  imgs=evtReglementImgsNet(imgs);
  var w=document.createElement("div"); w.style.cssText="margin:4px 0 14px";
  var t=document.createElement("div"); t.className="form-label"; t.textContent="Règlement"; w.appendChild(t);
  imgs.forEach(function(src){
    var g=document.createElement("img"); g.src=src; g.alt="Règlement"; g.style.cssText="display:block;width:100%;height:auto;border:1px solid var(--bdr);border-radius:var(--rs);margin-bottom:8px";
    if(typeof gmImageVoir==="function"){ g.style.cursor="zoom-in"; g.addEventListener("click",function(){ gmImageVoir(src); }); }
    w.appendChild(g);
  });
  if(imgs.length&&String(texte||"")===EVT_REGL_MARQUEUR){
    var l0=document.createElement("label"); l0.style.cssText="display:flex;gap:8px;align-items:flex-start;margin-top:8px;font-size:13px;font-weight:700;color:var(--txt);cursor:pointer";
    var cb0=document.createElement("input"); cb0.type="checkbox"; cb0.style.cssText="margin-top:2px;width:18px;height:18px;flex:0 0 auto";
    var sp0=document.createElement("span"); sp0.textContent="J'ai lu et j'accepte le règlement"; l0.appendChild(cb0); l0.appendChild(sp0); w.appendChild(l0);
    host.appendChild(w);
    return {ok:function(){ return cb0.checked; }};
  }
  var b=document.createElement("div"); b.setAttribute("data-notr",""); b.style.cssText="max-height:200px;overflow:auto;border:1px solid var(--bdr);border-radius:var(--rs);padding:10px 12px;font-size:12px;line-height:1.5;color:var(--txt2);white-space:pre-line;background:var(--card)"; b.textContent=String(texte||""); w.appendChild(b);
  var l=document.createElement("label"); l.style.cssText="display:flex;gap:8px;align-items:flex-start;margin-top:8px;font-size:13px;font-weight:700;color:var(--txt);cursor:pointer";
  var cb=document.createElement("input"); cb.type="checkbox"; cb.style.cssText="margin-top:2px;width:18px;height:18px;flex:0 0 auto";
  var sp=document.createElement("span"); sp.textContent="J'ai lu et j'accepte le règlement"; l.appendChild(cb); l.appendChild(sp); w.appendChild(l);
  host.appendChild(w);
  return {ok:function(){ return cb.checked; }};
}
// Publie (ou met à jour) la page publique. nb n'est posé qu'à la création.
function evtPublierPage(e, inscr){
  var c=window.CURRENT_CLUB||{};
  var ref=window.fbDoc(window.fbDb,"evt_pages",evtPageId(e.id));
  var page={
    clubId:window.CURRENT_CLUB_ID, eventId:String(e.id), actif:!!inscr.actif, type:e.type||"",
    titre:String(e.titre||"").slice(0,100), date:e.date||"", dateFin:e.dateFin||"", heure:e.heure||"", lieu:String(e.lieu||"").slice(0,120), adresse:String(e.adresse||"").slice(0,140),
    tarifs:inscr.tarifs, parJour:!!inscr.parJour, resa:evtResa(e), genre:!!inscr.genre&&!evtResa(e), attente:!!inscr.attente, jours:inscr.parJour?evtJoursPlage(e.date,e.dateFin):[], modes:inscr.modes, helloasso:inscr.helloasso||"", places:inscr.places||0, limite:inscr.limite||"",
    programme:String(inscr.programme||"").slice(0,4000), programmeImgs:evtReglementImgsNet(inscr.programmeImgs), reglement:evtReglementTexte(inscr.reglement,inscr.reglementImgs), reglementImgs:evtReglementImgsNet(inscr.reglementImgs), nom:c.name||"", logo:c.logo||null, couleur:c.couleur||null, couleur2:c.couleur2||null,
    liens:c.liens||{}, majLe:Date.now()
  };
  var dosCfg=inscr.dossier;
  if(e.type==="stage"&&!evtResa(e)) dosCfg=Object.assign({docs:[]},dosCfg||{},{signature:true}); // stage : signature toujours obligatoire
  var dos=(typeof dosPagePublique==="function")?dosPagePublique(e, dosCfg):Promise.resolve(null);
  return dos.then(function(d){
    page.dossier=d||null;
    return window.fbGetDoc(ref);
  }).then(function(snap){
    if(!snap.exists()){ page.nb=0; page.nbJ={}; }
    return window.fbSetDoc(ref,page,{merge:true});
  });
}

// ── Tableau de suivi (staff) ────────────────────────────────────────
function evtTableau(eid){
  var e=getEvents().find(function(x){return x.id===eid;}); if(!e) return;
  // Autre coach : la liste des noms et des présents seulement, sans rien pouvoir changer.
  var lecture=!evtAccesInscr(e);
  if(!e.inscr){ if(!lecture) evtConfigurer(eid); return; }
  var s=gmSheet((e.titre||eventTypeLabel(e.type)));
  var head=document.createElement("div"); s.body.appendChild(head);
  var exp={items:null,page:null};
  if(!lecture){
    var row=gmRow(s.body);
    if(e.type==="tournoi"&&typeof trnRepPeut==="function"&&trnRepPeut()) row.appendChild(gmBtn("Répartir dans les équipes","primary",function(){ s.modal.remove(); trnRepartir(eid); }));
    row.appendChild(gmBtn("Entrée",e.type==="tournoi"?"soft":"primary",function(){ s.modal.remove(); evtEntree(eid); }));
    // Ajout sur place, même inscriptions fermées ou complètes : dirigeant et responsable (js/14b-jours.js).
    if(!evtResa(e)&&e.type!=="tournoi"&&typeof evtjPeut==="function"&&evtjPeut(e)) row.appendChild(gmBtn(e.type==="stage"?"+ Ajouter un enfant":"+ Ajouter une personne","soft",function(){
      if(!exp.page){ showToast("Liste en cours de chargement…"); return; }
      evtjAjouter(e,exp.page,function(){ s.modal.remove(); evtTableau(eid); });
    }));
    row.appendChild(gmBtn("Lien et QR code","soft",function(){ evtPartager(e); }));
    row.appendChild(gmBtn("Affiche","soft",function(){ s.modal.remove(); evtAffiche(eid); }));
    row.appendChild(gmBtn("Code bénévole","soft",function(){ evtCodesBenevoles(eid); }));
    row.appendChild(gmBtn("Réglages","soft",function(){ s.modal.remove(); evtConfigurer(eid); }));
    row.appendChild(gmBtn("📊 Excel","soft",function(){
      if(!exp.items){ showToast("Liste en cours de chargement…"); return; }
      evtDossiersCharger(exp.items,exp.page).then(function(ds){ exportEvtInscritsXlsx(e,exp.items,exp.page,ds); });
    }));
    row.appendChild(gmBtn("PDF","soft",function(){
      if(!exp.items){ showToast("Liste en cours de chargement…"); return; }
      evtDossiersCharger(exp.items,exp.page).then(function(ds){ exportEvtInscritsPdf(e,exp.items,exp.page,ds); });
    }));
  }
  var list=document.createElement("div"); list.style.marginTop="12px";
  list.innerHTML='<div style="text-align:center;color:var(--mut);padding:20px;font-size:12px">Chargement…</div>';
  s.body.appendChild(list);
  var pageRef=window.fbDoc(window.fbDb,"evt_pages",evtPageId(eid));
  Promise.all([
    window.fbGetDoc(pageRef),
    evtLireInscrits(eid)
  ]).then(function(r){
    var page=r[0].exists()?r[0].data():{nb:0};
    var items=[]; r[1].forEach(function(d){ var v=d.data(); v._id=d.id; items.push(v); });
    items.sort(function(a,b){ return ((a.at&&a.at.toMillis)?a.at.toMillis():0)-((b.at&&b.at.toMillis)?b.at.toMillis():0); });
    if(!lecture&&!evtResa(e)) evtRapprocher(items);
    exp.items=items; exp.page=page;
    if(!lecture&&typeof entreeReporter==="function") entreeReporter(eid, items.filter(function(x){return x.statut!=="annule";})).then(function(){ peindre(); });
    var jourSel=null, sante={}, departs={};
    if(lecture&&evtAccesEntrees(e)) evtLireSante(eid).then(function(o){ sante=o; peindre(); });
    if(evtDepartDemande(e.type)&&evtAccesEntrees(e)) evtLireDepart(eid).then(function(o){ departs=o; peindre(); });
    function peindre(){
      var actifs=items.filter(function(x){return x.statut!=="annule";});
      if(lecture){ evtTableauLecture(e,page,actifs,head,list,jourSel,function(j){ jourSel=j; peindre(); },sante,departs); return; }
      var encaisse=0, attendu=0;
      actifs.forEach(function(x){ attendu+=Number(x.montant)||0; if(x.paye) encaisse+=Number(x.regle!=null?x.regle:x.montant)||0; });
      var parJ=!!e.inscr.parJour, places=parJ?0:(e.inscr.places||0), resa=evtResa(e);
      var pers=0; actifs.forEach(function(x){ pers+=Number(x.personnes)>0?Number(x.personnes):1; });
      var cptJ={}; if(parJ) actifs.forEach(function(x){ (x.jours||[]).forEach(function(j){ cptJ[j]=(cptJ[j]||0)+1; }); });
      var jTxt=parJ?(page.jours||evtJoursPlage(e.date,e.dateFin)).map(function(j){ return evtJourTxt(j)+" : "+(cptJ[j]||0)+(e.inscr.places?" / "+e.inscr.places:""); }).join(" · "):"";
      if(!peindre.syncA){ peindre.syncA=1;
        // Codes annulés publiés sur la page : le billet gardé par la famille s'affiche « annulé ».
        var ann=items.filter(function(x){return x.statut==="annule";}).map(function(x){return x._id;}).sort();
        if(JSON.stringify(ann)!==JSON.stringify((page.annules||[]).slice().sort())&&r[0].exists()){ page.annules=ann; window.fbUpdateDoc(pageRef,{annules:ann}).catch(function(){}); } }
      if(parJ&&!peindre.sync){ peindre.sync=1; var vieux=page.nbJ||{}, diff=false; (page.jours||[]).forEach(function(j){ if((vieux[j]||0)!==(cptJ[j]||0)) diff=true; });
        if(diff){ var nn={}; (page.jours||[]).forEach(function(j){ nn[j]=cptJ[j]||0; }); page.nbJ=nn; window.fbUpdateDoc(pageRef,{nbJ:nn}).catch(function(){}); } }
      head.innerHTML=
        '<div style="display:flex;gap:8px;margin-bottom:10px">'+
          (resa?evtStat(pers+(places?" / "+places:""),"personne"+(pers>1?"s":"")+" · "+actifs.length+" résa"):evtStat(actifs.length+(places?" / "+places:""),"inscrit"+(actifs.length>1?"s":"")))+
          (e.type==="tournoi"?evtStat(actifs.filter(function(x){ return trnRepart(e)[x._id]; }).length,"dans une équipe"):evtPrem()?evtStat(evtPrix(encaisse),"encaissé"+(attendu>encaisse?" sur "+evtPrix(attendu):"")):evtStat(evtPrix(attendu),"attendus"))+
          evtStat(actifs.filter(function(x){return x.present;}).length,"présent"+(actifs.filter(function(x){return x.present;}).length>1?"s":""))+
        '</div>'+
        '<div style="font-size:12px;color:var(--mut);margin-bottom:4px">'+authEsc(evtDateTxt(e))+(e.lieu?" · "+authEsc(e.lieu):"")+
          (e.inscr.actif?(places?" · "+authEsc(evtPlacesTxt(places,page.nb)):""):' · <b style="color:var(--red)">Inscriptions fermées</b>')+'</div>'+
        (jTxt?'<div style="font-size:12px;color:var(--txt2);font-weight:700;margin-bottom:4px">'+authEsc(jTxt)+'</div>':'')+
        ((places&&e.inscr.actif&&places-(page.nb||0)<=5&&typeof afAlerteTxt==="function")?
          '<button onclick="document.querySelectorAll(\'.gm-sheet\').forEach(function(m){m.remove();});evtAffiche(\''+gmJs(eid)+'\')" style="margin-top:8px;width:100%;text-align:left;background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:12px;padding:10px 12px;font-size:12px;font-weight:700;cursor:pointer">'+authEsc(afAlerteTxt(Math.max(0,places-(page.nb||0))))+' : republier l\'affiche à jour →</button>':'');
      var vue=items;
      if(parJ){
        var ch=document.createElement("div"); ch.style.cssText="display:flex;gap:6px;overflow-x:auto;margin:10px 0 2px;padding-bottom:4px";
        [null].concat(page.jours||evtJoursPlage(e.date,e.dateFin)).forEach(function(j){
          var on=jourSel===j, b=document.createElement("button"); b.type="button";
          b.style.cssText="flex-shrink:0;padding:8px 12px;border-radius:12px;font-size:12px;font-weight:800;cursor:pointer;border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"color-mix(in srgb, var(--dkg) 12%, var(--card))":"var(--card)")+";color:var(--txt)";
          b.textContent=j?evtJourTxt(j)+" ("+(cptJ[j]||0)+")":"Tous ("+actifs.length+")";
          b.addEventListener("click",function(){ jourSel=j; peindre(); });
          ch.appendChild(b);
        });
        head.appendChild(ch);
        if(jourSel){
          vue=items.filter(function(x){ return x.jours&&x.jours.indexOf(jourSel)>=0; });
          var fj=document.createElement("button"); fj.type="button";
          fj.style.cssText="margin-top:6px;width:100%;padding:11px;border-radius:var(--rx);border:1.5px solid var(--dkg);background:var(--card);color:var(--dkg);font-size:13px;font-weight:800;cursor:pointer";
          fj.textContent="Feuille du "+evtJourTxt(jourSel)+" (PDF · "+vue.filter(function(x){return x.statut!=="annule";}).length+" présents attendus)";
          fj.addEventListener("click",function(){ evtFeuilleJour(e,jourSel,vue.filter(function(x){return x.statut!=="annule";})); });
          head.appendChild(fj);
        }
      }
      evtListe(list, vue, e, page, peindre, departs);
      evtAbsentsBouton(head,e,items);
      if(e.inscr.attente) evtAttenteListe(head,e);
    }
    peindre();
  }).catch(function(err){ list.innerHTML='<div style="color:var(--red);padding:16px;text-align:center">Erreur : '+authEsc((err&&err.code)||String(err))+'</div>'; });
}
// Vue d'un coach qui n'est pas responsable : noms des inscrits et des présents. Ni argent, ni
// contacts, ni dossiers, ni boutons d'action.
function evtPresent(x, jour){ return !!(jour?(x.presentJ&&x.presentJ[jour]):x.present); }
function evtTableauLecture(e, page, actifs, head, list, jour, choisir, sante, departs){
  var jours=e.inscr.parJour?(page.jours||evtJoursPlage(e.date,e.dateFin)):[];
  function duJour(j){ return j?actifs.filter(function(x){ return (x.jours||[]).indexOf(j)>=0; }):actifs; }
  var vue=duJour(jour), nbP=vue.filter(function(x){ return evtPresent(x,jour); }).length;
  head.innerHTML='<div style="display:flex;gap:8px;margin-bottom:10px">'+
      evtStat(vue.length,"inscrit"+(vue.length>1?"s":""))+evtStat(nbP,"présent"+(nbP>1?"s":""))+'</div>'+
    '<div style="font-size:12px;color:var(--mut);margin-bottom:4px">'+authEsc(evtDateTxt(e))+(e.lieu?" · "+authEsc(e.lieu):"")+'</div>';
  if(jours.length){
    var ch=document.createElement("div"); ch.style.cssText="display:flex;gap:6px;overflow-x:auto;margin:10px 0 2px;padding-bottom:4px";
    [null].concat(jours).forEach(function(j){
      var on=jour===j, b=document.createElement("button"); b.type="button";
      b.style.cssText="flex-shrink:0;padding:8px 12px;border-radius:12px;font-size:12px;font-weight:800;cursor:pointer;border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"color-mix(in srgb, var(--dkg) 12%, var(--card))":"var(--card)")+";color:var(--txt)";
      b.textContent=(j?evtJourTxt(j):"Tous")+" ("+duJour(j).length+")";
      b.addEventListener("click",function(){ choisir(j); });
      ch.appendChild(b);
    });
    head.appendChild(ch);
  }
  list.innerHTML="";
  if(!vue.length){ list.innerHTML='<div style="color:var(--mut);padding:20px;text-align:center;font-size:13px">Pas encore d\'inscrit.</div>'; return; }
  vue.slice().sort(function(a,b){ return evtNorm(a.nom).localeCompare(evtNorm(b.nom))||evtNorm(a.prenom).localeCompare(evtNorm(b.prenom)); }).forEach(function(x){
    var l=document.createElement("div"); l.style.cssText="display:flex;justify-content:space-between;align-items:center;gap:8px;padding:11px 2px;border-bottom:1px solid var(--bdr)";
    var n=document.createElement("div"); n.style.cssText="font-size:14px;font-weight:800;color:var(--txt);min-width:0";
    n.setAttribute("data-notr",""); n.textContent=((x.prenom||"")+" "+(x.nom||"")).trim()+(evtCat(x)?" · "+evtCat(x):"");
    l.appendChild(n);
    if(evtPresent(x,jour)){ var p=document.createElement("span"); p.style.cssText="font-size:10px;font-weight:700;padding:3px 9px;border-radius:20px;white-space:nowrap;background:var(--grn);color:#fff"; p.textContent="Présent"; l.appendChild(p); }
    var dp=(departs||{})[x._id];
    if(dp){
      l.style.flexWrap="wrap";
      var dv=document.createElement("div"); dv.style.cssText="flex-basis:100%;font-size:12px;font-weight:700;color:var(--txt2)"; dv.setAttribute("data-notr",""); dv.textContent=evtDepartTexte(dp); l.appendChild(dv);
    }
    var s=(sante||{})[x._id];
    if(s){
      l.style.flexWrap="wrap";
      var a=document.createElement("div"); a.style.cssText="flex-basis:100%;font-size:12px;color:var(--txt2);line-height:1.5";
      if(s.allergies){ var al=document.createElement("div"); al.style.cssText="color:var(--red);font-weight:800"; al.textContent="Allergies : "+s.allergies; a.appendChild(al); }
      if(s.urgenceTel){ var u=document.createElement("div"); u.appendChild(document.createTextNode("Urgence : "+(s.urgenceNom?s.urgenceNom+" · ":""))); var t=document.createElement("a"); t.href="tel:"+String(s.urgenceTel).replace(/[^+0-9]/g,""); t.textContent=s.urgenceTel; u.appendChild(t); a.appendChild(u); }
      l.appendChild(a);
    }
    list.appendChild(l);
  });
}
// Feuille du jour : qui est attendu ce jour-là (à imprimer ou à garder sur le téléphone).
function evtFeuilleJour(e, jour, items){
  if(!window.jspdf||!window.jspdf.jsPDF){ askAlert("PDF indisponible pour le moment."); return; }
  var doc=new window.jspdf.jsPDF({unit:"mm",format:"a4"});
  var rgb=(typeof clubPdfRgb==="function")?clubPdfRgb():[26,46,90];
  var club=(window.CURRENT_CLUB&&window.CURRENT_CLUB.name)||"Club";
  function cut(t,w){ t=String(t||""); while(t.length>1&&doc.getTextWidth(t)>w) t=t.slice(0,-1); return t; }
  function tete(){
    doc.setFillColor(rgb[0],rgb[1],rgb[2]); doc.rect(0,0,210,24,"F");
    doc.setTextColor(255,255,255); doc.setFont("helvetica","bold"); doc.setFontSize(15); doc.text(cut(e.titre||"Événement",180),14,11);
    doc.setFont("helvetica","normal"); doc.setFontSize(10);
    doc.text(club+" · "+evtJourTxt(jour,true)+" · "+items.length+" attendu"+(items.length>1?"s":""),14,18);
    doc.setTextColor(30,30,30); doc.setFont("helvetica","bold"); doc.setFontSize(9);
    doc.text("Présent",14,34); doc.text("Nom",32,34); doc.text("Cat.",84,34); doc.text("Âge",98,34); doc.text("Téléphone",110,34); doc.text("Tarif",140,34); doc.text("Paiement",174,34);
    doc.setDrawColor(200); doc.line(14,36,196,36); doc.setFont("helvetica","normal");
  }
  tete();
  var y=43;
  items.slice().sort(function(a,b){ return evtNorm(a.nom).localeCompare(evtNorm(b.nom))||evtNorm(a.prenom).localeCompare(evtNorm(b.prenom)); }).forEach(function(x,i){
    if(y>278){ doc.addPage(); tete(); y=43; }
    if(i%2===0){ doc.setFillColor(245,246,248); doc.rect(13,y-5,184,8,"F"); }
    doc.setDrawColor(120); doc.rect(16,y-3.6,4.5,4.5);
    var pre=(x.present||(x.presentJ&&x.presentJ[jour]));
    if(x.presentJ&&x.presentJ[jour]){ doc.setFont("helvetica","bold"); doc.text("x",17.2,y); doc.setFont("helvetica","normal"); }
    doc.text(cut((x.nom||"").toUpperCase()+" "+(x.prenom||""),50),32,y);
    doc.text(evtCat(x),84,y);
    doc.text(typeof essaiAge==="function"?String(essaiAge(x.naissance)||"").replace("ans","").trim():"",98,y);
    doc.text(String(x.tel||""),110,y);
    doc.text(cut(x.tarifNom||"",32),140,y);
    doc.text(Number(x.montant)>0?(x.paye?"Payé":"À payer"):"Gratuit",174,y);
    y+=8;
  });
  doc.save("feuille-"+evtNorm(e.titre||"evenement").slice(0,20)+"-"+jour+".pdf");
}
function evtStat(v,l){
  return '<div style="flex:1;background:var(--bg);border-radius:var(--rs);padding:10px;text-align:center"><div style="font-size:16px;font-weight:900;color:var(--txt)">'+authEsc(String(v))+'</div><div style="font-size:10px;color:var(--mut);font-weight:700;text-transform:uppercase;letter-spacing:.4px">'+authEsc(l)+'</div></div>';
}
// Un « licencié » inscrit depuis le lien public est rapproché des joueurs du club
// (nom + prénom + date de naissance). Sinon il reste « À vérifier ».
function evtRapprocher(items){
  var players=(typeof getPlayers==="function")?getPlayers():[];
  if(!players.length) return;
  items.forEach(function(x){
    if(x.playerId||x.statut==="annule") return;
    var m=players.filter(function(p){ return evtNorm(p.nom)===evtNorm(x.nom)&&evtNorm(p.prenom)===evtNorm(x.prenom)&&(!p.naissance||p.naissance===x.naissance); });
    if(m.length===1){
      x.playerId=String(m[0].id);
      window.fbUpdateDoc(window.fbDoc(window.fbDb,"evt_inscrits",x._id),{playerId:x.playerId}).catch(function(){});
    }
  });
}
function evtEstLicTarif(x, page){
  var t=page&&page.tarifs&&page.tarifs[x.tarifIdx];
  return !!(t&&t.pour==="lic");
}
function evtListe(list, items, e, page, repeindre, departs){
  list.innerHTML="";
  if(!items.length){ list.innerHTML='<div style="color:var(--mut);padding:20px;text-align:center;font-size:13px">Pas encore d\'inscrit. Partagez le lien ou l\'affiche.</div>'; return; }
  items.forEach(function(x){
    var card=gmCard();
    if(x.statut==="annule") card.style.opacity=".5";
    var h=document.createElement("div"); h.style.cssText="display:flex;justify-content:space-between;align-items:flex-start;gap:8px";
    var g=document.createElement("div"); g.style.minWidth="0";
    var n=document.createElement("div"); n.style.cssText="font-size:14px;font-weight:800;color:var(--txt)";
    n.textContent=(x.prenom||"")+" "+(x.nom||"")+(Number(x.personnes)>0?" · 👥 "+x.personnes:"")+(typeof essaiAge==="function"&&essaiAge(x.naissance)?" · "+essaiAge(x.naissance):"");
    var d=document.createElement("div"); d.style.cssText="font-size:12px;color:var(--txt2);margin-top:2px";
    d.textContent=(x.tarifNom||"")+(evtCat(x)?" · "+evtCat(x):"")+(evtGenreTxt(x.genre)?" · "+evtGenreTxt(x.genre):"")+" · "+evtTarifTxt(x.montant)+(EVT_MODES[x.mode]?" · "+EVT_MODES[x.mode]:"")+(x.clubOrigine?" · "+x.clubOrigine:"");
    if(x.jours&&x.jours.length){ var dj=document.createElement("div"); dj.style.cssText="font-size:12px;color:var(--dkg);font-weight:700;margin-top:2px"; dj.textContent="📅 "+evtJoursTxt(x.jours,(page.jours||[]).length); g.appendChild(dj);
      if(x.joursModifLe){ var dm=document.createElement("div"); dm.style.cssText="font-size:11px;color:#B45309;font-weight:700;margin-top:2px"; dm.textContent="Jours changés par la famille"; g.appendChild(dm); } }
    var c=document.createElement("div"); c.style.cssText="font-size:11px;color:var(--mut);margin-top:2px;font-family:monospace";
    c.textContent=x._id+((x.respPrenom||x.respNom)?" · Resp. "+((x.respPrenom||"")+" "+(x.respNom||"")).trim():"")+(x.tel?" · "+x.tel:"")+(x.email?" · "+x.email:"");
    g.insertBefore(n,g.firstChild); g.insertBefore(d,n.nextSibling); g.appendChild(c);
    if(departs&&departs[x._id]){ var dd=document.createElement("div"); dd.style.cssText="font-size:12px;font-weight:700;color:var(--txt2);margin-top:2px"; dd.setAttribute("data-notr",""); dd.textContent=evtDepartTexte(departs[x._id]); g.appendChild(dd); }
    // Date de naissance impossible ou catégorie qui ne colle pas : à corriger avec la famille (bouton SMS plus bas).
    var errNaiss=(x.statut!=="annule"&&x.naissance&&!evtResa(e))?evtNaissanceVerif(x.naissance,(x.playerId||evtEstLicTarif(x,page))?"":(x.cat||"")):"";
    if(errNaiss){ var en=document.createElement("div"); en.style.cssText="font-size:12px;font-weight:700;color:var(--red);margin-top:4px"; en.textContent="⚠ "+errNaiss+" ("+x.naissance+")"; g.appendChild(en); }
    var pills=document.createElement("div"); pills.style.cssText="display:flex;flex-direction:column;gap:4px;align-items:flex-end;flex-shrink:0";
    function pill(t,bg,fg){ var p=document.createElement("span"); p.style.cssText="font-size:10px;font-weight:700;padding:3px 9px;border-radius:20px;white-space:nowrap;background:"+bg+";color:"+(fg||"#fff"); p.textContent=t; pills.appendChild(p); }
    if(x.statut==="annule") pill("Annulé","var(--bdr)","var(--mut)");
    else if(errNaiss) pill("Date à vérifier","rgba(192,57,43,.12)","var(--red)");
    if(x.statut==="annule"){}
    else if(e.type==="tournoi"){
      var qT=((e.trn&&e.trn.equipes)||[]).find(function(q){ return q.id===trnRepart(e)[x._id]; });
      pill(qT?qT.nom:"Sans équipe",qT?"var(--dkg)":"#E8670A");
    }
    else {
      if(evtResa(e)){}
      else if(x.playerId) pill("Licencié ✓","var(--ltg)");
      else if(evtEstLicTarif(x,page)) pill("À vérifier","#E8670A");
      else pill("Extérieur","var(--bdr)","var(--txt2)");
      if(Number(x.montant)>0){ if(evtPrem()||x.paye) pill(x.paye?"Payé":"À payer",x.paye?"var(--grn)":"rgba(192,57,43,.12)",x.paye?"#fff":"var(--red)"); }
      else pill("Gratuit","var(--bdr)","var(--txt2)");
    }
    var ecart=(x.statut!=="annule"&&typeof evtjEcart==="function")?evtjEcart(x):0;
    if(ecart) pill((ecart>0?"À régler : ":"À rendre : ")+evtPrix(Math.abs(ecart)),"#E8670A");
    h.appendChild(g); h.appendChild(pills); card.appendChild(h);
    if(x.statut!=="annule"){
      var r=gmRow(card);
      if(ecart&&evtPrem()) r.appendChild(gmBtn("Différence réglée","primary",function(){ evtjSolder(x,e,repeindre); }));
      if((x.jours||[]).length&&page&&typeof evtjPeut==="function"&&evtjPeut(e)) r.appendChild(gmBtn("Modifier les jours","soft",function(){ evtjModifier(x,e,page,repeindre); }));
      if(!(Number(x.montant)>0)){}
      else if(!x.paye&&!evtPrem()) r.appendChild(gmBtn("🔒 Paiement reçu","ghost",function(){ askPremiumRequis("Suivi des paiements et écriture en compta"); }));
      else if(!x.paye) r.appendChild(gmBtn("Paiement reçu","primary",function(b){ b.disabled=true; evtMarquerPaye(x,e,true).then(repeindre).catch(function(err){ b.disabled=false; askAlert("Erreur : "+((err&&err.code)||err)); }); }));
      else r.appendChild(gmBtn("Annuler le paiement","ghost",function(b){ b.disabled=true; evtMarquerPaye(x,e,false).then(repeindre).catch(function(){ b.disabled=false; }); }));
      if(!x.playerId && evtEstLicTarif(x,page)) r.appendChild(gmBtn("Relier","soft",function(){ evtRelier(x, repeindre); }));
      if(x.tel) r.appendChild(gmBtn("SMS","soft",function(){ window.location.href="sms:"+String(x.tel).replace(/[^+0-9]/g,""); }));
      if(page&&page.dossier&&typeof dosVoir==="function") r.appendChild(gmBtn("Dossier","soft",function(){ dosVoir(x,e); }));
      r.appendChild(gmBtn("Annuler","danger",function(){
        askConfirm("Annuler l'inscription de "+(x.prenom||"")+" ? La place est libérée.",{danger:true,confirmText:"Annuler l'inscription"}).then(function(ok){
          if(!ok) return;
          evtAnnuler(x,e).then(function(nb){ if(nb!=null) page.nb=nb; repeindre(); }).catch(function(err){ askAlert("Erreur : "+((err&&err.code)||err)); });
        });
      }));
    }
    list.appendChild(card);
  });
}
function evtMarquerPaye(x, e, paye){
  var maj={paye:paye};
  if(!paye&&typeof entreePayeEffacer==="function") entreePayeEffacer(x._id); // sinon la coche d'un bénévole le remettrait payé
  return window.fbUpdateDoc(window.fbDoc(window.fbDb,"evt_inscrits",x._id),maj).then(function(){
    x.paye=paye;
    if(!evtPeutCompta()) return;
    var compta=getComptabilite();
    var ref="Billet "+x._id;
    var i=compta.findIndex(function(c){return c.reference===ref;});
    if(!paye){ if(i>=0){ compta.splice(i,1); saveComptabilite(compta); } return; }
    if(!(Number(x.montant)>0)) return;
    var ligne={
      date:new Date().toISOString().slice(0,10), montant:Number(x.montant), type:"recette", categorie:"Événement",
      motif:(e.titre||eventTypeLabel(e.type))+" · "+((x.prenom||"")+" "+(x.nom||"")).trim()+((x.jours&&x.jours.length)?" ("+x.jours.length+" jour"+(x.jours.length>1?"s":"")+")":""),
      tiers:((x.prenom||"")+" "+(x.nom||"")).trim(), moyen:EVT_MODES_COMPTA[x.mode]||"Espèces", reference:ref,
      eventId:e.id||x.eventId||null
    };
    if(typeof hasPremium==="function" && !hasPremium() && i<0) ligne.horsPremium=true;
    if(i>=0) Object.assign(compta[i],ligne); else { ligne.id=Date.now().toString(); compta.push(ligne); }
    saveComptabilite(compta);
  });
}
// Annulation : le billet reste (trace), la place est rendue au compteur public.
function evtAnnuler(x, e){
  var pageRef=window.fbDoc(window.fbDb,"evt_pages",evtPageId(e.id));
  return window.fbGetDoc(pageRef).then(function(snap){
    var nb=snap.exists()?Math.max(0,(snap.data().nb||0)-(Number(x.personnes)>0?Number(x.personnes):1)):0;
    var b=window.fbWriteBatch();
    b.update(window.fbDoc(window.fbDb,"evt_inscrits",x._id),{statut:"annule"});
    if(snap.exists()){
      var maj={nb:nb, annules:((snap.data().annules||[]).filter(function(c){return c!==x._id;})).concat([x._id]).slice(-2000)};
      if(x.jours&&x.jours.length){ var nj=Object.assign({},snap.data().nbJ||{}); x.jours.forEach(function(j){ nj[j]=Math.max(0,(nj[j]||0)-1); }); maj.nbJ=nj; }
      b.update(pageRef,maj);
    }
    return b.commit().then(function(){
      x.statut="annule";
      if(x.paye) return evtMarquerPaye(x,e,false).then(function(){ return nb; });
      return nb;
    });
  });
}
function evtRelier(x, fini){
  var players=(typeof getPlayers==="function")?getPlayers():[];
  var s=gmSheet("Relier à un joueur du club");
  var q=document.createElement("input"); q.className="form-input"; q.placeholder="Rechercher un nom"; q.value=x.nom||"";
  var box=document.createElement("div"); box.style.cssText="display:flex;flex-direction:column;gap:6px;margin-top:8px";
  s.body.appendChild(q); s.body.appendChild(box);
  function peindre(){
    var t=evtNorm(q.value);
    box.innerHTML="";
    players.filter(function(p){ return !t||evtNorm(p.nom+p.prenom).indexOf(t)>=0||evtNorm(p.prenom+p.nom).indexOf(t)>=0; }).slice(0,20).forEach(function(p){
      var b=document.createElement("button"); b.type="button";
      b.style.cssText="text-align:left;padding:10px 12px;border-radius:var(--rx);border:1px solid var(--bdr);background:var(--card);color:var(--txt);font-size:13px;cursor:pointer";
      b.textContent=(p.prenom||"")+" "+(p.nom||"")+(p.cat?" · "+p.cat:"")+(p.naissance?" · "+p.naissance:"");
      b.addEventListener("click",function(){
        window.fbUpdateDoc(window.fbDoc(window.fbDb,"evt_inscrits",x._id),{playerId:String(p.id)}).then(function(){ x.playerId=String(p.id); s.modal.remove(); fini(); });
      });
      box.appendChild(b);
    });
    if(!box.children.length) box.innerHTML='<div style="font-size:12px;color:var(--mut);padding:8px">Aucun joueur trouvé : cette personne n\'est peut-être pas licenciée au club.</div>';
  }
  q.addEventListener("input",peindre); peindre();
}
function evtPartager(e){ (typeof gmLienCourtPret==="function"?gmLienCourtPret([EVT_URL_BASE+encodeURIComponent(evtPageId(e.id))]):Promise.resolve()).then(function(){ evtPartagerCorps(e); }); }
function evtPartagerCorps(e){
  var url=evtLien(e.id);
  var s=gmSheet("Lien d'inscription");
  var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  t.textContent="Partagez ce lien sur vos réseaux ou dans vos groupes : on s'inscrit sans créer de compte. Les familles du club peuvent aussi inscrire leur enfant depuis l'appli.";
  var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
  var box=document.createElement("div");
  box.style.cssText="background:var(--card);border:1.5px dashed var(--bdr);border-radius:var(--rs);padding:12px;font-size:12px;word-break:break-all;color:var(--txt);font-family:monospace";
  box.textContent=url;
  s.body.appendChild(t); s.body.appendChild(qr); s.body.appendChild(box);
  if(typeof QRCode!=="undefined"){ try{ new QRCode(qr,{text:url,width:200,height:200,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(err){} }
  else qr.style.display="none";
  var row=gmRow(s.body);
  row.appendChild(gmBtn("Partager","primary",function(){
    var txt=clubLabel()+" : "+(e.titre||eventTypeLabel(e.type))+" ("+evtDateTxt(e)+"). Inscriptions ici : "+url;
    if(navigator.share) navigator.share({title:e.titre||"Inscriptions",text:txt}).catch(function(){}); else copyToClipboard(url);
  }));
  row.appendChild(gmBtn("Copier le lien","soft",function(){ copyToClipboard(url); }));
}

// ── Inscription (écriture commune page publique / appli) ─────────────
// Une seule opération : le billet + le compteur de la page. En cas de code
// déjà pris ou d'inscription simultanée, on relit la page et on réessaie.
function evtInscrire(pid, data, essai, dossier){
  essai=essai||0;
  var pageRef=window.fbDoc(window.fbDb,"evt_pages",pid);
  return window.fbGetDoc(pageRef).then(function(snap){
    if(!snap.exists()) throw {code:"introuvable"};
    var p=snap.data();
    if(p.actif!==true) throw {code:"ferme"};
    var pers=(p.resa&&data.personnes>0)?data.personnes:1;
    var maj={nb:(p.nb||0)+pers};
    if(p.resa){ if(p.places&&(p.nb||0)+pers>p.places) throw {code:"complet",reste:Math.max(0,p.places-(p.nb||0))}; }
    else if(p.parJour){
      var js=data.jours||[], nbJ=Object.assign({},p.nbJ||{});
      if(!js.length||js.some(function(j){ return (p.jours||[]).indexOf(j)<0; })) throw {code:"jours"};
      js.forEach(function(j){ if(p.places&&(nbJ[j]||0)>=p.places) throw {code:"complet",jour:j}; nbJ[j]=(nbJ[j]||0)+1; });
      maj.nbJ=nbJ;
    } else if(p.places && (p.nb||0)>=p.places) throw {code:"complet"};
    var code=evtCode(p.type);
    var b=window.fbWriteBatch();
    b.set(window.fbDoc(window.fbDb,"evt_inscrits",code),Object.assign({},data,{at:window.fbServerTimestamp()}));
    // Dossier (photo, santé, documents, signature) : à part, lisible par le staff seul.
    if(dossier&&p.dossier) b.set(window.fbDoc(window.fbDb,"evt_dossiers",code),Object.assign({},dossier,{eventId:String(data.eventId),at:window.fbServerTimestamp()}));
    // Preuve du +1 au compteur : à part, illisible du public (le code du billet est secret).
    b.set(window.fbDoc(window.fbDb,"evt_compteurs",String(data.eventId)),{dernier:code});
    b.update(pageRef,maj);
    return b.commit().then(function(){ return {code:code,page:p}; }).catch(function(err){
      if(essai<3) return evtInscrire(pid,data,essai+1,dossier);
      throw err;
    });
  });
}
// Départ en fin de journée (stages et camps) : demandé à l'inscription, lu par le dirigeant et le responsable.
function evtDepartDemande(type){ return type==="stage"||type==="camp"; }
function evtDepartForm(host){
  var g=document.createElement("div"); g.className="form-group";
  var t=document.createElement("div"); t.className="form-label"; t.textContent="En fin de journée, le participant"; g.appendChild(t);
  var seul=null, par=document.createElement("input");
  var r=document.createElement("div"); r.style.cssText="display:flex;gap:8px"; g.appendChild(r);
  var boutons=[[true,"Rentre seul"],[false,"Est récupéré"]].map(function(o){
    var b=document.createElement("button"); b.type="button"; b.textContent=o[1];
    b.addEventListener("click",function(){ seul=o[0]; peindre(); }); r.appendChild(b); return {v:o[0],b:b};
  });
  par.className="form-input"; par.maxLength=120; par.placeholder="Par qui ? Nom et lien (mère, oncle…)"; par.style.cssText="margin-top:8px;display:none"; g.appendChild(par);
  function peindre(){
    boutons.forEach(function(x){ var on=seul===x.v;
      x.b.style.cssText="flex:1;padding:12px;border-radius:var(--rs);font-size:14px;font-weight:800;cursor:pointer;border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)");
      x.b.setAttribute("aria-pressed",on?"true":"false"); });
    par.style.display=seul===false?"block":"none";
  }
  peindre(); host.appendChild(g);
  return {lire:function(){
    if(seul===null){ askAlert("Indiquez si le participant rentre seul ou est récupéré."); return null; }
    var n=par.value.trim();
    if(!seul&&!n){ askAlert("Indiquez qui vient le chercher."); return null; }
    return {seul:seul,par:seul?"":n.slice(0,120)};
  }};
}
function evtDepartEnregistrer(code,eventId,d){
  if(!d) return;
  window.fbSetDoc(window.fbDoc(window.fbDb,"evt_depart",code),{eventId:String(eventId),seul:d.seul,par:d.par,at:window.fbServerTimestamp()})
    .catch(function(e){ console.log("départ:",(e&&e.code)||e); });
}
function evtLireDepart(eid){
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"evt_depart"),window.fbWhere("eventId","==",String(eid))))
    .then(function(sn){ var o={}; sn.forEach(function(d){ o[d.id]=d.data(); }); return o; }).catch(function(){ return {}; });
}
function evtDepartTexte(d){ return !d?"":d.seul?"Rentre seul":"Récupéré par : "+d.par; }
function evtGarderBillet(pid, billet){
  try{
    var all=JSON.parse(localStorage.getItem("gm_billets")||"{}");
    (all[pid]=all[pid]||[]).push(billet);
    localStorage.setItem("gm_billets",JSON.stringify(all));
  }catch(e){}
}
function evtMesBillets(pid){ try{ return (JSON.parse(localStorage.getItem("gm_billets")||"{}")[pid])||[]; }catch(e){ return []; } }

// Billet : code + QR (le QR porte l'adresse du billet, lue par l'écran Entrée).
function evtBilletHtml(b, p){
  return '<div style="background:var(--card);border:1px solid var(--bdr);border-radius:16px;padding:18px;text-align:center;box-shadow:0 4px 16px var(--shadow);margin-bottom:12px">'+
    '<div style="font-size:11px;font-weight:800;color:var(--mut);text-transform:uppercase;letter-spacing:1px">Billet</div>'+
    '<div style="font-size:17px;font-weight:900;color:var(--txt);margin-top:4px">'+authEsc((b.prenom||"")+" "+(b.nom||""))+'</div>'+
    '<div style="font-size:12px;color:var(--txt2);margin-top:2px">'+authEsc((p.titre||"")+" · "+evtDateTxt(p))+'</div>'+
    '<div class="evt-qr" data-code="'+authEsc(b.code)+'" style="display:flex;justify-content:center;margin:14px 0 8px"></div>'+
    '<div style="font-size:22px;font-weight:900;letter-spacing:2px;font-family:monospace;color:var(--dkg)">'+authEsc(b.code)+'</div>'+
    (b.jours&&b.jours.length?'<div style="font-size:13px;font-weight:800;color:var(--txt);margin-top:6px">📅 '+authEsc(evtJoursTxt(b.jours,(p.jours||[]).length))+'</div>':'')+
    (Number(b.personnes)>0?'<div style="font-size:14px;font-weight:900;color:var(--txt);margin-top:6px">👥 '+b.personnes+' personne'+(b.personnes>1?"s":"")+'</div>':'')+
    '<div style="font-size:12px;color:var(--txt2);margin-top:6px">'+authEsc((b.tarifNom||"")+" · "+evtTarifTxt(b.montant)+(EVT_MODES[b.mode]?" · "+EVT_MODES[b.mode]:""))+'</div>'+
  '</div>';
}
function evtDessinerQr(root, pid){
  evtBrancherGarder(root); // d'abord : sans la bibliothèque du QR code (réseau faible), les boutons du billet marchent quand même
  if(typeof QRCode==="undefined") return;
  Array.prototype.forEach.call(root.querySelectorAll(".evt-qr"),function(q){
    if(q.childNodes.length) return;
    try{ new QRCode(q,{text:"https://generalmanagerapp.fr/?billet="+encodeURIComponent(q.dataset.code)+"&evt="+encodeURIComponent(pid),width:170,height:170,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(e){}
  });
}

// ── Garder son billet : image à enregistrer + lien à s'envoyer ──────
// Le lien porte le billet lui-même (code, nom, jours, tarif) : rouvert sur
// n'importe quel téléphone, il réaffiche le billet, sans rien publier de plus.
var EVT_BILLETS_VUS={};
function evtLienBillet(b,pid){
  var q="?billet="+encodeURIComponent(b.code)+"&evt="+encodeURIComponent(pid)+
    "&n="+encodeURIComponent(((b.prenom||"")+" "+(b.nom||"")).trim().slice(0,100));
  if(b.jours&&b.jours.length) q+="&j="+encodeURIComponent(b.jours.join(","));
  if(b.tarifNom) q+="&t="+encodeURIComponent(String(b.tarifNom).slice(0,40));
  if(b.montant!=null) q+="&m="+encodeURIComponent(Number(b.montant)||0);
  if(b.mode) q+="&mo="+encodeURIComponent(b.mode);
  return "https://generalmanagerapp.fr/"+q;
}
// Billet reçu par lien (?billet=…&n=…) : on le range dans « Mes billets » de ce téléphone.
function evtBilletDepuisLien(code,pid){
  try{
    var u=new URLSearchParams(location.search), n=u.get("n");
    if(!n||!pid||!/^[A-Z0-9-]{5,14}$/.test(code)) return;
    if(evtMesBillets(pid).some(function(b){ return b.code===code; })) return;
    var mo=u.get("mo")||"";
    evtGarderBillet(pid,{
      code:code, prenom:String(n).slice(0,100), nom:"",
      jours:String(u.get("j")||"").split(",").filter(function(j){ return /^\d{4}-\d{2}-\d{2}$/.test(j); }).slice(0,60),
      tarifNom:String(u.get("t")||"").slice(0,40), montant:Number(u.get("m"))||0,
      mode:(typeof EVT_MODES!=="undefined"&&EVT_MODES[mo])?mo:""
    });
  }catch(e){}
}
function evtBoutonsBillet(b,p,pid){
  EVT_BILLETS_VUS[b.code]={b:b,p:p,pid:pid};
  function bt(act,txt,fond,coul){ return '<button data-act="'+authEsc(act)+'" style="flex:1;padding:11px 6px;border-radius:var(--rx);border:none;cursor:pointer;font-size:13px;font-weight:800;background:'+authEsc(fond)+';color:'+authEsc(coul)+'">'+authEsc(txt)+'</button>'; }
  return '<div class="evt-garder" data-code="'+authEsc(b.code)+'" style="margin:-4px 0 14px">'+
    '<div style="display:flex;gap:8px">'+
      bt("img","📥 Enregistrer l'image","var(--dkg)","#fff")+
    '</div>'+
    '<div style="display:flex;gap:8px;margin-top:8px">'+
      bt("wa","M'envoyer par WhatsApp","#25D366","#0b1630")+
      bt("sms","Par SMS","var(--bdr)","var(--txt)")+
    '</div>'+
    // Jours au choix : la famille peut les changer une fois (js/14b-jours.js).
    (typeof evtjBilletHtml==="function"&&pid?evtjBilletHtml(b,p):'')+
    // Discussion de l'événement (page /fil, sans compte) : le code du billet en est la clé.
    ((typeof EVT_CANAL_TYPES!=="undefined"&&EVT_CANAL_TYPES.indexOf(p&&p.type)>=0&&pid)
      ?'<a href="https://generalmanagerapp.fr/fil/?e='+encodeURIComponent(pid)+'&c='+encodeURIComponent(b.code)+'" target="_blank" rel="noopener" style="display:block;margin-top:8px;padding:11px 6px;border-radius:var(--rx);text-align:center;text-decoration:none;font-size:13px;font-weight:800;background:var(--card);color:var(--dkg);border:1.5px solid var(--dkg)">💬 Discussion de l\'événement</a>':'')+
    '</div>';
}
function evtBrancherGarder(root){
  Array.prototype.forEach.call(root.querySelectorAll(".evt-garder"),function(g){
    if(g.dataset.ok) return; g.dataset.ok="1";
    var y=EVT_BILLETS_VUS[g.dataset.code]; if(y&&y.pid&&typeof evtjActualiser==="function") evtjActualiser(root,y.b,y.p,y.pid);
    g.addEventListener("click",function(ev){
      var t=ev.target.closest("[data-act]"); if(!t) return;
      var x=EVT_BILLETS_VUS[g.dataset.code]; if(!x) return;
      if(t.dataset.act==="jours") return void evtjOuvrir(root,x.b,x.p,x.pid);
      var lien=evtLienBillet(x.b,x.pid);
      var msg="Mon billet pour "+(x.p.titre||"l'événement")+" ("+((x.b.prenom||"")+" "+(x.b.nom||"")).trim()+") : code "+x.b.code+". Pour réafficher le QR code : "+lien;
      if(t.dataset.act==="wa") return void gmWhatsApp(msg);
      if(t.dataset.act==="sms") return void (window.location.href="sms:?&body="+encodeURIComponent(msg));
      evtEnregistrerImage(x.b,x.p,root.querySelector('.evt-qr[data-code="'+x.b.code+'"]'));
    });
  });
}
// Image du billet fabriquée tout de suite dans le clic (sinon le partage est refusé sur téléphone).
function evtImageBillet(b,p,qrHost){
  var W=720,H=1100,cv=document.createElement("canvas"); cv.width=W; cv.height=H;
  var c=cv.getContext("2d"), rgb=(typeof clubPdfRgb==="function")?clubPdfRgb():[27,92,40];
  var coul="rgb("+rgb.join(",")+")";
  // Style 3.0 : --dkg est blanc (boutons), le billet garde la couleur du club.
  try{ var v=getComputedStyle(document.documentElement).getPropertyValue("--dkg").trim(); if(v&&!(typeof gm3Actif==="function"&&gm3Actif())) coul=v; }catch(e){}
  function lignes(txt,maxW,max){
    var mots=String(txt||"").split(/\s+/), out=[], l="";
    mots.forEach(function(m){ var t=l?l+" "+m:m; if(c.measureText(t).width>maxW&&l){ out.push(l); l=m; } else l=t; });
    if(l) out.push(l);
    if(out.length>max){ out=out.slice(0,max); out[max-1]=out[max-1].replace(/.{0,2}$/,"…"); }
    return out;
  }
  c.fillStyle="#ffffff"; c.fillRect(0,0,W,H);
  c.fillStyle=coul; c.fillRect(0,0,W,270);
  c.textAlign="center"; c.fillStyle="#ffffff";
  c.font="800 24px sans-serif"; c.fillText(lignes((p.nom||"").toUpperCase(),W-80,1)[0]||"",W/2,56);
  c.font="900 46px sans-serif"; var tl=lignes(p.titre||"",W-80,2), y=118;
  tl.forEach(function(l){ c.fillText(l,W/2,y); y+=54; });
  c.font="600 26px sans-serif"; c.fillText(lignes(evtDateTxt(p),W-80,1)[0]||"",W/2,tl.length>1?236:190);
  y=320; c.fillStyle="#334155"; c.font="600 24px sans-serif";
  if(p.lieu){ c.fillText(lignes(p.lieu,W-80,1)[0],W/2,y); y+=32; }
  if(p.adresse){ c.fillStyle="#64748b"; c.font="22px sans-serif"; c.fillText(lignes(p.adresse,W-80,1)[0],W/2,y); y+=30; }
  var src=qrHost&&(qrHost.querySelector("canvas")||qrHost.querySelector("img")), qs=380, qy=Math.max(y+20,380);
  if(src){ try{ c.imageSmoothingEnabled=false; c.drawImage(src,(W-qs)/2,qy,qs,qs); }catch(e){} }
  y=qy+qs+70;
  c.fillStyle=coul; c.font="900 60px monospace"; c.fillText(b.code,W/2,y);
  y+=58; c.fillStyle="#0b1630"; c.font="900 36px sans-serif"; c.fillText(lignes(((b.prenom||"")+" "+(b.nom||"")).trim(),W-80,1)[0]||"",W/2,y);
  c.font="700 24px sans-serif"; c.fillStyle="#334155";
  if(b.jours&&b.jours.length){ y+=40; c.fillText(lignes(evtJoursTxt(b.jours,(p.jours||[]).length),W-80,1)[0],W/2,y); }
  y+=36; c.fillText(lignes((b.tarifNom?b.tarifNom+" · ":"")+evtTarifTxt(b.montant),W-80,1)[0],W/2,y);
  c.fillStyle="#64748b"; c.font="600 22px sans-serif"; c.fillText("Présentez ce billet à l'entrée",W/2,H-40);
  return cv;
}
function evtEnregistrerImage(b,p,qrHost){
  var nomF="billet-"+b.code+".png", url, f=null;
  try{ url=evtImageBillet(b,p,qrHost).toDataURL("image/png"); }catch(e){ return askAlert("Impossible de fabriquer l'image. Faites une capture d'écran du billet."); }
  try{
    var bin=atob(url.split(",")[1]), arr=new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++) arr[i]=bin.charCodeAt(i);
    f=new File([arr],nomF,{type:"image/png"});
  }catch(e){}
  var tactile=false; try{ tactile=window.matchMedia("(pointer:coarse)").matches; }catch(e){}
  var peut=false; try{ peut=!!(f&&tactile&&navigator.share&&navigator.canShare&&navigator.canShare({files:[f]})); }catch(e){}
  function telecharger(){
    var a=document.createElement("a"); a.href=url; a.download=nomF;
    document.body.appendChild(a); a.click(); a.remove();
    showToast("Billet enregistré dans vos téléchargements");
  }
  if(peut){
    navigator.share({files:[f]}).catch(function(err){ var n=err&&err.name; if(n==="AbortError") return; telecharger(); });
    return;
  }
  telecharger();
}

// ── Page publique (?evt=clubId__eventId), sans compte ───────────────
function showEvtPublic(pid){
  pid=String(pid||"").replace(/[^a-z0-9_-]/gi,"").slice(0,140);
  if(typeof gmModePublic==="function") gmModePublic(true);
  stack=["evt"]; showScr("evt");
  var el=document.getElementById("evt-public-content"); if(!el) return;
  el.innerHTML='<div style="padding:40px 20px;text-align:center;color:var(--mut)">Chargement…</div>';
  var n=0;
  (function attendre(){
    if(!window.fbGetDoc||!window.fbDb){ if(n++<60){ setTimeout(attendre,100); return; } el.innerHTML=essaiErreur("Connexion impossible. Réessayez dans un instant."); return; }
    window.fbGetDoc(window.fbDoc(window.fbDb,"evt_pages",pid)).then(function(snap){
      if(!snap.exists()){ el.innerHTML=essaiErreur("Cet événement n'existe pas. Vérifiez le lien reçu."); return; }
      var p=snap.data();
      window.CURRENT_CLUB_ID=p.clubId;
      window.CURRENT_CLUB={id:p.clubId,name:p.nom||"",logo:(typeof p.logo==="string"&&/^data:image\//.test(p.logo))?p.logo:null,couleur:p.couleur||null,couleur2:p.couleur2||null,liens:p.liens||{}};
      if(typeof applyClubColor==="function") applyClubColor();
      try{ document.title=(p.titre||"Événement")+" · "+(p.nom||""); }catch(e){}
      rendreEvtPublic(el,p,pid);
      evtRetourPaiement(el,pid);
    }).catch(function(){ el.innerHTML=essaiErreur("Connexion impossible. Réessayez dans un instant."); });
  })();
}
function evtEntete(p){
  var places=(p.places&&!p.parJour)?evtPlacesTxt(p.places,p.nb):"";
  return '<div style="background:linear-gradient(135deg,var(--dkg),var(--ltg));color:#fff;padding:20px 18px">'+
    '<div style="display:flex;align-items:center;gap:12px">'+
      '<div style="flex-shrink:0;background:rgba(255,255,255,.95);border-radius:12px;padding:3px">'+clubLogoHtml(44)+'</div>'+
      '<div style="min-width:0;font-size:13px;font-weight:800;opacity:.9">'+authEsc(p.nom||"")+'</div>'+
    '</div>'+
    '<div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:1.2px;opacity:.85;margin-top:16px">'+authEsc(eventTypeLabel(p.type))+'</div>'+
    '<div style="font-size:24px;font-weight:900;line-height:1.15;margin-top:2px"><span data-noic>'+authEsc(p.titre||"")+'</span></div>'+
    '<div style="font-size:13px;opacity:.92;margin-top:6px">'+authEsc(evtDateTxt(p))+(p.lieu?'<br>'+authEsc(p.lieu):'')+(p.adresse?'<br><span style="opacity:.85">'+authEsc(p.adresse)+'</span>':'')+'</div>'+
    (places?'<div style="display:inline-block;margin-top:10px;padding:5px 12px;border-radius:20px;background:rgba(255,255,255,.18);font-size:12px;font-weight:800">'+authEsc(places)+'</div>':'')+
  '</div>';
}
// ── Soirée : formulaire de réservation (page publique et appli) ─────
// La famille choisit combien de places de chaque tarif ; un seul billet pour tout le monde.
function evtFormResa(host,p,o){
  o=o||{};
  var tarifs=(p.tarifs||[]).slice(0,4), modes=p.modes||[], qte=tarifs.map(function(){ return 0; }), mode=modes.length===1?modes[0]:null;
  var reste=p.places?Math.max(0,p.places-(p.nb||0)):null;
  host.innerHTML=
    '<div class="form-label" style="margin-bottom:8px">Combien de personnes ?</div><div id="rs-qte" style="display:flex;flex-direction:column;gap:8px"></div>'+
    '<div id="rs-total" style="font-size:15px;font-weight:900;color:var(--dkg);margin:10px 0 16px"></div>'+
    '<div class="form-group"><label class="form-label" for="rs-prenom">Prénom</label><input class="form-input" id="rs-prenom" maxlength="40" autocomplete="given-name"></div>'+
    '<div class="form-group"><label class="form-label" for="rs-nom">Nom de la réservation</label><input class="form-input" id="rs-nom" maxlength="60" autocomplete="family-name"></div>'+
    '<div class="form-group"><label class="form-label" for="rs-tel">Téléphone</label><input class="form-input" id="rs-tel" type="tel" maxlength="20" autocomplete="tel" placeholder="0612345678"></div>'+
    '<div class="form-group"><label class="form-label" for="rs-email">E-mail (facultatif)</label><input class="form-input" id="rs-email" type="email" inputmode="email" autocapitalize="off" maxlength="100" autocomplete="email"></div>'+
    '<div id="rs-pay-g"><div class="form-label" style="margin-bottom:8px">Paiement</div><div id="rs-modes" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px"></div></div>'+
    (o.public?'<input id="rs-hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-5000px;width:1px;height:1px;opacity:0">':'')+
    '<button id="rs-go" style="width:100%;padding:15px;border-radius:var(--rx);background:var(--dkg);color:#fff;font-size:15px;font-weight:800;border:none;cursor:pointer">Réserver</button>';
  ["prenom","nom","tel","email"].forEach(function(k){ if(o[k]) host.querySelector("#rs-"+k).value=o[k]; });
  // Nombre de réservés reçu en direct (onSnapshot de la page) : le compteur suit sans recharger.
  host.__gmMajPlaces=function(nb){ if(!p.places) return; reste=Math.max(0,p.places-(nb||0)); peindre(); };
  function total(){ var n=0, m=0; qte.forEach(function(q,i){ n+=q; m+=q*(Number(tarifs[i].prix)||0); }); return {n:n,m:Math.round(m*100)/100}; }
  function peindre(){
    var box=host.querySelector("#rs-qte"); box.innerHTML="";
    tarifs.forEach(function(t,i){
      var r=document.createElement("div"); r.style.cssText="display:flex;align-items:center;gap:10px;padding:10px 12px;border-radius:var(--rs);border:2px solid "+(qte[i]?"var(--dkg)":"var(--bdr)")+";background:var(--card)";
      r.innerHTML='<div style="flex:1;min-width:0"><div style="font-size:14px;font-weight:800;color:var(--txt)">'+authEsc(t.nom)+'</div><div style="font-size:12px;color:var(--mut);font-weight:700">'+(Number(t.prix)>0?evtPrix(t.prix)+" / personne":"Gratuit")+'</div></div>'+
        '<button type="button" data-i="'+i+'" data-d="-1" aria-label="Une place de moins" style="width:38px;height:38px;border-radius:50%;border:none;background:var(--bdr);color:var(--txt);font-size:20px;font-weight:900;cursor:pointer">−</button>'+
        '<div style="min-width:26px;text-align:center;font-size:18px;font-weight:900;color:var(--txt);font-variant-numeric:tabular-nums">'+qte[i]+'</div>'+
        '<button type="button" data-i="'+i+'" data-d="1" aria-label="Une place de plus" style="width:38px;height:38px;border-radius:50%;border:none;background:var(--dkg);color:#fff;font-size:20px;font-weight:900;cursor:pointer">+</button>';
      box.appendChild(r);
    });
    var T=total();
    // Places restantes : ce qui reste après cette réservation, mis à jour en direct (autres réservations).
    var apres=reste!=null?Math.max(0,reste-T.n):null;
    host.querySelector("#rs-total").textContent=T.n?(T.n+" personne"+(T.n>1?"s":"")+" · "+(T.m>0?evtPrix(T.m):"Gratuit")+(apres!=null?" · "+(apres===0?"plus aucune place après vous":apres+" place"+(apres>1?"s":"")+" restante"+(apres>1?"s":"")):"")):"Ajoutez au moins une personne"+(reste!=null?" ("+reste+" place"+(reste>1?"s":"")+" restante"+(reste>1?"s":"")+")":"")+".";
    host.querySelector("#rs-pay-g").style.display=T.m>0?"block":"none";
    var mb=host.querySelector("#rs-modes"); mb.innerHTML="";
    modes.forEach(function(m){
      var b=document.createElement("button"); b.type="button"; var on=mode===m;
      b.style.cssText="padding:9px 14px;border-radius:20px;font-size:13px;font-weight:700;cursor:pointer;border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)");
      b.textContent=EVT_MODES[m]+(m==="helloasso"?" (en ligne)":""); b.addEventListener("click",function(){ mode=m; peindre(); }); mb.appendChild(b);
    });
  }
  host.querySelector("#rs-qte").addEventListener("click",function(ev){
    var b=ev.target.closest("[data-i]"); if(!b) return;
    var i=parseInt(b.dataset.i,10), d=parseInt(b.dataset.d,10), T=total();
    if(d>0&&(qte[i]>=EVT_RESA_MAX||T.n>=40)) return;
    if(d>0&&reste!=null&&T.n>=reste) return askAlert(reste?"Il ne reste que "+reste+" place"+(reste>1?"s":"")+".":"C'est complet.");
    qte[i]=Math.max(0,qte[i]+d); peindre();
  });
  peindre();
  host.querySelector("#rs-go").addEventListener("click",function(){
    var btn=this, hp=host.querySelector("#rs-hp");
    if(hp&&hp.value){ if(o.robot) o.robot(); return; }
    var v=function(k){ return String((host.querySelector("#rs-"+k)||{}).value||"").trim(); };
    var T=total(), tel=v("tel").replace(/[\s.\-()]/g,""), mail=v("email").slice(0,100);
    if(!T.n) return askAlert("Ajoutez au moins une personne.");
    if(!v("prenom")) return askAlert("Indiquez le prénom.");
    if(!v("nom")) return askAlert("Indiquez le nom de la réservation.");
    if(!/^[+]?[0-9]{9,15}$/.test(tel)) return askAlert("Numéro de téléphone invalide.");
    if(mail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return askAlert("Adresse e-mail invalide.");
    if(T.m>0&&!mode) return askAlert("Choisissez le mode de paiement.");
    var q={}, compo=[], premier=-1;
    qte.forEach(function(n,i){ if(n>0){ q[String(i)]=n; compo.push(n+" "+tarifs[i].nom); if(premier<0) premier=i; } });
    var data={eventId:String(p.eventId), prenom:v("prenom").slice(0,40), nom:v("nom").slice(0,60), tel:tel,
      tarifIdx:premier, tarifNom:compo.join(", ").slice(0,40), qte:q, personnes:T.n, montant:T.m,
      mode:T.m>0?mode:"gratuit", statut:"inscrit", paye:false, present:false, source:o.public?"public":"app"};
    if(mail) data.email=mail;
    if(o.auteurUid) data.auteurUid=o.auteurUid;
    if(o.envoyer) o.envoyer(data,btn);
  });
}
function rendreEvtPublic(el,p,pid){
  var auj=new Date().toISOString().slice(0,10);
  var mes=evtMesBillets(pid), annules=p.annules||[];
  var mesHtml=mes.length?'<div style="padding:16px 16px 0"><div class="form-label" style="margin-bottom:8px">Mes billets</div>'+mes.map(function(b){
    if(annules.indexOf(b.code)>=0) return '<div style="background:var(--card);border:1px solid var(--bdr);border-radius:16px;padding:16px;text-align:center;margin-bottom:12px;opacity:.75">'+
      '<div style="font-size:15px;font-weight:900;color:var(--txt)">'+authEsc((b.prenom||"")+" "+(b.nom||""))+'</div>'+
      '<div style="font-size:13px;font-weight:800;color:var(--red);margin-top:6px">Inscription annulée par le club</div>'+
      '<div style="font-size:12px;color:var(--mut);margin-top:4px">Ce billet n\'est plus valable. Contactez le club pour toute question.</div></div>';
    return evtBilletHtml(b,p)+evtBoutonsBillet(b,p,pid);
  }).join("")+'</div>':'';
  var ferme=p.actif!==true||(p.limite&&p.limite<auj)||((p.dateFin||p.date||auj)<auj);
  var complet=evtComplet(p);
  if(ferme||complet){
    el.innerHTML=evtEntete(p)+mesHtml+essaiErreur(complet?(p.attente&&!ferme?"C'est complet.":"C'est complet ! Contactez le club pour la liste d'attente."):"Les inscriptions sont fermées.")+(complet&&!ferme&&p.attente?'<div id="evt-attente" style="padding:0 16px 16px"></div>':'')+'<div style="padding:0 16px 24px">'+clubLiensHtml()+'</div>';
    var att=el.querySelector("#evt-attente"); if(att) evtAttenteForm(att,p);
    evtDessinerQr(el,pid); return;
  }
  if(p.resa){
    el.innerHTML=evtEntete(p)+mesHtml+'<div style="padding:16px 16px 40px">'+
      evtProgrammeHtml(p)+
      '<div id="evt-resa"></div>'+
      '<div style="font-size:11px;color:var(--mut);line-height:1.45;margin-top:10px">Vos coordonnées servent uniquement au club pour organiser l\'événement. Elles ne sont ni publiées ni transmises.</div>'+
      '<div style="margin-top:24px">'+clubLiensHtml()+'</div></div>';
    evtDessinerQr(el,pid);
    evtFormResa(el.querySelector("#evt-resa"),p,{public:true,robot:function(){ el.innerHTML=evtEntete(p)+essaiMerci(""); },envoyer:function(data,btn){
      btn.disabled=true; btn.textContent="Réservation…";
      evtInscrire(pid,data).then(function(r){
        var billet=Object.assign({code:r.code},data);
        evtGarderBillet(pid,billet);
        p.nb=(r.page.nb||0)+data.personnes;
        evtConfirmation(el,p,pid,billet);
      }).catch(function(err){
        btn.disabled=false; btn.textContent="Réserver";
        var c=err&&err.code;
        if(c==="complet") askAlert(err.reste?"Il ne reste que "+err.reste+" place"+(err.reste>1?"s":"")+".":"Désolé, c'est complet.");
        else if(c==="ferme") askAlert("Les réservations viennent de fermer.");
        else askAlert("La réservation n'a pas fonctionné. Réessayez, ou contactez directement le club.");
      });
    }});
    evtPlacesEnDirect(el.querySelector("#evt-resa"),pid);
    return;
  }
  var tarifs=p.tarifs||[], modes=p.modes||[];
  var tIdx=tarifs.length===1?0:null, mode=modes.length===1?modes[0]:null;
  var sel=(p.parJour?(p.jours||[]).filter(function(j){ return !(p.places>0&&((p.nbJ||{})[j]||0)>=p.places); }):[]), nJ=(p.jours||[]).length;
  function montantCourant(){ if(tIdx==null) return null; return p.parJour?evtMontant(tarifs[tIdx],sel,nJ):(Number(tarifs[tIdx].prix)||0); }
  el.innerHTML=evtEntete(p)+mesHtml+
    '<div style="padding:16px 16px 40px">'+
      evtProgrammeHtml(p)+
      '<div class="form-label" style="margin-bottom:8px">Tarif</div><div id="evt-tarifs" style="display:flex;flex-direction:column;gap:8px;margin-bottom:14px"></div>'+
      (p.parJour?'<div class="form-label" style="margin-bottom:8px">Jours choisis</div><div id="evt-jours" style="margin-bottom:4px"></div><div id="evt-total" style="font-size:15px;font-weight:900;color:var(--dkg);margin:4px 0 16px"></div>':'')+
      '<div class="form-group"><label class="form-label" for="evt-prenom">Prénom du participant</label><input class="form-input" id="evt-prenom" maxlength="40" autocomplete="off"></div>'+
      '<div class="form-group"><label class="form-label" for="evt-nom">Nom</label><input class="form-input" id="evt-nom" maxlength="60" autocomplete="off"></div>'+
      '<div class="form-group"><label class="form-label" for="evt-naiss">Date de naissance</label><input class="form-input" id="evt-naiss" type="date"></div>'+
      (p.genre?'<div class="form-group"><div class="form-label">Fille ou garçon</div><div id="evt-genre" style="display:flex;gap:8px"><button type="button" data-g="F" style="flex:1">Fille</button><button type="button" data-g="M" style="flex:1">Garçon</button></div></div>':'')+
      '<div id="evt-club-g"><div class="form-group"><label class="form-label" for="evt-cat">Catégorie</label><select class="form-select" id="evt-cat">'+EVT_CATS.map(function(c){ return '<option value="'+authEsc(c)+'">'+authEsc(c)+'</option>'; }).join("")+'</select><div style="font-size:11px;color:var(--mut);margin-top:4px">Calculée d\'après la date de naissance, modifiable.</div></div>'+
        '<div class="form-group"><label class="form-label" for="evt-club">Club actuel (facultatif)</label><input class="form-input" id="evt-club" maxlength="60" autocomplete="off"></div></div>'+
      (p.type==="stage"?'<div class="form-group"><label class="form-label" for="evt-rprenom">Prénom du responsable (parent si mineur)</label><input class="form-input" id="evt-rprenom" maxlength="40" autocomplete="given-name"></div>'+
        '<div class="form-group"><label class="form-label" for="evt-rnom">Nom du responsable</label><input class="form-input" id="evt-rnom" maxlength="60" autocomplete="family-name"></div>':'')+
      '<div class="form-group"><label class="form-label" for="evt-tel">Téléphone (parent si mineur)</label><input class="form-input" id="evt-tel" type="tel" maxlength="20" autocomplete="tel" placeholder="0612345678"></div>'+
      '<div class="form-group"><label class="form-label" for="evt-email">E-mail (facultatif)</label><input class="form-input" id="evt-email" type="email" inputmode="email" autocapitalize="off" maxlength="100" autocomplete="email" placeholder="mail@gmail.com"></div>'+
      '<div id="evt-depart"></div>'+
      '<div id="evt-dossier"></div>'+
      '<div id="evt-reglement"></div>'+
      '<div id="evt-pay-g"><div class="form-label" style="margin-bottom:8px">Paiement</div><div id="evt-modes" style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:16px"></div></div>'+
      '<input id="evt-hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-5000px;width:1px;height:1px;opacity:0">'+
      '<button id="evt-envoyer" style="width:100%;padding:15px;border-radius:var(--rx);background:var(--dkg);color:#fff;font-size:15px;font-weight:800;border:none;cursor:pointer">M\'inscrire</button>'+
      '<div style="font-size:11px;color:var(--mut);line-height:1.45;margin-top:10px">Vos coordonnées servent uniquement au club pour organiser l\'événement. Elles ne sont ni publiées ni transmises.</div>'+
      '<div style="margin-top:24px">'+clubLiensHtml()+'</div>'+
    '</div>';
  evtDessinerQr(el,pid);
  var tBox=document.getElementById("evt-tarifs"), mBox=document.getElementById("evt-modes");
  function choixBtn(on){ return "text-align:left;padding:12px 14px;border-radius:var(--rs);cursor:pointer;border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"color-mix(in srgb, var(--dkg) 8%, var(--card))":"var(--card)")+";color:var(--txt)"; }
  function peindre(){
    tBox.innerHTML="";
    tarifs.forEach(function(t,i){
      var b=document.createElement("button"); b.type="button"; b.style.cssText=choixBtn(tIdx===i)+";display:flex;justify-content:space-between;align-items:center;gap:10px";
      var g=document.createElement("div");
      var n=document.createElement("div"); n.style.cssText="font-size:14px;font-weight:800"; n.textContent=(tIdx===i?"✓ ":"")+t.nom; g.appendChild(n);
      if(t.pour==="lic"){ var h=document.createElement("div"); h.style.cssText="font-size:11px;color:var(--mut);margin-top:2px"; h.textContent="Réservé aux licenciés du club (vérifié par le club)"; g.appendChild(h); }
      var pr=document.createElement("div"); pr.style.cssText="font-size:16px;font-weight:900;color:var(--dkg);white-space:nowrap;text-align:right"; pr.textContent=t.prix?evtPrix(t.prix)+(p.parJour?" / jour":""):"Gratuit";
      if(p.parJour&&Number(t.forfait)>0){ var fo=document.createElement("div"); fo.style.cssText="font-size:11px;font-weight:700;color:var(--mut)"; fo.textContent="forfait "+evtPrix(t.forfait); pr.appendChild(fo); }
      b.appendChild(g); b.appendChild(pr);
      b.addEventListener("click",function(){ tIdx=i; peindre(); });
      tBox.appendChild(b);
    });
    var mc=montantCourant();
    var pg=document.getElementById("evt-pay-g"); if(pg) pg.style.display=(tIdx!=null&&!(mc>0))?"none":"block";
    var tt=document.getElementById("evt-total"); if(tt) tt.textContent=tIdx==null?"Choisissez d'abord un tarif":evtTotalTxt(tarifs[tIdx],sel,nJ);
    var cg=document.getElementById("evt-club-g"); if(cg) cg.style.display=(tIdx!=null&&tarifs[tIdx].pour==="lic")?"none":"block";
    mBox.innerHTML="";
    modes.forEach(function(m){
      var on=mode===m;
      var b=document.createElement("button"); b.type="button";
      b.style.cssText="padding:9px 14px;border-radius:20px;font-size:13px;font-weight:700;cursor:pointer;border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)");
      b.textContent=EVT_MODES[m]+(m==="helloasso"?" (en ligne)":"");
      b.addEventListener("click",function(){ mode=m; peindre(); });
      mBox.appendChild(b);
    });
  }
  peindre();
  (function(){
    var na=document.getElementById("evt-naiss"), ca=document.getElementById("evt-cat"), manuel=false;
    ca.addEventListener("change",function(){ manuel=true; });
    na.addEventListener("input",function(){
      if(manuel||typeof categorieFromNaissance!=="function") return;
      var c=categorieFromNaissance(na.value); if(c==="U17") c="U18";
      if(c&&EVT_CATS.indexOf(c)>=0) ca.value=c;
    });
  })();
  if(p.parJour) evtSelecteurJours(document.getElementById("evt-jours"),p,sel,peindre);
  var genre="";
  (function(){
    var gb=document.getElementById("evt-genre"); if(!gb) return;
    function peindreG(){ gb.querySelectorAll("button").forEach(function(b){ var on=b.getAttribute("data-g")===genre;
      b.style.cssText="flex:1;padding:12px;border-radius:var(--rs);font-size:14px;font-weight:800;cursor:pointer;border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)");
      b.setAttribute("aria-pressed",on?"true":"false"); }); }
    gb.addEventListener("click",function(ev){ var b=ev.target.closest("button[data-g]"); if(!b) return; genre=b.getAttribute("data-g"); peindreG(); });
    peindreG();
  })();
  var dep=evtDepartDemande(p.type)?evtDepartForm(document.getElementById("evt-depart")):null;
  var dos=(p.dossier&&typeof dosFormPublic==="function")?dosFormPublic(document.getElementById("evt-dossier"),p):null;
  var reg=p.reglement?evtReglementPublic(document.getElementById("evt-reglement"),p.reglement,p.reglementImgs):null;
  document.getElementById("evt-envoyer").addEventListener("click",function(){
    var btn=this;
    if(document.getElementById("evt-hp").value){ el.innerHTML=evtEntete(p)+essaiMerci(""); return; }
    var v=function(id){ return String((document.getElementById(id)||{}).value||"").trim(); };
    var tel=v("evt-tel").replace(/[\s.\-()]/g,"");
    if(tIdx==null) return askAlert("Choisissez un tarif.");
    if(!v("evt-prenom")) return askAlert("Indiquez le prénom.");
    if(!v("evt-nom")) return askAlert("Indiquez le nom.");
    var errN=evtNaissanceVerif(v("evt-naiss"),(tIdx!=null&&tarifs[tIdx]&&tarifs[tIdx].pour==="lic")?"":v("evt-cat"));
    if(errN) return askAlert(errN);
    if(p.genre&&!genre) return askAlert("Indiquez fille ou garçon.");
    if(reg&&!reg.ok()) return askAlert("Cochez la case pour accepter le règlement.");
    if(p.type==="stage"&&(!v("evt-rprenom")||!v("evt-rnom"))) return askAlert("Indiquez le prénom et le nom du responsable.");
    if(!/^[+]?[0-9]{9,15}$/.test(tel)) return askAlert("Numéro de téléphone invalide.");
    var mail=v("evt-email").slice(0,100);
    if(mail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) return askAlert("Adresse e-mail invalide.");
    var t=tarifs[tIdx];
    if(p.parJour&&!sel.length) return askAlert("Choisissez au moins un jour.");
    var montant=montantCourant();
    var gratuit=!(montant>0);
    if(!gratuit && !mode) return askAlert("Choisissez le mode de paiement.");
    var data={
      eventId:String(p.eventId), prenom:v("evt-prenom").slice(0,40), nom:v("evt-nom").slice(0,60), naissance:v("evt-naiss"), tel:tel,
      clubOrigine:t.pour==="lic"?"":v("evt-club").slice(0,60), tarifIdx:tIdx, tarifNom:String(t.nom||"").slice(0,40), montant:montant,
      mode:gratuit?"gratuit":mode, statut:"inscrit", paye:false, present:false, source:"public"
    };
    if(p.parJour) data.jours=sel.slice().sort();
    if(p.genre) data.genre=genre;
    if(reg) data.reglementOk=true;
    if(mail) data.email=mail;
    if(p.type==="stage"){ data.respPrenom=v("evt-rprenom").slice(0,40); data.respNom=v("evt-rnom").slice(0,60); }
    if(t.pour!=="lic") data.cat=String((document.getElementById("evt-cat")||{}).value||"").slice(0,12);
    var dossier=null;
    if(dos){ dossier=dos.lire(data); if(!dossier) return; }
    var depart=null; if(dep){ depart=dep.lire(); if(!depart) return; }
    btn.disabled=true; btn.textContent="Inscription…";
    evtInscrire(pid,data,0,dossier).then(function(r){
      evtDepartEnregistrer(r.code,data.eventId,depart);
      var billet=Object.assign({code:r.code},data);
      evtGarderBillet(pid,billet);
      p.nb=(r.page.nb||0)+1;
      if(p.parJour){ p.nbJ=Object.assign({},r.page.nbJ||{}); (data.jours||[]).forEach(function(j){ p.nbJ[j]=(p.nbJ[j]||0)+1; }); }
      evtConfirmation(el,p,pid,billet);
    }).catch(function(err){
      btn.disabled=false; btn.textContent="M'inscrire";
      var c=err&&err.code;
      if(c==="complet") askAlert(err.jour?"Désolé, "+evtJourTxt(err.jour,true)+" est complet. Choisissez un autre jour.":"Désolé, c'est complet.");
      else if(c==="jours") askAlert("Les jours ont changé : rechargez la page.");
      else if(c==="ferme") askAlert("Les inscriptions viennent de fermer.");
      else askAlert("L'inscription n'a pas fonctionné. Réessayez, ou contactez directement le club.");
    });
  });
}
// Paiement en ligne avec la clé HelloAsso du club (fonction evtPaiement) : le billet passe « payé » tout seul.
// Club sans clé : on garde le lien HelloAsso saisi sur l'événement (à marquer reçu à la main).
var EVT_PAIE_URL="https://europe-west1-asmb-app.cloudfunctions.net/evtPaiement";
function evtPaieAppel(action,pid,code){
  return fetch(EVT_PAIE_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:action,pid:pid,code:code})})
    .then(function(r){ return r.json(); });
}
function evtBoutonPayer(hote,pid,code,montant,lien){
  if(!hote) return;
  var style="display:block;text-align:center;width:100%;box-sizing:border-box;padding:15px;border:none;border-radius:var(--rx);background:#49D38A;color:#0b1630;font-size:15px;font-weight:900;text-decoration:none;cursor:pointer;margin-bottom:10px";
  var b=document.createElement("button"); b.type="button"; b.style.cssText=style;
  b.textContent="Payer "+evtPrix(montant)+" sur HelloAsso";
  b.addEventListener("click",function(){
    b.disabled=true;
    evtPaieAppel("payer",pid,code).then(function(r){
      if(r.url&&/^https:\/\/([a-z0-9-]+\.)*helloasso(-sandbox)?\.com\//i.test(r.url)){ window.location.href=r.url; return; }
      if(r.etat==="paye"){ b.textContent="✓ Paiement confirmé"; return; }
      throw new Error(r.erreur||"");
    }).catch(function(){
      b.disabled=false;
      if(lien) window.open(gmUrl(lien),"_blank","noopener");
      else askAlert("Le paiement en ligne n'est pas disponible pour le moment. Réessayez plus tard ou réglez sur place.");
    });
  });
  hote.appendChild(b);
}
// Retour de HelloAsso (?paie=code) : l'état est relu chez HelloAsso par le serveur.
function evtRetourPaiement(el,pid){
  var code="";
  try{ code=new URLSearchParams(location.search).get("paie")||""; }catch(e){}
  if(!/^[A-Za-z0-9]{6,40}$/.test(code)) return;
  var m=document.createElement("div"); m.setAttribute("role","status");
  m.style.cssText="margin:12px 16px 0;padding:12px;border-radius:var(--rs);background:var(--bdr);color:var(--txt);font-size:13px;font-weight:800;text-align:center";
  m.textContent="Vérification du paiement…"; el.insertBefore(m,el.firstChild);
  evtPaieAppel("verifier",pid,code).then(function(r){
    m.textContent=r.etat==="paye"?"✓ Paiement confirmé":"Paiement pas encore confirmé. Il sera vérifié automatiquement.";
  }).catch(function(){ m.textContent="Paiement pas encore confirmé. Il sera vérifié automatiquement."; });
}
function evtConfirmation(el,p,pid,b){
  var enLigne=b.mode==="helloasso"&&Number(b.montant)>0&&!b.paye;
  var pay=enLigne?'<div id="evt-payer"></div>'
    :(Number(b.montant)>0?'<div style="font-size:13px;color:var(--txt2);text-align:center;margin-bottom:10px">À régler sur place : '+authEsc(evtPrix(b.montant))+' ('+authEsc(EVT_MODES[b.mode]||"")+')</div>':'');
  el.innerHTML=evtEntete(p)+
    '<div style="padding:18px 16px 40px">'+
      '<div style="text-align:center;font-size:18px;font-weight:900;color:var(--txt);margin-bottom:4px">✅ '+(p.resa?"Réservation enregistrée":"Inscription enregistrée")+'</div>'+
      '<div style="text-align:center;font-size:13px;color:var(--mut);line-height:1.5;margin-bottom:14px">Gardez ce billet : il sera scanné à l\'entrée. Enregistrez l\'image ou envoyez-vous le lien.</div>'+
      (p.type==="stage"?'<div style="font-size:13px;line-height:1.5;color:var(--txt);text-align:center;font-weight:700;margin-bottom:14px">Conservez le code : avec l\'année de naissance, il ouvre la fiche d\'évaluation de votre enfant.</div>':'')+
      (typeof evtjProposable==="function"&&evtjProposable(b,p)?'<div style="background:rgba(232,103,10,.12);border-radius:var(--rs);padding:11px 13px;margin-bottom:14px;font-size:13px;line-height:1.5;color:var(--txt);text-align:center"><b>Un empêchement ?</b> Vous pourrez changer vos jours <b>une seule fois</b>, avec le bouton sous le billet, même après la fermeture des inscriptions.</div>':'')+
      evtBilletHtml(b,p)+evtBoutonsBillet(b,p,pid)+pay+
      '<button id="evt-autre" style="width:100%;padding:13px;border-radius:var(--rx);background:var(--bdr);color:var(--txt);font-size:14px;font-weight:700;border:none;cursor:pointer">'+(p.resa?"Faire une autre réservation":"Inscrire une autre personne")+'</button>'+
    '</div>';
  evtDessinerQr(el,pid);
  if(enLigne) evtBoutonPayer(document.getElementById("evt-payer"),pid,b.code,b.montant,p.helloasso);
  document.getElementById("evt-autre").addEventListener("click",function(){ rendreEvtPublic(el,p,pid); window.scrollTo(0,0); });
  window.scrollTo(0,0);
}

// ── Parents : inscrire son enfant depuis l'appli ────────────────────
function evtCartesParent(){
  var evs=getVisibleEvents().filter(function(e){ return EVT_TYPES_INSCR.indexOf(e.type)>=0 && evtOuvertes(e); });
  var enfants=typeof famEnfants==="function"?famEnfants():[];
  if(famProfil()==="parent"&&enfants.length) evs=evs.filter(function(e){ return evtResa(e)||evtConcerne(e,enfants); });
  if(!evs.length) return null;
  evs.sort(function(a,b){return a.date>b.date?1:-1;});
  var wrap=document.createElement("div"); wrap.style.marginBottom="12px";
  var t=document.createElement("div"); t.style.cssText="font-size:11px;font-weight:800;color:var(--mut);text-transform:uppercase;letter-spacing:.6px;margin:0 2px 8px";
  t.textContent="Inscriptions ouvertes"; t.className="ins-titre";
  wrap.appendChild(t);
  evs.forEach(function(e){
    var d=document.createElement("div"); d.className="event-card"; d.style.borderLeft="4px solid "+eventTypeColor(e.type);
    var resa=evtResa(e);
    var lic=resa?null:((e.inscr.tarifs||[]).find(function(x){return x.pour==="lic";})||(e.inscr.tarifs||[])[0]);
    d.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px"><span style="font-size:10px;font-weight:700;padding:3px 9px;border-radius:20px;color:#fff;background:'+eventTypeColor(e.type)+'">'+authEsc(eventTypeLabel(e.type))+'</span><span style="font-size:11px;color:var(--mut)">'+authEsc(evtDateTxt(e))+'</span></div>'+
      '<div style="font-size:14px;font-weight:800;color:var(--txt)"><span data-noic>'+authEsc(e.titre||"")+'</span></div>'+
      (e.lieu?'<div style="font-size:11px;color:var(--mut);margin-top:2px">📍 <span data-noic>'+authEsc(e.lieu)+'</span></div>':'')+
      (lic?'<div style="font-size:12px;color:var(--dkg);font-weight:800;margin-top:4px">'+authEsc(lic.nom+" : "+(lic.prix?evtPrix(lic.prix)+(e.inscr.parJour?" / jour":""):"gratuit")+((e.inscr.parJour&&Number(lic.forfait)>0)?" · forfait "+evtPrix(lic.forfait):""))+'</div>':'')+
      (e.inscr.parJour?'<div style="font-size:11px;color:var(--mut);margin-top:2px">Choisissez les jours qui vous intéressent</div>':'')+
      (resa?'<div style="font-size:12px;color:var(--dkg);font-weight:800;margin-top:4px">'+authEsc((e.inscr.tarifs||[]).map(function(t){ return t.nom+" : "+(t.prix?evtPrix(t.prix):"gratuit"); }).join(" · "))+'</div>':'');
    var b=document.createElement("button");
    b.style.cssText="margin-top:10px;width:100%;padding:11px;border-radius:var(--rx);background:var(--dkg);color:#fff;font-size:13px;font-weight:800;border:none;cursor:pointer";
    b.textContent=resa?"Réserver":"Inscrire mon enfant";
    b.addEventListener("click",function(){ if(resa) evtReserverApp(e); else evtInscrireEnfant(e); });
    d.appendChild(b);
    wrap.appendChild(d);
  });
  return wrap;
}
// Soirée réservée depuis l'appli (parent, coach…) : même formulaire que la page publique.
// Places restantes en direct pendant que le formulaire est ouvert (autres réservations).
function evtPlacesEnDirect(host,pageId){
  if(!window.fbOnSnapshot||!window.fbDoc) return;
  var stop=null;
  try{
    stop=window.fbOnSnapshot(window.fbDoc(window.fbDb,"evt_pages",pageId),function(d){
      if(!document.body.contains(host)){ if(stop) stop(); return; }
      if(d&&d.exists()&&host.__gmMajPlaces) host.__gmMajPlaces((d.data()||{}).nb);
    },function(){});
  }catch(e){}
}
function evtReserverApp(e){
  var pageId=evtPageId(e.id), s=gmSheet(e.titre||eventTypeLabel(e.type)), ins=e.inscr||{};
  var info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);margin-bottom:8px"; info.textContent=evtDateTxt(e)+(e.lieu?" · "+e.lieu:"");
  s.body.appendChild(info);
  if(ins.programme){ var pg=document.createElement("div"); pg.style.cssText="font-size:12px;color:var(--txt2);line-height:1.5;white-space:pre-line;margin-bottom:10px"; pg.textContent=ins.programme; s.body.appendChild(pg); }
  var host=document.createElement("div"); s.body.appendChild(host);
  host.innerHTML='<div style="color:var(--mut);font-size:12px;padding:10px 0">Chargement…</div>';
  var u=window.ASMB_USER||{}, mail=String(u.email||"");
  window.fbGetDoc(window.fbDoc(window.fbDb,"evt_pages",pageId)).then(function(sn){
    var p=sn.exists()?sn.data():Object.assign({eventId:String(e.id),nb:0},ins);
    evtFormResa(host,p,{prenom:String(u.prenom||"").slice(0,40),nom:String(u.nom||"").slice(0,60),tel:String(u.phone||localStorage.getItem("asmb_phone")||"").replace(/[\s.\-()]/g,""),email:(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)&&mail.indexOf("@joueur.")<0)?mail:"",
      auteurUid:u.uid||(window.fbAuth&&window.fbAuth.currentUser&&window.fbAuth.currentUser.uid)||"",
      envoyer:function(data,btn){
        btn.disabled=true;
        evtInscrire(pageId,data).then(function(r){
          var billet=Object.assign({code:r.code},data);
          evtGarderBillet(pageId,billet);
          s.body.innerHTML=evtBilletHtml(billet,Object.assign({},r.page))+evtBoutonsBillet(billet,Object.assign({},r.page),pageId)+
            ((data.mode!=="helloasso"&&Number(data.montant)>0)?'<div style="font-size:13px;color:var(--txt2);text-align:center">À régler sur place : '+authEsc(evtPrix(data.montant))+'</div>':'');
          evtDessinerQr(s.body,pageId);
          if(data.mode==="helloasso"&&Number(data.montant)>0) evtBoutonPayer(s.body,pageId,billet.code,data.montant,ins.helloasso);
        }).catch(function(err){
          btn.disabled=false; var c=err&&err.code;
          askAlert(c==="complet"?(err.reste?"Il ne reste que "+err.reste+" place"+(err.reste>1?"s":"")+".":"Désolé, c'est complet."):c==="ferme"?"Les réservations sont fermées.":"La réservation n'a pas fonctionné. Réessayez dans un instant.");
        });
      }});
    evtPlacesEnDirect(host,pageId);
  }).catch(function(){ host.innerHTML='<div style="color:var(--red);font-size:12px">Connexion impossible. Réessayez.</div>'; });
}
function evtInscrireEnfant(e, choisi){
  var enfants=(typeof mesEnfants==="function")?mesEnfants():[];
  var fiches=window.MES_FICHES||{};
  var tarifs=e.inscr.tarifs||[], modes=e.inscr.modes||[];
  var tIdx=tarifs.findIndex(function(x){return x.pour==="lic";}); if(tIdx<0) tIdx=0;
  var mode=modes.length===1?modes[0]:null, pid=null;
  // Date de naissance déjà connue du club (fiche rattachée, ou fiche joueur) : rien à redemander.
  function ficheDe(id){
    var a=fiches[id]||{}; if(/^\d{4}-\d{2}-\d{2}$/.test(a.naissance||"")) return a;
    var p=(typeof getPlayers==="function"?getPlayers():[]).filter(function(x){ return String(x.id)===String(id); })[0];
    return p?Object.assign({},a,{prenom:a.prenom||p.prenom,nom:a.nom||p.nom,naissance:p.naissance||"",genre:a.genre||p.genre||""}):a;
  }
  var demG=evtGenreDemande(e), genreChoisi="";
  var parJour=!!e.inscr.parJour, pageJ={jours:evtJoursPlage(e.date,e.dateFin),places:e.inscr.places||0,nbJ:{}}, sel=pageJ.jours.slice();
  function montantCourant(){ return parJour?evtMontant(tarifs[tIdx],sel,pageJ.jours.length):(Number(tarifs[tIdx].prix)||0); }
  var s=gmSheet(e.titre||eventTypeLabel(e.type));
  if(!enfants.length){
    var v=document.createElement("div"); v.style.cssText="font-size:13px;color:var(--txt2);line-height:1.5";
    v.textContent="Aucun enfant n'est relié à votre compte. Demandez au club de rattacher votre numéro à la fiche de votre enfant, ou utilisez le lien d'inscription du club.";
    s.body.appendChild(v); return;
  }
  if(enfants.length===1) pid=String(enfants[0].id);
  if(choisi) pid=String(choisi);
  var info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);margin-bottom:8px";
  info.textContent=evtDateTxt(e)+(e.lieu?" · "+e.lieu:"");
  s.body.appendChild(info);
  // Complet à l'ouverture (ou pendant la saisie) : la famille le voit et peut s'inscrire sur la liste d'attente.
  function montrerComplet(p){
    while(info.nextSibling) s.body.removeChild(info.nextSibling);
    var m=document.createElement("div"); m.style.cssText="font-size:15px;font-weight:900;color:var(--red);margin:8px 0";
    m.textContent=p.attente?"C'est complet.":"C'est complet ! Contactez le club pour la liste d'attente."; s.body.appendChild(m);
    if(!p.attente) return;
    var choix=document.createElement("div"); choix.style.cssText="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px"; s.body.appendChild(choix);
    var zone=document.createElement("div"); s.body.appendChild(zone);
    function formulaire(k){
      zone.innerHTML="";
      var f=k?ficheDe(String(k.id)):{}, u=window.ASMB_USER||{};
      evtAttenteForm(zone,p,{prenom:k?f.prenom||k.prenom:"",nom:k?f.nom||k.nom:"",tel:String(u.phone||f.respTel||"").replace(/[\s.\-()]/g,"")});
    }
    if(enfants.length>1) enfants.forEach(function(k){
      var b=gmBtn("","soft",function(){ formulaire(k); }); b.textContent=k.prenom||k.nom||""; b.setAttribute("data-notr",""); choix.appendChild(b);
    });
    formulaire(enfants.filter(function(k){ return String(k.id)===pid; })[0]);
  }
  function verifierComplet(){
    return window.fbGetDoc(window.fbDoc(window.fbDb,"evt_pages",evtPageId(e.id))).then(function(sn){
      if(!sn.exists()||!evtComplet(sn.data())) return false;
      montrerComplet(sn.data()); return true;
    }).catch(function(){ return false; });
  }
  if(e.inscr.programme){ var pg=document.createElement("div"); pg.style.cssText="font-size:12px;color:var(--txt2);line-height:1.5;white-space:pre-line;margin-bottom:6px"; pg.textContent=e.inscr.programme; s.body.appendChild(pg); }
  gmSection(s.body,"Qui participe ?");
  var eBox=document.createElement("div"); eBox.style.cssText="display:flex;flex-wrap:wrap;gap:8px"; s.body.appendChild(eBox);
  var naissG=document.createElement("div"); naissG.className="form-group"; naissG.style.cssText="margin-top:8px;display:none";
  naissG.innerHTML='<label class="form-label" for="evt-p-naiss">Date de naissance</label><input class="form-input" id="evt-p-naiss" type="date">';
  s.body.appendChild(naissG);
  var genreG=document.createElement("div"); genreG.style.cssText="margin-top:8px;display:none;gap:8px"; s.body.appendChild(genreG);
  gmSection(s.body,"Tarif");
  var tBox=document.createElement("div"); tBox.style.cssText="display:flex;flex-direction:column;gap:6px"; s.body.appendChild(tBox);
  var jSec=document.createElement("div"); jSec.style.display=parJour?"block":"none"; s.body.appendChild(jSec);
  gmSection(jSec,"Jours choisis");
  var jBox=document.createElement("div"); jSec.appendChild(jBox);
  var jTot=document.createElement("div"); jTot.style.cssText="font-size:15px;font-weight:900;color:var(--dkg);margin-top:6px"; jSec.appendChild(jTot);
  var payG=document.createElement("div"); s.body.appendChild(payG);
  gmSection(payG,"Paiement");
  var mBox=document.createElement("div"); mBox.style.cssText="display:flex;flex-wrap:wrap;gap:8px"; payG.appendChild(mBox);
  function chip(on){ return "padding:9px 14px;border-radius:20px;font-size:13px;font-weight:700;cursor:pointer;border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)"); }
  function peindre(){
    eBox.innerHTML="";
    enfants.forEach(function(k){
      var b=document.createElement("button"); b.type="button"; b.style.cssText=chip(pid===String(k.id)); b.textContent=k.prenom||k.nom||"Enfant";
      b.addEventListener("click",function(){ pid=String(k.id); peindre(); }); eBox.appendChild(b);
    });
    var f=pid?ficheDe(pid):{};
    naissG.style.display=(pid&&!/^\d{4}-\d{2}-\d{2}$/.test(f.naissance||""))?"block":"none";
    var gConnu=f.genre==="F"||f.genre==="M";
    genreG.style.display=(demG&&pid&&!gConnu)?"flex":"none"; genreG.innerHTML="";
    if(demG&&pid&&!gConnu) [["F","Fille"],["M","Garçon"]].forEach(function(o){
      var b=document.createElement("button"); b.type="button"; b.style.cssText=chip(genreChoisi===o[0])+";flex:1"; b.textContent=o[1];
      b.addEventListener("click",function(){ genreChoisi=o[0]; peindre(); }); genreG.appendChild(b);
    });
    tBox.innerHTML="";
    tarifs.forEach(function(t,i){
      var b=document.createElement("button"); b.type="button"; b.style.cssText=chip(tIdx===i)+";border-radius:var(--rx);text-align:left;display:flex;justify-content:space-between";
      var a=document.createElement("span"); a.textContent=t.nom; var c=document.createElement("span"); c.textContent=t.prix?evtPrix(t.prix)+(parJour?" / jour":""):"Gratuit";
      b.appendChild(a); b.appendChild(c); b.addEventListener("click",function(){ tIdx=i; peindre(); }); tBox.appendChild(b);
    });
    payG.style.display=(tarifs[tIdx]&&montantCourant()>0)?"block":"none";
    if(parJour) jTot.textContent=evtTotalTxt(tarifs[tIdx],sel,pageJ.jours.length);
    mBox.innerHTML="";
    modes.forEach(function(m){
      var b=document.createElement("button"); b.type="button"; b.style.cssText=chip(mode===m); b.textContent=EVT_MODES[m];
      b.addEventListener("click",function(){ mode=m; peindre(); }); mBox.appendChild(b);
    });
  }
  peindre();
  if(parJour){
    evtSelecteurJours(jBox,pageJ,sel,peindre);
    // Places restantes par jour : lues sur la page publique
    window.fbGetDoc(window.fbDoc(window.fbDb,"evt_pages",evtPageId(e.id))).then(function(sn){
      if(!sn.exists()) return;
      var d=sn.data(); pageJ.nbJ=d.nbJ||{}; if(d.jours&&d.jours.length) pageJ.jours=d.jours; pageJ.places=d.places||0;
      sel.length=0; pageJ.jours.forEach(function(j){ if(!(pageJ.places>0&&(pageJ.nbJ[j]||0)>=pageJ.places)) sel.push(j); });
      evtSelecteurJours(jBox,pageJ,sel,peindre); peindre();
    }).catch(function(){});
  }
  var go=gmBtn("Valider l'inscription","primary",function(btn){
    if(!pid) return askAlert("Choisissez l'enfant.");
    if(parJour&&!sel.length) return askAlert("Choisissez au moins un jour.");
    var gratuit=!(montantCourant()>0);
    if(!gratuit && !mode) return askAlert("Choisissez le mode de paiement.");
    var k=enfants.find(function(x){return String(x.id)===pid;})||{};
    var f=ficheDe(pid);
    var naiss=/^\d{4}-\d{2}-\d{2}$/.test(f.naissance||"")?f.naissance:String((document.getElementById("evt-p-naiss")||{}).value||"");
    // Seulement une date tapée ici : une date déjà dans la fiche du club n'est pas modifiable depuis ce formulaire.
    var errN=/^\d{4}-\d{2}-\d{2}$/.test(f.naissance||"")?"":evtNaissanceVerif(naiss,String(f.cat||k.cat||""));
    if(errN) return askAlert(errN);
    var gEnf=(f.genre==="F"||f.genre==="M")?f.genre:genreChoisi;
    if(demG&&!gEnf) return askAlert("Indiquez fille ou garçon.");
    var u=window.ASMB_USER||{};
    var tel=String(u.phone||f.respTel||"").replace(/[\s.\-()]/g,"");
    if(!/^[+]?[0-9]{9,15}$/.test(tel)) return askAlert("Ajoutez votre numéro de téléphone dans vos paramètres.");
    var t=tarifs[tIdx];
    var data={
      eventId:String(e.id), prenom:String(f.prenom||k.prenom||"").slice(0,40), nom:String(f.nom||k.nom||"").slice(0,60), naissance:naiss, tel:tel,
      clubOrigine:"", tarifIdx:tIdx, tarifNom:String(t.nom||"").slice(0,40), montant:montantCourant(), mode:gratuit?"gratuit":mode,
      statut:"inscrit", paye:false, present:false, playerId:pid, auteurUid:(window.ASMB_USER&&window.ASMB_USER.uid)||(window.fbAuth&&window.fbAuth.currentUser&&window.fbAuth.currentUser.uid)||"", source:"app"
    };
    if(parJour) data.jours=sel.slice().sort();
    if(demG) data.genre=gEnf;
    var catEnf=String(f.cat||k.cat||"").slice(0,12); if(catEnf) data.cat=catEnf;
    var mailCpt=String(u.email||"").slice(0,100); if(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mailCpt)&&mailCpt.indexOf("@joueur.")<0) data.email=mailCpt;
    if(!data.prenom||!data.nom) return askAlert("Nom ou prénom manquant sur la fiche de l'enfant : contactez le club.");
    var depart=null; if(dep){ depart=dep.lire(); if(!depart) return; }
    btn.disabled=true;
    var pageId=evtPageId(e.id);
    evtInscrire(pageId,data).then(function(r){
      evtDepartEnregistrer(r.code,data.eventId,depart);
      var billet=Object.assign({code:r.code},data);
      evtGarderBillet(pageId,billet);
      if(typeof famDemandeTraitee==="function") famDemandeTraitee(pid,e.id);
      s.body.innerHTML=evtBilletHtml(billet,Object.assign({},r.page))+evtBoutonsBillet(billet,Object.assign({},r.page),pageId)+
        ((mode!=="helloasso"&&Number(data.montant)>0)?'<div style="font-size:13px;color:var(--txt2);text-align:center">À régler sur place : '+authEsc(evtPrix(data.montant))+'</div>':'');
      if(mode==="helloasso"&&Number(data.montant)>0) evtBoutonPayer(s.body,pageId,billet.code,data.montant,e.inscr.helloasso);
      evtDessinerQr(s.body,pageId);
    }).catch(function(err){
      btn.disabled=false;
      var c=err&&err.code;
      var dire=function(){ askAlert(c==="complet"?(err.jour?"Désolé, "+evtJourTxt(err.jour,true)+" est complet.":"Désolé, c'est complet."):c==="jours"?"Les jours ont changé : fermez et rouvrez l'inscription.":c==="ferme"?"Les inscriptions sont fermées.":"L'inscription n'a pas fonctionné. Réessayez dans un instant."); };
      if(c==="complet") verifierComplet().then(function(plein){ if(!plein) dire(); }); else dire();
    });
  });
  go.style.cssText+=";width:100%;padding:14px;border-radius:var(--rx);font-size:14px;margin-top:16px";
  var dep=null; if(evtDepartDemande(e.type)){ var hd=document.createElement("div"); hd.style.marginTop="14px"; s.body.appendChild(hd); dep=evtDepartForm(hd); }
  s.body.appendChild(go);
  verifierComplet();
}

// ── Liste d'attente (réglage de l'inscription) : le public s'y inscrit, le dirigeant la lit ──
function evtAttenteForm(host,p,pre){
  var c=gmCard(); host.appendChild(c);
  var t=document.createElement("div"); t.style.cssText="font-size:14px;font-weight:900;color:var(--txt);margin-bottom:8px"; t.textContent="Liste d'attente"; c.appendChild(t);
  function champ(ph,type,max){ var i=document.createElement("input"); i.className="form-input"; i.type=type; i.maxLength=max; i.placeholder=ph; i.setAttribute("aria-label",ph); i.style.marginBottom="8px"; c.appendChild(i); return i; }
  var iP=champ("Prénom du participant","text",40), iN=champ("Nom","text",60), iT=champ("Téléphone (parent si mineur)","tel",20);
  if(pre){ iP.value=pre.prenom||""; iN.value=pre.nom||""; iT.value=pre.tel||""; }
  gmRow(c).appendChild(gmBtn("M'inscrire sur la liste","primary",function(b){
    var d={eventId:String(p.eventId),prenom:iP.value.trim(),nom:iN.value.trim(),tel:iT.value.replace(/[\s.\-]/g,""),at:window.fbServerTimestamp()};
    if(!d.prenom||!d.nom||!/^\+?\d{9,15}$/.test(d.tel)) return askAlert("Indiquez le prénom, le nom et un numéro de téléphone.");
    b.disabled=true;
    window.fbAddDoc(window.fbCollection(window.fbDb,"evt_attente"),d).then(function(){
      c.innerHTML=""; var ok=document.createElement("div"); ok.style.cssText="font-size:14px;font-weight:800;color:var(--txt)"; ok.textContent="Vous êtes sur la liste d'attente. Le club vous appellera si une place se libère."; c.appendChild(ok);
    }).catch(function(){ b.disabled=false; askAlert("L'inscription n'a pas fonctionné. Réessayez dans un instant."); });
  }));
}
function evtAttenteListe(head,e){
  if(!evtEstDirigeant()||window.GM_DEMO||!window.fbQuery) return;
  var box=document.createElement("div"); head.appendChild(box);
  window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"evt_attente"),window.fbWhere("eventId","==",String(e.id)))).then(function(sn){
    var l=[]; sn.forEach(function(d){ var v=d.data(); v._id=d.id; l.push(v); });
    if(!l.length) return;
    l.sort(function(a,b){ return ((a.at&&a.at.seconds)||0)-((b.at&&b.at.seconds)||0); });
    var t=document.createElement("div"); t.style.cssText="font-size:13px;font-weight:900;color:var(--txt);margin-top:10px"; t.textContent=gmT("Liste d'attente")+" ("+l.length+")"; t.setAttribute("data-notr",""); box.appendChild(t);
    l.forEach(function(x){
      var r=document.createElement("div"); r.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--bdr)";
      var n=document.createElement("a"); n.href="tel:"+String(x.tel||"").replace(/[^0-9+]/g,""); n.style.cssText="font-size:13px;font-weight:700;color:var(--txt)"; n.setAttribute("data-notr",""); n.textContent=x.prenom+" "+x.nom+" · "+x.tel; r.appendChild(n);
      r.appendChild(gmBtn("Retirer","soft",function(){ window.fbDeleteDoc(window.fbDoc(window.fbDb,"evt_attente",x._id)).then(function(){ r.remove(); }); }));
      box.appendChild(r);
    });
  }).catch(function(err){ console.warn("attente",err); });
}
// ── Absents du jour : un clic prévient les parents (fonction prevenirAbsents) ──
var EVT_ABSENTS_URL="https://europe-west1-asmb-app.cloudfunctions.net/prevenirAbsents";
function evtAbsentsDuJour(e,items,jour){
  if(jour<String(e.date||"")||jour>String(e.dateFin||e.date||"")) return [];
  var parJour=!!(e.inscr&&e.inscr.parJour), unSeul=!e.dateFin||e.dateFin===e.date;
  return items.filter(function(x){ return x.statut!=="annule"&&(!parJour||(x.jours||[]).indexOf(jour)>=0)&&!(x.presentJ&&x.presentJ[jour])&&!(unSeul&&x.present); });
}
function evtAbsentsBouton(head,e,items){
  if((e.type!=="stage"&&e.type!=="camp")||!evtAccesEntrees(e)) return;
  var n=evtAbsentsDuJour(e,items,new Date().toLocaleDateString("fr-CA")).length;
  if(!n) return;
  var r=gmRow(head);
  r.appendChild(gmBtn(gmT("Prévenir les parents des absents")+" ("+n+")","soft",function(b){
    askConfirm("Envoyer un message aux parents des enfants pas encore pointés aujourd'hui ?").then(function(oui){
      if(!oui) return;
      var u=window.fbAuth&&window.fbAuth.currentUser;
      if(!u||window.GM_DEMO) return askAlert("En démo, rien n'est envoyé.");
      b.disabled=true;
      u.getIdToken().then(function(j){
        return fetch(EVT_ABSENTS_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+j},body:JSON.stringify({clubId:window.CURRENT_CLUB_ID,eventId:String(e.id)})});
      }).then(function(rep){ return rep.json().then(function(d){ if(!rep.ok) throw d; return d; }); }).then(function(d){
        askAlert(gmT("Messages envoyés :")+" "+d.envoyes+(d.sansAppli.length?"\n"+gmT("Pas sur l'appli, à appeler :")+" "+d.sansAppli.join(", "):""));
        b.disabled=false;
      }).catch(function(){ b.disabled=false; askAlert("L'envoi n'a pas fonctionné. Réessayez."); });
    });
  }));
}
