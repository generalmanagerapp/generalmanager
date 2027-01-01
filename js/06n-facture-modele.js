// ═══ MODÈLE DE FACTURE DU CLUB ══════════════════════════════════════
// Une seule mise en page pour toutes les factures du club (sponsors et autres clients, licences) :
// logo et couleur du club, Émetteur / Destinataire, tableau Qté / Prix / Total, règlement.
// L'émetteur vient de Paramètres > Facturation. Le document est en français.

function factInfosClub(){ return (window.CURRENT_CLUB&&window.CURRENT_CLUB.facturation)||{}; }
function factMontant(v){
  var p=(Math.round((Number(v)||0)*100)/100).toFixed(2).split(".");
  return p[0].replace(/\B(?=(\d{3})+(?!\d))/g," ")+","+p[1]+" €";
}
function factAdresseLignes(a){
  return String(a||"").replace(/,?\s+(?=\d{5}\b)/,"\n").split("\n").map(function(x){ return x.trim().replace(/,$/,""); }).filter(Boolean);
}
// Colonne « Émetteur » : texte, ou [libellé en gras, valeur].
function factEmetteur(repli){
  var f=factInfosClub(), r=repli||{};
  var indep=!!(window.CURRENT_CLUB&&window.CURRENT_CLUB.type==="independant");
  var forme=f.forme!=null?f.forme:(indep?"":"Association loi 1901");
  var l=factAdresseLignes(f.adresse||r.adresse);
  if(forme) l.push(forme);
  [["RNA",f.rna],["SIRET",f.siret||r.siret],["APE",f.ape]].forEach(function(x){ if(x[1]) l.push([x[0],x[1]]); });
  if(f.tel) l.push("Tél. : "+f.tel);
  if(f.mail) l.push("Mail : "+f.mail);
  if(f.site) l.push(f.site);
  return { nom:f.nom||r.nom||clubLabel(), lignes:l };
}
function factLogoImage(){
  var l=typeof clubLogo==="function"?clubLogo():null;
  if(!l||!/^data:image\/(png|jpe?g);base64,/i.test(l)) return null;
  return (window.CURRENT_CLUB&&window.CURRENT_CLUB.type==="independant")?null:l;
}
function factTotaux(m){
  var ht=m.lignes.reduce(function(t,l){ return t+(Number(l.q)||0)*(Number(l.pu)||0); },0);
  ht=Math.round(ht*100)/100;
  var tva=m.tva?Math.round(ht*(Number(m.taux)||20))/100:0;
  return { ht:ht, tva:tva, ttc:Math.round((ht+tva)*100)/100 };
}
// Style relevé sur la facture type du club (Paramètres > Facturation) : rien d'autre que ces 5 réglages.
function factModeleNet(o){
  if(!o||typeof o!=="object") return null;
  var r={};
  if(typeof o.couleur==="string"&&/^#[0-9a-f]{6}$/i.test(o.couleur)) r.couleur=o.couleur.toLowerCase();
  if(["gauche","centre","droite"].indexOf(o.logo)>=0) r.logo=o.logo;
  if(["plein","clair","lignes"].indexOf(o.tableau)>=0) r.tableau=o.tableau;
  var txt=function(v,n){ return typeof v==="string"&&v!=="null"?v.replace(/\s+/g," ").trim().slice(0,n):""; };
  if(txt(o.titre,30)&&!/\d{3}/.test(o.titre)) r.titre=txt(o.titre,30).toUpperCase();
  if(txt(o.mention,300)&&!/[A-Z]{2}\d{2}[ ]?\d{4}/.test(o.mention)) r.mention=txt(o.mention,300);
  return Object.keys(r).length?r:null;
}
// Couleur du style, assombrie si elle est trop claire pour du texte blanc.
function factCouleur(mo){
  if(!mo||!mo.couleur) return clubPdfRgb();
  var c=[1,3,5].map(function(i){ return parseInt(mo.couleur.substr(i,2),16); });
  while(0.299*c[0]+0.587*c[1]+0.114*c[2]>150) c=c.map(function(v){ return Math.round(v*0.85); });
  return c;
}
// m : { num, date, echeance, client:{nom,lignes[]}, lignes:[{d,q,pu}], tva, taux, emetteur:{nom,adresse,siret},
//       payee:{date,moyen}|null, mode, rib:bool, mentions[], signature(doc,y), sig:{img,cachet,nom} }
function facturePdfModele(m){
  var doc=new window.jspdf.jsPDF(), K=210/826, mm=function(v){ return v*K; };
  doc._gmLogo=true; // le logo est posé ici
  var mo=factModeleNet(m.modele!==undefined?m.modele:factInfosClub().modele)||{};
  var C=factCouleur(mo), N=[11,18,38], G=[51,65,85], GC=[100,116,139], BL=[255,255,255];
  var police=function(px,style,font){ doc.setFont(font||"helvetica",style||"normal"); doc.setFontSize(px*K*2.8346); };
  var T=function(s,x,y,px,col,style,al,font){ police(px,style,font); doc.setTextColor(col[0],col[1],col[2]); doc.text(String(s==null?"":s),mm(x),mm(y),al?{align:al}:undefined); };
  var couper=function(s,larg,px,style){ police(px,style); return doc.splitTextToSize(String(s||""),mm(larg)); };
  var R=function(x,y,w,h,c){ doc.setFillColor(c[0],c[1],c[2]); doc.rect(mm(x),mm(y),mm(w),mm(h),"F"); };
  var L=function(x1,y,x2,c,w){ doc.setDrawColor(c[0],c[1],c[2]); doc.setLineWidth(mm(w)); doc.line(mm(x1),mm(y),mm(x2),mm(y)); };
  var em=factEmetteur(m.emetteur), tot=factTotaux(m);

  // En-tête
  var logo=factLogoImage(), aGauche=mo.logo==="droite", bord=aGauche?71:756, sens=aGauche?"left":"right";
  if(logo){ try{ var p=doc.getImageProperties(logo), k=Math.min(150/p.width,135/p.height), lw=p.width*k;
    var lx=mo.logo==="droite"?756-lw:(mo.logo==="centre"?413-lw/2:71);
    doc.addImage(logo,/png/i.test(logo.slice(0,20))?"PNG":"JPEG",mm(lx),mm(68),mm(lw),mm(p.height*k)); }catch(e){ console.warn(e); } }
  var titre=mo.titre||"FACTURE", tp=31; police(tp,"bold");
  while(tp>16&&doc.getTextWidth(titre)/K>255){ tp--; police(tp,"bold"); }
  T(titre,bord,108,tp,C,"bold",sens);
  T("N° "+m.num,bord,143,18,N,"bold",sens);
  [["Date d'émission : ",m.date,170],["Date d'échéance : ",m.echeance,189]].forEach(function(x){
    if(!x[1]) return;
    police(13,"bold"); var wl=doc.getTextWidth(x[0])/K; police(13); var wv=doc.getTextWidth(String(x[1]))/K;
    var x0=aGauche?71:756-wl-wv;
    T(x[0],x0,x[2],13,G,"bold"); T(x[1],x0+wl,x[2],13,G);
  });
  L(71,215,756,C,2);

  // Émetteur / Destinataire
  var colonne=function(x,titre,nom,lignes,coul,barre){
    var y=249; T(titre,x+15,y,13,coul,"bold"); y+=30;
    couper(nom,305,16,"bold").forEach(function(t){ T(t,x+15,y,16,N,"bold"); y+=21; });
    y+=5;
    (lignes||[]).forEach(function(l){
      if(Array.isArray(l)){ police(13.5,"bold"); var lab=l[0]+" : ", w=doc.getTextWidth(lab)/K; T(lab,x+15,y,13.5,G,"bold"); T(l[1],x+15+w,y,13.5,G); y+=20.8; return; }
      couper(l,305,13.5).forEach(function(t){ T(t,x+15,y,13.5,G); y+=20.8; });
    });
    R(x,236,3,y-236-6,barre); return y;
  };
  var yb=Math.max(colonne(71,"ÉMETTEUR",em.nom,em.lignes,C,C), colonne(426,"DESTINATAIRE",m.client.nom,m.client.lignes,G,[148,163,184]));

  // Tableau
  var y=Math.max(505,yb+20);
  var entete=function(){
    var encre=BL;
    if(mo.tableau==="clair"){ R(71,y,685,61,C.map(function(v){ return Math.round(v+(255-v)*0.88); })); encre=C; }
    else if(mo.tableau==="lignes"){ L(71,y,756,C,2); L(71,y+61,756,C,2); encre=C; }
    else R(71,y,685,61,C);
    T("DÉSIGNATION",83,y+33,13,encre,"bold"); T("QTÉ",481,y+33,13,encre,"bold","center");
    T("PRIX",626,y+24,13,encre,"bold","right"); T("UNITAIRE",626,y+43,13,encre,"bold","right");
    T(m.tva?"TOTAL HT":"TOTAL",744,y+33,13,encre,"bold","right");
    y+=61;
  };
  entete();
  m.lignes.forEach(function(l){
    var txt=couper(l.d,350,14), h=51+(txt.length-1)*20;
    if(y+h>1060){ doc.addPage(); y=71; entete(); }
    txt.forEach(function(t,i){ T(t,83,y+29+i*20,14,N); });
    T(String(l.q).replace(".",","),481,y+29,14,N,"normal","center");
    T(factMontant(l.pu),626,y+29,14,N,"normal","right");
    T(factMontant((Number(l.q)||0)*(Number(l.pu)||0)),744,y+29,14,N,"normal","right");
    y+=h; L(71,y,756,[203,213,225],1);
  });

  // Totaux, signature à gauche
  if(y+175+218>1075){ doc.addPage(); y=71; }
  y+=18; var yt=y;
  T("Total HT",439,y+20,14,G); T(factMontant(tot.ht),744,y+20,14,N,"normal","right"); L(427,y+34,756,[226,232,240],1);
  T("TVA"+(m.tva?" ("+(Number(m.taux)||20)+" %)":""),439,y+55,14,G); T(factMontant(tot.tva),744,y+55,14,N,"normal","right");
  R(427,y+70,329,46,[241,245,249]); L(427,y+70,756,C,2); L(427,y+116,756,C,2);
  T(m.payee?"Montant réglé":"Net à payer",439,y+98,16,C,"bold"); T(factMontant(tot.ttc),744,y+98,16,C,"bold","right");
  if(!m.tva) T("TVA non applicable, art. 293 B du CGI.",756,y+139,12.5,G,"italic","right");
  if(m.signature) m.signature(doc,mm(71),mm(yt+14));

  // Règlement
  var f=factInfosClub(), rangs=[];
  if(m.mode) rangs.push(["Mode de paiement",m.mode]);
  if(m.payee){ if(m.payee.date) rangs.push(["Date du paiement",m.payee.date]); }
  else if(m.rib&&f.iban){
    rangs.push(["Titulaire du compte",f.titulaire||em.nom]);
    rangs.push(["IBAN",f.iban,true]);
    if(f.bic) rangs.push(["BIC",f.bic,true]);
    rangs.push(["Référence à indiquer","Facture "+m.num]);
  }
  (m.mentions||[]).forEach(function(x){ if(x[1]) rangs.push(x); });
  var b=yt+175, h=50;
  var mis=rangs.map(function(r){ var t=r[2]?[r[1]]:couper(r[1],430,13.5); h+=28+(t.length-1)*20; return [r[0],t,r[2]]; });
  if(m.payee) h+=100;
  R(71,b,685,h,[248,250,252]); doc.setDrawColor(203,213,225); doc.setLineWidth(mm(1)); doc.rect(mm(71),mm(b),mm(685),mm(h)); R(71,b,4,h,C);
  T("MODALITÉS DE RÈGLEMENT",91,b+30,14,C,"bold");
  var yr=b+63;
  mis.forEach(function(r){
    T(r[0],91,yr,13,G,"bold");
    r[1].forEach(function(t,i){ T(t,311,yr+i*20,13.5,N,r[2]?"bold":"normal",null,r[2]?"courier":null); });
    yr+=28+(r[1].length-1)*20;
  });
  if(m.payee){
    var V=[19,134,58];
    doc.setDrawColor(V[0],V[1],V[2]); doc.setLineWidth(mm(3)); doc.roundedRect(mm(91),mm(yr+12),mm(180),mm(46),mm(8),mm(8),"S");
    T("ACQUITTÉE",181,yr+42,19,V,"bold","center");
    var s=m.sig;
    if(s){ try{
      if(s.cachet) sigImage(doc,s.cachet,mm(440),mm(yr-4),mm(90),mm(90));
      if(s.img) sigImage(doc,s.img,mm(550),mm(yr+4),mm(180),mm(64));
      if(s.nom) T(s.nom,730,yr+84,12,G,"normal","right");
    }catch(e){ console.warn(e); } }
  }

  if(mo.mention){
    var lm=couper(mo.mention,685,11.5,"italic"), ym=b+h+24;
    if(ym+lm.length*16>1078){ doc.addPage(); ym=90; }
    lm.forEach(function(t,i){ T(t,71,ym+i*16,11.5,GC,"italic"); });
  }

  // Pied de page
  var n=doc.getNumberOfPages();
  for(var i=1;i<=n;i++){
    doc.setPage(i); L(71,1088,756,[226,232,240],2);
    T(em.nom+" — Facture N° "+m.num,71,1116,11.5,GC); T("Page "+i+" sur "+n,756,1116,11.5,GC,"normal","right");
  }
  return doc;
}
function factNomFichier(num,client){
  return clubSlug()+"_facture-"+String(num).replace(/[^a-z0-9]+/gi,"-").toLowerCase()+"_"+String(client||"").replace(/[^a-z0-9]+/gi,"-").toLowerCase()+".pdf";
}
