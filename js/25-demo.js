/* ===== 25-demo.js — Mode démo (lien « Voir la démo » du site : ?demo) =====
   L'appli s'ouvre sur un faux club « Club Démo », sans compte, en dirigeant, coach ou parent
   (?demo=coach / ?demo=parent / ?demo=joueur, ou le menu du bandeau ; sert aussi à Jarvis, tests/jarvis).
   Saison fictive complète (septembre → juin) datée par rapport à aujourd'hui, effacée et recréée
   chaque jour : rien de ce que le visiteur saisit ne dure plus d'une journée. Tout reste sur
   l'appareil : les fonctions Firestore sont remplacées par des versions vides (lecture = rien,
   écriture = rien d'envoyé), fsWriteCollection ne fait rien (GM_DEMO). Chaque visiteur a sa
   propre démo, il peut tout modifier sans gêner personne. Les données fictives (équipes,
   joueurs, licences, planning, comptabilité, sponsors, buvette) portent « Démo ».
   Le mode tient dans l'onglet (sessionStorage gm_demo) ; « Quitter la démo » vide les données
   locales et revient à l'écran de connexion. Le club actif « demo » fait purger ces données
   au prochain vrai club (setActiveClub). Lancé par initAuthGate (js/18-auth.js). */
var GM_DEMO=false;

// Profil joué dans la démo : dirigeant (par défaut), coach ou parent (?demo=coach, ?demo=parent,
// ou le menu du bandeau). Coach = U13 Filles (Démo) ; parent = une famille de cette équipe.
var DEMO_PROFILS={dirigeant:"Dirigeant",coach:"Coach",parent:"Parent",joueur:"Joueur (enfant)",benevole:"Bénévole"};
// Ouverts par ?demo=secretaire (essais, Jarvis), pas dans le menu du bandeau : comptes « Bureau » avec un titre.
var DEMO_BUREAU={secretaire:["Nadia","Secrétaire Démo"],tresorier:["Karim","Trésorier Démo"]};
function demoProfil(){
  var p="";
  try{ p=new URLSearchParams(location.search).get("demo")||sessionStorage.getItem("gm_demo_profil")||""; }catch(e){}
  return DEMO_PROFILS[p]||DEMO_BUREAU[p]?p:"dirigeant";
}
function demoChangerProfil(p){
  if(!DEMO_PROFILS[p]&&!DEMO_BUREAU[p]) return;
  try{ sessionStorage.setItem("gm_demo_profil",p); }catch(e){}
  location.reload();
}

function demoDemande(){
  try{ return new URLSearchParams(location.search).has("demo")||sessionStorage.getItem("gm_demo")==="1"; }catch(e){ return false; }
}

function demoStubsFirestore(){
  // Références factices : la démo ne dépend pas du chargement de Firebase.
  window.fbDb=window.fbDb||{demo:true};
  window.fbCollection=function(){ var a=[].slice.call(arguments,1); return {path:a.join("/"),id:a[a.length-1]}; };
  window.fbDoc=function(){ var a=[].slice.call(arguments,1); return {path:a.join("/"),id:a[a.length-1]}; };
  // Petite base en mémoire (inscrits et pages des événements de la démo, puis ce que le visiteur
  // ajoute) : lue par fbGetDoc / fbGetDocs, oubliée à la fermeture de l'onglet.
  if(!window.GM_DEMO_DB){ try{ window.GM_DEMO_DB=JSON.parse(localStorage.getItem("gm_demo_db")||"{}")||{}; }catch(e){ window.GM_DEMO_DB={}; } }
  var DB=window.GM_DEMO_DB;
  var coll=function(p){ return DB[p]||(DB[p]={}); };
  var ts=function(v){ return v&&typeof v==="number"?{toMillis:function(){ return v; },toDate:function(){ return new Date(v); },seconds:Math.floor(v/1000)}:v; };
  var lire=function(d){ var o={}; Object.keys(d||{}).forEach(function(k){ o[k]=(k==="at"||k==="ts")?ts(d[k]):d[k]; }); return o; };
  var num=function(v){ return v&&v.toMillis?v.toMillis():(v instanceof Date?+v:v); };
  // Écoutes en direct (fbOnSnapshot) : prévenues à chaque écriture dans la même collection.
  // Quelques comptes, pour essayer « Message dans l'appli » depuis la recherche (js/09d).
  if(!coll("users")["demo-fam-0"]) (typeof getLicences==="function"?getLicences():[]).filter(function(l){ return l.fiche&&l.fiche.respNom&&l.fiche.respTel; }).slice(0,12).forEach(function(l,i){
    coll("users")["demo-fam-"+i]={clubId:"demo",roles:["parent"],prenom:"",nom:l.fiche.respNom,phone:l.fiche.respTel}; });
  window.GM_DEMO_ECOUTES=window.GM_DEMO_ECOUTES||[];
  // Ce que le visiteur écrit reste pour la journée (changer de profil recharge la page).
  var garder=function(){ clearTimeout(window.__gmDemoGarde); window.__gmDemoGarde=setTimeout(function(){ try{ localStorage.setItem("gm_demo_db",JSON.stringify(window.GM_DEMO_DB||{})); }catch(e){} },300); };
  var prevenir=function(colPath){ window.GM_DEMO_ECOUTES.forEach(function(l){ if(l.path===colPath) setTimeout(l.envoyer,0); }); };
  var snapDoc=function(path,id,d){ return {id:id,exists:function(){ return !!d; },data:function(){ return d?lire(d):undefined; },ref:{path:path+"/"+id,id:id}}; };
  var ecrire=function(ref,data,fusion){ var p=ref.path.split("/"), id=p.pop(), c=coll(p.join("/")), v={};
    Object.keys(data||{}).forEach(function(k){ var x=data[k]; v[k]=x&&x.toMillis?x.toMillis():(x instanceof Date?+x:x); });
    c[id]=fusion&&c[id]?Object.assign({},c[id],v):v; prevenir(p.join("/")); garder(); };
  window.fbQuery=function(r){ var a=[].slice.call(arguments,1); return {path:r.path,col:true,w:a.filter(function(x){ return x&&x.f; }),o:a.filter(function(x){ return x&&x.o; })[0]||null}; };
  window.fbWhere=function(f,op,v){ return {f:f,op:op,v:v}; };
  window.fbOrderBy=function(f,dir){ return {o:f,dir:dir||"asc"}; };
  window.fbLimit=function(){ return null; };
  window.fbServerTimestamp=function(){ return ts(Date.now()); };
  window.fbArrayUnion=window.fbArrayRemove=function(){ return [].slice.call(arguments); };
  window.fbGetDoc=function(r){ var p=r.path.split("/"), id=p.pop(); return Promise.resolve(snapDoc(p.join("/"),id,coll(p.join("/"))[id])); };
  var lister=function(q){
    var c=coll(q.path), ids=Object.keys(c).filter(function(id){ return (q.w||[]).every(function(w){ var v=num(c[id][w.f]), x=num(w.v);
      return w.op==="=="?v===x:(w.op==="in"?(w.v||[]).indexOf(v)>=0:(w.op==="array-contains"?(v||[]).indexOf(w.v)>=0:(w.op===">="?v>=x:(w.op==="<="?v<=x:(w.op===">"?v>x:(w.op==="<"?v<x:true)))))); }); });
    if(q.o) ids.sort(function(a,b){ var x=num(c[a][q.o.o]), y=num(c[b][q.o.o]); var r=x<y?-1:(x>y?1:0); return q.o.dir==="desc"?-r:r; });
    return ids.map(function(id){ return snapDoc(q.path,id,c[id]); });
  };
  var snapListe=function(docs,avant){
    var ch=docs.filter(function(d){ return !avant||!avant[d.id]; }).map(function(d){ return {type:"added",doc:d}; });
    return {docs:docs,empty:!docs.length,size:docs.length,forEach:function(f){ docs.forEach(f); },docChanges:function(){ return ch; },metadata:{hasPendingWrites:false,fromCache:false}};
  };
  window.fbGetDocs=function(q){ return Promise.resolve(snapListe(lister(q))); };
  window.fbOnSnapshot=function(ref,a,b){
    var cb=typeof a==="function"?a:b; if(typeof cb!=="function") return function(){};
    var p=ref.path.split("/"), estDoc=!ref.col&&p.length%2===0, l={path:estDoc?p.slice(0,-1).join("/"):ref.path,actif:true,vus:null};
    l.envoyer=function(){
      if(!l.actif) return;
      if(estDoc){ var id=p[p.length-1]; try{ cb(snapDoc(l.path,id,coll(l.path)[id])); }catch(e){ console.log("démo",e); } return; }
      var docs=lister(ref.col?ref:{path:ref.path}), vus={}; docs.forEach(function(d){ vus[d.id]=1; });
      var sn=snapListe(docs,l.vus); l.vus=vus; try{ cb(sn); }catch(e){ console.log("démo",e); }
    };
    window.GM_DEMO_ECOUTES.push(l); setTimeout(l.envoyer,0);
    return function(){ l.actif=false; };
  };
  window.fbAddDoc=function(c,d){ var id="demo"+Date.now()+Math.floor(Math.random()*1000); ecrire({path:c.path+"/"+id},d); return Promise.resolve({id:id}); };
  window.fbSetDoc=function(r,d,o){ ecrire(r,d,o&&o.merge); return Promise.resolve(); };
  window.fbUpdateDoc=function(r,d){ ecrire(r,d,true); return Promise.resolve(); };
  window.fbDeleteDoc=function(r){ var p=r.path.split("/"), id=p.pop(); delete coll(p.join("/"))[id]; prevenir(p.join("/")); garder(); return Promise.resolve(); };
  window.fbWriteBatch=function(){ var ops=[], b={set:function(r,d,o){ ops.push(function(){ ecrire(r,d,o&&o.merge); }); return b; },update:function(r,d){ ops.push(function(){ ecrire(r,d,true); }); return b; },
    delete:function(r){ ops.push(function(){ window.fbDeleteDoc(r); }); return b; },commit:function(){ ops.forEach(function(f){ f(); }); return Promise.resolve(); }}; return b; };
  // Base de la démo prête (une fois toutes les fonctions en place) tout de suite (sans attendre Firebase).
  if(!window.fbReady){ window.fbReady=true; try{ window.dispatchEvent(new Event("fb-ready")); }catch(e){} }
}

