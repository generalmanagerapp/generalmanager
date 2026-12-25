/* ===== 14z-ag-pv-modele.js — PV d'assemblée générale : contenu, mise en forme et PDF =====
   Sans écran (l'écran est dans 14z-ag-pv.js). Le document est en français, comme les autres PDF.
   pv = {blocs:[…], retires:[ids], police, taille, inter}
     bloc texte : {id, t:"sec", titre, runs:[{x, b, i, u, f, s}], al, vu, auto, fixe, facultatif}
     pièce      : {id, t:"pj", nom, mime, w (% de la largeur), ml (% depuis la gauche), n (morceaux enregistrés)}
   Jamais de HTML enregistré : seulement du texte et des attributs contrôlés (pvNet).
   « En jaune » (pvAVoir) : texte type pas encore corrigé ni validé ; le PDF est refusé tant qu'il en reste. */

var PV_POLICES={
  times:{nom:"Times",css:"'Times New Roman', Tinos, serif",pdf:"times"},
  arial:{nom:"Arial",css:"Arial, Helvetica, sans-serif",pdf:"helvetica"},
  courier:{nom:"Courier",css:"'Courier New', Courier, monospace",pdf:"courier"},
  garamond:{nom:"Garamond",css:"'PV garamond', serif",fichier:true},
  merriweather:{nom:"Merriweather",css:"'PV merriweather', serif",fichier:true},
  playfair:{nom:"Playfair",css:"'PV playfair', serif",fichier:true},
  roboto:{nom:"Roboto",css:"'PV roboto', sans-serif",fichier:true},
  opensans:{nom:"Open Sans",css:"'PV opensans', sans-serif",fichier:true},
  lato:{nom:"Lato",css:"'PV lato', sans-serif",fichier:true},
  montserrat:{nom:"Montserrat",css:"'PV montserrat', sans-serif",fichier:true}
};
var PV_STYLES=[["r","normal"],["b","bold"],["i","italic"],["bi","bolditalic"]];
var PV_TAILLES=[9,10,11,12,14,16,18];
var PV_INTER=[1.2,1.5,2];

