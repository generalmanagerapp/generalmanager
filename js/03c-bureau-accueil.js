/* ===== 03c-bureau-accueil.js — Version ordinateur : accueil du dirigeant ===== */
// Sur grand écran (html.gm-desk), l'Accueil devient un tableau de bord pleine
// largeur : chiffres clés, « À faire », événements à inscription, prochains
// rendez-vous, raccourcis. Sur téléphone, l'accueil habituel ne change pas.
// Rendu dans #desk-home (scr-portal) ; le reste de l'écran est masqué en CSS.

function deskJour(iso){ var d=new Date(iso+"T12:00:00"); return isNaN(d)?{j:"",n:""}:{j:["DIM","LUN","MAR","MER","JEU","VEN","SAM"][d.getDay()],n:d.getDate(),m:d.toLocaleDateString("fr-FR",{month:"short"})}; }
function deskCarte(titre, val, sous, onclick, ton){
  return '<button type="button" class="dk-kpi" onclick="'+onclick+'">'+
    '<div class="dk-kpi-t">'+authEsc(titre)+'</div>'+
    '<div class="dk-kpi-v"'+(ton?' style="color:'+authEsc(ton)+'"':'')+'>'+authEsc(String(val))+'</div>'+
    '<div class="dk-kpi-s">'+sous+'</div></button>';
}
// Calendrier du mois, sous les raccourcis. Un jour avec rendez-vous porte des points ; on le touche pour les lire.
var DK_TACHES=[];
var DK_CAL={mois:0, jour:""};
function deskIso(d){ return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
// Rendez-vous par jour, un événement de plusieurs jours compté sur chacun. Fonction pure.
function deskCalJours(events){
  var m={};
  (events||[]).forEach(function(e){
    if(!e||e.cancelled||!e.date) return;
    var d=new Date(e.date+"T12:00:00"), fin=(e.dateFin&&e.dateFin>e.date)?e.dateFin:e.date;
    for(var i=0;i<62&&!isNaN(d);i++){
      var j=deskIso(d); if(j>fin) break;
      (m[j]=m[j]||[]).push(e); d.setDate(d.getDate()+1);
    }
  });
  return m;
}
function deskCalHtml(events){
  var auj=deskIso(new Date()), ref=new Date(); ref.setHours(12,0,0,0); ref.setDate(1); ref.setMonth(ref.getMonth()+DK_CAL.mois);
  var an=ref.getFullYear(), mois=ref.getMonth(), nb=new Date(an,mois+1,0).getDate(), debut=(ref.getDay()+6)%7, jours=deskCalJours(events);
  var choisi=DK_CAL.jour||(DK_CAL.mois===0?auj:"");
  var h='<div class="dk-cal-tete"><h2>'+authEsc(ref.toLocaleDateString("fr-FR",{month:"long",year:"numeric"}))+'</h2>'+
    '<button type="button" aria-label="Mois précédent" onclick="deskCalMois(-1)">‹</button><button type="button" aria-label="Mois suivant" onclick="deskCalMois(1)">›</button></div><div class="dk-cal">';
  ["L","M","M","J","V","S","D"].forEach(function(n){ h+='<span class="dk-cal-n" data-notr>'+n+'</span>'; });
  for(var v=0;v<debut;v++) h+='<span></span>';
  for(var i=1;i<=nb;i++){
    var j=deskIso(new Date(an,mois,i,12)), l=jours[j]||[];
    h+='<button type="button" class="dk-cal-j'+(j===auj?" auj":"")+(j===choisi?" choisi":"")+'" onclick="deskCalJour(\''+j+'\')"><span data-notr>'+i+'</span><i>'+
      l.slice(0,3).map(function(e){ return '<b style="background:'+eventTypeColor(e.type)+'"></b>'; }).join("")+'</i></button>';
  }
  h+='</div>';
  if(choisi){
    var liste=(jours[choisi]||[]).slice().sort(function(a,b){ return gmHeureCle(a).localeCompare(gmHeureCle(b)); });
    h+='<div class="dk-cal-liste">'+(liste.length?liste.map(function(e){
      return '<button type="button" onclick="calOuvrirEvenement(\''+authEsc(gmJs(e.id))+'\')"><span class="dk-tag" style="background:'+eventTypeColor(e.type)+'">'+authEsc(eventTypeLabel(e.type))+'</span><span data-notr>'+authEsc([e.titre,e.heure].filter(Boolean).join(" · "))+'</span></button>';
    }).join(""):'<div class="dk-vide">Rien ce jour-là.</div>')+'</div>';
  }
  return h+'<button type="button" class="dk-lien" onclick="openCalendrier()">Calendrier complet →</button>';
}
function deskCalPeindre(){
  var c=document.getElementById("dk-cal"); if(c) c.innerHTML=deskCalHtml((typeof getVisibleEvents==="function")?getVisibleEvents():[]);
}
function deskCalMois(n){ DK_CAL.mois+=n; DK_CAL.jour=""; deskCalPeindre(); }
function deskCalJour(j){ DK_CAL.jour=j; deskCalPeindre(); }
// Prochains rendez-vous : 7 ou 30 jours au choix (gardé sur l'appareil). La liste défile seule quand elle dépasse ;
// elle s'arrête sous la souris, au clavier, au doigt, et si l'appareil demande moins d'animations.
var DK_RV_POS=0;
function deskRvMode(){ try{ return localStorage.getItem("gm_dk_rv")==="mensuel"?"mensuel":"hebdo"; }catch(e){ return "hebdo"; } }
function deskRvListe(events,mode){
  var auj=gmAuj(), fin=gmAuj(mode==="mensuel"?30:7);
  return (events||[]).filter(function(e){ return !e.cancelled&&e.statut!=="attente"&&e.date&&evtEncoreActif(e,auj)&&e.date<=fin; }).sort(function(a,b){ return gmRdvCle(a).localeCompare(gmRdvCle(b)); });
}
// « Entraînement U11 » à côté de l'étiquette « Entraînement » : on garde « U11 », le titre n'est plus coupé.
function deskRvTitre(e){ var t=String(e.titre||""), l=String(eventTypeLabel(e.type)||""); return l&&t.length>l.length+1&&t.toLowerCase().indexOf(l.toLowerCase()+" ")===0?t.slice(l.length+1):t; }
function deskRvHtml(events){
  var mode=deskRvMode(), l=deskRvListe(events,mode);
  var h='<div class="dk-rv-tete"><h2>Prochains rendez-vous</h2><div class="as-seg" role="group">'+[["hebdo","Hebdo"],["mensuel","Mensuel"]].map(function(x){ return '<button type="button" class="'+(x[0]===mode?"on":"")+'" aria-pressed="'+(x[0]===mode)+'" onclick="deskRvChoisir(\''+x[0]+'\')">'+x[1]+'</button>'; }).join("")+'</div></div>'+
    '<div class="dk-rv-nb"><b data-notr>'+l.length+'</b> <span>rendez-vous</span> · <span>'+(mode==="mensuel"?"30 prochains jours":"7 prochains jours")+'</span></div>';
  h+=l.length?'<div class="dk-rv-piste"><div class="dk-rv-liste">'+l.map(function(e){
    var j=deskJour(e.date);
    return '<button type="button" class="dk-rv" onclick="calOuvrirEvenement(\''+authEsc(gmJs(e.id))+'\')"><div class="dk-rv-d"><div class="dk-rv-j">'+j.j+'</div><div class="dk-rv-n">'+j.n+'</div><div class="dk-rv-m">'+authEsc(j.m||"")+'</div></div>'+
      '<div style="min-width:0;flex:1;text-align:start"><div class="dk-rv-t"><span class="dk-tag" style="background:'+eventTypeColor(e.type)+'">'+authEsc(eventTypeLabel(e.type))+'</span>'+authEsc(deskRvTitre(e))+'</div>'+
      '<div class="dk-rv-s">'+authEsc([e.heure,e.lieu,e.equipe].filter(Boolean).join(" · "))+'</div></div></button>';
  }).join("")+'</div></div>':'<div class="dk-vide">'+(mode==="mensuel"?"Rien dans les 30 prochains jours.":"Rien dans les 7 prochains jours.")+'</div>';
  return h+'<button type="button" class="dk-lien" onclick="gmDeskOuvrir(\'planning\')">Tout le planning →</button>';
}
function deskRvChoisir(mode){
  try{ localStorage.setItem("gm_dk_rv",mode); }catch(e){} DK_RV_POS=0;
  var c=document.getElementById("dk-rv"); if(!c) return;
  c.innerHTML=deskRvHtml(!gmDeskPerso()?getVisibleEvents():localStorage.getItem("asmb_profile")==="parent"?parentRvEvents():coachRvEvents()); deskRvDefiler();
  var b=c.querySelector(".as-seg .on"); if(b) b.focus({preventScroll:true});
}
function deskRvDefiler(){
  var p=document.querySelector("#dk-rv .dk-rv-piste"), l=p&&p.firstChild; if(!l) return;
  if(l.offsetHeight<=p.clientHeight+4||(window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches)) return;
  var copie=l.cloneNode(true); copie.setAttribute("aria-hidden","true"); Array.prototype.forEach.call(copie.children,function(b){ b.tabIndex=-1; }); p.appendChild(copie);
  var tour=copie.offsetTop-l.offsetTop, pos=Math.min(DK_RV_POS,tour-1), avant=0, attend=0;
  p.scrollTop=pos;
  ["wheel","touchstart","pointerdown"].forEach(function(t){ p.addEventListener(t,function(){ attend=Date.now()+4000; },{passive:true}); });
  (function pas(t){
    if(!p.isConnected) return; // accueil redessiné : cette boucle s'arrête
    if(!p.offsetParent||document.hidden){ avant=0; setTimeout(function(){ requestAnimationFrame(pas); },600); return; }
    var dt=avant&&t?Math.min(64,t-avant):0; avant=t||0;
    if(p.matches(":hover")||p.contains(document.activeElement)||Date.now()<attend||document.querySelector(".gm-sheet,#rj-modale,#gm-visite")) pos=p.scrollTop;
    else { pos+=dt*0.022; p.scrollTop=pos; }
    if(p.scrollTop>=tour){ pos=p.scrollTop-tour; p.scrollTop=pos; }
    DK_RV_POS=pos; requestAnimationFrame(pas);
  })(0);
}
function deskGeste(id){ var g=plusDisponibles().find(function(x){ return x.id===id; }); if(g) g.go(); }
// Carte « Tâches et réunions » du dirigeant (js/11d) : prochaine réunion, puis les tâches à faire, les siennes d'abord.
function deskBureauHtml(){
  var r=bureauReunion(), moi=bureauUid(), auj=gmAuj(), l=bureauOuvertes().slice().sort(function(a,b){ return (b.pour===moi)-(a.pour===moi); });
  return '<h2>Tâches et réunions</h2>'+
    (r?'<div class="dk-bur-r"><b data-notr>'+authEsc(bureauMaj(bureauJour(r.date))+(r.heure?" · "+r.heure.replace(":","h"):""))+'</b><span data-notr>'+authEsc([r.titre,r.lieu].filter(Boolean).join(" · "))+'</span></div>':'<div class="dk-bur-r"><span>Aucune réunion prévue</span></div>')+
    l.slice(0,4).map(function(t){
      return '<div class="dk-todo"><span class="dk-dot" style="background:'+(t.echeance&&t.echeance<auj?"#C0392B":"#E8670A")+'"></span><button type="button" class="dk-todo-t dk-bur-t" onclick="bureauTacheForm(\''+gmJs(t.id)+'\')"><b data-notr>'+authEsc(t.titre||"")+'</b>'+
        '<small>'+(t.pour===moi?'<span>Pour moi</span>':t.pour?'<span data-notr>'+authEsc(bureauNom(t.pour))+'</span>':'<span>Tout le bureau</span>')+(t.echeance?' · <span data-notr>'+authEsc(bureauJour(t.echeance))+'</span>':'')+'</small></button></div>'; }).join("")+
    (l.length?'':'<div class="dk-vide">Aucune tâche en cours.</div>')+
    '<div class="dk-rac"><button type="button" onclick="bureauOuvrir()">Ouvrir le bureau</button><button type="button" onclick="bureauTacheNouvelle()">Nouvelle tâche</button></div>';
}
function deskBureauPeindre(){ var z=document.getElementById("dk-bureau"); if(z) z.innerHTML=deskBureauHtml(); } // appelé aussi par js/11d après un ajout
var DK_BUR=""; // club dont le bureau a été lu (une lecture par minute au plus)
function deskBureauCharger(){
  var cle=window.CURRENT_CLUB_ID+"|"+Math.floor(Date.now()/60000); if(DK_BUR===cle||!window.fbDb) return; DK_BUR=cle;
  bureauCharger();
}
function renderDeskHome(){
  var box=document.getElementById("desk-home"); if(!box) return;
  if(!document.documentElement.classList.contains("gm-desk")||!gmDeskEstDirigeant()){ box.innerHTML=""; return; }
  var auj=gmAuj(), saison=getCurrentSeason();
  var club=(typeof clubLabel==="function")?clubLabel(""):"";
  var players=(typeof getPlayers==="function")?getPlayers():[];
  var lics=(typeof getLicences==="function")?getLicences().filter(function(l){ return !l.saison||l.saison>=saison; }):[];
  var aValider=lics.filter(function(l){return l.statut==="recue";}).length;
  var envoyees=lics.filter(function(l){return l.statut==="envoyee"||l.statut==="ouverte";}).length;
  var impayes=lics.filter(function(l){ var s=(typeof licenceStatutPaiement==="function")?licenceStatutPaiement(l):null; return s==="impaye"||s==="partiel"; });
  var aRelancer=impayes.filter(function(l){ return typeof licencePeutRelancer==="function"&&licencePeutRelancer(l); }).length;
  var chq=(typeof chqTous==="function")?chqTous().filter(function(x){ return x.c.statut!=="depose"&&x.c.encaissement<=auj; }):[];
  var events=(typeof getVisibleEvents==="function")?getVisibleEvents():[];
  var in7=gmAuj(7);
  var semaine=events.filter(function(e){ return !e.cancelled&&e.statut!=="attente"&&evtEncoreActif(e,auj)&&e.date<=in7; });
  var matchs=semaine.filter(function(e){return e.type==="match";}).length;
  var essais=(typeof ESSAIS_NOUVEAUX!=="undefined")?ESSAIS_NOUVEAUX:0;
  var dir=((window.ASMB_USER&&window.ASMB_USER.roles)||[]).indexOf("dirigeant")>=0;
  var premium=typeof hasPremium==="function"&&hasPremium();

  // Chiffres clés
  var k='<div class="dk-kpis">';
  k+=deskCarte("Licenciés",players.length,aValider?'<b style="color:#E8670A">'+aValider+' fiche'+(aValider>1?'s':'')+' à valider</b>':(envoyees?envoyees+" fiche"+(envoyees>1?"s":"")+" en cours":"Saison "+authEsc(saison)),"gmDeskOuvrir('licences')");
  k+=deskCarte("Paiements en attente",impayes.length,(aRelancer?'<b style="color:#b45309">'+aRelancer+' relance'+(aRelancer>1?'s':'')+' possible'+(aRelancer>1?'s':'')+'</b>':"Licences suivies")+(chq.length?' · '+chq.length+' chèque'+(chq.length>1?'s':'')+' à déposer':''),"gmDeskOuvrir('licences')",impayes.length?"#b45309":null);
  k+=deskCarte("Demandes d'essai",essais,essais?"à rappeler par SMS":"Aucune nouvelle demande","ouvrirListeEssais()",essais?"#E8670A":null);
  k+=deskCarte("Cette semaine",semaine.length,matchs?matchs+" match"+(matchs>1?"s":"")+" · "+(semaine.length-matchs)+" autre"+(semaine.length-matchs>1?"s":""):"rendez-vous au planning","gmDeskOuvrir('planning')");
  if(dir&&premium&&typeof getComptabilite==="function"){
    var exD=(typeof comptaExerciceCourant==="function")?comptaExerciceCourant():null;
    var y=exD?exD.label:new Date().getFullYear().toString(), r=0, d=0;
    ((typeof comptaVueLegale==="function")?comptaVueLegale(getComptabilite()):getComptabilite()).forEach(function(l){ var dt=l.date||""; if(l.horsPremium||(exD?(dt<exD.debut||dt>exD.fin):dt.indexOf(y)!==0)) return; if(l.type==="depense") d+=l.montant||0; else r+=l.montant||0; });
    k+=deskCarte("Résultat "+y,(r-d).toFixed(0)+" €",(r).toFixed(0)+" € de recettes · "+d.toFixed(0)+" € de dépenses","gmDeskOuvrir('comptabilite')",(r-d)<0?"var(--red)":null);
  }
  k+='</div>';

  // À faire
  // Même liste que « À traiter » du téléphone et que la fenêtre du jour (js/09e), puis les alertes du planning (js/12b).
  DK_TACHES=dir&&typeof rjTaches==="function"?rjTaches():[];
  var alertes=dir&&typeof plAlertesAFaire==="function"?plAlertesAFaire():[];
  var t='<section class="dk-card"><h2>À faire</h2>';
  t+=DK_TACHES.map(function(x,i){
    return '<div class="dk-todo"><span class="dk-dot" style="background:'+(x.rouge?"#C0392B":"#E8670A")+'"></span><span class="dk-todo-t"><b data-notr>'+x.n+'</b> · <span>'+authEsc(x.lib)+'</span>'+(x.det?' <span data-notr>('+authEsc(x.det)+')</span>':'')+'</span><button type="button" class="dk-btn" onclick="DK_TACHES['+i+'].go()">Voir</button></div>';
  }).join("")+alertes.map(function(x){
    return '<div class="dk-todo"><span class="dk-dot" style="background:'+authEsc(x[0])+'"></span><span class="dk-todo-t">'+authEsc(x[1])+'</span><button type="button" class="dk-btn" onclick="'+x[3]+'">'+authEsc(x[2])+'</button></div>';
  }).join("");
  if(!DK_TACHES.length&&!alertes.length) t+='<div class="dk-vide">Rien en attente. Tout est à jour.</div>';
  t+='</section>';

  // Événements à inscription
  var ins=events.filter(function(e){ return e.inscr&&e.inscr.actif&&(e.dateFin||e.date)>=auj; }).sort(function(a,b){return a.date>b.date?1:-1;}).slice(0,4);
  var ev='';
  if(ins.length){
    ev='<section class="dk-card"><h2>Inscriptions en cours</h2>'+ins.map(function(e){
      return '<div class="dk-evt"><div style="min-width:0;flex:1"><div class="dk-evt-t">'+authEsc(e.titre||"")+'</div>'+
        '<div class="dk-evt-s">'+authEsc(typeof evtDateTxt==="function"?evtDateTxt(e):e.date)+' · <span class="dk-nb" data-eid="'+authEsc(e.id)+'">…</span></div></div>'+
        '<button type="button" class="dk-btn" onclick="evtTableau(\''+gmJs(e.id)+'\')">Inscrits</button>'+
        '<button type="button" class="dk-btn dk-btn-ghost" onclick="evtAffiche(\''+gmJs(e.id)+'\')">Affiche</button></div>';
    }).join("")+'</section>';
  }

  var rv='<section class="dk-card" id="dk-rv">'+deskRvHtml(events)+'</section>';
  var assid='<section class="dk-assid">'+buildAssiduiteChartCard(false)+'</section>';

  // Des gestes, pas des pages (elles sont dans « Toutes les rubriques ») : il n'y a pas de bouton + sur ordinateur.
  var gestes=["recette","facture","message","annonce","score","tache"].map(function(id){ return plusDisponibles().find(function(g){ return g.id===id; }); }).filter(Boolean);
  var rac=!gestes.length?'':'<section class="dk-card dk-gestes"><h2>Raccourcis</h2><div class="dk-rac">'+gestes.map(function(g){
    return '<button type="button"'+(g.id==="recette"||g.id==="facture"?' data-argent="1"':'')+' onclick="deskGeste(\''+gmJs(g.id)+'\')">'+gm3Svg(g.id)+'<span>'+authEsc(g.id==="recette"?"Nouvelle recette ou dépense":g.label)+'</span></button>'; }).join("")+'</div></section>';
  var bur=dir?'<section class="dk-card" id="dk-bureau">'+deskBureauHtml()+'</section>':'';

  var cal='<section class="dk-card" id="dk-cal">'+deskCalHtml(events)+'</section>';

  var date=new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"});
  box.innerHTML=
    '<div class="dk-head"><div><h1>Accueil</h1><div class="dk-sub">'+authEsc(club)+' · saison '+authEsc(saison)+' · '+authEsc(date)+'</div></div>'+
      '<div class="dk-head-act"><button type="button" class="dk-cta" onclick="gmDeskOuvrir(\'planning\');setTimeout(function(){if(typeof showAddEvent===\'function\')showAddEvent();},50)">+ Événement</button>'+
      '<button type="button" class="dk-cta dk-cta-main" onclick="showNewLicence()">+ Fiche d\'inscription</button></div></div>'+
    '<div id="dk-pp"></div>'+k+
    '<div class="dk-cols"><div class="dk-col-a">'+t+assid+ev+rac+cal+'</div><div class="dk-col-b">'+rv+bur+'</div></div>';
  nuitAccueil(box); // thème « Nouveau style » (js/03g-bureau-nuit.js)

  if(dir) deskBureauCharger();
  if(typeof ppAfficher==="function") ppAfficher();
  asPoser(box); deskRvDefiler();
  // Compteurs d'inscrits (lecture des pages publiques)
  if(window.fbGetDoc&&typeof evtPageId==="function"){
    Array.prototype.forEach.call(box.querySelectorAll(".dk-nb"),function(sp){
      var e=ins.find(function(x){return String(x.id)===sp.dataset.eid;});
      window.fbGetDoc(window.fbDoc(window.fbDb,"evt_pages",evtPageId(sp.dataset.eid))).then(function(s){
        var nb=s.exists()?(s.data().nb||0):0, pl=(e&&!e.inscr.parJour&&e.inscr.places)||0;
        sp.textContent=nb+(pl?" / "+pl:"")+" inscrit"+(nb>1?"s":"");
      }).catch(function(){ sp.textContent=""; });
    });
  }
  if(typeof essaisCompter==="function") essaisCompter(renderDeskHome);
}
