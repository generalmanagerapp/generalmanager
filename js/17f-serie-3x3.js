/* ===== 17f-serie-3x3.js — 3x3 Series (ASMB seulement) et équipes de saison =====
 * « 3x3 Series » est un nom propre (trois-trois Series) : à l'écran on écrit « 3x3 Series », jamais « la série ».
 * Réservé au club d'origine (serieDispo) : les autres clubs ont le tournoi 3x3 classique. Bloqué aussi dans firestore.rules.
 * clubs/{club}/series3x3/{id} = {id, nom, niveau ("" | "U18" | "U21" | "Senior"), saison, bareme, recompense, entreeMax,
 *   stops:[{id, nom, date (facultative), eventId}], equipes:[{id, nom, club, genre ("F" | "M"), entree: idStop}], resultats:{idStop:{le, rangs:{idEquipe: place (0 = présente sans place)}}}}
 *   resultats[stop].marq = [{eq, n, p (prénom seul), pts, m}]. Lu par tout le club, écrit par le staff. JAMAIS de téléphone, de nom de famille ni de licence ici.
 * clubs/{club}/equipes3x3/{id} = {id, nom, niveau, joueurs:[ids, 4 à 7]} : effectif de saison du club.
 * Le calcul est pur : testé dans tests/metier/serie-3x3.test.js. Écran : js/17g-pole-3x3.js. */
var SERIE_CLE="asmb_series3x3", EQ3_CLE="asmb_equipes3x3";
var SERIE_BAREME={part:1,p1:10,p2:7,p3:5,p4:3,manque:0,cv:2,cf:1};
// Les deux concours d'un stop (spécialité de 3x3 Series) : un joueur par équipe, points à l'équipe du vainqueur (cv) et du finaliste (cf).
var SERIE_CONCOURS=[["tir","Concours à 3 points"],["duel","1 contre 1"]];
// 3x3 Series : club d'origine seulement (la démo ne le montre qu'avec ?serie=1).
function serieDispo(){ return window.GM_DEMO?window.GM_DEMO_SERIE===true:window.CURRENT_CLUB_ID===(typeof BOOTSTRAP_CLUB_ID!=="undefined"?BOOTSTRAP_CLUB_ID:"asmb"); }
var SERIE_PLACES=8; // équipes par catégorie à un stop, tant que le club n'a pas réglé un autre nombre
// Ce tournoi est un stop avec places limitées et liste d'attente ?
function serieStopListe(e){ return !!(serieDispo()&&e&&seriePublique(e)); }
function serieMaxCats(e,max,cats){
  if(!serieStopListe(e)) return max||{};
  var o=Object.assign({},max||{}); (cats||[]).forEach(function(k){ if(!(parseInt(o[k],10)>=1)) o[k]=SERIE_PLACES; });
  return o;
}
var F3_ROSTER_MIN=4, F3_ROSTER_MAX=7, F3_CONVOQUES=4;

function serieLire(cle){ try{ var a=JSON.parse(localStorage.getItem(cle)||"[]"); return Array.isArray(a)?a:[]; }catch(e){ return []; } }
function getSeries3(){ if(!serieDispo()) return []; var ev=typeof getEvents==="function"?getEvents():[]; return serieLire(SERIE_CLE).map(function(s){ return serieOrdonner(s,ev); }); }
// Stops classés par date (sans date : à la fin) ; les noms par défaut « Stop n » suivent l'ordre.
function serieTrier(stops,events){
  var l=(stops||[]).map(function(x,i){ return {x:Object.assign({},x),d:serieStopDate(x,events)||"9999",i:i}; }).sort(function(a,b){ return a.d.localeCompare(b.d)||a.i-b.i; }).map(function(o){ return o.x; });
  l.forEach(function(x,i){ if(/^Stop \d+$/.test(x.nom||"")) x.nom="Stop "+(i+1); });
  return l;
}
// Série remise dans l'ordre. Les équipes présentes depuis le premier stop le restent, et « nouvelles équipes jusqu'à » vise le même stop.
// o = {premier, entree} : premier stop et dernier stop d'entrée AVANT le classement (déduits de la série sinon).
function serieOrdonner(s,events,o){
  var av=s.stops||[]; if(!av.length) return s; o=o||{};
  var premier=o.premier||av[0].id, m=parseInt(s.entreeMax,10)||0, lim=o.entree!==undefined?o.entree:(m&&av[m-1]?av[m-1].id:"");
  var stops=serieTrier(av,events), tete=stops[0].id, k=stops.findIndex(function(x){ return x.id===lim; });
  return Object.assign({},s,{stops:stops,entreeMax:k<0?0:k+1,equipes:(s.equipes||[]).map(function(q){ return q.entree===premier&&premier!==tete?Object.assign({},q,{entree:tete}):q; })});
}
function saveSeries3(a){ if(!serieDispo()) return; localStorage.setItem(SERIE_CLE,JSON.stringify(a)); fsWriteCollection("series3x3",a); }
function getEquipes3(){ return serieLire(EQ3_CLE); }
function saveEquipes3(a){ localStorage.setItem(EQ3_CLE,JSON.stringify(a)); fsWriteCollection("equipes3x3",a); }
function serieDe(id){ return getSeries3().filter(function(s){ return s.id===id; })[0]||null; }
// Enregistre une série modifiée (ou nouvelle) sans toucher aux autres.
function serieSauver(s){ var l=getSeries3(), i=l.findIndex(function(x){ return x.id===s.id; }); if(i<0) l.push(s); else l[i]=s; saveSeries3(l); return s; }

