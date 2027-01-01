/* ===== 06l-carte.js — Carte joueur, et parent rattaché à son enfant par e-mail =====
   La carte se compose toute seule à partir de la fiche joueur (players/{id}) : photo, nom, prénom,
   naissance, catégorie, numéro de licence. Ce qui manque, la famille l'ajoute (cartes/{id}) ou le club
   (dans la fiche) ; la fiche du club l'emporte. La licence FFBB se joint en PDF ou en photo
   (cartes_ffbb/{id}). Lue par le staff et par le compte rattaché à ce joueur seulement (firestore.rules).
   Rattachement : l'e-mail confirmé du compte est cherché sur les fiches validées (fonction clubCompte,
   action « rattacher », functions/rattacher.js). */

// Côté club (dirigeant, coach, délégué aux licences) ou côté famille : la vue en cours décide.
function carteCoteClub(){
  var vue=localStorage.getItem("asmb_profile");
  if(vue==="parent"||vue==="joueur"||vue==="benevole") return false;
  return (typeof isStaffUser==="function"&&isStaffUser())||(typeof hasModulePermission==="function"&&hasModulePermission("licences"));
}
// Ce que la carte affiche : la fiche du club d'abord, sinon ce qui a été ajouté sur la carte.
function carteInfos(p,c){
  p=p||{}; c=c||{};
  var num=String(p.numLicence||"").trim(); if(num==="0C") num="";
  var photo=/^data:image\/|^https:\/\//.test(p.photo||"")?p.photo:(/^data:image\//.test(c.photo||"")?c.photo:"");
  return {prenom:p.prenom||"", nom:p.nom||"", cat:p.cat||"", naissance:p.naissance||c.naissance||"",
    num:num||String(c.num||"").trim(), photo:photo, ffbb:String(c.ffbb||""), fille:p.genre==="F", valide:p.licence==="ok"};
}
function carteLireDoc(coll,id){
  if(!window.fbGetDoc||!window.fbDoc) return Promise.resolve(null);
  return window.fbGetDoc(window.fbDoc(window.fbDb,coll,String(id))).then(function(s){ return s&&s.exists()?s.data():null; }).catch(function(){ return null; });
}
function carteJoueur(pid){
  var local=getPlayers().find(function(x){ return String(x.id)===String(pid); })||null;
  if(carteCoteClub()) return Promise.resolve(local);
  return carteLireDoc("players",pid).then(function(d){ return d?Object.assign({},local||{},d):local; });
}

