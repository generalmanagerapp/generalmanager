// ═══ RECHERCHE PARTOUT ═════════════════════════════════════════════
// Loupe de l'en-tête (#hdr-search-btn) et Ctrl+K / Cmd+K sur ordinateur : une seule
// recherche dans ce que le compte voit déjà (données locales synchronisées, rien de
// nouveau n'est lu sur le serveur) : licences et parents, joueurs, équipes, événements,
// comptabilité, sponsors, notes de frais, factures, inventaire, annuaire, championnats, bénévoles, écrans de l'Espace Admin. Dirigeant, coach et bureau ; chaque
// groupe suit le même droit que son écran (hasModulePermission, Premium pour la compta).
// Téléphone : plein écran. Ordinateur (html.gm-desk) : fenêtre au milieu, flèches + Entrée.
var RECH_MAX_GROUPE=6;
var rechEtat={q:"", filtre:"tout", sel:0, items:[]};

function rechAutorise(){
  var p=localStorage.getItem("asmb_profile");
  return (p==="dirigeant"||p==="coach"||p==="bureau") && !!window.CURRENT_CLUB && window.CURRENT_CLUB.type!=="independant";
}
// Appelé à chaque changement d'écran : la loupe n'existe que dans les écrans du club.
function rechMajBouton(id){
  var b=document.getElementById("hdr-search-btn"); if(!b) return;
  var hors=(typeof GM_SCR_HORS_CLUB!=="undefined"&&GM_SCR_HORS_CLUB.indexOf(id)>=0)||(typeof SCR_PUBLICS!=="undefined"&&SCR_PUBLICS.indexOf(id)>=0)||id==="club-suspendu";
  b.style.display=(!hors&&rechAutorise())?"flex":"none";
}
// Minuscules sans accents, même longueur que le texte d'origine (pour surligner au bon endroit).
function rechNorm(s){
  s=String(s||""); var o="";
  for(var i=0;i<s.length;i++){ var c=s[i].normalize("NFD")[0]||s[i]; o+=c.toLowerCase().length===1?c.toLowerCase():c; }
  return o;
}
function rechSurligner(txt,q){
  txt=String(txt||""); if(!q) return authEsc(txt);
  var n=rechNorm(txt), mots=rechNorm(q).split(/\s+/).filter(Boolean), marque=new Array(txt.length).fill(false);
  mots.forEach(function(m){ var i=n.indexOf(m); while(i>=0){ for(var k=i;k<i+m.length;k++) marque[k]=true; i=n.indexOf(m,i+m.length); } });
  var out="", dans=false;
  for(var i=0;i<txt.length;i++){
    if(marque[i]&&!dans){ out+='<b class="rech-hl">'; dans=true; }
    if(!marque[i]&&dans){ out+='</b>'; dans=false; }
    out+=authEsc(txt[i]);
  }
  return out+(dans?'</b>':'');
}
function rechPerm(id){ return typeof hasModulePermission==="function"&&hasModulePermission(id); }
function rechDateFr(d){ return (typeof plJourCourt==="function"&&d)?plJourCourt(d):(d||""); }

