/* ===== 17-sponsors.js — Module Sponsors & Partenaires ===== */
// Mêmes conventions que 15-compta-inventaire.js : stockage local + sync
// Firestore via fsWriteCollection("sponsors", ...), accès dirigeant ou
// bureau/coach avec permissions.sponsors=true (voir firestore.rules).
function getSponsors(){try{return JSON.parse(localStorage.getItem("asmb_sponsors")||"[]");}catch(e){return [];}}
function saveSponsors(list){localStorage.setItem("asmb_sponsors",JSON.stringify(list));fsWriteCollection("sponsors",list); if(typeof pclubMaj==="function") pclubMaj();}

var SP_TAB="tous";
var sponsorEditId=null;
var sponsorLogoDataUrl=null;
var sponsorDocDataUrl=null;

function setSponsorTab(tab){
  SP_TAB=tab;
  ["tous","relancer","encours","actif","anciens"].forEach(function(t){
    var b=document.getElementById("sp-tab-"+t);
    if(b) b.classList.toggle("on",t===tab);
  });
  buildSponsors();
}

function sponsorFilteredList(){
  var all=getSponsors();
  var jour=crmIso(new Date());
  if(SP_TAB==="relancer") all=all.filter(function(s){return !!crmARelancer(s,jour);});
  else if(SP_TAB==="encours") all=all.filter(function(s){return SP_ETAPES_EN_COURS.indexOf(s.statut)>=0;});
  else if(SP_TAB==="anciens") all=all.filter(function(s){return s.statut==="expire"||s.statut==="refuse";});
  else if(SP_TAB!=="tous") all=all.filter(function(s){return s.statut===SP_TAB;});
  var q=((document.getElementById("sp-search")||{}).value||"").trim().toLowerCase();
  if(q) all=all.filter(function(s){return (s.nom||"").toLowerCase().indexOf(q)>=0;});
  all.sort(function(a,b){return (a.nom||"").localeCompare(b.nom||"");});
  return all;
}

var SP_STATUT_LABEL={prospect:"À contacter",contacte:"Contacté",interesse:"Intéressé",actif:"Signé",refuse:"Refusé",expire:"Ancien"};
var SP_STATUT_COLOR={prospect:"#E8670A",contacte:"#1565C0",interesse:"#6A1B9A",actif:"var(--grn)",refuse:"#C0392B",expire:"var(--mut)"};

function buildSponsors(){
  var all=getSponsors();
  var countEl=document.getElementById("sp-count");
  if(countEl) countEl.textContent=all.length+" sponsor"+(all.length>1?"s":"");
  var list=sponsorFilteredList();
  var nb=all.filter(function(s){return !!crmARelancer(s,crmIso(new Date()));}).length;
  var onglet=document.getElementById("sp-nb-relance"); if(onglet) onglet.textContent=nb?" ("+nb+")":"";
  var el=document.getElementById("sp-list");if(!el)return;
  el.innerHTML="";
  if(!list.length){
    el.innerHTML=gmVide({icone:"sponsor",titre:"Aucun sponsor",texte:"Suivez vos partenaires : contact, montant, contreparties promises et relances à faire.",bouton:{label:"+ Ajouter un sponsor",action:"showAddSponsor()"}});
    return;
  }
  var today=crmIso(new Date());
  list.forEach(function(s){
    var relanceDue=crmARelancer(s,today);
    var card=document.createElement("div");
    card.style.cssText="margin:0 12px 8px;background:var(--card);border:1px solid var(--bdr);border-left:4px solid "+(SP_STATUT_COLOR[s.statut]||"var(--bdr)")+";border-radius:var(--rs);padding:12px;cursor:pointer";
    card.addEventListener("click",function(){showEditSponsor(s.id);});
    var logoHtml=s.logo
      ? '<img src="'+authEsc(s.logo)+'" style="width:40px;height:40px;border-radius:8px;object-fit:cover;flex-shrink:0">'
      : '<div style="width:40px;height:40px;border-radius:8px;background:var(--bdr);display:flex;align-items:center;justify-content:center;font-size:16px;font-weight:800;color:var(--mut);flex-shrink:0">'+authEsc((s.nom||"?").charAt(0).toUpperCase())+'</div>';
    var top=document.createElement("div");
    top.style.cssText="display:flex;align-items:center;gap:10px";
    top.innerHTML=logoHtml
      +'<div style="flex:1;min-width:0">'
        +'<div style="font-size:13px;font-weight:700;color:var(--txt)">'+authEsc(s.nom||"")+'</div>'
        +'<div style="font-size:11px;color:var(--mut);margin-top:2px">'+(s.montant?Number(s.montant).toFixed(2)+" €":"Montant non précisé")+(s.dateFin?" · jusqu'au "+authEsc(s.dateFin.split("-").reverse().join("/")):"")+'</div>'
      +'</div>'
      +'<span style="font-size:10px;font-weight:700;padding:3px 9px;border-radius:20px;color:#fff;background:'+(SP_STATUT_COLOR[s.statut]||"var(--mut)")+'">'+(authEsc(SP_STATUT_LABEL[s.statut]||s.statut||""))+'</span>';
    card.appendChild(top);
    if(relanceDue){
      var alertBox=document.createElement("div");
      alertBox.style.cssText="margin-top:8px;padding:6px 10px;background:rgba(232,103,10,.1);border-radius:8px;font-size:11px;color:#E8670A;font-weight:700";
      alertBox.textContent=relanceDue==="fin"?"Convention à renouveler ("+crmDate(s.dateFin)+")":"Relance à faire ("+crmDate(s.relance)+")";
      card.appendChild(alertBox);
    }
    el.appendChild(card);
  });
}

