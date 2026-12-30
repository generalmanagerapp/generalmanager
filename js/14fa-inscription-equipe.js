/* ===== 14fa-inscription-equipe.js — Page d'inscription d'une équipe : affiche, date limite, cartes de catégories, effectif =====
 * Affiche : image publiée à part dans trn_pages/{clubId__eventId_affiche} (mêmes règles que la page), pour ne pas alourdir
 * la page suivie en direct. Prix : `prixCat` {catégorie: €}, calculé aussi par le serveur (functions/index.js, trnPublic).
 * Effectif : un stop 3x3 Series demande 7 joueurs (prénom, nom, année, licence ou profil FIBA, photos oui/non), définitifs
 * pour la saison (functions/trn-effectif.js). Noms et licences : staff seul (trn_inscriptions, trn_equipes), jamais publiés. */
var TRN_EFFECTIF=7;

// ── Prix ──────────────────────────────────────────────────────────────
// {cat: €} saisi par le staff : seulement les catégories proposées, 0 = gratuit, vide = prix commun.
function trnPrixNet(m,cats){
  var o={}; (cats||[]).forEach(function(k){ var v=(m||{})[k]; if(v===""||v==null) return; var n=Number(v); if(isFinite(n)&&n>=0) o[k]=Math.min(1000,Math.round(n*100)/100); }); return o;
}
// Prix publiés : toutes les catégories, même au prix commun (une publication « merge » n'efface pas une clé retirée).
function trnPrixPublies(m,cats,base){ var net=trnPrixNet(m,cats), o={}; (cats||[]).forEach(function(k){ o[k]=net[k]!=null?net[k]:base; }); return o; }
function trnPrixDe(p,cat){ var v=((p&&p.prixCat)||{})[cat]; v=typeof v==="number"?v:Number(p&&p.fraisEquipe); return isFinite(v)&&v>0?v:0; }
function trnPrixTxt(n){ return String(Math.round(n*100)/100).replace(".",",")+" €"; }
// Un seul prix pour toutes les catégories ? Sinon chaque carte porte le sien.
function trnPrixUnique(p,cats){ return (cats||[]).every(function(c){ return trnPrixDe(p,c)===trnPrixDe(p,cats[0]); }); }

// ── Affiche ───────────────────────────────────────────────────────────
function trnAfficheRef(eid){ return window.fbDoc(window.fbDb,"trn_pages",trnPageId(eid)+"_affiche"); }
function trnAfficheSigne(e){ return JSON.stringify([e.affiche,e.titre,e.date,e.dateFin,e.heure,e.lieu,e.adresse]); }
// Publie l'affiche enregistrée du tournoi, seulement si elle a changé depuis la dernière fois sur cet appareil.
function trnAffichePublier(e){
  if(!e||!e.affiche||window.GM_DEMO||typeof gmAfficheDessiner!=="function"||!window.fbSetDoc) return Promise.resolve();
  var cle="gm_trn_affiche_"+trnPageId(e.id), sig=trnCleTexte(trnAfficheSigne(e));
  try{ if(localStorage.getItem(cle)===sig) return Promise.resolve(); }catch(x){}
  var cv=document.createElement("canvas");
  return gmAfficheDessiner(e,cv).then(function(){
    var k=Math.min(1,1000/Math.max(cv.width,cv.height)), r=document.createElement("canvas"); r.width=Math.round(cv.width*k); r.height=Math.round(cv.height*k);
    var x=r.getContext("2d"); x.fillStyle="#fff"; x.fillRect(0,0,r.width,r.height); x.drawImage(cv,0,0,r.width,r.height);
    return window.fbSetDoc(trnAfficheRef(e.id),{clubId:window.CURRENT_CLUB_ID,eventId:String(e.id)+"_affiche",img:r.toDataURL("image/jpeg",0.82),le:Date.now()});
  }).then(function(){ return window.fbSetDoc(window.fbDoc(window.fbDb,"trn_pages",trnPageId(e.id)),{clubId:window.CURRENT_CLUB_ID,eventId:String(e.id),affiche:true},{merge:true}); })
    .then(function(){ try{ localStorage.setItem(cle,sig); }catch(x){} });
}
function trnCleTexte(t){ var h=5381; for(var i=0;i<t.length;i++) h=((h*33)^t.charCodeAt(i))>>>0; return h.toString(36)+"_"+t.length; }
function trnAfficheBloc(host,p){
  if(!p.affiche) return;
  var z=document.createElement("div"); z.className="ti-affiche"; host.appendChild(z);
  var pid=p.clubId+"__"+p.eventId+"_affiche", serveur=function(){ return trnSecours({action:"page",pid:pid}).then(function(r){ return r.page; }); };
  (window.__trnSecours?serveur():trnAvecDelai(window.fbGetDoc(window.fbDoc(window.fbDb,"trn_pages",pid)),6500).then(function(s){ return s.exists()?s.data():null; }).catch(serveur)).then(function(d){
    var src=d&&d.img; if(typeof src!=="string"||!/^data:image\/jpeg;base64,[A-Za-z0-9+\/=]+$/.test(src)) return z.remove();
    var b=document.createElement("button"); b.type="button"; b.setAttribute("aria-label","Agrandir l'affiche");
    var i=document.createElement("img"); i.src=src; i.alt=""; b.appendChild(i); b.onclick=function(){ pclubZoom(src); };
    var t=document.createElement("div"); t.textContent="Touchez l'affiche pour la voir en grand"; z.appendChild(b); z.appendChild(t);
  }).catch(function(){ z.remove(); });
}
function trnLimiteBloc(host,p){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(p.inscrLimite||"")) return;
  var d=document.createElement("div"); d.className="ti-limite";
  var a=document.createElement("span"), b=document.createElement("span"); a.textContent="Inscriptions ouvertes jusqu'au"; b.textContent=" "+new Date(p.inscrLimite+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
  d.appendChild(a); d.appendChild(b); host.appendChild(d);
}

