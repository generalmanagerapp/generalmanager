/* ===== 14xb-plateau-groupes.js — Plateau baby : groupes de couleur et tournante des ateliers =====
   Les petits inscrits par les clubs (plateau_inscriptions) sont répartis en groupes de couleur
   (chasubles), automatiquement (clubs mélangés, âges équilibrés) puis à la main, ou à la main seulement.
   Un enfant arrivé sans inscription s'ajoute sur place. Chaque groupe passe d'atelier en atelier :
   tableau horaire × groupe. Tout est gardé dans l'événement : e.plateau.groupes =
   {groupes:[{id, coul, nom?, enf:[clé]}], extras:[{cle, p, a, club}], ateliers:[nom], debut, duree, battement}.
   Clé d'un enfant inscrit : <id de l'inscription>#<rang>, d'un enfant ajouté sur place : x<horodatage>. */

var PG_COULEURS=[
  {id:"rouge",lib:"Rouge",hex:"#E03131"},{id:"bleu",lib:"Bleu",hex:"#1C7ED6"},{id:"vert",lib:"Vert",hex:"#2F9E44"},
  {id:"jaune",lib:"Jaune",hex:"#E8B500"},{id:"orange",lib:"Orange",hex:"#F76707"},{id:"violet",lib:"Violet",hex:"#7048E8"},
  {id:"rose",lib:"Rose",hex:"#D6336C"},{id:"blanc",lib:"Blanc",hex:"#9AA3AD"}
];
var PG_MAX_GROUPES=PG_COULEURS.length;
function pgCouleur(id){ return PG_COULEURS.find(function(c){ return c.id===id; })||PG_COULEURS[0]; }
function pgNomGroupe(g){ return g.nom?g.nom:"Groupe "+pgCouleur(g.coul).lib.toLowerCase(); }

// Tous les enfants : inscrits par les clubs + ajoutés sur place.
function pgEnfants(liste,extras){
  var out=[];
  (liste||[]).forEach(function(x){ (x.enfants||[]).forEach(function(c,i){ out.push({cle:x._id+"#"+i,p:c.p,a:c.a,club:x.club||""}); }); });
  (extras||[]).forEach(function(c){ out.push({cle:c.cle,p:c.p,a:c.a,club:c.club||"",surPlace:true}); });
  return out;
}
// Répartition automatique : par année, clubs alternés ; tailles, clubs et âges équilibrés.
function pgRepartir(enfants,n){
  n=Math.max(1,Math.min(PG_MAX_GROUPES,n|0));
  var parAn={}; enfants.forEach(function(c){ (parAn[c.a]=parAn[c.a]||[]).push(c); });
  var ordre=[];
  Object.keys(parAn).sort().forEach(function(an){
    var parClub={}, clubs=[]; parAn[an].forEach(function(c){ if(!parClub[c.club]){ parClub[c.club]=[]; clubs.push(c.club); } parClub[c.club].push(c); });
    for(var k=0, reste=true; reste; k++){ reste=false; clubs.forEach(function(cl){ if(parClub[cl][k]){ ordre.push(parClub[cl][k]); reste=true; } }); }
  });
  // Chaque enfant va dans le groupe le moins rempli ; à égalité, celui qui a le moins d'enfants de son club, puis de son année.
  var g=[], club=[], an=[]; for(var i=0;i<n;i++){ g.push([]); club.push({}); an.push({}); }
  ordre.forEach(function(c){
    var best=0;
    for(var j=1;j<n;j++){
      var d=g[j].length-g[best].length || (club[j][c.club]||0)-(club[best][c.club]||0) || (an[j][c.a]||0)-(an[best][c.a]||0);
      if(d<0) best=j;
    }
    g[best].push(c.cle); club[best][c.club]=(club[best][c.club]||0)+1; an[best][c.a]=(an[best][c.a]||0)+1;
  });
  return g;
}
// Tournante : chaque groupe passe une fois par chaque atelier. Plus de groupes que d'ateliers = pauses.
function pgTournante(nGroupes,nAteliers,debut,duree,battement){
  var M=Math.max(nGroupes,nAteliers), rot=[], t=pgMinutes(debut);
  duree=Math.max(1,duree|0); battement=Math.max(0,battement|0);
  for(var r=0;r<M&&nGroupes&&nAteliers;r++){
    var par=[]; for(var g=0;g<nGroupes;g++){ var slot=(g+r)%M; par.push(slot<nAteliers?slot:-1); }
    rot.push({debut:pgHeure(t),fin:pgHeure(t+duree),par:par}); t+=duree+battement;
  }
  return rot;
}
function pgMinutes(h){ var m=/^(\d{1,2}):(\d{2})$/.exec(String(h||"")); return m?(+m[1])*60+(+m[2]):600; }
function pgHeure(min){ min=((min%1440)+1440)%1440; return String(Math.floor(min/60)).padStart(2,"0")+":"+String(min%60).padStart(2,"0"); }