// Tout ce qui peut être trouvé : {grp, titre, sous, droite, cherche, go}
function rechIndex(){
  var l=[], p=localStorage.getItem("asmb_profile");
  var lic=rechPerm("licences");
  if(lic){
    (typeof getLicences==="function"?getLicences():[]).forEach(function(x){
      var f=x.fiche||{}, nom=((f.nom||"")+" "+(f.prenom||"")).trim();
      if(!nom) nom=x.nomDest||x.email||x.code;
      var st=(typeof STATUTS!=="undefined"?STATUTS.filter(function(s){ return s.id===x.statut; })[0]:null);
      var ouvrir=function(){ openAdminModule("licences"); openLicenceDetail(x.code); };
      l.push({grp:"licences", titre:nom, sous:[x.categorie,st&&gmT(st.label)].filter(Boolean).join(" · "), tel:f.telephone||"", mail:f.emailLic||"",
        cherche:[nom,f.prenom+" "+f.nom,x.code,x.email,f.emailLic,String(f.telephone||"").replace(/\D/g,"")].join(" "), go:ouvrir});
      [[f.respNom,f.respTel],[f.resp2Nom,f.resp2Tel]].forEach(function(r){
        if(!r[0]) return;
        l.push({grp:"parents", titre:r[0], sous:gmT("Parent de")+" "+((f.prenom||"")+" "+(f.nom||"")).trim(), tel:r[1]||"", mail:(r[0]===f.respNom?f.respEmail:"")||"",
          cherche:[r[0],String(r[1]||"").replace(/\D/g,""),f.prenom,f.nom].join(" "), go:ouvrir});
      });
    });
  }
  // Joueurs : ceux qui n'ont pas déjà leur licence dans les résultats.
  var dejaLic={}; l.forEach(function(it){ if(it.grp==="licences") dejaLic[rechNorm(it.titre)]=true; });
  {
    (typeof getPlayers==="function"?getPlayers():[]).forEach(function(x){
      var nom=((x.nom||"")+" "+(x.prenom||"")).trim(); if(!nom||dejaLic[rechNorm(nom)]) return;
      l.push({grp:"joueurs", titre:nom, sous:x.categorie||x.cat||"", cherche:nom+" "+(x.prenom||"")+" "+(x.nom||""), go:function(){ openPlayerHistory(x.id); }});
    });
  }
  if(rechPerm("equipes")){
    (typeof getTeams==="function"?getTeams():[]).forEach(function(t){
      l.push({grp:"equipes", titre:t.name||"", sous:((t.members||[]).length)+" "+gmT("joueurs"), cherche:(t.name||"")+" "+(t.cat||""), go:function(){ openAdminModule("equipes"); }});
    });
  }
  var auj=new Date().toISOString().slice(0,10);
  (typeof getEvents==="function"?getEvents():[]).forEach(function(e){
    if(!e.titre) return;
    var typeNom=(typeof EVENT_TYPE_LABELS!=="undefined"&&EVENT_TYPE_LABELS[e.type])||"";
    l.push({grp:"evenements", titre:e.titre, sous:[rechDateFr(e.date)+(e.heure?" · "+e.heure:""),e.lieu].filter(Boolean).join(" · "),
      cherche:[e.titre,e.lieu,e.equipe,typeNom].join(" "), tri:Math.abs((Date.parse(e.date||auj)-Date.parse(auj))||0),
      go:function(){ editEventDateTime(e.id); }});
  });
  if(rechPerm("comptabilite")&&(typeof hasPremium!=="function"||hasPremium())){
    (typeof getComptabilite==="function"?getComptabilite():[]).forEach(function(c){
      var dep=c.type==="depense", m=Number(c.montant)||0;
      l.push({grp:"compta", titre:c.motif||c.categorie||c.tiers||gmT("Ligne"), sous:[gmT(dep?"Dépense":"Recette"),c.date?gmDateCourte(c.date):"",c.tiers].filter(Boolean).join(" · "),
        droite:(dep?"− ":"+ ")+m.toFixed(2).replace(".",",")+" €", droiteCls:dep?"dep":"rec",
        cherche:[c.motif,c.categorie,c.tiers,c.piece,c.reference,String(m)].join(" "), tri:-Date.parse(c.date||"2000-01-01"),
        go:function(){ openAdminModule("comptabilite"); showAddComptaLine(c.id); }});
    });
  }
  if(rechPerm("sponsors")){
    (typeof getSponsors==="function"?getSponsors():[]).forEach(function(s){
      l.push({grp:"sponsors", titre:s.nom||"", sous:s.contactNom||"", cherche:[s.nom,s.contactNom].join(" "), go:function(){ openAdminModule("sponsors"); showEditSponsor(s.id); }});
    });
  }
  // Bénévoles placés sur un événement (poste + nom)
  (typeof getEvents==="function"?getEvents():[]).forEach(function(e){
    (Array.isArray(e.benevoles)?e.benevoles:[]).forEach(function(b){
      if(!b||(!b.nom&&!b.poste)) return;
      l.push({grp:"benevoles", titre:b.nom||b.poste, sous:[b.poste,e.titre].filter(Boolean).join(" · "), cherche:[b.nom,b.poste,e.titre].join(" "), go:function(){ editEventDateTime(e.id); }});
    });
  });
  if(rechPerm("notesfrais")){
    (typeof getNotesFrais==="function"?getNotesFrais():[]).forEach(function(n){
      var m=Number(n.montant)||0;
      l.push({grp:"notes", titre:n.motif||n.categorie||gmT("Note de frais"), sous:[n.date?gmDateCourte(n.date):"",n.demandeurNom||n.demandeurEmail,n.categorie].filter(Boolean).join(" · "),
        droite:m.toFixed(2).replace(".",",")+" €", cherche:[n.motif,n.categorie,n.demandeurNom,n.demandeurEmail,String(m)].join(" "), tri:-Date.parse(n.date||"2000-01-01"),
        go:function(){ openNotesFrais(); }});
    });
  }
  if(rechPerm("comptabilite")&&(typeof hasPremium!=="function"||hasPremium())&&typeof getFactures==="function"){
    getFactures().forEach(function(f){
      l.push({grp:"factures", titre:(f.numero?gmT("Facture")+" "+f.numero:gmT("Facture"))+(f.client?" · "+f.client:""), sous:[f.date?gmDateCourte(f.date):"",typeof factStatut==="function"&&typeof FACT_STATUTS!=="undefined"&&FACT_STATUTS[factStatut(f)]?gmT(FACT_STATUTS[factStatut(f)][0]):""].filter(Boolean).join(" · "),
        droite:typeof factEur==="function"?factEur(f.montantTtc):"", cherche:[f.numero,f.client,String(f.montantTtc||"")].join(" "), tri:-Date.parse(f.date||"2000-01-01"),
        go:function(){ openAdminModule("comptabilite"); if(typeof factOuvrir==="function") factOuvrir(); }});
    });
  }
  if(rechPerm("inventaire")){
    (typeof getInventaire==="function"?getInventaire():[]).forEach(function(it){
      l.push({grp:"inventaire", titre:it.nom||"", sous:[it.qte!=null&&it.qte!==""?gmT("Stock")+" : "+it.qte:"",it.categorie||it.type].filter(Boolean).join(" · "), cherche:[it.nom,it.categorie,it.type].join(" "),
        go:function(){ openAdminModule("inventaire"); if(typeof showEditInvItem==="function") showEditInvItem(it.id); }});
    });
  }
  (typeof getAnnuaire==="function"?getAnnuaire():[]).forEach(function(c){
    if(!c.nom) return;
    l.push({grp:"annuaire", titre:c.nom, sous:c.role||"", tel:c.tel||c.telephone||"", mail:c.email||"", cherche:[c.nom,c.role,String(c.tel||c.telephone||"").replace(/\D/g,""),c.email].join(" "), go:function(){ openAnnuaire(); }});
  });
  (typeof getChampionnats==="function"?getChampionnats():[]).forEach(function(c){
    var nom=[c.equipe,c.phase].filter(Boolean).join(" · ")||c.division||"";
    l.push({grp:"champ", titre:nom, sous:[c.division,c.saison].filter(Boolean).join(" · "), cherche:[c.equipe,c.phase,c.division,c.saison].join(" ")+" "+(c.rencontres||[]).map(function(r){ return (r.adversaire&&r.adversaire.nom)||r.adv||""; }).join(" "),
      go:function(){ stack=["portal"]; openPole("competition"); }});
  });
  if(typeof ADMIN_MODULES!=="undefined"){
    ADMIN_MODULES.forEach(function(m){
      if(!rechPerm(m.id)) return;
      l.push({grp:"ecrans", titre:gmT(m.name), sous:gmT(m.sub), cherche:m.name+" "+m.sub, titreTr:true, go:function(){ openAdminModule(m.id); }});
    });
  }
  // Réglages (dirigeant) et reçus fiscaux : introuvables sans connaître le chemin.
  if(p==="dirigeant"&&typeof PARAMS_GROUPES!=="undefined"){
    PARAMS_GROUPES.forEach(function(g){
      if(g.sa) return;
      g.secs.forEach(function(k){
        var n=PARAMS_SECTION_NAMES[k]; if(!n) return;
        l.push({grp:"ecrans", titre:gmT(n), sous:gmT("Paramètres")+" · "+gmT(g.titre), cherche:n+" "+g.titre, titreTr:true, go:function(){ paramsOuvrirGroupe(g.id,k); }});
      });
    });
  }
  if(rechPerm("comptabilite")&&typeof comptaRecus==="function"){
    l.push({grp:"ecrans", titre:gmT("Reçu fiscal (CERFA)"), sous:gmT("Dons"), cherche:"Reçu fiscal CERFA don 11580 mécénat", titreTr:true, go:function(){ openAdminModule("comptabilite"); comptaRecus(); }});
  }
  rechIndexPlus(l,p);
  return l;
}
// Le reste de l'appli : actions, rubriques, documents, formation, 3x3, pôles.
function rechIndexPlus(l,p){
  var premium=typeof hasPremium!=="function"||hasPremium();
  var action=function(mod,titre,fn){
    if(!rechPerm(mod)||typeof window[fn]!=="function") return;
    l.push({grp:"actions", titre:gmT(titre), sous:"", titreTr:true, go:function(){ openAdminModule(mod); window[fn](); }});
  };
  action("planning","Nouvel événement","showAddEvent");
  action("planning","Nouveau créneau","showAddCreneau");
  action("licences","Nouvelle fiche licence","showNewLicence");
  action("inscriptions","Ajouter un joueur","showAddPlayer");
  action("equipes","Ajouter une équipe","showAddTeam");
  if(premium){
    action("comptabilite","Nouvelle recette ou dépense","showAddComptaLine");
    action("comptabilite","Nouvelle facture","factNouvelle");
  }
  action("sponsors","Ajouter un sponsor","showAddSponsor");
  action("inventaire","Ajouter un article","showAddInvItem");
  if(document.documentElement.classList.contains("gm-desk")&&typeof rubListe==="function"){
    var vus={}; l.forEach(function(x){ if(x.grp==="ecrans") vus[rechNorm(x.titre)]=true; });
    (gmDeskPerso()?gmDeskPerso().filter(gmDeskVisibleDroits):rubListe(true)).forEach(function(it){
      if(vus[rechNorm(gmT(it.label))]) return;
      l.push({grp:"ecrans", titre:gmT(it.label), sous:gmT(it.grp), titreTr:true, go:function(){ gmDeskOuvrir(it.id); }});
    });
  }
  if(rechPerm("documents")&&typeof getClubDocs==="function"){
    getClubDocs().forEach(function(d){
      l.push({grp:"documents", titre:d.name||"", sous:d.date||"", go:function(){ openAdminModule("documents"); docsOuvrir(d.id); }});
    });
  }
  var pole=function(id){ return typeof isPoleActive!=="function"||isPoleActive(id); };
  if(pole("formation")&&typeof ELITE_CATS!=="undefined"){
    ELITE_CATS.forEach(function(cat){
      var voir=function(cy){ return function(){ stack=["portal"]; openPole("formation"); openCat(cat.id); if(cy) openCy(cy.id); }; };
      l.push({grp:"formation", titre:cat.title||cat.name, sous:gmT("Formation"), go:voir(null)});
      getCyclesForCat(cat.id).forEach(function(cy){
        l.push({grp:"formation", titre:cy.n||"", sous:cat.name+" · "+(cy.p||""), go:voir(cy)});
      });
    });
  }
  if(pole("3x3")&&typeof getEquipes3==="function"){
    var trois=function(){ stack=["portal"]; openPole("3x3"); };
    getEquipes3().forEach(function(e){ if(e.nom) l.push({grp:"troisx3", titre:e.nom, sous:e.cat||"", go:trois}); });
    (typeof getSeries3==="function"?getSeries3():[]).forEach(function(s){
      if(s.nom) l.push({grp:"troisx3", titre:s.nom, sous:"", go:trois});
      (s.equipes||[]).forEach(function(e){ if(e.nom) l.push({grp:"troisx3", titre:e.nom, sous:s.nom||"", go:trois}); });
    });
  }
  if(typeof getPoleData==="function"&&typeof GM_DESK_ITEMS!=="undefined"){
    GM_DESK_ITEMS.forEach(function(it){
      if(!it.pole||!pole(it.pole)) return;
      getPoleData(it.pole).forEach(function(d){
        var textes=Object.keys(d).filter(function(k){ return k!=="id"&&typeof d[k]==="string"&&d[k]; }).map(function(k){ return d[k]; });
        if(!textes.length) return;
        l.push({grp:"poles", titre:d.titre||d.nom||textes[0], sous:gmT(it.label), go:it.go});
      });
    });
  }
}
// Ce qui n'est pas sur l'appareil (comptes, canaux, demandes d'essai) : lu à l'ouverture de la recherche, puis ajouté.
function rechIndexDistant(){
  var etat=rechEtat, club=window.CURRENT_CLUB_ID;
  var ajouter=function(l){ if(rechEtat!==etat||club!==window.CURRENT_CLUB_ID||!l.length||!document.getElementById("gm-rech")) return; etat.index=etat.index.concat(l); if(etat.q.trim().length>1) rechPeindre(); };
  var lire=function(promesse,faire){ try{ promesse.then(function(snap){ var l=[]; snap.forEach(function(d){ faire(l,d.data()||{},d.id); }); ajouter(l); }).catch(function(){}); }catch(e){} };
  // Dirigeant : les comptes et leur page. Coach et secrétaire : seulement de quoi leur écrire dans l'appli (ni numéro ni e-mail).
  var chef=localStorage.getItem("asmb_profile")==="dirigeant";
  if((chef||isStaffUser())&&typeof gmComptesClub==="function"){
    lire(gmComptesClub(),function(l,u,id){
      var nom=((u.nom||"")+" "+(u.prenom||"")).trim()||u.displayName||u.name||u.email; if(!nom) return;
      var rs=u.roles||[u.role], r=["dirigeant","coach","bureau","parent","joueur","benevole"].find(function(x){ return rs.indexOf(x)>=0; })||"", tel=u.mobile||u.phone||u.tel||"";
      var role={dirigeant:"Dirigeant",coach:"Coach",bureau:"Bureau",parent:"Parent",joueur:"Joueur",benevole:"Bénévole"}[r]||"";
      // Jamais de discussion privée avec un joueur mineur (même règle que js/16b).
      var uid=rs.indexOf("joueur")>=0&&u.majeur!==true?"":gmUidDoc({id:id,data:function(){ return u; }});
      if(uid) [u.phone,u.mobile].forEach(function(t){ if(t) etat.comptes[rechTel(t)]={uid:uid,label:nom}; });
      if(!chef){ if(uid&&uid!==(window.ASMB_USER||{}).uid) l.push({grp:"comptes", titre:nom===u.email?gmT(role):nom, sous:gmT(role), uid:uid, cherche:nom===u.email?role:nom+" "+role, go:function(){ rechEcrireAppli({uid:uid,label:nom===u.email?gmT(role):nom}); }}); return; }
      l.push({grp:"comptes", titre:nom, sous:[(BUREAU_TITRES[u.titre]||{}).label||gmT(role),u.email].filter(Boolean).join(" · "), tel:tel, mail:u.email||"", uid:uid,
        cherche:[nom,u.email,String(tel).replace(/\D/g,""),role].join(" "), go:function(){ openAdminModule(r==="coach"||r==="bureau"?"acces":"invitations"); }});
    });
  }
  if(window.fbGetDocs&&window.fbCollection&&window.fbDb){
    if(typeof channelVisibleToMe==="function") lire(window.fbGetDocs(window.fbCollection(window.fbDb,"channels")),function(l,c,id){
      c.id=id; if(c.deleted||!c.name||!channelVisibleToMe(c)) return;
      l.push({grp:"canaux", titre:c.name, sous:c.description||"", go:function(){ stack=["portal","communaute"]; openChannel(c); }});
    });
    if(rechPerm("licences")) lire(window.fbGetDocs(window.fbCollection(window.fbDb,"essais")),function(l,e){
      var nom=((e.nom||"")+" "+(e.prenom||"")).trim(); if(!nom) return;
      l.push({grp:"essais", titre:nom, sous:[e.equipe,e.statut].filter(Boolean).join(" · "), tel:e.tel||e.telephone||"", mail:e.email||"",
        cherche:[nom,e.prenom+" "+e.nom,e.equipe,e.email].join(" "), go:function(){ openAdminModule("licences"); if(typeof essaiDemandes==="function") essaiDemandes(); }});
    });
  }
}
function gmDateCourte(d){ var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(d||""); return m?m[3]+"/"+m[2]+"/"+m[1]:d; }
var RECH_GROUPES=[["licences","Licences"],["parents","Parents"],["joueurs","Joueurs"],["equipes","Équipes"],["evenements","Événements"],["compta","Comptabilité"],["sponsors","Sponsors"],["notes","Notes de frais"],["factures","Factures"],["inventaire","Inventaire"],["annuaire","Annuaire"],["champ","Championnats"],["benevoles","Bénévoles"],["comptes","Comptes"],["essais","Demandes d'essai"],["canaux","Canaux"],["documents","Documents"],["poles","Pôles"],["troisx3","3x3"],["formation","Formation"],["actions","Actions"],["ecrans","Aller à"]];

