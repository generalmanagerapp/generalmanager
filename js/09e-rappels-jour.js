// ═══ FENÊTRES DU JOUR (première ouverture de la journée) ═══════════════
// 1. Dirigeant, sur son accueil : « À faire aujourd'hui » (licences en attente, paiements à
//    relancer, convocations à envoyer, familles sans réponse pour un match de la semaine).
//    Une fois par jour et par club, seulement s'il y a quelque chose. Chaque ligne ouvre l'écran.
// 2. Parent, sur son accueil : « Match demain » (ou aujourd'hui) quand son enfant est attendu et
//    qu'il n'a pas encore répondu. Présent / Absent en un appui (repRepondre, js/14s), ou Plus tard.
//    Une fois par jour tant qu'il n'a pas répondu.
// Rien n'est envoyé à personne : ce sont des rappels à l'écran.
var RJ_DELAI=2500; // laisse le temps à la synchro de ramener licences, matchs et réponses

function rjJour(){ var d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function rjCle(k){ return "gm_rj_"+k+"_"+(window.CURRENT_CLUB_ID||"club")+"_"+rjJour(); }
function rjDejaVu(k){ try{ return !!localStorage.getItem(rjCle(k)); }catch(e){ return true; } }
function rjMarquer(k){ try{ localStorage.setItem(rjCle(k),"1"); }catch(e){} }
function rjTr(t){ return typeof gmT==="function"?gmT(t):t; }

// Appelé par showScr (js/03-nav-portal.js).
function rjVerifier(id){
  if(window.SUPPORT_MODE||document.getElementById("rj-modale")) return;
  if(typeof annivVerifier==="function") annivVerifier(id); // anniversaire de l'enfant (js/09f)
  if(id==="parent-home"&&typeof benevAppelParents==="function") setTimeout(benevAppelParents,1500); // un enfant s'est inscrit comme bénévole (js/14v)
  var p=localStorage.getItem("asmb_profile");
  var k=(id==="portal"&&p==="dirigeant")?"dir":(id==="parent-home"&&p==="parent")?"par":"";
  // Fiches reçues par le QR : comptées toutes les 5 minutes au plus, pour « À traiter ».
  if(k==="dir"&&typeof fichesRecuesCompter==="function"&&Date.now()-(window.__fichesVues||0)>300000){
    window.__fichesVues=Date.now(); fichesRecuesCompter().then(function(n){ if(n&&typeof gm3Remplir==="function"&&gm3Actif()) gm3Remplir(); });
  }
  if(k==="dir"&&typeof essaisCompter==="function") essaisCompter(function(){ buildPortal(); });
  if(!k||rjDejaVu(k)) return;
  clearTimeout(window.__rjT);
  if(k==="dir"&&typeof benevInvitesCharger==="function") benevInvitesCharger();
  window.__rjT=setTimeout(function(){
    if(document.querySelector(".gm-sheet")){ window.__rjT=setTimeout(function(){ rjVerifier((document.querySelector(".scr.on")||{id:""}).id.replace("scr-","")); },4000); return; } // jamais deux fenêtres l'une sur l'autre
    var on=document.querySelector(".scr.on");
    if(!on||on.id!=="scr-"+id||rjDejaVu(k)||document.getElementById("rj-modale")) return;
    if(k==="dir") rjDirigeant(); else rjParent();
  },RJ_DELAI);
}

function rjModale(contenu){
  var ov=document.createElement("div"); ov.id="rj-modale";
  ov.style.cssText="position:fixed;inset:0;z-index:320;background:rgba(10,15,25,.55);display:flex;align-items:center;justify-content:center;padding:16px";
  var box=document.createElement("div");
  box.setAttribute("role","dialog"); box.setAttribute("aria-modal","true");
  box.style.cssText="background:var(--card);color:var(--txt);border-radius:22px;padding:22px 20px 16px;width:100%;max-width:420px;max-height:calc(88*var(--vh,1vh));overflow-y:auto;box-shadow:0 20px 50px rgba(0,0,0,.35)";
  box.addEventListener("click",function(e){ e.stopPropagation(); });
  ov.addEventListener("click",function(){ ov.remove(); });
  ov.appendChild(box); document.body.appendChild(ov);
  contenu(box,function(){ ov.remove(); });
}
function rjBouton(txt,principal,fn){
  var b=document.createElement("button"); b.type="button"; b.textContent=txt;
  b.style.cssText="width:100%;min-height:50px;border-radius:14px;font:inherit;font-weight:900;font-size:15px;cursor:pointer;margin-top:8px;"+
    (principal?"border:0;background:var(--dkg);color:#fff":"border:2px solid var(--bdr);background:var(--card);color:var(--txt)");
  b.addEventListener("click",fn);
  return b;
}
function rjDateLongue(){
  try{ return new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}).toUpperCase(); }catch(e){ return ""; }
}

