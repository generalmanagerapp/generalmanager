// ═══ REPRISE DES PAPIERS (fiches d'adhésion papier signées) ═════════════
// Licences › « Papiers ». Pour rentrer dans l'appli les fiches papier que le club a déjà
// (avec la charte signée) : 1 · on scanne (photo au téléphone, fichiers ou PDF sur ordinateur),
// 2 · la 1re page de chaque dossier est lue par un modèle d'IA gratuit (fonction serveur
// lireFiche, comme les tickets de caisse, 40 lectures/jour/compte + limite du jour d'OpenRouter),
// 3 · quelqu'un vérifie à côté du scan (cases en jaune = lecture pas sûre ; la charte signée
// est toujours confirmée par un humain), 4 · le dirigeant valide : la licence est créée (ou la
// fiche existante complétée, même clé que l'import : nom + prénom + naissance), avec le scan joint
// comme preuve (fiche.papier). Les originaux signés restent au club.
// Données : clubs/{id}/papiers (dossiers, synchro live) et clubs/{id}/papiers_scans (une page
// par document, lue à la demande, jamais gardée sur l'appareil). Saisie : dirigeant, coachs,
// secrétaire, accès « licences » ; validation : dirigeant seul (règles Firestore).
var PAP_URL="https://europe-west1-asmb-app.cloudfunctions.net/lireFiche";
var PAP_DELAI=110000;
var PAP_CHAMPS=[
  {id:"nom",label:"Nom",oblig:true},
  {id:"prenom",label:"Prénom",oblig:true},
  {id:"naissance",label:"Date de naissance",oblig:true,type:"date"},
  {id:"genre",label:"Genre",type:"genre"},
  {id:"adresse",label:"Adresse"},
  {id:"telephone",label:"Téléphone",type:"tel"},
  {id:"email",label:"E-mail",type:"email"},
  {id:"respNom",label:"Responsable légal 1"},
  {id:"respTel",label:"Tél. responsable 1",type:"tel"},
  {id:"respEmail",label:"E-mail responsable 1",type:"email"},
  {id:"resp2Nom",label:"Responsable légal 2"},
  {id:"resp2Tel",label:"Tél. responsable 2",type:"tel"}
];
// Champ du papier → champ de la fiche licence.
var PAP_VERS_FICHE={nom:"nom",prenom:"prenom",naissance:"naissance",genre:"genre",adresse:"adresse",telephone:"telephone",email:"emailLic",respNom:"respNom",respTel:"respTel",respEmail:"respEmail",resp2Nom:"resp2Nom",resp2Tel:"resp2Tel"};
var PAP_ETAT={onglet:"scan",cur:0,pages:[],lecture:null};
var PAP_SCANS={};   // cache mémoire des pages (jamais dans localStorage)

// ── Droits ──────────────────────────────────────────────────────────────
// Un champ de la base peut avoir n'importe quelle forme : on ne compte que de vraies listes.
function papNbDoute(d){ return d&&Array.isArray(d.doute)?d.doute.length:0; }
function papRoles(){ return (window.ASMB_USER&&window.ASMB_USER.roles)||[]; }
function papEstDirigeant(){ return papRoles().indexOf("dirigeant")>=0; }
function papPeutSaisir(){
  var r=papRoles(), u=window.ASMB_USER||{};
  if(r.indexOf("dirigeant")>=0||r.indexOf("coach")>=0) return true;
  if(r.indexOf("bureau")>=0&&u.titre==="secretaire") return true;
  return typeof hasModulePermission==="function"&&hasModulePermission("licences");
}

