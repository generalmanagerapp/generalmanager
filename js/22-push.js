/* ===== 22-push.js — Notifications push (Firebase Cloud Messaging) =====
   Chaîne : navigateur s'abonne (FCM, via getToken) → l'adresse (« jeton ») de CET appareil est rangée dans
   clubs/{clubId}/push_subscriptions/{uid}.appareils.{id appareil} : téléphone et ordinateur reçoivent tous les deux →
   functions/index.js envoie à tous les appareils des destinataires, sans rien demander à l'expéditeur.
   Un jeton meurt (téléphone longtemps éteint, données effacées…) : le serveur retire l'appareil ; à l'ouverture
   suivante l'appli voit qu'il manque et prend une adresse NEUVE (sinon Firebase redonne la même, morte, pendant des jours).
   Quand ça ne peut pas marcher (bloqué, coupé, erreur), un bandeau rouge le dit : jamais de panne silencieuse.
*/

// Clé VAPID "Web Push certificate" du projet Firebase — PAS une clé qu'on
// génère soi-même : Firebase Console → ⚙️ Paramètres du projet → Cloud
// Messaging → onglet "Web configuration" → "Générer une paire de clés".
// À remplacer une fois générée (voir PUSH_SETUP.md).
var GM_FCM_VAPID_KEY = "BN47W4jilNVt6DpQF25IlUsIbgduMQFjO84WEN2LGbdjUY1uRaun3wpRzuuh2U6TUNCXDdx398W9LA1zX1zP9B0";

// iPhone/iPad : les notifications n'existent que si l'appli est installée sur
// l'écran d'accueil (iOS 16.4+). Dans Safari « normal », on explique comment faire.
function pushIosAInstaller(){
  var ua=navigator.userAgent||"";
  var ios=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
  if(!ios) return false;
  var installee=window.navigator.standalone===true||(window.matchMedia&&window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches);
  return !installee;
}
try{ if(pushIosAInstaller()) document.documentElement.classList.add("gm-ios-web"); }catch(e){}

function pushTutoIphone(){
  var modal=document.createElement("div");
  modal.className="alert-modal";
  modal.style.cssText="position:fixed;inset:0;background:rgba(10,20,12,.55);z-index:500;display:flex;align-items:center;justify-content:center;padding:20px;overflow:auto";
  var box=document.createElement("div");
  box.style.cssText="background:#fff;border-radius:18px;padding:20px 18px 16px;width:100%;max-width:360px;box-shadow:0 10px 30px rgba(0,0,0,.25)";
  box.addEventListener("click",function(e){ e.stopPropagation(); });
  box.innerHTML='<div style="font-size:16px;font-weight:800;color:var(--txt);text-align:center;margin-bottom:4px">📲 Installer l\'appli sur ton iPhone</div>'+
    '<div style="font-size:12px;color:var(--txt2);text-align:center;line-height:1.45;margin-bottom:14px">Sur iPhone, les notifications ne marchent que si l\'appli est sur ton écran d\'accueil. 30 secondes :</div>'+
    '<ol class="ios-tuto">'+
    '<li>Ouvre cette page dans <b>Safari</b> (pas dans WhatsApp, Instagram ou un autre navigateur).</li>'+
    '<li>Touche le bouton <b>Partager</b> : le carré avec une flèche vers le haut, en bas de l\'écran.</li>'+
    '<li>Fais défiler le menu et touche <b>Sur l\'écran d\'accueil</b>.</li>'+
    '<li>Touche <b>Ajouter</b> en haut à droite.</li>'+
    '<li>Ferme Safari et ouvre l\'appli <b>depuis l\'icône</b> sur ton écran d\'accueil.</li>'+
    '<li>Va dans <b>Paramètres › Notifications</b> et touche <b>Autoriser</b>.</li>'+
    '</ol>'+
    '<div style="font-size:11px;color:var(--mut);margin:10px 0 14px;line-height:1.4">Il faut iOS 16.4 ou plus récent. Si « Sur l\'écran d\'accueil » n\'apparaît pas, mets à jour ton iPhone.</div>';
  var ok=document.createElement("button");
  ok.textContent="J'ai compris";
  ok.style.cssText="width:100%;padding:12px;border-radius:12px;font-size:14px;font-weight:700;border:none;color:#fff;cursor:pointer;background:var(--dkg)";
  function fin(){ modal.remove(); }
  ok.addEventListener("click",fin); modal.addEventListener("click",fin);
  box.appendChild(ok); modal.appendChild(box); document.body.appendChild(modal);
}

