/* ===== 14z-ag.js — Assemblée générale : feuille de présence signée, procurations, quorum, votes, PDF =====
   Événement de type « ag ». Réglages dans e.ag : {nature ordinaire|extraordinaire, membres (convoqués),
   quorum (%), maxPouvoirs, resolutions:[{id, texte, mainLevee:{pour,contre,abst}}]}.
   Page publique (sans compte) : ?ag=<clubId__eventId> (chacun sur son téléphone, QR code à l'entrée)
   ou &t=1 (mode tablette : l'appareil du club passe de main en main, le formulaire se vide après chaque signature).
   Tout le monde peut signer (nom libre, choix d'Ahmed du 15/12/2026) ; chaque présent peut déclarer des
   procurations (pouvoirs) dans la limite fixée.
   Collections globales :
     ag_pages/{pid}      infos publiques + émargement ouvert (actif) + vote en cours (voteOuvert) — staff écrit, get public
     ag_presences/{id}   {clubId, eventId, nom, pouvoirs[], signature, mode, jeton, at} — création publique, lecture staff
     ag_votes/{presId__resId}  {clubId, eventId, presenceId, resId, choix, jeton, at} — création publique si le vote est ouvert
     ag_codes/{pid}      {clubId, eventId, code} — code de séance (8 lettres et chiffres), staff seul (jamais lisible par le public) ;
                         exigé dans chaque signature (`code`) dès que ce document existe (règles). Le lien WhatsApp ne suffit plus :
                         le code se donne dans la salle (écran) ou en visio, et se change à tout moment.
   Clôture (1.80.0) : ag_pages.cloture + clotureLe ; plus de signature ni de retrait ; la rouvrir ajoute une date à `reouvertures`
   (visible sur la feuille PDF). Fermeture automatique : ag_pages.finMs (règles : plus de signature après).
   Poids d'un vote = 1 + nombre de pouvoirs. Le staff peut ajouter un vote à main levée par résolution. */

var AG_CHOIX={pour:"Pour",contre:"Contre",abst:"Abstention"};
// Majorité requise, calculée sur les suffrages exprimés (pour + contre, abstentions écartées).
var AG_MAJ={"simple":{lib:"Majorité simple (plus de pour que de contre)",num:1,den:2,strict:true},"2/3":{lib:"Majorité des 2/3",num:2,den:3},"3/4":{lib:"Majorité des 3/4",num:3,den:4},"absolue":{lib:"Majorité absolue (plus de la moitié des présents et représentés)",abs:true}};
function agMajLib(m){ return (AG_MAJ[m]||AG_MAJ.simple).lib; }
function agPageId(eid){ return window.CURRENT_CLUB_ID+"__"+String(eid); }
function agLien(eid,tablette,code){ return "https://generalmanagerapp.fr/?ag="+encodeURIComponent(agPageId(eid))+(tablette?"&t=1"+(code?"&c="+encodeURIComponent(code):""):""); }
// Code de séance : 8 lettres et chiffres tirés au hasard (jamais dans la page publique, voir ag_codes). 6 chiffres se
// devinaient en essayant tout pendant la séance ; les anciens codes à 6 chiffres restent acceptés.
function agCodeNouveau(){
  var A="ABCDEFGHJKLMNPQRSTUVWXYZ23456789", o=new Uint8Array(8); crypto.getRandomValues(o);
  return Array.prototype.map.call(o,function(x){ return A.charAt(x%32); }).join("");
}
function agCodeTxt(c){ c=String(c||""); return c.length===6?c.slice(0,3)+" "+c.slice(3):c.length===8?c.slice(0,4)+" "+c.slice(4):c; }
// Heure de fin proposée d'après l'heure de l'événement (« 19h - 21h » → « 21:00 »).
function agHeureFinDefaut(e){
  var m=String((e&&e.heure)||"").match(/(\d{1,2})h(\d{2})?/g); if(!m||m.length<2) return "";
  var x=m[m.length-1].match(/(\d{1,2})h(\d{2})?/); return ("0"+x[1]).slice(-2)+":"+(x[2]||"00");
}
// Moment de fin (ms) : date de l'événement + heure de fin ; 0 = pas de fermeture automatique.
function agFinMs(e,c){
  var d=String((e&&e.date)||"").match(/^(\d{4})-(\d{2})-(\d{2})$/), h=String((c&&c.heureFin)||"").match(/^(\d{2}):(\d{2})$/);
  if(!d||!h) return 0;
  return new Date(+d[1],+d[2]-1,+d[3],+h[1],+h[2],0).getTime();
}
function agDateHeure(ms){ var d=new Date(ms); return d.toLocaleDateString("fr-FR")+" à "+d.toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}); }
function agCfg(e){
  var a=(e&&e.ag)||{};
  var nature=a.nature==="extraordinaire"?"extraordinaire":"ordinaire";
  return {nature:nature, majorite:AG_MAJ[a.majorite]?a.majorite:(nature==="extraordinaire"?"2/3":"simple"), quorumOn:a.quorumOn===true, heureMasquee:a.heureMasquee===true, heureFin:/^\d{2}:\d{2}$/.test(a.heureFin||"")?a.heureFin:"", membres:Math.max(0,parseInt(a.membres,10)||0),
    quorum:Math.max(0,Math.min(100,a.quorum!=null?parseInt(a.quorum,10)||0:25)), maxPouvoirs:Math.max(0,Math.min(10,a.maxPouvoirs!=null?parseInt(a.maxPouvoirs,10)||0:2)),
    points:(a.points||[]).map(function(t){ return String(t||"").trim().slice(0,120); }).filter(Boolean).slice(0,30),
    resolutions:(a.resolutions||[]).filter(function(r){ return r&&r.id&&r.texte; }).slice(0,30)};
}
function agSauver(eid,maj){
  var events=getEvents(), e=events.find(function(x){ return x.id===eid; }); if(!e) return null;
  e.ag=Object.assign({},e.ag||{},maj); saveEvents(events); return e;
}
// Voix d'un présent = lui + ses pouvoirs.
function agVoix(p){ return 1+((p&&p.pouvoirs)||[]).length; }
// Quorum : voix présentes et représentées / membres convoqués.
function agQuorum(presences,cfg){
  var voix=presences.reduce(function(t,p){ return t+agVoix(p); },0), besoin=cfg.quorumOn&&cfg.membres?Math.ceil(cfg.membres*cfg.quorum/100):0;
  return {presents:presences.length, pouvoirs:voix-presences.length, voix:voix, besoin:besoin, atteint:besoin>0?voix>=besoin:null};
}
// Résultat d'une résolution : votes électroniques pondérés + vote à main levée saisi par le staff.
function agResultat(res,votes,presences,majorite){
  var poids={}; presences.forEach(function(p){ poids[p._id]=agVoix(p); });
  if(res.candidats&&res.candidats.length) return agElection(res,votes,poids);
  var o={pour:0,contre:0,abst:0};
  votes.forEach(function(v){ if(v.resId===res.id&&o[v.choix]!=null&&poids[v.presenceId]) o[v.choix]+=poids[v.presenceId]; });
  var m=res.mainLevee||{}; ["pour","contre","abst"].forEach(function(k){ o[k]+=Math.max(0,parseInt(m[k],10)||0); });
  o.exprimes=o.pour+o.contre;
  var M=AG_MAJ[res.majorite]||AG_MAJ[majorite]||AG_MAJ.simple;
  if(M.abs){
    // Base : toutes les voix présentes et représentées, qu'elles aient voté ou non.
    var base=Math.max(presences.reduce(function(t,p){ return t+agVoix(p); },0),o.pour+o.contre+o.abst);
    o.adoptee=base>0&&o.pour*2>base;
  } else o.adoptee=o.exprimes>0&&(M.strict?o.pour*M.den>o.exprimes*M.num:o.pour*M.den>=o.exprimes*M.num);
  return o;
}
// Élection à la majorité relative : les « sieges » premiers sont élus ; une égalité à la dernière place ne départage personne.
function agElection(res,votes,poids){
  var sieges=Math.max(1,parseInt(res.sieges,10)||1), n=res.candidats.map(function(){ return 0; }), votants=0;
  votes.forEach(function(v){
    if(v.resId!==res.id||!poids[v.presenceId]) return;
    var vus={}, pris=0;
    String(v.choix).split(".").forEach(function(c){
      var m=c.match(/^c(\d{1,2})$/); if(!m||+m[1]>=n.length||vus[c]||pris>=sieges) return;
      vus[c]=true; pris++; n[+m[1]]+=poids[v.presenceId];
    });
    votants+=poids[v.presenceId];
  });
  var mv=(res.mainLevee||{}).voix||[]; n=n.map(function(x,i){ return x+Math.max(0,parseInt(mv[i],10)||0); });
  var tri=n.slice().sort(function(a,b){ return b-a; }), seuil=tri[Math.min(sieges,tri.length)-1], suivant=tri.length>sieges?tri[sieges]:-1;
  var egalite=seuil>0&&suivant===seuil;
  return {election:true, sieges:sieges, votants:votants, egalite:egalite,
    liste:res.candidats.map(function(nom,i){ return {nom:nom, voix:n[i], elu:n[i]>0&&(egalite?n[i]>seuil:n[i]>=seuil)}; }).sort(function(a,b){ return b.voix-a.voix; })};
}
// Résultat en une ligne de texte (PDF, PV).
function agResultatTxt(o){
  if(o.election) return o.liste.map(function(c){ return c.nom+" : "+c.voix+(c.elu?" (élu)":""); }).join(" - ")+(o.egalite?" - égalité à départager":"");
  return "Pour "+o.pour+" - Contre "+o.contre+" - Abstention "+o.abst+(o.exprimes?" - "+(o.adoptee?"adoptée":"rejetée"):"");
}

