/* ===== 14p-championnats.js — Compétition : championnats, import de l'export FBI, classement =====
 * Un « championnat » = une équipe du club dans une division (ex. DFU18-2). On l'alimente avec
 * l'export FBI « Rechercher rencontre » (Excel) : calendrier, salles, heures, scores.
 *   - Les matchs de NOTRE équipe deviennent des événements du planning (type "match", champKey
 *     = division|n° de match). Une réimportation met à jour scores / nouveaux matchs.
 *   - Date, heure et salle corrigées dans GM ne sont jamais écrasées : on compare avec la
 *     dernière valeur FBI (ev.fbi) ; si l'événement a été retouché, on n'y touche plus.
 *   - Un match sans date reste dans le championnat (« À confirmer ») jusqu'à ce qu'on la saisisse.
 *   - Toutes les rencontres du fichier (même d'autres équipes) sont gardées dans le championnat
 *     (`rencontres`) : si l'export couvre toute la poule, le classement se calcule tout seul.
 * Données : collection `championnats` (id = division + saison). Événements : collection `events`.
 * Le calcul (champLireFbi, champFusionner, champClassement) est pur : voir tests/metier.
 */
var CHAMP_CLE="asmb_championnats";
function getChampionnats(){ try{ return JSON.parse(localStorage.getItem(CHAMP_CLE)||"[]"); }catch(e){ return []; } }
function saveChampionnats(a){ localStorage.setItem(CHAMP_CLE,JSON.stringify(a)); fsWriteCollection("championnats",a); }

function champNorm(s){
  return String(s==null?"":s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g,"").replace(/[^a-z0-9]+/g," ").trim();
}
// « ASSOCIATION SPORTIVE MAGIQUE BASKET (6) » → {nom, num}
function champEquipe(s){
  var t=String(s==null?"":s).trim(), m=t.match(/^(.*?)\s*\((\d+)\)\s*$/);
  return m?{nom:m[1].trim(),num:parseInt(m[2],10)}:{nom:t,num:null};
}
function champDateIso(v){
  if(v==null||v==="") return "";
  if(v instanceof Date && !isNaN(v)) return v.getFullYear()+"-"+("0"+(v.getMonth()+1)).slice(-2)+"-"+("0"+v.getDate()).slice(-2);
  var s=String(v).trim(), m=s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
  if(m) return m[3]+"-"+("0"+m[2]).slice(-2)+"-"+("0"+m[1]).slice(-2);
  m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m?m[1]+"-"+m[2]+"-"+m[3]:"";
}
function champHeure(v){
  if(v==null||v==="") return "";
  if(typeof v==="number"&&v>=0&&v<1){ var mn=Math.round(v*1440); return ("0"+Math.floor(mn/60)).slice(-2)+":"+("0"+(mn%60)).slice(-2); }
  var m=String(v).trim().match(/^(\d{1,2})\s*[:hH]\s*(\d{2})/);
  return m?("0"+m[1]).slice(-2)+":"+m[2]:"";
}
function champScore(v){ var s=String(v==null?"":v).trim(); return /^\d+$/.test(s)?parseInt(s,10):null; }
function champOui(v){ return /^(oui|o|1|true|vrai|yes)$/.test(champNorm(v)); }

// Lit les lignes (tableau de tableaux) d'un export FBI « rechercherRencontre ».
// Renvoie {ok, erreur, division, rencontres:[...], candidats:[{nom,num,n}]}.
function champLireFbi(rows){
  var COL={division:"division",num:"n de match",eq1:"equipe 1",eq2:"equipe 2",date:"date de rencontre",heure:"heure",salle:"salle",emarque:"e marque v2",s1:"score 1",f1:"forfait 1",s2:"score 2",f2:"forfait 2"};
  var h=-1, idx={};
  for(var i=0;i<Math.min((rows||[]).length,10);i++){
    var heads=(rows[i]||[]).map(champNorm);
    if(heads.indexOf("equipe 1")>=0 && heads.indexOf("equipe 2")>=0){
      h=i; Object.keys(COL).forEach(function(k){ idx[k]=heads.indexOf(COL[k]); }); break;
    }
  }
  if(h<0) return {ok:false,erreur:"Ce fichier ne ressemble pas à l'export FBI « Rechercher rencontre » (colonnes Équipe 1 / Équipe 2 introuvables)."};
  var cell=function(r,k){ return idx[k]>=0?r[idx[k]]:""; };
  var rencontres=[], divisions={};
  for(var j=h+1;j<rows.length;j++){
    var r=rows[j]||[];
    var e1=champEquipe(cell(r,"eq1")), e2=champEquipe(cell(r,"eq2"));
    if(!e1.nom||!e2.nom) continue;
    var div=String(cell(r,"division")||"").trim(), num=String(cell(r,"num")==null?"":cell(r,"num")).trim();
    divisions[div]=(divisions[div]||0)+1;
    rencontres.push({
      key:div+"|"+num, division:div, num:num,
      e1:e1.nom, n1:e1.num, e2:e2.nom, n2:e2.num,
      date:champDateIso(cell(r,"date")), heure:champHeure(cell(r,"heure")), salle:String(cell(r,"salle")||"").trim(),
      emarque:String(cell(r,"emarque")||"").trim(),
      s1:champScore(cell(r,"s1")), s2:champScore(cell(r,"s2")), f1:champOui(cell(r,"f1")), f2:champOui(cell(r,"f2"))
    });
  }
  if(!rencontres.length) return {ok:false,erreur:"Aucune rencontre dans ce fichier."};
  var divNoms=Object.keys(divisions).sort(function(a,b){ return divisions[b]-divisions[a]; });
  // Équipes présentes, de la plus fréquente à la moins fréquente : la nôtre est en tête.
  var cnt={};
  rencontres.forEach(function(m){ [[m.e1,m.n1],[m.e2,m.n2]].forEach(function(p){ var k=p[0]+"|"+(p[1]==null?"":p[1]); cnt[k]=cnt[k]||{nom:p[0],num:p[1],n:0}; cnt[k].n++; }); });
  var candidats=Object.keys(cnt).map(function(k){ return cnt[k]; }).sort(function(a,b){ return b.n-a.n||a.nom.localeCompare(b.nom); });
  return {ok:true,division:divNoms[0]||"",divisions:divNoms,rencontres:rencontres,candidats:candidats};
}

function champEstNous(m,nous){ // nous = {nom,num}
  if(!nous) return 0;
  var a=m.e1===nous.nom&&(nous.num==null||m.n1===nous.num), b=m.e2===nous.nom&&(nous.num==null||m.n2===nous.num);
  return a?1:(b?2:0);
}
// Un match vu de notre équipe.
function champMatchNous(m,nous){
  var c=champEstNous(m,nous); if(!c) return null;
  var dom=c===1, adv=dom?{nom:m.e2,num:m.n2}:{nom:m.e1,num:m.n1};
  var sn=dom?m.s1:m.s2, se=dom?m.s2:m.s1;
  return {
    key:m.key, division:m.division, num:m.num, domicile:dom,
    adversaire:adv.nom+(adv.num!=null?" ("+adv.num+")":""), advNom:adv.nom,
    date:m.date, heure:m.heure, salle:m.salle, emarque:m.emarque,
    scoreNous:sn, scoreEux:se, forfaitNous:dom?m.f1:m.f2, forfaitEux:dom?m.f2:m.f1,
    joue:(sn!=null&&se!=null)
  };
}

// Fusionne les matchs de notre équipe dans la liste d'événements du planning.
// Ne modifie pas `events` : renvoie {events, ajoutes, majs, gardes, sansDate:[...]}.
// champId : id du championnat ; equipeGm : nom de l'équipe GM (facultatif).
function champFusionner(events,champId,matchsNous,equipeGm){
  var out=(events||[]).slice(), ajoutes=0, majs=0, gardes=0, sansDate=[];
  matchsNous.forEach(function(m){
    var i=-1; for(var k=0;k<out.length;k++){ if(out[k].champId===champId&&out[k].champKey===m.key){ i=k; break; } }
    var score=m.joue?{adversaire:m.advNom,asmb:m.scoreNous,adv:m.scoreEux}:null;
    if(i<0){
      if(!m.date){ sansDate.push(m); return; }          // pas de date : on attend qu'elle soit saisie
      var ev={
        id:"champ-"+champId+"-"+m.num, champId:champId, champKey:m.key, type:"match",
        titre:"Match · "+(equipeGm||m.division)+" · "+(m.domicile?"vs ":"à ")+m.advNom,
        date:m.date, heure:m.heure, lieu:m.salle, equipe:equipeGm||"",
        notes:"Division "+m.division+" · match n°"+m.num+(m.emarque?" · e-Marque "+m.emarque:"")+(m.domicile?" · à domicile":" · à l'extérieur"),
        domicile:m.domicile, adversaire:m.adversaire,
        fbi:{date:m.date,heure:m.heure,lieu:m.salle}
      };
      if(score) ev.score=score;
      out.push(ev); ajoutes++; return;
    }
    var e=Object.assign({},out[i]), f=e.fbi||{}, change=false, garde=false;
    // Date, heure, salle : on met à jour seulement si personne ne les a retouchées dans GM.
    ["date","heure","lieu"].forEach(function(champ){
      var cleFbi=champ, nouveau=(champ==="lieu")?m.salle:m[champ];
      if((e[champ]||"")===(f[cleFbi]||"")){ if(nouveau && nouveau!==(e[champ]||"")){ e[champ]=nouveau; change=true; } }
      else garde=true;
    });
    e.fbi={date:m.date||f.date||"",heure:m.heure||f.heure||"",lieu:m.salle||f.lieu||""};
    if(score && (!e.score||e.score.asmb!==score.asmb||e.score.adv!==score.adv)){ e.score=score; change=true; }
    e.adversaire=m.adversaire; e.domicile=m.domicile;
    out[i]=e; if(change) majs++; if(garde) gardes++;
  });
  return {events:out,ajoutes:ajoutes,majs:majs,gardes:gardes,sansDate:sansDate};
}