function pushSupported(){
  return "serviceWorker" in navigator && "Notification" in window && !!window.fbMsgGetToken;
}

// État affiché dans Paramètres (bouton "Activer les notifications").
function pushStatus(){
  if(!("Notification" in window)) return "unsupported";
  return Notification.permission; // "granted"|"denied"|"default"
}
// Vraiment actives sur cet appareil : autorisées par le téléphone ET pas coupées dans l'appli.
function pushActif(){ return pushStatus()==="granted"&&!localStorage.getItem("gm_push_off"); }

// Identifiant de l'appareil (au hasard, sans rapport avec la personne) : une ligne par téléphone / ordinateur.
function pushAppareil(){
  var id=localStorage.getItem("gm_appareil");
  if(!/^[a-z0-9]{8,32}$/.test(id||"")){
    id=Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(12)),function(o){ return (o%36).toString(36); }).join("");
    localStorage.setItem("gm_appareil",id);
  }
  return id;
}
function pushNomAppareil(){
  var ua=navigator.userAgent||"";
  return /Android/i.test(ua)?"Android":/iPhone|iPad/i.test(ua)?"iPhone":/Windows/i.test(ua)?"Windows":/Mac/i.test(ua)?"Mac":"Autre";
}
// Canaux en sourdine, rangés sur la ligne de cet appareil.
function pushMuets(muets){ var o={}; o[pushAppareil()]={muets:muets}; return o; }
function pushDelai(p,ms,quoi){
  return Promise.race([p,new Promise(function(ok,non){ setTimeout(function(){ non(new Error(quoi)); },ms); })]);
}
// Faut-il une adresse neuve ? Oui si le serveur a retiré celle de cet appareil (jeton mort), ou si l'autorisation existe
// sans aucun abonnement connu. Non au tout premier abonnement, ni juste après un changement de club.
function pushFautNeuve(fiche,appareil,jeton,marque,cle,premier){
  var a=((fiche&&fiche.appareils)||{})[appareil];
  if((a&&a.token===jeton)||(fiche&&fiche.token===jeton)) return false;
  if(premier) return false;
  return !marque||(marque.cle===cle&&marque.token===jeton);
}
var pushFile=Promise.resolve();
// Un seul enregistrement à la fois (accueil du club et Plateforme peuvent le demander ensemble).
function pushEnregistrer(premier){
  var p=pushFile.then(function(){ return pushEnregistrerVrai(premier); });
  pushFile=p.catch(function(){});
  return p;
}
async function pushEnregistrerVrai(premier){
  var uid=window.ASMB_USER.uid, club=window.CURRENT_CLUB_ID, id=pushAppareil(), cle=uid+"|"+club, marque=null;
  var pf=typeof isSuperAdmin==="function"&&isSuperAdmin()&&!window.SUPPORT_MODE;
  try{ marque=JSON.parse(localStorage.getItem("gm_push_marque")||"null"); }catch(e){}
  var reg=await pushDelai(navigator.serviceWorker.ready,15000,"service worker absent");
  var ref=window.fbDoc(window.fbDb,"push_subscriptions",uid);
  var snap=await window.fbGetDoc(ref), fiche=(snap&&snap.exists&&snap.exists()&&snap.data())||null;
  var jeton=await pushDelai(window.fbMsgGetToken(reg,GM_FCM_VAPID_KEY),30000,"Google ne répond pas");
  if(!jeton) throw new Error("aucune adresse reçue de Google");
  if(pushFautNeuve(fiche,id,jeton,marque,cle,premier)){
    await window.fbMsgDeleteToken().catch(function(){});
    jeton=await pushDelai(window.fbMsgGetToken(reg,GM_FCM_VAPID_KEY),30000,"Google ne répond pas");
    if(!jeton) throw new Error("aucune adresse reçue de Google");
  }
  var ligne={}; ligne[id]={token:jeton,langue:window.GM_LANG||"fr",nom:pushNomAppareil(),maj:Date.now(),
    muets:(typeof getMutedChannels==="function"?getMutedChannels():[])};   // canaux en sourdine : pas de push
  await window.fbSetDoc(ref,{uid:uid,langue:window.GM_LANG||"fr",copieDe:null,appareils:ligne,updatedAt:window.fbServerTimestamp()},{merge:true});
  localStorage.setItem("gm_push_marque",JSON.stringify({cle:cle,token:jeton}));
  // Alertes Plateforme (super admin) : même adresse, tenue à jour en même temps.
  if(pf) await window.fbSetDoc(window.fbDoc(window.fbDb,"plateforme_push",uid),{uid:uid,appareils:ligne,ua:(navigator.userAgent||"").slice(0,200),updatedAt:window.fbServerTimestamp()},{merge:true}).catch(function(e){ console.log("plateforme_push:",e); });
  window.GM_PUSH_OK=Date.now();
  pushBandeau();
  return jeton;
}
// Cet appareil seulement ne reçoit plus rien ; les autres continuent.
async function pushRetirer(){
  var l={}; l[pushAppareil()]={token:"",maj:Date.now()};
  await window.fbSetDoc(window.fbDoc(window.fbDb,"push_subscriptions",window.ASMB_USER.uid),{appareils:l},{merge:true});
}

