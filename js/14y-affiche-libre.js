/* ===== 14y-affiche-libre.js — Modèle « Libre » de l'éditeur d'affiche (js/14d-affiche.js) ===== */
// Un fond uni (couleur au choix) ou « Mon image » (une affiche déjà faite ailleurs, gardée telle
// quelle), puis des éléments posés par-dessus, déplacés au doigt / à la souris et agrandis par la
// poignée du coin : QR code (inscription, page du tournoi ou lien au choix), photos, textes, logo du
// club, logo d'un sponsor, tampon « COMPLET » (affiché tout seul quand il n'y a plus de places).
// Réglages dans l'événement (e.affiche.libre : positions en fractions de la largeur / hauteur) ;
// images (fond, photos) dans clubs/{id}/affiche_images, pour retrouver l'affiche sur tous les appareils.
var AF_LIBRE_POL={impact:{fam:"Anton, Impact, 'Arial Narrow', sans-serif",weight:400},sans:{fam:"'Plus Jakarta Sans', system-ui, sans-serif",weight:800},serif:{fam:"Fraunces, Georgia, serif",weight:800}};
var AF_LIBRE_PALETTE=["#0d0d12","#1a2e5a","#ffffff","#f3eee3","#e8670a","#9bdc28","#d91f26","#facc15"];
var AF_LIBRE_SRC={};   // id → dataURL (images déjà lues)
var AF_LIBRE_IMG={};   // id → Image
var AF_LIBRE_QR={};    // texte → canvas

function afLibreId(){ return "af"+Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
// Format « Comme mon image » : même proportion que l'image de fond.
function afFormatDe(format, ratio){
  if(format==="image"&&ratio>0){ var bh=Math.round(400*ratio); return {nom:"Comme mon image",bw:400,bh:bh,W:1080,H:Math.round(1080*ratio)}; }
  return AF_FORMATS[format]||AF_FORMATS.carre;
}
// Une image en ligne doit tenir dans un document (< 900 000 caractères) : sinon on la réduit
// (qualité puis taille) jusqu'à ce qu'elle passe. Une affiche détaillée de 1600 px dépassait.
var AF_LIBRE_MAX=900000;
function afLibreCompresser(data){
  if(String(data).length<=AF_LIBRE_MAX) return Promise.resolve(data);
  return afImage(data).then(function(im){
    if(!im) return data;
    var w=im.width, h=im.height, q=0.78, out=data, n=0;
    while(String(out).length>AF_LIBRE_MAX&&n<12){
      var cv=document.createElement("canvas"); cv.width=Math.round(w); cv.height=Math.round(h);
      var g=cv.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,cv.width,cv.height); g.drawImage(im,0,0,cv.width,cv.height);
      out=cv.toDataURL("image/jpeg",q);
      if(q>0.55) q-=0.08; else { w*=0.85; h*=0.85; }
      n++;
    }
    return out;
  });
}
function afLibreImageSauver(data, eid){
  var id=afLibreId(); AF_LIBRE_SRC[id]=data;
  if(!window.GM_DEMO&&window.fbDb&&window.fbSetDoc){
    afLibreCompresser(data).then(function(d){
      AF_LIBRE_SRC[id]=d;
      return window.fbSetDoc(window.fbDoc(window.fbDb,"affiche_images",id),{id:id,eid:String(eid||""),data:d,le:Date.now()});
    }).catch(function(e){
      console.log("affiche_images",(e&&e.code)||e);
      askAlert("L'image n'a pas pu être enregistrée en ligne (connexion ?) : elle restera visible sur cet appareil jusqu'à sa fermeture. Choisissez-la à nouveau quand le réseau est revenu.");
    });
  }
  return id;
}
function afLibreImageSuppr(id){
  if(!id) return; delete AF_LIBRE_SRC[id]; delete AF_LIBRE_IMG[id];
  if(window.GM_DEMO||!window.fbDb||!window.fbDeleteDoc) return;
  window.fbDeleteDoc(window.fbDoc(window.fbDb,"affiche_images",id)).catch(function(){});
}
function afLibreImageCharger(id){
  if(!id) return Promise.resolve(null);
  if(AF_LIBRE_IMG[id]) return Promise.resolve(AF_LIBRE_IMG[id]);
  var src=AF_LIBRE_SRC[id]?Promise.resolve(AF_LIBRE_SRC[id])
    :(window.GM_DEMO||!window.fbDb||!window.fbGetDoc)?Promise.resolve(null)
    :window.fbGetDoc(window.fbDoc(window.fbDb,"affiche_images",id)).then(function(s){ return s&&s.exists()?s.data().data:null; }).catch(function(){ return null; });
  return src.then(function(d){ if(!d) return null; AF_LIBRE_SRC[id]=d; return afImage(d); }).then(function(i){ if(i) AF_LIBRE_IMG[id]=i; return i; });
}
// Toutes les images de l'affiche (fond + photos) : chargées puis redessin.
function afLibreCharger(L){
  if(!L) return Promise.resolve();
  var ids=[L.fond&&L.fond.img].concat((L.els||[]).map(function(x){ return x.t==="photo"?x.src:null; })).filter(Boolean);
  return Promise.all(ids.map(afLibreImageCharger));
}
function afLibreQr(texte){
  if(!texte) return null;
  if(!AF_LIBRE_QR[texte]) AF_LIBRE_QR[texte]=afQr(texte);
  return AF_LIBRE_QR[texte];
}

