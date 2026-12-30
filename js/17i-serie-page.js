/* ===== 17i-serie-page.js — Page permanente des 3x3 Series et image après chaque stop =====
 * Un seul lien qui ne change jamais : trn_pages/{clubId__series} (lisible par tous, écrit par le staff, mêmes règles
 * qu'un planning de tournoi). Uniquement des noms d'ÉQUIPES : ni joueur, ni téléphone, ni licence.
 * Données pures (seriePageDonnees) testées dans tests/metier/serie-page.test.js. */
function seriePagePid(){ return (window.CURRENT_CLUB_ID||"")+"__series"; }
function seriePageLienBrut(){ return "https://generalmanagerapp.fr/?trn="+encodeURIComponent(seriePagePid()); }
function seriePageLien(){ var u=seriePageLienBrut(); return typeof gmLienCourtSync==="function"?gmLienCourtSync(u):u; }

// series = les 3x3 Series du club, events = le planning, auj = "AAAA-MM-JJ". Seule la saison la plus récente est montrée.
function seriePageDonnees(series,events,auj){
  var saison=(series||[]).map(function(s){ return String(s.saison||""); }).sort().pop()||"";
  return (series||[]).filter(function(s){ return String(s.saison||"")===saison; }).slice(0,6).map(function(s){
    var cls=serieClassements(s), R=s.resultats||{}, fin=serieFinaleId(s);
    var stops=(s.stops||[]).slice(0,20).map(function(x){
      var e=x.eventId&&(events||[]).filter(function(z){ return z.id===x.eventId; })[0], d=serieStopDate(x,events), t=(e&&e.trn)||{}, i=t.inscr||{};
      var fait=!!R[x.id], o={n:String(x.nom||"").slice(0,40),d:d,lieu:String((e&&e.lieu)||"").slice(0,80),fin:x.id===fin,fait:fait,pid:t.publieLe?(window.CURRENT_CLUB_ID||"")+"__"+e.id:"",ouvert:false,pod:{}};
      o.ouvert=!!(o.pid&&i.ouvert&&!fait&&(!d||d>=auj)&&!(i.limite&&i.limite<auj));
      // Paiement unique : le bouton attend le lendemain du stop précédent (jugé à l'affichage, la page est un instantané).
      if(s.pass) o.debut=serieStopDebutMs(s,(s.stops||[]).indexOf(x),events);
      if(fait) cls.forEach(function(c){
        var l=c.l.map(function(q){ var z=q.detail.filter(function(y){ return y.stop===x.id; })[0]; return z&&z.place>=1&&z.place<=3?{p:z.place,n:q.nom}:null; }).filter(Boolean).sort(function(a,b){ return a.p-b.p; });
        if(l.length) o.pod[c.g||"x"]=l.map(function(y){ return {p:y.p,n:String(y.n).slice(0,40)}; });
      });
      return o;
    });
    var joue=(s.stops||[]).some(function(x){ return x.id!==fin&&R[x.id]; });
    return {nom:String(s.nom||"3x3 Series").slice(0,60),niveau:String(s.niveau||""),saison:saison,recompense:String(s.recompense||"").slice(0,140),
      bareme:serieBareme(s.bareme),entree:parseInt(s.entreeMax,10)||0,finale:serieFinaleNb(s),stops:stops,
      partenaires:(typeof serieDispo==="function"&&serieDispo())?serieSponsors(s,events):[],
      cls:cls.map(function(c){
        var ok={}, Q={}, coupe=null;
        if(joue){
          var ql=serieQualif(s,c.g), dans=ql.filter(function(q){ return q.q; });
          ql.forEach(function(q){ if(q.q) ok[q.id]=1; Q[q.id]=q.total; });
          // Tant que la finale n'est pas jouée et que les places sont prises : ce qui manque pour rejoindre le dernier qualifié.
          if(!R[fin]&&dans.length&&dans.length>=serieFinaleNb(s)) coupe=Math.min.apply(null,dans.map(function(q){ return q.total; }));
        }
        return {g:c.g,l:c.l.slice(0,40).map(function(x){
          var o={r:x.rang,n:String(x.nom||"").slice(0,40),t:x.total,q:!!ok[x.id],m:coupe!==null&&!ok[x.id]?Math.max(1,coupe-(Q[x.id]||0)):0,d:[]};
          x.detail.forEach(function(y){
            var k=(s.stops||[]).findIndex(function(z){ return z.id===y.stop; });
            if(k>=0&&k<20&&(y.etat==="joue"||y.etat==="manque")) o.d.push({s:k,p:y.etat==="manque"?-1:(y.place||0),t:y.pts});
          });
          return o;
        }),marq:serieMarqueurs(s,c.g).slice(0,10)};
      })};
  });
}
function seriePagePublier(){
  if(window.GM_DEMO||!serieDispo()||!window.fbSetDoc) return Promise.resolve();
  var club=window.CURRENT_CLUB||{}, page={clubId:window.CURRENT_CLUB_ID,eventId:"series",type:"series3x3",titre:"3x3 Series",date:"",
    nom:club.name||"",logo:club.logo||null,couleur:club.couleur||null,couleur2:club.couleur2||null,
    series:seriePageDonnees(getSeries3(),getEvents(),gmJourIso()),majLe:Date.now()};
  return window.fbSetDoc(window.fbDoc(window.fbDb,"trn_pages",seriePagePid()),page);
}

