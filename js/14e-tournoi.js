/* ===== 14e-tournoi.js — Tournois : équipes, poules, phases finales, planning automatique ===== */
// Un événement de type « tournoi » porte sa configuration dans e.trn :
//   equipes  [{id, nom, club, cat}]
//   cats     {cat: {nbPoules, suite, petiteFinale, duree}}   (format par catégorie)
//   journée  debut, fin ("HH:MM"), pause {debut, fin} ou null, terrains (nombre),
//            battement (min entre deux matchs sur un terrain), repos (une équipe
//            ne joue pas deux matchs d'affilée)
//   matchs   planning généré [{id, cat, phase, poule, label, a, b, aRef, bRef, terrain, debut, fin, hors}]
// Le planning public (sans rien de privé) est copié dans trn_pages/{clubId__eventId},
// lisible sans compte (lien + QR). Les codes de table de marque (jour J) n'y sont jamais.
// Page publique dédiée (tournoi/index.html) ; les anciens liens ?trn= restent ouverts par l'appli.
var TRN_URL_BASE="https://generalmanagerapp.fr/tournoi/?t=";
var TRN_SUITES={aucune:"Rien : classement des poules",finale:"Finale",quarts:"Quarts + demi-finales + finale",demis:"Demi-finales + finale",classement:"Matchs de classement (tout le monde rejoue)"};
var TRN_LETTRES="ABCDEFGH";

// ── Outils purs (testés dans tests/metier/tournoi.test.js) ────────────
function gmJourIso(d){ d=d||new Date(); return d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2); }
function trnMin(h){ var m=String(h||"").match(/^(\d{1,2}):(\d{2})$/); return m?parseInt(m[1],10)*60+parseInt(m[2],10):null; }
function trnHeure(n){ n=Math.round(n); return ("0"+Math.floor(n/60)).slice(-2)+":"+("0"+(n%60)).slice(-2); }
// Heures de l'événement (« 12h30 - 18h », « 12h30 ») → début / fin de la journée du tournoi.
function trnHeuresEvent(e){
  var r=[], re=/(\d{1,2})\s*[h:]\s*(\d{0,2})/gi, m, s=String((e&&e.heure)||"");
  while((m=re.exec(s))&&r.length<2){ var h=parseInt(m[1],10), mi=m[2]?parseInt(m[2],10):0; if(h<24&&mi<60) r.push(("0"+h).slice(-2)+":"+("0"+mi).slice(-2)); }
  return {debut:r[0]||"",fin:r[1]||""};
}
// Confirmation d'arrivée des équipes (1.95.0) : le coach confirme sur place, sinon l'équipe est mise absente
// (forfait général) à l'heure limite. t.arrivee = {on, limite:"HH:MM", armeLe (activé avant l'heure limite, sinon rien n'est retiré)} ; t.presents = {idEquipe: ms} ;
// t.absentesAuto = {idEquipe: ms} (équipes mises absentes par ce système, rétablissables).
function trnArriveeNet(a){
  a=a||{};
  var l=/^([01]\d|2[0-3]):[0-5]\d$/.test(String(a.limite||""))?String(a.limite):"";
  return {on:a.on===true,limite:l,armeLe:Math.max(0,Number(a.armeLe)||0)};
}
// Heure limite en millisecondes (jour de l'événement + HH:MM, heure de l'appareil) ; 0 = pas d'heure limite.
function trnArriveeLimiteMs(e,c){
  var a=(c&&c.arrivee)||trnArriveeNet((e&&e.trn||{}).arrivee);
  if(!a.on||!a.limite) return 0;
  var d=String((e&&e.date)||"").slice(0,10); if(!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 0;
  var t=new Date(d+"T"+a.limite+":00").getTime();
  return isFinite(t)?t:0;
}
// ── Tournoi 3x3 (e.f3.role "organise", créé depuis le pôle 3x3, js/17g) ──
// Réglages 3x3 des catégories pas encore réglées (match de 10 min, pas d'exclusion aux fautes, demies + finales), et
// partage des terrains entre juniors (U…) et seniors : trn.f3ter = "" (mêlés), "separe" (chacun ses terrains),
// "junior" / "senior" (l'un après l'autre, celui-là d'abord).
function trnF3(e){ return !!(e&&e.f3&&e.f3.role==="organise"); }
function trnF3Groupe(cat){ return /senior/i.test(String(cat||""))?"senior":"junior"; }
function trnF3Terrains(mode,cat,cats,n){
  if(mode!=="separe"||n<2||!cats.some(function(c){ return trnF3Groupe(c)!==trnF3Groupe(cat); })) return [];
  var k=Math.ceil(n/2), o=[]; for(var i=1;i<=n;i++) if((i<=k)===(trnF3Groupe(cat)==="junior")) o.push(i); return o;
}
// Journée type d'un stop 3x3 Series : quarts, U21 l'après-midi, concours après les demies, un terrain filles et
// un terrain garçons. Valeurs par défaut seulement : tout réglage enregistré l'emporte. Un tournoi qui avait déjà
// son planning avant (t.journee absent) ne change pas.
var TRN_JOURNEE_APM="14:15";
var TRN_JOURNEE_CONCOURS=[["tir","Concours à 3 points",30],["duel","Concours 1 contre 1",20]];
function trnJournee(e){
  var t=(e&&e.trn)||{};
  return trnF3(e)&&!!(e.f3&&e.f3.serie)&&(t.journee!=null?!!t.journee:!(t.matchs||[]).length);
}
// Concours par défaut : un 3 points et un 1 contre 1 par tranche d'âge. « apres » : placés après ses demi-finales
// au moment de générer ; l'heure affichée avant n'est qu'indicative.
function trnJourneeConcours(t){
  var cats=trnCatsDe(t.equipes||[]).concat((t.inscr&&t.inscr.cats)||[]).filter(function(k){ return k&&k!=="Sans catégorie"; });
  var rang=function(a){ var m=/\d+/.exec(a); return m?parseInt(m[0],10):99; };
  var ages=cats.map(trnCatBase).filter(function(a,i,l){ return l.indexOf(a)===i; }).sort(function(a,b){ return rang(a)-rang(b); });
  var out=[];
  ages.forEach(function(age,i){
    var d=trnMin(rang(age)>=21?"17:51":"12:36");
    TRN_JOURNEE_CONCOURS.forEach(function(c){ out.push({id:c[0]+(i?i+1:""),nom:c[1]+(ages.length>1?" "+age:""),debut:trnHeure(d),duree:c[2],terrains:[],res:[],apres:age}); d+=c[2]; });
  });
  return out;
}
// Créneaux d'un stop 3x3 Series : U18 le matin, U21 l'après-midi (demande d'Ahmed). Proposés tant que rien n'est
// enregistré, y compris sur les stops à venir déjà créés ; enregistrés vides = supprimés, ils ne reviennent pas.
var TRN_CRENEAUX={u18:["09:00","13:50"],u21:["14:15","19:05"]};
function trnCreneauAge(cat){ var m=/u\s*(18|21)(?!\d)/i.exec(String(cat||"")); return m?"u"+m[1]:""; }
function trnCreneaux(e){
  if(!(trnF3(e)&&e.f3.serie)) return null;
  var t=e.trn||{}, d=new Date(), p=function(n){ return (n<10?"0":"")+n; };
  if(!t.creneaux&&e.date&&e.date<d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())) return null; // stop passé : rien ne change
  var out={};
  Object.keys(TRN_CRENEAUX).forEach(function(a){
    var x=t.creneaux&&t.creneaux[a];
    if(!x){ // horaire déjà posé sur une catégorie de cet âge : il reste
      var k=Object.keys(t.cats||{}).filter(function(c){ return trnCreneauAge(c)===a; })[0], v=(k&&t.cats[k])||{};
      x={debut:v.debut||TRN_CRENEAUX[a][0],fin:v.fin||TRN_CRENEAUX[a][1]};
    }
    out[a]={debut:trnMin(x.debut)!=null?x.debut:"",fin:trnMin(x.fin)!=null?x.fin:""};
  });
  return out;
}
function trnF3Cats(t,nT,journee,creneaux){
  var o=Object.assign({},t.cats||{}), cats=trnCatsDe(t.equipes||[]);
  cats.forEach(function(k){ if(o[k]) return; var n=(t.equipes||[]).filter(function(q){ return (q.cat||"Sans catégorie")===k; }).length;
    o[k]={duree:10,periodes:1,fautes:0,suite:journee&&n>=8?"quarts":n>=4?"demis":n===3?"finale":"aucune",petiteFinale:n>=4,terrains:trnF3Terrains(t.f3ter,k,cats,nT)};
    if(journee&&/u\s*21/i.test(k)) o[k].debut=TRN_JOURNEE_APM; });
  if(creneaux) cats.forEach(function(k){ var x=creneaux[trnCreneauAge(k)]; if(x) o[k]=Object.assign({},o[k],{debut:x.debut,fin:x.fin}); });
  return o;
}
// L'une après l'autre : [[catégories jouées d'abord],[ensuite]] ou null.
function trnF3Ordre(t){
  if(t.f3ter!=="junior"&&t.f3ter!=="senior") return null;
  var a=[],b=[]; trnCatsDe(t.equipes||[]).forEach(function(k){ (trnF3Groupe(k)===t.f3ter?a:b).push(k); });
  return a.length&&b.length?[a,b]:null;
}
// Series avec horaires par âge : la journée commence au premier de ces horaires, même si l'événement est noté plus tard.
function trnDebutCreneaux(debut,creneaux,equipes){
  var cats=trnCatsDe(equipes||[]); if(!creneaux||!cats.length||!cats.every(trnCreneauAge)) return debut;
  var h=cats.map(function(k){ return (creneaux[trnCreneauAge(k)]||{}).debut; }).filter(Boolean).sort()[0];
  return h&&trnMin(h)<trnMin(debut)?h:debut;
}
function trnCfg(e){
  var t=(e&&e.trn)||{}, he=trnHeuresEvent(e), f3=trnF3(e), j=trnJournee(e), neuf=j&&t.journee==null;
  return {
    equipes:(e&&typeof trnpFusion==="function")?trnpFusion(e.id,t.equipes):(t.equipes||[]), f3:f3, f3ter:f3?String(t.f3ter||""):"", enchaine:f3?trnF3Ordre(t):null, cats:f3?trnF3Cats(t,Math.max(1,Math.min(12,parseInt(t.terrains,10)||2)),j,trnCreneaux(e)):(t.cats||{}), creneaux:trnCreneaux(e), terrains:Math.max(1,Math.min(12,parseInt(t.terrains,10)||2)),
    debut:trnDebutCreneaux((t.debut&&!(t.debut==="09:00"&&he.debut))?t.debut:(he.debut||"09:00"),trnCreneaux(e),t.equipes), fin:(j&&!he.fin&&(!t.fin||(neuf&&t.fin==="18:00")))?"20:00":(t.fin&&!(t.fin==="18:00"&&he.fin))?t.fin:(he.fin||(he.debut&&trnMin(he.debut)>=trnMin("18:00")?"23:00":"18:00")), pause:t.pause||null,
    battement:(j&&(t.battement==null||(neuf&&t.battement===3)))?2:t.battement!=null?Math.max(0,parseInt(t.battement,10)||0):5, repos:t.repos!==false,
    reposMin:(t.reposMin!=null&&t.reposMin!=="")?Math.max(0,Math.min(120,parseInt(t.reposMin,10)||0)):null,
    premiers:(t.premiers||[]).slice(0,60), concours:trnConcoursNet(j&&t.concours==null?trnJourneeConcours(t):t.concours), journee:j, alterne:t.alterne!=null?!!t.alterne:j, points:trnPointsNet(t.points), synchro:t.synchro!==false, retardAuto:t.retardAuto!==false,
    plan:t.plan||null, topMarqueurs:!!t.topMarqueurs, typesTerrains:trnTypesTerrains(t.typesTerrains,Math.max(1,Math.min(12,parseInt(t.terrains,10)||2))),
    matchs:t.matchs||[], genereLe:t.genereLe||null, publieLe:t.publieLe||null, modifLe:t.modifLe||null,
    arrivee:trnArriveeNet(t.arrivee), sponsors:(typeof trnSponsorsNet==="function")?trnSponsorsNet(t.sponsors):{on:false,duree:8,clubs:false,items:[]}, inscr:trnInscrNet(t.inscr), reglement:String(t.reglement||"").slice(0,4000), reglementImgs:(typeof evtReglementImgsNet==="function")?evtReglementImgsNet(t.reglementImgs):[]
  };
}
// Réglages d'inscription : l'ancienne liste par défaut (v1.41.0) est remplacée par la liste complète.
function trnInscrNet(i){
  i=i||{ouvert:false,cats:[]};
  var c=i.cats||[];
  var ancien=TRN_INSCR_CATS_ANCIENS.some(function(l){ return c.length===l.length&&c.every(function(x,k){ return x===l[k]; }); });
  if(ancien) return Object.assign({},i,{cats:TRN_INSCR_CATS_DEFAUT.slice()});
  return i;
}
// Inscriptions des équipes encore ouvertes ? (case cochée ET date limite pas dépassée ; la page publique est un instantané,
// le contrôle se refait donc à l'affichage, dans les règles Firestore et dans la fonction trnPublic.)
// Places par catégorie : {cat: n} (n ≥ 1), seulement pour les catégories proposées.
function trnMaxNet(m,cats){ var o={}; (cats||[]).forEach(function(k){ var n=parseInt((m||{})[k],10); if(n>=1) o[k]=Math.min(200,n); }); return o; }
// Fin de la saisie des joueurs par les responsables : X jours avant le début du tournoi (0 = pas de date).
function trnVerrouMs(e,jours){ if(!(jours>0)||!/^\d{4}-\d{2}-\d{2}$/.test((e&&e.date)||"")) return 0; return new Date(e.date+"T00:00:00").getTime()-jours*86400000; }
// Équipes déjà acceptées par catégorie (page publiée) : la catégorie est-elle complète ?
function trnCatComplete(p,cat){ var m=((p&&p.maxCat)||{})[cat]; if(!(m>0)) return false; return ((p&&p.equipes)||[]).filter(function(q){ return q.cat===cat; }).length>=m; }
function trnInscrOuvertes(p){ return !!(p&&p.inscrOuvertes)&&!(p.inscrFinMs&&Date.now()>=p.inscrFinMs)&&!trnInscrAVenir(p); }
// 3x3 Series à paiement unique : le stop n'ouvre que le lendemain du précédent.
function trnInscrAVenir(p){ return !!(p&&p.inscrOuvertes&&Number(p.inscrDebutMs)>Date.now()); }
function trnOuvertureTxt(p){ return gmT("Inscriptions : ouverture le")+" "+new Date(Number(p.inscrDebutMs)).toLocaleDateString("fr-FR",{day:"numeric",month:"long"}); }
function trnLimiteTxt(l){ return String(l||"").split("-").reverse().join("/"); }
// Frais d'inscription par équipe fixés par le staff (0 = gratuit).
function trnFrais(c){ var f=Number(c&&c.inscr&&c.inscr.frais); return isFinite(f)&&f>0?Math.round(f*100)/100:0; }
// Lien de paiement affiché aux équipes : une page HelloAsso seulement (jamais une adresse quelconque sur une page publique).
function trnLienPaie(u){ u=String(u||"").trim(); return u.length<=300&&/^https:\/\/(www\.)?helloasso\.com\/[^\s"'<>\\]*$/i.test(u)?u:""; }
// Terrains intérieurs ou extérieurs : ["int","ext",…], un par terrain (intérieur par défaut).
function trnTypesTerrains(l,n){ var o=[]; for(var i=0;i<n;i++) o.push((l&&l[i])==="ext"?"ext":"int"); return o; }
// « Terrain 2 · extérieur » quand le gymnase mélange les deux, sinon « Terrain 2 ».
function trnTerrainTxt(types,t,court){
  types=types||[]; var mixte=types.some(function(x){ return x!==types[0]; });
  return (court?"T":"Terrain ")+t+(mixte?(court?(types[t-1]==="ext"?" ext.":" int."):" · "+(types[t-1]==="ext"?"extérieur":"intérieur")):"");
}
// ── Filles / garçons ──────────────────────────────────────────────────
// Le genre est porté par la fin du nom de la catégorie (« U11 F », « U13 M », « U15 filles »…) ;
// sans suffixe = mixte. Les clubs choisissent Filles / Garçons / Mixte à l'inscription, la valeur
// finale reste « U11 F » (contrôlée par les règles et la fonction trnPublic dans catsInscr).
var TRN_GENRE_RE=/\s+(F|filles?|f[ée]minin(e?s?)|M|g|gar[çc]ons?|masculin(s?))$/i;
function trnGenreCat(cat){ var c=String(cat||"").trim(); if(/(^|\s)(F|filles?|f[ée]minin(e?s?))$/i.test(c)) return "F"; if(/(^|\s)(M|g|gar[çc]ons?|masculin(s?))$/i.test(c)) return "M"; return ""; }
function trnCatBase(cat){ return String(cat||"").trim().replace(TRN_GENRE_RE,"").trim()||String(cat||"").trim(); }
function trnCatAvecGenre(base,g){ base=trnCatBase(base); return g==="F"?base+" F":g==="M"?base+" M":base; }
var TRN_GENRE_COUL={F:"#D4537E",M:"#378ADD"};
// Petit point de couleur devant un nom (rose = filles, bleu = garçons, rien pour mixte).
function trnGenrePoint(cat){ var g=trnGenreCat(cat); return g?'<span aria-hidden="true" style="display:inline-block;width:8px;height:8px;border-radius:50%;background:'+TRN_GENRE_COUL[g]+';margin-right:6px;vertical-align:1px"></span>':""; }
// Catégories proposées à l'inscription : niveaux tapés par le staff (« U9, U11 ») + réglage genres
// ("" = tel quel, "F" / "M" = filles ou garçons seulement, "x" = mixte, "fm" = filles et garçons séparés, "fmx" = filles, garçons et mixte). Un niveau déjà
// suffixé (« U11 F ») reste tel quel.
function trnCatsEtendre(niveaux,genres){
  var out=[];
  (niveaux||[]).forEach(function(n){
    n=String(n||"").trim().slice(0,17); if(!n) return;
    var l=(!genres||genres==="x"||trnGenreCat(n))?[n]:genres==="F"||genres==="M"?[n+" "+genres]:genres==="fmx"?[n+" F",n+" M",n]:[n+" F",n+" M"];
    l.forEach(function(x){ if(out.indexOf(x)<0) out.push(x); });
  });
  return out.slice(0,30);
}
// Pour le formulaire public : catégories regroupées par niveau, avec les genres possibles.
function trnCatsGrouper(cats){
  var out=[], idx={};
  (cats||[]).forEach(function(c){ var b=trnCatBase(c); if(idx[b]==null){ idx[b]=out.length; out.push({niv:b,opts:[]}); } out[idx[b]].opts.push({g:trnGenreCat(c),cat:c}); });
  return out;
}
function trnCatsDe(equipes){
  var vus={}, out=[];
  equipes.forEach(function(q){ var c=q.cat||"Sans catégorie"; if(!vus[c]){ vus[c]=1; out.push(c); } });
  return out;
}
// Points du classement des poules (FIBA par défaut : victoire 2, défaite 1, forfait 0 ;
// égalité au score = « nul ») et départage des égalités : « direct » (matchs entre les
// équipes à égalité d'abord) ou « ecart » (écart général d'abord, défaut depuis 1.95.0).
function trnPointsNet(p){
  p=p||{}; var n=function(v,d){ v=parseInt(v,10); return isNaN(v)?d:Math.max(0,Math.min(10,v)); };
  return {v:n(p.v,2),n:n(p.n,1),d:n(p.d,1),f:n(p.f,0),dep:p.dep==="direct"?"direct":"ecart"};
}
// Repos entre deux matchs d'une même équipe (minutes) : réglage en minutes, sinon
// l'ancienne case « jamais deux matchs d'affilée » (= la durée d'un match).
function trnReposDe(cfg,len){ return cfg.reposMin!=null?cfg.reposMin:(cfg.repos?len:0); }
// Concours (3 points, lancers francs…) : blocs à heure fixe qui réservent un ou tous les terrains.
// {id, nom, debut "HH:MM", duree (min), terrains [numéros] ; vide = tous}. Le planning s'organise autour.
function trnConcoursNet(l){
  return (Array.isArray(l)?l:[]).slice(0,10).map(function(x,i){
    x=x||{}; var d=trnMin(x.debut); if(d==null) return null;
    var ter=(Array.isArray(x.terrains)?x.terrains:[]).map(function(n){ return parseInt(n,10); }).filter(function(n,k,a){ return n>=1&&n<=12&&a.indexOf(n)===k; });
    var o={id:String(x.id||("c"+i)).replace(/[^A-Za-z0-9_-]/g,"").slice(0,20)||("c"+i), nom:String(x.nom||"").trim().slice(0,60)||"Concours", debut:trnHeure(d), duree:Math.max(1,Math.min(240,parseInt(x.duree,10)||20)), terrains:ter, res:trnConcoursResNet(x.res)};
    var apres=String(x.apres||"").trim().slice(0,20); if(apres) o.apres=apres;
    return o;
  }).filter(Boolean);
}
// Résultats d'un concours : [{n: participant, eq: équipe ou club, s: score}] (60 au plus, score de 0 à 9999).
function trnConcoursResNet(l){
  return (Array.isArray(l)?l:[]).map(function(r){
    r=r||{}; var n=String(r.n||"").trim().slice(0,40), sc=parseFloat(String(r.s==null?"":r.s).replace(",","."));
    if(!n) return null;
    var o={n:n,eq:String(r.eq||"").trim().slice(0,40),s:isFinite(sc)?Math.max(0,Math.min(9999,Math.round(sc*10)/10)):null};
    // Concours à 3 points : barrage de qualification (q), finale (f) et barrage de finale (fb).
    ["q","f","fb"].forEach(function(k){ var v=parseInt(r[k],10); if(isFinite(v)) o[k]=Math.max(0,Math.min(9999,v)); });
    return o;
  }).filter(Boolean).slice(0,60);
}
// Classement : les finalistes (score de finale) d'abord, puis la qualification ; ex æquo au même rang ;
// sans score = en fin de liste, sans rang.
function trnConcoursCle(r){ var v=function(x){ return x==null?-1:x; }; return r.f!=null?[1,r.f,v(r.fb)]:[0,v(r.s),v(r.q)]; }
function trnConcoursCmp(a,b){ var x=trnConcoursCle(a), y=trnConcoursCle(b); return y[0]-x[0]||y[1]-x[1]||y[2]-x[2]; }
function trnConcoursClassement(res){
  var l=trnConcoursResNet(res).map(function(r,i){ return {r:r,i:i}; });
  l.sort(function(a,b){ return trnConcoursCmp(a.r,b.r)||a.i-b.i; });
  var rang=0, prec=null;
  return l.map(function(x,k){ var r=x.r; if(r.s==null&&r.f==null){ r.rang=null; return r; } if(!prec||trnConcoursCmp(prec,r)){ rang=k+1; prec=r; } r.rang=rang; return r; });
}
// Finale à 2 : qui est qualifié, qui doit passer un barrage, qui gagne (pour un groupe de tireurs).
function trnConcoursFinale(res){
  var v=function(x){ return x==null?-1:x; };
  var l=trnConcoursResNet(res).filter(function(r){ return r.s!=null; }).sort(function(a,b){ return b.s-a.s||v(b.q)-v(a.q); });
  var out={barrage:[],finalistes:[],barrageFinale:[],champion:null};
  if(l.length<2) return out;
  if(l[2]&&l[2].s===l[1].s){
    out.barrage=l.filter(function(r){ return r.s===l[1].s; });
    // Barrage fini quand tous ont tiré et que la dernière place n'est plus partagée.
    if(out.barrage.some(function(r){ return r.q==null; })||(l[2].q===l[1].q)) return out;
  }
  out.finalistes=l.slice(0,2);
  var a=out.finalistes[0], b=out.finalistes[1];
  if(a.f!=null&&b.f!=null){
    if(a.f===b.f&&v(a.fb)===v(b.fb)) out.barrageFinale=[a,b];
    else out.champion=a.f>b.f||(a.f===b.f&&v(a.fb)>v(b.fb))?a:b;
  }
  return out;
}
// Paniers à 3 et 4 points : 1, 2 et 5 sont impossibles.
function trnScoreTirValide(v){ v=Number(v); return v===Math.floor(v)&&v>=0&&v!==1&&v!==2&&v!==5; }
function trnConcoursFin(c){ return trnHeure(trnMin(c.debut)+c.duree); }
// Blocs en minutes pour le planificateur : ter = indices de terrains (null = tous).
function trnBlocsConcours(cfg,nT){
  return (cfg.concours||[]).map(function(c){
    var s=trnMin(c.debut); if(s==null) return null;
    var t=(c.terrains||[]).map(function(x){ return x-1; }).filter(function(x){ return x>=0&&x<nT; });
    return {s:s,e:s+c.duree,ter:t.length?t:null};
  }).filter(Boolean);
}
function trnConcoursPrend(b,t){ return !b.ter||b.ter.indexOf(t)>=0; }
// Le terrain t est pris par un concours entre s et e ?
function trnConcoursBloque(blocs,t,s,e){ return blocs.some(function(b){ return s<b.e&&e>b.s&&trnConcoursPrend(b,t); }); }
// Premier horaire ≥ s où un match de len minutes tient sur le terrain t.
function trnConcoursDecaler(blocs,t,s,len){
  for(var g=0;g<30;g++){
    var b=blocs.filter(function(x){ return s<x.e&&s+len>x.s&&trnConcoursPrend(x,t); })[0];
    if(!b) return s; s=b.e;
  }
  return s;
}
// Tous les terrains sont pris par des concours à l'instant T : premier instant libre.
function trnConcoursLibre(blocs,T,nT){
  for(var g=0;g<30;g++){
    var actifs=blocs.filter(function(b){ return T>=b.s&&T<b.e; }), pris=0;
    for(var t=0;t<nT;t++) if(actifs.some(function(b){ return trnConcoursPrend(b,t); })) pris++;
    if(pris<nT||!actifs.length) return T;
    T=Math.min.apply(null,actifs.map(function(b){ return b.e; }));
  }
  return T;
}
// Matchs déjà joués ou en cours (cfg.figes) : ils restent où ils sont, le planning reprend à cfg.depuis.
function trnFigesPlacer(cfg,matchs,bat,reposFn){
  var figes=(cfg.figes||[]), ids={}, out=[], pret={}, finDe={}, libreT={};
  figes.forEach(function(m){
    var f=trnMin(m.fin); if(f==null) return;
    ids[m.id]=1; out.push(m); finDe[m.id]=f;
    [m.a,m.b].forEach(function(q){ if(q) pret[q]=Math.max(pret[q]||0,f+bat+reposFn(m.duree||0)); });
    if(m.terrain) libreT[m.terrain-1]=Math.max(libreT[m.terrain-1]||0,f+bat);
  });
  return {ids:ids,out:out,pret:pret,finDe:finDe,libreT:libreT};
}
function trnConfCat(cfg,cat){
  var n=cfg.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===cat; }).length;
  var c=cfg.cats[cat]||{};
  var nbP=parseInt(c.nbPoules,10)||(n>=8?2:1);
  // fautes : nombre de fautes qui exclut un joueur (5 par défaut, 0 = pas d'exclusion).
  var fa=parseInt(c.fautes,10); fa=isNaN(fa)?5:Math.max(0,Math.min(10,fa));
  // Périodes : c.duree = durée d'UNE période (= du match s'il n'y en a qu'une), pausePer = pause
  // entre deux périodes. duree renvoyé = durée totale du match (utilisée par le planning).
  var per=Math.max(1,Math.min(4,parseInt(c.periodes,10)||1)), dp=Math.max(per>1?2:4,Math.min(80,parseInt(c.duree,10)||20));
  var pp=per>1?Math.max(0,Math.min(30,c.pausePer!=null&&c.pausePer!==""?parseInt(c.pausePer,10)||0:1)):0;
  return {nbPoules:Math.max(1,Math.min(nbP,Math.max(1,Math.floor(n/2)))), suite:c.suite||"aucune", petiteFinale:!!c.petiteFinale, duree:per*dp+(per-1)*pp, periodes:per, dureePer:dp, pausePer:pp, fautes:fa,
    debut:trnMin(c.debut)!=null?c.debut:"", fin:trnMin(c.fin)!=null?c.fin:"", terrains:(c.terrains||[]).map(function(x){ return parseInt(x,10); }).filter(function(x){ return x>=1&&x<=12; }), toutes:!!c.toutes,
    // Journée type d'un stop : à 7, la poule unique ferait 21 matchs (la catégorie déborde sur la suivante) → 4 matchs chacune.
    quatre:!!cfg.journee&&n===7&&nbP===1};
}
// Formats possibles selon le nombre de poules et la taille de la plus petite.
function trnSuitesPossibles(nbPoules,taillePlusPetite,nbEquipes){
  var s=["aucune"];
  if(nbPoules===1&&nbEquipes>=3) s.push("finale");
  if(nbPoules===1&&nbEquipes>=4) s.push("demis");
  if(nbPoules===1&&nbEquipes>=8) s.push("quarts");
  if(nbPoules===2&&taillePlusPetite>=1) s.push("finale");
  if(nbPoules===2&&taillePlusPetite>=2) s.push("demis","classement");
  if(nbPoules===2&&taillePlusPetite>=4) s.push("quarts");
  if(nbPoules===4) s.push("demis","quarts");
  return s;
}
// Répartition en poules : les équipes d'un même club sont écartées autant que possible.
function trnPoules(equipes,nb){
  var parClub={}, clubs=[];
  equipes.forEach(function(q){ var k=(q.club||"").toLowerCase().trim()||("_"+q.id); if(!parClub[k]){ parClub[k]=[]; clubs.push(k); } parClub[k].push(q.id); });
  clubs.sort(function(a,b){ return parClub[b].length-parClub[a].length; });
  var ordre=[], reste=true;
  for(var i=0;reste;i++){ reste=false; clubs.forEach(function(k){ if(parClub[k][i]!=null){ ordre.push(parClub[k][i]); reste=true; } }); }
  var poules=[]; for(var p=0;p<nb;p++) poules.push([]);
  ordre.forEach(function(id,j){ var tour=Math.floor(j/nb), pos=j%nb; poules[tour%2?nb-1-pos:pos].push(id); });
  return poules;
}
// Tous contre tous (méthode du cercle) : tours successifs où chacun joue au plus une fois.
function trnTours(ids){
  var l=ids.slice(); if(l.length%2) l.push(null);
  var n=l.length, tours=[];
  for(var r=0;r<n-1;r++){
    var t=[];
    for(var i=0;i<n/2;i++){ var a=l[i], b=l[n-1-i]; if(a!=null&&b!=null) t.push(r%2?[b,a]:[a,b]); }
    tours.push(t);
    l.splice(1,0,l.pop());
  }
  return tours;
}
function trnRefTxt(r,labels){
  if(!r) return "";
  if(r.r==="rang") return r.rang+(r.rang===1?"er":"e")+" poule "+r.poule;
  var lab=(labels&&labels[r.match])||"match";
  return (r.r==="vainq"?"Vainqueur ":"Perdant ")+lab.toLowerCase();
}
// Matchs d'une catégorie : poules (tous contre tous) puis la suite choisie.
function trnMatchsCat(cat,equipesCat,conf){
  var poules=trnPoules(equipesCat,conf.nbPoules), out=[], k=0;
  function id(s){ return cat+"|"+s; }
  // 7 équipes, 4 matchs chacune : on garde les duels à 1 ou 2 places d'écart (14 matchs, 2 adversaires de chaque côté).
  var garder=function(p,m){ if(!conf.quatre) return true; var d=Math.abs(p.indexOf(m[0])-p.indexOf(m[1])); return Math.min(d,p.length-d)<=2; };
  poules.forEach(function(p,ip){
    var L=TRN_LETTRES.charAt(ip);
    trnTours(p).forEach(function(tour,r){
      tour.filter(function(m){ return garder(p,m); }).forEach(function(m){ out.push({id:id("P"+L+(++k)),cat:cat,phase:"poule",poule:L,tour:r,a:m[0],b:m[1],label:(poules.length>1?"Poule "+L:"Poule"),duree:conf.duree}); });
    });
  });
  var tailles=poules.map(function(p){ return p.length; }), mini=Math.min.apply(null,tailles);
  var ok=trnSuitesPossibles(poules.length,mini,equipesCat.length);
  var suite=ok.indexOf(conf.suite)>=0?conf.suite:"aucune", avert=[];
  if(conf.quatre) avert.push(cat+" : à 7 équipes, 4 matchs de poule chacune pour tenir l'horaire.");
  if(conf.suite&&conf.suite!=="aucune"&&suite==="aucune") avert.push(cat+" : la suite choisie n'est pas possible avec "+equipesCat.length+" équipes en "+poules.length+" poule"+(poules.length>1?"s":"")+" : il n'y aura que les matchs de poule (pas de finale ni de petite finale).");
  if(suite==="finale"&&conf.petiteFinale&&poules.length===1&&equipesCat.length<4) avert.push(cat+" : pas de petite finale possible avec "+equipesCat.length+" équipes dans une seule poule (il en faut au moins 4, ou 2 poules).");
  function rang(L,n){ return {r:"rang",poule:L,rang:n}; }
  function fin(code,label,aRef,bRef,niveau){ var m={id:id(code),cat:cat,phase:"finale",niveau:niveau,label:label,a:null,b:null,aRef:aRef,bRef:bRef,duree:conf.duree}; out.push(m); return m; }
  var P=poules.length;
  if(suite==="finale"){
    // La petite finale passe avant la finale (la finale clôt la journée de la catégorie).
    if(P===1){ if(conf.petiteFinale&&equipesCat.length>=4) fin("PF","Petite finale",rang("A",3),rang("A",4),1); fin("F","Finale",rang("A",1),rang("A",2),1); }
    else { if(conf.petiteFinale) fin("PF","Petite finale",rang("A",2),rang("B",2),1); fin("F","Finale",rang("A",1),rang("B",1),1); }
  } else if(suite==="quarts"){
    var q1,q2,q3,q4;
    if(P===1){ q1=fin("Q1","Quart de finale 1",rang("A",1),rang("A",8),1); q2=fin("Q2","Quart de finale 2",rang("A",4),rang("A",5),1); q3=fin("Q3","Quart de finale 3",rang("A",2),rang("A",7),1); q4=fin("Q4","Quart de finale 4",rang("A",3),rang("A",6),1); }
    else if(P===2){ q1=fin("Q1","Quart de finale 1",rang("A",1),rang("B",4),1); q2=fin("Q2","Quart de finale 2",rang("B",2),rang("A",3),1); q3=fin("Q3","Quart de finale 3",rang("B",1),rang("A",4),1); q4=fin("Q4","Quart de finale 4",rang("A",2),rang("B",3),1); }
    else { q1=fin("Q1","Quart de finale 1",rang("A",1),rang("B",2),1); q2=fin("Q2","Quart de finale 2",rang("C",1),rang("D",2),1); q3=fin("Q3","Quart de finale 3",rang("B",1),rang("A",2),1); q4=fin("Q4","Quart de finale 4",rang("D",1),rang("C",2),1); }
    var e1=fin("D1","Demi-finale 1",{r:"vainq",match:q1.id},{r:"vainq",match:q2.id},2), e2=fin("D2","Demi-finale 2",{r:"vainq",match:q3.id},{r:"vainq",match:q4.id},2);
    if(conf.petiteFinale) fin("PF","Petite finale",{r:"perd",match:e1.id},{r:"perd",match:e2.id},3);
    fin("F","Finale",{r:"vainq",match:e1.id},{r:"vainq",match:e2.id},3);
  } else if(suite==="demis"){
    var d1,d2;
    if(P===1){ d1=fin("D1","Demi-finale 1",rang("A",1),rang("A",4),1); d2=fin("D2","Demi-finale 2",rang("A",2),rang("A",3),1); }
    else if(P===2){ d1=fin("D1","Demi-finale 1",rang("A",1),rang("B",2),1); d2=fin("D2","Demi-finale 2",rang("B",1),rang("A",2),1); }
    else { d1=fin("D1","Demi-finale 1",rang("A",1),rang("D",1),1); d2=fin("D2","Demi-finale 2",rang("B",1),rang("C",1),1); }
    if(conf.petiteFinale) fin("PF","Petite finale",{r:"perd",match:d1.id},{r:"perd",match:d2.id},2);
    fin("F","Finale",{r:"vainq",match:d1.id},{r:"vainq",match:d2.id},2);
  } else if(suite==="classement"){
    for(var n=mini;n>=1;n--) fin("C"+n,n===1?"Finale":"Match pour la "+(2*n-1)+"e place",rang("A",n),rang("B",n),1);
  }
  // « Toutes les places » : les équipes qui ne jouent pas la suite ont aussi leurs matchs de
  // classement. Ils passent avant la finale (la finale clôt la journée de la catégorie).
  if(conf.toutes&&suite!=="classement"&&suite!=="aucune"){
    var plus=[], place=function(code,label,a,b){ plus.push({id:id(code),cat:cat,phase:"finale",niveau:1,label:label,a:null,b:null,aRef:a,bRef:b,duree:conf.duree}); };
    var nbEq=equipesCat.length;
    if(P===1){
      var d0=suite==="quarts"?9:suite==="demis"?5:(conf.petiteFinale&&nbEq>=4?5:3);
      for(var r1=d0;r1+1<=nbEq;r1+=2) place("CL"+r1,"Match pour la "+r1+"e place",rang("A",r1),rang("A",r1+1));
    } else if(P===2){
      var r0=suite==="quarts"?5:suite==="finale"?(conf.petiteFinale?3:2):3;
      for(var r2=r0;r2<=mini;r2++) place("CL"+r2,"Match pour la "+(2*r2-1)+"e place",rang("A",r2),rang("B",r2));
    } else if(P===4&&suite==="demis"){
      var min4=Math.min.apply(null,tailles);
      for(var r4=2;r4<=min4;r4++){
        var lab="Classement places "+(4*(r4-1)+1)+"-"+(4*r4);
        place("CL"+r4+"a",lab,rang("A",r4),rang("B",r4)); place("CL"+r4+"b",lab,rang("C",r4),rang("D",r4));
      }
    }
    if(plus.length){ var iF=-1; out.forEach(function(m,i){ if(iF<0&&m.phase==="finale") iF=i; }); if(iF<0) iF=out.length; out.splice.apply(out,[iF,0].concat(plus)); }
  }
  return {poules:poules.map(function(p,i){ return {nom:TRN_LETTRES.charAt(i),equipes:p}; }),matchs:out,suite:suite,avert:avert};
}
function trnDeps(m,tous){
  var ids=[];
  // Catégories jouées l'une après l'autre (3x3) : m.apres = catégories à finir avant.
  if(m.apres) tous.forEach(function(x){ if(m.apres.indexOf(x.cat)>=0) ids.push(x.id); });
  if(m.phase==="poule") return ids;
  [m.aRef,m.bRef].forEach(function(r){
    if(!r) return;
    if(r.r==="rang") tous.forEach(function(x){ if(x.cat===m.cat&&x.phase==="poule"&&x.poule===r.poule) ids.push(x.id); });
    else ids.push(r.match);
  });
  // La finale est le dernier match de la catégorie : elle attend la petite finale et les matchs de classement.
  if(m.phase==="finale"&&m.label==="Finale") tous.forEach(function(x){ if(x.cat===m.cat&&x.phase==="finale"&&x.id!==m.id&&x.label!=="Finale"&&ids.indexOf(x.id)<0) ids.push(x.id); });
  return ids;
}
// Planning : à chaque étape, le match (et le terrain) qui peut commencer le plus tôt,
// en respectant : terrain libre + battement, équipes reposées, matchs précédents finis,
// pause de midi. Ordre de priorité à égalité : tour de poule, puis catégorie.
function trnPlanifier(matchs,cfg){
  if(cfg.synchro!==false) return trnPlanifierRotations(matchs,cfg);
  var deb=trnMin(cfg.debut)||540, fin=trnMin(cfg.fin)||1080, bat=cfg.battement||0;
  var pd=cfg.pause?trnMin(cfg.pause.debut):null, pf=cfg.pause?trnMin(cfg.pause.fin):null;
  var libre=[]; for(var t=0;t<cfg.terrains;t++) libre.push(deb);
  var pret={}, finDe={}, reste=matchs.map(function(m,i){ return {m:m,i:i,deps:trnDeps(m,matchs)}; }), out=[], hors=0;
  // Concours (blocs réservés) et matchs déjà joués (cfg.figes) : le planning reprend à cfg.depuis.
  var blocs=trnBlocsConcours(cfg,libre.length), fg=trnFigesPlacer(cfg,matchs,bat,function(len){ return trnReposDe(cfg,len); }), dep0=trnMin(cfg.depuis);
  if(dep0!=null) for(var t0=0;t0<libre.length;t0++) libre[t0]=Math.max(libre[t0],dep0);
  Object.keys(fg.libreT).forEach(function(k){ if(libre[k]!=null) libre[k]=Math.max(libre[k],fg.libreT[k]); });
  pret=fg.pret; finDe=fg.finDe; out=fg.out.slice(); reste=reste.filter(function(x){ return !fg.ids[x.m.id]; });
  // Par catégorie : heure de début, heure de fin et terrains autorisés (vide = tous).
  var catC={}; function cc(cat){
    if(!catC[cat]){ var c=(cfg.cats&&cfg.cats[cat])||{}, d=trnMin(c.debut), f=trnMin(c.fin);
      var tt=(c.terrains||[]).map(function(x){ return parseInt(x,10)-1; }).filter(function(x){ return x>=0&&x<libre.length; });
      catC[cat]={deb:d!=null?Math.max(d,deb):deb,fin:f!=null&&f>(d!=null?d:deb)?f:fin,ter:tt.length?tt:null}; }
    return catC[cat];
  }
  // Équipes qui jouent en premier : leur premier match passe avant les autres à égalité d'horaire.
  var prem={}; (cfg.premiers||[]).forEach(function(id){ prem[id]=1; });
  function premier(m){ return [m.a,m.b].some(function(q){ return q&&prem[q]&&pret[q]==null; })?0:1; }
  function apresPause(s,len){ if(pd!=null&&pf!=null&&pf>pd&&s<pf&&s+len>pd) return pf; return s; }
  while(reste.length){
    var best=null;
    reste.forEach(function(x){
      if(!x.deps.every(function(d){ return finDe[d]!=null; })) return;
      var len=x.m.duree, C=cc(x.m.cat), s0=Math.max(C.deb,x.m.min||0), pr=premier(x.m);
      x.deps.forEach(function(d){ s0=Math.max(s0,finDe[d]+bat+trnReposDe(cfg,len)); });
      [x.m.a,x.m.b].forEach(function(q){ if(q&&pret[q]!=null) s0=Math.max(s0,pret[q]); });
      for(var t=0;t<libre.length;t++){
        if(C.ter&&C.ter.indexOf(t)<0) continue;
        var s=apresPause(Math.max(s0,libre[t]),len); s=apresPause(trnConcoursDecaler(blocs,t,s,len),len);
        if(!best||s<best.s||(s===best.s&&(pr<best.pr||(pr===best.pr&&x.i<best.x.i)))) best={x:x,t:t,s:s,pr:pr};
      }
    });
    if(!best) break; // dépendance impossible (ne devrait pas arriver)
    var m=Object.assign({},best.x.m), len=m.duree; delete m.min;
    m.terrain=best.t+1; m.debut=trnHeure(best.s); m.fin=trnHeure(best.s+len); m.hors=best.s+len>cc(m.cat).fin;
    if(m.hors) hors++;
    libre[best.t]=best.s+len+bat;
    finDe[m.id]=best.s+len;
    [m.a,m.b].forEach(function(q){ if(q) pret[q]=best.s+len+bat+trnReposDe(cfg,len); });
    out.push(m);
    reste.splice(reste.indexOf(best.x),1);
  }
  out.sort(function(a,b){ return trnMin(a.debut)-trnMin(b.debut)||a.terrain-b.terrain; });
  var dernier=out.length?Math.max.apply(null,out.map(function(m){ return trnMin(m.fin); })):deb;
  return {matchs:out,hors:hors,finReelle:trnHeure(dernier)};
}
// Planning par rotations (défaut, réglage « synchro ») : tous les terrains démarrent en même temps.
// À chaque rotation, chaque terrain prend le premier match prêt (équipes reposées, matchs précédents
// finis, horaire et terrains de sa catégorie) ; la rotation dure le plus long de ses matchs, puis
// le battement. Un terrain reste vide seulement s'il n'y a aucun match possible (ex. équipes en nombre impair).
function trnPlanifierRotations(matchs,cfg){
  var deb=trnMin(cfg.debut)||540, fin=trnMin(cfg.fin)||1080, bat=cfg.battement||0, nT=Math.max(1,cfg.terrains||1);
  var pd=cfg.pause?trnMin(cfg.pause.debut):null, pf=cfg.pause?trnMin(cfg.pause.fin):null, pause=pd!=null&&pf!=null&&pf>pd;
  var repos=cfg.reposMin!=null?cfg.reposMin:0, rot=0, derniere={}, suite={};
  var pret={}, finDe={}, reste=matchs.map(function(m,i){ return {m:m,i:i,deps:trnDeps(m,matchs)}; }), out=[], hors=0;
  // Concours (blocs réservés) et matchs déjà joués (cfg.figes) : le planning reprend à cfg.depuis.
  var blocs=trnBlocsConcours(cfg,nT), fg=trnFigesPlacer(cfg,matchs,bat,function(len){ return trnReposDe(cfg,len); });
  pret=fg.pret; finDe=fg.finDe; out=fg.out.slice(); reste=reste.filter(function(x){ return !fg.ids[x.m.id]; });
  var catC={}; function cc(cat){
    if(!catC[cat]){ var c=(cfg.cats&&cfg.cats[cat])||{}, d=trnMin(c.debut), f=trnMin(c.fin);
      var tt=(c.terrains||[]).map(function(x){ return parseInt(x,10)-1; }).filter(function(x){ return x>=0&&x<nT; });
      catC[cat]={deb:d!=null?Math.max(d,deb):deb,fin:f!=null&&f>(d!=null?d:deb)?f:fin,ter:tt.length?tt:null}; }
    return catC[cat];
  }
  var prem={}; (cfg.premiers||[]).forEach(function(id){ prem[id]=1; });
  function premier(m){ return [m.a,m.b].some(function(q){ return q&&prem[q]&&pret[q]==null; })?0:1; }
  function pretDes(x){ return x.deps.every(function(d){ return finDe[d]!=null; }); }
  function auPlusTot(x){
    var len=x.m.duree, s0=Math.max(cc(x.m.cat).deb,x.m.min||0);
    x.deps.forEach(function(d){ s0=Math.max(s0,finDe[d]+bat+repos); });
    [x.m.a,x.m.b].forEach(function(q){ if(q&&pret[q]!=null) s0=Math.max(s0,pret[q]); });
    return s0;
  }
  var T=deb, garde=0, dep1=trnMin(cfg.depuis); if(dep1!=null) T=Math.max(T,dep1);
  while(reste.length&&garde++<2000){
    if(pause&&T>=pd&&T<pf) T=pf;
    T=trnConcoursLibre(blocs,T,nT);
    var pris=[], occupe={};
    // Priorité : équipes qui jouent en premier, puis celles qui n'ont pas joué la rotation d'avant,
    // puis celles qui attendent depuis le plus longtemps, puis l'ordre des tours.
    var attente=function(m){ return Math.max.apply(null,[m.a,m.b].map(function(q){ return q&&derniere[q]!=null?derniere[q]:-1; })); };
    var enSuite=function(m){ return Math.max.apply(null,[m.a,m.b].map(function(q){ return q&&derniere[q]===rot-1?(suite[q]||1):0; })); };
    var ordre=reste.filter(pretDes).map(function(x){ return {x:x,s:auPlusTot(x),pr:premier(x.m),avant:enSuite(x.m),w:attente(x.m)}; })
      .filter(function(o){ return o.s<=T; }).sort(function(a,b){ return a.pr-b.pr||a.avant-b.avant||a.w-b.w||a.x.i-b.x.i; });
    // Alternance : le terrain 1 aux filles, le 2 aux garçons, puis on inverse à la rotation suivante. Un terrain
    // resté libre (aucun match du genre voulu) prend ensuite n'importe quel match prêt.
    var servi={}, prendre=function(t,genre){
      if(servi[t]) return;
      for(var k=0;k<ordre.length;k++){
        var o=ordre[k], m=o.x.m, C=cc(m.cat);
        if(o.pris||(genre&&trnGenreCat(m.cat)!==genre)||(C.ter&&C.ter.indexOf(t)<0)||(m.a&&occupe[m.a])||(m.b&&occupe[m.b])||trnConcoursBloque(blocs,t,T,T+m.duree)) continue;
        o.pris=true; servi[t]=1; pris.push({x:o.x,t:t}); if(m.a) occupe[m.a]=1; if(m.b) occupe[m.b]=1; return;
      }
    };
    if(cfg.alterne&&nT>1) for(var g=0;g<nT;g++) prendre(g,(g+rot)%2?"M":"F");
    for(var t=0;t<nT;t++) prendre(t,"");
    if(!pris.length){
      var proch=reste.filter(pretDes).map(auPlusTot).filter(function(s){ return s>T; });
      blocs.forEach(function(b){ if(b.e>T) proch.push(b.e); });
      if(!proch.length) break;
      T=Math.min.apply(null,proch); continue;
    }
    var L=Math.max.apply(null,pris.map(function(p){ return p.x.m.duree; }));
    if(pause&&T<pf&&T+L>pd){ T=pf; continue; }
    pris.forEach(function(p){
      var m=Object.assign({},p.x.m), len=m.duree; delete m.min;
      m.terrain=p.t+1; m.debut=trnHeure(T); m.fin=trnHeure(T+len); m.hors=T+len>cc(m.cat).fin;
      if(m.hors) hors++;
      finDe[m.id]=T+len;
      [m.a,m.b].forEach(function(q){ if(q) pret[q]=T+len+bat+repos; suite[q]=derniere[q]===rot-1?(suite[q]||1)+1:1; derniere[q]=rot; });
      out.push(m); reste.splice(reste.indexOf(p.x),1);
    });
    T+=L+bat; rot++;
  }
  out.sort(function(a,b){ return trnMin(a.debut)-trnMin(b.debut)||a.terrain-b.terrain; });
  var dernier=out.length?Math.max.apply(null,out.map(function(m){ return trnMin(m.fin); })):deb;
  return {matchs:out,hors:hors,finReelle:trnHeure(dernier)};
}
// Génère tout le tournoi : poules + phases finales de chaque catégorie, puis le planning.
function trnGenerer(cfg){
  var cats=trnCatsDe(cfg.equipes), poules={}, tous=[], formats={}, avert=[];
  cats.forEach(function(cat){
    var eq=cfg.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===cat; });
    if(eq.length<2) return;
    var conf=trnConfCat(cfg,cat), r=trnMatchsCat(cat,eq,conf);
    poules[cat]=r.poules; formats[cat]={nbPoules:conf.nbPoules,suite:r.suite,petiteFinale:conf.petiteFinale,duree:conf.duree};
    tous=tous.concat(r.matchs); avert=avert.concat(r.avert||[]);
  });
  if(cfg.enchaine) tous.forEach(function(m){ if(cfg.enchaine[1].indexOf(m.cat)>=0) m.apres=cfg.enchaine[0].slice(); });
  trnOrdrePriorite(tous,cats);
  var r=trnPlanifierAvecConcours(tous,cfg), p=r.p;
  return {matchs:p.matchs,poules:poules,formats:formats,hors:p.hors,finReelle:p.finReelle,avert:avert,concours:r.concours};
}
// Les concours « apres » une tranche d'âge commencent quand ses demi-finales sont finies ; la petite finale
// et la finale de cette tranche attendent la fin des concours.
function trnPlanifierAvecConcours(tous,cfg){
  var liste=cfg.concours||[], poses=liste.filter(function(k){ return !k.apres; });
  liste.map(function(k){ return k.apres; }).filter(function(a,i,l){ return a&&l.indexOf(a)===i; }).forEach(function(age){
    var siens=liste.filter(function(k){ return k.apres===age; });
    var p=trnPlanifier(tous,Object.assign({},cfg,{concours:poses}));
    var finales=function(m){ return trnCatBase(m.cat)===age&&(m.label==="Finale"||m.label==="Petite finale"); };
    var avant=p.matchs.filter(function(m){ return trnCatBase(m.cat)===age&&!finales(m); });
    if(!avant.length){ poses=poses.concat(siens); return; }
    var T=Math.max.apply(null,avant.map(function(m){ return trnMin(m.fin); }))+(cfg.battement||0);
    siens.forEach(function(k){ poses.push(Object.assign({},k,{debut:trnHeure(T)})); T+=k.duree; });
    tous.forEach(function(m){ if(finales(m)) m.min=T; });
  });
  var fin=trnPlanifier(tous,Object.assign({},cfg,{concours:poses}));
  tous.forEach(function(m){ delete m.min; });
  return {p:fin,concours:liste.map(function(k){ return poses.filter(function(x){ return x.id===k.id; })[0]||k; })};
}
// Ce qu'on enregistre quand on (re)génère le planning.
function trnPlanMaj(eid,c,g){
  var o={matchs:g.matchs,poules:g.poules,formats:g.formats,genereLe:Date.now()};
  if(!c.journee) return o;
  o.journee=1; o.battement=c.battement; o.concours=g.concours; if(c.fin==="20:00") o.fin=c.fin;
  var e=trnEvenement(eid);
  if(e&&!(e.trn||{}).duel&&g.concours.some(function(k){ return k.id==="duel"; })) o.duel={nom:"1 contre 1",cid:"duel",reps:{},tours:[]};
  return o;
}
// Priorité : on entrelace les catégories tour par tour (chacune avance au même rythme).
function trnOrdrePriorite(tous,cats){
  var ordreCat={}; cats.forEach(function(c,i){ ordreCat[c]=i; });
  tous.forEach(function(m,i){ m._o=i; });
  tous.sort(function(a,b){
    var pa=a.phase==="poule"?0:1, pb=b.phase==="poule"?0:1;
    return pa-pb||(a.tour||0)-(b.tour||0)||(a.niveau||0)-(b.niveau||0)||ordreCat[a.cat]-ordreCat[b.cat]||String(a.poule||"").localeCompare(String(b.poule||""))||a._o-b._o;
  });
  tous.forEach(function(m){ delete m._o; });
  return tous;
}
// Replanifie la suite : les matchs de figes (déjà joués ou en cours, ids) restent où ils sont,
// les autres sont replacés à partir de depuis (« HH:MM »), concours compris. Mêmes identifiants
// de matchs : les codes de table de marque et les scores restent valables.
function trnReplanifier(cfg,figeIds,depuis){
  var ids={}; (figeIds||[]).forEach(function(i){ ids[i]=1; });
  var figes=cfg.matchs.filter(function(m){ return ids[m.id]; });
  var libres=cfg.matchs.filter(function(m){ return !ids[m.id]; }).map(function(m){ var o=Object.assign({},m); delete o.terrain; delete o.debut; delete o.fin; delete o.hors; delete o.debut0;
    // Durée = celle des réglages de la catégorie (une durée périmée gardée sur un match gonflait toute la rotation).
    var d=trnConfCat(cfg,o.cat||"Sans catégorie").duree; if(d>0) o.duree=d; return o; });
  var tous=figes.concat(libres);
  trnOrdrePriorite(libres,trnCatsDe(cfg.equipes));
  tous=figes.concat(libres);
  var p=trnPlanifier(tous,Object.assign({},cfg,{figes:figes,depuis:depuis||""}));
  return {matchs:p.matchs,hors:p.hors,finReelle:p.finReelle};
}

