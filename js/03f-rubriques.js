/* ===== 03f-rubriques.js — Ordinateur : panneau « Toutes les rubriques » ; téléphone : « Analyse » (3.8.0) =====
   Rubriques (ordinateur du dirigeant) : le menu de gauche ne garde que les favoris (gm_rub_fav, par appareil) ; le bouton du
   bas déplie à côté un panneau avec toutes les rubriques, leur description et une étoile pour les épingler au menu.
   Coach, parent et bureau : même panneau, sur les rubriques de leur propre menu (gmDeskPerso), une liste de favoris par profil.
   Liste du dirigeant = GM_DESK_ITEMS + RUB_PLUS, avec les mêmes droits. Sur téléphone, l'écran Admin ne change pas.
   Analyse (#scr-analyse, téléphone du dirigeant) : dépenses, recettes ou résultat par mois de l'exercice, puis par catégorie,
   sur getComptabilite() (sans les virements entre comptes) et la vue choisie de l'équipe pro (comptaVueLignes). */
var RUB_PLUS=[ // rubriques sans écran à elles dans GM_DESK_ITEMS
  {id:"canaux",label:"Canaux",grp:"Club",ic:"chat",mod:"communaute",scr:[]},
  {id:"avis",label:"Avis & suggestions",grp:"Club",ic:"star",mod:"avis",scr:[]},
  {id:"bureau",label:"Bureau",grp:"Club",ic:"check",scr:["bureau"],go:function(){ bureauOuvrir(); }},
  {id:"pageclub",label:"Page du club",grp:"Club",ic:"home",scr:[],go:function(){ pclubOuvrir(); }},
  {id:"fiches",label:"Fiches reçues",grp:"Membres",ic:"file",mod:"fiches",scr:[]},
  {id:"acces",label:"Accès coach",grp:"Membres",ic:"team",mod:"acces",scr:[]},
  {id:"factures",label:"Factures",grp:"Gestion",ic:"receipt",mod:"comptabilite",scr:[],go:function(){ factOuvrir(); }}
];
var RUB_DET={communaute:"Messages et discussions",canaux:"Créer et régler les canaux",planning:"Salles, créneaux, matchs",avis:"Retours des membres",bureau:"Tâches et réunions",pageclub:"La page publique du club",equipes:"Composition, staff, maillots",inscriptions:"Fiches des joueurs",
  formation:"Cycles et séances",competition:"Matchs et convocations",entrainement:"Séances et présences",evenement:"Tournois, stages, soirées","elite-academy":"Le pôle Élite","pole-3x3":"Tournois et équipes 3x3",
  licences:"Envoi, suivi, validation",fiches:"Inscriptions à valider",invitations:"Coachs, bureau, parents",acces:"Rôles et équipes",comptabilite:"Recettes et dépenses",factures:"Faire et suivre les factures",
  inventaire:"Caisse et inventaire",sponsors:"Conventions et suivi",documents:"Fichiers et formulaires",notesfrais:"Coachs et bénévoles",boutique:"Liens du club",admin:"Alertes et tous les modules",parametres:"Compte, club, notifications",
  "c-joueurs":"La liste de mon équipe","c-presences":"Qui était là","c-convocations":"Choisir les joueurs du match","c-annuaire":"Contacts du club","p-annuaire":"Contacts du club","b-annuaire":"Contacts du club",
  "p-equipe":"L'équipe de mon enfant","p-stats":"Présences et matchs","b-taches":"Qui fait quoi, pour quand","b-reunions":"Date, présents, convocation","b-cr":"Réunions passées","b-att":"PDF pour les familles"};
