/* ===== 17j-page-club.js — Page publique du club et « Devenir partenaire » ===== */
// Le club a un seul lien à diffuser (?vitrine=clubId) : inscription, essai, matchs, événements, sponsors.
// Comme la page d'essai, elle ne lit rien du club : l'appli du dirigeant y recopie ce qui est public
// (club_pages/{clubId}, lisible par son lien). Aucun nom de personne n'y est recopié.
// Les demandes de partenariat arrivent dans clubs/{id}/demandes_partenaire (création seule, sans compte).

var PCLUB_URL="https://generalmanagerapp.fr/?vitrine=";
var PCLUB_PAGE=null, PCLUB_MINUTEUR=null, PCLUB_LOGOS={};

function pclubLien(){ return PCLUB_URL+encodeURIComponent(window.CURRENT_CLUB_ID||""); }
function pclubDirigeant(){ var u=window.ASMB_USER; return !!u&&(u.roles||[]).indexOf("dirigeant")>=0; }
function pclubRef(){ return window.fbDoc(window.fbDb,"club_pages",window.CURRENT_CLUB_ID); }
function pclubCharger(){
  if(!window.fbGetDoc||!window.CURRENT_CLUB_ID) return Promise.resolve(null);
  return window.fbGetDoc(pclubRef()).then(function(s){
    PCLUB_PAGE=(s&&s.exists())?s.data():{actif:false}; return PCLUB_PAGE;
  }).catch(function(){ return null; });
}

