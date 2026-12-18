// ═══ PLATEAU BABY ════════════════════════════════════════════════════
// Événement de type « plateau » : les clubs invités inscrivent leurs équipes et leurs petits
// (prénom + année de naissance) par UN lien (un lien par date), sans compte.
// - Côté club : maximum d'équipes fixé à la création (e.plateau.max), lien + QR, liste des
//   clubs inscrits, ouverture/fermeture, PDF pour le jour J.
// - Côté public (?plateau=clubId__eventId) : page ouverte sans connexion, formulaire du club.
// Collections globales : plateau_pages (id = clubId__eventId, compteur nb) et
// plateau_inscriptions (id = code PLT-12345-ABCD). Règles : firestore.rules.
var PLT_URL_BASE="https://generalmanagerapp.fr/?plateau=";
var PLT_ALPHA="ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
var PLT_MAX_EQUIPES_CLUB=10;   // équipes par club (une inscription)
var PLT_MAX_ENFANTS=60;        // enfants par inscription

function plateauPageId(eid){ return (window.CURRENT_CLUB_ID||"")+"__"+eid; }
function plateauLien(eid){ var u=PLT_URL_BASE+encodeURIComponent(plateauPageId(eid)); return typeof gmLienCourtSync==="function"?gmLienCourtSync(u):u; }
function plateauCode(){
  var n=""; for(var i=0;i<5;i++) n+=Math.floor(Math.random()*10);
  var s="", r=null;
  try{ r=new Uint32Array(4); (window.crypto||self.crypto).getRandomValues(r); }catch(e){ r=null; }
  for(var j=0;j<4;j++) s+=PLT_ALPHA.charAt((r?r[j]:Math.floor(Math.random()*4294967296))%PLT_ALPHA.length);
  return "PLT-"+n+"-"+s;
}
function plateauBoutonCarte(e){
  if(!e||e.type!=="plateau") return "";
  if(typeof isStaffUser==="function"&&!isStaffUser()) return "";
  return "<button onclick=\"plateauOuvrir('"+gmJs(e.id)+"')\" style=\"margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:#E8670A;color:#fff;font-size:10px;font-weight:700;border:none;cursor:pointer\">Plateau baby</button>";
}
// Année de naissance acceptée : un enfant (pas d'année dans le futur, pas avant il y a 25 ans).
function plateauAnneeOk(a){ var y=new Date().getFullYear(); return typeof a==="number"&&a===Math.floor(a)&&a>=y-25&&a<=y; }
// Enfants saisis (lignes {p,a}) → liste propre ; ignore les lignes vides.
function plateauEnfantsNet(l){
  var out=[];
  (l||[]).forEach(function(x){
    var p=String((x&&x.p)||"").trim().slice(0,30), a=parseInt(x&&x.a,10);
    if(!p&&!(a>0)) return;
    out.push({p:p,a:a});
  });
  return out;
}
function plateauEnfantsErreur(l){
  if(!l.length) return "Ajoutez au moins un enfant.";
  if(l.length>PLT_MAX_ENFANTS) return "60 enfants au maximum par inscription.";
  for(var i=0;i<l.length;i++){
    if(!l[i].p) return "Il manque un prénom.";
    if(!plateauAnneeOk(l[i].a)) return "Année de naissance invalide.";
  }
  return "";
}
function plateauPlacesTxt(p){
  var reste=Math.max(0,(Number(p.max)||0)-(Number(p.nb)||0));
  return reste?(reste+" place"+(reste>1?"s":"")+" restante"+(reste>1?"s":"")+" sur "+p.max+" équipes"):"Complet : "+p.max+" équipes";
}