// ── Page publique ─────────────────────────────────────────────────────
var SERIE_PAGE_CHOIX=0;
function seriePageHtml(p,choix){
  var l=(p&&p.series)||[]; if(!l.length) return '<div style="text-align:center;padding:30px 8px;font-weight:800;color:var(--txt)">Aucune 3x3 Series pour l\'instant.</div>';
  var s=l[choix]||l[0], h="", noms={F:"Filles",M:"Garçons",x:"","":"À préciser"};
  if(l.length>1) h+='<div style="display:flex;gap:8px;margin-bottom:12px;overflow-x:auto">'+l.map(function(x,i){ var on=x===s; return '<button type="button" data-sp="'+i+'" aria-pressed="'+on+'" style="flex:1 0 auto;padding:11px 16px;border-radius:12px;font-size:15px;font-weight:900;cursor:pointer;border:'+(on?"2.5px solid #E8670A":"1.5px solid var(--bdr)")+';background:'+(on?"color-mix(in srgb, #E8670A 14%, var(--card))":"var(--card)")+';color:var(--txt)" data-notr>'+authEsc(x.niveau||x.nom)+'</button>'; }).join("")+'</div>';
  var carte='background:var(--card);border:1px solid var(--bdr);border-radius:16px;padding:14px;margin-bottom:12px;color:var(--txt)';
  var proch=s.stops.filter(function(x){ return !x.fait; })[0];
  if(proch){
    h+='<div style="'+carte+';border:2px solid #E8670A"><div style="font-size:11px;font-weight:900;letter-spacing:.8px;text-transform:uppercase;color:#b85407">'+(proch.fin?"La finale":"Prochain stop")+'</div>'+
      '<div style="font-size:19px;font-weight:900;margin-top:3px" data-notr>'+authEsc(proch.n)+'</div><div style="font-size:13.5px;color:var(--txt2);margin-top:2px" data-noic>'+authEsc([proch.d?f3DateTxt(proch.d):"Date à venir",proch.lieu].filter(Boolean).join(" · "))+'</div>'+
      (proch.fin?'<div style="font-size:12.5px;margin-top:6px">Réservée aux '+(parseInt(s.finale,10)||8)+' premiers de chaque classement.</div>':'')+
      (proch.ouvert&&!(Number(proch.debut)>Date.now())?'<a href="'+authEsc(gmUrl("?trn="+encodeURIComponent(proch.pid)+"&inscrire=1"))+'" style="display:block;text-align:center;margin-top:12px;padding:13px;border-radius:12px;background:#E8670A;color:#fff;font-size:15px;font-weight:900;text-decoration:none">S\'inscrire</a>':Number(proch.debut)>Date.now()?'<div style="font-size:12.5px;font-weight:700;margin-top:8px">'+authEsc(trnOuvertureTxt({inscrDebutMs:proch.debut}))+'</div>':'<div style="font-size:12.5px;color:var(--mut);margin-top:8px">Les inscriptions ouvrent bientôt.</div>')+'</div>';
  }
  if(s.recompense) h+='<div style="'+carte+';font-size:13.5px">🎁 <span>Pour le premier :</span> <b data-notr>'+authEsc(s.recompense)+'</b></div>';
  s.cls.forEach(function(c,ic){
    h+='<div style="font-size:15px;font-weight:900;color:var(--txt);margin:6px 0"><span>Classement</span> '+(noms[c.g]!==undefined?noms[c.g]:"")+'</div><div style="'+carte+';padding:4px 12px">'+c.l.map(function(x,i){
      var coupure=s.finale&&i&&c.l[i-1].q&&!x.q;
      return (coupure?'<div style="border-top:2px dashed #E8670A;font-size:10.5px;font-weight:900;text-transform:uppercase;letter-spacing:.6px;color:#b85407;padding-top:2px">Qualification pour la finale</div>':'')+
        '<div role="button" tabindex="0" data-eq="'+ic+':'+i+'" style="cursor:pointer;display:flex;gap:10px;align-items:center;padding:8px 0;'+(i&&!coupure?"border-top:1px solid var(--bdr)":"")+'"><b style="flex:0 0 24px;text-align:center">'+(parseInt(x.r,10)||0)+'</b><span style="flex:1;min-width:0;font-weight:800;overflow-wrap:anywhere" data-notr>'+authEsc(x.n)+'</span>'+(x.m?'<span style="flex:0 0 auto;font-size:11.5px;font-weight:800;color:#b85407">'+authEsc(serieEcartTxt(x.m))+'</span>':'')+
        '<b data-notr>'+(parseInt(x.t,10)||0)+(x.t>1?' pts':' pt')+'</b><span aria-hidden="true" style="color:var(--mut)">›</span></div>';
    }).join("")+'</div>';
    if(c.marq&&c.marq.length) h+='<div style="font-size:15px;font-weight:900;color:var(--txt);margin:6px 0"><span>Meilleurs marqueurs</span> <span>'+(noms[c.g]!==undefined?noms[c.g]:"")+'</span></div>'+serieMarqueursHtml(c.marq);
  });
  if(!s.cls.length) h+='<div style="'+carte+';font-size:13.5px">Le classement commence après le premier stop.</div>';
  var faits=s.stops.filter(function(x){ return x.fait; }).reverse();
  if(faits.length) h+='<div style="font-size:15px;font-weight:900;color:var(--txt);margin:6px 0">Podiums</div>'+faits.map(function(x){
    return '<div style="'+carte+'"><div style="font-weight:900" data-notr>'+authEsc(x.n)+'</div>'+["F","M","x"].filter(function(g){ return x.pod&&x.pod[g]; }).map(function(g){
      return '<div style="margin-top:8px"><div style="font-size:11px;font-weight:900;text-transform:uppercase;color:var(--mut)">'+noms[g]+'</div>'+x.pod[g].map(function(y){ return '<div style="font-size:13.5px;font-weight:'+(y.p===1?900:700)+'" data-notr>'+({1:"🥇",2:"🥈",3:"🥉"}[y.p]||"")+' '+authEsc(y.n)+'</div>'; }).join("")+'</div>';
    }).join("")+'</div>';
  }).join("");
  h+='<div style="font-size:15px;font-weight:900;color:var(--txt);margin:6px 0">Tous les stops</div><div style="'+carte+';padding:4px 12px">'+s.stops.map(function(x,i){ return '<div style="display:flex;justify-content:space-between;gap:10px;padding:9px 0;'+(i?"border-top:1px solid var(--bdr)":"")+';font-size:13.5px"><b data-notr>'+authEsc(x.n)+(x.fin?" 🏆":"")+'</b><span data-noic>'+authEsc(x.d?f3DateTxt(x.d):"Date à venir")+'</span></div>'; }).join("")+'</div>';
  if(typeof serie3x3ReglesHtml==="function") h+=serie3x3ReglesHtml(s);
  // Aucun partenaire : rien. Un seul : en grand. Plusieurs : côte à côte.
  var sp=(s.partenaires||[]).filter(function(x){ return x&&(x.nom||x.logo); });
  if(sp.length) h+='<div style="font-size:15px;font-weight:900;color:var(--txt);margin:14px 0 6px;text-align:center">Merci à nos partenaires</div><div style="display:flex;flex-wrap:wrap;gap:10px;justify-content:center">'+sp.map(function(x){
    var logo=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/.test(x.logo||"")?x.logo:"";
    return '<div style="background:#fff;color:#14181f;border:1px solid var(--bdr);border-radius:14px;padding:10px;text-align:center;'+(sp.length===1?"width:100%":"flex:1 1 130px;max-width:48%")+'">'+(logo?'<img src="'+logo+'" alt="" style="max-width:100%;height:'+(sp.length===1?90:54)+'px;object-fit:contain;display:block;margin:0 auto">':'')+(x.nom?'<div style="font-size:13px;font-weight:800;margin-top:4px;overflow-wrap:anywhere" data-notr>'+authEsc(x.nom)+'</div>':'')+'</div>';
  }).join("")+'</div>';
  return h;
}
function seriePageRendre(el,p){
  el.innerHTML='<div style="position:relative;background:linear-gradient(135deg,#1b1410,#7a2f05 60%,#E8670A);color:#fff;text-align:center;padding:calc(18px + env(safe-area-inset-top,0px)) 18px 20px">'+
      '<div style="position:absolute;left:14px;top:calc(12px + env(safe-area-inset-top,0px));background:#fff;border-radius:10px;padding:2px">'+clubLogoHtml(38)+'</div>'+
      '<img src="img/series3x3.png" alt="3x3 Series" style="width:min(230px,60vw);height:auto;display:block;margin:0 auto"></div>'+
    '<div id="sp-corps" style="max-width:560px;margin:0 auto;padding:14px 16px 48px"></div>';
  var z=el.querySelector("#sp-corps");
  function peindre(){
    z.innerHTML=seriePageHtml(p,SERIE_PAGE_CHOIX);
    Array.prototype.forEach.call(z.querySelectorAll("[data-eq]"),function(r){
      var ouvrir=function(){ var k=r.getAttribute("data-eq").split(":"), l=(p&&p.series)||[]; serieFiche(l[SERIE_PAGE_CHOIX]||l[0],+k[0],+k[1]); };
      r.addEventListener("click",ouvrir);
      r.addEventListener("keydown",function(e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); ouvrir(); } });
    });
    Array.prototype.forEach.call(z.querySelectorAll("button[data-sp]"),function(b){ b.addEventListener("click",function(){ SERIE_PAGE_CHOIX=parseInt(b.getAttribute("data-sp"),10)||0; peindre(); }); });
  }
  peindre();
}

