/* ===== 14yb-tournoi-sponsors.js — Partenaires et logos sur le grand écran d'un tournoi (1.95.0) =====
   Réglages : e.trn.sponsors = {on, duree (5-20 s par partenaire), clubs (logos des équipes sur l'écran de fin de match),
   items:[{id, nom, logo (data:image réduite), t:[terrains]}]} (t vide = tous les terrains).
   Aucun partenaire = affichage classique. Un seul = bandeau fixe en bas + lui seul à la fin d'un match ; plusieurs = bandeau
   qui défile + rotation à la fin d'un match. Publié dans trn_pages.sponsors (trnSponsorsPub) ; la page publique revalide tout
   (images data: png/jpeg/webp seulement, jamais de lien externe).
   Logo d'équipe (facultatif, importé par le staff, retirable) : q.logo, publié avec l'équipe. */
var TRN_LOGO_RE=/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+\/=]+$/;
var TRN_SP_LOGO_MAX=60000, TRN_SP_TOTAL_MAX=380000, TRN_EQ_LOGO_MAX=10000, TRN_EQ_LOGOS_TOTAL=250000, TRN_SP_MAX=12;
function trnLogoNet(d,max){ d=String(d||""); return (d.length<=max&&TRN_LOGO_RE.test(d))?d:""; }
function trnSponsorsNet(s){
  s=s||{};
  var tot=0, ids={};
  var items=(Array.isArray(s.items)?s.items:[]).slice(0,TRN_SP_MAX).map(function(x,i){
    x=x||{};
    var id=String(x.id||("s"+i)).replace(/[^A-Za-z0-9_-]/g,"").slice(0,20)||("s"+i); while(ids[id]) id+="x"; ids[id]=1;
    var logo=trnLogoNet(x.logo,TRN_SP_LOGO_MAX); if(logo&&tot+logo.length>TRN_SP_TOTAL_MAX) logo=""; tot+=logo.length;
    var t=[]; (Array.isArray(x.t)?x.t:[]).forEach(function(n){ n=parseInt(n,10); if(n>=1&&n<=12&&t.indexOf(n)<0) t.push(n); });
    return {id:id,nom:String(x.nom||"").trim().slice(0,40),logo:logo,t:t.sort(function(a,b){ return a-b; })};
  }).filter(function(x){ return x.nom||x.logo; });
  return {on:s.on===true,duree:Math.max(5,Math.min(20,parseInt(s.duree,10)||8)),clubs:s.clubs===true,items:items};
}
// Ce qui est publié : rien si désactivé ou sans partenaire (la page reste classique).
function trnSponsorsPub(s){
  s=trnSponsorsNet(s); if(!s.on||!s.items.length) return null;
  return {duree:s.duree,clubs:s.clubs,items:s.items.map(function(x){ return {nom:x.nom,logo:x.logo,t:x.t}; })};
}
// Logo d'équipe publié seulement s'il est valide et petit.
function trnEquipeLogoNet(d){ return trnLogoNet(d,TRN_EQ_LOGO_MAX); }
function trnEquipeLogosPub(equipes){
  var tot=0, out={};
  (equipes||[]).forEach(function(q){ var l=trnEquipeLogoNet(q&&q.logo); if(l&&tot+l.length<=TRN_EQ_LOGOS_TOTAL){ out[q.id]=l; tot+=l.length; } });
  return out;
}
// Image → petit JPEG (fond blanc) ≤ max caractères ; renvoie une promesse de data URL.
function trnLogoReduire(src,maxPx,max){
  return new Promise(function(ok,ko){
    var url=null, img=new Image();
    img.onload=function(){
      var r=Math.min(1,maxPx/Math.max(img.width,img.height)), w=Math.max(1,Math.round(img.width*r)), h=Math.max(1,Math.round(img.height*r));
      var c=document.createElement("canvas"); c.width=w; c.height=h;
      var g=c.getContext("2d"); g.fillStyle="#fff"; g.fillRect(0,0,w,h); g.drawImage(img,0,0,w,h);
      if(url) URL.revokeObjectURL(url);
      var q=0.85, d=c.toDataURL("image/jpeg",q);
      while(d.length>max&&q>0.3){ q-=0.1; d=c.toDataURL("image/jpeg",q); }
      if(d.length>max) return ko(new Error("trop"));
      ok(d);
    };
    img.onerror=function(){ if(url) URL.revokeObjectURL(url); ko(new Error("image")); };
    if(typeof src==="string") img.src=src; else { url=URL.createObjectURL(src); img.src=url; }
  });
}
function trnLogoChoisir(maxPx,max){
  return new Promise(function(ok,ko){
    var i=document.createElement("input"); i.type="file"; i.accept="image/png,image/jpeg,image/webp";
    i.addEventListener("change",function(){ var f=i.files&&i.files[0]; if(!f) return ko(new Error("annule")); if(f.size>6000000) return ko(new Error("gros")); trnLogoReduire(f,maxPx,max).then(ok,ko); });
    i.click();
  });
}
// ── Réglages (onglet Journée et format) : renvoie {lire()} ──
function trnSponsorsEditeur(zone,c){
  var cur=trnSponsorsNet(c.sponsors), items=cur.items.slice();
  function lab(txt){ var d=document.createElement("div"); d.className="form-label"; d.textContent=txt; return d; }
  function coche(txt,val){ var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;color:var(--txt);margin:4px 0 8px;cursor:pointer"; var x=document.createElement("input"); x.type="checkbox"; x.checked=!!val; x.style.cssText="width:18px;height:18px"; l.appendChild(x); l.appendChild(document.createTextNode(txt)); zone.appendChild(l); return x; }
  var cbOn=coche("Afficher les partenaires sur le grand écran",cur.on);
  var corps=document.createElement("div"); zone.appendChild(corps);
  var dur=document.createElement("input"); dur.type="number"; dur.min=5; dur.max=20; dur.className="form-input"; dur.value=cur.duree; dur.style.maxWidth="140px";
  var gd=document.createElement("div"); gd.className="form-group"; gd.appendChild(lab("Durée d'affichage de chaque partenaire à la fin d'un match (secondes, 5 à 20)")); gd.appendChild(dur); corps.appendChild(gd);
  var cbC=document.createElement("input"); cbC.type="checkbox"; cbC.checked=cur.clubs; cbC.style.cssText="width:18px;height:18px";
  var lc=document.createElement("label"); lc.style.cssText="display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;color:var(--txt);margin:4px 0 8px;cursor:pointer"; lc.appendChild(cbC); lc.appendChild(document.createTextNode("Montrer les logos des équipes (si elles en ont un) à la fin d'un match")); corps.appendChild(lc);
  var liste=document.createElement("div"); corps.appendChild(liste);
  function peindre(){
    liste.innerHTML="";
    if(!items.length){ var v=document.createElement("div"); v.style.cssText="font-size:12px;color:var(--mut);margin:4px 0 8px"; v.textContent="Aucun partenaire : le grand écran reste classique."; liste.appendChild(v); }
    items.forEach(function(x,i){
      var r=document.createElement("div"); r.style.cssText="display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;margin-bottom:6px;border-radius:10px;border:1px solid var(--bdr);background:var(--card)";
      if(x.logo){ var im=document.createElement("img"); im.src=x.logo; im.alt=""; im.style.cssText="width:36px;height:36px;object-fit:contain;background:#fff;border-radius:6px;border:1px solid var(--bdr)"; r.appendChild(im); }
      var n=document.createElement("div"); n.style.cssText="flex:1;min-width:100px;font-size:13px;font-weight:800;color:var(--txt)"; n.textContent=x.nom||"(logo seul)"; n.setAttribute("data-notr",""); r.appendChild(n);
      var t=document.createElement("input"); t.className="form-input"; t.style.cssText="width:120px;padding:6px 8px;font-size:12px"; t.placeholder="Tous les terrains"; t.value=x.t.join(","); t.maxLength=30; t.title="Terrains (ex. 1,2). Vide : tous les terrains.";
      t.addEventListener("input",function(){ x.t=String(t.value||"").split(/[ ,;]+/).map(function(k){ return parseInt(k,10); }).filter(function(k){ return k>=1&&k<=12; }); });
      r.appendChild(t);
      r.appendChild(gmBtn("Retirer","danger",function(){ items.splice(i,1); peindre(); }));
      liste.appendChild(r);
    });
    if(items.length<TRN_SP_MAX){
      // depuis le carnet de sponsors du club
      var carnet=(typeof getSponsors==="function"?getSponsors():[]).filter(function(s){ return s&&s.nom&&!items.some(function(x){ return x.nom===s.nom; }); });
      if(carnet.length){
        var sel=document.createElement("select"); sel.className="form-input"; sel.style.cssText="max-width:260px;margin-right:6px";
        var o0=document.createElement("option"); o0.value=""; o0.textContent="Ajouter un sponsor de mon carnet…"; sel.appendChild(o0);
        carnet.forEach(function(s,k){ var o=document.createElement("option"); o.value=String(k); o.textContent=s.nom; sel.appendChild(o); });
        sel.addEventListener("change",function(){
          var s=carnet[parseInt(sel.value,10)]; if(!s) return;
          var nv={id:"s"+Date.now().toString(36),nom:String(s.nom).slice(0,40),logo:"",t:[]};
          (s.logo?trnLogoReduire(String(s.logo),240,TRN_SP_LOGO_MAX).catch(function(){ return ""; }):Promise.resolve("")).then(function(l){ nv.logo=l; items.push(nv); peindre(); });
        });
        liste.appendChild(sel);
      }
      var bm=gmBtn("+ Partenaire (nom et logo)","soft",function(){
        var s=gmSheet("Ajouter un partenaire"), nom=document.createElement("input"); nom.className="form-input"; nom.maxLength=40; nom.placeholder="Nom";
        var g=document.createElement("div"); g.className="form-group"; g.appendChild(lab("Nom")); g.appendChild(nom); s.body.appendChild(g);
        var logo="", ap=document.createElement("div"); ap.style.cssText="font-size:12px;color:var(--mut);margin:4px 0 8px"; ap.textContent="Logo : facultatif (sans logo, le nom s'affiche).";
        s.body.appendChild(ap);
        s.body.appendChild(gmBtn("Choisir un logo","soft",function(){
          trnLogoChoisir(240,TRN_SP_LOGO_MAX).then(function(d){ logo=d; ap.textContent="Logo prêt."; }).catch(function(e){ if(e&&e.message!=="annule") askAlert("Logo trop lourd ou illisible : essayez une autre image."); });
        }));
        gmRow(s.body).appendChild(gmBtn("Ajouter","primary",function(){
          var nm=String(nom.value||"").trim().slice(0,40); if(!nm&&!logo) return askAlert("Donnez un nom ou un logo.");
          items.push({id:"s"+Date.now().toString(36),nom:nm,logo:logo,t:[]}); s.modal.remove(); peindre();
        }));
      });
      liste.appendChild(bm);
    }
  }
  peindre();
  function maj(){ corps.style.display=cbOn.checked?"":"none"; } cbOn.addEventListener("change",maj); maj();
  return { lire:function(){ return trnSponsorsNet({on:cbOn.checked,duree:dur.value,clubs:cbC.checked,items:items}); } };
}
// ── Logo d'une équipe (onglet Équipes) : import facultatif, retirable par le staff ──
function trnEquipeLogo(eid,qid,apres){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  trnLogoChoisir(96,TRN_EQ_LOGO_MAX).then(function(d){
    var e2=getEvents().find(function(x){ return x.id===eid; });
    trnSauver(eid,{equipes:trnCfg(e2).equipes.map(function(q){ return q.id===qid?Object.assign({},q,{logo:d}):q; })});
    showToast("Logo ajouté"); if(typeof apres==="function") apres();
  }).catch(function(err){ if(err&&err.message!=="annule") askAlert("Logo trop lourd ou illisible : essayez une image plus simple."); });
}
function trnEquipeLogoRetirer(eid,qid,apres){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  trnSauver(eid,{equipes:trnCfg(e).equipes.map(function(q){ if(q.id!==qid) return q; var o=Object.assign({},q); delete o.logo; return o; })});
  showToast("Logo retiré"); if(typeof apres==="function") apres();
}
