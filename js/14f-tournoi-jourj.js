/* ===== 14f-tournoi-jourj.js — Tournois, le jour J : codes de table de marque, scores, classements, inscriptions par lien ===== */
// Chaque match a un code généré tout seul (6 caractères, comme l'e-Marque) :
//   trn_matchs/{CODE} = {clubId, eventId, matchId, cat, label, terrain, debut, nomA, nomB, sa, sb, statut, forfait}
// Le bénévole de la table de marque ouvre ?marque, tape le code, saisit le score, puis
// retape le code pour clôturer. Une fois clôturé, seul le staff peut rouvrir ou corriger.
// Les codes ne sont jamais publics : seul le staff liste trn_matchs. L'écran « Jour J »
// du responsable (ouvert sur son téléphone ou son ordinateur) écoute les matchs et
// recopie scores, classements et équipes qualifiées sur la page publique (trn_pages).
// Inscription d'une équipe par le lien public : trn_inscriptions (contact visible du staff seul).
var TRN_MARQUE_URL="https://generalmanagerapp.fr/?marque";
var TRN_ALPHA="ABCDEFGHJKMNPQRSTUVWXYZ23456789";

// ── Outils purs (tests/metier/tournoi.test.js) ────────────────────────
function trnCodeMatch(){
  var s="", a=new Uint32Array(6);
  try{ (window.crypto||crypto).getRandomValues(a); }catch(e){ for(var j=0;j<6;j++) a[j]=Math.floor(Math.random()*1e9); }
  for(var i=0;i<6;i++) s+=TRN_ALPHA.charAt(a[i]%TRN_ALPHA.length);
  return s;
}
// Résultat publié (trn_live) : la page publique l'affiche même sans l'écran Jour J ouvert.
// (un « / » est interdit dans un id Firestore : une catégorie « U11/U13 » devient « U11_U13 »)
function trnLiveId(clubId,eventId,matchId){ return String(clubId)+"__"+String(eventId)+"__"+String(matchId).replace(/\//g,"_"); }
function trnLiveEcrire(x,sa,sb,extra){
  if(!window.fbSetDoc||!x||!x.matchId) return Promise.resolve();
  var d=Object.assign({clubId:String(x.clubId),eventId:String(x.eventId),matchId:String(x.matchId),sa:sa,sb:sb,le:Date.now()},extra||{});
  if(!d.stats&&x.stats&&typeof x.stats==="object") d.stats=x.stats;
  return window.fbSetDoc(window.fbDoc(window.fbDb,"trn_live",trnLiveId(x.clubId,x.eventId,x.matchId)),d).catch(function(){});
}
function trnLiveRetirer(x){
  if(!window.fbDeleteDoc||!x||!x.matchId) return Promise.resolve();
  return window.fbDeleteDoc(window.fbDoc(window.fbDb,"trn_live",trnLiveId(x.clubId,x.eventId,x.matchId))).catch(function(){});
}
// Chrono du match (table de marque) : {total (secondes de la phase en cours), reste (secondes au dernier
// arrêt), depuis (ms du départ, ou null), per (période en cours), nb (nombre de périodes), pause (true =
// pause entre deux périodes)}. Publié dans trn_live.chrono : le grand écran l'affiche à côté du score.
// (Calcul recopié dans tournoi/index.html.)
function trnChronoNet(c){
  c=c||{}; var t=Math.max(0,Math.min(7200,Math.round(Number(c.total)||0))), nb=Math.max(1,Math.min(4,parseInt(c.nb,10)||1));
  return {total:t,reste:Math.max(0,Math.min(t,Math.round(Number(c.reste!=null?c.reste:t)))),depuis:c.depuis?Math.round(Number(c.depuis)):null,
    per:Math.max(1,Math.min(nb,parseInt(c.per,10)||1)),nb:nb,pause:!!c.pause};
}
// Phase suivante quand le temps est écoulé : période → pause → période suivante ; null = fin du match.
// m = {duree (min par période), periodes, pausePer (min)}.
function trnChronoSuite(c,m,maintenant){
  var dp=Math.max(1,Number(m.duree)||10)*60, pp=Math.max(0,Number(m.pausePer)||0)*60;
  if(!c.pause&&c.per<c.nb&&pp>0) return {total:pp,reste:pp,depuis:maintenant||Date.now(),per:c.per,nb:c.nb,pause:true};
  if(c.per<c.nb) return {total:dp,reste:dp,depuis:null,per:c.per+1,nb:c.nb,pause:false};
  return null;
}
function trnChronoLib(c){ if(!c) return ""; if(c.pause) return "Pause · période "+(c.per+1)+" ensuite"; return c.nb>1?"Période "+c.per+" / "+c.nb:""; }
function trnChronoReste(c,maintenant){ if(!c) return null; var r=Number(c.reste)||0; if(c.depuis) r-=((maintenant||Date.now())-Number(c.depuis))/1000; return Math.max(0,r); }
function trnChronoTxt(sec){ sec=Math.ceil(Math.max(0,sec)); return ("0"+Math.floor(sec/60)).slice(-2)+":"+("0"+(sec%60)).slice(-2); }
function trnCodeNet(s){ return String(s||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,6); }
// Classement des poules. Points réglables par tournoi (e.trn.points, publiés dans trn_pages.points) ;
// par défaut FIBA : victoire 2, défaite 1, forfait 0 (égalité au score = « nul », 1). Départage :
// « ecart » (défaut depuis 1.95.0, demande d'Ahmed) = d'abord l'écart général, puis les points
// marqués, puis les matchs entre elles ; « direct » = d'abord les matchs entre équipes à égalité
// (points, écart, points marqués), puis l'écart général. Une équipe départagée porte egal:true. TRN_REGLE = règle du tournoi en cours d'affichage (posée avant le calcul).
// (Recopié dans tournoi/index.html.)
var TRN_REGLE=null;
function trnClassement(ids,matchs,res,regle){
  var R=Object.assign({v:2,n:1,d:1,f:0,dep:"ecart"},regle||TRN_REGLE||{});
  var st={}, joues=[];
  ids.forEach(function(id){ st[id]={id:id,j:0,g:0,p:0,pts:0,pour:0,contre:0}; });
  function pts(pour,contre,forfait){ return forfait?R.f:pour>contre?R.v:pour===contre?R.n:R.d; }
  function compter(x,pour,contre,forfait){ x.j++; x.pour+=pour; x.contre+=contre; if(pour>contre) x.g++; else if(pour<contre) x.p++; x.pts+=pts(pour,contre,forfait); }
  matchs.forEach(function(m){
    var r=res&&res[m.id]; if(!r||r.statut!=="termine") return;
    var a=m.a, b=m.b; if(!st[a]||!st[b]) return;
    var sa=Number(r.sa)||0, sb=Number(r.sb)||0;
    joues.push({a:a,b:b,sa:sa,sb:sb,f:r.forfait||""});
    compter(st[a],sa,sb,r.forfait==="a");
    compter(st[b],sb,sa,r.forfait==="b");
  });
  var l=ids.map(function(id){ var x=st[id]; x.diff=x.pour-x.contre; return x; });
  function mini(groupe){
    var g={}; groupe.forEach(function(x){ g[x.id]={pts:0,diff:0,pour:0}; });
    joues.forEach(function(j){
      if(!g[j.a]||!g[j.b]) return;
      g[j.a].pour+=j.sa; g[j.b].pour+=j.sb; g[j.a].diff+=j.sa-j.sb; g[j.b].diff+=j.sb-j.sa;
      g[j.a].pts+=pts(j.sa,j.sb,j.f==="a"); g[j.b].pts+=pts(j.sb,j.sa,j.f==="b");
    });
    return g;
  }
  l.sort(function(x,y){ return y.pts-x.pts; });
  var out=[], i=0;
  while(i<l.length){
    var k=i; while(k<l.length&&l[k].pts===l[i].pts) k++;
    var gr=l.slice(i,k);
    if(gr.length>1){
      var m=mini(gr);
      gr.forEach(function(x){ x.egal=true; });
      gr.sort(function(x,y){ var a=m[x.id], b=m[y.id];
        return R.dep==="ecart"?(y.diff-x.diff||y.pour-x.pour||b.pts-a.pts||b.diff-a.diff||b.pour-a.pour)
          :(b.pts-a.pts||b.diff-a.diff||b.pour-a.pour||y.diff-x.diff||y.pour-x.pour); });
    }
    out=out.concat(gr); i=k;
  }
  out.forEach(function(x,n){ x.rang=n+1; });
  return out;
}
// Règle de départage en toutes lettres (affichée sous chaque classement). (Recopiée dans tournoi/index.html.)
function trnRegleTxt(regle){
  var R=regle||TRN_REGLE||{};
  return R.dep==="direct"
    ?"Égalité de points : matchs entre les équipes concernées, puis écart de points."
    :"Égalité de points : écart de points, puis points marqués, puis matchs entre elles.";
}
// Classement final d'une catégorie d'après ses matchs de classement : Finale = places 1-2, Petite finale = 3-4,
// « Match pour la Ne place » = N et N+1. eqDe(m,"a"|"b") donne l'équipe de chaque côté. (Recopiée dans tournoi/index.html.)
function trnPodium(matchs,res,cat,eqDe){
  var vus={}, out=[];
  (matchs||[]).forEach(function(m){
    if(m.cat!==cat||m.phase!=="finale") return;
    var r=(res||{})[m.id]; if(!r||r.statut!=="termine"||r.sa===r.sb) return;
    var base=m.label==="Finale"?1:m.label==="Petite finale"?3:0;
    if(!base){ var k=/^Match pour la (\d+)e place$/.exec(String(m.label||"")); base=k?parseInt(k[1],10):0; }
    if(!base) return;
    var a=eqDe(m,"a"), b=eqDe(m,"b"); if(!a||!b) return;
    var gagn=r.sa>r.sb?a:b, perd=r.sa>r.sb?b:a;
    [[base,gagn],[base+1,perd]].forEach(function(x){ if(!vus[x[0]]){ vus[x[0]]=1; out.push({rang:x[0],id:x[1]}); } });
  });
  return out.sort(function(x,y){ return x.rang-y.rang; });
}
// Tous les matchs de la catégorie sont clôturés ? (cat vide = tout le tournoi). (Recopiée dans tournoi/index.html.)
function trnCatTerminee(matchs,res,cat){
  var ms=(matchs||[]).filter(function(m){ return !cat||m.cat===cat; });
  return ms.length>0&&ms.every(function(m){ var r=(res||{})[m.id]; return r&&r.statut==="termine"; });
}
// Équipes des phases finales, dès qu'on les connaît (poule finie, match précédent clôturé).
function trnResoudre(matchs,poules,res){
  var rangs={}, connus={};
  Object.keys(poules||{}).forEach(function(cat){
    (poules[cat]||[]).forEach(function(po){
      var ms=matchs.filter(function(m){ return m.cat===cat&&m.phase==="poule"&&m.poule===po.nom; });
      var fini=ms.length&&ms.every(function(m){ var r=res[m.id]; return r&&r.statut==="termine"; });
      if(fini) rangs[cat+"|"+po.nom]=trnClassement(po.equipes,ms,res).map(function(x){ return x.id; });
    });
  });
  function eq(m,cote){ var r=connus[m.id]; return (r&&r[cote])||m[cote]||null; }
  function ref(m,r){
    if(!r) return null;
    if(r.r==="rang"){ var l=rangs[m.cat+"|"+r.poule]; return l?(l[r.rang-1]||null):null; }
    var x=matchs.filter(function(z){ return z.id===r.match; })[0], rr=x&&res[x.id];
    if(!x||!rr||rr.statut!=="termine"||rr.sa===rr.sb) return null;
    var a=eq(x,"a"), b=eq(x,"b"); if(!a||!b) return null;
    var gagnant=rr.sa>rr.sb?a:b, perdant=rr.sa>rr.sb?b:a;
    return r.r==="vainq"?gagnant:perdant;
  }
  for(var tour=0;tour<4;tour++){
    matchs.forEach(function(m){
      if(m.phase!=="finale") return;
      var a=m.a||ref(m,m.aRef), b=m.b||ref(m,m.bRef);
      if(a||b) connus[m.id]={a:a||null,b:b||null};
    });
  }
  return connus;
}

// Équipes absentes (forfait général) : tout match non clôturé où elles jouent
// compte comme un forfait 20-0, y compris les phases finales dès que l'équipe
// y est qualifiée. Calcul « virtuel » : la page publique et le classement sont
// justes même si personne n'a encore enregistré le forfait. (Recopié dans tournoi/index.html.)
function trnAppliquerAbsentes(matchs,poules,res,absentes){
  var abs={}; (absentes||[]).forEach(function(id){ abs[id]=1; });
  var r=Object.assign({},res||{}), resolus=trnResoudre(matchs,poules,r);
  if(!Object.keys(abs).length) return {res:r,resolus:resolus};
  for(var tour=0;tour<6;tour++){
    var change=false;
    matchs.forEach(function(m){
      var x=r[m.id]; if(x&&x.statut==="termine") return;
      var a=(resolus[m.id]&&resolus[m.id].a)||m.a, b=(resolus[m.id]&&resolus[m.id].b)||m.b;
      if(!(a&&abs[a])&&!(b&&abs[b])) return;
      var fa=!!(a&&abs[a]);
      r[m.id]={sa:fa?0:20,sb:fa?20:0,statut:"termine",forfait:fa?"a":"b",auto:true}; change=true;
    });
    if(!change) break;
    resolus=trnResoudre(matchs,poules,r);
  }
  return {res:r,resolus:resolus};
}
function trnAbsentes(e){ return ((e&&e.trn&&e.trn.absentes)||[]).slice(); }
// ── Présence confirmée par le coach (1.95.0) ──────────────────────────
// Équipes à mettre absentes : heure limite passée (et la confirmation activée avant elle), ni confirmées (presents) ni déjà absentes.
// Pure : testée dans tests/metier/tournoi.test.js.
function trnArriveeManquantes(equipes,presents,absentes,limiteMs,now,armeLe){
  if(!(limiteMs>0)||!(now>limiteMs)||!(armeLe>0)||armeLe>=limiteMs) return [];
  var pr=presents||{}, ab={}; (absentes||[]).forEach(function(id){ ab[id]=1; });
  return (equipes||[]).filter(function(q){ return q&&q.id&&!pr[q.id]&&!ab[q.id]; }).map(function(q){ return q.id; });
}
// Les confirmations des coachs (trn_equipes.presente, posées par la fonction trnPublic) arrivent dans e.trn.presents.
function trnArriveeFusion(equipes,presents,docs){
  var out=Object.assign({},presents||{}), change=false;
  (equipes||[]).forEach(function(q){
    var d=q&&q.code&&docs[q.code]; if(!d||!d.presente||out[q.id]) return;
    out[q.id]=Number(d.presenteLe)||Date.now(); change=true;
  });
  return change?out:null;
}


// ── Staff : préparer les codes de table de marque ─────────────────────
function trnListerCodes(eid){
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"trn_matchs"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("eventId","==",String(eid)))).then(function(snap){
    var l=[]; snap.forEach(function(d){ var x=d.data(); x._code=d.id; l.push(x); }); return l;
  });
}
function trnNomMatch(c,m,cote,resolus){
  var id=(resolus&&resolus[m.id]&&resolus[m.id][cote])||m[cote];
  if(id) return trnNom(c,id);
  var labels={}; c.matchs.forEach(function(x){ labels[x.id]=x.label; });
  return trnRefTxt(m[cote==="a"?"aRef":"bRef"],labels);
}
// Crée un code par match (une seule fois), met à jour horaires et noms, retire les
// matchs disparus du planning s'ils n'ont pas encore de score.
// Joueurs (numéro + prénom) d'une équipe du match, pour la table de marque.
function trnJoueursMatch(c,m,cote,resolus){
  var id=(resolus&&resolus[m.id]&&resolus[m.id][cote])||m[cote];
  var q=id&&c.equipes.filter(function(x){ return x.id===id; })[0];
  return ((q&&q.joueurs)||[]).map(function(j){ return {n:String(j.n||""),p:String(j.p||"")}; }).slice(0,15);
}
function trnPreparerCodes(eid,resolus){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return Promise.reject({code:"introuvable"});
  var c=trnCfg(e);
  return trnListerCodes(eid).then(function(exist){
    var parMatch={}; exist.forEach(function(x){ parMatch[x.matchId]=x; });
    var ops=[];
    c.matchs.forEach(function(m){
      var info={cat:m.cat,phase:m.phase||"",label:m.label,terrain:m.terrain,debut:m.debut,nomA:trnNomMatch(c,m,"a",resolus).slice(0,60),nomB:trnNomMatch(c,m,"b",resolus).slice(0,60),
        joueursA:trnJoueursMatch(c,m,"a",resolus),joueursB:trnJoueursMatch(c,m,"b",resolus),fautesMax:trnConfCat(c,m.cat).fautes,duree:trnConfCat(c,m.cat).dureePer,periodes:trnConfCat(c,m.cat).periodes,pausePer:trnConfCat(c,m.cat).pausePer};
      var x=parMatch[m.id];
      if(!x){ var code=trnCodeMatch(); ops.push(["set",code,Object.assign({clubId:window.CURRENT_CLUB_ID,eventId:String(eid),matchId:m.id,sa:0,sb:0,statut:"prevu",creeLe:Date.now()},info)]); }
      else if(Object.keys(info).some(function(k){ return JSON.stringify(x[k]==null?null:x[k])!==JSON.stringify(info[k]); })) ops.push(["update",x._code,info]);
    });
    var ids={}; c.matchs.forEach(function(m){ ids[m.id]=1; });
    exist.forEach(function(x){ if(!ids[x.matchId]&&x.statut==="prevu") ops.push(["delete",x._code]); });
    if(!ops.length) return exist;
    // Lots de 400 écritures au plus (limite Firestore : 500 par lot).
    var lots=[]; for(var i=0;i<ops.length;i+=400) lots.push(ops.slice(i,i+400));
    return lots.reduce(function(p,lot){ return p.then(function(){
      var bb=window.fbWriteBatch();
      lot.forEach(function(o){ var ref=window.fbDoc(window.fbDb,"trn_matchs",o[1]); if(o[0]==="set") bb.set(ref,o[2]); else if(o[0]==="update") bb.update(ref,o[2]); else bb.delete(ref); });
      return bb.commit();
    }); },Promise.resolve()).then(function(){ return trnListerCodes(eid); });
  });
}