function demoDemarrer(){
  GM_DEMO=true; window.GM_DEMO=true;
  var profil=demoProfil();
  try{ sessionStorage.setItem("gm_demo","1"); sessionStorage.setItem("gm_demo_profil",profil); }catch(e){}
  // 3x3 Series (réservé à l'ASMB) : absent de la démo, sauf ?serie=1 (Jarvis).
  try{ if(/[?&]serie=1/.test(location.search)) sessionStorage.setItem("gm_demo_serie","1"); window.GM_DEMO_SERIE=sessionStorage.getItem("gm_demo_serie")==="1"; }catch(e){}
  try{ if(location.search) history.replaceState(null,"",location.pathname); }catch(e){}
  demoStubsFirestore();
  // firebase-init (module) peut finir de charger après : on remet les versions vides.
  var n=0, t=setInterval(function(){ demoStubsFirestore(); if(++n>=30) clearInterval(t); },1000);
  setActiveClub("demo");
  var qui={dirigeant:["Alex","Démo"],coach:["Sam","Coach Démo"],parent:["Camille","Durand"],joueur:["Emma","Durand"],benevole:["Léa","Martin"]}[profil]||DEMO_BUREAU[profil], titre=DEMO_BUREAU[profil]?profil:""; if(titre) profil="bureau";
  window.ASMB_USER={uid:"demo-"+profil,roles:[profil],linkedTeamIds:profil==="coach"?["demo-u13"]:[],prenom:qui[0],nom:qui[1],email:"",clubId:"demo",permissions:{}};
  if(titre){ window.ASMB_USER.titre=titre; window.ASMB_USER.uid="demo-"+titre; if(titre==="tresorier") window.ASMB_USER.permissions={comptabilite:true,inventaire:true,sponsors:true,notesfrais:true,documents:true}; }
  // Bénévole : canaux ouverts par le dirigeant, et une mission sur le prochain événement à venir.
  if(profil==="benevole") window.ASMB_USER.canaux=["general","evenements"];
  // Joueur : compte ouvert par le parent pour son enfant, rattaché à une fiche des U13 Filles.
  // Parent et joueur : même enfant, Emma Durand (U13 Filles) ; le parent la voit par son prénom.
  if(profil==="joueur"||profil==="parent") window.ASMB_USER.linkedPlayerIds=["demo-u13-j0"];
  window.CURRENT_CLUB=clubNormaliserCouleurs({id:"demo",name:"Club Démo",sport:"basket",ville:"Démoville",plan:"premium",couleur:"#1A2E5A",couleur2:"#D4AF37",
    parrainCode:"DEMO-7K2Q",parrainMois:1,filleuls:{"bc-voisin-ab12":{nom:"Basket Club Voisin",depuis:Date.now()-40*86400000,etat:"abonne",abonneLe:Date.now()-5*86400000},"as-nord-cd34":{nom:"AS Gymnase Nord",depuis:Date.now()-6*86400000,etat:"essai"}}});
  // Remise à zéro chaque jour : tout ce que le visiteur a saisi ou modifié est effacé et la saison
  // fictive est recréée à partir de la date du jour. La démo ne peut donc pas servir de vraie appli.
  var auj=new Date().toISOString().slice(0,10)+(typeof APP_VERSION!=="undefined"?"|"+APP_VERSION:""); // nouvelle version de l'appli = démo recréée
  if(!localStorage.getItem("asmb_teams")||localStorage.getItem("gm_demo_jour")!==auj){
    if(typeof purgeClubLocalData==="function") purgeClubLocalData();
    ["gm_demo_db","asmb_match_stats","gm_pp_demo"].forEach(function(k){ try{ localStorage.removeItem(k); }catch(e){} });
    demoDonnees(); localStorage.setItem("gm_demo_jour",auj); window.GM_DEMO_DB=null; demoStubsFirestore(); }
  localStorage.setItem("asmb_profile",profil);
  demoBureau();
  if(profil==="benevole"){
    try{
      var evB=getEvents(), auj2=gmAuj();
      var cible=evB.filter(function(e){ return e&&e.date>=auj2&&e.type==="match"; }).sort(function(a,b){ return a.date<b.date?-1:1; })[0];
      if(cible){ cible.benevoles=[{id:"mb-demo",poste:"Buvette",heure:"13h30",fin:"17h30",nom:"Léa Martin",uid:"demo-benevole"}]; window.fbSetDoc(window.fbDoc(window.fbDb,"ben_contacts",cible.id),{nom:"Karim Petit (Démo)",tel:"0600000000",uids:["demo-benevole"]}); cible.appel={postes:{"Marqueur":2,"Arbitrage":1},ouvert:true}; saveEvents(evB); }
    }catch(e){}
  }
  if(profil==="coach") localStorage.setItem("asmb_coach_teams",JSON.stringify(["demo-u13"]));
  if(profil==="parent"){
    localStorage.setItem("asmb_phone","0600000000"); if(typeof myPhone!=="undefined") myPhone="0600000000";
    localStorage.setItem("asmb_parent_teams",JSON.stringify(["demo-u13"]));
    localStorage.setItem("asmb_parent_active_team","demo-u13");
    localStorage.setItem("asmb_tuto_done","1");
  }
  if(typeof applyClubLabels==="function") applyClubLabels();
  initProfile();
  if(typeof applySeasonLabels==="function") applySeasonLabels();
  demoBandeau();
}

