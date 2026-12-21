/* ===== 14yc-tournoi-fin.js — Tournoi : écran du speaker (annonces) et bilan de fin de journée (PDF) =====
 * Écran du speaker : une fenêtre du staff (donc connecté, jamais publique) avec les prochains matchs et leurs joueurs,
 * les derniers résultats, les classements, les partenaires à citer, et le bouton « Annonce » qui pose un message de
 * 30 s sur le grand écran (trn_pages.annonce, écrit par le staff seul comme tout le document ; la page le revérifie).
 * Bilan : PDF des résultats, classements finaux et chiffres de la journée.
 * Les données viennent de l'onglet « Jour J » (trnJourJ → donnees()) : {c, res, resolus}. */

// ── Chiffres et classements de la journée (pur, testé) ──
function trnBilanDonnees(c,res,resolus){
  res=res||{}; resolus=resolus||{};
  var eqDe=function(m,k){ return (resolus[m.id]&&resolus[m.id][k])||m[k]||null; };
  var nom=function(m,k){ var id=eqDe(m,k); return id?trnNom(c,id):"?"; };
  var joues=c.matchs.filter(function(m){ var r=res[m.id]; return r&&r.statut==="termine"; });
  var pts=0, forf=0;
  joues.forEach(function(m){ var r=res[m.id]; if(r.forfait) forf++; else pts+=(Number(r.sa)||0)+(Number(r.sb)||0); });
  var cats=[]; c.matchs.forEach(function(m){ if(cats.indexOf(m.cat)<0) cats.push(m.cat); });
  var parCat=cats.map(function(cat){
    var ms=c.matchs.filter(function(m){ return m.cat===cat; });
    var pod=trnPodium(c.matchs,res,cat,eqDe).map(function(x){ return {rang:x.rang,nom:trnNom(c,x.id)}; });
    var poules=((c.poules||{})[cat]||[]).map(function(po){
      var msP=ms.filter(function(m){ return m.phase==="poule"&&m.poule===po.nom; });
      return {nom:po.nom,lignes:trnClassement(po.equipes,msP,res,c.points).map(function(x){ return {rang:x.rang,nom:trnNom(c,x.id),j:x.j,g:x.g,p:x.p,diff:x.diff,pts:x.pts}; })};
    });
    var matchs=ms.filter(function(m){ var r=res[m.id]; return r&&r.statut==="termine"; }).map(function(m){ var r=res[m.id]; return {debut:m.debut,terrain:m.terrain,label:m.label,a:nom(m,"a"),b:nom(m,"b"),sa:r.sa,sb:r.sb,forfait:!!r.forfait}; });
    return {cat:cat,fini:trnCatTerminee(c.matchs,res,cat),podium:pod,poules:poules,matchs:matchs};
  });
  return {equipes:c.equipes.length,matchsTotal:c.matchs.length,matchsJoues:joues.length,points:pts,forfaits:forf,parCat:parCat,
    partenaires:(c.sponsors&&c.sponsors.on?c.sponsors.items:[]).map(function(x){ return x.nom; }).filter(Boolean)};
}

