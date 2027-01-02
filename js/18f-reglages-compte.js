
/* General Manager © 2026 (generalmanagerapp). Tous droits réservés. Code source protégé : toute copie, modification ou republication est interdite sans autorisation écrite (voir LICENSE et les CGU). */
/* ===== 18f-reglages-compte.js — Les réglages suivent le compte, pas l'appareil (décision d'Ahmed, 02/01/2027) =====
   L'appli continue de lire et d'écrire ses réglages dans localStorage ; ce fichier recopie ceux de RC_CLES dans
   users/{uid}.reglages à chaque changement, et les remet en place à la connexion sur un autre téléphone ou ordinateur.
   Une valeur pas encore envoyée (hors ligne, appli fermée trop vite) est notée dans gm_reglages_attente : elle gagne et part au
   prochain démarrage. Un nouveau réglage personnel = l'ajouter à RC_CLES. Restent sur l'appareil : les notifications (autorisation
   du téléphone), le menu replié (dépend de la taille de l'écran) et ce qui appartient au club. */
var RC_CLES=["gm_raccourcis","gm_rub_fav","gm_rub_fav_coach","gm_rub_fav_parent","gm_rub_fav_bureau","gm_accueil_ordre","gm_style_tel","gm_desk_theme","gm_desk_couleur","gm_taille_texte","gm_visites","gm_annonce_clair",
  "gm_cal_vue","gm_evts_vue","gm_plan_defaut","gm_dk_rv","gm_coach_membres","gm_parent_matchs",
  "asmb_theme","asmb_theme_anim_enabled","asmb_theme_anim_style","asmb_theme_anim_city","asmb_theme_anim_duration",
  "asmb_params_order","asmb_params_hidden","asmb_params_shortcuts","asmb_admin_module_order","asmb_admin_module_hidden","asmb_tuto_done"];
var RC_MAX=8000, RC={uid:"",ecrire:null,t:null};

