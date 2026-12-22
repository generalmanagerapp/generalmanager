// Signature personnelle du président et du secrétaire : clubs/{clubId}/signatures/{uid}.
// Lue et écrite par son propriétaire seul (firestore.rules). Jamais copiée sur l'appareil (ni localStorage).
// Une image, comme un scan : ce n'est pas une signature électronique certifiée.
var SIG_CACHE=null;   // {cle, val} en mémoire seulement

function sigRole(){
  var u=window.ASMB_USER||{}, r=u.roles||[];
  if(!u.uid||window.SUPPORT_MODE) return "";
  if(r.indexOf("dirigeant")>=0) return "dirigeant";
  return u.titre==="secretaire"&&(r.indexOf("bureau")>=0||r.indexOf("coach")>=0)?"secretaire":"";
}
function sigCle(){ var u=window.ASMB_USER||{}; return (window.CURRENT_CLUB_ID||"")+"/"+(u.uid||""); }
function sigRef(){ return window.fbDoc(window.fbDb,"signatures",window.ASMB_USER.uid); }
function sigImgOk(s){ return typeof s==="string"&&/^data:image\/(png|jpeg);base64,[A-Za-z0-9+\/=]+$/.test(s)&&s.length<300000; }
function sigEnMemoire(){ return SIG_CACHE&&SIG_CACHE.cle===sigCle()?SIG_CACHE.val:undefined; }
function sigCharger(){
  if(!sigRole()) return Promise.resolve(null);
  var cle=sigCle(); if(sigEnMemoire()!==undefined) return Promise.resolve(SIG_CACHE.val);
  if(window.GM_DEMO){ SIG_CACHE={cle:cle,val:null}; return Promise.resolve(null); }
  return window.fbGetDoc(sigRef()).then(function(sn){ var d=sn.exists()?sn.data():null; SIG_CACHE={cle:cle,val:d}; return d; });
}
function sigSauver(champs){
  if(!sigRole()) return Promise.reject(new Error("refus"));
  var cle=sigCle(), av=sigEnMemoire()||{}, u=window.ASMB_USER;
  var d={img:av.img||"",cachet:av.cachet||"",nom:((u.prenom||"")+" "+(u.nom||"")).trim().slice(0,80),le:Date.now()};
  Object.keys(champs).forEach(function(k){ d[k]=champs[k]; });
  var fin=function(){ SIG_CACHE={cle:cle,val:d}; return d; };
  return window.GM_DEMO?Promise.resolve(fin()):window.fbSetDoc(sigRef(),d).then(fin);
}
function sigSupprimer(){
  var cle=sigCle(), fin=function(){ SIG_CACHE={cle:cle,val:null}; };
  return window.GM_DEMO?Promise.resolve(fin()):window.fbDeleteDoc(sigRef()).then(fin);
}