// ── Cartes de catégories ──────────────────────────────────────────────
// Le <select> #ti-cat garde la valeur et l'état (complet, places) ; les cartes le pilotent.
function trnCartesCat(sel,p,detail){
  var grp=sel.closest(".form-group"); grp.style.display="none";
  var z=document.createElement("div"); z.className="ti-cats"; z.setAttribute("role","group"); z.setAttribute("aria-label","Catégorie"); grp.parentNode.insertBefore(z,grp.nextSibling);
  var tous=Array.prototype.map.call(sel.options,function(o){ return o.value; }), unique=trnPrixUnique(p,tous), prix=trnPrixDe(p,tous[0]);
  function peindre(){
    z.innerHTML="";
    if(unique&&prix>0){ var u=document.createElement("div"); u.className="ti-prix"; u.innerHTML='<span>Inscription</span><b><span data-notr>'+authEsc(trnPrixTxt(prix))+'</span> <span>par équipe</span></b>'; z.appendChild(u); }
    Array.prototype.forEach.call(sel.options,function(o){
      var c=o.value, g=trnGenreCat(c), plus=String(o.textContent||"").slice(c.length).trim().replace(/^\(|\)$/g,""), b=document.createElement("button"), on=sel.value===c&&sel.selectedIndex>=0, n=trnPrixDe(p,c);
      b.type="button"; b.className="ti-cat"; b.disabled=o.disabled; b.classList.toggle("on",on); b.setAttribute("aria-pressed",String(on)); b.setAttribute("data-cat",c);
      b.innerHTML='<span><strong><span data-notr>'+authEsc(g?trnCatBase(c):c)+'</span>'+(g?' <span>'+(g==="F"?"Féminin":"Masculin")+'</span>':'')+'</strong><small>'+authEsc(detail(c))+(plus?' · <span>'+authEsc(plus)+'</span>':'')+'</small></span>'+
        (unique?'':'<em>'+(n>0?'<span data-notr>'+authEsc(trnPrixTxt(n))+'</span> <span>/ équipe</span>':'Gratuit')+'</em>');
      b.onclick=function(){ choisir(c); };
      z.appendChild(b);
    });
  }
  function choisir(c){
    if(!Array.prototype.some.call(sel.options,function(o){ return o.value===c&&!o.disabled; })) return;
    sel.value=c; sel.dispatchEvent(new Event("change")); peindre();
  }
  var libres=Array.prototype.filter.call(sel.options,function(o){ return !o.disabled; });
  if(tous.length>1) sel.selectedIndex=-1; else if(libres.length) sel.value=libres[0].value;
  peindre();
  return {choisir:choisir, repeindre:function(){ if(sel.selectedOptions[0]&&sel.selectedOptions[0].disabled){ sel.selectedIndex=-1; sel.dispatchEvent(new Event("change")); } peindre(); }};
}