// ── Stockage ────────────────────────────────────────────────────────────
function getPapiers(){ try{ return JSON.parse(localStorage.getItem("asmb_papiers")||"[]"); }catch(e){ return []; } }
function savePapiers(a){ localStorage.setItem("asmb_papiers",JSON.stringify(a)); if(typeof fsWriteCollection==="function") fsWriteCollection("papiers",a); }
function papMaj(id,fn){
  var a=getPapiers(), d=a.find(function(x){return x.id===id;}); if(!d) return null;
  fn(d); savePapiers(a); return d;
}
function papId(p){ return p+Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
function papScanEcrire(id,dossier,page,data){
  PAP_SCANS[id]=data;
  if(window.GM_DEMO||!window.fbDb||!window.fbSetDoc) return Promise.resolve();
  return window.fbSetDoc(window.fbDoc(window.fbDb,"papiers_scans",id),{id:id,dossier:dossier,page:page,data:data,le:Date.now()});
}
function papScanLire(id,d){
  if(PAP_SCANS[id]) return Promise.resolve(PAP_SCANS[id]);
  if(window.GM_DEMO||!window.fbDb||!window.fbGetDoc) return Promise.resolve(papScanFactice(d));
  return window.fbGetDoc(window.fbDoc(window.fbDb,"papiers_scans",id)).then(function(s){
    var v=s&&s.exists()?s.data().data:""; if(v) PAP_SCANS[id]=v; return v;
  });
}
function papScanSupprimer(id){
  delete PAP_SCANS[id];
  if(window.GM_DEMO||!window.fbDb||!window.fbDeleteDoc) return;
  window.fbDeleteDoc(window.fbDoc(window.fbDb,"papiers_scans",id)).catch(function(){});
}
// Démo : un faux papier dessiné à partir des champs du dossier.
function papScanFactice(d){
  try{
    var c=document.createElement("canvas"); c.width=600; c.height=800;
    var g=c.getContext("2d"), ch=(d&&d.champs)||{};
    g.fillStyle="#fbf8f0"; g.fillRect(0,0,600,800);
    g.fillStyle="#222"; g.font="bold 26px sans-serif"; g.fillText("FICHE D'ADHÉSION",150,60);
    var y=120;
    [["Nom",ch.nom],["Prénom",ch.prenom],["Né(e) le",ch.naissance],["Adresse",ch.adresse],["Téléphone",ch.telephone],["E-mail",ch.email],["Responsable",ch.respNom],["Tél. resp.",ch.respTel]].forEach(function(r){
      g.fillStyle="#555"; g.font="16px sans-serif"; g.fillText(r[0]+" :",40,y);
      g.strokeStyle="#bbb"; g.beginPath(); g.moveTo(170,y+4); g.lineTo(560,y+4); g.stroke();
      g.fillStyle="#1b2a6b"; g.font="italic 22px cursive"; g.fillText(String(r[1]||""),180,y);
      y+=62;
    });
    g.fillStyle="#555"; g.font="16px sans-serif"; g.fillText("☑ J'ai lu et j'approuve la charte",40,y+20);
    g.strokeStyle="#1b2a6b"; g.lineWidth=2; g.beginPath(); g.moveTo(380,y+60);
    g.bezierCurveTo(420,y,440,y+90,480,y+40); g.bezierCurveTo(500,y+20,520,y+70,560,y+50); g.stroke();
    return c.toDataURL("image/jpeg",0.7);
  }catch(e){ return ""; }
}

// ── Images : photo, fichier image ou PDF → pages JPEG (≤ 900 Ko chacune) ──
function papCanvasJpeg(c){
  var q=0.7, d=c.toDataURL("image/jpeg",q);
  while(d.length>900000&&q>0.35){ q-=0.1; d=c.toDataURL("image/jpeg",q); }
  return d;
}
function papPdfPages(file){
  return file.arrayBuffer().then(function(buf){
    return chargerPdfjs().then(function(){ return window.pdfjsLib.getDocument({data:new Uint8Array(buf),isEvalSupported:false}).promise; });
  }).then(function(doc){
    var out=[], p=Promise.resolve();
    for(var n=1;n<=Math.min(doc.numPages,60);n++){
      (function(num){ p=p.then(function(){ return doc.getPage(num).then(function(pg){
        var v=pg.getViewport({scale:1}), s=1600/Math.max(v.width,v.height), vp=pg.getViewport({scale:s});
        var c=document.createElement("canvas"); c.width=Math.round(vp.width); c.height=Math.round(vp.height);
        var g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height);
        return pg.render({canvasContext:g,viewport:vp}).promise.then(function(){ out.push(papCanvasJpeg(c)); });
      }); }); })(n);
    }
    return p.then(function(){ return out; });
  });
}
function papAjouterFichiers(files){
  files=Array.prototype.slice.call(files||[]);
  if(!files.length) return;
  var msg=document.getElementById("pap-msg"); if(msg) msg.textContent="Préparation des pages…";
  var p=Promise.resolve();
  files.forEach(function(f){
    p=p.then(function(){
      if(/pdf$/i.test(f.type)||/\.pdf$/i.test(f.name)) return papPdfPages(f).then(function(l){ l.forEach(function(x){ PAP_ETAT.pages.push(x); }); });
      if(f.type&&f.type.indexOf("image")!==0) return;
      return comptaTicketReduire(f,1600,0.7).then(function(x){ PAP_ETAT.pages.push(x); });
    }).catch(function(e){ console.log("papiers page",e); });
  });
  p.then(function(){ papRendre(); });
}
function papChoisir(camera){
  var inp=document.createElement("input"); inp.type="file";
  inp.accept=camera?"image/*":"image/*,application/pdf";
  if(camera) inp.setAttribute("capture","environment"); else inp.multiple=true;
  inp.style.display="none";
  inp.addEventListener("change",function(){ papAjouterFichiers(inp.files); inp.remove(); });
  document.body.appendChild(inp); inp.click();
}
function papRetirerPage(i){ PAP_ETAT.pages.splice(i,1); papRendre(); }
function papParDossier(){ var n=parseInt(localStorage.getItem("gm_pap_pages")||"2",10); return n>=1&&n<=4?n:2; }
function papSetParDossier(n){ localStorage.setItem("gm_pap_pages",String(n)); papRendre(); }