// Prix de base d'un stop (15 € tant que le club n'a rien réglé) et finale : le dernier stop, réservé aux 8 premiers.
var SERIE_FRAIS=15, SERIE_FINALE=8;
function serieFrais(s){ var n=s&&s.frais!=null?Number(s.frais):SERIE_FRAIS; return isFinite(n)?Math.max(0,Math.min(1000,Math.round(n*100)/100)):SERIE_FRAIS; }
function serieFinaleNb(s){ return s&&s.finale!==0&&(s.stops||[]).length>1?SERIE_FINALE:0; }
function serieFinaleId(s){ return serieFinaleNb(s)?s.stops[s.stops.length-1].id:""; }
// ── Un seul paiement pour tous les stops restants (s.pass) ──
// Le prix et le nombre de joueurs d'une NOUVELLE équipe dépendent du stop où elle arrive ; une équipe déjà acceptée
// à un stop précédent ne repaie pas (contrôlé par la fonction trnPublic). La finale est gratuite.
var SERIE_PASS_PRIX=[100,70,40,20];
function serieStopPrix(st,i){ var n=st&&st.prix!=null&&st.prix!==""?Number(st.prix):SERIE_PASS_PRIX[Math.min(i,SERIE_PASS_PRIX.length-1)]; return isFinite(n)?Math.max(0,Math.min(1000,Math.round(n*100)/100)):0; }
function serieStopJoueurs(st,i){ var n=Number(st&&st.joueurs); return n===4||n===7?n:(i===3?4:7); }
// Inscriptions d'un stop : ouvertes le lendemain du stop précédent.
function serieStopDebutMs(s,i,events){
  var d=i>0?serieStopDate(s.stops[i-1],events):""; if(!/^\d{4}-\d{2}-\d{2}$/.test(d)) return 0;
  var x=new Date(d+"T00:00:00"); x.setDate(x.getDate()+1); return x.getTime();
}
// null = la série n'est pas à paiement unique, ou ce tournoi n'est pas un de ses stops.
function seriePass(s,eventId,events){
  if(!s||!s.pass) return null;
  var i=(s.stops||[]).findIndex(function(x){ return x.eventId===eventId; }); if(i<0) return null;
  var st=s.stops[i], fin=serieFinaleId(s)===st.id;
  return {prix:fin?0:serieStopPrix(st,i), joueurs:fin?7:serieStopJoueurs(st,i), finale:fin, debutMs:serieStopDebutMs(s,i,events)};
}
// Classement qui qualifie pour la finale : tous les stops sauf la finale. q = dans les 8 (égalité à la 8e place : tous).
function serieQualif(s,genre){
  var f=serieFinaleId(s); if(!f) return [];
  var R=Object.assign({},s.resultats||{}); delete R[f];
  return serieClassement(Object.assign({},s,{resultats:R}),genre).map(function(x){ return {id:x.id,nom:x.nom,rang:x.rang,total:x.total,q:x.total>0&&x.rang<=serieFinaleNb(s)}; });
}
// Demande d'inscription à la finale : {q, rang} de l'équipe (nom et genre), null si ce tournoi n'est pas une finale.
function serieQualifEquipe(eid,nom,cat){
  var s=getSeries3().filter(function(x){ var f=serieFinaleId(x); return f&&(x.stops||[]).some(function(st){ return st.id===f&&st.eventId===eid; }); })[0]; if(!s) return null;
  if(!Object.keys(s.resultats||{}).some(function(k){ return k!==serieFinaleId(s); })) return null;
  var g=trnGenreCat(cat||""), k=serieNomCle(nom), l=serieQualif(s,g==="F"||g==="M"?g:undefined), x=l.filter(function(q){ return serieNomCle(q.nom)===k; })[0];
  return x?{q:x.q,rang:x.rang}:{q:false,rang:0};
}
// ── Meilleurs marqueurs de la saison ──
// Points des joueurs à un stop, d'après les feuilles de la table de marque. trn = {equipes:[{id, nom, cat, joueurs:[{n, p}]}],
// matchs:[{id}], cote:(match,"a"|"b") → id d'équipe, feuilles:{idMatch:{a:{numéro:{p}}, b:{…}}}}.
// Seules les équipes présentes au classement du stop (rangs) comptent. → [{eq, n, p (prénom seul), pts, m}]
function serieMarqueursStop(s,rangs,trn){
  var out=[];
  ((trn&&trn.equipes)||[]).forEach(function(t){
    var g=trnGenreCat(t.cat||""), q=(s.equipes||[]).filter(function(z){ return Object.prototype.hasOwnProperty.call(rangs||{},z.id)&&serieNomCle(z.nom)===serieNomCle(t.nom)&&(!g||!serieGenre(z)||serieGenre(z)===g); })[0];
    if(!q) return;
    var tot={};
    (trn.matchs||[]).forEach(function(m){
      var f=(trn.feuilles||{})[m.id]; if(!f) return;
      var c=trn.cote(m,"a")===t.id?"a":trn.cote(m,"b")===t.id?"b":""; if(!c) return;
      Object.keys(f[c]||{}).forEach(function(n){ if(n==="?") return; var x=tot[n]||(tot[n]={pts:0,m:0}); x.pts+=Math.max(0,Number(f[c][n].p)||0); x.m++; });
    });
    Object.keys(tot).forEach(function(n){
      if(!tot[n].pts) return;
      var j=(t.joueurs||[]).filter(function(y){ return String(y.n)===n; })[0];
      out.push({eq:q.id,n:String(n).slice(0,3),p:String((j&&j.p)||"").slice(0,20),pts:tot[n].pts,m:tot[n].m});
    });
  });
  return out.slice(0,200);
}
// Cumul sur tous les stops validés : [{p, n, eq (nom d'équipe), pts, m}], le meilleur total d'abord.
function serieMarqueurs(s,genre){
  var eqs={}; (s.equipes||[]).forEach(function(q){ eqs[q.id]=q; });
  var t={};
  (s.stops||[]).forEach(function(st){
    var r=(s.resultats||{})[st.id];
    ((r&&r.marq)||[]).forEach(function(x){
      var q=eqs[x.eq]; if(!q||(genre!==undefined&&serieGenre(q)!==genre)) return;
      // Même joueur d'un stop à l'autre : même équipe et même prénom (le numéro peut changer).
      var k=x.eq+"|"+(serieNomCle(x.p)||"n"+x.n), o=t[k]||(t[k]={p:x.p||"",n:x.n||"",eq:q.nom,pts:0,m:0});
      o.pts+=Number(x.pts)||0; o.m+=Number(x.m)||0; o.n=x.n||o.n;
    });
  });
  return Object.keys(t).map(function(k){ return t[k]; }).sort(function(a,b){ return b.pts-a.pts||a.m-b.m||String(a.p).localeCompare(String(b.p)); });
}
function serieMarqueursHtml(l){
  if(!l||!l.length) return "";
  return '<div style="background:var(--card);border:1px solid var(--bdr);border-radius:16px;padding:4px 12px;margin-bottom:12px;color:var(--txt)">'+l.slice(0,10).map(function(x,i){
    return '<div style="display:flex;gap:10px;align-items:center;padding:8px 0;'+(i?"border-top:1px solid var(--bdr)":"")+'"><b style="flex:0 0 24px;text-align:center">'+(i+1)+'</b><span style="flex:1;min-width:0;overflow-wrap:anywhere" data-notr><b>'+authEsc(x.p||"n°"+x.n)+'</b> <span style="color:var(--mut)">· '+authEsc(x.eq)+'</span></span><span style="text-align:right;white-space:nowrap" data-notr><b>'+(parseInt(x.pts,10)||0)+' pts</b><div style="font-size:11px;color:var(--mut)">'+(parseInt(x.m,10)||0)+' match'+(x.m>1?"s":"")+'</div></span></div>';
  }).join("")+'</div>';
}
// ── Partenaires : ceux saisis sur les tournois des stops (« Journée et format »), sans doublon ──
function serieSponsors(s,events,stopId){
  var l=[], vus={};
  var stops=(s.stops||[]).slice().sort(function(a,b){ return (b.id===stopId?1:0)-(a.id===stopId?1:0); });
  for(var i=0;i<stops.length;i++){
    var e=(events||[]).filter(function(z){ return z.id===stops[i].eventId; })[0], sp=e&&e.trn&&e.trn.sponsors;
    if(sp&&sp.on===true&&Array.isArray(sp.items)) sp.items.forEach(function(x){
      var nom=String((x&&x.nom)||"").trim().slice(0,40), logo=String((x&&x.logo)||""), k=serieNomCle(nom)||logo.slice(-60);
      if(!/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(logo)||logo.length>60000) logo="";
      if((!nom&&!logo)||vus[k]) return; vus[k]=1; l.push({nom:nom,logo:logo});
    });
    // Image d'un stop : ses partenaires à lui, s'il en a.
    if(stopId&&i===0&&stops[0].id===stopId&&l.length) break;
  }
  return l.slice(0,8);
}
// Barème choisi par le club : entiers de 0 à 100.
function serieBareme(b){
  b=b||{}; var o={};
  // Barème d'avant la 4e place : l'ancien réglage de base passe au nouveau, un barème choisi garde ses points (4e = 0).
  if(b.p3!=null&&b.p4==null) b=Number(b.p1)===10&&Number(b.p2)===5&&Number(b.p3)===3?{part:b.part,manque:b.manque}:Object.assign({},b,{p4:0});
  Object.keys(SERIE_BAREME).forEach(function(k){ var v=parseInt(b[k],10); o[k]=isNaN(v)?SERIE_BAREME[k]:Math.max(0,Math.min(100,v)); });
  return o;
}
function serieBaremeTxt(b){ b=serieBareme(b); return [["Participation",b.part],["1er",b.p1],["2e",b.p2],["3e",b.p3],["4e",b.p4],["Stop manqué",b.manque],["Vainqueur d'un concours",b.cv],["Finaliste",b.cf]]; }
function serieRangStop(s,stopId){ return (s.stops||[]).findIndex(function(x){ return x.id===stopId; }); }
// Une équipe peut-elle encore entrer à ce stop ? entreeMax = dernier stop d'entrée (1, 2…), 0 = toujours.
function serieEntreeOuverte(s,stopId){ var i=serieRangStop(s,stopId), m=parseInt(s.entreeMax,10)||0; return i>=0&&(!m||i<m); }
// Points d'une place : participation + place (cumulés). rang 0 = présente sans place ; null = absente.
function seriePoints(b,rang){ b=serieBareme(b); if(rang==null) return b.manque; return b.part+(rang===1?b.p1:rang===2?b.p2:rang===3?b.p3:rang===4?b.p4:0); }
// Points de concours d'une équipe à un stop. r.concours = {tir:{F:{v,f},M:{v,f}}, duel:{…}} (identifiants d'équipes).
function serieBonus(b,r,id){
  b=serieBareme(b); var n=0;
  Object.keys((r&&r.concours)||{}).forEach(function(k){ Object.keys(r.concours[k]||{}).forEach(function(g){ var x=r.concours[k][g]||{}; if(x.v===id) n+=b.cv; else if(x.f===id) n+=b.cf; }); });
  return n;
}
// Vainqueur et finaliste de chaque concours, par catégorie fille / garçon, lus dans le tournoi (cartes « Concours ») :
// {tir:{F:{v,f}, M:{v,f}}, duel:{…}, egalite:["F"…]} en noms d'équipes. g = "" quand la catégorie ne précise pas.
function serieConcoursTournoi(e){
  var t=(e&&e.trn)||{}, noms={}, genre={}, out={};
  (t.equipes||[]).forEach(function(q){ noms[q.id]=q.nom; var g=trnGenreCat(q.cat||""); g=g==="F"||g==="M"?g:""; genre[q.id]=g; genre[q.nom]=g; });
  var poser=function(k,g,v,f){ if(!v) return; out[k]=out[k]||{}; out[k][g]={v:v,f:f||""}; };
  var tir=(t.concours||[]).filter(function(k){ return /3\s*(pts?|points)/i.test(k.nom||""); })[0];
  if(tir){ var par={};
    (tir.res||[]).filter(function(x){ return x.s!=null&&x.s!==""; }).slice().sort(function(a,b){ return b.s-a.s; }).forEach(function(x){ var g=genre[x.eq]||""; (par[g]=par[g]||[]).push(x); });
    Object.keys(par).forEach(function(g){ var l=par[g], nom=function(x){ return x?noms[x.eq]||x.eq||"":""; };
      // Finale jouée : elle seule donne le vainqueur et le finaliste.
      var fin=l.filter(function(x){ return x.f!=null; });
      if(fin.length){
        fin.sort(trnConcoursCmp);
        if(fin.length<2||!trnConcoursCmp(fin[0],fin[1])){ (out.egalite=out.egalite||[]).push(g); return; }
        poser("tir",g,nom(fin[0]),nom(fin[1])); return;
      }
      // Égalité en tête ou pour la 2e place : on ne devine pas, le club départage (un point de plus).
      if((l[1]&&Number(l[0].s)===Number(l[1].s))||(l[2]&&Number(l[1].s)===Number(l[2].s))){ (out.egalite=out.egalite||[]).push(g); return; }
      poser("tir",g,nom(l[0]),nom(l[1])); }); }
  var tours=(t.duel&&t.duel.tours)||[];
  tours.map(function(x){ return x.g||""; }).filter(function(g,i,a){ return a.indexOf(g)===i; }).forEach(function(g){
    var l=tours.filter(function(x){ return (x.g||"")===g; }), fin=l[l.length-1];
    if(!fin||fin.bye||(fin.matchs||[]).length!==1) return; var m=fin.matchs[0];
    if(m.sa==null||m.sb==null||m.sa===m.sb) return;
    var a=m.sa>m.sb?m.a:m.b, b=m.sa>m.sb?m.b:m.a;
    poser("duel",g||genre[a]||"",noms[a],noms[b]);
  });
  return out;
}
// Classement général : [{id, nom, club, total, rang, victoires, detail:[{stop, pts, place, etat:"joue"|"manque"|"avant"|"avenir"}]}].
// Une équipe arrivée en cours de série n'a ni point ni pénalité pour les stops déjà passés.
// genre = "F" | "M" : un classement pour les filles, un pour les garçons ; "" : les équipes pas encore précisées ; absent : toutes.
function serieClassement(s,genre){
  var stops=s.stops||[], R=s.resultats||{};
  var l=(s.equipes||[]).filter(function(q){ return genre===undefined||serieGenre(q)===genre; }).map(function(q){
    var entree=Math.max(0,serieRangStop(s,q.entree));
    // Un stop antérieur ajouté après coup où l'équipe a joué : ses points comptent.
    (s.stops||[]).some(function(st,i){ var r=(s.resultats||{})[st.id]; if(i<entree&&r&&Object.prototype.hasOwnProperty.call(r.rangs||{},q.id)){ entree=i; return true; } return false; });
    var o={id:q.id,nom:q.nom,club:q.club||"",total:0,places:[0,0,0,0],detail:[]};
    stops.forEach(function(st,i){
      var r=R[st.id]; if(!r||!r.rangs){ o.detail.push({stop:st.id,pts:null,place:null,etat:"avenir"}); return; }
      if(i<entree){ o.detail.push({stop:st.id,pts:null,place:null,etat:"avant"}); return; }
      var pr=Object.prototype.hasOwnProperty.call(r.rangs,q.id), rg=pr?Number(r.rangs[q.id])||0:null, p=seriePoints(s.bareme,rg)+(pr?serieBonus(s.bareme,r,q.id):0);
      o.total+=p; if(rg>=1&&rg<=4) o.places[rg-1]++;
      o.detail.push({stop:st.id,pts:p,place:rg,etat:pr?"joue":"manque"});
    });
    return o;
  });
  function cmp(a,b){ return b.total-a.total||b.places[0]-a.places[0]||b.places[1]-a.places[1]||b.places[2]-a.places[2]||b.places[3]-a.places[3]; }
  l.sort(function(a,b){ return cmp(a,b)||String(a.nom).localeCompare(String(b.nom)); });
  l.forEach(function(x,i){ x.rang=i&&cmp(l[i-1],x)===0?l[i-1].rang:i+1; });
  return l;
}
function serieGenre(q){ return q&&(q.genre==="F"||q.genre==="M")?q.genre:""; }
var SERIE_GENRES=[["F","Filles"],["M","Garçons"],["","À préciser (fille ou garçon)"]];
// Classements à afficher : Filles, Garçons, puis les équipes à préciser (seulement s'il y en a).
function serieClassements(s){ return SERIE_GENRES.map(function(g){ return {g:g[0],titre:g[1],l:serieClassement(s,g[0])}; }).filter(function(x){ return x.l.length; }); }
function serieFinie(s){ return (s.stops||[]).length>0&&s.stops.every(function(x){ return !!((s.resultats||{})[x.id]); }); }
function serieNomCle(n){ return String(n||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,""); }
// Catégorie du tournoi qui correspond au niveau de la série (« U18 » → « U18 M »), sinon celle où jouent le plus d'équipes de la série.
function serieCatDuStop(s,equipes){
  var cats=[]; (equipes||[]).forEach(function(q){ if(q.cat&&cats.indexOf(q.cat)<0) cats.push(q.cat); });
  if(!cats.length) return "";
  var noms={}; (s.equipes||[]).forEach(function(q){ noms[serieNomCle(q.nom)]=1; });
  var note=function(c){ return equipes.filter(function(q){ return q.cat===c&&noms[serieNomCle(q.nom)]; }).length*10+(s.niveau&&serieNomCle(c).indexOf(serieNomCle(s.niveau))===0?5:0); };
  return cats.slice().sort(function(a,b){ return note(b)-note(a); })[0];
}
// Catégorie du tournoi qui compte, une par genre : [{g:"F"|"M"|"", cats:[possibles], cat}]. g "" = le tournoi ne précise pas.
// deja = choix déjà enregistré sur le stop ({F, M, x}).
function serieCatsDuStop(s,equipes,deja){
  var cats=[]; (equipes||[]).forEach(function(q){ if(q.cat&&cats.indexOf(q.cat)<0) cats.push(q.cat); });
  var gr=["F","M"].map(function(g){ return {g:g,cats:cats.filter(function(c){ return trnGenreCat(c)===g; })}; }).filter(function(x){ return x.cats.length; });
  if(!gr.length&&cats.length) gr=[{g:"",cats:cats}];
  return gr.map(function(x){
    var d=deja&&deja[x.g||"x"], eq=equipes.filter(function(q){ return x.cats.indexOf(q.cat)>=0; });
    var se=Object.assign({},s,{equipes:(s.equipes||[]).filter(function(q){ return !x.g||!serieGenre(q)||serieGenre(q)===x.g; })});
    return {g:x.g,cats:x.cats,cat:d&&x.cats.indexOf(d)>=0?d:serieCatDuStop(se,eq)};
  });
}
// Proposition de résultats d'un stop : podium du tournoi rapproché des équipes de la série (par le nom et le genre).
// podium = [{rang, id}] (trnPodium), equipes = équipes du tournoi, absentes = ids, cat = une catégorie ou une liste.
// → {lignes:[{id, nom, genre, place: 1.. | 0 présente | null absente}], nouvelles:[{nom, club, genre, place}]}
function serieProposer(s,stopId,equipes,podium,absentes,cat){
  var i=serieRangStop(s,stopId), rg={}, abs={}; (podium||[]).forEach(function(p){ rg[p.id]=p.rang; }); (absentes||[]).forEach(function(x){ abs[x]=1; });
  var cats=[].concat(cat||[]).filter(Boolean), venues=(equipes||[]).filter(function(q){ return (!cats.length||cats.indexOf(q.cat)>=0)&&!abs[q.id]; }), pris={};
  var meme=function(v,q){ var g=trnGenreCat(v.cat); return serieNomCle(v.nom)===serieNomCle(q.nom)&&(!g||!serieGenre(q)||g===serieGenre(q)); };
  var lignes=(s.equipes||[]).filter(function(q){ return Math.max(0,serieRangStop(s,q.entree))<=i||venues.some(function(v){ return meme(v,q); }); }).map(function(q){
    var v=venues.filter(function(x){ return !pris[x.id]&&meme(x,q); })[0]; if(v) pris[v.id]=1;
    return {id:q.id,nom:q.nom,genre:serieGenre(q)||(v?trnGenreCat(v.cat):""),cat:v?v.cat||"":"",place:v?(rg[v.id]||0):null};
  });
  return {lignes:lignes,nouvelles:venues.filter(function(q){ return !pris[q.id]; }).map(function(q){ return {nom:q.nom,club:q.club||"",genre:trnGenreCat(q.cat),cat:q.cat||"",place:rg[q.id]||0}; })};
}
// Deux équipes à la même place, de 1 à 4 : refusé.
function serieDoublons(places){ var v={}, d=[]; (places||[]).forEach(function(p){ if(p>=1&&p<=4){ if(v[p]&&d.indexOf(p)<0) d.push(p); v[p]=1; } }); return d; }
// Date d'un stop : celle de l'événement s'il existe (il peut être déplacé dans le planning), sinon celle notée, sinon "".
function serieStopDate(st,events){ var e=st.eventId&&(events||[]).filter(function(x){ return x.id===st.eventId; })[0]; return e?e.date||"":st.date||""; }

