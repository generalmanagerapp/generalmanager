/* ===== 09h-liste.js — Menus déroulants de l'appli : une bulle qui flotte par-dessus la page =====
 * • Tous les <select> : le champ reste le vrai (valeur, « change », état, clavier), seul son menu est remplacé.
 *   Rien à faire sur un nouvel écran. Chargé aussi par tournoi/index.html.
 * • gmListe(hote,{options:[{v,nom,sous,coul,rond}],valeurs:[v],multi,vide,change(valeurs)}) : champ avec pastille de couleur
 *   ou initiales (rond), un ou plusieurs choix (responsables, type d'événement).
 * • gmBulle({ancre,options,valeurs,multi,change,ferme}) : la bulle elle-même. Recherche à partir de 10 choix. */
var GM_BULLE=null;
function gmBulleNet(t){ return String(t).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase(); }
function gmBulleRond(x){
  var i=document.createElement("i"); i.className=x.coul?"gl-p":"gl-i"; i.setAttribute("aria-hidden","true"); i.setAttribute("data-notr","");
  if(x.coul) i.style.background=x.coul; else i.textContent=String(x.nom).split(/\s+/).map(function(m){ return m.charAt(0); }).join("").slice(0,2).toUpperCase();
  return i;
}
function gmBulle(o){
  if(GM_BULLE) GM_BULLE.fermer();
  var val=(o.valeurs||[]).slice(), q="", fond=document.createElement("div"), b=document.createElement("div"), l=document.createElement("div");
  fond.className="gl-fond"; b.className="gl-bulle"; b.setAttribute("role","listbox"); if(o.multi) b.setAttribute("aria-multiselectable","true"); l.className="gl-l"; fond.appendChild(b);
  function fermer(){
    if(!fond.parentNode) return; fond.remove(); GM_BULLE=null; window.removeEventListener("resize",placer); document.removeEventListener("keydown",touche,true);
    if(o.ferme) o.ferme(); try{ o.ancre.focus({preventScroll:true}); }catch(e){}
  }
  function choisir(x){
    if(o.multi){ var i=val.indexOf(x.v); if(i>=0) val.splice(i,1); else val.push(x.v); o.change(val.slice()); peindre(); }
    else { fermer(); o.change([x.v]); }
  }
  function peindre(){
    var haut=l.scrollTop, groupe=""; l.innerHTML="";
    o.options.forEach(function(x){
      if(q&&gmBulleNet(x.nom).indexOf(q)<0) return;
      if(x.groupe&&x.groupe!==groupe){ var g=document.createElement("div"); g.className="gl-g"; g.setAttribute("data-notr",""); g.textContent=x.groupe; l.appendChild(g); } groupe=x.groupe||"";
      var on=val.indexOf(x.v)>=0, e=document.createElement("button"), t=document.createElement("span"), n=document.createElement("b"), k=document.createElement("u");
      e.type="button"; e.className="gl-o"; e.classList.toggle("on",on); e.disabled=!!x.off; e.setAttribute("role","option"); e.setAttribute("aria-selected",String(on));
      if(x.notr) n.setAttribute("data-notr",""); n.textContent=x.nom; t.appendChild(n); if(x.sous){ var s=document.createElement("small"); s.textContent=x.sous; t.appendChild(s); }
      if(x.coul||x.rond) e.appendChild(gmBulleRond(x)); k.className=o.multi?"case":""; k.setAttribute("aria-hidden","true"); k.textContent=on?"✓":""; e.appendChild(t); e.appendChild(k);
      e.onmousedown=function(ev){ ev.preventDefault(); }; e.onclick=function(){ choisir(x); }; l.appendChild(e);
    });
    l.scrollTop=haut;
  }
  // Sous le champ s'il y a la place, sinon au-dessus ; jamais hors de l'écran. Mesures ramenées au zoom de l'appli.
  function placer(){
    if(!o.ancre.isConnected) return fermer();
    var z=typeof gmZoom==="function"?gmZoom():1, r=o.ancre.getBoundingClientRect(), W=window.innerWidth/z, H=window.innerHeight/z, h=r.top/z, bas=r.bottom/z, large=o.ancre.offsetWidth, w=Math.min(W-16,Math.max(large,230)), mil=(r.left+r.right)/2/z; // un champ enfoncé rétrécit : largeur réelle
    var sous=H-bas-16, sur=h-16, dessous=sous>=Math.min(300,b.scrollHeight)||sous>=sur;
    b.style.width=w+"px"; b.style.left=Math.max(8,Math.min(W-w-8,document.documentElement.dir==="rtl"?mil+large/2-w:mil-large/2))+"px"; b.style.maxHeight=Math.max(120,Math.min(420,dessous?sous:sur))+"px";
    b.style.top=dessous?(bas+8)+"px":"auto"; b.style.bottom=dessous?"auto":(H-h+8)+"px"; b.style.transformOrigin=dessous?"50% 0":"50% 100%";
  }
  function touche(e){
    if(e.key==="Escape"){ e.preventDefault(); e.stopPropagation(); return fermer(); }
    if(e.keyCode===9) return fermer(); // tabulation
    if(e.key!=="ArrowDown"&&e.key!=="ArrowUp") return;
    e.preventDefault(); var t=Array.prototype.filter.call(l.querySelectorAll(".gl-o"),function(x){ return !x.disabled; }), i=t.indexOf(document.activeElement); if(!t.length) return;
    t[i<0?(e.key==="ArrowDown"?0:t.length-1):Math.max(0,Math.min(t.length-1,i+(e.key==="ArrowDown"?1:-1)))].focus();
  }
  fond.addEventListener("click",function(e){ if(e.target===fond) fermer(); });
  if(o.options.length>9){ var r=document.createElement("input"); r.type="search"; r.placeholder="Rechercher"; r.setAttribute("aria-label","Rechercher"); r.oninput=function(){ q=gmBulleNet(r.value.trim()); peindre(); }; b.appendChild(r); }
  b.appendChild(l); peindre();
  if(o.multi){ var ok=document.createElement("button"); ok.type="button"; ok.className="gl-ok"; ok.textContent="Terminé"; ok.onclick=fermer; b.appendChild(ok); }
  document.body.appendChild(fond); placer(); window.addEventListener("resize",placer); document.addEventListener("keydown",touche,true);
  var on=l.querySelector(".on"); if(on) l.scrollTop=on.offsetTop-l.clientHeight/2+on.offsetHeight/2;
  GM_BULLE={fermer:fermer}; return GM_BULLE;
}
function gmListe(hote,o){
  var val=(o.valeurs||[]).slice(), t=document.createElement("button"); t.type="button"; t.className="gl-t"; t.setAttribute("aria-haspopup","listbox"); hote.innerHTML=""; hote.appendChild(t);
  function peindre(ouvert){
    var c=val.map(function(v){ return o.options.filter(function(x){ return x.v===v; })[0]; }).filter(Boolean), r=document.createElement("span"), n=document.createElement("b"), f=document.createElement("em"); t.innerHTML=""; r.className="gl-r";
    c.slice(0,3).forEach(function(x){ if(x.coul||x.rond) r.appendChild(gmBulleRond(x)); }); if(r.firstChild) t.appendChild(r);
    if(c.length&&c[0].notr) n.setAttribute("data-notr",""); n.textContent=c.length>2?c[0].nom+" + "+(c.length-1):c.length?c.map(function(x){ return x.nom; }).join(", "):(o.vide||"Choisir…"); n.classList.toggle("vide",!c.length); t.appendChild(n);
    f.setAttribute("aria-hidden","true"); t.appendChild(f); t.setAttribute("aria-expanded",String(!!ouvert)); t.classList.toggle("ouvert",!!ouvert);
  }
  t.onclick=function(){
    peindre(true);
    gmBulle({ancre:t,options:o.options,valeurs:val,multi:o.multi,ferme:function(){ peindre(false); },change:function(v){ val=v; peindre(!!o.multi); if(o.change) o.change(v.slice()); }});
  };
  peindre(false);
}