// Classement de la poule d'après les rencontres jouées : victoire 2 pts, défaite 1, forfait 0.
function champClassement(rencontres){
  var T={}, get=function(nom,num){ var k=nom+"|"+(num==null?"":num); return T[k]||(T[k]={nom:nom,num:num,j:0,g:0,p:0,f:0,pts:0,pp:0,pc:0}); };
  (rencontres||[]).forEach(function(m){
    var a=get(m.e1,m.n1), b=get(m.e2,m.n2);   // l'équipe existe au classement même sans match joué
    var joue=(m.s1!=null&&m.s2!=null)||m.f1||m.f2;
    if(!joue) return;
    a.j++; b.j++;
    if(m.f1||m.f2){
      if(m.f1&&!m.f2){ a.f++; a.p++; b.g++; b.pts+=2; }
      else if(m.f2&&!m.f1){ b.f++; b.p++; a.g++; a.pts+=2; }
      else { a.f++; b.f++; a.p++; b.p++; }
    } else if(m.s1>m.s2){ a.g++; a.pts+=2; b.p++; b.pts+=1; }
    else if(m.s2>m.s1){ b.g++; b.pts+=2; a.p++; a.pts+=1; }
    else { a.pts+=1; b.pts+=1; }
    if(m.s1!=null&&m.s2!=null){ a.pp+=m.s1; a.pc+=m.s2; b.pp+=m.s2; b.pc+=m.s1; }
  });
  return Object.keys(T).map(function(k){ var t=T[k]; t.diff=t.pp-t.pc; return t; })
    .sort(function(x,y){ return y.pts-x.pts||y.diff-x.diff||y.pp-x.pp||x.nom.localeCompare(y.nom); })
    .map(function(t,i){ t.rang=i+1; return t; });
}

// Le classement n'a de sens que si le fichier contient aussi des matchs d'autres équipes (toute la poule).
function champPouleComplete(c){
  var autres=(c.rencontres||[]).filter(function(m){ return !champEstNous(m,c.nous); });
  return autres.length>=3;
}
// Bilan de notre équipe : {j,g,p}
function champBilan(matchsNous){
  var b={j:0,g:0,p:0};
  matchsNous.forEach(function(m){ if(!m.joue&&!m.forfaitNous&&!m.forfaitEux) return; b.j++; if(m.forfaitNous||(m.joue&&m.scoreNous<m.scoreEux)) b.p++; else b.g++; });
  return b;
}
function champId(division,saison){ return String(division||"").replace(/[^A-Za-z0-9]+/g,"-")+"_"+String(saison||"").replace(/[^0-9]+/g,"-"); }


// ── Synchro FFBB (Cloud Function onFfbbDemande, voir functions/index.js) ──
// Le classement officiel et les scores viennent de la FFBB (API non officielle) : si elle
// ne répond pas, on garde ce qui est déjà là et on le dit.
function champDemande(data){
  if(!window.fbAddDoc||!window.fbDb||window.GM_DEMO) return Promise.reject(new Error("Connexion indisponible"));
  var d=Object.assign({at:new Date(),uid:window.ASMB_USER.uid},data);
  return window.fbAddDoc(window.fbCollection(window.fbDb,"ffbb_demandes"),d).then(function(ref){
    return new Promise(function(resolve,reject){
      var n=0, t=setInterval(function(){
        n++;
        Promise.resolve().then(function(){ return window.fbGetDoc(ref); }).then(function(sn){
          var r=sn&&sn.exists&&sn.exists()?sn.data():null;
          if(r&&typeof r.ok==="boolean"){ clearInterval(t); r.ok?resolve(r):reject(new Error(r.erreur||"Échec")); }
          else if(n>=30){ clearInterval(t); reject(new Error("Pas de réponse du serveur (fonctions déployées ?)")); }
        }).catch(function(){});
      },1000);
    });
  });
}
// Extrait l'identifiant de poule d'un texte collé (nombre seul ou lien contenant le nombre).
function champPouleDepuisTexte(t){
  var m=String(t||"").match(/\d{4,}/g); return m?m[m.length-1]:"";
}
// Après une synchro serveur : les matchs de NOTRE équipe sont fusionnés dans le planning
// (dates corrigées dans GM jamais écrasées). Une fois par version de championnat et par appareil.
function champSyncPlanning(){
  try{
    if(!champPeutEcrire()) return;
    // Une seule fois par appareil : propose de lier les championnats déjà importés à la FFBB.
    if(!localStorage.getItem("gm_ffbb_invite") && getChampionnats().some(function(c){ return !c.ffbb; })){
      localStorage.setItem("gm_ffbb_invite","1");
      if(typeof showToast==="function") showToast("Nouveau : liez vos championnats à la FFBB (classement et scores automatiques) — Championnats › Lier à la FFBB");
    }
    var mk={}; try{ mk=JSON.parse(localStorage.getItem("gm_champ_merge")||"{}"); }catch(e){}
    var chg=false, ev=getEvents();
    getChampionnats().forEach(function(c){
      if(!c.ffbb||!c.maj||(mk[c.id]||0)>=c.maj||!c.nous) return;
      var mn=(c.rencontres||[]).map(function(m){ return champMatchNous(m,c.nous); }).filter(Boolean);
      ev=champFusionner(ev,c.id,mn,c.equipe).events; mk[c.id]=c.maj; chg=true;
    });
    if(chg){ saveEvents(ev); localStorage.setItem("gm_champ_merge",JSON.stringify(mk)); try{ buildPlanning(); }catch(e){} }
  }catch(e){ console.log("champSyncPlanning",e); }
}
// Classement à afficher : officiel FFBB s'il existe, sinon calculé par GM.
function champClassementAffiche(c){
  if(c.classementFfbb&&c.classementFfbb.length>=3) return {liste:c.classementFfbb,officiel:true};
  var cl=champPouleComplete(c)?champClassement(c.rencontres||[]):[];
  return cl.length>=3?{liste:cl,officiel:false}:null;
}
function champTableHtml(c,cl){
  var h='<table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="text-align:left;color:var(--mut)"><th style="padding:6px 4px">#</th><th>Équipe</th><th>Pts</th><th>J</th><th>G</th><th>P</th><th>Diff</th></tr>';
  cl.forEach(function(t){
    var moi=c.nous&&t.nom===c.nous.nom&&t.num===c.nous.num;
    h+='<tr style="border-top:1px solid var(--bdr);'+(moi?'font-weight:800;background:color-mix(in srgb, var(--dkg) 10%, transparent)':'')+'"><td style="padding:7px 4px">'+t.rang+'</td><td>'+authEsc(t.nom)+(t.num!=null?' ('+t.num+')':'')+'</td><td>'+t.pts+'</td><td>'+t.j+'</td><td>'+t.g+'</td><td>'+t.p+'</td><td>'+(t.diff>0?'+':'')+t.diff+'</td></tr>';
  });
  return h+'</table>';
}
// Vue parents / joueurs : classement du championnat de l'équipe active.
function champParentBloc(el,team){
  if(!el||!team) return;
  var liste=getChampionnats().filter(function(c){ return c.equipe&&c.equipe===team.name&&champClassementAffiche(c); });
  if(!liste.length) return;
  var zone=document.createElement("div"); el.insertBefore(zone,el.firstChild);
  zone.innerHTML=liste.map(function(c){
    var a=champClassementAffiche(c);
    return '<div style="background:var(--card);border:1px solid var(--bdr);border-radius:var(--r);padding:16px;margin-bottom:14px;box-shadow:0 2px 12px var(--sh,rgba(0,0,0,.06))">'
      +'<div style="font-size:11px;font-weight:700;color:var(--mut);text-transform:uppercase;letter-spacing:1px;margin-bottom:8px">Classement · '+authEsc(c.division)+'</div>'
      +'<div style="overflow-x:auto">'+champTableHtml(c,a.liste)+'</div>'
      +'<div style="font-size:10px;color:var(--mut);margin-top:8px">'+(a.officiel?'Classement FFBB':'Calculé par General Manager')+(c.maj?' · mis à jour le '+new Date(c.maj).toLocaleDateString("fr-FR"):'')+'</div></div>';
  }).join("");
}

