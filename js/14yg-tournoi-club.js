/* ===== 14yg-tournoi-club.js — Joueurs du club sur un tournoi =====
   e.trn.club = { cats:{ "U13":{d:"AAAA-MM-JJ",h:"09:00"} }, dem:{ playerId:catégorie }, lim:ms }
   - Le dirigeant choisit les catégories concernées (jour et heure de chacune).
   - Le coach coche ses joueurs (un joueur d'une catégorie en dessous = surclassement validé) et prévient les parents.
   - Le parent répond Oui / Non ; la réponse est la fiche checkins/{eventId}_{playerId}. Modifiable jusqu'à 3 jours
     avant le tournoi (lim, contrôlée aussi par les règles) ; ensuite seul l'encadrement peut la changer.
   - Un parent dont l'enfant n'est pas concerné voit « Réservé aux … ». */

function tclubDe(e){ var c=(e&&e.trn&&e.trn.club)||{}; return {cats:c.cats||{}, dem:c.dem||{}, lim:Number(c.lim)||0}; }
function tclubCats(e){ return Object.keys(tclubDe(e).cats); }
// Limite des réponses : le soir, 3 jours avant le premier jour concerné.
function tclubLimite(cats,defaut){
  var jours=Object.keys(cats||{}).map(function(k){ return cats[k].d||defaut; }).filter(Boolean).sort();
  if(!jours.length) return 0;
  var d=new Date(jours[0]+"T23:59:59"); d.setDate(d.getDate()-3); return d.getTime();
}
// 0 = joueur de la catégorie ; 1 = une catégorie en dessous (surclassement) ; -1 = non.
function tclubEcart(p,cat){
  var n=trnCatNiv(cat), m=trnCatNiv((p&&p.cat)||""), g=trnGenreCat(cat);
  if(n==null||m==null||((g==="F"||g==="M")&&p.genre&&p.genre!==g)) return -1;
  return n===m?0:(n-m===1?1:-1);
}
// Catégorie dans laquelle ce joueur peut répondre : la sienne, ou celle où le coach l'a demandé.
function tclubCatDe(e,p){
  var c=tclubDe(e), dem=c.dem[String(p.id)];
  if(dem&&c.cats[dem]) return dem;
  return Object.keys(c.cats).filter(function(k){ return tclubEcart(p,k)===0; })[0]||"";
}
function tclubTournois(){
  var auj=gmJourIso();
  return getEvents().filter(function(e){ return e.type==="tournoi"&&!e.cancelled&&(e.dateFin||e.date)>=auj&&tclubCats(e).length; })
    .sort(function(a,b){ return a.date<b.date?-1:1; });
}
function tclubQuand(e,cat){
  var x=tclubDe(e).cats[cat]||{}, d=x.d||e.date;
  return [d?new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}):"",x.h||"",e.lieu||""].filter(Boolean).join(" · ");
}
function tclubReponse(eid,pid){ return repStatut(repDe(eid,pid)); }
function tclubRepondre(eid,pid,statut){
  var e=getEvents().filter(function(x){ return x.id===eid; })[0]; if(!e) return Promise.resolve();
  var staff=isStaffUser(), lim=tclubDe(e).lim;
  if(!staff&&lim&&Date.now()>lim){ showToast("La date limite est passée : voyez le coach."); return Promise.resolve(); }
  var doc={eventId:String(eid),playerId:String(pid),playerName:repNom(pid),eventTitre:e.titre||"",eventDate:e.date||"",
    status:statut,ts:window.fbServerTimestamp?window.fbServerTimestamp():new Date(),source:staff?"coach":"parent"};
  var id=repId(eid,pid), l=getReponses().filter(function(r){ return r.id!==id; });
  l.push({id:id,eventId:doc.eventId,playerId:doc.playerId,statut:statut,motif:""});
  localStorage.setItem("asmb_checkins",JSON.stringify(l));
  if(!window.fbSetDoc||!window.fbDb) return Promise.resolve();
  return window.fbSetDoc(window.fbDoc(window.fbDb,"checkins",id),doc).catch(function(){ showToast("Réponse non enregistrée, réessayez"); });
}