// Bandeau rouge : les notifications ne peuvent pas arriver sur cet appareil. La croix le range 7 jours (30 si la
// personne les a coupées elle-même, 1 si elles n'ont jamais été autorisées).
function pushBandeau(erreur){
  var b=document.getElementById("push-banner"); if(!b) return;
  var cas="", vu=0;
  if(window.ASMB_USER&&window.CURRENT_CLUB_ID&&!window.SUPPORT_MODE&&localStorage.getItem("gm_ordi_partage")!=="1"){
    if(pushStatus()==="denied") cas="bloque";
    else if((pushStatus()==="default"&&pushSupported())||pushIosAInstaller()) cas="jamais";   // réinstallée, ou « Plus tard »
    else if(pushStatus()==="granted"&&localStorage.getItem("gm_push_off")) cas="coupe";
    else if(pushStatus()==="granted"&&erreur) cas="erreur";
  }
  try{ vu=parseInt(localStorage.getItem("gm_push_bandeau_"+cas)||"0",10)||0; }catch(e){}
  if(!cas||Date.now()-vu<({coupe:30,jamais:1}[cas]||7)*86400000){ b.style.display="none"; return; }
  b.innerHTML="";
  var t=document.createElement("span"); t.textContent=cas==="jamais"?"Notifications pas activées sur cet appareil : vous ne recevez rien.":cas==="bloque"?"Notifications bloquées sur cet appareil : vous ne recevez rien.":cas==="coupe"?"Notifications coupées sur cet appareil : vous ne recevez rien.":"Les notifications ne marchent pas sur cet appareil.";
  var r=document.createElement("button"); r.type="button"; r.textContent=cas==="jamais"?"Activer":cas==="coupe"?"Réactiver":"Réparer";
  r.style.cssText="padding:7px 16px;border-radius:20px;border:none;background:#fff;color:#8f1d14;font-size:12.5px;font-weight:800;cursor:pointer";
  r.addEventListener("click",function(){ if(cas==="bloque") pushAideBloque(); else enablePushNotifications(); });
  var x=document.createElement("button"); x.type="button"; x.textContent="✕"; x.setAttribute("aria-label","Fermer");
  x.style.cssText="border:none;background:none;color:#fff;font-size:15px;padding:6px;cursor:pointer";
  x.addEventListener("click",function(){ localStorage.setItem("gm_push_bandeau_"+cas,String(Date.now())); b.style.display="none"; });
  b.appendChild(t); b.appendChild(r); b.appendChild(x); b.style.display="flex";
}
function pushAideBloque(){
  askAlert("Sur le téléphone : Réglages › Applications › General Manager (ou votre navigateur) › Notifications › Autoriser. Fermez puis rouvrez l'appli.",{title:"Débloquer les notifications"});
}

