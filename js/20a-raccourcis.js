/* ===== 20a-raccourcis.js — « Mes raccourcis » : choix et ordre des onglets de la barre du bas (téléphone) =====
 * Réglage par profil (localStorage « gm_raccourcis » : {profil:[ids]}), qui suit le compte (js/18f). Appui long sur la barre = réglage. 3 onglets au moins, 5 au plus.
 * buildBottomNav (js/20) construit la barre habituelle ; raccAppliquer y prend les boutons choisis et ajoute les autres
 * rubriques (RACC_PLUS). L'accueil du profil (Équipe chez le coach) se déplace mais ne se retire pas. */
var RACC_MIN=3, RACC_MAX=5, RACC={profil:"",items:[],choix:[],defaut:[]};
var RACC_RACINE={dirigeant:"portal",coach:"coach-equipe",parent:"parent-home",joueur:"joueur",benevole:"benevole-home",bureau:"bureau"};
// Rubriques en plus : ok = visible pour ce compte, scr = écran qui allume l'onglet.
var RACC_PLUS=[
  {id:"evenement",nom:"Événements",ic:"events",pour:["dirigeant"],scr:"pole-evenement",ok:function(){ return raccPole("evenement"); },go:function(){ openPole("evenement"); }},
  {id:"competition",nom:"Compétition",ic:"match",pour:["dirigeant"],scr:"pole-competition",ok:function(){ return raccPole("competition"); },go:function(){ openPole("competition"); }},
  {id:"licences",nom:"Licences",ic:"inscription",pour:["dirigeant","bureau"],scr:"licences",mod:1},
  {id:"planning",nom:"Planning",ic:"events",pour:["dirigeant","bureau"],scr:"planning",mod:1},
  {id:"comptabilite",nom:"Gestion",ic:"stats",pour:["dirigeant","bureau"],scr:"comptabilite",mod:1},
  {id:"calendrier",nom:"Calendrier",ic:"events",pour:["dirigeant","coach","parent","joueur"],scr:"calendrier",go:function(){ openCalendrier(); }},
  {id:"photos",nom:"Photos",ic:"photo",pour:["dirigeant","coach","parent","joueur"],scr:"galerie",go:function(){ openGalerie(); }},
  {id:"liclub",nom:"Licences",ic:"carte",pour:["coach"],go:function(){ showLicenciesList(); }},
  {id:"annuaire",nom:"Annuaire",ic:"users",pour:["coach"],scr:"annuaire",go:function(){ openAnnuaire(); }},
  {id:"macarte",nom:"Ma carte",ic:"carte",pour:["joueur"],ok:function(){ return !!raccEnfant(); },go:function(){ carteOuvrir(raccEnfant()); }},
  {id:"carte",nom:"Carte",ic:"carte",pour:["parent"],ok:function(){ return !!((window.ASMB_USER||{}).linkedPlayerIds||[]).length; },go:function(){ carteOuvrir(raccEnfant()); }},
  {id:"docs",nom:"Documents",ic:"fichier",pour:["coach","parent","joueur"],go:function(){ docsParentsOuvrir(); }}
];
// Le joueur du compte, ou l'enfant affiché à l'accueil du parent.
function raccEnfant(){
  var ids=((window.ASMB_USER||{}).linkedPlayerIds)||[], e=null;
  if(localStorage.getItem("asmb_profile")==="parent") try{ e=parentEnfant(); }catch(x){}
  return e&&e.id?e.id:ids[0]||"";
}
function raccPole(id){ return typeof isPoleActive!=="function"||isPoleActive(id); }
function raccLire(){ try{ return JSON.parse(localStorage.getItem("gm_raccourcis")||"{}")||{}; }catch(e){ return {}; } }
// Onglets à afficher : le choix gardé, sans rubrique disparue ni doublon, avec l'accueil, entre 3 et 5. Fonction pure.
function raccChoix(garde,dispo,defaut,fixe){
  var l=(Array.isArray(garde)&&garde.length?garde:defaut).filter(function(x,i,a){ return dispo.indexOf(x)>=0&&a.indexOf(x)===i; });
  var fixes=[].concat(fixe).filter(function(x){ return dispo.indexOf(x)>=0; });
  l=fixes.filter(function(x){ return l.indexOf(x)<0; }).concat(l);
  for(var i=l.length-1;i>=0&&l.length>RACC_MAX;i--) if(fixes.indexOf(l[i])<0) l.splice(i,1);
  defaut.concat(dispo).forEach(function(x){ if(l.length<RACC_MIN&&l.indexOf(x)<0) l.push(x); });
  return l;
}
function raccAppliquer(profil){
  var nav=document.getElementById("bnav-main"); if(!nav) return;
  var items=Array.prototype.map.call(nav.children,function(b){ return {id:b.id,nom:b.textContent.trim(),ic:b.querySelector(".bni-ic").innerHTML,el:b,natif:true}; });
  if(!items.length) return;
  var defaut=items.map(function(x){ return x.id; }), fixe=[defaut[0]];
  // Coach qui a aussi des accès Gestion : cinq onglets quand même, Gestion s'ajoute au choix (sinon « Mon profil »).
  defaut=defaut.slice(0,RACC_MAX);
  RACC_PLUS.forEach(function(x){
    if(x.pour.indexOf(profil)<0||(x.ok&&!x.ok())||(x.mod&&!hasModulePermission(x.id))) return;
    var b=document.createElement("button"), ic=NAV_ICONS[x.ic]||gm3Svg(x.ic); b.className="bni"; b.id="bni-r-"+x.id; b.innerHTML='<span class="bni-ic">'+ic+'</span>'+x.nom;
    b.onclick=function(){ stack=[RACC_RACINE[profil]]; if(x.go) x.go(); else openAdminModule(x.id); };
    items.push({id:b.id,nom:x.nom,ic:ic,el:b,scr:x.scr});
  });
  RACC={profil:profil,items:items,defaut:defaut,fixe:fixe,choix:raccChoix(raccLire()[profil],items.map(function(x){ return x.id; }),defaut,fixe)};
  raccPoser();
}
function raccItem(id){ return RACC.items.filter(function(x){ return x.id===id; })[0]; }
function raccPoser(){
  var nav=document.getElementById("bnav-main"); if(!nav) return;
  while(nav.firstChild) nav.removeChild(nav.firstChild);
  RACC.choix.forEach(function(id){ nav.appendChild(raccItem(id).el); });
}
// Appelé par showScr : l'onglet ajouté dont l'écran est ouvert s'allume.
function raccAllumer(scr){
  var x=RACC.items.filter(function(y){ return y.scr===scr&&RACC.choix.indexOf(y.id)>=0; })[0]; if(!x||!x.el.isConnected) return;
  document.querySelectorAll("#bnav-main .bni").forEach(function(b){ b.classList.toggle("on",b===x.el); });
}
// Onglets d'origine retirés de la barre : ils restent ouvrables depuis « Mon profil ».
function raccRetires(){ return RACC.items.filter(function(x){ return x.natif&&RACC.choix.indexOf(x.id)<0; }); }

