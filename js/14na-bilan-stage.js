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
// « Envoyé » : ce que le club a déjà envoyé à la famille (retenu pour tout le staff).
function bilanEnvois(ev){ return getAllEvaluations()[ev.id+"__envois"]||{}; }
function bilanMarquer(ev,cle){
  var all=getAllEvaluations(), k=ev.id+"__envois";
  all[k]=all[k]||{}; all[k][cle]=Date.now(); saveAllEvaluations(all);
}
function bilanSigle(nom){
  if(nom.querySelector(".bilan-envoye")) return;
  var v=document.createElement("span"); v.className="bilan-envoye"; v.textContent=gmT("✓ Envoyé");
  v.style.cssText="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:10px;background:#16803c;color:#fff;font-size:11px;font-weight:800;vertical-align:middle";
  nom.appendChild(v);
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
  if(ev.inscr&&typeof evtAccesEntrees==="function"&&evtAccesEntrees(ev)) r.appendChild(gmBtn("Envoyer aux parents","soft",function(){ bilanEnvoyer(); }));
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
    var row=document.createElement("button"); row.type="button"; row.className="bilan-ligne"; row.style.cssText="display:flex;align-items:center;gap:10px;padding:9px 0;width:100%;background:none;border:0;text-align:left;cursor:pointer";
    row.addEventListener("click",function(){ bilanFiche(x.p); });
    row.innerHTML='<div style="width:20px;font-weight:900;color:var(--mut)">'+(tri==="nom"?"":i+1)+'</div><div style="flex:1;font-size:13px;font-weight:700;color:var(--txt)"><span data-notr>'+authEsc((x.p.prenom+" "+x.p.nom).trim())+
      '</span><div style="font-size:11px;font-weight:500;color:var(--mut)">présent '+x.presents+'/'+x.jours+'</div></div><div style="font-size:13px;font-weight:900;color:var(--txt)" data-notr>'+bilanNb(x.score)+'/'+max+'</div><div style="color:var(--mut)">›</div>';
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
// Fiche d'un enfant (fonction pure, testée) : ses notes jour par jour, son mot et sa moyenne. Aucun autre enfant.
function bilanFicheDonnees(ev,p,evals,criteres){
  var tous=bilanJours(ev).filter(function(j){ var m=evals[bilanCle(ev,j)]||{}; return Object.keys(m).some(function(k){ return bilanTotal(m[k],criteres)!==null; }); });
  var jours=tous.map(function(j){
    var s=(evals[bilanCle(ev,j)]||{})[p.key], total=bilanTotal(s,criteres);
    return {date:j, total:total, notes:total===null?null:criteres.map(function(c){ return Number(s[c])||0; })};
  });
  var faits=jours.filter(function(j){ return j.total!==null; });
  return {enfant:(p.prenom+" "+p.nom).trim(), criteres:criteres, max:criteres.length*5, jours:jours, presents:faits.length,
    moyenne:faits.length?bilanArrondi(faits.reduce(function(a,j){ return a+j.total; },0)/faits.length):null,
    mot:(evals[ev.id+"__mots"]||{})[p.key]||{}};
}
// Notes en chiffres ou en étoiles, au choix du dirigeant pour ce stage : les parents (/bilan) suivent.
function bilanEtoiles(ev){ return !!(getAllEvaluations()[ev.id+"__style"]||{}).etoiles; }
function bilanEtoilesChoisir(ev,oui){ var all=getAllEvaluations(); all[ev.id+"__style"]={etoiles:!!oui}; saveAllEvaluations(all); }
function bilanEtoilesTexte(n){ n=Math.max(0,Math.min(5,Math.round(n))); return "★★★★★".slice(0,n)+"☆☆☆☆☆".slice(0,5-n); }
function bilanJJ(d){ return d.slice(8,10)+"/"+d.slice(5,7); }
function bilanFiche(p){
  var ev=bilanEvt(); if(!ev) return;
  var d=bilanFicheDonnees(ev,p,getAllEvaluations(),getEvalCriteria()), dir=typeof evtEstDirigeant==="function"&&evtEstDirigeant();
  var etoiles=bilanEtoiles(ev), s=bilanSheet("Fiche d'évaluation");
  var n=document.createElement("div"); n.setAttribute("data-notr",""); n.style.cssText="font-size:16px;font-weight:900;color:var(--txt);margin-bottom:8px"; n.textContent=d.enfant; s.body.appendChild(n);
  if(dir){
    var r=gmRow(s.body);
    [["Chiffres",false],["Étoiles",true]].forEach(function(o){ r.appendChild(gmBtn(o[0],etoiles===o[1]?"primary":"ghost",function(){ bilanEtoilesChoisir(ev,o[1]); s.modal.remove(); bilanFiche(p); })); });
  }
  var c=gmCard(); c.style.cssText+=";margin-top:10px;overflow-x:auto"; s.body.appendChild(c);
  var td='<td style="padding:5px 4px;text-align:center;border-bottom:1px solid var(--bdr);white-space:nowrap" data-notr>', tg='<td style="padding:5px 4px 5px 0;border-bottom:1px solid var(--bdr)" data-notr>';
  var h='<table style="width:100%;border-collapse:collapse;font-size:12px;color:var(--txt)"><tr>'+tg+'</td>'+d.jours.map(function(j){ return td+'<b>'+bilanJJ(j.date)+'</b></td>'; }).join("")+'</tr>';
  d.criteres.forEach(function(cr,i){ h+='<tr>'+tg+authEsc(cr)+'</td>'+d.jours.map(function(j){ return td+(!j.notes?"–":etoiles?'<span style="color:#d99a00;font-size:11px">'+bilanEtoilesTexte(j.notes[i])+'</span>':bilanNb(j.notes[i]))+'</td>'; }).join("")+'</tr>'; });
  h+='<tr>'+tg+'<b>/'+d.max+'</b></td>'+d.jours.map(function(j){ return td+'<b>'+(j.total===null?"–":bilanNb(j.total))+'</b></td>'; }).join("")+'</tr></table>';
  h+='<div style="display:flex;align-items:flex-end;gap:10px;height:96px;margin-top:14px;border-bottom:1px solid var(--bdr)" data-notr>'+d.jours.map(function(j){
    return '<div style="flex:1;text-align:center;font-size:12px;font-weight:800;color:var(--txt)">'+(j.total===null?"":bilanNb(j.total)+'<div style="height:'+Math.round(j.total/(d.max||1)*70)+'px;background:var(--dkg);border-radius:4px 4px 0 0"></div>')+'</div>'; }).join("")+'</div>';
  c.innerHTML=h;
  function ligne(titre,texte){ if(!texte) return; var x=document.createElement("div"); x.style.cssText="font-size:13px;margin-top:10px;color:var(--txt)"; var t=document.createElement("b"); t.textContent=titre; var v=document.createElement("div"); v.setAttribute("data-notr",""); v.textContent=texte; x.appendChild(t); x.appendChild(v); c.appendChild(x); }
  ligne("Point fort",d.mot.fort); ligne("À travailler",d.mot.travail);
  if(d.moyenne!==null){
    ligne("Moyenne du stage",bilanNb(d.moyenne)+"/"+d.max);
    ligne("Jours présents",d.presents+"/"+d.jours.length);
  }
  var bas=gmRow(s.body);
  if(dir) bas.appendChild(gmBtn("Envoyer son PDF","primary",function(){
    var f=bilanFichePdf(ev,d,etoiles); if(!f) return;
    var peut=false; try{ peut=!!(navigator.canShare&&navigator.canShare({files:[f]})); }catch(e){}
    if(peut) navigator.share({files:[f]}).then(function(){ bilanMarquer(ev,p.key); }).catch(function(e){ if(!e||e.name!=="AbortError") gmVoirPdf(f); });
    else gmVoirPdf(f);
  }));
  bas.appendChild(gmBtn("Voir son PDF","soft",function(){ var f=bilanFichePdf(ev,d,etoiles); if(f) gmVoirPdf(f); }));
  gmRow(s.body).appendChild(gmBtn("Retour au classement","ghost",function(){ s.modal.remove(); bilanVoirClassement(); }));
}
// Étoile dessinée : la police des PDF n'a pas le caractère ★.
function bilanPdfEtoile(doc,cx,cy,r,pleine){
  var pts=[]; for(var i=0;i<10;i++){ var a=-Math.PI/2+i*Math.PI/5, q=i%2?r*0.45:r; pts.push([cx+q*Math.cos(a),cy+q*Math.sin(a)]); }
  var rel=pts.slice(1).map(function(p,i){ return [p[0]-pts[i][0],p[1]-pts[i][1]]; });
  doc.lines(rel,pts[0][0],pts[0][1],[1,1],pleine?"FD":"S",true);
}
function bilanFichePdf(ev,d,etoiles){
  if(!window.jspdf){ askAlert("Le PDF n'est pas disponible pour le moment. Réessayez avec une connexion."); return null; }
  var doc=new window.jspdf.jsPDF({orientation:d.jours.length>5?"landscape":"portrait"}), y=18;
  var larg=d.jours.length>5?215:126, pas=Math.min(25,larg/(d.jours.length||1)), r=Math.min(1.7,(pas-3)/11);
  doc.setFontSize(15); doc.text(String(ev.titre||"Stage"),14,y); y+=8;
  doc.setFontSize(11); doc.text("Fiche d'évaluation de "+d.enfant,14,y); y+=10;
  doc.setFontSize(10); doc.text("Critère (sur 5)",14,y);
  d.jours.forEach(function(j,k){ doc.text(bilanJJ(j.date),70+k*pas,y); }); y+=7;
  d.criteres.forEach(function(c,i){
    doc.text(String(c).slice(0,28),14,y);
    d.jours.forEach(function(j,k){
      if(!j.notes) return doc.text("-",70+k*pas,y);
      if(!etoiles) return doc.text(bilanNb(j.notes[i]),70+k*pas,y);
      doc.setDrawColor(217,154,0); doc.setFillColor(217,154,0);
      for(var e=0;e<5;e++) bilanPdfEtoile(doc,70+k*pas+r+e*r*2.15,y-1.3,r,e<j.notes[i]);
    });
    y+=6.5;
  });
  doc.setFont(undefined,"bold"); doc.text("Total /"+d.max,14,y); d.jours.forEach(function(j,k){ doc.text(j.total===null?"abs.":bilanNb(j.total),70+k*pas,y); }); doc.setFont(undefined,"normal"); y+=12;
  [["Point fort : ",d.mot.fort],["À travailler : ",d.mot.travail]].forEach(function(m){ if(!m[1]) return; var l=doc.splitTextToSize(m[0]+m[1],180); doc.text(l,14,y); y+=6*l.length; });
  if(d.moyenne!==null){ y+=4; doc.setFont(undefined,"bold"); doc.text("Moyenne du stage : "+bilanNb(d.moyenne)+"/"+d.max+" ("+d.presents+" jours sur "+d.jours.length+")",14,y); }
  return new File([doc.output("blob")],"fiche-"+evalNorm(d.enfant).replace(/[^a-z0-9]+/g,"-")+".pdf",{type:"application/pdf"});
}
// Le billet d'un enfant évalué (même clé que evalParticipants).
function bilanBillet(p,inscrits){
  return (inscrits||[]).filter(function(x){ return x.statut!=="annule"&&("i_"+x._id===p.key||(x.playerId&&String(x.playerId)===p.key)); })[0]||null;
}
function bilanLien(ev){ return "https://generalmanagerapp.fr/bilan/?e="+encodeURIComponent((window.CURRENT_CLUB_ID||"")+"__"+ev.id); }
function bilanMessage(ev){
  return gmT("Bonjour, suivez les évaluations de votre enfant :")+" "+(ev.titre||"")+"\n"+bilanLien(ev)+"\n"+gmT("Entrez le code reçu à l'inscription et l'année de naissance de votre enfant.");
}
// Envoi dans l'appli par le serveur (fonction envoyerFiches) : le responsable n'a ni numéros ni codes à voir.
var BILAN_ENVOI_URL="https://europe-west1-asmb-app.cloudfunctions.net/envoyerFiches";
function bilanEnvoyerAppli(ev){
  var u=window.fbAuth&&window.fbAuth.currentUser;
  if(!u||window.GM_DEMO) return Promise.reject(new Error(window.GM_DEMO?"demo":"connexion"));
  return u.getIdToken().then(function(j){
    return fetch(BILAN_ENVOI_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+j},body:JSON.stringify({clubId:window.CURRENT_CLUB_ID,eventId:String(ev.id)})});
  }).then(function(r){ return r.json().then(function(d){ if(!r.ok) throw new Error(d.erreur||""); return d; }); });
}
// Envoyé / ouvert, tenu par le serveur : { clé du joueur : {surAppli, envoyeLe, ouvertLe} }.
function bilanLireSuivi(ev){
  if(window.GM_DEMO||!window.fbGetDocs||!window.fbQuery) return Promise.resolve({});
  return window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"evt_fiches"),window.fbWhere("eventId","==",String(ev.id))))
    .then(function(sn){ var o={}; sn.forEach(function(d){ var v=d.data(); o[v.cle]=v; }); return o; }).catch(function(){ return {}; });
}
function bilanQuand(ms){
  var d=new Date(ms), z=function(n){ return ("0"+n).slice(-2); };
  return z(d.getDate())+"/"+z(d.getMonth()+1)+" à "+z(d.getHours())+":"+z(d.getMinutes());
}
function bilanOuvert(nom,ms){
  if(nom.querySelector(".bilan-ouvert")) return;
  var v=document.createElement("span"); v.className="bilan-ouvert"; v.setAttribute("data-notr",""); v.textContent=gmT("✓ Ouvert le")+" "+bilanQuand(ms);
  v.style.cssText="display:inline-block;margin-left:8px;padding:2px 8px;border-radius:10px;background:var(--dkg);color:#fff;font-size:11px;font-weight:800;vertical-align:middle";
  nom.appendChild(v);
}
function bilanEnvoyer(essai){
  var ev=bilanEvt(); if(!ev) return;
  if((essai||0)<10&&!bilanPret(ev,function(){ bilanEnvoyer((essai||0)+1); })) return;
  var s=bilanSheet("Envoyer aux parents");
  var h=document.createElement("div"); h.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin-bottom:10px"; h.textContent="Le même lien pour tout le monde. Chaque famille ne voit que la fiche de son enfant."; s.body.appendChild(h);
  var txt=bilanMessage(ev), dir=typeof evtEstDirigeant==="function"&&evtEstDirigeant(), lignes={};
  var envoi=gmRow(s.body);
  envoi.appendChild(gmBtn("Envoyer les fiches dans l'appli","primary",function(btn){
    btn.disabled=true;
    bilanEnvoyerAppli(ev).then(function(d){
      showToast(gmT("Fiches envoyées :")+" "+d.envoyes+(d.absents?" · "+gmT("pas sur l'appli :")+" "+d.absents:""));
      s.modal.remove(); bilanEnvoyer();
    }).catch(function(e){
      btn.disabled=false;
      var m=(e&&e.message)||"";
      askAlert(m==="publier"?"Publiez d'abord au moins une journée.":m==="demo"?"En démo, rien n'est envoyé.":"L'envoi n'a pas fonctionné. Réessayez.");
    });
  }));
  if(dir){
    var r0=gmRow(s.body);
    r0.appendChild(gmBtn("Publier dans un canal","soft",function(){ s.modal.remove(); bilanCanal(ev); }));
    r0.appendChild(gmBtn("Copier le message","soft",function(){ navigator.clipboard.writeText(txt).then(function(){ showToast("Message copié"); }); }));
  }
  bilanGens(ev).forEach(function(p){
    var b=bilanBillet(p,evalInscrits[ev.id]);
    var tel=b?String(b.tel||"").replace(/[^+0-9]/g,""):"";
    var c=gmCard(); c.style.marginTop="8px"; s.body.appendChild(c);
    var n=document.createElement("div"); n.setAttribute("data-notr",""); n.style.cssText="font-size:13px;font-weight:800;color:var(--txt)"; n.textContent=(p.prenom+" "+p.nom).trim(); c.appendChild(n);
    if(bilanEnvois(ev)[p.key]) bilanSigle(n);
    var d=document.createElement("div"); d.style.cssText="font-size:11px;color:var(--mut)"; c.appendChild(d);
    var etat=document.createElement("div"); etat.style.cssText="font-size:11px;font-weight:700;color:var(--txt2)"; c.appendChild(etat);
    lignes[p.key]={n:n,etat:etat};
    function envoye(){ bilanMarquer(ev,p.key); bilanSigle(n); }
    if(!dir) return;
    gmRow(c).appendChild(gmBtn("Son PDF","soft",function(){ s.modal.remove(); bilanFiche(p); }));
    if(!b){ d.textContent="Pas d'inscription au stage : pas de code. Inscrivez l'enfant pour lui en donner un."; return; }
    if(!tel){ d.textContent="Numéro manquant sur l'inscription."; return; }
    d.setAttribute("data-notr",""); d.textContent=b.tel;
    // Inscrit par le club : la famille n'a jamais vu son code, on le joint à son message.
    var msg=b.source==="club"?txt+"\n"+gmT("Votre code :")+" "+b._id:txt;
    var r=gmRow(c);
    r.appendChild(gmBtn("SMS","primary",function(){ envoye(); window.location.href="sms:"+tel+"?&body="+encodeURIComponent(msg); }));
    r.appendChild(gmBtn("WhatsApp","soft",function(){ envoye(); gmWhatsApp(msg,tel); }));
  });  bilanLireSuivi(ev).then(function(o){
    Object.keys(lignes).forEach(function(k){
      var v=o[k], l=lignes[k]; if(!v) return;
      if(v.envoyeLe) bilanSigle(l.n);
      if(v.ouvertLe) bilanOuvert(l.n,v.ouvertLe);
      else if(v.surAppli===false) l.etat.textContent="Pas sur l'appli : à envoyer par WhatsApp (dirigeant)";
    });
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

// Accueil du parent : la fiche reçue pour le stage de son enfant, en tête (60 jours).
function bilanCarteParent(){
  var u=window.ASMB_USER||{}, hero=document.getElementById("home-hero-parent");
  if(!u.uid||!hero||window.GM_DEMO||!window.fbGetDoc) return;
  window.fbGetDoc(window.fbDoc(window.fbDb,"mes_fiches",u.uid)).then(function(sn){
    var items=sn&&sn.exists()?sn.data().items||{}:{};
    var l=Object.keys(items).map(function(k){ return items[k]; }).filter(function(x){
      return x.clubId===window.CURRENT_CLUB_ID&&Date.now()-x.le<60*86400000&&/^https:\/\/generalmanagerapp\.fr\/bilan\/\?k=[A-Za-z0-9_-]{24}$/.test(x.url||"");
    }).sort(function(a,b){ return b.le-a.le; });
    var box=document.getElementById("parent-fiches");
    if(!box){ if(!l.length) return; box=document.createElement("div"); box.id="parent-fiches"; hero.parentNode.insertBefore(box,hero); }
    box.innerHTML="";
    l.slice(0,4).forEach(function(x){
      var c=gmCard(); c.style.margin="12px 12px 0";
      var t=document.createElement("div"); t.style.cssText="font-size:11px;font-weight:700;color:var(--mut)"; t.setAttribute("data-notr",""); t.textContent="Stage · "+x.enfant; c.appendChild(t);
      var n=document.createElement("div"); n.style.cssText="font-size:16px;font-weight:900;color:var(--txt);margin:2px 0 8px"; n.setAttribute("data-notr",""); n.textContent=x.titre; c.appendChild(n);
      c.appendChild(gmBtn("Voir son évaluation","primary",function(){ window.open(x.url,"_blank","noopener"); }));
      box.appendChild(c);
    });
  }).catch(function(){});
}