// ── Écran de préparation (staff) ──────────────────────────────────────
function trnBoutonCarte(e){
  if(e.type!=="tournoi") return "";
  if(typeof isStaffUser==="function"&&!isStaffUser()) return "";
  return "<button onclick=\"trnOuvrir('"+gmJs(e.id)+"')\" style=\"margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:#b7791f;color:#fff;font-size:10px;font-weight:700;border:none;cursor:pointer\">🏆 Tournoi</button>";
}
// sansModif : enregistrement qui ne change ni équipes ni format (publication).
function trnSauver(eid,maj,sansModif){
  var events=getEvents(), e=events.find(function(x){ return x.id===eid; }); if(!e) return null;
  // Contacts et codes des équipes : à part, staff seul (js/14yf-tournoi-prives.js).
  if(maj&&(maj.equipes||maj.repart)&&typeof trnpSauver==="function"){ var avRep=maj.repart; maj=trnpSauver(eid,maj); if(avRep&&!maj.repart&&e.trn&&e.trn.repart){ e.trn=Object.assign({},e.trn); delete e.trn.repart; } }
  e.trn=Object.assign({},e.trn||{},maj,sansModif?{}:{modifLe:Date.now()});
  saveEvents(events);
  return e;
}
function trnNom(cfg,id){ var q=cfg.equipes.filter(function(x){ return x.id===id; })[0]; return q?q.nom:"?"; }