async function enablePushNotifications(){
  if(pushIosAInstaller()){ pushTutoIphone(); return; }
  if(GM_FCM_VAPID_KEY.indexOf("REMPLACER")>=0){ askAlert("Notifications pas encore configurées côté serveur."); return; }
  if(!("serviceWorker" in navigator) || !("Notification" in window)){ askAlert("Les notifications ne sont pas disponibles sur cet appareil/navigateur."); return; }
  if(!window.CURRENT_CLUB_ID || !window.ASMB_USER){ askAlert("Connexion en cours, réessayez dans un instant."); return; }
  try{
    var dejaOk=pushStatus()==="granted";
    var perm=await Notification.requestPermission();
    if(perm!=="granted"){ if(perm==="denied") pushAideBloque(); else showToast("Notifications non activées."); pushBandeau(); return; }
    if(!window.fbMsgGetToken){ askAlert("Notifications non supportées sur ce navigateur."); return; }
    try{ localStorage.removeItem("gm_push_off"); }catch(e){}
    await pushEnregistrer(!dejaOk);
    showToast("Notifications activées ✓");
    refreshPushButton();
  }catch(e){
    console.log("enablePushNotifications:",e);
    askAlert("Impossible d'activer les notifications : "+((e&&e.message)||e));
  }
}

async function disablePushNotifications(){
  if(!window.ASMB_USER) return;
  try{
    if(window.fbMsgDeleteToken) await window.fbMsgDeleteToken().catch(function(){});
    try{ localStorage.setItem("gm_push_off","1"); localStorage.removeItem("gm_push_marque"); localStorage.setItem("gm_push_bandeau_coupe",String(Date.now())); }catch(e){}
    await pushRetirer().catch(function(){});
    showToast("Notifications désactivées");
    refreshPushButton();
  }catch(e){ console.log("disablePushNotifications:",e); }
}

