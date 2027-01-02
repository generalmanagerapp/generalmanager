/* ===== 18g-clair-sombre.js — Clair ou sombre : au choix, comme le téléphone, au coucher du soleil ou à ses heures =====
   gm_theme_auto : « non » (ou rien) = le choix fixe asmb_theme ; « tel » = réglage clair / sombre de l'appareil ; « soleil » = sombre
   du coucher au lever du soleil, dans la ville de la personne (la même que la météo animée, celle du club au départ) ; « heures » =
   sombre entre deux heures choisies (gm_theme_heures « 20:00-07:00 »). Les réglages suivent le compte (js/18f).
   La hauteur du soleil est calculée ici (soleilHauteur) : internet ne sert qu'une fois, pour situer la ville (gm_soleil).
   Partout, « est-ce sombre ? » = gmModeSombre() ; jamais asmb_theme lu en direct. */
function gmThemeAuto(){ var a=""; try{ a=localStorage.getItem("gm_theme_auto")||""; }catch(e){} return ["tel","soleil","heures"].indexOf(a)>=0?a:""; }
function gmThemeHeures(){ var m=/^(\d\d:\d\d)-(\d\d:\d\d)$/.exec(localStorage.getItem("gm_theme_heures")||""); return m?[m[1],m[2]]:["20:00","07:00"]; }
// Entre deux heures, minuit compris (20:00 → 07:00). Mêmes heures : jamais. Fonction pure.
function heureEntre(h,de,a){ return de<a?h>=de&&h<a:de>a?h>=de||h<a:false; }
// Hauteur du soleil au-dessus de l'horizon, en degrés (à 0,2° près). Fonction pure.
function soleilHauteur(t,lat,lon){
  var r=Math.PI/180, j=t/86400000-10957.5, g=r*(357.529+0.98560028*j), q=280.459+0.98564736*j;
  var l=r*(q+1.915*Math.sin(g)+0.02*Math.sin(2*g)), e=r*(23.439-0.00000036*j);
  var dec=Math.asin(Math.sin(e)*Math.sin(l)), ra=Math.atan2(Math.cos(e)*Math.sin(l),Math.cos(l));
  var ha=r*(280.46062+360.98564737*j+lon)-ra;
  return Math.asin(Math.sin(r*lat)*Math.sin(dec)+Math.cos(r*lat)*Math.cos(dec)*Math.cos(ha))/r;
}
function soleilNuit(t,lieu){ return soleilHauteur(t,lieu.lat,lieu.lon)<-0.833; }
// Le prochain lever ou coucher après t (null si aucun en 24 h : grand nord). Fonction pure.
function soleilProchain(t,lieu){ var n=soleilNuit(t,lieu); for(var m=1;m<=1440;m++) if(soleilNuit(t+m*60000,lieu)!==n) return t+m*60000; return null; }

function gmMaVille(){ return localStorage.getItem("asmb_theme_anim_city")||String((window.CURRENT_CLUB&&window.CURRENT_CLUB.ville)||"").trim()||"Saint-Étienne"; }
var SOLEIL_ESSAI="";
function soleilLieu(){
  if(window.GM_DEMO) return {lat:45.44,lon:4.39}; // démo : pas de recherche de ville
  var v=gmMaVille(); try{ var c=JSON.parse(localStorage.getItem("gm_soleil")||"null"); if(c&&c.ville===v&&isFinite(c.lat)&&isFinite(c.lon)) return c; }catch(e){}
  if(SOLEIL_ESSAI!==v&&gmThemeAuto()==="soleil") soleilChercher(v);
  return {lat:45.44,lon:4.39,secours:true}; // en attendant : Saint-Étienne (moins de 45 min d'écart en France)
}
function soleilChercher(v){
  SOLEIL_ESSAI=v;
  return fetch("https://geocoding-api.open-meteo.com/v1/search?name="+encodeURIComponent(v)+"&count=1&language=fr&format=json").then(function(r){ return r.json(); }).then(function(g){
    var x=g&&g.results&&g.results[0]; if(!x){ gmModePoser("Ville introuvable"); return; }
    localStorage.setItem("gm_soleil",JSON.stringify({ville:v,lat:x.latitude,lon:x.longitude})); gmThemeAppliquer(); gmModePoser();
  }).catch(function(){ setTimeout(function(){ if(SOLEIL_ESSAI===v) SOLEIL_ESSAI=""; },60000); });
}