// ── Réglage (Paramètres) ──
function raccEnregistrer(l){
  RACC.choix=l; var o=raccLire(); o[RACC.profil]=l; try{ localStorage.setItem("gm_raccourcis",JSON.stringify(o)); }catch(e){}
  raccPoser(); raccPeindre();
}
// Raccourcis changés depuis un autre appareil (js/18f).
function raccRelire(){ if(!RACC.items.length) return; RACC.choix=raccChoix(raccLire()[RACC.profil],RACC.items.map(function(x){ return x.id; }),RACC.defaut,RACC.fixe); raccPoser(); raccPeindre(); }
function raccDeBase(){ return raccChoix(null,RACC.items.map(function(x){ return x.id; }),RACC.defaut,RACC.fixe); }
function raccRemettre(){ raccEnregistrer(raccDeBase()); showToast("Raccourcis de base remis"); }
// Appui long sur la barre du bas : le réglage s'ouvre, sans passer par Paramètres.
function raccFeuille(){
  if(!RACC.items.length||document.querySelector(".gm-sheet")) return;
  var s=gmSheet("Mes raccourcis"); s.body.appendChild(raccBlocParam()); raccPeindre();
}
(function(){ var nav=document.getElementById("bnav-main"); if(nav) gmAppuiLong(nav,raccFeuille); })();
function raccBlocParam(){ var d=document.createElement("div"); d.className="gm-racc-param"; return d; }
function raccPeindre(focus){
  document.querySelectorAll(".gm-racc-param").forEach(function(z){
    z.innerHTML=""; if(!RACC.items.length) return;
    var t1=document.createElement("div"); t1.className="racc-t"; t1.innerHTML='<span>Affichés</span> · <span data-notr>'+RACC.choix.length+' / '+RACC_MAX+'</span>'; z.appendChild(t1);
    var haut=document.createElement("div"); haut.className="racc-l"; z.appendChild(haut);
    RACC.choix.forEach(function(id){ haut.appendChild(raccLigne(raccItem(id),true,haut)); });
    var aide=document.createElement("div"); aide.className="racc-a"; aide.textContent="Glissez ≡ pour changer l'ordre. 3 raccourcis au moins, 5 au plus. Pour revenir ici : appui long sur la barre du bas."; z.appendChild(aide);
    var reste=RACC.items.filter(function(x){ return RACC.choix.indexOf(x.id)<0; });
    if(reste.length){
      var t2=document.createElement("div"); t2.className="racc-t"; t2.textContent="À ajouter"; z.appendChild(t2);
      var bas=document.createElement("div"); bas.className="racc-l"; z.appendChild(bas); reste.forEach(function(x){ bas.appendChild(raccLigne(x,false)); });
    }
    if(RACC.choix.join()!==raccDeBase().join()){ var rb=document.createElement("button"); rb.type="button"; rb.className="racc-base"; rb.textContent="Revenir aux raccourcis de base"; rb.onclick=raccRemettre; z.appendChild(rb); }
    if(focus){ var p=Array.prototype.filter.call(z.querySelectorAll(".racc-p"),function(b){ return b.parentNode.getAttribute("data-racc")===focus; })[0]; if(p&&p.offsetParent) p.focus(); }
  });
}
function raccLigne(x,la,liste){
  var r=document.createElement("div"); r.className="racc-r"; r.setAttribute("data-racc",x.id);
  if(la){ var p=document.createElement("button"); p.type="button"; p.className="racc-p"; p.textContent="≡"; p.setAttribute("aria-label","Déplacer"); raccGlisser(p,r,liste); r.appendChild(p); }
  var i=document.createElement("span"); i.className="racc-i"; i.innerHTML=x.ic; r.appendChild(i);
  var n=document.createElement("b"); n.textContent=x.nom; r.appendChild(n);
  if(!la||RACC.fixe.indexOf(x.id)<0){
    var b=document.createElement("button"); b.type="button"; b.className="racc-b"; b.classList.add(la?"moins":"plus"); b.textContent=la?"−":"+"; b.setAttribute("aria-label",la?"Retirer":"Ajouter");
    b.onclick=function(){
      if(la){ if(RACC.choix.length<=RACC_MIN) return showToast("Gardez au moins 3 raccourcis"); raccEnregistrer(RACC.choix.filter(function(y){ return y!==x.id; })); }
      else { if(RACC.choix.length>=RACC_MAX) return showToast("5 raccourcis au plus : retirez-en un d'abord"); raccEnregistrer(RACC.choix.concat(x.id)); }
    };
    r.appendChild(b);
  }
  return r;
}
// Déplacement au doigt par la poignée ; flèches haut et bas au clavier.
function raccGlisser(p,r,liste){
  var garder=function(){ return Array.prototype.map.call(liste.children,function(c){ return c.getAttribute("data-racc"); }); };
  p.addEventListener("pointerdown",function(e){
    if(e.pointerType==="mouse"&&e.button!==0) return; e.preventDefault();
    r.classList.add("leve");
    var bouge=function(ev){
      var c=Array.prototype.filter.call(liste.children,function(o){ return o!==r; }).filter(function(o){ var q=o.getBoundingClientRect(); return ev.clientY<q.top+q.height/2; })[0]||null;
      if(c!==r.nextSibling) liste.insertBefore(r,c);
    }, fin=function(){ ["pointermove","pointerup","pointercancel"].forEach(function(t,i){ document.removeEventListener(t,i?fin:bouge); }); r.classList.remove("leve"); if(garder().join()!==RACC.choix.join()) raccEnregistrer(garder()); };
    // Écoute sur le document : la ligne change de place dans la page, elle perdrait le doigt.
    ["pointermove","pointerup","pointercancel"].forEach(function(t,i){ document.addEventListener(t,i?fin:bouge); });
  });
  p.addEventListener("keydown",function(e){
    if(e.key!=="ArrowUp"&&e.key!=="ArrowDown") return; e.preventDefault(); var id=r.getAttribute("data-racc"), l=RACC.choix.slice(), i=l.indexOf(id), j=i+(e.key==="ArrowUp"?-1:1);
    if(j<0||j>=l.length) return; l.splice(i,1); l.splice(j,0,id); raccEnregistrer(l); raccPeindre(id);
  });
}