function showAddSponsor(){
  sponsorEditId=null;
  sponsorLogoDataUrl=null;
  sponsorDocDataUrl=null;
  document.getElementById("sp-modal-title").textContent="Nouveau sponsor";
  document.getElementById("sp-nom").value="";
  document.getElementById("sp-statut").value="prospect";
  document.getElementById("sp-contact-nom").value="";
  document.getElementById("sp-contact-tel").value="";
  document.getElementById("sp-contact-email").value="";
  document.getElementById("sp-montant").value="";
  document.getElementById("sp-date-debut").value="";
  document.getElementById("sp-date-fin").value="";
  document.getElementById("sp-relance").value="";
  document.getElementById("sp-logo-preview").textContent="Aucun logo";
  document.getElementById("sp-doc-preview").textContent="Aucun document joint";
  document.getElementById("sp-notes").value="";
  document.getElementById("sp-logo-file").value="";
  document.getElementById("sp-doc-file").value="";
  var delBtn=document.getElementById("sp-delete-btn"); if(delBtn) delBtn.style.display="none";
  var histBox=document.getElementById("sp-historique"); if(histBox) histBox.style.display="none";
  crmRemplir(null);
  document.getElementById("sp-type").value="sponsoring";
  document.getElementById("sp-contreparties").value="";
  sponsorFormulesRemplir("");
  sponsorTypeMaj();
  document.getElementById("modal-sponsor").style.display="flex";
}

// Rapproche les lignes comptables "Sponsors/Partenaires" dont le champ
// Tiers correspond au nom du sponsor (comparaison insensible à la casse).
// Lien volontairement simple (par nom) plutôt qu'un vrai ID relationnel :
// cohérent avec le reste de la Comptabilité qui ne connaît pas les sponsors.
function sponsorPaiements(nom){
  if(typeof getComptabilite!=="function" || !nom) return [];
  var n=nom.trim().toLowerCase();
  return getComptabilite().filter(function(l){
    return l.categorie==="Sponsors/Partenaires" && (l.tiers||"").trim().toLowerCase()===n;
  }).sort(function(a,b){return (b.date||"")<(a.date||"")?-1:1;});
}
function renderSponsorHistorique(nom){
  var box=document.getElementById("sp-historique"), listEl=document.getElementById("sp-historique-list");
  if(!box||!listEl) return;
  var paiements=sponsorPaiements(nom);
  if(!paiements.length){ box.style.display="none"; return; }
  box.style.display="block";
  listEl.innerHTML=paiements.map(function(l){
    return '<div style="display:flex;justify-content:space-between;padding:6px 0;border-bottom:1px solid var(--bdr);font-size:12px">'
      +'<span style="color:var(--mut)">'+authEsc((l.date||"").split("-").reverse().join("/"))+(l.motif?" · "+authEsc(l.motif):"")+'</span>'
      +'<span style="font-weight:700;color:var(--grn)">+'+(l.montant||0).toFixed(2)+' €</span>'
    +'</div>';
  }).join("");
}