function rechOuvrir(){
  if(!rechAutorise()) return;
  if(document.getElementById("gm-rech")){ var i0=document.getElementById("rech-input"); if(i0) i0.focus(); return; }
  if(typeof plusFermer==="function") plusFermer();
  rechEtat={q:"", filtre:"tout", sel:0, items:[], index:rechIndex(), comptes:{}};
  var ov=document.createElement("div"); ov.id="gm-rech"; ov.className="gm-rech";
  ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true"); ov.setAttribute("aria-label","Rechercher");
  ov.innerHTML='<div class="rech-panneau">'+
    '<div class="rech-tete">'+
      '<button type="button" class="rech-retour" aria-label="Fermer" onclick="rechFermer()"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></button>'+
      '<label class="rech-champ"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>'+
        '<input id="rech-input" type="search" autocomplete="off" enterkeyhint="search" placeholder="Nom, équipe, montant…" aria-label="Rechercher"></label>'+
      '<span class="rech-echap">Échap</span>'+
    '</div>'+
    '<div class="rech-filtres" id="rech-filtres"></div>'+
    '<div class="rech-res" id="rech-res"></div>'+
    '<div class="rech-aide">↑ ↓ pour choisir · Entrée pour ouvrir · Échap pour fermer</div>'+
  '</div>';
  ov.addEventListener("click",function(e){ if(e.target===ov) rechFermer(); });
  document.body.appendChild(ov);
  var inp=document.getElementById("rech-input");
  inp.addEventListener("input",function(){ rechEtat.q=inp.value; rechEtat.sel=0; rechPeindre(); });
  inp.addEventListener("keydown",rechClavier);
  rechPeindre();
  rechIndexDistant();
  inp.focus(); setTimeout(function(){ inp.focus(); },30);
}
function rechFermer(){ var o=document.getElementById("gm-rech"); if(o) o.remove(); }
function rechClavier(e){
  var n=rechEtat.items.length;
  if(e.key==="Escape"){ e.preventDefault(); var f=document.querySelector(".rech-feuille"); if(f) f.remove(); else rechFermer(); }
  else if(e.key==="ArrowDown"&&n){ e.preventDefault(); rechEtat.sel=(rechEtat.sel+1)%n; rechSel(); }
  else if(e.key==="ArrowUp"&&n){ e.preventDefault(); rechEtat.sel=(rechEtat.sel-1+n)%n; rechSel(); }
  else if(e.key==="Enter"&&n){ e.preventDefault(); rechAller(rechEtat.sel); }
}
function rechSel(){
  var els=document.querySelectorAll("#rech-res .rech-item");
  els.forEach(function(el,i){ el.classList.toggle("sel",i===rechEtat.sel); if(i===rechEtat.sel) el.scrollIntoView({block:"nearest"}); });
}
function rechAller(i){
  var it=rechEtat.items[i]; if(!it) return;
  rechRecentAjouter(it.titreTr?rechEtat.q:it.titre);
  rechFermer();
  try{ it.go(); }catch(e){ if(typeof gmSignalerErreur==="function") gmSignalerErreur(e,"recherche:"+it.grp); }
}
function rechFiltre(f){ rechEtat.filtre=f; rechEtat.sel=0; rechPeindre(); var i=document.getElementById("rech-input"); if(i) i.focus(); }
// Un mot « à l'oreille » : Mohammed = Mohamed, Yacine = Yassine, Sophie = Sofi… (sans accents, doubles lettres et h retirés).
function rechOreille(s){
  return rechNorm(s).replace(/ph/g,"f").replace(/[^a-z0-9 ]/g," ").replace(/h/g,"").replace(/ou|oo|w/g,"u").replace(/y/g,"i").replace(/qu|ck|q|c(?![eiy])/g,"k").replace(/c|z/g,"s").replace(/ai|ei/g,"e").replace(/(.)\1+/g,"$1");
}
// Une seule faute de frappe (lettre en trop, oubliée, changée ou deux lettres inversées).
function rechPresque(a,b){
  if(a===b) return true; var la=a.length, lb=b.length; if(Math.abs(la-lb)>1) return false;
  var i=0; while(i<la&&i<lb&&a[i]===b[i]) i++;
  if(la===lb) return a.slice(i+1)===b.slice(i+1)||(a[i]===b[i+1]&&a[i+1]===b[i]&&a.slice(i+2)===b.slice(i+2));
  return la>lb?a.slice(i+1)===b.slice(i):a.slice(i)===b.slice(i+1);
}
function rechTrouver(q){
  var mots=rechNorm(q).split(/\s+/).filter(Boolean); if(!mots.length) return [];
  var pris=[], reste=[];
  rechEtat.index.forEach(function(it){
    var h=rechNorm(it.titre+" "+(it.cherche!==undefined?it.cherche:it.sous||""));
    (mots.every(function(m){ return h.indexOf(m)>=0; })?pris:reste).push(it);
  });
  var exacts=pris.map(function(it){
    // Le titre qui commence par la recherche passe devant.
    var t=rechNorm(it.titre), d=t.indexOf(mots.join(" "))===0?-1:t.indexOf(mots[0])===0?0:(t.indexOf(" "+mots[0])>=0?1:2);
    return {it:it, rang:d};
  }).sort(function(a,b){ return a.rang-b.rang||((a.it.tri||0)-(b.it.tri||0))||String(a.it.titre).localeCompare(String(b.it.titre)); })
    .map(function(x){ return x.it; });
  // Ensuite ceux qui se prononcent pareil ; rien du tout : une faute de frappe est pardonnée. Jamais sur un nombre ni un mot court.
  if(mots.some(function(m){ return m.length<4||/\d/.test(m); })) return exacts;
  var om=mots.map(function(m){ return rechOreille(m).trim(); }), motsDe=function(t){ return t.split(/[^a-z0-9]+/).filter(Boolean); };
  if(om.some(function(m){ return m.length<3; })) om=null;
  var proches=om?reste.filter(function(it){ var w=motsDe(rechOreille(it.titre)); return om.every(function(m){ return w.some(function(x){ return x.indexOf(m)===0; }); }); }):[];
  if(!exacts.length&&!proches.length) proches=reste.filter(function(it){ var w=motsDe(rechNorm(it.titre)); return mots.every(function(m){ return w.some(function(x){ return x.length>=4&&(rechPresque(m,x)||rechPresque(m,x.slice(0,m.length))); }); }); });
  return exacts.concat(proches.sort(function(a,b){ return String(a.titre).localeCompare(String(b.titre)); }));
}

