/* ===== 14d2-affiche-famille.js — Côté famille : affiches du calendrier, « Je veux participer » ===== */
// Le joueur demande, le parent confirme. Un événement payant passe toujours par le parent.
// Demandes : participations/{playerId__eventId} · réglage du parent : autorisations/{playerId}.

function famProfil(){ return localStorage.getItem("asmb_profile")||""; }
function famCoteFamille(){ var p=famProfil(); return p==="parent"||p==="joueur"; }
function famEnfants(){
  if(famProfil()!=="joueur") return typeof mesEnfants==="function"?mesEnfants():[];
  var ids=((window.ASMB_USER&&window.ASMB_USER.linkedPlayerIds)||[]).map(String), vus={};
  return getRoster().concat(getPlayers()).filter(function(p){ var id=String(p.id); if(vus[id]||ids.indexOf(id)<0) return false; vus[id]=1; return true; });
}
// L'événement concerne-t-il l'un de ces enfants ? Équipe de l'événement, sinon catégories du tournoi, sinon tout le club.
function evtConcerne(e, enfants){
  if(!enfants.length) return false;
  if(e.equipe){
    var eq=String(e.equipe).toUpperCase();
    return enfants.some(function(k){ return getTeams().some(function(t){ return t.name&&(t.members||[]).map(String).indexOf(String(k.id))>=0&&eq.indexOf(String(t.name).toUpperCase())>=0; }); });
  }
  var cats=(e.type==="tournoi"&&e.trn&&e.trn.inscr&&e.trn.inscr.cats)||[];
  if(!cats.length) return true;
  return enfants.some(function(k){ var c=String(k.cat||"").toUpperCase(); return !!c&&cats.some(function(x){ return String(x).toUpperCase().indexOf(c)>=0; }); });
}