// ── Lecture automatique ─────────────────────────────────────────────────
function papTel(v){
  var s=String(v||"").replace(/[^\d+]/g,"");
  if(/^\+33\d{9}$/.test(s)) s="0"+s.slice(3);
  if(/^0033\d{9}$/.test(s)) s="0"+s.slice(4);
  if(/^0\d{9}$/.test(s)) return {v:s.replace(/(\d{2})(?=\d)/g,"$1 ").trim(),ok:true};
  return {v:String(v||"").trim(),ok:!String(v||"").trim()};
}
// Extrait et vérifie le JSON renvoyé par l'IA. Renvoie {champs, doute[], charte} ou null.
function papAnalyser(txt){
  var s=String(txt||"").replace(/```json|```/g,""), a=s.indexOf("{"), b=s.lastIndexOf("}");
  if(a<0||b<=a) return null;
  var d; try{ d=JSON.parse(s.slice(a,b+1)); }catch(e){ return null; }
  if(!d||typeof d!=="object") return null;
  var ch={}, doute={};
  PAP_CHAMPS.forEach(function(c){
    var v=d[c.id]; v=(v==null||v==="null")?"":String(v).trim().slice(0,120);
    if(c.type==="date"){
      var iso=v?impDate(v):"";
      var an=iso?parseInt(iso.slice(0,4),10):0;
      if(v&&(!iso||an<1920||an>new Date().getFullYear())) doute[c.id]=1;
      v=iso||"";
    } else if(c.type==="genre"){ v=impGenre(v); }
    else if(c.type==="tel"){ var t=papTel(v); v=t.v; if(!t.ok) doute[c.id]=1; }
    else if(c.type==="email"){ v=v.replace(/\s+/g,"").toLowerCase(); if(v&&!/^[^@]+@[^@]+\.[a-z]{2,}$/.test(v)) doute[c.id]=1; }
    ch[c.id]=v;
  });
  (Array.isArray(d.doute)?d.doute:[]).forEach(function(k){ if(PAP_VERS_FICHE[k]&&ch[k]) doute[k]=1; });
  PAP_CHAMPS.forEach(function(c){ if((c.oblig||c.type==="genre")&&!ch[c.id]) doute[c.id]=1; });
  if(!ch.nom&&!ch.prenom&&!ch.naissance) return null;
  doute.charte=1; // la signature est toujours confirmée par quelqu'un
  return {champs:ch,doute:Object.keys(doute),charte:d.charte===true?true:d.charte===false?false:null};
}
function papVide(){
  var ch={}; PAP_CHAMPS.forEach(function(c){ ch[c.id]=""; });
  return {champs:ch,doute:["nom","prenom","naissance","genre","charte"],charte:null};
}
function papErr(detail){ var e=new Error("ia"); e.detail=String(detail||"").slice(0,160); return e; }
function papServeur(dataUrl){
  var cu=window.fbAuth&&window.fbAuth.currentUser;
  if(!cu) return Promise.reject(papErr("pas connecté"));
  var b64=String(dataUrl).split(",")[1]||"";
  var ctrl=window.AbortController?new AbortController():null;
  var t=setTimeout(function(){ if(ctrl) ctrl.abort(); },PAP_DELAI);
  return cu.getIdToken().then(function(jeton){
    return fetch(PAP_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+jeton},
      body:JSON.stringify({image:b64}),signal:ctrl?ctrl.signal:undefined});
  }).then(function(r){ return r.json().catch(function(){ return {}; }).then(function(j){ return {st:r.status,j:j}; }); })
  .then(function(o){
    clearTimeout(t);
    if(o.st===429) throw papErr("quota");
    if(o.st!==200||!o.j.ok) throw papErr("serveur "+o.st+" : "+(o.j.detail||o.j.erreur||""));
    return papAnalyser(o.j.texte)||papVide();
  },function(e){ clearTimeout(t); throw (e&&e.detail)?e:papErr("réseau"); });
}
function papLireUn(d){
  if(window.GM_DEMO) return new Promise(function(ok){ setTimeout(function(){
    ok({champs:{nom:"DURAND",prenom:"Lucas",naissance:"2013-04-18",genre:"M",adresse:"12 rue des Lilas, 42000 Saint-Étienne",telephone:"06 11 22 33 44",email:"",respNom:"Claire Durand",respTel:"06 11 22 33 44",respEmail:"c.durand@exemple.fr",resp2Nom:"",resp2Tel:""},doute:["telephone","charte"],charte:true});
  },900); });
  return papScanLire(d.scans[0],d).then(function(img){
    if(!img) throw papErr("scan introuvable");
    return papServeur(img);
  });
}
// Lit les dossiers « à lire » un par un. Limite du jour → fenêtre, les autres restent à lire.
function papLancerLecture(){
  if(PAP_ETAT.lecture) return;
  var file=getPapiers().filter(function(d){return d.etat==="a_lire";}).map(function(d){return d.id;});
  if(!file.length) return;
  if(!navigator.onLine&&!window.GM_DEMO){ askAlert("Pas de connexion : les papiers restent à lire, relance quand tu as du réseau."); return; }
  PAP_ETAT.lecture={n:0,total:file.length};
  papRendre();
  var suite=function(i){
    if(i>=file.length){ PAP_ETAT.lecture=null; PAP_ETAT.onglet="verif"; PAP_ETAT.cur=0; papRendre(); showToast("Lecture terminée : à toi de vérifier."); return; }
    PAP_ETAT.lecture.n=i+1; papRendre();
    var d=getPapiers().find(function(x){return x.id===file[i];});
    if(!d||d.etat!=="a_lire"){ suite(i+1); return; }
    papLireUn(d).then(function(r){
      papMaj(d.id,function(x){ x.etat="lu"; x.champs=r.champs; x.doute=r.doute; x.charte=r.charte; x.lecture="ok"; });
      suite(i+1);
    }).catch(function(e){
      if(e&&e.detail==="quota"){ PAP_ETAT.lecture=null; papRendre(); gmIaLimite("papiers"); return; }
      // Lecture impossible : on passe le papier en saisie à la main (scan joint).
      var v=papVide();
      papMaj(d.id,function(x){ x.etat="lu"; x.champs=v.champs; x.doute=v.doute; x.charte=null; x.lecture="echec"; });
      suite(i+1);
    });
  };
  suite(0);
}
// Les papiers pas encore lus passent directement en saisie à la main.
function papSaisirMain(){
  var a=getPapiers(), n=0;
  a.forEach(function(d){ if(d.etat==="a_lire"){ var v=papVide(); d.etat="lu"; d.champs=v.champs; d.doute=v.doute; d.charte=null; d.lecture="manuelle"; n++; } });
  if(!n) return;
  savePapiers(a); PAP_ETAT.onglet="verif"; PAP_ETAT.cur=0; papRendre();
}
// Crée les dossiers à partir des pages prêtes (N pages par dossier), puis lance la lecture.
function papCreerDossiers(){
  var pages=PAP_ETAT.pages.slice(), n=papParDossier();
  if(!pages.length) return;
  var u=window.ASMB_USER||{}, qui=(typeof compteNom==="function"&&compteNom(u))||u.email||"";
  var a=getPapiers(), nouveaux=[], ecritures=[];
  for(var i=0;i<pages.length;i+=n){
    var did=papId("p"), scans=[];
    pages.slice(i,i+n).forEach(function(img,k){
      var sid=did+"_"+(k+1); scans.push(sid); ecritures.push(papScanEcrire(sid,did,k+1,img));
    });
    nouveaux.push({id:did,etat:"a_lire",scans:scans,creeLe:Date.now(),creePar:(window.fbAuth&&window.fbAuth.currentUser&&window.fbAuth.currentUser.uid)||"",creeParNom:qui,champs:{},doute:[]});
  }
  var msg=document.getElementById("pap-msg"); if(msg) msg.textContent="Envoi des scans…";
  Promise.all(ecritures).then(function(){
    savePapiers(a.concat(nouveaux));
    PAP_ETAT.pages=[];
    papLancerLecture();
  }).catch(function(e){
    console.log("papiers scans",e);
    askAlert("Les scans n'ont pas pu être enregistrés (connexion ?). Réessaie.");
    papRendre();
  });
}

