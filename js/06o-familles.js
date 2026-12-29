/* ===== 06o-familles.js — Licences vues par famille ===== */
// Lecture seule des licences de la saison, regroupées par parent : même numéro ou e-mail du responsable,
// ou même compte parent. Seule écriture : la relance notée sur chaque licence, comme depuis la fiche.
var fmlMode=false, fmlRecherche="", FML_COMPTES=null;

function fmlChiffres(t){
  var n=String(t||"").replace(/\D/g,"");
  if(n.indexOf("0033")===0) n="0"+n.slice(4); else if(n.indexOf("33")===0&&n.length===11) n="0"+n.slice(2);
  // Les numéros « bouche-trou » (0600000000) réuniraient des familles qui n'ont rien à voir.
  return n.length>=9 && !/^0?\d?(\d)\1{6,}$/.test(n) ? n : "";
}
function fmlMineur(f){
  var a=f.naissance?ficheAge(f.naissance):null;
  if(a!=null&&!isNaN(a)) return a<18;
  return !!(f.respNom||f.respTel||f.respEmail);
}
function fmlNomCommun(noms){
  var n={}, meilleur="";
  noms.forEach(function(x){ if(!x) return; n[x]=(n[x]||0)+1; if(!meilleur||n[x]>n[meilleur]) meilleur=x; });
  return meilleur;
}
// lics : licences affichées ; comptes : [{id,prenom,nom,linkedPlayerIds}] ; pidDe : licence → fiche joueur.
function fmlGrouper(lics, comptes, pidDe){
  var fiches=lics.filter(function(l){ return l&&l.fiche&&(l.fiche.prenom||l.fiche.nom); });
  var parent=fiches.map(function(_,i){ return i; });
  function racine(i){ while(parent[i]!==i){ parent[i]=parent[parent[i]]; i=parent[i]; } return i; }
  function unir(a,b){ parent[racine(a)]=racine(b); }
  var cles={}, parPid={}, lies={};
  fiches.forEach(function(l,i){
    var f=l.fiche, mineur=fmlMineur(f);
    var k=[fmlChiffres(f.respTel), fmlChiffres(f.resp2Tel), mineur?fmlChiffres(f.telephone):""]
      .filter(Boolean).map(function(t){ return "t"+t; });
    [f.respEmail, f.resp2Email].forEach(function(m){ m=String(m||"").trim().toLowerCase(); if(m.indexOf("@")>0) k.push("m"+m); });
    k.forEach(function(c){ var l2=cles[c]||(cles[c]=[]); if(l2.indexOf(i)<0) l2.push(i); });
    var pid=pidDe?pidDe(l):null; if(pid!=null) (parPid[String(pid)]||(parPid[String(pid)]=[])).push(i);
  });
  // Un numéro partagé par plus de 10 fiches est celui du club ou d'un encadrant, pas d'une famille.
  Object.keys(cles).forEach(function(c){ var l=cles[c]; if(l.length<=10) l.forEach(function(i){ lies[i]=1; unir(l[0],i); }); });
  var compteDe={};
  (comptes||[]).forEach(function(u){
    var ids=u.linkedPlayerIds||[]; if(!ids.length||ids.length>8) return;
    var idx=[]; ids.forEach(function(id){ idx=idx.concat(parPid[String(id)]||[]); });
    idx.forEach(function(i){ lies[i]=1; unir(idx[0],i); (compteDe[i]||(compteDe[i]=[])).push(u); });
  });
  var groupes={};
  fiches.forEach(function(l,i){ var r=racine(i); (groupes[r]||(groupes[r]=[])).push(i); });
  var familles=[], orphelins=[];
  Object.keys(groupes).forEach(function(r){
    var idx=groupes[r], membres=idx.map(function(i){ return fiches[i]; });
    var mineurs=membres.filter(function(l){ return licEstJoueur(l)&&fmlMineur(l.fiche); });
    if(membres.length===1){
      if(!mineurs.length) return;
      if(!lies[idx[0]]){ orphelins.push(membres[0]); return; }
    }
    var parents=[], vus={};
    function ajouter(nom,tel,mail){
      nom=String(nom||"").trim(); if(!nom) return;
      var c=nom.toLowerCase().split(/\s+/).sort().join(" ");
      if(!vus[c]){ vus[c]={nom:nom,tel:"",mail:""}; parents.push(vus[c]); }
      if(!vus[c].tel&&tel) vus[c].tel=String(tel);
      if(!vus[c].mail&&mail) vus[c].mail=String(mail);
    }
    mineurs.forEach(function(l){ var f=l.fiche; ajouter(f.respNom,f.respTel,f.respEmail); ajouter(f.resp2Nom,f.resp2Tel,f.resp2Email); });
    idx.forEach(function(i){ (compteDe[i]||[]).forEach(function(u){ ajouter(((u.prenom||"")+" "+(u.nom||"")).trim(), u.phone||u.mobile, u.email); }); });
    var reste=0, suivies=0, sans=0;
    membres.forEach(function(l){
      var s=licenceStatutPaiement(l);
      if(s==null){ if(!l.priseEnCharge) sans++; return; }
      suivies++; if(s!=="paye") reste+=licenceMontantDu(l);
    });
    var base=mineurs.length?mineurs:membres;
    familles.push({nom:fmlNomCommun(base.map(function(l){ return String(l.fiche.nom||"").trim(); })),
      membres:membres.slice().sort(function(a,b){ return String(a.fiche.naissance||"").localeCompare(String(b.fiche.naissance||"")); }),
      parents:parents, reste:Math.round(reste*100)/100, suivies:suivies, sans:sans});
  });
  familles.sort(function(a,b){ return (b.reste>0)-(a.reste>0) || b.membres.length-a.membres.length || a.nom.localeCompare(b.nom); });
  return {familles:familles, orphelins:orphelins};
}