// ── Contenu de départ ──────────────────────────────────────────────────
function afLibreEl(t, o){
  var e={id:afLibreId(),t:t,x:0.3,y:0.3,w:0.3};
  if(t==="qr"){ e.lien=o.lien||"url"; e.url=""; e.fond=true; e.label=o.label||"S'INSCRIRE"; e.x=0.68; e.y=0.68; e.w=0.26; }
  if(t==="txt"){ e.txt="TEXTE"; e.coul="#ffffff"; e.fondC=""; e.pol="impact"; e.taille=0.08; e.x=0.06; e.y=0.4; e.w=0.88; }
  if(t==="photo"){ e.src=null; e.forme="cadre"; e.ratio=0.75; e.x=0.15; e.y=0.35; e.w=0.7; }
  if(t==="logo"){ e.x=0.04; e.y=0.04; e.w=0.16; }
  if(t==="sponsor"){ e.sp=o.sp||""; e.x=0.04; e.y=0.86; e.w=0.24; }
  if(t==="stamp"){ e.x=0.2; e.y=0.42; e.w=0.6; }
  return e;
}
// Les textes s'empilent sous le logo, mesurés pour ne pas se chevaucher, quel que soit le format.
function afLibreDefaut(e, C){
  var els=[], d=afDates(e), qr=C.lienQr, F=afFormatDe(C.format,C.ratio);
  var ctx=document.createElement("canvas").getContext("2d"), y=0.04*F.bw;
  var lg=afLibreEl("logo",{}); lg.y=y/F.bh; els.push(lg); y+=lg.w*F.bw+0.03*F.bw;
  var pose=function(el){ el.y=y/F.bh; y+=afLibreTexteMesure(ctx,el,F).h+0.035*F.bw; els.push(el); };
  var t=afLibreEl("txt",{}); t.txt=String(C.titre||"").toUpperCase(); t.taille=0.1; pose(t);
  var inf=[d?d.long.toUpperCase():"",e.heure||""].filter(Boolean).join(" · ");
  if(inf){ var b=afLibreEl("txt",{}); b.txt=inf; b.taille=0.045; b.coul=C.c1; b.fondC="#ffffff"; b.pol="sans"; pose(b); }
  if(e.lieu){ var l=afLibreEl("txt",{}); l.txt=e.lieu; l.taille=0.045; l.pol="sans"; pose(l); }
  if(qr){ var q=afLibreEl("qr",{lien:qr.lien,label:qr.label}); q.w=F.bh>F.bw*1.2?0.3:0.24; q.x=0.94-q.w; q.y=(F.bh-0.06*F.bw-q.w*F.bw*1.12)/F.bh; els.push(q); }
  return {fond:{mode:"uni",couleur:C.c1,img:null},els:els,depart:true};
}

