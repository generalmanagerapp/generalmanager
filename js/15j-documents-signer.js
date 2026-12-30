/* ===== 15j-documents-signer.js — Signer un fichier ajouté (PDF ou image) =====
 *
 * Documents du club › « Signer » : la signature (js/08e), le cachet et « nom et date » se posent sur la page
 * et se déplacent au doigt, comme le QR code sur une affiche. Le résultat est une COPIE en PDF : le fichier
 * d'origine n'est jamais modifié. Les pages sont affichées par pdf.js, les images ajoutées par pdf-lib (le
 * texte du document reste du texte). Tout se passe sur l'appareil.
 */
var PDFLIB_URL=window.PDFLIB_URL_OVERRIDE||"https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js";
var PDFLIB_SRI="sha384-weMABwrltA6jWR8DDe9Jp5blk+tZQh7ugpCsF3JwSA53WZM9/14PjS5LAJNHNjAI";
var pdflibChargement=null;
function chargerPdfLib(){
  if(window.PDFLib) return Promise.resolve();
  if(pdflibChargement) return pdflibChargement;
  pdflibChargement=new Promise(function(ok,ko){
    var s=document.createElement("script"); s.src=PDFLIB_URL;
    if(!window.PDFLIB_URL_OVERRIDE){ s.integrity=PDFLIB_SRI; s.crossOrigin="anonymous"; }
    s.onload=function(){ ok(); };
    s.onerror=function(){ pdflibChargement=null; s.remove(); ko(new Error("Chargement impossible")); };
    document.head.appendChild(s);
  });
  return pdflibChargement;
}

// ── Fonctions pures (testées dans tests/metier/documents-signer.test.js) ──
function docsSignable(d){
  return !!d&&(d.type==="pdf"||(d.type==="image"&&/^image\/(png|jpe?g|webp)$/i.test(String(d.mime||""))));
}
// Position d'un élément en fractions de la page affichée (x, w : de la largeur ; y : de la hauteur).
// ratio = largeur/hauteur de l'image posée, page = {l, h} de la page affichée.
function sigPoseBornee(p,ratio,page){
  var w=Math.max(0.08,Math.min(0.9,p.w)), h=w*page.l/ratio/page.h;
  if(h>0.9){ h=0.9; w=h*page.h*ratio/page.l; }
  return {x:Math.max(0,Math.min(1-w,p.x)),y:Math.max(0,Math.min(1-h,p.y)),w:w,h:h};
}
// Cadre à dessiner dans le PDF (y vers le haut, page éventuellement pivotée) : on part du coin bas gauche affiché.
function sigPdfCadre(vue,pose){
  var pt=vue.convertToPdfPoint(pose.x*vue.width,(pose.y+pose.h)*vue.height);
  return {x:pt[0],y:pt[1],width:pose.w*vue.width,height:pose.h*vue.height,angle:((vue.rotation||0)%360+360)%360};
}
function docsNomSigne(nom){ return String(nom||"document").replace(/\.[A-Za-z0-9]{1,5}$/,"").replace(/( signé)+$/,"").slice(0,80)+" signé.pdf"; }