function demoQuitter(){
  try{ sessionStorage.removeItem("gm_demo"); sessionStorage.removeItem("gm_demo_profil"); }catch(e){}
  try{ ["asmb_coach_teams","asmb_parent_teams","asmb_parent_active_team","asmb_phone","asmb_profile"].forEach(function(k){ localStorage.removeItem(k); }); }catch(e){}
  if(typeof purgeClubLocalData==="function") purgeClubLocalData();
  try{ localStorage.removeItem("gm_pp_demo"); localStorage.removeItem("gm_demo_jour"); localStorage.removeItem("gm_demo_db"); localStorage.removeItem("asmb_match_stats"); }catch(e){}
  location.href=location.pathname;
}

function demoBandeau(){
  if(document.getElementById("gm-demo-band")) return;
  var b=document.createElement("div"); b.id="gm-demo-band";
  b.title="Mode démo : rien n'est enregistré";
  var p=demoProfil(), opts=Object.keys(DEMO_PROFILS).map(function(k){ return '<option value="'+authEsc(k)+'"'+(k===p?' selected':'')+'>'+DEMO_PROFILS[k]+'</option>'; }).join("");
  b.innerHTML='<span>🧪 Démo</span>'+
    '<select aria-label="Voir la démo en tant que" onchange="demoChangerProfil(this.value)">'+opts+'</select>'+
    '<a href="https://accueil.generalmanagerapp.fr/#essai" target="_blank" rel="noopener">Créer mon club</a>'+
    '<button type="button" onclick="demoQuitter()">Quitter</button>';
  document.body.appendChild(b);
}