// ── Abonnement du club : automatique, sans que la personne ait à le chercher ──
// Cas réel : la permission du navigateur est déjà accordée (autre alerte, autre
// compte) mais aucun abonnement n'existe pour CE club, donc aucun message ne
// part. À chaque ouverture, si la permission est accordée et que la personne
// n'a pas désactivé volontairement, on (ré)enregistre l'appareil. Sinon, une
// seule invitation à activer, jamais répétée plus d'une fois par semaine.
async function pushAutoClub(){
  if(!window.ASMB_USER||!window.CURRENT_CLUB_ID||window.SUPPORT_MODE||window.GM_DEMO) return true;
  if(GM_FCM_VAPID_KEY.indexOf("REMPLACER")>=0||localStorage.getItem("gm_ordi_partage")==="1") return true; // ordinateur partagé : jamais d'office
  if(localStorage.getItem("gm_push_off")){ pushBandeau(); return true; }
  var st=pushStatus();
  if(st==="granted"){
    // Firebase pas encore prêt (réseau lent) : on réessaie, au lieu d'abandonner jusqu'à la prochaine ouverture.
    if(!pushSupported()) return false;
    try{ await pushEnregistrer(false); refreshPushButton(); return true; }
    catch(e){ console.log("pushAutoClub:",e); window.GM_PUSH_ERREUR=String((e&&(e.code||e.message))||e); return false; }
  }
  if(st==="denied"){ pushBandeau(); return true; }
  if((st==="default"&&pushSupported())||pushIosAInstaller()){
    var vu=parseInt(localStorage.getItem("gm_push_invite")||"0",10);
    if(Date.now()-vu<7*24*3600*1000){ pushBandeau(); return true; }
    localStorage.setItem("gm_push_invite",String(Date.now()));
    pushInviter();
    return true;
  }
  return st!=="default";
}
// Au démarrage : 5 essais (tout de suite, puis 5 s, 20 s, 1 min, 5 min). Si rien ne passe avec du réseau, bandeau rouge et
// erreur envoyée à la Plateforme. Ensuite, vérification au retour dans l'appli (toutes les 6 h au plus) et au retour du réseau.
var pushMinuterie=null;
function pushDemarrer(n){
  n=n||0; clearTimeout(pushMinuterie);
  return pushAutoClub().then(function(ok){
    if(ok) return;
    if(n>=2&&navigator.onLine!==false&&pushStatus()==="granted") pushBandeau(true);
    var att=[5000,20000,60000,300000][n];
    if(att) pushMinuterie=setTimeout(function(){ pushDemarrer(n+1); },att);
    else if(pushStatus()==="granted"&&navigator.onLine!==false&&window.gmSignalerErreur) gmSignalerErreur(window.GM_PUSH_ERREUR||"fcm-absent","notifications");
  }).catch(function(e){ console.log("pushDemarrer:",e); });
}
function pushRevoir(){
  if(document.visibilityState!=="visible"||!window.ASMB_USER||Date.now()-(window.GM_PUSH_OK||0)<6*3600000||pushStatus()!=="granted") return;
  if(Date.now()-(window.__pushVu||0)<60000) return;
  window.__pushVu=Date.now(); pushDemarrer();
}
document.addEventListener("visibilitychange",pushRevoir);
window.addEventListener("online",pushRevoir);
function pushInviter(){
  var modal=document.createElement("div");
  modal.className="alert-modal";
  modal.style.cssText="position:fixed;inset:0;background:rgba(10,20,12,.55);z-index:500;display:flex;align-items:center;justify-content:center;padding:20px";
  var box=document.createElement("div");
  box.style.cssText="background:#fff;border-radius:18px;padding:20px 18px 16px;width:100%;max-width:340px;box-shadow:0 10px 30px rgba(0,0,0,.25);text-align:center";
  box.innerHTML='<div style="font-size:16px;font-weight:800;color:var(--txt);margin-bottom:6px">Reçois les messages du club</div>'+
    '<div style="font-size:12.5px;color:var(--txt2);line-height:1.45;margin-bottom:14px">Active les notifications pour être prévenu d\'un nouveau message, même quand ton téléphone est verrouillé.</div>';
  var ok=document.createElement("button");
  ok.textContent="Activer les notifications";
  ok.style.cssText="width:100%;padding:12px;border-radius:12px;font-size:14px;font-weight:700;border:none;color:#fff;cursor:pointer;background:var(--dkg)";
  var non=document.createElement("button");
  non.textContent="Plus tard";
  non.style.cssText="width:100%;margin-top:6px;padding:10px;background:none;border:none;color:var(--mut);font-size:12px;font-weight:700;cursor:pointer";
  ok.addEventListener("click",function(){ modal.remove(); enablePushNotifications(); });
  non.addEventListener("click",function(){ modal.remove(); pushBandeau(); });
  box.appendChild(ok); box.appendChild(non); modal.appendChild(box); document.body.appendChild(modal);
}

// Repeint le bouton là où il est affiché (voir buildParametres).
function refreshPushButton(){
  var btn=document.getElementById("push-toggle-btn");
  if(!btn) return;
  var st=pushStatus();
  if(pushActif()){
    btn.disabled=false;
    btn.textContent="🔕 Désactiver les notifications";
    btn.onclick=disablePushNotifications;
  } else if(st==="denied"){
    btn.textContent="Notifications bloquées (réglages du navigateur)";
    btn.disabled=true;
  } else {
    btn.textContent="🔔 Activer les notifications";
    btn.disabled=false;
    btn.onclick=enablePushNotifications;
  }
}