// ── Staff : partager le lien ──────────────────────────────────────────
function seriePagePartager(){
  var go=function(){
    var url=seriePageLien(), s=gmSheet("Page en ligne 3x3 Series");
    var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.5;margin-bottom:10px";
    t.textContent="Un seul lien qui ne change jamais : classement, prochain stop, inscription, podiums et règlement. À mettre sur l'affiche et sur les réseaux.";
    var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
    var box=document.createElement("div"); box.setAttribute("data-notr",""); box.style.cssText="background:var(--card);border:1.5px dashed var(--bdr);border-radius:var(--rs);padding:12px;font-size:12px;word-break:break-all;color:var(--txt);font-family:monospace"; box.textContent=url;
    s.body.appendChild(t); s.body.appendChild(qr); s.body.appendChild(box);
    if(typeof QRCode!=="undefined"){ try{ new QRCode(qr,{text:url,width:200,height:200,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(e){ qr.style.display="none"; } } else qr.style.display="none";
    var r=gmRow(s.body);
    r.appendChild(gmBtn("WhatsApp","primary",function(){ gmWhatsApp("3x3 Series : "+url); }));
    r.appendChild(gmBtn("Copier le lien","soft",function(){ if(typeof copyToClipboard==="function") copyToClipboard(url); }));
  };
  seriePagePublier().then(function(){ return typeof gmLienCourtPret==="function"?gmLienCourtPret([seriePageLienBrut()]):null; }).then(go,function(){ askAlert("Publication impossible. Vérifiez la connexion et réessayez."); });
}

// ── Fiche d'une équipe (page en ligne et classement du club), avec son image à partager ──
// Comme la page : le nom de l'équipe seulement, jamais de joueur.
function serieEcartTxt(n){ n=parseInt(n,10)||0; return gmT(n>1?"À {n} pts du top 8":"À {n} pt du top 8").replace("{n}",n); }
function seriePts(n){ return n>1?"points":"point"; }
function serieFicheLignes(s,q){
  return (q.d||[]).map(function(y){
    var st=s.stops[y.s]||{};
    return {nom:st.n||"",date:st.d?f3DateTxt(st.d):"",place:y.p<0?gmT("Absente"):y.p===1?gmT("1er"):y.p>1?gmT("{n}e").replace("{n}",y.p):gmT("Participation"),rang:y.p,pts:parseInt(y.t,10)||0};
  });
}
function serieFicheRang(r){ return r===1?gmT("1er"):gmT("{n}e").replace("{n}",parseInt(r,10)||0); }
// Sous-titre : « Garçons · U18 · 2026-2027 ».
function serieFicheSous(s,c){ return [c.g==="F"?gmT("Filles"):c.g==="M"?gmT("Garçons"):"",s.niveau,s.saison].filter(Boolean).join(" · "); }
function serieFicheFinale(s,q){ return !s.finale?"":q.q?gmT("Dans le top 8 : qualifiée pour la finale"):q.m?serieEcartTxt(q.m):""; }
function serieFiche(s,ic,i){
  var c=s&&s.cls[ic], q=c&&c.l[i]; if(!q) return;
  var f=gmSheet(q.n), h=f.body, fin=serieFicheFinale(s,q);
  var t=document.createElement("div"); t.style.cssText="font-size:13px;color:var(--txt2);margin-bottom:10px";
  t.innerHTML='<div data-notr>'+authEsc(serieFicheSous(s,c))+'</div><div style="font-size:22px;font-weight:900;color:var(--txt);margin-top:4px" data-notr>'+authEsc(serieFicheRang(q.r))+' · '+(parseInt(q.t,10)||0)+' '+seriePts(q.t)+'</div>'+
    (fin?'<div style="font-weight:800;margin-top:2px;color:'+(q.q?"var(--grn)":"#b85407")+'">'+authEsc(fin)+'</div>':'');
  h.appendChild(t);
  var l=document.createElement("div"); l.id="serie-fiche";
  l.innerHTML=serieFicheLignes(s,q).map(function(x){
    return '<div style="display:flex;gap:10px;align-items:center;padding:9px 0;border-top:1px solid var(--bdr);color:var(--txt)"><span style="flex:1;min-width:0"><b data-notr>'+authEsc(x.nom)+'</b><span style="display:block;font-size:12px;color:var(--mut)" data-notr>'+authEsc(x.date)+'</span></span>'+
      '<span style="font-weight:800;font-size:13px">'+authEsc(x.place)+'</span><b style="flex:0 0 52px;text-align:right" data-notr>+'+x.pts+'</b></div>';
  }).join("")||'<div style="font-size:13px;color:var(--mut)">Pas encore de stop joué.</div>';
  h.appendChild(l);
  gmRow(h).appendChild(gmBtn("Image à partager","primary",function(){ serieFicheImage(s,c,q); }));
}
function serieFicheDessiner(cv,s,c,q,logo){
  var W=1080, H=1350; cv.width=W; cv.height=H; var C=cv.getContext("2d");
  var g=C.createLinearGradient(0,0,W,H); g.addColorStop(0,"#1b1410"); g.addColorStop(.55,"#7a2f05"); g.addColorStop(1,"#E8670A"); C.fillStyle=g; C.fillRect(0,0,W,H);
  var police='"Barlow Condensed","Arial Narrow",Arial,sans-serif';
  function txt(t,x,y,taille,coul,al,max){ C.fillStyle=coul||"#fff"; C.textAlign=al||"center"; var z=taille; C.font="800 "+z+"px "+police; while(max&&z>18&&C.measureText(t).width>max){ z-=2; C.font="800 "+z+"px "+police; } C.fillText(t,x,y); }
  var y=50;
  if(logo&&logo.width){ var h=240, w=logo.width*h/logo.height; C.drawImage(logo,(W-w)/2,y,w,h); y+=h+100; } else { y+=90; txt("3x3 Series",W/2,y,90); y+=90; }
  txt(String(q.n).toUpperCase(),W/2,y,110,"#fff","center",W-80); y+=52;
  txt(serieFicheSous(s,c),W/2,y,38,"#FFD7B0","center",W-80); y+=150;
  txt(serieFicheRang(q.r),W*0.3,y,130,q.r===1?"#F5C542":q.r===2?"#D9DDE6":q.r===3?"#D99A6C":"#fff");
  txt(String(q.t),W*0.7,y,130); y+=46;
  txt(gmT("au classement"),W*0.3,y,32,"rgba(255,255,255,.75)"); txt(seriePts(q.t),W*0.7,y,32,"rgba(255,255,255,.75)"); y+=70;
  var fin=serieFicheFinale(s,q); if(fin){ txt(fin,W/2,y,40,"#fff","center",W-80); y+=30; }
  // Les derniers stops joués (6 au plus, pour tenir dans l'image).
  serieFicheLignes(s,q).slice(-6).forEach(function(x){
    y+=20; C.fillStyle="rgba(255,255,255,.12)"; C.fillRect(60,y,W-120,76);
    txt(x.nom,90,y+51,38,"#fff","left",430); txt(x.place,W-260,y+51,38,"#FFD7B0","right",300); txt("+"+x.pts,W-90,y+51,42,"#fff","right"); y+=76;
  });
}
function serieFicheImage(s,c,q){
  var f=gmSheet("Image à partager"), cv=document.createElement("canvas"); cv.id="serie-image"; cv.style.cssText="width:100%;height:auto;border-radius:12px;display:block"; f.body.appendChild(cv);
  var nom="3x3-series-"+(serieNomCle(q.n)||"equipe")+".png", img=new Image();
  var peindre=function(){ serieFicheDessiner(cv,s,c,q,img.width?img:null); serieImageBoutons(f.body,cv,nom); };
  img.onload=peindre; img.onerror=peindre; img.src="img/series3x3.png";
}
function serieImageBoutons(body,cv,nom){
  var r=gmRow(body);
  cv.toBlob(function(b){ if(!b) return; var fic; try{ fic=new File([b],nom,{type:"image/png"}); }catch(e){}
    if(fic&&navigator.share&&navigator.canShare&&navigator.canShare({files:[fic]})) r.appendChild(gmBtn("Partager","primary",function(){ navigator.share({files:[fic]}).catch(function(){}); }));
    r.appendChild(gmBtn("Télécharger","soft",function(){ var a=document.createElement("a"), u=URL.createObjectURL(b); a.href=u; a.download=nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); },4000); }));
  },"image/png");
}

