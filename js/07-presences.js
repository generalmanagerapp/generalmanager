/* ===== 07-presences.js — Pointage des presences et envoi groupe aux familles ===== */
// ═══ PRESENCES ═══════════════════════════════════════════════════
var currentPresenceEventId=null;

// Pointage de départ : ce qui est déjà pointé, sinon la réponse de la famille. Sans rien de tout ça, un entraînement
// part sur « présent » (on ne coche que les absents) ; un match part vide : on pointe au fur et à mesure des arrivées.
function presenceDepart(ev,pid){
  var st=(ev.presences||{})[pid]; if(st) return st;
  if(repStatut(repDe(ev.id,pid))==="absent") return "absent";
  return ev.type==="match"?"":"present";
}
// Plusieurs personnes peuvent pointer la même équipe : on ne remplace que ce qui a été touché ici.
function presencesFusion(actuelles,lignes){
  var r=Object.assign({},actuelles||{});
  lignes.forEach(function(l){ if(l.touche){ if(l.state) r[l.pid]=l.state; else delete r[l.pid]; } else if(l.state&&!r[l.pid]) r[l.pid]=l.state; });
  return r;
}
function presenceBoutons(pid,state){
  return [["present","Présent"],["retard","Retard"],["absent","Absent"]].map(function(x){
    return '<button type="button" class="pr-b '+x[0]+'" data-pid="'+authEsc(pid)+'" data-state="'+x[0]+'" aria-pressed="'+(state===x[0])+'" onclick="setPresenceState(this)">'+x[1]+'</button>';
  }).join("");
}
function openPresences(eventId){
  var ev=getEvents().find(function(e){return e.id===eventId;});
  if(!ev)return;
  currentPresenceEventId=eventId;
  document.getElementById("presence-title").textContent="Présences · "+ev.titre;
  document.getElementById("presence-sub").textContent=ev.date.split("-").reverse().join("/")+(ev.heure?" · "+ev.heure:"")+(ev.equipe?" · "+ev.equipe:"");
  var joueurs=getPlayersForEvent(ev); if(!joueurs.length) joueurs=getPlayers();
  // Match : les convoqués, et ceux déjà pointés même s'ils ne le sont plus.
  var conv=ev.type==="match"?(ev.convocations||[]).map(String):[];
  if(conv.length){ var l=getPlayers().filter(function(p){ return conv.indexOf(String(p.id))>=0||(ev.presences||{})[p.id]; }); if(l.length) joueurs=l; }
  joueurs=joueurs.slice().sort(function(a,b){ return String(a.prenom||"").localeCompare(String(b.prenom||"")); });
  var el=document.getElementById("presence-list");
  el.innerHTML=ev.type==="match"?'<button type="button" class="pr-tous" onclick="presencesTous()">Tous présents</button>':"";
  joueurs.forEach(function(p){
    var div=document.createElement("div"); div.className="pr-l";
    div.innerHTML='<div class="pr-n"><span data-notr>'+authEsc(p.prenom)+' '+authEsc(p.nom)+'</span><span id="selfdecl-'+authEsc(p.id)+'"></span></div><div class="pr-bs">'+presenceBoutons(p.id,presenceDepart(ev,p.id))+'</div>';
    el.appendChild(div);
    checkExistingCheckin(eventId,p.id).then(function(existing){
      var badgeEl=document.getElementById("selfdecl-"+p.id);
      if(!badgeEl||!existing||currentPresenceEventId!==eventId)return;
      var labels={present:"✓ auto",retard:"retard (auto)",absent:"✕ auto"};
      var colors={present:"#17703A",retard:"#B4500A",absent:"#C0392B"};
      if(labels[existing.status]) badgeEl.innerHTML='<span style="font-size:11px;font-weight:700;padding:2px 6px;border-radius:8px;color:#fff;background:'+colors[existing.status]+'">'+labels[existing.status]+'</span>';
    });
  });
  document.getElementById("modal-presence").style.display="flex";
}
// Un 2e appui sur le même bouton l'enlève.
function setPresenceState(btn){
  var deja=btn.getAttribute("aria-pressed")==="true", z=btn.parentElement;
  z.querySelectorAll("button").forEach(function(b){ b.setAttribute("aria-pressed",String(b===btn&&!deja)); });
  z.setAttribute("data-touche","1");
}
// Ceux qui n'ont encore rien : présents (les absents et les retards déjà notés ne bougent pas).
function presencesTous(){
  document.querySelectorAll("#presence-list .pr-bs").forEach(function(z){ if(!z.querySelector('[aria-pressed="true"]')) setPresenceState(z.querySelector(".present")); });
}
function savePresences(){
  var events=getEvents();
  var idx=events.findIndex(function(e){return e.id===currentPresenceEventId;});
  if(idx<0)return;
  var lignes=[];
  document.querySelectorAll("#presence-list .pr-bs").forEach(function(z){
    var b=z.querySelector('[aria-pressed="true"]');
    lignes.push({pid:z.querySelector("button").dataset.pid,state:b?b.dataset.state:"",touche:z.hasAttribute("data-touche")});
  });
  events[idx].presences=presencesFusion(events[idx].presences,lignes);
  saveEvents(events);
  closeModal("modal-presence");
  buildPlanning(); coachMaj();
  showToast("Présences enregistrées !");
}

// ═══ BROADCAST EMAIL ═════════════════════════════════════════════
function getAllContactEmails(){
  var lics=getLicences();
  var emails=[];
  lics.forEach(function(lic){
    if(!lic.fiche)return;
    var f=lic.fiche;
    [f.emailLic,f.respEmail,f.resp2Email].forEach(function(e){
      if(e&&e.trim()&&emails.indexOf(e.trim())<0)emails.push(e.trim());
    });
  });
  return emails;
}

function showBroadcast(){
  var emails=getAllContactEmails();
  document.getElementById("broadcast-count").textContent=emails.length+" destinataire"+(emails.length>1?"s":"")+" trouvé"+(emails.length>1?"s":"")+" dans les inscriptions";
  document.getElementById("bc-sujet").value="";
  document.getElementById("bc-message").value="";
  document.getElementById("bc-signature").value=localStorage.getItem("asmb_broadcast_signature")||"";
  var tip=document.getElementById("bc-mail-tip");
  if(tip)tip.style.display=localStorage.getItem("asmb_tip_bc_mail_dismissed")?"none":"flex";
  document.getElementById("modal-broadcast").style.display="flex";
}

function dismissMailTip(elId,storageKey){
  localStorage.setItem(storageKey,"1");
  var el=document.getElementById(elId);
  if(el)el.style.display="none";
}

function sendBroadcast(){
  var sujet=document.getElementById("bc-sujet").value.trim();
  var message=document.getElementById("bc-message").value.trim();
  var signature=document.getElementById("bc-signature").value.trim();
  if(!sujet||!message){askAlert("Objet et message obligatoires");return;}
  var emails=getAllContactEmails();
  if(!emails.length){askAlert("Aucun contact email trouvé");return;}
  localStorage.setItem("asmb_broadcast_signature",signature);
  var sigBlock=signature?(signature+"\n"+clubLabel()):("L'équipe "+clubLabel());
  var body="Bonjour,\n\n"+message+"\n\n"+sigBlock;
  var mailto="mailto:?bcc="+emails.join(",")+"&subject="+encodeURIComponent(sujet)+"&body="+encodeURIComponent(body);
  window.location.href=mailto;
  closeModal("modal-broadcast");
}

