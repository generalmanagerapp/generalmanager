/* ===== 08d-corbeille.js — Corbeille du club (30 jours) ===== */
// Tout ce qui est supprimé dans les collections importantes (événements, licences, joueurs, équipes,
// sponsors, contacts, inventaire, compta, factures, notes de frais, championnats, papiers) passe d'abord
// par clubs/{id}/corbeille/{collection}__{id} : copie complète, date, qui a supprimé (fsWriteCollection,
// js/13-firestore-sync.js, appelle corbMettre avant d'effacer). Le dirigeant restaure depuis
// Paramètres › Données & saison › Corbeille. La fonction de nuit corbeillePurge efface après 30 jours.
var CORB_COLL={events:"Événement",series3x3:"3x3 Series",equipes3x3:"Équipe 3x3",licences:"Licence",players:"Joueur",teams:"Équipe",sponsors:"Sponsor",annuaire:"Contact",
  inventaire:"Inventaire",comptabilite:"Compta",factures:"Facture",notes_frais:"Note de frais",championnats:"Championnat",papiers:"Papier"};
var CORB_JOURS=30;

function corbTitre(coll,x){
  x=x||{};
  var f=x.fiche||{};
  var t=x.titre||x.name||x.nom&&((x.prenom?x.prenom+" ":"")+x.nom)||(f.nom?((f.prenom||"")+" "+f.nom).trim():"")||x.nomDest||x.libelle||x.label||x.division||x.designation||x.numero||"";
  if(!t&&x.champs) t=((x.champs.prenom||"")+" "+(x.champs.nom||"")).trim();
  return String(t||"Sans nom").slice(0,80);
}
function corbDate(x){ return String((x&&(x.date||x.dateFin))||"").slice(0,10); }
// Copie dans la corbeille juste avant l'effacement (sans bloquer l'effacement si ça échoue).
function corbMettre(coll,x){
  try{
    if(!CORB_COLL[coll]||!x||x.id==null||!window.fbDb||!window.fbSetDoc||window.GM_DEMO||window.SUPPORT_MODE) return;
    var u=window.ASMB_USER||{}, cu=window.fbAuth&&window.fbAuth.currentUser;
    var id=coll+"__"+String(x.id).replace(/\//g,"_");
    window.fbSetDoc(window.fbDoc(window.fbDb,"corbeille",id),{
      coll:coll, docId:String(x.id), data:x, titre:corbTitre(coll,x), date:corbDate(x),
      supprimeLe:Date.now(), par:(cu&&cu.uid)||"", parNom:String((typeof compteNom==="function"&&compteNom(u))||u.prenom||u.email||"").slice(0,60)
    }).catch(function(e){ console.log("corbeille",coll,x.id,(e&&e.code)||e); });
  }catch(e){}
}
function corbCle(coll){ return (typeof FS_LSKEY!=="undefined"&&FS_LSKEY[coll])||("asmb_"+coll); }
function corbExisteEncore(coll,docId){
  try{ return JSON.parse(localStorage.getItem(corbCle(coll))||"[]").some(function(x){ return x&&String(x.id)===String(docId); }); }catch(e){ return false; }
}
// Restaure : la copie revient dans la collection (même identifiant), puis quitte la corbeille.
function corbRestaurer(t,apres){
  var cle=corbCle(t.coll), arr=[];
  try{ arr=JSON.parse(localStorage.getItem(cle)||"[]"); }catch(e){}
  if(arr.some(function(x){ return x&&String(x.id)===String(t.docId); })){ showToast("Déjà revenu dans l'appli"); corbOublier(t,apres); return; }
  arr.push(t.data);
  localStorage.setItem(cle,JSON.stringify(arr));
  fsWriteCollection(t.coll,arr);
  if(t.coll==="events"&&typeof evtCanalSynchro==="function"){ try{ evtCanalSynchro(t.data); }catch(e){} }
  if(typeof refreshCurrentScreen==="function") refreshCurrentScreen();
  showToast(CORB_COLL[t.coll]+" restauré : « "+t.titre+" »");
  corbOublier(t,apres);
}
function corbOublier(t,apres){
  if(!window.fbDeleteDoc) return;
  window.fbDeleteDoc(window.fbDoc(window.fbDb,"corbeille",t.coll+"__"+String(t.docId).replace(/\//g,"_"))).catch(function(){}).then(function(){ if(apres) apres(); });
}
function corbOuvrir(){
  if(window.GM_DEMO){ askAlert("La corbeille n'existe pas en mode démo."); return; }
  if(!window.fbDb||!window.fbGetDocs){ askAlert("Connexion en cours, réessayez dans un instant."); return; }
  var s=gmSheet("Corbeille");
  var aide=document.createElement("div"); aide.style.cssText="font-size:12px;color:var(--mut);line-height:1.45;margin-bottom:12px";
  aide.textContent="Ce qui a été supprimé ces "+CORB_JOURS+" derniers jours. Touchez « Restaurer » pour le remettre dans l'appli, tel qu'il était.";
  s.body.appendChild(aide);
  var filtre=document.createElement("div"); filtre.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px"; s.body.appendChild(filtre);
  var liste=document.createElement("div"); s.body.appendChild(liste);
  liste.innerHTML=loadingHtml("Chargement de la corbeille");
  var choix="tout", tous=[];
  function peindre(){
    var limite=Date.now()-CORB_JOURS*86400000;
    var l=tous.filter(function(t){ return t.supprimeLe>=limite&&!corbExisteEncore(t.coll,t.docId)&&(choix==="tout"||t.coll===choix); })
      .sort(function(a,b){ return b.supprimeLe-a.supprimeLe; });
    var types={}; tous.forEach(function(t){ if(t.supprimeLe>=limite&&!corbExisteEncore(t.coll,t.docId)) types[t.coll]=1; });
    filtre.innerHTML="";
    [["tout","Tout"]].concat(Object.keys(types).map(function(k){ return [k,CORB_COLL[k]||k]; })).forEach(function(f){
      var b=document.createElement("button"); b.type="button"; b.textContent=f[1];
      var on=choix===f[0];
      b.style.cssText="padding:6px 12px;border-radius:20px;font-size:12px;font-weight:700;cursor:pointer;border:1.5px solid "+(on?"var(--txt)":"var(--bdr)")+";background:"+(on?"var(--txt)":"var(--card)")+";color:"+(on?"var(--bg)":"var(--txt)");
      b.onclick=function(){ choix=f[0]; peindre(); }; filtre.appendChild(b);
    });
    if(!l.length){ liste.innerHTML=gmVide({icone:"loupe",titre:"Corbeille vide",texte:"Rien n'a été supprimé ces "+CORB_JOURS+" derniers jours."}); return; }
    liste.innerHTML="";
    l.forEach(function(t){
      var r=document.createElement("div"); r.className="corb-ligne";
      r.style.cssText="display:flex;align-items:center;gap:10px;padding:10px 0;border-top:1px solid var(--bdr)";
      var d=new Date(t.supprimeLe), reste=Math.max(1,CORB_JOURS-Math.floor((Date.now()-t.supprimeLe)/86400000));
      var g=document.createElement("div"); g.style.cssText="flex:1;min-width:0";
      g.innerHTML='<div style="font-size:13.5px;font-weight:800;color:var(--txt);overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><span data-notr>'+authEsc(t.titre)+'</span></div>'+
        '<div style="font-size:11px;color:var(--mut);margin-top:2px">'+authEsc(CORB_COLL[t.coll]||t.coll)+(t.date?' · '+authEsc(t.date.split("-").reverse().join("/")):'')+
        ' · supprimé le '+d.toLocaleDateString("fr-FR")+' à '+d.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})+(t.parNom?' par <span data-notr>'+authEsc(t.parNom)+'</span>':'')+
        ' · encore '+reste+' j</div>';
      var b=gmBtn("Restaurer","primary",function(){
        b.disabled=true;
        corbRestaurer(t,function(){ tous=tous.filter(function(x){ return x!==t; }); peindre(); });
      });
      b.style.flex="none"; b.style.width="auto";
      r.appendChild(g); r.appendChild(b); liste.appendChild(r);
    });
  }
  window.fbGetDocs(window.fbCollection(window.fbDb,"corbeille")).then(function(snap){
    snap.forEach(function(d){ var v=d.data()||{}; if(v.coll&&v.data) tous.push(v); });
    peindre();
  }).catch(function(e){ liste.innerHTML='<div style="font-size:13px;color:var(--red)">Corbeille indisponible ('+authEsc((e&&e.code)||"erreur")+').</div>'; });
}