// La Series vue comme un événement par l'éditeur d'affiche (js/14d) : dates et stops relus à chaque ouverture.
function serieAfficheEvt(id){
  var s=serieDe(id); if(!s) return null;
  var ev=getEvents(), auj=gmJourIso(), lieux=[], prochain="";
  var stops=(s.stops||[]).map(function(x){
    var e=x.eventId&&ev.filter(function(z){ return z.id===x.eventId; })[0];
    if(e){
      var l=[e.lieu||"",e.adresse||""].filter(Boolean).join("\n"); if(l&&lieux.indexOf(l)<0) lieux.push(l);
      if(!prochain&&e.date>=auj&&e.trn&&e.trn.inscr&&e.trn.inscr.ouvert) prochain=e.id;
    }
    return {n:x.nom,d:serieStopDate(x,ev)};
  });
  var dates=stops.map(function(x){ return x.d; }).filter(Boolean).sort();
  return {id:"serie:"+s.id,serieId:s.id,type:"serie3x3",titre:s.nom,date:dates[0]||"",datesListe:dates,stops:stops,
    lieu:lieux.length===1?lieux[0]:"",prochainId:prochain,affiche:s.affiche||null};
}
function serieAfficheSauver(id,a){
  var s=serieDe(id); if(!s||JSON.stringify(s.affiche||null)===JSON.stringify(a)) return;
  s.affiche=a; serieSauver(s);
}
// Durée des matchs réglée pour le tournoi (« Format » de chaque catégorie), pour le règlement : « 10 » ou « 8 à 10 ».
function serieDureeTxt(e){
  var cats=((e&&e.trn)||{}).cats||{}, d=Object.keys(cats).map(function(k){ return parseInt((cats[k]||{}).duree,10)||0; }).filter(function(x){ return x>0; }).sort(function(a,b){ return a-b; });
  return !d.length?"10":d[0]===d[d.length-1]?String(d[0]):d[0]+" à "+d[d.length-1];
}
// Résumé public (page du tournoi) : classement, stops et durée des matchs seulement.
function serieIdDe(e){
  if(!e||!serieDispo()) return ""; if(e.f3&&e.f3.serie) return String(e.f3.serie);
  var s=getSeries3().filter(function(x){ return (x.stops||[]).some(function(st){ return st.eventId===e.id; }); })[0]; return s?String(s.id):"";
}
function seriePublique(e){
  if(!e) return null; var id=e.f3&&e.f3.serie, s=id?serieDe(id):getSeries3().filter(function(x){ return (x.stops||[]).some(function(st){ return st.eventId===e.id; }); })[0]; if(!s) return null;
  var ev=getEvents();
  return {nom:String(s.nom||"3x3 Series").slice(0,60),niveau:String(s.niveau||""),recompense:String(s.recompense||"").slice(0,140),bareme:serieBareme(s.bareme),entree:parseInt(s.entreeMax,10)||0,duree:serieDureeTxt(e),duelBut:parseInt(((e.trn||{}).duel||{}).but,10)||3,finale:serieFinaleNb(s),
    stops:(s.stops||[]).slice(0,20).map(function(x){ return {n:String(x.nom||"").slice(0,40),d:serieStopDate(x,ev),ici:x.eventId===e.id}; }),
    l:[].concat.apply([],serieClassements(s).map(function(c){ return c.l.slice(0,40).map(function(x){ return {g:c.g,r:x.rang,n:String(x.nom||"").slice(0,40),t:x.total,p:x.detail.map(function(d){ return d.etat==="joue"?String(d.pts):d.etat==="manque"?"abs":d.etat==="avant"?"-":""; })}; }); }))};
}
// Après un changement (résultats, équipe, barème) : toutes les pages publiques des stops sont remises à jour.
function serieRepublier(s){
  if(window.GM_DEMO||typeof trnPublier!=="function") return Promise.resolve();
  if(typeof seriePagePublier==="function") seriePagePublier().catch(function(){});
  var ev=getEvents(), l=(s.stops||[]).map(function(x){ return ev.filter(function(e){ return e.id===x.eventId; })[0]; }).filter(function(e){ return e&&e.trn&&e.trn.publieLe; });
  return Promise.all(l.map(function(e){ return trnPublier(e.id).catch(function(){}); }));
}