// ── Données fictives ──────────────────────────────────────────────
function demoJour(dec){ var d=new Date(); d.setDate(d.getDate()+dec); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
// Bureau de la démo : membres, réunion et tâches (une seule fois par jour, ce que le visiteur change reste).
function demoBureau(){
  if((window.GM_DEMO_DB||{}).bureau_membres) return;
  var d=function(c,id,x){ window.fbSetDoc(window.fbDoc(window.fbDb,c,id),x); };
  [["demo-dirigeant","Alex Démo","dirigeant"],["demo-secretaire","Nadia Secrétaire Démo","secretaire"],["demo-tresorier","Karim Trésorier Démo","tresorier"],["demo-m1","Julie Petit (Démo)","bureau"]].forEach(function(m){ d("bureau_membres",m[0],{nom:m[1],titre:m[2]}); });
  d("bureau_reunions","prochaine",{titre:"Réunion du bureau",date:demoJour(9),heure:"19:00",lieu:"Club-house",ordre:"Budget du tournoi",presents:{"demo-dirigeant":true,"demo-tresorier":true,"demo-m1":false}});
  [["Envoyer la liste à la mairie",-2,"demo-secretaire"],["Attestations des U11",3,"demo-secretaire"],["Réserver la salle du loto",6,"demo-dirigeant"],["Relancer les factures des sponsors",4,"demo-tresorier"],["Trouver deux arbitres",12,""]].forEach(function(t,i){ d("bureau_taches","demo-t"+i,{titre:t[0]+" (Démo)",echeance:demoJour(t[1]),pour:t[2],fait:false,par:"demo-dirigeant",at:1}); });
  d("bureau_taches","demo-tf",{titre:"Acheter les ballons (Démo)",echeance:demoJour(-6),pour:"demo-m1",fait:true,faitPar:"demo-m1",faitLe:Date.now()-864e5,par:"demo-dirigeant",at:1});
}
function demoProchain(jourSemaine,semaines){ // 1 = lundi … 6 = samedi
  var d=new Date(); var ecart=(jourSemaine-d.getDay()+7)%7; d.setDate(d.getDate()+ecart+7*(semaines||0)); return d.toISOString().slice(0,10);
}
function demoDonnees(){
  var saisonDebut=parseInt(String(getCurrentSeason()).slice(0,4),10)||new Date().getFullYear();
  var equipes=[
    {id:"demo-u9",name:"U9 Mixte (Démo)",cat:"U9",ne:saisonDebut-8,g:"M"},
    {id:"demo-u11",name:"U11 Garçons (Démo)",cat:"U11",ne:saisonDebut-10,g:"M"},
    {id:"demo-u13",name:"U13 Filles (Démo)",cat:"U13",ne:saisonDebut-12,g:"F"},
    {id:"demo-u15",name:"U15 Garçons (Démo)",cat:"U15",ne:saisonDebut-14,g:"M"},
    {id:"demo-sf",name:"Seniors Filles (Démo)",cat:"Senior",ne:1998,g:"F"},
    {id:"demo-sm",name:"Seniors Garçons (Démo)",cat:"Senior",ne:1996,g:"M"}
  ];
  var pf=["Léa","Chloé","Emma","Sarah","Manon","Jade","Camille","Inès","Lina","Clara"];
  var pm=["Nathan","Enzo","Rayan","Mathis","Lucas","Adam","Noah","Thomas","Yanis","Hugo"];
  var noms=["Martin","Bernard","Durand","Petit","Girard","Fontaine","Lefèvre","Robin","Faure","Blanc","Moreau","Laurent","Simon","Michel","Garcia","Roux","Vincent","Muller","Mercier","Bonnet"];
  var postes=["Meneur","Arrière","Ailier","Ailier fort","Pivot"];
  var teams=[], players=[], lics=[], vus={};
  equipes.forEach(function(e,ti){
    var ids=[];
    for(var i=0;i<9;i++){
      var pid=e.id+"-j"+i, pr=(e.g==="F"?pf:pm)[(i+ti)%10], k=(i*3+ti)%10, nm=noms[k];
      while(vus[pr+"|"+nm]){ k=(k+1)%noms.length; nm=noms[k]; } // pas d'homonymes
      vus[pr+"|"+nm]=1;
      ids.push(pid);
      players.push({id:pid,prenom:pr,nom:nm,naissance:e.ne+"-0"+(1+i%9)+"-1"+(i%9),cat:e.cat,genre:e.g,poste:postes[i%5],maillot:String(4+i),
        licence:"ok",typeLicence:"competition",numLicence:"DEMO"+ti+i,contact:"06 00 00 00 00",telEnfant:"",notes:"",demo:true});
    }
    teams.push({id:e.id,name:e.name,cat:e.cat,coach:"Coach Démo",notes:"",demo:true,members:ids});
  });
  // ── Saison complète, datée par rapport à aujourd'hui (recréée chaque jour) ──
  var alea=demoAlea(saisonDebut*31+7), auj=demoJour(0);
  var S0=new Date(saisonDebut,8,1), S1=new Date(saisonDebut+1,5,30);
  var iso=function(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); };
  var plus=function(d,n){ var x=new Date(d); x.setDate(x.getDate()+n); return x; };
  // Vacances scolaires approchées (zone A) : la démo ne place ni entraînement ni match dedans.
  var vac=[[new Date(saisonDebut,9,17),new Date(saisonDebut,10,2)],[new Date(saisonDebut,11,19),new Date(saisonDebut+1,0,4)],
    [new Date(saisonDebut+1,1,6),new Date(saisonDebut+1,1,22)],[new Date(saisonDebut+1,3,10),new Date(saisonDebut+1,3,26)]];
  var enVac=function(d){ return vac.some(function(v){ return d>=v[0]&&d<=v[1]; }); };

  // Licences : une fiche validée et payée par joueur, quelques-unes à valider, en cours ou à relancer.
  var tarifCat={U9:120,U11:140,U13:160,U15:170,Senior:190};
  players.forEach(function(pl,i){
    var d=plus(S0,(i*3)%40), impaye=i%17===5;
    var lic={code:"DEMO"+(100+i),email:"",nomDest:"Famille "+pl.nom+" (Démo)",statut:"validee",createdAt:+d,
      ouvertLe:d.toLocaleDateString("fr-FR"),categorie:pl.cat,demo:true,playerId:pl.id,saison:getCurrentSeason(),
      fiche:{prenom:pl.prenom,nom:pl.nom,naissance:pl.naissance,telephone:"",respTel:"06 39 98 "+String(10+pl.nom.length)+" "+String(10+(pl.nom.charCodeAt(0)+pl.nom.charCodeAt(1))%80),resp2Tel:"",adresse:"Démoville",emailLic:"",respNom:"Parent "+pl.nom+" (Démo)",urgenceNom:"",urgenceTel:"",notes:""},
      paiement:{moyen:["Virement","Chèque","Espèces","HelloAsso"][i%4],montant:impaye?60:tarifCat[pl.cat],date:iso(plus(d,3))}};
    if(impaye){ lic.montantAttendu=tarifCat[pl.cat]; lic.relances=[{date:iso(plus(d,25)),canal:"sms"}]; }
    lics.push(lic);
  });
  [["Léa","Martin","U13","recue"],["Hugo","Faure","U11","recue"],["Jade","Robin","U13","envoyee"],["Adam","Petit","U9","ouverte"],["Zoé","Lambert","U9","recue"]].forEach(function(x,i){
    lics.push({code:"DEMO"+(10+i),email:"",nomDest:"Famille "+x[1]+" (Démo)",statut:x[3],createdAt:Date.now()-i*86400000,
      ouvertLe:new Date(Date.now()-i*86400000).toLocaleDateString("fr-FR"),categorie:x[2],demo:true,
      fiche:{prenom:x[0],nom:x[1],naissance:"",telephone:"",respTel:"",resp2Tel:"",adresse:"Démoville",emailLic:"",respNom:"Parent "+x[1]+" (Démo)",urgenceNom:"",urgenceTel:"",notes:"Fiche de démonstration"}});
  });

  // Planning : 2 entraînements par semaine et par équipe, de septembre à juin (hors vacances).
  var events=[], jours=[[1,3],[2,4],[1,4],[2,5],[3,5],[1,3]], horaires=["17h00 - 18h15","18h15 - 19h30","19h30 - 21h00"];
  teams.forEach(function(t,ti){
    for(var d=new Date(S0); d<=S1; d=plus(d,1)){
      if(jours[ti].indexOf(d.getDay())<0||enVac(d)||d<plus(S0,7)) continue;
      events.push({id:"demo-e-"+ti+"-"+iso(d),titre:"Entraînement "+t.name,type:"entrainement",date:iso(d),heure:horaires[ti%3],
        lieu:ti<3?"Gymnase Démo":"Salle Démo 2",equipe:t.name,presences:{},demo:true});
    }
  });
  // Championnat : un match par week-end d'octobre à mai, aller puis retour, domicile / extérieur.
  var adv=["BC Exemple","Union Fictive","AS Modèle","Basket Imaginaire","ES Démoville","Étoile Fictive","CS Exemplaire","Olympique Démo","Avenir Modèle"];
  var matchsJoues={};
  teams.forEach(function(t,ti){
    var n=0, premier=plus(new Date(saisonDebut,9,1),(6-new Date(saisonDebut,9,1).getDay()+7)%7);
    for(var d=new Date(premier); d<=new Date(saisonDebut+1,4,31); d=plus(d,7)){
      if(enVac(d)) continue;
      var a=adv[(n+ti)%adv.length], dom=(n+ti)%2===0, jour=ti%2?plus(d,1):d;
      var ev={id:"demo-m-"+ti+"-"+n,titre:t.name+" vs "+a+" (Démo)",type:"match",date:iso(jour),heure:(10+ti)+"h00",
        lieu:dom?"Gymnase Démo":"Extérieur",equipe:t.name,presences:{},demo:true};
      if(iso(jour)<auj){
        ev.convocations=t.members.slice(0,8);
        var nous=34+Math.floor(alea()*36), eux=nous+Math.floor(alea()*30)-(alea()<.62?20:4);
        if(eux===nous) eux--;
        ev.score={adversaire:a,asmb:nous,adv:Math.max(18,eux)};
        (matchsJoues[t.id]=matchsJoues[t.id]||[]).push(ev);
      }
      // Convocation d'une semaine sur l'autre : seulement le prochain match de chaque équipe.
      if(iso(jour)>=auj&&!t.__convoque){ ev.convocations=t.members.slice(0,8); t.__convoque=ev.id; }
      events.push(ev); n++;
    }
  });
  // Stats avancées sur les 3 derniers matchs joués des U13 Filles et des U15 Garçons.
  var stats=[];
  ["demo-u13","demo-u15"].forEach(function(tid){
    var t=teams.filter(function(x){ return x.id===tid; })[0];
    (matchsJoues[tid]||[]).slice(-3).forEach(function(ev){ stats.push(demoStatsMatch(ev,t.members,alea)); });
  });

  // Événements de la saison, avec inscrits (billets) et bénévoles placés.
  var evts=[
    {id:"demo-stage-ts",titre:"Stage de la Toussaint (Démo)",type:"stage",date:iso(plus(vac[0][0],3)),dateFin:iso(plus(vac[0][0],5)),heure:"9h00 - 16h00",nb:22,places:24,tarifs:[["Licencié du club",60,"lic"],["Extérieur",80,"ext"]]},
    {id:"demo-tournoi",titre:"Tournoi de Noël (Démo)",type:"tournoi",date:iso(plus(vac[1][0],-1)),heure:"8h30 - 18h00",nb:0,ben:true},
    {id:"demo-loto",titre:"Loto du club (Démo)",type:"soiree",date:iso(new Date(saisonDebut+1,0,24)),heure:"19h00 - 23h00",nb:34,places:120,resa:true,tarifs:[["Adulte",10,"tous"],["Enfant (moins de 12 ans)",5,"tous"]],ben:true},
    {id:"demo-stage-pq",titre:"Stage de Pâques (Démo)",type:"stage",date:iso(plus(vac[3][0],2)),dateFin:iso(plus(vac[3][0],4)),heure:"9h00 - 16h00",nb:15,places:24,tarifs:[["Licencié du club",60,"lic"],["Extérieur",80,"ext"]]},
    {id:"demo-ag",titre:"Assemblée générale (Démo)",type:"ag",date:iso(new Date(saisonDebut+1,5,13)),heure:"10h00 - 12h00",nb:0}
  ];
  var db={evt_inscrits:{},evt_pages:{}}, prenoms=pf.concat(pm);
  evts.forEach(function(x,k){
    var e={id:x.id,titre:x.titre,type:x.type,date:x.date,heure:x.heure,lieu:"Gymnase Démo",equipe:"",presences:{},demo:true};
    if(x.dateFin) e.dateFin=x.dateFin;
    if(x.id==="demo-stage-ts") e.evaluationEnabled=true;
    if(x.type==="ag") e.ag={nature:"ordinaire",resolutions:[{id:"demo-r1",texte:"Approbation des comptes de la saison (Démo)",mainLevee:{pour:28,contre:0,abst:2}}]};
    if(x.ben) e.benevoles=[["Buvette","Camille Durand (Démo)"],["Accueil","Karim Petit (Démo)"],["Table de marque","Julie Martin (Démo)"],["Rangement","Paul Robin (Démo)"]].map(function(b,i){ return {id:"demo-b"+k+i,poste:b[0],heure:"",nom:b[1]}; });
    if(x.tarifs){
      e.inscr={actif:true,tarifs:x.tarifs.map(function(t){ return {nom:t[0],prix:String(t[1]),pour:t[2]}; }),modes:["especes","cheque","cb"],places:x.places,parJour:false};
      if(x.resa) e.resa=true;
      var pid="demo__"+x.id, nb=0;
      for(var i=0;i<x.nb;i++){
        var t=x.tarifs[i%x.tarifs.length], pers=x.resa?1+(i%3):1, code=(x.resa?"SOI":"STG")+"-"+(10000+k*1000+i)+"-DEMO";
        nb+=pers;
        db.evt_inscrits[code]={eventId:x.id,prenom:prenoms[(i*7+k)%prenoms.length],nom:noms[(i*3+k)%noms.length]+" (Démo)",tel:x.type==="stage"?"0600000000":"",naissance:x.type==="stage"?(saisonDebut-9)+"-03-1"+(i%9):"",tarifIdx:i%x.tarifs.length,tarifNom:t[0],
          montant:t[1]*pers,personnes:pers,mode:["especes","cheque","cb"][i%3],statut:"inscrit",paye:i%4!==3,present:x.date<auj,source:"public",at:+plus(new Date(x.date),-20+i%15)};
      }
      db.evt_pages[pid]={clubId:"demo",eventId:x.id,actif:true,type:x.type,titre:x.titre,date:x.date,dateFin:x.dateFin||"",heure:x.heure,lieu:"Gymnase Démo",
        tarifs:e.inscr.tarifs,parJour:false,resa:!!x.resa,jours:[],modes:e.inscr.modes,places:x.places,nb:nb,nom:"Club Démo"};
    }
    // Tournoi : équipes (2 du club par catégorie, 2 invitées) et joueurs du club inscrits par le lien, à répartir.
    if(x.type==="tournoi"){
      e.trn={equipes:[["U9 F","Club Démo 1"],["U9 M","Club Démo 2"],["U11","Club Démo 3"],["U11","Club Démo 4"]].map(function(q,j){ return {id:"demo-q"+j,nom:q[1],club:"Club Démo",cat:q[0],source:"club"}; })
        .concat([{id:"demo-q8",nom:"Basket Club Voisin",club:"Basket Club Voisin",cat:"U11",source:"lien"},{id:"demo-q9",nom:"AS Gymnase Nord",club:"AS Gymnase Nord",cat:"U9 F",source:"lien"}])};
      e.inscr={actif:true,tarifs:[{nom:"Joueur du club",prix:0,pour:"tous"}],modes:[],places:0,parJour:false,genre:true};
      for(var j2=0;j2<12;j2++){
        var fille=j2%2===0, an=saisonDebut-(j2<6?7+(j2%2):9+(j2%2)), cj="TRN-"+(19000+j2)+"-DEMO";
        db.evt_inscrits[cj]={eventId:x.id,prenom:(fille?pf:pm)[(j2*3)%10],nom:noms[(j2*5)%noms.length]+" (Démo)",naissance:an+"-0"+(1+j2%9)+"-1"+(j2%9),genre:fille?"F":"M",tel:"0600000000",
          tarifIdx:0,tarifNom:"Joueur du club",montant:0,mode:"gratuit",statut:"inscrit",paye:false,present:false,source:"public",at:+plus(new Date(x.date),-10+j2%8)};
      }
      db.evt_pages["demo__"+x.id]={clubId:"demo",eventId:x.id,actif:true,type:x.type,titre:x.titre,date:x.date,dateFin:"",heure:x.heure,lieu:"Gymnase Démo",
        tarifs:e.inscr.tarifs,parJour:false,resa:false,genre:true,jours:[],modes:[],places:0,nb:12,nom:"Club Démo"};
    }
    events.push(e);
  });
  // Pôle 3x3 : deux tournois du club (dont un joué), un tournoi du club à venir, un tournoi extérieur, une équipe de saison.
  (function(){
    var u15=teams.filter(function(t){ return t.id==="demo-u15"; })[0], sen=teams[teams.length-1], club="Club Démo";
    var d1=iso(plus(new Date(),-24)), d2=iso(plus(new Date(),18)), dx=iso(plus(new Date(),9)), noms=["Démo Ballers","Les Faucons","Street Lions","Night Owls","Wild Dunk"];
    var eqs=[{id:"demo-eq3a",nom:"Démo Ballers",niveau:"U18",genre:"M",joueurs:((u15&&u15.members)||[]).slice(0,6),saison:getCurrentSeason(),demo:true},{id:"demo-eq3b",nom:"Démo Seniors 3x3",niveau:"Senior",genre:"F",joueurs:((sen&&sen.members)||[]).slice(0,5),saison:getCurrentSeason(),demo:true}];
    var eT=noms.map(function(n,i){ return {id:"demo-3q"+i,nom:n+(i?" (Démo)":""),club:i?"Club invité":club,cat:"U18",source:"club"}; });
    var sd=serieDispo(), ev3=function(id,titre,date,stop,n){ var e=f3Tournoi({id:id,titre:titre,date:date,heure:"10:00",lieu:"Gymnase Démo",niveaux:["U18"],terrains:2,serie:sd?"demo-serie":"",stop:sd?stop:"",inscription:true,ids:true,frais:20,info:"Sur place"}); e.demo=true; e.statut="validee"; e.trn.equipes=eT.slice(0,n); return e; };
    var e1=ev3("demo-3x3-1",sd?"Démo 3x3 Series · Stop 1":"Tournoi 3x3 d'automne (Démo)",d1,"st1",5), e2=ev3("demo-3x3-2",sd?"Démo 3x3 Series · Stop 2":"Tournoi 3x3 d'hiver (Démo)",d2,"st2",3);
    e1.f3.podium=[{cat:"U18",l:[{rang:1,nom:"Les Faucons (Démo)"},{rang:2,nom:"Démo Ballers"},{rang:3,nom:"Wild Dunk (Démo)"},{rang:4,nom:"Night Owls (Démo)"}]}];
    var eng=[{id:"demo-eq3a",convoq:eqs[0].joueurs.slice(0,4)}]; e2.f3.equipes=eng; e2.convocations=eng[0].convoq.slice(); e2.trn.equipes=f3EquipesTournoi(e2.trn.equipes.slice(1),eng,eqs,players,["U18"],club);
    events.push(e1,e2,{id:"demo-3x3-x",titre:"Open 3x3 du Parc (Démo)",type:"autre",date:dx,heure:"09:30",lieu:"Démoville",equipe:"",presences:{},demo:true,statut:"validee",f3:{role:"participe",lien:"",prix:40}});
    var se={id:"demo-serie",nom:"Démo 3x3 Series",niveau:"U18",saison:getCurrentSeason(),bareme:serieBareme({}),recompense:"Un jeu de maillots pour l'équipe",entreeMax:2,demo:true,
      stops:[{id:"st1",nom:"Stop 1",date:d1,eventId:e1.id,cats:{x:"U18"}},{id:"st2",nom:"Stop 2",date:d2,eventId:e2.id},{id:"st3",nom:"Stop 3",date:"",eventId:""}],
      equipes:eT.map(function(q,i){ return {id:"demo-sq"+i,nom:q.nom,club:q.club,genre:i<3?"M":"F",entree:"st1"}; }),resultats:{st1:{le:Date.now(),rangs:{"demo-sq0":2,"demo-sq1":1,"demo-sq2":3,"demo-sq3":2,"demo-sq4":1}}}};
    localStorage.setItem("asmb_series3x3",JSON.stringify(sd?[se]:[])); localStorage.setItem("asmb_equipes3x3",JSON.stringify(eqs));
  })();
  // Plateau baby : 4 clubs invités déjà inscrits (équipes + petits), 8 places sur 12 prises.
  (function(){
    var d=iso(plus(new Date(),12)), pid="demo__demo-plateau";
    events.push({id:"demo-plateau",titre:"Plateau baby basket (Démo)",type:"plateau",date:d,heure:"9h30 - 12h30",lieu:"Gymnase Démo",equipe:"",presences:{},demo:true,plateau:{max:12,ouvert:true,publieLe:Date.now()}});
    var clubs=[["Basket Club Voisin",3,["Léo","Inès","Noah","Jade","Tom","Lina"],2018],["AS Gymnase Nord",2,["Maé","Ayden","Zoé","Rayan"],2019],["Union Sportive Ouest",2,["Lou","Hugo","Sofia","Nael","Eden"],2018],["Jeunesse Basket Est",1,["Mila","Adam","Rose"],2019]];
    var nb=0; db.plateau_inscriptions={};
    clubs.forEach(function(c,i){
      nb+=c[1];
      db.plateau_inscriptions["PLT-"+(10000+i)+"-DEMO"]={clubId:"demo",eventId:"demo-plateau",club:c[0],contact:"Coach "+(i+1)+" (Démo)",tel:"06 00 00 00 0"+(i+1),equipes:c[1],
        enfants:c[2].map(function(n,j){ return {p:n,a:c[3]+(j%2?-1:0)}; }),at:+plus(new Date(),-9+i)};
    });
    db.plateau_pages={}; db.plateau_pages[pid]={clubId:"demo",eventId:"demo-plateau",type:"plateau",titre:"Plateau baby basket (Démo)",date:d,dateFin:"",heure:"9h30 - 12h30",lieu:"Gymnase Démo",adresse:"",nom:"Club Démo",max:12,ouvert:true,nb:nb};
  })();
  events.sort(function(a,b){ return a.date<b.date?-1:(a.date>b.date?1:0); });

  // Comptabilité : chaque mois de la saison jusqu'à aujourd'hui (jamais dans le futur).
  var compta=[], n=0;
  function ligne(d,type,cat,montant,motif,tiers,moyen){
    var j=typeof d==="string"?d:iso(d); if(j>auj) return;
    compta.push({id:"demo-c"+(n++),date:j,montant:Math.round(montant*100)/100,type:type,categorie:cat,motif:motif,tiers:tiers||"",moyen:moyen||"Virement",compte:"Banque",reference:"",pointe:j<demoJour(-20),justificatif:null,demo:true});
  }
  ligne(plus(S0,10),"recette","Cotisations/Licences",lics.filter(function(l){ return l.paiement; }).reduce(function(s,l){ return s+l.paiement.montant; },0),"Licences de la saison (Démo)","Familles");
  ligne(plus(S0,14),"depense","Affiliation/Licences fédérales",2140,"Licences fédérales (Démo)","Fédération (Démo)");
  ligne(plus(S0,20),"recette","Sponsors/Partenaires",800,"Partenariat maillots (Démo)","Boulangerie Démo");
  ligne(plus(S0,25),"depense","Matériel",420.5,"Ballons et chasubles (Démo)","Magasin Sport Démo","CB");
  ligne(new Date(saisonDebut,9,15),"recette","Subventions",1500,"Subvention de fonctionnement (Démo)","Mairie de Démoville");
  ligne(new Date(saisonDebut+1,2,20),"recette","Subventions",900,"Aide au projet jeunes (Démo)","Département (Démo)");
  ligne(new Date(saisonDebut,10,5),"recette","Sponsors/Partenaires",500,"Panneau salle (Démo)","Garage du Centre (Démo)");
  for(var m=0;m<10;m++){
    var mois=new Date(saisonDebut,8+m,1);
    ligne(plus(mois,4),"depense","Location salle",300,"Créneaux gymnase (Démo)","Mairie de Démoville");
    if(m>0) ligne(plus(mois,12),"depense","Arbitrage/Formations",120+Math.round(alea()*90),"Arbitrage du mois (Démo)","Comité (Démo)");
    if(m>0) ligne(plus(mois,18),"depense","Déplacements",60+Math.round(alea()*80),"Minibus matchs extérieurs (Démo)","Loueur Démo","CB");
  }
  events.filter(function(e){ return e.type==="match"&&e.score&&e.lieu!=="Extérieur"&&/U15|Seniors/.test(e.equipe); }).forEach(function(e){
    ligne(e.date,"recette","Buvette/Événements",140+Math.round(alea()*160),"Buvette "+e.titre,"","Espèces");
    ligne(e.date,"depense","Achats buvette",55+Math.round(alea()*40),"Boissons et gâteaux (Démo)","Supermarché Démo","CB");
  });
  evts.forEach(function(x){
    if(!x.tarifs||x.date>=auj) return;
    var tot=0; Object.keys(db.evt_inscrits).forEach(function(c){ var r=db.evt_inscrits[c]; if(r.eventId===x.id&&r.paye) tot+=r.montant; });
    ligne(x.dateFin||x.date,"recette","Buvette/Événements",tot,"Inscriptions "+x.titre,"Participants","Espèces");
    ligne(x.date,"depense","Matériel",x.type==="stage"?180:90,"Goûters et lots "+x.titre,"Supermarché Démo","CB");
  });
  ligne(demoJour(-9),"recette","Dons",150,"Don d'un parent (Démo)","Famille Durand (Démo)","Chèque");
  compta.sort(function(a,b){ return a.date<b.date?-1:1; });

  // Sponsors et buvette
  var sponsors=[
    {id:"demo-s1",nom:"Boulangerie Démo",statut:"actif",contactNom:"Mme Démo",contactTel:"",contactEmail:"",montant:800,dateDebut:demoJour(-40),dateFin:demoJour(325),relance:"",logo:null,document:null,notes:"Logo sur les maillots",typePart:"sponsoring",contreparties:"Logo maillots + panneau salle",formule:""},
    {id:"demo-s2",nom:"Garage du Centre (Démo)",statut:"actif",contactNom:"",contactTel:"",contactEmail:"",montant:500,dateDebut:demoJour(-20),dateFin:demoJour(345),relance:"",logo:null,document:null,notes:"",typePart:"sponsoring",contreparties:"Panneau salle",formule:""},
    {id:"demo-s3",nom:"Pharmacie Démo",statut:"prospect",contactNom:"",contactTel:"",contactEmail:"",montant:300,dateDebut:"",dateFin:"",relance:demoJour(5),logo:null,document:null,notes:"À rappeler",typePart:"mecenat",contreparties:"",formule:""}
  ];
  var inv=[
    {id:"demo-i1",nom:"Canette (Démo)",categorie:"buvette",qte:48,unite:"canettes",seuil:24,prixAchat:0.45,prixVente:1.5,emplacement:"Réserve",notes:""},
    {id:"demo-i2",nom:"Eau 50 cl (Démo)",categorie:"buvette",qte:12,unite:"bouteilles",seuil:24,prixAchat:0.25,prixVente:1,emplacement:"Réserve",notes:""},
    {id:"demo-i3",nom:"Crêpe (Démo)",categorie:"buvette",qte:30,unite:"crêpes",seuil:10,prixAchat:0.3,prixVente:1.5,emplacement:"Congélateur",notes:""},
    {id:"demo-i4",nom:"Ballons taille 7 (Démo)",categorie:"materiel",qte:18,unite:"ballons",seuil:10,prixAchat:22,prixVente:null,emplacement:"Local matériel",notes:""},
    {id:"demo-i5",nom:"Chasubles (Démo)",categorie:"materiel",qte:24,unite:"chasubles",seuil:12,prixAchat:4,prixVente:null,emplacement:"Local matériel",notes:""}
  ];
  localStorage.setItem("asmb_teams",JSON.stringify(teams));
  localStorage.setItem("asmb_players",JSON.stringify(players));
  localStorage.setItem("asmb_roster",JSON.stringify(players.map(function(p){ return {id:p.id,prenom:p.prenom,nom:p.nom,cat:p.cat,genre:p.genre,maillot:p.maillot,poste:p.poste}; })));
  localStorage.setItem("asmb_licences",JSON.stringify(lics));
  // Championnats (pôle Compétition) : 2 phases par équipe (avant / après le 1er janvier), poule complète
  // (nos matchs + ceux des adversaires entre eux) pour que le classement se calcule.
  var champs=[], fin1=iso(new Date(saisonDebut+1,0,1));
  teams.forEach(function(t){
    [["Phase 1",function(d){ return d<fin1; }],["Phase 2",function(d){ return d>=fin1; }]].forEach(function(P,pi){
      var div="DEMO-"+t.cat+"-P"+(pi+1)+"-"+t.id.replace(/[^a-z0-9]/gi,""), nous="ASMB (Démo)", rc=[], opps=[];
      events.filter(function(e){ return e.type==="match"&&e.equipe===t.name&&P[1](e.date); }).forEach(function(e,k){
        var a=e.score?e.score.adversaire:e.titre.replace(t.name+" vs ","").replace(" (Démo)",""), dom=e.lieu!=="Extérieur";
        if(opps.indexOf(a)<0) opps.push(a);
        var s1=e.score?(dom?e.score.asmb:e.score.adv):null, s2=e.score?(dom?e.score.adv:e.score.asmb):null;
        rc.push({key:div+"|"+(k+1),division:div,num:String(k+1),e1:dom?nous:a,n1:null,e2:dom?a:nous,n2:null,date:e.date,heure:"",salle:e.lieu,emarque:"",s1:s1,s2:s2,f1:false,f2:false});
      });
      if(!rc.length) return;
      var n=rc.length, nb=rc.length;
      opps.forEach(function(a,i){ opps.forEach(function(b,j){
        if(j<=i) return; var r=rc[(i+j)%nb], joue=r.s1!=null;
        var x=joue?40+Math.floor(alea()*35):null, y=joue?40+Math.floor(alea()*35):null; if(joue&&x===y) y++;
        n++; rc.push({key:div+"|"+n,division:div,num:String(n),e1:a,n1:null,e2:b,n2:null,date:r.date,heure:"",salle:"",emarque:"",s1:x,s2:y,f1:false,f2:false});
      }); });
      champs.push({id:div,division:div,saison:getCurrentSeason(),equipe:t.name,phase:P[0],nous:{nom:nous,num:null},rencontres:rc,maj:Date.now(),demo:true});
    });
  });
  localStorage.setItem("asmb_championnats",JSON.stringify(champs));
  // Reprise des papiers : un papier lu à vérifier, un vérifié par la secrétaire à valider (scans dessinés, js/06k-papiers.js).
  localStorage.setItem("asmb_papiers",JSON.stringify([
    {id:"demo-pap1",etat:"lu",scans:["demo-pap1_1","demo-pap1_2"],creeLe:Date.now()-3600000,creeParNom:"Nadia Secrétaire",lecture:"ok",charte:true,
      champs:{nom:"MARCHAND",prenom:"Léna",naissance:"2014-03-12",genre:"F",adresse:"8 rue Victor Hugo, 42000 Saint-Étienne",telephone:"06 12 34 56 78",email:"",respNom:"Sophie Marchand",respTel:"06 12 34 56 78",respEmail:"s.marchand@exemple.fr",resp2Nom:"",resp2Tel:""},
      doute:["telephone","charte"]},
    {id:"demo-pap2",etat:"saisi",scans:["demo-pap2_1","demo-pap2_2"],creeLe:Date.now()-7200000,creeParNom:"Nadia Secrétaire",saisiParNom:"Nadia Secrétaire",saisiLe:Date.now()-1800000,lecture:"ok",charte:true,
      champs:{nom:"BENALI",prenom:"Yanis",naissance:"2011-09-02",genre:"M",adresse:"3 place Jean Jaurès, 42000 Saint-Étienne",telephone:"06 98 76 54 32",email:"",respNom:"Karim Benali",respTel:"06 98 76 54 32",respEmail:"",resp2Nom:"",resp2Tel:""},
      doute:[]}
  ]));
  // Stage de la Toussaint : des notes, une journée publiée et un mot du coach (bilan des parents).
  var stg=events.filter(function(e){ return e.id==="demo-stage-ts"; })[0];
  if(stg){
    var evals={}, jours=[stg.date,iso(plus(new Date(stg.date+"T12:00:00"),1)),iso(plus(new Date(stg.date+"T12:00:00"),2))];
    var crit=["Tir","Dribble","Défense","Vitesse","Physique","Esprit d'équipe"];
    var codes=Object.keys(db.evt_inscrits).filter(function(c){ return db.evt_inscrits[c].eventId===stg.id; }).slice(0,8);
    jours.forEach(function(j,n){
      evals[stg.id+"__"+j]={};
      codes.forEach(function(c,i){ if(n===2&&i===1) return; var s={}; crit.forEach(function(k,m){ s[k]=2+(i+m+n)%4; }); evals[stg.id+"__"+j]["i_"+c]=s; });
    });
    evals[stg.id+"__publie"]={jours:jours.slice(0,2),criteres:crit};
    evals[stg.id+"__mots"]={}; if(codes[0]) evals[stg.id+"__mots"]["i_"+codes[0]]={fort:"Très bon esprit d'équipe (Démo)",travail:"La main faible (Démo)"};
    localStorage.setItem("asmb_evaluations",JSON.stringify(evals));
    // la synchro en direct lit la base de démo : sans elle, les notes seraient effacées.
    db.evaluations={}; Object.keys(evals).forEach(function(k){ db.evaluations[k]={scores:evals[k]}; });
  }
  localStorage.setItem("asmb_events",JSON.stringify(events));
  localStorage.setItem("asmb_comptabilite",JSON.stringify(compta));
  localStorage.setItem("asmb_sponsors",JSON.stringify(sponsors));
  localStorage.setItem("asmb_inventaire",JSON.stringify(inv));
  localStorage.setItem("asmb_match_stats",JSON.stringify(stats));
  // Présent / Absent (fiche de pointage checkins) sur les prochains rendez-vous des U13 Filles :
  // la plupart ont répondu, une absence avec motif, quelques sans réponse (dont Emma, l'enfant
  // du parent de la démo).
  var u13=teams.filter(function(t){ return t.id==="demo-u13"; })[0];
  db.checkins={};
  // Pointage des entraînements passés : chaque joueuse a sa régularité (Emma toujours là, la dernière
  // de chaque équipe souvent absente). Une partie des absences est prévenue par la famille (excusée).
  var regul=[1,.93,.9,.85,.82,.7,.62,.35,.75];
  events.filter(function(e){ return e.type==="entrainement"&&e.date<auj; }).forEach(function(e,k){
    var t=teams.filter(function(x){ return x.name===e.equipe; })[0]; if(!t) return;
    t.members.forEach(function(pid,i){
      var la=alea()<regul[i%regul.length];
      e.presences[pid]=la?"present":"absent";
      if(!la&&alea()<.45){
        var pl=players.filter(function(x){ return x.id===pid; })[0]||{};
        db.checkins[e.id+"_"+pid]={eventId:e.id,playerId:pid,playerName:(pl.prenom||"")+" "+(pl.nom||""),eventTitre:e.titre,eventDate:e.date,
          status:"absent",motif:["Malade","Rendez-vous médical","Sortie scolaire","Blessure à la cheville"][k%4],ts:+new Date(e.date+"T12:00:00"),source:"parent"};
      }
    });
  });
  localStorage.setItem("asmb_events",JSON.stringify(events));
  events.filter(function(e){ return e.equipe===u13.name&&e.date>=auj; }).slice(0,4).forEach(function(e,k){
    (e.convocations||u13.members).forEach(function(pid,i){
      if(pid==="demo-u13-j0"||i%5===4) return;
      var abs=(i+k)%7===3, pl=players.filter(function(x){ return x.id===pid; })[0]||{};
      db.checkins[e.id+"_"+pid]={eventId:e.id,playerId:pid,playerName:(pl.prenom||"")+" "+(pl.nom||""),eventTitre:e.titre,eventDate:e.date,
        status:abs?"absent":"present",motif:abs?"Rendez-vous médical":"",ts:Date.now()-k*3600000,source:"parent"};
    });
  });
  var u13c=teams.filter(function(t){ return t.id==="demo-u13"; })[0];
  // Communauté : canal général, un canal par équipe, quelques messages récents.
  db.channels={general:{id:"general",name:"Général",icon:"📣",desc:"Infos du club pour tout le monde",members:[],clubWide:true},
    evenements:{id:"evenements",name:"Événements",icon:"🎉",desc:"Un fil par événement, pour les inscrits",members:[],clubWide:true}};
  teams.forEach(function(t){ db.channels[t.id]={id:t.id,name:t.name,icon:"🏀",desc:"Canal de l'équipe "+t.name,members:[],teamId:t.id}; });
  var msg=function(ch,min,pseudo,text){ var c=db["channels/"+ch+"/messages"]=db["channels/"+ch+"/messages"]||{}; var id="dm"+Object.keys(c).length+ch;
    c[id]={text:text,pseudo:pseudo,ts:Date.now()-min*60000,likeUsers:[],heartUsers:[],demo:true}; };
  msg("general",60*26,"Club Démo","Bienvenue sur la messagerie du club ! Les infos importantes passent ici.");
  msg("general",60*5,"Club Démo","Rappel : le loto du club approche, les réservations sont ouvertes dans Événements.");
  msg("demo-u13",60*20,"Coach Sam","Bravo les filles pour l'entraînement de ce soir, belle intensité !");
  msg("demo-u13",60*3,"Coach Sam","Pensez à répondre Présent ou Absent pour le prochain entraînement sur l'accueil de l'appli.");
  msg("demo-u13",60*2,"Parent de Léa","Léa sera un peu en retard, on arrive vers 19h45.");
  msg("demo-u13",45,"Coach Sam","Pas de souci, merci de prévenir 👍");
  msg("demo-u15",60*8,"Coach Démo","Match samedi : rendez-vous 45 min avant au gymnase.");
  // La convocation du prochain match des U13 Filles, telle que le coach l'envoie (boutons Présent / Absent).
  var mU13=events.filter(function(e){ return e.id===u13c.__convoque; })[0];
  if(mU13){
    var cm=db["channels/demo-u13/messages"];
    cm["dmconv"]={type:"convocation",eventId:mU13.id,eventTitre:mU13.titre,eventDate:mU13.date,eventHeure:mU13.heure||"",eventLieu:mU13.lieu||"",
      players:(mU13.convocations||[]).map(function(id){ var pl=players.filter(function(x){ return x.id===id; })[0]||{}; return {id:id,nom:(pl.prenom||"")+" "+(pl.nom||"")}; }),
      responses:{},pseudo:"Convocation",ts:Date.now()-30*60000,likeUsers:[],heartUsers:[],demo:true};
  }
  teams.forEach(function(t){ delete t.__convoque; });
  localStorage.setItem("asmb_teams",JSON.stringify(teams));
  localStorage.setItem("gm_demo_db",JSON.stringify(db));
}

