/* ═══ JOURS D'UN STAGE : les changer, et ajouter un participant sur place ═══════════════
 * Famille (sans compte) : UNE seule modification par billet, même après la clôture des inscriptions, jusqu'à la fin du
 *   stage. Passe par la fonction serveur evtJours (functions/evt-jours.js) : le code du billet est la clé.
 * Dirigeant et responsable de l'événement : changent les jours autant qu'ils veulent et ajoutent un participant,
 *   inscriptions fermées ou complètes comprises (evt_inscrits, source:"club").
 * Champs du billet : joursModifLe (la famille a utilisé sa modification), joursAvant, regle (somme déjà encaissée quand le
 *   prix a changé après paiement ; null = rien à régulariser). */
var EVTJ_FN="https://europe-west1-asmb-app.cloudfunctions.net/evtJours", EVTJ_VU={};
function evtjJour(){ return (typeof respJourLocal==="function")?respJourLocal():new Date().toISOString().slice(0,10); }
function evtjPeut(e){
  var u=window.ASMB_USER||{};
  return !!e&&((u.roles||[]).indexOf("dirigeant")>=0||(!!u.uid&&(e.responsableUid===u.uid||(typeof respUids==="function"&&respUids(e).indexOf(u.uid)>=0))));
}
// Somme à régulariser quand un billet déjà payé change de prix : > 0 = la famille doit, < 0 = le club rend.
function evtjEcart(x){ return (x&&x.paye&&x.regle!=null)?Math.round(((Number(x.montant)||0)-(Number(x.regle)||0))*100)/100:0; }
// Champs du billet et compteur par jour après un changement fait par le club (aucune limite de places ni de date).
function evtjCalcul(x,page,jours){
  var nv=(page.jours||[]).filter(function(j){ return jours.indexOf(j)>=0; }), av=x.jours||[], nb=Object.assign({},page.nbJ||{});
  nv.forEach(function(j){ if(av.indexOf(j)<0) nb[j]=(nb[j]||0)+1; });
  av.forEach(function(j){ if(nv.indexOf(j)<0) nb[j]=Math.max(0,(nb[j]||0)-1); });
  var t=(page.tarifs||[])[x.tarifIdx], maj={jours:nv,montant:t?evtMontant(t,nv,(page.jours||[]).length):Number(x.montant)||0};
  if(x.paye){ var r=x.regle!=null?Number(x.regle):Number(x.montant)||0; maj.regle=r===maj.montant?null:r; }
  return {insc:maj,nbJ:nb};
}