// ── Effectif de 7 joueurs ─────────────────────────────────────────────
function trnEffectifPlein(l,n){ var js=trnIdsNet(l); return js.length===(n||TRN_EFFECTIF)&&js.every(function(j){ return j.p&&j.nf; }); }
// Deux mêmes prénoms : l'initiale du nom les distingue (seul le prénom est publié).
function trnEffectifInitiales(l){
  var nb=function(f,j){ var k=trnCleEquipe(f(j),""); return l.filter(function(x){ return trnCleEquipe(f(x),"")===k; }).length; }, prenom=function(j){ return j.p; };
  return l.map(function(j){
    if(!j.nf||nb(prenom,j)<2) return j;
    for(var n=1,c;n<=6;n++){ c=function(x){ return x.p.slice(0,18-n)+" "+(x.nf||"").slice(0,n)+"."; }; if(nb(c,j)<2) break; }
    return Object.assign({},j,{p:c(j)});
  });
}
// "" si l'effectif est complet, sinon ce qui manque.
function trnEffectifVerif(l,cat){
  for(var i=0;i<l.length;i++){
    var j=l[i]||{}, qui="Joueur "+(i+1)+" : ";
    if(!j.p||!j.nf) return qui+gmT("indiquez son prénom et son nom.");
    var m=trnAnneeVerif(j,cat); if(m) return qui+m;
    if(j.l?!trnLicOk(j.l):!trnFibaOk(j.f)) return qui+gmT("indiquez sa licence FFBB ou son profil FIBA 3x3.");
  }
  var vus={}, dbl=l.filter(function(j){ var k=trnCleEquipe(j.p,j.nf); if(vus[k]) return true; vus[k]=1; return false; })[0];
  return dbl?dbl.p+" "+dbl.nf+" : "+gmT("ce joueur est inscrit deux fois."):"";
}
function trnEditeurEffectif(host,joueurs,nb){
  nb=nb||TRN_EFFECTIF; var l=trnIdsNet(joueurs).slice(0,nb); while(l.length<nb) l.push({n:"",p:""});
  var box=document.createElement("div"); box.className="ti-effectif"; host.appendChild(box); var noms1=[];
  l.forEach(function(j,i){
    var d=document.createElement("details"); d.open=i===0;
    d.innerHTML='<summary><b>Joueur '+(i+1)+'</b><span></span></summary><div class="ti-j"></div>';
    var etat=d.firstChild.lastChild, z=d.querySelector(".ti-j");
    function maj(){ var ok=j.p&&j.nf&&j.a&&(j.l||j.f); etat.className=ok?"ok":""; if(j.p||j.nf){ etat.setAttribute("data-notr",""); etat.textContent=((j.p||"")+" "+(j.nf||"")).trim()+(ok?" ✓":""); } else { etat.removeAttribute("data-notr"); etat.textContent="à remplir"; } }
    function champ(lab,val,max,lire,num){
      var x=document.createElement("input"); x.className="form-input"; x.placeholder=lab; x.setAttribute("aria-label",lab.replace(" *","")); x.maxLength=max; x.value=val||""; x.autocomplete="off"; if(num) x.inputMode="numeric";
      x.addEventListener("input",function(){ if(num) x.value=x.value.replace(/[^0-9]/g,""); lire(x.value.trim()); maj(); }); z.appendChild(x); return x;
    }
    var cP=champ("Prénom *",j.p,20,function(v){ j.p=v; }), cN=champ("Nom *",j.nf,30,function(v){ j.nf=v; });
    if(!i) noms1=function(p,nf){ j.p=cP.value=String(p||"").trim().slice(0,20); j.nf=cN.value=String(nf||"").trim().slice(0,30); maj(); };
    champ("Année de naissance *",j.a,4,function(v){ j.a=v; },true); champ("N° de maillot",j.n,3,function(v){ j.n=v; },true);
    champ("Licence FFBB ou profil FIBA 3x3 *",j.l||j.f,100,function(v){ delete j.l; delete j.f; if(!v) return; if(/^[A-Za-z0-9 ]{6,16}$/.test(v)&&trnLicOk(v)) j.l=trnLicNet(v); else j.f=trnFibaNet(v); }).classList.add("large");
    var lab=document.createElement("label"), cb=document.createElement("input"), t=document.createElement("span"); lab.className="large"; cb.type="checkbox"; cb.checked=j.im===true; j.im=cb.checked;
    cb.addEventListener("change",function(){ j.im=cb.checked; }); t.textContent="J'autorise les photos et vidéos de ce joueur pendant le tournoi (accord des parents s'il est mineur).";
    lab.appendChild(cb); lab.appendChild(t); z.appendChild(lab); maj(); box.appendChild(d);
  });
  return {repeindre:function(){}, nommer:function(p,nf){ noms1(p,nf); }, ouvrir:function(i){ var d=box.children[i]; if(d){ d.open=true; d.scrollIntoView({block:"center"}); } },
    brut:function(){ return l; }, lire:function(){ return trnEffectifInitiales(trnIdsNet(l)); },
    doublons:function(){ var v={}, d=[]; l.forEach(function(j){ if(!j.n) return; if(v[j.n]) d.push(j.n); v[j.n]=1; }); return d; }};
}
function trnEffectifTxt(n){ return n===4?"Les 4 joueurs sont définitifs pour toute la saison : aucun remplacement.":"Les 7 joueurs sont définitifs pour toute la saison : aucun remplacement."; }
function trnEffectifAvis(host,n){ var d=document.createElement("div"); d.className="ti-avis"; d.textContent=trnEffectifTxt(n); host.appendChild(d); }
// Les joueurs d'un stop à effectif fixe. À un stop à 4, une équipe déjà venue coche la case et reprend ses 7 joueurs.
function trnBlocEffectif(host,p,joueurs){
  var z=document.createElement("div"), ed=null, n=p.effectif, cb=null;
  function peindre(nb,l){
    n=nb; z.innerHTML="";
    gmSection(z,nb===4?"Les 4 joueurs":"Les 7 joueurs","Leurs noms et licences ne sont visibles que du club organisateur. Seul le prénom est publié.");
    ed=trnEditeurEffectif(z,l,nb); trnEffectifAvis(z,nb);
  }
  if(p.passSerie&&p.effectif<TRN_EFFECTIF){
    var lab=document.createElement("label"); lab.style.cssText="display:flex;align-items:flex-start;gap:10px;font-size:13px;font-weight:700;color:var(--txt);line-height:1.45;margin:10px 0;cursor:pointer";
    cb=document.createElement("input"); cb.type="checkbox"; cb.style.cssText="width:20px;height:20px;flex:0 0 20px;accent-color:var(--dkg)";
    cb.checked=trnIdsNet(joueurs).length===TRN_EFFECTIF;
    cb.addEventListener("change",function(){ peindre(cb.checked?TRN_EFFECTIF:p.effectif,ed.brut().filter(function(j){ return j.p||j.nf; })); if(cr.checked) reporter(); });
    lab.appendChild(cb); lab.appendChild(document.createTextNode("Équipe déjà inscrite à un stop précédent, avec ses 7 joueurs"));
    host.appendChild(lab);
  }
  // Le responsable joue aussi : case à cocher, son prénom et son nom vont dans le joueur 1 (sinon il reste vide).
  var lr=document.createElement("label"); lr.style.cssText="display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;color:var(--txt);margin:10px 0;cursor:pointer";
  var cr=document.createElement("input"); cr.type="checkbox"; cr.style.cssText="width:20px;height:20px;flex:0 0 20px;accent-color:var(--dkg)";
  lr.appendChild(cr); lr.appendChild(document.createTextNode("Le responsable joue dans l'équipe")); host.appendChild(lr);
  function resp(){ return ["ti-prenom","ti-contact"].map(function(id){ return String((document.getElementById(id)||{}).value||"").trim(); }); }
  var copie=null;
  function reporter(){
    var r=resp(), j=ed.brut()[0]||{};
    if(cr.checked){ ed.nommer(r[0],r[1]); copie=[ed.brut()[0].p,ed.brut()[0].nf]; }
    else if(copie&&j.p===copie[0]&&j.nf===copie[1]){ ed.nommer("",""); copie=null; }
  }
  cr.addEventListener("change",reporter);
  ["ti-prenom","ti-contact"].forEach(function(id){ var x=document.getElementById(id); if(x) x.addEventListener("input",function(){ if(cr.checked) reporter(); }); });
  host.appendChild(z); peindre(cb&&cb.checked?TRN_EFFECTIF:p.effectif,joueurs);
  // Équipe reprise : la case est déjà cochée si le joueur 1 est le responsable.
  var r0=resp(), j0=ed.brut()[0]||{}; if(r0[0]&&j0.p===r0[0]&&j0.nf===r0[1]){ cr.checked=true; copie=r0; }
  return {brut:function(){ return ed.brut(); }, lire:function(){ return ed.lire(); }, doublons:function(){ return ed.doublons(); }, ouvrir:function(i){ ed.ouvrir(i); }, repeindre:function(){}};
}