// Pack Standard : le jour J (table de marque, scores en direct, grand écran, absences) est Premium.
function trnJourJPremium(zone){
  var d=document.createElement("div");
  d.style.cssText="background:color-mix(in srgb, #b7791f 10%, var(--card));border:1.5px solid #b7791f;border-radius:var(--rs);padding:16px";
  d.innerHTML='<div style="font-size:16px;font-weight:900;color:var(--txt)">🔒 Le jour J du tournoi est dans le Pack Premium</div>'+
    '<ul style="margin:10px 0 0 18px;font-size:13px;color:var(--txt2);line-height:1.6">'+
    '<li>Codes de table de marque : chaque match saisi sur un téléphone</li>'+
    '<li>Scores et classements en direct sur la page du tournoi</li>'+
    '<li>Mode grand écran pour la télé du gymnase</li>'+
    '<li>Appel des équipes et forfaits automatiques</li></ul>'+
    '<div style="font-size:12px;color:var(--mut);margin-top:10px">Vos équipes, poules et planning restent disponibles en Standard (onglets précédents et page publique).</div>';
  zone.appendChild(d);
  gmRow(zone).appendChild(gmBtn("Passer en Premium","primary",function(){ askPremiumRequis("Jour J du tournoi"); }));
}
// Menu « Plus » : une feuille avec les actions secondaires (moins de boutons à l'écran). items : [{label, aide, fn, ok}].
function trnMenu(parent,label,titre,items){
  var l=(items||[]).filter(function(x){ return x&&(x.ok===undefined||!!x.ok); });
  if(!l.length) return null;
  var b=gmBtn(label,"soft",function(){
    var s=gmSheet(titre);
    l.forEach(function(x){
      var bt=document.createElement("button"); bt.type="button";
      bt.style.cssText="display:block;width:100%;text-align:left;padding:14px 16px;margin-bottom:8px;border-radius:14px;border:1px solid var(--bdr);background:var(--card);color:var(--txt);font-size:14px;font-weight:800;cursor:pointer";
      bt.textContent=x.label;
      if(x.aide){ var a=document.createElement("div"); a.style.cssText="font-size:11.5px;font-weight:600;color:var(--mut);margin-top:2px"; a.textContent=x.aide; bt.appendChild(a); }
      bt.addEventListener("click",function(ev){ ev.stopPropagation(); s.modal.remove(); x.fn(); });
      s.body.appendChild(bt);
    });
  });
  parent.appendChild(b); return b;
}
// Reprise après verrouillage du téléphone : le système peut vider la page, l'appli repartait sur l'accueil.
// On retient « tournoi X, onglet Jour J » (appareil, 12 h, même compte et même club) et on le rouvre au démarrage.
var TRN_REPRISE_CLE="gm_trn_reprise";
function trnRepriseUid(){ var u=window.fbAuth&&window.fbAuth.currentUser; return u&&u.uid?String(u.uid):""; }
function trnRepriseGarder(eid){
  try{
    if(!eid){ localStorage.removeItem(TRN_REPRISE_CLE); return; }
    localStorage.setItem(TRN_REPRISE_CLE,JSON.stringify({e:String(eid),c:String(window.CURRENT_CLUB_ID||""),u:trnRepriseUid(),t:Date.now()}));
  }catch(x){}
}
// Identifiant du tournoi à rouvrir, ou "" (rien de gardé, trop ancien, autre compte ou autre club).
function trnRepriseLire(){
  try{
    var r=JSON.parse(localStorage.getItem(TRN_REPRISE_CLE)||"null");
    if(!r||typeof r.e!=="string"||!r.e) return "";
    if(!(Date.now()-Number(r.t)<12*3600*1000)||Number(r.t)>Date.now()+60000) return "";
    var u=trnRepriseUid(); if(!u||r.u!==u) return "";
    if(String(window.CURRENT_CLUB_ID||"")!==String(r.c||"")) return "";
    return r.e;
  }catch(x){ return ""; }
}
function trnReprendre(){
  var essais=0;
  var t=setInterval(function(){
    essais++;
    var raw=null; try{ raw=localStorage.getItem(TRN_REPRISE_CLE); }catch(x){}
    if(!raw||essais>45){ clearInterval(t); return; }
    var uid=trnRepriseUid(); if(!uid||!window.CURRENT_CLUB_ID) return; // pas encore connecté : on attend
    var eid=trnRepriseLire();
    if(!eid){ clearInterval(t); trnRepriseGarder(""); return; }
    var e=(typeof getEvents==="function"?getEvents():[]).find(function(x){ return x.id===eid; });
    if(!e) return; // les événements n'ont pas encore été reçus
    clearInterval(t);
    if(document.querySelector(".gm-sheet")) return;
    trnOuvrir(eid,"jourj");
  },1500);
}