// ── Dessin (dans le repère de l'affiche : bw × bh) ─────────────────────
function afLibreLien(el, C){
  if(el.lien==="evt") return C.liens.evt||"";
  if(el.lien==="trn") return C.liens.trn||"";
  var u=String(el.url||"").trim(); return /^https?:\/\/\S+\.\S+/i.test(u)?u:"";
}
function afLibreTexteMesure(c, el, F){
  var p=AF_LIBRE_POL[el.pol]||AF_LIBRE_POL.impact, fs=el.taille*F.bw, w=el.w*F.bw, pad=el.fondC?fs*0.3:0;
  var D={ctx:c,dry:true};
  var h=afTexte(D,el.txt||" ",0,0,{size:fs,fam:p.fam,weight:p.weight,lh:1.08,maxW:Math.max(10,w-2*pad),pre:true});
  return {fs:fs,pad:pad,h:h+2*pad,p:p};
}
function afLibreRendre(D, C, F){
  var c=D.ctx, L=C.libre, boites=[];
  var fondImg=L.fond.mode==="img"&&L.fond.img?AF_LIBRE_IMG[L.fond.img]:null;
  c.fillStyle=L.fond.mode==="img"?"#111827":(afHex(L.fond.couleur)||"#111827"); c.fillRect(0,0,F.bw,F.bh);
  if(fondImg) afImgCouvre(c,fondImg,0,0,F.bw,F.bh);
  else if(L.fond.mode==="img"&&C.edition){ afTexte(D,"Choisissez votre image",F.bw/2,F.bh/2-8,{size:16,weight:800,color:"#fff",align:"center",lh:1}); }
  (L.els||[]).forEach(function(el){
    var x=el.x*F.bw, y=el.y*F.bh, w=el.w*F.bw, h=w;
    c.save();
    if(el.t==="qr"){
      var q=afLibreQr(afLibreLien(el,C)), pad=el.fond?w*0.07:0, s=w-2*pad, lab=el.fond&&el.label?w*0.12:0;
      h=el.fond?w+(lab?lab*1.2:0)-pad*(lab?1:0):w;
      if(el.fond) afRect(D,x,y,w,h,w*0.08,"#fff");
      if(q){ c.imageSmoothingEnabled=false; c.drawImage(q,x+pad,y+pad,s,s); c.imageSmoothingEnabled=true; }
      else { afRect(D,x+pad,y+pad,s,s,4,"rgba(0,0,0,.08)"); afTexte(D,"Lien à choisir",x+w/2,y+w/2-6,{size:Math.max(8,w*0.08),weight:800,color:"#6b7280",align:"center",lh:1}); }
      if(lab) afTexte(D,el.label,x+w/2,y+pad+s+(h-pad-s-lab)/2,{size:lab,weight:800,color:"#111827",align:"center",lh:1,maxW:w-4,maxLines:1,fit:true});
    } else if(el.t==="txt"){
      var m=afLibreTexteMesure(c,el,F); h=m.h;
      if(el.fondC) afRect(D,x,y,w,h,m.fs*0.18,el.fondC);
      afTexte(D,el.txt||"",x+w/2,y+m.pad,{size:m.fs,fam:m.p.fam,weight:m.p.weight,lh:1.08,maxW:Math.max(10,w-2*m.pad),color:el.coul||"#fff",align:"center",pre:true});
    } else if(el.t==="photo"){
      h=w*(el.ratio||0.75);
      var im=el.src?AF_LIBRE_IMG[el.src]:null;
      c.beginPath();
      if(el.forme==="rond") c.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);
      else if(c.roundRect) c.roundRect(x,y,w,h,el.forme==="cadre"?6:0); else c.rect(x,y,w,h);
      c.save(); c.clip();
      if(im) afImgCouvre(c,im,x,y,w,h);
      else { c.fillStyle="#374151"; c.fillRect(x,y,w,h); afTexte(D,"Photo à choisir",x+w/2,y+h/2-7,{size:Math.max(9,w*0.07),weight:800,color:"#e5e7eb",align:"center",lh:1}); }
      c.restore();
      if(el.forme==="cadre"){ c.lineWidth=Math.max(3,w*0.025); c.strokeStyle="#fff"; c.stroke(); }
    } else if(el.t==="logo"){
      afLogo(D,C,x,y,w,{ring:"#fff"});
    } else if(el.t==="sponsor"){
      h=w*0.5;
      var sp=(C.sponsors||[]).find(function(s){ return s.nom===el.sp; })||(C.sponsors||[])[0];
      afRect(D,x,y,w,h,6,"#fff");
      if(sp&&sp.img) afImgContient(c,sp.img,x+w*0.08,y+h*0.12,w*0.84,h*0.76);
      else afTexte(D,sp?sp.nom:"Sponsor",x+w/2,y+h/2-w*0.05,{size:w*0.1,weight:800,color:"#374151",align:"center",lh:1,maxW:w-8,maxLines:1,fit:true});
    } else if(el.t==="stamp"){
      h=w*0.36;
      if(C.complet||C.edition){
        if(!C.complet) c.globalAlpha=0.45;
        c.translate(x+w/2,y+h/2); c.rotate(-12*Math.PI/180);
        var fs=w/5.4; c.font=afFont({size:fs,fam:AF_F.anton,weight:400});
        var tw=afMesure(c,"COMPLET",fs/10);
        c.fillStyle="rgba(255,255,255,.9)"; c.fillRect(-tw/2-fs*0.35,-fs*0.62,tw+fs*0.7,fs*1.24);
        c.lineWidth=fs/9; c.strokeStyle="#d91f26"; c.strokeRect(-tw/2-fs*0.35,-fs*0.62,tw+fs*0.7,fs*1.24);
        c.fillStyle="#d91f26"; c.textBaseline="middle"; afEcrire(c,"COMPLET",-tw/2,fs*0.04,fs/10); c.textBaseline="top";
      }
    }
    c.restore();
    boites.push({id:el.id,x:x,y:y,w:w,h:h});
    if(C.edition&&C.sel===el.id){
      c.save(); c.setLineDash([5,4]); c.lineWidth=2; c.strokeStyle="#ffb020"; c.strokeRect(x-3,y-3,w+6,h+6); c.setLineDash([]);
      c.beginPath(); c.arc(x+w+3,y+h+3,8,0,Math.PI*2); c.fillStyle="#ffb020"; c.fill(); c.lineWidth=2.5; c.strokeStyle="#fff"; c.stroke(); c.restore();
    }
  });
  C.boites=boites;
}

