/* ===== 16c-programmes.js — Messages programmés =====
   Appui long sur le bouton d'envoi : le message partira plus tard (au moins 15 minutes).
   Enregistré sous la conversation (channels|dms/{id}/programmes), visible de son auteur seul ;
   la fonction `messagesProgrammes` (functions/) revérifie ses droits et l'envoie à l'heure dite. */

var PROG_MIN_MS=15*60000, PROG_MAX_MS=365*86400000;
var progUnsub=null, progListe=[], progConv=null;

// Date et heure saisies -> instant ; null si illisible.
function progInstant(jour,heure){
  if(!/^\d{4}-\d{2}-\d{2}$/.test(jour||"")||!/^\d{2}:\d{2}/.test(heure||"")) return null;
  var d=new Date(jour+"T"+heure.slice(0,5)+":00");
  return isNaN(d.getTime())?null:d;
}
function progErreur(instant,maintenant){
  if(!instant) return "Choisissez une date et une heure.";
  var ecart=instant.getTime()-(maintenant||Date.now());
  if(ecart<PROG_MIN_MS) return "Il faut au moins 15 minutes d'avance.";
  if(ecart>PROG_MAX_MS) return "Un an maximum.";
  return "";
}
function progJourHeure(d){
  var p=function(n){ return (n<10?"0":"")+n; };
  return {jour:d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate()), heure:p(d.getHours())+":"+p(d.getMinutes())};
}
function progDate(x){ var t=x&&x.envoiAt; return t&&t.toDate?t.toDate():new Date(t); }
function progCol(conv){ return window.fbCollection(window.fbDb,conv.coll,conv.id,"programmes"); }
function progDoc(conv,id){ return window.fbDoc(window.fbDb,conv.coll,conv.id,"programmes",id); }

// Feuille de programmation ; `existant` pour modifier un message déjà programmé.
function progFeuille(existant){
  var conv=existant?progConv:{coll:convColl(),id:currentChannelId};
  var champ=document.getElementById("chat-msg");
  var texte=existant?existant.text:((champ&&champ.value)||"").trim();
  if(!texte){ askAlert("Écrivez d'abord le message, puis restez appuyé sur le bouton d'envoi."); return; }
  if(!existant&&conv.coll==="channels"&&currentChannelData&&currentChannelData.evt){ askAlert("La programmation n'existe pas dans le fil d'un événement."); return; }
  var s=gmSheet(existant?"Modifier le message programmé":"Programmer le message");
  var depart=existant?progDate(existant):new Date(Math.ceil((Date.now()+3600000)/300000)*300000), v=progJourHeure(depart);
  var style="width:100%;box-sizing:border-box;padding:11px 12px;border-radius:12px;border:1.5px solid var(--bdr);background:var(--card);color:var(--txt);font:inherit;font-size:14px";
  s.body.innerHTML='<textarea class="prog-texte" rows="3" maxlength="4000" style="'+style+';resize:vertical">'+authEsc(texte)+'</textarea>'+
    '<div style="display:flex;gap:8px;margin:10px 0"><input type="date" class="prog-jour" min="'+progJourHeure(new Date()).jour+'" value="'+v.jour+'" style="'+style+'"><input type="time" class="prog-heure" value="'+v.heure+'" style="'+style+'"></div>'+
    '<div style="font-size:12px;color:var(--mut)">Au moins 15 minutes à l\'avance.</div>';
  var ok=gmBtn(existant?"Enregistrer":"Programmer","primary",function(){
    var t=s.body.querySelector(".prog-texte").value.trim();
    var quand=progInstant(s.body.querySelector(".prog-jour").value,s.body.querySelector(".prog-heure").value);
    var err=t?progErreur(quand):"Le message est vide.";
    if(err){ askAlert(err); return; }
    ok.disabled=true;
    var ecrit;
    if(existant) ecrit=window.fbUpdateDoc(progDoc(conv,existant.id),{text:t,envoiAt:quand});
    else {
      var d=Object.assign({text:t,pseudo:myChatPseudo(),envoiAt:quand},mySenderMeta());
      if(replyingTo) d.replyTo={id:replyingTo.id,pseudo:replyingTo.pseudo,text:replyingTo.text};
      ecrit=window.fbAddDoc(progCol(conv),d);
    }
    ecrit.then(function(){
      s.modal.remove();
      if(!existant){ if(champ) champ.value=""; cancelReply(); }
    }).catch(function(e){ ok.disabled=false; askAlert("Impossible de programmer : "+((e&&e.code)||e)); });
  });
  ok.style.marginTop="12px"; ok.style.width="100%";
  s.body.appendChild(ok);
}

function progListeFeuille(){
  var s=gmSheet("Messages programmés");
  progListe.forEach(function(x){
    var bloc=document.createElement("div"); bloc.style.cssText="padding:10px 0;border-bottom:1px solid var(--bdr)";
    bloc.innerHTML='<div style="font-size:12px;font-weight:800;color:'+(x.refus?"var(--red)":"var(--dkg)")+'">'+
      authEsc(progDate(x).toLocaleString("fr-FR",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"}))+(x.refus?" · Non envoyé":"")+'</div>'+
      '<div data-notr style="font-size:13.5px;color:var(--txt);margin:4px 0 8px;white-space:pre-wrap;overflow-wrap:anywhere">'+authEsc(x.text)+'</div>';
    var actions=document.createElement("div"); actions.style.cssText="display:flex;gap:8px";
    if(!x.refus) actions.appendChild(gmBtn("Modifier","",function(){ s.modal.remove(); progFeuille(x); }));
    actions.appendChild(gmBtn("Supprimer","danger",function(){
      window.fbDeleteDoc(progDoc(progConv,x.id)).then(function(){ s.modal.remove(); }).catch(function(e){ askAlert("Suppression impossible : "+((e&&e.code)||e)); });
    }));
    bloc.appendChild(actions); s.body.appendChild(bloc);
  });
}

function progBouton(){
  var b=document.getElementById("chat-prog-btn"); if(!b) return;
  b.style.display=progListe.length?"flex":"none";
  var n=b.querySelector("span"); if(n) n.textContent=progListe.length;
}

// Appelé à chaque ouverture d'une conversation (listenMessages).
function progEcouter(coll,id){
  if(progUnsub){ progUnsub(); progUnsub=null; }
  progListe=[]; progConv={coll:coll,id:id}; progBouton();
  var uid=myUid(); if(!uid||!window.fbReady) return;
  progUnsub=window.fbOnSnapshot(window.fbQuery(progCol(progConv),window.fbWhere("senderUid","==",uid)),function(snap){
    var l=[]; snap.forEach(function(d){ l.push(Object.assign({id:d.id},d.data())); });
    progListe=l.sort(function(a,b){ return progDate(a)-progDate(b); });
    progBouton();
  },function(){ progListe=[]; progBouton(); });
}

// Appui long (ou clic droit sur ordinateur) sur le bouton d'envoi.
function progBrancher(){
  var b=document.getElementById("chat-send"); if(!b) return;
  var minuteur=null, long=false;
  var annuler=function(){ clearTimeout(minuteur); };
  b.addEventListener("pointerdown",function(e){ if(e.button) return; long=false; minuteur=setTimeout(function(){ long=true; progFeuille(); },500); });
  ["pointerup","pointerleave","pointercancel"].forEach(function(n){ b.addEventListener(n,annuler); });
  b.addEventListener("contextmenu",function(e){ e.preventDefault(); annuler(); if(!long){ long=true; progFeuille(); } });
  b.addEventListener("click",function(){ if(long){ long=false; return; } sendMsg(); });
}
progBrancher();