function carteOuvrir(pid){
  var s=gmSheet("Carte du joueur"); s.body.innerHTML='<div class="empty-state">Chargement…</div>';
  Promise.all([carteJoueur(pid),carteLireDoc("cartes",pid)]).then(function(r){
    if(!r[0]){ s.body.innerHTML='<div class="empty-state">Fiche introuvable.</div>'; return; }
    cartePeindre(s,String(pid),r[0],r[1]||{});
  });
}
function cartePeindre(s,pid,p,c){
  var i=carteInfos(p,c), mineur=localStorage.getItem("asmb_profile")==="joueur"&&!joueurMajeur(p); // un mineur ne voit pas sa licence : c'est pour ses parents
  var champ=function(t,v){ return '<div style="margin-bottom:8px"><div style="font-size:10px;letter-spacing:1px;text-transform:uppercase;color:#7a8099;font-weight:700">'+t+'</div>'+v+'</div>'; };
  var fort=function(v){ return '<div data-notr style="font-size:15px;font-weight:800">'+authEsc(v)+'</div>'; };
  var ajout=function(act,txt){ return '<button type="button" data-carte="'+act+'" style="margin-top:3px;background:#E8670A;color:#fff;border:0;border-radius:12px;font-size:12px;font-weight:800;padding:6px 12px;cursor:pointer">'+txt+'</button>'; };
  var lien=function(act,txt){ return '<button type="button" data-carte="'+act+'" style="background:none;border:0;padding:4px 0 0;color:#B45309;font-size:12px;font-weight:700;text-decoration:underline;cursor:pointer">'+txt+'</button>'; };
  var photoAjoutee=i.photo&&i.photo===c.photo, numAjoute=i.num&&i.num===String(c.num||"").trim();
  var photo=i.photo
    ? '<div style="flex:none;text-align:center"><img src="'+authEsc(i.photo)+'" alt="" style="display:block;width:104px;height:132px;object-fit:cover;border-radius:14px">'+(photoAjoutee?lien("photo","Changer"):'')+'</div>'
    : '<button type="button" data-carte="photo" style="width:104px;height:132px;flex:none;border:2px dashed #8d99c4;border-radius:14px;background:#eef1fb;color:#4a5680;font-size:12px;font-weight:800;cursor:pointer">Ajouter la photo</button>';
  var h='<div style="background:linear-gradient(150deg,#fff,#e9edf9);color:#16203f;border-radius:20px;overflow:hidden;box-shadow:0 8px 24px rgba(0,0,0,.25)">'+
    '<div style="display:flex;justify-content:space-between;gap:10px;padding:12px 16px;background:#16203f;color:#fff;font-size:12px;font-weight:800;letter-spacing:.5px;text-transform:uppercase"><span data-notr>'+authEsc(clubLabel(""))+'</span><span data-notr>'+authEsc(getCurrentSeason())+'</span></div>'+
    '<div style="display:flex;gap:14px;padding:16px">'+photo+'<div style="flex:1;min-width:0;overflow-wrap:anywhere">'+
      '<div data-notr style="font-size:13px;font-weight:700;color:#5a627f">'+authEsc(i.prenom)+'</div><div data-notr style="font-size:22px;font-weight:900;text-transform:uppercase;line-height:1.1;margin-bottom:10px">'+authEsc(i.nom)+'</div>'+
      champ(i.fille?"Née le":"Né le", i.naissance?fort(i.naissance.split("-").reverse().join("/")):'<input type="date" id="carte-naissance" aria-label="Date de naissance" style="max-width:100%;border:1px solid #c5cbe0;border-radius:8px;padding:5px;font:inherit;font-size:13px">')+
      champ("Catégorie", fort(i.cat||"—"))+
      (mineur?"":champ("N° de licence", i.num?fort(i.num)+(numAjoute?lien("num","Modifier"):''):ajout("num","+ Ajouter")))+
    '</div></div>'+
    (i.valide&&!mineur?'<div style="border-top:1px solid #d5daec;padding:11px 16px;font-size:13px;font-weight:800;color:#168a52;text-align:right">✓ Licence validée</div>':'')+
  '</div>'+
  (mineur?"":'<div class="sec" style="padding:16px 0 8px">Licence FFBB</div>');
  h+=mineur?"":i.ffbb
    ? '<div style="display:flex;gap:8px"><button type="button" data-carte="voir" style="flex:1;padding:12px;border-radius:var(--rx);background:var(--dkg);color:#fff;border:0;font-size:12px;font-weight:700;cursor:pointer">Voir la licence FFBB</button><button type="button" data-carte="ffbb" style="padding:12px 16px;border-radius:var(--rx);background:var(--bdr);color:var(--txt);border:0;font-size:12px;font-weight:700;cursor:pointer">Remplacer</button></div>'
    : '<button type="button" data-carte="ffbb" style="width:100%;padding:12px;border-radius:var(--rx);border:1.5px dashed var(--bdr);background:transparent;color:var(--txt);font-size:12px;font-weight:700;cursor:pointer">Joindre la licence FFBB (PDF ou photo)</button>';
  h+='<div id="carte-scan" style="margin-top:12px"></div>';
  s.body.innerHTML=h;
  var refaire=function(){ carteJoueur(pid).then(function(p2){ carteLireDoc("cartes",pid).then(function(c2){ cartePeindre(s,pid,p2||p,c2||c); }); }); };
  var date=s.body.querySelector("#carte-naissance");
  if(date) date.addEventListener("change",function(){ if(/^(19|20)\d\d-\d\d-\d\d$/.test(date.value)) carteEnregistrer(pid,{naissance:date.value}).then(refaire); });
  s.body.querySelectorAll("[data-carte]").forEach(function(b){
    b.addEventListener("click",function(){
      var act=b.dataset.carte;
      if(act==="photo") carteChoisir("image/*",function(f){ carteImage(f,420,190000).then(function(url){ return carteEnregistrer(pid,{photo:url}); }).then(refaire).catch(carteErreur); });
      else if(act==="num") askPrompt("Numéro de licence",{placeholder:"Ex : BC123456",confirmText:"Enregistrer"}).then(function(v){ v=(v||"").trim().slice(0,20); if(v) carteEnregistrer(pid,{num:v}).then(refaire).catch(carteErreur); });
      else if(act==="ffbb") carteChoisir("image/*,application/pdf",function(f){ carteJoindre(pid,f).then(refaire).catch(carteErreur); });
      else if(act==="voir") carteVoir(pid,s.body.querySelector("#carte-scan"));
    });
  });
}
function carteErreur(e){ askAlert(e&&e.message==="lourd"?"Fichier trop lourd (700 Ko maximum). Prenez plutôt une photo du document.":"Enregistrement impossible. Vérifiez la connexion et réessayez."); }
function carteChoisir(types,suite){
  var i=document.createElement("input"); i.type="file"; i.accept=types;
  i.onchange=function(){ var f=i.files&&i.files[0]; if(f) suite(f); };
  i.click();
}
// Photo réduite en JPEG, assez petite pour tenir dans la fiche.
function carteImage(file,cote,max){
  return new Promise(function(ok,non){
    var u=URL.createObjectURL(file), img=new Image();
    img.onload=function(){
      URL.revokeObjectURL(u);
      var k=Math.min(1,cote/Math.max(img.width,img.height)), c=document.createElement("canvas");
      c.width=Math.max(1,Math.round(img.width*k)); c.height=Math.max(1,Math.round(img.height*k));
      var x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height); x.drawImage(img,0,0,c.width,c.height);
      var q=0.88, d=c.toDataURL("image/jpeg",q);
      while(d.length>max&&q>0.4){ q-=0.1; d=c.toDataURL("image/jpeg",q); }
      if(d.length>max) non(new Error("lourd")); else ok(d);
    };
    img.onerror=function(){ URL.revokeObjectURL(u); non(new Error("image")); };
    img.src=u;
  });
}
function carteJoindre(pid,file){
  var pdf=file.type==="application/pdf"||/\.pdf$/i.test(file.name||"");
  var lire=pdf?new Promise(function(ok,non){
    if(file.size>700000) return non(new Error("lourd"));
    var r=new FileReader(); r.onload=function(){ ok("data:application/pdf;base64,"+String(r.result).split(",")[1]); }; r.onerror=non; r.readAsDataURL(file);
  }):carteImage(file,1600,900000);
  return lire.then(function(data){
    return window.fbSetDoc(window.fbDoc(window.fbDb,"cartes_ffbb",pid),{data:data,maj:Date.now()})
      .then(function(){ return window.fbSetDoc(window.fbDoc(window.fbDb,"cartes",pid),{ffbb:pdf?"pdf":"photo",maj:Date.now()},{merge:true}); })
      .then(function(){ showToast("Enregistré"); });
  });
}
function carteVoir(pid,zone){
  carteLireDoc("cartes_ffbb",pid).then(function(d){
    var data=d&&String(d.data||"");
    if(data&&data.indexOf("data:image/jpeg;base64,")===0){ zone.innerHTML='<img src="'+authEsc(data)+'" alt="Licence FFBB" style="width:100%;border-radius:12px">'; return; }
    if(data&&data.indexOf("data:application/pdf;base64,")===0){
      zone.innerHTML='<a data-pdf="licence-ffbb.pdf" download="licence-ffbb.pdf" style="display:block;text-align:center;padding:12px;border-radius:var(--rx);background:var(--bdr);color:var(--txt);font-size:12px;font-weight:700;text-decoration:none">Ouvrir le PDF</a>';
      zone.firstChild.href=data; return;
    }
    zone.innerHTML='<div class="empty-state">Document introuvable.</div>';
  });
}
// Ajout sur la carte. Le numéro et la naissance saisis par le club vont dans la fiche du joueur ; le reste
// (et tout ce que la famille saisit) va sur la carte : la photo ne passe ainsi jamais dans le trombinoscope.
function carteEnregistrer(pid,champs){
  if(carteCoteClub()){
    var liste=getPlayers(), p=liste.find(function(x){ return String(x.id)===pid; });
    if(p&&champs.num!==undefined){ var lic=licenceDuJoueur(p); numLicenceEnregistrer(p.id,lic&&lic.code,champs.num); showToast("Enregistré"); return Promise.resolve(); }
    if(p&&champs.naissance!==undefined){ p.naissance=champs.naissance; savePlayers(liste); showToast("Enregistré"); return Promise.resolve(); }
  }
  return window.fbSetDoc(window.fbDoc(window.fbDb,"cartes",pid),Object.assign({maj:Date.now()},champs),{merge:true}).then(function(){ showToast("Enregistré"); });
}