// ── Tous les <select> ── le toucher passe au travers (css/bulle.css) : le menu du téléphone ne s'ouvre jamais.
function gmSelectOuvrir(s){
  var l=[]; Array.prototype.forEach.call(s.options,function(x,i){
    if(x.hidden) return; var g=x.parentNode.tagName==="OPTGROUP"?x.parentNode:null;
    l.push({v:i,nom:x.textContent.trim()||"—",off:x.disabled||!!(g&&g.disabled),groupe:g?g.label:"",notr:true});
  });
  gmBulle({ancre:s,options:l,valeurs:[s.selectedIndex],change:function(v){
    if(!s.isConnected||s.selectedIndex===v[0]) return; s.selectedIndex=v[0];
    s.dispatchEvent(new Event("input",{bubbles:true})); s.dispatchEvent(new Event("change",{bubbles:true}));
  }});
}
function gmSelectSous(e){
  if(!e.target||!e.target.querySelectorAll||e.target.tagName==="SELECT") return null;
  return Array.prototype.filter.call(e.target.querySelectorAll("select"),function(s){
    if(s.multiple||s.size>1) return false; var r=s.getBoundingClientRect();
    return r.width>0&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom&&getComputedStyle(s).visibility!=="hidden";
  })[0]||null;
}
if(document.addEventListener&&document.documentElement&&document.documentElement.classList){
  document.documentElement.classList.add("gm-bulles");
  // Le champ où l'on écrivait garde sa sélection (barre d'outils du procès-verbal).
  document.addEventListener("mousedown",function(e){ if(gmSelectSous(e)) e.preventDefault(); },true);
  document.addEventListener("click",function(e){
    var s=e.target&&e.target.tagName==="SELECT"&&!e.target.multiple&&!(e.target.size>1)?e.target:gmSelectSous(e); if(!s) return;
    e.preventDefault(); e.stopPropagation(); if(!s.disabled) gmSelectOuvrir(s);
  },true);
  document.addEventListener("keydown",function(e){
    var s=e.target; if(!s||s.tagName!=="SELECT"||s.multiple||s.size>1||s.disabled||GM_BULLE) return;
    if(e.key==="Enter"||e.key===" "||(e.altKey&&e.key==="ArrowDown")){ e.preventDefault(); gmSelectOuvrir(s); }
  },true);
}