// ── Sur un document : case « Apposer ma signature », décochée par défaut ──
// faire(bloc) : bloc = null (rien à apposer) ou {img, cachet, nom, qualite, role, initiales}.
// Les initiales sont tapées à chaque signature, jamais gardées.
// o.president : reçus fiscaux, signature du président seulement.
function sigInitialesNet(s){ return String(s||"").replace(/[^A-Za-zÀ-ÖØ-öø-ÿ.\- ]/g,"").trim().slice(0,6).toUpperCase(); }
function sigChampInitiales(){
  var i=document.createElement("input"); i.type="text"; i.className="form-input"; i.id="sig-initiales";
  i.maxLength=6; i.autocomplete="off"; i.setAttribute("autocapitalize","characters");
  i.placeholder="Vos initiales"; i.setAttribute("aria-label","Vos initiales");
  return i;
}
function sigAvant(faire,o){
  o=o||{};
  var role=sigRole();
  if(!role||(o.president&&role!=="dirigeant")) return faire(null);
  var m=sigEnMemoire();
  if(m===undefined) return sigCharger().then(function(){ sigAvant(faire,o); },function(){ faire(null); });
  if(!m||!sigImgOk(m.img)) return faire(null);
  var s=gmSheet("Générer le PDF");
  var l=document.createElement("label");
  l.style.cssText="display:flex;align-items:center;gap:12px;background:var(--card);border:1px solid var(--bdr);border-radius:var(--rs);padding:14px;margin-bottom:12px;font-size:14px;font-weight:800;color:var(--txt);cursor:pointer";
  var c=document.createElement("input"); c.type="checkbox"; c.id="sig-apposer"; c.style.cssText="width:22px;height:22px;accent-color:var(--dkg);flex:none";
  var t=document.createElement("span"); t.textContent="Apposer ma signature";
  l.appendChild(c); l.appendChild(t); s.body.appendChild(l);
  var ini=sigChampInitiales(); ini.style.cssText="display:none;margin-bottom:12px"; s.body.appendChild(ini);
  c.addEventListener("change",function(){ ini.style.display=c.checked?"":"none"; });
  gmRow(s.body).appendChild(gmBtn("Télécharger le PDF","primary",function(){
    var initiales=sigInitialesNet(ini.value);
    if(c.checked&&!initiales) return askAlert("Tapez vos initiales pour signer.");
    var bloc=c.checked?{initiales:initiales,img:m.img,cachet:sigImgOk(m.cachet)?m.cachet:"",nom:String(m.nom||""),role:role,qualite:role==="dirigeant"?"Le président":"Le secrétaire"}:null;
    s.modal.remove(); faire(bloc);
  }));
}
// Image posée dans un cadre, proportions gardées.
function sigImage(doc,img,x,y,w,h){
  var p=doc.getImageProperties(img), k=Math.min(w/p.width,h/p.height);
  doc.addImage(img,/^data:image\/png/.test(img)?"PNG":"JPEG",x,y,p.width*k,p.height*k);
}
// Hauteur prise par le bloc : 34 mm.
function sigDessiner(doc,sg,x,y){
  if(!sg) return;
  doc.setFont("helvetica","normal"); doc.setFontSize(8.5); doc.setTextColor(60,60,60);
  doc.text(sg.qualite?sg.qualite+(sg.nom?" : "+sg.nom:""):sg.nom,x,y);
  doc.text("Signé le "+new Date().toLocaleDateString("fr-FR"),x,y+4);
  try{ sigImage(doc,sg.img,x,y+6,46,18); if(sg.cachet) sigImage(doc,sg.cachet,x+48,y+2,24,24); }catch(e){ console.warn(e); }
  if(sg.initiales){
    doc.setFont("helvetica","bold"); doc.setFontSize(9); doc.setTextColor(60,60,60);
    doc.text(sg.initiales,x,y+28); doc.setFont("helvetica","normal");
    doc._gmParaphe=sg.initiales;   // posé sur chaque page à la sortie du PDF
  }
}
// Paraphe : les initiales en bas à droite de CHAQUE page (appelé par save / output, js/01-config.js).
function sigParapher(doc){
  if(!doc||!doc._gmParaphe||doc._gmParaphePose) return;
  doc._gmParaphePose=true;
  var n=doc.getNumberOfPages(), cur=doc.internal.getCurrentPageInfo().pageNumber;
  for(var i=1;i<=n;i++){
    doc.setPage(i);
    var W=doc.internal.pageSize.getWidth(), H=doc.internal.pageSize.getHeight();
    doc.setFont("helvetica","bold"); doc.setFontSize(9); doc.setTextColor(60,60,60);
    doc.text(doc._gmParaphe,W-8,H-5,{align:"right"});
  }
  doc.setPage(cur);
  doc.setProperties({keywords:"gm-paraphes-1"});   // la personne suivante se met à côté (js/15j)
}
// Bas des états financiers : « Le président » à gauche, « Le trésorier » à droite, déjà écrits à la hauteur y.
function sigBilan(doc,sg,y){
  if(!sg) return;
  var pres=sg.role==="dirigeant";   // « Le président » est déjà écrit au-dessus
  sigDessiner(doc,pres?Object.assign({},sg,{qualite:""}):sg,pres?22:78,y+5);
}