function trnBilanPdf(eid,donnees){
  if(typeof window.jspdf==="undefined") return askAlert("Chargement du générateur PDF, réessayez dans quelques secondes");
  var d0=donnees&&donnees(); if(!d0) return askAlert("Ouvrez d'abord l'onglet Jour J.");
  var e=d0.e||{}, b=trnBilanDonnees(d0.c,d0.res,d0.resolus);
  var doc=new window.jspdf.jsPDF(), rgb=clubPdfRgb(), y=20;
  function nouvelle(){ doc.addPage(); y=24; }
  function ligne(txt,x,gras,taille,gris){ doc.setFont("helvetica",gras?"bold":"normal"); doc.setFontSize(taille||10); if(gris) doc.setTextColor(110,110,110); else doc.setTextColor(20,20,20); doc.text(String(txt),x,y); }
  doc.setFont("helvetica","bold"); doc.setFontSize(18); doc.setTextColor.apply(doc,rgb); doc.text(doc.splitTextToSize((e.titre||"Tournoi")+" - bilan de la journée",150)[0],14,y); y+=8;
  ligne((e.date?e.date.split("-").reverse().join("/")+" · ":"")+b.equipes+" équipes · "+b.matchsJoues+" / "+b.matchsTotal+" matchs joués · "+b.points+" points marqués"+(b.forfaits?" · "+b.forfaits+" forfait"+(b.forfaits>1?"s":""):""),14,false,10,true); y+=10;
  b.parCat.forEach(function(k){
    if(y>235) nouvelle();
    doc.setFont("helvetica","bold"); doc.setFontSize(14); doc.setTextColor.apply(doc,rgb); doc.text(k.cat+(k.fini?"":" (en cours)"),14,y); y+=7;
    if(k.podium.length){
      k.podium.slice(0,8).forEach(function(x){ if(y>275) nouvelle(); ligne((x.rang===1?"Vainqueur : ":x.rang+"e : ")+x.nom,18,x.rang===1,x.rang===1?12:10); y+=5.5; });
      y+=2;
    }
    k.poules.forEach(function(po){
      if(y>250) nouvelle();
      ligne("Poule "+po.nom,18,true,10,true); y+=5;
      po.lignes.forEach(function(l){ if(y>278) nouvelle(); ligne(l.rang+". "+l.nom,20,false,9.5); doc.text(l.j+" j  "+l.g+" g  "+l.p+" p  "+(l.diff>0?"+":"")+l.diff+"  "+l.pts+" pts",196,y,{align:"right"}); y+=4.8; });
      y+=3;
    });
    if(k.matchs.length){
      if(y>260) nouvelle();
      ligne("Résultats",18,true,10,true); y+=5;
      k.matchs.forEach(function(m){
        if(y>282) nouvelle();
        doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.setTextColor(20,20,20);
        doc.text(m.debut+" - "+m.label,20,y);
        doc.text(doc.splitTextToSize(m.a+"  "+m.sa+" - "+m.sb+"  "+m.b+(m.forfait?" (forfait)":""),120)[0],70,y); y+=4.6;
      });
      y+=4;
    }
    y+=4;
  });
  if(b.partenaires.length){ if(y>262) nouvelle(); ligne("Merci à nos partenaires : "+b.partenaires.join(", "),14,true,10); }
  doc.save(clubSlug()+"_tournoi_bilan.pdf");
}

