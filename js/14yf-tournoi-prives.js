/* ═══ CE QU'UN ÉVÉNEMENT NE MONTRE QU'AU STAFF ═══════════════════════════════════════════
 * L'événement est lu par tout le club (familles comprises). Vivent donc à part, dans
 * clubs/{id}/trn_prives/{eventId}, lu et écrit par le staff et le secrétaire (firestore.rules) :
 *   q   = {idEquipe:{contact, tel, email, code, ans}} : responsable d'une équipe de tournoi, code « Mon équipe »,
 *         années de naissance des joueurs (ans = JSON {"numéro|prénom":"2014"}) ;
 *   rep = {codeBillet:idEquipe} : répartition des inscrits (le code d'un billet est secret) ;
 *   ext = {nom:contact} : contact des invités extérieurs.
 * trnCfg() remet q sur les équipes, trnSauver() le retire de l'événement : le reste du code ne change pas.
 * Anciens événements : trnpMigrer() déplace tout au premier passage d'un membre du staff. Démo : tout reste sur l'appareil. */
var TRNP_CHAMPS=["contact","tel","email","code"], TRNP=null, TRNP_CHARGE=false, TRNP_CLE="asmb_trn_prives2";
function trnpLu(){ if(!TRNP){ try{ TRNP=JSON.parse(localStorage.getItem(TRNP_CLE)||"{}")||{}; }catch(e){ TRNP={}; } } return TRNP; }
function trnpDoc(eid){ return trnpLu()[String(eid)]||{}; }
function trnpGarder(){ try{ localStorage.setItem(TRNP_CLE,JSON.stringify(trnpLu())); }catch(e){} }
function trnpPeut(){
  var u=window.ASMB_USER||{}, r=u.roles||[];
  return !window.GM_DEMO&&(r.indexOf("dirigeant")>=0||r.indexOf("coach")>=0||(u.titre==="secretaire"&&r.indexOf("bureau")>=0));
}
function trnpCleJ(j){ return String((j&&j.n)||"")+"|"+String((j&&j.p)||""); }
// Équipes avec leurs champs privés (staff). Ce qui est encore dans l'événement gagne.
function trnpFusion(eid,equipes){
  var p=trnpDoc(eid).q; if(!p||!(equipes||[]).length) return equipes||[];
  return equipes.map(function(q){
    var x=q&&p[q.id]; if(!x) return q;
    var o=Object.assign({},x,q), ans=null; delete o.ans;
    try{ ans=x.ans?JSON.parse(x.ans):null; }catch(e){}
    if(ans&&o.joueurs) o.joueurs=o.joueurs.map(function(j){ var a=ans[trnpCleJ(j)]; return a&&!j.a?Object.assign({},j,{a:a}):j; });
    return o;
  });
}
// Sépare : {equipes sans champ privé, prives:{id:{…}}}.
function trnpSeparer(equipes){
  var prives={}, net=(equipes||[]).map(function(q){
    if(!q) return q;
    var o=Object.assign({},q), p={}, n=0, ans={}, na=0;
    TRNP_CHAMPS.forEach(function(k){ if(o[k]!==undefined){ if(o[k]!==""&&o[k]!=null){ p[k]=String(o[k]).slice(0,120); n++; } delete o[k]; } });
    if((o.joueurs||[]).some(function(j){ return j&&j.a; })){
      o.joueurs=o.joueurs.map(function(j){ if(!j||!j.a) return j; ans[trnpCleJ(j)]=String(j.a).slice(0,4); na++; var x=Object.assign({},j); delete x.a; return x; });
      p.ans=JSON.stringify(ans).slice(0,4000);
    }
    if((n||na)&&q.id) prives[q.id]=p;
    return o;
  });
  return {equipes:net,prives:prives};
}
function trnpRef(eid){ return window.fbDoc(window.fbDb,"trn_prives",String(eid)); }
// Enregistre les champs privés nouveaux ou changés. Promesse : false si rien à écrire.
function trnpEcrire(eid,prives){
  var k=String(eid), t=trnpLu(), av=(t[k]&&t[k].q)||{}, maj={}, n=0;
  Object.keys(prives).forEach(function(id){ var f=Object.assign({},av[id]||{},prives[id]); if(JSON.stringify(f)!==JSON.stringify(av[id]||{})){ maj[id]=f; n++; } });
  if(!n) return Promise.resolve(false);
  t[k]=Object.assign({},t[k],{q:Object.assign({},av,maj)}); trnpGarder();
  return window.fbSetDoc(trnpRef(k),{q:maj},{merge:true}).then(function(){ return true; });
}
// Remplace un champ entier (rep, ext). Même promesse.
function trnpPoser(eid,champ,val){
  var k=String(eid), t=trnpLu(); if(JSON.stringify((t[k]||{})[champ]||{})===JSON.stringify(val||{})) return Promise.resolve(false);
  t[k]=Object.assign({},t[k]); t[k][champ]=val||{}; trnpGarder();
  var d={}; d[champ]=val||{};
  return window.fbSetDoc(trnpRef(k),d,{mergeFields:[champ]}).then(function(){ return true; });
}
function trnpRate(e){ console.log("trn_prives",e&&e.code); if(typeof showToast==="function") showToast("Contacts des équipes non enregistrés, réessayez"); }
// Appelé par trnSauver : renvoie ce qui va dans l'événement.
function trnpSauver(eid,maj){
  if(!trnpPeut()||!window.fbSetDoc) return maj;
  maj=Object.assign({},maj);
  if(maj.equipes){ var s=trnpSeparer(maj.equipes); trnpEcrire(eid,s.prives).catch(trnpRate); maj.equipes=s.equipes; }
  if(maj.repart){ trnpPoser(eid,"rep",maj.repart).catch(trnpRate); delete maj.repart; }
  return maj;
}
// Répartition des inscrits dans les équipes : {codeBillet:idEquipe}.
function trnRepart(e){ return (e&&e.trn&&e.trn.repart)||(e&&trnpDoc(e.id).rep)||{}; }
// Invités extérieurs : le nom dans l'événement, le contact à part.
function trnpExternes(ev){
  var c=trnpDoc(ev&&ev.id).ext||{};
  return ((ev&&ev.participantsExternes)||[]).map(function(x){ return Object.assign({},x,{contact:(x&&x.contact)||c[(x&&x.nom)||""]||""}); });
}
function trnpExternesSauver(eid,l){
  l=(l||[]).slice(); if(!trnpPeut()||!window.fbSetDoc) return l;
  var c={}; l.forEach(function(x){ if(x&&x.nom&&x.contact) c[String(x.nom).slice(0,80)]=String(x.contact).slice(0,120); });
  trnpPoser(eid,"ext",c).catch(trnpRate);
  return l.map(function(x){ var o=Object.assign({},x); delete o.contact; return o; });
}
// Anciens événements : tout est d'abord copié à part, l'événement n'est nettoyé qu'une fois la copie confirmée.
var TRNP_MIGRE=false;
function trnpAMigrer(e){
  var s=trnpSeparer((e.trn&&e.trn.equipes)||[]), rep=(e.trn&&e.trn.repart)||{}, ext=(e.participantsExternes||[]).filter(function(x){ return x&&x.contact; });
  return {id:e.id,p:s.prives,rep:Object.keys(rep).length?rep:null,ext:ext.length>0,mail:/@/.test(String(e.creePar||"")),oui:!!(Object.keys(s.prives).length||Object.keys(rep).length||ext.length||/@/.test(String(e.creePar||"")))};
}
function trnpMigrer(){
  if(TRNP_MIGRE||!TRNP_CHARGE||!trnpPeut()||window.SUPPORT_MODE||typeof FS_PREV==="undefined"||!FS_PREV.events) return Promise.resolve(0);
  if(typeof limiteEcritureAutorisee==="function"&&!limiteEcritureAutorisee("events")) return Promise.resolve(0);
  TRNP_MIGRE=true;
  var l=getEvents().map(trnpAMigrer).filter(function(x){ return x.oui; });
  return l.reduce(function(suite,x){
    return suite.then(function(n){
      return trnpEcrire(x.id,x.p).then(function(){ return x.rep?trnpPoser(x.id,"rep",x.rep):0; }).then(function(){
        var evs=getEvents(), e=evs.filter(function(z){ return z.id===x.id; })[0]; if(!e) return n;
        if(e.trn){ e.trn=Object.assign({},e.trn,{equipes:trnpSeparer(e.trn.equipes).equipes}); delete e.trn.repart; }
        if(x.ext) e.participantsExternes=trnpExternesSauver(e.id,trnpExternes(e));
        if(x.mail) e.creePar="";
        saveEvents(evs); return n+1;
      });
    });
  },Promise.resolve(0)).catch(function(e){ TRNP_MIGRE=false; console.log("trn_prives",e&&e.code); return 0; });
}
// Synchro du staff ; une famille n'a rien à lire (et une vieille copie est retirée).
var TRNP_STOP=null;
function trnpSync(){
  localStorage.removeItem("asmb_trn_prives"); // ancienne forme (2.18.0)
  if(!trnpPeut()){ localStorage.removeItem(TRNP_CLE); TRNP={}; return; }
  if(TRNP_STOP||!window.fbOnSnapshot||!window.fbDb) return;
  TRNP_STOP=window.fbOnSnapshot(window.fbCollection(window.fbDb,"trn_prives"),function(sn){
    var t={}; sn.forEach(function(d){ var x=d.data()||{}; t[d.id]={q:x.q||{},rep:x.rep||{},ext:x.ext||{}}; });
    TRNP=t; TRNP_CHARGE=true; trnpGarder(); setTimeout(trnpMigrer,1500);
  },function(e){ console.log("trn_prives",e&&e.code); });
}