// ── Alertes Plateforme (super admin) ────────────────────────────────
// Abonnement push rattaché à la Plateforme (collection globale plateforme_push),
// pas à un club : les demandes d'essai arrivent même hors du club ASMB.
function pfPushEtat(btn){
  var st=pushStatus();
  if(st==="granted"){ btn.textContent="🔕 Couper"; btn.onclick=pfPushOff; pfPushSync(); }
  else if(st==="denied"){ btn.textContent="Bloquées"; btn.disabled=true; }
  else { btn.textContent="Activer les alertes"; btn.onclick=pfPushOn; }
}
async function pfPushOn(){
  if(pushIosAInstaller()){ pushTutoIphone(); return; }
  if(!pushSupported()){ askAlert("Les notifications ne sont pas disponibles sur cet appareil/navigateur."); return; }
  if(!window.ASMB_USER){ askAlert("Connexion en cours, réessayez dans un instant."); return; }
  try{
    var perm=await Notification.requestPermission();
    if(perm!=="granted"){ showToast("Notifications non activées."); return; }
    await pushEnregistrer(false);
    showToast("Alertes Plateforme activées ✓");
    var b=document.getElementById("pf-push-btn"); if(b) pfPushEtat(b);
  }catch(e){ askAlert("Impossible d'activer les alertes : "+((e&&e.message)||e)); }
}
async function pfPushOff(){
  try{
    await window.fbDeleteDoc(window.fbDoc(window.fbDb,"plateforme_push",window.ASMB_USER.uid)).catch(function(){});
    showToast("Alertes Plateforme coupées");
    var b=document.getElementById("pf-push-btn"); if(b){ b.textContent="Activer les alertes"; b.onclick=pfPushOn; }
  }catch(e){}
}

// Permission déjà accordée (ex. pour le club) : on enregistre quand même cet appareil
// côté Plateforme, et on rafraîchit le jeton à chaque ouverture.
async function pfPushSync(){
  if(!pushSupported()||!window.ASMB_USER||!window.CURRENT_CLUB_ID||Date.now()-(window.GM_PUSH_OK||0)<60000) return;
  if(localStorage.getItem("gm_push_off")||window.SUPPORT_MODE) return;
  try{ await pushEnregistrer(false); }catch(e){ console.log("pfPushSync:",e); }
}

// Diagnostic affiché sous la cloche : l'appareil est-il enregistré côté Plateforme ?
// « Tester » demande à la fonction d'envoyer une vraie notif et affiche son résultat.
async function pfPushDiag(el){
  if(!el) return;
  var etat="";
  try{
    var s=await window.fbGetDoc(window.fbDoc(window.fbDb,"plateforme_push",window.ASMB_USER.uid));
    if(s&&s.exists&&s.exists()){
      var d=s.data()||{}, ua=d.ua||"", t=d.updatedAt&&d.updatedAt.toMillis?d.updatedAt.toMillis():0;
      var os=/Android/i.test(ua)?"Android":/iPhone|iPad/i.test(ua)?"iPhone/iPad":/Windows/i.test(ua)?"Windows":/Mac/i.test(ua)?"Mac":"appareil inconnu";
      var nav=/Brave/i.test(ua)?"Brave":/Edg\//i.test(ua)?"Edge":/Firefox/i.test(ua)?"Firefox":/Chrome/i.test(ua)?"Chrome":/Safari/i.test(ua)?"Safari":"";
      var min=t?Math.max(0,Math.round((Date.now()-t)/60000)):null;
      var nb=Object.keys(d.appareils||{}).filter(function(k){ return d.appareils[k]&&d.appareils[k].token; }).length;
      etat=(nb>1?nb+" appareils, dernier : ":"Appareil enregistré : ")+os+(nav?" · "+nav:"")+(min!==null?" · il y a "+(min<60?min+" min":Math.round(min/60)+" h"):"")+".";
    } else etat="Aucun appareil enregistré : appuie sur « Activer les alertes ».";
  }catch(e){ etat="Lecture impossible (règles Firestore publiées ?)."; }
  el.textContent=etat;
}
async function pfPushTester(btn){
  var el=document.getElementById("pf-push-diag");
  btn.disabled=true; var txt=btn.textContent; btn.textContent="Envoi…";
  try{
    var ref=await window.fbAddDoc(window.fbCollection(window.fbDb,"plateforme_ping"),{at:new Date()});
    var res=null;
    for(var i=0;i<10&&!res;i++){
      await new Promise(function(r){ setTimeout(r,1000); });
      var s=await window.fbGetDoc(ref);
      var d=s&&s.exists&&s.exists()?s.data():null;
      if(d&&typeof d.ok==="boolean") res=d;
    }
    if(!res) el.textContent="Pas de réponse du serveur : les fonctions sont-elles déployées (firebase deploy --only functions) ?";
    else if(res.ok) el.textContent="Envoyé ✓ : la notif doit apparaître sur l'appareil enregistré. Si rien n'arrive, c'est le téléphone (notifications du navigateur ou de l'appli bloquées).";
    else el.textContent="Échec : "+res.erreur;
  }catch(e){ el.textContent="Erreur : "+((e&&e.code)||e); }
  btn.disabled=false; btn.textContent=txt;
}