function agResultatHtml(o){
  if(o.election) return o.liste.map(function(c){ return '<div style="display:flex;gap:8px;font-size:13px;font-weight:800;color:var(--txt);padding:3px 0"><span style="flex:1;min-width:0" data-notr>'+authEsc(c.nom)+'</span>'+(c.elu?'<span style="color:var(--grn)">Élu</span>':'')+'<span>'+c.voix+'</span></div>'; }).join("")+
    (o.egalite?'<div style="font-size:12px;font-weight:800;color:#E8670A">Égalité : à départager</div>':'');
  return '<div style="display:flex;gap:8px;flex-wrap:wrap;font-size:13px;font-weight:800"><span style="color:var(--grn)">Pour '+o.pour+'</span><span style="color:var(--red)">Contre '+o.contre+'</span><span style="color:var(--mut)">Abstention '+o.abst+'</span>'+
    (o.exprimes?'<span style="margin-left:auto;color:'+(o.adoptee?"var(--grn)":"var(--red)")+'">'+(o.adoptee?"Adoptée":"Rejetée")+'</span>':'')+'</div>';
}

// ── Carte du Planning ───────────────────────────────────────────────
function agBoutonCarte(e){
  if(!e||e.type!=="ag") return "";
  var h="<button onclick=\"agEmarger('"+gmJs(e.id)+"')\" style=\"margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:var(--dkg);color:#fff;font-size:10px;font-weight:700;border:none;cursor:pointer\">Je signe ma présence</button>";
  if(typeof isStaffUser==="function"&&isStaffUser()) h+="<button onclick=\"agOuvrir('"+gmJs(e.id)+"')\" style=\"margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:#0B7285;color:#fff;font-size:10px;font-weight:700;border:none;cursor:pointer\">Émargement · votes</button>";
  // Secrétaire qui n'est pas coach : le PV seulement (les réglages de l'AG restent au staff).
  else if(typeof pvPeut==="function"&&pvPeut()) h+="<button onclick=\"pvOuvrir('"+gmJs(e.id)+"')\" style=\"margin-top:8px;margin-right:6px;padding:6px 12px;border-radius:20px;background:#0B7285;color:#fff;font-size:10px;font-weight:700;border:none;cursor:pointer\">PV de l'AG</button>";
  return h;
}
// Émargement depuis l'appli (compte connecté) : même formulaire que la page publique, mais ouvert par-dessus l'écran, sans changer de lien.
function agEmarger(eid){
  var ov=document.getElementById("ag-dans-appli"); if(ov) ov.remove();
  ov=document.createElement("div"); ov.id="ag-dans-appli";
  ov.style.cssText="position:fixed;inset:0;z-index:300;background:var(--bg);overflow-y:auto;-webkit-overflow-scrolling:touch";
  var fer=document.createElement("button"); fer.textContent="✕"; fer.setAttribute("aria-label","Fermer"); fer.style.cssText="position:fixed;top:10px;right:10px;z-index:301;width:38px;height:38px;border-radius:50%;border:none;background:rgba(0,0,0,.4);color:#fff;font-size:18px;cursor:pointer";
  fer.onclick=function(){ ov.remove(); };
  var zone=document.createElement("div"); ov.appendChild(zone); ov.appendChild(fer); document.body.appendChild(ov);
  showAgPublic(agPageId(eid),false,zone);
}

// Publie la page publique (infos, émargement ouvert ou non, vote en cours).
function agPublier(eid,maj){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return Promise.reject({code:"introuvable"});
  var c=agCfg(e), club=window.CURRENT_CLUB||{};
  var page=Object.assign({clubId:window.CURRENT_CLUB_ID, eventId:String(eid), titre:String(e.titre||"Assemblée générale").slice(0,100), nature:c.nature,
    date:e.date||"", heure:e.heure||"", lieu:String(e.lieu||"").slice(0,120), nom:club.name||"", logo:club.logo||null, couleur:club.couleur||null, couleur2:club.couleur2||null,
    maxPouvoirs:c.maxPouvoirs, points:c.points, resolutions:c.resolutions.map(function(r){ var o={id:r.id,texte:String(r.texte).slice(0,400),point:parseInt(r.point,10)||0};
      if(r.candidats&&r.candidats.length){ o.candidats=r.candidats.slice(0,20).map(function(n){ return String(n).slice(0,60); }); o.sieges=Math.max(1,Math.min(10,parseInt(r.sieges,10)||1)); }
      return o; }), finMs:agFinMs(e,c), majLe:Date.now()},maj||{});
  if(window.GM_DEMO||!window.fbSetDoc) return Promise.resolve(page);
  return window.fbSetDoc(window.fbDoc(window.fbDb,"ag_pages",agPageId(eid)),page,{merge:true}).then(function(){ return page; });
}

function agCodeEcrire(eid,code){
  if(window.GM_DEMO||!window.fbSetDoc) return Promise.resolve(code);
  return window.fbSetDoc(window.fbDoc(window.fbDb,"ag_codes",agPageId(eid)),{clubId:window.CURRENT_CLUB_ID,eventId:String(eid),code:code,majLe:Date.now()}).then(function(){ return code; });
}