// ── Image après un stop (podium et classement), à partager ────────────
function serieImageDessiner(cv,serie,stop,logo,partenaires){
  var W=1080, H=1350; cv.width=W; cv.height=H; var C=cv.getContext("2d");
  var g=C.createLinearGradient(0,0,W,H); g.addColorStop(0,"#1b1410"); g.addColorStop(.55,"#7a2f05"); g.addColorStop(1,"#E8670A"); C.fillStyle=g; C.fillRect(0,0,W,H);
  var police='"Barlow Condensed","Arial Narrow",Arial,sans-serif';
  function txt(t,x,y,taille,coul,al,max){ C.fillStyle=coul||"#fff"; C.textAlign=al||"center"; var s=taille; C.font="800 "+s+"px "+police; while(max&&s>18&&C.measureText(t).width>max){ s-=2; C.font="800 "+s+"px "+police; } C.fillText(t,x,y); }
  var y=40;
  if(logo&&logo.width){ var h=230, w=logo.width*h/logo.height; C.drawImage(logo,(W-w)/2,y,w,h); y+=h+70; } else { y+=90; txt("3x3 Series",W/2,y,90); y+=60; }
  txt([stop.n,serie.niveau].filter(Boolean).join(" · ").toUpperCase(),W/2,y,64,"#fff","center",W-80); y+=46;
  txt([stop.d?f3DateTxt(stop.d):"",stop.lieu].filter(Boolean).join(" · "),W/2,y,32,"rgba(255,255,255,.85)","center",W-80); y+=30;
  var genres=["F","M","x"].filter(function(k){ return stop.pod&&stop.pod[k]; }), n=Math.max(1,genres.length), col=(W-60)/n;
  var noms={F:"FILLES",M:"GARÇONS",x:"PODIUM"}, coul={1:"#F5C542",2:"#D9DDE6",3:"#D99A6C"};
  genres.forEach(function(k,i){
    var cx=30+col*i+col/2, yy=y+50; txt(noms[k],cx,yy,40,"#FFD7B0");
    stop.pod[k].slice(0,3).forEach(function(q){ yy+=78; C.fillStyle="rgba(255,255,255,.12)"; C.fillRect(30+col*i+10,yy-52,col-20,68); txt(String(q.p),30+col*i+44,yy,42,coul[q.p]||"#fff"); txt(q.n,30+col*i+72,yy,40,"#fff","left",col-100); });
  });
  y+=50+78*3+80;
  txt("CLASSEMENT GÉNÉRAL",W/2,y,40,"#FFD7B0"); y+=16;
  var cls=serie.cls.filter(function(c){ return c.g==="F"||c.g==="M"||serie.cls.length===1; }), m=Math.max(1,cls.length), lc=(W-60)/m;
  cls.forEach(function(c,i){
    var x0=30+lc*i, yy=y+40; if(m>1){ txt(noms[c.g]||"",x0+lc/2,yy,30,"rgba(255,255,255,.75)"); yy+=10; }
    c.l.slice(0,8).forEach(function(q){ yy+=44; txt(q.r+".",x0+50,yy,32,"#fff","right"); txt(q.n,x0+62,yy,32,"#fff","left",lc-180); txt(q.t+" pts",x0+lc-18,yy,32,"#FFD7B0","right"); });
  });
  // Bande des partenaires en bas : un seul au centre, plusieurs côte à côte.
  var sp=(partenaires||[]).slice(0,6); if(!sp.length) return;
  C.fillStyle="#fff"; C.fillRect(0,H-124,W,124); txt("Merci à nos partenaires",W/2,H-94,28,"#7a2f05");
  var pas=sp.length===1?420:(W-40)/sp.length, x=(W-pas*sp.length)/2;
  sp.forEach(function(p){
    var cx=x+pas/2; x+=pas;
    if(p.img&&p.img.width){ var k=Math.min((pas-20)/p.img.width,70/p.img.height), w=p.img.width*k, h2=p.img.height*k; C.drawImage(p.img,cx-w/2,H-80+(70-h2)/2,w,h2); }
    else txt(p.nom,cx,H-34,34,"#14181f","center",pas-20);
  });
}
function serieImage(serieId,stopId){
  var s=serieDe(serieId); if(!s) return;
  var d=seriePageDonnees([s],getEvents(),gmJourIso())[0]; if(!d) return;
  var i=serieRangStop(s,stopId), stop=d.stops[i]; if(!stop||!stop.fait) return askAlert("Validez d'abord les résultats de ce stop.");
  var f=gmSheet("Image à partager"), cv=document.createElement("canvas"); cv.id="serie-image"; cv.style.cssText="width:100%;height:auto;border-radius:12px;display:block"; f.body.appendChild(cv);
  var nom="3x3-series-"+String(stop.n).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^A-Za-z0-9]+/g,"-").toLowerCase()+".png";
  var img=new Image();
  var sp=serieDispo()?serieSponsors(s,getEvents(),stopId):[];
  var finir=function(){
    Promise.all(sp.map(function(p){ return new Promise(function(ok){ if(!p.logo) return ok(); var im=new Image(); im.onload=function(){ p.img=im; ok(); }; im.onerror=function(){ ok(); }; im.src=p.logo; }); })).then(peindre);
  };
  var peindre=function(){
    serieImageDessiner(cv,d,stop,img.width?img:null,sp);
    var r=gmRow(f.body);
    cv.toBlob(function(b){ if(!b) return; var fic; try{ fic=new File([b],nom,{type:"image/png"}); }catch(e){}
      if(fic&&navigator.share&&navigator.canShare&&navigator.canShare({files:[fic]})) r.appendChild(gmBtn("Partager","primary",function(){ navigator.share({files:[fic]}).catch(function(){}); }));
      r.appendChild(gmBtn("Télécharger","soft",function(){ var a=document.createElement("a"), u=URL.createObjectURL(b); a.href=u; a.download=nom; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); },4000); }));
    },"image/png");
  };
  img.onload=finir; img.onerror=finir; img.src="img/series3x3.png";
}

