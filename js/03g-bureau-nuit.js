/* ===== 03g-bureau-nuit.js — Affichages au choix (3.8.0) =====
   1. Téléphone : « Moderne » (style 3.0, js/03e-style3.js) ou « Classique » (l'affichage d'avant), réglage de la personne
      gm_style_tel, dans Paramètres › Apparence de tous les profils. Le choix recharge l'appli : le style 3.0 déplace des
      blocs de l'accueil, repartir de zéro est plus sûr que tout remettre en place. Les pages publiques gardent le moderne.
   2. Ordinateur : thème « Moderne » (html[data-desk-theme="nuit"], css/bureau-nuit.css), à l'essai pour Sainté Basket
      seulement (nuitDispo) : fond clair ou sombre à la couleur du club, accueil avec le solde et les mouvements, écran Analyse. */
function styleTelClassique(){ try{ return localStorage.getItem("gm_style_tel")==="classique"; }catch(e){ return false; } }
function styleTelChoisir(v){
  if((v==="classique")===styleTelClassique()) return;
  try{ localStorage.setItem("gm_style_tel",v==="classique"?"classique":"moderne"); }catch(e){}
  location.reload();
}
// Les deux affichages côte à côte, à poser dans une page de réglages (rien sur ordinateur).
function styleTelBloc(){
  var d=document.createElement("div"); d.className="gm-style-tel";
  if(GM_DESK_MQ&&GM_DESK_MQ.matches) return d;
  d.innerHTML='<div style="font-size:13px;font-weight:700;color:var(--txt);margin-bottom:2px">Affichage</div><div style="font-size:11px;color:var(--mut);margin-bottom:10px">Sur tous vos téléphones. L\'appli se recharge quand vous changez.</div>';
  var g=document.createElement("div"); g.className="st-choix"; g.setAttribute("role","group"); var cl=styleTelClassique();
  [["moderne","Moderne","Clair ou à la couleur du club"],["classique","Classique","L'affichage d'avant"]].forEach(function(x){
    var on=(x[0]==="classique")===cl, b=document.createElement("button"); b.type="button"; b.className="st-carte"+(on?" on":""); b.setAttribute("aria-pressed",String(on));
    b.innerHTML='<span class="st-mini st-'+x[0]+'" aria-hidden="true"><i></i><i></i><i></i></span><b>'+x[1]+'</b><small>'+x[2]+'</small>';
    b.onclick=function(){ styleTelChoisir(x[0]); }; g.appendChild(b);
  });
  d.appendChild(g); return d;
}
function styleTelPoser(){
  document.querySelectorAll(".gm-style-param").forEach(function(z){ z.innerHTML=""; var b=styleTelBloc(); z.style.display=b.firstChild?"":"none"; z.appendChild(b); });
}