// ── 1. Dirigeant ──────────────────────────────────────────────────────
function rjMatchsSemaine(){
  var auj=rjJour(), fin=gmAuj(7);
  return getEvents().filter(function(e){ return e.type==="match"&&!e.cancelled&&e.date>=auj&&e.date<=fin&&e.statut!=="attente"; })
    .sort(function(a,b){ return gmRdvCle(a)<gmRdvCle(b)?-1:1; });
}
function rjTaches(){
  var t=[];
  var perm=function(m){ return typeof hasModulePermission!=="function"||hasModulePermission(m); };
  if(perm("licences")&&typeof getLicences==="function"){
    var saison=typeof getCurrentSeason==="function"?getCurrentSeason():"";
    var lics=getLicences().filter(function(l){ return !l.saison||!saison||l.saison>=saison; });
    // Seulement ce que le club peut faire : une fiche envoyée mais pas encore remplie attend la famille.
    var att=lics.filter(function(l){ return l.statut==="recue"; }).length;
    if(att) t.push({ic:"🪪",lib:"Licences à valider",n:att,go:function(){ showPendingLicences("recue"); }});
    if(typeof licenceStatutPaiement==="function"){
      var imp=lics.filter(function(l){ var s=licenceStatutPaiement(l); return (s==="impaye"||s==="partiel")&&(typeof licencePeutRelancer!=="function"||licencePeutRelancer(l)); }).length;
      if(imp) t.push({ic:"💶",lib:"Paiements à relancer",n:imp,rouge:true,go:function(){
        openAdminModule("licences");
        if(typeof licShowImpayesOnly!=="undefined"){ licShowImpayesOnly=true; if(typeof buildLicences==="function") buildLicences(); }
      }});
    }
  }
  if(window.__fichesRecues&&perm("licences")) t.push({ic:"📥",lib:"Fiches d'inscription reçues",n:window.__fichesRecues,go:function(){ openFichesRecues(); }});
  if(perm("licences")&&typeof ESSAIS_NOUVEAUX!=="undefined"&&ESSAIS_NOUVEAUX) t.push({ic:"👋",lib:"Demandes de séance d'essai",n:ESSAIS_NOUVEAUX,go:function(){ ouvrirListeEssais(); }});
  if(typeof chqTous==="function"&&typeof chqPeutCompta==="function"&&chqPeutCompta()){
    var chq=chqTous().filter(function(x){ return x.c.statut!=="depose"&&x.c.encaissement<=rjJour(); });
    if(chq.length) t.push({ic:"🏦",lib:"Chèques à déposer en banque",det:chqEuro(chq.reduce(function(s,x){ return s+(Number(x.c.montant)||0); },0)),n:chq.length,go:function(){ ouvrirRemiseBanque(); }});
  }
  if(perm("planning")&&typeof getPendingEvents==="function"){
    var prop=getPendingEvents().filter(function(e){ return !e.cancelled&&evtEncoreActif(e,rjJour()); });
    if(prop.length) t.push({ic:"📅",lib:"Événements proposés par un coach",n:prop.length,go:function(){ rjChoisirMatch(prop,calOuvrirEvenement,"Choisir l'événement"); }});
  }
  if(window.__accesRelance&&typeof actOuvrir==="function") t.push({ic:"📲",lib:"Familles sans compte à relancer",n:window.__accesRelance,go:function(){ actOuvrir(); }});
  if(window.__invitesBenAttente) t.push({ic:"✉️",lib:"Invitations bénévoles sans réponse",n:window.__invitesBenAttente,go:function(){ if(typeof benevInvitesRelance==="function") benevInvitesRelance(); }});
  if(typeof benevAppelNouveaux==="function"&&perm("planning")){
    var nv=benevAppelNouveaux(), nn=nv.reduce(function(a,x){ return a+x.n; },0);
    if(nn) t.push({ic:"📣",lib:"Nouvelles inscriptions à vos appels à bénévoles",n:nn,go:function(){ benevAppelChoisir(nv,function(id){ benOuvrir(id); },"Choisir l'événement"); }});
    var mq=benevAppelManques();
    if(mq.length) t.push({ic:"🙋",lib:"Postes de bénévoles encore vides (dans 3 jours ou moins)",n:mq.reduce(function(a,x){ return a+x.reste; },0),rouge:true,go:function(){ benevAppelChoisir(mq,benevAppelRelancer,"Relancer l'appel"); }});
  }
  // Tâches du bureau données au dirigeant (js/11d) : lues une fois, puis à chaque ouverture du Bureau.
  if(typeof bureauMiennes==="function"&&localStorage.getItem("asmb_profile")==="dirigeant"){
    if(!BUREAU_LU&&window.fbGetDocs){ BUREAU_LU=true; bureauCharger(function(){ if(bureauMiennes().length&&document.getElementById("scr-portal").classList.contains("on")) buildPortal(); }); }
    var bt=bureauMiennes().length; if(bt) t.push({ic:"📌",lib:"Vos tâches du bureau",n:bt,go:function(){ bureauOuvrir(); }});
  }
  var matchs=rjMatchsSemaine();
  var sansConvoc=matchs.filter(function(e){ return e.equipe&&!(e.convocations||[]).length; });
  if(sansConvoc.length) t.push({ic:"📋",lib:"Convocations à envoyer",n:sansConvoc.length,go:function(){ rjChoisirMatch(sansConvoc,showConvocation); }});
  if(typeof repBilan==="function"){
    var avecConvoc=matchs.filter(function(e){ return (e.convocations||[]).length; });
    var sans=0, concernes=[];
    avecConvoc.forEach(function(e){ var n=repBilan(e).sans.length; if(n){ sans+=n; concernes.push(e); } });
    if(sans) t.push({ic:"✋",lib:"Familles sans réponse (matchs de la semaine)",n:sans,go:function(){ rjChoisirMatch(concernes,repOuvrir); }});
  }
  return t;
}
// Alertes du planning (js/12b) : bénévoles manquants, conflits de salle, coachs absents.
function rjAlertes(){ try{ return typeof plAlertesAFaire==="function"?plAlertesAFaire():[]; }catch(e){ return []; } }
var RJ_CARTE=[];
// Carte « À traiter » de l'accueil en affichage « Classique ».
function rjCarteAccueil(){
  RJ_CARTE=rjTaches(); if(!RJ_CARTE.length) return "";
  return '<div style="margin-top:10px;background:var(--card);border:1px solid var(--bdr);border-radius:18px;padding:12px 14px 4px;box-shadow:0 2px 8px var(--shadow)">'+
    '<div style="font-size:10px;font-weight:800;color:var(--mut);text-transform:uppercase;letter-spacing:1px;margin-bottom:6px">À traiter</div>'+
    RJ_CARTE.map(function(x,i){
      return '<button type="button" onclick="RJ_CARTE['+i+'].go()" style="width:100%;min-height:46px;display:flex;align-items:center;gap:10px;padding:6px 0;border:0;border-top:1px solid var(--bdr);background:none;color:var(--txt);font:inherit;text-align:start;cursor:pointer">'+
        '<span style="font-size:18px" aria-hidden="true">'+x.ic+'</span><span style="flex:1;min-width:0;font-size:13.5px;font-weight:700"><span>'+authEsc(x.lib)+'</span>'+(x.det?' <small data-notr style="color:var(--mut)">'+authEsc(x.det)+'</small>':'')+'</span>'+
        '<b data-notr style="font-size:15px">'+x.n+'</b><span aria-hidden="true" style="color:var(--mut)">›</span></button>';
    }).join("")+'</div>';
}
function rjChoisirMatch(l,ouvrir,titre){
  if(l.length===1){ ouvrir(l[0].id); return; }
  var s=gmSheet(titre||"Choisir le match");
  l.forEach(function(e){
    var b=document.createElement("button"); b.type="button"; b.className="gm-plus-choix";
    var jour=(typeof plJourCourt==="function"?plJourCourt(e.date):e.date)+(e.heure?" · "+e.heure:"");
    b.innerHTML='<span style="display:block;font-weight:800" data-notr><span data-noic>'+authEsc(e.titre||"")+'</span></span><span style="display:block;font-size:12px;color:var(--mut)">'+authEsc(jour)+'</span>';
    b.addEventListener("click",function(){ s.modal.remove(); ouvrir(e.id); });
    s.body.appendChild(b);
  });
}
function rjConseilSecurite(){
  if(window.GM_DEMO||window.SUPPORT_MODE||typeof mfaActive!=="function") return false;
  try{ if(mfaActive()) return false; var j=Number(localStorage.getItem("gm_conseil_mfa")||0); if(j&&Date.now()<j) return false; }catch(e){ return false; }
  return !!(window.fbAuth&&window.fbAuth.currentUser);
}
function rjDirigeant(){
  var t=rjTaches(), al=rjAlertes();
  if(!t.length&&!al.length) return; // rien à faire (ou données pas encore arrivées) : on revérifiera au prochain passage
  rjMarquer("dir");
  if(typeof benevAppelVu==="function") benevAppelVu();
  rjModale(function(box,fermer){
    var d=document.createElement("div"); d.style.cssText="font-size:12px;font-weight:800;color:var(--dkg);letter-spacing:.04em"; d.textContent=rjDateLongue();
    var h=document.createElement("div"); h.style.cssText="font-weight:900;font-size:21px;margin:2px 0 14px"; h.textContent="À faire aujourd'hui";
    box.appendChild(d); box.appendChild(h);
    t.forEach(function(x){
      var b=document.createElement("button"); b.type="button"; b.className="rj-tache";
      b.style.cssText="width:100%;display:flex;align-items:center;gap:12px;min-height:56px;padding:8px 14px;margin-bottom:8px;border-radius:14px;border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font:inherit;cursor:pointer;text-align:left";
      b.innerHTML='<span style="font-size:22px" aria-hidden="true">'+x.ic+'</span><span style="flex:1;font-weight:700;font-size:14px">'+authEsc(rjTr(x.lib))+'</span>'+
        '<span style="min-width:30px;height:30px;border-radius:15px;padding:0 8px;background:'+(x.rouge?'var(--red,#c0392b)':'var(--dkg)')+';color:#fff;font-weight:900;display:flex;align-items:center;justify-content:center" data-notr>'+x.n+'</span><span style="color:var(--mut)" aria-hidden="true">›</span>';
      b.addEventListener("click",function(){ fermer(); try{ x.go(); }catch(e){ if(typeof gmSignalerErreur==="function") gmSignalerErreur(e,"rj:"+x.lib); } });
      box.appendChild(b);
    });
    al.forEach(function(x){
      var b=document.createElement("button"); b.type="button"; b.className="rj-tache"; b.setAttribute("onclick",x[3]); b.addEventListener("click",fermer);
      b.style.cssText="width:100%;display:flex;align-items:center;gap:12px;min-height:52px;padding:8px 14px;margin-bottom:8px;border-radius:14px;border:1px solid var(--bdr);background:var(--bg);color:var(--txt);font:inherit;cursor:pointer;text-align:left";
      b.innerHTML='<span aria-hidden="true" style="width:10px;height:10px;border-radius:50%;flex:none;margin:0 6px;background:'+authEsc(x[0])+'"></span><span style="flex:1;font-size:13px;line-height:1.35">'+authEsc(x[1])+'</span><span style="color:var(--mut)" aria-hidden="true">›</span>';
      box.appendChild(b);
    });
    // Conseil (pas une tâche) : la double authentification, tant qu'elle n'est pas activée et pas écartée (30 jours).
    var cs=rjConseilSecurite();
    if(cs){
      var c=document.createElement("div"); c.style.cssText="margin:14px 0 10px;padding:12px 14px;border-radius:14px;background:color-mix(in srgb, var(--dkg) 8%, transparent);border:1px solid var(--bdr)";
      c.innerHTML='<div style="font-size:11px;font-weight:800;letter-spacing:.06em;color:var(--dkg);text-transform:uppercase">Conseil</div>'
        +'<div style="font-weight:800;font-size:14px;margin-top:4px">Protégez votre compte avec la double authentification</div>'
        +'<div style="font-size:12.5px;color:var(--txt2);line-height:1.45;margin-top:4px">Un code à 6 chiffres en plus du mot de passe. Votre compte ouvre toutes les données du club.</div>';
      var r=document.createElement("div"); r.style.cssText="display:flex;gap:8px;margin-top:10px";
      var a=rjBouton("Activer",true,function(){ fermer(); if(typeof mfaOuvrir==="function") mfaOuvrir(); });
      var z=rjBouton("Pas maintenant",false,function(){ try{ localStorage.setItem("gm_conseil_mfa",String(Date.now()+30*86400000)); }catch(e){} c.remove(); });
      a.style.flex="1"; z.style.flex="1"; r.appendChild(a); r.appendChild(z); c.appendChild(r); box.appendChild(c);
    }
    box.appendChild(rjBouton("Plus tard",false,fermer));
    var n=document.createElement("div"); n.style.cssText="text-align:center;font-size:11px;color:var(--mut);margin-top:10px"; n.textContent="Affiché une fois par jour, à la première ouverture.";
    box.appendChild(n);
  });
}