// ── Staff : fiche depuis le classement du club ──
function serieFicheClub(serieId,equipeId){
  var s=serieDe(serieId); if(!s) return;
  var d=seriePageDonnees([s],getEvents(),gmJourIso())[0]; if(!d) return;
  serieClassements(s).some(function(c,ic){
    var i=c.l.findIndex(function(x){ return x.id===equipeId; });
    if(i<0) return false;
    serieFiche(d,ic,i); return true;
  });
}

// ── Staff : relancer les équipes pour le prochain stop (messages préremplis, rien ne part tout seul) ──
function serieRelancer(serieId,stopId){
  var s=serieDe(serieId); if(!s) return;
  var st=(s.stops||[])[serieRangStop(s,stopId)]; if(!st) return;
  var e=getEvents().filter(function(x){ return x.id===st.eventId; })[0]; if(!e) return askAlert("Créez d'abord le tournoi de ce stop.");
  // Sans inscriptions ouvertes, il n'y a pas de lien à envoyer : la fenêtre du lien propose de les ouvrir.
  if(!trnCfg(e).inscr.ouvert) return trnLienInscription(e.id,function(){ serieRelancer(serieId,stopId); });
  var demandes=window.GM_DEMO?Promise.resolve([]):trnDemandesEquipes(e.id);
  var lien=typeof gmLienCourtPret==="function"?gmLienCourtPret(["https://generalmanagerapp.fr/?trn="+encodeURIComponent(trnPageId(e.id))+"&inscrire=1"]):Promise.resolve();
  Promise.all([demandes,lien.catch(function(){})]).then(function(r){
    var l=serieARelancer(s,stopId,getEvents(),trnCfg(e).equipes.concat(r[0])), url=trnLienInscrire(e.id), d=serieStopDate(st,getEvents());
    var f=gmSheet("Relancer les équipes");
    var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.5;margin-bottom:6px";
    t.textContent=l.length?"Ces équipes sont déjà venues et ne sont pas encore inscrites. Le message est prêt, vous n'avez qu'à l'envoyer.":"Toutes les équipes déjà venues sont inscrites à ce stop.";
    f.body.appendChild(t);
    l.forEach(function(q){
      var quand=[d?f3DateTxt(d):"",e.lieu||""].filter(Boolean).join(", ");
      var msg="Bonjour"+(q.contact?" "+q.contact:"")+" ! "+(q.finale?"Bravo, "+q.nom+" est qualifiée pour la finale des 3x3 Series":q.nom+" a joué les 3x3 Series : le prochain stop arrive")+
        " ("+[st.nom,quand].filter(Boolean).join(" : ")+"). Inscription : "+url;
      var row=document.createElement("div"); row.className="serie-relance"; row.style.cssText="display:flex;gap:10px;align-items:center;padding:8px 0;border-top:1px solid var(--bdr)";
      row.innerHTML='<span style="flex:1;min-width:0"><b style="color:var(--txt);overflow-wrap:anywhere" data-notr>'+authEsc(q.nom)+'</b><span style="display:block;font-size:12px;color:var(--mut)">'+(q.genre==="F"?"Filles":q.genre==="M"?"Garçons":"")+(q.tel?'':' · <span>Pas de numéro</span>')+'</span></span>';
      row.appendChild(q.tel?gmBtn("WhatsApp","primary",function(){ gmWhatsApp(msg,q.tel); }):gmBtn("Copier","soft",function(){ copyToClipboard(msg); }));
      f.body.appendChild(row);
    });
  },function(){ askAlert("Impossible de lire les demandes reçues. Vérifiez la connexion et réessayez."); });
}