// ── Ouverture ─────────────────────────────────────────────────────
function docsSigner(id){
  var d=getClubDocs().filter(function(x){return x.id===id;})[0]; if(!d||!docsSignable(d)||!sigRole()) return;
  sigCharger().then(function(m){
    if(!m||!sigImgOk(m.img)) return askAlert("Enregistrez d'abord votre signature : Paramètres › Mon compte › Ma signature.");
    showToast("Ouverture…");
    return Promise.all([docsOctets(d),chargerPdfjs(),chargerPdfLib()]).then(function(r){
      return (d.type==="image"?docsImageEnPdf(r[0],d.mime):Promise.resolve(r[0])).then(function(octets){
        docsDemanderInitiales(function(ini){ docsSignerEcran(octets,d,m,ini).catch(docsSignerEchec); });
      });
    });
  }).catch(docsSignerEchec);
}
function docsSignerEchec(e){ console.warn("signer",e); askAlert("Impossible d'ouvrir ce document pour l'instant. Réessayez avec du réseau."); }
// Les initiales sont tapées au moment de signer : sous la signature et en paraphe sur chaque page.
function docsDemanderInitiales(suite){
  var s=gmSheet("Signer le document"), ini=sigChampInitiales(); ini.style.cssText="margin-bottom:12px"; s.body.appendChild(ini);
  gmRow(s.body).appendChild(gmBtn("Continuer","primary",function(){
    var v=sigInitialesNet(ini.value);
    if(!v) return askAlert("Tapez vos initiales pour signer.");
    s.modal.remove(); suite(v);
  }));
}
// Une image devient une page PDF de largeur A4.
function docsImageEnPdf(octets,mime){
  return new Promise(function(ok,ko){
    var u=URL.createObjectURL(new Blob([octets],{type:mime})), im=new Image();
    im.onload=function(){
      var k=Math.min(1,2200/Math.max(im.width,im.height)), c=document.createElement("canvas");
      c.width=Math.max(1,Math.round(im.width*k)); c.height=Math.max(1,Math.round(im.height*k));
      var x=c.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,c.width,c.height); x.drawImage(im,0,0,c.width,c.height);
      URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg",0.9));
    };
    im.onerror=function(){ URL.revokeObjectURL(u); ko(new Error("image illisible")); };
    im.src=u;
  }).then(function(jpg){
    return window.PDFLib.PDFDocument.create().then(function(doc){
      return doc.embedJpg(jpg).then(function(img){
        var h=595*img.height/img.width, p=doc.addPage([595,h]); p.drawImage(img,{x:0,y:0,width:595,height:h});
        return doc.save();
      });
    });
  });
}
// La signature avec les initiales juste en dessous, en une seule image.
function sigAvecInitiales(img,ini){
  return new Promise(function(ok,ko){
    var i=new Image();
    i.onload=function(){
      var w=i.width, t=Math.max(14,Math.round(Math.max(i.height*0.22,w*0.07))), c=document.createElement("canvas");
      c.width=w; c.height=i.height+Math.round(t*1.4);
      var x=c.getContext("2d"); x.drawImage(i,0,0);
      x.font="bold "+t+"px Helvetica, Arial, sans-serif"; x.fillStyle="#222"; x.textBaseline="top";
      x.fillText(ini,4,i.height+Math.round(t*0.2));
      ok(c.toDataURL("image/png"));
    };
    i.onerror=function(){ ko(new Error("signature illisible")); };
    i.src=img;
  });
}
// Paraphe : en bas à droite de la page affichée, en fractions de la page (ratio = largeur/hauteur du texte).
// Chaque signataire suivant se place à gauche du précédent (rang) ; le nombre posé est noté dans les mots-clés du PDF.
function sigRangParaphe(motsCles){ var m=String(motsCles||"").match(/gm-paraphes-(\d+)/); return m?Math.min(+m[1],6):0; }
function sigMotsCles(motsCles,n){ return String(motsCles||"").split(/\s+/).filter(function(x){ return x&&!/^gm-paraphes-/.test(x); }).concat("gm-paraphes-"+n); }
function sigPoseParaphe(ratio,page,rang){
  var w=Math.min(0.2,page.l*0.022*ratio/page.l), h=w*page.l/ratio/page.h;
  return {x:1-w-0.025-(rang||0)*0.09,y:1-h-0.012,w:w,h:h};
}
// « Nom, qualité, date » : une image comme les autres, pour se déplacer de la même façon.
function sigImageTexte(lignes){
  var c=document.createElement("canvas"), x=c.getContext("2d"), police="34px Helvetica, Arial, sans-serif";
  x.font=police;
  c.width=Math.ceil(Math.max.apply(null,lignes.map(function(l){ return x.measureText(l).width; })))+12; c.height=lignes.length*44+8;
  x=c.getContext("2d"); x.font=police; x.fillStyle="#222"; x.textBaseline="top";
  lignes.forEach(function(l,i){ x.fillText(l,6,8+i*44); });
  return c.toDataURL("image/png");
}