// ── Écran du staff ──────────────────────────────────────────────────
function agOuvrir(eid){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var s=gmSheet("AG · "+(e.titre||"Assemblée générale")), b=s.body, onglet="emarg", presences=[], votes=[], page={}, unsubs=[], codeVal="", codeCharge=false;
  var tabs=document.createElement("div"); tabs.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px"; b.appendChild(tabs);
  var zone=document.createElement("div"); b.appendChild(zone);
  function fermer(){ unsubs.forEach(function(u){ try{ u(); }catch(x){} }); }
  s.modal.addEventListener("click",function(ev){ if(ev.target===s.modal) fermer(); });
  var x=s.modal.querySelector("button"); if(x) x.addEventListener("click",fermer);
  function peindreTabs(){
    tabs.innerHTML="";
    [["emarg","Émargement ("+presences.length+")"],["votes","Votes"],["regl","Réglages"]].concat(typeof pvPeut==="function"&&pvPeut()?[["pv","PV"]]:[]).forEach(function(t){
      var on=onglet===t[0], bt=document.createElement("button"); bt.type="button"; bt.textContent=t[1];
      bt.style.cssText="padding:8px 14px;border-radius:20px;font-size:12.5px;font-weight:800;cursor:pointer;border:none;background:"+(on?"var(--dkg)":"var(--bdr)")+";color:"+(on?"#fff":"var(--txt)");
      // Le PV s'ouvre en plein écran : les signatures qui arrivent ne redessinent pas pendant qu'on écrit.
      bt.addEventListener("click",function(){ if(t[0]==="pv") return pvOuvrir(eid); onglet=t[0]; rendre(); }); tabs.appendChild(bt);
    });
  }
  function cfg(){ return agCfg(getEvents().find(function(x){ return x.id===eid; })||e); }
  // Le code de séance existe avant toute ouverture ; un code déjà donné n'est jamais écrasé sans demande.
  function assurerCode(){ if(codeVal) return Promise.resolve(codeVal); var c=agCodeNouveau(); return agCodeEcrire(eid,c).then(function(){ codeVal=c; return c; }); }
  function rendre(){ peindreTabs(); zone.innerHTML=""; if(onglet==="regl") rendreRegl(); else if(onglet==="votes") rendreVotes(); else rendreEmarg(); }
  // Écoute en direct (staff)
  if(window.fbOnSnapshot&&!window.GM_DEMO){
    var q=function(c){ return window.fbQuery(window.fbCollection(window.fbDb,c),window.fbWhere("clubId","==",window.CURRENT_CLUB_ID),window.fbWhere("eventId","==",String(eid))); };
    unsubs.push(window.fbOnSnapshot(q("ag_presences"),function(sn){ presences=[]; sn.forEach(function(d){ var p=d.data(); p._id=d.id; presences.push(p); }); presences.sort(function(a,b){ return ((a.at&&a.at.seconds)||0)-((b.at&&b.at.seconds)||0); }); rendre(); },function(){}));
    unsubs.push(window.fbOnSnapshot(q("ag_votes"),function(sn){ votes=[]; sn.forEach(function(d){ votes.push(d.data()); }); if(onglet==="votes") rendre(); },function(){}));
    unsubs.push(window.fbOnSnapshot(window.fbDoc(window.fbDb,"ag_pages",agPageId(eid)),function(sn){ page=sn.exists()?sn.data():{}; rendre(); },function(){}));
    unsubs.push(window.fbOnSnapshot(window.fbDoc(window.fbDb,"ag_codes",agPageId(eid)),function(sn){ codeVal=sn.exists()?String(sn.data().code||""):""; codeCharge=true; rendre(); },function(){ codeCharge=true; }));
  }

  function rendreEmarg(){
    var c=cfg(), qr=agQuorum(presences,c), ouvert=page.actif===true;
    var bandeau=document.createElement("div");
    bandeau.style.cssText="padding:12px 14px;border-radius:14px;margin-bottom:10px;background:"+(qr.atteint?"color-mix(in srgb, var(--grn) 14%, var(--card))":"var(--card)")+";border:1px solid var(--bdr)";
    bandeau.innerHTML='<div style="font-size:26px;font-weight:900;color:var(--txt)">'+qr.presents+' présent'+(qr.presents>1?"s":"")+' <span style="font-size:15px;color:var(--mut)">+ '+qr.pouvoirs+' pouvoir'+(qr.pouvoirs>1?"s":"")+' = '+qr.voix+' voix</span></div>'+
      (!c.quorumOn?'':c.membres?'<div style="font-size:13px;font-weight:800;margin-top:4px;color:'+(qr.atteint?"var(--grn)":"#E8670A")+'">'+(qr.atteint?"✓ Quorum atteint":"Quorum : "+qr.voix+" / "+qr.besoin+" voix nécessaires")+' ('+c.quorum+' % de '+c.membres+' membres)</div>'
        :'<div style="font-size:12px;color:var(--mut);margin-top:4px">Indiquez le nombre de membres convoqués (Réglages) pour suivre le quorum.</div>');
    zone.appendChild(bandeau);
    var clos=page.cloture===true, finMs=page.finMs||0, fini=!!finMs&&Date.now()>finMs;
    // Émargement ouvert avant 1.80.0 (donc sans code) : on en crée un, sans toucher à un code déjà posé.
    if(ouvert&&!clos&&codeCharge&&!codeVal&&!window.GM_DEMO){ assurerCode().then(rendre).catch(function(){}); }
    if(clos){
      var cb=document.createElement("div"); cb.style.cssText="padding:12px 14px;border-radius:14px;margin-bottom:10px;background:color-mix(in srgb, var(--grn) 12%, var(--card));border:1px solid var(--bdr);font-size:13px;font-weight:800;color:var(--txt);line-height:1.5";
      cb.textContent="✓ Émargement clôturé"+(page.clotureLe?" le "+agDateHeure(page.clotureLe):"")+". Les signatures sont figées."+((page.reouvertures||[]).length?" Rouvert "+page.reouvertures.length+" fois (dernière : "+agDateHeure(page.reouvertures[page.reouvertures.length-1])+").":"");
      zone.appendChild(cb);
    } else {
      var cc=gmCard(); cc.style.padding="12px";
      cc.innerHTML='<div style="font-size:11px;font-weight:900;color:var(--mut);text-transform:uppercase;letter-spacing:.5px">Code de séance</div>'+
        '<div style="font-size:30px;font-weight:900;letter-spacing:4px;color:var(--txt);margin:4px 0" data-notr>'+authEsc(codeVal?agCodeTxt(codeVal):"······")+'</div>'+
        '<div style="font-size:12px;color:var(--txt2);line-height:1.5">Donnez ce code dans la salle ou en visio, pas dans le message WhatsApp : sans lui, le lien ne permet pas de signer.'+(finMs?(fini?' L\'heure de fin est passée : plus de signature.':' Fermeture automatique à '+authEsc(cfg().heureFin)+'.'):'')+'</div>';
      var rc=gmRow(cc); rc.style.marginTop="8px";
      rc.appendChild(gmBtn("Changer le code","soft",function(){
        askConfirm("Changer le code ? Ceux qui n'ont pas encore signé devront saisir le nouveau.",{confirmText:"Changer"}).then(function(ok){
          if(!ok) return; var c=agCodeNouveau();
          agCodeEcrire(eid,c).then(function(){ codeVal=c; if(window.GM_DEMO) rendre(); showToast("Nouveau code : "+agCodeTxt(c)); }).catch(function(){ askAlert("Enregistrement impossible (connexion ?)."); });
        });
      }));
      zone.appendChild(cc);
    }
    var r=gmRow(zone); r.style.marginTop="8px";
    if(!clos){
      r.appendChild(gmBtn(ouvert?"Fermer l'émargement":"Ouvrir l'émargement",ouvert?"danger":"primary",function(){
        (ouvert?Promise.resolve():assurerCode()).then(function(){ return agPublier(eid,{actif:!ouvert}); })
          .then(function(){ showToast(ouvert?"Émargement fermé":"Émargement ouvert"); if(window.GM_DEMO){ page.actif=!ouvert; rendre(); } }).catch(function(){ askAlert("Enregistrement impossible (connexion ?)."); });
      }));
      r.appendChild(gmBtn("Mode tablette","soft",function(){ if(!ouvert) return askAlert("Ouvrez d'abord l'émargement."); window.open(agLien(eid,true,codeVal),"_blank"); }));
      r.appendChild(gmBtn("QR code à l'entrée","soft",function(){ agPartager(eid); }));
    }
    r.appendChild(gmBtn("Mode diapo (grand écran)","soft",function(){ agDiapo(eid,{presences:function(){ return presences; },votes:function(){ return votes; },page:function(){ return page; },code:function(){ return codeVal; }}); }));
    r.appendChild(gmBtn("PDF signé","soft",function(){ agPdf(eid,presences,votes,page); }));
    var r2=gmRow(zone); r2.style.marginTop="0";
    if(!clos){
      r2.appendChild(gmBtn("Clôturer l'émargement","danger",function(){
        askConfirm("Clôturer l'émargement ? Plus aucune signature ne pourra être ajoutée ni retirée. Faites-le quand la feuille est complète.",{danger:true,confirmText:"Clôturer"}).then(function(ok){
          if(!ok) return;
          agPublier(eid,{actif:false,cloture:true,clotureLe:Date.now(),voteOuvert:null}).then(function(){
            showToast("Émargement clôturé"); if(window.GM_DEMO){ page.actif=false; page.cloture=true; page.clotureLe=Date.now(); rendre(); }
            askConfirm("Télécharger la feuille de présence signée ?",{confirmText:"Télécharger"}).then(function(oui){ if(oui) agPdf(eid,presences,votes,Object.assign({},page,{cloture:true,clotureLe:page.clotureLe||Date.now()})); });
          }).catch(function(){ askAlert("Enregistrement impossible (connexion ?)."); });
        });
      }));
    } else {
      r2.appendChild(gmBtn("Rouvrir (exceptionnel)","ghost",function(){
        askConfirm("Rouvrir une feuille clôturée ? C'est noté sur la feuille de présence (date de réouverture).",{danger:true,confirmText:"Continuer"}).then(function(ok){
          if(!ok) return;
          askConfirm("Dernière confirmation : les signatures pourront de nouveau être modifiées.",{danger:true,confirmText:"Rouvrir"}).then(function(ok2){
            if(!ok2) return;
            var re=(page.reouvertures||[]).concat([Date.now()]);
            agPublier(eid,{cloture:false,actif:false,reouvertures:re}).then(function(){ showToast("Émargement rouvert (fermé : ouvrez-le quand vous voulez)"); if(window.GM_DEMO){ page.cloture=false; page.actif=false; page.reouvertures=re; rendre(); } }).catch(function(){ askAlert("Enregistrement impossible (connexion ?)."); });
          });
        });
      }));
    }
    var l=document.createElement("div"); l.style.cssText="margin-top:10px";
    if(!presences.length) l.innerHTML='<div style="font-size:12.5px;color:var(--mut);padding:10px 2px">Personne n\'a encore signé.</div>';
    presences.slice().reverse().forEach(function(p){
      var d=document.createElement("div"); d.style.cssText="display:flex;align-items:center;gap:10px;padding:8px 2px;border-bottom:1px solid var(--bdr)";
      var h=(!cfg().heureMasquee&&p.at&&p.at.seconds)?new Date(p.at.seconds*1000).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}):"";
      d.innerHTML='<img src="'+authEsc(p.signature||"")+'" alt="" style="width:70px;height:28px;object-fit:contain;background:#fff;border:1px solid var(--bdr);border-radius:6px">'+
        '<div style="flex:1;min-width:0"><div style="font-size:13.5px;font-weight:800;color:var(--txt)" data-notr>'+authEsc(p.nom||"")+'</div>'+
        '<div style="font-size:11.5px;color:var(--mut)">'+authEsc(h)+((p.pouvoirs||[]).length?(h?' · ':'')+'pouvoirs : <span data-notr>'+authEsc(p.pouvoirs.join(", "))+'</span>':'')+'</div></div>';
      var del=gmBtn("✕","ghost",function(){ askConfirm("Retirer la signature de « "+p.nom+" » ?",{danger:true,confirmText:"Retirer"}).then(function(ok){ if(ok) window.fbDeleteDoc(window.fbDoc(window.fbDb,"ag_presences",p._id)).catch(function(){ askAlert("Suppression impossible."); }); }); });
      del.style.flex="0 0 auto"; if(!clos) d.appendChild(del); l.appendChild(d);
    });
    zone.appendChild(l);
  }

  function rendreVotes(){
    var c=cfg();
    if(!c.resolutions.length){ var v=document.createElement("div"); v.style.cssText="font-size:12.5px;color:var(--mut)"; v.textContent="Ajoutez les résolutions dans Réglages."; zone.appendChild(v); return; }
    var aide=document.createElement("div"); aide.style.cssText="font-size:12px;color:var(--txt2);line-height:1.5;margin-bottom:8px";
    aide.textContent="Ouvrez le vote d'une résolution : les présents qui ont signé sur leur téléphone votent tout de suite (leurs pouvoirs comptent). Pour un vote à main levée, saisissez les nombres.";
    zone.appendChild(aide);
    var maj=document.createElement("div"); maj.style.cssText="font-size:12px;font-weight:800;color:var(--txt);margin-bottom:8px";
    maj.textContent="Par défaut : "+agMajLib(c.majorite)+". Les abstentions ne comptent pas, sauf en majorité absolue."; zone.appendChild(maj);
    c.resolutions.forEach(function(res,i){
      var o=agResultat(res,votes,presences,c.majorite), enCours=page.voteOuvert===res.id;
      var card=gmCard(); card.style.padding="12px";
      card.innerHTML='<div style="font-size:11px;font-weight:900;color:var(--mut);text-transform:uppercase;letter-spacing:.5px">'+(o.election?"Élection":"Résolution")+' '+(i+1)+(enCours?' · <span style="color:#E8670A">vote en cours</span>':'')+'</div>'+
        '<div style="font-size:13.5px;font-weight:700;color:var(--txt);margin:4px 0 8px;white-space:pre-line" data-notr>'+authEsc(res.texte)+'</div>'+
        (!o.election&&res.majorite?'<div style="font-size:11.5px;color:var(--mut);margin-bottom:6px">'+authEsc(agMajLib(res.majorite))+'</div>':'')+
        agResultatHtml(o);
      var r=gmRow(card); r.style.marginTop="8px";
      r.appendChild(gmBtn(enCours?"Fermer le vote":"Ouvrir le vote",enCours?"danger":"primary",function(){
        agPublier(eid,{voteOuvert:enCours?null:res.id}).then(function(){ if(window.GM_DEMO){ page.voteOuvert=enCours?null:res.id; rendre(); } }).catch(function(){ askAlert("Enregistrement impossible (connexion ?)."); });
      }));
      r.appendChild(gmBtn("Main levée","soft",function(){ agMainLevee(eid,res,rendre); }));
      zone.appendChild(card);
    });
  }

  function rendreRegl(){
    var c=cfg();
    function champ(lab,el){ var g=document.createElement("div"); g.className="form-group"; var l=document.createElement("label"); l.className="form-label"; l.textContent=lab; g.appendChild(l); g.appendChild(el); return g; }
    var g=document.createElement("div"); g.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px"; zone.appendChild(g);
    var selN=document.createElement("select"); selN.className="form-input"; [["ordinaire","Ordinaire"],["extraordinaire","Extraordinaire"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; selN.appendChild(op); }); selN.value=c.nature;
    var selM=document.createElement("select"); selM.className="form-input"; Object.keys(AG_MAJ).forEach(function(k){ var op=document.createElement("option"); op.value=k; op.textContent=AG_MAJ[k].lib; selM.appendChild(op); }); selM.value=c.majorite;
    var majTouchee=false; selM.addEventListener("change",function(){ majTouchee=true; });
    selN.addEventListener("change",function(){ if(!majTouchee) selM.value=selN.value==="extraordinaire"?"2/3":"simple"; });
    var nb=function(v,max){ var i=document.createElement("input"); i.type="number"; i.className="form-input"; i.min="0"; i.max=String(max); i.value=v; return i; };
    var iM=nb(c.membres||"",100000), iQ=nb(c.quorum,100), iP=nb(c.maxPouvoirs,10);
    g.appendChild(champ("Assemblée",selN)); g.appendChild(champ("Majorité requise",selM)); g.appendChild(champ("Pouvoirs max par présent",iP));
    // Quorum : seulement si les statuts en prévoient un (décoché par défaut).
    var qLab=document.createElement("label"); qLab.style.cssText="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:var(--txt);margin:10px 0 6px;cursor:pointer";
    var qCase=document.createElement("input"); qCase.type="checkbox"; qCase.id="ag-quorum-on"; qCase.checked=c.quorumOn;
    qLab.appendChild(qCase); qLab.appendChild(document.createTextNode("Nos statuts prévoient un quorum")); zone.appendChild(qLab);
    var gQ=document.createElement("div"); gQ.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:8px"; zone.appendChild(gQ);
    gQ.appendChild(champ("Membres convoqués",iM)); gQ.appendChild(champ("Quorum (%)",iQ));
    function voirQ(){ gQ.style.display=qCase.checked?"grid":"none"; } qCase.addEventListener("change",voirQ); voirQ();
    var hLab=document.createElement("label"); hLab.style.cssText="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:700;color:var(--txt);margin:10px 0 2px;cursor:pointer";
    var hCase=document.createElement("input"); hCase.type="checkbox"; hCase.checked=c.heureMasquee;
    hLab.appendChild(hCase); hLab.appendChild(document.createTextNode("Masquer l'heure des signatures (liste et PDF)")); zone.appendChild(hLab);
    var iF=document.createElement("input"); iF.type="time"; iF.className="form-input"; iF.value=c.heureFin||agHeureFinDefaut(e)||"";
    var gF=document.createElement("div"); gF.style.cssText="margin-top:10px;max-width:260px"; gF.appendChild(champ("Fermeture automatique à (heure de fin)",iF)); zone.appendChild(gF);
    var fN=document.createElement("div"); fN.style.cssText="font-size:11.5px;color:var(--mut);margin:-4px 0 4px"; fN.textContent="Passée cette heure (le jour de l'AG), plus personne ne peut signer. Laissez vide pour ne pas fermer automatiquement."; zone.appendChild(fN);
    var iO=document.createElement("textarea"); iO.className="form-input"; iO.rows=6; iO.maxLength=2000; iO.value=c.points.join("\n"); iO.placeholder="Rapport moral\nRapport financier\nÉlection du bureau\nQuestions diverses";
    var gO=champ("Ordre du jour (un point par ligne)",iO); gO.style.marginTop="12px"; zone.appendChild(gO);
    iO.addEventListener("change",function(){ peindreRes(); });
    function lignes(){ return iO.value.split("\n").map(function(t){ return t.trim(); }).filter(Boolean).slice(0,30); }
    var tR=document.createElement("div"); tR.style.cssText="font-size:13px;font-weight:900;color:var(--txt);margin:12px 0 6px"; tR.textContent="Résolutions soumises au vote"; zone.appendChild(tR);
    var lst=document.createElement("div"); zone.appendChild(lst);
    var res=c.resolutions.map(function(r){ return Object.assign({},r); });
    function peindreRes(){
      lst.innerHTML="";
      var liste=function(options,val,fn){ var el=document.createElement("select"); el.className="form-input"; el.style.marginTop="6px"; options.forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; el.appendChild(op); }); el.value=val; el.addEventListener("change",function(){ fn(el.value); }); return el; };
      res.forEach(function(r,i){
        var bloc=gmCard(); bloc.style.cssText+=";padding:10px;margin-bottom:8px";
        var row=document.createElement("div"); row.style.cssText="display:flex;gap:6px;align-items:flex-start";
        var ta=document.createElement("textarea"); ta.className="form-input"; ta.rows=2; ta.maxLength=400; ta.value=r.texte; ta.placeholder="Ex. : Approbation des comptes de la saison 2025-2026"; ta.style.flex="1";
        ta.addEventListener("input",function(){ r.texte=ta.value; });
        var x2=gmBtn("✕","ghost",function(){ res.splice(i,1); peindreRes(); }); x2.style.flex="0 0 auto";
        row.appendChild(ta); row.appendChild(x2); bloc.appendChild(row);
        var elec=!!r.candidats;
        bloc.appendChild(liste([["vote","Vote Pour / Contre"],["election","Élection (candidats)"]],elec?"election":"vote",function(v){ if(v==="election"){ r.candidats=r.candidats||[]; r.sieges=r.sieges||1; } else { delete r.candidats; delete r.sieges; } delete r.mainLevee; peindreRes(); }));
        if(elec){
          var tc=document.createElement("textarea"); tc.className="form-input"; tc.rows=4; tc.style.marginTop="6px"; tc.value=r.candidats.join("\n"); tc.placeholder="Un candidat par ligne";
          tc.addEventListener("input",function(){ r.candidats=tc.value.split("\n"); }); bloc.appendChild(tc);
          bloc.appendChild(liste([1,2,3,4,5,6,7,8,9,10].map(function(n){ return [String(n),n+(n>1?" places à pourvoir":" place à pourvoir")]; }),String(r.sieges||1),function(v){ r.sieges=+v; }));
        } else bloc.appendChild(liste([["","Majorité de l'AG"]].concat(Object.keys(AG_MAJ).map(function(k){ return [k,AG_MAJ[k].lib]; })),r.majorite||"",function(v){ r.majorite=v; }));
        var pts=lignes();
        if(pts.length) bloc.appendChild(liste([["0","Après l'ordre du jour"]].concat(pts.map(function(t,k){ return [String(k+1),"Point "+(k+1)+" : "+t]; })),String(r.point||0),function(v){ r.point=+v; }));
        lst.appendChild(bloc);
      });
    }
    peindreRes();
    var ra=gmRow(zone); ra.style.marginTop="0";
    ra.appendChild(gmBtn("+ Ajouter une résolution","soft",function(){ res.push({id:"r"+Date.now().toString(36)+res.length,texte:""}); peindreRes(); }));
    var rs=gmRow(zone);
    rs.appendChild(gmBtn("Enregistrer","primary",function(){
      var propres=res.map(function(r){ var o=Object.assign({},r,{texte:String(r.texte||"").trim().slice(0,400)}); if(o.candidats) o.candidats=o.candidats.map(function(n){ return String(n).trim().slice(0,60); }).filter(Boolean).slice(0,20); return o; }).filter(function(r){ return r.texte; });
      if(propres.some(function(r){ return r.candidats&&r.candidats.length<2; })) return askAlert("Une élection a besoin d'au moins 2 candidats.");
      agSauver(eid,{points:lignes(),nature:selN.value,majorite:selM.value,quorumOn:qCase.checked,heureMasquee:hCase.checked,heureFin:iF.value||"",membres:Math.max(0,parseInt(iM.value,10)||0),quorum:Math.max(0,Math.min(100,parseInt(iQ.value,10)||0)),maxPouvoirs:Math.max(0,Math.min(10,parseInt(iP.value,10)||0)),resolutions:propres});
      agPublier(eid).catch(function(){});
      showToast("Réglages de l'AG enregistrés"); onglet="emarg"; rendre();
    }));
  }
  rendre();
  agPublier(eid).then(function(p){ if(window.GM_DEMO){ page=p; rendre(); } }).catch(function(){});
}
function agMainLevee(eid,res,apres){
  var s=gmSheet("Main levée"), m=res.mainLevee||{}, ins={};
  var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);margin-bottom:8px;white-space:pre-line"; t.setAttribute("data-notr",""); t.textContent=res.texte; s.body.appendChild(t);
  var elec=!!(res.candidats&&res.candidats.length);
  (elec?res.candidats.map(function(n,i){ return [i,n,(m.voix||[])[i]]; }):["pour","contre","abst"].map(function(k){ return [k,AG_CHOIX[k],m[k]]; })).forEach(function(x){
    var g=document.createElement("div"); g.className="form-group"; var l=document.createElement("label"); l.className="form-label"; l.textContent=x[1]; if(elec) l.setAttribute("data-notr","");
    var i=document.createElement("input"); i.type="number"; i.min="0"; i.className="form-input"; i.value=x[2]||""; ins[x[0]]=i; g.appendChild(l); g.appendChild(i); s.body.appendChild(g);
  });
  gmRow(s.body).appendChild(gmBtn("Enregistrer","primary",function(){
    var e=getEvents().find(function(x){ return x.id===eid; }), c=agCfg(e);
    var n=function(k){ return Math.max(0,parseInt(ins[k].value,10)||0); };
    var ml=elec?{voix:res.candidats.map(function(x,i){ return n(i); })}:{pour:n("pour"),contre:n("contre"),abst:n("abst")};
    var r2=c.resolutions.map(function(r){ return r.id===res.id?Object.assign({},r,{mainLevee:ml}):r; });
    agSauver(eid,{resolutions:r2}); s.modal.remove(); if(apres) apres();
  }));
}
function agPartager(eid){
  var lien=agLien(eid,false), s=gmSheet("Émargement par QR code");
  var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--txt2);line-height:1.5;margin-bottom:10px";
  t.textContent="Affichez ce QR code à l'entrée : chacun le scanne, écrit son nom, ses éventuels pouvoirs, et signe au doigt. Il pourra ensuite voter depuis son téléphone. Le code de séance n'est pas dans le QR code : donnez-le dans la salle.";
  var qr=document.createElement("div"); qr.style.cssText="display:flex;justify-content:center;padding:12px;background:#fff;border-radius:var(--rs);margin-bottom:10px";
  var box=document.createElement("div"); box.style.cssText="background:var(--card);border:1.5px dashed var(--bdr);border-radius:var(--rs);padding:12px;font-size:12px;word-break:break-all;font-family:monospace"; box.textContent=lien;
  s.body.appendChild(t); s.body.appendChild(qr); s.body.appendChild(box);
  if(typeof QRCode!=="undefined"){ try{ new QRCode(qr,{text:lien,width:220,height:220,colorDark:"#0b1630",colorLight:"#ffffff",correctLevel:QRCode.CorrectLevel.M}); }catch(err){} }
  gmRow(s.body).appendChild(gmBtn("Copier le lien","soft",function(){ if(typeof copyToClipboard==="function") copyToClipboard(lien); }));
}

