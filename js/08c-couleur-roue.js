/* ===== 08c-couleur-roue.js — Couleur du club : roue de couleurs (comme iro.js / Google) =====
 * Roue : teinte = angle, intensité = distance au centre (centre blanc, bord vif).
 * Barre : luminosité, de la couleur à fond (gauche) au noir (droite).
 * Toutes les couleurs sont permises : sur une couleur claire, l'appli met le texte en noir
 * (en-tête, bandeau d'accueil) et garde une version foncée de la teinte pour les boutons
 * (clubNormaliserCouleurs, js/01-config.js).
 */
function gmLuminance(hex){
  var c=[1,3,5].map(function(i){ var v=parseInt(hex.slice(i,i+2),16)/255; return v<=0.03928?v/12.92:Math.pow((v+0.055)/1.055,2.4); });
  return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2];
}
function gmContrasteBlanc(hex){ return 1.05/(gmLuminance(hex)+0.05); }
function gmHslVersHex(h,s,l){
  var c=(1-Math.abs(2*l-1))*s, x=c*(1-Math.abs((h/60)%2-1)), m=l-c/2, r=0,g=0,b=0;
  if(h<60){r=c;g=x;} else if(h<120){r=x;g=c;} else if(h<180){g=c;b=x;} else if(h<240){g=x;b=c;} else if(h<300){r=x;b=c;} else {r=c;b=x;}
  return "#"+[r+m,g+m,b+m].map(function(t){ return ("0"+Math.round(Math.max(0,Math.min(1,t))*255).toString(16)).slice(-2); }).join("");
}
// Assombrit (même teinte, même intensité) jusqu'à un contraste >= 4,5 avec le blanc.
function gmCouleurLisible(h,s,l){
  var hex=gmHslVersHex(h,s,l), n=0;
  while(gmContrasteBlanc(hex)<4.5&&n<80){ l*=0.96; hex=gmHslVersHex(h,s,l); n++; }
  return hex;
}