// ── Paramètres › Mon compte › Ma signature ──
function sigBlocParam(){
  var b=document.createElement("div"); b.className="param-block"; b.setAttribute("data-sec","signature"); b.style.display="none";
  var h=document.createElement("div"); h.className="sec"; h.textContent="Ma signature";
  var c=document.createElement("div"); c.id="sig-param";
  c.style.cssText="margin:0 12px 8px;background:var(--card);border:1px solid var(--bdr);border-radius:var(--rs);padding:14px";
  b.appendChild(h); b.appendChild(c);
  return b;
}
function sigPeindreParams(){
  var c=document.getElementById("sig-param"); if(!c) return;
  var bloc=c.parentNode, role=sigRole();
  bloc.style.display=role?"":"none";
  c.textContent="";
  if(!role) return;
  sigCharger().then(function(m){
    c.textContent="";
    var info=document.createElement("div");
    info.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
    info.textContent=role==="dirigeant"?"Vous seul la voyez et pouvez l'apposer, sur les reçus fiscaux, bilans, conventions, factures et PV d'assemblée générale. Ce n'est pas une signature certifiée."
      :"Vous seul la voyez et pouvez l'apposer, sur les bilans, conventions, factures et PV d'assemblée générale. Ce n'est pas une signature certifiée.";
    c.appendChild(info);
    [["img","Signature"],["cachet","Cachet du club"]].forEach(function(x){
      if(!m||!sigImgOk(m[x[0]])) return;
      var t=document.createElement("div"); t.style.cssText="font-size:11px;font-weight:800;color:var(--mut);margin-bottom:4px"; t.textContent=x[1];
      var i=document.createElement("img"); i.alt=x[1]; i.src=m[x[0]];
      i.style.cssText="display:block;max-width:100%;max-height:90px;background:#fff;border:1px solid var(--bdr);border-radius:10px;padding:6px;margin-bottom:10px";
      c.appendChild(t); c.appendChild(i);
    });
    var r=gmRow(c);
    r.appendChild(gmBtn("Dessiner ma signature","primary",sigPad));
    r.appendChild(gmBtn("Importer une photo","soft",function(){ sigChoisirFichier("img"); }));
    r.appendChild(gmBtn("Ajouter le cachet","soft",function(){ sigChoisirFichier("cachet"); }));
    if(m&&m.cachet) r.appendChild(gmBtn("Retirer le cachet","ghost",function(){ sigSauver({cachet:""}).then(sigPeindreParams,sigEchec); }));
    if(m) r.appendChild(gmBtn("Supprimer","danger",function(){
      askConfirm("Supprimer votre signature et le cachet ?",{danger:true,confirmText:"Supprimer"}).then(function(ok){ if(ok) sigSupprimer().then(sigPeindreParams,sigEchec); });
    }));
  },function(){ c.textContent="Impossible de charger la signature (connexion ?)."; });
}
function sigEchec(){ askAlert("Enregistrement impossible (connexion ?)."); }
function sigEnregistrer(champ,img){
  if(!sigImgOk(img)) return askAlert("Image trop lourde ou illisible : essayez une autre photo.");
  var o={}; o[champ]=img;
  sigSauver(o).then(function(){ showToast("Enregistré"); sigPeindreParams(); },sigEchec);
}
function sigPad(){
  var s=gmSheet("Ma signature"), zone=document.createElement("div"); s.body.appendChild(zone);
  var pad=dosPadSignature(zone);
  gmRow(s.body).appendChild(gmBtn("Enregistrer","primary",function(){
    if(pad.vide()) return askAlert("Signez dans le cadre avant d'enregistrer.");
    var img=pad.image(); s.modal.remove(); sigEnregistrer("img",img);
  }));
}
// Photo d'une signature ou d'un cachet : réduite, et le papier blanc rendu transparent.
function sigChoisirFichier(champ){
  var i=document.createElement("input"); i.type="file"; i.accept="image/*";
  i.addEventListener("change",function(){
    var f=i.files&&i.files[0]; if(!f) return;
    var u=URL.createObjectURL(f), im=new Image();
    im.onload=function(){
      var max=champ==="cachet"?400:600, r="";
      for(var n=0;n<3;n++){ r=sigPreparer(im,max); if(sigImgOk(r)) break; max=Math.round(max*0.7); }
      URL.revokeObjectURL(u); sigEnregistrer(champ,r);
    };
    im.onerror=function(){ URL.revokeObjectURL(u); askAlert("Image trop lourde ou illisible : essayez une autre photo."); };
    im.src=u;
  });
  i.click();
}
function sigPreparer(im,max){
  var k=Math.min(1,max/Math.max(im.width,im.height)), c=document.createElement("canvas");
  c.width=Math.max(1,Math.round(im.width*k)); c.height=Math.max(1,Math.round(im.height*k));
  var x=c.getContext("2d"); x.drawImage(im,0,0,c.width,c.height);
  var d=x.getImageData(0,0,c.width,c.height); sigBlancTransparent(d.data); x.putImageData(d,0,0);
  return c.toDataURL("image/png");
}
// Pixels clairs (le papier) : transparents, avec un fondu pour ne pas créer d'escalier.
function sigBlancTransparent(p){
  for(var i=0;i<p.length;i+=4){
    var l=0.299*p[i]+0.587*p[i+1]+0.114*p[i+2];
    if(l>=190) p[i+3]=0; else if(l>150) p[i+3]=Math.round(p[i+3]*(190-l)/40);
  }
}