function showEditSponsor(id){
  var s=getSponsors().find(function(x){return x.id===id;});
  if(!s)return;
  sponsorEditId=id;
  sponsorLogoDataUrl=s.logo||null;
  sponsorDocDataUrl=s.document||null;
  document.getElementById("sp-modal-title").textContent="Modifier le sponsor";
  document.getElementById("sp-nom").value=s.nom||"";
  document.getElementById("sp-statut").value=s.statut||"prospect";
  document.getElementById("sp-contact-nom").value=s.contactNom||"";
  document.getElementById("sp-contact-tel").value=s.contactTel||"";
  document.getElementById("sp-contact-email").value=s.contactEmail||"";
  document.getElementById("sp-montant").value=s.montant||"";
  document.getElementById("sp-date-debut").value=s.dateDebut||"";
  document.getElementById("sp-date-fin").value=s.dateFin||"";
  document.getElementById("sp-relance").value=s.relance||"";
  document.getElementById("sp-logo-preview").textContent=s.logo?"🖼 Logo joint":"Aucun logo";
  document.getElementById("sp-doc-preview").textContent=s.document?"📎 Document joint":"Aucun document joint";
  document.getElementById("sp-notes").value=s.notes||"";
  document.getElementById("sp-logo-file").value="";
  document.getElementById("sp-doc-file").value="";
  var delBtn=document.getElementById("sp-delete-btn"); if(delBtn) delBtn.style.display="block";
  document.getElementById("sp-type").value=s.typePart==="mecenat"?"mecenat":"sponsoring";
  document.getElementById("sp-contreparties").value=s.contreparties||"";
  sponsorFormulesRemplir(s.formule||"");
  sponsorTypeMaj();
  renderSponsorHistorique(s.nom);
  crmRemplir(id);
  document.getElementById("modal-sponsor").style.display="flex";
}

function sponsorLogoPick(input){
  if(!input.files||!input.files[0])return;
  var file=input.files[0];
  if(file.type.indexOf("image")!==0){askAlert("Le logo doit être une image");input.value="";return;}
  if(file.size>700*1024){askAlert("Fichier trop volumineux (700 Ko max).");input.value="";return;}
  var reader=new FileReader();
  reader.onload=function(){
    sponsorLogoDataUrl=reader.result;
    var prev=document.getElementById("sp-logo-preview");
    if(prev) prev.textContent="🖼 "+file.name+" (joint)";
  };
  reader.readAsDataURL(file);
}
function sponsorDocPick(input){
  if(!input.files||!input.files[0])return;
  var file=input.files[0];
  var isPdf=file.type==="application/pdf", isImage=file.type.indexOf("image")===0;
  if(!isPdf&&!isImage){askAlert("Seules les photos et les PDF sont acceptés");input.value="";return;}
  if(file.size>700*1024){askAlert("Fichier trop volumineux (700 Ko max).");input.value="";return;}
  var reader=new FileReader();
  reader.onload=function(){
    sponsorDocDataUrl=reader.result;
    var prev=document.getElementById("sp-doc-preview");
    if(prev) prev.textContent="📎 "+file.name+" (joint)";
  };
  reader.readAsDataURL(file);
}

function saveSponsor(){
  var nom=((document.getElementById("sp-nom")||{}).value||"").trim();
  if(!nom){askAlert("Le nom du sponsor est obligatoire");return;}
  var list=getSponsors();
  var data={
    nom:nom,
    statut:document.getElementById("sp-statut").value,
    contactNom:(document.getElementById("sp-contact-nom").value||"").trim(),
    contactTel:(document.getElementById("sp-contact-tel").value||"").trim(),
    contactEmail:(document.getElementById("sp-contact-email").value||"").trim(),
    montant:parseFloat(document.getElementById("sp-montant").value)||null,
    dateDebut:document.getElementById("sp-date-debut").value||"",
    dateFin:document.getElementById("sp-date-fin").value||"",
    relance:document.getElementById("sp-relance").value||"",
    logo:sponsorLogoDataUrl||null,
    document:sponsorDocDataUrl||null,
    notes:(document.getElementById("sp-notes").value||"").trim(),
    typePart:document.getElementById("sp-type").value==="mecenat"?"mecenat":"sponsoring",
    contreparties:(document.getElementById("sp-contreparties").value||"").trim().slice(0,1500),
    formule:(function(v){ return v&&v!=="__gerer"?v:""; })(document.getElementById("sp-formule").value)
  };
  if(sponsorEditId){
    var idx=list.findIndex(function(x){return x.id===sponsorEditId;});
    if(idx>=0) list[idx]=Object.assign({},list[idx],crmPreparer(list[idx],data));
  } else {
    data=crmPreparer(null,data);
    data.id=Date.now().toString();
    list.push(data);
  }
  saveSponsors(list);
  closeModal("modal-sponsor");
  buildSponsors();
  showToast("Sponsor enregistré !");
}