// ── Staff : onglet « Jour J » (dans la fenêtre Tournoi) ────────────────
function trnJourJ(zone,eid,refaire){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var c=trnCfg(e);
  if(!c.matchs.length){ var v=document.createElement("div"); v.style.cssText="font-size:12.5px;color:var(--mut);line-height:1.5"; v.textContent="Générez d'abord le planning (onglet Planning)."; zone.appendChild(v); return; }
  var aide=document.createElement("div"); aide.style.cssText="font-size:12px;color:var(--txt2);line-height:1.5;margin-bottom:8px";
  aide.textContent="Chaque match a son code. La table de marque ouvre le lien « Table de marque », tape le code du match et le PIN de la table (ci-dessous, à donner de vive voix), saisit le score, puis retape le code pour clôturer. Les matchs clôturés s'affichent tout seuls sur la page publique (scores, classements, équipes qualifiées). Gardez cet écran ouvert si vous voulez aussi les scores en cours et le nom des équipes qualifiées chez la table de marque.";
  zone.appendChild(aide);
  // Appel / absences / décalage : en haut de l'écran (au-dessus du lien de la table de marque).
  var rowAbs=gmRow(zone); rowAbs.style.marginTop="6px";
  var bAppel=gmBtn("📋 Appel des équipes","soft",function(){ trnAppel(eid,codes,refaire); });
  var bAbs=gmBtn("🚫 Équipe absente ou partie","danger",function(){ trnDeclarerAbsente(eid,codes,rendre); });
  rowAbs.appendChild(bAppel); rowAbs.appendChild(bAbs);
  rowAbs.appendChild(gmBtn("⏱ Décaler les matchs","soft",function(){ trnDecaler(eid,refaire); }));
  rowAbs.appendChild(gmBtn("🎙 Speaker","soft",function(){ trnSpeaker(eid,donnees); }));
  trnMenu(rowAbs,"Plus ▾","Plus d'outils",[
    {label:"📄 Bilan de la journée (PDF)",aide:"Résultats, classements et chiffres de la journée",fn:function(){ trnBilanPdf(eid,donnees); }},
    {label:"Codes à imprimer (PDF)",aide:"Une feuille par terrain, avec le QR code de chaque match",fn:function(){ trnCodesPdf(eid,codes); }}
  ]);
  var row=gmRow(zone); row.style.marginTop="6px";
  var etat=document.createElement("div"); etat.style.cssText="font-size:11.5px;color:var(--mut);margin-top:8px";
  var liste=document.createElement("div");
  // Classement des poules sous les yeux du dirigeant (mêmes calculs que la page publique, absentes comprises).
  var clas=document.createElement("details"); clas.open=true; clas.style.cssText="margin-top:8px";
  var clasT=document.createElement("summary"); clasT.style.cssText="cursor:pointer;font-size:13px;font-weight:800;color:var(--txt);padding:6px 0"; clasT.textContent="Classement des poules";
  var clasZ=document.createElement("div"); clas.appendChild(clasT); clas.appendChild(clasZ);
  // Présence des équipes : le coach confirme son arrivée (fonction trnPublic) ; non confirmée à l'heure limite = absente.
  var presBox=document.createElement("div"); presBox.style.cssText="margin-top:8px;display:none";
  var presEnCours=false;
  function presMaj(maj){ trnSauver(eid,maj,true); return trnPublier(eid).catch(function(){}); }
  function presEcrireDoc(q,v){
    if(!q||!q.code||!window.fbUpdateDoc) return;
    window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_equipes",q.code),v?{presente:true,presenteLe:Date.now()}:{presente:false}).catch(function(){});
  }
  function presRendre(){
    var e2=getEvents().find(function(x){ return x.id===eid; }); if(!e2) return;
    var c2=trnCfg(e2), a=c2.arrivee, lim=trnArriveeLimiteMs(e2,c2);
    if(!a.on||!lim){ presBox.style.display="none"; return; }
    var presents=(e2.trn&&e2.trn.presents)||{}, auto=(e2.trn&&e2.trn.absentesAuto)||{}, abs=trnAbsentes(e2), now=Date.now();
    // Heure limite passée : les équipes non confirmées deviennent absentes (une seule fois, rétablissables).
    var ids=trnArriveeManquantes(c2.equipes,presents,abs,lim,now,a.armeLe);
    if(ids.length&&!presEnCours){
      presEnCours=true;
      var nvAuto=Object.assign({},auto); ids.forEach(function(id){ nvAuto[id]=now; });
      presMaj({absentes:abs.concat(ids.filter(function(id){ return abs.indexOf(id)<0; })),absentesAuto:nvAuto}).then(function(){
        presEnCours=false; showToast("Équipes non confirmées mises absentes : "+ids.length); rendre(); presRendre();
      });
      return;
    }
    presBox.style.display="";
    presBox.innerHTML="";
    var hLim=new Date(lim).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
    var nbOk=c2.equipes.filter(function(q){ return presents[q.id]; }).length;
    var tete=document.createElement("div"); tete.style.cssText="display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap";
    var tt=document.createElement("div"); tt.style.cssText="font-size:13px;font-weight:800;color:var(--txt)";
    tt.textContent="Présence des équipes · "+nbOk+" / "+c2.equipes.length+" confirmées · limite "+hLim;
    tete.appendChild(tt);
    var nonConf=c2.equipes.filter(function(q){ return !presents[q.id]&&abs.indexOf(q.id)<0; });
    if(nonConf.length&&now<lim) tete.appendChild(gmBtn("Relancer les équipes","soft",function(){
      var lien=trnLien(eid);
      gmWhatsApp((e2.titre||"Tournoi")+" : les coachs doivent confirmer l'arrivée de leur équipe avant "+hLim+" (bouton « Nous sommes arrivés » sur le lien de l'équipe), sans quoi elle est retirée du tournoi. "+lien);
    }));
    presBox.appendChild(tete);
    c2.equipes.forEach(function(q){
      var estAbs=abs.indexOf(q.id)>=0, ok=!!presents[q.id], estAuto=!!auto[q.id]&&estAbs;
      var d=document.createElement("div"); d.style.cssText="display:flex;align-items:center;gap:8px;padding:7px 10px;margin-top:5px;border-radius:10px;border:1px solid var(--bdr);background:var(--card)";
      var n=document.createElement("div"); n.style.cssText="flex:1;min-width:0;font-size:13px;font-weight:700;color:var(--txt)"; n.textContent=q.nom+(q.cat?" · "+q.cat:"");
      var st=document.createElement("span"); st.style.cssText="font-size:11px;font-weight:800;white-space:nowrap";
      if(estAbs){ st.style.color="var(--red)"; st.textContent=estAuto?"Absente (non confirmée)":"Absente"; }
      else if(ok){ st.style.color="var(--grn)"; st.textContent="✓ Arrivée "+new Date(presents[q.id]).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}); }
      else { st.style.color="#d97706"; st.textContent="Pas encore confirmée"; }
      d.appendChild(n); d.appendChild(st);
      if(estAuto){
        d.appendChild(gmBtn("Rétablir","soft",function(){
          askConfirm("« "+q.nom+" » est finalement là ? Elle rejoue ; les forfaits déjà enregistrés restent (corrigez les scores un par un si besoin).",{confirmText:"Rétablir"}).then(function(okk){
            if(!okk) return;
            var e3=getEvents().find(function(x){ return x.id===eid; }), p3=Object.assign({},(e3.trn&&e3.trn.presents)||{}), a3=Object.assign({},(e3.trn&&e3.trn.absentesAuto)||{});
            p3[q.id]=Date.now(); delete a3[q.id];
            presMaj({presents:p3,absentesAuto:a3,absentes:trnAbsentes(e3).filter(function(id){ return id!==q.id; })}).then(function(){ presEcrireDoc(q,true); showToast(q.nom+" rejoue"); rendre(); presRendre(); });
          });
        }));
      } else if(!estAbs&&!ok){
        d.appendChild(gmBtn("Présente","soft",function(){
          var e3=getEvents().find(function(x){ return x.id===eid; }), p3=Object.assign({},(e3.trn&&e3.trn.presents)||{}); p3[q.id]=Date.now();
          presMaj({presents:p3}).then(function(){ presEcrireDoc(q,true); presRendre(); });
        }));
      } else if(ok&&!estAbs){
        d.appendChild(gmBtn("Annuler","ghost",function(){
          var e3=getEvents().find(function(x){ return x.id===eid; }), p3=Object.assign({},(e3.trn&&e3.trn.presents)||{}); delete p3[q.id];
          presMaj({presents:p3}).then(function(){ presEcrireDoc(q,false); presRendre(); });
        }));
      }
      presBox.appendChild(d);
    });
  }
  // Confirmations reçues des coachs (trn_equipes.presente) : recopiées dans e.trn.presents.
  if(window.fbOnSnapshot){
    try{
      var unPres=window.fbOnSnapshot(window.fbQuery(window.fbCollection(window.fbDb,"trn_equipes"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("eventId","==",String(eid))),function(sn){
        if(!document.body.contains(zone)){ unPres(); return; }
        var docs={}; sn.forEach(function(d){ docs[d.id]=d.data(); });
        var e2=getEvents().find(function(x){ return x.id===eid; }); if(!e2) return;
        var nv=trnArriveeFusion(trnCfg(e2).equipes,(e2.trn&&e2.trn.presents)||{},docs);
        if(nv) trnSauver(eid,{presents:nv},true);
        presRendre();
      },function(){});
    }catch(err){}
  }
  var presTimer=setInterval(function(){ if(!document.body.contains(zone)){ clearInterval(presTimer); return; } presRendre(); },20000);
  zone.appendChild(presBox); presRendre();
  zone.appendChild(etat); zone.appendChild(clas); zone.appendChild(liste);
  var codes=[], unsub=null, pousse=null, dernier="";
  row.appendChild(gmBtn("Table de marque : lien + QR","primary",function(){ trnPartagerMarque(); }));
  // PIN de la table : à donner de vive voix aux bénévoles, jamais imprimé. « Changer » coupe les téléphones déjà ouverts.
  var pinBox=document.createElement("div"); pinBox.style.cssText="margin-top:8px;padding:10px 12px;border-radius:var(--rs);background:color-mix(in srgb, var(--dkg) 8%, var(--card));border:1px solid var(--bdr)";
  pinBox.innerHTML='<label style="display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;color:var(--txt);cursor:pointer"><input type="checkbox" id="trn-pin-on" style="width:18px;height:18px"> Exiger un PIN à la table de marque</label>'+
    '<div style="font-size:11.5px;color:var(--mut);margin:4px 0 0 28px">Désactivé : seul le code du match est demandé. Activé : les bénévoles tapent aussi un PIN que vous leur donnez de vive voix.</div>'+
    '<div id="trn-pin-zone" style="display:none;margin:10px 0 0 28px;align-items:center;gap:10px;flex-wrap:wrap"><div style="flex:1;min-width:140px"><div style="font-size:11px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:var(--mut)">PIN de la table</div><div id="trn-pin" style="font-family:monospace;font-size:26px;font-weight:900;letter-spacing:6px;color:var(--txt)">····</div></div></div>';
  var bPin=gmBtn("Changer le PIN","soft",function(){
    askConfirm("Un nouveau PIN coupe les téléphones déjà ouverts à la table de marque : il faudra leur donner le nouveau.",{title:"Changer le PIN ?",confirmText:"Changer"}).then(function(ok){
      if(!ok) return; trnPinChanger(eid).then(function(p){ var x=document.getElementById("trn-pin"); if(x) x.textContent=p; showToast("Nouveau PIN : "+p); }).catch(function(){ askAlert("Changement impossible (connexion ?)."); });
    });
  });
  bPin.style.flex="0 0 auto"; pinBox.querySelector("#trn-pin-zone").appendChild(bPin); zone.insertBefore(pinBox,etat);
  function pinAfficher(st){ var cb=document.getElementById("trn-pin-on"), z=document.getElementById("trn-pin-zone"), x=document.getElementById("trn-pin"); if(!cb) return; cb.checked=!!st.actif; z.style.display=st.actif?"flex":"none"; if(x&&st.pin) x.textContent=st.pin; }
  trnPinEtat(eid).then(pinAfficher).catch(function(){});
  document.getElementById("trn-pin-on").addEventListener("change",function(){ var on=this.checked, cb=this; trnPinRegler(eid,on).then(pinAfficher).catch(function(){ cb.checked=!on; askAlert("Changement impossible (connexion ?)."); }); });
  var ecrits={};
  function res(){ var r={}; codes.forEach(function(x){ r[x.matchId]={sa:x.sa||0,sb:x.sb||0,statut:x.statut,forfait:x.forfait||""}; if(x.stats) r[x.matchId].stats=x.stats; }); return r; }
  var verrouille=false, donneesJJ=null;
  function donnees(){ return donneesJJ; }
  function rendre(){
    var e2=getEvents().find(function(x){ return x.id===eid; })||e, cc=trnCfg(e2), abs=trnAbsentes(e2);
    TRN_REGLE=cc.points||null;
    var ap=trnAppliquerAbsentes(cc.matchs,(e2.trn&&e2.trn.poules)||{},res(),abs), r=ap.res, resolus=ap.resolus;
    donneesJJ={c:Object.assign({},cc,{poules:(e2.trn&&e2.trn.poules)||{}}),res:r,resolus:resolus,e:e2};
    var commence=codes.some(function(x){ return x.statut!=="prevu"; });
    bAppel.style.display=(commence||(e2.trn&&e2.trn.appelFait))?"none":""; bAbs.style.display=commence?"":"none";
    if(commence&&!verrouille&&typeof trnVerrouillerJoueurs==="function"){ verrouille=true; trnVerrouillerJoueurs(eid); }
    // Forfaits des absentes pas encore enregistrés (ex. finale où l'équipe vient de se qualifier).
    codes.forEach(function(x){
      var v=r[x.matchId]; if(!v||!v.auto||x.statut==="termine"||ecrits[x._code]) return;
      ecrits[x._code]=1;
      window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_matchs",x._code),{sa:v.sa,sb:v.sb,statut:"termine",forfait:v.forfait,clotureLe:Date.now()})
        .then(function(){ trnLiveEcrire(x,v.sa,v.sb,{forfait:v.forfait}); }).catch(function(){ delete ecrits[x._code]; });
    });
    var parM={}; codes.forEach(function(x){ parM[x.matchId]=x; });
    var nbT=codes.filter(function(x){ return x.statut==="termine"; }).length, nbE=codes.filter(function(x){ return x.statut==="encours"; }).length;
    etat.textContent=codes.length?(nbT+" match"+(nbT>1?"s":"")+" terminé"+(nbT>1?"s":"")+" · "+nbE+" en cours · "+(codes.length-nbT-nbE)+" à venir"):"Codes en préparation…";
    // Dernier décalage automatique (posé par le serveur, functions/trn-retard.js).
    var rt=e2.trn&&e2.trn.retard;
    if(rt&&rt.min&&Date.now()-Number(rt.le)<3*3600*1000){
      var rtD=document.createElement("div"); rtD.style.cssText="margin-top:4px;font-weight:800;color:#d97706";
      rtD.textContent="⏱ Suite décalée automatiquement de "+rt.min+" min à "+new Date(Number(rt.le)).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
      etat.appendChild(rtD);
    }
    liste.innerHTML="";
    clasZ.innerHTML="";
    try{
      var c3=Object.assign({},cc,{resultats:r}), pCl=(e2.trn&&e2.trn.poules)||{};
      Object.keys(pCl).forEach(function(cat){
        var ps=pCl[cat]||[]; if(!ps.length) return;
        var msCat=cc.matchs.filter(function(m){ return m.cat===cat; });
        gmSection(clasZ,cat);
        var gg=document.createElement("div"); gg.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px";
        ps.forEach(function(po){ var card=gmCard(); card.style.margin="0"; card.style.padding="10px 12px"; card.innerHTML=trnClassementHtml(c3,po,msCat); gg.appendChild(card); });
        clasZ.appendChild(gg);
      });
    }catch(err){}
    cc.matchs.forEach(function(m){
      var x=parM[m.id]; if(!x) return;
      var d=document.createElement("div");
      var coul=x.statut==="termine"?"var(--grn)":x.statut==="encours"?"#d97706":"var(--bdr)";
      // Filles / garçons : un petit point rose ou bleu devant le match (discret, demande d'Ahmed).
      d.style.cssText="background:var(--card);border:1px solid var(--bdr);border-left:4px solid "+coul+";border-radius:10px;padding:8px 10px;margin-top:6px";
      var nA=trnNomMatch(cc,m,"a",resolus), nB=trnNomMatch(cc,m,"b",resolus);
      d.innerHTML='<div style="display:flex;justify-content:space-between;gap:8px;align-items:center"><div style="min-width:0"><div style="font-size:10.5px;font-weight:800;color:var(--mut);text-transform:uppercase">'+authEsc(m.debut+" · "+trnTerrainTxt(cc.typesTerrains,m.terrain,true)+" · "+m.cat+" · "+m.label)+'</div>'+
        // Même style qu'avant : une ligne par équipe, son score en face (demande d'Ahmed).
        (x.statut==="prevu"
          ?'<div style="font-size:14px;font-weight:800;color:var(--txt);display:flex;align-items:center;gap:8px;flex-wrap:wrap;margin-top:2px">'+trnGenrePoint(m.cat)+'<span>'+authEsc(nA)+'</span><span style="font-size:14px;line-height:1;font-weight:900;color:var(--mut)">vs</span><span>'+authEsc(nB)+'</span>'
          :'<div class="jj-sc" style="font-size:14px;font-weight:800;color:var(--txt);display:grid;grid-template-columns:minmax(0,max-content) max-content;column-gap:12px;row-gap:4px;align-items:center;margin-top:2px">'+
            [[nA,x.sa,trnGenrePoint(m.cat)],[nB,x.sb,""]].map(function(l){
              // Score gros : on le lit de loin, sur le bord du terrain.
              return '<div style="display:flex;align-items:center;gap:8px;min-width:0">'+l[2]+'<span style="min-width:0;overflow-wrap:anywhere">'+authEsc(l[0])+'</span></div>'+
                '<span style="font-size:24px;line-height:1;font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:1px;text-align:right;color:'+(x.statut==="encours"?"#d97706":"var(--txt)")+'">'+(Number(l[1])||0)+'</span>';
            }).join(""))+
          (x.forfait?' <span style="color:var(--red);font-size:11px">(forfait '+authEsc(x.forfait==="a"?nA:nB)+')</span>':'')+'</div></div>'+
        '<div style="text-align:right;flex-shrink:0"><div style="font-family:monospace;font-size:15px;font-weight:900;letter-spacing:1.5px;color:var(--dkg)">'+authEsc(x._code)+'</div>'+
        '<div style="font-size:10.5px;font-weight:800;color:'+coul+'">'+(x.statut==="termine"?"Clôturé":x.statut==="encours"?"En cours":"À venir")+'</div></div></div>';
      var act=document.createElement("div"); act.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin-top:6px";
      act.appendChild(gmBtn("Corriger le score","ghost",function(){ trnCorriger(x,nA,nB); }));
      if(m.phase==="finale"&&x.statut==="prevu"&&typeof trnFinalesChoisir==="function") act.appendChild(gmBtn(trnFinalesManuel(m)?"✋ Équipes choisies à la main":"Changer les équipes","soft",function(){ trnFinalesChoisir(eid,m.id,donnees(),function(){ return codes; },function(){ if(document.body.contains(zone)) rendre(); }); }));
      if(x.statut==="termine") act.appendChild(gmBtn("Rouvrir","ghost",function(){ window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_matchs",x._code),{statut:"encours",forfait:null}).then(function(){ trnLiveRetirer(x); }).catch(erreur); }));
      act.appendChild(gmBtn("Forfait…","danger",function(){ trnForfait(x,nA,nB); }));
      d.appendChild(act); liste.appendChild(d);
    });
    // Recopie sur la page publique (au plus toutes les 2 s, seulement si quelque chose a changé).
    var cle=JSON.stringify([r,resolus]);
    if(cle!==dernier){
      dernier=cle; clearTimeout(pousse);
      pousse=setTimeout(function(){
        var maj={resultats:r,resolus:resolus,resultatsLe:Date.now()};
        window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_pages",trnPageId(eid)),maj).catch(function(){
          return trnPublier(eid).then(function(){ return window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_pages",trnPageId(eid)),maj); });
        }).catch(function(){});
        // Équipes qualifiées connues : leur nom s'affiche aussi chez la table de marque.
        trnPreparerCodes(eid,resolus).catch(function(){});
      },2000);
    }
  }
  function erreur(err){ askAlert("Action impossible ("+((err&&err.code)||"réseau")+"). Réessayez."); }
  (typeof trnSyncJoueurs==="function"?trnSyncJoueurs(eid):Promise.resolve()).then(function(){ return trnPreparerCodes(eid,null); }).then(function(l){
    codes=l; rendre();
    if(!window.fbOnSnapshot) return;
    unsub=window.fbOnSnapshot(window.fbQuery(window.fbCollection(window.fbDb,"trn_matchs"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("eventId","==",String(eid))),function(snap){
      if(!document.body.contains(zone)){ if(unsub) unsub(); return; }
      var l2=[]; snap.forEach(function(d){ var x=d.data(); x._code=d.id; l2.push(x); }); codes=l2; rendre();
    },function(){});
  }).catch(function(err){ etat.textContent="Préparation des codes impossible ("+((err&&err.code)||"réseau")+")."; });
}
// ── Appel avant le premier match : les absentes sont retirées, le planning est refait ──
function trnAppel(eid,codes,refaire){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  if((codes||[]).some(function(x){ return x.statut!=="prevu"; })) return askAlert("Le tournoi a commencé : utilisez « Équipe absente ou partie ».");
  var c=trnCfg(e), s=gmSheet("Appel des équipes");
  var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  t.textContent="Décochez les équipes qui ne sont pas venues. Elles seront retirées et le planning refait avec les équipes présentes (nouveaux codes de table de marque).";
  s.body.appendChild(t);
  var coches=[];
  trnCatsDe(c.equipes).forEach(function(cat){
    gmSection(s.body,cat);
    c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===cat; }).forEach(function(q){
      var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;padding:10px 12px;margin-bottom:6px;border-radius:10px;border:1px solid var(--bdr);background:var(--card);font-size:14px;font-weight:700;color:var(--txt);cursor:pointer";
      var i=document.createElement("input"); i.type="checkbox"; i.checked=true; i.style.cssText="width:20px;height:20px";
      var n=document.createElement("span"); n.style.flex="1"; n.textContent=q.nom;
      var st=document.createElement("span"); st.style.cssText="font-size:11px;font-weight:800";
      function maj(){ st.textContent=i.checked?"Présente":"Absente"; st.style.color=i.checked?"var(--grn)":"var(--red)"; l.style.opacity=i.checked?"1":".65"; }
      i.addEventListener("change",maj); maj();
      l.appendChild(i); l.appendChild(n); l.appendChild(st); s.body.appendChild(l);
      coches.push({q:q,i:i});
    });
  });
  gmRow(s.body).appendChild(gmBtn("Valider l'appel","primary",function(){
    var absentes=coches.filter(function(o){ return !o.i.checked; }).map(function(o){ return o.q; });
    if(!absentes.length){ trnSauver(eid,{appelFait:Date.now()},true); s.modal.remove(); showToast("Toutes les équipes sont là"); if(typeof refaire==="function") refaire(); return; }
    var restantes=c.equipes.filter(function(q){ return absentes.indexOf(q)<0; });
    var seules=trnCatsDe(c.equipes).filter(function(k){ return restantes.filter(function(q){ return (q.cat||"Sans catégorie")===k; }).length===1; });
    askConfirm(absentes.length+" équipe"+(absentes.length>1?"s absentes":" absente")+" : "+absentes.map(function(q){ return q.nom; }).join(", ")+". Le planning est refait et les codes de table de marque changent (réimprimez la feuille des codes)."+
      (seules.length?" Attention : il ne reste qu'une équipe en "+seules.join(", ")+", sa catégorie n'aura pas de match.":""),{confirmText:"Refaire le planning"}).then(function(ok){
      if(!ok) return;
      var c2=Object.assign({},c,{equipes:restantes}), g=trnGenerer(c2);
      trnSauver(eid,Object.assign(trnPlanMaj(eid,c2,g),{equipes:restantes,absentesAppel:(e.trn.absentesAppel||[]).concat(absentes.map(function(q){ return {id:q.id,nom:q.nom,cat:q.cat||""}; })),appelFait:Date.now()}),true);
      s.modal.remove();
      // Anciens codes supprimés (aucun match n'a commencé), puis nouveaux codes et page publique.
      trnListerCodes(eid).then(function(exist){
        var bb=window.fbWriteBatch(); exist.forEach(function(x){ bb.delete(window.fbDoc(window.fbDb,"trn_matchs",x._code)); });
        return exist.length?bb.commit():null;
      }).then(function(){ return trnPreparerCodes(eid,null); }).then(function(){ return trnPublier(eid); }).then(function(){
        showToast("Planning refait : "+g.matchs.length+" matchs, fin vers "+g.finReelle);
        if(g.hors) askAlert(g.hors+" match"+(g.hors>1?"s finissent":" finit")+" après "+c.fin+" (fin réelle : "+g.finReelle+").");
        if(typeof refaire==="function") refaire();
      }).catch(function(err){ askAlert("Planning refait, mais les codes n'ont pas pu être mis à jour ("+((err&&err.code)||"réseau")+"). Rouvrez l'onglet Jour J."); if(typeof refaire==="function") refaire(); });
    });
  }));
}
// ── Tournoi commencé : forfait général d'une équipe (ses matchs restants perdus 20-0) ──
function trnDeclarerAbsente(eid,codes,apres){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var c=trnCfg(e), abs=trnAbsentes(e), s=gmSheet("Équipe absente ou partie");
  var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  t.textContent="Les matchs déjà joués restent. Tous ses matchs restants (phases finales comprises) sont perdus par forfait 20-0 : 0 point au classement, l'adversaire gagne.";
  s.body.appendChild(t);
  trnCatsDe(c.equipes).forEach(function(cat){
    gmSection(s.body,cat);
    c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===cat; }).forEach(function(q){
      var d=document.createElement("div"); d.style.cssText="display:flex;align-items:center;gap:8px;padding:8px 10px;margin-bottom:6px;border-radius:10px;border:1px solid var(--bdr);background:var(--card)";
      var n=document.createElement("div"); n.style.cssText="flex:1;min-width:0;font-size:14px;font-weight:700;color:var(--txt)"; n.textContent=q.nom;
      d.appendChild(n);
      if(abs.indexOf(q.id)>=0){
        var tag=document.createElement("span"); tag.style.cssText="font-size:11px;font-weight:800;color:var(--red)"; tag.textContent="Absente";
        d.appendChild(tag);
        d.appendChild(gmBtn("Annuler","ghost",function(){
          askConfirm("« "+q.nom+" » est revenue ? Les forfaits déjà enregistrés restent : corrigez les scores un par un si besoin.",{confirmText:"Elle rejoue"}).then(function(ok){
            if(!ok) return; trnSauver(eid,{absentes:trnAbsentes(getEvents().find(function(x){ return x.id===eid; })).filter(function(id){ return id!==q.id; })},true);
            trnPublier(eid).catch(function(){}); s.modal.remove(); showToast(q.nom+" rejoue"); if(typeof apres==="function") apres();
          });
        }));
      } else {
        d.appendChild(gmBtn("Absente","danger",function(){
          askConfirm("Forfait général de « "+q.nom+" » : tous ses matchs restants sont perdus 20-0.",{danger:true,confirmText:"Déclarer forfait"}).then(function(ok){
            if(!ok) return;
            var e2=getEvents().find(function(x){ return x.id===eid; });
            trnSauver(eid,{absentes:trnAbsentes(e2).concat([q.id])},true);
            trnPublier(eid).catch(function(){});
            s.modal.remove(); showToast("Forfait général : "+q.nom); if(typeof apres==="function") apres();
            // Les forfaits des matchs déjà connus sont enregistrés par l'écran Jour J (resynchro).
          });
        }));
      }
      s.body.appendChild(d);
    });
  });
}
function trnCorriger(x,nA,nB){
  var s=gmSheet("Score · "+x.label), g=document.createElement("div"); g.style.cssText="display:grid;grid-template-columns:1fr 1fr;gap:8px";
  function champ(n,v){ var w=document.createElement("div"); w.className="form-group"; w.innerHTML='<label class="form-label">'+authEsc(n)+'</label>'; var i=document.createElement("input"); i.type="number"; i.min=0; i.max=250; i.className="form-input"; i.value=v; w.appendChild(i); g.appendChild(w); return i; }
  var a=champ(nA,x.sa||0), b=champ(nB,x.sb||0); s.body.appendChild(g);
  gmRow(s.body).appendChild(gmBtn("Enregistrer et clôturer","primary",function(){
    var sa=Math.max(0,Math.min(250,parseInt(a.value,10)||0)), sb=Math.max(0,Math.min(250,parseInt(b.value,10)||0));
    if(sa===sb) return askAlert("Pas de match nul au basket : vérifiez le score.");
    window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_matchs",x._code),{sa:sa,sb:sb,statut:"termine",forfait:null,clotureLe:Date.now()}).then(function(){ s.modal.remove(); trnLiveEcrire(x,sa,sb); }).catch(function(err){ askAlert("Enregistrement impossible ("+((err&&err.code)||"réseau")+")."); });
  }));
  if(x.statut!=="prevu") gmRow(s.body).appendChild(gmBtn("Remettre à zéro (match à venir)","danger",function(){
    askConfirm("Effacer le score et remettre ce match « À venir » ?").then(function(ok){
      if(!ok) return;
      window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_matchs",x._code),{sa:0,sb:0,statut:"prevu",forfait:null,clotureLe:null}).then(function(){ s.modal.remove(); trnLiveRetirer(x); }).catch(function(err){ askAlert("Remise à zéro impossible ("+((err&&err.code)||"réseau")+")."); });
    });
  }));
}
function trnForfait(x,nA,nB){
  var s=gmSheet("Forfait · "+x.label);
  var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);margin-bottom:8px;line-height:1.45"; t.textContent="L'équipe qui déclare forfait perd 20 à 0 et marque 0 point au classement.";
  s.body.appendChild(t);
  var row=gmRow(s.body);
  [["a",nA],["b",nB]].forEach(function(o){
    row.appendChild(gmBtn("Forfait de "+o[1],"danger",function(){
      var maj=o[0]==="a"?{sa:0,sb:20}:{sa:20,sb:0};
      window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_matchs",x._code),Object.assign(maj,{statut:"termine",forfait:o[0],clotureLe:Date.now()})).then(function(){ s.modal.remove(); trnLiveEcrire(x,maj.sa,maj.sb,{forfait:o[0]}); }).catch(function(err){ askAlert("Enregistrement impossible ("+((err&&err.code)||"réseau")+")."); });
    }));
  });
}
function trnPartagerMarque(){
  var s=gmSheet("Table de marque");
  var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  t.textContent="Le bénévole ouvre ce lien sur le téléphone ou la tablette de la table, sans compte, tape le code du match (sur la feuille des codes), puis le PIN de la table que vous lui donnez de vive voix (onglet Jour J).";
  var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
  var box=document.createElement("div"); box.style.cssText="background:var(--card);border:1.5px dashed var(--bdr);border-radius:var(--rs);padding:12px;font-size:12px;word-break:break-all;color:var(--txt);font-family:monospace"; box.textContent=TRN_MARQUE_URL;
  s.body.appendChild(t); s.body.appendChild(qr); s.body.appendChild(box);
  if(typeof QRCode!=="undefined"){ try{ new QRCode(qr,{text:TRN_MARQUE_URL,width:180,height:180,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(err){} } else qr.style.display="none";
  gmRow(s.body).appendChild(gmBtn("Copier le lien","soft",function(){ copyToClipboard(TRN_MARQUE_URL); }));
}
// Feuille des codes : une page par terrain, à poser sur la table de marque.
function trnCodesPdf(eid,codes){
  if(typeof window.jspdf==="undefined") return askAlert("Chargement du générateur PDF, réessayez dans quelques secondes");
  if(!codes.length) return askAlert("Codes en préparation : réessayez dans un instant.");
  var e=getEvents().find(function(x){ return x.id===eid; })||{}, c=trnCfg(e), parM={};
  codes.forEach(function(x){ parM[x.matchId]=x; });
  var doc=new window.jspdf.jsPDF(), rgb=clubPdfRgb(), premier=true;
  for(var t=1;t<=c.terrains;t++){
    var ms=c.matchs.filter(function(m){ return m.terrain===t&&parM[m.id]; }); if(!ms.length) continue;
    if(!premier) doc.addPage(); premier=false;
    var y=18;
    doc.setFont("helvetica","bold"); doc.setFontSize(16); doc.setTextColor.apply(doc,rgb); doc.text((e.titre||"Tournoi")+" - "+trnTerrainTxt(trnCfg(e).typesTerrains,t),14,y); y+=7;
    doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(110,110,110);
    doc.text("Table de marque : "+TRN_MARQUE_URL.replace("https://","")+" + code du match (ou son QR code), puis le PIN de la table donné de vive voix",14,y); y+=10;
    ms.forEach(function(m){
      if(y>258){ doc.addPage(); y=28; }
      var x=parM[m.id];
      doc.setFont("helvetica","bold"); doc.setFontSize(11); doc.setTextColor(20,20,20); doc.text(m.debut,14,y);
      doc.setFont("helvetica","normal"); doc.setFontSize(8.5); doc.setTextColor(110,110,110); doc.text(m.cat+" - "+m.label,32,y-3.5);
      doc.setFont("helvetica","bold"); doc.setFontSize(10.5); doc.setTextColor(20,20,20); doc.text(doc.splitTextToSize((x.nomA||"")+"  -  "+(x.nomB||""),110)[0],32,y+1);
      doc.setFont("courier","bold"); doc.setFontSize(16); doc.setTextColor.apply(doc,rgb); doc.text(x._code,196,y,{align:"right"});
      // QR code du match sous le code : il ouvre ce match à la table de marque (le PIN reste demandé).
      var q=(typeof afQr==="function")?afQr(TRN_MARQUE_URL+"="+x._code):null, src=q&&(q.toDataURL?q.toDataURL("image/png"):q.src);
      if(src){ try{ doc.addImage(src,"PNG",176,y+2,20,20,"qr"+x._code,"FAST"); }catch(err){} }
      doc.setDrawColor(220,220,220); doc.line(14,y+25,196,y+25);
      y+=32;
    });
  }
  doc.save(clubSlug()+"_tournoi_codes_table.pdf");
}

// ── Table de marque (page publique, sans compte) : ?marque ─────────────
function showMarque(code){
  if(typeof gmModePublic==="function") gmModePublic(true);
  stack=["marque"]; showScr("marque");
  var el=document.getElementById("marque-content"); if(!el) return;
  try{ document.title="Table de marque"; }catch(e){}
  trnMarqueStyle();
  function saisieCode(msg){
    el.innerHTML='<div style="max-width:420px;margin:0 auto;padding:40px 20px;text-align:center">'+
      '<div style="font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:var(--mut)">Table de marque</div>'+
      '<div style="font-size:24px;font-weight:900;color:var(--txt);margin:6px 0 18px">Code du match</div>'+
      '<input id="mq-code" autocomplete="off" autocapitalize="characters" maxlength="8" placeholder="" style="width:100%;box-sizing:border-box;text-align:center;font-family:monospace;font-size:28px;font-weight:900;letter-spacing:6px;padding:14px;border-radius:14px;border:2px solid var(--bdr);background:var(--card);color:var(--txt)">'+
      (msg?'<div style="color:var(--red);font-size:13px;font-weight:700;margin-top:10px">'+authEsc(msg)+'</div>':'')+
      '<button id="mq-go" style="width:100%;margin-top:14px;padding:15px;border-radius:14px;border:none;background:var(--dkg);color:#fff;font-size:16px;font-weight:900;cursor:pointer">Ouvrir le match</button>'+
      '<button id="mq-scan" style="width:100%;margin-top:10px;padding:14px;border-radius:14px;border:1.5px solid var(--dkg);background:transparent;color:var(--dkg);font-size:15px;font-weight:800;cursor:pointer">📷 Scanner le QR code du match</button></div>';
    var i=document.getElementById("mq-code"); i.focus();
    function go(){ var k=trnCodeNet(i.value); if(k.length!==6) return saisieCode("Le code fait 6 caractères."); ouvrir(k); }
    document.getElementById("mq-go").addEventListener("click",go);
    document.getElementById("mq-scan").addEventListener("click",function(){ trnScannerMarque(function(k){ ouvrir(k); }); });
    i.addEventListener("keydown",function(ev){ if(ev.key==="Enter") go(); });
  }
  // PIN de la table : demandé une fois, gardé sur ce téléphone (redemandé s'il a changé).
  function saisiePin(k,msg){
    el.innerHTML='<div style="max-width:420px;margin:0 auto;padding:40px 20px;text-align:center">'+
      '<div style="font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:var(--mut)">Table de marque</div>'+
      '<div style="font-size:24px;font-weight:900;color:var(--txt);margin:6px 0 6px">PIN de la table</div>'+
      '<div style="font-size:13px;color:var(--txt2);margin-bottom:16px">4 chiffres, donnés par le responsable du tournoi.</div>'+
      '<input id="mq-pin" type="password" inputmode="numeric" autocomplete="off" maxlength="4" style="width:100%;box-sizing:border-box;text-align:center;font-family:monospace;font-size:30px;font-weight:900;letter-spacing:12px;padding:14px;border-radius:14px;border:2px solid var(--bdr);background:var(--card);color:var(--txt)">'+
      (msg?'<div style="color:var(--red);font-size:13px;font-weight:700;margin-top:10px">'+authEsc(msg)+'</div>':'')+
      '<button id="mq-pin-go" style="width:100%;margin-top:14px;padding:15px;border-radius:14px;border:none;background:var(--dkg);color:#fff;font-size:16px;font-weight:900;cursor:pointer">Valider</button>'+
      '<button id="mq-pin-x" style="width:100%;margin-top:10px;padding:13px;border-radius:14px;border:none;background:var(--bdr);color:var(--txt);font-size:14px;font-weight:700;cursor:pointer">Autre match</button></div>';
    var i=document.getElementById("mq-pin"); i.focus();
    function go(){ var v=String(i.value||"").replace(/\D/g,""); if(v.length!==4) return saisiePin(k,"Le PIN fait 4 chiffres."); trnPinGarder(v); ouvrir(k); }
    document.getElementById("mq-pin-go").addEventListener("click",go);
    document.getElementById("mq-pin-x").addEventListener("click",function(){ saisieCode(""); });
    i.addEventListener("keydown",function(ev){ if(ev.key==="Enter") go(); });
  }
  function ouvrir(k){
    el.innerHTML='<div style="padding:40px 20px;text-align:center;color:var(--mut)">Ouverture…</div>';
    var pin=trnPinLu();
    trnMarqueAppel({action:"ouvrir",code:k,pin:pin}).then(function(r){ feuille(k,r.match); }).catch(function(err){
      if(err==="pin"){ var avait=!!trnPinLu(); trnPinGarder(""); return saisiePin(k,avait?"PIN incorrect.":""); }
      saisieCode(trnMarqueErreur(err));
    });
  }
  function feuille(k,m){
    // Score + points et fautes par joueur. stats = {a:{"7":{p:12,f:2}}, b:{…}} ; "?" = sans numéro.
    var sa=Number(m.sa)||0, sb=Number(m.sb)||0, envoi=null, envoye="";
    // Chiffres seulement (le match vient d'un club, la table peut être ouverte par quelqu'un d'un autre).
    function chiffres(o){ var r={}; Object.keys(o||{}).forEach(function(k){ var v=o[k]||{}; r[k]=Object.assign({},v,{p:Number(v.p)||0,f:Number(v.f)||0}); }); return r; }
    var stats={a:chiffres(m.stats&&m.stats.a),b:chiffres(m.stats&&m.stats.b)};
    var J={a:(m.joueursA||[]).filter(function(j){ return j.n; }),b:(m.joueursB||[]).filter(function(j){ return j.n; })};
    var attente=null, hist=[], FMAX=(m.fautesMax==null)?5:Number(m.fautesMax)||0; // 0 = pas d'exclusion
    var tic=null;
    var perN=Math.max(1,parseInt(m.periodes,10)||1);
    m.chrono=(m.chrono&&m.chrono.total)?trnChronoNet(m.chrono):trnChronoNet({total:(Number(m.duree)||10)*60,per:1,nb:perN});
    envoye=JSON.stringify([sa,sb,stats]);
    // Copie sur ce téléphone de ce qui n'est pas encore parti (réseau coupé, page rechargée).
    var vu=[sa,sb], copie=(m.statut==="termine")?null:trnMarqueCopie(k,vu), relance=null;
    if(copie){ sa=copie.sa; sb=copie.sb; stats=copie.stats; if(copie.chrono) m.chrono=trnChronoNet(copie.chrono); envoye=""; }
    function st(c,n){ return stats[c][n]||(stats[c][n]={p:0,f:0}); }
    function appliquer(c,act,n){
      n=n||"?";
      if(act==="f"){ st(c,n).f++; }
      else { var v=Number(act); if(c==="a") sa=Math.min(250,sa+v); else sb=Math.min(250,sb+v); st(c,n).p+=v; }
      hist.push({c:c,act:act,n:n}); attente=null; rendre(); envoyer();
    }
    function annuler(){
      var h=hist.pop(); if(!h) return;
      var x=stats[h.c][h.n]; if(!x) return;
      if(h.act==="f") x.f=Math.max(0,x.f-1);
      else { var v=Number(h.act); if(h.c==="a") sa=Math.max(0,sa-v); else sb=Math.max(0,sb-v); x.p=Math.max(0,x.p-v); }
      attente=null; rendre(); envoyer();
    }
    // Dernière action, en clair, pour le bouton « Annuler » (« +2 · Les Lions · n°7 »).
    function derniere(){
      var h=hist[hist.length-1]; if(!h) return "";
      var nom=h.c==="a"?m.nomA:m.nomB;
      return (h.act==="f"?"Faute":"+"+h.act)+" · "+(nom||"")+(h.n&&h.n!=="?"?" · n°"+h.n:"");
    }
    function rendre(){
      var fini=m.statut==="termine";
      if(fini){ clearInterval(relance); relance=null; trnMarqueOublier(k); }
      var marche=!!m.chrono.depuis, finT=!m.chrono.pause&&m.chrono.per>=m.chrono.nb&&trnChronoReste(m.chrono)<=0;
      var libC=finT?"Fin du temps de jeu":trnChronoLib(m.chrono);
      var dern=derniere();
      el.innerHTML='<div class="mq">'+
        '<div class="mq-top"><div class="mq-info">'+authEsc((m.debut||"")+" · Terrain "+(m.terrain||"")+" · "+(m.cat||"")+" · "+(m.label||""))+'</div>'+
        '<button id="mq-souci" class="mq-souci" type="button">⚠ J\'ai un souci</button></div>'+
        (souciOuvert?souciPanneau():'')+
        (fini?'':'<div class="mq-chr'+(m.chrono.pause?' pause':'')+'">'+
          '<div class="mq-chr-c">'+(libC?'<div class="mq-chr-l'+(m.chrono.pause?' pause':'')+'">'+authEsc(libC)+'</div>':'')+
          '<div id="mq-chrono" class="mq-chrono">'+trnChronoTxt(trnChronoReste(m.chrono))+'</div></div>'+
          (finT?'':'<button id="mq-chr-go" type="button" class="mq-chr-go'+(!m.chrono.pause&&marche?' stop':'')+'">'+(m.chrono.pause?"⏭ Période "+(m.chrono.per+1):marche?"⏸ Pause":"▶ Démarrer")+'</button>')+
          '<button id="mq-chr-raz" type="button" class="mq-chr-raz" aria-label="Remettre le chrono au début">↺</button></div>')+
        '<div class="mq-teams">'+cote("a",m.nomA,sa,fini)+cote("b",m.nomB,sb,fini)+'</div>'+
        (fini?'':'<button id="mq-undo" type="button" class="mq-undo"'+(hist.length?'':' disabled')+'><span class="mq-undo-t">↩ Annuler la dernière action</span>'+(dern?'<span class="mq-undo-d">'+authEsc(dern)+'</span>':'')+'</button>')+
        '<div id="mq-etat" class="mq-etat">'+(fini?"":"Score enregistré au fur et à mesure.")+'</div>'+
        (fini?'<div class="mq-fini">✓ Match clôturé : '+sa+' – '+sb+'</div><div class="mq-etat">Une erreur ? Le responsable du tournoi peut corriger le score.</div>'
          :'<button id="mq-clore" type="button" class="mq-clore">Clôturer le match</button>')+
        '<button id="mq-autre" type="button" class="mq-autre">Saisir un autre match</button></div>';
      el.querySelectorAll("[data-act]").forEach(function(b){
        b.addEventListener("click",function(){
          var c=b.dataset.cote, act=b.dataset.act;
          if(!J[c].length) return appliquer(c,act,"?");
          attente=(attente&&attente.c===c&&attente.act===act)?null:{c:c,act:act}; rendre();
        });
      });
      el.querySelectorAll("[data-num]").forEach(function(b){ b.addEventListener("click",function(){ if(attente) appliquer(attente.c,attente.act,b.dataset.num); }); });
      var u=document.getElementById("mq-undo"); if(u) u.addEventListener("click",annuler);
      var cg=document.getElementById("mq-chr-go"); if(cg) cg.addEventListener("click",chronoBascule);
      var cr=document.getElementById("mq-chr-raz"); if(cr) cr.addEventListener("click",function(){
        var dpS=(Number(m.duree)||10)*60, c0=m.chrono, perR=c0.pause?c0.per+1:c0.per;
        askConfirm("Remettre le chrono à "+trnChronoTxt(dpS)+(c0.nb>1?" (période "+perR+")":"")+" ?",{confirmText:"Remettre"}).then(function(ok){ if(!ok) return; m.chrono={total:dpS,reste:dpS,depuis:null,per:perR,nb:c0.nb,pause:false}; rendre(); chronoEnvoyer(); });
      });
      var so=document.getElementById("mq-souci"); if(so) so.addEventListener("click",function(){ souciOuvert=!souciOuvert; rendre(); });
      var sx=document.getElementById("mq-souci-x"); if(sx) sx.addEventListener("click",function(){ souciOuvert=false; rendre(); });
      el.querySelectorAll("[data-motif]").forEach(function(b){ b.addEventListener("click",function(){ souciEnvoyer(b.dataset.motif); }); });
      clearInterval(tic);
      if(!fini) tic=setInterval(chronoTic,250);
      var cl=document.getElementById("mq-clore"); if(cl) cl.addEventListener("click",clore);
      document.getElementById("mq-autre").addEventListener("click",function(){ clearInterval(tic); saisieCode(""); });
    }
    // « J'ai un souci » : motif dans une liste fixe, le serveur prévient le responsable du tournoi et les dirigeants
    // (avec le terrain). Aucun texte libre n'est envoyé.
    var souciOuvert=false, souciEnCours=false;
    var SOUCIS=[["score","Problème de score"],["chrono","Problème de chrono"],["equipe","Souci avec une équipe"],["autre","Besoin d'aide"]];
    function souciPanneau(){
      return '<div class="mq-souci-p"><div class="mq-souci-t">Prévenir le responsable du tournoi (terrain '+authEsc(m.terrain||"")+') :</div><div class="mq-souci-g">'+
        SOUCIS.map(function(x){ return '<button type="button" data-motif="'+x[0]+'"'+(souciEnCours?' disabled':'')+'>'+authEsc(x[1])+'</button>'; }).join("")+
        '</div><button id="mq-souci-x" type="button" class="mq-souci-x">Annuler</button></div>';
    }
    function souciEnvoyer(motif){
      if(souciEnCours) return;
      souciEnCours=true; rendre();
      trnMarqueAppel({action:"souci",code:k,pin:trnPinLu(),motif:motif}).then(function(){
        souciEnCours=false; souciOuvert=false; rendre(); showToast("Le responsable est prévenu");
      }).catch(function(err){
        souciEnCours=false;
        if(err==="pin"){ trnPinGarder(""); clearInterval(tic); return saisiePin(k,"Le PIN de la table a changé : demandez le nouveau au responsable."); }
        rendre();
        askAlert(err==="attendre"?"Le responsable vient déjà d'être prévenu pour ce terrain. Patientez un instant.":"Impossible de prévenir : vérifiez la connexion, ou appelez directement le responsable.");
      });
    }
    function cote(c,nom,v,fini){
      var btn=function(act,txt,cls){ var on=attente&&attente.c===c&&attente.act===act;
        return '<button type="button" data-cote="'+c+'" data-act="'+act+'" class="mq-b '+cls+(on?' on':'')+'">'+txt+'</button>'; };
      var choix="";
      if(attente&&attente.c===c){
        choix='<div class="mq-choix"><div class="mq-choix-t">'+(attente.act==="f"?"Faute de qui ?":"Qui a marqué +"+attente.act+" ?")+'</div><div class="mq-choix-g">'+
          J[c].map(function(j){ var x=stats[c][j.n]||{p:0,f:0}, out=FMAX>0&&x.f>=FMAX;
            return '<button type="button" data-num="'+authEsc(j.n)+'"'+(out?' disabled':'')+' class="mq-num'+(out?' out':'')+'">'+authEsc(j.n)+'</button>'; }).join("")+
          '<button type="button" data-num="?" class="mq-num sans">Sans n°</button></div></div>';
      }
      var liste=J[c].length?'<div class="mq-liste">'+J[c].map(function(j){ var x=stats[c][j.n]||{p:0,f:0}, out=FMAX>0&&x.f>=FMAX, dots="";
          if(FMAX>0){ for(var i=0;i<FMAX;i++) dots+='<span class="mq-dot'+(i<x.f?(x.f>=FMAX-1?' r':' o'):'')+'"></span>'; }
          else dots='<span class="mq-fa">'+x.f+' f.</span>';
          return '<div class="mq-j'+(out?' out':'')+'"><b class="mq-jn">'+authEsc(j.n)+'</b><span class="mq-jp">'+authEsc(j.p)+'</span><b>'+x.p+'</b><span>'+dots+'</span></div>'; }).join("")+'</div>':'';
      return '<div class="mq-team">'+
        '<div class="mq-nom">'+authEsc(nom||"")+'</div>'+
        '<div class="mq-score">'+v+'</div>'+
        (fini?'':'<div class="mq-pts">'+btn("1","+1","p1")+btn("2","+2","p2")+btn("3","+3","p3")+'</div>'+btn("f","Faute","fa")+choix)+
        liste+'</div>';
    }
    function chronoTic(){
      var x=document.getElementById("mq-chrono"); if(!x){ clearInterval(tic); return; }
      var r=trnChronoReste(m.chrono); x.textContent=trnChronoTxt(r); x.style.color=r<=0?"var(--red)":r<=60?"#E8670A":"var(--txt)";
      if(r<=0&&m.chrono.depuis){
        var c0=m.chrono, suite=trnChronoSuite(c0,m);
        m.chrono=suite||Object.assign({},c0,{reste:0,depuis:null});
        trnBuzzer(c0.pause); rendre(); chronoEnvoyer();
      }
    }
    function chronoBascule(){
      var c=m.chrono;
      if(c.pause){ var dpS=(Number(m.duree)||10)*60; m.chrono={total:dpS,reste:dpS,depuis:null,per:c.per+1,nb:c.nb,pause:false}; }
      else if(c.depuis) m.chrono=Object.assign({},c,{reste:Math.round(trnChronoReste(c)),depuis:null});
      else { if(c.reste<=0) return; m.chrono=Object.assign({},c,{depuis:Date.now()}); }
      rendre(); chronoEnvoyer();
    }
    // Le chrono part tout de suite (le grand écran le suit) : match en cours + direct.
    // Tout part ensemble (score, points/fautes, chrono) par la fonction trnMarque, une requête à la
    // fois : la dernière envoyée porte toujours l'état complet.
    var enVol=false, aRenvoyer=false;
    function etat(txt,rouge){ var x=document.getElementById("mq-etat"); if(x){ x.style.color=rouge?"var(--red)":"var(--mut)"; x.textContent=txt; } }
    function pousser(){
      if(m.statut==="termine") return;
      if(enVol){ aRenvoyer=true; return; }
      var cle=JSON.stringify([sa,sb,stats,m.chrono]); if(cle===envoye) return;
      enVol=true; aRenvoyer=false;
      var part=[sa,sb];
      trnMarqueGarder(k,{sa:sa,sb:sb,stats:stats,chrono:m.chrono,vu:vu});
      trnMarqueAppel({action:"maj",code:k,pin:trnPinLu(),sa:sa,sb:sb,stats:stats,chrono:trnChronoNet(m.chrono)}).then(function(){
        envoye=cle; vu=part; m.statut="encours"; clearInterval(relance); relance=null;
        if(JSON.stringify([sa,sb,stats,m.chrono])===cle) trnMarqueOublier(k); else trnMarqueGarder(k,{sa:sa,sb:sb,stats:stats,chrono:m.chrono,vu:vu});
        etat("Score enregistré ("+new Date().toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})+").");
      }).catch(function(err){
        if(err==="pin"){ trnPinGarder(""); clearInterval(tic); return saisiePin(k,"Le PIN de la table a changé : demandez le nouveau au responsable."); }
        if(err==="clos"){ m.statut="termine"; clearInterval(tic); rendre(); return; }
        envoye=""; etat("Pas de connexion : le score est gardé sur ce téléphone et repart tout seul au retour du réseau.",true);
        // Nouvel essai toutes les 8 s, tant que cette feuille est affichée.
        if(!relance) relance=setInterval(function(){ if(!document.getElementById("mq-etat")){ clearInterval(relance); relance=null; return; } pousser(); },8000);
      }).then(function(){ enVol=false; if(aRenvoyer) pousser(); });
    }
    function chronoEnvoyer(){ pousser(); }
    function envoyer(){ trnMarqueGarder(k,{sa:sa,sb:sb,stats:stats,chrono:m.chrono,vu:vu}); clearTimeout(envoi); envoi=setTimeout(pousser,600); }
    function clore(){
      if(sa===sb&&!(m.phase==="poule"||/^Poule/.test(String(m.label||"")))) return askAlert("Pas de match nul en phase finale : il faut un vainqueur (prolongation ou tirs). Vérifiez le score.");
      askPrompt("Retapez le code du match pour clôturer ("+sa+" – "+sb+")",{placeholder:"Code du match",confirmText:"Clôturer"}).then(function(v){
        if(v==null) return;
        if(trnCodeNet(v)!==k) return askAlert("Ce n'est pas le code de ce match. Le match n'est pas clôturé.");
        clearTimeout(envoi);
        trnMarqueAppel({action:"clore",code:k,pin:trnPinLu(),sa:sa,sb:sb,stats:stats}).then(function(){
          clearInterval(tic); m.statut="termine"; m.stats=stats; rendre(); showToast("Match clôturé");
        }).catch(function(err){
          if(err==="pin"){ trnPinGarder(""); return saisiePin(k,"Le PIN de la table a changé : demandez le nouveau au responsable."); }
          askAlert(err==="clos"?"Ce match est déjà clôturé.":"Clôture impossible : vérifiez la connexion et réessayez.");
        });
      });
    }
    rendre();
    if(copie) pousser();
  }
  var k=trnCodeNet(code);
  if(k.length===6) ouvrir(k); else saisieCode("");
}

// Styles de la table de marque (une seule fois). Téléphone : 2 colonnes serrées ; tablette (≥ 700 px) : gros score,
// gros boutons ; paysage bas (téléphone couché) : compact. Les unités d'écran passent par --vh (zoom de la version ordinateur).
function trnMarqueStyle(){
  if(document.getElementById("gm-mq-css")) return;
  var st=document.createElement("style"); st.id="gm-mq-css";
  st.textContent=
'.mq{max-width:760px;margin:0 auto;padding:14px 12px 40px;box-sizing:border-box;touch-action:manipulation;-webkit-user-select:none;user-select:none}'+
'.mq button{font-family:inherit;cursor:pointer;-webkit-tap-highlight-color:transparent}'+
'.mq button:disabled{opacity:.45;cursor:default}'+
'.mq-top{display:flex;align-items:center;justify-content:space-between;gap:8px}'+
'.mq-info{font-size:11px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:var(--mut);min-width:0}'+
'.mq-souci{flex:0 0 auto;padding:10px 12px;border-radius:12px;border:2px solid var(--red);background:transparent;color:var(--red);font-size:13px;font-weight:900}'+
'.mq-souci-p{margin-top:10px;padding:12px;border-radius:16px;background:color-mix(in srgb, var(--red) 8%, var(--card));border:1.5px solid var(--red)}'+
'.mq-souci-t{font-size:13px;font-weight:800;color:var(--txt);margin-bottom:8px}'+
'.mq-souci-g{display:grid;grid-template-columns:1fr 1fr;gap:8px}'+
'.mq-souci-g button{min-height:56px;padding:8px;border-radius:12px;border:none;background:var(--red);color:#fff;font-size:15px;font-weight:900}'+
'.mq-souci-x{width:100%;margin-top:8px;padding:12px;border-radius:12px;border:none;background:var(--bdr);color:var(--txt);font-size:14px;font-weight:800}'+
'.mq-chr{display:flex;align-items:center;gap:8px;margin-top:12px;padding:10px 12px;border-radius:16px;background:var(--card);border:1px solid var(--bdr)}'+
'.mq-chr.pause{background:color-mix(in srgb, #E8670A 10%, var(--card))}'+
'.mq-chr-c{flex:1;text-align:center}'+
'.mq-chr-l{font-size:11.5px;font-weight:800;letter-spacing:.6px;text-transform:uppercase;color:var(--mut)}'+
'.mq-chr-l.pause{color:#E8670A}'+
'.mq-chrono{font-size:44px;font-weight:900;font-variant-numeric:tabular-nums;color:var(--txt);line-height:1.1}'+
'.mq-chr-go{min-height:56px;padding:0 18px;border-radius:14px;border:none;background:var(--dkg);color:#fff;font-size:16px;font-weight:900}'+
'.mq-chr-go.stop{background:#E8670A}'+
'.mq-chr-raz{min-height:56px;padding:0 14px;border-radius:14px;border:none;background:var(--bdr);color:var(--txt);font-size:18px;font-weight:900}'+
'.mq-teams{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}'+
'.mq-team{background:var(--card);border:1px solid var(--bdr);border-radius:18px;padding:12px;text-align:center;min-width:0}'+
'.mq-nom{font-size:15px;font-weight:900;color:var(--txt);min-height:38px;display:flex;align-items:center;justify-content:center;line-height:1.15;word-break:break-word}'+
'.mq-score{font-size:clamp(64px,22vw,130px);font-weight:900;color:var(--dkg);font-variant-numeric:tabular-nums;line-height:1.05}'+
'.mq-pts{display:flex;gap:6px;margin-top:8px}'+
'.mq-b{flex:1;min-height:64px;border-radius:14px;border:3px solid transparent;color:#fff;font-size:22px;font-weight:900}'+
'.mq-b.p1{background:var(--ltg)}.mq-b.p2,.mq-b.p3{background:var(--dkg)}'+
'.mq-b.fa{width:100%;margin-top:6px;min-height:52px;background:var(--bdr);color:var(--txt);font-size:17px}'+
'.mq-b.on{border-color:#E8670A}'+
'.mq-choix{margin-top:8px;padding:8px;border-radius:12px;background:color-mix(in srgb, #E8670A 12%, transparent)}'+
'.mq-choix-t{font-size:12px;font-weight:800;color:#E8670A;margin-bottom:6px}'+
'.mq-choix-g{display:flex;flex-wrap:wrap;gap:6px;justify-content:center}'+
'.mq-num{min-width:52px;min-height:52px;padding:6px 8px;border-radius:12px;border:none;background:var(--card);color:var(--txt);font-size:18px;font-weight:900;box-shadow:0 1px 3px rgba(0,0,0,.2)}'+
'.mq-num.out{background:var(--bdr)}.mq-num.sans{font-size:12px;color:var(--mut);font-weight:800}'+
'.mq-liste{margin-top:8px;text-align:left}'+
'.mq-j{display:flex;align-items:center;gap:6px;padding:4px 2px;border-top:1px solid var(--bdr);font-size:12.5px;color:var(--txt)}.mq-j.out{opacity:.45}'+
'.mq-jn{width:24px;text-align:right}.mq-jp{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}'+
'.mq-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-left:2px;background:var(--bdr)}.mq-dot.o{background:#E8670A}.mq-dot.r{background:var(--red)}'+
'.mq-fa{font-size:11px;color:var(--mut)}'+
'.mq-undo{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:2px;width:100%;margin-top:12px;min-height:60px;padding:8px;border-radius:16px;border:2px solid var(--bdr);background:var(--card);color:var(--txt)}'+
'.mq-undo:not(:disabled){border-color:#E8670A}'+
'.mq-undo-t{font-size:16px;font-weight:900}.mq-undo-d{font-size:13px;font-weight:700;color:#E8670A}'+
'.mq-etat{text-align:center;font-size:12px;color:var(--mut);margin-top:10px}'+
'.mq-fini{text-align:center;margin-top:16px;padding:14px;border-radius:14px;background:color-mix(in srgb, var(--grn) 12%, transparent);color:var(--grn);font-weight:900}'+
'.mq-clore{width:100%;margin-top:14px;min-height:60px;padding:16px;border-radius:16px;border:none;background:var(--dkg);color:#fff;font-size:18px;font-weight:900}'+
'.mq-autre{width:100%;margin-top:10px;padding:14px;border-radius:14px;border:none;background:var(--bdr);color:var(--txt);font-size:14px;font-weight:700}'+
'@media (min-width:700px){'+
'.mq{max-width:1100px;padding:18px 24px 48px}'+
'.mq-info{font-size:13px}.mq-souci{font-size:15px;padding:14px 18px}'+
'.mq-chrono{font-size:72px}.mq-chr-go{min-height:76px;padding:0 30px;font-size:22px}.mq-chr-raz{min-height:76px;font-size:24px;padding:0 22px}'+
'.mq-team{padding:18px}.mq-nom{font-size:24px;min-height:60px}'+
'.mq-score{font-size:clamp(110px,calc(26*var(--vh,1vh)),240px)}'+
'.mq-b{min-height:92px;font-size:34px;border-radius:18px}.mq-b.fa{min-height:68px;font-size:22px}'+
'.mq-num{min-width:68px;min-height:68px;font-size:24px}.mq-choix-t{font-size:15px}'+
'.mq-j{font-size:15px;padding:6px 2px}.mq-dot{width:11px;height:11px}'+
'.mq-undo{min-height:80px}.mq-undo-t{font-size:22px}.mq-undo-d{font-size:16px}'+
'.mq-clore{min-height:76px;font-size:22px}'+
'}'+
'@media (orientation:landscape) and (max-height:560px) and (max-width:699px){'+
'.mq{padding:8px 10px 24px}.mq-score{font-size:clamp(48px,16vw,90px)}.mq-b{min-height:52px;font-size:20px}.mq-chrono{font-size:34px}'+
'}';
  document.head.appendChild(st);
}

// Table de marque sans compte : tout passe par la fonction trnMarque (code du match + PIN de la table).
var TRN_MARQUE_FN="https://europe-west1-asmb-app.cloudfunctions.net/trnMarque";
function trnPinLu(){ try{ return localStorage.getItem("gm_trn_pin")||""; }catch(e){ return ""; } }
function trnPinGarder(v){ try{ if(v) localStorage.setItem("gm_trn_pin",v); else localStorage.removeItem("gm_trn_pin"); }catch(e){} }
// Promesse : réponse JSON, ou rejet avec le code d'erreur du serveur (pin, code, clos, trop, sans_pin, reseau).
function trnMarqueAppel(d){
  if(typeof fetch!=="function") return Promise.reject("reseau");
  // Réseau qui « pend » : on abandonne au bout de 12 s, sinon plus rien ne repart.
  var ctrl=typeof AbortController==="function"?new AbortController():null, min=ctrl?setTimeout(function(){ ctrl.abort(); },12000):null;
  return fetch(TRN_MARQUE_FN,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d),signal:ctrl?ctrl.signal:undefined}).then(function(r){
    clearTimeout(min);
    return r.json().catch(function(){ return {}; }).then(function(j){ if(r.ok&&j&&j.ok) return j; throw (j&&j.erreur)||"reseau"; });
  },function(){ clearTimeout(min); throw "reseau"; });
}
// Score pas encore envoyé, gardé sur le téléphone de la table. « vu » = dernier score confirmé par le serveur : la copie n'est
// reprise que si personne n'a changé le score entre-temps (le responsable peut l'avoir corrigé), et 12 h au plus.
function trnMarqueCle(k){ return "gm_marque_"+k; }
function trnMarqueGarder(k,o){ try{ localStorage.setItem(trnMarqueCle(k),JSON.stringify(Object.assign({le:Date.now()},o))); }catch(e){} }
function trnMarqueOublier(k){ try{ localStorage.removeItem(trnMarqueCle(k)); }catch(e){} }
function trnMarqueCopie(k,vu){
  var c=null; try{ c=JSON.parse(localStorage.getItem(trnMarqueCle(k))||"null"); }catch(e){}
  if(!c) return null;
  var n=function(x){ return typeof x==="number"&&x>=0&&x<=250; };
  if(!n(c.sa)||!n(c.sb)||!c.stats||!c.stats.a||!c.stats.b||!(Date.now()-c.le<43200000)||String(c.vu)!==String(vu)){ trnMarqueOublier(k); return null; }
  return c;
}
function trnMarqueErreur(e){
  return e==="code"?"Code inconnu. Vérifiez la feuille des codes."
    :e==="trop"?"Trop d'essais : attendez 5 minutes."
    :e==="sans_pin"?"Le responsable du tournoi doit d'abord ouvrir l'onglet « Jour J »."
    :"Connexion impossible. Réessayez.";
}
// PIN de la table d'un tournoi (staff) : trn_pins/{clubId__eventId}, créé au premier passage dans « Jour J ».
function trnPinId(eid){ return window.CURRENT_CLUB_ID+"__"+String(eid); }
function trnPinNouveau(){ var a=new Uint32Array(1); try{ (window.crypto||crypto).getRandomValues(a); }catch(e){ a[0]=Math.floor(Math.random()*1e9); } return ("000"+(a[0]%10000)).slice(-4); }
// État du PIN de la table : {actif, pin}. Désactivé par défaut (le code du match suffit).
function trnPinEtat(eid){
  if(!window.fbGetDoc||window.GM_DEMO) return Promise.resolve({actif:false,pin:window.GM_DEMO?"1234":""});
  return window.fbGetDoc(window.fbDoc(window.fbDb,"trn_pins",trnPinId(eid))).then(function(sn){ var d=sn.exists()?sn.data():{}; return {actif:d.actif===true,pin:d.pin||""}; });
}
function trnPinRegler(eid,actif){
  if(!window.fbSetDoc||window.GM_DEMO) return Promise.resolve({actif:actif,pin:"1234"});
  return trnPinEtat(eid).then(function(st){
    var pin=st.pin||trnPinNouveau();
    return window.fbSetDoc(window.fbDoc(window.fbDb,"trn_pins",trnPinId(eid)),{clubId:window.CURRENT_CLUB_ID,eventId:String(eid),pin:pin,actif:!!actif,le:Date.now()}).then(function(){ return {actif:!!actif,pin:pin}; });
  });
}
function trnPinChanger(eid){
  var pin=trnPinNouveau();
  if(!window.fbSetDoc||window.GM_DEMO) return Promise.resolve(pin);
  return window.fbSetDoc(window.fbDoc(window.fbDb,"trn_pins",trnPinId(eid)),{clubId:window.CURRENT_CLUB_ID,eventId:String(eid),pin:pin,actif:true,le:Date.now()}).then(function(){ return pin; });
}
// Code du match lu dans un QR code (lien …/?marque=CODE) ou un code tapé.
function trnCodeDepuisQr(txt){
  var t=String(txt||"").trim(), m=t.match(/[?&]marque=([A-Za-z0-9]{6})/);
  if(m) return trnCodeNet(m[1]);
  if(/[:\/.]/.test(t)) return "";
  var k=String(t).toUpperCase().replace(/[^A-Z0-9]/g,"");
  return k.length===6?k:"";
}
// Scanner du QR code imprimé sur la feuille des codes (caméra arrière ; BarcodeDetector, sinon jsQR).
function trnScannerMarque(ok){
  var o=document.createElement("div");
  o.style.cssText="position:fixed;inset:0;z-index:360;background:#000;display:flex;flex-direction:column";
  o.innerHTML='<video playsinline muted style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover"></video>'+
    '<div style="position:absolute;left:50%;top:45%;width:min(calc(68*var(--vw,1vw)),280px);aspect-ratio:1;transform:translate(-50%,-50%);border-radius:22px;box-shadow:0 0 0 9999px rgba(0,0,0,.55);border:3px solid rgba(255,255,255,.9)"></div>'+
    '<div style="position:relative;padding:calc(env(safe-area-inset-top) + 14px) 16px;display:flex;justify-content:space-between;align-items:center;color:#fff">'+
      '<div style="font-size:15px;font-weight:800">Placez le QR code du match dans le cadre</div>'+
      '<button class="sc-x" aria-label="Fermer le scanner" style="border:none;background:rgba(255,255,255,.2);color:#fff;width:38px;height:38px;border-radius:50%;font-size:18px;cursor:pointer">✕</button></div>'+
    '<div class="sc-msg" style="position:relative;margin:auto 16px calc(env(safe-area-inset-bottom) + 28px);color:#fff;text-align:center;font-size:13px;opacity:.9"></div>';
  document.body.appendChild(o);
  var video=o.querySelector("video"), msg=o.querySelector(".sc-msg"), stream=null, actif=true, det=null;
  var cv=document.createElement("canvas"), ctx=cv.getContext("2d",{willReadFrequently:true});
  function fermer(){ actif=false; if(stream) stream.getTracks().forEach(function(t){ t.stop(); }); o.remove(); }
  o.querySelector(".sc-x").addEventListener("click",fermer);
  function lu(txt){ var k=trnCodeDepuisQr(txt); if(!k){ msg.textContent="Ce QR code n'est pas celui d'un match."; return false; } fermer(); ok(k); return true; }
  function boucle(){
    if(!actif) return;
    if(video.readyState>=2){
      if(det){ det.detect(video).then(function(r){ if(r&&r.length&&lu(r[0].rawValue)) return; setTimeout(boucle,180); }).catch(function(){ setTimeout(boucle,180); }); return; }
      if(window.jsQR){
        var w=video.videoWidth, h=video.videoHeight, k=Math.min(1,640/Math.max(w,h));
        cv.width=Math.round(w*k); cv.height=Math.round(h*k); ctx.drawImage(video,0,0,cv.width,cv.height);
        var img=ctx.getImageData(0,0,cv.width,cv.height), r=window.jsQR(img.data,img.width,img.height,{inversionAttempts:"dontInvert"});
        if(r&&r.data&&lu(r.data)) return;
      }
    }
    setTimeout(boucle,200);
  }
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia){ msg.textContent="Caméra indisponible sur cet appareil : tapez le code du match."; return; }
  var charger=(typeof entreeChargerJsQR==="function")?entreeChargerJsQR:function(){ return Promise.resolve(); };
  var prep=("BarcodeDetector" in window)?(window.BarcodeDetector.getSupportedFormats?window.BarcodeDetector.getSupportedFormats():Promise.resolve(["qr_code"])).then(function(f){ if(f.indexOf("qr_code")>=0) det=new window.BarcodeDetector({formats:["qr_code"]}); else return charger(); }).catch(charger):charger();
  prep.catch(function(){}).then(function(){ return navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:"environment"}},audio:false}); })
    .then(function(st){ if(!actif){ st.getTracks().forEach(function(t){ t.stop(); }); return; } stream=st; video.srcObject=st; return video.play(); })
    .then(function(){ boucle(); })
    .catch(function(){ msg.textContent="Accès à la caméra refusé : autorisez-le dans les réglages du navigateur, ou tapez le code du match."; });
}
// Fin du temps à la table de marque : bip (3 sons) + vibration.
function trnBuzzer(court){
  try{ if(navigator.vibrate) navigator.vibrate(court?[300]:[600,200,600]); }catch(e){}
  try{
    var A=window.AudioContext||window.webkitAudioContext; if(!A) return;
    var ctx=new A(), t=ctx.currentTime;
    (court?[0]:[0,0.45,0.9]).forEach(function(d){ var o=ctx.createOscillator(), g=ctx.createGain(); o.type="square"; o.frequency.value=880; g.gain.value=0.25; o.connect(g); g.connect(ctx.destination); o.start(t+d); o.stop(t+d+0.35); });
    setTimeout(function(){ try{ ctx.close(); }catch(e){} },2000);
  }catch(e){}
}