function fmlEuros(n){ return (Math.round(n*100)/100).toLocaleString("fr-FR")+" €"; }
function fmlDus(fam){ return fam.membres.filter(function(l){ var s=licenceStatutPaiement(l); return (s==="impaye"||s==="partiel")&&licenceMontantDu(l)>0; }); }
function fmlContact(fam){
  var tel="", mail="";
  fam.parents.forEach(function(p){ tel=tel||p.tel; mail=mail||p.mail; });
  fam.membres.forEach(function(l){ var f=l.fiche; tel=tel||f.respTel||f.telephone||""; mail=mail||f.respEmail||f.emailLic||l.email||""; });
  return {tel:String(tel).replace(/[^\d+]/g,""), mail:String(mail).trim()};
}
function fmlEl(tag, style, texte, notr){
  var e=document.createElement(tag);
  if(style) e.style.cssText=style;
  if(texte!=null) e.textContent=texte;
  if(notr) e.setAttribute("data-notr","");
  return e;
}
function fmlBouton(texte, plein, clic){
  var b=fmlEl("button","min-height:44px;padding:0 14px;border-radius:12px;font-size:13px;font-weight:700;cursor:pointer;flex:1;"+
    (plein?"border:none;background:var(--dkg);color:#fff":"border:1px solid var(--bdr);background:var(--card);color:var(--txt)"), texte);
  b.type="button"; b.onclick=clic; return b;
}