// ── Dernières recherches : sur cet appareil, par club, effacées à la déconnexion (ce sont souvent des noms de personnes) ──
var RECH_RECENTS_MAX=8;
function rechRecentsTout(){ try{ var o=JSON.parse(localStorage.getItem("gm_rech_recents")||"{}"); return o&&typeof o==="object"&&!Array.isArray(o)?o:{}; }catch(e){ return {}; } }
function rechRecents(){ var l=rechRecentsTout()[window.CURRENT_CLUB_ID||"-"]; return Array.isArray(l)?l:[]; }
function rechRecentsEcrire(l){ var o=rechRecentsTout(); o[window.CURRENT_CLUB_ID||"-"]=l.slice(0,RECH_RECENTS_MAX); try{ localStorage.setItem("gm_rech_recents",JSON.stringify(o)); }catch(e){} }
function rechRecentAjouter(t){ t=String(t||"").trim().slice(0,60); if(t.length<2) return; rechRecentsEcrire([t].concat(rechRecents().filter(function(x){ return rechNorm(x)!==rechNorm(t); }))); }
function rechRecentOter(i){ var l=rechRecents(); l.splice(i,1); rechRecentsEcrire(l); rechPeindre(); }
function rechRecentsVider(){ rechRecentsEcrire([]); rechPeindre(); }
function rechRecentOuvrir(i){ var t=rechRecents()[i], inp=document.getElementById("rech-input"); if(!t||!inp) return; inp.value=t; rechEtat.q=t; rechEtat.sel=0; rechPeindre(); inp.focus(); }
function rechRecentsHtml(){
  var l=rechRecents(); if(!l.length) return "";
  return '<div class="rech-grp rech-recents"><div class="rech-grp-tit"><span>Dernières recherches</span><button type="button" onclick="rechRecentsVider()">Tout effacer</button></div><div class="rech-carte">'+l.map(function(t,i){
    return '<div class="rech-rec"><button type="button" class="rech-ouvrir" onclick="rechRecentOuvrir('+i+')"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg><span data-notr>'+authEsc(t)+'</span></button><button type="button" class="rech-x" aria-label="Supprimer" onclick="rechRecentOter('+i+')">✕</button></div>'; }).join("")+'</div></div>';
}