// ── Parents (accueil) ─────────────────────────────────────────────────
function tclubRepondreAccueil(eid,pid,statut){ tclubRepondre(eid,pid,statut).then(function(){ if(typeof buildParentHome==="function") buildParentHome(); }); }
function tclubCartesParent(enfants){
  if(!enfants||!enfants.length) return "";
  return tclubTournois().slice(0,3).map(function(e){
    var c=tclubDe(e), ouvert=!c.lim||Date.now()<=c.lim, lignes="";
    enfants.forEach(function(p){
      var cat=tclubCatDe(e,p); if(!cat) return;
      var st=tclubReponse(e.id,p.id), nom=p.prenom||p.nom||"";
      var bouton=function(v,t,coul){ var on=st===v; return '<button type="button" onclick="tclubRepondreAccueil('+gmJs(e.id)+','+gmJs(p.id)+',\''+v+'\')" style="flex:1;padding:11px;border-radius:12px;font-size:14px;font-weight:900;cursor:pointer;border:2px solid '+coul+';background:'+(on?coul:"transparent")+';color:'+(on?"#fff":coul)+'">'+t+'</button>'; };
      lignes+='<div style="margin-top:10px"><div style="font-size:14px;font-weight:800;color:var(--txt)">'+authEsc(gmT("{n} participe ?").replace("{n}",nom))+'</div>'+
        '<div style="font-size:12.5px;color:var(--mut);margin:2px 0 8px" data-notr>'+authEsc(tclubQuand(e,cat))+'</div>'+
        (ouvert?'<div style="display:flex;gap:8px">'+bouton("present","✓ Oui","#1f7a46")+bouton("absent","✕ Non","#C0392B")+'</div>':'')+
        (st?'<div style="font-size:12.5px;font-weight:800;margin-top:6px;color:'+(st==="present"?"#1f7a46":"#C0392B")+'">'+(st==="present"?"✓ Inscrit":"✕ Ne participe pas")+'</div>':'')+
        '<div style="font-size:11.5px;color:var(--mut);margin-top:4px">'+(ouvert?(c.lim?authEsc(gmT("Réponse modifiable jusqu'au {d}.").replace("{d}",new Date(c.lim).toLocaleDateString("fr-FR",{day:"numeric",month:"long"}))):''):"La date limite est passée : voyez le coach.")+'</div></div>';
    });
    if(!lignes) lignes='<div style="display:inline-block;margin-top:8px;background:var(--bdr);color:var(--txt);font-size:12.5px;font-weight:800;border-radius:10px;padding:7px 11px">'+authEsc(gmT("Réservé aux {c}").replace("{c}",tclubCats(e).join(", ")))+'</div>';
    return '<div class="tclub-parent" style="margin-top:12px;background:var(--card);border:1px solid var(--bdr);border-left:4px solid #E8670A;border-radius:var(--r);padding:16px">'+
      '<div style="font-size:10px;font-weight:800;color:#E8670A;text-transform:uppercase;letter-spacing:1px">Tournoi du club</div>'+
      '<div style="font-size:16px;font-weight:900;color:var(--txt);margin-top:6px" data-notr>'+authEsc(e.titre||"")+'</div>'+lignes+'</div>';
  }).join("");
}

// ── Coach (carte sur « Mon équipe ») ──────────────────────────────────
function tclubCarteCoach(team){
  if(!team) return "";
  var niv=trnCatNiv(team.cat||team.name);
  return tclubTournois().filter(function(e){ return tclubCats(e).some(function(k){ return niv!=null&&trnCatNiv(k)===niv; }); }).slice(0,3).map(function(e){
    return '<button type="button" class="tclub-coach" onclick="tclubOuvrir('+gmJs(e.id)+')" style="display:block;width:100%;text-align:left;margin-top:10px;background:var(--card);border:1px solid var(--bdr);border-left:4px solid #E8670A;border-radius:var(--r);padding:14px;cursor:pointer;color:var(--txt)">'+
      '<div style="font-size:10px;font-weight:800;color:#E8670A;text-transform:uppercase;letter-spacing:1px">Tournoi du club</div>'+
      '<div style="font-size:15px;font-weight:900;margin-top:4px" data-notr>'+authEsc(e.titre||"")+'</div>'+
      '<div style="font-size:12.5px;font-weight:800;margin-top:4px;color:var(--dkg)">Inscrire mes joueurs ›</div></button>';
  }).join("");
}

