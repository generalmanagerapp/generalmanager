/* ===== 14z-ag-pv.js — PV d'assemblée générale : l'écran =====
   Ouvert depuis l'AG (onglet « PV ») par le dirigeant ou le secrétaire seulement. Deux vues :
   « rédiger » (une carte par rubrique, texte type en jaune) et « mise en forme » (la feuille, barre comme dans
   un traitement de texte, pièces jointes déplacées au doigt). Contenu et PDF : 14z-ag-pv-modele.js.
   Enregistré dans clubs/{id}/ag_pv/{eventId}, pièces découpées en {eventId}__{pièce}_{n} (règles : ces deux comptes). */

var PV_DEMO={};
var PV_PIECES_MAX=10, PV_PDF_MAX=4*1024*1024;

function pvPeut(){ return typeof sigRole==="function"&&!!sigRole(); }
function pvRef(id){ return window.fbDoc(window.fbDb,"ag_pv",String(id)); }

// Lit le PV, les présents et les votes, puis ouvre l'écran. Rien n'est écrit tant qu'on ne change rien.
function pvOuvrir(eid){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e||!pvPeut()) return;
  if(window.GM_DEMO){ var d=PV_DEMO[eid]||{}; return pvEcran(e,d.pv||null,d.donnees||{},[],[]); }
  if(!window.fbGetDoc) return askAlert("Connexion en cours, réessayez dans un instant.");
  showToast("Ouverture…");
  var liste=function(c){
    var q=window.fbQuery(window.fbCollection(window.fbDb,c),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("eventId","==",String(eid)));
    return window.fbGetDocs(q).then(function(sn){ var l=[]; sn.forEach(function(x){ var v=x.data(); v._id=x.id; l.push(v); }); return l; }).catch(function(){ return null; });
  };
  Promise.all([window.fbGetDoc(pvRef(eid)),liste("ag_presences"),liste("ag_votes")]).then(function(r){
    var pv=r[0].exists()?r[0].data():null, donnees={};
    var pieces=((pv&&pv.blocs)||[]).filter(function(b){ return b.t==="pj"&&b.n>0; });
    return Promise.all(pieces.map(function(b){
      var morceaux=[]; for(var n=0;n<b.n;n++) morceaux.push(window.fbGetDoc(pvRef(eid+"__"+b.id+"_"+n)));
      return Promise.all(morceaux).then(function(sns){ if(sns.every(function(s){ return s.exists(); })) donnees[b.id]=sns.map(function(s){ return s.data().data; }).join(""); });
    })).then(function(){ pvEcran(e,pv,donnees,r[1],r[2]); });
  }).catch(function(x){ console.warn("pv",x); askAlert("Impossible d'ouvrir le PV pour l'instant. Réessayez avec du réseau."); });
}

// ── Feuille à l'écran ↔ morceaux de texte ──
function pvEcrire(el,runs){
  el.textContent="";
  (runs||[]).forEach(function(r){
    var n=document.createTextNode(r.x);
    var habiller=function(tag){ var w=document.createElement(tag); w.appendChild(n); n=w; return w; };
    if(r.u) habiller("u"); if(r.i) habiller("i"); if(r.b) habiller("b");
    if(r.f||r.s){ var f=habiller("font"); if(r.f) f.setAttribute("face",PV_POLICES[r.f].css); if(r.s) f.style.fontSize=r.s+"pt"; }
    el.appendChild(n);
  });
}
function pvLire(el){
  var out=[];
  (function voir(n,st){
    Array.prototype.forEach.call(n.childNodes,function(c){
      if(c.nodeType===3){ if(c.data) out.push(Object.assign({},st,{x:c.data.replace(/\u00a0/g," ")})); return; }
      if(c.nodeType!==1) return;
      var t=c.tagName, s=Object.assign({},st);
      if(t==="BR"){ out.push(Object.assign({},st,{x:"\n"})); return; }
      if((t==="DIV"||t==="P")&&out.length&&!/\n$/.test(out[out.length-1].x)) out.push({x:"\n"});
      if(t==="B"||t==="STRONG"||/^(bold|[6-9]00)$/.test(c.style.fontWeight)) s.b=true;
      if(t==="I"||t==="EM"||c.style.fontStyle==="italic") s.i=true;
      if(t==="U"||/underline/.test(c.style.textDecoration||c.style.textDecorationLine||"")) s.u=true;
      var f=pvCleCss((t==="FONT"&&c.getAttribute("face"))||c.style.fontFamily); if(f) s.f=f;
      var m=String(c.style.fontSize||"").match(/^(\d+(?:\.\d+)?)pt$/); if(m) s.s=Math.round(+m[1]);
      voir(c,s);
    });
  })(el,{});
  // Le saut de ligne que le navigateur garde en fin de zone ne fait pas partie du texte.
  if(el.lastChild&&el.lastChild.nodeName==="BR"&&out.length) out.pop();
  return pvNetRuns(out);
}
// Polices ajoutées : déclarées une fois, le navigateur ne les télécharge que si elles sont utilisées.
var PV_DECLAREES=false;
function pvDeclarerPolices(){
  if(PV_DECLAREES||typeof FontFace!=="function"||!document.fonts) return; PV_DECLAREES=true;
  Object.keys(PV_POLICES).forEach(function(k){
    if(!PV_POLICES[k].fichier) return;
    PV_STYLES.forEach(function(s){
      document.fonts.add(new FontFace("PV "+k,"url(fonts/pv/"+k+"-"+s[0]+".ttf)",{weight:s[0].indexOf("b")>=0?"700":"400",style:s[0].indexOf("i")>=0?"italic":"normal"}));
    });
  });
}