// ── Famille ───────────────────────────────────────────────────────────
function evtjServeur(d){
  if(window.GM_DEMO) return evtjDemo(d);
  if(typeof fetch!=="function") return Promise.reject("reseau");
  return fetch(EVTJ_FN,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(d)}).then(function(r){
    return r.json().catch(function(){ return {}; }).then(function(j){ if(r.ok&&j&&j.ok) return j; throw j&&j.erreur?j:"reseau"; });
  },function(){ throw "reseau"; });
}
// Démo : pas de serveur, même résultat sur les données de l'appareil.
function evtjDemo(d){
  var pr=window.fbDoc(window.fbDb,"evt_pages",d.pid), br=window.fbDoc(window.fbDb,"evt_inscrits",d.code);
  return Promise.all([window.fbGetDoc(br),window.fbGetDoc(pr)]).then(function(r){
    if(!r[0].exists()||!r[1].exists()) throw {erreur:"billet"};
    var x=r[0].data();
    if(d.action==="etat") return {ok:true,jours:x.jours||[],montant:x.montant,tarifIdx:x.tarifIdx||0,modifie:!!x.joursModifLe};
    if(x.joursModifLe) throw {erreur:"deja"};
    var c=evtjCalcul(x,r[1].data(),d.jours);
    return Promise.all([window.fbUpdateDoc(br,Object.assign({joursModifLe:Date.now()},c.insc)),window.fbUpdateDoc(pr,{nbJ:c.nbJ})])
      .then(function(){ return {ok:true,jours:c.insc.jours,montant:c.insc.montant,tarifIdx:x.tarifIdx||0,modifie:true}; });
  });
}
// La modification est-elle proposée sur ce billet ? (jours au choix, code complet, stage pas fini)
function evtjProposable(b,p){
  return !!(b&&p&&p.parJour&&(b.jours||[]).length&&(p.jours||[]).length>1&&/-[A-Z0-9]{4}$/.test(b.code||"")&&(p.annules||[]).indexOf(b.code)<0&&(p.dateFin||p.date||"")>=evtjJour());
}
function evtjBilletHtml(b,p){
  if(!evtjProposable(b,p)) return "";
  var st='font-size:12.5px;line-height:1.45;color:var(--txt2);text-align:center;margin-top:8px';
  if(b.joursModifies) return '<div class="evtj" style="'+st+'">Vous avez déjà changé vos jours. Pour un autre changement, contactez le club.</div>';
  return '<div class="evtj" style="margin-top:8px"><button data-act="jours" style="width:100%;padding:11px 6px;border-radius:var(--rx);border:1.5px solid var(--dkg);cursor:pointer;font-size:13px;font-weight:800;background:var(--card);color:var(--dkg)">Changer mes jours</button>'+
    '<div style="'+st+'"><b>Une seule fois</b>, même après la fermeture des inscriptions. Gardez le lien de ce billet.</div></div>';
}
// Billet redessiné sur place (page publique, confirmation, appli), et copie de l'appareil mise à jour.
function evtjMaj(root,b,p,pid,r){
  b.jours=r.jours; b.montant=r.montant; b.joursModifies=!!r.modifie; if(r.tarifIdx!=null) b.tarifIdx=r.tarifIdx;
  try{
    var all=JSON.parse(localStorage.getItem("gm_billets")||"{}");
    (all[pid]||[]).forEach(function(x){ if(x.code===b.code){ x.jours=b.jours; x.montant=b.montant; x.joursModifies=b.joursModifies; } });
    localStorage.setItem("gm_billets",JSON.stringify(all));
  }catch(e){}
  var g=root.querySelector('.evt-garder[data-code="'+b.code+'"]'), carte=g&&g.previousElementSibling;
  if(!g||!carte) return;
  carte.outerHTML=evtBilletHtml(b,p); g=root.querySelector('.evt-garder[data-code="'+b.code+'"]'); g.outerHTML=evtBoutonsBillet(b,p,pid);
  evtDessinerQr(root,pid);
}
// À l'affichage : jours réels du billet (le club a pu les changer, ou un autre téléphone). Une fois par ouverture.
function evtjActualiser(root,b,p,pid){
  if(!evtjProposable(b,p)||EVTJ_VU[b.code]) return;
  EVTJ_VU[b.code]=1;
  evtjServeur({action:"etat",pid:pid,code:b.code}).then(function(r){
    if(r.annule||!(r.jours||[]).length) return;
    b.tarifIdx=r.tarifIdx||0; // un billet ouvert par son lien ne connaît pas son tarif
    if(String(r.jours)!==String(b.jours)||r.montant!==Number(b.montant)||!!r.modifie!==!!b.joursModifies) evtjMaj(root,b,p,pid,r);
  }).catch(function(){});
}
var EVTJ_ERREURS={deja:"Vous avez déjà changé vos jours une fois. Contactez le club.",fini:"Le stage est terminé.",passe:"Un jour déjà passé ne peut plus être changé.",
  identique:"Vous n'avez rien changé.",billet:"Billet introuvable ou annulé. Contactez le club.",trop:"Trop d'essais. Réessayez dans une heure."};
