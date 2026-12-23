/* ═══ CONTACTS DES ÉQUIPES D'UN TOURNOI : staff seul ══════════════════════════════════
 * L'événement est lu par tout le club (familles comprises). Le responsable d'une équipe (nom, téléphone, e-mail) et le code
 * « Mon équipe » vivent donc à part : clubs/{id}/trn_prives/{eventId} = {q:{idEquipe:{contact, tel, email, code}}},
 * lu et écrit par le staff et le secrétaire (firestore.rules).
 * trnCfg() remet ces champs sur les équipes, trnSauver() les retire de l'événement : le reste du code ne change pas.
 * Anciens tournois : trnpMigrer() déplace les champs au premier passage d'un membre du staff. Démo : tout reste sur l'appareil. */
var TRNP_CHAMPS=["contact","tel","email","code"], TRNP=null, TRNP_CHARGE=false, TRNP_CLE="asmb_trn_prives";
function trnpLu(){ if(!TRNP){ try{ TRNP=JSON.parse(localStorage.getItem(TRNP_CLE)||"{}")||{}; }catch(e){ TRNP={}; } } return TRNP; }
function trnpGarder(){ try{ localStorage.setItem(TRNP_CLE,JSON.stringify(trnpLu())); }catch(e){} }
function trnpPeut(){
  var u=window.ASMB_USER||{}, r=u.roles||[];
  return !window.GM_DEMO&&(r.indexOf("dirigeant")>=0||r.indexOf("coach")>=0||(u.titre==="secretaire"&&r.indexOf("bureau")>=0));
}
// Équipes avec leurs champs privés (staff). Ce qui est encore dans l'événement gagne.
function trnpFusion(eid,equipes){
  var p=trnpLu()[String(eid)]; if(!p||!(equipes||[]).length) return equipes||[];
  return equipes.map(function(q){ return q&&p[q.id]?Object.assign({},p[q.id],q):q; });
}
// Sépare : {equipes sans champ privé, prives:{id:{…}}}.
function trnpSeparer(equipes){
  var prives={}, net=(equipes||[]).map(function(q){
    if(!q) return q;
    var o=Object.assign({},q), p={}, n=0;
    TRNP_CHAMPS.forEach(function(k){ if(o[k]!==undefined){ if(o[k]!==""&&o[k]!=null){ p[k]=String(o[k]).slice(0,120); n++; } delete o[k]; } });
    if(n&&q.id) prives[q.id]=p;
    return o;
  });
  return {equipes:net,prives:prives};
}
// Enregistre les champs privés nouveaux ou changés. Promesse : false si rien à écrire.
function trnpEcrire(eid,prives){
  var k=String(eid), t=trnpLu(), av=t[k]||{}, maj={}, n=0;
  Object.keys(prives).forEach(function(id){ var f=Object.assign({},av[id]||{},prives[id]); if(JSON.stringify(f)!==JSON.stringify(av[id]||{})){ maj[id]=f; n++; } });
  if(!n) return Promise.resolve(false);
  t[k]=Object.assign({},av,maj); trnpGarder();
  return window.fbSetDoc(window.fbDoc(window.fbDb,"trn_prives",k),{q:maj},{merge:true}).then(function(){ return true; });
}
// Appelé par trnSauver : renvoie les équipes à mettre dans l'événement.
function trnpSauver(eid,equipes){
  if(!trnpPeut()||!window.fbSetDoc) return equipes;
  var s=trnpSeparer(equipes);
  trnpEcrire(eid,s.prives).catch(function(e){ console.log("trn_prives:",e&&e.code); if(typeof showToast==="function") showToast("Contacts des équipes non enregistrés, réessayez"); });
  return s.equipes;
}
// Anciens tournois : les contacts sont d'abord copiés à part, l'événement n'est nettoyé qu'une fois la copie confirmée.
var TRNP_MIGRE=false;
function trnpMigrer(){
  if(TRNP_MIGRE||!TRNP_CHARGE||!trnpPeut()||window.SUPPORT_MODE||typeof FS_PREV==="undefined"||!FS_PREV.events) return Promise.resolve(0);
  if(typeof limiteEcritureAutorisee==="function"&&!limiteEcritureAutorisee("events")) return Promise.resolve(0);
  TRNP_MIGRE=true;
  var l=getEvents().map(function(e){ var s=trnpSeparer((e.trn&&e.trn.equipes)||[]); return {id:e.id,p:s.prives}; }).filter(function(x){ return Object.keys(x.p).length; });
  return l.reduce(function(suite,x){
    return suite.then(function(n){ return trnpEcrire(x.id,x.p).then(function(){
      var evs=getEvents(), e=evs.filter(function(z){ return z.id===x.id; })[0]; if(!e||!e.trn) return n;
      e.trn=Object.assign({},e.trn,{equipes:trnpSeparer(e.trn.equipes).equipes}); saveEvents(evs); return n+1;
    }); });
  },Promise.resolve(0)).catch(function(e){ TRNP_MIGRE=false; console.log("trn_prives migration:",e&&e.code); return 0; });
}
// Synchro du staff ; une famille n'a rien à lire (et une vieille copie est retirée).
var TRNP_STOP=null;
function trnpSync(){
  if(!trnpPeut()){ localStorage.removeItem(TRNP_CLE); TRNP={}; return; }
  if(TRNP_STOP||!window.fbOnSnapshot||!window.fbDb) return;
  TRNP_STOP=window.fbOnSnapshot(window.fbCollection(window.fbDb,"trn_prives"),function(sn){
    var t={}; sn.forEach(function(d){ t[d.id]=(d.data()||{}).q||{}; });
    TRNP=t; TRNP_CHARGE=true; trnpGarder(); setTimeout(trnpMigrer,1500);
  },function(e){ console.log("sync trn_prives:",e&&e.code); });
}