function rcAttente(){ try{ var l=JSON.parse(localStorage.getItem("gm_reglages_attente")||"[]"); return Array.isArray(l)?l:[]; }catch(e){ return []; } }
function rcAttenteMettre(l){ try{ localStorage.setItem("gm_reglages_attente",JSON.stringify(l)); }catch(e){} }
// Ce qu'il faut changer ici et envoyer au compte. Fonction pure.
// local / compte : {clé: valeur} ; attente : clés changées ici et pas encore envoyées ; aMoi : les réglages présents sont ceux de ce compte.
function rcComparer(local,compte,attente,aMoi){
  var r={poser:{},enlever:[],envoyer:[]};
  RC_CLES.forEach(function(k){
    var l=local[k], c=compte[k];
    if(aMoi&&l!=null&&attente.indexOf(k)>=0){ if(l!==c) r.envoyer.push(k); return; }
    if(typeof c==="string"){ if(l!==c) r.poser[k]=c; return; }
    if(l==null) return;
    if(aMoi) r.envoyer.push(k); else r.enlever.push(k); // réglage laissé par une autre personne sur cet appareil
  });
  return r;
}
// Messages lus : lu sur le téléphone = lu sur l'ordinateur. Une date par conversation (asmb_lastread_…), envoyée 30 s après la lecture
// dans « lus/{uid} », que seule la personne lit : pas dans la fiche du compte, que le staff lit (elle montrerait qui écrit à qui en privé).
var RC_LUS="asmb_lastread_", RC_LUS_T=null;
function rcLusFusion(a,b){
  var r=Object.assign({},a); Object.keys(b||{}).forEach(function(k){ var n=Number(b[k])||0; if(n>(Number(r[k])||0)) r[k]=n; });
  var o={}; Object.keys(r).sort(function(x,y){ return r[y]-r[x]; }).slice(0,80).forEach(function(k){ o[k]=r[k]; }); return o;
}
function rcLusCles(){ return Object.keys(localStorage).filter(function(k){ return k.indexOf(RC_LUS)===0; }); }
function rcLusDuCompte(){
  return window.fbGetDoc(window.fbDoc(window.fbDb,"lus",RC.uid)).then(function(s){ try{ return s.exists()?JSON.parse(s.data().v||"{}"):{}; }catch(e){ return {}; } });
}
function rcLusEnvoyer(){
  clearTimeout(RC_LUS_T); RC_LUS_T=null; var club=window.CURRENT_CLUB_ID, uid=RC.uid; if(!club||!rcPeut()) return;
  rcLusDuCompte().then(function(la){
    if(uid!==RC.uid||club!==window.CURRENT_CLUB_ID) return; // déconnecté ou changé de club entre-temps
    var ici={}; rcLusCles().forEach(function(k){ ici[club+"/"+k.slice(RC_LUS.length)]=Number(localStorage.getItem(k))||0; });
    return window.fbSetDoc(window.fbDoc(window.fbDb,"lus",uid),{v:JSON.stringify(rcLusFusion(la,ici))});
  }).catch(function(){});
}
// À l'ouverture et au retour sur l'appli : ce qui a été lu ailleurs est lu ici.
function rcLusRelire(){
  var club=window.CURRENT_CLUB_ID, uid=RC.uid; if(!club||!rcPeut()) return Promise.resolve();
  return rcLusDuCompte().then(function(l){
    if(uid!==RC.uid||club!==window.CURRENT_CLUB_ID) return;
    Object.keys(l).forEach(function(k){ if(k.indexOf(club+"/")!==0) return; var c=RC_LUS+k.slice(club.length+1); if(l[k]>(Number(localStorage.getItem(c))||0)) RC.ecrire.call(localStorage,c,String(l[k])); });
  }).catch(function(){});
}
function rcLocal(){ var o={}; RC_CLES.forEach(function(k){ var v=null; try{ v=localStorage.getItem(k); }catch(e){} if(v!=null) o[k]=v; }); return o; }
function rcPeut(){ return !!RC.uid&&!window.GM_DEMO&&!window.SUPPORT_MODE&&!!window.fbUpdateDoc&&!!window.fbDb; }
function rcPlanifier(){ clearTimeout(RC.t); RC.t=setTimeout(rcEnvoyer,900); }
function rcEnvoyer(){
  if(!rcPeut()) return; var l=rcAttente(), loc=rcLocal(), maj={}, n=0;
  l.forEach(function(k){ if(RC_CLES.indexOf(k)>=0&&loc[k]!=null&&loc[k].length<=RC_MAX){ maj["reglages."+k]=loc[k]; n++; } });
  if(!n){ if(l.length) rcAttenteMettre([]); return; }
  window.fbUpdateDoc(window.fbDoc(window.fbDb,"users",RC.uid),maj).then(function(){
    var apres=rcLocal(); rcAttenteMettre(rcAttente().filter(function(k){ return ("reglages."+k) in maj?apres[k]!==maj["reglages."+k]:RC_CLES.indexOf(k)>=0&&l.indexOf(k)<0; }));
  }).catch(function(e){ if(typeof gmSignalerErreur==="function") gmSignalerErreur(e,"reglages:envoyer"); });
}
// Connexion, ou fiche du compte changée depuis un autre appareil (js/18-auth.js).
function reglagesCompte(u,uid,enDirect){
  if(window.GM_DEMO||window.SUPPORT_MODE||!uid) return;
  var de=""; try{ de=localStorage.getItem("gm_reglages_uid")||localStorage.getItem("gm_cache_uid")||uid; }catch(e){}
  var aMoi=de===uid, compte=(u&&u.reglages&&typeof u.reglages==="object")?u.reglages:{}, avant=rcLocal();
  if(!aMoi){ rcAttenteMettre([]); rcLusCles().forEach(function(k){ localStorage.removeItem(k); }); }
  var d=rcComparer(avant,compte,rcAttente(),aMoi); RC.uid=uid;
  // Le style du téléphone déplace des blocs : jamais changé en pleine utilisation, il attend la prochaine ouverture.
  if(enDirect) delete d.poser.gm_style_tel;
  var poser=function(k,v){ try{ if(v==null) localStorage.removeItem(k); else RC.ecrire.call(localStorage,k,v); }catch(e){} };
  Object.keys(d.poser).forEach(function(k){ poser(k,d.poser[k]); }); d.enlever.forEach(function(k){ poser(k,null); });
  poser("gm_reglages_uid",uid);
  if(d.envoyer.length){ rcAttenteMettre(rcAttente().concat(d.envoyer.filter(function(k){ return rcAttente().indexOf(k)<0; }))); rcPlanifier(); }
  var change=Object.keys(d.poser).concat(d.enlever); if(change.length) rcAppliquer(change,enDirect);
}
function rcAppliquer(l,enDirect){
  var a=function(k){ return l.indexOf(k)>=0; }, essai=function(f){ try{ f(); }catch(e){} };
  if(a("gm_style_tel")&&typeof styleTelClassique==="function"&&!(GM_DESK_MQ&&GM_DESK_MQ.matches)){ location.reload(); return; }
  if(a("asmb_theme")) essai(function(){ if(gmModeSombre()) document.documentElement.setAttribute("data-theme","dark"); else document.documentElement.removeAttribute("data-theme"); if(typeof gm3Maj==="function") gm3Maj(); });
  if(a("gm_taille_texte")) essai(function(){ gmZoomAppliquer(); });
  if(a("gm_cal_vue")) essai(function(){ calVue=localStorage.getItem("gm_cal_vue")==="mois"?"mois":"semaine"; });
  if(a("gm_desk_couleur")) essai(function(){ applyClubColor(); });
  if(!enDirect) return; // au démarrage, les écrans se dessinent juste après
  if(a("gm_raccourcis")) essai(function(){ raccRelire(); });
  if(a("gm_desk_theme")||a("asmb_theme")) essai(function(){ gmDeskThemeApply(); });
  if(l.some(function(k){ return k.indexOf("gm_rub_fav")===0; })) essai(function(){ gmDeskRender(); });
}
// Chaque réglage écrit par l'appli part au compte. Les effacements (déconnexion, changement de club) ne comptent pas.
(function(){
  if(typeof Storage==="undefined") return;
  RC.ecrire=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){
    var suivi=false, r; try{ suivi=this===window.localStorage&&RC_CLES.indexOf(k)>=0&&!!RC.uid&&this.getItem(k)!==String(v); }catch(e){}
    r=RC.ecrire.call(this,k,v);
    try{ if(RC.uid&&this===window.localStorage&&String(k).indexOf(RC_LUS)===0&&!RC_LUS_T) RC_LUS_T=setTimeout(rcLusEnvoyer,30000); }catch(e){}
    if(suivi){ var l=rcAttente(); if(l.indexOf(k)<0) rcAttenteMettre(l.concat(k)); rcPlanifier(); }
    return r;
  };
})();
if(typeof document!=="undefined"&&document.addEventListener) document.addEventListener("visibilitychange",function(){ if(document.hidden&&RC_LUS_T)rcLusEnvoyer(); });