// ── Doublons et validation ──────────────────────────────────────────────
function papDoublon(ch){
  if(!ch||!ch.nom||!ch.naissance||typeof getLicences!=="function") return null;
  var saison=getCurrentSeason(), cle=impCle(ch.nom,ch.prenom,ch.naissance);
  return getLicences().find(function(l){
    var f=l.fiche; return (!l.saison||l.saison===saison)&&f&&f.nom&&f.naissance&&impCle(f.nom,f.prenom,f.naissance)===cle;
  })||null;
}
function papPapierInfo(d){
  var u=window.ASMB_USER||{};
  return {scans:d.scans.slice(),charteSignee:d.charte===true,dossier:d.id,
    saisiPar:d.saisiParNom||d.creeParNom||"",saisiLe:d.saisiLe||d.creeLe||null,
    validePar:(typeof compteNom==="function"&&compteNom(u))||u.email||"",valideLe:Date.now()};
}
// Crée la licence (ou complète la fiche existante). Renvoie {code} ou null si refusé.
function papAppliquer(d){
  var ch=d.champs||{}, lics=getLicences(), saison=getCurrentSeason();
  var ex=papDoublon(ch), papier=papPapierInfo(d);
  if(ex){
    var cible=lics.find(function(l){return l.id===ex.id;}), f=cible.fiche;
    Object.keys(PAP_VERS_FICHE).forEach(function(k){ var cle=PAP_VERS_FICHE[k]; if(ch[k]&&!f[cle]) f[cle]=ch[k]; });
    if(d.charte===true) f.chartePapier=true;
    f.papier=papier;
    if(saveLicences(lics)===false) return null;
    return {code:cible.code,complete:true};
  }
  if(typeof hasPremium==="function"&&!hasPremium()&&typeof limiteLicencesClub==="function"&&nbLicencesSaison()>=limiteLicencesClub()){
    askAlert(messageLimiteLicences()); return null;
  }
  var fiche={genre:ch.genre||"",prenom:ch.prenom,nom:ch.nom,naissance:ch.naissance,soumisLe:new Date().toLocaleDateString("fr-FR"),papier:papier};
  Object.keys(PAP_VERS_FICHE).forEach(function(k){ var cle=PAP_VERS_FICHE[k]; if(ch[k]&&fiche[cle]==null) fiche[cle]=ch[k]; });
  if(d.charte===true) fiche.chartePapier=true;
  var lic={id:Date.now().toString()+Math.floor(Math.random()*100),code:genCode(),email:ch.email||ch.respEmail||"",nomDest:(ch.prenom+" "+ch.nom).trim(),
    statut:"recue",createdAt:Date.now(),ouvertLe:null,fiche:fiche,categorie:impCat({naissance:ch.naissance,genre:ch.genre,categorie:""}),saison:saison};
  lics.push(lic);
  if(saveLicences(lics)===false) return null;
  // Validée tout de suite si la catégorie est connue (sinon elle reste « reçue », à finir dans Licences).
  if(lic.categorie&&typeof licValiderCoeur==="function") licValiderCoeur(lics,lics.length-1);
  return {code:lic.code,valide:!!lic.categorie};
}
function papValider(id,silence){
  if(!papEstDirigeant()) return false;
  var d=getPapiers().find(function(x){return x.id===id;}); if(!d) return false;
  var r=papAppliquer(d); if(!r) return false;
  papMaj(id,function(x){ x.etat="valide"; x.licenceCode=r.code; x.valideLe=Date.now(); x.renvoi=""; var p=papPapierInfo(x); x.validePar=p.validePar; });
  if(!silence){
    showToast(r.complete?"Fiche existante complétée avec ce papier":r.valide?"Licence créée et validée":"Licence créée : catégorie à choisir dans Licences");
    papRendre();
  }
  return true;
}
async function papToutValider(){
  var l=getPapiers().filter(function(d){return d.etat==="saisi";});
  if(!l.length) return;
  var ok=await askConfirm("Créer les licences de ces "+l.length+" papiers vérifiés ?",{title:"Tout valider",confirmText:"Tout valider"});
  if(!ok) return;
  var n=0; for(var i=0;i<l.length;i++){ if(papValider(l[i].id,true)) n++; else break; }
  showToast(n+" papier(s) validé(s)");
  papRendre();
}
async function papRenvoyer(id){
  var motif=await askPrompt("Ce qu'il faut corriger",{placeholder:"Ex. : vérifier la date de naissance",confirmText:"Renvoyer"});
  if(motif===null) return;
  papMaj(id,function(x){ x.etat="lu"; x.renvoi=String(motif||"").trim().slice(0,200)||"À revoir"; });
  showToast("Papier renvoyé à corriger");
  papRendre();
}
// Vérifié par la secrétaire (ou un coach) : en attente du dirigeant.
function papEnregistrer(id){
  var u=window.ASMB_USER||{};
  papMaj(id,function(x){ x.etat="saisi"; x.saisiParNom=(typeof compteNom==="function"&&compteNom(u))||u.email||""; x.saisiLe=Date.now(); x.renvoi=""; });
  showToast("Enregistré : le dirigeant validera");
  papRendre();
}
async function papSupprimer(id){
  var ok=await askConfirm("Supprimer ce dossier et ses scans ? (utile pour un scan raté)",{title:"Supprimer le dossier",confirmText:"Supprimer",danger:true});
  if(!ok) return;
  var a=getPapiers(), d=a.find(function(x){return x.id===id;}); if(!d||d.etat==="valide") return;
  (d.scans||[]).forEach(papScanSupprimer);
  savePapiers(a.filter(function(x){return x.id!==id;}));
  papRendre();
}