// ── Écran ──
function pvEcran(e,enregistre,donnees,presences,votes){
  var ancien=document.getElementById("pv-ecran"); if(ancien) ancien.remove();
  pvDeclarerPolices();
  var eid=e.id, cfg=agCfg(e), pv=pvActualiser(enregistre,e,cfg,presences,votes);
  var auto=pvDonnees(e,cfg,presences,votes), modele=pvModele(e,cfg);
  var vue="rediger", ici="", choix=null, minuteur=null, aEnregistrer=false;

  var o=document.createElement("div"); o.id="pv-ecran";
  o.innerHTML='<div class="pv-tete"><button type="button" class="pv-retour" aria-label="Retour">‹</button><div><div class="pv-titre">Procès-verbal</div><div class="pv-etat" role="status"></div></div></div>'+
    '<div class="pv-barre" style="display:none"></div><div class="pv-corps"></div><div class="pv-bas"></div>';
  document.body.appendChild(o);
  var barre=o.querySelector(".pv-barre"), corps=o.querySelector(".pv-corps"), bas=o.querySelector(".pv-bas"), etat=o.querySelector(".pv-etat");
  o.querySelector(".pv-retour").addEventListener("click",function(){ if(vue==="forme") return montrer("rediger"); fermer(); });

  function fermer(){ enregistrer(true); document.removeEventListener("selectionchange",suivre); o.remove(); }
  function el(tag,cls,texte,parent){ var x=document.createElement(tag); if(cls) x.className=cls; if(texte!=null) x.textContent=texte; if(parent) parent.appendChild(x); return x; }
  function bouton(texte,cls,action,parent){ var b=el("button",cls,texte,parent); b.type="button"; b.addEventListener("click",action); return b; }
  function trouver(id){ return pv.blocs.filter(function(b){ return b.id===id; })[0]; }

  // ── Enregistrement ──
  function change(){
    aEnregistrer=true;
    if(window.GM_DEMO){ PV_DEMO[eid]={pv:pv,donnees:donnees}; aEnregistrer=false; return; }
    clearTimeout(minuteur); minuteur=setTimeout(enregistrer,1500);
  }
  function enregistrer(){
    clearTimeout(minuteur);
    if(!aEnregistrer||window.GM_DEMO) return;
    aEnregistrer=false; etat.textContent="Enregistrement…";
    var d=Object.assign(pvNet(pv),{eventId:String(eid),type:"pv",le:Date.now(),par:(window.ASMB_USER||{}).uid||""});
    window.fbSetDoc(pvRef(eid),d).then(function(){ etat.textContent="Enregistré"; },function(x){ console.warn("pv",x); aEnregistrer=true; etat.textContent="Non enregistré (connexion ?)"; });
  }

  function montrer(v){
    vue=v; ici=""; choix=null;
    barre.style.display=v==="forme"?"":"none";
    bas.textContent="";
    if(v==="forme"){
      peindreFeuille();
      bouton("‹ Corriger","pv-b",function(){ montrer("rediger"); },bas);
      bouton("Télécharger le PDF","pv-b",function(){ produire(docsPartagerFichier); },bas).classList.add("prim");
      if(typeof docsGestionnaire==="function"&&docsGestionnaire()) bouton("Ranger dans les documents","pv-b",function(){
        produire(function(f){ return docsAjouter([f],"autre",false); });
      },bas);
    } else {
      peindreChamps();
      bouton("Voir le PV","pv-b",function(){ montrer("forme"); },bas).classList.add("prim");
    }
    corps.scrollTop=0;
  }

  // ── Vue « rédiger » ──
  function peindreChamps(){
    corps.textContent="";
    var alerte=el("div","pv-alerte",null,corps); alerte.setAttribute("role","status");
    function compter(){
      var n=pvReste(pv);
      alerte.textContent=n?"En jaune, à corriger ou valider : "+n:"Tout est vérifié, le PV est prêt.";
      alerte.className="pv-alerte"+(n?"":" fini");
    }
    pv.blocs.forEach(function(b){
      if(b.t!=="sec") return;
      var c=el("div","pv-carte",null,corps); c.setAttribute("data-id",b.id);
      var h=el("div","pv-h",null,c);
      var nom;
      if(b.libre){
        nom=el("input","pv-nom",null,h); nom.value=b.titre; nom.maxLength=120; nom.placeholder="Titre de la rubrique"; nom.setAttribute("aria-label","Titre de la rubrique");
        nom.addEventListener("input",function(){ b.titre=nom.value; change(); });
      } else el("b",null,b.titre,h).setAttribute("data-notr","");
      el("span","pv-badge",b.auto?"repris de l'appli":b.fixe?"obligatoire":b.facultatif?"facultatif":"",h);
      var pied, champ;
      if(b.auto){
        el("div","pv-auto",pvTexte(b),c).setAttribute("data-notr","");
        pied=el("div","pv-pied",null,c);
        bouton("Modifier","pv-lien",function(){ b.auto=false; b.vu=true; change(); peindreChamps(); },pied);
      } else {
        champ=el("textarea",pvAVoir(b)?"jaune":"",null,c); champ.value=pvTexte(b); champ.setAttribute("data-notr","");
        champ.setAttribute("aria-label",b.titre||"Texte"); champ.maxLength=6000;
        champ.rows=Math.max(b.id==="pres"||b.id==="sec"?1:2,champ.value.split("\n").length);
        if(b.id==="pres"||b.id==="sec") champ.placeholder="Prénom Nom";
        pied=el("div","pv-pied",null,c);
        var ok=bouton("✓ C'est exact","pv-b",function(){ b.vu=true; champ.className=""; ok.style.display="none"; change(); compter(); },pied);
        ok.style.display=pvAVoir(b)&&pvTexte(b)?"":"none";
        champ.addEventListener("input",function(){ pvSaisir(b,champ.value); champ.className=pvAVoir(b)?"jaune":""; ok.style.display="none"; change(); compter(); });
        if(auto[b.id]) bouton("Reprendre de l'appli","pv-lien",function(){ b.runs=pvRuns(auto[b.id]); b.auto=true; change(); peindreChamps(); },pied);
      }
      if(!b.fixe) bouton("Retirer","pv-lien",function(){
        pv.blocs.splice(pv.blocs.indexOf(b),1); if(!b.libre) pv.retires.push(b.id); change(); peindreChamps();
      },pied).classList.add("rouge");
    });
    var plus=el("div","pv-plus",null,corps);
    bouton("+ Ajouter une rubrique","pv-b",function(){
      var n={id:"x"+Date.now().toString(36),t:"sec",titre:"",runs:[],al:"",vu:false,auto:false,libre:true};
      var k=pv.blocs.map(function(b){ return b.id; }).indexOf("clo");
      pv.blocs.splice(k<0?pv.blocs.length:k,0,n); change(); peindreChamps();
      var x=corps.querySelector('[data-id="'+n.id+'"]').querySelector("input"); if(x) x.focus();
    },plus);
    modele.forEach(function(m){
      if(pv.retires.indexOf(m.id)<0) return;
      var b=bouton("+ "+m.titre,"pv-b",function(){
        pv.retires.splice(pv.retires.indexOf(m.id),1); pv=pvActualiser(pv,e,cfg,presences,votes); change(); peindreChamps();
      },plus); b.setAttribute("data-notr","");
    });
    compter();
  }

  // ── Vue « mise en forme » ──
  var feuille=null;
  function peindreFeuille(){
    corps.textContent="";
    feuille=el("div","pv-feuille",null,corps); feuille.setAttribute("data-notr","");
    el("h2",null,"Procès-verbal de l'assemblée générale "+cfg.nature+((window.CURRENT_CLUB||{}).name?"\n"+window.CURRENT_CLUB.name:""),feuille);
    pv.blocs.forEach(function(b){
      if(b.t==="pj") return peindrePiece(b);
      if(b.facultatif&&!pvTexte(b).trim()) return;
      var s=el("div","pv-sec",null,feuille); s.setAttribute("data-id",b.id);
      if(b.titre) el("h4",null,b.titre,s);
      var p=el("p",pvAVoir(b)?"jaune":"",null,s); p.contentEditable="true"; p.spellcheck=false;
      p.setAttribute("aria-label",b.titre||"Texte");
      if(b.al) p.style.textAlign=b.al;
      pvEcrire(p,b.runs);
      if(!pvTexte(b)) p.setAttribute("data-vide","à compléter");
      p.addEventListener("focus",function(){ ici=b.id; });
      p.addEventListener("input",function(){ b.runs=pvLire(p); b.auto=false; b.vu=!!pvTexte(b).trim(); p.className=pvAVoir(b)?"jaune":""; change(); });
      p.addEventListener("keydown",function(ev){ if(ev.key==="Enter"){ ev.preventDefault(); document.execCommand("insertLineBreak"); } });
      p.addEventListener("paste",function(ev){ ev.preventDefault(); document.execCommand("insertText",false,(ev.clipboardData||window.clipboardData).getData("text/plain")); });
      p.addEventListener("drop",function(ev){ ev.preventDefault(); });
    });
    var sigs=el("div","pv-sigs",null,feuille);
    el("span",null,"Le président de séance",sigs); el("span",null,"Le secrétaire de séance",sigs);
    style();
  }
  function style(){
    if(!feuille) return;
    feuille.style.fontFamily=PV_POLICES[pv.police].css; feuille.style.fontSize=pv.taille+"pt"; feuille.style.lineHeight=pv.inter;
    selP.value=pv.police; selT.value=pv.taille; selI.value=pv.inter;
  }

  // ── Pièces jointes ──
  function peindrePiece(b){
    var d=el("div","pv-pj",null,feuille); d.setAttribute("data-id",b.id); d.style.width=b.w+"%"; d.style.marginLeft=b.ml+"%";
    if(/^image\//.test(b.mime)&&donnees[b.id]){ var i=el("img",null,null,d); i.src=donnees[b.id]; i.alt=b.nom; }
    else el("span","pv-pj-nom","📎 "+b.nom,d);
    var x=el("button",null,"✕",d); x.type="button"; x.setAttribute("aria-label","Retirer la pièce jointe");
    el("span","pv-poignee","⤡",d);
    var g=null;
    d.addEventListener("pointerdown",function(ev){
      if(ev.target===x) return;
      ev.preventDefault(); ici=b.id; choix=null;
      var c=getComputedStyle(feuille);
      g={taille:ev.target.className==="pv-poignee",x:ev.clientX,ml:b.ml,w:b.w,large:feuille.clientWidth-parseFloat(c.paddingLeft)-parseFloat(c.paddingRight)};
      d.classList.add("pris");
      window.addEventListener("pointermove",bouge); window.addEventListener("pointerup",lacher); window.addEventListener("pointercancel",lacher);
    });
    x.addEventListener("click",function(){ retirerPiece(b); });
    function bouge(ev){
      if(!g) return;
      var dx=(ev.clientX-g.x)/g.large*100;
      if(g.taille){ b.w=Math.round(Math.max(25,Math.min(100-g.ml,g.w+dx))); d.style.width=b.w+"%"; return; }
      b.ml=Math.round(Math.max(0,Math.min(100-g.w,g.ml+dx))); d.style.marginLeft=b.ml+"%";
      // Haut / bas : on fait passer les voisins de l'autre côté, la pièce ne quitte pas la page.
      var mil=function(n){ var r=n.getBoundingClientRect(); return r.top+r.height/2; }, voisin=function(n){ return n&&n.getAttribute("data-id")?n:null; };
      var v; while((v=voisin(d.previousElementSibling))&&ev.clientY<mil(v)) feuille.insertBefore(v,d.nextSibling);
      while((v=voisin(d.nextElementSibling))&&ev.clientY>mil(v)) feuille.insertBefore(v,d);
      var r=corps.getBoundingClientRect(); if(ev.clientY>r.bottom-40) corps.scrollTop+=14; else if(ev.clientY<r.top+40) corps.scrollTop-=14;
    }
    function lacher(){
      window.removeEventListener("pointermove",bouge); window.removeEventListener("pointerup",lacher); window.removeEventListener("pointercancel",lacher);
      if(!g) return; g=null; d.classList.remove("pris"); ordreDeLaFeuille(); change();
    }
  }
  // Les rubriques non affichées (facultatives vides) gardent leur place.
  function ordreDeLaFeuille(){
    var vus=Array.prototype.map.call(feuille.querySelectorAll("[data-id]"),function(n){ return trouver(n.getAttribute("data-id")); }).filter(Boolean), k=0;
    pv.blocs=pv.blocs.map(function(b){ return vus.indexOf(b)>=0?vus[k++]:b; });
  }
  function retirerPiece(b){
    pv.blocs.splice(pv.blocs.indexOf(b),1); delete donnees[b.id]; change(); peindreFeuille();
    if(!window.GM_DEMO&&window.fbDeleteDoc) for(var n=0;n<(b.n||0);n++) window.fbDeleteDoc(pvRef(eid+"__"+b.id+"_"+n)).catch(function(){});
  }
  function ajouterPiece(nom,mime,contenu){
    if(pv.blocs.filter(function(b){ return b.t==="pj"; }).length>=PV_PIECES_MAX) return askAlert("10 pièces jointes au maximum.");
    var id="pj"+Date.now().toString(36)+Math.floor(Math.random()*1000), morceaux=contenu?docsDecouper(contenu,DOCS_MORCEAU):[];
    var envoi=window.GM_DEMO?Promise.resolve():Promise.all(morceaux.map(function(m,n){
      return window.fbSetDoc(pvRef(eid+"__"+id+"_"+n),{eventId:String(eid),type:"part",data:m,le:Date.now()});
    }));
    return envoi.then(function(){
      var b={id:id,t:"pj",nom:nom.slice(0,120),mime:mime,w:contenu&&/^image\//.test(mime)?60:75,ml:contenu&&/^image\//.test(mime)?20:12,n:morceaux.length};
      if(contenu) donnees[id]=contenu;
      var k=pv.blocs.indexOf(trouver(ici)); pv.blocs.splice(k<0?pv.blocs.length:k+1,0,b);
      change(); enregistrer(); peindreFeuille();
      var x=feuille.querySelector('[data-id="'+id+'"]'); if(x) x.scrollIntoView({block:"center"});
    }).catch(function(x){ console.warn("pv",x); askAlert("La pièce jointe n'a pas pu être enregistrée (connexion ?)."); });
  }
  function lireFichier(f){
    return new Promise(function(ok,ko){ var r=new FileReader(); r.onload=function(){ ok(String(r.result)); }; r.onerror=ko; r.readAsDataURL(f); });
  }
  function reduire(src){
    return new Promise(function(ok,ko){
      var i=new Image();
      i.onload=function(){
        var k=Math.min(1,1400/Math.max(i.width,i.height)), c=document.createElement("canvas");
        c.width=Math.max(1,Math.round(i.width*k)); c.height=Math.max(1,Math.round(i.height*k));
        var x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height); x.drawImage(i,0,0,c.width,c.height);
        ok(c.toDataURL("image/jpeg",0.82));
      };
      i.onerror=ko; i.src=src;
    });
  }
  function joindre(f){
    var pdf=f.type==="application/pdf"||/\.pdf$/i.test(f.name);
    if(/^image\//.test(f.type)) return lireFichier(f).then(reduire).then(function(j){ return ajouterPiece(f.name,"image/jpeg",j); },function(){ askAlert("Image illisible : essayez une autre photo."); });
    if(!pdf){ showToast("Seul son nom sera cité : pour l'intégrer, exportez-le en PDF."); return ajouterPiece(f.name,f.type||"application/octet-stream",""); }
    if(f.size>PV_PDF_MAX) return askAlert("PDF trop gros (4 Mo maximum) : compressez-le puis réessayez.");
    return lireFichier(f).then(function(src){
      return chargerPdfLib().then(function(){ return window.PDFLib.PDFDocument.load(pvOctets(src)); })
        .then(function(){ return ajouterPiece(f.name,"application/pdf",src); },function(){ askAlert("Ce PDF est protégé ou abîmé : réexportez-le sans protection."); });
    });
  }

  // ── PDF ──
  function produire(suite){
    if(pvReste(pv)) return askAlert("Il reste des passages en jaune : corrigez-les ou validez-les avant de créer le PDF.");
    var perdues=pv.blocs.some(function(b){ return b.t==="pj"&&b.n>0&&!donnees[b.id]; });
    if(perdues) return askAlert("Une pièce jointe n'a pas pu être chargée : fermez le PV et rouvrez-le avec du réseau.");
    if(typeof window.jspdf==="undefined") return askAlert("Chargement du générateur PDF, réessayez dans quelques secondes");
    enregistrer();
    sigAvant(function(sg){
      showToast("Création du PDF…");
      var nom=(typeof clubSlug==="function"?clubSlug():"club")+"_PV_AG"+(e.date?"_"+e.date:"")+".pdf";
      pvPdf(pv,{club:(window.CURRENT_CLUB||{}).name||"",nature:cfg.nature},donnees,sg)
        .then(function(doc){ return pvFichierPdf(doc,nom,sg&&sg.initiales); }).then(suite)
        .catch(function(x){ console.warn("pv",x); askAlert("Le PDF n'a pas pu être créé (connexion ?)."); });
    });
  }

  // ── Barre de mise en forme ──
  function liste(label,valeurs,parent){
    var s=el("select",null,null,parent); s.setAttribute("aria-label",label);
    valeurs.forEach(function(v){ var op=el("option",null,v[1],s); op.value=v[0]; });
    return s;
  }
  var r1=el("div","pv-rang",null,barre), r2=el("div","pv-rang",null,barre), r3=el("div","pv-rang",null,barre);
  var selP=liste("Police",Object.keys(PV_POLICES).map(function(k){ return [k,PV_POLICES[k].nom]; }),r1); selP.className="large"; selP.setAttribute("data-notr","");
  var selT=liste("Taille",PV_TAILLES.map(function(t){ return [t,String(t)]; }),r1);
  var selI=liste("Interligne",[[1.2,"↕ 1"],[1.5,"↕ 1,5"],[2,"↕ 2"]],r1);
  function icone(d){ return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+d+'"/></svg>'; }
  function outil(contenu,label,action,parent){
    var b=bouton("","",action,parent); b.innerHTML=contenu; b.setAttribute("aria-label",label);
    b.addEventListener("pointerdown",function(ev){ ev.preventDefault(); }); b.addEventListener("mousedown",function(ev){ ev.preventDefault(); });
    return b;
  }
  outil('<b data-notr>G</b>',"Gras",function(){ marquer("bold","b"); },r2);
  outil('<i data-notr>I</i>',"Italique",function(){ marquer("italic","i"); },r2);
  outil('<u data-notr>S</u>',"Souligné",function(){ marquer("underline","u"); },r2);
  [["left","Aligner à gauche","M3 6h18M3 12h11M3 18h15"],["center","Centrer","M3 6h18M7 12h10M5 18h14"],["right","Aligner à droite","M3 6h18M10 12h11M6 18h15"],["justify","Justifier","M3 6h18M3 12h18M3 18h18"]].forEach(function(a){
    outil(icone(a[2]),a[1],function(){ cibles().forEach(function(b){ b.al=a[0]; }); change(); repeindre(); },r2);
  });
  outil("↑","Monter la rubrique",function(){ deplacer(-1); },r2);
  outil("↓","Descendre la rubrique",function(){ deplacer(1); },r2);
  var fichier=el("input",null,null,r3); fichier.type="file"; fichier.multiple=true; fichier.accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"; fichier.style.display="none";
  fichier.addEventListener("change",function(){
    var l=Array.prototype.slice.call(fichier.files||[]); fichier.value="";
    l.reduce(function(p,f){ return p.then(function(){ return joindre(f); }); },Promise.resolve());
  });
  bouton("Joindre une photo ou un fichier","",function(){ fichier.click(); },r3);
  el("p","pv-aide","Sélectionnez du texte pour ne changer que lui ; sinon tout le document. Pièce jointe : glissez-la, tirez le rond pour la taille.",barre);

  // La dernière sélection faite dans la feuille : les listes déroulantes prennent le focus.
  function suivre(){
    var s=window.getSelection(); if(!s||!s.rangeCount||!feuille) return;
    var r=s.getRangeAt(0), n=r.commonAncestorContainer, x=n.nodeType===1?n:n.parentNode;
    var p=x&&x.closest?x.closest(".pv-sec p"):null;
    if(!p||!feuille.contains(p)) return;
    choix=r.cloneRange(); ici=p.parentNode.getAttribute("data-id");
  }
  document.addEventListener("selectionchange",suivre);
  function reprendre(){
    if(!choix||choix.collapsed||!feuille.contains(choix.commonAncestorContainer)) return null;
    var n=choix.commonAncestorContainer, p=(n.nodeType===1?n:n.parentNode).closest(".pv-sec p"); if(!p) return null;
    p.focus({preventScroll:true}); var s=window.getSelection(); s.removeAllRanges(); s.addRange(choix);
    return p;
  }
  function relire(p){ suivre(); var b=trouver(p.parentNode.getAttribute("data-id")); if(b){ b.runs=pvLire(p); b.auto=false; b.vu=b.vu||!!pvTexte(b).trim(); } change(); }
  // Rubrique où l'on écrit, sinon toutes.
  function cibles(){
    var b=trouver(ici);
    return b&&b.t==="sec"?[b]:pv.blocs.filter(function(x){ return x.t==="sec"; });
  }
  function repeindre(){ var h=corps.scrollTop, garde=ici; choix=null; peindreFeuille(); ici=garde; corps.scrollTop=h; }
  // Gras, italique, souligné : la sélection, sinon la rubrique (ou tout le document). Ne valide pas un texte en jaune.
  function marquer(cmd,cle){
    var p=reprendre();
    if(p){ var b=trouver(p.parentNode.getAttribute("data-id")), jaune=b&&pvAVoir(b); document.execCommand("styleWithCSS",false,false); document.execCommand(cmd); b.runs=pvLire(p); if(!jaune) b.auto=false; suivre(); return change(); }
    var l=cibles(), tous=l.every(function(b){ return b.runs.every(function(r){ return r[cle]; }); });
    l.forEach(function(b){ b.runs=pvNetRuns(b.runs.map(function(r){ var o=Object.assign({},r); if(tous) delete o[cle]; else o[cle]=true; return o; })); });
    change(); repeindre();
  }
  function partout(cle){ pv.blocs.forEach(function(b){ (b.runs||[]).forEach(function(r){ delete r[cle]; }); }); }
  selP.addEventListener("change",function(){
    var k=selP.value, p=reprendre();
    if(p){ document.execCommand("styleWithCSS",false,false); document.execCommand("fontName",false,PV_POLICES[k].css); return relire(p); }
    pv.police=k; partout("f"); change(); repeindre();
  });
  selT.addEventListener("change",function(){
    var v=+selT.value, p=reprendre();
    if(p){
      document.execCommand("styleWithCSS",false,false); document.execCommand("fontSize",false,"7");
      p.querySelectorAll('font[size="7"]').forEach(function(f){ f.removeAttribute("size"); f.querySelectorAll("font").forEach(function(g){ g.style.fontSize=""; }); f.style.fontSize=v+"pt"; });
      return relire(p);
    }
    pv.taille=v; partout("s"); change(); repeindre();
  });
  selI.addEventListener("change",function(){ pv.inter=+selI.value; change(); style(); });
  function deplacer(sens){
    var n=ici&&feuille.querySelector('[data-id="'+ici+'"]');
    if(!n) return showToast("Touchez d'abord une rubrique du document.");
    var v=sens<0?n.previousElementSibling:n.nextElementSibling;
    if(v&&v.getAttribute("data-id")) feuille.insertBefore(sens<0?n:v,sens<0?v:n);
    ordreDeLaFeuille(); change();
  }

  montrer("rediger");
}