// ── PDF : feuille de présence signée + quorum + résultats des votes ───
function agPdf(eid,presences,votes,pg,sg){
  if(typeof window.jspdf==="undefined") return askAlert("Chargement du générateur PDF, réessayez dans quelques secondes");
  if(sg===undefined) return sigAvant(function(s){ agPdf(eid,presences,votes,pg,s); });
  var e=getEvents().find(function(x){ return x.id===eid; })||{}, c=agCfg(e), q=agQuorum(presences,c);
  var doc=new window.jspdf.jsPDF(), rgb=(typeof clubPdfRgb==="function")?clubPdfRgb():[27,92,40], y=18, club=(window.CURRENT_CLUB||{}).name||"";
  function ligne(){ doc.setDrawColor(220,220,220); doc.line(14,y,196,y); }
  // Le logo du club est posé en haut à droite par gmPdfLogoPoser (js/01-config.js) ; le titre s'arrête avant lui.
  var logo=(typeof clubLogo==="function")?clubLogo():((window.CURRENT_CLUB||{}).logo||null), largeur=(logo&&/^data:image\/(png|jpe?g)/i.test(logo))?158:182;
  doc.setFont("helvetica","bold"); doc.setFontSize(16); doc.setTextColor.apply(doc,rgb);
  var titre=doc.splitTextToSize("Feuille de présence - Assemblée générale "+c.nature,largeur);
  doc.text(titre,14,y); y+=7*titre.length;
  doc.setFont("helvetica","normal"); doc.setFontSize(10); doc.setTextColor(60,60,60);
  var sous=doc.splitTextToSize(club+" - "+(e.titre||"")+" - "+(e.date?String(e.date).split("-").reverse().join("/"):"")+(e.heure?" "+e.heure:"")+(e.lieu?" - "+e.lieu:""),largeur);
  doc.text(sous,14,y); y+=5*sous.length+3;
  if(y<36) y=36;
  doc.text(q.presents+" présent(s), "+q.pouvoirs+" pouvoir(s), "+q.voix+" voix"+(c.quorumOn&&c.membres?" - quorum "+c.quorum+" % de "+c.membres+" membres = "+q.besoin+" voix : "+(q.atteint?"atteint":"non atteint"):""),14,y); y+=8;
  ligne(); y+=6;
  presences.forEach(function(p,i){
    if(y>262){ doc.addPage(); y=20; }
    var h=(!c.heureMasquee&&p.at&&p.at.seconds)?new Date(p.at.seconds*1000).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}):"";
    doc.setFont("helvetica","bold"); doc.setFontSize(11); doc.setTextColor(20,20,20); doc.text((i+1)+". "+String(p.nom||""),14,y);
    doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(100,100,100); if(h) doc.text("Signé à "+h,14,y+5);
    if((p.pouvoirs||[]).length) doc.text(doc.splitTextToSize("Pouvoirs : "+p.pouvoirs.join(", "),100)[0],14,y+(h?10:5));
    if(p.signature){ try{ doc.addImage(p.signature,"PNG",140,y-5,54,18,"sig"+i,"FAST"); }catch(err){} }
    y+=16; ligne(); y+=6;
  });
  if(c.resolutions.length){
    if(y>230){ doc.addPage(); y=20; }
    doc.setFont("helvetica","bold"); doc.setFontSize(13); doc.setTextColor.apply(doc,rgb); doc.text("Résultats des votes",14,y); y+=6;
    doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(100,100,100); doc.text("Majorité par défaut : "+agMajLib(c.majorite)+". Élections à la majorité relative.",14,y); y+=7;
    c.resolutions.forEach(function(r,i){
      var o=agResultat(r,votes,presences,c.majorite);
      if(y>262){ doc.addPage(); y=20; }
      doc.setFont("helvetica","bold"); doc.setFontSize(10); doc.setTextColor(20,20,20);
      var t=doc.splitTextToSize("Résolution "+(i+1)+" : "+r.texte,182); doc.text(t,14,y); y+=t.length*5;
      doc.setFont("helvetica","normal"); var rl=doc.splitTextToSize(agResultatTxt(o)+(!o.election&&r.majorite?" ("+agMajLib(r.majorite)+")":""),182); doc.text(rl,14,y); y+=rl.length*5+3;
    });
  }
  if(pg&&pg.cloture){
    if(y>270){ doc.addPage(); y=20; }
    doc.setFont("helvetica","bold"); doc.setFontSize(9); doc.setTextColor(60,60,60);
    var cl="Émargement clôturé le "+agDateHeure(pg.clotureLe||Date.now())+"."+((pg.reouvertures||[]).length?" Rouvert "+pg.reouvertures.length+" fois : "+pg.reouvertures.map(agDateHeure).join(" ; ")+".":" Jamais rouvert.");
    doc.text(doc.splitTextToSize(cl,182),14,y+2);
  }
  if(sg){ y+=14; if(y>250){ doc.addPage(); y=20; } sigDessiner(doc,sg,120,y); }
  doc.setFont("helvetica","normal"); doc.setFontSize(8); doc.setTextColor(140,140,140); doc.text(c.heureMasquee?"Signatures recueillies sur General Manager.":"Signatures recueillies sur General Manager, horodatées à la signature.",14,290);
  doc.save((typeof clubSlug==="function"?clubSlug():"club")+"_AG_feuille_de_presence.pdf");
}