function deleteSponsor(){
  if(!sponsorEditId)return;
  askConfirm("Supprimer ce sponsor ?",{danger:true,confirmText:"Supprimer"}).then(function(ok){
    if(!ok)return;
    var id=sponsorEditId, retire=getSponsors().find(function(x){return x.id===id;});
    saveSponsors(getSponsors().filter(function(x){return x.id!==id;}));
    closeModal("modal-sponsor");
    buildSponsors();
    if(retire) showUndoToast("Sponsor « "+(retire.nom||"")+" » supprimé",function(){
      var cur=getSponsors(); if(!cur.some(function(x){return x.id===id;})){ cur.push(retire); saveSponsors(cur); }
      buildSponsors();
    });
  });
}

// ═══ FACTURE (sponsors/partenaires) ═══════════════════════════════
// Infos légales (adresse/SIRET/TVA) : clubFacturationInfos() dans
// 08-parametres.js. Le compteur de numérotation vit à part, dans
// clubs/{clubId}/facturation_compteur/compteur — une collection dédiée
// avec sa propre règle hasPermission(clubId,'sponsors'), pour qu'un
// trésorier/bureau délégué puisse générer des factures sans avoir le
// droit (réservé au dirigeant) de modifier la fiche du club elle-même.
var SP_FACT_COUNTER=null, SP_FACT_FORMAT={prefixe:"FAC-",chiffres:5}; // valeur en cache une fois chargée depuis Firestore
function loadFactureCounter(cb){
  if(SP_FACT_COUNTER!=null){ cb(); return; }
  if(!window.fbGetDoc || !window.fbDb){ SP_FACT_COUNTER=1; cb(); return; }
  // Pas de club actif (écran de connexion) : rien à lire. On ne met PAS 1 en cache,
  // sinon le prochain numéro serait faux une fois connecté.
  if(!window.CURRENT_CLUB_ID) return;
  var ref; try{ ref=window.fbDoc(window.fbDb,"facturation_compteur","compteur"); }catch(e){ return; }
  window.fbGetDoc(ref).then(function(snap){
    var d=(snap.exists()&&snap.data())||{};
    SP_FACT_COUNTER=d.prochainNumero||1;
    if(typeof d.prefixe==="string") SP_FACT_FORMAT={prefixe:d.prefixe,chiffres:d.chiffres||1};
    cb();
  }).catch(function(){ SP_FACT_COUNTER=1; cb(); });
}
function factNumeroProchain(n){ return SP_FACT_FORMAT.prefixe+String(n===undefined?SP_FACT_COUNTER:n).padStart(SP_FACT_FORMAT.chiffres,"0"); }
// Le président et le secrétaire peuvent changer le numéro proposé (des factures faites hors de l'appli).
function factPeutNumeroter(){ return localStorage.getItem("asmb_profile")==="dirigeant"||!!(window.ASMB_USER&&window.ASMB_USER.titre==="secretaire"); }
// Même numéro écrit autrement (« fac-3 », « FAC-00003 ») = doublon.
function factNumeroCle(n){ return String(n||"").toUpperCase().replace(/\s+/g,"").replace(/0+(?=\d)/g,""); }
function factDoublon(n){ var c=factNumeroCle(n); return getFactures().find(function(f){ return factNumeroCle(f.numero)===c; })||null; }
function factNumeroLibre(){ var n=SP_FACT_COUNTER; while(factDoublon(factNumeroProchain(n))) n++; return factNumeroProchain(n); }
function factAlerteDoublon(d){
  var libre=factNumeroLibre();
  askAlert("Le numéro "+d.numero+" est déjà pris par la facture de "+d.client+". Deux factures ne peuvent pas avoir le même numéro. Prochain numéro libre : "+libre+".");
  return libre;
}
// Retient le numéro suivant à partir du dernier utilisé ou du prochain saisi : « 2026-014 » donne « 2026-015 ».
function factMemoriserNumero(numero,estLeProchain){
  var m=/^(.*?)(\d{1,9})$/.exec(numero); if(!m) return; // sans chiffres à la fin : le compteur ne bouge pas
  var n=parseInt(m[2],10)+(estLeProchain?0:1), memeSerie=m[1]===SP_FACT_FORMAT.prefixe;
  SP_FACT_COUNTER=(!estLeProchain&&memeSerie)?Math.max(SP_FACT_COUNTER,n):n;
  SP_FACT_FORMAT={prefixe:m[1],chiffres:m[2].length};
  if(window.fbDb&&window.fbSetDoc) window.fbSetDoc(window.fbDoc(window.fbDb,"facturation_compteur","compteur"),{prochainNumero:SP_FACT_COUNTER,prefixe:m[1],chiffres:m[2].length})
    .catch(function(e){ console.log("maj numéro facture:",(e&&e.code)||e); });
}
// Réserve un numéro : celui saisi par le président ou le secrétaire, sinon le prochain. cb le reçoit.
function reserverNumeroFacture(cb,saisi){
  loadFactureCounter(function(){ var numero=saisi||factNumeroProchain(); factMemoriserNumero(numero); cb(numero); });
}
function remplirProchainNumeroFacture(){
  var el=document.getElementById("fact-prochain-numero");
  if(!el) return;
  loadFactureCounter(function(){ el.value=factNumeroProchain(); el.dataset.avant=el.value; });
}