// Accueil famille : la carte de chaque enfant, ou le moyen de retrouver sa fiche.
function carteAccueil(){
  var el=document.getElementById("parent-cartes"); if(!el) return;
  var moi=localStorage.getItem("asmb_profile")==="joueur";
  var ids=(window.ASMB_USER&&window.ASMB_USER.linkedPlayerIds)||[];
  var style="display:flex;align-items:center;gap:8px;width:100%;padding:13px 14px;margin-bottom:8px;border-radius:var(--rs);background:var(--card);border:1px solid var(--bdr);color:var(--txt);font-size:13px;font-weight:800;cursor:pointer;text-align:left";
  el.innerHTML="";
  (moi?getParentChildren():[parentEnfant()].filter(Boolean)).forEach(function(c){
    var b=document.createElement("button"); b.type="button"; b.style.cssText=style; b.setAttribute("data-carte-enfant","");
    b.innerHTML=moi?'<span>🪪 Ma carte</span>':'<span>🪪 Carte de</span> <span data-notr>'+authEsc(c.prenom||"")+'</span>';
    b.addEventListener("click",function(){ carteOuvrir(c.id); }); el.appendChild(b);
  });
  if(!ids.length&&!moi&&window.fbAuth&&window.fbAuth.currentUser){
    var r=document.createElement("button"); r.type="button"; r.style.cssText=style; r.textContent="Retrouver la fiche de mon enfant";
    r.addEventListener("click",function(){ emailRattacher(null); }); el.appendChild(r);
  }
}