function pvCleCss(css){
  var f=String(css||"").split(",")[0].replace(/['"]/g,"").trim().toLowerCase();
  if(!f) return "";
  return Object.keys(PV_POLICES).filter(function(k){ return PV_POLICES[k].css.split(",")[0].replace(/['"]/g,"").toLowerCase()===f; })[0]||"";
}
function pvTexte(b){ return ((b&&b.runs)||[]).map(function(r){ return r.x; }).join(""); }
function pvRuns(t){ t=String(t==null?"":t); return t?[{x:t}]:[]; }

// Ce qui vient de la base ou de l'écran : tout est retypé, rien d'autre ne passe.
function pvNetRuns(runs){
  return (Array.isArray(runs)?runs:[]).slice(0,600).map(function(r){
    var o={x:String((r&&r.x)||"").slice(0,8000)};
    if(r&&r.b) o.b=true; if(r&&r.i) o.i=true; if(r&&r.u) o.u=true;
    if(r&&PV_POLICES[r.f]) o.f=r.f;
    if(r&&PV_TAILLES.indexOf(+r.s)>=0) o.s=+r.s;
    return o;
  }).filter(function(o){ return o.x; });
}
function pvNet(d){
  d=d||{};
  var blocs=(Array.isArray(d.blocs)?d.blocs:[]).slice(0,80).map(function(b){
    var id=String((b&&b.id)||"").replace(/[^A-Za-z0-9_-]/g,"").slice(0,60); if(!id) return null;
    if(b.t==="pj"){
      var w=Math.max(25,Math.min(100,+b.w||60));
      return {id:id,t:"pj",nom:String(b.nom||"").slice(0,120),mime:String(b.mime||"").slice(0,100),w:w,ml:Math.max(0,Math.min(100-w,+b.ml||0)),n:Math.max(0,Math.min(20,parseInt(b.n,10)||0))};
    }
    var o={id:id,t:"sec",titre:String(b.titre||"").slice(0,120),runs:pvNetRuns(b.runs),al:/^(left|center|right|justify)$/.test(b.al)?b.al:"",vu:!!b.vu,auto:!!b.auto};
    if(b.fixe) o.fixe=true; if(b.facultatif) o.facultatif=true; if(b.libre) o.libre=true;
    return o;
  }).filter(Boolean);
  return {blocs:blocs,retires:(Array.isArray(d.retires)?d.retires:[]).map(String).slice(0,80),
    police:PV_POLICES[d.police]?d.police:"times",taille:PV_TAILLES.indexOf(+d.taille)>=0?+d.taille:11,inter:PV_INTER.indexOf(+d.inter)>=0?+d.inter:1.5};
}

function pvDateFr(iso){ var m=String(iso||"").match(/^(\d{4})-(\d{2})-(\d{2})$/); return m?m[3]+"/"+m[2]+"/"+m[1]:""; }
function pvHeures(e){ return String((e&&e.heure)||"").match(/\d{1,2}h\d{0,2}/g)||[]; }
function pvVoteLigne(o){
  if(o.election) return "Vote : "+agResultatTxt(o)+".";
  return "Vote : "+o.pour+" pour, "+o.contre+" contre, "+o.abst+" abstention"+(o.abst>1?"s":"")+"."+(o.exprimes?(o.adoptee?" Adoptée.":" Rejetée."):"");
}

// Texte type d'une AG, à corriger (en jaune tant qu'on n'y a pas touché).
function pvModele(e,cfg){
  var h=pvHeures(e), date=pvDateFr(e&&e.date), lieu=String((e&&e.lieu)||"").trim();
  var fin=cfg.heureFin?cfg.heureFin.replace(":","h"):(h.length>1?h[h.length-1]:"20h00");
  var S=function(id,titre,texte,plus){ return Object.assign({id:id,t:"sec",titre:titre,runs:pvRuns(texte),al:"",vu:false,auto:false},plus||{}); };
  var odj=(cfg.points&&cfg.points.length)?cfg.points:["Rapport moral","Rapport financier"].concat(cfg.resolutions.map(function(r){ return String(r.texte).replace(/\s+/g," ").slice(0,120); })).concat(["Élection du bureau","Projets de la saison prochaine","Questions diverses"]);
  return [
    S("ouv","Ouverture de la séance","La séance est ouverte"+(date?" le "+date:"")+" à "+(h[0]||"18h00")+(lieu?", "+lieu:"")+".",{fixe:true}),
    S("pres","Président de séance","",{fixe:true}),
    S("sec","Secrétaire de séance","",{fixe:true}),
    S("presents","Présents","25 membres présents, 3 pouvoirs.",{fixe:true}),
    S("odj","Ordre du jour",odj.map(function(t,i){ return (i+1)+". "+t; }).join("\n"),{fixe:true}),
    S("moral","Rapport moral","Le président présente la saison écoulée. Le rapport moral est approuvé."),
    S("fin","Rapport financier","Le trésorier présente les comptes de la saison. Ils sont approuvés.")
  ].concat(cfg.resolutions.map(function(r,i){
    return S("res_"+String(r.id).replace(/[^A-Za-z0-9_-]/g,""),"Résolution "+(i+1),r.texte+"\nVote : adoptée à l'unanimité.");
  })).concat([
    S("elec","Élection du bureau","Le bureau sortant est reconduit."),
    S("proj","Projets de la saison prochaine","Les projets de la saison prochaine sont présentés aux membres."),
    S("qd","Questions diverses","Aucune.",{facultatif:true}),
    S("clo","Clôture de la séance","La séance est levée à "+fin+".",{fixe:true})
  ]);
}

// Ce que l'appli sait déjà (présents, votes) : repris tel quel, pas en jaune.
function pvDonnees(e,cfg,presences,votes){
  var a={};
  if(presences&&presences.length){
    var q=agQuorum(presences,cfg);
    a.presents=q.presents+" membre"+(q.presents>1?"s":"")+" présent"+(q.presents>1?"s":"")+", "+q.pouvoirs+" pouvoir"+(q.pouvoirs>1?"s":"")+", soit "+q.voix+" voix."+
      (q.atteint===null?"":q.atteint?" Quorum atteint ("+q.besoin+" voix nécessaires).":" Quorum non atteint : "+q.voix+" voix sur "+q.besoin+" nécessaires.");
  }
  cfg.resolutions.forEach(function(r){
    var o=agResultat(r,votes||[],presences||[],cfg.majorite);
    if(o.election?o.liste.some(function(c){ return c.voix>0; }):o.pour+o.contre+o.abst>0) a["res_"+String(r.id).replace(/[^A-Za-z0-9_-]/g,"")]=r.texte+"\n"+pvVoteLigne(o);
  });
  return a;
}

// Met le PV d'accord avec l'événement et l'appli, sans toucher à ce qui a été corrigé ou validé.
// presences = null : pas pu les lire (hors ligne) ; les textes déjà repris restent.
function pvActualiser(pv,e,cfg,presences,votes){
  var neuf=!pv||!pv.blocs||!pv.blocs.length;
  pv=pvNet(pv);
  var modele=pvModele(e,cfg), auto=pvDonnees(e,cfg,presences,votes), parId={};
  modele.forEach(function(m){ parId[m.id]=m; });
  if(neuf) pv.blocs=modele.slice();
  else {
    // Résolution retirée des réglages : son bloc part, sauf s'il a été corrigé à la main.
    pv.blocs=pv.blocs.filter(function(b){ return !(b.t==="sec"&&b.id.indexOf("res_")===0&&!parId[b.id]&&(b.auto||!b.vu)); });
    modele.forEach(function(m,i){
      if(pv.retires.indexOf(m.id)>=0||pv.blocs.some(function(b){ return b.id===m.id; })) return;
      var pos=0;
      for(var k=i-1;k>=0;k--){ var j=pv.blocs.map(function(b){ return b.id; }).indexOf(modele[k].id); if(j>=0){ pos=j+1; break; } }
      pv.blocs.splice(pos,0,m);
    });
  }
  pv.blocs.forEach(function(b){
    if(b.t!=="sec") return;
    var a=auto[b.id], m=parId[b.id];
    if(a&&(b.auto||!b.vu)){ if(pvTexte(b)!==a) b.runs=pvRuns(a); b.auto=true; return; }
    if(b.auto&&!a&&presences){ b.auto=false; b.vu=false; if(m) b.runs=m.runs; return; }
    if(m&&!b.auto&&!b.vu&&pvTexte(b)!==pvTexte(m)) b.runs=m.runs;
  });
  return pv;
}
function pvAVoir(b){ return b.t==="sec"&&!b.auto&&!b.vu&&!(b.facultatif&&!pvTexte(b).trim()); }
function pvReste(pv){ return pv.blocs.filter(pvAVoir).length; }
function pvSaisir(b,texte){ b.runs=pvRuns(texte); b.auto=false; b.vu=!!String(texte).trim(); }

// ── Mise en page ───────────────────────────────────────────────────
// Coupe des morceaux de texte en lignes. mesurer(texte, run) = largeur. fin = dernière ligne d'un paragraphe (jamais justifiée).
function pvLignes(runs,largeur,mesurer){
  var lignes=[], cur=[], l=0;
  function finir(fin){
    while(cur.length&&cur[cur.length-1].esp){ l-=cur.pop().w; }
    lignes.push({m:cur,l:l,fin:fin}); cur=[]; l=0;
  }
  function poser(t,r){
    var esp=/^ +$/.test(t), w=mesurer(t,r);
    if(esp){ if(cur.length){ cur.push({x:t,r:r,w:w,esp:true}); l+=w; } return; }
    if(l+w>largeur&&cur.length) finir(false);
    if(w>largeur){
      // Mot plus long que la ligne : coupé à la lettre.
      var debut="";
      for(var i=0;i<t.length;i++){
        if(debut&&mesurer(debut+t[i],r)>largeur){ cur.push({x:debut,r:r,w:mesurer(debut,r)}); l+=cur[0].w; finir(false); debut=""; }
        debut+=t[i];
      }
      t=debut; w=mesurer(t,r);
    }
    cur.push({x:t,r:r,w:w}); l+=w;
  }
  (runs||[]).forEach(function(r){
    String(r.x).replace(/\r/g,"").split(/(\n| +)/).forEach(function(t){
      if(!t) return;
      if(t==="\n") finir(true); else poser(t,r);
    });
  });
  if(cur.length) finir(true);
  return lignes;
}

// ── Polices ajoutées (fonts/pv/) : chargées seulement si le document s'en sert ──
var PV_FICHIERS={};
function pvFichier(nom){
  if(PV_FICHIERS[nom]) return Promise.resolve(PV_FICHIERS[nom]);
  return fetch("fonts/pv/"+nom+".ttf").then(function(r){ if(!r.ok) throw new Error("police "+nom); return r.arrayBuffer(); }).then(function(buf){
    var o=new Uint8Array(buf), s=""; for(var i=0;i<o.length;i+=0x8000) s+=String.fromCharCode.apply(null,o.subarray(i,i+0x8000));
    return (PV_FICHIERS[nom]=btoa(s));
  });
}
function pvPolicesUtiles(pv){
  var u={}; u[pv.police]=true;
  pv.blocs.forEach(function(b){ (b.runs||[]).forEach(function(r){ if(r.f) u[r.f]=true; }); });
  return Object.keys(u).filter(function(k){ return PV_POLICES[k]&&PV_POLICES[k].fichier; });
}
function pvInstallerPolices(doc,cles){
  return Promise.all(cles.reduce(function(l,k){
    return l.concat(PV_STYLES.map(function(s){
      var f=k+"-"+s[0];
      return pvFichier(f).then(function(b64){ doc.addFileToVFS(f+".ttf",b64); doc.addFont(f+".ttf","pv-"+k,s[1]); });
    }));
  },[]));
}
function pvImageTaille(src){
  return new Promise(function(ok){ var i=new Image(); i.onload=function(){ ok({l:i.width,h:i.height}); }; i.onerror=function(){ ok(null); }; i.src=src; });
}

// ── PDF ───────────────────────────────────────────────────────────
// meta = {club, nature} ; donnees = {id de pièce : data:…} ; sg = bloc de signature (js/08e) ou null.
async function pvPdf(pv,meta,donnees,sg){
  var doc=new window.jspdf.jsPDF({unit:"mm",format:"a4"});
  await pvInstallerPolices(doc,pvPolicesUtiles(pv));
  var W=210, H=297, ML=18, MR=18, HAUT=22, BAS=280, L=W-ML-MR, y=HAUT, PT=0.3528;
  function police(r,taille,gras){
    var k=(r&&r.f)||pv.police, P=PV_POLICES[k], st=(gras||(r&&r.b))?((r&&r.i)?"bolditalic":"bold"):((r&&r.i)?"italic":"normal");
    doc.setFont(P.fichier?"pv-"+k:P.pdf,st); doc.setFontSize((r&&r.s)||taille);
  }
  function mesurer(taille,gras){ return function(t,r){ police(r,taille,gras); return doc.getTextWidth(t); }; }
  function place(h){ if(y+h>BAS){ doc.addPage(); y=HAUT; } }
  function ecrire(runs,taille,gras,al,x,large,reserve){
    var lignes=pvLignes(runs,large,mesurer(taille,gras));
    lignes.forEach(function(lg,n){
      var t=lg.m.reduce(function(m,w){ return Math.max(m,(w.r&&w.r.s)||taille); },lg.m.length?0:taille), h=t*PT*pv.inter;
      place(n===0&&reserve?h+reserve:h);
      var base=y+t*PT, cx=x, sup=0;
      if(al==="center") cx=x+(large-lg.l)/2;
      else if(al==="right") cx=x+large-lg.l;
      else if(al==="justify"&&!lg.fin){ var ne=lg.m.filter(function(w){ return w.esp; }).length; if(ne) sup=(large-lg.l)/ne; }
      lg.m.forEach(function(w){
        police(w.r,taille,gras); doc.setTextColor(20,20,20);
        var wl=w.w+(w.esp?sup:0);
        if(!w.esp) doc.text(w.x,cx,base);
        if(w.r&&w.r.u){ doc.setDrawColor(20,20,20); doc.setLineWidth(0.2); doc.line(cx,base+0.8,cx+wl,base+0.8); }
        cx+=wl;
      });
      y+=h;
    });
  }

  var titre="Procès-verbal de l'assemblée générale "+(meta.nature||"ordinaire");
  ecrire(pvRuns(titre+(meta.club?"\n"+meta.club:"")),pv.taille*1.3,true,"center",ML+14,L-28);
  y+=6;
  var annexes=[];
  for(var i=0;i<pv.blocs.length;i++){
    var b=pv.blocs[i];
    if(b.t==="sec"){
      if(b.facultatif&&!pvTexte(b).trim()) continue;
      place(pv.taille*PT*pv.inter*2.4);
      if(b.titre){ ecrire(pvRuns(b.titre),pv.taille,true,"",ML,L); }
      ecrire(b.runs,pv.taille,false,b.al,ML,L);
      y+=3.5;
    } else {
      var d=donnees&&donnees[b.id];
      if(/^image\//.test(b.mime)&&d){
        var dim=await pvImageTaille(d);
        if(dim){
          var w=L*b.w/100, h=w*dim.h/dim.l, max=BAS-HAUT;
          if(h>max){ w=w*max/h; h=max; }
          place(h); doc.addImage(d,"JPEG",ML+L*b.ml/100,y,w,h); y+=h+4; continue;
        }
      }
      var pdfJoint=b.mime==="application/pdf"&&!!d;
      if(pdfJoint) annexes.push(d);
      ecrire([{x:"Pièce jointe : "+b.nom+(pdfJoint?" (en annexe, à la fin)":""),i:true}],pv.taille,false,"",ML,L);
      y+=3.5;
    }
  }

  // Signatures : président à gauche, secrétaire à droite.
  var nomDe=function(id){ var x=pv.blocs.filter(function(k){ return k.id===id; })[0]; return x?pvTexte(x).split("\n")[0].trim().slice(0,40):""; };
  place(sg?48:22); y+=8;
  police(null,pv.taille,true); doc.setTextColor(20,20,20);
  doc.text("Le président de séance",ML,y); doc.text("Le secrétaire de séance",W/2+10,y);
  police(null,pv.taille);
  if(nomDe("pres")) doc.text(nomDe("pres"),ML,y+5);
  if(nomDe("sec")) doc.text(nomDe("sec"),W/2+10,y+5);
  if(sg) sigDessiner(doc,sg,sg.role==="dirigeant"?ML:W/2+10,y+12);

  var np=doc.getNumberOfPages();
  if(np>1) for(var p=1;p<=np;p++){ doc.setPage(p); doc.setFont("helvetica","normal"); doc.setFontSize(8); doc.setTextColor(130,130,130); doc.text(p+" / "+np,W/2,291,{align:"center"}); }
  doc._pvAnnexes=annexes;
  return doc;
}

function pvOctets(dataUrl){
  var b=atob(String(dataUrl).split(",")[1]||""), o=new Uint8Array(b.length);
  for(var i=0;i<b.length;i++) o[i]=b.charCodeAt(i);
  return o;
}
// Le fichier final : les PDF joints sont ajoutés à la fin, avec le paraphe sur leurs pages aussi.
async function pvFichierPdf(doc,nom,initiales){
  var annexes=doc._pvAnnexes||[];
  if(!annexes.length) return new File([doc.output("blob")],nom,{type:"application/pdf"});
  await chargerPdfLib();
  var sortie=await window.PDFLib.PDFDocument.load(doc.output("arraybuffer"));
  var gras=initiales?await sortie.embedFont(window.PDFLib.StandardFonts.HelveticaBold):null;
  for(var i=0;i<annexes.length;i++){
    var src=await window.PDFLib.PDFDocument.load(pvOctets(annexes[i]));
    var pages=await sortie.copyPages(src,src.getPageIndices());
    pages.forEach(function(pg){
      sortie.addPage(pg);
      if(!gras) return;
      // En bas à droite de la page telle qu'on la voit, même si elle est pivotée.
      var r=((pg.getRotation().angle%360)+360)%360, t=9, m=22, b=14, lt=gras.widthOfTextAtSize(initiales,t), taille=pg.getSize(), x=taille.width, h=taille.height;
      var pos=r===90?{x:x-b,y:h-m-lt}:r===180?{x:m+lt,y:h-b}:r===270?{x:b,y:m+lt}:{x:x-m-lt,y:b};
      pg.drawText(initiales,{x:pos.x,y:pos.y,size:t,font:gras,rotate:window.PDFLib.degrees(r)});
    });
  }
  return new File([await sortie.save()],nom,{type:"application/pdf"});
}
