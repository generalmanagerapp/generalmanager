/* ===== 14ba-ajout-licencies.js — Ajouter au stage des licenciés, choisis par catégorie =====
 * « Ajouter un enfant » sur un stage : on coche les enfants, on choisit tarif et paiement une fois.
 * Nom, naissance et téléphone viennent de la fiche de licence ; le billet garde playerId (évaluations).
 * Ensuite, chaque famille reçoit son code : message dans l'appli si le parent a un compte, sinon SMS / WhatsApp.
 * « Hors club » ouvre la saisie à la main (evtjAjouter, 14b-jours.js).
 */
// Fonction pure, testée (tests/metier/ajout-licencies.test.js). ficheDe = { playerId: fiche validée ou non }.
function ajlCandidats(players, ficheDe, inscrits){
  var pris={}, noms={};
  (inscrits||[]).forEach(function(x){
    if(!x||x.statut==="annule") return;
    if(x.playerId) pris[String(x.playerId)]=1;
    noms[evalNorm(x.prenom)+"|"+evalNorm(x.nom)]=1;
  });
  return (players||[]).filter(function(p){ return p&&!p.suspendu&&p.cat; }).map(function(p){
    var f=ficheDe[String(p.id)]||{};
    var naiss=f.naissance||p.naissance||"";
    return {id:String(p.id), prenom:p.prenom||"", nom:p.nom||"", cat:p.cat,
      naissance:/^\d{4}-\d{2}-\d{2}$/.test(naiss)?naiss:"",
      tel:String(f.respTel||f.telephone||f.resp2Tel||p.telephone||p.phone||"").replace(/[\s.\-()]/g,""),
      inscrit:!!(pris[String(p.id)]||noms[evalNorm(p.prenom)+"|"+evalNorm(p.nom)])};
  }).sort(function(a,b){ return evalNorm(a.nom).localeCompare(evalNorm(b.nom))||evalNorm(a.prenom).localeCompare(evalNorm(b.prenom)); });
}
function ajlFiches(){
  var m={}, players=getPlayers();
  (typeof getLicences==="function"?getLicences():[]).forEach(function(l){
    var p=l&&l.fiche&&joueurDeFiche(players,l.fiche); if(p&&!m[String(p.id)]) m[String(p.id)]=l.fiche;
  });
  return m;
}
function ajlDisponible(){ return getPlayers().some(function(p){ return p&&p.cat&&!p.suspendu; }); }
function ajlPuce(texte,actif,clic){
  var b=document.createElement("button"); b.type="button"; b.textContent=texte;
  b.style.cssText="padding:9px 14px;border-radius:20px;font-size:13px;font-weight:700;cursor:pointer;border:2px solid "+(actif?"var(--dkg)":"var(--bdr)")+";background:"+(actif?"var(--dkg)":"var(--card)")+";color:"+(actif?"#fff":"var(--txt)");
  b.addEventListener("click",clic); return b;
}
function ajlRangee(parent){ var r=document.createElement("div"); r.style.cssText="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:8px"; parent.appendChild(r); return r; }
function ajlNote(parent,texte){ var d=document.createElement("div"); d.style.cssText="font-size:12px;color:var(--mut);line-height:1.5;margin:6px 0"; d.textContent=texte; parent.appendChild(d); return d; }
function ajlOuvrir(e,page,fini){
  var s=gmSheet("Ajouter un enfant"), tarifs=e.inscr.tarifs||[], modes=e.inscr.modes||[];
  var parJour=!!e.inscr.parJour, jours=parJour?((page.jours&&page.jours.length)?page.jours:evtJoursPlage(e.date,e.dateFin)):[];
  var auj=evtjJour(), sel=jours.filter(function(j){ return j>=auj; }); if(!sel.length) sel=jours.slice();
  var tIdx=0; for(var i=0;i<tarifs.length;i++){ if(tarifs[i].pour==="lic"){ tIdx=i; break; } }
  var mode=modes.length===1?modes[0]:"", cat="", coches={}, liste=null;
  var zone=document.createElement("div"); s.body.appendChild(zone);
  ajlNote(zone,"Chargement…");
  evtLireInscrits(e.id).then(function(sn){
    var a=[]; sn.forEach(function(d){ a.push(d.data()); });
    liste=ajlCandidats(getPlayers(),ajlFiches(),a); peindre();
  }).catch(function(er){ zone.innerHTML=""; ajlNote(zone,"Erreur : "+((er&&er.code)||er)); });
  function montant(){ var t=tarifs[tIdx]; return !t?0:parJour?evtMontant(t,sel,jours.length):Number(t.prix)||0; }
  function peindre(){
    zone.innerHTML="";
    var cats=[]; liste.forEach(function(p){ if(cats.indexOf(p.cat)<0) cats.push(p.cat); });
    cats.sort(function(a,b){ return String(a).localeCompare(String(b),"fr",{numeric:true}); });
    if(!cat) cat=cats[0]||"";
    var r=ajlRangee(zone);
    cats.forEach(function(c){ var b=ajlPuce(c,c===cat,function(){ cat=c; peindre(); }); b.setAttribute("data-notr",""); r.appendChild(b); });
    r.appendChild(ajlPuce("Hors club",false,function(){ s.modal.remove(); evtjAjouter(e,page,fini,true); }));
    var carte=gmCard(); zone.appendChild(carte);
    liste.filter(function(p){ return p.cat===cat; }).forEach(function(p){
      var l=document.createElement("label"); l.style.cssText="display:flex;gap:10px;align-items:center;padding:9px 0;font-size:14px;font-weight:700;color:var(--txt)";
      var x=document.createElement("input"); x.type="checkbox"; x.style.cssText="width:20px;height:20px;flex-shrink:0";
      x.checked=!!coches[p.id]||p.inscrit; x.disabled=p.inscrit||!p.naissance;
      x.addEventListener("change",function(){ if(x.checked) coches[p.id]=p; else delete coches[p.id]; peindre(); });
      var n=document.createElement("span"); n.style.flex="1"; n.setAttribute("data-notr",""); n.textContent=(p.prenom+" "+p.nom).trim();
      l.appendChild(x); l.appendChild(n);
      var etat=p.inscrit?"Déjà inscrit":!p.naissance?"Date de naissance manquante":!p.tel?"Numéro manquant":"";
      if(etat){ var t=document.createElement("span"); t.style.cssText="font-size:11px;font-weight:600;color:var(--mut)"; t.textContent=etat; l.appendChild(t); }
      carte.appendChild(l);
    });
    var choisis=Object.keys(coches).map(function(k){ return coches[k]; });
    if(tarifs.length>1){
      gmSection(zone,"Tarif"); var rt=ajlRangee(zone);
      tarifs.forEach(function(t,i){ if(t.pour!=="ext") rt.appendChild(ajlPuce(t.nom+" · "+(t.prix?evtPrix(t.prix)+(parJour?" / jour":""):"Gratuit"),i===tIdx,function(){ tIdx=i; peindre(); })); });
    }
    if(parJour){ gmSection(zone,"Jours choisis"); var jb=document.createElement("div"); zone.appendChild(jb); evtSelecteurJours(jb,{jours:jours,nbJ:{},places:0},sel,peindre); }
    if(montant()>0&&modes.length){
      gmSection(zone,"Paiement"); var rm=ajlRangee(zone);
      modes.forEach(function(m){ rm.appendChild(ajlPuce(EVT_MODES[m]||m,m===mode,function(){ mode=m; peindre(); })); });
    }
    var go=gmBtn("Ajouter au stage","primary",function(btn){
      if(!choisis.length) return askAlert("Cochez au moins un enfant.");
      if(parJour&&!sel.length) return askAlert("Choisissez au moins un jour.");
      var m=montant(); if(m>0&&!mode) return askAlert("Choisissez le mode de paiement.");
      btn.disabled=true;
      ajlEnregistrer(e,choisis,{tIdx:tIdx,tarif:tarifs[tIdx]||{},montant:m,mode:m>0?mode:"gratuit",jours:parJour?sel.slice().sort():null})
        .then(function(ajoutes){ s.modal.remove(); evtjMajEntree(e.id); ajlEnvoyer(e,ajoutes,fini); })
        .catch(function(er){ btn.disabled=false; askAlert("Erreur : "+((er&&er.code)||er)); });
    });
    go.style.cssText+=";width:100%;padding:14px;font-size:14px;margin-top:16px"; zone.appendChild(go);
    var nb=document.createElement("div"); nb.style.cssText="font-size:12px;color:var(--mut);text-align:center;margin-top:6px"; nb.setAttribute("data-notr",""); nb.textContent=choisis.length?choisis.length+" ✓":""; zone.appendChild(nb);
  }
}
function ajlEnregistrer(e,choisis,c){
  var ref=window.fbDoc(window.fbDb,"evt_pages",evtPageId(e.id));
  return window.fbGetDoc(ref).then(function(sn){
    var b=window.fbWriteBatch(), ajoutes=[];
    choisis.forEach(function(p){
      var code=evtCode(e.type);
      var d={eventId:String(e.id),prenom:p.prenom.slice(0,40),nom:p.nom.slice(0,60),naissance:p.naissance,tel:p.tel,tarifIdx:c.tIdx,tarifNom:String(c.tarif.nom||"").slice(0,40),montant:c.montant,
        mode:c.mode,statut:"inscrit",paye:false,present:false,source:"club",auteurUid:(window.ASMB_USER&&window.ASMB_USER.uid)||"",at:window.fbServerTimestamp()};
      if(c.jours) d.jours=c.jours;
      b.set(window.fbDoc(window.fbDb,"evt_inscrits",code),d);
      ajoutes.push({code:code,playerId:p.id,prenom:p.prenom,nom:p.nom,tel:p.tel});
    });
    if(sn.exists()){
      var nj=Object.assign({},sn.data().nbJ||{}); (c.jours||[]).forEach(function(j){ nj[j]=(nj[j]||0)+choisis.length; });
      b.update(ref,{nb:(sn.data().nb||0)+choisis.length,nbJ:nj});
    }
    // playerId est posé après coup : les règles ne l'acceptent pas à la création (budget de calcul).
    return b.commit().then(function(){
      return Promise.all(ajoutes.map(function(x){ return window.fbSetDoc(window.fbDoc(window.fbDb,"evt_inscrits",x.code),{playerId:x.playerId},{merge:true}).catch(function(e){ console.warn("playerId",e); }); }));
    }).then(function(){ return ajoutes; });
  });
}
function ajlMessage(e,x){
  return x.prenom+" "+gmT("est inscrit au stage.")+" "+gmT("Votre code :")+" "+x.code+"\n"+bilanMessage(e);
}
// Compte parent de ce numéro (jamais un compte joueur).
function ajlParent(tel){
  if(!tel||!window.fbWhere) return Promise.resolve(null);
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"users"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("phone","==",tel)))
    .then(function(sn){
      var u=null; sn.forEach(function(d){ var v=d.data(); if(!u&&(v.roles||[]).indexOf("parent")>=0) u={uid:d.id,label:((v.prenom||"")+" "+(v.nom||"")).trim()||"Parent"}; });
      return u;
    }).catch(function(){ return null; });
}
function ajlDansAppli(parent,texte){
  var me=myUid(), id=[me,parent.uid].sort().join("__"), ref=window.fbDoc(window.fbDb,"dms",id);
  return window.fbGetDoc(ref).catch(function(){ return null; }).then(function(sn){
    if(sn&&sn.exists()) return;
    return window.fbSetDoc(ref,{memberUids:[me,parent.uid],members:[{uid:me,label:myChatPseudo()},{uid:parent.uid,label:parent.label}],createdBy:me,createdAt:window.fbServerTimestamp(),lastMsg:"",lastTs:window.fbServerTimestamp(),lastSender:""});
  }).then(function(){
    return window.fbAddDoc(window.fbCollection(window.fbDb,"dms",id,"messages"),Object.assign({text:texte,pseudo:myChatPseudo(),ts:window.fbServerTimestamp()},mySenderMeta()));
  }).then(function(){ dmTouch(id,texte); });
}
function ajlEnvoyer(e,ajoutes,fini){
  var s=gmSheet("Envoyer le code aux parents");
  ajoutes.forEach(function(x){
    var c=gmCard(); c.style.marginBottom="8px"; s.body.appendChild(c);
    var n=document.createElement("div"); n.style.cssText="font-size:14px;font-weight:800;color:var(--txt)"; n.setAttribute("data-notr",""); n.textContent=(x.prenom+" "+x.nom).trim()+" · "+x.code; c.appendChild(n);
    var etat=ajlNote(c,"Chargement…");
    function envoye(){ bilanMarquer(e,x.playerId); bilanSigle(n); }
    ajlParent(x.tel).then(function(parent){
      var texte=ajlMessage(e,x);
      if(parent){
        etat.textContent="Parent sur l'appli";
        gmRow(c).appendChild(gmBtn("Envoyer dans l'appli","primary",function(btn){
          btn.disabled=true;
          ajlDansAppli(parent,texte).then(function(){ btn.textContent="Message envoyé ✓"; envoye(); }).catch(function(){ btn.disabled=false; askAlert("Le message n'est pas parti."); });
        }));
      } else if(x.tel){
        etat.textContent="Parent pas sur l'appli";
        var r=gmRow(c);
        r.appendChild(gmBtn("SMS","primary",function(){ envoye(); window.location.href="sms:"+x.tel+"?&body="+encodeURIComponent(texte); }));
        r.appendChild(gmBtn("WhatsApp","soft",function(){ envoye(); gmWhatsApp(texte,x.tel); }));
      } else {
        etat.textContent="Numéro manquant sur sa fiche";
        gmRow(c).appendChild(gmBtn("Copier le message","soft",function(){ navigator.clipboard.writeText(texte).then(function(){ showToast("Message copié"); }); }));
      }
    });
  });
  gmRow(s.body).appendChild(gmBtn("Terminé","soft",function(){ s.modal.remove(); fini(); }));
}