function gmModeSombre(){
  var a=gmThemeAuto(), d=new Date();
  if(a==="tel") return !!(window.matchMedia&&matchMedia("(prefers-color-scheme:dark)").matches);
  if(a==="soleil") return soleilNuit(+d,soleilLieu());
  if(a==="heures"){ var h=gmThemeHeures(); return heureEntre(String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0"),h[0],h[1]); }
  return localStorage.getItem("asmb_theme")==="dark";
}
var GM_SOMBRE_POSE=null;
function gmThemeAppliquer(){
  var s=GM_SOMBRE_POSE=gmModeSombre(), h=document.documentElement;
  if(s) h.setAttribute("data-theme","dark"); else h.removeAttribute("data-theme");
  if(typeof gm3Maj==="function") gm3Maj();
  if(typeof gmDeskThemeApply==="function") gmDeskThemeApply();
}
// Choix : clair, sombre, tel, soleil, heures.
function gmModeChoisir(m){
  var fixe=m==="clair"||m==="sombre";
  localStorage.setItem("gm_theme_auto",fixe?"non":m);
  if(fixe) localStorage.setItem("asmb_theme",m==="sombre"?"dark":"light");
  gmThemeAppliquer(); gmModePoser();
  var r=document.getElementById("params-resume-apparence"); if(r&&typeof paramsResume==="function") r.textContent=paramsResume("apparence");
}
function toggleTheme(){ gmModeChoisir(gmModeSombre()?"clair":"sombre"); }
// Le soleil se couche, l'heure arrive, le téléphone change de mode : l'appli suit toute seule.
function gmThemeVerifier(){ if(!document.hidden&&gmThemeAuto()&&gmModeSombre()!==GM_SOMBRE_POSE){ gmThemeAppliquer(); gmModePoser(); } }

// Réglage, posé dans chaque page de paramètres (.gm-mode-param).
var GM_MODES=[["clair","Clair"],["sombre","Sombre"],["tel","Comme mon appareil"],["soleil","Au coucher du soleil"],["heures","À mes heures"]];
function gmModePoser(erreur){
  var a=gmThemeAuto()||(gmModeSombre()?"sombre":"clair"), H=gmThemeHeures(), lieu=a==="soleil"?soleilLieu():null, p=lieu&&!lieu.secours?soleilProchain(Date.now(),lieu):null;
  document.querySelectorAll(".gm-mode-param").forEach(function(z){
    if(z.contains(document.activeElement)&&document.activeElement.tagName==="INPUT"&&!erreur) return; // on est en train d'écrire
    z.innerHTML='<div class="gmo-t">Clair ou sombre</div><div class="gmo-g" role="group" aria-label="Clair ou sombre">'+GM_MODES.map(function(x){
      return '<button type="button" class="gmo-b'+(x[0]===a?" on":"")+'" aria-pressed="'+(x[0]===a)+'" data-mode="'+x[0]+'">'+x[1]+'</button>'; }).join("")+'</div>'+
      (a==="soleil"?'<label class="gmo-l"><span>Ma ville</span><input type="text" data-ville value="'+authEsc(gmMaVille())+'" placeholder="Nom de la ville"></label><div class="gmo-s">'+(erreur?'<span class="gmo-e">'+authEsc(erreur)+'</span>':p?'<span>'+(soleilNuit(Date.now(),lieu)?"Mode clair au lever du soleil, à":"Mode sombre au coucher du soleil, à")+'</span> <b data-notr>'+new Date(p).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}).replace(":","h")+'</b>':'')+'</div>':'')+
      (a==="heures"?'<div class="gmo-h"><label class="gmo-l"><span>Sombre à partir de</span><input type="time" data-h="0" value="'+authEsc(H[0])+'"></label><label class="gmo-l"><span>Clair à partir de</span><input type="time" data-h="1" value="'+authEsc(H[1])+'"></label></div>':'');
    z.querySelectorAll("[data-mode]").forEach(function(b){ b.onclick=function(){ gmModeChoisir(b.getAttribute("data-mode")); var n=z.querySelector(".gmo-b.on"); if(n) n.focus({preventScroll:true}); }; });
    var v=z.querySelector("[data-ville]"); if(v) v.onchange=function(){ var t=v.value.trim().slice(0,60); if(!t) return; v.blur(); localStorage.setItem("asmb_theme_anim_city",t); localStorage.removeItem("asmb_theme_weather_cache"); SOLEIL_ESSAI=""; gmThemeAppliquer(); gmModePoser();
      document.querySelectorAll("#ta-city,#pp-ta-city,#pj-ta-city").forEach(function(i){ i.value=t; }); };
    z.querySelectorAll("[data-h]").forEach(function(i){ i.onchange=function(){ if(!/^\d\d:\d\d$/.test(i.value)) return; H[+i.getAttribute("data-h")]=i.value; localStorage.setItem("gm_theme_heures",H.join("-")); gmThemeAppliquer(); }; });
  });
}
if(typeof document!=="undefined"&&document.addEventListener&&typeof setInterval==="function"){
  setInterval(gmThemeVerifier,30000);
  document.addEventListener("visibilitychange",gmThemeVerifier);
  try{ matchMedia("(prefers-color-scheme:dark)").addEventListener("change",gmThemeVerifier); }catch(e){}
}