// ── Relance : les équipes déjà venues qui ne sont pas encore inscrites au stop ──
// inscrites = équipes du tournoi du stop + demandes reçues. Pour la finale : seulement les qualifiées.
// Le numéro vient de l'inscription la plus récente à un stop précédent (l'événement, jamais la série).
function serieARelancer(s,stopId,events,inscrites){
  var cle=function(nom,g){ return serieNomCle(nom)+"|"+(g||""); }, genre=function(q){ var g=trnGenreCat(q.cat||""); return g==="F"||g==="M"?g:""; };
  var deja={}; (inscrites||[]).forEach(function(q){ var g=genre(q); if(g) deja[cle(q.nom,g)]=1; else { deja[cle(q.nom,"F")]=1; deja[cle(q.nom,"M")]=1; deja[cle(q.nom,"")]=1; } });
  var finale=serieFinaleId(s)===stopId, ok={};
  if(finale) SERIE_GENRES.forEach(function(g){ serieQualif(s,g[0]).forEach(function(q){ if(q.q) ok[q.id]=1; }); });
  var rang=serieRangStop(s,stopId), avant=(s.stops||[]).filter(function(x,i){ return i<rang; }).reverse();
  return serieClassement(s).filter(function(x){ return x.detail.some(function(d){ return d.etat==="joue"; })&&(!finale||ok[x.id]); }).map(function(x){
    var eq=(s.equipes||[]).filter(function(q){ return q.id===x.id; })[0]||{}, g=serieGenre(eq), tel="", contact="";
    if(deja[cle(x.nom,g)]) return null;
    avant.some(function(st){
      var e=(events||[]).filter(function(z){ return z.id===st.eventId; })[0];
      var q=((e&&e.trn&&e.trn.equipes)||[]).filter(function(z){ return z.tel&&serieNomCle(z.nom)===serieNomCle(x.nom)&&(!g||!genre(z)||genre(z)===g); })[0];
      if(q){ tel=q.tel; contact=q.contact||""; }
      return !!q;
    });
    return {id:x.id,nom:x.nom,genre:g,tel:tel,contact:contact,finale:finale};
  }).filter(Boolean).sort(function(a,b){ return String(a.nom).localeCompare(String(b.nom)); });
}