function pgDonnees(e){
  var G=JSON.parse(JSON.stringify((e&&e.plateau&&e.plateau.groupes)||{}));
  G.groupes=G.groupes||[]; G.extras=G.extras||[]; G.ateliers=G.ateliers||[];
  if(!/^\d{2}:\d{2}$/.test(G.debut||"")){ var m=/(\d{1,2})\s*[:hH]\s*(\d{2})?/.exec((e&&e.heure)||""); G.debut=m?pgHeure((+m[1])*60+(+(m[2]||0))):"10:00"; }
  if(!(G.duree>0)) G.duree=10; if(!(G.battement>=0)) G.battement=2;
  return G;
}

// ── Fenêtre « Groupes & ateliers » ──────────────────────────────────
function pgOuvrir(eid,liste){
  var s=gmSheet("Groupes & ateliers"), b=s.body;
  function ev(){ return getEvents().find(function(x){ return x.id===eid; }); }
  var G=pgDonnees(ev());
  function sauver(){ plateauSauver(eid,{groupes:G}); }
  function rendre(){
    b.innerHTML="";
    var enf=pgEnfants(liste,G.extras), parCle={}; enf.forEach(function(c){ parCle[c.cle]=c; });
    // Les enfants retirés (inscription supprimée) disparaissent des groupes.
    var places={}; G.groupes.forEach(function(g){ g.enf=g.enf.filter(function(k){ return parCle[k]&&!places[k]&&(places[k]=1); }); });
    var nonPlaces=enf.filter(function(c){ return !places[c.cle]; });
    // Barre : nombre de groupes, répartition auto
    var top=gmCard();
    top.innerHTML='<div style="font-size:12.5px;color:var(--txt2);line-height:1.5">'+enf.length+' enfant'+(enf.length>1?'s':'')+' · '+G.groupes.length+' groupe'+(G.groupes.length>1?'s':'')+'. Touchez un enfant pour le changer de groupe.</div>';
    var tw=document.createElement("div"); tw.className="form-group"; tw.style.cssText="margin:10px 0 0";
    var tl=document.createElement("label"); tl.className="form-label"; tl.textContent="Enfants par groupe (vide = automatique)";
    var ti=document.createElement("input"); ti.className="form-input"; ti.type="number"; ti.min="1"; ti.max="60"; ti.inputMode="numeric"; ti.placeholder="Auto"; ti.value=G.taille>0?G.taille:"";
    ti.addEventListener("change",function(){ var v=parseInt(ti.value,10); G.taille=v>0?Math.min(60,v):0; sauver(); rendre(); });
    tw.appendChild(tl); tw.appendChild(ti); top.appendChild(tw);
    var r=gmRow(top);
    r.appendChild(gmBtn("−","soft",function(){ if(!G.groupes.length) return; G.groupes.pop(); sauver(); rendre(); }));
    r.appendChild(gmBtn("+ Groupe","soft",function(){
      if(G.groupes.length>=PG_MAX_GROUPES) return askAlert(PG_MAX_GROUPES+" groupes au maximum.");
      var pris=G.groupes.map(function(g){ return g.coul; }), c=PG_COULEURS.find(function(x){ return pris.indexOf(x.id)<0; });
      G.groupes.push({id:"g"+Date.now().toString(36),coul:c.id,enf:[]}); sauver(); rendre();
    }));
    r.appendChild(gmBtn("Répartir automatiquement","primary",function(){
      var faire=function(){
        var voulu=G.taille>0?Math.ceil(enf.length/G.taille):(G.groupes.length?G.groupes.length:Math.min(4,Math.max(2,Math.ceil(enf.length/8))));
        voulu=Math.max(1,Math.min(PG_MAX_GROUPES,voulu));
        if(G.taille>0&&Math.ceil(enf.length/G.taille)>PG_MAX_GROUPES) askAlert("Trop de groupes pour cette taille : 8 groupes au maximum. Augmentez le nombre d'enfants par groupe.");
        while(G.groupes.length>voulu) G.groupes.pop();
        while(G.groupes.length<voulu){ var pris=G.groupes.map(function(x){ return x.coul; }), c=PG_COULEURS.find(function(x){ return pris.indexOf(x.id)<0; })||PG_COULEURS[G.groupes.length%PG_COULEURS.length]; G.groupes.push({id:"g"+G.groupes.length+Date.now().toString(36),coul:c.id,enf:[]}); }
        var rep=pgRepartir(enf,G.groupes.length); G.groupes.forEach(function(g,i){ g.enf=rep[i]; }); sauver(); rendre();
      };
      if(!enf.length) return askAlert("Aucun enfant à répartir pour l'instant.");
      if(G.groupes.some(function(g){ return g.enf.length; })) askConfirm("Refaire la répartition ? Les changements faits à la main seront perdus.",{confirmText:"Répartir"}).then(function(ok){ if(ok) faire(); });
      else faire();
    }));
    b.appendChild(top);
    function puce(c,g){
      var bt=document.createElement("button"); bt.type="button";
      bt.style.cssText="display:inline-flex;align-items:center;gap:4px;margin:3px;padding:6px 10px;border-radius:20px;border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font-size:12.5px;font-weight:700;cursor:pointer";
      bt.innerHTML='<span data-notr>'+authEsc(c.p)+'</span><span style="font-weight:500;color:var(--mut);font-size:11px">'+authEsc(String(c.a||""))+(c.club?' · <span data-notr>'+authEsc(c.club)+'</span>':'')+(c.surPlace?' · sur place':'')+'</span>';
      bt.addEventListener("click",function(){ pgDeplacer(c,g); });
      return bt;
    }
    function pgDeplacer(c,depuis){
      var sh=gmSheet(c.p+" ("+c.a+")");
      var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);margin-bottom:8px"; t.textContent="Mettre dans :"; sh.body.appendChild(t);
      function vers(g){ G.groupes.forEach(function(x){ x.enf=x.enf.filter(function(k){ return k!==c.cle; }); }); if(g) g.enf.push(c.cle); sauver(); sh.modal.remove(); rendre(); }
      G.groupes.forEach(function(g){
        var bt=document.createElement("button"); bt.type="button"; bt.textContent=pgNomGroupe(g)+" ("+g.enf.length+")";
        bt.style.cssText="display:block;width:100%;margin-bottom:6px;padding:12px;border-radius:12px;border:none;font-size:14px;font-weight:800;cursor:pointer;color:#fff;background:"+pgCouleur(g.coul).hex+(g===depuis?";outline:3px solid var(--txt)":"");
        bt.addEventListener("click",function(){ vers(g); }); sh.body.appendChild(bt);
      });
      var rr=gmRow(sh.body);
      if(depuis) rr.appendChild(gmBtn("Retirer du groupe","soft",function(){ vers(null); }));
      if(c.surPlace) rr.appendChild(gmBtn("Supprimer l'enfant","danger",function(){ G.extras=G.extras.filter(function(x){ return x.cle!==c.cle; }); vers(null); }));
    }
    // Groupes
    G.groupes.forEach(function(g){
      var col=pgCouleur(g.coul), card=gmCard(); card.style.borderLeft="6px solid "+col.hex; card.style.padding="10px 12px";
      var h=document.createElement("div"); h.style.cssText="display:flex;align-items:center;gap:8px;margin-bottom:6px";
      h.innerHTML='<span style="width:14px;height:14px;border-radius:50%;background:'+col.hex+'"></span><span style="font-size:14px;font-weight:900;color:var(--txt);flex:1"'+(g.nom?' data-notr':'')+'>'+authEsc(pgNomGroupe(g))+'</span><span style="font-size:12px;color:var(--mut);font-weight:700">'+g.enf.length+'</span>';
      var ren=gmBtn("Renommer","ghost",function(){ askPrompt("Nom du groupe",{defaultValue:g.nom||"",placeholder:pgNomGroupe(g)}).then(function(v){ if(v==null) return; g.nom=String(v).trim().slice(0,30); sauver(); rendre(); }); });
      ren.style.padding="5px 10px"; h.appendChild(ren);
      var coulBt=gmBtn("Couleur","ghost",function(){
        var pris=G.groupes.map(function(x){ return x.coul; }), sh=gmSheet("Couleur du groupe");
        PG_COULEURS.forEach(function(c){
          var libre=pris.indexOf(c.id)<0||c.id===g.coul, bt=document.createElement("button"); bt.type="button"; bt.textContent=c.lib+(libre?"":" (déjà prise)");
          bt.disabled=!libre; bt.style.cssText="display:block;width:100%;margin-bottom:6px;padding:11px;border-radius:12px;border:none;font-size:14px;font-weight:800;color:#fff;cursor:pointer;background:"+c.hex+";opacity:"+(libre?1:.35);
          bt.addEventListener("click",function(){ g.coul=c.id; sauver(); sh.modal.remove(); rendre(); }); sh.body.appendChild(bt);
        });
      });
      coulBt.style.padding="5px 10px"; h.appendChild(coulBt);
      card.appendChild(h);
      var z=document.createElement("div");
      if(!g.enf.length){ z.style.cssText="font-size:12px;color:var(--mut)"; z.textContent="Personne pour l'instant."; }
      g.enf.forEach(function(k){ z.appendChild(puce(parCle[k],g)); });
      card.appendChild(z); b.appendChild(card);
    });
    // Non placés + ajout sur place
    var np=gmCard(); np.style.padding="10px 12px";
    var hn=document.createElement("div"); hn.style.cssText="font-size:13px;font-weight:900;color:var(--txt);margin-bottom:6px"; hn.textContent="Pas encore dans un groupe · "+nonPlaces.length;
    np.appendChild(hn);
    nonPlaces.forEach(function(c){ np.appendChild(puce(c,null)); });
    var ra=gmRow(np); ra.style.marginTop="6px";
    ra.appendChild(gmBtn("+ Ajouter un enfant sur place","soft",function(){ pgAjouter(liste,function(c){ G.extras.push(c); sauver(); rendre(); }); }));
    b.appendChild(np);
    rendreAteliers();
  }
  function rendreAteliers(){
    gmSection(b,"Ateliers et tournante","Chaque groupe passe une fois par chaque atelier.");
    var l=document.createElement("div"); b.appendChild(l);
    G.ateliers.forEach(function(nom,i){
      var row=document.createElement("div"); row.style.cssText="display:flex;gap:6px;margin-bottom:6px";
      var inp=document.createElement("input"); inp.className="form-input"; inp.maxLength=40; inp.value=nom; inp.placeholder="Ex. : Dribble, Tir, Parcours"; inp.style.flex="1";
      inp.addEventListener("change",function(){ G.ateliers[i]=inp.value.trim().slice(0,40); sauver(); rendre(); });
      var x=gmBtn("✕","ghost",function(){ G.ateliers.splice(i,1); sauver(); rendre(); }); x.style.flex="0 0 auto";
      row.appendChild(inp); row.appendChild(x); l.appendChild(row);
    });
    var nw=document.createElement("div"); nw.className="form-group"; nw.style.margin="8px 0";
    var nl=document.createElement("label"); nl.className="form-label"; nl.textContent="Nombre d'ateliers (en créer plusieurs d'un coup)";
    var ni=document.createElement("input"); ni.className="form-input"; ni.type="number"; ni.min="0"; ni.max="12"; ni.inputMode="numeric"; ni.value=G.ateliers.length;
    ni.addEventListener("change",function(){
      var n=Math.max(0,Math.min(12,parseInt(ni.value,10)||0));
      while(G.ateliers.length<n) G.ateliers.push("Atelier "+(G.ateliers.length+1));
      while(G.ateliers.length>n&&(!G.ateliers[G.ateliers.length-1]||/^Atelier \d+$/.test(G.ateliers[G.ateliers.length-1]))) G.ateliers.pop();
      sauver(); rendre();
    });
    nw.appendChild(nl); nw.appendChild(ni); b.appendChild(nw);
    var ra=gmRow(b); ra.style.marginTop="0";
    ra.appendChild(gmBtn("+ Ajouter un atelier","soft",function(){ if(G.ateliers.length>=12) return; G.ateliers.push("Atelier "+(G.ateliers.length+1)); sauver(); rendre(); }));
    var gr=document.createElement("div"); gr.style.cssText="display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-top:10px"; b.appendChild(gr);
    function champ(lab,type,val,fn){ var w=document.createElement("div"); w.className="form-group"; var la=document.createElement("label"); la.className="form-label"; la.textContent=lab; var i=document.createElement("input"); i.className="form-input"; i.type=type; i.value=val; if(type==="number"){ i.min="0"; i.max="120"; } i.addEventListener("change",function(){ fn(i.value); sauver(); rendre(); }); w.appendChild(la); w.appendChild(i); gr.appendChild(w); }
    champ("Début","time",G.debut,function(v){ G.debut=v||G.debut; });
    champ("Minutes par atelier","number",G.duree,function(v){ G.duree=Math.max(1,Math.min(120,parseInt(v,10)||10)); });
    champ("Changement (min)","number",G.battement,function(v){ G.battement=Math.max(0,Math.min(30,parseInt(v,10)||0)); });
    if(!G.groupes.length||!G.ateliers.length){
      var v=document.createElement("div"); v.style.cssText="font-size:12.5px;color:var(--mut);padding:6px 0"; v.textContent="Créez des groupes et au moins un atelier pour voir la tournante."; b.appendChild(v); return;
    }
    var rot=pgTournante(G.groupes.length,G.ateliers.length,G.debut,G.duree,G.battement);
    var wrap=document.createElement("div"); wrap.style.cssText="overflow-x:auto;margin-top:6px;-webkit-overflow-scrolling:touch";
    var h='<table style="border-collapse:collapse;font-size:12.5px;min-width:100%"><tr><th style="padding:6px;text-align:left;color:var(--mut)">Heure</th>';
    G.groupes.forEach(function(g){ h+='<th style="padding:6px 8px;color:#fff;background:'+pgCouleur(g.coul).hex+';white-space:nowrap"'+(g.nom?' data-notr':'')+'>'+authEsc(pgNomGroupe(g))+'</th>'; });
    h+='</tr>';
    rot.forEach(function(r){
      h+='<tr><td style="padding:6px;font-weight:800;white-space:nowrap;border-bottom:1px solid var(--bdr)">'+authEsc(r.debut)+'</td>';
      r.par.forEach(function(a){ h+='<td style="padding:6px 8px;border-bottom:1px solid var(--bdr);text-align:center;font-weight:700;color:'+(a<0?"var(--mut)":"var(--txt)")+'"'+(a<0?'':' data-notr')+'>'+(a<0?"Pause":authEsc(G.ateliers[a]||""))+'</td>'; });
      h+='</tr>';
    });
    var fin=rot.length?rot[rot.length-1].fin:"";
    wrap.innerHTML=h+'</table><div style="font-size:11.5px;color:var(--mut);margin-top:6px">Fin vers '+authEsc(fin)+'.</div>';
    b.appendChild(wrap);
  }
  rendre();
}
function pgAjouter(liste,ok){
  var s=gmSheet("Enfant arrivé sur place");
  var clubs=[]; (liste||[]).forEach(function(x){ if(x.club&&clubs.indexOf(x.club)<0) clubs.push(x.club); });
  function champ(lab,el){ var g=document.createElement("div"); g.className="form-group"; var l=document.createElement("label"); l.className="form-label"; l.textContent=lab; g.appendChild(l); g.appendChild(el); s.body.appendChild(g); return el; }
  var p=champ("Prénom",Object.assign(document.createElement("input"),{className:"form-input",maxLength:30}));
  var a=champ("Année de naissance",Object.assign(document.createElement("input"),{className:"form-input",type:"number",inputMode:"numeric"}));
  var c=champ("Club",Object.assign(document.createElement("input"),{className:"form-input",maxLength:50}));
  c.setAttribute("list","pg-clubs"); var dl=document.createElement("datalist"); dl.id="pg-clubs";
  clubs.forEach(function(x){ var o=document.createElement("option"); o.value=x; dl.appendChild(o); }); s.body.appendChild(dl);
  gmRow(s.body).appendChild(gmBtn("Ajouter","primary",function(){
    var pr=String(p.value||"").trim().slice(0,30), an=parseInt(a.value,10);
    if(!pr) return askAlert("Il manque un prénom.");
    if(typeof plateauAnneeOk==="function"&&!plateauAnneeOk(an)) return askAlert("Année de naissance invalide.");
    s.modal.remove(); ok({cle:"x"+Date.now().toString(36),p:pr,a:an,club:String(c.value||"").trim().slice(0,50)});
  }));
  setTimeout(function(){ try{ p.focus(); }catch(x){} },50);
}