// ── Écran du speaker ──
function trnSpeakerHtml(d){
  var c=d.c, res=d.res||{}, resolus=d.resolus||{}, E=authEsc;
  var nomM=function(m,k){ return trnNomMatch(c,m,k,resolus); };
  var joueurs=function(m,k){
    var id=(resolus[m.id]&&resolus[m.id][k])||m[k], q=id&&c.equipes.filter(function(x){ return x.id===id; })[0];
    var l=((q&&q.joueurs)||[]).filter(function(j){ return j.n||j.p; }).map(function(j){ return (j.n?j.n+" ":"")+(j.p||""); });
    return l.length?l.join(", "):"";
  };
  var carte=function(h){ return '<div style="background:var(--card);border:1px solid var(--bdr);border-radius:12px;padding:10px 12px;margin-top:6px">'+h+'</div>'; };
  var titre=function(t){ return '<div style="font-size:12px;font-weight:900;letter-spacing:1px;text-transform:uppercase;color:var(--mut);margin:16px 0 2px">'+E(t)+'</div>'; };
  var h=titre("À suivre");
  var suite=c.matchs.filter(function(m){ var r=res[m.id]; return !(r&&r.statut==="termine"); }).slice().sort(function(a,b){ return String(a.debut).localeCompare(String(b.debut)); }).slice(0,6);
  h+=suite.length?suite.map(function(m){
    var r=res[m.id], live=r&&r.statut==="encours";
    return carte('<div style="font-size:11px;font-weight:800;color:'+(live?"#d97706":"var(--mut)")+';text-transform:uppercase">'+E(m.debut+" · "+trnTerrainTxt(c.typesTerrains,m.terrain)+" · "+m.cat+" · "+m.label)+(live?" · en cours":"")+'</div>'+
      (live?
        // Match en cours : le score en très gros, pour l'annoncer sans se pencher sur l'écran.
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-top:6px"><div style="flex:1;min-width:0;font-size:19px;font-weight:900;color:var(--txt);text-align:center;line-height:1.15">'+E(nomM(m,"a"))+'</div>'+
        '<div style="flex-shrink:0;font-size:46px;line-height:1;font-weight:900;font-variant-numeric:tabular-nums;color:#d97706;letter-spacing:1px">'+(Number(r.sa)||0)+' – '+(Number(r.sb)||0)+'</div>'+
        '<div style="flex:1;min-width:0;font-size:19px;font-weight:900;color:var(--txt);text-align:center;line-height:1.15">'+E(nomM(m,"b"))+'</div></div>'
      :'<div style="font-size:18px;font-weight:900;color:var(--txt);margin-top:2px">'+E(nomM(m,"a"))+' <span style="color:var(--mut)">-</span> '+E(nomM(m,"b"))+'</div>')+
      (joueurs(m,"a")||joueurs(m,"b")?'<div style="font-size:12px;color:var(--txt2);margin-top:4px;line-height:1.4"><b>'+E(nomM(m,"a"))+' :</b> '+E(joueurs(m,"a")||"-")+'<br><b>'+E(nomM(m,"b"))+' :</b> '+E(joueurs(m,"b")||"-")+'</div>':''));
  }).join(""):carte('<div style="color:var(--mut);font-size:13px">Plus aucun match à venir.</div>');
  var faits=c.matchs.filter(function(m){ var r=res[m.id]; return r&&r.statut==="termine"; }).slice().sort(function(a,b){ return String(b.debut).localeCompare(String(a.debut)); }).slice(0,5);
  if(faits.length) h+=titre("Derniers résultats")+faits.map(function(m){ var r=res[m.id];
    return carte('<div style="font-size:14px;font-weight:800;color:var(--txt)">'+E(nomM(m,"a"))+' <span style="color:var(--dkg);font-size:24px;font-weight:900;font-variant-numeric:tabular-nums;margin:0 4px">'+E(r.sa)+' - '+E(r.sb)+'</span> '+E(nomM(m,"b"))+(r.forfait?' <span style="color:var(--red);font-size:11px">forfait</span>':'')+'</div><div style="font-size:11px;color:var(--mut)">'+E(m.cat+" · "+m.label)+'</div>'); }).join("");
  var b=trnBilanDonnees(c,res,resolus), c3=Object.assign({},c,{resultats:res});
  b.parCat.forEach(function(k){
    var ps=(c.poules||{})[k.cat]||[], msK=c.matchs.filter(function(m){ return m.cat===k.cat; });
    var cls=ps.length?titre("Classement · "+k.cat)+'<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:8px">'+ps.map(function(po){ return carte(trnClassementHtml(c3,po,msK)); }).join("")+'</div>':"";
    h+=cls;
    if(k.podium.length&&k.podium[0].rang===1) h+=carte('<div style="font-size:14px;font-weight:900;color:var(--txt)">🏆 '+E(k.cat)+' : '+E(k.podium[0].nom)+(k.podium[1]?' <span style="color:var(--mut);font-weight:700">· 2e '+E(k.podium[1].nom)+'</span>':'')+(k.podium[2]?' <span style="color:var(--mut);font-weight:700">· 3e '+E(k.podium[2].nom)+'</span>':'')+'</div>');
  });
  h+=titre("Partenaires à citer");
  h+=carte(b.partenaires.length?'<div style="font-size:15px;font-weight:800;color:var(--txt);line-height:1.5">'+b.partenaires.map(E).join(" · ")+'</div>':'<div style="color:var(--mut);font-size:13px">Aucun partenaire réglé (onglet Format › Partenaires sur le grand écran).</div>');
  return h;
}

