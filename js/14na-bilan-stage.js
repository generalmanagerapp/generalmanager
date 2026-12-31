/* ===== 14na-bilan-stage.js — Bilan d'un stage : journées publiées, mot du coach, classement, envoi aux parents =====
 * Rangé dans la collection `evaluations` (staff seul), à côté des notes :
 *   <eventId>__publie  { jours:[AAAA-MM-JJ], criteres:[…] }   journées visibles par les parents
 *   <eventId>__mots    { <clé joueur>: { fort, travail } }
 * Les parents lisent leur fiche sur /bilan (fonction bilanStage, functions/bilan-stage.js : mêmes règles).
 * Classement : total des journées notées ÷ nombre de journées notées du stage (un jour d'absence compte 0).
 */
function bilanJours(ev){ var j=evalJoursStage(ev); return j.length?j:[String(ev.date)]; }
function bilanCle(ev,jour){ return evalCle(ev.id, evalJoursStage(ev).length?jour:null); }
function bilanArrondi(n){ return Math.round(n*10)/10; }
function bilanNb(n){ return String(n).replace(".",","); }
function bilanTotal(scores,criteres){
  if(!scores||!criteres.some(function(c){return Number(scores[c])>0;})) return null;
  return bilanArrondi(criteres.reduce(function(s,c){return s+(Number(scores[c])||0);},0));
}
// Classement (fonction pure, testée) : gens = [{key,prenom,nom}], evals = map des évaluations.
function bilanClassement(ev,gens,evals,criteres,tri){
  var jours=bilanJours(ev);
  var tot=gens.map(function(p){ return jours.map(function(j){ return bilanTotal((evals[bilanCle(ev,j)]||{})[p.key],criteres); }); });
  var notes=jours.map(function(_,i){ return tot.some(function(t){ return t[i]!==null; }); });
  var nb=notes.filter(Boolean).length;
  var lignes=gens.map(function(p,n){
    var faits=tot[n].filter(function(t){ return t!==null; });
    var somme=faits.reduce(function(a,b){return a+b;},0);
    return {p:p, totaux:tot[n].filter(function(_,i){return notes[i];}), presents:faits.length, jours:nb,
      score:nb?bilanArrondi(somme/nb):0, moyenne:faits.length?bilanArrondi(somme/faits.length):null};
  }).filter(function(l){ return l.presents>0; });
  function nom(l){ return evalNorm(l.p.nom)+" "+evalNorm(l.p.prenom); }
  return lignes.sort(function(a,b){ return (tri==="nom"?0:b.score-a.score)||nom(a).localeCompare(nom(b)); });
}
function bilanGens(ev){
  var vus={}, out=[];
  bilanJours(ev).forEach(function(j){
    evalParticipants(ev,evalInscrits[ev.id]||[],evalJoursStage(ev).length?j:null,getPlayers()).forEach(function(p){
      if(!vus[p.key]){ vus[p.key]=1; out.push(p); }
    });
  });
  return out;
}
function bilanEvt(){ return getEvents().find(function(e){return e.id===currentEvalEventId;}); }
function bilanInfo(ev){ return getAllEvaluations()[ev.id+"__publie"]||{jours:[],criteres:[]}; }
function bilanEstPublie(ev,jour){ return (bilanInfo(ev).jours||[]).indexOf(jour)>=0; }
function bilanPublier(jour,oui){
  var ev=bilanEvt(); if(!ev) return;
  var all=getAllEvaluations(), jours=(bilanInfo(ev).jours||[]).filter(function(j){return j!==jour;});
  if(oui) jours.push(jour);
  all[ev.id+"__publie"]={jours:jours.sort(), criteres:getEvalCriteria()};
  saveAllEvaluations(all); buildLiveEval();
  showToast(oui?"Journée publiée : les parents la voient.":"Journée retirée.");
}
var bilanFeuille=null;
function bilanSheet(titre){ bilanFeuille=gmSheet(titre); return bilanFeuille; }
function bilanFermer(){ if(bilanFeuille) bilanFeuille.modal.remove(); bilanFeuille=null; }
// Les inscrits arrivent après l'ouverture de l'écran : classement et envoi attendent qu'ils soient là.
function bilanPret(ev,suite){
  if(!ev.inscr||Array.isArray(evalInscrits[ev.id])) return true;
  showToast("Chargement des inscrits…");
  evalChargerInscrits(ev.id); setTimeout(suite,600);
  return false;
}
// Bloc en tête de l'écran « Évaluer ».
function bilanBloc(ev){
  var lb=document.getElementById("live-eval-leaderboard"), box=document.getElementById("live-eval-bilan");
  if(!box){ box=gmCard(); box.id="live-eval-bilan"; box.style.margin="0 12px 12px"; lb.parentNode.insertBefore(box,lb.previousElementSibling); }
  box.innerHTML="";
  var jour=evalJour||String(ev.date), pub=bilanEstPublie(ev,jour);
  var t=document.createElement("div"); t.style.cssText="font-size:13px;font-weight:800;color:var(--txt)";
  t.textContent=pub?"Cette journée est visible par les parents.":"Les parents ne voient pas encore cette journée.";
  box.appendChild(t);
  var r=gmRow(box);
  r.appendChild(gmBtn(pub?"Retirer la journée":"Publier la journée",pub?"ghost":"primary",function(){ bilanPublier(jour,!pub); }));
  r.appendChild(gmBtn("Classement général","soft",function(){ bilanVoirClassement(); }));
  if(ev.inscr&&typeof evtEstDirigeant==="function"&&evtEstDirigeant()) r.appendChild(gmBtn("Envoyer aux parents","soft",function(){ bilanEnvoyer(); }));
}
// Bouton « Mot du coach » sur la fiche d'un joueur.
function bilanBoutonMot(carte,p){
  var ev=bilanEvt(); if(!ev) return;
  var m=(getAllEvaluations()[ev.id+"__mots"]||{})[p.key]||{};
  var r=gmRow(carte);
  r.appendChild(gmBtn(m.fort||m.travail?"Mot du coach ✓":"Mot du coach","soft",function(){ bilanMot(p); }));
}
function bilanMot(p){
  var ev=bilanEvt(); if(!ev) return;
  var m=(getAllEvaluations()[ev.id+"__mots"]||{})[p.key]||{};
  var s=bilanSheet("Mot du coach");
  var n=document.createElement("div"); n.setAttribute("data-notr",""); n.style.cssText="font-weight:800;margin-bottom:10px;color:var(--txt)"; n.textContent=(p.prenom+" "+p.nom).trim(); s.body.appendChild(n);
  function champ(titre,val){
    var l=document.createElement("div"); l.className="form-label"; l.textContent=titre; s.body.appendChild(l);
    var i=document.createElement("textarea"); i.className="form-input"; i.rows=2; i.maxLength=200; i.value=val||""; i.style.cssText="width:100%;box-sizing:border-box;margin-bottom:10px"; s.body.appendChild(i);
    return i;
  }
  var fort=champ("Point fort",m.fort), travail=champ("À travailler",m.travail);
  gmRow(s.body).appendChild(gmBtn("Enregistrer","primary",function(){
    var all=getAllEvaluations(), k=ev.id+"__mots";
    all[k]=all[k]||{};
    all[k][p.key]={fort:fort.value.trim(), travail:travail.value.trim()};
    saveAllEvaluations(all); s.modal.remove(); buildLiveEval();
  }));
}
function bilanVoirClassement(tri,essai){
  var ev=bilanEvt(); if(!ev) return;
  if((essai||0)<10&&!bilanPret(ev,function(){ bilanVoirClassement(tri,(essai||0)+1); })) return;
  var criteres=getEvalCriteria(), max=criteres.length*5;
  var l=bilanClassement(ev,bilanGens(ev),getAllEvaluations(),criteres,tri||"score");
  var s=bilanSheet("Classement général");
  var h=document.createElement("div"); h.style.cssText="font-size:12px;color:var(--mut);margin-bottom:10px"; h.textContent="Tout le stage. Un jour d'absence compte 0. Réservé au club."; s.body.appendChild(h);
  var r=gmRow(s.body);
  [["score","Par score"],["nom","Par nom"]].forEach(function(o){ r.appendChild(gmBtn(o[1],(tri||"score")===o[0]?"primary":"ghost",function(){ s.modal.remove(); bilanVoirClassement(o[0]); })); });
  if(!l.length){ var v=document.createElement("div"); v.style.cssText="margin-top:12px;font-size:13px;color:var(--mut)"; v.textContent="Aucune note pour le moment."; s.body.appendChild(v); return; }
  var c=gmCard(); c.style.marginTop="12px"; s.body.appendChild(c);
  l.forEach(function(x,i){
    var row=document.createElement("div"); row.style.cssText="display:flex;align-items:center;gap:10px;padding:7px 0";
    row.innerHTML='<div style="width:20px;font-weight:900;color:var(--mut)">'+(tri==="nom"?"":i+1)+'</div><div style="flex:1;font-size:13px;font-weight:700;color:var(--txt)"><span data-notr>'+authEsc((x.p.prenom+" "+x.p.nom).trim())+
      '</span><div style="font-size:11px;font-weight:500;color:var(--mut)">présent '+x.presents+'/'+x.jours+'</div></div><div style="font-size:13px;font-weight:900;color:var(--txt)" data-notr>'+bilanNb(x.score)+'/'+max+'</div>';
    c.appendChild(row);
  });
  gmRow(s.body).appendChild(gmBtn("Voir le PDF","primary",function(){ bilanPdf(ev,l,max,tri); }));
}
function bilanPdf(ev,l,max,tri){
  if(!window.jspdf) return askAlert("Le PDF n'est pas disponible pour le moment. Réessayez avec une connexion.");
  var doc=new window.jspdf.jsPDF(), n=l.length?l[0].jours:0, y=18;
  function entete(){
    doc.setFontSize(15); doc.text(String(ev.titre||"Stage"),14,y); y+=7;
    doc.setFontSize(10); doc.text("Classement général "+(tri==="nom"?"par nom":"par score")+" - réservé au club (un jour d'absence compte 0)",14,y); y+=9;
    doc.setFont(undefined,"bold"); doc.text("Joueur",14,y);
    for(var j=0;j<n&&j<7;j++) doc.text("J"+(j+1),90+j*11,y);
    doc.text("Présence",170,y); doc.text("/"+max,192,y); doc.setFont(undefined,"normal"); y+=7;
  }
  entete();
  l.forEach(function(x){
    if(y>282){ doc.addPage(); y=18; entete(); }
    doc.text(((x.p.prenom||"")+" "+(x.p.nom||"")).trim().slice(0,38),14,y);
    x.totaux.slice(0,7).forEach(function(t,j){ doc.text(t===null?"-":bilanNb(t),90+j*11,y); });
    doc.text(x.presents+"/"+x.jours,170,y); doc.text(bilanNb(x.score),192,y); y+=6.5;
  });
  gmVoirPdf(new File([doc.output("blob")],"classement-stage.pdf",{type:"application/pdf"}));
}
// Le billet d'un enfant évalué (même clé que evalParticipants).
function bilanBillet(p,inscrits){
  return (inscrits||[]).filter(function(x){ return x.statut!=="annule"&&("i_"+x._id===p.key||(x.playerId&&String(x.playerId)===p.key)); })[0]||null;
}
function bilanLien(ev){ return "https://generalmanagerapp.fr/bilan/?e="+encodeURIComponent((window.CURRENT_CLUB_ID||"")+"__"+ev.id); }
function bilanMessage(ev){
  return gmT("Bonjour, suivez les évaluations de votre enfant :")+" "+(ev.titre||"")+"\n"+bilanLien(ev)+"\n"+gmT("Entrez le code reçu à l'inscription et l'année de naissance de votre enfant.");
}
function bilanEnvoyer(essai){
  var ev=bilanEvt(); if(!ev) return;
  if((essai||0)<10&&!bilanPret(ev,function(){ bilanEnvoyer((essai||0)+1); })) return;
  var s=bilanSheet("Envoyer aux parents");
  var h=document.createElement("div"); h.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px"; h.textContent="Le même lien pour tout le monde. Chaque famille ne voit que la fiche de son enfant."; s.body.appendChild(h);
  var txt=bilanMessage(ev);
  var r0=gmRow(s.body);
  r0.appendChild(gmBtn("Publier dans un canal","soft",function(){ s.modal.remove(); bilanCanal(ev); }));
  r0.appendChild(gmBtn("Copier le message","soft",function(){ navigator.clipboard.writeText(txt).then(function(){ showToast("Message copié"); }); }));
  bilanGens(ev).forEach(function(p){
    var b=bilanBillet(p,evalInscrits[ev.id]);
    var tel=b?String(b.tel||"").replace(/[^+0-9]/g,""):"";
    var c=gmCard(); c.style.marginTop="8px"; s.body.appendChild(c);
    var n=document.createElement("div"); n.setAttribute("data-notr",""); n.style.cssText="font-size:13px;font-weight:800;color:var(--txt)"; n.textContent=(p.prenom+" "+p.nom).trim(); c.appendChild(n);
    var d=document.createElement("div"); d.style.cssText="font-size:11px;color:var(--mut)"; c.appendChild(d);
    if(!b){ d.textContent="Pas d'inscription au stage : pas de code. Inscrivez l'enfant pour lui en donner un."; return; }
    if(!tel){ d.textContent="Numéro manquant sur l'inscription."; return; }
    d.setAttribute("data-notr",""); d.textContent=b.tel;
    // Inscrit par le club : la famille n'a jamais vu son code, on le joint à son message.
    var msg=b.source==="club"?txt+"\n"+gmT("Votre code :")+" "+b._id:txt;
    var r=gmRow(c);
    r.appendChild(gmBtn("SMS","primary",function(btn){ window.location.href="sms:"+tel+"?&body="+encodeURIComponent(msg); btn.textContent="SMS ✓"; }));
    r.appendChild(gmBtn("WhatsApp","soft",function(btn){ gmWhatsApp(msg,tel); btn.textContent="WhatsApp ✓"; }));
  });
}
function bilanCanal(ev){
  var s=bilanSheet("Publier dans un canal");
  var equipes=getTeams();
  if(!equipes.length){ var v=document.createElement("div"); v.textContent="Aucune équipe."; s.body.appendChild(v); return; }
  equipes.forEach(function(t){
    var r=gmRow(s.body);
    r.appendChild(gmBtn(t.name,"soft",function(btn){
      if(!window.fbReady||btn.disabled) return;
      btn.disabled=true;
      window.fbAddDoc(window.fbCollection(window.fbDb,"channels",findChannelForTeamText(t.name),"messages"),{
        text:bilanMessage(ev), pseudo:clubPseudo(""), ts:window.fbServerTimestamp(), likeUsers:[], heartUsers:[]
      }).then(function(){ btn.textContent=t.name+" ✓"; }).catch(function(){ btn.disabled=false; askAlert("Le message n'est pas parti."); });
    })).setAttribute("data-notr","");
  });
}
