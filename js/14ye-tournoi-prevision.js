/* ===== 14ye-tournoi-prevision.js — Tournoi : prévision de la journée avant de générer le planning =====
 * Heure de fin estimée d'après les équipes inscrites et les réglages, avec des leviers chiffrés : terrains, durée des
 * matchs, battement, poules, concours. Rien n'est enregistré tant que le staff n'appuie pas sur « Garder ces réglages ».
 * La prévision est le VRAI planning (trnGenerer, js/14e) calculé en mémoire : elle ne peut pas diverger du résultat. */

// Réglages modifiés : m = {terrains, duree (min en plus ou en moins par période), battement, poules:{cat:n}, concours (nombre ajouté)}.
function trnPrevModifier(c,m){
  m=m||{};
  var o=Object.assign({},c), cats=Object.assign({},c.cats);
  if(m.terrains) o.terrains=Math.max(1,Math.min(12,m.terrains));
  if(m.battement!=null) o.battement=Math.max(0,Math.min(60,m.battement));
  trnCatsDe(c.equipes).forEach(function(k){
    var eq=c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===k; }); if(eq.length<2) return;
    var cc=trnConfCat(c,k), nv=Object.assign({},c.cats[k]||{});
    if(m.duree) nv.duree=Math.max(cc.periodes>1?2:4,Math.min(80,cc.dureePer+m.duree));
    var p=(m.poules||{})[k];
    if(p&&p!==cc.nbPoules){
      nv.nbPoules=p;
      // La suite choisie n'existe pas forcément avec ce nombre de poules : on garde la plus proche.
      var ok=trnSuitesPossibles(p,Math.min.apply(null,trnPoules(eq,p).map(function(x){ return x.length; })),eq.length);
      if(ok.indexOf(cc.suite)<0) nv.suite=cc.suite==="aucune"?"aucune":ok.indexOf("demis")>=0?"demis":ok.indexOf("finale")>=0?"finale":"aucune";
    }
    cats[k]=nv;
  });
  o.cats=cats;
  if(m.concours>0){
    var base=trnGenerer(o), d=trnMin(o.debut)||540, f=trnMin(base.finReelle)||d, plus=[];
    for(var i=1;i<=m.concours;i++) plus.push({id:"pv"+Date.now().toString(36)+i,nom:"Concours",debut:trnHeure(Math.round((d+(f-d)*i/(m.concours+1))/5)*5),duree:20,terrains:[]});
    o.concours=(c.concours||[]).concat(trnConcoursNet(plus));
  }
  return o;
}
// {fin (minutes), finTxt, matchs, min / max de matchs de poule par équipe, cats:[{cat, fin}]} ou null (moins de 2 équipes).
function trnPrevision(c){
  var g=trnGenerer(c); if(!g.matchs.length) return null;
  var nb={}, parCat={};
  g.matchs.forEach(function(m){
    if(m.phase==="poule") [m.a,m.b].forEach(function(q){ if(q) nb[q]=(nb[q]||0)+1; });
    parCat[m.cat]=Math.max(parCat[m.cat]||0,trnMin(m.fin));
  });
  var v=Object.keys(nb).map(function(k){ return nb[k]; });
  // Un concours placé après le dernier match compte dans la journée.
  var fin=Math.max.apply(null,g.matchs.map(function(m){ return trnMin(m.fin); }).concat((c.concours||[]).map(function(k){ return trnMin(trnConcoursFin(k)); })));
  return {fin:fin,finTxt:trnHeure(fin),matchs:g.matchs.length,min:Math.min.apply(null,v),max:Math.max.apply(null,v),cats:Object.keys(parCat).map(function(k){ return {cat:k,fin:trnHeure(parCat[k])}; })};
}
function trnPrevEcart(n){ if(!n) return "même heure"; var a=Math.abs(n), t=a>=60?Math.floor(a/60)+" h"+(a%60?" "+("0"+a%60).slice(-2):""):a+" min"; return n<0?t+" plus tôt":t+" plus tard"; }