// Message au parent (rappel ou reçu) : le texte s'ouvre dans l'appli SMS ou mail, rien ne part tout seul.
function fmlMessage(titre, contact, sujet, texte, apres){
  var s=gmSheet(titre), b=s.body;
  var zone=fmlEl("textarea","width:100%;box-sizing:border-box;min-height:170px;font-size:13px;line-height:1.5"); zone.className="form-input"; zone.value=texte; b.appendChild(zone);
  var r=fmlEl("div","display:flex;gap:8px;margin-top:12px");
  function envoyer(url){ var m=zone.value; s.modal.remove(); if(apres) apres(url.indexOf("sms:")===0?"sms":"email"); window.location.href=url+encodeURIComponent(m); }
  if(contact.tel) r.appendChild(fmlBouton("SMS",true,function(){ envoyer("sms:"+contact.tel+"?body="); }));
  if(contact.mail) r.appendChild(fmlBouton("E-mail",!contact.tel,function(){ envoyer("mailto:"+encodeURIComponent(contact.mail)+"?subject="+encodeURIComponent(sujet)+"&body="); }));
  b.appendChild(r);
  if(!contact.tel&&!contact.mail) b.appendChild(fmlEl("div","font-size:12px;color:var(--mut)","Aucun téléphone ni e-mail pour cette famille : ajoutez-le sur une fiche."));
}
function fmlRelancer(fam){
  var dus=fmlDus(fam).filter(licencePeutRelancer);
  var total=dus.reduce(function(t,l){ return t+licenceMontantDu(l); },0);
  var lignes=dus.map(function(l){ return "- "+((l.fiche.prenom||"")+" "+(l.fiche.nom||"")).trim()+" : "+fmlEuros(licenceMontantDu(l)); }).join("\n");
  fmlMessage("Relancer la famille", fmlContact(fam), "Rappel de règlement - "+clubLabel(),
    "Bonjour,\n\nIl reste "+fmlEuros(total)+" à régler pour votre famille :\n"+lignes+"\n\nMerci de régulariser, ou de nous contacter en cas de difficulté.\n\nSportivement,\n"+clubLabel(),
    function(canal){
      var codes=dus.map(function(l){ return l.code; }), jour=new Date().toISOString().slice(0,10), lics=getLicences();
      lics.forEach(function(x){ if(codes.indexOf(x.code)>=0) x.relances=(x.relances||[]).concat([{date:jour,canal:canal}]); });
      saveLicences(lics); buildLicences();
    });
}
function fmlRecu(fam){
  var total=0, lignes=[];
  fam.membres.forEach(function(l){
    var p=l.paiement; if(!p||!p.montant) return;
    total+=p.montant;
    lignes.push("- "+((l.fiche.prenom||"")+" "+(l.fiche.nom||"")).trim()+" : "+fmlEuros(p.montant)+
      (p.moyen?" ("+p.moyen+")":"")+(p.date?" le "+new Date(p.date).toLocaleDateString("fr-FR"):""));
  });
  fmlMessage("Reçu pour la famille", fmlContact(fam), "Reçu de paiement - "+clubLabel(),
    "Bonjour,\n\nNous confirmons la bonne réception de vos paiements :\n"+lignes.join("\n")+"\n\nTotal réglé : "+fmlEuros(total)+"\n\nMerci de votre confiance,\n"+clubLabel());
}