// ── Fenêtre « Joueurs du club » (dirigeant et coach) ──────────────────
function tclubSauver(eid,maj){
  var events=getEvents(), e=events.filter(function(x){ return x.id===eid; })[0]; if(!e) return;
  var c=Object.assign(tclubDe(e),maj); c.lim=tclubLimite(c.cats,e.date);
  e.trn=Object.assign({},e.trn||{},{club:c});
  saveEvents(events);
}
function tclubEl(tag,css,texte){ var x=document.createElement(tag); if(css) x.style.cssText=css; if(texte!=null) x.textContent=texte; return x; }
function tclubOuvrir(eid){
  var e0=getEvents().filter(function(x){ return x.id===eid; })[0]; if(!e0) return;
  var s=gmSheet("Joueurs du club"), zone=tclubEl("div"); s.body.appendChild(zone);
  var dirigeant=((window.ASMB_USER&&window.ASMB_USER.roles)||[]).indexOf("dirigeant")>=0, coches={}, reglage=false;
  function ev(){ return getEvents().filter(function(x){ return x.id===eid; })[0]||e0; }
  function reglages(){
    var e=ev(), c=tclubDe(e), tr=e.trn||{};
    var choix=Object.keys(c.cats).concat((tr.inscr&&tr.inscr.cats)||[],trnCatsDe(tr.equipes||[]),getTeams().map(function(t){ return t.cat; }))
      .filter(function(k,i,a){ return k&&trnCatNiv(k)!=null&&a.indexOf(k)===i; }).sort(function(a,b){ return trnCatNiv(a)-trnCatNiv(b)||a.localeCompare(b); });
    var etat={}; Object.keys(c.cats).forEach(function(k){ etat[k]=Object.assign({},c.cats[k]); });
    zone.appendChild(tclubEl("div","font-size:12.5px;color:var(--txt2);margin-bottom:8px","Catégories concernées, avec leur jour et leur heure."));
    choix.forEach(function(k){
      var l=tclubEl("div","display:flex;gap:8px;align-items:center;margin-bottom:8px;flex-wrap:wrap");
      var lab=tclubEl("label","display:flex;gap:8px;align-items:center;min-width:92px;font-weight:800;color:var(--txt)");
      var cb=tclubEl("input"); cb.type="checkbox"; cb.checked=!!etat[k]; cb.value=k; cb.className="tclub-cat";
      lab.appendChild(cb); var n=tclubEl("span",null,k); n.setAttribute("data-notr",""); lab.appendChild(n);
      var d=tclubEl("input","flex:1;min-width:130px"); d.type="date"; d.className="form-input"; d.value=(etat[k]&&etat[k].d)||e.date||""; d.setAttribute("aria-label","Date");
      var h=tclubEl("input","width:100px;flex:0 0 100px"); h.type="time"; h.className="form-input"; h.value=(etat[k]&&etat[k].h)||""; h.setAttribute("aria-label","Heure");
      function lire(){ if(cb.checked) etat[k]={d:d.value,h:h.value}; else delete etat[k]; d.disabled=h.disabled=!cb.checked; }
      [cb,d,h].forEach(function(z){ z.addEventListener("change",lire); }); d.disabled=h.disabled=!cb.checked;
      l.appendChild(lab); l.appendChild(d); l.appendChild(h); zone.appendChild(l);
    });
    gmRow(zone).appendChild(gmBtn("Enregistrer les catégories","primary",function(){ tclubSauver(eid,{cats:etat}); reglage=false; peindre(); }));
  }
  function joueurs(cat){
    var e=ev(), c=tclubDe(e), tous=getPlayersForEvent({});
    var mes={}; if(!dirigeant) getTeams().filter(function(t){ return getCoachTeams().map(String).indexOf(String(t.id))>=0; }).forEach(function(t){ getPlayersForTeam(t).forEach(function(p){ mes[p.id]=1; }); });
    var tri=function(a,b){ return String(a.prenom||"").localeCompare(String(b.prenom||"")); };
    // Le coach voit ses joueurs de la catégorie, et tous ceux d'en dessous (surclassement).
    var liste=tous.filter(function(p){ return tclubEcart(p,cat)===0&&(dirigeant||mes[p.id]); }).sort(tri);
    var sur=tous.filter(function(p){ return tclubEcart(p,cat)===1; }).sort(tri);
    var demandes=tous.filter(function(p){ var st=tclubReponse(eid,p.id); return c.dem[p.id]===cat||(st&&tclubEcart(p,cat)===0); }).sort(tri);
    gmSection(zone,cat);
    var q=tclubEl("div","font-size:12.5px;color:var(--mut);margin-bottom:8px",tclubQuand(e,cat)); q.setAttribute("data-notr",""); zone.appendChild(q);
    if(demandes.length){
      var n={present:0,absent:0,"":0}; demandes.forEach(function(p){ n[tclubReponse(eid,p.id)]++; });
      zone.appendChild(tclubEl("div","font-weight:900;font-size:13px;color:var(--txt);margin-bottom:6px",gmT("{o} oui · {n} non · {a} en attente").replace("{o}",n.present).replace("{n}",n.absent).replace("{a}",n[""])));
      demandes.forEach(function(p){
        var st=tclubReponse(eid,p.id);
        var b=tclubEl("button","display:flex;justify-content:space-between;width:100%;gap:8px;padding:10px 12px;margin-bottom:6px;border-radius:10px;border:1px solid var(--bdr);background:var(--card);color:var(--txt);cursor:pointer;text-align:left"); b.type="button";
        var nom=tclubEl("b",null,(p.prenom||"")+" "+(p.nom||"")); nom.setAttribute("data-notr",""); b.appendChild(nom);
        b.appendChild(tclubEl("span","font-weight:800;font-size:12.5px;color:"+(st==="present"?"#1f7a46":st==="absent"?"#C0392B":"#8a6d00"),st==="present"?"✓ Inscrit":st==="absent"?"✕ Non":"⏳ En attente"));
        // Parent sans compte : le coach note sa réponse.
        b.addEventListener("click",function(){ askConfirm(gmT("Noter « {r} » pour {n} ?").replace("{r}",st==="present"?"Non":"Oui").replace("{n}",p.prenom||p.nom),{confirmText:"Enregistrer"}).then(function(ok){ if(ok) tclubRepondre(eid,p.id,st==="present"?"absent":"present").then(peindre); }); });
        zone.appendChild(b);
      });
    }
    var reste=function(l){ return l.filter(function(p){ return !demandes.some(function(x){ return x.id===p.id; }); }); };
    function cases(l,titre){
      if(!l.length) return;
      var d=tclubEl("details","margin-bottom:8px"); if(!titre) d.open=true;
      d.appendChild(tclubEl("summary","font-weight:800;font-size:13px;color:var(--txt);cursor:pointer;padding:6px 0",titre||"Joueurs à demander"));
      l.forEach(function(p){
        var lab=tclubEl("label","display:flex;justify-content:space-between;gap:8px;padding:9px 12px;margin-bottom:6px;border-radius:10px;border:1px solid var(--bdr);background:var(--card);color:var(--txt);cursor:pointer");
        var nom=tclubEl("span","font-weight:700",(p.prenom||"")+" "+(p.nom||"")+(titre?" · "+(p.cat||""):"")); nom.setAttribute("data-notr","");
        var cb=tclubEl("input"); cb.type="checkbox"; cb.className="tclub-joueur"; cb.value=p.id; cb.checked=!!coches[p.id];
        cb.addEventListener("change",function(){ if(cb.checked) coches[p.id]=cat; else delete coches[p.id]; });
        lab.appendChild(nom); lab.appendChild(cb); d.appendChild(lab);
      });
      zone.appendChild(d);
    }
    cases(reste(liste),""); cases(reste(sur),"Surclassement (catégorie en dessous)");
    var oui=demandes.filter(function(p){ return tclubReponse(eid,p.id)==="present"; });
    if(oui.length) gmRow(zone).appendChild(gmBtn("Mettre les inscrits dans une équipe","soft",function(){ tclubEquipe(eid,cat,oui); }));
  }
  function demander(){
    var ids=Object.keys(coches); if(!ids.length) return askAlert("Cochez au moins un joueur.");
    var dem=Object.assign({},tclubDe(ev()).dem); ids.forEach(function(id){ dem[id]=coches[id]; });
    tclubSauver(eid,{dem:dem});
    // Message dans le canal de chaque équipe concernée (les parents y sont prévenus).
    var canaux={}; getTeams().forEach(function(t){ if((t.members||[]).map(String).some(function(m){ return ids.indexOf(m)>=0; })) canaux[findChannelForTeamText(t.name)]=1; });
    if(!window.GM_DEMO&&window.fbAddDoc) Object.keys(canaux).forEach(function(ch){ if(ch&&ch!=="undefined") window.fbAddDoc(window.fbCollection(window.fbDb,"channels",ch,"messages"),{text:tclubMessage(ev()),pseudo:clubPseudo("Tournoi"),ts:window.fbServerTimestamp()}).catch(function(){}); });
    coches={}; showToast("Parents prévenus"); peindre();
  }
  function peindre(){
    zone.innerHTML="";
    var e=ev(), cats=tclubCats(e).sort(function(a,b){ return (trnCatNiv(a)||0)-(trnCatNiv(b)||0); });
    var t=tclubEl("div","font-size:16px;font-weight:900;color:var(--txt);margin-bottom:8px",e.titre||""); t.setAttribute("data-notr",""); zone.appendChild(t);
    if(dirigeant&&(reglage||!cats.length)) return reglages();
    if(!cats.length){ zone.appendChild(tclubEl("div","color:var(--mut)","Le dirigeant n'a pas encore choisi les catégories.")); return; }
    if(dirigeant) gmRow(zone).appendChild(gmBtn("Modifier les catégories","soft",function(){ reglage=true; peindre(); }));
    cats.forEach(joueurs);
    var r=gmRow(zone); r.style.marginTop="12px";
    r.appendChild(gmBtn("Demander aux parents","primary",demander));
    r.appendChild(gmBtn("Partager sur WhatsApp","soft",function(){ gmWhatsApp(tclubMessage(ev())); }));
    if(typeof evtAffiche==="function") r.appendChild(gmBtn("Affiche","soft",function(){ s.modal.remove(); evtAffiche(eid); }));
  }
  peindre();
}
// Message envoyé aux familles (canal d'équipe et WhatsApp).
function tclubMessage(e){
  return "🏀 "+(e.titre||"Tournoi")+" : "+tclubCats(e).map(function(k){ return k+", "+tclubQuand(e,k); }).join(" / ")+". Votre enfant participe ? Répondez Oui ou Non sur l'accueil de l'appli.";
}
// Les « Oui » d'une catégorie deviennent une équipe du tournoi (numéro et prénom seulement).
function tclubEquipe(eid,cat,ps){
  var c=trnCfg(getEvents().filter(function(x){ return x.id===eid; })[0]), id="club_"+String(cat).replace(/[^A-Za-z0-9]/g,"");
  var js=trnJoueursNet(ps.map(function(p){ return {n:p.maillot||"",p:p.prenom||p.nom||""}; })), eq=c.equipes.slice();
  var i=eq.findIndex(function(q){ return q.id===id; });
  if(i>=0) eq[i]=Object.assign({},eq[i],{joueurs:js});
  else { var nom=((window.CURRENT_CLUB&&window.CURRENT_CLUB.name)||"Club").slice(0,32)+" "+cat; eq.push({id:id,nom:nom.slice(0,40),club:((window.CURRENT_CLUB&&window.CURRENT_CLUB.name)||"").slice(0,50),cat:cat,source:"club",joueurs:js}); }
  trnSauver(eid,{equipes:eq}); showToast("Équipe du tournoi mise à jour");
}
