/* ===== 14z-ag-diapo.js — Assemblée générale : mode diapo (grand écran) =====
   Ouvert depuis « Émargement · votes » sur l'appareil branché à l'écran : accueil (QR code, code de séance, quorum),
   ordre du jour, un écran par point, un écran par vote, clôture. L'écran courant est publié dans `ag_pages.pointEnCours`
   (les téléphones surlignent le point) ; les données en direct viennent de l'écran qui l'ouvre (`api`). */

// Suite des écrans : {type, point, res, no}. Les votes suivent leur point ; ceux sans point viennent après.
function agDiapoEcrans(cfg){
  var e=[{type:"accueil",point:0}];
  if(cfg.points.length) e.push({type:"odj",point:0});
  var votes=function(k){ cfg.resolutions.forEach(function(r,i){ var p=parseInt(r.point,10)||0; if(p>cfg.points.length) p=0; if(p===k) e.push({type:"vote",point:k,res:r.id,no:i+1}); }); };
  cfg.points.forEach(function(t,i){ e.push({type:"point",point:i+1}); votes(i+1); });
  votes(0);
  e.push({type:"fin",point:0});
  return e;
}

function agDiapo(eid,api){
  var ancien=document.getElementById("ag-diapo"); if(ancien) ancien.remove();
  var pos=0, cle="", minuteur=null, veille=null;
  var ov=document.createElement("div"); ov.id="ag-diapo";
  ov.style.cssText="position:fixed;inset:0;z-index:320;background:#0b1630;color:#fff;display:flex;flex-direction:column";
  var scene=document.createElement("div"); scene.style.cssText="flex:1;min-height:0;overflow-y:auto;display:flex;padding:3vmin 5vmin";
  var barre=document.createElement("div"); barre.style.cssText="display:flex;gap:8px;flex-wrap:wrap;align-items:center;justify-content:center;padding:10px 10px calc(10px + env(safe-area-inset-bottom,0px));background:rgba(0,0,0,.35)";
  ov.appendChild(scene); ov.appendChild(barre); document.body.appendChild(ov);

  function evt(){ return getEvents().find(function(x){ return x.id===eid; })||{}; }
  function cfg(){ return agCfg(evt()); }
  function publier(maj){
    if(window.GM_DEMO) Object.assign(api.page(),maj);
    return agPublier(eid,maj).catch(function(){ askAlert("Enregistrement impossible (connexion ?)."); });
  }
  function fermer(){
    clearInterval(minuteur); document.removeEventListener("keydown",touche);
    if(veille) try{ veille.release(); }catch(x){}
    if(document.fullscreenElement&&document.exitFullscreen) document.exitFullscreen().catch(function(){});
    ov.remove();
    if(api.page().cloture!==true) publier({pointEnCours:0,voteOuvert:null});
  }
  function aller(d){
    var liste=agDiapoEcrans(cfg()), n=Math.max(0,Math.min(liste.length-1,pos+d)); if(n===pos) return;
    pos=n;
    if(api.page().cloture!==true){
      var maj={pointEnCours:liste[pos].point};
      // Un vote ouvert se ferme quand on change d'écran.
      if(api.page().voteOuvert&&api.page().voteOuvert!==liste[pos].res) maj.voteOuvert=null;
      publier(maj);
    }
    peindre(true);
  }
  function touche(e){
    if(document.querySelector(".gm-sheet:last-of-type")&&e.target&&/INPUT|TEXTAREA/.test(e.target.tagName)) return;
    if(e.key==="ArrowRight"||e.key==="PageDown"||e.key===" "){ e.preventDefault(); aller(1); }
    else if(e.key==="ArrowLeft"||e.key==="PageUp"){ e.preventDefault(); aller(-1); }
  }
  function bouton(txt,fn,fort){
    var b=document.createElement("button"); b.type="button"; b.textContent=txt;
    b.style.cssText="padding:12px 18px;min-height:44px;border-radius:12px;border:none;font-size:15px;font-weight:800;cursor:pointer;color:#fff;background:"+(fort?"#E8670A":"rgba(255,255,255,.16)");
    b.addEventListener("click",function(){ b.blur(); fn(); }); barre.appendChild(b); return b;
  }
  var titre=function(t){ return '<div style="font-size:clamp(26px,6vmin,72px);font-weight:900;line-height:1.15;white-space:pre-line" data-notr>'+authEsc(t)+'</div>'; };
  var surtitre=function(t){ return '<div style="font-size:clamp(13px,2.4vmin,26px);font-weight:900;letter-spacing:1px;text-transform:uppercase;color:#FFB36B;margin-bottom:2vmin">'+authEsc(t)+'</div>'; };
  var texte="font-size:clamp(17px,3.4vmin,40px);font-weight:700";

  function resultats(o){
    if(o.election) return o.liste.map(function(c){ return '<div style="display:flex;gap:3vmin;align-items:center;padding:1vmin 2vmin;border-radius:14px;margin-top:1vmin;'+texte+';background:'+(c.elu?"rgba(46,160,87,.35)":"rgba(255,255,255,.08)")+'"><span style="flex:1;text-align:left" data-notr>'+authEsc(c.nom)+'</span>'+(c.elu?'<span>✓ Élu</span>':'')+'<span>'+c.voix+'</span></div>'; }).join("")+
      (o.egalite?'<div style="margin-top:2vmin;color:#FFB36B;'+texte+'">Égalité : à départager</div>':'');
    var col=function(lib,n,c){ return '<div style="flex:1;min-width:110px;padding:2.5vmin;border-radius:16px;background:'+c+'"><div style="font-size:clamp(34px,9vmin,110px);font-weight:900">'+n+'</div><div style="'+texte+'">'+lib+'</div></div>'; };
    return '<div style="display:flex;gap:2vmin;flex-wrap:wrap">'+col("Pour",o.pour,"rgba(46,160,87,.35)")+col("Contre",o.contre,"rgba(192,57,43,.45)")+col("Abstention",o.abst,"rgba(255,255,255,.1)")+'</div>'+
      (o.exprimes?'<div style="margin-top:3vmin;font-size:clamp(24px,5.5vmin,66px);font-weight:900;color:'+(o.adoptee?"#6FE09A":"#FF8A7A")+'">'+(o.adoptee?"Adoptée":"Rejetée")+'</div>':'');
  }

  function peindre(force){
    var c=cfg(), liste=agDiapoEcrans(c), page=api.page(), P=api.presences(), V=api.votes(), code=api.code();
    if(pos>=liste.length) pos=liste.length-1;
    var x=liste[pos], res=x.type==="vote"?c.resolutions.find(function(r){ return r.id===x.res; }):null;
    var ouvert=!!res&&page.voteOuvert===res.id, clos=page.cloture===true;
    var k=[pos,P.length,V.length,page.voteOuvert||"",clos,page.actif===true,code,JSON.stringify(res&&res.mainLevee||0)].join("|");
    if(!force&&k===cle) return; cle=k;
    var q=agQuorum(P,c), h="", e=evt();
    if(x.type==="accueil"){
      h=surtitre("Assemblée générale "+c.nature)+titre(e.titre||"Assemblée générale")+
        '<div style="opacity:.85;margin-top:1vmin;'+texte+'" data-notr>'+authEsc([e.date?String(e.date).split("-").reverse().join("/"):"",e.heure,e.lieu].filter(Boolean).join(" · "))+'</div>'+
        (clos?'':'<div style="display:flex;gap:5vmin;align-items:center;justify-content:center;flex-wrap:wrap;margin-top:4vmin"><div id="ag-diapo-qr" style="background:#fff;padding:12px;border-radius:16px;line-height:0"></div>'+
          '<div style="text-align:left"><div style="'+texte+'">Scannez pour signer et voter</div>'+(code?'<div style="margin-top:2vmin;opacity:.7;font-size:clamp(13px,2.4vmin,24px)">Code de séance</div><div style="font-size:clamp(30px,7vmin,88px);font-weight:900;letter-spacing:4px" data-notr>'+authEsc(agCodeTxt(code))+'</div>':'')+
          (page.actif===true?'':'<div style="margin-top:2vmin;color:#FFB36B;font-weight:800">Émargement fermé</div>')+'</div></div>')+
        '<div style="margin-top:4vmin;'+texte+'">'+q.presents+' présent'+(q.presents>1?"s":"")+' · '+q.voix+' voix'+(q.atteint===null?'':q.atteint?' · <span style="color:#6FE09A">Quorum atteint</span>':' · <span style="color:#FFB36B">Quorum : '+q.voix+' / '+q.besoin+'</span>')+'</div>';
    } else if(x.type==="odj"){
      h=surtitre("Ordre du jour")+'<div style="text-align:left;display:inline-block">'+c.points.map(function(t,i){ return '<div style="padding:1vmin 0;'+texte+'">'+(i+1)+'. <span data-notr>'+authEsc(t)+'</span></div>'; }).join("")+'</div>';
    } else if(x.type==="point"){
      h=surtitre("Point "+x.point+" sur "+c.points.length)+titre(c.points[x.point-1]);
    } else if(x.type==="vote"){
      var o=agResultat(res,V,P,c.majorite);
      var recus=V.filter(function(v){ return v.resId===res.id; }).length;
      var aDesVoix=o.election?o.liste.some(function(y){ return y.voix>0; }):o.pour+o.contre+o.abst>0;
      h=surtitre((o.election?"Élection ":"Résolution ")+x.no)+'<div style="font-size:clamp(22px,4.6vmin,54px);font-weight:900;line-height:1.25;white-space:pre-line;margin-bottom:3vmin" data-notr>'+authEsc(res.texte)+'</div>'+
        (ouvert?'<div style="color:#FFB36B;'+texte+'">Vote en cours : votez sur votre téléphone</div><div style="font-size:clamp(40px,11vmin,130px);font-weight:900">'+recus+'</div><div style="'+texte+'">vote'+(recus>1?"s":"")+' reçu'+(recus>1?"s":"")+' sur '+P.length+'</div>'
         :aDesVoix?resultats(o):o.election?res.candidats.map(function(n){ return '<div style="padding:.6vmin 0;'+texte+'" data-notr>'+authEsc(n)+'</div>'; }).join(""):'<div style="opacity:.7;'+texte+'">'+authEsc(agMajLib(res.majorite||c.majorite))+'</div>');
    } else {
      h=surtitre(clos?"Assemblée clôturée":"Fin de l'ordre du jour")+titre("Merci à tous")+
        '<div style="margin-top:3vmin;text-align:left;display:inline-block;max-width:100%">'+c.resolutions.map(function(r,i){
          var o=agResultat(r,V,P,c.majorite), t=o.election?(o.liste.filter(function(y){ return y.elu; }).map(function(y){ return y.nom; }).join(", ")||"—"):(o.exprimes?(o.adoptee?"Adoptée":"Rejetée"):"—");
          return '<div style="padding:.8vmin 0;'+texte+'">'+(i+1)+'. <span data-notr>'+authEsc(String(r.texte).slice(0,90))+'</span> : <b'+(o.election?' data-notr':'')+'>'+authEsc(t)+'</b></div>';
        }).join("")+'</div>';
    }
    scene.innerHTML='<div style="margin:auto;width:100%;max-width:1400px;text-align:center">'+h+'</div>';
    var zq=document.getElementById("ag-diapo-qr");
    if(zq&&typeof QRCode!=="undefined"){ try{ var t=Math.max(150,Math.min(360,Math.round(Math.min(window.innerWidth,window.innerHeight)*.34))); new QRCode(zq,{text:agLien(eid,false),width:t,height:t,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(x2){} }
    else if(zq) zq.remove();

    barre.innerHTML="";
    bouton("◀",function(){ aller(-1); }).setAttribute("aria-label","Écran précédent");
    var n=document.createElement("span"); n.style.cssText="font-size:13px;font-weight:800;opacity:.75"; n.textContent=(pos+1)+" / "+liste.length; barre.appendChild(n);
    bouton("▶",function(){ aller(1); }).setAttribute("aria-label","Écran suivant");
    if(res&&!clos){
      bouton(ouvert?"Fermer le vote":"Ouvrir le vote",function(){ publier({voteOuvert:ouvert?null:res.id,pointEnCours:x.point}).then(function(){ peindre(true); }); },true);
      bouton("Main levée",function(){ agMainLevee(eid,res,function(){ peindre(true); }); var s=document.querySelectorAll(".gm-sheet"); if(s.length) s[s.length-1].style.zIndex="330"; });
    }
    if(x.type==="fin"&&!clos) bouton("Clôturer l'assemblée",function(){
      askConfirm("Clôturer l'assemblée ? Plus aucune signature ni aucun vote ne pourra être ajouté.",{danger:true,confirmText:"Clôturer"}).then(function(ok){
        if(ok) publier({actif:false,cloture:true,clotureLe:Date.now(),voteOuvert:null,pointEnCours:0}).then(function(){ peindre(true); });
      });
    },true);
    if(ov.requestFullscreen) bouton("⛶",function(){ if(document.fullscreenElement) document.exitFullscreen(); else ov.requestFullscreen().catch(function(){}); }).setAttribute("aria-label","Plein écran");
    bouton("✕",fermer).setAttribute("aria-label","Quitter le mode diapo");
  }
  document.addEventListener("keydown",touche);
  minuteur=setInterval(function(){ if(!ov.isConnected){ clearInterval(minuteur); document.removeEventListener("keydown",touche); return; } peindre(false); },800);
  if(navigator.wakeLock) navigator.wakeLock.request("screen").then(function(v){ veille=v; }).catch(function(){});
  peindre(true);
}