function trnOuvrir(eid,onglet0){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  if(typeof trnSyncJoueurs==="function") trnSyncJoueurs(eid).then(function(ch){ if(ch&&document.body.contains(zone)) rendre(); });
  var s=gmSheet("Tournoi · "+(e.titre||"Tournoi")), b=s.body;
  var zone=document.createElement("div"); b.appendChild(zone);
  var onglet=(onglet0==="jourj")?"jourj":"equipes";
  // Garde « Jour J ouvert » tant que la fenêtre est affichée ; fermée (croix, retour), on oublie.
  var obs=null;
  if(typeof MutationObserver==="function"){
    obs=new MutationObserver(function(){ if(!document.body.contains(s.modal)){ obs.disconnect(); trnRepriseGarder(""); } });
    obs.observe(document.body,{childList:true});
  }
  function cfg(){ return trnCfg(getEvents().find(function(x){ return x.id===eid; })||e); }
  function rendre(){
    var c=cfg();
    zone.innerHTML="";
    if(document.body.contains(s.modal)) trnRepriseGarder(onglet==="jourj"?eid:"");
    // Onglets groupés par moment : avant le tournoi, le jour J, après.
    var tabs=document.createElement("div"); tabs.style.cssText="display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin-bottom:12px";
    var premium=(typeof hasPremium==="function"&&!hasPremium()), verrou=premium?" 🔒":"";
    [["Avant",[["equipes","Équipes ("+c.equipes.length+")"],["format","Journée et format"],["planning","Planning"+(c.matchs.length?" ("+c.matchs.length+")":"")],["plan","Plan du site"+((c.plan||{}).lat?" ✓":"")]]],
     ["Pendant",[["jourj","Jour J"+verrou]]],
     ["Après",[["bilan","Bilan"+verrou]]]].forEach(function(g){
      var lab=document.createElement("span"); lab.style.cssText="font-size:10.5px;font-weight:900;letter-spacing:.8px;text-transform:uppercase;color:var(--mut);margin:0 2px 0 6px"; lab.textContent=g[0]; tabs.appendChild(lab);
      g[1].forEach(function(o){
        var t=document.createElement("button"); t.type="button"; t.className="cat-filter"+(onglet===o[0]?" on":""); t.textContent=o[1];
        t.addEventListener("click",function(){ onglet=o[0]; rendre(); }); tabs.appendChild(t);
      });
    });
    zone.appendChild(tabs);
    // Comme pour les autres événements : affiche à partager + lien / QR de la page du tournoi.
    var outils=document.createElement("div"); outils.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin:-2px 0 12px";
    outils.appendChild(gmBtn("Lien et QR code","soft",function(){ trnPublier(eid).then(function(){ trnPartager(eid); }).catch(function(err){ askAlert("Publication impossible ("+((err&&err.code)||"réseau")+"). Réessayez."); }); }));
    trnMenu(outils,"Plus ▾","Plus d'outils",[
      {label:"🖼️ Affiche",aide:"Créer l'affiche du tournoi",ok:typeof evtAffiche==="function",fn:function(){ s.modal.remove(); evtAffiche(eid); }},
      {label:"Lien d'inscription des équipes",aide:"Le lien à envoyer aux clubs pour inscrire leur équipe",fn:function(){ trnLienInscription(eid,function(){ rendre(); }); }}
    ]);
    zone.appendChild(outils);
    if(c.matchs.length&&c.modifLe&&c.genereLe&&c.modifLe>c.genereLe){
      var w=document.createElement("div"); w.style.cssText="background:rgba(217,105,11,.12);color:#b45309;font-size:12px;font-weight:700;padding:9px 12px;border-radius:10px;margin-bottom:10px";
      w.textContent="Équipes ou réglages modifiés depuis le dernier planning : pensez à le générer de nouveau.";
      zone.appendChild(w);
    }
    if(onglet==="plan"){ if(typeof trnPlanEditer==="function") trnPlanEditer(zone,eid); } else if(onglet==="equipes") rendreEquipes(c); else if(onglet==="format") rendreFormat(c); else if(onglet==="jourj"){ if(typeof hasPremium==="function"&&!hasPremium()) trnJourJPremium(zone); else if(typeof trnJourJ==="function") trnJourJ(zone,eid,rendre); } else if(onglet==="bilan"){ if(typeof hasPremium==="function"&&!hasPremium()) trnJourJPremium(zone); else if(typeof trnBilanOnglet==="function") trnBilanOnglet(zone,eid); } else rendrePlanning(c);
  }
  function champ(lab,el){ var g=document.createElement("div"); g.className="form-group"; var l=document.createElement("label"); l.className="form-label"; l.textContent=lab; g.appendChild(l); g.appendChild(el); return g; }
  function rendreEquipes(c){
    var aide=document.createElement("div"); aide.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
    aide.textContent="Ajoutez les équipes qui jouent, avec leur catégorie. Les équipes d'un même club sont mises dans des poules différentes quand c'est possible.";
    zone.appendChild(aide);
    var dem=document.createElement("div"); zone.appendChild(dem);
    if(typeof trnRendreDemandes==="function") trnRendreDemandes(dem,eid,rendre);
    if(!c.matchs.length&&typeof trnPrevisionBloc==="function"&&trnPrevisionClos(c)) trnPrevisionBloc(zone,eid,rendre,true);
    var f=document.createElement("div"); f.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;align-items:end";
    var nom=document.createElement("input"); nom.className="form-input"; nom.placeholder=""; nom.maxLength=40;
    var club=document.createElement("input"); club.className="form-input"; club.placeholder=""; club.maxLength=50;
    var cat=document.createElement("input"); cat.className="form-input"; cat.placeholder=""; cat.maxLength=20; cat.setAttribute("list","trn-cats");
    var dl=document.createElement("datalist"); dl.id="trn-cats";
    dl.innerHTML=trnCatsDe(c.equipes).concat(["U9","U11 M","U11 F","U13 M","U13 F","U15 M","U15 F","U17 M","U17 F","Seniors M","Seniors F"]).filter(function(x,i,a){ return a.indexOf(x)===i; }).map(function(x){ return '<option value="'+authEsc(x)+'">'; }).join("");
    var gen=document.createElement("select"); gen.className="form-input";
    [["","Choisir…"],["F","Filles"],["M","Garçons"],["x","Mixte"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; gen.appendChild(op); });
    cat.addEventListener("change",function(){ var g=trnGenreCat(cat.value); if(g){ gen.value=g; cat.value=trnCatBase(cat.value); } });
    f.appendChild(champ("Équipe",nom)); f.appendChild(champ("Club",club)); f.appendChild(champ("Catégorie",cat)); f.appendChild(champ("Filles ou garçons *",gen)); zone.appendChild(dl); zone.appendChild(f);
    var row=gmRow(zone); row.style.marginTop="0";
    row.appendChild(gmBtn("+ Ajouter l'équipe","primary",function(){
      var n=nom.value.trim(), k=cat.value.trim();
      if(!n||!k) return askAlert("Nom de l'équipe et catégorie obligatoires.");
      var g=gen.value||trnGenreCat(k); if(!g) return askAlert("Précisez : filles, garçons ou mixte.");
      k=trnCatAvecGenre(k,g).slice(0,20);
      if(trnEquipeExiste(cfg().equipes,n,k)) return askAlert("« "+n+" » est déjà dans le tournoi en "+k+".");
      var eq=cfg().equipes.slice(); eq.push({id:"q"+Date.now().toString(36)+Math.random().toString(36).slice(2,5),nom:n,club:club.value.trim(),cat:k,source:"club"});
      trnSauver(eid,{equipes:eq}); rendre();
      setTimeout(function(){ var x=zone.querySelector("input.form-input"); if(x) x.focus(); },0);
    }));
    var teams=(typeof getTeams==="function")?getTeams():[];
    if(teams.length) row.appendChild(gmBtn("Ajouter nos équipes du club","soft",function(){ trnChoisirEquipesClub(eid,teams,rendre); }));
    if(typeof tclubOuvrir==="function") row.appendChild(gmBtn("Joueurs du club (réponses des parents)","soft",function(){ document.querySelectorAll(".gm-sheet").forEach(function(m){ m.remove(); }); tclubOuvrir(eid); }));
    if(typeof trnRepPeut==="function"&&trnRepPeut()&&c.equipes.length){
      var ev0=getEvents().find(function(x){ return x.id===eid; });
      row.appendChild(gmBtn(ev0&&ev0.inscr?"Répartir les joueurs inscrits":"Inscription des joueurs du club","soft",function(){
        var ev1=getEvents().find(function(x){ return x.id===eid; });
        document.querySelectorAll(".gm-sheet").forEach(function(m){ m.remove(); });
        if(ev1&&ev1.inscr) trnRepartir(eid); else evtConfigurer(eid);
      }));
    }
    if(typeof trnDoublonsBloc==="function") trnDoublonsBloc(zone,c.equipes);
    trnCatsDe(c.equipes).forEach(function(k){
      var eq=c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===k; });
      var evMx=getEvents().find(function(x){ return x.id===eid; }), mx=((typeof serieMaxCats==="function"?serieMaxCats(evMx,c.inscr&&c.inscr.max,[k]):(c.inscr&&c.inscr.max))||{})[k];
      gmSection(zone,k+" · "+eq.length+(mx?" / "+mx:"")+" équipe"+(eq.length>1?"s":""));
      var card=gmCard(); card.style.padding="4px 12px";
      eq.forEach(function(q){
        // Nom et coordonnées sur toute la largeur, boutons en dessous : sur téléphone, 3 boutons à côté écrasaient le nom (lettre par lettre).
        var l=document.createElement("div"); l.style.cssText="display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 0;border-bottom:1px solid var(--bdr)";
        l.innerHTML='<div style="flex:1 1 100%;min-width:0;overflow-wrap:anywhere"><div style="font-size:13.5px;font-weight:800;color:var(--txt)">'+trnGenrePoint(q.cat)+authEsc(q.nom)+'</div><div style="font-size:11.5px;color:var(--mut)">'+authEsc(q.club||"")+(q.source==="lien"?" · inscrite par le lien":"")+(q.imageOk===false?' · <b style="color:var(--red)">pas de photos</b>':q.imageOk===true?" · photos OK":"")+'</div>'+
          ((q.contact||q.tel||q.email)?'<div style="font-size:11.5px;color:var(--txt2);margin-top:2px" data-notr>'+authEsc([q.contact,q.tel,q.email].filter(Boolean).join(" · "))+'</div>':'')+
          (q.tel?'<div style="display:flex;gap:14px;margin-top:4px"><a href="'+authEsc(gmUrl("tel:"+String(q.tel).replace(/[^0-9+]/g,"")))+'" style="font-size:11px;font-weight:700;color:var(--dkg)">Appeler</a>'+(q.email?'<a href="'+authEsc(gmUrl("mailto:"+q.email))+'" style="font-size:11px;font-weight:700;color:var(--dkg)">E-mail</a>':'')+'</div>':'')+'</div>';
        var frais=trnFrais(c);
        if(frais>0&&typeof evtPrem==="function"&&evtPrem()){
          var bp=gmBtn(q.paye?"Payée · "+(q.payeMode||""):"À payer · "+evtPrix(frais),q.paye?"primary":"soft",function(){ trnEquipePayee(eid,q,rendre); });
          bp.style.flex="0 0 auto"; l.appendChild(bp);
        }
        var nj=(q.joueurs||[]).length, bj=gmBtn("👕 "+(nj?nj+" joueur"+(nj>1?"s":""):"Joueurs"),"soft",function(){ if(typeof trnEquipeJoueurs==="function") trnEquipeJoueurs(eid,q.id,rendre); });
        bj.style.flex="0 0 auto"; l.appendChild(bj);
        var bpl=gmBtn("📲 Planning","soft",function(){ trnEquipePlanning(eid,q.id); }); bpl.style.flex="0 0 auto"; l.appendChild(bpl);
        var bn=gmBtn("Renommer","soft",function(){ trnRenommerEquipe(eid,q.id,rendre); }); bn.style.flex="0 0 auto"; l.appendChild(bn);
        var bc=gmBtn("Catégorie","soft",function(){ trnChangerCat(eid,q.id,rendre); }); bc.style.flex="0 0 auto"; l.appendChild(bc);
        if(typeof trnEquipeLogo==="function"){
          var bl=gmBtn(q.logo?"🖼 Logo ✓":"🖼 Logo","soft",function(){ trnEquipeLogo(eid,q.id,rendre); }); bl.style.flex="0 0 auto"; l.appendChild(bl);
          if(q.logo){ var blx=gmBtn("Retirer le logo","ghost",function(){ trnEquipeLogoRetirer(eid,q.id,rendre); }); blx.style.flex="0 0 auto"; l.appendChild(blx); }
        }
        var x=gmBtn("Retirer","danger",function(){ askConfirm("Retirer « "+q.nom+" » du tournoi ?",{danger:true,confirmText:"Retirer"}).then(function(ok){ if(!ok) return; trnSauver(eid,{equipes:cfg().equipes.filter(function(z){ return z.id!==q.id; })}); rendre(); }); });
        l.appendChild(x); card.appendChild(l);
      });
      if(card.lastChild) card.lastChild.style.borderBottom="none";
      zone.appendChild(card);
    });
  }
  function rendreFormat(c){
    gmSection(zone,"La journée");
    var g=document.createElement("div"); g.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px";
    function inp(type,val,attrs){ var i=document.createElement("input"); i.type=type; i.className="form-input"; i.value=val; Object.keys(attrs||{}).forEach(function(k){ i.setAttribute(k,attrs[k]); }); return i; }
    var deb=inp("time",c.debut), fin=inp("time",c.fin), ter=inp("number",c.terrains,{min:1,max:12}), bat=inp("number",c.battement,{min:0,max:60});
    g.appendChild(champ("Début",deb)); g.appendChild(champ("Fin au plus tard",fin)); g.appendChild(champ("Terrains",ter)); g.appendChild(champ("Battement (min)",bat));
    zone.appendChild(g);
    var crI={};
    if(c.creneaux){
      gmSection(zone,"Horaires U18 et U21","Vide : pas d'horaire imposé.");
      [["u18","Début U18","Fin U18 au plus tard"],["u21","Début U21","Fin U21 au plus tard"]].forEach(function(l){
        var gc=document.createElement("div"); gc.style.cssText="display:grid;grid-template-columns:1fr 1fr auto;gap:8px;align-items:end";
        var a=inp("time",c.creneaux[l[0]].debut), z=inp("time",c.creneaux[l[0]].fin);
        gc.appendChild(champ(l[1],a)); gc.appendChild(champ(l[2],z));
        var x=gmBtn("✕","ghost",function(){ a.value=""; z.value=""; }); x.setAttribute("aria-label","Supprimer"); x.style.marginBottom="10px"; gc.appendChild(x);
        zone.appendChild(gc); crI[l[0]]={debut:a,fin:z};
      });
    }
    // Intérieur / extérieur pour chaque terrain (un appui change).
    var types=c.typesTerrains.slice(), tBox=document.createElement("div"); tBox.style.cssText="display:flex;flex-wrap:wrap;gap:6px;margin:2px 0 10px";
    function peindreTypes(){
      var n=Math.max(1,Math.min(12,parseInt(ter.value,10)||1)); types=trnTypesTerrains(types,n);
      tBox.innerHTML="";
      types.forEach(function(ty,i){
        var b=document.createElement("button"); b.type="button";
        b.textContent="Terrain "+(i+1)+" : "+(ty==="ext"?"☀️ Extérieur":"🏠 Intérieur");
        b.style.cssText="padding:8px 12px;border-radius:20px;font-size:12px;font-weight:800;cursor:pointer;border:1.5px solid "+(ty==="ext"?"#E8670A":"var(--bdr)")+";background:"+(ty==="ext"?"rgba(232,103,10,.12)":"var(--card)")+";color:"+(ty==="ext"?"#E8670A":"var(--txt)");
        b.addEventListener("click",function(){ types[i]=types[i]==="ext"?"int":"ext"; peindreTypes(); });
        tBox.appendChild(b);
      });
    }
    ter.addEventListener("input",peindreTypes); peindreTypes();
    zone.appendChild(tBox);
    function coche(txt,val){ var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;color:var(--txt);margin:4px 0 8px;cursor:pointer"; var x=document.createElement("input"); x.type="checkbox"; x.checked=val; x.style.cssText="width:18px;height:18px;accent-color:var(--dkg)"; l.appendChild(x); l.appendChild(document.createTextNode(txt)); zone.appendChild(l); return x; }
    var cbP=coche("Pause de midi",!!c.pause);
    var gp=document.createElement("div"); gp.style.cssText="display:grid;grid-template-columns:1fr 1fr;gap:8px";
    var pd=inp("time",c.pause?c.pause.debut:"12:00"), pf=inp("time",c.pause?c.pause.fin:"13:30");
    gp.appendChild(champ("Pause de",pd)); gp.appendChild(champ("à",pf)); zone.appendChild(gp);
    function majP(){ gp.style.display=cbP.checked?"grid":"none"; } cbP.addEventListener("change",majP); majP();
    // Repos d'une équipe entre deux matchs : vide = au moins la durée d'un match (ancienne case cochée).
    var rep=inp("number",c.reposMin!=null?c.reposMin:(c.repos?"":0),{min:0,max:120,placeholder:"Durée d'un match"});
    var gR=champ("Repos minimum d'une équipe entre deux matchs (min)",rep); gR.style.maxWidth="360px"; zone.appendChild(gR);
    var nR=document.createElement("div"); nR.style.cssText="font-size:11.5px;color:var(--mut);margin:-4px 0 10px"; nR.textContent="Vide : une équipe qui vient de jouer passe après les autres, sans laisser de terrain vide. Un nombre : repos imposé (des terrains peuvent rester vides)."; zone.appendChild(nR);
    // Par défaut, tous les terrains démarrent ensemble (rotations). Case cochée = chaque terrain enchaîne seul.
    var selF3=null;
    if(c.f3){
      selF3=document.createElement("select"); selF3.className="form-input";
      [["","Juniors et seniors mêlés sur tous les terrains"],["separe","Chacun ses terrains"],["junior","L'un après l'autre : juniors d'abord"],["senior","L'un après l'autre : seniors d'abord"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; selF3.appendChild(op); });
      selF3.value=c.f3ter; zone.appendChild(champ("3x3 : partage des terrains entre juniors et seniors",selF3));
    }
    var cbS=coche("Chaque terrain enchaîne ses matchs sans attendre les autres (horaires décalés)",!c.synchro);
    var cbR=coche("Décaler la suite toute seule quand un match déborde",c.retardAuto);
    var aideR=document.createElement("div"); aideR.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin:-4px 0 10px";
    aideR.textContent="Les terrains qui partent ensemble restent ensemble. Seuls les matchs pas commencés bougent, par pas de 5 minutes, et les équipes qui suivent leur match sont prévenues.";
    zone.appendChild(aideR);
    var cbAlt=c.f3?coche("Un terrain filles, un terrain garçons, en alternance",c.alterne):null;
    var cbM=coche("Afficher le classement des meilleurs marqueurs (moyenne de points par match) sur la page du tournoi",!!c.topMarqueurs);
    var aideM=document.createElement("div"); aideM.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin:-4px 0 10px";
    aideM.textContent="Il apparaît dès qu'un match clôturé a des points attribués à des joueurs : chaque équipe doit avoir ses joueurs avec leur numéro, et la table de marque doit choisir le numéro à chaque panier (« Sans n° » ne compte pas).";
    zone.appendChild(aideM);
    gmSection(zone,"Classement des poules","Points gagnés à chaque match, et ce qui départage deux équipes à égalité de points.");
    var gPts=document.createElement("div"); gPts.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px";
    var pV=inp("number",c.points.v,{min:0,max:10}), pN=inp("number",c.points.n,{min:0,max:10}), pD=inp("number",c.points.d,{min:0,max:10}), pFo=inp("number",c.points.f,{min:0,max:10});
    gPts.appendChild(champ("Victoire",pV)); gPts.appendChild(champ("Égalité au score",pN)); gPts.appendChild(champ("Défaite",pD)); gPts.appendChild(champ("Forfait",pFo));
    zone.appendChild(gPts);
    var selDep=document.createElement("select"); selDep.className="form-input";
    [["direct","D'abord les matchs entre elles, puis l'écart"],["ecart","D'abord l'écart de points, puis les matchs entre elles"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; selDep.appendChild(op); });
    selDep.value=c.points.dep; zone.appendChild(champ("Égalité de points",selDep));
    gmSection(zone,"Partenaires sur le grand écran","Vos sponsors s'affichent en bas du grand écran, et en grand à la fin de chaque match. Sans partenaire, rien ne change.");
    var spEd=(typeof trnSponsorsEditeur==="function")?trnSponsorsEditeur(zone,c):null;
    gmSection(zone,"Présence des équipes","Le coach confirme l'arrivée de son équipe sur son lien. Une équipe non confirmée à l'heure limite est mise absente toute seule (vous pouvez la rétablir). Fait partie du Jour J.");
    var cbA=coche("Le coach doit confirmer l'arrivée de son équipe",!!c.arrivee.on);
    var arrL=inp("time",c.arrivee.limite||(c.debut?trnHeure(Math.max(0,(trnMin(c.debut)||540)-15)):"09:00"));
    var gA=champ("Heure limite de confirmation",arrL); gA.style.maxWidth="260px"; zone.appendChild(gA);
    function majA(){ gA.style.display=cbA.checked?"":"none"; } cbA.addEventListener("change",majA); majA();
    gmSection(zone,"Inscription des équipes par le lien","Les clubs inscrivent leur équipe depuis la page publique du tournoi ; vous acceptez ou refusez chaque demande dans l'onglet Équipes.");
    var cbI=coche("Les équipes peuvent s'inscrire par le lien",!!c.inscr.ouvert);
    var catsI=document.createElement("input"); catsI.className="form-input"; catsI.placeholder=""; catsI.maxLength=200;
    catsI.value=(c.inscr.genres&&c.inscr.niveaux&&c.inscr.niveaux.length?c.inscr.niveaux:(c.inscr.cats&&c.inscr.cats.length?c.inscr.cats:trnCatsDe(c.equipes))).join(", ");
    var gI=champ("Catégories proposées (séparées par des virgules)",catsI); zone.appendChild(gI);
    // Filles / garçons : le club choisit à l'inscription, l'équipe arrive déjà rangée (« U11 F », « U11 M »).
    var selG=document.createElement("select"); selG.className="form-input";
    [["","Je tape moi-même les catégories (ex. « U11 F, U11 M »)"],["F","Filles seulement"],["M","Garçons seulement"],["x","Mixte seulement"],["fm","Filles et garçons séparés : le club choisit (U11 → U11 F et U11 M)"],["fmx","Filles, garçons et mixte : le club choisit"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; selG.appendChild(op); });
    selG.value=c.inscr.genres||"";
    var gG=champ("Filles et garçons",selG); gI.appendChild(gG);
    var apG=document.createElement("div"); apG.style.cssText="font-size:11.5px;color:var(--mut);margin:-4px 0 10px;line-height:1.45"; gI.appendChild(apG);
    function catsSaisies(){ return trnCatsEtendre(String(catsI.value||"").split(",").map(function(x){ return x.trim(); }).filter(Boolean),selG.value); }
    function majApG(){ var l=catsSaisies(); apG.innerHTML=l.length?'<span>Proposé aux clubs :</span> <b data-notr>'+authEsc(l.join(", "))+'</b>':""; }
    var fraisI=document.createElement("input"); fraisI.type="number"; fraisI.className="form-input"; fraisI.min="0"; fraisI.max="1000"; fraisI.step="0.5"; fraisI.value=trnFrais(c)||"";
    var gF=champ("Frais d'inscription par équipe (€, vide ou 0 = gratuit)",fraisI); zone.appendChild(gF);
    var gPx=document.createElement("div"), tPx=document.createElement("div"); tPx.className="form-label"; tPx.textContent="Prix différent selon la catégorie (€, vide = prix ci-dessus)"; gPx.appendChild(tPx); zone.appendChild(gPx);
    var grPx=document.createElement("div"); grPx.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-bottom:12px"; gPx.appendChild(grPx);
    var prixV=Object.assign({},(c.inscr&&c.inscr.prix)||{});
    function peindrePrix(){
      grPx.innerHTML=""; var l=catsSaisies(); gPx.style.display=cbI.checked&&l.length>1?"":"none";
      l.forEach(function(k){ var i=inp("number",prixV[k]!=null?prixV[k]:"",{min:0,max:1000,step:"0.5"}); i.placeholder=fraisI.value||"0"; i.addEventListener("input",function(){ prixV[k]=i.value; }); var g=champ(k,i); g.setAttribute("data-notr",""); grPx.appendChild(g); });
    }
    [catsI,selG,fraisI].forEach(function(x){ x.addEventListener("change",peindrePrix); });
    var infoI=document.createElement("input"); infoI.className="form-input"; infoI.maxLength=300; infoI.value=(c.inscr&&c.inscr.info)||"";
    var gT=champ("Comment payer (affiché aux clubs)",infoI); zone.appendChild(gT);
    var lienI=document.createElement("input"); lienI.type="url"; lienI.className="form-input"; lienI.maxLength=300; lienI.placeholder="https://www.helloasso.com/…"; lienI.value=(c.inscr&&c.inscr.lien)||"";
    var gP=champ("Lien HelloAsso (facultatif)",lienI); zone.appendChild(gP);
    var cbPaie=coche("Paiement en ligne obligatoire à l'inscription (HelloAsso)",!!(c.inscr&&c.inscr.enLigne));
    var aidePaie=document.createElement("div"); aidePaie.style.cssText="font-size:11.5px;color:var(--mut);margin:-4px 0 10px;line-height:1.45"; aidePaie.textContent="La clé API HelloAsso du club doit être enregistrée dans Paramètres, Paiement. Une équipe qui ne paie pas n'est pas inscrite."; zone.appendChild(aidePaie);
    var limI=document.createElement("input"); limI.type="date"; limI.className="form-input"; limI.value=(c.inscr&&c.inscr.limite)||"";
    var gL=champ("Date limite d'inscription des équipes (vide = pas de limite)",limI); zone.appendChild(gL);
    // Conditions en plus (toutes désactivées par défaut).
    var gX=document.createElement("div"); zone.appendChild(gX);
    var tMax=document.createElement("div"); tMax.className="form-label"; tMax.textContent="Nombre maximum d'équipes par catégorie (vide = pas de limite)"; gX.appendChild(tMax);
    var gMax=document.createElement("div"); gMax.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px;margin-bottom:12px"; gX.appendChild(gMax);
    var maxV=Object.assign({},(c.inscr&&c.inscr.max)||{}), maxIns={};
    function peindreMax(){
      gMax.innerHTML=""; maxIns={};
      catsSaisies().forEach(function(k){
        var i=inp("number",maxV[k]||"",{min:1,max:200}); if(typeof serieStopListe==="function"&&serieStopListe(getEvents().find(function(x){ return x.id===eid; }))) i.placeholder=String(SERIE_PLACES);
        i.addEventListener("input",function(){ maxV[k]=parseInt(i.value,10)||""; });
        maxIns[k]=i; var g=champ(k,i); g.setAttribute("data-notr",""); gMax.appendChild(g);
      });
    }
    catsI.addEventListener("change",function(){ peindreMax(); majApG(); }); catsI.addEventListener("input",majApG); selG.addEventListener("change",function(){ peindreMax(); majApG(); }); peindreMax(); majApG();
    var cbAn=coche("Demander l'année de naissance de chaque joueur (contrôle de la catégorie : une seule catégorie au-dessus permise, jamais en dessous)",!!(c.inscr&&c.inscr.annees));
    var cbIm=coche("Demander l'autorisation photos et vidéos (droit à l'image) à l'inscription",!!(c.inscr&&c.inscr.image));
    var cbId=coche("Demander le numéro de licence FFBB ou le profil FIBA de chaque joueur (visible du staff seulement)",!!(c.inscr&&c.inscr.ids));
    gX.appendChild(cbAn.parentNode); gX.appendChild(cbIm.parentNode); gX.appendChild(cbId.parentNode);
    var verI=inp("number",(c.inscr&&c.inscr.verrouJours)||"",{min:1,max:30});
    var gV=champ("Fermer la liste des joueurs X jours avant le tournoi (vide = modifiable jusqu'au premier match)",verI); gX.appendChild(gV);
    var regT=(typeof evtReglementChamp==="function")?evtReglementChamp(zone,c.reglement,"Règlement du tournoi (facultatif)",c.reglementImgs):null;
    function majI(){ var d=cbI.checked?"block":"none"; gI.style.display=d; gF.style.display=d; gT.style.display=d; gL.style.display=d; gX.style.display=d; peindrePrix(); } cbI.addEventListener("change",majI); majI();
    var cats=trnCatsDe(c.equipes), confs={};
    if(cats.length) gmSection(zone,"Format par catégorie","Toujours une phase de poules (tous contre tous), puis la suite que vous choisissez.");
    cats.forEach(function(k){
      var n=c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===k; }).length, cc=trnConfCat(c,k);
      var card=gmCard();
      card.innerHTML='<div style="font-size:14px;font-weight:900;color:var(--txt);margin-bottom:8px">'+authEsc(k)+' <span style="font-weight:700;color:var(--mut);font-size:12px">· '+n+' équipe'+(n>1?"s":"")+'</span></div>';
      if(n<2){ card.innerHTML+='<div style="font-size:12px;color:var(--mut)">Il faut au moins 2 équipes pour jouer.</div>'; zone.appendChild(card); return; }
      var gg=document.createElement("div"); gg.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px";
      var selP=document.createElement("select"); selP.className="form-input";
      for(var p=1;p<=Math.min(4,Math.floor(n/2));p++){ if(p===3) continue; var o=document.createElement("option"); o.value=p; o.textContent=p===1?"1 poule (tous contre tous)":p+" poules"; selP.appendChild(o); }
      if(n>=6&&Math.floor(n/2)>=3){ var o3=document.createElement("option"); o3.value=3; o3.textContent="3 poules"; selP.insertBefore(o3,selP.children[2]||null); }
      selP.value=String(cc.nbPoules);
      var selS=document.createElement("select"); selS.className="form-input";
      var dur=inp("number",cc.dureePer,{min:2,max:80});
      var selPer=document.createElement("select"); selPer.className="form-input";
      [[1,"Un seul temps"],[2,"2 mi-temps"],[3,"3 périodes"],[4,"4 quart-temps"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; selPer.appendChild(op); });
      selPer.value=String(cc.periodes);
      var pauP=inp("number",cc.periodes>1?cc.pausePer:1,{min:0,max:30});
      var gPau=champ("Pause entre les périodes (min)",pauP);
      var totM=document.createElement("div"); totM.style.cssText="font-size:11.5px;color:var(--mut);margin-top:2px";
      function majPer(){
        var n=parseInt(selPer.value,10)||1, d=Math.max(2,parseInt(dur.value,10)||0), p=n>1?Math.max(0,parseInt(pauP.value,10)||0):0;
        gPau.style.display=n>1?"":"none";
        if(gDur) gDur.querySelector(".form-label").textContent=n>1?"Durée d'une période (min)":"Durée d'un match (min)";
        totM.textContent=n>1?"Un match dure "+(n*d+(n-1)*p)+" min en tout ("+n+" × "+d+" min + "+(n-1)+" pause"+(n>2?"s":"")+" de "+p+" min).":"";
      }
      var gDur=null;
      selPer.addEventListener("change",majPer); dur.addEventListener("input",majPer); pauP.addEventListener("input",majPer);
      var selF=document.createElement("select"); selF.className="form-input";
      [[0,"Pas d'exclusion"],[2,"2 fautes"],[3,"3 fautes"],[4,"4 fautes"],[5,"5 fautes"],[6,"6 fautes"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; selF.appendChild(op); });
      selF.value=String(cc.fautes);
      // Horaire et terrains de la catégorie (vide / aucun terrain choisi = ceux de la journée).
      var cDeb=inp("time",cc.debut), cFin=inp("time",cc.fin), terSel=cc.terrains.slice();
      var terBox=document.createElement("div"); terBox.style.cssText="display:flex;flex-wrap:wrap;gap:6px;margin-top:4px";
      function peindreTer(){
        var n=Math.max(1,Math.min(12,parseInt(ter.value,10)||1)); terSel=terSel.filter(function(x){ return x<=n; });
        terBox.innerHTML="";
        for(var t=1;t<=n;t++)(function(t){
          var on=terSel.indexOf(t)>=0, b=document.createElement("button"); b.type="button"; b.textContent="T"+t;
          b.style.cssText="min-width:42px;padding:7px 10px;border-radius:20px;font-size:12px;font-weight:800;cursor:pointer;border:1.5px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)");
          b.addEventListener("click",function(){ var i=terSel.indexOf(t); if(i>=0) terSel.splice(i,1); else terSel.push(t); terSel.sort(); peindreTer(); });
          terBox.appendChild(b);
        })(t);
        var nt=document.createElement("span"); nt.style.cssText="font-size:11.5px;color:var(--mut);align-self:center"; nt.textContent=terSel.length?"":"Aucun choisi : tous les terrains"; terBox.appendChild(nt);
      }
      ter.addEventListener("input",peindreTer); peindreTer();
      var toL=document.createElement("label"); toL.style.cssText="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:var(--txt2);cursor:pointer;margin-top:4px";
      var toC=document.createElement("input"); toC.type="checkbox"; toC.checked=cc.toutes; toC.style.cssText="width:17px;height:17px;accent-color:var(--dkg)";
      toL.appendChild(toC); toL.appendChild(document.createTextNode("Toutes les places : chaque équipe joue un match de classement"));
      var pfL=document.createElement("label"); pfL.style.cssText="display:flex;align-items:center;gap:8px;font-size:12.5px;font-weight:700;color:var(--txt2);cursor:pointer;margin-top:4px";
      var pfC=document.createElement("input"); pfC.type="checkbox"; pfC.checked=cc.petiteFinale; pfC.style.cssText="width:17px;height:17px;accent-color:var(--dkg)";
      pfL.appendChild(pfC); pfL.appendChild(document.createTextNode("Petite finale (3e place)"));
      var info=document.createElement("div"); info.style.cssText="font-size:11.5px;color:var(--mut);margin-top:6px";
      function majS(){
        var nbP=parseInt(selP.value,10), tailles=trnPoules(c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===k; }),nbP).map(function(x){ return x.length; });
        var ok=trnSuitesPossibles(nbP,Math.min.apply(null,tailles),n), cur=selS.value||cc.suite;
        selS.innerHTML=ok.map(function(sx){ return '<option value="'+authEsc(sx)+'">'+authEsc(TRN_SUITES[sx])+'</option>'; }).join("");
        selS.value=ok.indexOf(cur)>=0?cur:"aucune";
        pfL.style.display=(selS.value==="demis"||selS.value==="quarts"||selS.value==="finale")?"flex":"none";
        toL.style.display=(selS.value==="demis"||selS.value==="quarts"||selS.value==="finale")&&nbP!==3?"flex":"none";
        var nbM=tailles.reduce(function(t,x){ return t+x*(x-1)/2; },0);
        var pb=(selS.value==="finale"&&pfC.checked&&nbP===1&&n<4)?" · Attention : pas de petite finale possible avec "+n+" équipes dans une seule poule (il en faut au moins 4, ou 2 poules).":"";
        info.textContent="Poules de "+tailles.join(", ")+" équipes · "+nbM+" matchs de poule"+pb;
        info.style.color=pb?"var(--red)":"var(--mut)"; info.style.fontWeight=pb?"700":"400";
      }
      selP.addEventListener("change",majS); selS.addEventListener("change",majS); pfC.addEventListener("change",majS); majS();
      gg.appendChild(champ("Poules",selP)); gg.appendChild(champ("Après les poules",selS)); gg.appendChild(champ("Périodes",selPer)); gDur=champ("Durée d'un match (min)",dur); gg.appendChild(gDur); gg.appendChild(gPau); gg.appendChild(champ("Joueur exclu à",selF)); gg.appendChild(totM); totM.style.gridColumn="1/-1"; majPer();
      var gh=document.createElement("div"); gh.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px;margin-top:6px";
      gh.appendChild(champ("Début de la catégorie",cDeb)); gh.appendChild(champ("Fin au plus tard",cFin));
      var gT=champ("Terrains de la catégorie",terBox);
      if(c.creneaux&&trnCreneauAge(k)) gh.style.display="none"; // réglé plus haut, dans « Horaires U18 et U21 »
      card.appendChild(gg); card.appendChild(pfL); card.appendChild(toL); card.appendChild(gh); card.appendChild(gT); card.appendChild(info); zone.appendChild(card);
      confs[k]={selP:selP,selS:selS,dur:dur,selPer:selPer,pauP:pauP,pfC:pfC,selF:selF,toC:toC,cDeb:cDeb,cFin:cFin,ter:function(){ return terSel.slice(); }};
    });
    var row=gmRow(zone);
    row.appendChild(gmBtn("Enregistrer","primary",function(){
      var d=trnMin(deb.value), f=trnMin(fin.value);
      if(d==null||f==null||f<=d) return askAlert("L'heure de fin doit être après l'heure de début.");
      var pause=null;
      if(cbP.checked){ var a=trnMin(pd.value), z=trnMin(pf.value); if(a==null||z==null||z<=a) return askAlert("La fin de la pause doit être après son début."); pause={debut:pd.value,fin:pf.value}; }
      var cs={}, errH="";
      Object.keys(confs).forEach(function(k){ var x=confs[k], fs=x.selS.value==="demis"||x.selS.value==="quarts"||x.selS.value==="finale";
        var a=trnMin(x.cDeb.value), z=trnMin(x.cFin.value);
        if(a!=null&&z!=null&&z<=a) errH=k;
        cs[k]={nbPoules:parseInt(x.selP.value,10),suite:x.selS.value,petiteFinale:x.pfC.checked&&fs,duree:Math.max(parseInt(x.selPer.value,10)>1?2:4,parseInt(x.dur.value,10)||20),periodes:parseInt(x.selPer.value,10)||1,pausePer:Math.max(0,Math.min(30,parseInt(x.pauP.value,10)||0)),fautes:parseInt(x.selF.value,10)||0,
          toutes:x.toC.checked&&fs&&parseInt(x.selP.value,10)!==3,debut:a!=null?x.cDeb.value:"",fin:z!=null?x.cFin.value:"",terrains:x.ter()}; });
      var cr=null, errC="";
      if(c.creneaux){
        cr={};
        Object.keys(crI).forEach(function(g2){ var a=trnMin(crI[g2].debut.value), z=trnMin(crI[g2].fin.value);
          if(a!=null&&z!=null&&z<=a) errC=g2.toUpperCase();
          cr[g2]={debut:a!=null?crI[g2].debut.value:"",fin:z!=null?crI[g2].fin.value:""}; });
        if(errC) return askAlert(errC+" : l'heure de fin doit être après l'heure de début.");
        Object.keys(cs).forEach(function(k){ var x=cr[trnCreneauAge(k)]; if(x){ cs[k].debut=x.debut; cs[k].fin=x.fin; } });
      }
      // Partage des terrains changé (3x3) : les terrains de chaque catégorie sont recalculés.
      if(selF3&&selF3.value!==c.f3ter) Object.keys(cs).forEach(function(k){ cs[k].terrains=trnF3Terrains(selF3.value,k,Object.keys(cs),Math.max(1,Math.min(12,parseInt(ter.value,10)||1))); });
      if(errH) return askAlert("Catégorie "+errH+" : l'heure de fin doit être après l'heure de début.");
      var repV=String(rep.value).trim(), repN=repV===""?null:Math.max(0,Math.min(120,parseInt(repV,10)||0));
      var nivL=catsI.value.split(",").map(function(x){ return x.trim().slice(0,20); }).filter(function(x,i,a){ return x&&a.indexOf(x)===i; }).slice(0,20);
      var catsL=selG.value?trnCatsEtendre(nivL,selG.value):nivL;
      if(cbI.checked&&!catsL.length) return askAlert("Indiquez au moins une catégorie proposée à l'inscription.");
      if(cbI.checked&&!selG.value&&catsL.some(function(k){ return !trnGenreCat(k); })) return askAlert("Précisez filles, garçons ou mixte dans « Filles et garçons ».");
      var fraisV=Math.round((parseFloat(String(fraisI.value).replace(",","."))||0)*100)/100;
      if(fraisV<0||fraisV>1000) return askAlert("Les frais d'inscription doivent être entre 0 et 1000 €.");
      if(String(lienI.value).trim()&&!trnLienPaie(lienI.value)) return askAlert("Le lien de paiement doit commencer par https://www.helloasso.com/");
      var inscrAvant=!!c.inscr.ouvert;
      if(cr) trnSauver(eid,{creneaux:cr},true);
      var heE=trnHeuresEvent((typeof getEvents==="function"?getEvents():[]).find(function(x){ return x.id===eid; })); trnSauver(eid,{debut:deb.value===heE.debut?"":deb.value,fin:fin.value===heE.fin?"":fin.value,pause:pause,terrains:Math.max(1,Math.min(12,parseInt(ter.value,10)||1)),typesTerrains:types.slice(),battement:Math.max(0,parseInt(bat.value,10)||0),repos:repN==null?true:repN>0,reposMin:repN,synchro:!cbS.checked,retardAuto:cbR.checked,alterne:cbAlt?cbAlt.checked:c.alterne,journee:c.journee?1:0,sponsors:spEd?spEd.lire():c.sponsors,arrivee:trnArriveeNet({on:cbA.checked,limite:arrL.value,armeLe:(cbA.checked&&c.arrivee.on&&c.arrivee.limite===arrL.value&&c.arrivee.armeLe)?c.arrivee.armeLe:Date.now()}),points:trnPointsNet({v:pV.value,n:pN.value,d:pD.value,f:pFo.value,dep:selDep.value}),topMarqueurs:cbM.checked,cats:cs,f3ter:selF3?selF3.value:"",inscr:{ouvert:cbI.checked,cats:catsL,niveaux:selG.value?nivL:[],genres:selG.value,frais:fraisV,prix:trnPrixNet(prixV,catsL),enLigne:cbPaie.checked,lien:trnLienPaie(lienI.value),info:String(infoI.value||"").trim().slice(0,300),limite:/^\d{4}-\d{2}-\d{2}$/.test(limI.value)?limI.value:"",max:trnMaxNet(maxV,catsL),annees:cbAn.checked,image:cbIm.checked,ids:cbId.checked,verrouJours:Math.max(0,Math.min(30,parseInt(verI.value,10)||0))},reglement:regT?String(regT.value||"").trim().slice(0,4000):String(c.reglement||""),reglementImgs:regT?evtReglementImgsNet(regT.imgs()):(c.reglementImgs||[])});
      showToast("Réglages du tournoi enregistrés");
      // Inscriptions ouvertes (ou fermées) : la page publique est mise à jour tout de suite.
      // (aussi quand la page est déjà publiée : un réglage comme « meilleurs marqueurs » doit y arriver sans autre geste)
      if(cbI.checked||inscrAvant||c.publieLe) trnPublier(eid).then(function(){ if(cbI.checked&&!inscrAvant) trnPartager(eid); }).catch(function(err){ askAlert("Page publique non mise à jour ("+((err&&err.code)||"réseau")+")."); });
      onglet=c.matchs.length||!cbI.checked?"planning":"equipes"; rendre();
    }));
  }
  // Génère (ou regénère, après confirmation) le planning avec les réglages enregistrés.
  function generer(c){
    if(trnCatsDe(c.equipes).every(function(k){ return c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===k; }).length<2; }))
      return askAlert("Ajoutez au moins 2 équipes dans une catégorie.");
    (c.matchs.length?askConfirm("Le planning actuel sera remplacé par un nouveau. Si le tournoi a commencé, les codes et scores des matchs qui n'existent plus seront perdus.",{confirmText:"Générer"}):Promise.resolve(true)).then(function(ok){
      if(!ok) return;
      var g=trnGenerer(c);
      trnSauver(eid,trnPlanMaj(eid,c,g),true);
      // La page publique et les plannings des équipes suivent tout de suite le nouveau planning.
      if(trnCfg(trnEvenement(eid)).publieLe) trnPublier(eid).catch(function(err){ askAlert("Planning refait, mais la page publique n'est pas à jour ("+((err&&err.code)||"réseau")+"). Appuyez sur « Lien et QR code »."); });
      var av=(g.avert||[]).join("\n");
      if(g.hors) askAlert((av?av+"\n\n":"")+g.hors+" match"+(g.hors>1?"s finissent":" finit")+" après l'heure de fin prévue (fin réelle : "+g.finReelle+"). Ajoutez un terrain, raccourcissez les matchs ou le battement, ou choisissez moins de matchs.");
      else if(av) askAlert(av);
      else showToast("Planning prêt : "+g.matchs.length+" matchs, fin vers "+g.finReelle);
      rendre();
    });
  }
  function rendrePlanning(c){
    var row=gmRow(zone); row.style.marginTop="0";
    row.appendChild(gmBtn(c.matchs.length?"Générer de nouveau":"Générer le planning","primary",function(){ generer(c); }));
    if(c.matchs.length) row.appendChild(gmBtn("⏱ Décaler","soft",function(){ trnDecaler(eid,rendre); }));
    var pv0=(trnEvenement(eid).trn||{}).poules||{}, cats0=trnCatsDe(c.equipes);
    trnMenu(row,"Ajuster le planning ▾","Ajuster le planning",[
      {label:"Qui joue en premier ?"+(c.premiers.length?" ("+c.premiers.length+")":""),aide:"Choisir les équipes dont le premier match passe en tête",ok:c.equipes.length>=2,fn:function(){ trnChoisirPremiers(eid,function(){ generer(cfg()); }); }},
      {label:"Passer en une poule",aide:"Regrouper les poules d'une catégorie en une seule",ok:c.matchs.length&&cats0.some(function(k){ return (pv0[k]||[]).length>1; }),fn:function(){ trnFusionnerPoules(eid,rendre); }},
      {label:"Remettre les matchs retirés",aide:"Rétablir les matchs supprimés d'une poule",ok:c.matchs.length&&cats0.some(function(k){ return (pv0[k]||[]).length===1&&trnManquants(c,k)>0; }),fn:function(){ trnRemettre(eid,rendre); }},
      {label:"Limiter les matchs par équipe",aide:"Réduire le nombre de matchs de chaque équipe",ok:c.matchs.length,fn:function(){ trnLimiter(eid,rendre); }},
      {label:"Recalculer la suite",aide:"Replacer les matchs pas encore commencés",ok:c.matchs.length,fn:function(){ askConfirm("Les matchs pas encore commencés sont replacés (concours compris). Les matchs joués ou en cours ne bougent pas, les codes restent les mêmes.",{title:"Recalculer la suite",confirmText:"Recalculer"}).then(function(ok){ if(ok) trnRecalculerSuite(eid,rendre); }); }}
    ]);
    // Prévision chiffrée : ouverte avant le premier planning, repliée ensuite, retirée le jour du tournoi (scores en cours).
    if(typeof trnPrevisionBloc==="function"){
      if(!c.matchs.length) trnPrevisionBloc(zone,eid,rendre,trnPrevisionClos(c));
      else if((trnEvenement(eid).date||"")>gmJourIso()){
        var pvD=document.createElement("details"), pvS=document.createElement("summary"); pvD.style.cssText="margin:8px 0"; pvS.style.cssText="cursor:pointer;font-size:13px;font-weight:800;color:var(--txt);padding:6px 0"; pvS.textContent="Prévision de la journée";
        pvD.appendChild(pvS); pvD.addEventListener("toggle",function(){ if(pvD.open&&!pvD.querySelector("[data-prevision]")) trnPrevisionBloc(pvD,eid,rendre); }); zone.appendChild(pvD);
      }
    }
    trnConcoursBloc(zone,eid,rendre);
    if(!c.matchs.length){
      var v=document.createElement("div"); v.style.cssText="font-size:12.5px;color:var(--mut);margin-top:12px;line-height:1.5";
      v.textContent="Renseignez les équipes et le format, puis générez : chaque match reçoit un terrain et un horaire.";
      zone.appendChild(v); return;
    }
    row.appendChild(gmBtn("Planning PDF","soft",function(){ trnPdf(eid); }));
    var e2=getEvents().find(function(x){ return x.id===eid; })||e;
    var poules=(e2.trn&&e2.trn.poules)||{};
    Object.keys(poules).forEach(function(k){
      gmSection(zone,k+" · "+TRN_SUITES[(e2.trn.formats&&e2.trn.formats[k]&&e2.trn.formats[k].suite)||"aucune"]);
      var gg=document.createElement("div"); gg.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:8px";
      poules[k].forEach(function(p){
        var card=gmCard(); card.style.margin="0"; card.style.padding="10px 12px";
        card.innerHTML='<div style="font-size:11px;font-weight:900;color:var(--mut);text-transform:uppercase;letter-spacing:.6px;margin-bottom:4px">Poule '+authEsc(p.nom)+'</div>'+p.equipes.map(function(id){ return '<div style="font-size:13px;font-weight:700;color:var(--txt);padding:2px 0">'+authEsc(trnNom(c,id))+'</div>'; }).join("");
        gg.appendChild(card);
      });
      zone.appendChild(gg);
    });
    gmSection(zone,"Matchs","Fin prévue vers "+trnHeure(Math.max.apply(null,c.matchs.map(function(m){ return trnMin(m.fin); })))+" · "+c.terrains+" terrain"+(c.terrains>1?"s":""));
    zone.appendChild(trnListeHtml(c,c.matchs,false));
  }
  rendre();
}
// Après un changement d'horaires : codes de table de marque (horaires, noms qualifiés) et page publique.
function trnApresReplan(eid,codes,res){
  var e2=trnEvenement(eid), c2=trnCfg(e2);
  var ap=(typeof trnAppliquerAbsentes==="function")?trnAppliquerAbsentes(c2.matchs,(e2.trn&&e2.trn.poules)||{},res||{},(e2.trn&&e2.trn.absentes)||[]):{resolus:null};
  return (typeof trnPreparerCodes==="function"&&codes&&codes.length?trnPreparerCodes(eid,ap.resolus):Promise.resolve()).then(function(){ return trnPublier(eid); });
}
// Décale de n minutes (retard : n > 0, avance : n < 0) les matchs pas encore commencés et les
// concours qui n'ont pas commencé. Pur : testé dans tests/metier/tournoi.test.js.
function trnDecalerCalc(c,figeIds,n,maintenantMin){
  var fig={}; (figeIds||[]).forEach(function(i){ fig[i]=1; });
  var matchs=c.matchs.map(function(m){
    if(fig[m.id]) return m;
    var d=trnMin(m.debut), f=trnMin(m.fin); if(d==null||f==null) return m;
    return Object.assign({},m,{debut:trnHeure(Math.max(0,d+n)),fin:trnHeure(Math.max(0,f+n))});
  });
  var concours=(c.concours||[]).map(function(k){
    var d=trnMin(k.debut); if(maintenantMin!=null&&d<=maintenantMin) return k;
    return Object.assign({},k,{debut:trnHeure(Math.max(0,d+n))});
  });
  return {matchs:matchs,concours:concours};
}
function trnDecaler(eid,apres){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e); if(!c.matchs.length) return askAlert("Générez d'abord le planning.");
  var s=gmSheet("Décaler les matchs"), n=10;
  var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.45;margin-bottom:12px";
  t.textContent="Retard au gymnase ? Tous les matchs pas encore commencés, et les concours à venir, sont décalés d'autant. Les matchs en cours ou joués ne bougent pas, les codes restent les mêmes.";
  s.body.appendChild(t);
  var val=document.createElement("div"); val.style.cssText="text-align:center;font-size:34px;font-weight:900;color:var(--txt);margin:4px 0 10px;font-variant-numeric:tabular-nums";
  function peindre(){ val.textContent=(n>0?"+":"")+n+" min"; }
  s.body.appendChild(val); peindre();
  var r=gmRow(s.body); r.style.marginTop="0";
  [-5,5,10,15,30].forEach(function(x){ r.appendChild(gmBtn((x>0?"+":"−")+Math.abs(x),"soft",function(){ n=x===-5?n-5:(x===5?n+5:x); n=Math.max(-60,Math.min(180,n)); peindre(); })); });
  gmRow(s.body).appendChild(gmBtn("Décaler","primary",function(btn){
    if(!n) return askAlert("Choisissez un nombre de minutes.");
    btn.disabled=true;
    var lister=(typeof trnListerCodes==="function"&&!window.GM_DEMO)?trnListerCodes(eid).catch(function(){ return []; }):Promise.resolve([]);
    lister.then(function(codes){
      var st={}, res={}; codes.forEach(function(x){ st[x.matchId]=x.statut; res[x.matchId]={sa:x.sa,sb:x.sb,statut:x.statut,forfait:x.forfait||null}; });
      var figes=c.matchs.filter(function(m){ return st[m.id]&&st[m.id]!=="prevu"; }).map(function(m){ return m.id; });
      var d=new Date(), iso=d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2);
      var r2=trnDecalerCalc(c,figes,n,e.date===iso?d.getHours()*60+d.getMinutes():null);
      trnSauver(eid,{matchs:r2.matchs,concours:r2.concours},true);
      s.modal.remove();
      return trnApresReplan(eid,codes,res).then(function(){ showToast("Matchs décalés de "+(n>0?"+":"")+n+" min"); });
    }).catch(function(err){ askAlert("Décalage impossible ("+((err&&err.code)||"réseau")+")."); }).then(function(){ if(typeof apres==="function") apres(); });
  }));
}
// ── En direct sur le grand écran : qui tire et son score, ou qui affronte qui ─────────────────────
// Un document trn_live à part (matchId « direct »), mis à jour à chaque appui ; la page du tournoi l'écoute déjà.
function trnDirectEcrire(eid,info,sa,sb){
  return trnLiveEcrire({clubId:window.CURRENT_CLUB_ID,eventId:String(eid),matchId:"direct"},sa,sb||0,{statut:"encours",stats:{direct:info}});
}
function trnDirectRetirer(eid){ return trnLiveRetirer({clubId:window.CURRENT_CLUB_ID,eventId:String(eid),matchId:"direct"}); }
// Feuille « en direct » : quand elle se ferme (croix ou fond), l'affichage disparaît du grand écran.
function trnDirectFeuille(eid,titre){
  var s=gmSheet(titre);
  var mo=new MutationObserver(function(){ if(!s.modal.isConnected){ mo.disconnect(); trnDirectRetirer(eid); } });
  mo.observe(document.body,{childList:true});
  var a=document.createElement("div"); a.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  a.textContent="Chaque appui s'affiche aussitôt sur le grand écran. Fermez pour le retirer de l'écran.";
  s.body.appendChild(a);
  return s;
}
// Gros score avec +1, +2 et −1. opt.max = score qui arrête, opt.pas = boutons proposés.
function trnCompteur(zone,nom,change,opt){
  var max=(opt&&opt.max)||99, pas=(opt&&opt.pas)||[1,2,-1];
  var box=document.createElement("div"); box.style.cssText="flex:1;min-width:0;text-align:center;border:1.5px solid var(--bdr);border-radius:14px;padding:10px 6px";
  var n=document.createElement("div"); n.setAttribute("data-notr",""); n.style.cssText="font-size:14px;font-weight:800;color:var(--txt);min-height:36px"; n.textContent=nom;
  var v=document.createElement("div"); v.setAttribute("data-notr",""); v.style.cssText="font-size:64px;font-weight:900;line-height:1.1;color:var(--txt);font-variant-numeric:tabular-nums"; v.textContent="0";
  var r=document.createElement("div"); r.style.cssText="display:flex;gap:6px;justify-content:center;flex-wrap:wrap";
  var score=0;
  [[1,"+1","primary"],[2,"+2","primary"],[3,"+3","primary"],[4,"+4","soft"],[-1,"−1","ghost"],[-3,"−3","ghost"]].filter(function(o){ return pas.indexOf(o[0])>=0; }).forEach(function(o){
    var b=gmBtn(o[1],o[2],function(){ score=Math.max(0,Math.min(max,score+o[0])); v.textContent=score; v.style.color=(opt&&opt.max&&score>=max)?"var(--grn)":"var(--txt)"; change(); });
    b.style.cssText+=";font-size:18px;min-width:44px;min-height:48px;padding-left:8px;padding-right:8px"; r.appendChild(b);
  });
  box.appendChild(n); box.appendChild(v); box.appendChild(r); zone.appendChild(box);
  return {score:function(){ return score; }};
}
// Concours à 3 points : 3 points le panier, 4 points sur les 2 spots bonus. 1 minute, les 2 meilleurs en finale,
// 30 secondes de barrage en cas d'égalité.
var TRN_TIR_SEC=60, TRN_BARRAGE_SEC=30;
function trnEstTir3(k){ return /3\s*(pts?|points)/i.test((k&&k.nom)||""); }
function trnChronoTir(zone,lancer,sec){
  sec=sec||TRN_TIR_SEC;
  var fin=0, t=null, b=gmBtn(sec===TRN_BARRAGE_SEC?"▶ Lancer 30 secondes":"▶ Lancer 1 minute","soft",function(){
    fin=Date.now()+sec*1000; clearInterval(t); t=setInterval(peindre,200); peindre(); lancer(fin);
  });
  b.style.cssText+=";width:100%;font-size:18px;min-height:52px;font-variant-numeric:tabular-nums";
  function peindre(){
    if(!b.isConnected){ clearInterval(t); return; }
    var s=Math.max(0,Math.ceil((fin-Date.now())/1000)); b.textContent=s?"⏱ 0:"+(s<10?"0":"")+s:"Temps écoulé · relancer";
    if(!s) clearInterval(t);
  }
  zone.appendChild(b);
}
function trnConcoursDirect(eid,id,apres){
  var c=trnCfg(trnEvenement(eid)), k=c.concours.filter(function(x){ return x.id===id; })[0]; if(!k) return;
  var s=trnDirectFeuille(eid,"En direct · "+k.nom);
  var sel=document.createElement("select"); sel.className="form-input"; sel.setAttribute("data-notr",""); s.body.appendChild(sel);
  var zone=document.createElement("div"); zone.style.cssText="display:flex;flex-direction:column;gap:8px;margin:6px 0 10px"; s.body.appendChild(zone);
  var liste=[], tir3=trnEstTir3(k);
  var etat=document.createElement("div"); etat.style.cssText="font-size:13px;font-weight:800;color:var(--txt);line-height:1.5;margin:6px 0"; s.body.insertBefore(etat,zone);
  var ev=trnEvenement(eid), parGenre=!!(ev&&ev.f3&&ev.f3.serie);
  function courant(){ return trnCfg(trnEvenement(eid)).concours.filter(function(x){ return x.id===id; })[0]||k; }
  function groupeDe(nomEq){ if(!parGenre) return ""; var q=c.equipes.filter(function(x){ return x.nom===nomEq; })[0]; return trnGenreCat((q&&q.cat)||""); }
  function catDe(nomEq){ var q=c.equipes.filter(function(x){ return x.nom===nomEq; })[0]; return (q&&q.cat)||""; }
  // Barrages et finale, proposés en tête de liste (une finale filles et une garçons en 3x3 Series).
  function ajouterFinale(res){
    var textes=[], groupes={};
    res.forEach(function(r){ var g=groupeDe(r.eq); (groupes[g]=groupes[g]||[]).push(r); });
    Object.keys(groupes).forEach(function(g){
      var fi=trnConcoursFinale(groupes[g]), suf=g==="F"?" · Filles":g==="M"?" · Garçons":"";
      function bloc(titre,qui,phase,champ){
        if(!qui.length) return;
        var gr=document.createElement("optgroup"); gr.label=titre+suf;
        qui.forEach(function(r){ var op=document.createElement("option"); op.value=String(liste.push({n:r.n,eq:r.eq,cat:catDe(r.eq),phase:phase})-1); op.textContent=r.n+" · "+r.eq+(r[champ]!=null?" ✓ "+r[champ]:""); gr.appendChild(op); });
        sel.appendChild(gr);
      }
      if(fi.barrage.length&&!fi.finalistes.length) textes.push("Égalité pour la finale : barrage de 30 secondes."+suf);
      bloc("Barrage de qualification (30 s)",fi.barrage,"q","q");
      bloc("Finale (1 min)",fi.finalistes,"f","f");
      if(fi.barrageFinale.length) textes.push("Égalité en finale : barrage de 30 secondes."+suf);
      bloc("Barrage de finale (30 s)",fi.barrageFinale,"fb","fb");
      if(fi.champion) textes.push("🏆 "+fi.champion.n+suf);
    });
    etat.textContent=textes.join(" ");
  }
  function options(){
    var v=sel.value; sel.innerHTML=""; liste=[];
    var o0=document.createElement("option"); o0.value=""; o0.textContent="Qui tire ?"; sel.appendChild(o0);
    var res=courant().res, passes={}; res.forEach(function(r){ passes[r.eq+"|"+r.n]=r.s; });
    if(tir3) ajouterFinale(res);
    c.equipes.forEach(function(q){
      var gr=document.createElement("optgroup"); gr.label=q.nom+" · "+(q.cat||"");
      (q.joueurs||[]).filter(function(j){ return j&&j.p; }).forEach(function(j){
        var op=document.createElement("option"), deja=passes[q.nom+"|"+j.p]; op.value=String(liste.push({n:j.p,eq:q.nom,cat:q.cat||"",phase:"s"})-1); op.textContent=j.p+(deja!=null?" ✓ "+deja:""); gr.appendChild(op);
      });
      var au=document.createElement("option"); au.value="a"+c.equipes.indexOf(q); au.textContent="Autre joueur…"; gr.appendChild(au); sel.appendChild(gr);
    });
    sel.value=v; if(sel.selectedIndex<0) sel.value="";
  }
  var tireur=null, compteur=null;
  function info(){ return {t:"tir",k:id,titre:k.nom,a:tireur.n,ea:tireur.eq,cat:tireur.cat,fin:tireur.fin||0}; }
  function demarrer(x){
    tireur={n:x.n,eq:x.eq,cat:x.cat,phase:x.phase||"s"}; zone.innerHTML="";
    if(tir3) trnChronoTir(zone,function(fin){ tireur.fin=fin; trnDirectEcrire(eid,info(),compteur.score()); },tireur.phase==="q"||tireur.phase==="fb"?TRN_BARRAGE_SEC:TRN_TIR_SEC);
    compteur=trnCompteur(zone,x.n+" · "+x.eq,function(){ trnDirectEcrire(eid,info(),compteur.score()); },tir3?{pas:[3,4,-1]}:null);
    trnDirectEcrire(eid,info(),0);
  }
  sel.addEventListener("change",function(){
    var v=sel.value;
    if(v.charAt(0)==="a"){ var q=c.equipes[Number(v.slice(1))]; sel.value=""; askPrompt("Prénom du joueur",{confirmText:"Ajouter"}).then(function(p){ p=String(p==null?"":p).trim().slice(0,30); if(p) demarrer({n:p,eq:q.nom,cat:q.cat||""}); }); return; }
    if(liste[Number(v)]&&v!=="") demarrer(liste[Number(v)]);
  });
  options();
  gmRow(s.body).appendChild(gmBtn("Terminer ce tireur ✓","primary",function(){
    if(!tireur) return askAlert("Choisissez qui tire.");
    if(tir3&&!trnScoreTirValide(compteur.score())) return askAlert("Ce score n'est pas possible avec des paniers à 3 et 4 points.");
    var c2=trnCfg(trnEvenement(eid)), cur=c2.concours.filter(function(x){ return x.id===id; })[0]; if(!cur) return;
    var moi=function(r){ return r.eq===tireur.eq&&r.n===tireur.n; }, res;
    // Qualification : le passage remplace tout. Barrage et finale : on complète la ligne du tireur.
    if(tireur.phase==="s") res=cur.res.filter(function(r){ return !moi(r); }).concat([{n:tireur.n,eq:tireur.eq,s:compteur.score()}]);
    else res=cur.res.map(function(r){ if(!moi(r)) return r; var o=Object.assign({},r); o[tireur.phase]=compteur.score(); if(tireur.phase==="f") delete o.fb; return o; });
    trnSauver(eid,{concours:trnConcoursNet(c2.concours.map(function(x){ return x.id===id?Object.assign({},x,{res:trnConcoursResNet(res)}):x; }))});
    if(!window.GM_DEMO) trnPublier(eid).catch(function(){ showToast("La page publique n'a pas pu être mise à jour"); });
    showToast(tireur.n+" : "+compteur.score());
    tireur=null; compteur=null; zone.innerHTML=""; sel.value=""; options();
    if(typeof apres==="function") apres();
  }));
}
function trnDuelDirect(eid,ti,mi,rendre){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), d=trnDuelNet((e.trn||{}).duel); if(!d||!d.tours[ti]||!d.tours[ti].matchs[mi]) return;
  var m=d.tours[ti].matchs[mi], s=trnDirectFeuille(eid,"En direct · "+d.nom);
  function qui(id){ var q=c.equipes.filter(function(x){ return x.id===id; })[0]||{}; return {p:(d.reps[id]||{}).p||"?",eq:q.nom||""}; }
  var A=qui(m.a), B=qui(m.b), ca, cb;
  function envoyer(){ trnDirectEcrire(eid,{t:"duel",titre:d.nom,a:A.p,ea:A.eq,b:B.p,eb:B.eq},ca.score(),cb.score()); }
  var zone=document.createElement("div"); zone.style.cssText="display:flex;gap:8px;margin-bottom:12px"; s.body.appendChild(zone);
  ca=trnCompteur(zone,A.p+" · "+A.eq,envoyer,{max:d.but}); cb=trnCompteur(zone,B.p+" · "+B.eq,envoyer,{max:d.but});
  envoyer();
  gmRow(s.body).appendChild(gmBtn("Terminer le duel ✓","primary",function(){
    var a=ca.score(), b=cb.score();
    if(a===b) return askAlert("Pas d'égalité : il faut un vainqueur.");
    if(Math.max(a,b)!==d.but) return askAlert("Le 1 contre 1 se gagne à "+d.but+" points.");
    var d2=trnDuelNet((trnEvenement(eid).trn||{}).duel)||d; d2.tours[ti].matchs[mi].sa=a; d2.tours[ti].matchs[mi].sb=b;
    s.modal.remove(); trnDuelSauver(eid,d2,rendre);
  }));
}
// ── Concours : liste, formulaire, recalcul de la suite ────────────────
function trnConcoursTerrainsTxt(k){ return k.terrains&&k.terrains.length?k.terrains.map(function(n){ return "T"+n; }).join(", "):"Tous les terrains"; }
function trnEvenement(eid){ return getEvents().find(function(x){ return x.id===eid; }); }
function trnConcoursBloc(zone,eid,rendre){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e);
  gmSection(zone,"Concours","Concours à 3 points, lancers francs, 1 contre 1… : un créneau réservé sur un ou plusieurs terrains. Les matchs se placent autour.");
  var duelC=trnDuelNet((e.trn||{}).duel);
  c.concours.forEach(function(k){
    if(duelC&&duelC.cid&&k.id===duelC.cid) return; // le créneau du 1 contre 1 est dans sa propre carte
    var card=gmCard(); card.style.margin="0 0 8px"; card.style.padding="10px 12px";
    var t=document.createElement("div"); t.style.cssText="font-size:14px;font-weight:800;color:var(--txt)"; t.textContent=k.nom;
    var d=document.createElement("div"); d.style.cssText="font-size:12px;color:var(--txt2);margin:2px 0 8px"; d.textContent=k.debut+" – "+trnConcoursFin(k)+" · "+k.duree+" min · "+trnConcoursTerrainsTxt(k);
    card.appendChild(t); card.appendChild(d);
    var cl=trnConcoursClassement(k.res).filter(function(x){ return x.rang; }).slice(0,3);
    if(cl.length){ var pod=document.createElement("div"); pod.setAttribute("data-notr",""); pod.style.cssText="font-size:12.5px;font-weight:700;color:var(--txt);margin:-4px 0 8px";
      pod.textContent=cl.map(function(x){ return ["🥇","🥈","🥉"][x.rang-1]||(x.rang+"."); }).map(function(m,i){ return m+" "+cl[i].n+" ("+(cl[i].f!=null?cl[i].f:cl[i].s)+")"; }).join("  "); card.appendChild(pod); }
    var r=gmRow(card); r.style.marginTop="0";
    r.appendChild(gmBtn("📺 En direct","primary",function(){ trnConcoursDirect(eid,k.id,rendre); }));
    r.appendChild(gmBtn("🏅 Résultats"+(k.res.length?" ("+k.res.length+")":""),"soft",function(){ trnConcoursResultats(eid,k.id,rendre); }));
    r.appendChild(gmBtn("Modifier","soft",function(){ trnConcoursForm(eid,k,rendre); }));
    r.appendChild(gmBtn("Terminé maintenant","soft",function(){ trnConcoursTermine(eid,k.id,rendre); }));
    r.appendChild(gmBtn("Retirer","danger",function(){ askConfirm("Retirer « "+k.nom+" » du planning ?",{danger:true,confirmText:"Retirer"}).then(function(ok){ if(ok) trnConcoursEcrire(eid,c.concours.filter(function(x){ return x.id!==k.id; }),rendre); }); }));
    zone.appendChild(card);
  });
  trnDuelBloc(zone,eid,rendre);
  gmRow(zone).appendChild(gmBtn("+ Concours","soft",function(){ trnConcoursForm(eid,null,rendre); }));
}
// Enregistre la liste des concours, remet la page publique à jour et propose de replacer les matchs.
function trnConcoursEcrire(eid,liste,rendre){
  trnSauver(eid,{concours:trnConcoursNet(liste)});
  var c=trnCfg(trnEvenement(eid));
  if(typeof rendre==="function") rendre();
  if(c.publieLe) trnPublier(eid).catch(function(){});
  if(c.matchs.length) askConfirm("Replacer les matchs pas encore joués autour du concours ? Les matchs joués ou en cours ne bougent pas, les codes restent les mêmes.",{title:"Planning",confirmText:"Recalculer la suite"}).then(function(ok){ if(ok) trnRecalculerSuite(eid,rendre); });
}
function trnConcoursForm(eid,k,rendre){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), s=gmSheet(k?"Modifier le concours":"Nouveau concours");
  function champ(lab,el){ var g=document.createElement("div"); g.className="form-group"; var l=document.createElement("label"); l.className="form-label"; l.textContent=lab; g.appendChild(l); g.appendChild(el); return g; }
  function inp(type,val,attrs){ var i=document.createElement("input"); i.type=type; i.className="form-input"; i.value=val; Object.keys(attrs||{}).forEach(function(a){ i.setAttribute(a,attrs[a]); }); return i; }
  var nom=inp("text",k?k.nom:"Concours à 3 points",{maxlength:"60"});
  // Type de concours : préremplit le nom et la durée ; « 1 contre 1 » crée aussi le tableau d'élimination.
  var TYPES=[["3pts","Concours à 3 points",20],["lf","Lancers francs",20],["tirs","Tirs à mi-distance",20],["drib","Parcours de dribble",20],["dunk","Concours de dunks",30],["duel","1 contre 1 (élimination directe)",30],["autre","Autre (nom libre)",20]];
  var duelExiste=!!trnDuelNet((e.trn||{}).duel);
  var typ=document.createElement("select"); typ.className="form-input";
  TYPES.forEach(function(o){ if(o[0]==="duel"&&duelExiste) return; var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; typ.appendChild(op); });
  if(!k) s.body.appendChild(champ("Type de concours",typ));
  var deb=inp("time",k?k.debut:(c.pause?c.pause.fin:"14:00"));
  var dur=inp("number",k?k.duree:20,{min:"1",max:"240"});
  s.body.appendChild(champ("Nom",nom));
  typ.addEventListener("change",function(){ var o=TYPES.filter(function(z){ return z[0]===typ.value; })[0]; if(!o) return; nom.value=o[0]==="autre"?"":(o[0]==="duel"?"Concours 1 contre 1":o[1]); dur.value=o[2]; if(o[0]==="duel"){ cases.forEach(function(z){ z.checked=(z.value==="1"); }); } });
  var g=document.createElement("div"); g.style.cssText="display:grid;grid-template-columns:1fr 1fr;gap:8px"; g.appendChild(champ("Début",deb)); g.appendChild(champ("Durée (min)",dur)); s.body.appendChild(g);
  var rap=document.createElement("div"); rap.style.cssText="display:flex;gap:6px;margin:-4px 0 10px";
  [[-5,"−5 min"],[5,"+5 min"],[15,"15"],[20,"20"]].forEach(function(o,i){ rap.appendChild(gmBtn(o[1],"soft",function(){ var v=parseInt(dur.value,10)||20; dur.value=Math.max(1,Math.min(240,i<2?v+o[0]:o[0])); })); });
  s.body.appendChild(rap);
  var lt=document.createElement("div"); lt.className="form-label"; lt.textContent="Terrains pris par le concours (aucun coché = tous)"; s.body.appendChild(lt);
  var bx=document.createElement("div"); bx.style.cssText="display:flex;flex-wrap:wrap;gap:10px;margin-bottom:12px"; var cases=[];
  for(var n=1;n<=c.terrains;n++){
    var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:6px;font-size:13px;font-weight:700;color:var(--txt);cursor:pointer";
    var x=document.createElement("input"); x.type="checkbox"; x.value=n; x.checked=!!(k&&k.terrains.indexOf(n)>=0); x.style.cssText="width:18px;height:18px;accent-color:var(--dkg)";
    l.appendChild(x); l.appendChild(document.createTextNode("Terrain "+n)); bx.appendChild(l); cases.push(x);
  }
  s.body.appendChild(bx);
  gmRow(s.body).appendChild(gmBtn("Enregistrer","primary",function(){
    if(trnMin(deb.value)==null) return askAlert("Indiquez l'heure de début du concours.");
    var d=parseInt(dur.value,10); if(!(d>=1&&d<=240)) return askAlert("La durée doit être entre 1 et 240 minutes.");
    var ter=cases.filter(function(z){ return z.checked; }).map(function(z){ return parseInt(z.value,10); });
    if(ter.length===c.terrains) ter=[];
    var estDuel=!k&&typ.value==="duel";
    var nouveau={id:k?k.id:(estDuel?"duel":"c"+Date.now().toString(36)),nom:String(nom.value||"").trim()||"Concours",debut:deb.value,duree:d,terrains:ter,res:k?k.res:[],apres:(k&&k.apres&&k.debut===deb.value)?k.apres:""};
    s.modal.remove();
    if(estDuel) trnSauver(eid,{duel:{nom:"1 contre 1",cid:"duel",reps:{},tours:[]}},true);
    trnConcoursEcrire(eid,k?c.concours.map(function(z){ return z.id===k.id?nouveau:z; }):c.concours.concat([nouveau]),rendre);
  }));
}
// Résultats d'un concours : participants, équipe (facultatif), score. Publiés sur la page du tournoi
// et le grand écran (podium) à chaque enregistrement ; on peut saisir au fil du concours.
function trnConcoursResultats(eid,id,apres){
  var c=trnCfg(trnEvenement(eid)), k=c.concours.filter(function(x){ return x.id===id; })[0]; if(!k) return;
  var s=gmSheet("Résultats · "+k.nom), lignes=k.res.map(function(r){ return Object.assign({},r); }), extras={}, mode="liste";
  var aide=document.createElement("div"); aide.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  aide.textContent=trnEstTir3(k)?"Chaque panier vaut 3 points : le plus de points en 1 minute gagne. Enregistrez au fil du concours : la page du tournoi et le grand écran affichent le classement.":"Un score par joueur (le plus haut gagne). Enregistrez au fil du concours : la page du tournoi et le grand écran affichent le classement.";
  s.body.appendChild(aide);
  var onglets=gmRow(s.body); onglets.style.marginTop="0";
  var zone=document.createElement("div"); s.body.appendChild(zone);
  function cherche(eq,n){ return lignes.filter(function(l){ return l.eq===eq&&l.n===n; })[0]; }
  function poser(eq,n,v){
    var l=cherche(eq,n), vide=(v===""||v==null);
    if(vide){ if(l) lignes.splice(lignes.indexOf(l),1); return; }
    if(l) l.s=v; else lignes.push({n:n,eq:eq,s:v});
  }
  function nomsEquipe(q){
    var noms=((q&&q.joueurs)||[]).filter(function(j){ return j&&j.p; }).map(function(j){ return {p:j.p,n:j.n||""}; });
    var eq=q?q.nom:"";
    lignes.filter(function(l){ return l.eq===eq&&!noms.some(function(x){ return x.p===l.n; }); }).forEach(function(l){ noms.push({p:l.n,n:""}); });
    (extras[eq]||[]).forEach(function(n){ if(!noms.some(function(x){ return x.p===n; })) noms.push({p:n,n:""}); });
    return noms;
  }
  function champScore(eq,n,val,gros){
    var x=document.createElement("input"); x.type="number"; x.min="0"; x.step="1"; x.inputMode="numeric"; x.className="form-input";
    x.value=val==null?"":val; x.placeholder="Score"; x.style.cssText="margin:0;"+(gros?"font-size:22px;font-weight:900;text-align:center":"width:84px;text-align:center");
    if(eq!==null) x.addEventListener("input",function(){ poser(eq,n,x.value); });
    return x;
  }
  // A : toutes les équipes avec leurs joueurs, une case score par joueur.
  function listeComplete(){
    zone.innerHTML="";
    var connues={}; c.equipes.forEach(function(q){ connues[q.nom]=1; });
    trnCatsDe(c.equipes).forEach(function(cat){
      gmSection(zone,cat);
      c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===cat; }).forEach(function(q){
        var h=document.createElement("div"); h.setAttribute("data-notr",""); h.style.cssText="font-size:13.5px;font-weight:800;color:var(--txt);margin:10px 0 2px"; h.textContent=q.nom; zone.appendChild(h);
        nomsEquipe(q).forEach(function(j){
          var l=document.createElement("div"); l.style.cssText="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--bdr)";
          var t=document.createElement("span"); t.setAttribute("data-notr",""); t.style.cssText="flex:1;font-size:13px;font-weight:700;color:var(--txt)"; t.textContent=j.p+(j.n?" (n°"+j.n+")":"");
          var cur=cherche(q.nom,j.p); l.appendChild(t); l.appendChild(champScore(q.nom,j.p,cur?cur.s:null)); zone.appendChild(l);
        });
        var b=gmBtn("+ Autre joueur","ghost",function(){ askPrompt("Prénom du joueur",{confirmText:"Ajouter"}).then(function(v){ v=String(v==null?"":v).trim().slice(0,40); if(!v) return; (extras[q.nom]=extras[q.nom]||[]).push(v); listeComplete(); }); });
        b.style.marginTop="4px"; zone.appendChild(b);
      });
    });
    var autres=lignes.filter(function(l){ return !connues[l.eq]; });
    if(autres.length){
      gmSection(zone,"Autres participants");
      autres.forEach(function(r){
        var l=document.createElement("div"); l.style.cssText="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--bdr)";
        var t=document.createElement("span"); t.setAttribute("data-notr",""); t.style.cssText="flex:1;font-size:13px;font-weight:700;color:var(--txt)"; t.textContent=r.n+(r.eq?" · "+r.eq:"");
        l.appendChild(t); l.appendChild(champScore(r.eq,r.n,r.s)); zone.appendChild(l);
      });
    }
  }
  // C : un joueur après l'autre (équipe, joueur, score, suivant).
  var cEq="", cJ="", cTxt=false;
  function unParUn(){
    zone.innerHTML="";
    var tsel=document.createElement("select"); tsel.className="form-input"; tsel.setAttribute("data-notr","");
    [["","Équipe…"]].concat(c.equipes.map(function(q){ return [q.nom,q.nom]; })).forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; tsel.appendChild(op); });
    tsel.value=cEq; tsel.addEventListener("change",function(){ cEq=tsel.value; cJ=""; cTxt=false; unParUn(); });
    zone.appendChild(tsel);
    var q=c.equipes.filter(function(x){ return x.nom===cEq; })[0], js=q?nomsEquipe(q):[], jc;
    if(cTxt||(q&&!js.length)){ jc=document.createElement("input"); jc.className="form-input"; jc.maxLength=40; jc.placeholder="Prénom du joueur"; jc.value=cJ; jc.setAttribute("data-notr",""); jc.addEventListener("input",function(){ cJ=jc.value; }); }
    else {
      jc=document.createElement("select"); jc.className="form-input"; jc.setAttribute("data-notr","");
      [["","Joueur…"]].concat(js.map(function(j){ return [j.p,j.p+(j.n?" (n°"+j.n+")":"")]; })).concat(q?[["__autre","Autre joueur…"]]:[]).forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; jc.appendChild(op); });
      jc.value=cJ; jc.addEventListener("change",function(){ if(jc.value==="__autre"){ cJ=""; cTxt=true; unParUn(); } else cJ=jc.value; });
    }
    zone.appendChild(jc);
    var cur=cEq&&cJ?cherche(cEq,cJ):null, sc=champScore(null,"",cur?cur.s:null,true); sc.style.margin="8px 0"; zone.appendChild(sc);
    var ok=gmBtn("Valider et suivant ▶","primary",function(){
      if(!cEq||!String(cJ).trim()) return askAlert("Choisissez l'équipe et le joueur.");
      if(sc.value==="") return askAlert("Tapez le score.");
      if(trnEstTir3(k)&&!trnScoreTirValide(sc.value)) return askAlert("Ce score n'est pas possible avec des paniers à 3 et 4 points.");
      poser(cEq,String(cJ).trim().slice(0,40),sc.value); cJ=""; cTxt=false; unParUn();
    });
    ok.style.width="100%"; zone.appendChild(ok);
    var cl=trnConcoursClassement(lignes.filter(function(l){ return l.s!=null&&l.s!==""; }));
    if(cl.length){
      gmSection(zone,"Classement actuel");
      cl.slice(0,8).forEach(function(r){
        var l=document.createElement("div"); l.style.cssText="display:flex;align-items:center;gap:8px;padding:5px 0;border-bottom:1px solid var(--bdr);font-size:13px;font-weight:700;color:var(--txt)";
        var t=document.createElement("span"); t.setAttribute("data-notr",""); t.style.flex="1"; t.textContent=(r.rang||"–")+". "+r.n+(r.eq?" · "+r.eq:"")+" — "+r.s;
        var x=document.createElement("button"); x.type="button"; x.textContent="✕"; x.setAttribute("aria-label","Retirer"); x.style.cssText="border:none;background:none;color:var(--red);font-size:16px;cursor:pointer";
        x.addEventListener("click",function(){ poser(r.eq,r.n,""); unParUn(); });
        l.appendChild(t); l.appendChild(x); zone.appendChild(l);
      });
    }
  }
  var bL=gmBtn("Liste complète","primary",function(){ mode="liste"; peindre(); }), bU=gmBtn("Un par un","soft",function(){ mode="un"; peindre(); });
  onglets.appendChild(bL); onglets.appendChild(bU);
  function peindre(){
    [[bL,mode==="liste"],[bU,mode==="un"]].forEach(function(o){ o[0].style.background=o[1]?"var(--dkg)":"color-mix(in srgb, var(--ltg) 12%, transparent)"; o[0].style.color=o[1]?"#fff":"var(--dkg)"; });
    if(mode==="liste") listeComplete(); else unParUn();
  }
  peindre();
  gmRow(s.body).appendChild(gmBtn("Enregistrer et publier","primary",function(){
    if(trnEstTir3(k)&&lignes.some(function(l){ return l.s!=null&&l.s!==""&&!trnScoreTirValide(l.s); })) return askAlert("Ce score n'est pas possible avec des paniers à 3 et 4 points.");
    var res=trnConcoursResNet(lignes.filter(function(l){ return l.s!=null&&l.s!==""; }));
    var c2=trnCfg(trnEvenement(eid));
    trnSauver(eid,{concours:c2.concours.map(function(x){ return x.id===id?Object.assign({},x,{res:res}):x; })});
    s.modal.remove();
    (window.GM_DEMO?Promise.resolve():trnPublier(eid)).then(function(){ showToast("Résultats publiés"); }).catch(function(err){ askAlert("Résultats enregistrés, mais la page n'a pas pu être mise à jour ("+((err&&err.code)||"réseau")+")."); });
    if(typeof apres==="function") apres();
  }));
}
// Le concours se termine maintenant : sa durée est raccourcie à l'heure réelle et la suite est recalée.
function trnConcoursTermine(eid,id,rendre){
  var c=trnCfg(trnEvenement(eid)), k=c.concours.filter(function(x){ return x.id===id; })[0]; if(!k) return;
  var d=new Date(), nm=d.getHours()*60+d.getMinutes(), s0=trnMin(k.debut);
  if(nm<=s0) return askAlert("Le concours n'a pas encore commencé (début prévu à "+k.debut+").");
  if(nm>=s0+k.duree) return askAlert("Le concours est déjà fini d'après son horaire ("+trnConcoursFin(k)+"). Utilisez « Modifier » pour changer sa durée.");
  trnSauver(eid,{concours:trnConcoursNet(c.concours.map(function(x){ return x.id===id?Object.assign({},x,{duree:nm-s0}):x; }))});
  showToast("Concours terminé à "+trnHeure(nm));
  trnRecalculerSuite(eid,rendre);
}
// Replace les matchs pas encore commencés (nouveaux horaires, concours compris). Les matchs joués ou en cours
// restent à leur place ; les codes de table de marque et les scores ne changent pas.
// Heures réelles des matchs joués ou en cours (tournoi du jour) : { idMatch : {debut, fin} } pour ceux qui ont eu lieu
// à une autre heure que prévu. codes = documents trn_matchs (statut, clotureLe, chrono.depuis).
function trnHeuresReelles(c,codes,nowMin){
  var out={}, parM={}; c.matchs.forEach(function(m){ parM[m.id]=m; });
  var minJ=function(ms){ var d=new Date(ms); return d.getHours()*60+d.getMinutes(); };
  (codes||[]).forEach(function(x){
    var m=parM[x.matchId]; if(!m||!x.statut||x.statut==="prevu") return;
    var len=m.duree||trnConfCat(c,m.cat).duree||20, prevu=trnMin(m.debut), deb=null;
    if(x.statut==="termine"&&x.clotureLe) deb=minJ(x.clotureLe)-len;
    else if(x.statut==="encours") deb=(x.chrono&&x.chrono.depuis)?minJ(x.chrono.depuis):nowMin;
    if(deb==null||prevu==null||deb<0) return;
    if(deb<prevu-4) out[m.id]={debut:trnHeure(deb),fin:trnHeure(deb+len)};
  });
  return out;
}
function trnRecalculerSuite(eid,apres){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e); if(!c.matchs.length) return askAlert("Générez d'abord le planning.");
  var lister=(typeof trnListerCodes==="function")?trnListerCodes(eid).catch(function(){ return []; }):Promise.resolve([]);
  lister.then(function(codes){
    var st={}, res={}; codes.forEach(function(x){ st[x.matchId]=x.statut; res[x.matchId]={sa:x.sa,sb:x.sb,statut:x.statut,forfait:x.forfait||null}; });
    var figes=c.matchs.filter(function(m){ return st[m.id]&&st[m.id]!=="prevu"; }).map(function(m){ return m.id; });
    var prevus=c.matchs.filter(function(m){ return figes.indexOf(m.id)<0; });
    if(!prevus.length){ showToast("Tous les matchs sont joués ou en cours"); return; }
    // Matchs joués ou en cours : ils prennent l'heure où ils ont VRAIMENT eu lieu (clôture moins la durée, ou maintenant
    // s'ils tournent). Un match joué plus tôt que prévu libère son ancien créneau : un autre match peut le prendre.
    var maintenant=new Date(), nowMin=Math.floor((maintenant.getHours()*60+maintenant.getMinutes())/5)*5, reels=trnHeuresReelles(c,codes,nowMin);
    c.matchs=c.matchs.map(function(m){ return reels[m.id]?Object.assign({},m,reels[m.id]):m; });
    var dep=Math.min.apply(null,prevus.map(function(m){ return trnMin(m.debut); }).filter(function(x){ return x!=null; }));
    if(!isFinite(dep)) dep=trnMin(c.debut)||540;
    // Tournoi du jour : on repart de maintenant (jamais dans le passé, jamais avant le début du tournoi).
    // Les matchs joués ou en cours restent sur leur terrain jusqu'à leur fin : le planificateur s'en occupe,
    // inutile d'attendre la fin du plus tardif (un match en cours prévu tard repoussait tout après 19:00).
    var d=new Date(), iso=d.getFullYear()+"-"+("0"+(d.getMonth()+1)).slice(-2)+"-"+("0"+d.getDate()).slice(-2);
    if(e.date===iso){ dep=Math.max(Math.ceil((d.getHours()*60+d.getMinutes())/5)*5,trnMin(c.debut)||0); }
    // Un match en cours occupe son terrain jusqu'à sa fin réelle : on ne replace rien avant.
    if(e.date===iso) c.matchs.forEach(function(m){ if(st[m.id]==="encours"){ var f=trnMin(m.fin); if(f!=null&&f>dep) dep=f; } });
    var g=trnReplanifier(c,figes,trnHeure(dep));
    trnSauver(eid,{matchs:g.matchs},true);
    return trnApresReplan(eid,codes,res).then(function(){
      showToast("Suite recalculée à partir de "+trnHeure(dep)+" : fin vers "+g.finReelle);
      if(g.hors) askAlert(g.hors+" match"+(g.hors>1?"s finissent":" finit")+" après "+c.fin+" (fin réelle : "+g.finReelle+").");
    });
  }).catch(function(err){ askAlert("Recalcul impossible ("+((err&&err.code)||"réseau")+")."); }).then(function(){ if(typeof apres==="function") apres(); });
}
// Passer une catégorie en UNE seule poule en cours de tournoi (ex. 2 poules, pas assez de matchs) :
// les matchs de poule déjà créés restent (mêmes identifiants, donc mêmes codes et mêmes scores), seuls
// les duels manquants sont ajoutés, et la phase finale est refaite pour une poule. Pur : testé.
function trnFusionnerPoulesCalc(c,cat,figeIds){
  var eq=c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===cat; });
  if(eq.length<2) return {erreur:"Il faut au moins 2 équipes dans cette catégorie."};
  var fig={}; (figeIds||[]).forEach(function(i){ fig[i]=1; });
  var deLaCat=c.matchs.filter(function(m){ return m.cat===cat; });
  if(deLaCat.some(function(m){ return m.phase!=="poule"&&fig[m.id]; })) return {erreur:"Un match de phase finale a déjà commencé : impossible de changer les poules."};
  var conf=Object.assign({},trnConfCat(c,cat),{nbPoules:1});
  var r=trnMatchsCat(cat,eq,conf);
  var finales=r.matchs.filter(function(m){ return m.phase!=="poule"; });
  var gardes=deLaCat.filter(function(m){ return m.phase==="poule"; }).map(function(m){ return Object.assign({},m,{poule:"A",label:"Poule"}); });
  var cle=function(a,b){ return [a,b].sort().join("~"); };
  var vus={}, kMax=0, tourMax=0, ids={};
  c.matchs.forEach(function(m){ ids[m.id]=1; });
  gardes.forEach(function(m){ vus[cle(m.a,m.b)]=1; var k=/P[A-Z](\d+)$/.exec(m.id); if(k) kMax=Math.max(kMax,parseInt(k[1],10)); tourMax=Math.max(tourMax,m.tour||0); });
  var rondes=[], nouveaux=[];
  for(var i=0;i<eq.length;i++) for(var j=i+1;j<eq.length;j++){
    var a=eq[i].id, b=eq[j].id; if(vus[cle(a,b)]) continue;
    var t=0; while(rondes[t]&&(rondes[t].indexOf(a)>=0||rondes[t].indexOf(b)>=0)) t++;
    (rondes[t]=rondes[t]||[]).push(a,b);
    var nid; do { nid=cat+"|PA"+(++kMax); } while(ids[nid]);
    ids[nid]=1;
    nouveaux.push({id:nid,cat:cat,phase:"poule",poule:"A",tour:tourMax+1+t,a:a,b:b,label:"Poule",duree:conf.duree});
  }
  var apres=(deLaCat.filter(function(m){ return m.apres; })[0]||{}).apres; if(apres) nouveaux.concat(finales).forEach(function(m){ m.apres=apres; });
  var matchs=c.matchs.filter(function(m){ return m.cat!==cat; }).concat(gardes,nouveaux,finales);
  return {matchs:matchs,poule:{nom:"A",equipes:eq.map(function(q){ return q.id; })},
    format:{nbPoules:1,suite:r.suite,petiteFinale:conf.petiteFinale,duree:conf.duree},suite:r.suite,avert:r.avert||[],
    ajoutes:nouveaux.length,gardes:gardes.length,joues:gardes.filter(function(m){ return fig[m.id]; }).length};
}
// Limite le nombre de matchs de poule par équipe (N) : on garde les matchs joués ou en cours, puis on remplit
// tour par tour les matchs prévus tant que les deux équipes ont moins de N matchs. Les autres sont retirés.
// Pur : testé. Les classements se font alors sur des nombres de matchs légèrement différents.
function trnLimiterCalc(c,cat,figeIds,N){
  N=parseInt(N,10); if(!(N>=1)) return {erreur:"Indiquez un nombre de matchs par équipe."};
  var fig={}; (figeIds||[]).forEach(function(i){ fig[i]=1; });
  var pm=c.matchs.filter(function(m){ return m.cat===cat&&m.phase==="poule"; });
  var nb={}, garde={}, retires=0;
  pm.forEach(function(m){ if(fig[m.id]){ garde[m.id]=1; nb[m.a]=(nb[m.a]||0)+1; nb[m.b]=(nb[m.b]||0)+1; } });
  pm.filter(function(m){ return !fig[m.id]; }).sort(function(x,y){ return (x.tour||0)-(y.tour||0); }).forEach(function(m){
    if((nb[m.a]||0)<N&&(nb[m.b]||0)<N){ garde[m.id]=1; nb[m.a]=(nb[m.a]||0)+1; nb[m.b]=(nb[m.b]||0)+1; } else retires++;
  });
  if(!retires) return {erreur:"Rien à retirer : aucune équipe n'a plus de "+N+" matchs prévus."};
  var matchs=c.matchs.filter(function(m){ return !(m.cat===cat&&m.phase==="poule"&&!garde[m.id]); });
  var vals=Object.keys(nb).map(function(k){ return nb[k]; });
  return {matchs:matchs,retires:retires,reste:pm.length-retires,min:Math.min.apply(null,vals),max:Math.max.apply(null,vals)};
}
// Remet les matchs de poule retirés (une seule poule) : mêmes duels que « Passer en une poule » (ajoute les paires manquantes).
function trnManquants(c,cat){
  var n=c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===cat; }).length, pm=c.matchs.filter(function(m){ return m.cat===cat&&m.phase==="poule"; }).length;
  return Math.max(0,n*(n-1)/2-pm);
}
function trnRemettre(eid,apres){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), pv=(e.trn&&e.trn.poules)||{};
  var cats=trnCatsDe(c.equipes).filter(function(k){ return (pv[k]||[]).length===1&&trnManquants(c,k)>0; });
  if(!cats.length) return askAlert("Aucun match retiré à remettre.");
  var cat=cats[0];
  trnListerCodes(eid).catch(function(){ return []; }).then(function(codes){
    var figes=codes.filter(function(x){ return x.statut&&x.statut!=="prevu"; }).map(function(x){ return x.matchId; });
    var r=trnFusionnerPoulesCalc(c,cat,figes);
    if(r.erreur) return askAlert(r.erreur);
    askConfirm(r.ajoutes+" matchs de poule sont remis (non joués). Les matchs joués ou en cours ne changent pas. La suite est replacée à partir de maintenant.",{title:"Remettre les matchs retirés",confirmText:"Remettre"}).then(function(ok){
      if(!ok) return;
      var formats=Object.assign({},(e.trn&&e.trn.formats)||{}); formats[cat]=r.format;
      trnSauver(eid,{matchs:r.matchs,formats:formats},true);
      trnRecalculerSuite(eid,apres);
    });
  });
}
function trnLimiter(eid,apres){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), cats=trnCatsDe(c.equipes).filter(function(k){ return c.matchs.some(function(m){ return m.cat===k&&m.phase==="poule"; }); });
  if(!cats.length) return askAlert("Générez d'abord le planning.");
  function lancer(cat){
    trnListerCodes(eid).catch(function(){ return []; }).then(function(codes){
      var figes=codes.filter(function(x){ return x.statut&&x.statut!=="prevu"; }).map(function(x){ return x.matchId; }), fig={}; figes.forEach(function(i){ fig[i]=1; });
      var nom={}; c.equipes.forEach(function(q){ nom[q.id]=q.nom; });
      var prevus=c.matchs.filter(function(m){ return m.cat===cat&&m.phase==="poule"&&!fig[m.id]; }).sort(function(a,b){ return (a.tour||0)-(b.tour||0); });
      if(!prevus.length) return askAlert("Tous les matchs de poule sont joués ou en cours.");
      var sh=gmSheet("Retirer des matchs"), coches={};
      var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
      t.textContent="Cochez les matchs à retirer (non joués). Ou tapez un maximum de matchs par équipe et appuyez sur « Proposer » : l'appli coche pour vous, vous pouvez corriger.";
      sh.body.appendChild(t);
      var l1=document.createElement("div"); l1.style.cssText="display:flex;gap:8px;margin-bottom:10px;align-items:center";
      var inp=document.createElement("input"); inp.type="number"; inp.min="1"; inp.value="6"; inp.style.cssText="width:70px;padding:10px;border-radius:10px;border:1px solid var(--bdr);font-size:16px";
      var info=document.createElement("div"); info.style.cssText="font-size:12.5px;font-weight:700;margin:6px 0";
      var lm=document.createElement("div"); lm.style.cssText="display:flex;gap:8px;align-items:center;margin-bottom:8px;font-size:12.5px";
      var minInp=document.createElement("input"); minInp.type="number"; minInp.min="0"; minInp.value="4"; minInp.style.cssText="width:70px;padding:8px;border-radius:10px;border:1px solid var(--bdr);font-size:16px"; minInp.oninput=function(){ maj(); };
      var lmt=document.createElement("span"); lmt.textContent="Minimum de matchs par équipe"; lm.appendChild(minInp); lm.appendChild(lmt);
      var detail=document.createElement("div"); detail.style.cssText="margin-bottom:8px";
      var liste=document.createElement("div"), boxes={};
      function maj(){
        var n=Object.keys(coches).filter(function(k){ return coches[k]; }).length, nb={};
        prevus.forEach(function(m){ if(!coches[m.id]){ nb[m.a]=(nb[m.a]||0)+1; nb[m.b]=(nb[m.b]||0)+1; } });
        c.matchs.forEach(function(m){ if(m.cat===cat&&m.phase==="poule"&&fig[m.id]){ nb[m.a]=(nb[m.a]||0)+1; nb[m.b]=(nb[m.b]||0)+1; } });
        var eqs=c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===cat; }), v=eqs.map(function(q){ return nb[q.id]||0; }), mn=parseInt(minInp.value,10)||0;
        info.textContent=n+" match"+(n>1?"s":"")+" retiré"+(n>1?"s":"")+(v.length?" · chaque équipe en joue entre "+Math.min.apply(null,v)+" et "+Math.max.apply(null,v):"");
        detail.innerHTML=eqs.map(function(q){ var k=nb[q.id]||0, bas=k<mn; return "<span style=\"display:inline-block;margin:2px 6px 2px 0;padding:3px 9px;border-radius:12px;font-size:12px;background:"+(bas?"rgba(192,57,43,.14)":"rgba(0,0,0,.06)")+";color:"+(bas?"var(--red)":"inherit")+"\" data-notr>"+authEsc(q.nom)+" : <b>"+k+"</b></span>"; }).join("");
        maj.bas=eqs.filter(function(q){ return (nb[q.id]||0)<mn; }).map(function(q){ return q.nom; });
      }
      prevus.forEach(function(m){
        var lab=document.createElement("label"); lab.style.cssText="display:flex;gap:10px;align-items:center;padding:8px 4px;border-bottom:1px solid var(--bdr);font-size:14px";
        var cb=document.createElement("input"); cb.type="checkbox"; boxes[m.id]=cb; cb.onchange=function(){ coches[m.id]=cb.checked; maj(); };
        var tx=document.createElement("span"); tx.setAttribute("data-notr",""); tx.textContent=(nom[m.a]||"?")+" vs "+(nom[m.b]||"?");
        lab.appendChild(cb); lab.appendChild(tx); liste.appendChild(lab);
      });
      var bp=gmBtn("Proposer","soft",function(){
        var r=trnLimiterCalc(c,cat,figes,inp.value);
        var gardes={}; if(!r.erreur) r.matchs.forEach(function(m){ gardes[m.id]=1; });
        prevus.forEach(function(m){ var x=!r.erreur&&!gardes[m.id]; coches[m.id]=x; boxes[m.id].checked=x; });
        if(r.erreur) showToast(r.erreur); maj();
      });
      l1.appendChild(inp); l1.appendChild(bp); sh.body.appendChild(l1); sh.body.appendChild(lm); sh.body.appendChild(info); sh.body.appendChild(detail); sh.body.appendChild(liste);
      var go=gmBtn("Retirer les matchs cochés","primary",function(){
        var ids=prevus.filter(function(m){ return coches[m.id]; }).map(function(m){ return m.id; });
        if(!ids.length) return showToast("Aucun match coché");
        if(maj.bas&&maj.bas.length) return showToast("Sous le minimum : "+maj.bas.join(", "));
        sh.modal.remove();
        var rm={}; ids.forEach(function(i){ rm[i]=1; });
        trnSauver(eid,{matchs:c.matchs.filter(function(m){ return !rm[m.id]; })},true);
        trnRecalculerSuite(eid,apres);
      });
      go.style.cssText+=";width:100%;margin-top:12px"; sh.body.appendChild(go); maj();
    });
  }
  if(cats.length===1) return lancer(cats[0]);
  var sh=gmSheet("Quelle catégorie ?");
  cats.forEach(function(k){ var b=gmBtn(k,"soft",function(){ sh.modal.remove(); lancer(k); }); b.setAttribute("data-notr",""); b.style.cssText+=";width:100%;margin-bottom:6px"; sh.body.appendChild(b); });
}
function trnFusionnerPoules(eid,apres){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), pv=(e.trn&&e.trn.poules)||{};
  var cats=trnCatsDe(c.equipes).filter(function(k){ return (pv[k]||[]).length>1; });
  if(!cats.length) return askAlert("Aucune catégorie n'a plusieurs poules.");
  function lancer(cat){
    trnListerCodes(eid).catch(function(){ return []; }).then(function(codes){
      var figes=codes.filter(function(x){ return x.statut&&x.statut!=="prevu"; }).map(function(x){ return x.matchId; });
      var r=trnFusionnerPoulesCalc(c,cat,figes);
      if(r.erreur) return askAlert(r.erreur);
      askConfirm(cat+" passe en une seule poule. Les "+r.gardes+" matchs de poule déjà prévus sont gardés ("+r.joues+" joués ou en cours, avec leurs scores et leurs codes). "+r.ajoutes+" matchs sont ajoutés pour que chacun rencontre tout le monde, puis la suite est replacée à partir de maintenant."+(r.avert.length?" "+r.avert.join(" "):""),{title:"Passer en une poule",confirmText:"Passer en une poule"}).then(function(ok){
        if(!ok) return;
        var poules=Object.assign({},pv); poules[cat]=[r.poule];
        var formats=Object.assign({},(e.trn&&e.trn.formats)||{}); formats[cat]=r.format;
        var cs=Object.assign({},(e.trn&&e.trn.cats)||{}); cs[cat]=Object.assign({},cs[cat],{nbPoules:1,suite:r.suite});
        trnSauver(eid,{matchs:r.matchs,poules:poules,formats:formats,cats:cs},true);
        trnRecalculerSuite(eid,apres);
      });
    });
  }
  if(cats.length===1) return lancer(cats[0]);
  var sh=gmSheet("Quelle catégorie ?");
  cats.forEach(function(k){ var b=gmBtn(k,"soft",function(){ sh.modal.remove(); lancer(k); }); b.setAttribute("data-notr",""); b.style.cssText+=";width:100%;margin-bottom:6px"; sh.body.appendChild(b); });
}
// ── Concours « 1 contre 1 » : un joueur par équipe, élimination directe ─────────────────────
// e.trn.duel = {nom, cid (créneau réservé du planning, ou ""), reps:{idÉquipe:{p:prénom, n:numéro}},
//   tours:[{bye:idÉquipe|"", matchs:[{a,b,sa,sb}]}]}. Nombre impair de joueurs : celui de l'équipe la mieux
// classée au tournoi (et qui n'a pas déjà été qualifié d'office) passe directement. Fonctions pures : testées.
function trnDuelNet(d){
  if(!d||typeof d!=="object") return null;
  var reps={}; Object.keys(d.reps||{}).slice(0,80).forEach(function(k){ var r=d.reps[k]||{}, p=String(r.p||"").trim().slice(0,30); if(p) reps[String(k).slice(0,40)]={p:p,n:String(r.n||"").trim().slice(0,4)}; });
  var sc=function(v){ v=parseInt(v,10); return isNaN(v)?null:Math.max(0,Math.min(99,v)); };
  var tours=(Array.isArray(d.tours)?d.tours:[]).slice(0,10).map(function(t){
    t=t||{}; return {g:t.g==="F"||t.g==="M"?t.g:"", bye:String(t.bye||"").slice(0,40), matchs:(Array.isArray(t.matchs)?t.matchs:[]).slice(0,40).map(function(m){ m=m||{}; return {a:String(m.a||"").slice(0,40),b:String(m.b||"").slice(0,40),sa:sc(m.sa),sb:sc(m.sb)}; })};
  });
  return {but:Math.max(1,Math.min(99,parseInt(d.but,10)||3)), nom:String(d.nom||"").trim().slice(0,40)||"1 contre 1", cid:String(d.cid||"").replace(/[^A-Za-z0-9_-]/g,"").slice(0,20), reps:reps, tours:tours};
}
function trnDuelGagnant(m){ if(!m||m.sa==null||m.sb==null||m.sa===m.sb) return ""; return m.sa>m.sb?m.a:m.b; }
// Tableaux du 1 contre 1 : un seul en tournoi classique, un filles et un garçons sur un 3x3 Series.
function trnDuelGroupes(d){ return ((d&&d.tours)||[]).map(function(t){ return t.g||""; }).filter(function(g,i,a){ return a.indexOf(g)===i; }); }
var TRN_DUEL_TITRE={F:"Filles",M:"Garçons","":"Autres"};
// État du dernier tour (d'un tableau g) : fini ? qui reste ? champion ?
function trnDuelEtat(d,g){
  var tours=((d&&d.tours)||[]).filter(function(t){ return g===undefined||(t.g||"")===g; }); if(!tours.length) return {tire:false,fini:false,restants:[],champion:""};
  var t=tours[tours.length-1], fini=t.matchs.every(function(m){ return !!trnDuelGagnant(m); });
  var restants=t.matchs.map(trnDuelGagnant).filter(Boolean); if(t.bye) restants.push(t.bye);
  return {tire:true,fini:fini,restants:restants,champion:(fini&&restants.length===1)?restants[0]:""};
}
// Tirage au sort d'un tour. rang : {idÉquipe: place au classement du tournoi (1 = meilleure)}, dejaBye : {idÉquipe:1}.
function trnDuelTirer(ids,rang,dejaBye,rnd){
  var l=ids.slice(), i, j, t;
  for(i=l.length-1;i>0;i--){ j=Math.floor(rnd()*(i+1)); t=l[i]; l[i]=l[j]; l[j]=t; }
  var bye="";
  if(l.length%2){
    var pool=l.filter(function(id){ return !(dejaBye&&dejaBye[id]); }); if(!pool.length) pool=l;
    pool=pool.slice().sort(function(a,b){ return ((rang&&rang[a])||999)-((rang&&rang[b])||999); });
    bye=pool[0]; l=l.filter(function(id){ return id!==bye; });
  }
  var matchs=[]; for(i=0;i+1<l.length;i+=2) matchs.push({a:l[i],b:l[i+1],sa:null,sb:null});
  return {matchs:matchs,bye:bye};
}
// Place de chaque équipe au classement du tournoi (poules d'abord, puis points et écart).
function trnDuelRangs(e,c,res){
  var out={}, rows=[];
  TRN_REGLE=c.points||null;
  var pv=trnPoulesVivantes(e,c);
  Object.keys(pv).forEach(function(cat){ (pv[cat]||[]).forEach(function(po){
    var ms=c.matchs.filter(function(m){ return m.cat===cat&&m.phase==="poule"&&m.poule===po.nom; });
    try{ trnClassement(po.equipes,ms,res||{},c.points).forEach(function(r){ rows.push(r); }); }catch(err){}
  }); });
  rows.sort(function(a,b){ return (a.rang||99)-(b.rang||99)||(b.pts||0)-(a.pts||0)||(b.diff||0)-(a.diff||0); });
  rows.forEach(function(r,i){ if(out[r.id]==null) out[r.id]=i+1; });
  return out;
}
function trnDuelPublic(e){
  var d=trnDuelNet((e.trn||{}).duel); if(!d||!d.tours.length) return null;
  return {nom:d.nom,reps:d.reps,tours:d.tours};
}
function trnDuelSauver(eid,d,rendre){
  trnSauver(eid,{duel:d},true);
  if(trnCfg(trnEvenement(eid)).publieLe) trnPublier(eid).catch(function(){});
  if(typeof rendre==="function") rendre();
}
function trnDuelLabel(c,d,id){ var q=c.equipes.filter(function(x){ return x.id===id; })[0], r=(d.reps||{})[id]||{}; return (r.p||"?")+(r.n?" n°"+r.n:"")+" · "+(q?q.nom:"?"); }
function trnDuelBloc(zone,eid,rendre){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), d=trnDuelNet((e.trn||{}).duel);
  if(!d) return;
  var card=gmCard(); card.style.margin="0 0 8px"; card.style.padding="10px 12px";
  var k=c.concours.filter(function(x){ return x.id===d.cid; })[0], nb=Object.keys(d.reps).length, groupes=trnDuelGroupes(d);
  var t=document.createElement("div"); t.style.cssText="font-size:14px;font-weight:800;color:var(--txt)"; t.textContent=d.nom; card.appendChild(t);
  var sub=document.createElement("div"); sub.style.cssText="font-size:12px;color:var(--txt2);margin:2px 0 8px";
  sub.textContent=(k?k.debut+" – "+trnConcoursFin(k)+" · "+trnConcoursTerrainsTxt(k)+" · ":"")+nb+" joueur"+(nb>1?"s":"")+" choisi"+(nb>1?"s":""); card.appendChild(sub);
  var hint=document.createElement("div"); hint.style.cssText="font-size:11.5px;color:var(--mut);margin:-4px 0 8px"; hint.textContent="Un joueur par équipe, élimination directe. Nombre impair : le joueur de l'équipe la mieux classée au tournoi passe directement."; card.appendChild(hint);
  var lb=document.createElement("label"); lb.style.cssText="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:var(--txt);margin:0 0 8px";
  var lt=document.createElement("span"); lt.textContent="Points pour gagner";
  var ib=document.createElement("input"); ib.type="number"; ib.inputMode="numeric"; ib.min="1"; ib.max="99"; ib.className="form-input"; ib.value=d.but; ib.style.cssText="width:76px;margin:0;text-align:center";
  ib.addEventListener("change",function(){ var d2=trnDuelNet((trnEvenement(eid).trn||{}).duel)||d; d2.but=Math.max(1,Math.min(99,parseInt(ib.value,10)||3)); trnDuelSauver(eid,d2,rendre); });
  lb.appendChild(lt); lb.appendChild(ib); card.appendChild(lb);
  groupes.forEach(function(g){
    var et=trnDuelEtat(d,g), dernier=-1;
    d.tours.forEach(function(tr,i){ if((tr.g||"")===g) dernier=i; });
    if(groupes.length>1) gmSection(card,TRN_DUEL_TITRE[g]);
    if(et.champion){ var ch=document.createElement("div"); ch.setAttribute("data-notr",""); ch.style.cssText="font-size:14px;font-weight:900;color:var(--grn);margin:0 0 8px"; ch.textContent="🏆 "+trnDuelLabel(c,d,et.champion); card.appendChild(ch); }
    var num=0;
    d.tours.forEach(function(tr,ti){
      if((tr.g||"")!==g) return; num++;
      var nbM=tr.matchs.length, titre=nbM===1&&!tr.bye?"Finale":(nbM===2&&!tr.bye?"Demi-finales":"Tour "+num);
      var h=document.createElement("div"); h.style.cssText="font-size:11px;font-weight:900;color:var(--mut);text-transform:uppercase;letter-spacing:.6px;margin:8px 0 3px"; h.textContent=titre; card.appendChild(h);
      tr.matchs.forEach(function(m,mi){
        var l=document.createElement("div"); l.style.cssText="display:flex;align-items:center;flex-wrap:wrap;gap:6px;padding:6px 0;border-bottom:1px solid var(--bdr);font-size:13px;font-weight:700;color:var(--txt)";
        var w=trnDuelGagnant(m), tx=document.createElement("span"); tx.setAttribute("data-notr",""); tx.style.cssText="flex:1;min-width:160px";
        tx.textContent=trnDuelLabel(c,d,m.a)+"  "+(m.sa==null?"vs":m.sa+" – "+m.sb)+"  "+trnDuelLabel(c,d,m.b)+(w?"  ✓ "+((d.reps[w]||{}).p||""):"");
        l.appendChild(tx);
        if(ti===dernier){
          if(m.sa==null) l.appendChild(gmBtn("📺 En direct","primary",function(){ trnDuelDirect(eid,ti,mi,rendre); }));
          l.appendChild(gmBtn(m.sa==null?"Score":"Corriger","soft",function(){ trnDuelScore(eid,ti,mi,rendre); }));
        }
        card.appendChild(l);
      });
      if(tr.bye){ var b=document.createElement("div"); b.setAttribute("data-notr",""); b.style.cssText="font-size:12.5px;color:var(--txt2);padding:6px 0"; b.textContent="Qualifié d'office : "+trnDuelLabel(c,d,tr.bye); card.appendChild(b); }
    });
    if(et.fini&&!et.champion) gmRow(card).appendChild(gmBtn("Tour suivant ▶","primary",function(){ trnDuelTour(eid,rendre,false,g); }));
  });
  var r=gmRow(card); r.style.marginTop="8px";
  var avecScore=d.tours.some(function(tr){ return tr.matchs.some(function(m){ return m.sa!=null; }); });
  if(!d.tours.length||!avecScore) r.appendChild(gmBtn("Choisir les joueurs","primary",function(){ trnDuelChoix(eid,rendre); }));
  if(!d.tours.length) r.appendChild(gmBtn("🎲 Tirer au sort","primary",function(){ trnDuelTour(eid,rendre,true); }));
  else if(!avecScore) r.appendChild(gmBtn("Refaire le tirage","soft",function(){ trnDuelTour(eid,rendre,true); }));
  if(k) r.appendChild(gmBtn("Créneau","soft",function(){ trnConcoursForm(eid,k,rendre); }));
  r.appendChild(gmBtn("Retirer","danger",function(){ askConfirm("Retirer le concours 1 contre 1 ?",{danger:true,confirmText:"Retirer"}).then(function(ok){
    if(!ok) return; var cc=trnCfg(trnEvenement(eid));
    if(d.cid){ trnSauver(eid,{duel:null,concours:trnConcoursNet(cc.concours.filter(function(x){ return x.id!==d.cid; }))},true); if(cc.publieLe) trnPublier(eid).catch(function(){}); rendre(); }
    else trnDuelSauver(eid,null,rendre);
  }); }));
  zone.appendChild(card);
}
function trnDuelCreer(eid,rendre){
  var s=gmSheet("Concours 1 contre 1");
  var a=document.createElement("div"); a.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  a.textContent="Facultatif : réservez un créneau sur le terrain 1, le planning des matchs s'organise autour. Laissez vide pour le gérer à part.";
  s.body.appendChild(a);
  var g1=document.createElement("div"); g1.className="form-group"; var l1=document.createElement("label"); l1.className="form-label"; l1.textContent="Heure de début"; var deb=document.createElement("input"); deb.type="time"; deb.className="form-input"; g1.appendChild(l1); g1.appendChild(deb); s.body.appendChild(g1);
  var g2=document.createElement("div"); g2.className="form-group"; var l2=document.createElement("label"); l2.className="form-label"; l2.textContent="Durée (minutes)"; var dur=document.createElement("input"); dur.type="number"; dur.className="form-input"; dur.value="30"; g2.appendChild(l2); g2.appendChild(dur); s.body.appendChild(g2);
  gmRow(s.body).appendChild(gmBtn("Créer","primary",function(){
    var h=deb.value, cid="";
    s.modal.remove();
    var c=trnCfg(trnEvenement(eid));
    if(h&&trnMin(h)!=null){
      cid="duel";
      trnSauver(eid,{duel:{nom:"1 contre 1",cid:cid,reps:{},tours:[]}},true);
      trnConcoursEcrire(eid,c.concours.filter(function(x){ return x.id!==cid; }).concat([{id:cid,nom:"Concours 1 contre 1",debut:h,duree:Math.max(5,parseInt(dur.value,10)||30),terrains:[1],res:[]}]),rendre);
    } else trnDuelSauver(eid,{nom:"1 contre 1",cid:"",reps:{},tours:[]},rendre);
  }));
}
// Choix du joueur de chaque équipe (liste des joueurs de l'équipe, ou un prénom tapé).
function trnDuelChoix(eid,rendre){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), d=trnDuelNet((e.trn||{}).duel); if(!d) return;
  var s=gmSheet("Qui joue le 1 contre 1 ?"), lignes=[];
  var a=document.createElement("div"); a.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:8px";
  a.textContent="Un joueur par équipe. Laissez « ne joue pas » pour une équipe sans représentant."; s.body.appendChild(a);
  trnCatsDe(c.equipes).forEach(function(cat){
    gmSection(s.body,cat);
    c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===cat; }).forEach(function(q){
      var box=document.createElement("div"); box.style.cssText="padding:8px 0;border-bottom:1px solid var(--bdr)";
      var nm=document.createElement("div"); nm.setAttribute("data-notr",""); nm.style.cssText="font-size:13.5px;font-weight:800;color:var(--txt);margin-bottom:4px"; nm.textContent=q.nom; box.appendChild(nm);
      var sel=document.createElement("select"); sel.className="form-input"; sel.style.marginBottom="4px";
      var cur=d.reps[q.id], opts=[["","— ne joue pas"]];
      (q.joueurs||[]).forEach(function(j,i){ if(j&&j.p) opts.push(["j"+i,j.p+(j.n?" (n°"+j.n+")":"")]); });
      opts.forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; sel.appendChild(op); });
      var lib=document.createElement("input"); lib.className="form-input"; lib.maxLength=30; lib.placeholder="ou taper un prénom";
      if(cur){ var idx=(q.joueurs||[]).findIndex(function(j){ return j&&j.p===cur.p; }); if(idx>=0) sel.value="j"+idx; else lib.value=cur.p; }
      box.appendChild(sel); box.appendChild(lib); s.body.appendChild(box);
      lignes.push({q:q,sel:sel,lib:lib});
    });
  });
  gmRow(s.body).appendChild(gmBtn("Enregistrer","primary",function(){
    var reps={};
    lignes.forEach(function(o){
      var txt=String(o.lib.value||"").trim(), v=o.sel.value;
      if(txt) reps[o.q.id]={p:txt.slice(0,30),n:""};
      else if(v){ var j=(o.q.joueurs||[])[parseInt(v.slice(1),10)]; if(j&&j.p) reps[o.q.id]={p:j.p,n:j.n||""}; }
    });
    s.modal.remove();
    var d2=trnDuelNet((trnEvenement(eid).trn||{}).duel)||d;
    d2.reps=reps;
    if(d2.tours.length){ d2.tours=[]; showToast("Joueurs changés : refaites le tirage"); }
    trnDuelSauver(eid,d2,rendre);
  }));
}
// Tirage du premier tour (refait si besoin) ou tour suivant avec les vainqueurs.
function trnDuelTour(eid,rendre,premier,g){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), d=trnDuelNet((e.trn||{}).duel); if(!d) return;
  function faire(res){
    var rang=trnDuelRangs(e,c,res), dejaBye={};
    d.tours.forEach(function(t){ if(t.bye) dejaBye[t.bye]=1; });
    if(premier){
      var ids=Object.keys(d.reps).filter(function(id){ return c.equipes.some(function(q){ return q.id===id; }); });
      if(ids.length<2) return askAlert("Choisissez au moins 2 joueurs.");
      // 3x3 Series : filles et garçons ne se rencontrent pas, chacun son vainqueur.
      var par={}, serie=typeof seriePublique==="function"&&!!seriePublique(e);
      ids.forEach(function(id){ var q=c.equipes.filter(function(x){ return x.id===id; })[0], k=serie?trnGenreCat(q.cat||""):""; k=k==="F"||k==="M"?k:""; (par[k]=par[k]||[]).push(id); });
      var groupes=["F","M",""].filter(function(k){ return par[k]; });
      if(!groupes.some(function(k){ return par[k].length>1; })) return askAlert("Choisissez au moins 2 filles ou 2 garçons.");
      d.tours=[];
      groupes.forEach(function(k){ if(par[k].length<2){ showToast("Un seul joueur dans le tableau « "+TRN_DUEL_TITRE[k]+" » : pas de duel"); return; } var t=trnDuelTirer(par[k],rang,{},Math.random); t.g=k; d.tours.push(t); });
    } else {
      var et=trnDuelEtat(d,g); if(!et.fini||et.champion) return;
      var tn=trnDuelTirer(et.restants,rang,dejaBye,Math.random); tn.g=g||""; d.tours.push(tn);
    }
    trnDuelSauver(eid,d,rendre);
  }
  var res={};
  (typeof trnListerCodes==="function"?trnListerCodes(eid).catch(function(){ return []; }):Promise.resolve([])).then(function(codes){
    codes.forEach(function(x){ res[x.matchId]={sa:x.sa,sb:x.sb,statut:x.statut,forfait:x.forfait||null}; });
    faire(res);
  });
}
function trnDuelScore(eid,ti,mi,rendre){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), d=trnDuelNet((e.trn||{}).duel); if(!d||!d.tours[ti]||!d.tours[ti].matchs[mi]) return;
  var m=d.tours[ti].matchs[mi], s=gmSheet("Score du 1 contre 1");
  var info=document.createElement("div"); info.setAttribute("data-notr",""); info.style.cssText="font-size:13px;font-weight:700;color:var(--txt);margin-bottom:10px"; info.textContent=trnDuelLabel(c,d,m.a)+"  /  "+trnDuelLabel(c,d,m.b); s.body.appendChild(info);
  function champ(titre,val){ var g=document.createElement("div"); g.className="form-group"; var l=document.createElement("label"); l.className="form-label"; l.setAttribute("data-notr",""); l.textContent=titre; var i=document.createElement("input"); i.type="number"; i.inputMode="numeric"; i.min="0"; i.max="99"; i.className="form-input"; i.value=val==null?"":val; g.appendChild(l); g.appendChild(i); s.body.appendChild(g); return i; }
  var ia=champ(((d.reps[m.a]||{}).p)||"A",m.sa), ib=champ(((d.reps[m.b]||{}).p)||"B",m.sb);
  gmRow(s.body).appendChild(gmBtn("Valider","primary",function(){
    var a=parseInt(ia.value,10), b=parseInt(ib.value,10);
    if(isNaN(a)||isNaN(b)) return askAlert("Tapez les deux scores.");
    if(a===b) return askAlert("Pas d'égalité : il faut un vainqueur.");
    if(Math.max(a,b)!==d.but) return askAlert("Le 1 contre 1 se gagne à "+d.but+" points.");
    d.tours[ti].matchs[mi].sa=Math.max(0,Math.min(99,a)); d.tours[ti].matchs[mi].sb=Math.max(0,Math.min(99,b));
    s.modal.remove(); trnDuelSauver(eid,d,rendre);
  }));
}
// Changer la catégorie d'une équipe (ex. une équipe mixte basculée en filles ou garçons quand il n'y a
// pas assez d'équipes mixtes). Le planning doit être refait : proposé tout de suite s'il existe.
function trnChangerCat(eid,qid,apres){
  var e=trnEvenement(eid); if(!e) return;
  var c=trnCfg(e), q=c.equipes.filter(function(x){ return x.id===qid; })[0]; if(!q) return;
  var base=trnCatBase(q.cat||""), s=gmSheet("Catégorie de « "+q.nom+" »");
  var choix=[trnCatAvecGenre(base,"F"),trnCatAvecGenre(base,"M"),base].concat(trnCatsDe(c.equipes)).concat(c.inscr.cats||[]).filter(function(x,i,a){ return x&&a.indexOf(x)===i; });
  var aide=document.createElement("div"); aide.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  aide.textContent="L'équipe change de catégorie, de poule et de couleur. Si le planning est déjà fait, il faut le générer de nouveau.";
  s.body.appendChild(aide);
  function poser(k){
    s.modal.remove(); if(k===q.cat) return;
    var eq=c.equipes.map(function(x){ return x.id===qid?Object.assign({},x,{cat:k}):x; });
    trnSauver(eid,{equipes:eq});
    if(q.code&&window.fbUpdateDoc&&!window.GM_DEMO) window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_equipes",q.code),{cat:k}).catch(function(){});
    showToast(q.nom+" → "+k);
    var c2=trnCfg(trnEvenement(eid));
    if(!c2.matchs.length){ if(c2.publieLe) trnPublier(eid).catch(function(){}); if(typeof apres==="function") apres(); return; }
    askConfirm("Générer de nouveau le planning maintenant ? Si le tournoi a commencé, les scores des matchs qui n'existent plus seront perdus.",{title:"Planning",confirmText:"Générer"}).then(function(ok){
      if(ok){ var g=trnGenerer(c2); trnSauver(eid,trnPlanMaj(eid,c2,g),true); showToast("Planning prêt : "+g.matchs.length+" matchs, fin vers "+g.finReelle); if(c2.publieLe) trnPublier(eid).catch(function(){}); }
      if(typeof apres==="function") apres();
    });
  }
  choix.forEach(function(k){
    var b=document.createElement("button"); b.type="button"; b.setAttribute("data-notr","");
    var g=trnGenreCat(k), coul=g?TRN_GENRE_COUL[g]:"var(--bdr)";
    b.style.cssText="display:flex;align-items:center;width:100%;text-align:left;padding:12px 14px;margin-bottom:6px;border-radius:12px;font-size:14px;font-weight:800;cursor:pointer;color:var(--txt);background:"+(k===q.cat?"color-mix(in srgb, var(--dkg) 10%, var(--card))":"var(--card)")+";border:1.5px solid "+(k===q.cat?"var(--dkg)":coul);
    b.innerHTML=trnGenrePoint(k)+authEsc(k)+(k===q.cat?' <span style="margin-left:auto;font-size:11px;color:var(--mut)">✓</span>':'');
    b.addEventListener("click",function(){ poser(k); });
    s.body.appendChild(b);
  });
  var autre=document.createElement("input"); autre.className="form-input"; autre.maxLength=20; autre.placeholder="";
  var g0=document.createElement("div"); g0.className="form-group"; var lb=document.createElement("label"); lb.className="form-label"; lb.textContent="Autre catégorie"; g0.appendChild(lb); g0.appendChild(autre); s.body.appendChild(g0);
  gmRow(s.body).appendChild(gmBtn("Valider","primary",function(){ var k=String(autre.value||"").trim().slice(0,20); if(!k) return askAlert("Tapez la catégorie."); poser(k); }));
}
// Renommer une équipe : la page publique et les codes de table de marque déjà créés suivent.
function trnRenommerEquipe(eid,qid,apres){
  var e=getEvents().find(function(z){ return z.id===eid; }); if(!e) return;
  var c=trnCfg(e), q=c.equipes.filter(function(x){ return x.id===qid; })[0]; if(!q) return;
  askPrompt("Nom de l'équipe",{defaultValue:q.nom,confirmText:"Renommer"}).then(function(v){
    var nom=String(v==null?"":v).trim().slice(0,40), ancien=q.nom;
    if(!nom||nom===ancien) return;
    if(trnEquipeExiste(c.equipes,nom,q.cat,qid)) return askAlert("« "+nom+" » est déjà dans le tournoi en "+q.cat+".");
    trnSauver(eid,{equipes:c.equipes.map(function(x){ return x.id===qid?Object.assign({},x,{nom:nom}):x; })});
    showToast("Équipe renommée");
    if(typeof apres==="function") apres();
    if(c.publieLe) trnPublier(eid).catch(function(){});
    if(c.matchs.length&&typeof trnListerCodes==="function"&&window.fbWriteBatch) trnListerCodes(eid).then(function(l){
      var bb=window.fbWriteBatch(), n=0;
      l.forEach(function(x){ var m={}; if(x.nomA===ancien) m.nomA=nom; if(x.nomB===ancien) m.nomB=nom; if(Object.keys(m).length){ bb.update(window.fbDoc(window.fbDb,"trn_matchs",x._code),m); n++; } });
      return n?bb.commit():null;
    }).catch(function(){});
  });
}
// Équipes qui jouent le premier match de la journée (ex. un club qui vient de loin et doit
// repartir tôt) : leur premier match est placé en tête, puis on regénère le planning.
function trnChoisirPremiers(eid,apres){
  var e=getEvents().find(function(z){ return z.id===eid; }); if(!e) return;
  var c=trnCfg(e), s=gmSheet("Qui joue en premier ?"), coches=[], deja={};
  c.premiers.forEach(function(id){ deja[id]=1; });
  var aide=document.createElement("div"); aide.style.cssText="font-size:12.5px;color:var(--mut);line-height:1.5;margin-bottom:8px";
  aide.textContent="Cochez les équipes qui doivent jouer dès le début. Leur premier match passe avant les autres, puis le planning est regénéré.";
  s.body.appendChild(aide);
  trnCatsDe(c.equipes).forEach(function(k){
    var t=document.createElement("div"); t.style.cssText="font-size:11px;font-weight:900;color:var(--mut);text-transform:uppercase;letter-spacing:.6px;margin:10px 0 2px"; t.textContent=k; s.body.appendChild(t);
    c.equipes.filter(function(q){ return (q.cat||"Sans catégorie")===k; }).forEach(function(q){
      var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--bdr);font-size:13.5px;font-weight:700;color:var(--txt);cursor:pointer";
      var x=document.createElement("input"); x.type="checkbox"; x.checked=!!deja[q.id]; x.style.cssText="width:18px;height:18px;accent-color:var(--dkg)";
      var n=document.createElement("span"); n.setAttribute("data-notr",""); n.textContent=q.nom+(q.club?" · "+q.club:"");
      l.appendChild(x); l.appendChild(n); s.body.appendChild(l); coches.push({x:x,id:q.id});
    });
  });
  var row=gmRow(s.body);
  row.appendChild(gmBtn("Enregistrer et regénérer","primary",function(){
    trnSauver(eid,{premiers:coches.filter(function(o){ return o.x.checked; }).map(function(o){ return o.id; })});
    s.modal.remove(); if(typeof apres==="function") apres();
  }));
}
function trnChoisirEquipesClub(eid,teams,apres){
  var s=gmSheet("Nos équipes"), coches=[], genres=[];
  teams.forEach(function(t){
    var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;padding:9px 0;border-bottom:1px solid var(--bdr);font-size:13.5px;font-weight:700;color:var(--txt);cursor:pointer";
    var x=document.createElement("input"); x.type="checkbox"; x.style.cssText="width:18px;height:18px;accent-color:var(--dkg)";
    l.appendChild(x); var nm=document.createElement("span"); nm.style.flex="1"; nm.textContent=(t.name||"Équipe")+(t.cat?" · "+t.cat:""); l.appendChild(nm); s.body.appendChild(l); coches.push({x:x,t:t});
    // Catégorie sans F ni M : le staff précise à l'ajout.
    var sg=null; if(!trnGenreCat(t.cat)){ sg=document.createElement("select"); sg.className="form-input"; sg.style.cssText="flex:0 0 112px"; sg.setAttribute("aria-label","Filles ou garçons"); [["","F ou M ?"],["F","Filles"],["M","Garçons"],["x","Mixte"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; sg.appendChild(op); }); sg.addEventListener("change",function(){ if(sg.value) x.checked=true; }); l.appendChild(sg); } genres.push(sg);
  });
  var row=gmRow(s.body);
  row.appendChild(gmBtn("Ajouter","primary",function(){
    var c=trnCfg(getEvents().find(function(z){ return z.id===eid; })), eq=c.equipes.slice();
    if(coches.some(function(o,i){ return o.x.checked&&genres[i]&&!genres[i].value; })) return askAlert("Précisez : filles, garçons ou mixte.");
    coches.forEach(function(o,i){ if(o.x.checked&&!trnEquipeExiste(eq,String(o.t.name||"Équipe").slice(0,40),genres[i]?trnCatAvecGenre(String(o.t.cat||"").slice(0,18)||"Sans catégorie",genres[i].value):String(o.t.cat||"").slice(0,20))) eq.push({id:"q"+Date.now().toString(36)+i,nom:String(o.t.name||"Équipe").slice(0,40),club:clubLabel(""),cat:(genres[i]?trnCatAvecGenre(String(o.t.cat||"").slice(0,18)||"Sans catégorie",genres[i].value):String(o.t.cat).slice(0,20)),source:"club",joueurs:(typeof trnJoueursClub==="function")?trnJoueursClub(o.t):[],joueursLe:Date.now()}); });
    trnSauver(eid,eq===c.equipes?{}:{equipes:eq}); s.modal.remove(); apres();
  }));
}
// Liste des matchs, groupés par horaire. Les équipes à venir (phases finales) sont écrites
// en clair (« 1er poule A », « Vainqueur demi-finale 1 ») tant qu'on ne les connaît pas.
// c.resultats / c.resolus (jour J) : scores et équipes qualifiées.
function trnListeHtml(c,matchs,publique){
  var labels={}; matchs.forEach(function(m){ labels[m.id]=m.label; });
  var res=c.resultats||{}, resolus=c.resolus||{};
  function nom(m,cote){ var id=(resolus[m.id]&&resolus[m.id][cote])||m[cote]; return id?trnNom(c,id):trnRefTxt(m[cote==="a"?"aRef":"bRef"],labels); }
  var box=document.createElement("div"), parH={};
  matchs.forEach(function(m){ (parH[m.debut]=parH[m.debut]||[]).push(m); });
  (c.concours||[]).forEach(function(k){ (parH[k.debut]=parH[k.debut]||[]).push({_k:k}); });
  Object.keys(parH).sort(function(a,b){ return trnMin(a)-trnMin(b); }).forEach(function(h){
    var g=document.createElement("div"); g.style.cssText="display:flex;gap:10px;align-items:flex-start;padding:8px 0;border-bottom:1px solid var(--bdr)";
    var hh=document.createElement("div"); hh.style.cssText="width:48px;flex-shrink:0;font-size:13px;font-weight:900;color:var(--dkg);font-variant-numeric:tabular-nums;padding-top:6px"; hh.textContent=h;
    var col=document.createElement("div"); col.style.cssText="flex:1;min-width:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:6px";
    parH[h].forEach(function(m){
      if(m._k){
        var dk=document.createElement("div"); dk.style.cssText="grid-column:1/-1;background:color-mix(in srgb, var(--dkg) 10%, var(--card));border:1px solid var(--bdr);border-left:4px solid var(--dkg);border-radius:10px;padding:7px 10px";
        dk.innerHTML='<div style="font-size:10.5px;font-weight:800;color:var(--mut);text-transform:uppercase;letter-spacing:.4px">Concours · '+authEsc(trnConcoursTerrainsTxt(m._k))+' · jusqu\'à '+authEsc(m._k.fin||trnConcoursFin(m._k))+'</div><div style="font-size:13px;font-weight:800;color:var(--txt);margin-top:2px">'+authEsc(m._k.nom)+'</div>';
        col.appendChild(dk); return;
      }
      var r=res[m.id], a=nom(m,"a"), b=nom(m,"b"), fini=r&&r.statut==="termine", enc=r&&r.statut==="encours";
      var ga=fini&&r.sa>r.sb, gb=fini&&r.sb>r.sa;
      var d=document.createElement("div");
      d.style.cssText="background:var(--card);border:1px solid "+(m.hors?"var(--red)":enc?"#d97706":"var(--bdr)")+";border-radius:10px;padding:7px 10px"+(m.phase==="finale"?";border-left:4px solid #b7791f":"");
      function ligne(n,sc,gagne){ return '<div style="display:flex;justify-content:space-between;gap:8px;font-size:13px;font-weight:'+(gagne?900:700)+';color:var(--txt)"><span style="min-width:0;overflow-wrap:anywhere">'+authEsc(n)+'</span>'+(r&&r.statut!=="prevu"?'<span style="font-variant-numeric:tabular-nums">'+authEsc(sc)+'</span>':'')+'</div>'; }
      d.innerHTML='<div style="font-size:10.5px;font-weight:800;color:var(--mut);text-transform:uppercase;letter-spacing:.4px">'+trnGenrePoint(m.cat)+authEsc(trnTerrainTxt(c.typesTerrains,m.terrain))+' · '+authEsc(m.cat)+' · '+authEsc(m.label)+
        (enc?' · <span style="color:#d97706">en cours</span>':fini?' · <span style="color:var(--grn)">terminé</span>':'')+(m.hors?' · <span style="color:var(--red)">après l\'heure de fin</span>':'')+'</div>'+
        (r&&r.statut!=="prevu"?ligne(a,r.sa,ga)+ligne(b,r.sb,gb)+(r.forfait?'<div style="font-size:11px;color:var(--red)">Forfait de '+authEsc(r.forfait==="a"?a:b)+'</div>':'')
          :'<div style="font-size:13px;font-weight:800;color:var(--txt);margin-top:2px">'+authEsc(a)+' <span style="color:var(--mut);font-weight:600">vs</span> '+authEsc(b)+'</div>');
      col.appendChild(d);
    });
    g.appendChild(hh); g.appendChild(col); box.appendChild(g);
  });
  return box;
}
// Tableau de classement d'une poule (J, G, P, pts, écart).
function trnClassementHtml(c,po,matchs){
  var ms=matchs.filter(function(m){ return m.phase==="poule"&&m.poule===po.nom; });
  var l=(typeof trnClassement==="function")?trnClassement(po.equipes,ms,c.resultats||{},c.points):po.equipes.map(function(id,i){ return {id:id,rang:i+1,j:0,g:0,p:0,pts:0,diff:0}; });
  var fini=ms.length&&ms.every(function(m){ var r=(c.resultats||{})[m.id]; return r&&r.statut==="termine"; });
  return '<div style="font-size:11px;font-weight:900;color:var(--mut);text-transform:uppercase;letter-spacing:.6px;margin-bottom:4px">Poule '+authEsc(po.nom)+(fini?' · terminée':'')+'</div>'+
    '<table style="width:100%;border-collapse:collapse;font-size:12.5px;color:var(--txt)"><thead><tr style="color:var(--mut);font-size:10px;text-transform:uppercase"><th style="text-align:left;padding:3px 2px">Équipe</th><th>J</th><th>G</th><th>P</th><th>+/-</th><th>Pts</th></tr></thead><tbody>'+
    l.map(function(x){ return '<tr style="border-top:1px solid var(--bdr)"><td style="padding:5px 2px;font-weight:800">'+x.rang+'. '+authEsc(trnNom(c,x.id))+(x.egal?'<sup title="Départagée à égalité de points">*</sup>':'')+'</td><td style="text-align:center">'+x.j+'</td><td style="text-align:center">'+x.g+'</td><td style="text-align:center">'+x.p+'</td><td style="text-align:center">'+(x.diff>0?"+":"")+x.diff+'</td><td style="text-align:center;font-weight:900">'+x.pts+'</td></tr>'; }).join("")+
    '</tbody></table>'+
    '<div style="font-size:11px;color:var(--mut);margin-top:6px;line-height:1.35">'+authEsc((typeof trnRegleTxt==="function")?trnRegleTxt(c.points):"")+(l.some(function(x){ return x.egal; })?' * Départagée à égalité de points.':'')+'</div>';
}

