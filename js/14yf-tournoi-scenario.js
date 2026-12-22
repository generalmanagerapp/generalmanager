/* ===== 14yf-tournoi-scenario.js — Tournoi : « ce qu'il faut faire » pour une équipe =====
 * Pour une équipe et sa poule, analyse TOUS les résultats encore possibles et dit : ce qui est déjà acquis, la marge
 * de points à atteindre au prochain match, les résultats des autres dont elle dépend, ce que chaque place donne ensuite.
 * Chargé par l'appli ET par tournoi/index.html (jamais recopié). Le classement est celui de la page (o.classer).
 * Prudent : « assuré » veut dire vrai dans le pire des cas (écarts des autres au maximum, égalités contre nous).
 * Pure : testée dans tests/metier/tournoi-scenario.test.js. Phrases = modèles traduits par gmT, {x} remplacé ensuite. */

// o = {id, equipes:[ids de la poule], poule:"A", cat, matchs:[tous], res:{id:{sa,sb,statut,forfait}}, regle, classer, plafond (écart maximal étudié)}
function trnScenario(o){
  var R=Object.assign({v:2,n:1,d:1,f:0,dep:"ecart"},o.regle||{}), M=o.plafond||30, moi=o.id;
  var pm=o.matchs.filter(function(m){ return m.cat===o.cat&&m.phase==="poule"&&m.poule===o.poule&&m.a&&m.b; });
  function fini(m){ var r=o.res[m.id]; return !!(r&&r.statut==="termine"); }
  var joues=pm.filter(fini), reste=pm.filter(function(m){ return !fini(m); }).sort(function(a,b){ return String(a.debut||"").localeCompare(String(b.debut||"")); });
  var nous=reste.filter(function(m){ return m.a===moi||m.b===moi; }), autres=reste.filter(function(m){ return m.a!==moi&&m.b!==moi; });
  var actuel=o.classer(o.equipes,pm,o.res,o.regle), rang=0; actuel.forEach(function(x){ if(x.id===moi) rang=x.rang; });
  var base={}; o.equipes.forEach(function(q){ base[q]=0; }); actuel.forEach(function(x){ base[x.id]=x.pts; });
  var dest=trnScenarioDest(o), out={rang:rang,joues:joues.length,nous:nous,autres:autres,dest:dest,total:o.equipes.length,mode:""};
  if(!reste.length){ out.mode="fini"; return out; }
  if(Math.pow(R.n>R.d?3:2,autres.length)*Math.pow(2,Math.max(0,nous.length-1))>5000){ out.mode="tot"; return out; }
  // 0 ou 1 match chez les autres : tous les écarts sont essayés, réponse exacte. Au-delà : tous les vainqueurs possibles,
  // et chaque rivale à égalité de points est prise à son écart le plus défavorable (ou favorable) : jamais trop optimiste.
  var exact=autres.length<=1;
  function pts(p,c){ return p>c?R.v:p===c?R.n:R.d; }
  var bilan={}; actuel.forEach(function(x){ bilan[x.id]=x.diff; });
  // Pire (ou meilleur) rang de l'équipe quand ses propres matchs ont les scores mine {idMatch:[pour,contre]}.
  // seuil : arrête dès que la réponse à « rang ≤ seuil ? » est connue. garde(etat) filtre les vainqueurs des autres matchs.
  function extreme(mine,pire,seuil,garde){
    var r={}, p0=Object.assign({},base), d0=Object.assign({},bilan), ext=pire?0:99, stop=false, etat={};
    joues.forEach(function(m){ r[m.id]=o.res[m.id]; });
    nous.forEach(function(m){ var s=mine[m.id], dedans=m.a===moi, x=dedans?m.b:m.a; r[m.id]={statut:"termine",sa:dedans?s[0]:s[1],sb:dedans?s[1]:s[0]}; p0[moi]+=pts(s[0],s[1]); p0[x]+=pts(s[1],s[0]); d0[moi]+=s[0]-s[1]; d0[x]+=s[1]-s[0]; });
    function noter(x){ ext=pire?Math.max(ext,x):Math.min(ext,x); if(seuil&&(pire?ext>seuil:ext<=seuil)) stop=true; }
    function feuille(p,d){
      if(garde&&!garde(etat)) return;
      var dev=0, ega=[]; o.equipes.forEach(function(q){ if(q===moi) return; if(p[q]>p[moi]) dev++; else if(p[q]===p[moi]) ega.push(q); });
      if(!ega.length) return noter(dev+1);
      if(exact){ if(autres.length) r[autres[0].id]=etat._score; var x=0; o.classer(o.equipes,pm,r,o.regle).forEach(function(z){ if(z.id===moi) x=z.rang; }); return noter(x); }
      var x2=dev+1;
      if(R.dep==="ecart") ega.forEach(function(q){ if(pire?d[q]>=d[moi]:d[q]>d[moi]) x2++; });
      else {
        // Matchs entre équipes à égalité : les points entre elles sont connus, l'écart entre elles non.
        var g=ega.concat([moi]), mini={}; g.forEach(function(q){ mini[q]=0; });
        pm.forEach(function(m){ if(!(m.a in mini)||!(m.b in mini)) return; var z=r[m.id], w=etat[m.id];
          if(z){ mini[m.a]+=z.forfait==="a"?R.f:pts(z.sa,z.sb); mini[m.b]+=z.forfait==="b"?R.f:pts(z.sb,z.sa); }
          else { mini[m.a]+=w===m.a?R.v:w?R.d:R.n; mini[m.b]+=w===m.b?R.v:w?R.d:R.n; } });
        ega.forEach(function(q){ if(pire?mini[q]>=mini[moi]:mini[q]>mini[moi]) x2++; });
      }
      noter(x2);
    }
    if(exact&&autres.length){
      var g=autres[0];
      for(var e=1;e<=M&&!stop;e++) [[M,M-e],[M-e,M],[e,0],[0,e]].concat(R.n>R.d&&e===1?[[M,M],[0,0]]:[]).forEach(function(s){
        if(stop) return; etat[g.id]=s[0]>s[1]?g.a:s[0]<s[1]?g.b:""; etat._score={statut:"termine",sa:s[0],sb:s[1]};
        var p=Object.assign({},p0); p[g.a]+=pts(s[0],s[1]); p[g.b]+=pts(s[1],s[0]); feuille(p,d0);
      });
      return ext;
    }
    (function va(i,p,d){
      if(stop) return; if(i>=autres.length) return feuille(p,d);
      var m=autres[i];
      [[1,0],[0,1]].concat(R.n>R.d?[[0,0]]:[]).forEach(function(s){
        var q=Object.assign({},p), e=Object.assign({},d), w=s[0]-s[1]; q[m.a]+=pts(s[0],s[1]); q[m.b]+=pts(s[1],s[0]);
        if(w){ var v=w>0?m.a:m.b, l=w>0?m.b:m.a; e[v]+=pire?M:1; e[l]-=pire?1:M; }
        etat[m.id]=w>0?m.a:w<0?m.b:""; va(i+1,q,e);
      });
    })(0,p0,d0);
    return ext;
  }
  // Marge m → score le moins favorable (peu de points marqués) ou le plus favorable à égalité d'écart.
  function bas(m){ return m>0?[m,0]:[0,-m]; } function haut(m){ return m>0?[M,M-m]:[M+m,M]; }
  function mine(m,pire){ var x={}; nous.forEach(function(g,i){ x[g.id]=i===0?(pire?bas(m):haut(m)):(pire?bas(1):haut(M)); }); return x; }
  function assure(r,m,garde){ return extreme(mine(m,true),true,r,garde)<=r; }
  function possible(r,m,garde){ return extreme(mine(m,false),false,r,garde)<=r; }
  var marges=[]; for(var i=-M;i<=M;i++) if(i) marges.push(i);
  // Plus petite marge qui convient (la réponse ne peut que s'améliorer quand la marge augmente).
  function plusPetite(f){ if(!f(M)) return null; var a=0,b=marges.length-1; while(a<b){ var k=(a+b)>>1; if(f(marges[k])) b=k; else a=k+1; } return marges[a]; }
  // Places qui comptent : la 1re, puis la dernière de chaque destination (finale, demie, quart…).
  var cibles=[]; dest.forEach(function(d){ if(d.titre&&cibles.indexOf(d.rang)<0) cibles.push(d.rang); });
  var derniere=cibles.length?Math.max.apply(null,cibles):0; cibles=cibles.filter(function(r){ return r===1||r===derniere||(dest.filter(function(d){ return d.rang===r+1; })[0]||{}).label!==(dest.filter(function(d){ return d.rang===r; })[0]||{}).label; });
  if(cibles.indexOf(1)<0) cibles.unshift(1); cibles.sort(function(a,b){ return a-b; });
  out.qualif=derniere;
  if(!nous.length){
    out.mode="attente";
    out.pire=extreme({},true); out.mieux=extreme({},false);
    out.cibles=cibles.map(function(r){ return {rang:r,etat:out.pire<=r?"assure":out.mieux>r?"impossible":"depend",aide:out.pire>r&&out.mieux<=r?aides(r,null):[]}; });
    return out;
  }
  // Résultats des autres sans lesquels la cible est impossible (« il faut que… »), notre match au mieux.
  function aides(r,m){
    return autres.map(function(g){
      var A=function(e){ return e[g.id]===g.a; }, B=function(e){ return e[g.id]===g.b; }, f=function(k){ return m==null?extreme({},false,r,k)<=r:possible(r,m,k); };
      var a=f(A), b=f(B); return a&&!b?{match:g.id,gagne:g.a,perd:g.b}:b&&!a?{match:g.id,gagne:g.b,perd:g.a}:null;
    }).filter(Boolean);
  }
  out.prochain=nous[0]; out.adv=nous[0].a===moi?nous[0].b:nous[0].a;
  out.mode=nous.length===1?"dernier":"encore";
  if(nous.length===1){
    out.cibles=cibles.map(function(r){
      var s=plusPetite(function(m){ return assure(r,m); }), p=plusPetite(function(m){ return possible(r,m); });
      return {rang:r,sur:s,possible:p,etat:s===-M?"assure":p===null?"impossible":s===null?"depend":"marge",aide:s===null&&p!==null?aides(r,M):[]};
    });
    return out;
  }
  // Plusieurs matchs à jouer : combien de victoires faut-il ?
  function combi(r,n,pire){ // n victoires parmi nos matchs : vrai pour toutes les combinaisons (pire) ou au moins une
    var N=nous.length, tout=true, un=false;
    for(var b=0;b<(1<<N);b++){
      var k=0,j; for(j=0;j<N;j++) if(b&(1<<j)) k++; if(k!==n) continue;
      var x={}; nous.forEach(function(g,i){ var w=b&(1<<i); x[g.id]=pire?(w?[1,0]:[0,M]):(w?[M,0]:[M-1,M]); });
      var ok=extreme(x,pire,r)<=r; if(ok) un=true; else tout=false;
    }
    return pire?tout:un;
  }
  out.cibles=cibles.map(function(r){
    var s=null,p=null; for(var n=0;n<=nous.length;n++){ if(p===null&&combi(r,n,false)) p=n; if(s===null&&combi(r,n,true)) s=n; }
    return {rang:r,vSur:s,vMin:p,etat:s===0?"assure":p===null?"impossible":s===null?"depend":"victoires",aide:s===null&&p!==null?aides(r,M):[]};
  });
  return out;
}
// Ce que donne chaque place de la poule : [{rang, label, debut, contre (référence), titre (mène encore à la 1re place)}].
function trnScenarioDest(o){
  var fins=o.matchs.filter(function(m){ return m.cat===o.cat&&m.phase==="finale"; }), l=[];
  function verslaFinale(m,n){ if(m.label==="Finale") return true; if(n>4) return false; return fins.some(function(x){ return [x.aRef,x.bRef].some(function(r){ return r&&r.r==="vainq"&&r.match===m.id; })&&verslaFinale(x,n+1); }); }
  fins.forEach(function(m){ [["a","aRef","bRef"],["b","bRef","aRef"]].forEach(function(k){
    var r=m[k[1]]; if(m[k[0]]||!r||r.r!=="rang"||r.poule!==o.poule) return;
    l.push({rang:r.rang,match:m.id,label:m.label,debut:m.debut||"",contre:m[k[2]]||null,titre:verslaFinale(m,0)});
  }); });
  // Pas de phase finale : la 1re place EST l'objectif.
  return l.sort(function(a,b){ return a.rang-b.rang; });
}
// Moyennes d'une équipe sur ses matchs joués (forfaits exclus) : {j, pour, contre} ou null.
function trnScenarioProfil(id,matchs,res,eqDe){
  var j=0,p=0,c=0; matchs.forEach(function(m){ var r=res[m.id]; if(!r||r.statut!=="termine"||r.forfait) return; var a=eqDe(m,"a")===id, b=eqDe(m,"b")===id; if(!a&&!b) return; j++; p+=Number(a?r.sa:r.sb)||0; c+=Number(a?r.sb:r.sa)||0; });
  return j?{j:j,pour:Math.round(p/j*10)/10,contre:Math.round(c/j*10)/10}:null;
}
// Phrases prêtes à afficher : [{t: modèle, v: {variables}, fort, k: "ok"|"but"|"aide"|"non"|"info"}]. nom(id) = nom de l'équipe.
function trnScenarioPhrases(s,nom){
  var L=[]; function dis(k,t,v,fort){ L.push({k:k,t:t,v:v||{},fort:!!fort}); }
  function but(c){ return c.rang>2?{t:"finir dans les {r} premiers",v:{r:c.rang}}:c.rang===2?{t:"finir 2e ou mieux",v:{}}:{t:"finir 1er de la poule",v:{}}; }
  function aide(c){ if(c.aide.length) c.aide.forEach(function(x){ dis("aide","Il faut aussi que {a} batte {b}.",{a:nom(x.gagne),b:nom(x.perd)}); }); else dis("aide","Cela dépendra aussi des autres matchs."); }
  if(s.mode==="tot"){ dis("info","Trop de matchs restent à jouer dans la poule pour un calcul sûr. Chaque victoire compte, et chaque point d'écart aussi."); return L; }
  if(s.mode==="fini"||!s.cibles) return L;
  var adv=s.adv?nom(s.adv):"", vu={};
  // Ce qui est encore jouable d'abord, ce qui est perdu à la fin.
  s.cibles.slice().sort(function(a,b){ return (a.etat==="impossible"?1:0)-(b.etat==="impossible"?1:0)||a.rang-b.rang; }).forEach(function(c){
    var b=but(c), o=Object.assign({but:b,adv:adv},b.v), cle=[c.etat,c.sur,c.vSur].join();
    if(vu[cle]&&c.etat!=="depend"&&c.etat!=="impossible") return; vu[cle]=1; // même effort que pour une meilleure place
    if(c.etat==="assure"){ dis("ok","C'est déjà fait : {but}.",o,true); return; }
    if(c.etat==="impossible"){ dis("non","Plus possible : {but}.",o); return; }
    if(s.mode==="attente"){ dis("but","Pas encore joué : {but}.",o); aide(c); return; }
    if(c.etat==="marge"){
      if(c.sur>1) dis("but","Gagnez de {n} points ou plus contre {adv} : {but}, sans dépendre de personne.",Object.assign({n:c.sur},o),true);
      else if(c.sur===1) dis("but","Une victoire contre {adv} suffit : {but}.",o,true);
      else if(c.sur===-1) dis("but","Une victoire suffit, ou une défaite d'un seul point contre {adv} : {but}.",o,true);
      else dis("but","Même en perdant de {n} points au maximum contre {adv} : {but}.",Object.assign({n:-c.sur},o),true);
      if(c.possible!==null&&c.possible<c.sur){
        if(c.possible>1) dis("aide","Avec un écart de {n} à {m} points, il faudra l'aide des autres résultats.",{n:c.possible,m:c.sur-1});
        else if(c.possible===1&&c.sur>1) dis("aide","Avec une victoire plus courte, il faudra l'aide des autres résultats.");
        else if(c.possible<0&&c.sur>0) dis("aide","En cas de défaite, perdez de {n} points au maximum pour garder une chance.",{n:-c.possible});
      }
      return;
    }
    if(c.etat==="depend"&&s.mode==="dernier"&&c.possible!=null){
      if(c.possible>1) dis("but","Il faut gagner d'au moins {n} points contre {adv} : {but}.",Object.assign({n:c.possible},o),true);
      else if(c.possible===1) dis("but","Il faut gagner contre {adv} avec le plus grand écart possible : {but}.",o,true);
      else dis("but","Gagnez avec le plus grand écart possible contre {adv} : {but}.",o,true);
      aide(c); return;
    }
    if(c.etat==="victoires"){
      if(c.vSur===s.nous.length) dis("but",c.vSur===1?"Gagnez ce match : {but}, sans dépendre de personne.":"Gagnez vos {n} matchs restants : {but}, sans dépendre de personne.",Object.assign({n:c.vSur},o),true);
      else dis("but",c.vSur===1?"Une victoire de plus suffit : {but}.":"{n} victoires suffisent : {but}.",Object.assign({n:c.vSur},o),true);
      if(c.vMin<c.vSur&&c.vMin>0) dis("aide",c.vMin===1?"Avec une seule victoire, c'est encore possible si les autres résultats aident.":"Avec {n} victoires, c'est encore possible si les autres résultats aident.",{n:c.vMin});
      return;
    }
    dis("but",s.nous.length===1?"Gagnez ce match avec le plus grand écart possible : {but}.":"Gagnez vos {n} matchs restants avec le plus grand écart possible : {but}.",Object.assign({n:s.nous.length},o),true); aide(c);
  });
  return L;
}
// Remplace {x} dans un modèle (traduit) ; {but} est lui-même un modèle. net(texte) échappe chaque variable.
function trnScenarioTexte(p,net){
  var T=function(x){ return typeof gmT==="function"?gmT(x):x; }, E=net||function(x){ return x; };
  function remplir(t,v){ return T(t).replace(/\{(\w+)\}/g,function(_,k){ var x=v[k]; return x&&x.t?remplir(x.t,x.v||{}):E(x==null?"":String(x)); }); }
  return remplir(p.t,p.v);
}
// Enjeu d'un match de poule pour l'écran du speaker : une phrase par équipe, seulement si c'est son dernier match de poule.
function trnScenarioEnjeux(c,m,res,poules,eqDe,plafond){
  if(!m||m.phase!=="poule") return [];
  var po=(poules[m.cat]||[]).filter(function(x){ return x.nom===m.poule; })[0]; if(!po) return [];
  var nom=function(i){ return trnNom(c,i); };
  return [m.a,m.b].map(function(id){
    var s=trnScenario({id:id,equipes:po.equipes,poule:po.nom,cat:m.cat,matchs:c.matchs,res:res,regle:c.points,classer:trnClassement,plafond:plafond});
    if(s.mode!=="dernier"||s.prochain.id!==m.id) return null;
    var p=trnScenarioPhrases(s,nom).filter(function(x){ return x.fort; })[0]; return p?{nom:nom(id),p:p}:null;
  }).filter(Boolean);
}