// ── Écrire à quelqu'un : message dans l'appli s'il a un compte, WhatsApp, SMS, e-mail ──
function rechTel(t){ return String(t||"").replace(/[^\d+]/g,"").replace(/^(\+|00)33/,"0"); }
function rechEcrireAppli(c){ var p=localStorage.getItem("asmb_profile"); stack=[p==="coach"?"coach-equipe":p==="bureau"?"bureau":"portal","communaute"]; dmOpenWith(c); }
function rechEcrireChoix(it){
  var l=[], tel=rechTel(it.tel), c=it.uid?{uid:it.uid,label:it.titre}:(tel&&rechEtat.comptes[tel])||null, moi=(window.ASMB_USER||{}).uid;
  // Le numéro d'un enfant est souvent celui du parent : la discussion porte le nom du compte.
  if(c&&c.uid!==moi&&isStaffUser()) l.push({ic:"message",t:"Message dans l'appli",s:c.label,go:function(){ rechEcrireAppli(c); }});
  if(/^(0[67]|\+)/.test(tel)) l.push({ic:"message",t:"WhatsApp",s:it.tel,go:function(){ gmWhatsApp("",tel); }},{ic:"sms",t:"SMS",s:it.tel,go:function(){ location.href="sms:"+tel; }});
  if(it.mail) l.push({ic:"mail",t:"E-mail",s:it.mail,go:function(){ location.href="mailto:"+encodeURIComponent(it.mail).replace(/%40/g,"@"); }});
  return l;
}
function rechEcrire(i){
  var it=rechEtat.items[i]; if(!it) return; var l=rechEcrireChoix(it);
  if(!l.length) return askAlert("Pas de portable ni d'e-mail pour cette personne. Vous pouvez l'appeler.");
  var s=gmSheet("Écrire"); s.modal.style.zIndex=460; s.modal.classList.add("rech-feuille"); // au-dessus de la recherche (450)
  var n=document.createElement("div"); n.className="rech-a"; n.setAttribute("data-notr",""); n.textContent=it.titre; s.body.appendChild(n);
  l.forEach(function(x){
    var b=document.createElement("button"); b.type="button"; b.className="rech-canal"; b.innerHTML='<i>'+gm3Svg(x.ic)+'</i><span><b>'+x.t+'</b><small data-notr>'+authEsc(x.s)+'</small></span>';
    b.onclick=function(){ rechRecentAjouter(it.titre); s.modal.remove(); rechFermer(); x.go(); }; s.body.appendChild(b);
  });
  s.modal.addEventListener("keydown",function(e){ if(e.key==="Escape"){ e.stopPropagation(); s.modal.remove(); var inp=document.getElementById("rech-input"); if(inp) inp.focus(); } });
  s.body.querySelector(".rech-canal").focus({preventScroll:true});
}
function rechPeindre(){
  var res=document.getElementById("rech-res"), fz=document.getElementById("rech-filtres"); if(!res) return;
  var q=rechEtat.q.trim();
  var court=q.length<2, grand=document.documentElement.classList.contains("gm-desk");
  var recents=court?rechRecentsHtml():"";
  if(court&&!grand){
    fz.innerHTML="";
    res.innerHTML=recents||'<div class="rech-vide">Tapez au moins 2 lettres : un nom, une équipe, un événement, un montant…</div>';
    rechEtat.items=[]; return;
  }
  // Grand écran, rien de tapé : les actions et les rubriques sont déjà là.
  var tous=court?rechEtat.index.filter(function(it){ return it.grp==="actions"||it.grp==="ecrans"&&it.sous.indexOf(gmT("Paramètres"))!==0; }):rechTrouver(q), par={};
  tous.forEach(function(it){ (par[it.grp]=par[it.grp]||[]).push(it); });
  var f='<button type="button" class="rech-chip'+(rechEtat.filtre==="tout"?" on":"")+'" onclick="rechFiltre(\'tout\')">Tout · <span data-notr>'+tous.length+'</span></button>';
  RECH_GROUPES.forEach(function(g){ if(par[g[0]]) f+='<button type="button" class="rech-chip'+(rechEtat.filtre===g[0]?" on":"")+'" onclick="rechFiltre(\''+gmJs(g[0])+'\')">'+g[1]+' · <span data-notr>'+par[g[0]].length+'</span></button>'; });
  fz.innerHTML=court?"":f;
  if(!tous.length){ res.innerHTML='<div class="rech-vide">Aucun résultat pour « <span data-notr>'+authEsc(q)+'</span> ».</div>'; rechEtat.items=[]; return; }
  var h=recents, items=[];
  RECH_GROUPES.forEach(function(g){
    var l=par[g[0]]; if(!l) return;
    if(rechEtat.filtre!=="tout"&&rechEtat.filtre!==g[0]) return;
    var tout=rechEtat.filtre==="tout"&&!court, montrer=tout?l.slice(0,RECH_MAX_GROUPE):l.slice(0,60);
    h+='<div class="rech-grp"><div class="rech-grp-tit">'+g[1]+'</div><div class="rech-carte">';
    montrer.forEach(function(it){
      var i=items.length; items.push(it);
      var tel=it.tel?String(it.tel).replace(/[^\d+]/g,""):"";
      h+='<div class="rech-item" data-i="'+i+'"><button type="button" class="rech-ouvrir" onclick="rechAller('+i+')">'+
        '<span class="rech-t" data-notr>'+rechSurligner(it.titre,q)+'</span>'+
        (it.sous?'<span class="rech-s" data-notr>'+rechSurligner(it.sous,q)+'</span>':'')+'</button>'+
        (it.droite?'<span class="rech-d '+(authEsc(it.droiteCls||""))+'" data-notr>'+authEsc(it.droite)+'</span>':'')+
        (tel||it.mail||it.uid?'<button type="button" class="rech-tel" aria-label="Écrire" onclick="rechEcrire('+i+')">'+gm3Svg("message")+'</button>':'')+
        (tel?'<a class="rech-tel" href="tel:'+authEsc(tel)+'" aria-label="Appeler"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg></a>':'')+
      '</div>';
    });
    if(tout&&l.length>RECH_MAX_GROUPE) h+='<button type="button" class="rech-plus" onclick="rechFiltre(\''+gmJs(g[0])+'\')">Voir les <span data-notr>'+l.length+'</span></button>';
    h+='</div></div>';
  });
  res.innerHTML=h; rechEtat.items=items;
  if(rechEtat.sel>=items.length) rechEtat.sel=0;
  if(document.documentElement.classList.contains("gm-desk")) rechSel();
}
// Ctrl+K / Cmd+K : ouvre la recherche (ordinateur).
document.addEventListener("keydown",function(e){
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&(e.key==="k"||e.key==="K")){
    if(!rechAutorise()||document.querySelector(".gm-sheet")) return;
    e.preventDefault(); rechOuvrir();
  }
});