// ── Côté club : publication de la page ───────────────────────────────
function plateauSauver(eid,maj){
  var events=getEvents(), e=events.find(function(x){ return x.id===eid; }); if(!e) return null;
  e.plateau=Object.assign({},e.plateau||{},maj);
  saveEvents(events);
  return e;
}
function plateauPublier(eid){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return Promise.reject({code:"introuvable"});
  var club=window.CURRENT_CLUB||{}, pl=e.plateau||{};
  var page={
    clubId:window.CURRENT_CLUB_ID, eventId:String(e.id), type:"plateau", titre:String(e.titre||"Plateau baby").slice(0,100),
    date:e.date||"", dateFin:e.dateFin||"", heure:e.heure||"", lieu:String(e.lieu||"").slice(0,120), adresse:String(e.adresse||"").slice(0,140),
    nom:club.name||"", logo:club.logo||null, couleur:club.couleur||null, couleur2:club.couleur2||null,
    max:Math.max(1,Math.min(60,Number(pl.max)||12)), ouvert:pl.ouvert!==false, majLe:Date.now()
  };
  // merge : le compteur nb et le dernier code (écrits par les inscriptions) sont conservés.
  return window.fbSetDoc(window.fbDoc(window.fbDb,"plateau_pages",plateauPageId(eid)),page,{merge:true}).then(function(){
    plateauSauver(eid,{publieLe:Date.now()});
    return page;
  });
}
function plateauInscriptions(eid){
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"plateau_inscriptions"),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("eventId","==",String(eid)))).then(function(snap){
    var l=[]; snap.forEach(function(d){ var x=d.data(); x._id=d.id; l.push(x); });
    l.sort(function(a,b){ var ta=a.at&&a.at.toMillis?a.at.toMillis():Number(a.at)||0, tb=b.at&&b.at.toMillis?b.at.toMillis():Number(b.at)||0; return ta-tb; });
    return l;
  });
}
function plateauTotaux(l){
  var eq=0, en=0; l.forEach(function(x){ eq+=Number(x.equipes)||0; en+=(x.enfants||[]).length; });
  return {clubs:l.length,equipes:eq,enfants:en};
}
// Retire une inscription et rend les places au compteur public.
function plateauSupprimer(x,eid){
  var pageRef=window.fbDoc(window.fbDb,"plateau_pages",plateauPageId(eid));
  return window.fbGetDoc(pageRef).then(function(snap){
    var b=window.fbWriteBatch();
    b.delete(window.fbDoc(window.fbDb,"plateau_inscriptions",x._id));
    if(snap.exists()) b.update(pageRef,{nb:Math.max(0,(snap.data().nb||0)-(Number(x.equipes)||0))});
    return b.commit();
  });
}