// ── Écrans ──────────────────────────────────────────────────────────────
function champPeutEcrire(){
  var u=window.ASMB_USER, roles=(u&&u.roles)||[];
  return roles.indexOf("dirigeant")>=0||roles.indexOf("coach")>=0||champPeutImporter();
}
// Import FBI et gestion des championnats : dirigeant et secrétaire seulement (règles : secretaire()).
function champPeutImporter(){
  var u=window.ASMB_USER||{}, roles=u.roles||[];
  return roles.indexOf("dirigeant")>=0||(u.titre==="secretaire"&&(roles.indexOf("bureau")>=0||roles.indexOf("coach")>=0));
}
// Enregistre un export FBI lu (champLireFbi) pour une équipe GM et une phase.
// Un réimport garde la liaison FFBB, et la phase si on n'en donne pas.
function champImporterDonnees(res,nous,equipeGm,phase){
  var saison=(typeof getCurrentSeason==="function")?getCurrentSeason():"";
  var id=champId(res.division,saison), tous=getChampionnats();
  // Deux équipes du club dans la même division : un championnat chacune.
  if(equipeGm&&tous.some(function(x){ return x.id===id&&x.equipe&&x.equipe!==equipeGm; })) id+="_"+String(equipeGm).replace(/[^A-Za-z0-9]+/g,"-");
  var ancien=tous.filter(function(x){ return x.id===id; })[0]||{};
  var mn=res.rencontres.map(function(m){ return champMatchNous(m,{nom:nous.nom,num:nous.num}); }).filter(Boolean);
  var f=champFusionner(getEvents(),id,mn,equipeGm);
  saveEvents(f.events);
  var c={id:id,division:res.division,saison:saison,equipe:equipeGm||"",nous:{nom:nous.nom,num:nous.num},rencontres:res.rencontres,maj:Date.now()};
  if(phase||ancien.phase) c.phase=phase||ancien.phase;
  if(ancien.ffbb) c.ffbb=ancien.ffbb;
  if(ancien.classementFfbb) c.classementFfbb=ancien.classementFfbb;
  saveChampionnats(tous.filter(function(x){ return x.id!==id; }).concat([c]));
  try{ buildPlanning(); }catch(e){}
  return f;
}
function champLireFichier(file){
  return new Promise(function(resolve,reject){
    var rd=new FileReader();
    rd.onerror=function(){ reject(new Error("Lecture du fichier impossible")); };
    rd.onload=function(){
      chargerXlsx().then(function(){
        try{
          var wb=XLSX.read(new Uint8Array(rd.result),{type:"array",cellDates:true});
          var ws=wb.Sheets[wb.SheetNames[0]];
          resolve(XLSX.utils.sheet_to_json(ws,{header:1,raw:false,dateNF:"dd/mm/yyyy",defval:""}));
        }catch(e){ reject(e); }
      }).catch(reject);
    };
    rd.readAsArrayBuffer(file);
  });
}
function champOuvrir(){
  if(!champPeutImporter()){ askAlert("Réservé au dirigeant et à la secrétaire."); return; }
  var s=gmSheet("Championnats · v"+String(typeof APP_VERSION!=="undefined"?APP_VERSION:"?").slice(-5));
  dessiner();
  function dessiner(){
    s.body.innerHTML="";
    var liste=getChampionnats();
    if(!liste.length){
      s.body.innerHTML=gmVide({icone:"equipe",titre:"Aucun championnat suivi",
        texte:"Importez l'export FBI « Rechercher rencontre » de votre équipe : le calendrier, les salles, les heures et les scores arrivent dans le planning, sans ressaisie.",
        bouton:{label:"Importer un export FBI",action:"window.__champChoisir()"}});
      window.__champChoisir=function(){ choisirFichier(null); };
      return;
    }
    gmSection(s.body,"Championnats suivis","Réimportez l'export FBI quand les scores ou le calendrier changent : vos dates corrigées ne sont jamais écrasées.");
    liste.forEach(function(c){
      var card=gmCard(), nous=c.nous, mn=(c.rencontres||[]).map(function(m){ return champMatchNous(m,nous); }).filter(Boolean);
      var b=champBilan(mn), apres=mn.filter(function(m){ return !m.joue&&m.date&&m.date>=new Date().toISOString().slice(0,10); }).sort(function(x,y){ return x.date<y.date?-1:1; })[0];
      var sans=mn.filter(function(m){ return !m.date; }).length;
      var t=document.createElement("div"); t.style.cssText="font-size:14px;font-weight:800;color:var(--txt)";
      t.textContent=c.division+(c.equipe?" · "+c.equipe:"")+(c.phase?" · "+c.phase:""); card.appendChild(t);
      var d=document.createElement("div"); d.style.cssText="font-size:12px;color:var(--mut);margin:4px 0 8px;line-height:1.5";
      d.textContent=mn.length+" match(s) · "+b.j+" joué(s) : "+b.g+" gagné(s), "+b.p+" perdu(s)"+(apres?" · prochain : "+apres.date.split("-").reverse().join("/")+(apres.heure?" à "+apres.heure:"")+" vs "+apres.advNom:"")+(sans?" · "+sans+" sans date":"")+" · mis à jour le "+new Date(c.maj||Date.now()).toLocaleDateString("fr-FR");
      card.appendChild(d);
      if(c.ffbb&&c.ffbb.pouleId){
        var fs=document.createElement("div"); fs.style.cssText="font-size:11px;color:"+(c.ffbb.erreur?"var(--red,#c0392b)":"var(--mut)")+";margin:-4px 0 8px";
        fs.textContent=c.ffbb.erreur?"Synchro FFBB indisponible : le problème vient du site de la fédération. Matchs et classement restent ceux de la dernière mise à jour"+(c.ffbb.maj?" ("+new Date(c.ffbb.maj).toLocaleDateString("fr-FR")+")":"")+".":"Lié à la FFBB · actualisé chaque nuit"+(c.ffbb.maj?" · dernière fois le "+new Date(c.ffbb.maj).toLocaleDateString("fr-FR"):"");
        card.appendChild(fs);
      }
      var r=gmRow(card);
      if(c.ffbb&&c.ffbb.pouleId) r.appendChild(gmBtn("Actualiser maintenant","primary",function(){ actualiser(c,this); }));
      else r.appendChild(gmBtn("Lier à la FFBB","primary",function(){ lierFfbb(c); }));
      r.appendChild(gmBtn("Réimporter","soft",function(){ choisirFichier(c); }));
      var aff=champClassementAffiche(c), cl=aff?aff.liste:[];
      if(cl.length>=3) r.appendChild(gmBtn("Classement","soft",function(){ afficherClassement(c,cl,aff.officiel); }));
      if(sans) r.appendChild(gmBtn("Dates à confirmer ("+sans+")","soft",function(){ confirmerDates(c); }));
      r.appendChild(gmBtn("Retirer","danger",function(){
        askConfirm("Retirer ce championnat ? Les matchs déjà au planning sont conservés.",{danger:true,confirmText:"Retirer"}).then(function(ok){
          if(!ok) return; saveChampionnats(getChampionnats().filter(function(x){ return x.id!==c.id; })); dessiner();
        });
      }));
      s.body.appendChild(card);
    });
    var r2=gmRow(s.body);
    r2.appendChild(gmBtn("+ Importer un export FBI","primary",function(){ choisirFichier(null); }));
  }
  function actualiser(c,btn){
    if(btn){ btn.disabled=true; btn.textContent="Actualisation…"; }
    champDemande({action:"actualiser",champId:c.id}).then(function(r){
      var ch=(r.changements||[]);
      showToast(ch.length?ch.join(" · "):"À jour, rien de nouveau");
      setTimeout(function(){ champSyncPlanning(); dessiner(); },700);
    }).catch(function(e){ askAlert("Actualisation impossible : "+((e&&e.message)||e)+"\nVos données actuelles sont conservées."); dessiner(); });
  }
  function lierFfbb(c){
    s.body.innerHTML='<div style="font-size:12px;color:var(--mut)">Recherche de la poule sur la FFBB…</div>';
    var nums=(c.rencontres||[]).map(function(m){ return m.num; }).filter(Boolean).slice(0,4);
    champDemande({action:"trouver",numeros:nums}).then(function(r){
      var p=(r.poules||[])[0];
      if(!p){ saisirPoule(c,"Poule non trouvée automatiquement."); return; }
      s.body.innerHTML="";
      gmSection(s.body,"Poule trouvée","Poule FFBB n° "+p.id+" ("+p.votes+" match(s) correspondent). Vérifiez après l'actualisation que le classement est bien celui de votre division.");
      var rr=gmRow(s.body);
      rr.appendChild(gmBtn("C'est bon, lier","primary",function(){ lier(c,p.id); }));
      rr.appendChild(gmBtn("Autre numéro","soft",function(){ saisirPoule(c,""); }));
      rr.appendChild(gmBtn("Annuler","ghost",dessiner));
    }).catch(function(e){ saisirPoule(c,"Recherche impossible ("+((e&&e.message)||e)+")."); });
  }
  function saisirPoule(c,msg){
    s.body.innerHTML="";
    gmSection(s.body,"Lier à la FFBB",(msg?msg+" ":"")+"Collez le lien de la poule (page de votre division sur ffbb.com) ou son numéro.");
    var inp=document.createElement("input"); inp.type="text"; inp.placeholder="Lien ou numéro de poule"; inp.style.cssText="width:100%;padding:10px;border-radius:var(--rs);border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font-size:13px;margin-bottom:10px;box-sizing:border-box";
    s.body.appendChild(inp);
    var rr=gmRow(s.body);
    rr.appendChild(gmBtn("Lier","primary",function(){ var id=champPouleDepuisTexte(inp.value); if(!id){ askAlert("Numéro de poule introuvable dans ce texte."); return; } lier(c,id); }));
    rr.appendChild(gmBtn("Annuler","ghost",dessiner));
  }
  function lier(c,pouleId){
    s.body.innerHTML='<div style="font-size:12px;color:var(--mut)">Liaison et premier téléchargement…</div>';
    var liste=getChampionnats().map(function(x){ return x.id===c.id?Object.assign({},x,{ffbb:{pouleId:String(pouleId),maj:0,erreur:""}}):x; });
    saveChampionnats(liste);
    setTimeout(function(){ actualiser(c,null); },1200);   // laisse le temps à la liaison d'arriver sur le serveur
  }
  function choisirFichier(cible){
    var inp=document.createElement("input"); inp.type="file"; /* pas de filtre : sur Android, le fichier FBI (type inconnu) serait grisé */
    inp.onchange=function(){
      var f=inp.files&&inp.files[0]; if(!f) return;
      s.body.innerHTML='<div style="font-size:12px;color:var(--mut)">Lecture du fichier…</div>';
      champLireFichier(f).then(function(rows){
        var res=champLireFbi(rows);
        if(!res.ok){ askAlert(res.erreur); dessiner(); return; }
        apercu(res,cible);
      }).catch(function(e){ askAlert("Erreur : "+((e&&e.message)||e)); dessiner(); });
    };
    inp.click();
  }
  function apercu(res,cible){
    s.body.innerHTML="";
    gmSection(s.body,"Division "+res.division,res.rencontres.length+" rencontre(s) dans le fichier.");
    var c1=gmCard();
    var l1=document.createElement("div"); l1.style.cssText="font-size:12px;font-weight:700;margin-bottom:4px;color:var(--txt)"; l1.textContent="Votre équipe dans ce fichier";
    var sel=document.createElement("select"); sel.style.cssText="width:100%;padding:10px;border-radius:var(--rs);border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font-size:13px;margin-bottom:10px";
    var def=0;
    if(cible&&cible.nous){ res.candidats.forEach(function(c,i){ if(c.nom===cible.nous.nom&&c.num===cible.nous.num) def=i; }); }
    res.candidats.forEach(function(c,i){ var o=document.createElement("option"); o.value=String(i); o.textContent=c.nom+(c.num!=null?" ("+c.num+")":"")+" — "+c.n+" match(s)"; if(i===def) o.selected=true; sel.appendChild(o); });
    c1.appendChild(l1); c1.appendChild(sel);
    var l2=document.createElement("div"); l2.style.cssText="font-size:12px;font-weight:700;margin-bottom:4px;color:var(--txt)"; l2.textContent="Équipe dans General Manager (facultatif)";
    var sg=document.createElement("select"); sg.style.cssText=sel.style.cssText;
    var o0=document.createElement("option"); o0.value=""; o0.textContent="— Aucune —"; sg.appendChild(o0);
    (getTeams()||[]).forEach(function(t){ var o=document.createElement("option"); o.value=t.name||""; o.textContent=t.name||""; if(cible&&cible.equipe===t.name) o.selected=true; sg.appendChild(o); });
    c1.appendChild(l2); c1.appendChild(sg);
    var info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);line-height:1.5";
    c1.appendChild(info); s.body.appendChild(c1);
    function maj(){
      var nous=res.candidats[+sel.value]; var mn=res.rencontres.map(function(m){ return champMatchNous(m,nous); }).filter(Boolean);
      var b=champBilan(mn), sans=mn.filter(function(m){ return !m.date; }).length;
      info.textContent=mn.length+" match(s) pour cette équipe · "+b.j+" joué(s) · "+sans+" sans date.";
    }
    sel.onchange=maj; maj();
    var r=gmRow(s.body);
    r.appendChild(gmBtn("Importer","primary",function(){ importer(res,res.candidats[+sel.value],sg.value,cible&&cible.phase); }));
    r.appendChild(gmBtn("Annuler","ghost",dessiner));
  }
  function importer(res,nous,equipeGm,phase){
    var f=champImporterDonnees(res,nous,equipeGm,phase);
    showToast(f.ajoutes+" match(s) ajouté(s), "+f.majs+" mis à jour"+(f.gardes?", "+f.gardes+" date(s) corrigée(s) conservée(s)":"")+(f.sansDate.length?", "+f.sansDate.length+" sans date":""));
    if(typeof compRendre==="function") compRendre();
    dessiner();
  }
  function afficherClassement(c,cl,officiel){
    s.body.innerHTML="";
    gmSection(s.body,"Classement · "+c.division,(officiel?"Classement officiel de la FFBB, relu chaque nuit.":"Calculé par General Manager d'après les scores du fichier (victoire 2 pts, défaite 1, forfait 0). Il peut différer du classement officiel en cas d'égalité."));
    var tb=document.createElement("div"); tb.style.cssText="overflow-x:auto";
    var h='<table style="width:100%;border-collapse:collapse;font-size:12px"><tr style="text-align:left;color:var(--mut)"><th style="padding:6px 4px">#</th><th>Équipe</th><th>Pts</th><th>J</th><th>G</th><th>P</th><th>Diff</th></tr>';
    cl.forEach(function(t){
      var moi=c.nous&&t.nom===c.nous.nom&&t.num===c.nous.num;
      h+='<tr style="border-top:1px solid var(--bdr);'+(moi?'font-weight:800;background:color-mix(in srgb, var(--dkg) 10%, transparent)':'')+'"><td style="padding:7px 4px">'+t.rang+'</td><td>'+authEsc(t.nom)+(t.num!=null?' ('+t.num+')':'')+'</td><td>'+t.pts+'</td><td>'+t.j+'</td><td>'+t.g+'</td><td>'+t.p+'</td><td>'+(t.diff>0?"+":"")+t.diff+'</td></tr>';
    });
    tb.innerHTML=h+'</table>'; s.body.appendChild(tb);
    var r=gmRow(s.body); r.appendChild(gmBtn("Retour","ghost",dessiner));
  }
  function confirmerDates(c){
    var mn=(c.rencontres||[]).map(function(m){ return champMatchNous(m,c.nous); }).filter(function(m){ return m&&!m.date; });
    s.body.innerHTML="";
    gmSection(s.body,"Dates à confirmer","La FFBB n'a pas encore publié ces matchs. Saisissez la date et l'heure : elles ne seront jamais écrasées par un nouvel import.");
    var champs=[];
    mn.forEach(function(m){
      var card=gmCard(), t=document.createElement("div"); t.style.cssText="font-size:13px;font-weight:700;color:var(--txt);margin-bottom:8px";
      t.textContent=(m.domicile?"vs ":"à ")+m.advNom+" (match n°"+m.num+")"; card.appendChild(t);
      var d=document.createElement("input"); d.type="date"; d.style.cssText="padding:9px;border-radius:var(--rs);border:1px solid var(--bdr);background:var(--bg);color:var(--txt);margin-right:8px";
      var h=document.createElement("input"); h.type="time"; h.style.cssText=d.style.cssText;
      card.appendChild(d); card.appendChild(h); s.body.appendChild(card); champs.push({m:m,d:d,h:h});
    });
    var r=gmRow(s.body);
    r.appendChild(gmBtn("Enregistrer","primary",function(){
      var ev=getEvents(), n=0;
      champs.forEach(function(x){
        if(!x.d.value) return;
        var mm=Object.assign({},x.m,{date:x.d.value,heure:x.h.value||x.m.heure});
        var f=champFusionner(ev,c.id,[mm],c.equipe); ev=f.events; n++;
        // La date saisie ici est la nôtre : l'import FBI suivant ne la remplacera pas.
        ev=ev.map(function(e){ if(e.champId===c.id&&e.champKey===mm.key) e.fbi={date:"",heure:"",lieu:e.fbi&&e.fbi.lieu||""}; return e; });
      });
      if(n){ saveEvents(ev); try{ buildPlanning(); }catch(e){} showToast(n+" match(s) ajouté(s) au planning"); }
      dessiner();
    }));
    r.appendChild(gmBtn("Retour","ghost",dessiner));
  }
}