// ── Affiches ──────────────────────────────────────────────────────
function gmAfficheDessiner(e, cv){
  var st=afReglagesDefaut(e), imgs={logo:null,qr:null,photo:null,interv:[],sponsors:[],fichiers:[]};
  var club=window.CURRENT_CLUB||{};
  st.show.qr=false;
  var dessiner=function(){ if(st.modele==="libre"&&!st.libre) st.modele="degrade"; afRendre(cv,afContenu(e,st,null,imgs)); };
  var photo=null; try{ photo=localStorage.getItem("gm_af_photo_"+(window.CURRENT_CLUB_ID||"")+"_"+e.id); }catch(x){}
  return Promise.all([
    afPolices(),
    afImage(photo).then(function(i){ imgs.photo=i; }),
    afImage(afLogoSerie(e)||(typeof club.logo==="string"&&/^data:image\//.test(club.logo)?club.logo:null)).then(function(i){ imgs.logo=i; }),
    Promise.all(st.intervenants.map(function(x){ return afImage(x.photo); })).then(function(l){ imgs.interv=l; }),
    Promise.all(st.fichiers.map(function(f){ return afImage(f.src); })).then(function(l){ imgs.fichiers=l; }),
    afLibreCharger(st.libre)
  ]).then(dessiner).catch(dessiner);
}
// Le bouton sous une affiche (ou une carte) : grisé si l'enfant n'est pas concerné, rien si pas d'inscription.
function famBouton(e, apres){
  if(!e.inscr||!evtOuvertes(e)) return null;
  var b=gmBtn("","primary",function(){}), joueur=famProfil()==="joueur";
  b.style.cssText+=";width:100%;padding:13px;border-radius:var(--rx);margin-top:10px";
  var gris=function(t){ b.textContent=t; b.disabled=true; b.style.background="var(--bdr)"; b.style.color="var(--mut)"; };
  var enfants=famEnfants();
  if(!evtResa(e)&&!evtConcerne(e,enfants)){ gris(joueur?"Pas ta catégorie":"Pas la catégorie de votre enfant"); return b; }
  if(!joueur){
    b.textContent=evtResa(e)?"Réserver":"Inscrire mon enfant";
    b.onclick=function(){ if(apres) apres(); if(evtResa(e)) evtReserverApp(e); else evtInscrireEnfant(e); };
    return b;
  }
  if(evtResa(e)) return null; // une réservation de soirée se fait en famille
  var moi=enfants[0];
  b.textContent="Je veux participer";
  famLireDemande(moi.id,e.id).then(function(d){
    if(d&&d.statut==="attente") gris("J'attends la réponse de mon parent");
    else if(d&&d.statut==="refusee") gris("Mon parent a dit non");
  });
  b.onclick=function(){ b.disabled=true; famParticiper(e,moi).then(function(etat){ if(etat==="attente") gris("J'attends la réponse de mon parent"); else if(etat==="inscrit") gris("Je suis inscrit"); else b.disabled=false; }); };
  return b;
}
function gmAffichesOuvrir(evs){
  var vieux=document.getElementById("fam-affiches"); if(vieux) vieux.remove();
  if(!evs.length) return;
  var o=document.createElement("div"); o.id="fam-affiches";
  o.innerHTML='<div class="fam-boite" role="dialog" aria-label="Affiche"><div class="fam-piste"></div><div class="fam-points" data-notr></div><button type="button" class="fam-fermer">Fermer et voir la journée</button></div>';
  var piste=o.querySelector(".fam-piste"), points=o.querySelector(".fam-points");
  evs.forEach(function(e,i){
    var vue=document.createElement("div"); vue.className="fam-vue";
    var cv=document.createElement("canvas"); cv.setAttribute("aria-label",String(e.titre||"")); vue.appendChild(cv);
    var b=famBouton(e,function(){ o.remove(); }); if(b) vue.appendChild(b);
    piste.appendChild(vue); gmAfficheDessiner(e,cv);
    if(evs.length>1){ var p=document.createElement("i"); if(!i) p.className="on"; points.appendChild(p); }
  });
  piste.addEventListener("scroll",function(){ var n=Math.round(Math.abs(piste.scrollLeft)/(piste.clientWidth||1)); Array.prototype.forEach.call(points.children,function(p,i){ p.className=i===n?"on":""; }); });
  o.querySelector(".fam-fermer").onclick=function(){ o.remove(); };
  o.addEventListener("click",function(x){ if(x.target===o) o.remove(); });
  document.body.appendChild(o);
}
function famAffichesDuJour(jour){
  if(!famCoteFamille()) return;
  gmAffichesOuvrir(getVisibleEvents().filter(function(e){ return !e.cancelled&&EVT_TYPES_AFFICHE.indexOf(e.type)>=0&&e.date<=jour&&(e.dateFin&&e.dateFin>e.date?e.dateFin:e.date)>=jour; }));
}

// ── Demandes du joueur ────────────────────────────────────────────
function famRef(col,id){ return window.fbDoc(window.fbDb,col,String(id)); }
function famLireDemande(pid,eid){
  if(!window.fbGetDoc||!window.fbDb) return Promise.resolve(null);
  return window.fbGetDoc(famRef("participations",pid+"__"+eid)).then(function(s){ return s&&s.exists()?s.data():null; }).catch(function(){ return null; });
}
// Renvoie "attente" (le parent doit confirmer), "inscrit" ou "" (rien envoyé).
function famParticiper(e, moi){
  var u=window.ASMB_USER||{};
  if(u.majeur===true){ evtInscrireEnfant(e); return Promise.resolve(""); }
  var demander=function(){
    return window.fbSetDoc(famRef("participations",moi.id+"__"+e.id),{playerId:String(moi.id),eventId:String(e.id),uid:String(u.uid||""),prenom:String(moi.prenom||"").slice(0,40),statut:"attente",at:Date.now()})
      .then(function(){ showToast("Demande envoyée à ton parent"); return "attente"; })
      .catch(function(){ askAlert("La demande n'est pas partie. Réessaie dans un instant."); return ""; });
  };
  var tarifs=e.inscr.tarifs||[], idx=tarifs.findIndex(function(x){return x.pour==="lic";}); if(idx<0) idx=0;
  var t=tarifs[idx]||{};
  // Seul : événement gratuit, sans choix à faire, et le parent l'a autorisé.
  var simple=!(Number(t.prix)>0)&&!e.inscr.parJour&&!evtGenreDemande(e)&&/^\d{4}-\d{2}-\d{2}$/.test(moi.naissance||"");
  if(!simple) return demander();
  return window.fbGetDoc(famRef("autorisations",moi.id)).then(function(s){
    var a=s&&s.exists()?s.data():null;
    if(!a||a.seul!==true||!a.tel) return demander();
    var data={eventId:String(e.id),prenom:String(moi.prenom||"").slice(0,40),nom:String(moi.nom||"").slice(0,60),naissance:moi.naissance,tel:a.tel,clubOrigine:"",tarifIdx:idx,
      tarifNom:String(t.nom||"").slice(0,40),montant:0,mode:"gratuit",statut:"inscrit",paye:false,present:false,playerId:String(moi.id),auteurUid:String(u.uid||""),source:"app"};
    if(moi.cat) data.cat=String(moi.cat).slice(0,12);
    return evtInscrire(evtPageId(e.id),data).then(function(r){ evtGarderBillet(evtPageId(e.id),Object.assign({code:r.code},data)); showToast("Inscription enregistrée"); return "inscrit"; });
  }).catch(demander);
}
function famJoueurBloc(player){
  var z=document.getElementById("joueur-evts"); if(!z) return;
  var evs=getVisibleEvents().filter(function(e){ return EVT_TYPES_INSCR.indexOf(e.type)>=0&&evtOuvertes(e)&&!evtResa(e)&&evtConcerne(e,[player]); })
    .sort(function(a,b){ return a.date>b.date?1:-1; });
  z.innerHTML="";
  if(!evs.length) return;
  var h=document.createElement("div"); h.className="evts-mois"; h.textContent="Mes événements"; z.appendChild(h);
  evs.forEach(function(e){
    var c=document.createElement("div"); c.className="event-card"; c.style.textAlign="start";
    c.innerHTML='<div style="font-size:14px;font-weight:800;color:var(--txt)" data-notr>'+authEsc(e.titre||"")+'</div><div style="font-size:11px;color:var(--mut);margin-top:2px" data-notr>'+authEsc(evtDateTxt(e)+(e.lieu?" · "+e.lieu:""))+'</div>';
    var b=famBouton(e); if(b) c.appendChild(b);
    z.appendChild(c);
  });
}

// ── Côté parent : la demande de l'enfant s'ouvre à l'arrivée ──────
var FAM_VUES={};
function famVerifierDemandes(){
  if(famProfil()!=="parent"||document.getElementById("fam-demande")) return;
  var enfants=famEnfants(), evs=getVisibleEvents().filter(function(e){ return EVT_TYPES_INSCR.indexOf(e.type)>=0&&evtOuvertes(e); });
  var paires=[]; enfants.forEach(function(k){ evs.forEach(function(e){ if(!FAM_VUES[k.id+"__"+e.id]) paires.push([k,e]); }); });
  (function suivant(i){
    if(i>=paires.length) return;
    var k=paires[i][0], e=paires[i][1];
    famLireDemande(k.id,e.id).then(function(d){ if(d&&d.statut==="attente") famModale(k,e,d); else suivant(i+1); });
  })(0);
}
function famModale(k,e,d){
  if(document.getElementById("fam-demande")) return;
  FAM_VUES[k.id+"__"+e.id]=1;
  var tarifs=(e.inscr&&e.inscr.tarifs)||[], t=tarifs.filter(function(x){return x.pour==="lic";})[0]||tarifs[0]||{};
  var o=document.createElement("div"); o.id="fam-demande";
  o.innerHTML='<div class="fam-boite" role="dialog" aria-label="Demande de votre enfant"><div class="fam-titre"><span data-notr>'+authEsc(k.prenom||d.prenom||"")+'</span> <span>veut participer</span></div>'+
    '<div class="fam-sous" data-notr>'+authEsc((e.titre||"")+" · "+evtDateTxt(e)+(e.lieu?" · "+e.lieu:""))+'</div>'+
    '<div class="fam-fiche"><span>Tarif</span><b data-notr>'+authEsc((t.nom||"")+(Number(t.prix)>0?" · "+evtPrix(t.prix):""))+'</b>'+(Number(t.prix)>0?'':'<b>Gratuit</b>')+'</div></div>';
  var box=o.firstChild;
  var oui=gmBtn("Confirmer son inscription","primary",function(){ o.remove(); evtInscrireEnfant(e,String(k.id)); });
  var voir=gmBtn("Voir l'affiche","ghost",function(){ gmAffichesOuvrir([e]); o.remove(); FAM_VUES[k.id+"__"+e.id]=0; });
  var non=gmBtn("Refuser","ghost",function(){
    window.fbSetDoc(famRef("participations",k.id+"__"+e.id),Object.assign({},d,{statut:"refusee"})).then(function(){ o.remove(); famVerifierDemandes(); }).catch(function(x){ askAlert("Erreur : "+((x&&x.code)||x)); });
  });
  var tard=gmBtn("Plus tard","ghost",function(){ o.remove(); });
  non.style.color="var(--red)";
  [oui,voir,non,tard].forEach(function(b){ b.style.cssText+=";width:100%;margin-top:8px"; box.appendChild(b); });
  document.body.appendChild(o);
}
// Appelée après une inscription faite par le parent : la demande est close.
function famDemandeTraitee(pid,eid){
  if(famProfil()==="parent"&&window.fbDeleteDoc&&window.fbDb) window.fbDeleteDoc(famRef("participations",pid+"__"+eid)).catch(function(){});
}

// ── Réglage du parent : son enfant s'inscrit seul (gratuit) ───────
function famReglage(){
  var ancre=document.getElementById("acces-enfants"); ancre=ancre&&ancre.parentElement;
  var z=document.getElementById("fam-reglage"); if(z) z.remove();
  if(!ancre||famProfil()!=="parent") return;
  var enfants=famEnfants(); if(!enfants.length) return;
  z=document.createElement("div"); z.id="fam-reglage"; z.className="fam-reglage";
  z.innerHTML='<div class="fam-titre">Peut s\'inscrire seul</div><div class="fam-sous">Aux événements gratuits. Pour un événement payant, vous confirmez toujours.</div>';
  enfants.forEach(function(k){
    var l=document.createElement("label"), c=document.createElement("input"), n=document.createElement("span");
    c.type="checkbox"; n.textContent=k.prenom||k.nom||""; n.setAttribute("data-notr",""); l.appendChild(n); l.appendChild(c); z.appendChild(l);
    window.fbGetDoc(famRef("autorisations",k.id)).then(function(s){ c.checked=!!(s.exists()&&s.data().seul===true); }).catch(function(){});
    c.onchange=function(){
      var u=window.ASMB_USER||{}, tel=String(u.phone||"").replace(/[\s.\-()]/g,"");
      if(c.checked&&!/^[+]?[0-9]{9,15}$/.test(tel)){ c.checked=false; askAlert("Ajoutez votre numéro de téléphone dans vos paramètres."); return; }
      window.fbSetDoc(famRef("autorisations",k.id),{seul:c.checked,tel:c.checked?tel:"",par:String(u.uid||"")}).then(function(){ showToast("Enregistré"); }).catch(function(x){ c.checked=!c.checked; askAlert("Erreur : "+((x&&x.code)||x)); });
    };
  });
  ancre.parentNode.insertBefore(z,ancre.nextSibling);
}