function evtjOuvrir(root,b,p,pid){
  var s=gmSheet("Changer mes jours"), sel=(b.jours||[]).slice(), auj=evtjJour();
  var t=document.createElement("div"); t.style.cssText="font-size:13px;line-height:1.5;color:var(--txt);background:rgba(232,103,10,.12);border-radius:var(--rs);padding:10px 12px;margin-bottom:12px";
  t.textContent="Attention : vous ne pouvez changer vos jours qu'une seule fois."; s.body.appendChild(t);
  var box=document.createElement("div"), tot=document.createElement("div"); tot.style.cssText="font-size:15px;font-weight:900;color:var(--dkg);margin:6px 0 4px";
  s.body.appendChild(box); s.body.appendChild(tot);
  var tarif=(p.tarifs||[])[b.tarifIdx];
  function peindre(){ tot.textContent=tarif?evtTotalTxt(tarif,sel,(p.jours||[]).length):""; }
  // Jours passés : on ne les montre pas, ils restent comme ils sont. Un jour complet reste cochable s'il est déjà à nous.
  var passes=(b.jours||[]).filter(function(j){ return j<auj; }), venir=(p.jours||[]).filter(function(j){ return j>=auj; });
  var nb=Object.assign({},p.nbJ||{}); (b.jours||[]).forEach(function(j){ nb[j]=Math.max(0,(nb[j]||0)-1); });
  var choix=sel.filter(function(j){ return j>=auj; });
  function suivre(){ sel=passes.concat(choix); peindre(); }
  evtSelecteurJours(box,{jours:venir,nbJ:nb,places:p.places||0},choix,suivre); suivre();
  var go=gmBtn("Valider mes nouveaux jours","primary",function(btn){
    if(!sel.length) return askAlert("Choisissez au moins un jour.");
    if(String(sel.slice().sort())===String((b.jours||[]).slice().sort())) return askAlert(EVTJ_ERREURS.identique);
    askConfirm("Nouveaux jours : "+evtJoursTxt(sel.slice().sort(),(p.jours||[]).length)+". Vous ne pourrez plus les changer ensuite.",{confirmText:"Valider"}).then(function(ok){
      if(!ok) return;
      btn.disabled=true;
      evtjServeur({action:"modifier",pid:pid,code:b.code,jours:sel.slice().sort()}).then(function(r){
        s.modal.remove(); evtjMaj(root,b,p,pid,r); showToast("Jours enregistrés");
      }).catch(function(err){
        btn.disabled=false;
        var c=err&&err.erreur;
        askAlert(c==="complet"?"Désolé, "+evtJourTxt(err.jour,true)+" est complet. Choisissez un autre jour.":EVTJ_ERREURS[c]||"Le changement n'a pas fonctionné. Vérifiez la connexion et réessayez.");
      });
    });
  });
  go.style.cssText+=";width:100%;padding:14px;font-size:14px;margin-top:10px"; s.body.appendChild(go);
}