// ══ Écran du pôle Compétition (refonte 1.50.0) ═════════════════════════════
// Prochains matchs (bandeau qui défile tout seul en boucle ; dès qu'on le touche, il a un début
// et une fin), derniers résultats, une carte par équipe avec ses phases et son classement.
// Import FBI une équipe et une phase à la fois (dirigeant, secrétaire). Match amical : staff.
// Les anciennes saisies manuelles du pôle (asmb_pole_competition) sont supprimées.
var COMP_PHASES=["Phase 1","Phase 2","Phase 3","Phases finales","Championnat"];
var COMP_ETAT={sel:{},ouvert:{},complet:{},haut:""}; // haut = équipe dont on vient voir le classement (bouton « Classement » de l'accueil du coach)
function compClassementDe(nom){
  var g=compGroupes().find(function(x){ return gmEquipeEst(x.nom,nom); });
  COMP_ETAT.haut=nom;
  if(g){ COMP_ETAT.ouvert[g.cle]=true; var i=COMP_ETAT.sel[g.cle]; COMP_ETAT.complet[g.cle+"|"+g.champs[i==null||i>=g.champs.length?compPhaseEnCours(g.champs):i].id]=true; }
}
function compIso(d){ return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
function compHeureTri(h){ var m=String(h||"").match(/(\d{1,2})\s*[h:]\s*(\d{0,2})/); return m?("0"+m[1]).slice(-2)+":"+(("0"+(m[2]||"0")).slice(-2)):"99:99"; }
function compAdv(ev){
  if(ev.adversaire) return String(ev.adversaire);
  if(ev.score&&ev.score.adversaire) return String(ev.score.adversaire);
  var m=String(ev.titre||"").replace(/\s*\(Démo\)\s*$/,"").match(/\s(?:vs|à|contre)\s+(.+)$/);
  return m?m[1]:"";
}
// "dom", "ext" ou "" (inconnu)
function compLieu(ev){
  if(ev.domicile===true) return "dom";
  if(ev.domicile===false) return "ext";
  if(/^ext/i.test(String(ev.lieu||""))) return "ext";
  return ev.lieu?"dom":"";
}
function compMatchs(){ return (getEvents()||[]).filter(function(e){ return e&&e.type==="match"&&e.date; }); }
function compTriDate(a,b){ return a.date<b.date?-1:(a.date>b.date?1:(compHeureTri(a.heure)<compHeureTri(b.heure)?-1:1)); }
function compDateTxt(ev){
  var d=new Date(ev.date+"T12:00:00");
  return d.toLocaleDateString("fr-FR",{weekday:"short",day:"numeric",month:"short"})+(ev.heure?" · "+ev.heure:"");
}
function compPhaseRang(c){ var i=COMP_PHASES.indexOf(c.phase||""); return i<0?COMP_PHASES.length-1:i; }
// Championnats regroupés par équipe GM (ordre de l'onglet Équipes), phases dans l'ordre.
function compGroupes(){
  var teams=getTeams()||[], g={}, ordre=[];
  getChampionnats().forEach(function(c){
    var k=c.equipe||("~"+((c.nous&&c.nous.nom)||c.division));
    if(!g[k]){ g[k]={cle:k,nom:c.equipe||((c.nous&&c.nous.nom)||c.division),champs:[]}; ordre.push(k); }
    g[k].champs.push(c);
  });
  ordre.sort(function(a,b){
    var ia=teams.findIndex(function(t){ return t.name===a; }), ib=teams.findIndex(function(t){ return t.name===b; });
    return (ia<0?999:ia)-(ib<0?999:ib)||a.localeCompare(b);
  });
  return ordre.map(function(k){ var x=g[k]; x.champs.sort(function(a,b){ return compPhaseRang(a)-compPhaseRang(b)||(a.maj||0)-(b.maj||0); }); return x; });
}
// Phase en cours : la dernière dont un match a déjà eu lieu (sinon la première).
function compPhaseEnCours(champs){
  var auj=compIso(new Date()), sel=0;
  champs.forEach(function(c,i){
    var debut=(c.rencontres||[]).map(function(m){ return champMatchNous(m,c.nous); }).filter(function(m){ return m&&m.date; }).map(function(m){ return m.date; }).sort()[0];
    if(debut&&debut<=auj) sel=i;
  });
  return sel;
}
function compNotreLigne(c,liste){ return (liste||[]).filter(function(t){ return c.nous&&t.nom===c.nous.nom&&t.num===c.nous.num; })[0]||null; }

function compRendre(){
  try{ localStorage.removeItem("asmb_pole_competition"); }catch(e){}   // anciennes saisies manuelles : abandonnées
  var el=document.getElementById("competition-list"); if(!el) return;
  var imp=champPeutImporter(), amical=champPeutEcrire();
  var bi=document.getElementById("comp-btn-import"), ba=document.getElementById("comp-btn-amical"), bg=document.getElementById("comp-btn-gerer");
  if(bi) bi.style.display=imp?"":"none";
  if(bg) bg.style.display=imp&&getChampionnats().length?"":"none";
  var bp=document.getElementById("comp-btn-poules"); if(bp) bp.style.display=imp?"":"none";
  if(ba) ba.style.display=amical?"":"none";
  var groupes=compGroupes(), cnt=document.getElementById("competition-count");
  if(cnt) cnt.innerHTML='<span data-notr>'+groupes.length+'</span> <span>'+(groupes.length>1?"équipes en compétition":"équipe en compétition")+'</span>';
  var auj=compIso(new Date()), tous=compMatchs();
  var avenir=tous.filter(function(e){ return e.date>=auj; }).sort(compTriDate).slice(0,12);
  var joues=tous.filter(function(e){ return e.date<=auj&&e.score&&e.score.asmb!=null&&e.score.adv!=null; }).sort(compTriDate).reverse().slice(0,5);
  var h='<div class="comp-sec">Prochains matchs</div>';
  h+=avenir.length?'<div class="comp-bandeau" id="comp-prochains" dir="ltr"></div>':'<div class="comp-vide">Aucun match à venir au planning.</div>';
  h+='<div class="comp-sec">Derniers résultats</div>';
  if(joues.length){
    h+='<div class="comp-liste" id="comp-resultats">'+joues.map(function(e){
      var v=e.score.asmb>e.score.adv?"v":(e.score.asmb<e.score.adv?"d":"n");
      return '<div class="comp-res" onclick="openMatchday(\''+gmJs(e.id)+'\')"><span class="comp-vd comp-'+v+'">'+(v==="v"?"V":(v==="d"?"D":"N"))+'</span>'
        +'<div class="comp-res-m"><b>'+authEsc((e.equipe||"")+(compAdv(e)?" · "+compAdv(e):""))+'</b><span>'+authEsc(compDateTxt(e))+'</span></div>'
        +'<span class="comp-score">'+authEsc(e.score.asmb+" - "+e.score.adv)+'</span></div>';
    }).join("")+'</div>';
  } else h+='<div class="comp-vide">Pas encore de score enregistré.</div>';
  var matchs=h, haut=COMP_ETAT.haut; h='';
  if(haut) groupes.sort(function(a,b){ return (gmEquipeEst(b.nom,haut)?1:0)-(gmEquipeEst(a.nom,haut)?1:0); });
  h+='<div class="comp-sec">'+(haut?'Classement':'Équipes en compétition')+'</div>'+(haut&&groupes.length&&!gmEquipeEst(groupes[0].nom,haut)?'<div class="comp-vide"><span>Pas encore de championnat importé pour</span> <span data-notr>'+authEsc(haut)+'</span></div>':'')+'<div id="comp-equipes">';
  if(!groupes.length){
    h+=gmVide({icone:"equipe",titre:"Aucun championnat importé",
      texte:"Importez l'export FBI de chaque équipe et de chaque phase : calendrier, scores et classement arrivent tout seuls.",
      bouton:imp?{label:"Importer depuis FBI",action:"compImporter()"}:null});
  } else h+=groupes.map(compCarteHtml).join("");
  h+='</div>';
  if(imp&&groupes.length){
    var faits={}; groupes.forEach(function(g){ faits[g.nom]=1; });
    var sans=(getTeams()||[]).filter(function(t){ return t.name&&!faits[t.name]; }).map(function(t){ return t.name; });
    if(sans.length) h+='<div class="comp-sans"><span>Sans championnat importé : </span><span data-notr>'+authEsc(sans.join(", "))+'</span></div>';
  }
  el.innerHTML=haut?h+matchs:matchs+h; // venu du bouton « Classement » : le classement en haut
  if(imp) ffbbBanniere(el);
  var vieux=document.getElementById("pole-equipe-competition"); if(vieux) vieux.remove();
  compBandeau(avenir);
}

function compCarteHtml(g){
  var k=g.cle, sel=COMP_ETAT.sel[k]; if(sel==null||sel>=g.champs.length) sel=compPhaseEnCours(g.champs);
  var c=g.champs[sel], aff=champClassementAffiche(c);
  if(aff&&!aff.liste.some(function(t){ return t.j>0; })) aff=null;   // phase pas encore commencée : pas de classement
  var moi=aff?compNotreLigne(c,aff.liste):null;
  var auj=compIso(new Date()), prochain=compMatchs().filter(function(e){ return e.equipe===g.nom&&e.date>=auj; }).sort(compTriDate)[0];
  var ouvert=!!COMP_ETAT.ouvert[k], kj=gmJs(k);
  var h='<div class="comp-eq'+(ouvert?" ouvert":"")+'" onclick="compBascule(\''+kj+'\')">'
    +'<div class="comp-eq-haut"><div style="min-width:0"><div class="comp-eq-n" data-notr>'+authEsc(g.nom)+'</div>'
    +'<div class="comp-eq-d"><span>'+authEsc(c.phase||"Championnat")+'</span><span data-notr>'+authEsc(" · "+c.division)+'</span></div></div>'
    +(moi?'<div class="comp-rang">'+moi.rang+(moi.rang===1?"er":"e")+'</div>':'')+'</div>'
    +'<div class="comp-eq-p"><span>Prochain match : </span><span>'+(prochain?authEsc(compDateTxt(prochain)+(compAdv(prochain)?" · "+compAdv(prochain):"")):"aucun match prévu")+'</span></div>';
  if(ouvert){
    h+='<div class="comp-eq-det" onclick="event.stopPropagation()">';
    if(g.champs.length>1||champPeutImporter()){
      h+='<div class="comp-phases">'+g.champs.map(function(x,i){
        return '<button type="button" class="comp-ph'+(i===sel?" on":"")+'" onclick="compPhase(\''+kj+'\','+i+')">'+authEsc(x.phase||x.division)+'</button>';
      }).join("")+(champPeutImporter()?'<button type="button" class="comp-ph comp-ph-plus" onclick="compImporter(\''+gmJs(g.nom)+'\')">+ Phase</button>':'')+'</div>';
    }
    if(aff&&aff.liste.length){
      var complet=!!COMP_ETAT.complet[k+"|"+c.id];
      var lignes=complet||!moi?aff.liste:aff.liste.filter(function(t){ return Math.abs(t.rang-moi.rang)<=1; });
      h+='<div style="overflow-x:auto;margin-top:8px">'+champTableHtml(c,lignes)+'</div>'
        +'<button type="button" class="comp-chev" aria-label="'+(complet?"Réduire le classement":"Voir le classement complet")+'" onclick="compComplet(\''+kj+'\',\''+gmJs(c.id)+'\')">'
        +'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="'+(complet?"M6 15l6-6 6 6":"M6 9l6 6 6-6")+'"/></svg></button>'
        +'<div class="comp-note">'+(aff.officiel?"Classement FFBB":"Calculé par General Manager")+'</div>';
    } else {
      var mn=(c.rencontres||[]).map(function(m){ return champMatchNous(m,c.nous); }).filter(Boolean), b=champBilan(mn);
      h+=b.j?'<div class="comp-note" style="margin-top:8px">'+authEsc(b.j+" joué(s) : "+b.g+" gagné(s), "+b.p+" perdu(s)")+'</div>'
        +'<div class="comp-note">Le classement apparaît quand le fichier contient toute la poule.</div>'
        :'<div class="comp-note" style="margin-top:8px">Cette phase n\'a pas encore commencé.</div>';
    }
    if(prochain&&champPeutEcrire()&&typeof showConvocation==="function")
      h+='<button type="button" class="comp-btn comp-btn-doux" onclick="showConvocation(\''+gmJs(prochain.id)+'\')">Convoquer pour le prochain match</button>';
    h+='</div>';
  }
  return h+'</div>';
}
function compBascule(k){ COMP_ETAT.ouvert[k]=!COMP_ETAT.ouvert[k]; compRendre(); }
function compPhase(k,i){ COMP_ETAT.sel[k]=i; COMP_ETAT.ouvert[k]=true; compRendre(); }
function compComplet(k,id){ COMP_ETAT.complet[k+"|"+id]=!COMP_ETAT.complet[k+"|"+id]; compRendre(); }

// ── Bandeau des prochains matchs ──
// Au repos : défilement continu en boucle (3 copies de la liste). Au toucher : les copies
// s'effacent, la liste a un début et une fin. 4 s sans toucher : la boucle reprend.
function compBandeau(avenir,essai){
  var row=document.getElementById("comp-prochains"); if(!row) return;
  // Écran construit avant d'être affiché : on attend qu'il soit visible pour mesurer.
  if(!row.clientWidth){ if((essai||0)<40) setTimeout(function(){ if(row.isConnected) compBandeau(avenir,(essai||0)+1); },150); return; }
  var carte=function(e){
    var l=compLieu(e), tag=e.amical?"Amical":(l==="dom"?"Domicile":(l==="ext"?"Extérieur":""));
    return '<div class="comp-mc" dir="auto" onclick="openMatchday(\''+gmJs(e.id)+'\')"><div class="comp-mc-d">'+authEsc(compDateTxt(e))+'</div>'
      +'<div class="comp-mc-t" data-notr>'+authEsc(e.equipe||"")+'</div>'
      +'<div class="comp-mc-a"><span>'+(l==="ext"?"à":"vs")+'</span> <span data-notr>'+authEsc(compAdv(e)||"?")+'</span></div>'
      +(tag?'<span class="comp-tag comp-tag-'+(e.amical?"am":l)+'">'+tag+'</span>':'')+'</div>';
  };
  gmDefiler(row,avenir.map(carte).join(""),avenir.length,12);
}
// Bandeau qui défile seul en boucle (Compétition et affiches de la page du club). Au toucher :
// les copies s'effacent, on va à droite ou à gauche ; 4 s sans toucher, la boucle reprend.
function gmDefiler(row,un,n,marge){
  row.innerHTML=un;
  var reduit=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if(row.scrollWidth<=row.clientWidth+4||reduit){ row.gmBd=null; return; }   // tout tient à l'écran : rien à faire défiler
  row.innerHTML=un+un+un;
  var bd={row:row,n:n,pos:0,pause:0,fin:0,manuel:false,dernier:0};
  var mesurer=function(){
    var c0=row.children[0], cn=row.children[n], cf=row.children[2*n-1];
    bd.moitie=cn.offsetLeft-c0.offsetLeft;
    bd.max=Math.max(bd.moitie,cf.offsetLeft+cf.offsetWidth+marge-row.clientWidth);
  };
  mesurer(); bd.pos=bd.moitie; row.scrollLeft=bd.moitie;
  var manuel=function(on){
    if(on===bd.manuel) return; bd.manuel=on;
    for(var i=0;i<row.children.length;i++) row.children[i].classList.toggle("comp-clone",on&&(i<n||i>=2*n));
    if(on){ var s=row.scrollLeft; if(s>=2*bd.moitie) s-=bd.moitie; row.scrollLeft=Math.max(bd.moitie,Math.min(bd.max,s)); }
  };
  var touche=function(){ var t=Date.now(); bd.pause=t+3000; bd.fin=t+4000; manuel(true); };
  ["pointerdown","touchstart","wheel"].forEach(function(ev){ row.addEventListener(ev,touche,{passive:true}); });
  row.addEventListener("mouseenter",function(){ bd.pause=Date.now()+3000; });
  row.addEventListener("scroll",function(){
    if(!bd.manuel) return; bd.fin=Date.now()+4000;
    var s=row.scrollLeft; if(s<bd.moitie) row.scrollLeft=bd.moitie; else if(s>bd.max) row.scrollLeft=bd.max;
  },{passive:true});
  row.gmBd=bd;
  var pas=function(t){
    if(row.gmBd!==bd||!row.isConnected) return;               // écran redessiné : cette boucle s'arrête
    if(!row.offsetParent||document.hidden){ bd.dernier=0; setTimeout(function(){ requestAnimationFrame(pas); },500); return; }
    var dt=bd.dernier?Math.min(64,t-bd.dernier):16; bd.dernier=t;
    if(bd.manuel&&Date.now()>bd.fin) manuel(false);
    if(bd.manuel||Date.now()<bd.pause||document.querySelector(".gm-sheet,#gm-visite,#pclub-zoom")){ bd.pos=row.scrollLeft; }
    else{
      bd.pos+=dt*0.035; row.scrollLeft=bd.pos;
      if(row.scrollLeft>=2*bd.moitie){ bd.pos=row.scrollLeft-bd.moitie; row.scrollLeft=bd.pos; }
    }
    requestAnimationFrame(pas);
  };
  requestAnimationFrame(pas);
}


// ── Poules du club trouvées à la FFBB (1.67.0) ──
// Le serveur cherche chaque nuit les matchs du club d'après son nom (ffbb_decouvertes) ; le dirigeant ou la secrétaire
// confirme l'équipe et la phase, la poule est alors liée et suivie toute seule.
var FFBB_DEC={n:0,vu:0};
function ffbbDecLire(){
  if(!window.fbGetDocs||!window.fbDb) return Promise.resolve([]);
  return window.fbGetDocs(window.fbCollection(window.fbDb,"ffbb_decouvertes")).then(function(sn){
    var out=[]; sn.forEach(function(d){ var x=d.data(); x.id=d.id; if(x.etat==="nouveau") out.push(x); });
    return out.sort(function(a,b){ return String(a.debut||"").localeCompare(String(b.debut||"")); });
  }).catch(function(){ return []; });
}
// Bandeau en haut de Compétition : « N poule(s) à confirmer » (une lecture toutes les 5 minutes au plus).
function ffbbBanniere(el){
  if(Date.now()-FFBB_DEC.vu<300000){ ffbbBanniereDessiner(el); return; }
  FFBB_DEC.vu=Date.now();
  ffbbDecLire().then(function(l){ FFBB_DEC.n=l.length; var e2=document.getElementById("competition-list"); if(e2) ffbbBanniereDessiner(e2); });
}
function ffbbBanniereDessiner(el){
  var vieux=document.getElementById("ffbb-banniere"); if(vieux) vieux.remove();
  if(!FFBB_DEC.n) return;
  var b=document.createElement("button"); b.type="button"; b.id="ffbb-banniere"; b.className="comp-btn";
  b.style.cssText="display:block;width:calc(100% - 32px);margin:0 16px 10px;text-align:left;font-weight:800";
  var t1=document.createElement("span"); t1.textContent=FFBB_DEC.n+" "; t1.setAttribute("data-notr","");
  var t2=document.createElement("span"); t2.textContent=FFBB_DEC.n>1?"poules du club trouvées à la FFBB : à confirmer":"poule du club trouvée à la FFBB : à confirmer";
  b.appendChild(t1); b.appendChild(t2);
  b.onclick=function(){ ffbbDecouvrir(); };
  el.insertBefore(b,el.firstChild);
}
function ffbbDecouvrir(){
  if(!champPeutImporter()){ askAlert("Réservé au dirigeant et à la secrétaire."); return; }
  var s=gmSheet("Poules du club sur la FFBB"), nom="", chargeNom=false;
  var st="width:100%;padding:10px;border-radius:var(--rs);border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font-size:13px;margin-bottom:10px;box-sizing:border-box";
  dessiner(null);
  if(!chargeNom){
    chargeNom=true;
    champDemande({action:"lire_nom"}).then(function(r){ nom=r.nom||""; var i=document.getElementById("ffbb-nom"); if(i&&!i.value) i.value=nom; }).catch(function(){});
  }
  function dessiner(msg){
    s.body.innerHTML="";
    gmSection(s.body,"Nom du club à la FFBB","Le nom sous lequel vos équipes apparaissent sur le site de la FFBB. Il peut différer du nom actuel (ancien nom) : vous pouvez en mettre plusieurs, séparés par « ; ».");
    var c1=gmCard();
    var inp=document.createElement("input"); inp.type="text"; inp.id="ffbb-nom"; inp.value=nom; inp.setAttribute("data-notr","");
    inp.placeholder="Nom du club"; inp.style.cssText=st; c1.appendChild(inp);
    var r=gmRow(c1);
    r.appendChild(gmBtn("Chercher les poules","primary",function(){ chercher(inp.value,this); }));
    s.body.appendChild(c1);
    if(msg){ var m=document.createElement("div"); m.style.cssText="font-size:12px;color:var(--mut);margin:0 0 10px;line-height:1.5"; m.textContent=msg; s.body.appendChild(m); }
    var z=document.createElement("div"); z.innerHTML='<div style="font-size:12px;color:var(--mut)">Lecture des poules trouvées…</div>'; s.body.appendChild(z);
    ffbbDecLire().then(function(liste){ FFBB_DEC.n=liste.length; FFBB_DEC.vu=Date.now(); liste_(z,liste); });
  }
  function chercher(valeur,btn){
    if(!String(valeur||"").trim()){ askAlert("Entrez le nom du club tel qu'il apparaît sur le site de la FFBB."); return; }
    btn.disabled=true; btn.textContent="Recherche…";
    nom=valeur;
    champDemande({action:"decouvrir",nom:valeur}).then(function(r){
      dessiner(r.nouvelles?r.nouvelles+" nouvelle(s) poule(s) trouvée(s).":(r.total?"Rien de nouveau : les poules trouvées sont déjà dans la liste ou déjà liées.":"Aucune poule en cours trouvée avec ce nom. Essayez un autre nom (ancien nom, abréviation)."));
    }).catch(function(e){ btn.disabled=false; btn.textContent="Chercher les poules"; askAlert("Recherche impossible : "+((e&&e.message)||e)); });
  }
  function liste_(z,liste){
    z.innerHTML="";
    if(!liste.length){ var v=document.createElement("div"); v.style.cssText="font-size:12px;color:var(--mut);line-height:1.5"; v.textContent="Aucune poule à confirmer pour l'instant. Le serveur cherche aussi chaque nuit et vous prévient quand une nouvelle phase apparaît."; z.appendChild(v); return; }
    gmSection(z,"À confirmer","Vérifiez que c'est bien votre équipe, puis choisissez l'équipe de l'appli et la phase.");
    var teams=(getTeams()||[]).filter(function(t){ return t.name; });
    liste.forEach(function(d){
      var card=gmCard();
      var t=document.createElement("div"); t.style.cssText="font-size:14px;font-weight:800;color:var(--txt)"; t.setAttribute("data-notr",""); t.textContent=d.nom+(d.num!=null?" ("+d.num+")":""); card.appendChild(t);
      var p=document.createElement("div"); p.style.cssText="font-size:12px;color:var(--txt2);margin:2px 0"; p.setAttribute("data-notr",""); p.textContent=[d.comp,d.pouleNom].filter(Boolean).join(" · ")||("Poule "+d.pouleId); card.appendChild(p);
      var fr=function(x){ return String(x||"").split("-").reverse().join("/"); };
      var i=document.createElement("div"); i.style.cssText="font-size:12px;color:var(--mut);margin:0 0 8px;line-height:1.5";
      i.textContent=d.nb+" match(s)"+(d.debut?" · du "+fr(d.debut)+" au "+fr(d.fin):"")+((d.adv&&d.adv.length)?" · contre "+d.adv.join(", "):""); card.appendChild(i);
      var se=document.createElement("select"); se.style.cssText=st; se.setAttribute("data-notr","");
      var o0=document.createElement("option"); o0.value=""; o0.textContent="— Équipe de l'appli —"; se.appendChild(o0);
      teams.forEach(function(tm){ var o=document.createElement("option"); o.value=tm.name; o.textContent=tm.name; se.appendChild(o); });
      var devine=teams.filter(function(tm){ return d.nom&&String(d.nom).toLowerCase().indexOf(String(tm.name).toLowerCase())>=0; })[0]||teams.filter(function(tm){ return String(d.pouleNom||d.comp||"").toLowerCase().indexOf(String(tm.name).toLowerCase())>=0; })[0];
      if(devine) se.value=devine.name;
      card.appendChild(se);
      var sp=document.createElement("select"); sp.style.cssText=st;
      COMP_PHASES.forEach(function(ph){ var o=document.createElement("option"); o.value=ph; o.textContent=ph; if(ph===(d.phase||"")) o.selected=true; sp.appendChild(o); });
      card.appendChild(sp);
      var r=gmRow(card);
      r.appendChild(gmBtn("C'est la bonne équipe","primary",function(){
        if(!se.value){ askAlert("Choisissez l'équipe de l'appli."); return; }
        valider(d,se.value,sp.value,this);
      }));
      r.appendChild(gmBtn("Ignorer","ghost",function(){
        askConfirm("Ignorer cette poule ? Elle ne sera plus proposée.",{confirmText:"Ignorer"}).then(function(ok){
          if(!ok) return;
          window.fbUpdateDoc(window.fbDoc(window.fbDb,"ffbb_decouvertes",d.id),{etat:"ignore"}).then(function(){ FFBB_DEC.n=Math.max(0,FFBB_DEC.n-1); dessiner(null); }).catch(function(){ askAlert("Impossible d'ignorer pour l'instant."); });
        });
      }));
      z.appendChild(card);
    });
  }
  function valider(d,equipe,phase,btn){
    btn.disabled=true; btn.textContent="Liaison…";
    var saison=(typeof getCurrentSeason==="function")?getCurrentSeason():"";
    var division=d.pouleNom||d.comp||("Poule "+d.pouleId);
    var tous=getChampionnats(), id=champId(division,saison);
    if(tous.some(function(x){ return x.id===id; })) id+="_"+String(equipe).replace(/[^A-Za-z0-9]+/g,"-");
    if(tous.some(function(x){ return x.id===id; })) id+="_"+d.pouleId;
    var c={id:id,division:division,saison:saison,equipe:equipe,phase:phase||"",nous:{nom:d.nom,num:d.num==null?null:d.num},rencontres:[],maj:0,ffbb:{pouleId:String(d.pouleId),maj:0,erreur:""}};
    saveChampionnats(tous.concat([c]));
    window.fbUpdateDoc(window.fbDoc(window.fbDb,"ffbb_decouvertes",d.id),{etat:"lie",champId:id,equipeGm:equipe}).catch(function(){});
    FFBB_DEC.n=Math.max(0,FFBB_DEC.n-1);
    // Laisse le temps à la liaison d'arriver sur le serveur, puis premier téléchargement des matchs.
    setTimeout(function(){
      champDemande({action:"actualiser",champId:id}).then(function(r){
        showToast("Poule liée : "+equipe+" · "+(phase||division));
        setTimeout(function(){ champSyncPlanning(); try{ compRendre(); }catch(e){} dessiner(null); },700);
      }).catch(function(e){ askAlert("Poule liée, mais le premier téléchargement a échoué : "+((e&&e.message)||e)+"\nElle sera relue cette nuit."); dessiner(null); });
    },1200);
  }
}

// ── Import FBI : une équipe et une phase à la fois ──
function compImporter(equipe,phase){
  if(!champPeutImporter()){ askAlert("Réservé au dirigeant et à la secrétaire."); return; }
  var teams=(getTeams()||[]).filter(function(t){ return t.name; });
  if(!teams.length){ askAlert("Créez d'abord vos équipes (Admin › Équipes)."); return; }
  var s=gmSheet("Importer depuis FBI");
  var eq=equipe||teams[0].name, ph=phase||"";
  dessiner();
  function phasesFaites(nom){ return getChampionnats().filter(function(c){ return c.equipe===nom; }).map(function(c){ return c.phase||"Championnat"; }); }
  function dessiner(){
    s.body.innerHTML="";
    gmSection(s.body,"Une équipe et une phase à la fois","FBI donne un fichier par équipe et par phase : choisissez l'équipe et la phase, puis le fichier exporté (« Rechercher rencontre »).");
    var c1=gmCard(), st="width:100%;padding:10px;border-radius:var(--rs);border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font-size:13px;margin-bottom:10px";
    var l1=document.createElement("div"); l1.className="comp-lab"; l1.textContent="Équipe"; c1.appendChild(l1);
    var se=document.createElement("select"); se.style.cssText=st; se.setAttribute("data-notr","");
    teams.forEach(function(t){ var o=document.createElement("option"); o.value=t.name; o.textContent=t.name; if(t.name===eq) o.selected=true; se.appendChild(o); });
    se.onchange=function(){ eq=se.value; ph=""; dessiner(); };
    c1.appendChild(se);
    var faites=phasesFaites(eq);
    if(!ph){ ph=COMP_PHASES.filter(function(p){ return faites.indexOf(p)<0; })[0]||COMP_PHASES[0]; }
    var l2=document.createElement("div"); l2.className="comp-lab"; l2.textContent="Phase"; c1.appendChild(l2);
    var sp=document.createElement("select"); sp.style.cssText=st;
    COMP_PHASES.forEach(function(p){ var o=document.createElement("option"); o.value=p; o.textContent=p+(faites.indexOf(p)>=0?" ✓":""); if(p===ph) o.selected=true; sp.appendChild(o); });
    sp.onchange=function(){ ph=sp.value; };
    c1.appendChild(sp);
    var r=gmRow(c1); r.appendChild(gmBtn("Choisir le fichier FBI","primary",choisir));
    s.body.appendChild(c1);
    // Suivi : ce qui est déjà importé, équipe par équipe.
    var faitsTxt=teams.map(function(t){ var f=phasesFaites(t.name); return f.length?{n:t.name,f:f}:null; }).filter(Boolean);
    if(faitsTxt.length){
      gmSection(s.body,"Déjà importé","");
      var c2=gmCard();
      faitsTxt.forEach(function(x){
        var d=document.createElement("div"); d.style.cssText="font-size:12px;color:var(--txt2);padding:3px 0";
        var b=document.createElement("b"); b.textContent=x.n; b.setAttribute("data-notr","");
        var sp2=document.createElement("span"); sp2.textContent=" : "+x.f.sort(function(a,b){ return COMP_PHASES.indexOf(a)-COMP_PHASES.indexOf(b); }).join(", ");
        d.appendChild(b); d.appendChild(sp2); c2.appendChild(d);
      });
      s.body.appendChild(c2);
    }
  }
  function choisir(){
    var inp=document.createElement("input"); inp.type="file"; /* pas de filtre : sur Android, le fichier FBI serait grisé */
    inp.onchange=function(){
      var f=inp.files&&inp.files[0]; if(!f) return;
      s.body.innerHTML='<div style="font-size:12px;color:var(--mut)">Lecture du fichier…</div>';
      champLireFichier(f).then(function(rows){
        var res=champLireFbi(rows);
        if(!res.ok){ askAlert(res.erreur); dessiner(); return; }
        apercu(res);
      }).catch(function(e){ askAlert("Erreur : "+((e&&e.message)||e)); dessiner(); });
    };
    inp.click();
  }
  function apercu(res){
    s.body.innerHTML="";
    gmSection(s.body,eq+" · "+ph,"Division "+res.division+" · "+res.rencontres.length+" rencontre(s) dans le fichier.");
    var c1=gmCard();
    var l1=document.createElement("div"); l1.className="comp-lab"; l1.textContent="Votre équipe dans ce fichier"; c1.appendChild(l1);
    var sel=document.createElement("select"); sel.setAttribute("data-notr","");
    sel.style.cssText="width:100%;padding:10px;border-radius:var(--rs);border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font-size:13px;margin-bottom:10px";
    // Par défaut : la même équipe FBI qu'aux phases déjà importées, sinon la plus présente du fichier.
    var deja=getChampionnats().filter(function(c){ return c.equipe===eq&&c.nous; })[0], def=0;
    if(deja) res.candidats.forEach(function(c,i){ if(c.nom===deja.nous.nom&&c.num===deja.nous.num) def=i; });
    res.candidats.forEach(function(c,i){ var o=document.createElement("option"); o.value=String(i); o.textContent=c.nom+(c.num!=null?" ("+c.num+")":"")+" — "+c.n; if(i===def) o.selected=true; sel.appendChild(o); });
    c1.appendChild(sel);
    var info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);line-height:1.5"; c1.appendChild(info);
    var maj=function(){
      var mn=res.rencontres.map(function(m){ return champMatchNous(m,res.candidats[+sel.value]); }).filter(Boolean), b=champBilan(mn);
      info.textContent=mn.length+" match(s) · "+b.j+" joué(s) · "+(mn.length-b.j)+" à venir.";
    };
    sel.onchange=maj; maj();
    s.body.appendChild(c1);
    var r=gmRow(s.body);
    r.appendChild(gmBtn("Importer","primary",function(){
      var f=champImporterDonnees(res,res.candidats[+sel.value],eq,ph);
      showToast(eq+" · "+ph+" : "+f.ajoutes+" match(s) ajouté(s), "+f.majs+" mis à jour");
      compRendre();
      // On enchaîne sur l'équipe suivante, même phase.
      var i=teams.findIndex(function(t){ return t.name===eq; });
      if(i>=0&&i<teams.length-1){ eq=teams[i+1].name; } dessiner();
    }));
    r.appendChild(gmBtn("Annuler","ghost",dessiner));
  }
}