// ── Sponsors affichés : les partenaires signés, dans l'ordre et la taille choisis ──
function pclubSponsors(){
  var jour=crmIso(new Date());
  return getSponsors().filter(function(s){ return s.statut==="actif"&&(!s.dateFin||s.dateFin>=jour); }).sort(function(a,b){
    var x=a.page&&a.page.ordre!=null?a.page.ordre:999, y=b.page&&b.page.ordre!=null?b.page.ordre:999;
    return x!==y?x-y:String(a.nom||"").localeCompare(String(b.nom||""));
  });
}
function pclubRegler(id,fn){
  var l=getSponsors(), s=l.find(function(x){ return x.id===id; }); if(!s) return;
  s.page=Object.assign({},s.page||{}); fn(s.page); saveSponsors(l);
}
// Les logos sont réduits avant publication : la page entière tient dans une seule fiche.
function pclubReduire(src){
  if(!src||!/^data:image\//.test(src)) return Promise.resolve(null);
  var cle=src.length+":"+src.slice(-60);
  if(PCLUB_LOGOS[cle]) return Promise.resolve(PCLUB_LOGOS[cle]);
  return new Promise(function(ok){
    var img=new Image();
    img.onload=function(){
      var r=Math.min(1,320/Math.max(img.width||1,img.height||1)), c=document.createElement("canvas");
      c.width=Math.max(1,Math.round(img.width*r)); c.height=Math.max(1,Math.round(img.height*r));
      var g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(img,0,0,c.width,c.height);
      var d=c.toDataURL("image/jpeg",0.82);
      if(d.length>60000) d=c.toDataURL("image/jpeg",0.5);
      PCLUB_LOGOS[cle]=d.length<=60000?d:null; ok(PCLUB_LOGOS[cle]);
    };
    img.onerror=function(){ ok(null); };
    img.src=src;
  });
}

// ── Ce qui est recopié sur la page ──
function pclubJour(){ return essaiJourLocal(new Date()); }
function pclubMatchs(){
  var auj=pclubJour();
  return getEvents().filter(function(e){ return e.type==="match"&&!e.cancelled&&e.statut!=="attente"&&e.date>=auj; })
    .sort(function(a,b){ return (a.date+(a.heure||""))>(b.date+(b.heure||""))?1:-1; }).slice(0,8)
    .map(function(e){ return {date:e.date,heure:String(e.heure||"").slice(0,30),equipe:String(e.equipe||"").slice(0,60),
      adversaire:String((e.score&&e.score.adversaire)||"").slice(0,60),lieu:String(e.lieu||"").slice(0,100)}; });
}
// Seuls les événements qui ont déjà leur page d'inscription ouverte (donc déjà publics).
function pclubEvenements(){
  var auj=pclubJour();
  return getEvents().filter(function(e){ return e.inscr&&e.inscr.actif&&!e.cancelled&&(e.dateFin||e.date)>=auj; })
    .sort(function(a,b){ return a.date>b.date?1:-1; }).slice(0,8)
    .map(function(e){ return {id:String(e.id),titre:String(e.titre||eventTypeLabel(e.type)).slice(0,100),date:e.date,heure:String(e.heure||"").slice(0,30),lieu:String(e.lieu||"").slice(0,100)}; });
}
function pclubConstruire(reglages){
  var c=window.CURRENT_CLUB||{}, liste=pclubSponsors().filter(function(s){ return !(s.page&&s.page.cache); }).slice(0,12);
  return Promise.all(liste.map(function(s){ return pclubReduire(s.logo); })).then(function(logos){
    // Seulement les offres que le club a enregistrées : jamais les montants d'exemple.
    var formules=(getSponsorFormules()||[]).slice().sort(function(a,b){ return (Number(b.montant)||0)-(Number(a.montant)||0); }).slice(0,8).map(function(f){
      return {nom:String(f.nom||"").slice(0,40),montant:Number(f.montant)||0,contreparties:String(f.contreparties||"").slice(0,400)};
    });
    return {
      actif:reglages.actif===true, partenaires:reglages.partenaires===true,
      message:String(reglages.message||"").slice(0,200), contact:String(reglages.contact||"").slice(0,25),
      nom:c.name||"", logo:c.logo||null, couleur:c.couleur||null, couleur2:c.couleur2||null, liens:c.liens||{},
      matchs:pclubMatchs(), evenements:pclubEvenements(),
      sponsors:liste.map(function(s,i){ return {nom:String(s.nom||"").slice(0,60),logo:logos[i],grand:!!(s.page&&s.page.grand)}; }),
      formules:reglages.partenaires===true?formules:[]
    };
  });
}
function pclubPublier(reglages){
  return pclubConstruire(reglages).then(function(page){
    // Rien de neuf : pas d'écriture.
    var avant=Object.assign({},PCLUB_PAGE||{}); delete avant.majLe;
    if(PCLUB_PAGE&&JSON.stringify(avant)===JSON.stringify(page)) return PCLUB_PAGE;
    var nouvelle=Object.assign({},page,{majLe:Date.now()});
    return window.fbSetDoc(pclubRef(),nouvelle).then(function(){ PCLUB_PAGE=nouvelle; return nouvelle; });
  });
}
// Appelé quand le planning ou les sponsors changent (et de temps en temps pour le reste).
function pclubMaj(){
  if(typeof clearTimeout!=="function") return;
  clearTimeout(PCLUB_MINUTEUR);
  PCLUB_MINUTEUR=setTimeout(function(){
    if(window.GM_DEMO||!pclubDirigeant()||!window.fbSetDoc||!PCLUB_PAGE||PCLUB_PAGE.actif!==true) return;
    if(!getEvents().length&&(PCLUB_PAGE.matchs||[]).length) return; // planning pas encore chargé
    if(!getSponsors().length&&(PCLUB_PAGE.sponsors||[]).length) return; // sponsors pas encore chargés
    pclubPublier(PCLUB_PAGE).catch(function(){});
  },5000);
}
function pclubVerifier(){
  if(window.GM_DEMO||!pclubDirigeant()) return;
  pclubCharger().then(function(p){ if(p) pclubMaj(); });
}
if(typeof setInterval==="function"){ setTimeout(pclubVerifier,25000); setInterval(pclubVerifier,600000); }

// ── Réglages (dirigeant) ──
function pclubOuvrir(){
  if(!pclubDirigeant()){ askAlert("Seul le dirigeant règle la page du club."); return; }
  var s=gmSheet("Page du club");
  var attente=document.createElement("div"); attente.className="empty-state"; attente.textContent="Chargement…"; s.body.appendChild(attente);
  pclubCharger().then(function(p){
    attente.remove();
    if(!p){ s.body.textContent="Connexion impossible. Réessayez dans un instant."; return; }
    pclubFormulaire(s,p);
  });
}
function pclubCase(parent,texte,coche){
  var l=document.createElement("label"); l.style.cssText="display:flex;gap:10px;align-items:center;font-size:13px;font-weight:700;color:var(--txt);margin-bottom:10px;min-height:32px;cursor:pointer";
  var c=document.createElement("input"); c.type="checkbox"; c.checked=!!coche; c.style.cssText="width:18px;height:18px;flex:0 0 auto";
  var t=document.createElement("span"); t.textContent=texte; l.appendChild(c); l.appendChild(t); parent.appendChild(l);
  return c;
}
function pclubChamp(parent,titre,valeur,max,type){
  var t=document.createElement("div"); t.className="form-label"; t.style.margin="6px 0"; t.textContent=titre; parent.appendChild(t);
  var i=document.createElement("input"); i.className="form-input"; i.type=type||"text"; i.maxLength=max; i.value=valeur||""; i.setAttribute("aria-label",titre); parent.appendChild(i);
  return i;
}
function pclubFormulaire(s,p){
  var b=s.body;
  var aide=document.createElement("div"); aide.style.cssText="font-size:12px;color:var(--mut);line-height:1.5;margin-bottom:12px";
  aide.textContent="Un seul lien à partager : inscription, séance d'essai, matchs, événements et sponsors. Il s'ouvre sans compte et se met à jour tout seul.";
  b.appendChild(aide);
  var actif=pclubCase(b,"Page ouverte",p.actif), partenaires=pclubCase(b,"Proposer « Devenir partenaire »",p.partenaires!==false);
  var message=pclubChamp(b,"Phrase sous le nom (facultatif)",p.message,200);
  var contact=pclubChamp(b,"Téléphone affiché (facultatif)",p.contact,25,"tel");
  var titre=document.createElement("div"); titre.className="form-label"; titre.style.margin="14px 0 6px"; titre.textContent="Sponsors affichés"; b.appendChild(titre);
  var zone=document.createElement("div"); b.appendChild(zone);
  pclubListeSponsors(zone);
  var aideF=document.createElement("div"); aideF.style.cssText="font-size:12px;color:var(--mut);line-height:1.5;margin-top:6px";
  aideF.textContent="Vos prix s'affichent sur la page seulement après les avoir enregistrés dans « Formules proposées ».";
  b.appendChild(aideF);
  var r=gmRow(b);
  r.appendChild(gmBtn("Formules proposées","soft",openSponsorFormules));
  var r2=gmRow(b);
  r2.appendChild(gmBtn("Enregistrer","primary",function(btn){
    btn.disabled=true;
    pclubPublier({actif:actif.checked,partenaires:partenaires.checked,message:message.value.trim(),contact:contact.value.trim()}).then(function(page){
      s.modal.remove();
      if(page.actif) pclubPartager(); else showToast("Page fermée");
    }).catch(function(e){ btn.disabled=false; askAlert("Erreur : "+((e&&e.code)||e)); });
  }));
  if(p.actif) r2.appendChild(gmBtn("Lien et QR code","soft",function(){ s.modal.remove(); pclubPartager(); }));
}
function pclubListeSponsors(zone){
  zone.innerHTML="";
  var l=pclubSponsors();
  if(!l.length){
    var v=document.createElement("div"); v.style.cssText="font-size:12px;color:var(--mut);line-height:1.5;margin-bottom:8px";
    v.textContent="Aucun sponsor signé pour l'instant. Passez un sponsor en « Signé » dans sa fiche pour l'afficher ici.";
    zone.appendChild(v); return;
  }
  l.forEach(function(s,i){
    var c=document.createElement("div"); c.style.cssText="border:1px solid var(--bdr);border-radius:12px;padding:10px;margin-bottom:8px;background:var(--card)";
    var n=document.createElement("div"); n.style.cssText="font-size:13px;font-weight:800;color:var(--txt);margin-bottom:8px"; n.setAttribute("data-notr",""); n.textContent=s.nom||""; c.appendChild(n);
    var r=document.createElement("div"); r.style.cssText="display:flex;gap:6px;flex-wrap:wrap"; c.appendChild(r);
    var bouton=function(texte,nom,fn,off){
      var x=document.createElement("button"); x.type="button"; x.textContent=texte; x.setAttribute("aria-label",nom); x.disabled=!!off;
      x.style.cssText="min-height:36px;padding:6px 12px;border-radius:18px;border:1px solid var(--bdr);background:transparent;color:var(--txt);font-size:12px;font-weight:700;cursor:pointer;opacity:"+(off?".35":"1");
      x.addEventListener("click",function(){ fn(); pclubListeSponsors(zone); }); r.appendChild(x);
    };
    var deplacer=function(pas){
      var ids=l.map(function(y){ return y.id; }); ids.splice(i,1); ids.splice(i+pas,0,s.id);
      var tous=getSponsors();
      ids.forEach(function(id,k){ var y=tous.find(function(z){ return z.id===id; }); if(y) y.page=Object.assign({},y.page||{},{ordre:k}); });
      saveSponsors(tous);
    };
    var reg=s.page||{};
    bouton("↑","Monter",function(){ deplacer(-1); },i===0);
    bouton("↓","Descendre",function(){ deplacer(1); },i===l.length-1);
    bouton(reg.grand?"Grand":"Petit","Changer la taille",function(){ pclubRegler(s.id,function(g){ g.grand=!g.grand; }); });
    bouton(reg.cache?"Caché":"Affiché","Afficher ou cacher",function(){ pclubRegler(s.id,function(g){ g.cache=!g.cache; }); });
    zone.appendChild(c);
  });
}
function pclubPartager(){
  var url=pclubLien(), s=gmSheet("Page du club");
  var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  t.textContent="Mettez ce lien sur Instagram ou affichez le QR code au gymnase.";
  var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
  var box=document.createElement("div"); qr.appendChild(box);
  var u=document.createElement("div"); u.style.cssText="font-size:12px;color:var(--mut);word-break:break-all;margin-bottom:10px"; u.setAttribute("data-notr",""); u.textContent=url;
  s.body.appendChild(t); s.body.appendChild(qr); s.body.appendChild(u);
  if(typeof QRCode!=="undefined") new QRCode(box,{text:url,width:180,height:180}); else qr.style.display="none";
  var r=gmRow(s.body);
  r.appendChild(gmBtn("Copier le lien","primary",function(){ navigator.clipboard.writeText(url).then(function(){ showToast("Lien copié"); },function(){ askAlert(url); }); }));
  r.appendChild(gmBtn("Voir la page","soft",function(){ window.open(url,"_blank","noopener"); }));
}

// ── Demandes de partenariat reçues (écran Sponsors) ──
function pclubDemandes(){
  var scr=document.getElementById("scr-sponsors"), liste=document.getElementById("sp-list"); if(!scr||!liste) return;
  var box=document.getElementById("sp-demandes");
  if(!box){ box=document.createElement("div"); box.id="sp-demandes"; liste.parentNode.insertBefore(box,liste); }
  box.innerHTML="";
  if(window.GM_DEMO||!window.fbGetDocs||!window.fbDb) return;
  window.fbGetDocs(window.fbCollection(window.fbDb,"demandes_partenaire")).then(function(snap){
    var l=[]; snap.forEach(function(d){ var v=d.data(); v._id=d.id; l.push(v); });
    l.sort(function(a,b){ return ((b.at&&b.at.toMillis)?b.at.toMillis():0)-((a.at&&a.at.toMillis)?a.at.toMillis():0); });
    box.innerHTML="";
    l.forEach(function(x){ box.appendChild(pclubDemandeCarte(x)); });
  }).catch(function(){});
}
function pclubDemandeCarte(x){
  var c=document.createElement("div"); c.style.cssText="margin:10px 12px 0;border:1.5px solid #E8670A;border-radius:var(--rs);padding:12px;background:var(--card)";
  c.innerHTML='<div style="font-size:11px;font-weight:800;color:#E8670A;margin-bottom:4px">Demande de partenariat</div>'+
    '<div data-notr style="font-size:14px;font-weight:800;color:var(--txt)">'+authEsc(x.entreprise||"")+'</div>'+
    '<div data-notr style="font-size:12px;color:var(--mut);line-height:1.5">'+authEsc([x.nom,x.tel,x.offre].filter(Boolean).join(" · "))+(x.message?"<br>"+authEsc(x.message):"")+'</div>';
  var r=gmRow(c);
  var effacer=function(){ return window.fbDeleteDoc(window.fbDoc(window.fbDb,"demandes_partenaire",x._id)); };
  r.appendChild(gmBtn("Ajouter au suivi","primary",function(btn){
    btn.disabled=true;
    var l=getSponsors(), f=(typeof sponsorFormulesListe==="function"?sponsorFormulesListe():[]).filter(function(y){ return y.nom===x.offre; })[0];
    var fiche=crmPreparer(null,{nom:String(x.entreprise||"").slice(0,60),statut:"prospect",contactNom:String(x.nom||"").slice(0,60),contactTel:String(x.tel||"").slice(0,20),contactEmail:"",
      montant:f&&f.montant?f.montant:null,dateDebut:"",dateFin:"",relance:crmIso(new Date()),logo:null,document:null,notes:String(x.message||"").slice(0,300),typePart:"sponsoring",
      contreparties:f&&f.contreparties?f.contreparties:"",formule:f?f.nom:""});
    fiche.id=Date.now().toString(); l.push(fiche); saveSponsors(l); buildSponsors();
    effacer().catch(function(){}); c.remove(); showToast("Ajouté au suivi");
  }));
  if(x.tel) r.appendChild(gmBtn("Appeler","soft",function(){ window.location.href="tel:"+String(x.tel).replace(/[^\d+]/g,""); }));
  r.appendChild(gmBtn("Supprimer","ghost",function(){
    askConfirm("Supprimer cette demande ?",{danger:true,confirmText:"Supprimer"}).then(function(ok){ if(ok) effacer().then(function(){ c.remove(); }).catch(function(e){ askAlert("Erreur : "+((e&&e.code)||e)); }); });
  }));
  return c;
}

// ── Page publique (?vitrine=clubId), sans compte ──
function showClubPublic(clubId){
  clubId=String(clubId||"").replace(/[^a-z0-9-]/gi,"").slice(0,60);
  var nav=document.getElementById("bnav-main"); if(nav) nav.style.display="none";
  stack=["vitrine"]; showScr("vitrine");
  var el=document.getElementById("vitrine-content"); if(!el) return;
  el.innerHTML='<div class="pclub"><p class="pclub-mot">Chargement…</p></div>';
  var tours=0;
  (function attendre(){
    var dire=function(t){ el.innerHTML='<div class="pclub"><p class="pclub-mot">'+authEsc(t)+'</p></div>'; };
    if(!window.fbGetDoc||!window.fbDb){ if(tours++<60){ setTimeout(attendre,100); return; } dire("Connexion impossible. Réessayez dans un instant."); return; }
    window.fbGetDoc(window.fbDoc(window.fbDb,"club_pages",clubId)).then(function(snap){
      if(!snap.exists()||snap.data().actif!==true){ dire("Cette page n'est pas ouverte. Vérifiez le lien reçu."); return; }
      var p=snap.data();
      window.CURRENT_CLUB_ID=clubId;
      window.CURRENT_CLUB={id:clubId,name:p.nom||"",logo:(typeof p.logo==="string"&&/^data:image\//.test(p.logo))?p.logo:null,couleur:p.couleur||null,couleur2:p.couleur2||null,liens:p.liens||{}};
      if(typeof applyClubColor==="function") applyClubColor();
      try{ document.title=p.nom||"Club"; }catch(e){}
      pclubRendre(el,p,clubId);
      // Le bouton « Demander un essai » n'apparaît que si le club a ouvert les essais.
      window.fbGetDoc(window.fbDoc(window.fbDb,"essai_pages",clubId)).then(function(es){
        var b=document.getElementById("pclub-essai"); if(b&&es.exists()&&es.data().actif===true) b.style.display="";
      }).catch(function(){});
    }).catch(function(){ dire("Connexion impossible. Réessayez dans un instant."); });
  })();
}
function pclubDate(iso){
  var d=new Date(iso+"T12:00:00"); if(isNaN(d)) return "";
  return '<b>'+authEsc(d.toLocaleDateString("fr-FR",{weekday:"short"}))+'</b><span>'+authEsc(d.toLocaleDateString("fr-FR",{day:"numeric",month:"short"}))+'</span>';
}
function pclubRendre(el,p,clubId){
  var base=location.pathname, id=encodeURIComponent(clubId), auj=pclubJour();
  var lignes=function(l){ return '<div class="pclub-bloc">'+l.join("")+'</div>'; };
  var matchs=(p.matchs||[]).filter(function(m){ return m.date>=auj; }).slice(0,5).map(function(m){
    return '<div class="pclub-ligne"><div class="pclub-date">'+pclubDate(m.date)+'</div><div data-notr><b>'+authEsc(m.equipe+(m.adversaire?" · "+m.adversaire:""))+'</b><span>'+authEsc([m.heure,m.lieu].filter(Boolean).join(" · "))+'</span></div></div>';
  });
  var evts=(p.evenements||[]).filter(function(e){ return e.date>=auj; }).map(function(e){
    return '<a class="pclub-ligne" href="'+authEsc(base+"?evt="+encodeURIComponent(clubId+"__"+e.id))+'"><div class="pclub-date">'+pclubDate(e.date)+'</div><div data-notr><b>'+authEsc(e.titre)+'</b><span>'+authEsc([e.heure,e.lieu].filter(Boolean).join(" · "))+'</span></div><i>›</i></a>';
  });
  var sponsors=(p.sponsors||[]).map(function(s){
    var logo=typeof s.logo==="string"&&/^data:image\//.test(s.logo);
    return '<div class="pclub-sp'+(s.grand?" grand":"")+'">'+(logo?'<img src="'+authEsc(s.logo)+'" alt="'+authEsc(s.nom)+'">':'<span data-notr>'+authEsc(s.nom)+'</span>')+'</div>';
  });
  var logoClub=window.CURRENT_CLUB.logo;
  var h='<div class="pclub">'+
    (logoClub?'<img class="pclub-logo" src="'+authEsc(logoClub)+'" alt="">':'')+
    '<h1 data-notr>'+authEsc(p.nom||"")+'</h1>'+(p.message?'<p class="pclub-mot" data-notr>'+authEsc(p.message)+'</p>':'')+
    '<div class="pclub-boutons"><a class="pclub-plein" href="'+authEsc(base+"?inscription=1&club="+id)+'">S\'inscrire</a>'+
    '<a id="pclub-essai" style="display:none" href="'+authEsc(base+"?essai="+id)+'">Demander un essai</a></div>';
  if(matchs.length) h+='<h2>Prochains matchs</h2>'+lignes(matchs);
  if(evts.length) h+='<h2>Événements</h2>'+lignes(evts);
  if(sponsors.length) h+='<h2>Ils nous soutiennent</h2><div class="pclub-sps">'+sponsors.join("")+'</div>';
  if(p.partenaires===true) h+='<button type="button" id="pclub-devenir" class="pclub-devenir">Devenir partenaire</button><div id="pclub-form"></div>';
  var tel=String(p.contact||"").replace(/[^\d+]/g,"");
  if(tel) h+='<div class="pclub-boutons"><a href="'+authEsc("tel:"+tel)+'">Nous appeler · <span data-notr>'+authEsc(p.contact)+'</span></a></div>';
  h+='<div class="pclub-liens">'+clubLiensHtml()+'</div></div>';
  el.innerHTML=h;
  var b=document.getElementById("pclub-devenir");
  if(b) b.addEventListener("click",function(){ b.style.display="none"; pclubFormPartenaire(p); });
}
function pclubFormPartenaire(p){
  var z=document.getElementById("pclub-form"); if(!z) return;
  var champ=function(id,titre,max,type){ return '<label for="'+id+'">'+titre+'</label><input id="'+id+'" maxlength="'+max+'" type="'+(type||"text")+'">'; };
  var offres=(p.formules||[]).map(function(f,i){
    return '<label class="pclub-offre"><input type="radio" name="pclub-offre" value="'+i+'"><span><b data-notr>'+authEsc(f.nom)+(f.montant?" · "+Number(f.montant).toFixed(0)+" €":"")+'</b>'+(f.contreparties?'<small data-notr>'+authEsc(f.contreparties)+'</small>':'')+'</span></label>';
  }).join("");
  z.innerHTML='<div class="pclub-bloc pclub-form"><h2>Devenir partenaire</h2>'+offres+
    champ("pclub-ent","Entreprise",60)+champ("pclub-nom","Votre nom",60)+champ("pclub-tel","Votre téléphone",20,"tel")+
    '<label for="pclub-msg">Un message pour le club (facultatif)</label><textarea id="pclub-msg" rows="2" maxlength="300"></textarea>'+
    '<input id="pclub-hp" tabindex="-1" autocomplete="off" aria-hidden="true" style="position:absolute;left:-5000px;width:1px;height:1px;opacity:0">'+
    '<button type="button" id="pclub-envoyer">Envoyer ma demande</button>'+
    '<small>Vos coordonnées servent uniquement au club pour vous recontacter.</small></div>';
  document.getElementById("pclub-envoyer").addEventListener("click",function(){
    var btn=this, v=function(id){ return String((document.getElementById(id)||{}).value||"").trim(); };
    var merci=function(){ z.innerHTML='<div class="pclub-bloc pclub-form"><h2>Merci, c\'est envoyé. Le club vous rappelle.</h2></div>'; };
    if(v("pclub-hp")){ merci(); return; }
    var tel=v("pclub-tel").replace(/[\s.\-()]/g,"");
    if(v("pclub-ent").length<2) return askAlert("Indiquez l'entreprise.");
    if(v("pclub-nom").length<2) return askAlert("Indiquez votre nom.");
    if(!/^[+]?[0-9]{9,15}$/.test(tel)) return askAlert("Numéro de téléphone invalide.");
    var choix=z.querySelector('input[name="pclub-offre"]:checked'), f=choix?(p.formules||[])[Number(choix.value)]:null;
    btn.disabled=true;
    window.fbAddDoc(window.fbCollection(window.fbDb,"demandes_partenaire"),{
      entreprise:v("pclub-ent").slice(0,60), nom:v("pclub-nom").slice(0,60), tel:tel, offre:f?String(f.nom).slice(0,40):"",
      message:v("pclub-msg").slice(0,300), statut:"nouvelle", at:window.fbServerTimestamp()
    }).then(merci).catch(function(){ btn.disabled=false; askAlert("Envoi impossible. Réessayez dans un instant."); });
  });
}