// ── Dirigeant et responsable ──────────────────────────────────────────
// Listes figées des bénévoles à l'entrée : remises à jour après un ajout ou un changement.
function evtjMajEntree(eid){
  if(typeof entreeListeFigee!=="function") return Promise.resolve();
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"evt_entrees"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID))).then(function(sn){
    var ids=[]; sn.forEach(function(d){ if(String(d.data().eventId)===String(eid)) ids.push(d.id); });
    if(!ids.length) return;
    return entreeListeFigee(eid).then(function(l){ return Promise.all(ids.map(function(id){ return window.fbUpdateDoc(window.fbDoc(window.fbDb,"evt_entrees",id),{liste:l,majLe:Date.now()}); })); });
  }).catch(function(){});
}
function evtjModifier(x,e,page,fini){
  var s=gmSheet("Jours de "+(x.prenom||"")), sel=(x.jours||[]).slice(), box=document.createElement("div"), tot=document.createElement("div");
  tot.style.cssText="font-size:15px;font-weight:900;color:var(--dkg);margin:6px 0 4px"; s.body.appendChild(box); s.body.appendChild(tot);
  var pg=Object.assign({},page,{jours:(page.jours&&page.jours.length)?page.jours:evtJoursPlage(e.date,e.dateFin)}), tarif=(pg.tarifs||[])[x.tarifIdx];
  function peindre(){ tot.textContent=tarif?evtTotalTxt(tarif,sel,pg.jours.length):""; }
  evtSelecteurJours(box,{jours:pg.jours,nbJ:{},places:0},sel,peindre); peindre();
  gmRow(s.body).appendChild(gmBtn("Enregistrer","primary",function(btn){
    if(!sel.length) return askAlert("Choisissez au moins un jour. Pour retirer l'enfant du stage, utilisez « Annuler ».");
    btn.disabled=true;
    var ref=window.fbDoc(window.fbDb,"evt_pages",evtPageId(e.id));
    window.fbGetDoc(ref).then(function(sn){
      var c=evtjCalcul(x,Object.assign({},pg,{nbJ:sn.exists()?sn.data().nbJ||{}:{}}),sel), b=window.fbWriteBatch();
      b.update(window.fbDoc(window.fbDb,"evt_inscrits",x._id),c.insc); if(sn.exists()) b.update(ref,{nbJ:c.nbJ});
      return b.commit().then(function(){ Object.assign(x,c.insc); page.nbJ=c.nbJ; s.modal.remove(); showToast("Jours enregistrés"); fini(); evtjMajEntree(e.id); });
    }).catch(function(err){ btn.disabled=false; askAlert("Erreur : "+((err&&err.code)||err)); });
  }));
}
// Différence de prix réglée (payée par la famille ou rendue par le club) : la ligne de comptabilité prend le nouveau montant.
function evtjSolder(x,e,fini){
  var d=evtjEcart(x);
  askConfirm(d>0?"Vous avez reçu "+evtPrix(d)+" en plus ?":"Vous avez rendu "+evtPrix(-d)+" ?",{confirmText:"Oui, c'est réglé"}).then(function(ok){
    if(!ok) return;
    window.fbUpdateDoc(window.fbDoc(window.fbDb,"evt_inscrits",x._id),{regle:null}).then(function(){ x.regle=null; return evtMarquerPaye(x,e,true); }).then(fini)
      .catch(function(err){ askAlert("Erreur : "+((err&&err.code)||err)); });
  });
}
function evtjAjouter(e,page,fini,aLaMain){
  if(e.type==="stage"&&!aLaMain&&typeof ajlDisponible==="function"&&ajlDisponible()) return ajlOuvrir(e,page,fini);
  var s=gmSheet(e.type==="stage"?"Ajouter un enfant":"Ajouter une personne");
  var parJour=!!e.inscr.parJour, jours=parJour?((page.jours&&page.jours.length)?page.jours:evtJoursPlage(e.date,e.dateFin)):[], tarifs=e.inscr.tarifs||[], modes=e.inscr.modes||[];
  var auj=evtjJour(), sel=jours.filter(function(j){ return j>=auj; }), tIdx=0, mode=modes.length===1?modes[0]:null, genre="", demG=!!page.genre;
  if(!sel.length) sel=jours.slice();
  s.body.insertAdjacentHTML("beforeend",
    '<div class="form-group"><label class="form-label" for="ja-prenom">Prénom</label><input class="form-input" id="ja-prenom" maxlength="40" autocomplete="off"></div>'+
    '<div class="form-group"><label class="form-label" for="ja-nom">Nom</label><input class="form-input" id="ja-nom" maxlength="60" autocomplete="off"></div>'+
    '<div class="form-group"><label class="form-label" for="ja-naiss">Date de naissance</label><input class="form-input" id="ja-naiss" type="date"></div>'+
    '<div class="form-group"><label class="form-label" for="ja-tel">Téléphone (parent si mineur)</label><input class="form-input" id="ja-tel" type="tel" maxlength="20" autocomplete="off" placeholder="0612345678"></div>');
  var zone=document.createElement("div"); s.body.appendChild(zone);
  function chip(on){ return "padding:9px 14px;border-radius:20px;font-size:13px;font-weight:700;cursor:pointer;border:2px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)"); }
  function montant(){ var t=tarifs[tIdx]; return !t?0:parJour?evtMontant(t,sel,jours.length):Number(t.prix)||0; }
  function choix(titre,l,actif,poser){
    gmSection(zone,titre); var r=document.createElement("div"); r.style.cssText="display:flex;flex-wrap:wrap;gap:8px"; zone.appendChild(r);
    l.forEach(function(o){ var b=document.createElement("button"); b.type="button"; b.style.cssText=chip(actif===o[0]); b.textContent=o[1]; b.addEventListener("click",function(){ poser(o[0]); peindre(); }); r.appendChild(b); });
  }
  function peindre(){
    zone.innerHTML="";
    if(demG) choix("Fille ou garçon",[["F","Fille"],["M","Garçon"]],genre,function(v){ genre=v; });
    if(tarifs.length>1) choix("Tarif",tarifs.map(function(t,i){ return [i,t.nom+" · "+(t.prix?evtPrix(t.prix)+(parJour?" / jour":""):"Gratuit")]; }),tIdx,function(v){ tIdx=v; });
    if(parJour){
      gmSection(zone,"Jours choisis"); var jb=document.createElement("div"); zone.appendChild(jb);
      evtSelecteurJours(jb,{jours:jours,nbJ:{},places:0},sel,peindre);
      var tt=document.createElement("div"); tt.style.cssText="font-size:15px;font-weight:900;color:var(--dkg);margin-top:6px"; tt.textContent=tarifs[tIdx]?evtTotalTxt(tarifs[tIdx],sel,jours.length):""; zone.appendChild(tt);
    }
    if(montant()>0&&modes.length) choix("Paiement",modes.map(function(m){ return [m,EVT_MODES[m]||m]; }),mode,function(v){ mode=v; });
  }
  peindre();
  var go=gmBtn("Ajouter au stage","primary",function(btn){
    var v=function(id){ return document.getElementById(id).value.trim(); }, tel=v("ja-tel").replace(/[\s.\-()]/g,"");
    if(!v("ja-prenom")||!v("ja-nom")) return askAlert("Indiquez le prénom et le nom.");
    var err=evtNaissanceVerif(v("ja-naiss"),""); if(err) return askAlert(err);
    if(!/^[+]?[0-9]{9,15}$/.test(tel)) return askAlert("Numéro de téléphone invalide.");
    if(demG&&!genre) return askAlert("Indiquez fille ou garçon.");
    if(parJour&&!sel.length) return askAlert("Choisissez au moins un jour.");
    var m=montant(); if(m>0&&!mode) return askAlert("Choisissez le mode de paiement.");
    var t=tarifs[tIdx]||{}, code=evtCode(e.type);
    var d={eventId:String(e.id),prenom:v("ja-prenom"),nom:v("ja-nom"),naissance:v("ja-naiss"),tel:tel,tarifIdx:tIdx,tarifNom:String(t.nom||"").slice(0,40),montant:m,
      mode:m>0?mode:"gratuit",statut:"inscrit",paye:false,present:false,source:"club",auteurUid:(window.ASMB_USER&&window.ASMB_USER.uid)||"",at:window.fbServerTimestamp()};
    if(parJour) d.jours=sel.slice().sort();
    if(demG) d.genre=genre;
    btn.disabled=true;
    var ref=window.fbDoc(window.fbDb,"evt_pages",evtPageId(e.id));
    window.fbGetDoc(ref).then(function(sn){
      var b=window.fbWriteBatch(); b.set(window.fbDoc(window.fbDb,"evt_inscrits",code),d);
      if(sn.exists()){ var nj=Object.assign({},sn.data().nbJ||{}); (d.jours||[]).forEach(function(j){ nj[j]=(nj[j]||0)+1; }); b.update(ref,{nb:(sn.data().nb||0)+1,nbJ:nj}); }
      return b.commit();
    }).then(function(){ s.modal.remove(); showToast("Ajouté à la liste"); evtjMajEntree(e.id); fini(code); })
      .catch(function(er){ btn.disabled=false; askAlert("Erreur : "+((er&&er.code)||er)); });
  });
  go.style.cssText+=";width:100%;padding:14px;font-size:14px;margin-top:16px"; if(e.type!=="stage") go.textContent="Ajouter"; s.body.appendChild(go);
}