// Annonce sur le grand écran : texte de 140 caractères au plus, affiché 30 s. null = retirer.
function trnAnnoncer(eid,texte,secondes,voix){
  var t=String(texte||"").trim().slice(0,140);
  var a=t?{texte:t,jusqua:Date.now()+(secondes||30)*1000,le:Date.now(),voix:voix===true}:null;
  if(!window.fbSetDoc||window.GM_DEMO) return Promise.resolve(a);
  return window.fbSetDoc(window.fbDoc(window.fbDb,"trn_pages",trnPageId(eid)),{clubId:window.CURRENT_CLUB_ID,eventId:String(eid),annonce:a},{merge:true}).then(function(){ return a; });
}

// Lecture à voix haute avec la voix de l'appareil (français si elle existe). Rien n'est envoyé ailleurs.
function trnDire(texte){
  try{
    var ss=window.speechSynthesis; if(!ss||typeof SpeechSynthesisUtterance!=="function") return false;
    ss.cancel();
    var u=new SpeechSynthesisUtterance(String(texte||"").trim().slice(0,140)); u.lang="fr-FR"; u.rate=0.95;
    var vs=ss.getVoices?ss.getVoices():[]; for(var i=0;i<vs.length;i++){ if(/^fr/i.test(vs[i].lang)){ u.voice=vs[i]; break; } }
    ss.speak(u); return true;
  }catch(e){ return false; }
}

var TRN_ANNONCES=["Les équipes du prochain match sont attendues au terrain","Remise des récompenses dans quelques minutes","La buvette est ouverte","Merci de ne pas laisser d'objets au bord des terrains"];

function trnSpeaker(eid,donnees){
  var s=gmSheet("Speaker"), tic=null;
  var ann=document.createElement("div"); ann.style.cssText="padding:10px 12px;border-radius:14px;background:color-mix(in srgb, var(--dkg) 8%, var(--card));border:1px solid var(--bdr)";
  var t=document.createElement("div"); t.style.cssText="font-size:12px;font-weight:900;letter-spacing:1px;text-transform:uppercase;color:var(--mut);margin-bottom:6px"; t.textContent="Annonce sur le grand écran";
  var inp=document.createElement("input"); inp.type="text"; inp.maxLength=140; inp.placeholder="Votre message (140 caractères)";
  inp.style.cssText="width:100%;box-sizing:border-box;padding:12px;border-radius:12px;border:1.5px solid var(--bdr);background:var(--card);color:var(--txt);font-size:15px";
  var rapide=document.createElement("div"); rapide.style.cssText="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px";
  TRN_ANNONCES.forEach(function(x){ rapide.appendChild(gmBtn(x,"soft",function(){ inp.value=x; })); });
  // Voix : le grand écran lit l'annonce (s'il a le son activé) ; « Écouter » la lit ici, sur cet appareil.
  var voixL=document.createElement("label"); voixL.style.cssText="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:13px;font-weight:700;color:var(--txt)";
  var voixC=document.createElement("input"); voixC.type="checkbox"; voixC.checked=true; voixL.appendChild(voixC);
  var voixT=document.createElement("span"); voixT.textContent="Faire lire par le grand écran"; voixL.appendChild(voixT);
  var act=document.createElement("div"); act.style.cssText="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap";
  function erreur(){ askAlert("Annonce impossible : vérifiez la connexion."); }
  act.appendChild(gmBtn("📢 Afficher 30 secondes","primary",function(){
    if(!String(inp.value||"").trim()) return askAlert("Écrivez ou choisissez un message.");
    trnAnnoncer(eid,inp.value,30,voixC.checked).then(function(){ showToast("Annonce affichée sur le grand écran"); }).catch(erreur);
  }));
  act.appendChild(gmBtn("🔊 Écouter","soft",function(){
    if(!String(inp.value||"").trim()) return askAlert("Écrivez ou choisissez un message.");
    if(!trnDire(inp.value)) askAlert("La lecture à voix haute n'est pas disponible sur cet appareil.");
  }));
  act.appendChild(gmBtn("Retirer","ghost",function(){ trnAnnoncer(eid,"").then(function(){ showToast("Annonce retirée"); }).catch(erreur); }));
  ann.appendChild(t); ann.appendChild(inp); ann.appendChild(rapide); ann.appendChild(voixL); ann.appendChild(act);
  var zone=document.createElement("div");
  s.body.appendChild(ann); s.body.appendChild(zone);
  function dessiner(){
    if(!document.body.contains(s.modal)){ clearInterval(tic); return; }
    var d=donnees&&donnees(); zone.innerHTML=d?trnSpeakerHtml(d):'<div style="color:var(--mut);font-size:13px;margin-top:12px">Ouvrez d\'abord l\'onglet Jour J.</div>';
  }
  dessiner(); tic=setInterval(dessiner,5000);
}

