/* ===== 00c-pub3.js — Style 3.0 des pages publiques à part (tournoi, fil, bénévole, buvette) =====
   Jamais chargé par l'appli (js/03e-style3.js s'en occupe). Pose sur <html> les trois teintes du fond (--g-a, --g-b, --g-c)
   à partir de --club, et les recalcule quand la page reçoit la couleur du club. Même calcul que gm3Teintes().
   Le style (css/pub3.css) ne s'applique qu'aux téléphones (la tablette s'affiche comme l'ordinateur). */
(function(){
  var h=document.documentElement, vu="", tel=window.matchMedia?window.matchMedia("(max-width:699px), (max-width:1023px) and (max-height:599px)"):null;
  function hsl(x){ var c=[1,3,5].map(function(i){ return parseInt(x.substr(i,2),16)/255; }), mx=Math.max.apply(0,c), mn=Math.min.apply(0,c), l=(mx+mn)/2, d=mx-mn, s=0, t=0;
    if(d){ s=l>0.5?d/(2-mx-mn):d/(mx+mn); t=60*(mx===c[0]?(c[1]-c[2])/d+(c[1]<c[2]?6:0):mx===c[1]?(c[2]-c[0])/d+2:(c[0]-c[1])/d+4); } return [t,s,l]; }
  function css(t,s,l){ return "hsl("+t.toFixed(1)+","+(s*100).toFixed(1)+"%,"+(l*100).toFixed(1)+"%)"; }
  // Contraste avec le blanc : la couleur est foncée jusqu'à ce que le texte se lise.
  function clair(t,s,l){ var a=s*Math.min(l,1-l), f=function(n){ var k=(n+t/30)%12, v=l-a*Math.max(-1,Math.min(k-3,9-k,1)); return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4); };
    return 1.05/(0.2126*f(0)+0.7152*f(8)+0.0722*f(4)+0.05); }
  function maj(){
    var c=(h.style.getPropertyValue("--club")||getComputedStyle(h).getPropertyValue("--club")||"").trim();
    if(!/^#[0-9a-f]{6}$/i.test(c)) c="#1A2E5A";
    var cle=c+(tel&&tel.matches); if(cle===vu) return; vu=cle;
    var x=hsl(c), gris=x[1]<0.08, t=gris?222:x[0], s=gris?0.16:Math.min(x[1],0.72), l=Math.max(0.27,Math.min(0.46,x[2])), n=0, b=Math.min(0.26,l*0.66);
    while(clair(t,s,l)<4.5&&n++<80) l*=0.96;
    h.style.setProperty("--g-a",css(t,s,l)); h.style.setProperty("--g-b",css(t,s*0.95,b)); h.style.setProperty("--g-c",css(t,s*0.9,0.09));
    var m=document.querySelector('meta[name="theme-color"]'); if(m&&tel&&tel.matches) m.content=css(t,s,l);
  }
  maj(); document.addEventListener("DOMContentLoaded",maj);
  new MutationObserver(maj).observe(h,{attributes:true,attributeFilter:["style"]});
  if(tel&&tel.addEventListener) tel.addEventListener("change",maj);
})();