// Une image de fond est une affiche déjà faite : les textes et le logo posés par l'appli
// (titre, date, lieu) se superposeraient aux siens. On propose de les retirer (le QR code reste).
function afLibreNettoyerSurImage(L, X, rep){
  var gene=(L.els||[]).filter(function(x){ return x.t==="txt"||x.t==="logo"; });
  if(!gene.length) return;
  askConfirm("Votre image a déjà ses textes. On retire les textes et le logo posés par-dessus ? Le QR code reste.",{title:"Garder votre image telle quelle",confirmText:"Retirer",cancelText:"Garder"}).then(function(ok){
    if(!ok) return;
    L.els=(L.els||[]).filter(function(x){ return x.t!=="txt"&&x.t!=="logo"; });
    L.depart=false; rep();
  });
}

// ── Réglages dans l'éditeur ─────────────────────────────────────────────
// ctx = {e, st, lienQr, sponsors, redessiner, sel(), choisir(id), peindreFormat}
function afLibrePanneau(box, X){
  var st=X.st, L=st.libre;
  box.innerHTML="";
  var bloc=function(titre){ var d=document.createElement("div"); var l=document.createElement("div"); l.className="form-label"; l.style.marginBottom="8px"; l.textContent=titre; d.appendChild(l); box.appendChild(d); return d; };
  var bouton=function(parent, txt, fn, style){ var b=document.createElement("button"); b.type="button"; b.textContent=txt;
    b.style.cssText="min-height:38px;padding:0 14px;border-radius:20px;font-size:13px;font-weight:700;cursor:pointer;border:1.5px solid var(--bdr);background:var(--card);color:var(--txt);"+(style||"");
    b.addEventListener("click",fn); parent.appendChild(b); return b; };
  var ligne=function(parent){ var r=document.createElement("div"); r.style.cssText="display:flex;flex-wrap:wrap;gap:8px;align-items:center"; parent.appendChild(r); return r; };
  var puce=function(parent, liste, val, set){
    var r=ligne(parent);
    liste.forEach(function(m){ var on=val===m[0]; bouton(r,m[1],function(){ set(m[0]); },on?"border-color:var(--txt);background:var(--txt);color:var(--bg)":""); });
  };
  var couleurs=function(parent, val, set, aucun){
    var r=ligne(parent);
    if(aucun){ var n=document.createElement("button"); n.type="button"; n.setAttribute("aria-label","Aucun"); n.style.cssText="width:30px;height:30px;border-radius:50%;cursor:pointer;border:2px solid "+(val?"var(--bdr)":"var(--txt)")+";background:repeating-linear-gradient(45deg,#fff 0 4px,#ddd 4px 8px)"; n.addEventListener("click",function(){ set(""); }); r.appendChild(n); }
    AF_LIBRE_PALETTE.forEach(function(col){
      var b=document.createElement("button"); b.type="button"; b.setAttribute("aria-label",col);
      b.style.cssText="width:30px;height:30px;border-radius:50%;cursor:pointer;background:"+col+";border:2px solid "+(String(val).toLowerCase()===col?"var(--txt)":"var(--bdr)");
      b.addEventListener("click",function(){ set(col); }); r.appendChild(b);
    });
    var i=document.createElement("input"); i.type="color"; i.value=afHex(val)||"#000000"; i.setAttribute("aria-label","Autre couleur");
    i.style.cssText="width:40px;height:32px;border:none;padding:0;background:none;cursor:pointer";
    i.addEventListener("input",function(){ set(i.value,true); }); r.appendChild(i);
  };
  var modif=function(){ L.depart=false; };
  var rep=function(){ afLibrePanneau(box,X); X.redessiner(); };

  // Le fond
  var bf=bloc("Le fond");
  puce(bf,[["uni","Fond uni"],["img","Mon image"]],L.fond.mode,function(m){
    L.fond.mode=m;
    if(m==="img"&&L.depart){ var q=X.lienQr?afLibreEl("qr",{lien:X.lienQr.lien,label:X.lienQr.label}):null; L.els=q?[q]:[]; if(q){ q.x=0.73; q.y=0.79; q.w=0.22; X.choisir(q.id); } L.depart=false; }
    if(m==="img"&&L.fond.img) st.format="image";
    if(m==="uni"&&st.format==="image") st.format="story";
    X.peindreFormat(); rep();
    if(m==="img"&&L.fond.img) afLibreNettoyerSurImage(L,X,rep);
  });
  var fr=document.createElement("div"); fr.style.marginTop="10px"; bf.appendChild(fr);
  var note=document.createElement("div"); note.style.cssText="font-size:11px;color:var(--mut);margin-top:6px;line-height:1.45";
  if(L.fond.mode==="uni"){
    couleurs(fr,L.fond.couleur,function(v,doux){ L.fond.couleur=v; modif(); if(doux) X.redessiner(); else rep(); });
    note.textContent="Une couleur unie, et vous ajoutez ce que vous voulez dessus.";
  } else {
    var r=ligne(fr);
    bouton(r,L.fond.img?"Changer l'image":"Choisir mon image",function(){
      afChoisirImage(function(src){
        var ancien=L.fond.img; L.fond.img=afLibreImageSauver(src,X.e.id); afLibreImageSuppr(ancien); modif();
        afLibreImageCharger(L.fond.img).then(function(im){ if(im){ X.ratio(im.height/im.width); st.format="image"; X.peindreFormat(); } rep(); afLibreNettoyerSurImage(L,X,rep); });
      },1600);
    },"border-style:dashed");
    note.textContent="Une affiche déjà faite : elle reste telle quelle, vous ajoutez le QR code (ou autre chose) par-dessus.";
  }
  bf.appendChild(note);

  // Ajouter
  var ba=bloc("Ajouter par-dessus");
  var g=document.createElement("div"); g.style.cssText="display:grid;grid-template-columns:repeat(3,1fr);gap:8px"; ba.appendChild(g);
  [["qr","QR code"],["photo","Photo"],["txt","Texte"],["logo","Logo du club"],["stamp","Tampon COMPLET"],["sponsor","Logo sponsor"]].forEach(function(a){
    var b=document.createElement("button"); b.type="button"; b.textContent=a[1]; b.dataset.ajout=a[0];
    b.style.cssText="min-height:44px;padding:6px 4px;border-radius:12px;border:1.5px dashed var(--bdr);background:var(--card);color:var(--txt);font-size:12px;font-weight:700;cursor:pointer";
    b.addEventListener("click",function(){
      if(L.els.length>=30){ askAlert("30 éléments au maximum sur une affiche."); return; }
      var el=afLibreEl(a[0],{lien:X.lienQr?X.lienQr.lien:"url",label:X.lienQr?X.lienQr.label:"EN SAVOIR PLUS",sp:(X.sponsors[0]||{}).nom});
      el.x=(1-el.w)/2; el.y=0.38+0.03*(L.els.length%5);
      L.els.push(el); modif(); X.choisir(el.id); rep();
      if(a[0]==="photo") choisirPhoto(el);
      showToast("Ajouté : faites-le glisser où vous voulez");
    });
    g.appendChild(b);
  });
  function choisirPhoto(el){
    afChoisirImage(function(src){
      var ancien=el.src; el.src=afLibreImageSauver(src,X.e.id); afLibreImageSuppr(ancien); modif();
      afLibreImageCharger(el.src).then(rep);
    },1200);
  }

  // L'élément choisi
  var el=L.els.find(function(x){ return x.id===X.sel(); });
  var be=bloc(el?{qr:"QR code",txt:"Texte",photo:"Photo",logo:"Logo du club",sponsor:"Logo sponsor",stamp:"Tampon COMPLET"}[el.t]:"Élément choisi");
  be.id="af-libre-el";
  var aide=function(t){ var d=document.createElement("div"); d.style.cssText="font-size:11px;color:var(--mut);line-height:1.45;margin-top:6px"; d.textContent=t; be.appendChild(d); };
  if(!el){ aide("Touchez un élément de l'affiche pour le régler. Faites-le glisser pour le déplacer, tirez la poignée orange pour l'agrandir."); return; }
  var champ=function(val, ph, max, set, multi){
    var i=document.createElement(multi?"textarea":"input"); i.className="form-input"; i.maxLength=max; i.placeholder=ph; i.value=val||"";
    if(multi){ i.rows=3; i.style.cssText="resize:vertical;line-height:1.4;white-space:pre-wrap"; }
    i.addEventListener("input",function(){ set(i.value); modif(); X.redessiner(); }); be.appendChild(i); return i;
  };
  var sous=function(t){ var d=document.createElement("div"); d.style.cssText="font-size:12px;font-weight:700;color:var(--mut);margin:10px 0 6px"; d.textContent=t; be.appendChild(d); };
  if(el.t==="qr"){
    sous("Le QR code mène vers");
    var opts=[]; if(X.liens.evt) opts.push(["evt","L'inscription"]); if(X.liens.trn) opts.push(["trn","La page du tournoi"]); opts.push(["url","Un autre lien"]);
    puce(be,opts,el.lien,function(v){ el.lien=v; modif(); rep(); });
    if(el.lien==="url"){ var u=champ(el.url,"https://…",300,function(v){ el.url=v.trim(); }); u.type="url"; u.style.marginTop="8px"; }
    sous("Texte sous le QR code");
    champ(el.label,"S'INSCRIRE",24,function(v){ el.label=v; });
    var lb=document.createElement("label"); lb.style.cssText="display:flex;align-items:center;gap:10px;min-height:38px;font-size:13px;font-weight:600;color:var(--txt);cursor:pointer;margin-top:6px";
    var cb=document.createElement("input"); cb.type="checkbox"; cb.checked=!!el.fond; cb.style.cssText="width:20px;height:20px;accent-color:var(--dkg)";
    cb.addEventListener("change",function(){ el.fond=cb.checked; modif(); X.redessiner(); });
    lb.appendChild(cb); lb.appendChild(document.createTextNode("Fond blanc arrondi (lisible sur une affiche sombre)")); be.appendChild(lb);
    aide("Le QR code reste net à l'impression, même en grand.");
  }
  if(el.t==="txt"){
    champ(el.txt,"Votre texte",300,function(v){ el.txt=v; },true);
    sous("Police");
    puce(be,[["impact","Gras"],["sans","Simple"],["serif","Élégante"]],el.pol,function(v){ el.pol=v; modif(); rep(); });
    sous("Taille");
    var rg=document.createElement("input"); rg.type="range"; rg.min="2"; rg.max="22"; rg.step="0.5"; rg.value=String(Math.round(el.taille*200)/2); rg.setAttribute("aria-label","Taille du texte");
    rg.style.cssText="width:100%;accent-color:var(--dkg)";
    rg.addEventListener("input",function(){ el.taille=Number(rg.value)/100; modif(); X.redessiner(); }); be.appendChild(rg);
    sous("Couleur du texte");
    couleurs(be,el.coul,function(v,doux){ el.coul=v; modif(); if(doux) X.redessiner(); else rep(); });
    sous("Bandeau derrière le texte");
    couleurs(be,el.fondC,function(v,doux){ el.fondC=v; modif(); if(doux) X.redessiner(); else rep(); },true);
  }
  if(el.t==="photo"){
    var rp=ligne(be); bouton(rp,el.src?"Changer la photo":"Choisir la photo",function(){ choisirPhoto(el); },"border-style:dashed");
    sous("Forme");
    puce(be,[["","Simple"],["cadre","Cadre blanc"],["rond","Ronde"]],el.forme||"",function(v){ el.forme=v; modif(); rep(); });
    sous("Cadrage");
    puce(be,[[1,"Carré"],[0.75,"Paysage"],[1.33,"Portrait"]],el.ratio,function(v){ el.ratio=v; modif(); rep(); });
  }
  if(el.t==="logo") aide("Le logo du club (Paramètres › Club), ou ses initiales s'il n'y en a pas.");
  if(el.t==="sponsor"){
    if(!X.sponsors.length) aide("Aucun sponsor enregistré : ajoutez-les dans Sponsors.");
    else { sous("Sponsor"); puce(be,X.sponsors.map(function(s){ return [s.nom,s.nom]; }),el.sp,function(v){ el.sp=v; modif(); rep(); }); }
  }
  if(el.t==="stamp") aide("Il apparaît tout seul sur l'affiche quand il n'y a plus de places. Ici, il est en transparence tant que ce n'est pas complet.");
  var ra=ligne(be); ra.style.marginTop="14px";
  var idx=L.els.indexOf(el);
  bouton(ra,"Devant",function(){ if(idx<L.els.length-1){ L.els.splice(idx,1); L.els.push(el); modif(); rep(); } });
  bouton(ra,"Derrière",function(){ if(idx>0){ L.els.splice(idx,1); L.els.unshift(el); modif(); rep(); } });
  bouton(ra,"Dupliquer",function(){
    if(L.els.length>=30) return;
    var c=JSON.parse(JSON.stringify(el)); c.id=afLibreId(); c.x=Math.min(0.9,c.x+0.04); c.y=Math.min(0.9,c.y+0.04);
    if(c.t==="photo"&&c.src){ var d=AF_LIBRE_SRC[c.src]; c.src=d?afLibreImageSauver(d,X.e.id):null; if(c.src) AF_LIBRE_IMG[c.src]=AF_LIBRE_IMG[el.src]; }
    L.els.push(c); modif(); X.choisir(c.id); rep();
  });
  bouton(ra,"Supprimer",function(){
    L.els.splice(idx,1); if(el.t==="photo") afLibreImageSuppr(el.src); modif(); X.choisir(null); rep();
  },"color:var(--red);border-color:color-mix(in srgb,var(--red) 40%,transparent)");
}