// Onglet « Bilan » (après le tournoi) : classements finaux et PDF, calculés comme dans « Jour J » à partir des matchs clôturés.
function trnBilanOnglet(zone,eid){
  var e=getEvents().find(function(x){ return x.id===eid; }); if(!e) return;
  var c0=trnCfg(e);
  if(!c0.matchs.length){ var v=document.createElement("div"); v.style.cssText="font-size:12.5px;color:var(--mut);line-height:1.5"; v.textContent="Le bilan apparaît une fois le planning généré et les matchs joués."; zone.appendChild(v); return; }
  var cont=document.createElement("div"); cont.style.cssText="color:var(--mut);font-size:13px"; cont.textContent="Chargement des résultats…"; zone.appendChild(cont);
  var donnees=null;
  function donneesF(){ return donnees; }
  trnListerCodes(eid).then(function(codes){
    var e2=getEvents().find(function(x){ return x.id===eid; })||e, cc=trnCfg(e2), r0={};
    codes.forEach(function(x){ r0[x.matchId]={sa:x.sa||0,sb:x.sb||0,statut:x.statut,forfait:x.forfait||""}; if(x.stats) r0[x.matchId].stats=x.stats; });
    var ap=trnAppliquerAbsentes(cc.matchs,(e2.trn&&e2.trn.poules)||{},r0,trnAbsentes(e2));
    donnees={c:Object.assign({},cc,{poules:(e2.trn&&e2.trn.poules)||{}}),res:ap.res,resolus:ap.resolus,e:e2};
    if(!document.body.contains(cont)) return;
    var b=trnBilanDonnees(donnees.c,donnees.res,donnees.resolus);
    cont.innerHTML="";
    cont.style.cssText="";
    var tete=document.createElement("div"); tete.style.cssText="font-size:13px;color:var(--txt2);line-height:1.5;margin-bottom:8px";
    tete.textContent=b.matchsJoues+" / "+b.matchsTotal+" matchs joués · "+b.points+" points marqués"+(b.forfaits?" · "+b.forfaits+" forfait"+(b.forfaits>1?"s":""):"");
    cont.appendChild(tete);
    var row=gmRow(cont); row.style.marginTop="0";
    row.appendChild(gmBtn("📄 Bilan de la journée (PDF)","primary",function(){ trnBilanPdf(eid,donneesF); }));
    b.parCat.forEach(function(k){
      gmSection(cont,k.cat+(k.fini?"":" · en cours"));
      var card=gmCard(); card.style.padding="10px 12px";
      card.innerHTML=k.podium.length?k.podium.slice(0,8).map(function(x){ return '<div style="font-size:'+(x.rang===1?"15":"13")+'px;font-weight:'+(x.rang===1?"900":"700")+';color:var(--txt);padding:2px 0">'+(x.rang===1?"🏆 ":x.rang+". ")+authEsc(x.nom)+'</div>'; }).join(""):'<div style="font-size:12.5px;color:var(--mut)">Classement final disponible quand les matchs de classement sont joués.</div>';
      cont.appendChild(card);
    });
  }).catch(function(){ cont.textContent="Résultats indisponibles pour l'instant (connexion ?)."; });
}
