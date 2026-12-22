/* ===== 14yd-tournoi-finales.js — Tournoi : choisir à la main les équipes d'un match de phase finale =====
 * En cas de contestation ou d'erreur, le staff remplace une équipe d'un quart, d'une demie, d'une finale ou d'un match
 * de classement PAS ENCORE COMMENCÉ. Le choix est posé sur le match lui-même (m.a / m.b) : trnResoudre (js/14f) et la
 * page publique le prennent déjà avant le calcul par les classements. m.a / m.b vides = calcul automatique.
 * Écrit dans l'événement par le staff seul (règles events / trn_pages) ; jamais proposé au public. */

// Équipes d'un match telles que le calcul automatique les donnerait (sans le choix à la main de CE match).
function trnFinalesAuto(matchs,poules,res,matchId){
  var l=matchs.map(function(m){ return m.id===matchId?Object.assign({},m,{a:null,b:null}):m; });
  return trnResoudre(l,poules,res)[matchId]||{a:null,b:null};
}
function trnFinalesManuel(m){ return !!(m&&m.phase==="finale"&&(m.a||m.b)); }
// Pose les équipes a et b (identifiants) sur un match de phase finale. Une équipe déjà attendue dans un autre match du
// même tour est échangée avec celle qu'elle remplace : personne ne joue deux fois, personne n'est oublié.
// statuts = {idMatch: "prevu"|"encours"|"termine"}. Pure : testée dans tests/metier/tournoi-finales.test.js.
function trnFinalesPoser(matchs,poules,res,statuts,matchId,a,b){
  var m=matchs.filter(function(x){ return x.id===matchId; })[0];
  if(!m||m.phase!=="finale") return {erreur:"Seuls les matchs de phase finale se choisissent à la main."};
  function commence(x){ var s=(statuts||{})[x.id]; return !!s&&s!=="prevu"; }
  if(commence(m)) return {erreur:"Ce match a déjà commencé. Remettez-le d'abord à zéro (Corriger le score)."};
  if(!a||!b) return {erreur:"Choisissez les deux équipes."};
  if(a===b) return {erreur:"Une équipe ne peut pas jouer contre elle-même."};
  var res0=res||{}, resolus=trnResoudre(matchs,poules,res0);
  function eq(x,k){ return x[k]||(resolus[x.id]&&resolus[x.id][k])||null; }
  var avant={a:eq(m,"a"),b:eq(m,"b")}, poses={}, echanges=[], sortantes=[avant.a,avant.b].filter(function(q){ return q&&q!==a&&q!==b; });
  poses[matchId]={a:a,b:b};
  var bloque=null;
  [a,b].forEach(function(q){
    if(q===avant.a||q===avant.b) return;
    matchs.forEach(function(x){
      if(x.id===matchId||x.cat!==m.cat||x.phase!=="finale"||(x.niveau||0)!==(m.niveau||0)) return;
      ["a","b"].forEach(function(k){
        if(eq(x,k)!==q) return;
        if(commence(x)){ bloque=x; return; }
        var rempl=sortantes.shift()||null;
        poses[x.id]=poses[x.id]||{a:eq(x,"a"),b:eq(x,"b")};
        poses[x.id][k]=rempl; echanges.push({match:x.id,label:x.label,sort:q,entre:rempl});
      });
    });
  });
  if(bloque) return {erreur:"Cette équipe joue déjà « "+bloque.label+" », qui a commencé."};
  var out=matchs.map(function(x){
    var p=poses[x.id]; if(!p) return x;
    // Un côté identique au calcul automatique reste automatique.
    var au=trnFinalesAuto(matchs,poules,res0,x.id);
    return Object.assign({},x,{a:p.a&&p.a!==au.a?p.a:null,b:p.b&&p.b!==au.b?p.b:null});
  });
  return {matchs:out,echanges:echanges};
}
function trnFinalesAutomatique(matchs,matchId){
  return matchs.map(function(x){ return x.id===matchId&&x.phase==="finale"?Object.assign({},x,{a:null,b:null}):x; });
}
// Fenêtre du staff (bouton « Changer les équipes » de l'onglet Jour J). d = donnees() de trnJourJ.
function trnFinalesChoisir(eid,matchId,d,codes,apres){
  if(!d) return;
  var c=d.c, m=c.matchs.filter(function(x){ return x.id===matchId; })[0]; if(!m) return;
  var s=gmSheet("Équipes · "+m.label), abs=trnAbsentes(d.e), r=d.resolus[m.id]||{};
  var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.45;margin-bottom:12px";
  t.textContent="En cas d'erreur ou de contestation, choisissez vous-même les deux équipes. La table de marque, la page publique et le grand écran suivent. Le code du match ne change pas.";
  s.body.appendChild(t);
  // Place en poule à côté du nom, pour décider les yeux sur le classement.
  var place={};
  (c.poules[m.cat]||[]).forEach(function(po){
    trnClassement(po.equipes,c.matchs.filter(function(x){ return x.cat===m.cat&&x.phase==="poule"&&x.poule===po.nom; }),d.res,c.points).forEach(function(l){ place[l.id]={rang:l.rang,poule:po.nom,pts:l.pts,diff:l.diff}; });
  });
  var eqs=c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===m.cat; }).sort(function(x,y){ var p=place[x.id]||{rang:99,poule:"Z"}, z=place[y.id]||{rang:99,poule:"Z"}; return p.rang-z.rang||String(p.poule).localeCompare(String(z.poule)); });
  function champ(lab,val){
    var g=document.createElement("div"); g.className="form-group"; var l=document.createElement("label"); l.className="form-label"; l.textContent=lab;
    var sel=document.createElement("select"); sel.className="form-input"; sel.setAttribute("data-notr","");
    sel.innerHTML='<option value="">-</option>'+eqs.map(function(q){ var p=place[q.id]; return '<option value="'+authEsc(q.id)+'">'+authEsc(q.nom+(p?" ("+p.rang+(p.rang===1?"er":"e")+" poule "+p.poule+", "+p.pts+" pts, "+(p.diff>0?"+":"")+p.diff+")":"")+(abs.indexOf(q.id)>=0?" - absente":""))+'</option>'; }).join("");
    sel.value=val||""; g.appendChild(l); g.appendChild(sel); s.body.appendChild(g); return sel;
  }
  var sa=champ("Première équipe",m.a||r.a), sb=champ("Deuxième équipe",m.b||r.b);
  function statuts(){ var o={}; (codes()||[]).forEach(function(x){ o[x.matchId]=x.statut; }); return o; }
  function enregistrer(matchs,msg){
    trnSauver(eid,{matchs:matchs},true); s.modal.remove();
    trnApresReplan(eid,codes(),d.res).then(function(){ showToast(msg); }).catch(function(err){ askAlert("Équipes changées, mais la page publique n'est pas à jour ("+((err&&err.code)||"réseau")+")."); }).then(function(){ if(typeof apres==="function") apres(); });
  }
  var row=gmRow(s.body);
  row.appendChild(gmBtn("Valider ces équipes","primary",function(){
    var c2=trnCfg(trnEvenement(eid)), p=trnFinalesPoser(c2.matchs,c.poules,d.res,statuts(),matchId,sa.value,sb.value);
    if(p.erreur) return askAlert(p.erreur);
    var txt=m.label+" : "+trnNom(c,sa.value)+" contre "+trnNom(c,sb.value)+"."+p.echanges.map(function(x){ return " "+x.label+" : "+(x.entre?trnNom(c,x.entre)+" prend la place de "+trnNom(c,x.sort):trnNom(c,x.sort)+" n'y joue plus")+"."; }).join("");
    askConfirm(txt,{title:"Changer les équipes ?",confirmText:"Valider"}).then(function(ok){ if(ok) enregistrer(p.matchs,"Équipes changées"); });
  }));
  if(trnFinalesManuel(m)) row.appendChild(gmBtn("Revenir au calcul automatique","soft",function(){ enregistrer(trnFinalesAutomatique(trnCfg(trnEvenement(eid)).matchs,matchId),"Le classement décide de nouveau"); }));
}