// ── Planning PDF (grille horaires × terrains, à afficher au gymnase) ──
function trnPdf(eid){
  if(typeof window.jspdf==="undefined") return askAlert("Chargement du générateur PDF, réessayez dans quelques secondes");
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var c=trnCfg(e); if(!c.matchs.length) return askAlert("Générez d'abord le planning.");
  var doc=new window.jspdf.jsPDF({orientation:"landscape"}), rgb=clubPdfRgb(), W=297, y=16;
  var labels={}; c.matchs.forEach(function(m){ labels[m.id]=m.label; });
  function nom(id,ref){ return id?trnNom(c,id):trnRefTxt(ref,labels); }
  function entete(){
    doc.setFont("helvetica","bold"); doc.setFontSize(15); doc.setTextColor.apply(doc,rgb);
    doc.text((e.titre||"Tournoi")+" - planning",12,y);
    doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(110,110,110);
    doc.text(clubLabel("")+(e.date?"  -  "+new Date(e.date+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}):"")+(e.lieu?"  -  "+e.lieu:""),12,y+6);
    y+=13;
  }
  entete();
  var T=c.terrains, xH=12, wH=16, wT=(W-24-wH)/T;
  function ligneTitre(){
    doc.setFillColor.apply(doc,rgb); doc.rect(xH,y-5,W-24,7,"F");
    doc.setFont("helvetica","bold"); doc.setFontSize(9); doc.setTextColor(255,255,255);
    doc.text("Heure",xH+2,y);
    for(var t=0;t<T;t++) doc.text(trnTerrainTxt(c.typesTerrains,t+1),xH+wH+t*wT+2,y);
    y+=5;
  }
  ligneTitre();
  var parH={}; c.matchs.forEach(function(m){ (parH[m.debut]=parH[m.debut]||[]).push(m); });
  var heures=Object.keys(parH).sort(function(a,b){ return trnMin(a)-trnMin(b); });
  var concK={}; (c.concours||[]).forEach(function(k){ concK["_c"+k.id]=k; heures.push("_c"+k.id); });
  if(c.pause) heures.push("_pause");
  function cleH(h){ return h==="_pause"?trnMin(c.pause.debut)-0.5:(concK[h]?trnMin(concK[h].debut)-0.4:trnMin(h)); }
  if(c.pause||heures.some(function(h){ return concK[h]; })) heures.sort(function(a,b){ return cleH(a)-cleH(b); });
  heures.forEach(function(h,i){
    if(y+13>204){ doc.addPage(); y=16; entete(); ligneTitre(); }
    if(h==="_pause"){
      doc.setFillColor(245,240,225); doc.rect(xH,y,W-24,7,"F");
      doc.setFont("helvetica","bold"); doc.setFontSize(9); doc.setTextColor(120,90,20);
      doc.text("Pause de "+c.pause.debut+" à "+c.pause.fin,xH+2,y+5); y+=8; return;
    }
    if(concK[h]){
      var kc=concK[h];
      doc.setFillColor.apply(doc,clubPdfTint(0.88)); doc.rect(xH,y,W-24,8,"F");
      doc.setFont("helvetica","bold"); doc.setFontSize(9.5); doc.setTextColor(20,20,20);
      doc.text(kc.debut,xH+2,y+5.5);
      doc.text("Concours : "+kc.nom+"  ("+kc.debut+" - "+(kc.fin||trnConcoursFin(kc))+", "+trnConcoursTerrainsTxt(kc)+")",xH+wH+2,y+5.5); y+=9; return;
    }
    var hRow=13;
    if(i%2===0){ doc.setFillColor.apply(doc,clubPdfTint(0.94)); doc.rect(xH,y,W-24,hRow,"F"); }
    doc.setFont("helvetica","bold"); doc.setFontSize(10); doc.setTextColor(20,20,20); doc.text(h,xH+2,y+8);
    parH[h].forEach(function(m){
      var x=xH+wH+(m.terrain-1)*wT+2, maxW=wT-4;
      doc.setFont("helvetica","normal"); doc.setFontSize(7.5); doc.setTextColor(110,110,110);
      doc.text(doc.splitTextToSize(m.cat+" - "+m.label,maxW)[0],x,y+4.5);
      doc.setFont("helvetica","bold"); doc.setFontSize(8.5); doc.setTextColor(20,20,20);
      doc.text(doc.splitTextToSize(nom(m.a,m.aRef),maxW)[0],x,y+8.3);
      doc.text(doc.splitTextToSize("- "+nom(m.b,m.bRef),maxW)[0],x,y+11.8);
    });
    y+=hRow;
  });
  doc.save(clubSlug()+"_tournoi_planning.pdf");
}