// ── Rattachement par e-mail confirmé ──
// `sinon` : la suite quand on ne peut pas rattacher (demande au coach) ; absente depuis l'accueil.
function emailRattacher(sinon){
  var u=window.fbAuth&&window.fbAuth.currentUser;
  if(!u||!u.email){ if(sinon) sinon(); return; }
  var s=gmSheet("Retrouver la fiche de mon enfant"), fini=false;
  var suite=function(){ s.modal.remove(); };
  carteAFermeture(s,function(){ if(!fini){ fini=true; if(sinon) sinon(); } });
  var chercher=function(){
    s.body.innerHTML='<div class="empty-state">Recherche…</div>';
    u.getIdToken(true).then(function(){ return mcAppel({action:"rattacher"}); }).then(function(j){
      var l=j.enfants||[];
      if(!l.length){ askAlert("Aucune fiche validée avec cet e-mail. Demandez au club de l'ajouter sur la fiche de votre enfant."); suite(); return; }
      fini=true; s.modal.remove();
      askAlert("Fiche trouvée : "+l.map(function(p){ return p.prenom+" "+p.nom; }).join(", ")).then(function(){ location.reload(); });
    }).catch(function(){ askAlert("Recherche impossible pour le moment. Réessayez plus tard."); suite(); });
  };
  if(u.emailVerified){ chercher(); return; }
  s.body.innerHTML='<div style="font-size:13px;color:var(--txt2);line-height:1.5;margin-bottom:6px">Confirmez d\'abord votre e-mail. Il doit être celui donné au club.</div><div data-notr style="font-size:14px;font-weight:800;color:var(--txt);margin-bottom:12px;overflow-wrap:anywhere">'+authEsc(u.email)+'</div><div id="em-actions" style="display:flex;flex-direction:column;gap:8px"></div>';
  var z=s.body.querySelector("#em-actions");
  var envoyer=gmBtn("Recevoir le lien de confirmation","primary",function(b){
    b.disabled=true;
    window.fbSendVerification(u).then(function(){
      envoyer.remove();
      var info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);line-height:1.5"; info.textContent="Lien envoyé. Ouvrez-le (regardez aussi les indésirables), puis revenez ici."; z.insertBefore(info,z.firstChild);
      z.insertBefore(gmBtn("J'ai confirmé mon e-mail","primary",function(){
        u.reload().then(function(){ if(u.emailVerified) chercher(); else showToast("Pas encore confirmé"); }).catch(function(){ showToast("Connexion impossible"); });
      }),info.nextSibling);
    }).catch(function(){ b.disabled=false; showToast("Envoi impossible, réessayez plus tard"); });
  });
  z.appendChild(envoyer);
  z.appendChild(gmBtn("Plus tard","soft",suite));
}

// Appelle `apres` quand la fenêtre se ferme, quelle que soit la façon.
function carteAFermeture(s,apres){
  s.modal.remove=function(){ if(!s.modal.parentNode) return; s.modal.parentNode.removeChild(s.modal); apres(); };
}

// Fenêtre « parent » : téléphone et e-mail ensemble.
function parentRejoindre(suite){
  var u=window.fbAuth&&window.fbAuth.currentUser, mail=(u&&u.email)||(window.ASMB_USER&&window.ASMB_USER.email)||"";
  var s=gmSheet("Rejoindre en tant que parent"), tel="";
  carteAFermeture(s,function(){ suite(tel); });
  s.body.innerHTML='<label for="pr-tel" style="display:block;font-size:12px;font-weight:700;color:var(--mut);margin-bottom:4px">Votre numéro de téléphone</label>'+
    '<input class="form-input" id="pr-tel" type="tel" inputmode="tel" maxlength="20" placeholder="Le même que celui fourni au club" style="width:100%;margin-bottom:12px">'+
    (mail?'<div style="font-size:12px;font-weight:700;color:var(--mut)">Votre e-mail</div><div data-notr style="font-size:14px;font-weight:800;color:var(--txt);overflow-wrap:anywhere">'+authEsc(mail)+'</div><div style="font-size:12px;color:var(--mut);margin:4px 0 14px;line-height:1.5">La fiche de votre enfant est retrouvée avec cet e-mail.</div>':'')+
    '<div id="pr-ok"></div>';
  s.body.querySelector("#pr-ok").appendChild(gmBtn("Rejoindre","primary",function(){
    tel=s.body.querySelector("#pr-tel").value.trim().replace(/\s+/g,"");
    s.modal.remove();
  }));
}