// ── Écran ─────────────────────────────────────────────────────────
function docsSignerFermer(){ var o=document.getElementById("docs-signer"); if(o) o.remove(); }
async function docsSignerEcran(octets,d,sg,initiales){
  var source=new Uint8Array(octets);
  // Un PDF protégé par mot de passe ou abîmé ne peut pas recevoir d'image.
  try{ await window.PDFLib.PDFDocument.load(source.slice()); }
  catch(e){ console.warn(e); return askAlert("Ce PDF est protégé ou abîmé : impossible d'y ajouter une signature. Réexportez-le en PDF sans protection."); }
  var pdf=await window.pdfjsLib.getDocument({data:source.slice(),isEvalSupported:false}).promise;
  var role=sigRole(), qualite=role==="dirigeant"?"Le président":"Le secrétaire";
  var images={signature:await sigAvecInitiales(sg.img,initiales)};
  var paraphe=sigImageTexte([initiales]);
  var ratioParaphe=await new Promise(function(ok,ko){ var i=new Image(); i.onload=function(){ ok(i.width/i.height); }; i.onerror=ko; i.src=paraphe; });
  if(sigImgOk(sg.cachet)) images.cachet=sg.cachet;
  images.texte=sigImageTexte([qualite+(sg.nom?" : "+sg.nom:""),"Signé le "+new Date().toLocaleDateString("fr-FR")]);
  var ratios={};
  await Promise.all(Object.keys(images).map(function(k){
    return new Promise(function(ok){ var i=new Image(); i.onload=function(){ ratios[k]=i.width/i.height||1; ok(); }; i.onerror=function(){ delete images[k]; ok(); }; i.src=images[k]; });
  }));
  var poses=[], num=pdf.numPages, vue=null, dessin=0, DEPART={signature:{w:0.3,x:0.62,y:0.8},cachet:{w:0.18,x:0.42,y:0.78},texte:{w:0.34,x:0.6,y:0.73}};

  docsSignerFermer();
  var o=document.createElement("div"); o.id="docs-signer";
  o.style.cssText="position:fixed;inset:0;z-index:340;background:var(--bg);color:var(--txt);display:flex;flex-direction:column";
  o.innerHTML='<div style="background:var(--dkg);color:#fff;padding:12px 16px;display:flex;align-items:center;gap:12px;flex-shrink:0">'
    +'<button type="button" id="ds-retour" aria-label="Retour" style="background:none;border:none;color:#fff;font-size:22px;cursor:pointer;min-width:32px;min-height:44px">‹</button>'
    +'<div style="min-width:0"><div style="font-size:16px;font-weight:800">Signer le document</div><div id="ds-nom" data-notr style="font-size:12px;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"></div></div></div>'
    +'<div id="ds-pages" style="display:none;align-items:center;justify-content:center;gap:14px;padding:8px;flex-shrink:0"></div>'
    +'<div style="flex:1;overflow:auto;padding:12px;min-height:0"><div id="ds-page" style="position:relative;margin:0 auto;background:#fff;box-shadow:0 4px 18px rgba(0,0,0,.25)"></div></div>'
    +'<div style="flex-shrink:0;border-top:1px solid var(--bdr);background:var(--card);padding:10px 12px calc(10px + env(safe-area-inset-bottom,0px))"><div id="ds-ajouts" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:8px"></div><div id="ds-fin" style="display:flex;gap:8px;flex-wrap:wrap"></div></div>';
  document.body.appendChild(o);
  var page=o.querySelector("#ds-page"), barre=o.querySelector("#ds-pages");
  o.querySelector("#ds-nom").textContent=d.name||"";
  o.querySelector("#ds-retour").addEventListener("click",docsSignerFermer);

  function placer(el,p){ el.style.left=(p.x*100)+"%"; el.style.top=(p.y*100)+"%"; el.style.width=(p.w*100)+"%"; el.style.height=(p.h*100)+"%"; }
  function dimensions(){ return {l:vue.width,h:vue.height}; }
  function element(p){
    var el=document.createElement("div"); el.className="ds-el"; el.setAttribute("data-type",p.type);
    el.style.cssText="position:absolute;border:1.5px dashed #E8670A;border-radius:6px;cursor:move;touch-action:none;box-sizing:border-box";
    var im=document.createElement("img"); im.src=images[p.type]; im.alt=""; im.draggable=false;
    im.style.cssText="display:block;width:100%;height:100%;pointer-events:none";
    var x=document.createElement("button"); x.type="button"; x.textContent="✕"; x.setAttribute("aria-label","Retirer");
    x.style.cssText="position:absolute;top:-13px;left:-13px;width:26px;height:26px;border-radius:50%;border:none;background:#C0392B;color:#fff;font-size:12px;cursor:pointer;padding:0";
    var g=document.createElement("div"); g.className="ds-poignee"; g.setAttribute("aria-label","Agrandir ou réduire");
    g.style.cssText="position:absolute;right:-13px;bottom:-13px;width:26px;height:26px;border-radius:50%;background:#E8670A;border:3px solid #fff;box-sizing:border-box;cursor:nwse-resize;touch-action:none";
    el.appendChild(im); el.appendChild(x); el.appendChild(g); placer(el,p);
    x.addEventListener("pointerdown",function(ev){ ev.stopPropagation(); });
    x.addEventListener("click",function(){ poses.splice(poses.indexOf(p),1); el.remove(); });
    el.addEventListener("pointerdown",function(ev){
      ev.preventDefault();
      var r=page.getBoundingClientRect(), x0=ev.clientX, y0=ev.clientY, av={x:p.x,y:p.y,w:p.w}, taille=ev.target===g;
      el.setPointerCapture(ev.pointerId);
      function bouge(e){
        var dx=(e.clientX-x0)/r.width, dy=(e.clientY-y0)/r.height;
        Object.assign(p,sigPoseBornee(taille?{x:av.x,y:av.y,w:av.w+dx}:{x:av.x+dx,y:av.y+dy,w:av.w},ratios[p.type],dimensions()));
        placer(el,p);
      }
      function fin(){ el.removeEventListener("pointermove",bouge); el.removeEventListener("pointerup",fin); el.removeEventListener("pointercancel",fin); }
      el.addEventListener("pointermove",bouge); el.addEventListener("pointerup",fin); el.addEventListener("pointercancel",fin);
    });
    return el;
  }
  function ajouter(type){
    var deja=poses.filter(function(p){ return p.page===num&&p.type===type; }).length, dep=DEPART[type];
    var p=Object.assign({page:num,type:type},sigPoseBornee({x:dep.x-deja*0.05,y:dep.y-deja*0.05,w:dep.w},ratios[type],dimensions()));
    poses.push(p); page.appendChild(element(p));
  }
  async function dessiner(){
    var tour=++dessin;
    var pg=await pdf.getPage(num), v=pg.getViewport({scale:1});
    var large=Math.min(640,page.parentNode.clientWidth-24), k=large/v.width, dpr=Math.min(2.5,window.devicePixelRatio||1);
    var c=document.createElement("canvas"), vc=pg.getViewport({scale:k*dpr});
    c.width=Math.round(vc.width); c.height=Math.round(vc.height); c.style.cssText="display:block;width:100%;height:100%";
    await pg.render({canvasContext:c.getContext("2d"),viewport:vc}).promise;
    if(tour!==dessin||!document.body.contains(page)) return;
    vue=v; page.textContent=""; page.style.width=large+"px"; page.style.height=(v.height*k)+"px"; page.appendChild(c);
    poses.filter(function(p){ return p.page===num; }).forEach(function(p){ page.appendChild(element(p)); });
    barre.textContent="";
    if(pdf.numPages>1){
      barre.style.display="flex";
      var bout=function(t,label,pas){ var b=gmBtn(t,"soft",function(){ var n=num+pas; if(n<1||n>pdf.numPages) return; num=n; dessiner(); }); b.setAttribute("aria-label",label); b.style.flex="0 0 auto"; return b; };
      var n=document.createElement("div"); n.style.cssText="font-size:13px;font-weight:800"; n.setAttribute("data-notr",""); n.textContent="Page "+num+" / "+pdf.numPages;
      barre.appendChild(bout("‹","Page précédente",-1)); barre.appendChild(n); barre.appendChild(bout("›","Page suivante",1));
    }
  }

  async function copieSignee(){
    var doc=await window.PDFLib.PDFDocument.load(source.slice()), cartes={};
    for(var i=0;i<poses.length;i++){
      var p=poses[i], pg=await pdf.getPage(p.page), cadre=sigPdfCadre(pg.getViewport({scale:1}),p);
      if(!cartes[p.type]) cartes[p.type]=/^data:image\/png/.test(images[p.type])?await doc.embedPng(images[p.type]):await doc.embedJpg(images[p.type]);
      doc.getPage(p.page-1).drawImage(cartes[p.type],{x:cadre.x,y:cadre.y,width:cadre.width,height:cadre.height,rotate:window.PDFLib.degrees(cadre.angle)});
    }
    var marque=await doc.embedPng(paraphe), rang=sigRangParaphe(doc.getKeywords());
    for(var n=1;n<=pdf.numPages;n++){
      var v=(await pdf.getPage(n)).getViewport({scale:1}), z=sigPdfCadre(v,sigPoseParaphe(ratioParaphe,{l:v.width,h:v.height},rang));
      doc.getPage(n-1).drawImage(marque,{x:z.x,y:z.y,width:z.width,height:z.height,rotate:window.PDFLib.degrees(z.angle)});
    }
    doc.setKeywords(sigMotsCles(doc.getKeywords(),rang+1));
    return new File([await doc.save()],docsNomSigne(d.name),{type:"application/pdf"});
  }
  function produire(suite){
    if(!poses.length) return askAlert("Posez d'abord votre signature sur la page.");
    copieSignee().then(suite).catch(function(e){ console.warn(e); askAlert("La copie signée n'a pas pu être créée."); });
  }
  var ajouts=o.querySelector("#ds-ajouts"), fin=o.querySelector("#ds-fin");
  ajouts.appendChild(gmBtn("+ Signature","soft",function(){ ajouter("signature"); }));
  if(images.cachet) ajouts.appendChild(gmBtn("+ Cachet","soft",function(){ ajouter("cachet"); }));
  ajouts.appendChild(gmBtn("+ Nom et date","soft",function(){ ajouter("texte"); }));
  fin.appendChild(gmBtn("Télécharger","primary",function(){ produire(docsPartagerFichier); }));
  if(docsGestionnaire()) fin.appendChild(gmBtn("Ranger dans les documents","soft",function(){
    produire(function(f){
      // Dans la liste, le document garde son nom (en .pdf) : l'étiquette « Signé » le distingue.
      var range=new File([f],String(d.name||"document").replace(/\.[A-Za-z0-9]{1,5}$/,"")+".pdf",{type:"application/pdf"});
      return askConfirm("La version signée va remplacer l'original, qui sera effacé de l'appli."+(d.publie?" Les parents verront la version signée.":""),{title:"Ranger dans les documents",confirmText:"Remplacer"}).then(function(ok){
        if(!ok) return;
        docsSignerFermer(); return docsRemplacerParSigne(d,range);
      });
    });
  }));
  num=pdf.numPages;
  await dessiner(); ajouter("signature");
}
// Téléphone : feuille de partage ; ailleurs ou si refusée : téléchargement.
function docsPartagerFichier(f){
  if(f.type==="application/pdf"&&typeof gmVoirPdf==="function") return gmVoirPdf(f);
  var telecharger=function(){
    var u=URL.createObjectURL(f), a=document.createElement("a"); a.href=u; a.download=f.name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function(){ URL.revokeObjectURL(u); },60000);
  };
  var nav=window.navigator, tel=/Android|iPhone|iPad|iPod/i.test(nav.userAgent||"")&&("ontouchstart" in window);
  if(tel&&nav.canShare&&nav.share&&nav.canShare({files:[f]})){
    return nav.share({files:[f],title:f.name.replace(/\.pdf$/i,"")}).catch(function(e){ if(!e||e.name!=="AbortError") telecharger(); });
  }
  telecharger();
}