// Hasard reproductible : la démo d'un même jour est toujours la même.
function demoAlea(graine){ var x=graine||1; return function(){ x=(x*16807)%2147483647; return (x-1)/2147483646; }; }

// Feuille de stats d'un match joué (format de js/14j) ; le score du match devient celui de la feuille.
function demoStatsMatch(ev,membres,alea){
  var j=membres.slice(0,8), m=msNouveau(ev,j,getCurrentSeason(),10,4,5), s=0;
  j.slice(0,5).forEach(function(p){ m.evts.push({a:"in",p:p,q:1,s:0}); });
  var surT=j.slice(0,5), banc=j.slice(5), acts=["p2","p2","p2x","p2x","p3","p3x","lf1","lfx","rd","rd","ro","pd","int","bp","fc","ct","fp"];
  for(var q=1;q<=4;q++){
    if(q>1) m.qDebut[q-1]=(q-1)*600;
    for(var k=0;k<24;k++){
      s=(q-1)*600+Math.floor((k+1)*600/25);
      if(alea()<.42){ m.evts.push({a:["a2","a2","a3","a1"][Math.floor(alea()*4)],p:null,q:q,s:s}); continue; }
      m.evts.push({a:acts[Math.floor(alea()*acts.length)],p:surT[Math.floor(alea()*surT.length)],q:q,s:s});
      if(k===12&&banc.length){ var i=Math.floor(alea()*5), sort=surT[i], entre=banc.shift(); m.evts.push({a:"out",p:sort,q:q,s:s},{a:"in",p:entre,q:q,s:s}); surT[i]=entre; banc.push(sort); }
    }
  }
  m.q=4; m.chrono={sec:2400,depuis:null}; m.statut="termine"; m.sFin=2400;
  var c=msCalcul(m);
  ev.score={adversaire:ev.score.adversaire,asmb:c.score.nous,adv:c.score.eux};
  m.adversaire=ev.score.adversaire;
  return m;
}