// ── Côté club : fenêtre « Plateau baby » ─────────────────────────────
function plateauOuvrir(eid){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var s=gmSheet("Plateau baby : "+(e.titre||""));
  s.body.innerHTML='<div style="padding:24px;text-align:center;color:var(--mut);font-size:13px">Chargement…</div>';
  var pageRef=window.fbDoc(window.fbDb,"plateau_pages",plateauPageId(eid));
  // La page est publiée au premier passage (puis à chaque ouverture, pour reprendre date, lieu, maximum).
  plateauPublier(eid).then(function(){ return Promise.all([window.fbGetDoc(pageRef),plateauInscriptions(eid)]); }).then(function(r){
    plateauRendre(s,eid,r[0].exists()?r[0].data():{max:(e.plateau&&e.plateau.max)||12,nb:0,ouvert:true},r[1]);
  }).catch(function(err){
    s.body.innerHTML="";
    var m=document.createElement("div"); m.style.cssText="padding:20px;text-align:center;font-size:13px;color:var(--red)";
    m.textContent="Impossible d'ouvrir le plateau. Réessayez.";
    s.body.appendChild(m);
  });
}
function plateauRendre(s,eid,page,liste){ (typeof gmLienCourtPret==="function"?gmLienCourtPret([PLT_URL_BASE+encodeURIComponent(plateauPageId(eid))]):Promise.resolve()).then(function(){ plateauRendreCorps(s,eid,page,liste); }); }
function plateauRendreCorps(s,eid,page,liste){
  var e=getEvents().find(function(x){ return x.id===eid; })||{}, url=plateauLien(eid), t=plateauTotaux(liste);
  var max=Number(page.max)||12, nb=Number(page.nb)||t.equipes, ouvert=page.ouvert!==false;
  s.body.innerHTML="";
  function recharger(){ plateauOuvrirDans(s,eid); }
  // Chiffres
  var top=gmCard(); top.style.textAlign="center";
  var gros=document.createElement("div"); gros.style.cssText="font-size:34px;font-weight:900;color:var(--txt);line-height:1.1";
  gros.textContent=nb+" / "+max;
  var lg=document.createElement("div"); lg.style.cssText="font-size:12px;font-weight:800;text-transform:uppercase;letter-spacing:1px;color:var(--mut);margin-top:2px";
  lg.textContent="équipes inscrites";
  var det=document.createElement("div"); det.style.cssText="font-size:12.5px;color:var(--txt2);margin-top:6px";
  det.textContent=t.clubs+" club"+(t.clubs>1?"s":"")+" · "+t.enfants+" enfant"+(t.enfants>1?"s":"")+(nb>=max?" · Complet":"");
  top.appendChild(gros); top.appendChild(lg); top.appendChild(det);
  s.body.appendChild(top);
  // Ouverture / fermeture
  var etat=document.createElement("div"); etat.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.45";
  etat.textContent=ouvert?"Les inscriptions sont ouvertes : les clubs inscrivent leurs équipes avec le lien ci-dessous.":"Les inscriptions sont fermées : la page publique l'indique.";
  s.body.appendChild(etat);
  var rO=gmRow(s.body);
  rO.appendChild(gmBtn(ouvert?"Fermer les inscriptions":"Rouvrir les inscriptions",ouvert?"danger":"primary",function(btn){
    btn.disabled=true;
    plateauSauver(eid,{ouvert:!ouvert});
    plateauPublier(eid).then(recharger).catch(function(){ btn.disabled=false; askAlert("Enregistrement impossible. Réessayez."); });
  }));
  // Lien + QR
  gmSection(s.body,"Lien à envoyer aux clubs");
  var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
  var box=document.createElement("div"); box.style.cssText="background:var(--card);border:1.5px dashed var(--bdr);border-radius:var(--rs);padding:12px;font-size:12px;word-break:break-all;color:var(--txt);font-family:monospace";
  box.textContent=url;
  s.body.appendChild(qr); s.body.appendChild(box);
  if(typeof QRCode!=="undefined"){ try{ new QRCode(qr,{text:url,width:180,height:180,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(err){} } else qr.style.display="none";
  var row=gmRow(s.body), txt=clubLabel()+" : "+(e.titre||"Plateau baby")+(e.date?" le "+evtDateTxt(e):"")+". Inscrivez vos équipes et vos petits ici : "+url;
  row.appendChild(gmBtn("WhatsApp","primary",function(){ gmWhatsApp(txt); }));
  row.appendChild(gmBtn("SMS","soft",function(){ location.href="sms:?&body="+encodeURIComponent(txt); }));
  row.appendChild(gmBtn("Copier le lien","soft",function(){ copyToClipboard(url); }));
  // Clubs inscrits
  gmSection(s.body,"Clubs inscrits · "+t.clubs);
  gmRow(s.body).appendChild(gmBtn("+ Ajouter un club ou mes équipes","soft",function(){
    plateauFormulaire({clubId:window.CURRENT_CLUB_ID,eventId:String(eid),_id:plateauPageId(eid),max:max,nb:nb},recharger,true);
  }));
  if(!liste.length){
    var v=document.createElement("div"); v.style.cssText="font-size:13px;color:var(--mut);text-align:center;padding:14px 0";
    v.textContent="Aucun club inscrit pour l'instant. Envoyez le lien ci-dessus.";
    s.body.appendChild(v);
  }
  liste.forEach(function(x){
    var card=gmCard(); card.style.padding="10px 12px";
    var h=document.createElement("div"); h.style.cssText="font-size:13.5px;font-weight:800;color:var(--txt)";
    h.textContent=x.club+" · "+x.equipes+" équipe"+(x.equipes>1?"s":"");
    var sub=document.createElement("div"); sub.style.cssText="font-size:12px;color:var(--txt2);margin-top:2px";
    sub.textContent=x.contact+" · "+x.tel+(x.email?" · "+x.email:"")+" · "+(x.enfants||[]).length+" enfant"+((x.enfants||[]).length>1?"s":"");
    var en=document.createElement("div"); en.style.cssText="font-size:12px;color:var(--mut);margin-top:6px;line-height:1.5";
    en.textContent=(x.enfants||[]).map(function(c){ return c.p+" ("+c.a+")"; }).join(", ");
    card.appendChild(h); card.appendChild(sub); card.appendChild(en);
    var r=gmRow(card); r.style.marginTop="8px";
    r.appendChild(gmBtn("Appeler","soft",function(){ location.href="tel:"+String(x.tel).replace(/[^0-9+]/g,""); }));
    r.appendChild(gmBtn("Retirer","danger",function(btn){
      askConfirm("Retirer ce club ? Ses places seront rendues.").then(function(ok){
        if(!ok) return;
        btn.disabled=true;
        plateauSupprimer(x,eid).then(recharger).catch(function(){ btn.disabled=false; askAlert("Suppression impossible. Réessayez."); });
      });
    }));
    s.body.appendChild(card);
  });
  var rg=gmRow(s.body);
  rg.appendChild(gmBtn("Groupes & ateliers","primary",function(){ if(typeof pgOuvrir==="function") pgOuvrir(eid,liste); }));
  if(liste.length){
    var rp=gmRow(s.body);
    rp.appendChild(gmBtn("PDF de la liste (jour J)","primary",function(){ plateauPdf(eid,liste); }));
  }
}
// Recharge le contenu de la même fenêtre (après une action).
function plateauOuvrirDans(s,eid){
  var pageRef=window.fbDoc(window.fbDb,"plateau_pages",plateauPageId(eid));
  Promise.all([window.fbGetDoc(pageRef),plateauInscriptions(eid)]).then(function(r){
    if(!r[0].exists()) return;
    plateauRendre(s,eid,r[0].data(),r[1]);
  }).catch(function(){ askAlert("Mise à jour impossible. Fermez puis rouvrez le plateau."); });
}
// PDF : un bloc par club (équipes + enfants), à imprimer pour le jour J.
function plateauPdf(eid,liste){
  if(typeof window.jspdf==="undefined") return askAlert("Chargement du générateur PDF, réessayez dans quelques secondes");
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var doc=new window.jspdf.jsPDF(), rgb=clubPdfRgb(), W=210, y=16, t=plateauTotaux(liste);
  function entete(){
    doc.setFont("helvetica","bold"); doc.setFontSize(16); doc.setTextColor.apply(doc,rgb);
    doc.text(e.titre||"Plateau baby",12,y);
    doc.setFont("helvetica","normal"); doc.setFontSize(10); doc.setTextColor(110,110,110);
    doc.text(clubLabel("")+(e.date?"  -  "+new Date(e.date+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}):"")+(e.lieu?"  -  "+e.lieu:""),12,y+6);
    doc.text(t.clubs+" clubs  -  "+t.equipes+" équipes  -  "+t.enfants+" enfants",12,y+12);
    y+=20;
  }
  entete();
  liste.forEach(function(x){
    var noms=(x.enfants||[]).map(function(c){ return c.p+" ("+c.a+")"; }).join(", ");
    var lignes=doc.splitTextToSize(noms||"-",W-28);
    var h=16+lignes.length*4.6;
    if(y+h>282){ doc.addPage(); y=16; entete(); }
    doc.setFillColor.apply(doc,clubPdfTint(0.9)); doc.rect(12,y-5,W-24,7,"F");
    doc.setFont("helvetica","bold"); doc.setFontSize(11); doc.setTextColor(20,20,20);
    doc.text(x.club+"  -  "+x.equipes+" équipe"+(x.equipes>1?"s":""),14,y);
    doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(110,110,110);
    doc.text(x.contact+"  -  "+x.tel+(x.email?"  -  "+x.email:""),W-14,y,{align:"right"});
    y+=6;
    doc.setFontSize(10); doc.setTextColor(30,30,30);
    doc.text(lignes,14,y+1);
    y+=lignes.length*4.6+7;
  });
  doc.save(clubSlug()+"_plateau_baby.pdf");
}

// ── Côté public : page d'inscription des clubs (?plateau=clubId__eventId) ──
function showPlateauPublic(pid){
  pid=String(pid||"").replace(/[^a-z0-9_-]/gi,"").slice(0,140);
  if(typeof gmModePublic==="function") gmModePublic(true);
  stack=["plateau"]; showScr("plateau");
  var el=document.getElementById("plateau-public-content"); if(!el) return;
  el.innerHTML='<div style="padding:40px 20px;text-align:center;color:var(--mut)">Chargement…</div>';
  var n=0;
  (function attendre(){
    if(!window.fbGetDoc||!window.fbDb){ if(n++<60){ setTimeout(attendre,100); return; } el.innerHTML=essaiErreur("Connexion impossible. Réessayez dans un instant."); return; }
    window.fbGetDoc(window.fbDoc(window.fbDb,"plateau_pages",pid)).then(function(snap){
      if(!snap.exists()){ el.innerHTML=essaiErreur("Ce plateau n'existe pas ou n'est pas encore publié."); return; }
      var p=snap.data(); p._id=pid;
      window.CURRENT_CLUB_ID=p.clubId;
      window.CURRENT_CLUB={id:p.clubId,name:p.nom||"",logo:(typeof p.logo==="string"&&/^data:image\//.test(p.logo))?p.logo:null,couleur:p.couleur||null,couleur2:p.couleur2||null,liens:{}};
      if(typeof applyClubColor==="function") applyClubColor();
      try{ document.title=(p.titre||"Plateau baby")+" · "+(p.nom||""); }catch(err){}
      plateauRendrePublic(el,p);
    }).catch(function(){ el.innerHTML=essaiErreur("Connexion impossible. Réessayez dans un instant."); });
  })();
}
function plateauRendrePublic(el,p){
  var reste=Math.max(0,(Number(p.max)||0)-(Number(p.nb)||0));
  el.innerHTML=evtEntete(Object.assign({},p,{places:0,type:"plateau"}))+'<div style="padding:16px 16px 40px" id="plt-pub"></div>';
  var z=el.querySelector("#plt-pub");
  var st=document.createElement("div"); st.style.cssText="text-align:center;font-size:14px;font-weight:800;color:var(--txt);margin-bottom:6px";
  st.textContent=plateauPlacesTxt(p); z.appendChild(st);
  var ex=document.createElement("div"); ex.style.cssText="text-align:center;font-size:12.5px;color:var(--txt2);line-height:1.45;margin-bottom:14px";
  z.appendChild(ex);
  if(p.ouvert===false){ ex.textContent="Les inscriptions sont fermées. Contactez le club organisateur."; return; }
  if(!reste){ ex.textContent="Ce plateau a atteint son maximum d'équipes. Contactez le club organisateur pour une éventuelle liste d'attente."; return; }
  ex.textContent="Indiquez votre club, le nombre d'équipes que vous amenez et la liste de vos petits (prénom et année de naissance).";
  var bi=document.createElement("button"); bi.type="button"; bi.textContent="Inscrire mon club";
  bi.style.cssText="width:100%;padding:14px;border-radius:var(--rx);border:none;background:var(--dkg);color:#fff;font-size:15px;font-weight:900;cursor:pointer";
  bi.addEventListener("click",function(){ plateauFormulaire(p,function(nbAjoute){ p.nb=(Number(p.nb)||0)+nbAjoute; plateauRendrePublic(el,p); }); });
  z.appendChild(bi);
}
// Écrit l'inscription et monte le compteur dans la même opération (jamais au-delà du maximum).
function plateauInscrire(pid,data,essai,orga){
  essai=essai||0;
  var pageRef=window.fbDoc(window.fbDb,"plateau_pages",pid);
  return window.fbGetDoc(pageRef).then(function(snap){
    if(!snap.exists()) throw {code:"introuvable"};
    var p=snap.data();
    // Le club organisateur (staff) peut toujours ajouter un club ou ses équipes, même fermé ou complet.
    var reste=Math.max(0,(Number(p.max)||0)-(Number(p.nb)||0));
    if(!orga){
      if(p.ouvert===false) throw {code:"ferme"};
      if(data.equipes>reste) throw {code:"complet",reste:reste};
    }
    var code=plateauCode(), b=window.fbWriteBatch();
    b.set(window.fbDoc(window.fbDb,"plateau_inscriptions",code),Object.assign({},data,{at:window.fbServerTimestamp()}));
    b.update(pageRef,{nb:(Number(p.nb)||0)+data.equipes,dernier:code});
    return b.commit().then(function(){ return {code:code}; }).catch(function(err){
      if(essai<3) return plateauInscrire(pid,data,essai+1,orga); // compteur modifié entre-temps : on relit et on retente
      throw err;
    });
  });
}
function plateauFormulaire(p,apres,orga){
  var s=gmSheet(orga?"Ajouter un club ou mes équipes":"Inscrire mon club");
  var reste=Math.max(0,(Number(p.max)||0)-(Number(p.nb)||0)), maxEq=orga?PLT_MAX_EQUIPES_CLUB:Math.min(PLT_MAX_EQUIPES_CLUB,reste);
  var f=document.createElement("div");
  function champ(id,lab,attrs){ return '<div class="form-group"><label class="form-label" for="'+id+'">'+lab+'</label><input class="form-input" id="'+id+'" '+(attrs||"")+'></div>'; }
  var opts=""; for(var i=1;i<=maxEq;i++) opts+='<option value="'+i+'">'+i+'</option>';
  f.innerHTML=champ("pl-club","Club *",'maxlength="50"')+champ("pl-contact","Responsable (coach) *",'maxlength="60" placeholder="Prénom Nom"')+champ("pl-tel","Téléphone *",'type="tel" maxlength="20" autocomplete="tel"')+champ("pl-email",orga?"E-mail":"E-mail *",'type="email" maxlength="100" autocomplete="email"')+
    '<div class="form-group"><label class="form-label" for="pl-eq">Nombre d\'équipes *</label><select class="form-select" id="pl-eq">'+opts+'</select></div>';
  s.body.appendChild(f);
  if(orga){ var ic=document.getElementById("pl-club"); if(ic) ic.value=String((window.CURRENT_CLUB||{}).name||"").slice(0,50); }
  gmSection(s.body,orga?"Les petits":"Vos petits","Prénom et année de naissance (pas de nom de famille).");
  var zone=document.createElement("div"); s.body.appendChild(zone);
  var lignes=[];
  function ligne(){
    var r=document.createElement("div"); r.style.cssText="display:flex;gap:8px;margin-bottom:8px;align-items:center";
    var ip=document.createElement("input"); ip.className="form-input"; ip.placeholder="Prénom"; ip.maxLength=30; ip.style.flex="1";
    ip.setAttribute("aria-label","Prénom de l'enfant");
    var ia=document.createElement("input"); ia.className="form-input"; ia.type="number"; ia.inputMode="numeric"; ia.placeholder="Année"; ia.min=String(new Date().getFullYear()-25); ia.max=String(new Date().getFullYear()); ia.style.width="92px";
    ia.setAttribute("aria-label","Année de naissance");
    var sup=document.createElement("button"); sup.type="button"; sup.textContent="✕"; sup.setAttribute("aria-label","Retirer cette ligne");
    sup.style.cssText="width:30px;height:30px;border-radius:50%;background:var(--bdr);border:none;cursor:pointer;font-size:13px;color:var(--mut);flex-shrink:0";
    var o={p:ip,a:ia,r:r};
    sup.addEventListener("click",function(){ lignes.splice(lignes.indexOf(o),1); r.remove(); });
    r.appendChild(ip); r.appendChild(ia); r.appendChild(sup); zone.appendChild(r); lignes.push(o);
    return o;
  }
  ligne();
  var add=gmBtn("+ Ajouter un enfant","soft",function(){ if(lignes.length>=PLT_MAX_ENFANTS) return askAlert("60 enfants au maximum par inscription."); ligne().p.focus(); });
  s.body.appendChild(add);
  gmRow(s.body).appendChild(gmBtn("Envoyer l'inscription","primary",function(btn){
    function v(id){ return String((document.getElementById(id)||{}).value||"").trim(); }
    var enfants=plateauEnfantsNet(lignes.map(function(o){ return {p:o.p.value,a:o.a.value}; }));
    var d={clubId:p.clubId,eventId:p.eventId,club:v("pl-club").slice(0,50),contact:v("pl-contact").slice(0,60),tel:v("pl-tel").slice(0,20),equipes:parseInt(v("pl-eq"),10)||1,enfants:enfants};
    var mel=v("pl-email").slice(0,100); if(mel) d.email=mel;
    if(!d.club||!d.contact||!d.tel||(!orga&&!mel)) return askAlert("Remplissez les champs marqués d'une étoile.");
    if(mel&&!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(mel)) return askAlert("Adresse e-mail invalide.");
    if(!/^[+]?[0-9 .]{8,20}$/.test(d.tel)) return askAlert("Numéro de téléphone invalide.");
    var err=plateauEnfantsErreur(enfants); if(err) return askAlert(err);
    btn.disabled=true;
    plateauInscrire(p._id||(p.clubId+"__"+p.eventId),d,0,orga).then(function(r){
      s.body.innerHTML='<div style="text-align:center;padding:20px 6px"><div style="font-size:18px;font-weight:900;color:var(--txt)">✅ '+(orga?"Club ajouté":"Club inscrit")+'</div>'+
        '<div style="font-size:13px;color:var(--txt2);margin-top:8px;line-height:1.5">'+authEsc(d.club)+' : '+d.equipes+' équipe'+(d.equipes>1?'s':'')+', '+enfants.length+' enfant'+(enfants.length>1?'s':'')+'.<br>'+(orga?"C\'est enregistré dans la liste.":"Le club organisateur a bien reçu votre inscription.")+'</div>'+
        '<div style="margin-top:14px;font-size:11px;color:var(--mut)">Référence : '+authEsc(r.code)+'</div></div>';
      gmRow(s.body).appendChild(gmBtn("Fermer","primary",function(){ s.modal.remove(); }));
      if(apres) apres(d.equipes);
    }).catch(function(e){
      btn.disabled=false;
      if(e&&e.code==="complet") askAlert(e.reste?"Il ne reste que "+e.reste+" place"+(e.reste>1?"s":"")+" : réduisez le nombre d'équipes.":"Ce plateau est complet.");
      else if(e&&e.code==="ferme") askAlert("Les inscriptions sont fermées.");
      else askAlert("Envoi impossible : le plateau est peut-être complet ou fermé. Rechargez la page et réessayez.");
    });
  }));
}