// ── Page publique (lien + QR, sans compte) ────────────────────────────
// Doublon d'équipe : même nom (sans accents, majuscules, espaces ni ponctuation) dans la même catégorie.
// Même clé que functions/trn-doublon.js.
function trnCleEquipe(nom,cat){
  var net=function(v){ return String(v==null?"":v).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(); };
  return (net(nom).replace(/[^\p{L}\p{N}]/gu,"")||net(nom).trim())+"|"+net(cat).replace(/\s+/g," ").trim();
}
function trnEquipeExiste(equipes,nom,cat,sauf){ var k=trnCleEquipe(nom,cat); return (equipes||[]).some(function(q){ return q.id!==sauf&&trnCleEquipe(q.nom,q.cat)===k; }); }
function trnPageId(eid){ return (window.CURRENT_CLUB_ID||"")+"__"+eid; }
function trnLien(eid){ var u=TRN_URL_BASE+encodeURIComponent(trnPageId(eid)); return typeof gmLienCourtSync==="function"?gmLienCourtSync(u):u; }
// Lien personnel d'une équipe : la page du tournoi s'ouvre directement sur SON planning (?eq=).
function trnLienEquipeBrut(eid,qid){ return TRN_URL_BASE+encodeURIComponent(trnPageId(eid))+"&eq="+encodeURIComponent(qid); }
function trnLienEquipe(eid,qid){ var u=trnLienEquipeBrut(eid,qid); return typeof gmLienCourtSync==="function"?gmLienCourtSync(u):u; }
function trnEquipePlanning(eid,qid){
  var e=getEvents().find(function(x){ return x.id===eid; })||{}, q=trnCfg(e).equipes.find(function(x){ return x.id===qid; }); if(!q) return;
  (typeof gmLienCourtPret==="function"?gmLienCourtPret([trnLienEquipeBrut(eid,qid)]):Promise.resolve()).then(function(){
    var url=trnLienEquipe(eid,qid), s=gmSheet("Planning de "+q.nom);
    var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
    t.textContent="Ce lien ouvre le planning, les scores et le classement de cette équipe, sans compte. Envoyez-le ou faites scanner le QR code.";
    var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
    var box=document.createElement("div"); box.style.cssText="background:var(--card);border:1.5px dashed var(--bdr);border-radius:var(--rs);padding:12px;font-size:12px;word-break:break-all;color:var(--txt);font-family:monospace"; box.textContent=url;
    s.body.appendChild(t); s.body.appendChild(qr); s.body.appendChild(box);
    if(typeof QRCode!=="undefined"){ try{ new QRCode(qr,{text:url,width:200,height:200,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(err){} } else qr.style.display="none";
    var txt=clubLabel()+" : planning de "+q.nom+" au "+(e.titre||"tournoi")+" : "+url, row=gmRow(s.body);
    row.appendChild(gmBtn("WhatsApp","primary",function(){ gmWhatsApp(txt,q.tel); }));
    if(q.tel) row.appendChild(gmBtn("SMS","soft",function(){ window.location.href=gmUrl("sms:"+String(q.tel).replace(/[^0-9+]/g,"")+"?&body="+encodeURIComponent(txt)); }));
    row.appendChild(gmBtn("Copier le lien","soft",function(){ copyToClipboard(url); }));
  });
}
// Poules publiées : seulement celles dont les équipes existent encore (une catégorie renommée laisse d'anciennes poules vides de sens).
function trnPoulesVivantes(e,c){
  var ids={}, out={}, src=(e.trn&&e.trn.poules)||{}; c.equipes.forEach(function(q){ ids[q.id]=1; });
  Object.keys(src).forEach(function(cat){ var l=(src[cat]||[]).filter(function(po){ return (po.equipes||[]).some(function(i){ return ids[i]; }); }); if(l.length) out[cat]=l; });
  return out;
}
function trnPublier(eid){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return Promise.reject({code:"introuvable"});
  var c=trnCfg(e), club=window.CURRENT_CLUB||{}, logosEq=null, serieIci=typeof serieIdDe==="function"?serieIdDe(e):"", pass=serieIci&&typeof seriePass==="function"?seriePass(serieDe(serieIci),e.id,getEvents()):null, prixCat=trnPrixPublies(pass?{}:c.inscr.prix,(c.inscr.cats||[]).slice(0,30),pass?pass.prix:trnFrais(c));
  var page={
    clubId:window.CURRENT_CLUB_ID, eventId:String(e.id), titre:String(e.titre||"Tournoi").slice(0,100), date:e.date||"", dateFin:e.dateFin||"",
    heure:e.heure||"", lieu:String(e.lieu||"").slice(0,120), adresse:String(e.adresse||"").slice(0,140), type:"tournoi",
    nom:club.name||"", logo:club.logo||null, couleur:club.couleur||null, couleur2:club.couleur2||null,
    terrains:c.terrains, typesTerrains:c.typesTerrains, plan:c.plan||null, pause:c.pause, equipes:c.equipes.map(function(q){ var lg=(typeof trnEquipeLogosPub==="function")?(logosEq||(logosEq=trnEquipeLogosPub(c.equipes))):{}; var o={id:q.id,nom:q.nom,club:q.club||"",cat:q.cat||"",joueurs:(q.joueurs||[]).map(function(j){ return {n:j.n||"",p:j.p||""}; })}; if(lg[q.id]) o.logo=lg[q.id]; return o; }),
    poules:trnPoulesVivantes(e,c), formats:(e.trn&&e.trn.formats)||{},
    jourJ:(typeof hasPremium!=='function'||hasPremium()), points:c.points, topMarqueurs:!!c.topMarqueurs, reglement:(function(t){ return typeof serieReglementPublie==="function"?serieReglementPublie(t,typeof seriePublique==="function"?seriePublique(e):null):t; })((typeof evtReglementTexte==="function")?evtReglementTexte(c.reglement,c.reglementImgs):String(c.reglement||"").slice(0,4000)), reglementImgs:(typeof evtReglementImgsNet==="function")?evtReglementImgsNet(c.reglementImgs):[], inscrOuvertes:!!c.inscr.ouvert, inscrLimite:(c.inscr.limite||""), inscrFinMs:(c.inscr.limite?new Date(c.inscr.limite+"T23:59:59").getTime()+1000:0), catsInscr:(c.inscr.cats||[]).slice(0,30), maxCat:trnMaxNet(typeof serieMaxCats==="function"?serieMaxCats(e,c.inscr.max,c.inscr.cats):c.inscr.max,c.inscr.cats||[]), liste:!!(typeof serieStopListe==="function"&&serieStopListe(e)), annees:!!c.inscr.annees||!!serieIci, ids:!!c.inscr.ids||!!serieIci, effectif:serieIci?(pass?pass.joueurs:TRN_EFFECTIF):0, passSerie:!!pass, passFinale:!!(pass&&pass.finale), inscrDebutMs:pass?pass.debutMs:0, serieId:serieIci, f3:!!c.f3, serie:(typeof seriePublique==="function")?seriePublique(e):null, image:!!c.inscr.image||!!serieIci, verrouMs:trnVerrouMs(e,c.inscr.verrouJours), fraisEquipe:pass?pass.prix:trnFrais(c), prixCat:prixCat, paiementEnLigne:!!c.inscr.enLigne&&Object.keys(prixCat).some(function(k){ return prixCat[k]>=1; }), infoPaiement:String(c.inscr.info||"").slice(0,300), lienPaiement:trnLienPaie(c.inscr.lien), absentes:((e.trn&&e.trn.absentes)||[]).slice(0,60), sponsors:(typeof trnSponsorsPub==="function")?trnSponsorsPub(c.sponsors):null, arriveeOn:!!(trnArriveeLimiteMs(e,c)&&(typeof hasPremium!=='function'||hasPremium())), arriveeLimiteMs:(typeof hasPremium!=='function'||hasPremium())?trnArriveeLimiteMs(e,c):0,
    concours:c.concours.map(function(k){ return {id:k.id,nom:k.nom,debut:k.debut,fin:trnConcoursFin(k),terrains:k.terrains,res:trnConcoursClassement(k.res)}; }),
    duel:trnDuelPublic(e),
    matchs:c.matchs.map(function(m){ var o={id:m.id,cat:m.cat,phase:m.phase,label:m.label,terrain:m.terrain,debut:m.debut,fin:m.fin,a:m.a||null,b:m.b||null}; if(m.poule) o.poule=m.poule; if(m.aRef) o.aRef=m.aRef; if(m.bRef) o.bRef=m.bRef; return o; }),
    majLe:Date.now()
  };
  // merge : les scores et classements (écrits par l'écran Jour J) sont conservés.
  return window.fbSetDoc(window.fbDoc(window.fbDb,"trn_pages",trnPageId(eid)),page,{merge:true}).then(function(){ trnSauver(eid,{publieLe:Date.now()},true); if(c.inscr.ouvert) trnAffichePublier(e).catch(function(){}); if(e.f3&&e.f3.serie&&typeof seriePagePublier==="function") seriePagePublier().catch(function(){}); });
}
function trnPartager(eid){ (typeof gmLienCourtPret==="function"?gmLienCourtPret([TRN_URL_BASE+encodeURIComponent(trnPageId(eid))]):Promise.resolve()).then(function(){ trnPartagerCorps(eid); }); }
function trnPartagerCorps(eid){
  var e=getEvents().find(function(x){ return x.id===eid; })||{}, url=trnLien(eid);
  var s=gmSheet("Planning en ligne");
  var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  t.textContent="Équipes, coachs et familles voient les poules, le planning, les scores et les classements sans compte"+((trnCfg(e).inscr||{}).ouvert?", et les clubs y inscrivent leur équipe":"")+". Affichez le QR code au gymnase. Après chaque modification du planning, rouvrez cette fenêtre pour mettre la page à jour.";
  var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
  var box=document.createElement("div"); box.style.cssText="background:var(--card);border:1.5px dashed var(--bdr);border-radius:var(--rs);padding:12px;font-size:12px;word-break:break-all;color:var(--txt);font-family:monospace";
  box.textContent=url;
  s.body.appendChild(t); s.body.appendChild(qr); s.body.appendChild(box);
  if(typeof QRCode!=="undefined"){ try{ new QRCode(qr,{text:url,width:200,height:200,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(err){} } else qr.style.display="none";
  var row=gmRow(s.body), txt=clubLabel()+" : "+(e.titre||"Tournoi")+". Poules et planning : "+url;
  row.appendChild(gmBtn("WhatsApp","primary",function(){ gmWhatsApp(txt); }));
  row.appendChild(gmBtn("Copier le lien","soft",function(){ copyToClipboard(url); }));
  if(trnCfg(e).equipes.length) gmRow(s.body).appendChild(gmBtn("PDF : un QR code par équipe","soft",function(){ trnEquipesQrPdf(eid); }));
}
// Lien du formulaire d'inscription des équipes (sans compte), distinct de la page poules/planning.
var TRN_INSCR_CATS_DEFAUT=["U9","U11 M","U11 F","U13 M","U13 F","U15 M","U15 F","U17 M","U17 F","U21 M","U21 F","Seniors M","Seniors F"];
// Anciennes listes par défaut (v1.41.0 et v1.41.1), remplacées par la liste complète actuelle.
var TRN_INSCR_CATS_ANCIENS=[["U9","U11","U13","U15","U17","Seniors"],["Baby","U7","U9","U11 M","U11 F","U13 M","U13 F","U15 M","U15 F","U17 M","U17 F","U21 M","U21 F","Seniors M","Seniors F"]];
function trnLienInscrire(eid){ var u="https://generalmanagerapp.fr/?trn="+encodeURIComponent(trnPageId(eid))+"&inscrire=1"; return typeof gmLienCourtSync==="function"?gmLienCourtSync(u):u; }
function trnLienInscription(eid,apres){ (typeof gmLienCourtPret==="function"?gmLienCourtPret(["https://generalmanagerapp.fr/?trn="+encodeURIComponent(trnPageId(eid))+"&inscrire=1"]):Promise.resolve()).then(function(){ trnLienInscriptionCorps(eid,apres); }); }
function trnLienInscriptionCorps(eid,apres){
  var e=getEvents().find(function(x){ return x.id===eid; })||{}, c=trnCfg(e);
  if(!c.inscr.ouvert){
    var s=gmSheet("Inscription des équipes");
    var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.5;margin-bottom:12px";
    t.textContent="Les inscriptions par lien sont fermées. Ouvrez-les pour obtenir le lien à partager : les clubs remplissent un formulaire, vous acceptez ou refusez chaque équipe. Vous pourrez régler les catégories et les frais dans « Journée et format ».";
    s.body.appendChild(t);
    gmRow(s.body).appendChild(gmBtn("Ouvrir les inscriptions","primary",function(){
      var cats=trnCatsDe(c.equipes); if(!cats.length) cats=TRN_INSCR_CATS_DEFAUT.slice();
      var ins=Object.assign({},c.inscr,{ouvert:true,cats:(c.inscr.cats&&c.inscr.cats.length)?c.inscr.cats:cats});
      trnSauver(eid,{inscr:ins});
      trnPublier(eid).then(function(){ s.modal.remove(); trnLienInscription(eid,apres); if(apres) apres(); }).catch(function(err){ askAlert("Publication impossible ("+((err&&err.code)||"réseau")+"). Réessayez."); });
    }));
    return;
  }
  trnPublier(eid).catch(function(){});
  var url=trnLienInscrire(eid);
  var s2=gmSheet("Lien d'inscription des équipes");
  var t2=document.createElement("div"); t2.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  var fr=trnFrais(c);
  t2.textContent="Partagez ce lien aux clubs : le formulaire s'ouvre directement, sans compte."+(fr?" Frais d'inscription affichés : "+evtPrix(fr)+" par équipe.":"")+" Vous recevez les demandes dans l'onglet Équipes.";
  var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
  var box=document.createElement("div"); box.style.cssText="background:var(--card);border:1.5px dashed var(--bdr);border-radius:var(--rs);padding:12px;font-size:12px;word-break:break-all;color:var(--txt);font-family:monospace";
  box.textContent=url;
  s2.body.appendChild(t2); s2.body.appendChild(qr); s2.body.appendChild(box);
  if(typeof QRCode!=="undefined"){ try{ new QRCode(qr,{text:url,width:200,height:200,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(err){} } else qr.style.display="none";
  var row=gmRow(s2.body), txt=clubLabel()+" : "+(e.titre||"Tournoi")+". Inscrivez votre équipe ici : "+url;
  row.appendChild(gmBtn("WhatsApp","primary",function(){ gmWhatsApp(txt); }));
  row.appendChild(gmBtn("Copier le lien","soft",function(){ copyToClipboard(url); }));
}
// Frais payés par une équipe : suivi « payée » (Premium, comme les autres événements) + ligne de compta.
function trnEquipePayee(eid,q,apres){
  var e=getEvents().find(function(x){ return x.id===eid; })||{}, c=trnCfg(e), montant=trnFrais(c);
  function enregistrer(paye,mode){
    var eq=trnCfg(getEvents().find(function(x){ return x.id===eid; })).equipes.map(function(z){
      if(z.id!==q.id) return z;
      var n=Object.assign({},z); if(paye){ n.paye=true; n.payeMode=mode; n.payeLe=new Date().toISOString().slice(0,10); n.payeMontant=montant; } else { delete n.paye; delete n.payeMode; delete n.payeLe; delete n.payeMontant; }
      return n;
    });
    trnSauver(eid,{equipes:eq});
    try{
      if(typeof evtPeutCompta==="function"&&evtPeutCompta()){
        var compta=getComptabilite(), ref="Tournoi équipe "+eid+"-"+q.id, i=compta.findIndex(function(x){ return x.reference===ref; });
        if(!paye){ if(i>=0){ compta.splice(i,1); saveComptabilite(compta); } }
        else if(montant>0){
          var l={date:new Date().toISOString().slice(0,10),montant:montant,type:"recette",categorie:"Événement",motif:(e.titre||"Tournoi")+" · inscription "+q.nom+(q.club?" ("+q.club+")":""),tiers:q.club||q.nom,moyen:mode,reference:ref};
          if(typeof hasPremium==="function"&&!hasPremium()&&i<0) l.horsPremium=true;
          if(i>=0) Object.assign(compta[i],l); else { l.id=Date.now().toString(); compta.push(l); }
          saveComptabilite(compta);
        }
      }
    }catch(err){}
    if(apres) apres();
  }
  if(q.paye){ askConfirm("Annuler le paiement de « "+q.nom+" » ?",{confirmText:"Annuler le paiement"}).then(function(ok){ if(ok) enregistrer(false); }); return; }
  var s=gmSheet("Paiement reçu · "+q.nom);
  var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);margin-bottom:10px"; t.textContent="Frais d'inscription : "+evtPrix(montant)+". Comment l'équipe a-t-elle payé ?"; s.body.appendChild(t);
  var r=gmRow(s.body);
  ["Espèces","Chèque","Virement","CB"].forEach(function(m){ r.appendChild(gmBtn(m,"soft",function(){ s.modal.remove(); enregistrer(true,m); })); });
}
// Secours sans App Check : sur certains iPhone le jeton reCAPTCHA n'arrive jamais et Firestore refuse
// tout (page bloquée sur « Chargement… »). La page passe alors par la fonction trnPublic (functions/index.js).
var TRN_SECOURS_URL="https://europe-west1-asmb-app.cloudfunctions.net/trnPublic";
function trnSecours(corps){
  return fetch(TRN_SECOURS_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(corps)})
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(d){ if(!r.ok){ var e=new Error(d.erreur||("http"+r.status)); e.code=d.erreur||""; throw e; } return d; }); });
}
// Une lecture Firestore qui ne répond pas dans le délai compte comme un échec.
function trnAvecDelai(pr,ms){ return Promise.race([pr,new Promise(function(_,ko){ setTimeout(function(){ ko(new Error("delai")); },ms); })]); }
function showTrnPublic(pid){
  pid=String(pid||"").replace(/[^a-z0-9_-]/gi,"").slice(0,140);
  if(typeof gmModePublic==="function") gmModePublic(true);
  stack=["trn"]; showScr("trn");
  var el=document.getElementById("trn-public-content"); if(!el) return;
  el.innerHTML='<div style="padding:40px 20px;text-align:center;color:var(--mut)">Chargement…</div>';
  var n=0;
  (function attendre(){
    if(!window.fbGetDoc||!window.fbDb){ if(n++<60){ setTimeout(attendre,100); return; } el.innerHTML=essaiErreur("Connexion impossible. Réessayez dans un instant."); return; }
    function afficher(p,liveSecours){
      window.CURRENT_CLUB_ID=p.clubId;
      window.CURRENT_CLUB={id:p.clubId,name:p.nom||"",logo:(typeof p.logo==="string"&&/^data:image\//.test(p.logo))?p.logo:null,couleur:p.couleur||null,couleur2:p.couleur2||null,liens:{}};
      if(typeof applyClubColor==="function") applyClubColor();
      try{ document.title=(p.titre||"Tournoi")+" · "+(p.nom||""); }catch(e){}
      if(p.type==="series3x3"&&typeof seriePageRendre==="function") return seriePageRendre(el,p);
      // Lien d'inscription d'un stop 3x3 Series : page dédiée avec les deux logos.
      try{ if(p.serie&&new URLSearchParams(location.search).has("inscrire")&&!new URLSearchParams(location.search).get("paie")&&typeof trnPageInscription==="function") return trnPageInscription(el,p); }catch(e){}
      trnRendrePublic(el,p,liveSecours);
      // Retour de HelloAsso après le paiement d'une inscription.
      try{ if(typeof trnRetourPaiement==="function"&&trnRetourPaiement()) return; }catch(e){}
      // Lien « Inscrire une équipe » de la page /tournoi : le formulaire s'ouvre directement.
      try{ if(new URLSearchParams(location.search).has("inscrire")&&trnInscrOuvertes(p)&&typeof trnInscrireEquipe==="function") trnInscrireEquipe(p); }catch(e){}
    }
    function secours(){
      trnSecours({action:"page",pid:pid}).then(function(r){ window.__trnSecours=true; afficher(r.page,r.live||[]); })
        .catch(function(e){ el.innerHTML=essaiErreur(e&&e.code==="absent"?"Ce tournoi n'existe pas ou n'est pas encore publié.":"Connexion impossible. Réessayez dans un instant."); });
    }
    trnAvecDelai(window.fbGetDoc(window.fbDoc(window.fbDb,"trn_pages",pid)),6500).then(function(snap){
      if(!snap.exists()){ el.innerHTML=essaiErreur("Ce tournoi n'existe pas ou n'est pas encore publié."); return; }
      afficher(snap.data(),null);
    }).catch(secours);
  })();
}
function trnRendrePublic(el,p,liveSecours){
  var cats=Object.keys(p.poules||{});
  if(!cats.length) cats=trnCatsDe(p.equipes||[]);
  var choix=cats[0]||"", ecoute=null, ecouteLive=null, live={};
  function liveDe(l){ live={}; (l||[]).forEach(function(x){ if(x&&x.matchId) live[x.matchId]=x; }); }
  if(liveSecours) liveDe(liveSecours);
  try{ var mem=localStorage.getItem("gm_trn_cat_"+p.eventId); if(mem&&cats.indexOf(mem)>=0) choix=mem; }catch(e){}
  // Scores : ceux recopiés par l'écran Jour J, complétés par les matchs clôturés
  // publiés par la table de marque (trn_live), qui font foi.
  function scores(){
    if(typeof TRN_REGLE!=="undefined") TRN_REGLE=p.points||null;
    var r=Object.assign({},p.resultats||{}), maj=Number(p.resultatsLe)||0;
    Object.keys(live).forEach(function(mid){ var l=live[mid]; r[mid]={sa:Number(l.sa)||0,sb:Number(l.sb)||0,statut:"termine",forfait:l.forfait||""}; maj=Math.max(maj,Number(l.le)||0); });
    var res=Object.assign({},p.resolus||{});
    try{
      if(typeof trnAppliquerAbsentes==="function"){ var ap=trnAppliquerAbsentes(p.matchs||[],p.poules||{},r,p.absentes||[]); r=ap.res; Object.assign(res,ap.resolus); }
      else if(typeof trnResoudre==="function") Object.assign(res,trnResoudre(p.matchs||[],p.poules||{},r));
    }catch(e){}
    return {r:r,resolus:res,maj:maj>1e12?maj:0};
  }
  function rendre(){
    var sc=scores();
    var c={equipes:p.equipes||[],terrains:p.terrains||1,typesTerrains:p.typesTerrains||[],resultats:sc.r,resolus:sc.resolus};
    el.innerHTML=evtEntete(p)+'<div style="padding:14px 16px 40px" id="trn-pub"></div>';
    var z=el.querySelector("#trn-pub");
    if(trnInscrOuvertes(p)&&(p.catsInscr||[]).length&&typeof trnInscrireEquipe==="function"){
      var bi=document.createElement("button"); bi.type="button"; bi.textContent="Inscrire une équipe";
      bi.style.cssText="width:100%;padding:14px;border-radius:var(--rx);border:none;background:var(--dkg);color:#fff;font-size:15px;font-weight:900;cursor:pointer;margin-bottom:"+(p.inscrLimite?"4":"12")+"px";
      bi.addEventListener("click",function(){ trnInscrireEquipe(p); }); z.appendChild(bi);
      if(p.inscrLimite){ var lm=document.createElement("div"); lm.style.cssText="font-size:12px;color:var(--mut);text-align:center;margin-bottom:12px"; lm.textContent="Inscriptions jusqu'au "+trnLimiteTxt(p.inscrLimite); z.appendChild(lm); }
    } else if(trnInscrAVenir(p)){
      var ov=document.createElement("div"); ov.style.cssText="font-size:13px;font-weight:700;color:var(--txt);text-align:center;margin-bottom:12px"; ov.textContent=trnOuvertureTxt(p); z.appendChild(ov);
    } else if(p.inscrOuvertes&&p.inscrFinMs){
      var cl=document.createElement("div"); cl.style.cssText="font-size:12.5px;color:var(--mut);text-align:center;margin-bottom:12px"; cl.textContent="Les inscriptions d'équipes sont closes depuis le "+trnLimiteTxt(p.inscrLimite)+"."; z.appendChild(cl);
    }
    if(!cats.length){ var v=document.createElement("div"); v.style.cssText="font-size:13px;color:var(--mut);text-align:center;padding:16px 0"; v.textContent="Les poules et le planning seront publiés ici."; z.appendChild(v); return; }
    var f=document.createElement("div"); f.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:10px";
    cats.forEach(function(k){ var bt=document.createElement("button"); bt.type="button"; bt.className="cat-filter"+(k===choix?" on":""); bt.textContent=k; bt.addEventListener("click",function(){ choix=k; try{ localStorage.setItem("gm_trn_cat_"+p.eventId,k); }catch(e){} rendre(); }); f.appendChild(bt); });
    z.appendChild(f);
    var ms=(p.matchs||[]).filter(function(m){ return m.cat===choix; });
    var poules=(p.poules||{})[choix]||[];
    if(poules.length){
      gmSection(z,Object.keys(c.resultats).length?"Classements":"Poules");
      var gg=document.createElement("div"); gg.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px";
      poules.forEach(function(po){ var card=gmCard(); card.style.margin="0"; card.style.padding="10px 12px"; card.innerHTML=trnClassementHtml(c,po,ms); gg.appendChild(card); });
      z.appendChild(gg);
    }
    gmSection(z,"Matchs",ms.length?"Du premier match à "+ms[0].debut+" au dernier vers "+ms[ms.length-1].fin+"."+(sc.maj?" Mis à jour à "+new Date(sc.maj).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"})+".":""):"");
    z.appendChild(trnListeHtml(c,ms,true));
    if(p.pause){ var pz=document.createElement("div"); pz.style.cssText="font-size:12px;color:var(--mut);margin-top:10px"; pz.textContent="Pause de "+p.pause.debut+" à "+p.pause.fin+"."; z.appendChild(pz); }
  }
  rendre();
  // Secours (sans App Check) : la page se met à jour toutes les 30 s par la fonction trnPublic.
  if(liveSecours){
    var minuteur=setInterval(function(){
      if(!document.body.contains(el)){ clearInterval(minuteur); return; }
      if(document.visibilityState==="hidden") return;
      trnSecours({action:"page",pid:p.clubId+"__"+p.eventId}).then(function(r){
        var y=window.scrollY; p=r.page; liveDe(r.live);
        cats=Object.keys(p.poules||{}); if(!cats.length) cats=trnCatsDe(p.equipes||[]);
        if(cats.indexOf(choix)<0) choix=cats[0]||"";
        rendre(); window.scrollTo(0,y);
      }).catch(function(){});
    },30000);
    return;
  }
  // En direct : la page se redessine à chaque score (sans recharger).
  if(window.fbOnSnapshot&&!ecoute){
    try{
      ecoute=window.fbOnSnapshot(window.fbDoc(window.fbDb,"trn_pages",p.clubId+"__"+p.eventId),function(snap){
        if(!snap.exists()) return;
        var y=window.scrollY; p=snap.data();
        cats=Object.keys(p.poules||{}); if(!cats.length) cats=trnCatsDe(p.equipes||[]);
        if(cats.indexOf(choix)<0) choix=cats[0]||"";
        rendre(); window.scrollTo(0,y);
      },function(){});
    }catch(e){}
  }
  if(window.fbOnSnapshot&&window.fbQuery&&!ecouteLive){
    try{
      ecouteLive=window.fbOnSnapshot(window.fbQuery(window.fbCollection(window.fbDb,"trn_live"),window.fbWhere("clubId","==",String(p.clubId)),window.fbWhere("eventId","==",String(p.eventId))),function(snap){
        var y=window.scrollY; live={};
        snap.forEach(function(d){ var x=d.data(); if(x&&x.matchId) live[x.matchId]=x; });
        rendre(); window.scrollTo(0,y);
      },function(){});
    }catch(e){}
  }
}