// ── Inscription d'une équipe par le lien public ────────────────────────
// Bouton « Payer sur HelloAsso » (l'adresse est revérifiée ici : la page publique ne montre que HelloAsso).
function trnBoutonPayer(host,p){
  var u=typeof trnLienPaie==="function"?trnLienPaie(p&&p.lienPaiement):""; if(!u) return;
  var a=document.createElement("a"); a.href=gmUrl(u); a.target="_blank"; a.rel="noopener"; a.textContent="Payer sur HelloAsso";
  a.style.cssText="display:block;text-align:center;margin-top:10px;padding:12px;border-radius:12px;background:#4C40CF;color:#fff;font-size:14px;font-weight:900;text-decoration:none"; host.appendChild(a);
}
function trnUrlPaiement(u){ return /^https:\/\/([a-z0-9-]+\.)*helloasso(-sandbox)?\.com\//i.test(String(u||"")); }
// Retour de HelloAsso (?paie=) : le serveur relit le paiement chez HelloAsso avant de l'annoncer.
function trnRetourPaiement(){
  var id=""; try{ id=new URLSearchParams(location.search).get("paie")||""; }catch(e){}
  if(!/^[A-Za-z0-9]{10,40}$/.test(id)) return false;
  var s=gmSheet("Paiement de l'inscription"), t=document.createElement("div"); t.style.cssText="text-align:center;padding:14px 6px;font-size:15px;font-weight:800;color:var(--txt);line-height:1.5"; s.body.appendChild(t);
  var essais=0;
  (function relire(){
    t.textContent="Vérification du paiement…";
    trnSecours({action:"paiement",id:id}).then(function(r){
      if(r.etat==="paye") t.textContent="✅ Paiement reçu : l'équipe est inscrite.";
      else if(r.etat==="absent") t.textContent="Cette demande n'est plus en attente. En cas de doute, contactez l'organisateur.";
      else if(essais++<4) setTimeout(relire,4000);
      else t.textContent="Paiement pas encore confirmé. S'il a été débité, il sera pris en compte automatiquement dans quelques minutes.";
    }).catch(function(){ t.textContent="Vérification impossible pour le moment. Un paiement effectué sera pris en compte automatiquement."; });
  })();
  return true;
}
function trnInscrireEquipe(p,apres,hote,reprise){
  var titF=String(p.titre||"")+(p.f3?" 3x3":""); // tournoi du pôle 3x3 : 3 à 4 joueurs, même si le titre ne dit pas « 3x3 »
  var s=hote?{body:hote,modal:{remove:function(){ hote.innerHTML=""; }}}:gmSheet("Inscrire une équipe");
  var cats=(p.catsInscr||[]).filter(Boolean), maxC={}; Object.keys(p.maxCat||{}).forEach(function(k){ maxC[k]=Number(p.maxCat[k])||0; }); // chiffres seulement : page écrite par n'importe quel club
  // Liste d'attente : aucune catégorie n'est fermée, la complète le dit.
  var catsLibres=cats.filter(function(c){ return p.liste||!(typeof trnCatComplete==="function"&&trnCatComplete(p,c)); });
  if(!catsLibres.length){ var pl=document.createElement("div"); pl.style.cssText="text-align:center;padding:20px 6px;font-size:15px;font-weight:800;color:var(--txt)"; pl.textContent="Toutes les catégories sont complètes."; s.body.appendChild(pl); return; }
  var f=document.createElement("div");
  function champ(id,lab,attrs){ return '<div class="form-group"><label class="form-label" for="'+id+'">'+lab+'</label><input class="form-input" id="'+id+'" '+(attrs||"")+'></div>'; }
  f.innerHTML=champ("ti-nom","Nom de l'équipe *",'maxlength="40" placeholder=""')+champ("ti-club","Club *",'maxlength="50"')+
    '<div class="form-group"><label class="form-label" for="ti-cat">Catégorie *</label><select class="form-select" id="ti-cat">'+cats.map(function(c){ var pleine=catsLibres.indexOf(c)<0, liste=p.liste&&typeof trnCatComplete==="function"&&trnCatComplete(p,c); return '<option value="'+authEsc(c)+'"'+(pleine?' disabled':'')+(c===catsLibres[0]?' selected':'')+'>'+authEsc(c)+(pleine?' (complet)':liste?' (complet : liste d\'attente)':maxC[c]?' ('+maxC[c]+' équipes max)':'')+'</option>'; }).join("")+'</select></div>'+
    champ("ti-prenom","Prénom du responsable *",'maxlength="29" autocomplete="given-name"')+champ("ti-contact","Nom du responsable *",'maxlength="30" autocomplete="family-name"')+champ("ti-tel","Téléphone *",'type="tel" maxlength="20" autocomplete="tel"')+champ("ti-email","E-mail *",'type="email" maxlength="100" autocomplete="email"');
  var frais=Number(p.fraisEquipe)||0;
  if(frais>0){
    var fr=document.createElement("div"); fr.style.cssText="background:color-mix(in srgb, var(--ltg) 10%, transparent);border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:13px;color:var(--txt);line-height:1.45";
    fr.innerHTML='<b>Frais d\'inscription : '+authEsc(String(Math.round(frais*100)/100).replace(".",","))+' € par équipe</b>'+(p.infoPaiement?'<div style="margin-top:4px;color:var(--txt2);font-size:12px" data-notr>'+authEsc(p.infoPaiement)+'</div>':'');
    s.body.appendChild(fr);
    if(p.paiementEnLigne){ var ob=document.createElement("div"); ob.style.cssText="margin-top:6px;font-size:12px;font-weight:700;color:var(--txt)"; ob.textContent="Paiement en ligne obligatoire sur HelloAsso, juste après le formulaire. Sans paiement, l'équipe n'est pas inscrite."; fr.appendChild(ob); }
    else trnBoutonPayer(fr,p);
  }
  s.body.appendChild(f);
  var pidI=p.clubId+"__"+p.eventId, memo=TRN_INSCR_MEMO[pidI];
  if(memo) ["ti-club","ti-prenom","ti-contact","ti-tel","ti-email"].forEach(function(id){ var x=document.getElementById(id); if(x&&memo[id]) x.value=memo[id]; });
  if(reprise) [["ti-nom","nom"],["ti-club","club"],["ti-prenom","prenom"],["ti-contact","contact"],["ti-tel","tel"],["ti-email","email"]].forEach(function(k){ var x=document.getElementById(k[0]); if(x) x.value=reprise[k[1]]||""; });
  var uiG=trnGenreUi(document.getElementById("ti-cat"));
  if(reprise&&reprise.cat){ if(uiG) uiG.choisir(reprise.cat); else { var sc=document.getElementById("ti-cat"); if(sc&&Array.prototype.some.call(sc.options,function(o){ return o.value===reprise.cat&&!o.disabled; })) sc.value=reprise.cat; } }
  // 3x3 Series : une équipe déjà inscrite depuis ce téléphone se reprend en un appui.
  if(p.serie&&!reprise) trnEquipeProposer(f,p,function(x){ s.body.innerHTML=""; trnInscrireEquipe(p,apres,hote,x); });
  if(Object.keys(maxC).length&&typeof trnSecours==="function") trnSecours({action:"places",pid:p.clubId+"__"+p.eventId}).then(function(r){
    var sel=document.getElementById("ti-cat"); if(!sel||!r||!r.restes) return;
    Array.prototype.forEach.call(sel.options,function(o){ var k=o.value; if(r.restes[k]===0){ o.disabled=!p.liste; o.textContent=k+(p.liste?" (complet : liste d'attente)":" (complet)"); } else if(r.restes[k]>0) o.textContent=k+" ("+r.restes[k]+" place"+(r.restes[k]>1?"s":"")+")"; });
    if(uiG) uiG.repeindre();
    if(sel.selectedOptions[0]&&sel.selectedOptions[0].disabled){ var lib=Array.prototype.find.call(sel.options,function(o){ return !o.disabled; }); if(lib){ sel.value=lib.value; sel.dispatchEvent(new Event("change")); } else { s.body.innerHTML='<div style="text-align:center;padding:20px 6px;font-size:15px;font-weight:800;color:var(--txt)">Toutes les catégories sont complètes.</div>'; } }
  }).catch(function(){});
  // Joueurs : numéro + prénom (modifiables ensuite avec le code « Mon équipe »).
  var ed=null;
  if(typeof trnEditeurJoueurs==="function"){
    gmSection(s.body,"Joueurs",(p.annees?"Numéro, prénom et année de naissance (pas de nom de famille).":"Numéro et prénom (pas de nom de famille).")+(p.verrouMs?" Modifiables jusqu'au "+new Date(p.verrouMs).toLocaleDateString("fr-FR",{day:"numeric",month:"long"})+".":" Vous pourrez les modifier jusqu'au premier match."));
    if(p.ids){ var iT=document.createElement("div"); iT.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin:-4px 0 8px"; iT.textContent="Pour chaque joueur : son numéro de licence FFBB ou son profil FIBA 3x3 (l'un des deux suffit). Seul le club organisateur les voit."; s.body.appendChild(iT); }
    var miTi=document.createElement("div"); miTi.style.cssText="font-size:12px;font-weight:800;color:var(--dkg);margin:-4px 0 8px"; s.body.appendChild(miTi);
    ed=trnEditeurJoueurs(s.body,reprise&&reprise.joueurs?reprise.joueurs.map(function(j){ return Object.assign({},j); }):[],function(){ return trnJoueursMax(String((document.getElementById("ti-cat")||{}).value||""),titF); },!!p.annees,!!p.ids);
    var majMinTi=function(){ var c=String((document.getElementById("ti-cat")||{}).value||""); miTi.textContent="Au moins "+trnJoueursMin(c,titF)+" joueurs pour cette catégorie."; };
    var selTi=document.getElementById("ti-cat"); if(selTi) selTi.addEventListener("change",function(){ majMinTi(); if(ed&&ed.repeindre) ed.repeindre(); }); majMinTi();
  }
  // Stop d'un 3x3 Series : règles expliquées avant la case à cocher (js/17h).
  if(p.serie&&typeof serie3x3ReglesHtml==="function"){ var rg=document.createElement("div"); rg.innerHTML=serie3x3ReglesHtml(p.serie); s.body.appendChild(rg); }
  var regE=(p.reglement&&typeof evtReglementPublic==="function")?evtReglementPublic(s.body,p.reglement,p.reglementImgs):null;
  // Droit à l'image : une case à part, facultative (la réponse, oui ou non, est transmise au club).
  var cbImg=null;
  if(p.image){
    var li=document.createElement("label"); li.style.cssText="display:flex;align-items:flex-start;gap:10px;font-size:13px;color:var(--txt);line-height:1.45;margin:10px 0;cursor:pointer";
    cbImg=document.createElement("input"); cbImg.type="checkbox"; cbImg.style.cssText="width:20px;height:20px;flex:0 0 20px;margin-top:1px;accent-color:var(--dkg)";
    li.appendChild(cbImg); li.appendChild(document.createTextNode("J'autorise le club organisateur à prendre et publier des photos et vidéos de mon équipe pendant le tournoi (les parents de chaque joueur m'ont donné leur accord)."));
    s.body.appendChild(li);
  }
  var libEnvoi=p.paiementEnLigne&&frais>0?"Inscrire et payer":"Envoyer l'inscription";
  gmRow(s.body).appendChild(gmBtn(libEnvoi,"primary",function(btn){
    function v(id){ return String((document.getElementById(id)||{}).value||"").trim(); }
    var d={clubId:p.clubId,eventId:p.eventId,nom:v("ti-nom").slice(0,40),club:v("ti-club").slice(0,50),cat:v("ti-cat").slice(0,20),contact:(v("ti-prenom")+" "+v("ti-contact")).trim().slice(0,60),tel:v("ti-tel").slice(0,20),email:v("ti-email").slice(0,100),at:Date.now()};
    if(uiG&&!d.cat) return askAlert("Choisissez Filles, Garçons ou Mixte.");
    if(!d.nom||!d.club||!d.cat||!v("ti-prenom")||!v("ti-contact")||!d.tel||!d.email) return askAlert("Remplissez les champs marqués d'une étoile.");
    if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return askAlert("Adresse e-mail invalide.");
    if(!/^[0-9 +.]{8,20}$/.test(d.tel)) return askAlert("Numéro de téléphone invalide.");
    if(regE&&!regE.ok()) return askAlert("Cochez la case pour accepter le règlement.");
    if(regE) d.reglementOk=true;
    if(cbImg) d.imageOk=cbImg.checked;
    if(ed){ var dbl=ed.doublons(); if(dbl.length) return askAlert("Numéro en double : "+dbl.join(", ")+".");
      var vusP={}, memeP=ed.lire().filter(function(j){ if(!j.p) return false; var k=trnCleEquipe(j.p,""); if(vusP[k]) return true; vusP[k]=1; return false; })[0];
      if(memeP) return askAlert("Deux joueurs s'appellent « "+memeP.p+" » : ajoutez l'initiale du nom.");
      var minTi=trnJoueursMin(d.cat,titF); if(trnJoueursCompte(ed.lire())<minTi) return askAlert("Il faut au moins "+minTi+" joueurs (numéro et prénom) pour inscrire une équipe en "+d.cat+".");
      if(p.annees){ var mA=trnAnneesVerif(ed.lire(),d.cat); if(mA) return askAlert(mA); }
      if(p.ids){ var mL=trnIdsVerif(ed.lire()); if(mL) return askAlert(mL); }
      d.joueurs=ed.lire(); d.code=trnCodeMatch(); }
    if(!p.liste&&typeof trnCatComplete==="function"&&trnCatComplete(p,d.cat)) return askAlert("Cette catégorie est complète.");
    var partir=function(){
    btn.disabled=true; btn.textContent="Envoi…";
    // Sans jeton App Check (certains iPhone), Firestore refuse ou ne répond pas : l'inscription passe
    // alors par la fonction trnPublic, qui fait les mêmes contrôles (et ne crée pas de doublon).
    function parSecours(){ return trnSecours({action:"inscrire",d:d}).then(function(r){ if(r.code) d.code=r.code; else if(r.deja) d.code=""; return {id:r.id,secours:true,deja:!!r.deja,attente:r.attente||0,payer:r.payer||""}; }); }
    // Toujours par la fonction trnPublic : elle seule voit les demandes en attente, donc refuse les doublons.
    // Démo (sans serveur) : même règle que la fonction pour la liste d'attente.
    if(window.GM_DEMO&&p.liste&&typeof trnCatComplete==="function"&&trnCatComplete(p,d.cat)) d.attente=true;
    var envoi=window.GM_DEMO?window.fbAddDoc(window.fbCollection(window.fbDb,"trn_inscriptions"),d):parSecours();
    envoi.then(function(ref){
      var lien=d.code?TRN_EQUIPE_URL+d.code:"", lienPlan=d.code?TRN_URL_BASE+encodeURIComponent(p.clubId+"__"+p.eventId)+"&c="+d.code:"";
      if(d.code&&!ref.secours) window.fbSetDoc(window.fbDoc(window.fbDb,"trn_equipes",d.code),{clubId:d.clubId,eventId:d.eventId,inscId:(ref&&ref.id)||"",nom:d.nom,cat:d.cat,joueurs:d.joueurs,majLe:Date.now()}).catch(function(){});
      TRN_INSCR_MEMO[pidI]={"ti-club":d.club,"ti-prenom":v("ti-prenom"),"ti-contact":v("ti-contact"),"ti-tel":d.tel,"ti-email":d.email};
      if(p.serie) trnEquipeGarder(p.clubId,{nom:d.nom,club:d.club,cat:d.cat,prenom:v("ti-prenom"),contact:v("ti-contact"),tel:d.tel,email:d.email,joueurs:d.joueurs||[]});
      var liste=trnInscritsAjouter(pidI,{nom:d.nom,club:d.club,cat:d.cat,code:d.code||"",nj:d.joueurs?trnJoueursCompte(d.joueurs):0,attente:d.attente?1:(ref&&ref.attente)||0,at:Date.now()});
      if(d.code){ try{ var mem=JSON.parse(localStorage.getItem("gm_trn_codes")||"{}"); mem[pidI]=d.code; localStorage.setItem("gm_trn_codes",JSON.stringify(mem)); }catch(e){} }
      // Paiement obligatoire : on part sur la page HelloAsso (adresse revérifiée).
      if(ref.payer&&trnUrlPaiement(ref.payer)){ btn.textContent="Ouverture de HelloAsso…"; location.assign(ref.payer); return; }
      trnInscritsResume(s,p,liste,frais,d.tel,(hote&&p.serie)?null:function(){ s.modal.remove(); trnInscrireEquipe(p,apres,hote); });
      if(ref.deja){ var dj=document.createElement("div"); dj.style.cssText="margin:0 0 10px;padding:10px 12px;border-radius:12px;border:2px solid #d97706;font-size:13px;font-weight:700;color:var(--txt)"; dj.textContent="Cette équipe était déjà enregistrée : elle n'a pas été ajoutée une deuxième fois."; s.body.insertBefore(dj,s.body.firstChild); }
      if(apres) apres();
    }).catch(function(e){ btn.disabled=false; btn.textContent=libEnvoi; askAlert(e&&e.code==="paiement"?"Le paiement en ligne ne répond pas : l'équipe n'est pas inscrite. Réessayez dans un instant ou contactez l'organisateur.":e&&e.code==="doublon"?"Une équipe « "+d.nom+" » est déjà inscrite en "+d.cat+". Contactez l'organisateur si ce n'est pas la vôtre.":e&&e.code==="doublon_tel"?"Ce numéro de téléphone a déjà inscrit une équipe. Contactez l'organisateur pour la modifier.":e&&e.code==="doublon_joueurs"?"Une équipe avec ces joueurs est déjà inscrite en "+d.cat+".":e&&e.code==="trop"?"Trop d'envois depuis cet appareil : réessayez plus tard.":e&&e.code==="complet"?"Cette catégorie est complète.":e&&e.code==="ids"?"Il manque un numéro de licence ou un profil FIBA : vérifiez chaque joueur.":e&&e.code==="annee"?"Une année de naissance ne correspond pas à la catégorie : vérifiez-les.":"Envoi impossible : les inscriptions sont peut-être fermées. Contactez le club."); });
    };
    // Page envoyée aux joueurs : on fait confirmer le tournoi avant d'envoyer (plusieurs sont ouverts la même semaine).
    if(!hote) return partir();
    askConfirm("Vous inscrivez « "+d.nom+" » ("+d.cat+") à : "+String(p.titre||"")+", "+evtDateTxt(p)+". C'est le bon tournoi ?",{confirmText:"Oui, envoyer"}).then(function(ok){ if(ok) partir(); });
  }));
}
// Équipes reprises d'un stop à l'autre : gardées sur le téléphone de la personne qui inscrit (jamais publiées).
// Les numéros de licence et profils FIBA ne sont PAS gardés.
function trnEquipeNet(x){
  var t=function(v,n){ return String(v==null?"":v).slice(0,n); };
  return {nom:t(x.nom,40),club:t(x.club,50),cat:t(x.cat,20),prenom:t(x.prenom,29),contact:t(x.contact,30),tel:t(x.tel,20),email:t(x.email,100),
    joueurs:(Array.isArray(x.joueurs)?x.joueurs:[]).slice(0,7).map(function(j){ var o={n:t(j&&j.n,3),p:t(j&&j.p,20)}; if(j&&j.a) o.a=t(j.a,4); return o; })};
}
function trnEquipesLire(clubId){ try{ var l=JSON.parse(localStorage.getItem("gm_serie_equipes_"+clubId)||"[]"); return Array.isArray(l)?l.filter(function(x){ return x&&x.nom; }).map(trnEquipeNet):[]; }catch(e){ return []; } }
function trnEquipeGarder(clubId,x){
  var n=trnEquipeNet(x), l=trnEquipesLire(clubId).filter(function(y){ return !(y.nom===n.nom&&y.cat===n.cat); }); l.unshift(n);
  try{ localStorage.setItem("gm_serie_equipes_"+clubId,JSON.stringify(l.slice(0,4))); }catch(e){}
}
function trnEquipeProposer(avant,p,reprendre){
  var l=trnEquipesLire(p.clubId); if(!l.length) return;
  var box=document.createElement("div"); box.id="ti-reprise"; box.style.cssText="border:2px solid #E8670A;border-radius:14px;padding:12px;margin-bottom:14px";
  var t=document.createElement("div"); t.style.cssText="font-size:14px;font-weight:900;color:var(--txt);margin-bottom:8px"; t.textContent="Déjà venu ? Reprenez votre équipe"; box.appendChild(t);
  l.forEach(function(x){ var b=gmBtn(x.nom+" · "+x.cat,"primary",function(){ reprendre(x); }); b.setAttribute("data-notr",""); b.style.width="100%"; b.style.marginBottom="6px"; box.appendChild(b); });
  var o=document.createElement("button"); o.type="button"; o.className="comp-btn"; o.classList.add("comp-btn-lien"); o.textContent="Effacer de ce téléphone"; o.addEventListener("click",function(){ try{ localStorage.removeItem("gm_serie_equipes_"+p.clubId); }catch(e){} box.remove(); }); box.appendChild(o);
  avant.parentNode.insertBefore(box,avant);
}
// Coordonnées du responsable gardées le temps de la visite : « Inscrire une autre équipe » les remet.
var TRN_INSCR_MEMO={};
// Lien envoyé aux joueurs pour un stop 3x3 Series : une vraie page. Logo 3x3 Series en grand, logo du club petit en
// haut à gauche, et le tournoi choisi bien visible, avec les autres tournois ouverts pour en changer.
function trnPageInscription(el,p){
  var pid=p.clubId+"__"+p.eventId;
  var visuel=p.serie?'<img src="img/series3x3.png" alt="3x3 Series" style="width:min(230px,60vw);height:auto;display:block;margin:0 auto">':'';
  el.innerHTML='<div id="ti-tete" style="position:relative;background:linear-gradient(135deg,#1b1410,#7a2f05 60%,#E8670A);color:#fff;text-align:center;padding:calc(18px + env(safe-area-inset-top,0px)) 18px 20px">'+
      '<div style="position:absolute;left:14px;top:calc(12px + env(safe-area-inset-top,0px));background:#fff;border-radius:10px;padding:2px">'+clubLogoHtml(38)+'</div>'+visuel+
      '<div style="display:inline-block;margin-top:12px;padding:5px 14px;border-radius:20px;background:#fff;color:#7a2f05;font-size:12px;font-weight:900;letter-spacing:1px;text-transform:uppercase">'+(p.serie?"3x3 Series":"Tournoi")+'</div>'+
      '<div data-notr style="font-size:24px;font-weight:900;line-height:1.15;margin-top:8px">'+authEsc(p.titre||"")+'</div>'+
      '<div data-noic style="font-size:14px;margin-top:6px">'+authEsc(evtDateTxt(p))+(p.lieu?'<br>'+authEsc(p.lieu):'')+(p.adresse?'<br>'+authEsc(p.adresse):'')+'</div>'+
    '</div><div style="max-width:560px;margin:0 auto;padding:14px 16px 48px"><div id="ti-choix"></div><div id="ti-page"></div>'+
    '<a href="'+authEsc(gmUrl(TRN_URL_BASE+encodeURIComponent(pid)))+'" style="display:block;text-align:center;margin-top:18px;font-size:13px;font-weight:700;color:var(--txt2)">Voir les équipes, le planning et le classement</a></div>';
  var z=el.querySelector("#ti-page");
  trnChoixTournoi(el,p);
  if(trnInscrOuvertes(p)&&(p.catsInscr||[]).length) trnInscrireEquipe(p,null,z);
  else z.innerHTML='<div style="text-align:center;padding:24px 6px;font-size:15px;font-weight:800;color:var(--txt)">Les inscriptions sont fermées.</div>';
}
// Autres tournois du club ouverts aux inscriptions (fonction trnPublic) : un appui change de tournoi sur la même page.
function trnChoixTournoi(el,p){
  var pid=p.clubId+"__"+p.eventId, z=el.querySelector("#ti-choix"); if(!z) return;
  (p.autres?Promise.resolve({l:p.autres}):window.GM_DEMO?Promise.resolve({l:[]}):trnSecours({action:"ouverts",clubId:p.clubId})).then(function(r){
    var l=(r&&r.l)||[]; if(!l.some(function(x){ return x.pid!==pid; })) return;
    z.innerHTML='<div class="form-label" style="margin-bottom:6px">Je m\'inscris à</div><div style="display:flex;gap:8px;overflow-x:auto;padding-bottom:4px;margin-bottom:12px">'+l.map(function(x){
      var on=x.pid===pid, d=x.date?new Date(x.date+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short"}):"";
      return '<button type="button" data-pid="'+authEsc(x.pid)+'" aria-pressed="'+on+'" style="flex:0 0 auto;min-width:130px;text-align:left;padding:10px 12px;border-radius:12px;cursor:pointer;border:'+(on?"2.5px solid #E8670A":"1.5px solid var(--bdr)")+';background:'+(on?"color-mix(in srgb, #E8670A 14%, var(--card))":"var(--card)")+';color:var(--txt)">'+
        '<div style="font-size:10.5px;font-weight:900;letter-spacing:.6px;text-transform:uppercase;color:'+(x.serie?"#b85407":"var(--mut)")+'">'+(x.serie?"3x3 Series":"Tournoi")+(on?" ✓":"")+'</div>'+
        '<div data-notr style="font-size:13px;font-weight:800;margin-top:2px">'+authEsc(x.titre)+'</div><div data-noic style="font-size:12px;color:var(--mut)">'+authEsc(d)+'</div></button>';
    }).join("")+'</div>';
    Array.prototype.forEach.call(z.querySelectorAll("button[data-pid]"),function(b){ b.addEventListener("click",function(){
      var cible=b.getAttribute("data-pid"); if(cible===pid) return;
      // Ce qui est déjà tapé suit sur l'autre tournoi (le nom d'équipe et les coordonnées).
      var memo={}; ["ti-club","ti-prenom","ti-contact","ti-tel","ti-email"].forEach(function(id){ var x=document.getElementById(id); if(x) memo[id]=x.value; }); TRN_INSCR_MEMO[cible]=memo;
      var aller=function(q){ if(!q) return; try{ history.replaceState(null,"","?trn="+encodeURIComponent(cible)+"&inscrire=1"); }catch(e){} q.autres=p.autres; window.__trnPageInscr(el,q); };
      b.style.opacity=".5";
      (window.__trnSecours?trnSecours({action:"page",pid:cible}).then(function(x){ return x.page; }):trnAvecDelai(window.fbGetDoc(window.fbDoc(window.fbDb,"trn_pages",cible)),6500).then(function(s){ return s.exists()?s.data():null; }).catch(function(){ return trnSecours({action:"page",pid:cible}).then(function(x){ return x.page; }); }))
        .then(aller,function(){ b.style.opacity="1"; askAlert("Connexion impossible. Réessayez dans un instant."); });
    }); });
  }).catch(function(){});
}
window.__trnPageInscr=trnPageInscription;
// Catégorie en deux temps sur le formulaire public : le niveau (U11), puis Filles / Garçons / Mixte.
// Le <select> d'origine (#ti-cat, toutes les catégories publiées) est caché et reçoit la valeur finale.
function trnGenreUi(sel){
  if(!sel) return null;
  var tous=Array.prototype.map.call(sel.options,function(o){ return o.value; });
  if(!tous.some(function(c){ return trnGenreCat(c); })) return null;
  var grp=sel.closest(".form-group")||sel.parentNode; grp.style.display="none";
  var box=document.createElement("div"); grp.parentNode.insertBefore(box,grp.nextSibling);
  box.innerHTML='<div class="form-group"><label class="form-label" for="ti-niv">Catégorie *</label><select class="form-select" id="ti-niv"></select></div>'+
    '<div class="form-group"><div class="form-label">Filles ou garçons *</div><div class="ti-gen" style="display:flex;gap:8px;flex-wrap:wrap"></div></div>';
  var niv=box.querySelector("#ti-niv"), gen=box.querySelector(".ti-gen"), choix=sel.value;
  function etats(){ var o={}; Array.prototype.forEach.call(sel.options,function(x){ o[x.value]={dis:x.disabled,plus:String(x.textContent||"").slice(x.value.length).trim()}; }); return o; }
  function poser(cat){ choix=cat; sel.value=cat; if(sel.value!==cat) sel.selectedIndex=-1; sel.dispatchEvent(new Event("change")); peindreGenres(); }
  function peindreGenres(){
    var et=etats(), g=trnCatsGrouper(tous).filter(function(x){ return x.niv===niv.value; })[0];
    gen.innerHTML=""; if(!g) return;
    var libres=g.opts.filter(function(o){ return !et[o.cat].dis; });
    if(!choix&&libres.length===1){ choix=libres[0].cat; sel.value=choix; sel.dispatchEvent(new Event("change")); }
    g.opts.forEach(function(o){
      var b=document.createElement("button"); b.type="button";
      var coul=o.g?TRN_GENRE_COUL[o.g]:"#878787", on=choix===o.cat, dis=et[o.cat].dis;
      b.style.cssText="flex:1 1 90px;padding:12px 10px;border-radius:12px;font-size:14px;font-weight:800;cursor:"+(dis?"default":"pointer")+";border:"+(on?"2.5px":"1.5px")+" solid "+coul+";background:"+(on?"color-mix(in srgb, "+coul+" 16%, var(--card))":"var(--card)")+";color:"+(dis?"var(--mut)":coul)+";opacity:"+(dis?".5":"1");
      b.disabled=dis;
      b.innerHTML=(o.g==="F"?"Filles":o.g==="M"?"Garçons":"Mixte")+(et[o.cat].plus?'<div style="font-size:11px;font-weight:700;color:var(--mut)" data-notr>'+authEsc(et[o.cat].plus)+'</div>':'');
      b.addEventListener("click",function(){ poser(o.cat); });
      gen.appendChild(b);
    });
  }
  function repeindre(){
    var et=etats(), v=niv.value;
    niv.innerHTML=trnCatsGrouper(tous).map(function(x){ var dis=x.opts.every(function(o){ return et[o.cat].dis; }); return '<option value="'+authEsc(x.niv)+'"'+(dis?' disabled':'')+'>'+authEsc(x.niv)+(dis?' (complet)':'')+'</option>'; }).join("");
    if(v&&Array.prototype.some.call(niv.options,function(o){ return o.value===v&&!o.disabled; })) niv.value=v;
    else { var lib=Array.prototype.find.call(niv.options,function(o){ return !o.disabled; }); if(lib) niv.value=lib.value; }
    if(choix&&(trnCatBase(choix)!==niv.value||(et[choix]&&et[choix].dis))){ choix=""; sel.selectedIndex=-1; sel.dispatchEvent(new Event("change")); }
    peindreGenres();
  }
  niv.addEventListener("change",function(){ choix=""; sel.selectedIndex=-1; sel.dispatchEvent(new Event("change")); peindreGenres(); });
  choix=""; sel.selectedIndex=-1;
  repeindre();
  return {repeindre:repeindre, choisir:function(cat){
    if(!Array.prototype.some.call(sel.options,function(o){ return o.value===cat&&!o.disabled; })) return;
    niv.value=trnCatBase(cat); poser(cat); }};
}
// Équipes inscrites depuis cet appareil pour ce tournoi (le résumé les montre toutes).
function trnInscritsAjouter(pid,x){
  var tout={}; try{ tout=JSON.parse(localStorage.getItem("gm_trn_inscrits")||"{}")||{}; }catch(e){}
  var l=(tout[pid]||[]).filter(function(y){ return y&&y.code!==x.code||!x.code; }); l.unshift(x); l=l.slice(0,20);
  tout[pid]=l; try{ localStorage.setItem("gm_trn_inscrits",JSON.stringify(tout)); }catch(e){}
  return l;
}
function trnLienPlanEquipe(pid,code){ return TRN_URL_BASE+encodeURIComponent(pid)+"&c="+code; }
// Résumé après inscription : une carte par équipe, sur fond rose (filles), bleu (garçons) ou gris (mixte),
// avec son lien et son QR code à transmettre à son coach (un lien différent par équipe).
function trnInscritsResume(s,p,liste,frais,tel,autre){
  var pid=p.clubId+"__"+p.eventId, tons={F:["#FBEAF0","#ED93B1","#72243E"],M:["#E6F1FB","#85B7EB","#0C447C"],"":["#F1F1EF","#D1D1D1","#2C2C2C"]};
  var att=(liste[0]&&parseInt(liste[0].attente,10))||0;
  if(att) s.body.innerHTML='<div style="text-align:center;padding:14px 6px 6px"><div style="font-size:18px;font-weight:900;color:#b45309">⏳ Sur liste d\'attente</div><div style="font-size:13px;color:var(--txt2);margin-top:8px;line-height:1.5">La catégorie est complète. Le club vous contacte au <span data-notr>'+authEsc(tel)+'</span> si une place se libère. Ne payez rien pour l\'instant.</div></div>';
  else s.body.innerHTML='<div style="text-align:center;padding:14px 6px 6px"><div style="font-size:18px;font-weight:900;color:var(--txt)">✅ Demande envoyée</div><div style="font-size:13px;color:var(--txt2);margin-top:8px;line-height:1.5">Le club valide les équipes et publie les poules et le planning. Vous serez contacté au <span data-notr>'+authEsc(tel)+'</span> si besoin.</div></div>';
  var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.45;margin:10px 0 8px";
  t.textContent=liste.length>1?"Vos équipes : chacune a son lien. Envoyez à chaque coach le lien de son équipe.":"Envoyez ce lien au coach de l'équipe : le jour du tournoi, il voit son planning.";
  s.body.appendChild(t);
  // Confirmation d'arrivée demandée par le club : message bien visible (le jour J, sans confirmation l'équipe est retirée).
  if(p.arriveeOn&&Number(p.arriveeLimiteMs)>0){
    var av=document.createElement("div"); av.style.cssText="margin:0 0 12px;padding:12px 14px;border-radius:12px;border:2px solid #d97706;background:rgba(217,119,6,.10);color:var(--txt)";
    var av1=document.createElement("div"); av1.style.cssText="font-size:14px;font-weight:900"; av1.textContent="Important : le jour du tournoi";
    var av2=document.createElement("div"); av2.style.cssText="font-size:13px;line-height:1.5;margin-top:4px";
    av2.appendChild(document.createTextNode("Le coach confirme l'arrivée de son équipe avant "));
    var av3=document.createElement("b"); av3.setAttribute("data-notr",""); av3.textContent=new Date(Number(p.arriveeLimiteMs)).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}); av2.appendChild(av3);
    av2.appendChild(document.createTextNode(", avec le bouton « Nous sommes arrivés » du lien de l'équipe. Sans confirmation, l'équipe est retirée du tournoi."));
    av.appendChild(av1); av.appendChild(av2); s.body.appendChild(av);
  }
  liste.forEach(function(x,i){
    var ton=tons[trnGenreCat(x.cat)]||tons[""];
    var card=document.createElement("div"); card.style.cssText="background:"+ton[0]+";border:1.5px solid "+ton[1]+";border-radius:16px;padding:14px;margin-bottom:10px;color:"+ton[2];
    var lien=x.code?trnLienPlanEquipe(pid,x.code):"", lienEq=x.code?TRN_EQUIPE_URL+x.code:"";
    card.innerHTML='<div style="display:flex;gap:12px;align-items:flex-start"><div style="flex:1;min-width:0"><div style="font-size:17px;font-weight:900;overflow-wrap:anywhere" data-notr>'+authEsc(x.nom)+'</div>'+
      '<div style="font-size:12.5px;font-weight:700;margin-top:2px" data-notr>'+authEsc([x.cat,x.club].filter(Boolean).join(" · "))+'</div>'+
      (x.nj?'<div style="font-size:12px;margin-top:2px">👕 '+x.nj+' joueur'+(x.nj>1?'s':'')+'</div>':'')+
      (x.code?'<div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:.6px;margin-top:8px;opacity:.8">Code « Mon équipe »</div><div style="font-family:monospace;font-size:22px;font-weight:900;letter-spacing:4px">'+authEsc(x.code)+'</div>':'')+
      (x.attente?'<div style="font-size:12px;font-weight:900;margin-top:6px">⏳ Liste d\'attente</div>':'')+
      (i===0&&liste.length>1?'<div style="font-size:11px;font-weight:800;margin-top:6px">Nouvelle</div>':'')+'</div>'+
      (x.code?'<div class="ti-qr" style="flex:0 0 auto;background:#fff;padding:6px;border-radius:10px"></div>':'')+'</div>';
    s.body.appendChild(card);
    if(x.code){
      var q=card.querySelector(".ti-qr");
      if(typeof QRCode!=="undefined"){ try{ new QRCode(q,{text:lien,width:96,height:96,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(e){ q.style.display="none"; } } else q.style.display="none";
      var txt=(p.titre||"Tournoi")+" : équipe "+x.nom+" ("+x.cat+"). Planning de l'équipe : "+lien+" . Modifier les joueurs : "+lienEq+" (code "+x.code+").";
      var r=gmRow(card); r.style.marginTop="10px";
      r.appendChild(gmBtn("WhatsApp","primary",function(){ gmWhatsApp(txt); }));
      r.appendChild(gmBtn("SMS","soft",function(){ location.href="sms:?&body="+encodeURIComponent(txt); }));
      r.appendChild(gmBtn("Copier le lien","soft",function(){ if(typeof copyToClipboard==="function") copyToClipboard(lien); }));
      var a=document.createElement("a"); a.href=gmUrl(lien); a.textContent="Voir le planning de l'équipe"; a.style.cssText="display:inline-block;margin-top:8px;font-size:12.5px;font-weight:800;color:"+ton[2];
      card.appendChild(a);
    }
  });
  if(frais>0&&!att){ var fr=document.createElement("div"); fr.style.cssText="font-size:13px;color:var(--txt);line-height:1.5;margin:4px 0 10px";
    fr.innerHTML='Frais d\'inscription : <b>'+authEsc(String(Math.round(frais*100)/100).replace(".",","))+' € par équipe</b>'+(p.infoPaiement?'<div style="color:var(--txt2);font-size:12px;margin-top:3px" data-notr>'+authEsc(p.infoPaiement)+'</div>':''); s.body.appendChild(fr); trnBoutonPayer(fr,p); }
  if(autre) gmRow(s.body).appendChild(gmBtn("+ Inscrire une autre équipe","soft",function(){ autre(); }));
}
// Staff : demandes d'inscription reçues par le lien.
function trnDemandesEquipes(eid){
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"trn_inscriptions"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("eventId","==",String(eid)))).then(function(snap){
    var l=[]; snap.forEach(function(d){ var x=d.data(); x._id=d.id; l.push(x); }); l.sort(function(a,b){ return (a.at||0)-(b.at||0); }); return l;
  });
}
function trnRendreDemandes(box,eid,apres){
  trnDemandesEquipes(eid).then(function(l){
    if(!l.length){ box.innerHTML=""; return; }
    box.innerHTML="";
    gmSection(box,"Demandes reçues par le lien · "+l.length);
    // La liste d'attente passe après les autres demandes, dans l'ordre d'arrivée.
    var rangs={}; l=l.filter(function(x){ return x.attente!==true; }).concat(l.filter(function(x){ return x.attente===true; }));
    l.forEach(function(x){
      var card=gmCard(); card.style.padding="10px 12px";
      card.innerHTML='<div style="font-size:13.5px;font-weight:800;color:var(--txt)">'+trnGenrePoint(x.cat)+authEsc(x.nom)+' <span style="font-weight:700;color:var(--mut);font-size:12px">· '+authEsc(x.cat)+'</span></div>'+
        '<div style="font-size:12px;color:var(--txt2);margin-top:2px">'+authEsc(x.club)+' · '+authEsc(x.contact)+' · '+authEsc(x.tel)+(x.email?' · '+authEsc(x.email):'')+(x.imageOk===false?' · <b style="color:var(--red)">pas de photos</b>':x.imageOk===true?' · photos OK':'')+(x.joueurs&&x.joueurs.length?' · 👕 '+x.joueurs.length+' joueur'+(x.joueurs.length>1?'s':''):'')+'</div>';
      if(x.joueurs&&typeof trnIdsNet==="function"&&trnIdsNet(x.joueurs).some(function(j){ return j.l||j.f; })){
        var dI=document.createElement("details"); dI.style.cssText="font-size:12.5px;color:var(--txt);margin-top:6px;line-height:1.6"; dI.innerHTML='<summary style="cursor:pointer;font-weight:700">Licences et profils FIBA</summary>'+trnIdsHtml(trnIdsNet(x.joueurs)); card.appendChild(dI);
      }
      // Joueur (prénom + année) déjà dans une équipe acceptée ou une autre demande.
      if(typeof trnJoueursEnDouble==="function"&&x.joueurs){
        var ev=(typeof getEvents==="function"?getEvents():[]).find(function(z){ return z.id===eid; });
        var autres=(ev?trnCfg(ev).equipes:[]).concat(l.filter(function(y){ return y!==x; })).map(function(q){ return {nom:q.nom,joueurs:q.joueurs}; });
        var dbl=trnJoueursEnDouble([{nom:"\u0001",joueurs:x.joueurs}].concat(autres)).filter(function(z){ return z.equipes.indexOf("\u0001")>=0; });
        if(dbl.length){ var w=document.createElement("div"); w.setAttribute("data-notr",""); w.style.cssText="font-size:12px;font-weight:700;color:var(--red);margin-top:4px";
          w.textContent="⚠ "+dbl.map(function(z){ return z.p+" ("+z.a+") : "+z.equipes.filter(function(n){ return n!=="\u0001"; }).join(", "); }).join(" · "); card.appendChild(w); }
      }
      if(x.attente===true){ rangs[x.cat]=(rangs[x.cat]||0)+1; var da=document.createElement("div"); da.style.cssText="font-size:12px;font-weight:900;margin-top:4px;color:#b45309"; da.textContent="⏳ Liste d'attente n°"+rangs[x.cat]; card.appendChild(da); }
      var qf=typeof serieQualifEquipe==="function"?serieQualifEquipe(eid,x.nom,x.cat):null;
      if(qf){ var dq=document.createElement("div"); dq.style.cssText="font-size:12px;font-weight:800;margin-top:4px;color:"+(qf.q?"var(--dkg)":"var(--red)");
        dq.textContent=qf.q?"Qualifiée pour la finale ("+qf.rang+"e)":qf.rang?"Non qualifiée pour la finale ("+qf.rang+"e)":"Non qualifiée : pas au classement"; card.appendChild(dq); }
      var r=gmRow(card); r.style.marginTop="8px";
      if(x.paie){ var dp=document.createElement("div"); dp.style.cssText="font-size:12px;font-weight:900;margin-top:4px;color:"+(x.paie==="paye"?"var(--dkg)":"var(--red)");
        dp.textContent=x.paie==="paye"?"✅ Payé en ligne":"Paiement en cours : pas encore inscrite"; card.appendChild(dp); }
      r.appendChild(gmBtn("Accepter","primary",function(btn){
        var ev2=getEvents().find(function(z){ return z.id===eid; }), c=trnCfg(ev2), eq=c.equipes.slice();
        var mx=((typeof serieMaxCats==="function"?serieMaxCats(ev2,c.inscr&&c.inscr.max,[x.cat]):(c.inscr&&c.inscr.max))||{})[x.cat];
        // Jamais deux fois la même équipe (double appui sur « Accepter », ou demande envoyée en double).
        if(trnEquipeExiste(eq,x.nom,x.cat)) return askConfirm("« "+x.nom+" » est déjà dans le tournoi en "+x.cat+". Supprimer cette demande en double ?",{danger:true,confirmText:"Supprimer la demande"}).then(function(ok){
          if(ok) window.fbDeleteDoc(window.fbDoc(window.fbDb,"trn_inscriptions",x._id)).catch(function(){}).then(apres);
        });
        var accepter=function(sansPaie){
        // Paiement obligatoire pas reçu : accepter reste possible (payé autrement), mais en le sachant.
        if(x.paie==="attente"&&!sansPaie) return askConfirm("Le paiement en ligne n'est pas arrivé. Accepter quand même cette équipe ?",{confirmText:"Accepter"}).then(function(ok){ if(ok) accepter(true); });
        btn.disabled=true;
        var nq={id:"q"+Date.now().toString(36)+Math.random().toString(36).slice(2,4),nom:x.nom,club:x.club,cat:x.cat,source:"lien",contact:x.contact,tel:x.tel,email:x.email||""};
        if(typeof x.imageOk==="boolean") nq.imageOk=x.imageOk;
        if(x.joueurs&&typeof trnJoueursNet==="function"){ nq.joueurs=trnJoueursTri(trnJoueursNet(x.joueurs)); nq.joueursLe=x.at||Date.now(); }
        if(x.code){ nq.code=String(x.code).slice(0,6); window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_equipes",nq.code),{equipeId:nq.id}).catch(function(){}); }
        eq.push(nq);
        trnSauver(eid,{equipes:eq});
        // Liste éventuellement modifiée depuis par le responsable (code « Mon équipe »).
        // Page publiée AVANT de supprimer la demande : le compte des places (fonction trnPublic) ne baisse jamais à tort.
        (typeof trnPublier==="function"?trnPublier(eid).catch(function(){}):Promise.resolve())
          .then(function(){ return window.fbDeleteDoc(window.fbDoc(window.fbDb,"trn_inscriptions",x._id)).catch(function(){}); })
          .then(function(){ return typeof trnSyncJoueurs==="function"?trnSyncJoueurs(eid):null; }).then(apres,apres);
        };
        // Catégorie déjà pleine : on peut accepter, mais en le sachant.
        if(typeof serieStopListe==="function"&&serieStopListe(ev2)&&mx>0&&eq.filter(function(q){ return q.cat===x.cat; }).length>=mx)
          return askConfirm("La catégorie est complète. Accepter cette équipe quand même ?",{confirmText:"Accepter"}).then(function(ok){ if(ok) accepter(); });
        accepter();
      }));
      r.appendChild(gmBtn("Refuser","danger",function(){
        askConfirm("Refuser l'équipe « "+x.nom+" » ? Pensez à prévenir "+x.contact+" ("+x.tel+")."+(x.paie==="paye"?" Elle a payé en ligne : remboursez-la depuis HelloAsso.":""),{danger:true,confirmText:"Refuser"}).then(function(ok){
          if(ok) window.fbDeleteDoc(window.fbDoc(window.fbDb,"trn_inscriptions",x._id)).catch(function(){}).then(apres);
        });
      }));
      box.appendChild(card);
    });
  }).catch(function(){ box.innerHTML=""; });
}

// Feuille imprimable : un QR code par équipe (planning personnel, ?eq=), à distribuer le jour J.
function trnEquipesQrPdf(eid){
  if(typeof window.jspdf==="undefined") return askAlert("Chargement du générateur PDF, réessayez dans quelques secondes");
  var e=getEvents().find(function(x){ return x.id===eid; })||{}, eqs=trnCfg(e).equipes.slice().sort(function(a,b){ return String(a.cat||"").localeCompare(String(b.cat||""))||String(a.nom||"").localeCompare(String(b.nom||"")); });
  if(!eqs.length) return askAlert("Aucune équipe dans le tournoi.");
  var doc=new window.jspdf.jsPDF(), rgb=clubPdfRgb(), W=210, colW=88, h=60, x0=14, y0=34, n=0;
  function entete(){ doc.setFont("helvetica","bold"); doc.setFontSize(16); doc.setTextColor.apply(doc,rgb); doc.text((e.titre||"Tournoi")+" - planning des équipes",14,18);
    doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(110,110,110); doc.text("Scannez le QR code de votre équipe : son planning, ses scores et son classement s'affichent.",14,25); }
  entete();
  eqs.forEach(function(q,i){
    var col=n%2, lig=Math.floor(n/2)%4;
    if(n>0&&n%8===0){ doc.addPage(); entete(); }
    var x=x0+col*(colW+6), y=y0+lig*(h+3);
    doc.setDrawColor(210,210,210); doc.roundedRect(x,y,colW,h,3,3);
    var qrx=(typeof afQr==="function")?afQr(trnLienEquipeBrut(eid,q.id)):null, src=qrx&&(qrx.toDataURL?qrx.toDataURL("image/png"):qrx.src);
    if(src){ try{ doc.addImage(src,"PNG",x+4,y+4,42,42,"eq"+q.id,"FAST"); }catch(err){} }
    doc.setFont("helvetica","bold"); doc.setFontSize(11); doc.setTextColor(20,20,20); doc.text(doc.splitTextToSize(q.nom||"Équipe",colW-8).slice(0,2),x+4,y+52);
    doc.setFont("helvetica","normal"); doc.setFontSize(8.5); doc.setTextColor(110,110,110); doc.text(doc.splitTextToSize([q.cat,q.club].filter(Boolean).join(" - "),colW-8)[0]||"",x+4,y+58);
    doc.setFont("helvetica","bold"); doc.setFontSize(9); doc.setTextColor.apply(doc,rgb); doc.text("Planning",x+50,y+12);
    n++;
  });
  doc.save(clubSlug()+"_tournoi_qr_equipes.pdf");
}

// trnGenreCat, trnGenrePoint : js/14e-tournoi.js.