// ═══ CONVENTION DE PARTENARIAT (sponsoring ou mécénat) ═══════════════
// La fiche sponsor porte le type (sponsoring → facture ; mécénat → reçu fiscal CERFA),
// la formule choisie et les contreparties. Le PDF de convention se génère depuis la
// fiche (proposition pour un prospect, à signer ensuite). Formules du club :
// clubs/{clubId}/sponsor_formules (même droit que les sponsors).
function getSponsorFormules(){ try{ var l=JSON.parse(localStorage.getItem("asmb_sponsor_formules")||"null"); return Array.isArray(l)?l:null; }catch(e){ return null; } }
function saveSponsorFormules(l){ localStorage.setItem("asmb_sponsor_formules",JSON.stringify(l)); fsWriteCollection("sponsor_formules",l); if(typeof pclubMaj==="function") pclubMaj(); }
function sponsorFormulesRemplir(choisie){
  var sel=document.getElementById("sp-formule"); if(!sel) return;
  var l=sponsorFormulesListe();
  sel.innerHTML='<option value="">'+authEsc(gmT("— Sur mesure —"))+'</option>'+
    l.map(function(f){ return '<option value="'+authEsc(f.nom)+'">'+authEsc(f.nom)+(f.montant?" · "+Number(f.montant).toFixed(0)+" €":"")+'</option>'; }).join("")+
    '<option value="__gerer">⚙️ '+authEsc(gmT("Gérer les formules…"))+'</option>';
  if(choisie&&!l.some(function(f){ return f.nom===choisie; })) sel.insertAdjacentHTML("beforeend",'<option value="'+authEsc(choisie)+'">'+authEsc(choisie)+'</option>');
  sel.value=choisie||"";
  sel.setAttribute("data-prev",sel.value);
}
function sponsorFormuleChoisie(sel){
  if(sel.value==="__gerer"){ sel.value=sel.getAttribute("data-prev")||""; openSponsorFormules(); return; }
  sel.setAttribute("data-prev",sel.value);
  var f=sponsorFormulesListe().filter(function(x){ return x.nom===sel.value; })[0]; if(!f) return;
  if(f.montant) document.getElementById("sp-montant").value=f.montant;
  if(f.contreparties) document.getElementById("sp-contreparties").value=f.contreparties;
}
// Boutons selon le type : facture (sponsoring) ou reçu fiscal (mécénat), seulement sur une fiche enregistrée.
function sponsorTypeMaj(){
  var mec=document.getElementById("sp-type").value==="mecenat", edit=!!sponsorEditId;
  var c=document.getElementById("sp-cerfa-btn"); if(c) c.style.display=edit&&mec?"block":"none";
  var v=document.getElementById("sp-convention-btn"); if(v) v.style.display=edit?"block":"none";
}
function openSponsorFormules(){
  var s=gmSheet(gmT("Formules de partenariat")), b=s.body;
  var aide=document.createElement("div"); aide.style.cssText="font-size:12px;color:var(--mut);line-height:1.5;margin-bottom:10px";
  aide.textContent=gmT("Vos offres types : choisies sur une fiche sponsor, elles remplissent le montant et les contreparties.");
  b.appendChild(aide);
  var liste=sponsorFormulesListe().map(function(f){ return {id:f.id,nom:f.nom,montant:f.montant,contreparties:f.contreparties}; });
  var zone=document.createElement("div"); b.appendChild(zone);
  var st="width:100%;padding:8px 10px;border:1px solid var(--bdr);border-radius:8px;background:var(--bg);color:var(--txt);font-size:13px;box-sizing:border-box";
  function dessiner(){
    zone.innerHTML="";
    liste.forEach(function(f,i){
      var c=document.createElement("div"); c.style.cssText="border:1px solid var(--bdr);border-radius:10px;padding:10px;margin-bottom:8px;background:var(--card)";
      var l1=document.createElement("div"); l1.style.cssText="display:flex;gap:8px;margin-bottom:6px";
      var nom=document.createElement("input"); nom.value=f.nom||""; nom.placeholder=gmT("Nom (ex : Or)"); nom.maxLength=40; nom.style.cssText=st+";flex:1";
      nom.oninput=function(){ f.nom=nom.value; };
      var mt=document.createElement("input"); mt.type="number"; mt.min="0"; mt.step="1"; mt.value=f.montant||""; mt.placeholder="€"; mt.style.cssText=st+";width:90px;flex:none";
      mt.oninput=function(){ f.montant=parseFloat(mt.value)||0; };
      l1.appendChild(nom); l1.appendChild(mt); c.appendChild(l1);
      var cp=document.createElement("textarea"); cp.rows=3; cp.value=f.contreparties||""; cp.style.cssText=st;
      cp.oninput=function(){ f.contreparties=cp.value; };
      c.appendChild(cp);
      gmRow(c).appendChild(gmBtn(gmT("Supprimer"),"danger",function(){ liste.splice(i,1); dessiner(); }));
      zone.appendChild(c);
    });
  }
  dessiner();
  var r=gmRow(b);
  r.appendChild(gmBtn("+ "+gmT("Ajouter une formule"),"soft",function(){ if(liste.length>=8) return; liste.push({id:"",nom:"",montant:0,contreparties:""}); dessiner(); }));
  r.appendChild(gmBtn(gmT("Enregistrer"),"primary",function(){
    var propre=liste.filter(function(f){ return String(f.nom||"").trim(); }).map(function(f,i){
      return {id:f.id||("f"+Date.now().toString(36)+i), nom:String(f.nom).trim().slice(0,40), montant:Math.max(0,Number(f.montant)||0), contreparties:String(f.contreparties||"").trim().slice(0,1500)};
    });
    // Formules supprimées : retirées aussi du serveur.
    var avant=getSponsorFormules()||[], ids=propre.map(function(f){ return f.id; });
    avant.forEach(function(f){ if(ids.indexOf(f.id)<0&&window.fbDeleteDoc&&window.fbDoc&&window.fbDb) window.fbDeleteDoc(window.fbDoc(window.fbDb,"sponsor_formules",f.id)).catch(function(){}); });
    saveSponsorFormules(propre);
    var sel=document.getElementById("sp-formule"); sponsorFormulesRemplir(sel?sel.value:"");
    s.modal.remove(); showToast(gmT("Formules enregistrées"));
  }));
}
// Mécénat : le reçu fiscal se fait depuis la ligne de don en compta. On ouvre une nouvelle
// ligne pré-remplie (Recette › Dons, tiers = mécène) ; une fois enregistrée, bouton « Reçu fiscal ».
function sponsorRecuFiscal(){
  if(typeof hasModulePermission==="function"&&!hasModulePermission("comptabilite")){ askAlert(gmT("Le reçu fiscal se fait depuis la comptabilité : demande au trésorier ou au dirigeant.")); return; }
  var nom=(document.getElementById("sp-nom").value||"").trim(), mt=parseFloat(document.getElementById("sp-montant").value)||"";
  closeModal("modal-sponsor");
  showAddComptaLine();
  window.GM_CERFA_APRES=true;
  setComptaType("recette");
  var cat=document.getElementById("cl-categorie"); if(cat) cat.value="Dons";
  document.getElementById("cl-montant").value=mt;
  document.getElementById("cl-tiers").value=nom;
  document.getElementById("cl-motif").value=gmT("Mécénat")+" "+nom;
  askAlert(gmT("Vérifie la date et le moyen de paiement du don puis enregistre : le reçu fiscal s'ouvre ensuite."));
}