// ── Ordinateur ──
function nuitDispo(){ return window.GM_DEMO?window.GM_DEMO_SERIE===true:window.CURRENT_CLUB_ID===(typeof BOOTSTRAP_CLUB_ID!=="undefined"?BOOTSTRAP_CLUB_ID:"asmb"); }
function nuitActive(){ return gmDeskOn()&&gmDeskTheme()==="nuit"; }
// Couleur : celle choisie sur cet appareil (« Ma couleur », js/03-nav-portal.js), sinon celle du club.
function nuitCouleurClub(){
  var b=window.CURRENT_CLUB&&window.CURRENT_CLUB.couleurBrute;
  return gmMaCouleur()||(/^#[0-9a-fA-F]{6}$/.test(b||"")?b:clubCouleur())||"#1A2E5A";
}
// Fond et accent, à partir de la teinte : très pâle en clair, très foncé en sombre.
function nuitCouleurs(){
  var h=document.documentElement.style, x=gmHsl(nuitCouleurClub()), s=x[1]<0.08?0.16:Math.min(x[1],0.75), t=x[1]<0.08?222:x[0], so=gmModeSombre();
  var v=so?gmFromHsl(t,s*0.55,0.5):gmEncreLisible(gmFromHsl(t,s,0.34));
  h.setProperty("--nu-a",gmFromHsl(t,s*(so?1:0.8),so?0.17:0.86)); h.setProperty("--nu-b",gmFromHsl(t,s*(so?0.8:0.35),so?0.075:0.955)); h.setProperty("--nu-c",so?gmFromHsl(t,s*0.6,0.035):gmFromHsl(t,s*0.25,0.965));
  h.setProperty("--nu-p",so?gmFromHsl(t,s*0.42,0.105):"#ffffff"); h.setProperty("--nu-v",v);
}
// Accueil : à gauche le solde et les derniers mouvements, à droite ce qui attend et les rendez-vous (cartes de js/03c).
function nuitAccueil(box){
  if(!nuitActive()) return;
  var pp=box.querySelector("#dk-pp"); if(pp) box.appendChild(pp); // premiers pas : après l'essentiel
  var cols=box.querySelector(".dk-cols"), a=box.querySelector(".dk-col-a"), b=box.querySelector(".dk-col-b"); if(!cols) return;
  var argent=hasModulePermission("comptabilite")&&hasPremium();
  Array.prototype.slice.call(a.children).forEach(function(c,i){ if(argent&&c.classList.contains("dk-gestes")) c.querySelectorAll("[data-argent]").forEach(function(x){ x.remove(); }); if(argent) b.insertBefore(c,i?null:b.firstChild); });
  if(!argent) return;
  var l=anaLignes(), tout=getComptabiliteTout(), solde=(typeof comptaVueLignes==="function"?comptaVueLignes(tout):tout).reduce(function(t,x){ return t+(x.type==="depense"?-1:1)*(Number(x.montant)||0); },0), s=comptaEur(solde).split(",");
  var z=document.createElement("section"); z.className="nu-compte";
  z.innerHTML='<div class="nu-haut"><div><h2 data-notr>'+authEsc(s[0])+'<small>,'+authEsc(s[1]||"")+'</small></h2><p>Solde du club</p></div><div class="nu-actions"></div></div>'+
    '<table class="nu-table"><thead><tr><th>Mouvement</th><th>Date</th><th>Catégorie</th><th>Montant</th></tr></thead><tbody></tbody></table>';
  [["Ajouter une ligne",function(){ gmDeskOuvrir("comptabilite"); showAddComptaLine(); }],["Analyse",function(){ analyseOuvrir(); }],["Factures",function(){ factOuvrir(); }]].forEach(function(x){
    var p=document.createElement("button"); p.type="button"; p.textContent=x[0]; p.onclick=x[1]; z.querySelector(".nu-actions").appendChild(p); });
  nuitMouvements(z.querySelector("tbody"),l.slice().sort(function(x,y){ return (y.date||"").localeCompare(x.date||""); }).slice(0,9));
  var v=document.createElement("button"); v.type="button"; v.className="nu-tout"; v.textContent="Tout afficher"; v.onclick=function(){ gmDeskOuvrir("comptabilite"); }; z.appendChild(v);
  a.appendChild(z);
  var as=box.querySelector(".dk-assid"); if(as) a.appendChild(as); // sous le compte, dans la grande colonne
  var ca=box.querySelector("#dk-cal"); if(ca) a.appendChild(ca); // le calendrier aussi : sinon la grande colonne reste vide en bas
}
function nuitMouvements(corps,lignes){
  lignes.forEach(function(x){
    var dep=x.type==="depense", tr=document.createElement("tr"); tr.tabIndex=0;
    tr.innerHTML='<td><span class="nu-rond">'+gm3Svg(dep?"bas":"haut")+'</span><b data-notr>'+authEsc(x.motif||x.categorie||"—")+'</b></td><td data-notr>'+authEsc(x.date?plJourCourt(x.date):"")+'</td><td>'+authEsc(x.categorie||"")+'</td><td data-notr class="'+(dep?"moins":"plus")+'">'+(dep?"−":"+")+authEsc(comptaEur(Number(x.montant)||0))+'</td>';
    tr.onclick=function(){ gmDeskOuvrir("comptabilite"); showAddComptaLine(x.id); }; tr.onkeydown=function(e){ if(e.key==="Enter") tr.onclick(); };
    corps.appendChild(tr);
  });
  if(!lignes.length) corps.innerHTML='<tr><td colspan="4">Aucun mouvement.</td></tr>';
}