// ── 2. Parent ─────────────────────────────────────────────────────────
// Match aujourd'hui ou demain, enfant attendu (convoqué, sinon dans l'équipe), sans réponse.
function rjMatchParent(){
  if(typeof getParentChildren!=="function"||typeof repAttendus!=="function") return null;
  var enfants=getParentChildren(); if(!enfants.length) return null;
  var auj=rjJour(), dem=gmAuj(1);
  var l=getEvents().filter(function(e){ return e.type==="match"&&!e.cancelled&&e.statut!=="attente"&&(e.date===auj||e.date===dem); })
    .sort(function(a,b){ return gmRdvCle(a)<gmRdvCle(b)?-1:1; });
  for(var i=0;i<l.length;i++){
    var e=l[i], att=repAttendus(e);
    var sans=enfants.filter(function(c){ return att.indexOf(String(c.id))>=0 && !repStatut(repDe(e.id,c.id)); });
    if(sans.length) return {e:e,enfants:sans};
  }
  return null;
}
function rjParent(){
  var m=rjMatchParent();
  if(!m) return;
  rjMarquer("par");
  var e=m.e;
  rjModale(function(box,fermer){
    var d=document.createElement("div"); d.style.cssText="font-size:12px;font-weight:800;color:var(--red,#c0392b);letter-spacing:.04em";
    d.textContent=e.date===rjJour()?rjTr("MATCH AUJOURD'HUI"):rjTr("MATCH DEMAIN");
    var h=document.createElement("div"); h.style.cssText="font-weight:900;font-size:21px;margin:2px 0 6px;line-height:1.25"; h.setAttribute("data-notr",""); h.textContent=e.titre||"Match";
    var q=document.createElement("div"); q.style.cssText="font-size:14px;color:var(--txt2,var(--mut));margin-bottom:4px";
    var rdv=(typeof rdvTimeFor==="function")?rdvTimeFor(e):null;
    q.textContent=(typeof plJourCourt==="function"?plJourCourt(e.date):e.date)+(e.heure?" · "+e.heure:"")+(rdv?" · RDV "+rdv.txt:"");
    box.appendChild(d); box.appendChild(h); box.appendChild(q);
    if(e.lieu){ var li=document.createElement("div"); li.style.cssText="font-size:14px;color:var(--mut);margin-bottom:6px"; li.setAttribute("data-notr",""); li.textContent=e.lieu; box.appendChild(li); }
    m.enfants.forEach(function(c){
      var bloc=document.createElement("div"); bloc.style.cssText="margin-top:14px";
      var t=document.createElement("div"); t.style.cssText="font-size:14px;font-weight:800;margin-bottom:8px";
      var nom=document.createElement("span"); nom.setAttribute("data-notr",""); nom.textContent=(c.prenom||"Mon enfant");
      t.appendChild(nom); t.appendChild(document.createTextNode(" · ")); var r=document.createElement("span"); r.textContent=rjTr("réponse attendue"); r.style.color="#E8670A"; t.appendChild(r);
      var row=document.createElement("div"); row.style.cssText="display:flex;gap:10px";
      var mk=function(val,lib,coul){
        var b=document.createElement("button"); b.type="button"; b.textContent=lib;
        b.style.cssText="flex:1;min-height:50px;border-radius:14px;font:inherit;font-weight:900;font-size:15px;cursor:pointer;"+(val==="present"?"border:0;background:"+coul+";color:#fff":"border:2px solid "+coul+";background:var(--card);color:"+coul);
        b.addEventListener("click",function(){
          var reste=m.enfants.filter(function(x){ return x!==c; });
          Promise.resolve(repRepondre(e.id,c.id,val)).then(function(){
            if(repStatut(repDe(e.id,c.id))){ bloc.remove(); m.enfants=reste; if(!reste.length) fermer(); }
          });
        });
        return b;
      };
      row.appendChild(mk("present","✓ Présent(e)","var(--ltg)")); row.appendChild(mk("absent","✕ Absent(e)","#C0392B"));
      bloc.appendChild(t); bloc.appendChild(row); box.appendChild(bloc);
    });
    box.appendChild(rjBouton("Plus tard",false,fermer));
    var n=document.createElement("div"); n.style.cssText="text-align:center;font-size:11px;color:var(--mut);margin-top:10px"; n.textContent="Affiché une fois par jour tant que vous n'avez pas répondu.";
    box.appendChild(n);
  });
}