// ── Match amical : au planning et dans le bandeau, hors classement ──
function compAmical(){
  if(!champPeutEcrire()){ askAlert("Réservé au staff du club."); return; }
  var u=window.ASMB_USER||{}, roles=u.roles||[], tous=(getTeams()||[]).filter(function(t){ return t.name; });
  var teams=(roles.indexOf("dirigeant")>=0||champPeutImporter())?tous:tous.filter(function(t){ return (u.linkedTeamIds||[]).indexOf(t.id)>=0; });
  if(!teams.length) teams=tous;
  if(!teams.length){ askAlert("Créez d'abord vos équipes (Admin › Équipes)."); return; }
  var s=gmSheet("Match amical"), c=gmCard(), st="width:100%;padding:10px;border-radius:var(--rs);border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font-size:13px;margin-bottom:10px;box-sizing:border-box";
  var lab=function(t){ var d=document.createElement("div"); d.className="comp-lab"; d.textContent=t; c.appendChild(d); };
  var mk=function(tag,type){ var x=document.createElement(tag); if(type) x.type=type; x.style.cssText=st; c.appendChild(x); return x; };
  var p=document.createElement("div"); p.style.cssText="font-size:12px;color:var(--txt2);margin-bottom:10px"; p.textContent="Il apparaît au planning et dans les prochains matchs, hors classement."; c.appendChild(p);
  lab("Équipe"); var se=mk("select"); se.setAttribute("data-notr","");
  teams.forEach(function(t){ var o=document.createElement("option"); o.value=t.name; o.textContent=t.name; se.appendChild(o); });
  lab("Adversaire"); var ad=mk("input","text"); ad.maxLength=60;
  lab("Date"); var da=mk("input","date"); da.value=compIso(new Date());
  lab("Heure"); var he=mk("input","time");
  lab("Lieu"); var li=mk("select");
  [["dom","Domicile"],["ext","Extérieur"]].forEach(function(x){ var o=document.createElement("option"); o.value=x[0]; o.textContent=x[1]; li.appendChild(o); });
  lab("Salle (facultatif)"); var sa=mk("input","text"); sa.maxLength=80;
  s.body.appendChild(c);
  var r=gmRow(s.body);
  r.appendChild(gmBtn("Ajouter","primary",function(){
    var adv=ad.value.trim();
    if(!adv||!da.value){ askAlert("Indiquez l'adversaire et la date."); return; }
    var dom=li.value==="dom", ev={id:"amical-"+Date.now(),type:"match",amical:true,
      titre:"Match amical · "+se.value+" "+(dom?"vs ":"à ")+adv,date:da.value,heure:he.value||"",
      lieu:sa.value.trim()||(dom?"Domicile":"Extérieur"),equipe:se.value,domicile:dom,adversaire:adv,presences:{}};
    var evs=getEvents(); evs.push(ev); saveEvents(evs);
    try{ buildPlanning(); }catch(e){}
    s.modal.remove(); showToast("Match amical ajouté au planning"); compRendre();
  }));
  r.appendChild(gmBtn("Annuler","ghost",function(){ s.modal.remove(); }));
}
