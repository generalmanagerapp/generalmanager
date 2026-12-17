// Accueil : cartes (pôles) et boutons (Annuaire / Galerie / Calendrier) déplaçables
// par appui long. L'ordre est gardé par appareil (localStorage « gm_accueil_ordre »).
var GM_ORDRE_CLE="gm_accueil_ordre";
function gmOrdreLire(){ try{ return JSON.parse(localStorage.getItem(GM_ORDRE_CLE)||"{}")||{}; }catch(e){ return {}; } }
function gmOrdreEcrire(zone,ids){ try{ var o=gmOrdreLire(); o[zone]=ids; localStorage.setItem(GM_ORDRE_CLE,JSON.stringify(o)); }catch(e){} }
// Trie une liste d'objets selon l'ordre gardé (les inconnus restent à leur place, à la fin).
function gmOrdreTrier(zone,liste,getId){
  var ord=gmOrdreLire()[zone]; if(!ord||!ord.length) return liste;
  var pos=function(x){ var i=ord.indexOf(getId(x)); return i<0?9999:i; };
  return liste.map(function(x,i){ return {x:x,i:i}; })
    .sort(function(a,b){ return (pos(a.x)-pos(b.x))||(a.i-b.i); })
    .map(function(o){ return o.x; });
}
// Active l'appui long + glisser sur les enfants [data-ordre] d'un conteneur.
function gmOrdreActiver(conteneur,zone){
  if(!conteneur||conteneur.__gmOrdre) return;
  conteneur.__gmOrdre=true;
  var tmr=null, drag=null, depart=null, bloque=false;
  function items(){ return Array.prototype.filter.call(conteneur.children,function(c){ return c.hasAttribute("data-ordre"); }); }
  function fin(sauver){
    clearTimeout(tmr); tmr=null;
    if(drag){
      drag.el.classList.remove("gm-ordre-leve"); drag.el.style.transform="";
      if(sauver) gmOrdreEcrire(zone,items().map(function(c){ return c.getAttribute("data-ordre"); }));
      if(navigator.vibrate){ try{ navigator.vibrate(10); }catch(e){} }
      bloque=true; setTimeout(function(){ bloque=false; },350);
    }
    drag=null; depart=null;
  }
  conteneur.addEventListener("click",function(e){ if(bloque){ e.stopPropagation(); e.preventDefault(); } },true);
  conteneur.addEventListener("contextmenu",function(e){ if(drag) e.preventDefault(); });
  conteneur.addEventListener("pointerdown",function(e){
    var el=e.target.closest&&e.target.closest("[data-ordre]"); if(!el||el.parentNode!==conteneur) return;
    if(e.pointerType==="mouse"&&e.button!==0) return;
    depart={x:e.clientX,y:e.clientY};
    clearTimeout(tmr);
    tmr=setTimeout(function(){
      drag={el:el,x:depart.x,y:depart.y};
      el.classList.add("gm-ordre-leve");
      if(navigator.vibrate){ try{ navigator.vibrate(20); }catch(e){} }
    },520);
  });
  function surDoc(type,fn,opt){
    var h=function(e){ if(!conteneur.isConnected){ document.removeEventListener(type,h,opt); return; } fn(e); };
    document.addEventListener(type,h,opt);
  }
  surDoc("pointermove",function(e){
    if(!depart) return;
    if(!drag){ if(Math.abs(e.clientX-depart.x)>10||Math.abs(e.clientY-depart.y)>10){ clearTimeout(tmr); tmr=null; depart=null; } return; }
    var z=(typeof gmZoom==="function")?gmZoom():1;
    var el=drag.el, r;
    el.style.transform="translate("+((e.clientX-drag.x)/z)+"px,"+((e.clientY-drag.y)/z)+"px)";
    // élément sous le doigt
    var cible=null;
    items().forEach(function(c){
      if(c===el) return; r=c.getBoundingClientRect();
      if(e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom) cible=c;
    });
    if(cible){
      var avant=el.getBoundingClientRect(), apres=cible.getBoundingClientRect();
      var suit=el.compareDocumentPosition(cible)&Node.DOCUMENT_POSITION_FOLLOWING;
      conteneur.insertBefore(el,suit?cible.nextSibling:cible);
      var n=el.getBoundingClientRect();
      drag.x+= (n.left-avant.left); drag.y+= (n.top-avant.top);
      el.style.transform="translate("+((e.clientX-drag.x)/z)+"px,"+((e.clientY-drag.y)/z)+"px)";
    }
  });
  surDoc("touchmove",function(e){ if(drag&&e.cancelable) e.preventDefault(); },{passive:false});
  surDoc("pointerup",function(){ fin(true); });
  surDoc("pointercancel",function(){ fin(true); });
}

// Remet dans l'ordre gardé les enfants [data-ordre] d'un conteneur déjà construit.
function gmOrdreAppliquer(conteneur,zone){
  var o=gmOrdreLire()[zone]; if(!conteneur||!o||!o.length) return;
  o.slice().reverse().forEach(function(k){ var b=conteneur.querySelector('[data-ordre="'+k+'"]'); if(b&&b.parentNode===conteneur) conteneur.insertBefore(b,conteneur.firstChild); });
}