// Toucher / glisser sur l'aperçu : choisir, déplacer, agrandir (poignée du coin).
function afLibreBrancher(cv, X){
  var geste=null;
  var pt=function(ev){ var r=cv.getBoundingClientRect(), F=X.format(); return {x:(ev.clientX-r.left)/r.width*F.bw, y:(ev.clientY-r.top)/r.height*F.bh, F:F, r:r}; };
  cv.addEventListener("pointerdown",function(ev){
    if(X.st.modele!=="libre") return;
    var p=pt(ev), b=X.boites()||[], L=X.st.libre, cible=null, poignee=false;
    var s=b.find(function(x){ return x.id===X.sel(); });
    if(s&&Math.abs(p.x-(s.x+s.w+3))<14&&Math.abs(p.y-(s.y+s.h+3))<14){ cible=s; poignee=true; }
    for(var i=b.length-1;i>=0&&!cible;i--){ var q=b[i]; if(p.x>=q.x&&p.x<=q.x+q.w&&p.y>=q.y&&p.y<=q.y+q.h) cible=q; }
    if(!cible){ if(X.sel()){ X.choisir(null); X.panneau(); X.redessiner(); } return; }
    var el=L.els.find(function(x){ return x.id===cible.id; }); if(!el) return;
    ev.preventDefault();
    if(X.sel()!==el.id){ X.choisir(el.id); X.panneau(); }
    geste={el:el,poignee:poignee,x0:p.x,y0:p.y,ex:el.x,ey:el.y,ew:el.w,et:el.taille||0,F:p.F};
    try{ cv.setPointerCapture(ev.pointerId); }catch(e){}
    X.dessinerVite();
  });
  cv.addEventListener("pointermove",function(ev){
    if(!geste) return; var p=pt(ev), g=geste, el=g.el;
    if(g.poignee){
      var nw=Math.max(0.05,Math.min(1.2,g.ew+(p.x-g.x0)/g.F.bw));
      if(el.t==="txt"&&g.ew>0) el.taille=Math.max(0.015,g.et*nw/g.ew);
      el.w=nw;
    } else {
      el.x=Math.max(-0.3,Math.min(0.95,g.ex+(p.x-g.x0)/g.F.bw));
      el.y=Math.max(-0.3,Math.min(0.95,g.ey+(p.y-g.y0)/g.F.bh));
    }
    X.st.libre.depart=false;
    X.dessinerVite();
  });
  var fin=function(){ if(!geste) return; var t=geste.poignee&&geste.el.t==="txt"; geste=null; X.redessiner(); if(t) X.panneau(); };
  cv.addEventListener("pointerup",fin); cv.addEventListener("pointercancel",fin);
}