// Carte « Prévision de la journée » (onglets Équipes et Planning). clos = inscriptions fermées : elle s'annonce.
function trnPrevisionBloc(parent,eid,apres,clos){
  var c=trnCfg(trnEvenement(eid)), base=trnPrevision(c); if(!base) return null;
  var m={terrains:c.terrains,duree:0,battement:c.battement,poules:{},concours:0};
  var card=gmCard(); card.style.marginTop="12px"; card.setAttribute("data-prevision","1"); parent.appendChild(card);
  function calc(x){ return trnPrevision(trnPrevModifier(c,Object.assign({},m,x||{}))); }
  function change(){ return m.terrains!==c.terrains||m.duree||m.battement!==c.battement||m.concours||Object.keys(m.poules).length>0; }
  function peindre(){
    var p=change()?calc():base, voulu=trnMin(c.fin), tard=voulu!=null&&p.fin>voulu;
    card.innerHTML="";
    var h=document.createElement("div");
    h.innerHTML='<div style="font-size:11px;font-weight:900;letter-spacing:.8px;text-transform:uppercase;color:var(--mut)">'+(clos?"Inscriptions closes : prévision de la journée":"Prévision de la journée")+'</div>'+
      '<div style="display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-top:4px"><span style="font-size:13px;font-weight:700;color:var(--txt2)">Fin vers</span><span data-prev-fin style="font-size:40px;line-height:1;font-weight:900;font-variant-numeric:tabular-nums;color:'+(tard?"#d97706":"var(--grn)")+'">'+authEsc(p.finTxt)+'</span>'+
      (change()&&p.fin!==base.fin?'<span style="font-size:12.5px;font-weight:800;color:var(--txt2)">'+authEsc(trnPrevEcart(p.fin-base.fin))+'</span>':'')+'</div>'+
      '<div style="font-size:12px;color:var(--txt2);margin-top:6px;line-height:1.5"><span>'+authEsc(p.matchs+" matchs · "+(p.min===p.max?p.min:p.min+" à "+p.max)+" matchs de poule par équipe")+'</span>'+
      (p.cats.length>1?'<br>'+p.cats.map(function(k){ return '<b data-notr>'+authEsc(k.cat)+'</b> '+authEsc(k.fin); }).join(" · "):'')+
      (tard?'<br><b style="color:#b45309">'+authEsc("Après l'heure souhaitée ("+c.fin+")")+'</b>':'')+'</div>';
    card.appendChild(h);
    function levier(nom,valeur,moins,plus){
      var d=document.createElement("div"); d.style.cssText="display:flex;align-items:center;gap:8px;padding:9px 0;border-top:1px solid var(--bdr)";
      var t=document.createElement("div"); t.style.cssText="flex:1;min-width:0";
      var eff=[]; [moins,plus].forEach(function(o){ if(!o) return; var q=calc(o.maj); if(q) eff.push(o.lib+" : "+q.finTxt); });
      t.innerHTML='<div style="font-size:13px;font-weight:800;color:var(--txt)">'+authEsc(nom)+'</div><div style="font-size:11.5px;color:var(--mut);font-variant-numeric:tabular-nums">'+authEsc(eff.join(" · "))+'</div>';
      function b(txt,o,lab){ var x=document.createElement("button"); x.type="button"; x.textContent=txt; x.disabled=!o; x.setAttribute("aria-label",nom+" "+lab);
        x.style.cssText="width:40px;height:40px;flex-shrink:0;border-radius:12px;border:1.5px solid var(--bdr);background:var(--card);color:var(--txt);font-size:20px;font-weight:900;cursor:pointer;opacity:"+(o?1:.35);
        if(o) x.addEventListener("click",function(){ Object.assign(m,o.maj); peindre(); }); return x; }
      var v=document.createElement("div"); v.style.cssText="min-width:52px;text-align:center;font-size:15px;font-weight:900;color:var(--txt);font-variant-numeric:tabular-nums"; v.textContent=valeur;
      d.appendChild(t); d.appendChild(b("−",moins,"moins")); d.appendChild(v); d.appendChild(b("+",plus,"plus")); card.appendChild(d);
    }
    levier("Terrains",String(m.terrains),m.terrains>1?{lib:"−1",maj:{terrains:m.terrains-1}}:null,m.terrains<12?{lib:"+1",maj:{terrains:m.terrains+1}}:null);
    levier("Durée des matchs",(m.duree>0?"+":m.duree<0?"−":"")+Math.abs(m.duree)+" min",m.duree>-20?{lib:"−1 min",maj:{duree:m.duree-1}}:null,m.duree<20?{lib:"+1 min",maj:{duree:m.duree+1}}:null);
    levier("Battement entre les matchs",m.battement+" min",m.battement>0?{lib:"−1 min",maj:{battement:m.battement-1}}:null,m.battement<60?{lib:"+1 min",maj:{battement:m.battement+1}}:null);
    levier("Concours en plus (20 min)",String(m.concours),m.concours>0?{lib:"−1",maj:{concours:m.concours-1}}:null,m.concours<3?{lib:"+1",maj:{concours:m.concours+1}}:null);
    trnCatsDe(c.equipes).forEach(function(k){
      var n=c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===k; }).length; if(n<4) return;
      var max=Math.min(4,Math.floor(n/2)), cur=m.poules[k]||trnConfCat(c,k).nbPoules;
      function o(v,lib){ if(v<1||v>max) return null; var np=Object.assign({},m.poules); if(v===trnConfCat(c,k).nbPoules) delete np[k]; else np[k]=v; return {lib:lib,maj:{poules:np}}; }
      levier("Poules · "+k,String(cur),o(cur-1,"−1"),o(cur+1,"+1"));
    });
    if(change()){
      var r=gmRow(card);
      r.appendChild(gmBtn("Garder ces réglages","primary",function(){
        var n=trnPrevModifier(trnCfg(trnEvenement(eid)),m);
        trnSauver(eid,{terrains:n.terrains,typesTerrains:trnTypesTerrains(n.typesTerrains,n.terrains),battement:n.battement,cats:n.cats,concours:n.concours});
        showToast("Réglages gardés : générez le planning"); if(typeof apres==="function") apres();
      }));
      r.appendChild(gmBtn("Annuler","ghost",function(){ m={terrains:c.terrains,duree:0,battement:c.battement,poules:{},concours:0}; peindre(); }));
    }
  }
  peindre(); return card;
}
// Inscriptions par le lien closes (date limite passée) et planning pas encore fait : la prévision s'affiche d'elle-même.
function trnPrevisionClos(c,maintenant){ var l=c.inscr&&c.inscr.limite; return !!(c.inscr&&c.inscr.ouvert&&l&&(maintenant||Date.now())>new Date(l+"T23:59:59").getTime()); }