var RUB_FAV_DEFAUT=["licences","planning","comptabilite","equipes"], RUB_FAV_MAX=8;
function rubListe(accueil){
  var perso=gmDeskPerso(); if(perso) return perso.filter(function(x){ return (accueil||!/-accueil$/.test(x.id))&&!gmDeskPied(x)&&gmDeskVisibleDroits(x); });
  var grps=["Club","Sportif","Pôles","Membres","Gestion","Réglages"];
  return GM_DESK_ITEMS.concat(RUB_PLUS).filter(function(x){ return (accueil||x.id!=="accueil")&&gmDeskVisibleDroits(x); })
    .map(function(x,i){ return {x:x,i:i}; }).sort(function(a,b){ return grps.indexOf(a.x.grp)-grps.indexOf(b.x.grp)||a.i-b.i; }).map(function(o){ return o.x; });
}
// Une liste par profil. Coach, parent et bureau ont un menu court : tout y est épinglé au départ, sans limite de nombre.
function rubCle(){ return "gm_rub_fav"+(gmDeskPerso()?"_"+localStorage.getItem("asmb_profile"):""); }
function rubFavoris(){
  var perso=gmDeskPerso();
  try{ var a=JSON.parse(localStorage.getItem(rubCle())||"null"); if(Array.isArray(a)) return perso?a.map(String):a.map(String).slice(0,RUB_FAV_MAX); }catch(e){}
  return perso?perso.map(function(x){ return x.id; }):RUB_FAV_DEFAUT.slice();
}
// Ajoute ou retire un favori ; null = la limite est atteinte.
function rubFavoriBascule(liste,id,sansLimite){
  if(liste.indexOf(id)>=0) return liste.filter(function(x){ return x!==id; });
  return liste.length>=RUB_FAV_MAX&&!sansLimite?null:liste.concat([id]);
}
function rubSimple(t){ return String(t||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(); }
function rubSvg(ic,t){ return '<svg viewBox="0 0 24 24" width="'+(t||21)+'" height="'+(t||21)+'" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+((ic==="chart"?GM3_IC.chart:GM_DESK_SVG[ic])||GM_DESK_SVG.grid)+'</svg>'; }
// Ouvre ou ferme le panneau. Il se ferme aussi au clic à côté, à Échap et quand on ouvre une rubrique.
function rubFermer(){
  var p=document.getElementById("gs-rub"); if(!p) return; p.remove();
  document.removeEventListener("pointerdown",rubDehors,true); document.removeEventListener("keydown",rubEchap,true);
  var b=document.getElementById("gs-toutes"); if(b){ b.classList.remove("on"); b.setAttribute("aria-expanded","false"); }
}
function rubDehors(e){ if(!e.target.closest("#gs-rub,#gs-toutes")) rubFermer(); }
function rubEchap(e){ if(e.key==="Escape"){ e.stopPropagation(); rubFermer(); var b=document.getElementById("gs-toutes"); if(b) b.focus(); } }
function rubPanneau(){
  if(document.getElementById("gs-rub")){ rubFermer(); return; }
  if(!gmDeskOn()) return;
  var p=document.createElement("div"); p.id="gs-rub"; p.setAttribute("role","dialog"); p.setAttribute("aria-label","Toutes les rubriques");
  p.innerHTML='<div class="gr-haut"><input id="gs-rub-q" type="search" autocomplete="off" placeholder="Rechercher une rubrique" aria-label="Rechercher une rubrique"></div><div id="gs-rub-liste"></div>';
  document.body.appendChild(p);
  var q=document.getElementById("gs-rub-q"); q.addEventListener("input",rubPeindre);
  q.addEventListener("keydown",function(e){ if(e.key==="Enter"){ var b=document.querySelector("#gs-rub-liste .gr-ligne"); if(b) b.click(); } });
  document.addEventListener("pointerdown",rubDehors,true); document.addEventListener("keydown",rubEchap,true);
  var b=document.getElementById("gs-toutes"); if(b){ b.classList.add("on"); b.setAttribute("aria-expanded","true"); }
  rubPeindre(); q.focus();
}
function rubPeindre(){
  var l=document.getElementById("gs-rub-liste"); if(!l) return;
  var q=rubSimple(document.getElementById("gs-rub-q").value).trim(), fav=rubFavoris(), haut=l.scrollTop, grp=null, n=0, T=function(t){ return typeof gmT==="function"?gmT(t):t; };
  l.innerHTML="";
  rubListe().forEach(function(x){
    var det=x.label==="Calendrier"?"":RUB_DET[x.id]||""; if(q&&rubSimple(T(x.label)+" "+T(det)+" "+x.label).indexOf(q)<0) return;
    n++;
    if(x.grp!==grp){ grp=x.grp; var g=document.createElement("div"); g.className="gr-grp"; g.textContent=grp; l.appendChild(g); }
    var r=document.createElement("div"), b=document.createElement("button"), nb=gmDeskBadge(x); r.className="gr-r"; b.type="button"; b.className="gr-ligne";
    b.innerHTML='<i>'+rubSvg(x.ic,20)+'</i><span><b>'+authEsc(x.label)+'</b>'+(det?'<small>'+authEsc(det)+'</small>':'')+'</span>'+(nb?'<em class="gr-nb">'+nb+'</em>':'');
    b.onclick=function(){ rubFermer(); gmDeskOuvrir(x.id); }; r.appendChild(b);
    if(x.id!=="communaute"){ // toujours dans le menu
      var e=document.createElement("button"), on=fav.indexOf(x.id)>=0; e.type="button"; e.className="gr-etoile"+(on?" on":""); e.setAttribute("aria-pressed",String(on)); e.setAttribute("aria-label","Épingler au menu"); e.title=T("Épingler au menu"); e.innerHTML=rubSvg("star",18);
      e.onclick=function(){
        var a=rubFavoriBascule(rubFavoris(),x.id,!!gmDeskPerso()); if(!a){ showToast("8 rubriques épinglées au maximum"); return; }
        try{ localStorage.setItem(rubCle(),JSON.stringify(a)); }catch(err){} rubPeindre(); gmDeskRender();
      };
      r.appendChild(e);
    }
    l.appendChild(r);
  });
  if(!n){ var v=document.createElement("p"); v.className="gr-vide"; v.textContent="Aucune rubrique à ce nom."; l.appendChild(v); }
  l.scrollTop=haut;
}

// ── Analyse ──────────────────────────────────────────────────────────
var ANA={type:"depense",mois:null,cat:null,ex:null};
// Mois « AAAA-MM » d'un exercice.
function anaMois(ex){
  var a=+ex.debut.slice(0,4), m=+ex.debut.slice(5,7), fin=ex.fin.slice(0,7), out=[], k;
  do{ k=a+"-"+("0"+m).slice(-2); out.push(k); m++; if(m>12){ m=1; a++; } }while(k<fin&&out.length<24);
  return out;
}
// Calcul pur : lignes retenues, total, un total par mois, et par catégorie. type : depense, recette ou resultat (recettes − dépenses).
function anaCalcul(lignes,ex,o){
  var mois=anaMois(ex), dep=function(l){ return l.type==="depense"; }, val=function(l){ var m=Number(l.montant)||0; return o.type==="resultat"&&dep(l)?-m:m; };
  var base=lignes.filter(function(l){ return l.date&&l.date>=ex.debut&&l.date<=ex.fin&&(o.type==="resultat"||(o.type==="depense")===dep(l)); });
  var cat=function(l){ return l.categorie||"Autre"; }, som=function(a){ return Math.round(a.reduce(function(t,l){ return t+val(l); },0)*100)/100; };
  var enMois=function(l){ return !o.mois||l.date.slice(0,7)===o.mois; }, enCat=function(l){ return !o.cat||cat(l)===o.cat; };
  var c={}; base.filter(enMois).forEach(function(l){ c[cat(l)]=(c[cat(l)]||0)+val(l); });
  var garde=base.filter(function(l){ return enMois(l)&&enCat(l); });
  return {mois:mois.map(function(m){ return {m:m,v:som(base.filter(function(l){ return l.date.slice(0,7)===m&&enCat(l); }))}; }), total:som(garde), lignes:garde,
    cats:Object.keys(c).map(function(k){ return {nom:k,v:Math.round(c[k]*100)/100}; }).sort(function(a,b){ return b.v-a.v; })};
}
function anaEur(n){ return (n<0?"−":"")+Math.round(Math.abs(n)).toLocaleString("fr-FR")+" €"; }
function anaCourt(n){ var a=Math.abs(n); return (n<0?"−":"")+(a>=10000?Math.round(a/1000)+"k":a>=1000?(a/1000).toFixed(1).replace(".",",").replace(",0","")+"k":String(Math.round(a))); }
function anaNomMois(m,court){ return new Date(m+"-15T12:00:00").toLocaleDateString("fr-FR",court?{month:"short"}:{month:"long",year:"numeric"}); }
function anaLignes(){ var l=getComptabilite(); return typeof comptaVueLignes==="function"?comptaVueLignes(l):l; }
// Barres : hauteur au prorata, sous la ligne de zéro quand un mois est négatif. « toucher » absent = simple aperçu.
function anaBarres(r,mois,toucher){
  var v=r.mois.map(function(x){ return x.v; }), mx=Math.max.apply(0,v.concat(0)), mn=Math.min.apply(0,v.concat(0)), e=(mx-mn)||1, zero=mn<0?8+(-mn/e)*76:0, cour=new Date().toISOString().slice(0,7);
  var d=document.createElement("div"); d.className="gm3-graphe"+(mois?"":" tout");
  r.mois.forEach(function(x){
    var futur=x.m>cour&&!x.v, h=Math.abs(x.v)/e*(mn<0?76:84), b=document.createElement(toucher?"button":"span"), neg=x.v<0;
    b.className="gm3-mois"+(x.m===mois?" on":"")+(futur?" futur":"");
    b.innerHTML='<span class="z">'+(mn<0?'<s style="bottom:'+zero+'%"></s>':"")+'<i class="'+(neg?"n":"")+(x.v?"":" vide")+'" style="height:'+h+"%;"+(neg?"top:"+(100-zero):"bottom:"+zero)+'%"></i>'+(x.v?'<u data-notr style="bottom:'+(neg?zero+1:zero+h+1)+'%">'+anaCourt(x.v)+"</u>":"")+"</span><small data-notr>"+authEsc(anaNomMois(x.m,true).replace(".","").slice(0,4))+"</small>";
    if(toucher){ b.type="button"; b.disabled=futur; b.setAttribute("aria-label",anaNomMois(x.m)+" : "+anaEur(x.v)); b.setAttribute("aria-pressed",String(x.m===mois)); b.onclick=function(){ toucher(x.m); }; }
    d.appendChild(b);
  });
  return d;
}
// Aperçu posé sur la page Gestion de l'accueil.
function analyseApercu(){
  var ex=comptaExerciceCourant(), r=anaCalcul(anaLignes(),ex,{type:"depense"}), b=document.createElement("button");
  b.type="button"; b.className="gm3-verre"; b.classList.add("gm3-apercu"); b.innerHTML='<b>Dépenses de l\'exercice</b><strong data-notr>'+anaEur(r.total)+"</strong>"; b.appendChild(anaBarres(r,null)); b.onclick=analyseOuvrir; return b;
}
function analyseOuvrir(){
  if(!hasModulePermission("comptabilite")){ askAlert("Accès non autorisé."); return; }
  if(!hasPremium()){ askComptaVerrouillee(); return; }
  if(!((gm3Actif()||nuitActive())&&gm3Dirigeant())){ openAdminModule("comptabilite"); if(typeof openComptaDashboard==="function") openComptaDashboard(); return; }
  ANA={type:"depense",mois:null,cat:null,ex:null};
  stack.push("analyse"); showScr("analyse"); analyseDessiner();
}
function analyseDessiner(){
  var el=document.getElementById("analyse-contenu"); if(!el) return;
  var tout=anaLignes(), exs=comptaExercicesConnus(tout).filter(function(e){ return e.cle===comptaExerciceCourant().cle||tout.some(function(l){ return l.date>=e.debut&&l.date<=e.fin; }); });
  var ex=exs.find(function(e){ return e.cle===ANA.ex; })||comptaExerciceCourant(), r=anaCalcul(tout,ex,ANA), res=ANA.type==="resultat", maj=function(o){ Object.assign(ANA,o); analyseDessiner(); };
  el.innerHTML="";
  var seg=document.createElement("div"); seg.className="gm3-seg"; seg.setAttribute("role","group");
  [["depense","Dépenses"],["recette","Recettes"],["resultat","Résultat"]].forEach(function(x){ var b=document.createElement("button"); b.type="button"; b.textContent=x[1]; b.className=ANA.type===x[0]?"on":""; b.setAttribute("aria-pressed",String(ANA.type===x[0])); b.onclick=function(){ maj({type:x[0],cat:null}); }; seg.appendChild(b); });
  el.appendChild(seg);
  var t=document.createElement("div"); t.className="gm3-total";
  t.innerHTML='<h1 data-notr>'+(res&&r.total>0?"+":"")+anaEur(r.total)+"</h1><p>"+(ANA.cat?"<span>"+authEsc(ANA.cat)+"</span> · ":"")+(ANA.mois?"<span data-notr>"+authEsc(anaNomMois(ANA.mois))+"</span>":"<span>Exercice</span> <span data-notr>"+authEsc(ex.label)+"</span>")+"</p>";
  if(ANA.mois||ANA.cat){ var z=document.createElement("button"); z.type="button"; z.textContent="Tout voir"; z.onclick=function(){ maj({mois:null,cat:null}); }; t.lastChild.appendChild(z); }
  el.appendChild(t);
  if(exs.length>1){
    var s=document.createElement("select"); s.className="gm3-ex"; s.setAttribute("aria-label","Exercice");
    exs.forEach(function(e){ var o=document.createElement("option"); o.value=e.cle; o.textContent=e.label; o.selected=e.cle===ex.cle; s.appendChild(o); });
    s.onchange=function(){ maj({ex:s.value,mois:null,cat:null}); }; t.appendChild(s);
  }
  el.appendChild(anaBarres(r,ANA.mois,function(m){ maj({mois:ANA.mois===m?null:m}); }));
  if(res){
    el.appendChild(gm3Titre("Mois par mois"));
    var ls=r.mois.filter(function(x){ return x.v&&(!ANA.mois||x.m===ANA.mois); }).map(function(x){
      var p=anaCalcul(tout,ex,{type:"recette",mois:x.m}).total, d=anaCalcul(tout,ex,{type:"depense",mois:x.m}).total;
      var b=gm3Ligne(gm3Svg("chart"),anaNomMois(x.m),"+"+anaEur(p)+" · "+anaEur(-d),(x.v>0?"+":"")+anaEur(x.v),function(){ maj({mois:ANA.mois===x.m?null:x.m}); },true); b.classList.add(x.v<0?"gm3-moins":"gm3-plus"); return b;
    });
    el.appendChild(ls.length?gm3Verre(ls):anaVide());
  } else {
    el.appendChild(gm3Titre("Par catégorie"));
    if(!r.cats.length) el.appendChild(anaVide()); else {
      var somme=r.cats.reduce(function(a,c){ return a+c.v; },0)||1, max=r.cats[0].v||1;
      el.appendChild(gm3Verre(r.cats.map(function(c){
        var b=document.createElement("button"); b.type="button"; b.className="gm3-cat"+(ANA.cat&&ANA.cat!==c.nom?" pale":""); b.setAttribute("aria-pressed",String(ANA.cat===c.nom));
        b.innerHTML='<div><span><b>'+authEsc(c.nom)+'</b> <small data-notr>'+Math.round(c.v/somme*100)+' %</small></span><em data-notr>'+anaEur(c.v)+'</em></div><p><i style="width:'+Math.max(0,c.v/max*100)+'%"></i></p>';
        b.onclick=function(){ maj({cat:ANA.cat===c.nom?null:c.nom}); }; return b;
      })));
    }
  }
  el.appendChild(gm3Titre("Mouvements","Comptabilité",function(){ openAdminModule("comptabilite"); }));
  var m=r.lignes.slice().sort(function(a,b){ return (b.date||"").localeCompare(a.date||""); });
  el.appendChild(m.length?gm3Verre(m.slice(0,ANA.mois||ANA.cat?40:10).map(anaMouvement)):anaVide());
}
function anaVide(){ var p=document.createElement("p"); p.className="gm3-note"; p.textContent="Aucun mouvement."; return p; }
function anaMouvement(x){
  var dep=x.type==="depense", b=gm3Ligne(gm3Svg(dep?"bas":"haut"),x.motif||x.categorie||"—",[plJourCourt(x.date),x.categorie].filter(Boolean).join(" · "),(dep?"−":"+")+comptaEur(Number(x.montant)||0),function(){
    openAdminModule("comptabilite"); if(document.getElementById("scr-comptabilite").classList.contains("on")) showAddComptaLine(x.id);
  },true);
  b.classList.add(dep?"gm3-moins":"gm3-plus"); return b;
}