// ── Page publique : ?ag=PID (&t=1 = tablette du club) ─────────────────
function showAgPublic(pid,tablette,dans){
  pid=String(pid||"").replace(/[^a-z0-9_-]/gi,"").slice(0,140);
  if(!dans){ if(typeof gmModePublic==="function") gmModePublic(true); stack=["evt"]; showScr("evt"); }
  var el=dans||document.getElementById("evt-public-content"); if(!el) return;
  el.innerHTML='<div style="padding:40px 20px;text-align:center;color:var(--mut)">Chargement…</div>';
  var memo="gm_ag_"+pid, moi=null; try{ moi=JSON.parse(localStorage.getItem(memo)||"null"); }catch(x){}
  var page=null, n=0, dejaVote={}, codeUrl="", coches={};
  try{ if(tablette&&!dans) codeUrl=String(new URLSearchParams(location.search).get("c")||"").replace(/\D/g,"").slice(0,6); }catch(x){}
  if(codeUrl.length!==6) codeUrl="";
  try{ dejaVote=JSON.parse(localStorage.getItem(memo+"_v")||"{}")||{}; }catch(x){}
  function entete(){
    return '<div style="background:linear-gradient(135deg,var(--dkg),var(--ltg));color:#fff;padding:20px 18px"><div style="font-size:12px;font-weight:800;opacity:.85;text-transform:uppercase;letter-spacing:.6px" data-notr>'+authEsc(page.nom||"")+'</div>'+
      '<div style="font-size:22px;font-weight:900;margin-top:4px" data-notr>'+authEsc(page.titre||"Assemblée générale")+'</div>'+
      '<div style="font-size:13px;opacity:.9;margin-top:4px">'+authEsc([page.date,page.heure,page.lieu].filter(Boolean).join(" · "))+'</div></div>';
  }
  function formulaire(msg){
    if(page.cloture===true){ el.innerHTML=entete()+'<div style="padding:30px 18px;text-align:center;font-size:15px;color:var(--mut)">L\'émargement est clôturé.</div>'; return; }
    if(page.actif===true&&page.finMs&&Date.now()>page.finMs){ el.innerHTML=entete()+'<div style="padding:30px 18px;text-align:center;font-size:15px;color:var(--mut)">L\'heure de fin est passée : l\'émargement est terminé.</div>'; return; }
    if(page.actif!==true){ el.innerHTML=entete()+'<div style="padding:30px 18px;text-align:center;font-size:15px;color:var(--mut)">L\'émargement n\'est pas ouvert. Attendez le signal de l\'organisateur.</div>'; return; }
    var maxP=Math.max(0,parseInt(page.maxPouvoirs,10)||0);
    el.innerHTML=entete()+'<div style="max-width:560px;margin:0 auto;padding:16px 16px 40px">'+
      (msg?'<div style="padding:12px;border-radius:12px;background:color-mix(in srgb, var(--grn) 14%, var(--card));font-weight:800;color:var(--grn);margin-bottom:12px;text-align:center">'+authEsc(msg)+'</div>':'')+
      (tablette?'':'<div style="padding:10px 12px;border-radius:12px;background:color-mix(in srgb, #E8670A 12%, var(--card));font-size:13px;font-weight:700;color:var(--txt);margin-bottom:12px;line-height:1.5">Signez maintenant, avant de quitter cette page : votre présence ne sera pas comptée sinon.</div>')+
      (codeUrl?'':'<div class="form-group"><label class="form-label" for="ag-code">Code de séance</label><input class="form-input" id="ag-code" autocomplete="off" autocapitalize="characters" maxlength="9" placeholder="Donné dans la salle" style="font-size:18px;padding:14px;letter-spacing:3px"></div>')+
      '<div class="form-group"><label class="form-label" for="ag-nom">Nom et prénom</label><input class="form-input" id="ag-nom" maxlength="60" autocomplete="name" style="font-size:18px;padding:14px"></div>'+
      (maxP?'<div class="form-group"><label class="form-label">Pouvoirs (procurations) : je représente aussi</label><div id="ag-pouv"></div><button type="button" id="ag-pouv-plus" style="border:none;background:none;color:var(--dkg);font-weight:800;font-size:14px;cursor:pointer;padding:6px 0">+ Ajouter une personne représentée</button><div style="font-size:11.5px;color:var(--mut)">'+maxP+' au maximum. Gardez le pouvoir papier signé : l\'organisateur peut le demander.</div></div>':'')+
      '<div class="form-group"><label class="form-label">Signature</label><div id="ag-sig"></div></div>'+
      '<button id="ag-go" style="width:100%;padding:17px;border-radius:14px;border:none;background:var(--dkg);color:#fff;font-size:17px;font-weight:900;cursor:pointer">Je signe la feuille de présence</button></div>';
    if(dans&&window.ASMB_USER){ var ni=document.getElementById("ag-nom"), u=window.ASMB_USER; if(ni&&!ni.value) ni.value=((u.prenom||"")+" "+(u.nom||"")).trim().slice(0,60); }
    var pad=dosPadSignature(document.getElementById("ag-sig")), pouv=[];
    var pz=document.getElementById("ag-pouv"), pp=document.getElementById("ag-pouv-plus");
    function peindreP(){ if(!pz) return; pz.innerHTML=""; pouv.forEach(function(v,i){ var w=document.createElement("div"); w.style.cssText="display:flex;gap:6px;margin-bottom:6px"; var inp=document.createElement("input"); inp.className="form-input"; inp.maxLength=60; inp.placeholder="Nom et prénom de la personne représentée"; inp.value=v; inp.addEventListener("input",function(){ pouv[i]=inp.value; }); var x=document.createElement("button"); x.type="button"; x.textContent="✕"; x.style.cssText="border:none;background:var(--bdr);border-radius:10px;width:42px;cursor:pointer"; x.addEventListener("click",function(){ pouv.splice(i,1); peindreP(); }); w.appendChild(inp); w.appendChild(x); pz.appendChild(w); }); if(pp) pp.style.display=pouv.length>=maxP?"none":""; }
    if(pp) pp.addEventListener("click",function(){ if(pouv.length<maxP){ pouv.push(""); peindreP(); } });
    peindreP();
    document.getElementById("ag-go").addEventListener("click",function(){
      var btn=this, nom=String(document.getElementById("ag-nom").value||"").trim().replace(/\s+/g," ").slice(0,60);
      var code=codeUrl||String((document.getElementById("ag-code")||{}).value||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
      if(!codeUrl&&code.length!==6&&code.length!==8) return askAlert("Saisissez le code de séance donné dans la salle.");
      if(nom.length<3) return askAlert("Écrivez votre nom et votre prénom.");
      if(pad.vide()) return askAlert("Signez dans le cadre avec votre doigt.");
      var p=pouv.map(function(v){ return String(v||"").trim().slice(0,60); }).filter(function(v){ return v.length>=3; });
      var jeton=(typeof trnCodeMatch==="function"?trnCodeMatch()+trnCodeMatch():String(Math.random()).slice(2,14));
      // Identifiant tiré au hasard (20 caractères) : fbDoc() de l'appli attend (base, collection, id), pas une collection seule.
      var idp=""; try{ var oct=new Uint8Array(20); crypto.getRandomValues(oct); idp=Array.prototype.map.call(oct,function(x){ return "abcdefghijklmnopqrstuvwxyz0123456789".charAt(x%36); }).join(""); }catch(x){ idp=(String(Math.random()).slice(2,12)+String(Date.now())).slice(0,20); }
      var ref=window.fbDoc(window.fbDb,"ag_presences",idp);
      btn.disabled=true; btn.textContent="Envoi…";
      window.fbSetDoc(ref,{clubId:page.clubId,eventId:page.eventId,nom:nom,pouvoirs:p,signature:pad.image(),mode:tablette?"tablette":"perso",jeton:jeton,code:code,at:window.fbServerTimestamp()}).then(function(){
        if(tablette){ formulaire("Merci "+nom+" : c'est signé. Passez la tablette à la personne suivante."); window.scrollTo(0,0); return; }
        moi={id:ref.id,jeton:jeton,nom:nom,voix:1+p.length}; try{ localStorage.setItem(memo,JSON.stringify(moi)); }catch(x){}
        suiteVote();
      }).catch(function(){ btn.disabled=false; btn.textContent="Je signe la feuille de présence"; askAlert("Signature non enregistrée : vérifiez le code de séance et la connexion, ou l'émargement vient d'être fermé."); });
    });
  }
  // Ordre du jour, avec le point en cours mis en avant.
  function ordreDuJour(){
    var pts=page.points||[]; if(!pts.length) return "";
    return '<div style="margin-top:18px;padding:14px;border-radius:16px;background:var(--card);border:1px solid var(--bdr);text-align:left"><div style="font-size:11px;font-weight:900;color:var(--mut);text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px">Ordre du jour</div>'+
      pts.map(function(t,i){ var ici=page.pointEnCours===i+1; return '<div style="display:flex;gap:8px;padding:7px 8px;border-radius:10px;font-size:14px;color:var(--txt);'+(ici?"background:color-mix(in srgb, #E8670A 16%, var(--card));font-weight:900":"")+'"><span>'+(i+1)+'.</span><span style="flex:1" data-notr>'+authEsc(t)+'</span></div>'; }).join("")+'</div>';
  }
  // Après la signature (téléphone perso) : attend l'ouverture d'un vote et le propose.
  function suiteVote(){
    var r=page.voteOuvert&&(page.resolutions||[]).find(function(x){ return x.id===page.voteOuvert; });
    var h=entete()+'<div style="max-width:560px;margin:0 auto;padding:20px 16px 40px;text-align:center">'+
      '<div style="font-size:15px;font-weight:800;color:var(--grn)">✓ Présence signée : <span data-notr>'+authEsc(moi.nom)+'</span>'+((parseInt(moi.voix,10)||1)>1?' ('+(parseInt(moi.voix,10)||1)+' voix avec vos pouvoirs)':'')+'</div>';
    var elec=!!(r&&r.candidats&&r.candidats.length), sieges=elec?(r.sieges||1):0;
    if(r&&!dejaVote[r.id]){
      h+='<div style="margin-top:18px;padding:14px;border-radius:16px;background:var(--card);border:1px solid var(--bdr);text-align:left"><div style="font-size:11px;font-weight:900;color:#E8670A;text-transform:uppercase">Vote en cours</div><div style="font-size:16px;font-weight:800;margin-top:4px;white-space:pre-line" data-notr>'+authEsc(r.texte)+'</div></div>';
      h+='<div style="display:flex;flex-direction:column;gap:10px;margin-top:14px">';
      if(elec){
        h+='<div style="font-size:12.5px;color:var(--mut)">'+(sieges>1?"Choisissez jusqu'à "+sieges+" candidats.":"Choisissez un candidat.")+'</div>'+
          r.candidats.map(function(n,i){ return '<label style="display:flex;align-items:center;gap:12px;padding:15px;border-radius:14px;border:1.5px solid var(--bdr);font-size:16px;font-weight:800;cursor:pointer"><input type="'+(sieges>1?"checkbox":"radio")+'" name="ag-cand" value="c'+i+'" style="width:22px;height:22px"><span data-notr>'+authEsc(n)+'</span></label>'; }).join("")+
          '<button type="button" id="ag-voter" style="padding:18px;border-radius:14px;border:none;background:var(--dkg);color:#fff;font-size:18px;font-weight:900;cursor:pointer">Voter</button>'+
          '<button data-v="abst" style="padding:14px;border-radius:14px;border:none;background:var(--bdr);color:var(--txt);font-size:15px;font-weight:900;cursor:pointer">Je ne vote pour personne</button>';
      } else {
        h+=        '<button data-v="pour" style="padding:18px;border-radius:14px;border:none;background:var(--grn);color:#fff;font-size:18px;font-weight:900;cursor:pointer">Pour</button>'+
        '<button data-v="contre" style="padding:18px;border-radius:14px;border:none;background:var(--red);color:#fff;font-size:18px;font-weight:900;cursor:pointer">Contre</button>'+
        '<button data-v="abst" style="padding:18px;border-radius:14px;border:none;background:var(--bdr);color:var(--txt);font-size:18px;font-weight:900;cursor:pointer">Abstention</button>';
      }
      h+='</div>';
    } else h+='<div style="margin-top:16px;font-size:14px;color:var(--mut)">'+(r?"Votre vote est enregistré.":"Gardez cette page ouverte : les votes apparaîtront ici quand l'organisateur les ouvrira.")+'</div>';
    el.innerHTML=h+ordreDuJour()+'</div>';
    // Candidats déjà cochés : gardés si la page se redessine (changement de point à l'écran).
    el.querySelectorAll('input[name="ag-cand"]').forEach(function(i){
      i.checked=!!coches[r.id+i.value];
      i.addEventListener("change",function(){
        var pris=el.querySelectorAll('input[name="ag-cand"]:checked');
        if(pris.length>sieges){ i.checked=false; askAlert("Vous pouvez choisir "+sieges+" candidats au maximum."); }
        el.querySelectorAll('input[name="ag-cand"]').forEach(function(x){ coches[r.id+x.value]=x.checked; });
      });
    });
    function envoyer(choix){
      el.querySelectorAll("button[data-v],#ag-voter").forEach(function(x){ x.disabled=true; });
      window.fbSetDoc(window.fbDoc(window.fbDb,"ag_votes",moi.id+"__"+r.id),{clubId:page.clubId,eventId:page.eventId,presenceId:moi.id,resId:r.id,choix:choix,jeton:moi.jeton,at:window.fbServerTimestamp()}).then(function(){
        dejaVote[r.id]=choix; try{ localStorage.setItem(memo+"_v",JSON.stringify(dejaVote)); }catch(x){} suiteVote();
      }).catch(function(){ askAlert("Vote non enregistré : le vote est peut-être fermé, ou vous avez déjà voté."); suiteVote(); });
    }
    var bv=el.querySelector("#ag-voter"); if(bv) bv.addEventListener("click",function(){
      var c=Array.prototype.map.call(el.querySelectorAll('input[name="ag-cand"]:checked'),function(x){ return x.value; });
      if(!c.length) return askAlert("Choisissez un candidat.");
      envoyer(c.join("."));
    });
    el.querySelectorAll("button[data-v]").forEach(function(bt){ bt.addEventListener("click",function(){ envoyer(bt.getAttribute("data-v")); }); });
  }
  (function attendre(){
    if(!window.fbGetDoc||!window.fbDb){ if(n++<60){ setTimeout(attendre,100); return; } el.innerHTML=essaiErreur("Connexion impossible. Réessayez dans un instant."); return; }
    var ref=window.fbDoc(window.fbDb,"ag_pages",pid), premier=true;
    var unsub=null;
    var rendu=function(sn){
      if(dans&&!dans.isConnected){ if(typeof unsub==="function") unsub(); return; }
      if(!sn.exists()){ el.innerHTML=essaiErreur("Cette assemblée n'existe pas. Vérifiez le lien."); return; }
      var avant=page; page=sn.data();
      if(premier&&dans){ premier=false; }
      if(premier){ premier=false; window.CURRENT_CLUB={id:page.clubId,name:page.nom||"",logo:null,couleur:page.couleur||null,couleur2:page.couleur2||null}; if(typeof applyClubColor==="function") applyClubColor(); try{ document.title=(page.titre||"AG")+" · "+(page.nom||""); }catch(x){} }
      if(!tablette&&moi&&moi.id) return suiteVote();
      // Ne redessine pas le formulaire pendant qu'on écrit, sauf ouverture / fermeture de l'émargement.
      if(!avant||avant.actif!==page.actif||!document.getElementById("ag-nom")) formulaire("");
    };
    if(window.fbOnSnapshot) unsub=window.fbOnSnapshot(ref,rendu,function(){ el.innerHTML=essaiErreur("Connexion impossible. Réessayez dans un instant."); });
    else window.fbGetDoc(ref).then(rendu);
  })();
}