// ── Saisie dans le formulaire de vérification ───────────────────────────
// Pendant la frappe : enregistré sur l'appareil tout de suite, envoyé 1 s après la dernière touche.
var PAP_ENVOI=null;
function papChamp(id,k,v,el){
  var a=getPapiers(), d=a.find(function(x){return x.id===id;}); if(!d) return;
  d.champs=d.champs||{}; d.champs[k]=v;
  d.doute=(d.doute||[]).filter(function(x){return x!==k;});
  localStorage.setItem("asmb_papiers",JSON.stringify(a));
  clearTimeout(PAP_ENVOI);
  PAP_ENVOI=setTimeout(function(){ if(typeof fsWriteCollection==="function") fsWriteCollection("papiers",getPapiers()); },1000);
  if(el){ var box=el.closest(".pap-f"); if(box){ box.classList.remove("doute"); var ok=box.querySelector(".pap-ok"); if(ok) ok.remove(); } }
  papMajBouton(d);
  if(k==="naissance"||k==="genre"||k==="nom"||k==="prenom") papMajInfos(d);
}
function papOk(id,k){
  papMaj(id,function(x){ x.doute=(x.doute||[]).filter(function(y){return y!==k;}); });
  papRendre();
}
function papCharte(id,v){
  papMaj(id,function(x){ x.charte=v; x.doute=(x.doute||[]).filter(function(y){return y!=="charte";}); });
  papRendre();
}
function papManque(d){
  var ch=d.champs||{};
  return papNbDoute(d)>0||PAP_CHAMPS.some(function(c){return c.oblig&&!ch[c.id];});
}
function papMajBouton(d){
  var b=document.getElementById("pap-go"), m=document.getElementById("pap-go-msg"); if(!b) return;
  var bloque=papManque(d);
  b.disabled=bloque; b.style.opacity=bloque?".5":"1";
  if(m) m.style.display=bloque?"block":"none";
  var n=document.getElementById("pap-nb-doute"); if(n) n.textContent=String(papNbDoute(d));
}
function papMajInfos(d){ var el=document.getElementById("pap-infos"); if(el) el.innerHTML=papInfosHtml(d); }
function papInfosHtml(d){
  var ch=d.champs||{}, h="";
  var cat=ch.naissance?impCat({naissance:ch.naissance,genre:ch.genre,categorie:""}):null;
  if(cat) h+='<div class="pap-note">Catégorie : <b>'+authEsc(cat)+'</b> (calculée depuis la date de naissance)</div>';
  var ex=papDoublon(ch);
  if(ex) h+='<div class="pap-note pap-info"><b>Déjà dans l\'appli.</b> La fiche existante de '+authEsc((ex.fiche.prenom+" "+ex.fiche.nom).trim())+' sera complétée avec ce papier, sans créer de doublon.</div>';
  return h;
}