// Test des notifications du club sur CET appareil : le serveur cherche l'abonnement
// de la personne, envoie une vraie notification et dit précisément ce qui bloque.
async function pushTesterClub(btn){
  var el=document.getElementById("push-club-diag");
  if(!el||!window.ASMB_USER) return;
  btn.disabled=true; var txt=btn.textContent; btn.textContent="Envoi…";
  var etape="";
  try{
    etape="1/4 abonnement de cet appareil";
    if(!pushActif()||!pushSupported()){ await enablePushNotifications(); if(!pushActif()||!pushSupported()){ el.textContent="Les notifications ne sont pas autorisées sur cet appareil."; btn.disabled=false; btn.textContent=txt; return; } }
    else await pushEnregistrer(false);
    etape="2/4 envoi du test";
    var recu="", ecoute=function(ev){ var t=ev&&ev.detail&&ev.detail.test; if(t) recu=t; };
    window.addEventListener("gm-push",ecoute);
    var ref=await window.fbAddDoc(window.fbCollection(window.fbDb,"push_ping"),{at:new Date(),uid:window.ASMB_USER.uid,appareil:pushAppareil()});
    etape="3/4 réponse du serveur";
    var res=null;
    for(var i=0;i<20&&!(res&&(!res.ok||recu===ref.id));i++){
      await new Promise(function(r){ setTimeout(r,1000); });
      if(res) continue;
      var s=await window.fbGetDoc(ref);
      var d=s&&s.exists&&s.exists()?s.data():null;
      if(d&&typeof d.ok==="boolean") res=d;
    }
    window.removeEventListener("gm-push",ecoute);
    if(!res) el.textContent="Pas de réponse du serveur : les fonctions sont-elles déployées ?";
    else if(!res.ok) el.textContent="Échec : "+res.erreur;
    else if(recu===ref.id) el.textContent="Reçu ✓ Les notifications arrivent bien sur cet appareil.";
    else el.textContent="Envoyé, mais rien n'est arrivé en 20 secondes. Regardez les réglages de notifications et l'économie de batterie du téléphone pour cette appli.";
  }catch(e){
    var ctx=" · club actif="+(window.CURRENT_CLUB_ID||"?");
    try{
      var us=await window.fbGetDoc(window.fbDoc(window.fbDb,"users",window.ASMB_USER.uid));
      var ud=us&&us.exists&&us.exists()?us.data():null;
      ctx+=" · ton profil: clubId="+(ud?(ud.clubId||"vide"):"introuvable")+", rôles="+(ud&&ud.roles?ud.roles.join("/"):"?");
    }catch(e2){ ctx+=" · profil illisible"; }
    try{
      var cs=await window.fbGetDoc(window.fbDoc(window.fbDb,"clubs",window.CURRENT_CLUB_ID));
      var cd=cs&&cs.exists&&cs.exists()?cs.data():null;
      ctx+=" · statut du club="+(cd?(cd.status||"actif"):"introuvable");
    }catch(e3){ ctx+=" · fiche club illisible"; }
    el.textContent="Erreur à l'étape "+etape+" : "+((e&&e.code)||e)+ctx;
  }
  btn.disabled=false; btn.textContent=txt;
}