function fmlCarte(fam, season){
  var c=fmlEl("div","background:var(--card);border:1px solid var(--bdr);border-radius:16px;padding:14px;display:flex;flex-direction:column;gap:10px");
  var haut=fmlEl("div","display:flex;justify-content:space-between;align-items:flex-start;gap:12px");
  var g=fmlEl("div","min-width:0");
  var titre=fmlEl("div","font-size:15px;font-weight:800;color:var(--txt)");
  titre.appendChild(fmlEl("span","","Famille ")); titre.appendChild(fmlEl("span","",fam.nom,true));
  g.appendChild(titre);
  if(fam.parents.length){
    var p=fmlEl("div","font-size:12px;color:var(--mut)");
    p.appendChild(fmlEl("span","",fam.parents.length>1?"Parents : ":"Parent : "));
    p.appendChild(fmlEl("span","",fam.parents.map(function(x){ return x.nom; }).join(", "),true));
    g.appendChild(p);
  }
  var d=fmlEl("div","text-align:right;flex-shrink:0");
  var gros=fam.reste>0?fmlEuros(fam.reste):fam.suivies?"À jour":"—";
  d.appendChild(fmlEl("div","font-size:18px;font-weight:800;color:"+(fam.reste>0?"#E8670A":fam.suivies?"var(--grn)":"var(--mut)"),gros));
  d.appendChild(fmlEl("div","font-size:11px;color:var(--mut)",fam.reste>0?"reste à payer":!fam.suivies?"paiement non suivi":fam.sans?"sauf fiches non suivies":""));
  haut.appendChild(g); haut.appendChild(d); c.appendChild(haut);
  fam.membres.forEach(function(l){
    var f=l.fiche, st=STATUTS.find(function(s){ return s.id===l.statut; })||STATUTS[0];
    var ligne=fmlEl("button","display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;min-height:44px;background:none;border:none;border-top:1px solid var(--bdr);padding:6px 0 0;text-align:left;cursor:pointer;color:var(--txt)");
    ligne.type="button"; ligne.onclick=function(){ openLicenceDetail(l.code); };
    var qui=fmlEl("span","font-size:14px;min-width:0"), cat=l.categorie||(licEstJoueur(l)?"":(LIC_ROLES[l.role]||""));
    qui.appendChild(fmlEl("span","",((f.prenom||"")+" "+(f.nom||"")).trim(),true));
    if(cat) qui.appendChild(fmlEl("span","color:var(--mut)"," · "+cat));
    if(l.saison&&l.saison>season) qui.appendChild(fmlEl("span","color:var(--mut)"," · "+l.saison));
    var etat=fmlEl("span","font-size:12px;font-weight:700;text-align:right;flex-shrink:0");
    var ok=l.statut==="validee";
    etat.appendChild(fmlEl("span","color:"+(ok?"var(--grn)":"#E8670A"),ok?"Dossier validé":st.label));
    if(!f.photo) etat.appendChild(fmlEl("span","display:block;font-weight:600;color:var(--mut)","sans photo"));
    ligne.appendChild(qui); ligne.appendChild(etat); c.appendChild(ligne);
  });
  var actions=fmlEl("div","display:flex;gap:8px;flex-wrap:wrap"), contact=fmlContact(fam), dus=fmlDus(fam);
  if(dus.length){
    var peut=dus.some(licencePeutRelancer);
    var r=fmlBouton(peut?"Relancer le parent":"Relancé récemment",peut,function(){ fmlRelancer(fam); });
    r.disabled=!peut; actions.appendChild(r);
  }
  if(fam.membres.some(function(l){ return l.paiement&&l.paiement.montant; }))
    actions.appendChild(fmlBouton("Reçu pour la famille",false,function(){ fmlRecu(fam); }));
  if(contact.tel) actions.appendChild(fmlBouton("Appeler",false,function(){ window.location.href="tel:"+contact.tel; }));
  if(actions.firstChild) c.appendChild(actions);
  return c;
}

function fmlListe(){
  var box=document.getElementById("fml-liste"); if(!box) return;
  var season=getCurrentSeason();
  var lics=getLicences().filter(function(l){ return licShowArchived?(l.saison&&l.saison<season):(!l.saison||l.saison>=season); });
  var cache={};
  var res=fmlGrouper(lics, FML_COMPTES&&FML_COMPTES.liste, function(l){
    var k=l.code; if(!(k in cache)) cache[k]=playerIdDeLicence(l); return cache[k];
  });
  var dues=res.familles.filter(function(f){ return f.reste>0; });
  box.innerHTML="";
  var chiffres=fmlEl("div","display:flex;gap:8px;margin-bottom:4px");
  [[String(res.familles.length),"familles"],[String(dues.length),"à relancer"],[fmlEuros(dues.reduce(function(t,f){ return t+f.reste; },0)),"à encaisser"]].forEach(function(x){
    var k=fmlEl("div","flex:1;min-width:0;background:var(--card);border:1px solid var(--bdr);border-radius:12px;padding:10px");
    k.appendChild(fmlEl("div","font-size:18px;font-weight:800;color:var(--txt)",x[0]));
    k.appendChild(fmlEl("div","font-size:11px;color:var(--mut)",x[1]));
    chiffres.appendChild(k);
  });
  box.appendChild(chiffres);
  var q=fmlRecherche.trim().toLowerCase();
  function garde(noms){ return !q||noms.join(" ").toLowerCase().indexOf(q)>=0; }
  var montrees=res.familles.filter(function(f){
    return garde([f.nom].concat(f.parents.map(function(p){ return p.nom; }), f.membres.map(function(l){ return licNomTri(l)+" "+(l.fiche.prenom||""); })));
  });
  montrees.forEach(function(f){ box.appendChild(fmlCarte(f,season)); });
  var seuls=res.orphelins.filter(function(l){ return garde([licNomTri(l), (l.fiche.prenom||"")+" "+(l.fiche.nom||"")]); });
  if(seuls.length){
    var o=fmlEl("div","background:var(--card);border:1px dashed var(--bdr);border-radius:16px;padding:14px");
    o.appendChild(fmlEl("div","font-size:15px;font-weight:800;color:var(--txt)","Sans parent rattaché"));
    o.appendChild(fmlEl("div","font-size:12px;color:var(--mut);margin-bottom:6px","Ajoutez le téléphone du responsable sur la fiche pour les relier."));
    seuls.forEach(function(l){
      var b=fmlEl("button","display:flex;justify-content:space-between;width:100%;min-height:44px;align-items:center;background:none;border:none;border-top:1px solid var(--bdr);padding:0;cursor:pointer;color:var(--txt);font-size:14px");
      b.type="button"; b.onclick=function(){ openLicenceDetail(l.code); };
      b.appendChild(fmlEl("span","",((l.fiche.prenom||"")+" "+(l.fiche.nom||"")).trim(),true));
      b.appendChild(fmlEl("span","color:var(--mut)","›"));
      o.appendChild(b);
    });
    box.appendChild(o);
  }
  if(!montrees.length&&!seuls.length) box.appendChild(fmlEl("div","text-align:center;font-size:13px;color:var(--mut);padding:20px",q?"Aucune famille trouvée.":"Aucune fiche remplie pour l'instant."));
}