// ── Écran ───────────────────────────────────────────────────────────────
function papOuvrir(onglet){
  if(!papPeutSaisir()){ askAlert("Réservé au dirigeant, aux coachs et à la secrétaire."); return; }
  if(typeof stack!=="undefined"&&stack[stack.length-1]!=="papiers") stack.push("papiers");
  var l=getPapiers();
  PAP_ETAT.onglet=onglet||(papEstDirigeant()&&l.some(function(d){return d.etat==="saisi";})?"valid":l.some(function(d){return d.etat==="lu";})?"verif":"scan");
  PAP_ETAT.cur=0;
  showScr("papiers");
  papRendre();
}
// Synchro reçue : on ne redessine pas pendant qu'on écrit dans un champ (le curseur serait perdu).
function papRafraichir(){
  var a=document.activeElement, scr=document.getElementById("scr-papiers");
  if(a&&scr&&scr.contains(a)&&/^(INPUT|SELECT|TEXTAREA)$/.test(a.tagName)){ papBadge(); return; }
  papRendre();
}
function papOnglet(o){ PAP_ETAT.onglet=o; PAP_ETAT.cur=0; papRendre(); var s=document.getElementById("scr-papiers"); if(s) s.scrollTop=0; }
function papNb(etat){ return getPapiers().filter(function(d){return d.etat===etat;}).length; }
// Badge du bouton « Papiers » de l'écran Licences.
function papBadge(){
  var b=document.getElementById("pap-btn-badge"), btn=document.getElementById("pap-btn"); if(!btn) return;
  btn.style.display=papPeutSaisir()?"":"none";
  if(!b) return;
  var n=papEstDirigeant()?papNb("saisi")+papNb("lu"):papNb("lu");
  b.textContent=n; b.style.display=n?"":"none";
}
function papRendre(){
  papBadge();
  var el=document.getElementById("pap-contenu"); if(!el) return;
  var dir=papEstDirigeant();
  var tabs=[["scan","1 · Scanner",papNb("a_lire")],["verif","2 · Vérifier",papNb("lu")]];
  if(dir) tabs.push(["valid","3 · Valider",papNb("saisi")]);
  tabs.push(["suivi","Suivi",0]);
  if(!dir&&PAP_ETAT.onglet==="valid") PAP_ETAT.onglet="suivi";
  var t=document.getElementById("pap-onglets");
  if(t) t.innerHTML=tabs.map(function(x){
    return '<button type="button" data-tab="'+x[0]+'" class="pap-tab'+(PAP_ETAT.onglet===x[0]?' on':'')+'" onclick="papOnglet(\''+x[0]+'\')">'+authEsc(x[1])+(x[2]?' <span class="pap-badge">'+x[2]+'</span>':'')+'</button>';
  }).join("");
  var o=PAP_ETAT.onglet;
  el.innerHTML=o==="scan"?papVueScan():o==="verif"?papVueDossier("lu"):o==="valid"?papVueDossier("saisi"):papVueSuivi();
  if(o==="verif"||o==="valid") papChargerScan();
  if(o==="scan") papZoneDepot();
}
function papVueScan(){
  var h='';
  if(PAP_ETAT.lecture){
    var L=PAP_ETAT.lecture, pc=Math.round(100*(L.n-1)/Math.max(1,L.total));
    return '<div class="pap-card"><div class="pap-h">Lecture en cours</div><div class="pap-p">L\'appli lit les papiers, un par un (jusqu\'à 1 minute chacun). Tu peux rester sur cet écran.</div>'+
      '<div class="pap-barre"><i style="width:'+pc+'%"></i></div><div class="pap-p">Papier '+L.n+' sur '+L.total+'</div></div>';
  }
  var aLire=papNb("a_lire");
  if(aLire) h+='<div class="pap-card pap-attente"><div class="pap-h">'+aLire+' papier(s) pas encore lu(s)</div>'+
    '<div class="pap-p">La lecture s\'est arrêtée (limite du jour ou pas de réseau). Relance-la, ou saisis-les à la main à côté du scan.</div>'+
    '<div class="pap-row"><button type="button" class="pap-btn" onclick="papLancerLecture()">Relancer la lecture</button><button type="button" class="pap-btn pap-btn2" onclick="papSaisirMain()">Saisir à la main</button></div></div>';
  h+='<div class="pap-card" id="pap-etapes"><div class="pap-h">Comment ça marche</div><ol class="pap-etapes">'+
    '<li><b>Tu scannes</b> les papiers : photo au téléphone, ou fichiers scannés (images, PDF) sur ordinateur.</li>'+
    '<li><b>L\'appli lit</b> la fiche toute seule et la remplit.</li>'+
    '<li><b>Tu vérifies</b> à côté du scan, surtout les cases en jaune.</li>'+
    '<li><b>Le dirigeant valide</b> : la licence est créée, avec le scan et la charte signée sur papier.</li></ol></div>';
  var n=papParDossier(), np=PAP_ETAT.pages.length, nd=Math.ceil(np/n);
  h+='<div class="pap-card" id="pap-ajout"><div class="pap-h">Ajouter des papiers</div>'+
    '<div class="pap-p">Pages par dossier (même format pour tous les papiers) :</div>'+
    '<div class="pap-row" id="pap-par-dossier">'+[1,2,3,4].map(function(k){return '<button type="button" class="pap-pill'+(k===n?' on':'')+'" onclick="papSetParDossier('+k+')">'+k+'</button>';}).join("")+'</div>'+
    '<div class="pap-p pap-petit">La 1re page de chaque dossier (la fiche) est lue. Les suivantes (charte signée…) sont gardées avec le scan.</div>'+
    '<div class="pap-row">'+
      (window.matchMedia&&window.matchMedia("(pointer:coarse)").matches?'<button type="button" class="pap-btn" onclick="papChoisir(true)">Photographier une page</button>':'')+
      '<button type="button" class="pap-btn pap-btn2" onclick="papChoisir(false)">Choisir des fichiers</button></div>'+
    '<div id="pap-depot" class="pap-depot">Ou dépose ici les images ou PDF scannés, dans l\'ordre des pages</div>'+
    '<div class="pap-p pap-petit">Papier posé à plat, bien éclairé, en entier.</div>'+
    '<div id="pap-msg" class="pap-p pap-petit"></div>';
  if(np){
    h+='<div class="pap-pages">'+PAP_ETAT.pages.map(function(src,i){
      var debut=i%n===0;
      return '<div class="pap-page'+(debut?' debut':'')+'"><img src="'+authEsc(src)+'" alt=""><span>'+(debut?'Dossier '+(Math.floor(i/n)+1):'p. '+(i%n+1))+'</span><button type="button" onclick="papRetirerPage('+i+')" aria-label="Retirer">✕</button></div>';
    }).join("")+'</div>'+
    '<div class="pap-p">'+np+' page(s) → <b>'+nd+' dossier(s)</b>'+(np%n?' · le dernier n\'a que '+(np%n)+' page(s)':'')+'</div>'+
    '<button type="button" class="pap-btn pap-plein" onclick="papCreerDossiers()">Lancer la lecture</button>';
  }
  h+='</div>';
  if(!getPapiers().length&&!np) h+='<div class="pap-p pap-petit" style="text-align:center">Les scans restent attachés aux fiches, comme preuve. Les originaux signés restent au club.</div>';
  return h;
}
function papZoneDepot(){
  var z=document.getElementById("pap-depot"); if(!z) return;
  z.addEventListener("click",function(){ papChoisir(false); });
  z.addEventListener("dragover",function(e){ e.preventDefault(); z.classList.add("on"); });
  z.addEventListener("dragleave",function(){ z.classList.remove("on"); });
  z.addEventListener("drop",function(e){ e.preventDefault(); z.classList.remove("on"); papAjouterFichiers(e.dataTransfer&&e.dataTransfer.files); });
}
function papTag(d){
  var n=papNbDoute(d);
  return d.renvoi?'<span class="pap-tag rouge">À corriger</span>':n?'<span class="pap-tag jaune">'+n+' à vérifier</span>':'<span class="pap-tag vert">Prêt</span>';
}
function papVueDossier(etat){
  var l=getPapiers().filter(function(d){return d.etat===etat;}).sort(function(a,b){return (a.creeLe||0)-(b.creeLe||0);});
  var dir=papEstDirigeant(), valid=etat==="saisi";
  if(!l.length){
    if(valid) return gmVide({icone:"licence",titre:"Rien à valider",texte:"Les papiers vérifiés par la secrétaire ou un coach arrivent ici, pour que tu les valides.",bouton:{label:"Voir le suivi",action:"papOnglet('suivi')"}});
    return gmVide({icone:"licence",titre:getPapiers().length?"Tout est vérifié":"Rien à vérifier",texte:"Les papiers lus par l'appli arrivent ici, pour être comparés au scan.",bouton:{label:getPapiers().length?"Voir le suivi":"Scanner des papiers",action:getPapiers().length?"papOnglet('suivi')":"papOnglet('scan')"}});
  }
  if(PAP_ETAT.cur>=l.length) PAP_ETAT.cur=0;
  var d=l[PAP_ETAT.cur], ch=d.champs||{}, dt={}; (d.doute||[]).forEach(function(k){dt[k]=1;});
  var h='';
  if(valid&&l.length>1) h+='<button type="button" class="pap-btn pap-plein" id="pap-tout" onclick="papToutValider()">Tout valider ('+l.length+')</button>';
  if(l.length>1) h+='<div class="pap-liste" id="pap-liste">'+l.map(function(x,i){
    var c=x.champs||{};
    return '<button type="button" class="pap-li'+(i===PAP_ETAT.cur?' on':'')+'" onclick="PAP_ETAT.cur='+i+';papRendre()"><span>'+authEsc(((c.prenom||"")+" "+(c.nom||"")).trim()||"Papier "+(i+1))+'</span>'+papTag(x)+'</button>';
  }).join("")+'</div>';
  h+='<div class="pap-split"><div class="pap-card pap-scan-box"><div class="pap-p">Le papier scanné'+(d.scans.length>1?' ('+d.scans.length+' pages)':'')+'</div>'+
    (d.scans.length>1?'<div class="pap-row" id="pap-pages-nav">'+d.scans.map(function(s,i){return '<button type="button" class="pap-pill'+(i===0?' on':'')+'" onclick="papChargerScan('+i+',this)">p. '+(i+1)+'</button>';}).join("")+'</div>':'')+
    '<div id="pap-scan" class="pap-scan">'+loadingHtml("Chargement du scan")+'</div>'+
    '<div class="pap-p pap-petit">Touche le scan pour l\'agrandir.</div></div>';
  h+='<div class="pap-card" id="pap-form"><div class="pap-p">'+(valid?'Saisi par '+authEsc(d.saisiParNom||"?")+'. Relis et corrige si besoin.':'Ce que l\'appli a lu. Corrige si besoin.')+'</div>';
  if(d.renvoi) h+='<div class="pap-note pap-rouge"><b>Renvoyé par le dirigeant :</b> '+authEsc(d.renvoi)+'</div>';
  if(d.lecture==="echec") h+='<div class="pap-note pap-jaune">La lecture n\'a rien donné : remplis la fiche en regardant le scan.</div>';
  else if(d.lecture==="manuelle") h+='<div class="pap-note">Saisie à la main : remplis la fiche en regardant le scan.</div>';
  else if(papNbDoute(d)) h+='<div class="pap-note pap-jaune"><b id="pap-nb-doute">'+papNbDoute(d)+'</b> case(s) en jaune : la lecture n\'est pas sûre, compare avec le papier.</div>';
  PAP_CHAMPS.forEach(function(c){
    var v=ch[c.id]||"", jaune=!!dt[c.id];
    var lab='<label><span>'+authEsc(c.label)+(c.oblig?' *':'')+'</span>'+(jaune?'<button type="button" class="pap-ok" onclick="papOk(\''+gmJs(d.id)+'\',\''+c.id+'\')">C\'est bon</button>':'')+'</label>';
    var on=' onchange="papChamp(\''+gmJs(d.id)+'\',\''+c.id+'\',this.value,this)"';
    var inp=c.type==="genre"?'<select class="form-select"'+on+'><option value=""'+(v?'':' selected')+'>—</option><option value="F"'+(v==="F"?' selected':'')+'>Féminin</option><option value="M"'+(v==="M"?' selected':'')+'>Masculin</option></select>'
      :'<input class="form-input" data-notr type="'+(c.type==="date"?"date":c.type==="email"?"email":c.type==="tel"?"tel":"text")+'" value="'+authEsc(v)+'"'+on+' oninput="papChamp(\''+gmJs(d.id)+'\',\''+c.id+'\',this.value,this)">';
    h+='<div class="pap-f'+(jaune?' doute':'')+'" data-champ="'+c.id+'">'+lab+inp+'</div>';
  });
  h+='<div class="pap-f'+(dt.charte?' doute':'')+'" data-champ="charte"><label><span>Charte</span>'+(dt.charte?'<button type="button" class="pap-ok" onclick="papCharte(\''+gmJs(d.id)+'\','+(d.charte===false?'false':'true')+')">C\'est bon</button>':'')+'</label>'+
    '<label class="pap-chk"><input type="checkbox"'+(d.charte===true?' checked':'')+' onchange="papCharte(\''+gmJs(d.id)+'\',this.checked)"><span>Charte signée sur le papier<br><small>'+(dt.charte?(d.charte===true?'L\'appli voit une case cochée ou une signature : regarde la page de la charte pour confirmer.':'Regarde la page de la charte et coche si elle est signée.'):'Confirmé.')+'</small></span></label></div>';
  h+='<div id="pap-infos">'+papInfosHtml(d)+'</div>';
  var bloque=papManque(d);
  var go=dir?"papValider('"+gmJs(d.id)+"')":"papEnregistrer('"+gmJs(d.id)+"')";
  h+='<button type="button" id="pap-go" class="pap-btn pap-plein"'+(bloque?' disabled style="opacity:.5"':'')+' onclick="'+go+'">'+(dir?'Valider et créer la licence':'Enregistrer, le dirigeant validera')+'</button>'+
    '<div id="pap-go-msg" class="pap-p pap-petit" style="text-align:center;'+(bloque?'':'display:none')+'">Confirme ou corrige les cases en jaune (et les champs *) pour continuer.</div>';
  if(valid&&dir) h+='<button type="button" class="pap-btn pap-btn2 pap-plein" onclick="papRenvoyer(\''+gmJs(d.id)+'\')">Renvoyer à corriger</button>';
  h+='<button type="button" class="pap-lien" onclick="papSupprimer(\''+gmJs(d.id)+'\')">Supprimer ce dossier (scan raté)</button>';
  h+='</div></div>';
  return h;
}
function papDossierCourant(){
  var etat=PAP_ETAT.onglet==="valid"?"saisi":"lu";
  var l=getPapiers().filter(function(d){return d.etat===etat;}).sort(function(a,b){return (a.creeLe||0)-(b.creeLe||0);});
  return l[PAP_ETAT.cur]||null;
}
function papChargerScan(i,btn){
  var d=papDossierCourant(), box=document.getElementById("pap-scan"); if(!d||!box) return;
  i=i||0;
  if(btn){ var nav=document.getElementById("pap-pages-nav"); if(nav) nav.querySelectorAll(".pap-pill").forEach(function(b){ b.classList.toggle("on",b===btn); }); }
  var id=d.scans[i];
  papScanLire(id,d).then(function(src){
    var b=document.getElementById("pap-scan"); if(!b) return;
    b.innerHTML=src?'<img src="'+authEsc(src)+'" alt="Scan" onclick="papZoom(this.src)">':'<div class="pap-p">Scan introuvable.</div>';
  }).catch(function(){ var b=document.getElementById("pap-scan"); if(b) b.innerHTML='<div class="pap-p">Scan indisponible (connexion ?).</div>'; });
}
function papZoom(src){
  var o=document.createElement("div"); o.className="pap-zoom";
  o.innerHTML='<button type="button" aria-label="Fermer">✕</button><img src="'+authEsc(src)+'" alt="Scan">';
  o.addEventListener("click",function(e){ if(e.target.tagName!=="IMG") o.remove(); });
  document.body.appendChild(o);
}
function papVueSuivi(){
  var l=getPapiers().slice().sort(function(a,b){return (b.creeLe||0)-(a.creeLe||0);});
  var c=function(e){ return l.filter(function(d){return d.etat===e;}).length; };
  var h='<div class="pap-chiffres" id="pap-chiffres">'+
    [["À lire",c("a_lire")],["À vérifier",c("lu")],["À valider",c("saisi")],["Validés",c("valide")]].map(function(x){return '<div><b>'+x[1]+'</b><span>'+x[0]+'</span></div>';}).join("")+'</div>';
  if(!l.length) return h+gmVide({icone:"licence",titre:"Aucun papier pour l'instant",texte:"Scanne les fiches papier du club : l'appli les lit, quelqu'un vérifie, le dirigeant valide.",bouton:{label:"Scanner des papiers",action:"papOnglet('scan')"}});
  var lib={a_lire:"À lire",lu:"À vérifier",saisi:"À valider",valide:"Validé"};
  h+='<div class="pap-card">'+l.map(function(d){
    var ch=d.champs||{}, nom=((ch.prenom||"")+" "+(ch.nom||"")).trim()||"Papier pas encore lu";
    var qui=[d.creeParNom?"scanné par "+d.creeParNom:"",d.saisiParNom?"vérifié par "+d.saisiParNom:"",d.validePar?"validé par "+d.validePar:""].filter(Boolean).join(" · ");
    return '<div class="pap-suivi"><div><b>'+authEsc(nom)+'</b><span>'+authEsc(qui)+(d.creeLe?' · '+new Date(d.creeLe).toLocaleDateString("fr-FR"):'')+'</span></div>'+
      (d.etat==="valide"&&d.licenceCode?'<button type="button" class="pap-pill" onclick="openLicenceDetail(\''+gmJs(d.licenceCode)+'\')">Ouvrir la fiche</button>':'<span class="pap-tag'+(d.etat==="saisi"?' bleu':d.etat==="lu"?' jaune':'')+'">'+lib[d.etat]+'</span>')+'</div>';
  }).join("")+'</div>';
  h+='<div class="pap-p pap-petit" style="text-align:center">Les scans restent attachés aux fiches, comme preuve. Les originaux signés restent au club.</div>';
  return h;
}

// ── Fiche licence : le papier d'origine ─────────────────────────────────
function papFicheHtml(lic){
  var p=lic&&lic.fiche&&lic.fiche.papier; if(!p||!p.scans||!p.scans.length) return "";
  return '<div class="pap-card" style="margin-top:12px"><div class="pap-h">Papier d\'origine</div>'+
    '<div class="pap-p">'+(p.charteSignee?'Charte signée sur papier. ':'')+(p.saisiPar?'Saisi par '+authEsc(p.saisiPar):'')+(p.validePar?', validé par '+authEsc(p.validePar):'')+(p.valideLe?' le '+new Date(p.valideLe).toLocaleDateString("fr-FR"):'')+'.</div>'+
    '<div class="pap-row">'+p.scans.map(function(s,i){return '<button type="button" class="pap-pill" onclick="papVoirScan(\''+gmJs(s)+'\')">Scan p. '+(i+1)+'</button>';}).join("")+'</div></div>';
}
function papVoirScan(id){
  papScanLire(id,null).then(function(src){ if(src) papZoom(src); else askAlert("Scan introuvable."); })
    .catch(function(){ askAlert("Scan indisponible (connexion ?)."); });
}