function gmHsvVersHex(h,s,v){
  var f=function(n){ var k=(n+h/60)%6; return v-v*s*Math.max(0,Math.min(k,4-k,1)); };
  return "#"+[f(5),f(3),f(1)].map(function(t){ return ("0"+Math.round(Math.max(0,Math.min(1,t))*255).toString(16)).slice(-2); }).join("");
}
function gmHexVersHsv(hex){
  var c=[1,3,5].map(function(i){ return parseInt(hex.slice(i,i+2),16)/255; }), mx=Math.max.apply(null,c), mn=Math.min.apply(null,c), d=mx-mn, h=0;
  if(d){ h=mx===c[0]?((c[1]-c[2])/d+6)%6:mx===c[1]?(c[2]-c[0])/d+2:(c[0]-c[1])/d+4; h*=60; }
  return {h:h,s:mx?d/mx:0,v:mx};
}
function couleurRoueOuvrir(rang){
  if(localStorage.getItem("asmb_profile")!=="dirigeant"){ askAlert("Réservé au dirigeant."); return; }
  var s=gmSheet(rang===2?"Couleur secondaire":"Couleur principale");
  var dep=(rang===2?clubCouleur2Brute():clubCouleurBrute())||"#2477cb";
  var T=260, R=T/2, etat=gmHexVersHsv(dep);
  var cv=document.createElement("canvas"); cv.width=T; cv.height=T;
  cv.style.cssText="display:block;margin:4px auto 12px;border-radius:50%;touch-action:none;cursor:crosshair;max-width:100%";
  var ctx=cv.getContext("2d");
  var curseur=document.createElement("div");
  var zone=document.createElement("div"); zone.style.cssText="position:relative;width:"+T+"px;max-width:100%;margin:0 auto";
  curseur.style.cssText="position:absolute;width:22px;height:22px;margin:-11px 0 0 -11px;border-radius:50%;border:3px solid #fff;box-shadow:0 0 0 1.5px rgba(0,0,0,.45);pointer-events:none";
  zone.appendChild(cv); zone.appendChild(curseur); s.body.appendChild(zone);
  var barre=document.createElement("div");
  barre.style.cssText="position:relative;height:30px;border-radius:15px;margin:2px 0 14px;border:1px solid var(--bdr);touch-action:none;cursor:pointer";
  var poignee=document.createElement("div");
  poignee.style.cssText="position:absolute;top:-3px;width:14px;height:34px;margin-left:-7px;border-radius:7px;background:#fff;border:2px solid #333;box-shadow:0 1px 3px rgba(0,0,0,.4);pointer-events:none";
  barre.appendChild(poignee); barre.setAttribute("role","slider"); barre.setAttribute("aria-label","Luminosité, de la couleur au noir");
  s.body.appendChild(barre);
  var apercu=document.createElement("div");
  apercu.style.cssText="display:flex;align-items:center;justify-content:center;gap:10px;padding:14px;border-radius:12px;font-weight:800;font-size:15px;margin-bottom:6px";
  var note=document.createElement("div"); note.style.cssText="font-size:11px;color:var(--mut);min-height:16px;text-align:center;margin-bottom:10px";
  s.body.appendChild(apercu); s.body.appendChild(note);
  var vDessin=-1;
  function dessiner(){
    if(vDessin===etat.v) return; vDessin=etat.v;
    var img=ctx.createImageData(T,T), v=etat.v;
    for(var y=0;y<T;y++) for(var x=0;x<T;x++){
      var dx=x-R+0.5, dy=y-R+0.5, d=Math.sqrt(dx*dx+dy*dy), i=(y*T+x)*4;
      if(d>R){ img.data[i+3]=0; continue; }
      var h=(Math.atan2(dy,dx)*180/Math.PI+360)%360, sat=d/R;
      for(var n=0;n<3;n++){ var k=([5,3,1][n]+h/60)%6; img.data[i+n]=Math.round((v-v*sat*Math.max(0,Math.min(k,4-k,1)))*255); }
      img.data[i+3]=255;
    }
    ctx.putImageData(img,0,0);
  }
  var choisie=dep;
  function maj(){
    choisie=gmHsvVersHex(etat.h,etat.s,etat.v);
    barre.style.background="linear-gradient(to right,"+gmHsvVersHex(etat.h,etat.s,1)+",#000)";
    poignee.style.left=((1-etat.v)*100)+"%";
    var ang=etat.h*Math.PI/180, k=(cv.clientWidth/T||1);
    curseur.style.left=(R+Math.cos(ang)*etat.s*R)*k+"px"; curseur.style.top=(R+Math.sin(ang)*etat.s*R)*k+"px";
    curseur.style.background=choisie;
    var clair=gmContrasteBlanc(choisie)<4.5;
    apercu.style.background=choisie; apercu.style.color=clair?"#14141f":"#fff"; apercu.style.border=clair?"1px solid var(--bdr)":"none";
    apercu.innerHTML='<span>Aa</span><span style="font-size:12px;font-weight:600;opacity:.9">'+authEsc(choisie)+'</span>';
    note.textContent=clair?"Couleur claire : texte noir sur l'en-tête et l'accueil, boutons dans une version plus foncée de la teinte.":"";
  }
  function pointer(e){
    var r=cv.getBoundingClientRect(), k=T/r.width;
    var dx=(e.clientX-r.left)*k-R, dy=(e.clientY-r.top)*k-R, d=Math.min(Math.sqrt(dx*dx+dy*dy),R);
    etat.h=(Math.atan2(dy,dx)*180/Math.PI+360)%360; etat.s=d/R<0.04?0:d/R;   // tout au centre = blanc pur (si la barre est à gauche)
    maj();
  }
  var bas=false;
  cv.addEventListener("pointerdown",function(e){ bas=true; try{cv.setPointerCapture(e.pointerId);}catch(x){} pointer(e); });
  cv.addEventListener("pointermove",function(e){ if(bas) pointer(e); });
  cv.addEventListener("pointerup",function(){ bas=false; });
  var basB=false;
  function pointerB(e){ var r=barre.getBoundingClientRect(); var t=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width)); if(t<0.03) t=0; else if(t>0.97) t=1; etat.v=1-t; dessiner(); maj(); }
  barre.addEventListener("pointerdown",function(e){ basB=true; try{barre.setPointerCapture(e.pointerId);}catch(x){} pointerB(e); });
  barre.addEventListener("pointermove",function(e){ if(basB) pointerB(e); });
  barre.addEventListener("pointerup",function(){ basB=false; });
  var row=gmRow(s.body);
  row.appendChild(gmBtn("Utiliser cette couleur","primary",function(){ s.modal.remove(); couleurRoueValider(choisie,rang); }));
  dessiner(); maj();
}
// rang 1 = couleur principale, 2 = secondaire. Toute couleur est permise (claire = texte noir).
function couleurRoueValider(hex,rang){
  hex=String(hex).toLowerCase();
  if(!/^#[0-9a-f]{6}$/.test(hex)) return;
  var c1=clubCouleurBrute(), c2=clubCouleur2Brute();
  if(rang===2&&c1) enregistrerCouleursClub(c1,hex);
  else enregistrerCouleursClub(hex,c2);
}

// ── Couleurs du logo ─────────────────────────────────────────────────────
// Le logo est lu pixel par pixel (sans service extérieur) : fond transparent ou couleur du bord
// écartés, teintes proches regroupées, les 4 plus présentes gardées (noir et blanc compris).
// Renvoie {couleurs:[hex…], principale, secondaire} ; principale = la plus présente des couleurs
// vives (à défaut la plus foncée), secondaire = la suivante bien différente.
function gmCouleursLogo(src){
  return new Promise(function(ok){
    if(!src){ ok(null); return; }
    var img=new Image();
    img.onload=function(){
      try{
        var N=72, cv=document.createElement("canvas"); cv.width=N; cv.height=N;
        var g=cv.getContext("2d"); g.drawImage(img,0,0,N,N);
        var d=g.getImageData(0,0,N,N).data, cases={}, bord={}, nBord=0;
        var cle=function(r,gg,b){ return (r>>4)+","+(gg>>4)+","+(b>>4); };
        for(var y=0;y<N;y++) for(var x=0;x<N;x++){
          var i=(y*N+x)*4; if(d[i+3]<160) continue;
          var k=cle(d[i],d[i+1],d[i+2]);
          var c=cases[k]||(cases[k]={n:0,r:0,g:0,b:0}); c.n++; c.r+=d[i]; c.g+=d[i+1]; c.b+=d[i+2];
          if(x===0||y===0||x===N-1||y===N-1){ bord[k]=(bord[k]||0)+1; nBord++; }
        }
        // Fond plein (pas transparent) : la couleur qui occupe l'essentiel du bord.
        var fond=null; Object.keys(bord).forEach(function(k){ if(bord[k]>nBord*0.55) fond=k; });
        var liste=Object.keys(cases).filter(function(k){ return k!==fond; }).map(function(k){ var c=cases[k]; return {n:c.n,r:c.r/c.n,g:c.g/c.n,b:c.b/c.n}; })
          .sort(function(a,b){ return b.n-a.n; });
        var dist=function(a,b){ return Math.sqrt(Math.pow(a.r-b.r,2)*0.3+Math.pow(a.g-b.g,2)*0.59+Math.pow(a.b-b.b,2)*0.11); };
        var groupes=[];
        liste.forEach(function(c){
          var gr=groupes.find(function(x){ return dist(x,c)<42; });
          if(gr){ var t=gr.n+c.n; gr.r=(gr.r*gr.n+c.r*c.n)/t; gr.g=(gr.g*gr.n+c.g*c.n)/t; gr.b=(gr.b*gr.n+c.b*c.n)/t; gr.n=t; }
          else groupes.push({n:c.n,r:c.r,g:c.g,b:c.b});
        });
        // Fond plein : on écarte aussi ses teintes voisines (bords adoucis du dessin).
        if(fond){ var fc=cases[fond], fr={r:fc.r/fc.n,g:fc.g/fc.n,b:fc.b/fc.n}; groupes=groupes.filter(function(x){ return dist(x,fr)>=45; }); }
        var total=groupes.reduce(function(s,x){ return s+x.n; },0)||1;
        groupes=groupes.filter(function(x){ return x.n>total*0.03; }).sort(function(a,b){ return b.n-a.n; }).slice(0,4);
        var hex=function(x){ if(Math.min(x.r,x.g,x.b)>245) return "#ffffff"; if(Math.max(x.r,x.g,x.b)<14) return "#000000"; return "#"+[x.r,x.g,x.b].map(function(v){ return ("0"+Math.round(Math.max(0,Math.min(255,v))).toString(16)).slice(-2); }).join(""); };
        var sat=function(x){ var mx=Math.max(x.r,x.g,x.b), mn=Math.min(x.r,x.g,x.b); return mx?(mx-mn)/mx:0; };
        if(!groupes.length){ ok(null); return; }
        var vives=groupes.filter(function(x){ return sat(x)>0.25&&Math.max(x.r,x.g,x.b)>40; });
        var p=vives[0]||groupes.slice().sort(function(a,b){ return gmLuminance(hex(a))-gmLuminance(hex(b)); })[0];
        var s=groupes.find(function(x){ return x!==p&&dist(x,p)>70; })||null;
        ok({couleurs:groupes.map(hex),principale:hex(p),secondaire:s?hex(s):null});
      }catch(e){ ok(null); }
    };
    img.onerror=function(){ ok(null); };
    img.src=src;
  });
}
// Bloc « Couleurs de votre logo » sous la palette (Paramètres › Couleurs du club).
function couleursLogoBloc(){
  var box=document.getElementById("club-couleurs-logo"); if(!box) return;
  var logo=typeof clubLogo==="function"?clubLogo():null;
  if(!logo){ box.innerHTML=""; return; }
  gmCouleursLogo(logo).then(function(r){
    if(!r||!r.couleurs.length){ box.innerHTML=""; return; }
    var c1=clubCouleurBrute(), c2=clubCouleur2Brute(), choisie=null;
    var peindre=function(){
      box.innerHTML='<div style="font-size:12px;font-weight:800;color:var(--txt);margin:14px 0 8px">Couleurs de votre logo</div>';
      var l=document.createElement("div"); l.style.cssText="display:flex;gap:10px;flex-wrap:wrap;align-items:center"; box.appendChild(l);
      r.couleurs.forEach(function(h){
        var b=document.createElement("button"); b.type="button"; b.setAttribute("aria-label",h); b.dataset.couleur=h;
        var on=choisie===h, deja=h===c1||h===c2;
        b.style.cssText="width:40px;height:40px;border-radius:50%;cursor:pointer;padding:0;background:"+h+";box-shadow:0 1px 4px rgba(0,0,0,.25);border:"+(on?"3px solid var(--txt)":(gmLuminance(h)>0.85?"2px solid var(--bdr)":"3px solid var(--card)"))+(deja?";outline:2px solid var(--dkg);outline-offset:2px":"");
        b.onclick=function(){ choisie=choisie===h?null:h; peindre(); };
        l.appendChild(b);
      });
      var act=document.createElement("div"); act.style.cssText="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px"; box.appendChild(act);
      var btn=function(txt,fn,plein){ var b=document.createElement("button"); b.type="button"; b.textContent=txt;
        b.style.cssText="padding:10px 14px;border-radius:var(--rx);font-size:12px;font-weight:700;cursor:pointer;border:"+(plein?"none":"1px solid var(--bdr)")+";background:"+(plein?"var(--dkg)":"var(--card)")+";color:"+(plein?"#fff":"var(--txt)");
        b.onclick=fn; act.appendChild(b); return b; };
      if(choisie){
        btn("En couleur principale",function(){ enregistrerCouleursClub(choisie,c2===choisie?null:c2); },true);
        btn("En 2e couleur",function(){ if(!c1){ enregistrerCouleursClub(choisie,null); return; } if(choisie!==c1) enregistrerCouleursClub(c1,choisie); });
      } else {
        btn("Prendre les couleurs du logo",function(){ enregistrerCouleursClub(r.principale,r.secondaire,"Couleurs du logo appliquées"); },true);
        var n=document.createElement("div"); n.style.cssText="font-size:11px;color:var(--mut);line-height:1.45;width:100%"; n.textContent="Ou touchez une couleur pour la mettre en principale ou en 2e couleur.";
        act.appendChild(n);
      }
    };
    peindre();
  });
}
// Juste après l'envoi d'un logo : proposer ses couleurs (sauf si le club a déjà exactement celles-là).
function couleursLogoProposer(apres){
  var fin=function(){ if(apres) apres(); };
  var logo=typeof clubLogo==="function"?clubLogo():null;
  gmCouleursLogo(logo).then(function(r){
    if(!r||(r.principale===clubCouleurBrute()&&(r.secondaire||null)===(clubCouleur2Brute()||null))){ fin(); return; }
    var apercu=document.createElement("div"); apercu.style.cssText="display:flex;gap:12px;justify-content:center;margin:8px 0 12px";
    [r.principale,r.secondaire].forEach(function(h){ if(!h) return; var s=document.createElement("span");
      s.style.cssText="display:inline-block;width:44px;height:44px;border-radius:50%;box-shadow:0 1px 4px rgba(0,0,0,.25);background:"+h+";border:"+(gmLuminance(h)>0.85?"2px solid #e5e7eb":"3px solid #fff"); apercu.appendChild(s); });
    askConfirm("L'en-tête, les boutons, les PDF et le bandeau de mise à jour prendront ces couleurs. Vous pourrez les changer dans Paramètres.",
      {title:"Utiliser les couleurs de votre logo ?",confirmText:"Oui, les utiliser",cancelText:"Non merci",avant:apercu})
    .then(function(oui){
      if(oui) enregistrerCouleursClub(r.principale,r.secondaire,"Couleurs du logo appliquées");
      fin();
    });
  });
}