function fmlChargerComptes(){
  var club=window.CURRENT_CLUB_ID;
  if(FML_COMPTES&&FML_COMPTES.club===club) return;
  var c=FML_COMPTES={club:club,liste:[]};
  if(typeof gmComptesClub!=="function"||!window.fbDb) return;
  gmComptesClub().then(function(sn){
    sn.forEach(function(d){ var u=d.data(); if((u.linkedPlayerIds||[]).length) c.liste.push(u); });
    if(fmlMode&&FML_COMPTES===c) fmlListe();
  }).catch(function(e){ console.log("familles comptes:",e&&e.code); });
}

// Appelé par buildLicences : affiche le choix « Un par un / Familles » et, en mode familles, prend l'écran.
function fmlBascule(){
  var choix=document.getElementById("lic-vue"), vue=document.getElementById("fml-vue");
  if(!choix||!vue) return false;
  choix.innerHTML="";
  [["Un par un",false],["Familles",true]].forEach(function(x){
    var b=fmlEl("button","flex:1;min-height:44px;border:none;border-radius:9px;font-size:13px;font-weight:800;cursor:pointer;"+
      (fmlMode===x[1]?"background:var(--dkg);color:#fff":"background:transparent;color:var(--mut)"),x[0]);
    b.type="button"; b.setAttribute("aria-pressed",fmlMode===x[1]?"true":"false");
    b.onclick=function(){ if(fmlMode!==x[1]){ fmlMode=x[1]; buildLicences(); } };
    choix.appendChild(b);
  });
  ["lic-counter-box","lic-genre-filter","lic-essai-box","lic-cheques-box","lic-aides-box","lic-reinsc-box","lic-impayes-toggle","licenceList"].forEach(function(id){
    var e=document.getElementById(id); if(e) e.classList.toggle("fml-cache",fmlMode);
  });
  vue.style.display=fmlMode?"block":"none";
  if(!fmlMode) return false;
  fmlChargerComptes();
  // Le champ de recherche reste en place quand la liste se rafraîchit (on ne perd pas la saisie).
  if(!document.getElementById("fml-q")){
    var q=fmlEl("input","width:100%;box-sizing:border-box;margin-bottom:10px"); q.id="fml-q"; q.className="form-input"; q.type="search";
    q.placeholder="Chercher un parent ou un enfant"; q.setAttribute("aria-label","Chercher un parent ou un enfant");
    q.oninput=function(){ fmlRecherche=q.value; fmlListe(); };
    var l=fmlEl("div","display:flex;flex-direction:column;gap:10px"); l.id="fml-liste";
    vue.appendChild(q); vue.appendChild(l);
  }
  fmlListe();
  return true;
}
