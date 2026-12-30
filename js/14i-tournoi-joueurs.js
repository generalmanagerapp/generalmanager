// ══════════════════════════════════════════════════════════════
// TOURNOI — JOUEURS DES ÉQUIPES (numéro + prénom)
// • Équipe inscrite par le lien : le responsable saisit ses joueurs et reçoit
//   un code « Mon équipe » (trn_equipes/{CODE}) pour les modifier jusqu'au
//   premier match (verrou posé par l'écran Jour J).
// • Équipes du club : joueurs repris des effectifs (numéro de maillot).
// • Le staff peut tout modifier (onglet Équipes).
// Stocké sur e.trn.equipes[].joueurs = [{n:"7", p:"Lina"}], publié sur
// trn_pages (numéro + prénom seulement, jamais le nom de famille).
// ══════════════════════════════════════════════════════════════
var TRN_JOUEURS_MAX=15;
var TRN_EQUIPE_URL="https://generalmanagerapp.fr/?trnequipe=";
// a = année de naissance (4 chiffres), seulement si le tournoi la demande ; jamais publiée sur trn_pages.
function trnJoueursNet(l){
  return (l||[]).map(function(j){ var o={n:String((j&&j.n)||"").replace(/[^0-9]/g,"").slice(0,3), p:String((j&&j.p)||"").trim().slice(0,20)}, a=String((j&&j.a)||"").replace(/[^0-9]/g,"").slice(0,4); if(a) o.a=a; return o; })
    .filter(function(j){ return j.n||j.p; }).slice(0,TRN_JOUEURS_MAX);
}
// Numéro de licence FFBB (l) et/ou profil FIBA (f) d'un joueur, si le tournoi les demande (3x3). Donnée du staff : gardée
// seulement dans la demande (trn_inscriptions) et dans trn_equipes, JAMAIS dans l'événement ni sur la page publique.
function trnLicNet(v){ return String(v||"").toUpperCase().replace(/[^A-Z0-9]/g,"").slice(0,12); }
function trnFibaNet(v){ return String(v||"").replace(/[<>"'\s]+/g," ").trim().slice(0,100); }
function trnLicOk(v){ return /^(?=.*[0-9])[A-Z0-9]{6,12}$/.test(trnLicNet(v)); }
function trnFibaOk(v){ return trnFibaNet(v).length>=3; }
function trnIdsNet(l){
  return (l||[]).map(function(j){ j=j||{}; var o=trnJoueursNet([j])[0]; if(!o) return null; var a=trnLicNet(j.l), f=trnFibaNet(j.f); if(a) o.l=a; if(f) o.f=f;
    // Nom de famille et accord photo (effectif 3x3 Series) : staff seul, comme la licence.
    var nf=String(j.nf||"").replace(/[<>"]/g,"").trim().slice(0,30); if(nf) o.nf=nf; if(typeof j.im==="boolean") o.im=j.im; return o; }).filter(Boolean).slice(0,TRN_JOUEURS_MAX);
}
function trnIdsVerif(l){
  var js=trnIdsNet(l).filter(function(j){ return j.p; });
  for(var i=0;i<js.length;i++){
    if(js[i].l&&!trnLicOk(js[i].l)) return "Numéro de licence de "+js[i].p+" à vérifier (6 à 12 lettres et chiffres).";
    if(!js[i].l&&!trnFibaOk(js[i].f)) return "Indiquez le numéro de licence FFBB ou le profil FIBA de "+js[i].p+".";
  }
  return "";
}
function trnIdsHtml(l){
  return '<div data-notr>'+l.map(function(j){ var lien=/^https?:\/\/([a-z0-9-]+\.)*fiba3x3\.(com|basketball)\//i.test(j.f||"");
    return '<div><b>'+authEsc((j.n?j.n+" ":"")+j.p+(j.nf?" "+j.nf:""))+(j.a&&j.nf?" · "+authEsc(j.a):"")+'</b> '+authEsc(j.l||"")+(j.f?(j.l?" · ":"")+(lien?'<a target="_blank" rel="noopener" style="color:var(--dkg);font-weight:700" href="'+authEsc(gmUrl(j.f))+'">FIBA 3x3</a>':authEsc(j.f)):"")+(j.l||j.f?"":'<span style="color:var(--red)">?</span>')+(j.im===false?' · <span style="color:var(--red)">📷 ✕</span>':"")+'</div>'; }).join("")+'</div>';
}
// Joueurs modifiés par le staff (numéro, prénom) : les licences et profils déjà reçus sont gardés (même prénom, sinon même numéro).
function trnIdsGarder(nouveaux,anciens){
  var a=trnIdsNet(anciens).filter(function(j){ return j.l||j.f||j.nf; }), cle=function(p){ return String(p||"").trim().toLowerCase(); };
  return trnIdsNet(nouveaux).map(function(j){
    if(j.l||j.f) return j;
    var i=a.findIndex(function(x){ return cle(x.p)===cle(j.p); }); if(i<0) i=a.findIndex(function(x){ return x.n&&x.n===j.n&&!x.p; }); if(i<0) return j;
    var x=a.splice(i,1)[0], o=Object.assign({},j); if(x.l) o.l=x.l; if(x.f) o.f=x.f; if(x.nf) o.nf=x.nf; if(typeof x.im==="boolean") o.im=x.im; return o;
  });
}
// Niveau d'une catégorie d'équipe (« U11 F », « Baby », « Seniors M »), même échelle que EVT_CAT_NIV (js/14b) ; null = inconnu.
function trnCatNiv(cat){
  var c=String(cat||""), m=c.match(/U\s?(\d{1,2})/i), N=(typeof EVT_CAT_NIV!=="undefined")?EVT_CAT_NIV:{};
  if(m) return N["U"+m[1]]!=null?N["U"+m[1]]:null;
  if(/micro/i.test(c)) return 0;
  if(/baby|mini/i.test(c)) return 1;
  if(/senior/i.test(c)) return 7;
  return null;
}
// Année de naissance d'un joueur pour la catégorie de son équipe : "" si elle va, sinon le message.
// Un joueur plus jeune d'une catégorie passe (surclassement) ; plus âgé que la catégorie, non.
function trnAnneeVerif(j,cat){
  var a=parseInt((j&&j.a)||"",10), y=new Date().getFullYear(), nom=(j&&j.p)||"un joueur";
  if(!(a>=y-100&&a<=y-2)) return "Année de naissance de "+nom+" manquante ou impossible.";
  var nc=trnCatNiv(cat); if(nc==null||typeof categorieFromNaissance!=="function"||typeof EVT_CAT_NIV==="undefined") return "";
  var ca=categorieFromNaissance(a+"-06-15"), na=EVT_CAT_NIV[ca];
  if(na==null) return "";
  if(na>nc) return nom+" ("+a+") est trop âgé pour la catégorie "+cat+" (catégorie "+ca+").";
  if(nc-na>1) return nom+" ("+a+") est trop jeune pour la catégorie "+cat+" (catégorie "+ca+", une seule catégorie au-dessus permise).";
  return "";
}
function trnAnneesVerif(l,cat){
  var js=trnJoueursNet(l).filter(function(j){ return j.p; });
  for(var i=0;i<js.length;i++){ var m=trnAnneeVerif(js[i],cat); if(m) return m; }
  return "";
}
// Même joueur (prénom + année) dans plusieurs équipes du tournoi : [{p, a, equipes:[noms]}].
function trnJoueursEnDouble(equipes){
  var vu={}, out=[];
  (equipes||[]).forEach(function(q){
    var deja={};
    trnJoueursNet(q.joueurs).forEach(function(j){
      if(!j.p||!j.a) return;
      var k=String(j.p).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z]/g,"")+"|"+j.a;
      if(deja[k]) return; deja[k]=1;
      (vu[k]=vu[k]||{p:j.p,a:j.a,equipes:[]}).equipes.push(q.nom||"?");
    });
  });
  Object.keys(vu).forEach(function(k){ if(vu[k].equipes.length>1) out.push(vu[k]); });
  return out;
}
// Avertissement à poser dans l'écran du staff (rien si aucun doublon).
function trnDoublonsBloc(host,equipes){
  var d=trnJoueursEnDouble(equipes); if(!d.length) return;
  var b=document.createElement("div"); b.style.cssText="background:rgba(192,57,43,.08);border:1px solid rgba(192,57,43,.3);border-radius:12px;padding:10px 12px;margin-bottom:12px;font-size:12.5px;color:var(--txt);line-height:1.5";
  var t=document.createElement("div"); t.style.cssText="font-weight:900;color:var(--red);margin-bottom:4px"; t.textContent="Joueur dans plusieurs équipes ?";
  b.appendChild(t);
  d.slice(0,12).forEach(function(x){ var l=document.createElement("div"); l.setAttribute("data-notr",""); l.textContent=x.p+" ("+x.a+") : "+x.equipes.join(", "); b.appendChild(l); });
  host.appendChild(b);
}
// Nombre minimum de joueurs demandé aux équipes inscrites par le lien (et sur « Mon équipe ») :
// 3x3 → 3 ; de U7 à U11 (et baby) → 4 ; au-dessus → 5. Le staff n'est pas bloqué.
function trnJoueursMin(cat, titre){
  if(/3\s*[x×]\s*3/i.test(String(titre||"")+" "+String(cat||""))) return 3;
  var c=String(cat||""), m=c.match(/U\s?(\d{1,2})/i);
  if(m) return parseInt(m[1],10)<=11?4:5;
  return /baby|micro|mini/i.test(c)?4:5;
}
// Plafond : 3x3 = 4 joueurs (3 + 1 remplaçant), sinon 15.
function trnJoueursMax(cat, titre){ return /3\s*[x×]\s*3/i.test(String(titre||"")+" "+String(cat||""))?4:TRN_JOUEURS_MAX; }
function trnJoueursCompte(l){ return trnJoueursNet(l).filter(function(j){ return j.p; }).length; }
function trnJoueursTri(l){ return l.slice().sort(function(a,b){ return (parseInt(a.n,10)||999)-(parseInt(b.n,10)||999)||a.p.localeCompare(b.p); }); }
// Joueurs d'une équipe du club, avec leur numéro de maillot.
function trnJoueursClub(team){
  var ps=[]; try{ ps=(typeof getPlayersForTeam==="function")?getPlayersForTeam(team):[]; }catch(e){}
  return trnJoueursTri(trnJoueursNet(ps.map(function(p){ return {n:p.maillot||"", p:p.prenom||String(p.nom||"").split(" ")[0]}; })));
}
// Éditeur : une ligne par joueur (numéro + prénom). Renvoie {lire()}.
function trnEditeurJoueurs(host,joueurs,maxFn,annees,ids){
  var l=ids?trnIdsNet(joueurs):trnJoueursNet(joueurs); if(!l.length) l=[{n:"",p:""}];
  var box=document.createElement("div"); host.appendChild(box);
  function peindre(){
    box.innerHTML="";
    l.forEach(function(j,i){
      var r=document.createElement("div"); r.style.cssText="display:flex;gap:6px;margin-bottom:6px;align-items:center";
      var n=document.createElement("input"); n.className="form-input"; n.inputMode="numeric"; n.maxLength=3; n.value=j.n; n.placeholder="N°"; n.setAttribute("aria-label","Numéro"); n.style.cssText="width:68px;flex:0 0 68px;text-align:center;font-weight:800";
      n.addEventListener("input",function(){ n.value=n.value.replace(/[^0-9]/g,""); j.n=n.value; });
      var p=document.createElement("input"); p.className="form-input"; p.maxLength=20; p.value=j.p; p.placeholder="Prénom"; p.setAttribute("aria-label","Prénom"); p.style.flex="1";
      p.addEventListener("input",function(){ j.p=p.value; });
      var an=null;
      if(annees){ an=document.createElement("input"); an.className="form-input"; an.inputMode="numeric"; an.maxLength=4; an.value=j.a||""; an.placeholder="Année"; an.setAttribute("aria-label","Année de naissance"); an.style.cssText="width:78px;flex:0 0 78px;text-align:center";
        an.addEventListener("input",function(){ an.value=an.value.replace(/[^0-9]/g,""); j.a=an.value; }); }
      var x=document.createElement("button"); x.type="button"; x.textContent="✕"; x.setAttribute("aria-label","Retirer ce joueur");
      x.style.cssText="border:none;background:none;color:var(--red);font-size:15px;cursor:pointer;padding:6px";
      x.addEventListener("click",function(){ l.splice(i,1); if(!l.length) l.push({n:"",p:""}); peindre(); });
      r.appendChild(n); r.appendChild(p); if(an) r.appendChild(an); r.appendChild(x); box.appendChild(r);
      if(ids){
        r.style.marginBottom="4px";
        var r2=document.createElement("div"); r2.style.cssText="display:flex;gap:6px;margin-bottom:12px";
        [["l","N° de licence FFBB",12],["f","Profil FIBA 3x3 (lien ou nom)",100]].forEach(function(k){
          var z=document.createElement("input"); z.className="form-input"; z.maxLength=k[2]; z.value=j[k[0]]||""; z.placeholder=k[1]; z.setAttribute("aria-label",k[1]); z.style.cssText="flex:1;min-width:0;font-size:12.5px"; z.autocomplete="off";
          z.addEventListener("input",function(){ j[k[0]]=z.value; }); r2.appendChild(z);
        });
        box.appendChild(r2);
      }
    });
    var plafond=maxFn?maxFn():TRN_JOUEURS_MAX;
    if(l.length>plafond&&l.filter(function(j){ return j.n||j.p; }).length>plafond) l.length=plafond;
    if(l.length<plafond){
      var a=document.createElement("button"); a.type="button"; a.textContent="+ Ajouter un joueur";
      a.style.cssText="border:none;background:none;color:var(--dkg);font-size:13px;font-weight:800;cursor:pointer;padding:4px 0";
      a.addEventListener("click",function(){ l.push({n:"",p:""}); peindre(); var ins=box.querySelectorAll('input[aria-label="Numéro"]'); if(ins.length) ins[ins.length-1].focus(); });
      box.appendChild(a);
    }
  }
  peindre();
  return {repeindre:peindre, lire:function(){ var m=maxFn?maxFn():TRN_JOUEURS_MAX; return trnJoueursTri(ids?trnIdsNet(l):trnJoueursNet(l)).slice(0,m); }, doublons:function(){ var v={}, d=[]; trnJoueursNet(l).forEach(function(j){ if(!j.n) return; if(v[j.n]) d.push(j.n); v[j.n]=1; }); return d; }};
}
function trnCodeEquipe(){ return trnCodeMatch(); }

// ── Staff : joueurs d'une équipe (onglet Équipes) ─────────────────────
function trnEquipeJoueurs(eid,qid,apres){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var q=trnCfg(e).equipes.find(function(x){ return x.id===qid; }); if(!q) return;
  var s=gmSheet("Joueurs · "+q.nom);
  var t=document.createElement("div"); t.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  t.textContent="Numéro et prénom : ils s'affichent à la table de marque (points et fautes de chaque joueur) et sur la page du tournoi. Jamais le nom de famille.";
  s.body.appendChild(t);
  var ed=trnEditeurJoueurs(s.body,q.joueurs,null,!!(trnCfg(e).inscr||{}).annees);
  var row=gmRow(s.body);
  row.appendChild(gmBtn("Enregistrer","primary",function(){
    var d=ed.doublons(); if(d.length) return askAlert("Numéro en double : "+d.join(", ")+".");
    var j=ed.lire(), e2=getEvents().find(function(x){ return x.id===eid; });
    var eq=trnCfg(e2).equipes.map(function(x){ return x.id===qid?Object.assign({},x,{joueurs:j,joueursLe:Date.now()}):x; });
    trnSauver(eid,{equipes:eq},true);
    if(q.code&&window.fbUpdateDoc){
      var refQ=window.fbDoc(window.fbDb,"trn_equipes",q.code);
      ((trnCfg(e2).inscr||{}).ids&&window.fbGetDoc?window.fbGetDoc(refQ).then(function(sn){ return sn.exists()?trnIdsGarder(j,sn.data().joueurs):j; }):Promise.resolve(j)).then(function(jj){ return window.fbUpdateDoc(refQ,{joueurs:jj,majLe:Date.now()}); }).catch(function(){});
    }
    trnPublier(eid).catch(function(){});
    s.modal.remove(); showToast(j.length+" joueur"+(j.length>1?"s":"")+" enregistré"+(j.length>1?"s":"")); if(apres) apres();
  }));
  if(q.source==="club"&&typeof getTeams==="function"){
    var t2=getTeams().find(function(x){ return x.name===q.nom; });
    if(t2) row.appendChild(gmBtn("Reprendre l'effectif du club","soft",function(){ s.modal.remove(); var eq=trnCfg(getEvents().find(function(x){ return x.id===eid; })).equipes.map(function(x){ return x.id===qid?Object.assign({},x,{joueurs:trnJoueursClub(t2),joueursLe:Date.now()}):x; }); trnSauver(eid,{equipes:eq},true); trnEquipeJoueurs(eid,qid,apres); }));
  }
  // Licences et profils FIBA : lus à la demande dans trn_equipes (staff seul), jamais recopiés dans l'événement.
  if(q.code&&(trnCfg(e).inscr||{}).ids&&window.fbGetDoc){
    var zi=document.createElement("div"); zi.style.cssText="margin-top:12px;font-size:12.5px;color:var(--txt);line-height:1.6"; s.body.appendChild(zi);
    window.fbGetDoc(window.fbDoc(window.fbDb,"trn_equipes",q.code)).then(function(sn){ var l=sn.exists()?trnIdsNet(sn.data().joueurs):[]; if(l.length) zi.innerHTML='<div class="form-label">Licences et profils FIBA</div>'+trnIdsHtml(l); }).catch(function(){});
  }
  if(q.code){
    var c=document.createElement("div"); c.style.cssText="font-size:11.5px;color:var(--mut);margin-top:10px";
    c.textContent="Code « Mon équipe » du responsable : "+q.code+" (modifiable par lui jusqu'au premier match).";
    s.body.appendChild(c);
  }
  // Équipe ajoutée à la main : on crée son accès « Mon équipe » pour que le club remplisse ses joueurs.
  var rl=gmRow(s.body); rl.style.marginTop="8px";
  rl.appendChild(gmBtn("Envoyer le lien « Mon équipe » au club","soft",function(){ s.modal.remove(); trnEquipeLien(eid,qid,apres); }));
}
// Lien « Mon équipe » d'une équipe du tournoi (créé au besoin) : le responsable du club saisit ses
// numéros et prénoms sans compte, jusqu'au premier match (même page que les équipes inscrites par le lien).
function trnEquipeLien(eid,qid,apres){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var q=trnCfg(e).equipes.find(function(x){ return x.id===qid; }); if(!q) return;
  // Codes pas encore arrivés sur cet appareil : en créer un second couperait l'accès du responsable.
  if(!q.code&&typeof trnpPeut==="function"&&trnpPeut()&&!TRNP_CHARGE) return askAlert("Les codes des équipes se chargent. Réessayez dans un instant.");
  var pret=q.code?Promise.resolve(q.code):(function(){
    if(!window.fbSetDoc||window.GM_DEMO) return Promise.resolve("DEMO42");
    var code=trnCodeMatch();
    return window.fbSetDoc(window.fbDoc(window.fbDb,"trn_equipes",code),{clubId:window.CURRENT_CLUB_ID,eventId:String(eid),equipeId:q.id,nom:String(q.nom||"").slice(0,40),cat:String(q.cat||"").slice(0,20),joueurs:trnJoueursNet(q.joueurs||[]),majLe:Number(q.joueursLe)||Date.now()}).then(function(){
      var e2=getEvents().find(function(x){ return x.id===eid; });
      trnSauver(eid,{equipes:trnCfg(e2).equipes.map(function(x){ return x.id===qid?Object.assign({},x,{code:code}):x; })},true);
      return code;
    });
  })();
  pret.then(function(code){
    var lien=TRN_EQUIPE_URL+code, txt=(e.titre||"Tournoi")+" : saisissez les numéros et prénoms de votre équipe « "+q.nom+" » (code "+code+"), jusqu'au premier match :\n"+lien;
    var s=gmSheet("Mon équipe · "+q.nom);
    var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.5;margin-bottom:10px";
    t.textContent="Envoyez ce lien au responsable de l'équipe : il remplit numéros et prénoms sans compte, jusqu'au premier match. Ils arrivent ici tout seuls.";
    var box=document.createElement("div"); box.style.cssText="background:var(--card);border:1.5px dashed var(--bdr);border-radius:var(--rs);padding:12px;font-size:12px;word-break:break-all;color:var(--txt);font-family:monospace"; box.textContent=lien;
    s.body.appendChild(t); s.body.appendChild(box);
    var r=gmRow(s.body);
    r.appendChild(gmBtn("WhatsApp","primary",function(){ gmWhatsApp(txt); }));
    r.appendChild(gmBtn("Copier le lien","soft",function(){ if(typeof copyToClipboard==="function") copyToClipboard(lien); }));
    if(typeof apres==="function") apres();
  }).catch(function(){ askAlert("Lien impossible à créer (connexion ?)."); });
}
// Joueurs saisis par les responsables (trn_equipes) recopiés sur les équipes du tournoi.
function trnSyncJoueurs(eid){
  if(!window.fbGetDocs||!window.CURRENT_CLUB_ID) return Promise.resolve(false);
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"trn_equipes"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("eventId","==",String(eid)))).then(function(sn){
    var parCode={}; sn.forEach(function(d){ parCode[d.id]=d.data(); });
    var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return false;
    var change=false, eq=trnCfg(e).equipes.map(function(q){
      var x=q.code&&parCode[q.code]; if(!x) return q;
      var j=trnJoueursTri(trnJoueursNet(x.joueurs));
      if(JSON.stringify(j)===JSON.stringify(q.joueurs||[])||(Number(x.majLe)||0)<=(Number(q.joueursLe)||0)) return q;
      change=true; return Object.assign({},q,{joueurs:j,joueursLe:Number(x.majLe)||Date.now()});
    });
    if(change){ trnSauver(eid,{equipes:eq},true); return trnPublier(eid).then(function(){ return true; },function(){ return true; }); }
    return false;
  }).catch(function(){ return false; });
}
// Premier match commencé : les responsables ne peuvent plus modifier leurs joueurs.
function trnVerrouillerJoueurs(eid){
  if(!window.fbGetDocs||!window.fbWriteBatch) return Promise.resolve();
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"trn_equipes"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("eventId","==",String(eid)))).then(function(sn){
    var bb=window.fbWriteBatch(), n=0;
    sn.forEach(function(d){ if(!d.data().verrou){ bb.update(window.fbDoc(window.fbDb,"trn_equipes",d.id),{verrou:true}); n++; } });
    return n?bb.commit():null;
  }).catch(function(){});
}

// Confirmation d'arrivée sur la page « Mon équipe » : le serveur (trnPublic, action « arrivee ») contrôle code, heure et activation.
function trnArriveeBloc(el,k,d){
  var h=el.querySelector("#te-arrivee"); if(h) h.remove();
  h=document.createElement("div"); h.id="te-arrivee";
  var host=el.querySelector("#te-liste"); if(!host||!host.parentNode) return;
  host.parentNode.insertBefore(h,host);
  var limite=Number(d.arriveeLimiteMs)||0, hl=new Date(limite).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"});
  function boite(coul,t1,t2){
    h.style.cssText="margin:0 0 14px;border-radius:12px;padding:14px;border:2px solid "+coul+";background:color-mix(in srgb, "+coul+" 10%, var(--card));color:var(--txt)";
    h.innerHTML=""; var a=document.createElement("div"); a.style.cssText="font-size:15px;font-weight:900"; a.textContent=t1; h.appendChild(a);
    if(t2){ var b=document.createElement("div"); b.style.cssText="font-size:13px;margin-top:4px;line-height:1.45"; b.textContent=t2; h.appendChild(b); }
  }
  function ok(){ boite("#16a34a","✅ Arrivée confirmée","L'organisateur est prévenu. Bon tournoi !"); }
  if(d.presente){ ok(); return; }
  if(Date.now()>limite){ boite("#6b7280","Délai de confirmation dépassé","Voyez l'organisateur à l'accueil."); return; }
  boite("#d97706","Confirmez l'arrivée de votre équipe","À faire avant "+hl+" : sans confirmation, l'équipe est retirée du tournoi.");
  var b=document.createElement("button"); b.type="button"; b.textContent="✅ Nous sommes arrivés";
  b.style.cssText="width:100%;margin-top:10px;padding:15px;border-radius:14px;border:none;background:#16a34a;color:#fff;font-size:16px;font-weight:900;cursor:pointer";
  h.appendChild(b);
  b.addEventListener("click",function(){
    b.disabled=true;
    trnSecours({action:"arrivee",code:k}).then(function(){ ok(); }).catch(function(e){
      b.disabled=false;
      var c=e&&e.code; askAlert(c==="tard"?"Le délai est dépassé : voyez l'organisateur.":c==="tot"?"Trop tôt : la confirmation s'ouvre peu avant l'heure limite.":"Confirmation impossible. Réessayez ou voyez l'organisateur.");
    });
  });
}
// QR « Pour les joueurs » : planning de l'équipe en lecture seule. Jamais le code « Mon équipe » dedans.
function trnLienJoueurs(d){ return TRN_URL_BASE+encodeURIComponent(d.clubId+"__"+d.eventId)+"&eq="+encodeURIComponent(d.equipeId); }
function trnQrDessiner(hote,texte,taille){
  if(typeof QRCode==="undefined") return false;
  try{ new QRCode(hote,{text:texte,width:taille,height:taille,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); return true; }catch(e){ return false; }
}
function trnQrJoueurs(titre,d){
  if(!d.clubId||!d.eventId||!d.equipeId) return;
  var lien=trnLienJoueurs(d), b=document.createElement("button"); b.type="button"; b.id="te-qr";
  b.style.cssText="flex:0 0 auto;border:none;background:none;padding:0;cursor:pointer;text-align:center;color:var(--mut);font-size:10.5px;font-weight:800;font-family:inherit";
  var c=document.createElement("span"); c.style.cssText="display:inline-block;line-height:0;background:#fff;padding:4px;border-radius:8px;border:1px solid var(--bdr)";
  var t=document.createElement("span"); t.style.cssText="display:block;margin-top:3px"; t.textContent="Pour les joueurs";
  if(!trnQrDessiner(c,lien,40)) return;
  b.appendChild(c); b.appendChild(t); titre.appendChild(b);
  b.addEventListener("click",function(){
    var f=document.createElement("div"); f.id="te-qr-grand"; f.setAttribute("role","dialog"); f.setAttribute("aria-modal","true");
    f.style.cssText="position:fixed;inset:0;z-index:999999;background:rgba(5,10,25,.95);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:24px;text-align:center;color:#fff";
    var n=document.createElement("div"); n.style.cssText="font-size:22px;font-weight:900;overflow-wrap:anywhere"; n.setAttribute("data-notr",""); n.textContent=d.nom||"";
    var q=document.createElement("div"); q.style.cssText="background:#fff;padding:16px;border-radius:18px;line-height:0"; trnQrDessiner(q,lien,220);
    var m=document.createElement("div"); m.style.cssText="font-size:14px;font-weight:700"; m.textContent="Scannez pour suivre les matchs de l'équipe";
    var x=document.createElement("button"); x.type="button"; x.textContent="Fermer"; x.style.cssText="padding:12px 24px;border-radius:12px;border:1.5px solid #fff;background:none;color:#fff;font-weight:800;font-size:15px;cursor:pointer";
    function fermer(){ f.remove(); document.removeEventListener("keydown",touche); b.focus(); }
    function touche(ev){ if(ev.key==="Escape") fermer(); }
    x.addEventListener("click",fermer); document.addEventListener("keydown",touche);
    [n,q,m,x].forEach(function(z){ f.appendChild(z); }); document.body.appendChild(f); x.focus();
  });
}

// ── Page du responsable : ?trnequipe=CODE ─────────────────────────────
function showTrnEquipe(code){
  if(typeof gmModePublic==="function") gmModePublic(true);
  stack=["trnequipe"]; showScr("trnequipe");
  var el=document.getElementById("trnequipe-content"); if(!el) return;
  try{ document.title="Mon équipe"; }catch(e){}
  function saisie(msg){
    el.innerHTML='<div style="max-width:420px;margin:0 auto;padding:40px 20px;text-align:center">'+
      '<div style="font-size:12px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;color:var(--mut)">Tournoi</div>'+
      '<div style="font-size:24px;font-weight:900;color:var(--txt);margin:6px 0 6px">Mes joueurs</div>'+
      '<div style="font-size:13px;color:var(--txt2);margin-bottom:16px">Tapez le code reçu à l\'inscription de votre équipe.</div>'+
      '<input id="te-code" autocomplete="off" autocapitalize="characters" maxlength="8" placeholder="Code" style="width:100%;box-sizing:border-box;text-align:center;font-family:monospace;font-size:26px;font-weight:900;letter-spacing:6px;padding:14px;border-radius:14px;border:2px solid var(--bdr);background:var(--card);color:var(--txt)">'+
      (msg?'<div style="color:var(--red);font-size:13px;font-weight:700;margin-top:10px">'+authEsc(msg)+'</div>':'')+
      '<button id="te-go" style="width:100%;margin-top:14px;padding:15px;border-radius:14px;border:none;background:var(--dkg);color:#fff;font-size:16px;font-weight:900;cursor:pointer">Ouvrir</button></div>';
    var i=document.getElementById("te-code"); i.focus();
    function go(){ var k=trnCodeNet(i.value); if(k.length!==6) return saisie("Le code fait 6 caractères."); ouvrir(k); }
    document.getElementById("te-go").addEventListener("click",go);
    i.addEventListener("keydown",function(ev){ if(ev.key==="Enter") go(); });
  }
  function ouvrir(k){
    el.innerHTML='<div style="padding:40px 20px;text-align:center;color:var(--mut)">Ouverture…</div>';
    var n=0;
    (function attendre(){
      if(!window.fbGetDoc||!window.fbDb){ if(n++<60){ setTimeout(attendre,100); return; } return saisie("Connexion impossible. Réessayez."); }
      if(window.GM_DEMO) return window.fbGetDoc(window.fbDoc(window.fbDb,"trn_equipes",k)).then(function(sn){ if(!sn.exists()) return saisie("Code inconnu."); page(k,sn.data()); });
      // Toujours par la fonction trnPublic : elle compte les codes faux.
      trnSecours({action:"equipe",code:k}).then(function(r){ window.__trnSecours=true; page(k,r.equipe); })
        .catch(function(e){ saisie(e&&e.code==="absent"?"Code inconnu.":e&&e.code==="trop"?"Trop d'essais. Réessayez dans une heure.":"Code inconnu ou connexion impossible."); });
    })();
  }
  // Réglages de la page du tournoi (année demandée, verrouillage X jours avant) lus avant de dessiner.
  function page(k,d){
    if(d.pageLue||window.__trnSecours||!d.clubId||!d.eventId) return dessiner(k,d);
    trnAvecDelai(window.fbGetDoc(window.fbDoc(window.fbDb,"trn_pages",d.clubId+"__"+d.eventId)),5000).then(function(sp){
      var pg=sp.exists()?sp.data():{}; dessiner(k,Object.assign({},d,{titre:pg.titre||"",annees:!!pg.annees,ids:!!pg.ids,effectif:Number(pg.effectif)||0,f3:!!pg.f3,verrouMs:Number(pg.verrouMs)||0,arriveeOn:pg.arriveeOn===true,arriveeLimiteMs:Number(pg.arriveeLimiteMs)||0,pageLue:true}));
    }).catch(function(){ dessiner(k,d); });
  }
  function dessiner(k,d){
    if(!d.verrou&&d.effectif&&(trnEffectifPlein(d.joueurs)||trnEffectifPlein(d.joueurs,4))) d=Object.assign({},d,{verrou:true,verrouEffectif:true});
    if(!d.verrou&&d.verrouMs&&Date.now()>=d.verrouMs) d=Object.assign({},d,{verrou:true,verrouAvant:true});
    el.innerHTML='<div style="max-width:520px;margin:0 auto;padding:24px 16px 40px"><div style="font-size:12px;font-weight:800;letter-spacing:1px;text-transform:uppercase;color:var(--mut)">'+authEsc(d.cat||"")+'</div>'+
      '<div id="te-titre" style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin:2px 0 6px"><div style="font-size:24px;font-weight:900;color:var(--txt);min-width:0;overflow-wrap:anywhere">'+authEsc(d.nom||"Mon équipe")+'</div></div>'+
      '<div style="font-size:13px;color:var(--txt2);line-height:1.45;margin-bottom:14px">'+(d.verrouEffectif?trnEffectifTxt((d.joueurs||[]).length):d.effectif&&!d.verrou?(d.effectif===4?"Inscrivez vos 4 joueurs. Une fois enregistrés, ils sont définitifs pour toute la saison.":"Inscrivez vos 7 joueurs. Une fois enregistrés, ils sont définitifs pour toute la saison."):d.verrouAvant?"La liste des joueurs est fermée avant le tournoi. Contactez l'organisateur en cas d'erreur.":d.verrou?"Le tournoi a commencé : la liste ne peut plus être modifiée. Voyez la table de marque en cas d'erreur.":"Numéro et prénom de chaque joueur (le nom de famille n'est jamais demandé). Modifiable jusqu'au premier match.")+'</div><div id="te-liste"></div></div>';
    var host=document.getElementById("te-liste");
    trnQrJoueurs(document.getElementById("te-titre"),d);
    if(d.arriveeOn&&d.arriveeLimiteMs) trnArriveeBloc(el,k,d);
    if(d.clubId&&d.eventId){ var ap=document.createElement("a"); ap.href=TRN_URL_BASE+encodeURIComponent(d.clubId+"__"+d.eventId)+"&c="+encodeURIComponent(k); ap.textContent="Voir le planning de mon équipe"; ap.style.cssText="display:block;text-align:center;padding:12px;margin-bottom:14px;border-radius:12px;border:1.5px solid var(--dkg);color:var(--dkg);font-weight:800;text-decoration:none"; host.parentNode.insertBefore(ap,host); }
    if(d.verrou){
      host.innerHTML=trnJoueursTri(trnJoueursNet(d.joueurs)).map(function(j){ return '<div style="display:flex;gap:10px;padding:9px 12px;margin-bottom:6px;border-radius:10px;background:var(--card);border:1px solid var(--bdr);font-size:15px;color:var(--txt)"><b style="width:36px">'+authEsc(j.n||"–")+'</b>'+authEsc(j.p)+'</div>'; }).join("")||'<div style="color:var(--mut)">Aucun joueur.</div>';
      return;
    }
    if(d.effectif){
      var edE=trnEditeurEffectif(host,d.joueurs,d.effectif); trnEffectifAvis(host,d.effectif);
      gmRow(host).appendChild(gmBtn("Enregistrer mes joueurs","primary",function(btn){
        var mE=trnEffectifVerif(edE.brut(),d.cat); if(mE) return askAlert(mE);
        askConfirm(d.effectif===4?"Ces 4 joueurs seront définitifs pour toute la saison. Enregistrer ?":"Ces 7 joueurs seront définitifs pour toute la saison. Enregistrer ?",{confirmText:"Enregistrer"}).then(function(ok){
          if(!ok) return; btn.disabled=true; var lE=edE.lire();
          (window.GM_DEMO?window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_equipes",k),{joueurs:lE,majLe:Date.now()}):trnSecours({action:"equipe_maj",code:k,joueurs:lE})).then(function(){ showToast("Joueurs enregistrés"); dessiner(k,Object.assign({},d,{joueurs:lE})); })
            .catch(function(e){ btn.disabled=false; askAlert(e&&e.code==="effectif_fige"?"Les 7 joueurs de cette équipe sont déjà fixés pour la saison. Contactez l'organisateur.":"Enregistrement impossible : la liste est peut-être fermée."); });
        });
      }));
      return;
    }
    var tit=(d.titre||"")+(d.f3?" 3x3":""), ed=trnEditeurJoueurs(host,d.joueurs,function(){ return trnJoueursMax(d.cat,tit); },d.annees,d.ids), min=trnJoueursMin(d.cat,tit);
    var mi=document.createElement("div"); mi.style.cssText="font-size:12px;font-weight:700;color:var(--mut);margin-top:6px";
    function majMin(){ mi.textContent="Au moins "+min+" joueurs avec leur prénom."; }
    majMin(); host.appendChild(mi);
    var b=document.createElement("button"); b.type="button"; b.textContent="Enregistrer mes joueurs";
    b.style.cssText="width:100%;margin-top:14px;padding:15px;border-radius:14px;border:none;background:var(--dkg);color:#fff;font-size:16px;font-weight:900;cursor:pointer";
    host.appendChild(b);
    b.addEventListener("click",function(){
      var dd=ed.doublons(); if(dd.length) return askAlert("Numéro en double : "+dd.join(", ")+".");
      if(trnJoueursCompte(ed.lire())<min) return askAlert("Il faut au moins "+min+" joueurs avec leur prénom.");
      if(d.annees){ var ma=trnAnneesVerif(ed.lire(),d.cat); if(ma) return askAlert(ma); }
      if(d.ids){ var mi2=trnIdsVerif(ed.lire()); if(mi2) return askAlert(mi2); }
      b.disabled=true;
      var liste=ed.lire();
      function parSecours(){ return trnSecours({action:"equipe_maj",code:k,joueurs:liste}); }
      (window.GM_DEMO?window.fbUpdateDoc(window.fbDoc(window.fbDb,"trn_equipes",k),{joueurs:liste,majLe:Date.now()}):parSecours()).then(function(){
        b.disabled=false; showToast("Joueurs enregistrés");
      }).catch(function(e){ b.disabled=false; askAlert(e&&e.code==="annee"?"Une année de naissance ne correspond pas à la catégorie : vérifiez-les.":"Enregistrement impossible : la liste est peut-être fermée."); });
    });
  }
  var k=trnCodeNet(code||"");
  if(k.length===6) ouvrir(k); else saisie("");
}

// ══════════════════════════════════════════════════════════════
// TOURNOI — RÉPARTITION DES JOUEURS INSCRITS DANS LES ÉQUIPES
// Les parents inscrivent leur enfant par le lien « Inscription des joueurs »
// (evt_inscrits, js/14b-billetterie.js : nom, prénom, naissance, fille/garçon).
// Le dirigeant range chaque enfant dans une équipe du tournoi ; seul le prénom
// (avec l'initiale du nom en cas de doublon) va sur l'équipe (e.trn.equipes[].joueurs).
// Choix gardés dans e.trn.repart = {codeBillet: idEquipe} ; q.auto = prénoms posés par
// la répartition (les joueurs saisis à la main restent).
// ══════════════════════════════════════════════════════════════
function trnRepPeut(){
  var r=(window.ASMB_USER&&window.ASMB_USER.roles)||[];
  return r.indexOf("dirigeant")>=0||(typeof isSuperAdmin==="function"&&isSuperAdmin());
}
function trnRepNorm(s){ return String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]/g,""); }
// Catégorie (U9, U11…) et genre (F, M, ou null = mixte) d'une équipe, lus dans sa catégorie et son nom.
function trnRepEquipeCat(q){ var m=String((q&&q.cat)||"").match(/U\s?(\d{1,2})/i)||String((q&&q.nom)||"").match(/U\s?(\d{1,2})/i); return m?"U"+m[1]:""; }
function trnRepEquipeGenre(q){
  var t=" "+String((q&&q.cat)||"")+" "+String((q&&q.nom)||"")+" ";
  if(/[\s(]mixte?s?[\s)]/i.test(t)) return null;
  if(/[\s(\d](f|fille|filles|f[ée]minin|f[ée]minines?|f[ée]m)[\s).]/i.test(t)) return "F";
  if(/[\s(\d](m|g|gar[çc]on|gar[çc]ons|masculin|masculins?|masc)[\s).]/i.test(t)) return "M";
  return null;
}
function trnRepEnfantCat(x){
  var c=String((x&&x.cat)||"");
  if(!c&&typeof categorieFromNaissance==="function") c=categorieFromNaissance(x&&x.naissance)||"";
  return c;
}
// Équipes du club dans le tournoi (toutes si aucune n'est reconnue comme telle).
function trnRepNosEquipes(equipes){
  var noms=[(typeof clubLabel==="function")?clubLabel(""):"",(window.CURRENT_CLUB&&window.CURRENT_CLUB.name)||""].map(trnRepNorm).filter(Boolean);
  var nos=(equipes||[]).filter(function(q){ var c=trnRepNorm(q.club); return c?noms.indexOf(c)>=0:q.source!=="lien"; });
  return nos.length?nos:(equipes||[]).slice();
}
// Équipes possibles pour un enfant : même catégorie, même genre (sinon équipes mixtes).
function trnRepCandidates(enfant, equipes){
  var cat=trnRepNorm(enfant.cat), mc=(equipes||[]).filter(function(q){ return trnRepNorm(trnRepEquipeCat(q))===cat; });
  var meme=mc.filter(function(q){ return enfant.genre&&trnRepEquipeGenre(q)===enfant.genre; });
  return meme.length?meme:mc.filter(function(q){ return trnRepEquipeGenre(q)===null; });
}
// Répartition automatique : seuls les enfants sans équipe (valide) sont placés, dans l'équipe
// possible la moins remplie. enfants = [{id, cat, genre, prenom}] ; renvoie une nouvelle carte.
function trnRepAuto(enfants, equipes, repart){
  var ids={}; (equipes||[]).forEach(function(q){ ids[q.id]=0; });
  var out={}; Object.keys(repart||{}).forEach(function(k){ if(repart[k]&&ids[repart[k]]!=null){ out[k]=repart[k]; } });
  (enfants||[]).forEach(function(x){ if(out[x.id]) ids[out[x.id]]++; });
  (enfants||[]).slice().sort(function(a,b){ return String(a.prenom||"").localeCompare(String(b.prenom||""))||String(a.id).localeCompare(String(b.id)); }).forEach(function(x){
    if(out[x.id]) return;
    var c=trnRepCandidates(x,equipes); if(!c.length) return;
    var best=c[0]; c.forEach(function(q){ if(ids[q.id]<ids[best.id]) best=q; });
    out[x.id]=best.id; ids[best.id]++;
  });
  return out;
}
// Nom affiché : le prénom, avec l'initiale du nom si un autre inscrit a le même prénom.
function trnRepNom(x, tous){
  var p=String(x.prenom||"").trim(), k=trnRepNorm(p);
  var nom=String(x.nom||"").replace(/\s*\(Démo\)$/,"").trim(), ini=nom.charAt(0).toUpperCase();
  var memes=(tous||[]).filter(function(y){ return y!==x&&trnRepNorm(y.prenom)===k; });
  if(!memes.length||!ini) return p.slice(0,20);
  // Même prénom et même initiale : un numéro (« Lina B. 2 »), jamais le nom entier : la page du tournoi est publique.
  var pareils=(tous||[]).filter(function(y){ return trnRepNorm(y.prenom)===k&&String(y.nom||"").trim().charAt(0).toUpperCase()===ini; });
  var rang=pareils.map(function(y){ return String(y._id||y.nom||""); }).sort().indexOf(String(x._id||x.nom||""))+1;
  return p.slice(0,14)+" "+ini+"."+(pareils.length>1&&rang>1?" "+rang:"");
}
// Recalcule les joueurs de chaque équipe à partir de la carte de répartition.
function trnRepAppliquer(equipes, repart, inscrits){
  return (equipes||[]).map(function(q){
    var noms=(inscrits||[]).filter(function(x){ return repart[x._id]===q.id; })
      .map(function(x){ return trnRepNom(x,inscrits); }).sort(function(a,b){ return a.localeCompare(b); });
    var avant=q.auto||[];
    if(!noms.length&&!avant.length) return q;
    var garde=(q.joueurs||[]).filter(function(j){ return avant.indexOf(j.p)<0; });
    return Object.assign({},q,{joueurs:trnJoueursNet(garde.concat(noms.map(function(p){ return {n:"",p:p}; }))),auto:noms,joueursLe:Date.now()});
  });
}
// Texte à coller dans un groupe WhatsApp : une équipe par bloc, prénoms seulement.
function trnRepTexte(e, equipes, repart, inscrits){
  var t="*"+String((e&&e.titre)||"Tournoi")+"*\n";
  equipes.forEach(function(q){
    var n=inscrits.filter(function(x){ return repart[x._id]===q.id; }).map(function(x){ return trnRepNom(x,inscrits); }).sort(function(a,b){ return a.localeCompare(b); });
    if(n.length) t+="\n*"+q.nom+"* ("+n.length+")\n"+n.join(", ")+"\n";
  });
  return t;
}
function trnRepartir(eid){
  if(!trnRepPeut()) return askAlert("Seul le dirigeant répartit les joueurs dans les équipes.");
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var s=gmSheet("Répartir les joueurs · "+(e.titre||"Tournoi"));
  var intro=document.createElement("div"); intro.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px";
  intro.textContent="Choisissez l'équipe de chaque joueur inscrit. Seul le prénom s'affiche sur l'équipe et la page du tournoi.";
  s.body.appendChild(intro);
  var zone=document.createElement("div"); zone.innerHTML='<div style="text-align:center;color:var(--mut);padding:20px;font-size:12px">Chargement…</div>';
  s.body.appendChild(zone);
  window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"evt_inscrits"),window.fbWhere("eventId","==",String(eid)))).then(function(sn){
    var inscrits=[]; sn.forEach(function(d){ var v=d.data(); v._id=d.id; if(v.statut!=="annule") inscrits.push(v); });
    var cfg=trnCfg(e), equipes=trnRepNosEquipes(cfg.equipes);
    var rep={}, vieux=trnRepart(e); Object.keys(vieux).forEach(function(k){ var v=vieux[k]; if(inscrits.some(function(x){ return x._id===k; })&&equipes.some(function(q){ return q.id===v; })) rep[k]=v; });
    function enfants(){ return inscrits.map(function(x){ return {id:x._id,cat:trnRepEnfantCat(x),genre:x.genre||"",prenom:x.prenom||""}; }); }
    function peindre(){
      zone.innerHTML="";
      if(!inscrits.length){ zone.innerHTML='<div style="color:var(--mut);padding:20px;text-align:center;font-size:13px">Pas encore d\'inscrit. Envoyez le lien aux parents.</div>'; return; }
      if(!equipes.length){ zone.innerHTML='<div style="color:var(--mut);padding:20px;text-align:center;font-size:13px">Ajoutez d\'abord les équipes du club dans le tournoi (onglet Équipes).</div>'; return; }
      var sans=inscrits.filter(function(x){ return !rep[x._id]; }).length;
      var res=document.createElement("div"); res.style.cssText="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px";
      equipes.forEach(function(q){
        var n=inscrits.filter(function(x){ return rep[x._id]===q.id; }).length;
        var c=document.createElement("span"); c.style.cssText="font-size:12px;font-weight:800;padding:6px 10px;border-radius:20px;background:color-mix(in srgb, var(--dkg) 10%, var(--card));color:var(--txt)";
        c.textContent=q.nom+(q.cat?" ("+q.cat+")":"")+" · "+n; res.appendChild(c);
      });
      zone.appendChild(res);
      var info=document.createElement("div"); info.style.cssText="font-size:12px;font-weight:700;margin-bottom:8px;color:"+(sans?"#E8670A":"var(--grn)");
      info.textContent=sans?(sans+" joueur"+(sans>1?"s":"")+" sans équipe"):"Tous les joueurs ont une équipe";
      zone.appendChild(info);
      var row=gmRow(zone); row.style.marginTop="0";
      row.appendChild(gmBtn("Répartir pour moi","soft",function(){
        var avant=Object.keys(rep).length; rep=trnRepAuto(enfants(),equipes,rep);
        var places=Object.keys(rep).length-avant; peindre();
        showToast(places?places+" joueur"+(places>1?"s":"")+" placé"+(places>1?"s":""):"Aucune équipe de la bonne catégorie pour les joueurs restants");
      }));
      row.appendChild(gmBtn("Tout enlever","ghost",function(){ askConfirm("Enlever tous les joueurs de leur équipe ?",{danger:true,confirmText:"Tout enlever"}).then(function(ok){ if(ok){ rep={}; peindre(); } }); }));
      var groupes={}, cles=[];
      inscrits.forEach(function(x){ var k=trnRepEnfantCat(x)||"Sans catégorie", g=x.genre||""; var cle=k+"|"+g; if(!groupes[cle]){ groupes[cle]={cat:k,genre:g,l:[]}; cles.push(cle); } groupes[cle].l.push(x); });
      cles.sort(function(a,b){ var A=groupes[a],B=groupes[b]; return ((typeof catRank==="function")?catRank(A.cat)-catRank(B.cat):0)||A.cat.localeCompare(B.cat)||((A.genre==="F"?0:A.genre==="M"?1:2)-(B.genre==="F"?0:B.genre==="M"?1:2)); });
      cles.forEach(function(cle){
        var G=groupes[cle];
        gmSection(zone,G.cat+(G.genre?" "+(G.genre==="F"?"F":"G"):"")+" · "+G.l.length);
        var card=gmCard(); card.style.padding="4px 12px";
        G.l.slice().sort(function(a,b){ return String(a.prenom||"").localeCompare(String(b.prenom||"")); }).forEach(function(x){
          var l=document.createElement("div"); l.style.cssText="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--bdr)";
          var g=document.createElement("div"); g.style.cssText="flex:1;min-width:0";
          var n=document.createElement("div"); n.style.cssText="font-size:14px;font-weight:800;color:var(--txt)"; n.textContent=trnRepNom(x,inscrits);
          var d=document.createElement("div"); d.style.cssText="font-size:11px;color:var(--mut)"; d.textContent=(x.naissance?"Né(e) en "+String(x.naissance).slice(0,4):"")+(x.genre?" · "+(x.genre==="F"?"Fille":"Garçon"):"");
          g.appendChild(n); g.appendChild(d);
          var sel=document.createElement("select"); sel.className="form-select"; sel.style.cssText="flex:0 0 46%;max-width:210px";
          sel.setAttribute("aria-label","Équipe de "+trnRepNom(x,inscrits));
          var o0=document.createElement("option"); o0.value=""; o0.textContent="Pas d'équipe"; sel.appendChild(o0);
          var cand=trnRepCandidates({cat:trnRepEnfantCat(x),genre:x.genre||""},equipes);
          var autres=equipes.filter(function(q){ return cand.indexOf(q)<0; });
          function opt(par,q){ var o=document.createElement("option"); o.value=q.id; o.textContent=q.nom+(q.cat?" ("+q.cat+")":""); if(rep[x._id]===q.id) o.selected=true; par.appendChild(o); }
          cand.forEach(function(q){ opt(sel,q); });
          if(autres.length){ var og=document.createElement("optgroup"); og.label="Autres équipes"; autres.forEach(function(q){ opt(og,q); }); sel.appendChild(og); }
          sel.addEventListener("change",function(){ if(sel.value) rep[x._id]=sel.value; else delete rep[x._id]; peindre(); });
          l.appendChild(g); l.appendChild(sel); card.appendChild(l);
        });
        if(card.lastChild) card.lastChild.style.borderBottom="none";
        zone.appendChild(card);
      });
      var trop=equipes.filter(function(q){ return inscrits.filter(function(x){ return rep[x._id]===q.id; }).length>TRN_JOUEURS_MAX; });
      if(trop.length){ var w=document.createElement("div"); w.style.cssText="font-size:12px;color:var(--red);font-weight:700;margin-top:8px"; w.textContent="Plus de "+TRN_JOUEURS_MAX+" joueurs : "+trop.map(function(q){ return q.nom; }).join(", "); zone.appendChild(w); }
      var fin=gmRow(zone);
      fin.appendChild(gmBtn("Enregistrer","primary",function(){
        var e2=getEvents().find(function(x){ return x.id===eid; }); if(!e2) return;
        var eq=trnRepAppliquer(trnCfg(e2).equipes,rep,inscrits);
        trnSauver(eid,{equipes:eq,repart:rep},true);
        if(typeof trnPublier==="function") trnPublier(eid).catch(function(){});
        s.modal.remove(); showToast("Équipes mises à jour");
      }));
      fin.appendChild(gmBtn("Copier pour WhatsApp","soft",function(){
        var txt=trnRepTexte(e,equipes,rep,inscrits);
        try{ navigator.clipboard.writeText(txt).then(function(){ showToast("Liste copiée : collez-la dans le groupe"); },function(){ askAlert(txt); }); }catch(err){ askAlert(txt); }
      }));
    }
    peindre();
  }).catch(function(err){ zone.innerHTML='<div style="color:var(--red);padding:16px;text-align:center">Erreur : '+authEsc((err&&err.code)||String(err))+'</div>'; });
}
