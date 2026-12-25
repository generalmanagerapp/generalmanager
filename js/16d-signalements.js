/* ===== 16d-signalements.js — Signaler un message au dirigeant ===== */
// Le membre n'envoie que la référence du message (clubs/{id}/signalements) ; la fonction onSignalement
// recopie elle-même le texte et l'auteur (personne ne peut faire dire à un autre ce qu'il n'a pas écrit)
// et prévient le dirigeant. Seul le dirigeant lit les signalements.

var sigListe=[], sigArret=null, sigClub=null;

function sigSignaler(convId,msgId){
  var prive=currentConvKind==="dm";
  var s=gmSheet("Signaler ce message"), b=s.body;
  var t=document.createElement("div"); t.style.cssText="font-size:12.5px;color:var(--mut);line-height:1.5;margin-bottom:10px";
  t.textContent="Le dirigeant du club recevra ce message et son auteur. La personne signalée n'est pas prévenue."; b.appendChild(t);
  var m=document.createElement("textarea"); m.className="form-input"; m.rows=3; m.maxLength=300; m.placeholder="Pourquoi ? (facultatif)"; b.appendChild(m);
  gmRow(b).appendChild(gmBtn("Envoyer le signalement","danger",function(btn){
    if(window.GM_DEMO){ showToast("Mode démo : rien n'est envoyé."); s.modal.remove(); return; }
    if(!window.fbSetDoc||!myUid()){ askAlert("Connexion en cours, réessayez."); return; }
    btn.disabled=true;
    // Un seul signalement par personne et par message : l'identifiant le garantit.
    window.fbSetDoc(window.fbDoc(window.fbDb,"signalements",msgId+"_"+myUid()),{
      convId:String(convId), prive:prive, msgId:String(msgId), motif:m.value.trim().slice(0,300), par:myUid(), at:window.fbServerTimestamp()
    }).then(function(){ showToast("Signalement envoyé au dirigeant"); s.modal.remove(); })
      .catch(function(e){ btn.disabled=false; askAlert(e&&e.code==="permission-denied"?"Vous avez déjà signalé ce message.":"Envoi impossible (connexion ?)."); });
  }));
}
function sigDirigeant(){ var u=window.ASMB_USER; return !!u&&(u.roles||[]).indexOf("dirigeant")>=0; }
// Bandeau en haut de Communauté, pour le dirigeant seul.
function sigEcouter(){
  if(window.GM_DEMO||!sigDirigeant()||!window.fbOnSnapshot||!window.CURRENT_CLUB_ID) return;
  if(sigClub===window.CURRENT_CLUB_ID) return sigBandeau();
  if(sigArret) sigArret();
  sigClub=window.CURRENT_CLUB_ID; sigListe=[];
  sigArret=window.fbOnSnapshot(window.fbCollection(window.fbDb,"signalements"),function(sn){
    sigListe=[]; sn.forEach(function(d){ var x=d.data(); x.id=d.id; if(x.texte!=null) sigListe.push(x); });
    sigBandeau();
  },function(){ sigClub=null; });
}
function sigBandeau(){
  var liste=document.getElementById("channel-list"); if(!liste) return;
  var b=document.getElementById("sig-bandeau");
  if(!sigListe.length||!sigDirigeant()){ if(b) b.remove(); return; }
  if(!b){
    b=document.createElement("button"); b.id="sig-bandeau"; b.type="button";
    b.style.cssText="display:block;width:calc(100% - 24px);margin:10px 12px 0;padding:12px;border-radius:var(--rx);background:var(--red);color:#fff;font-size:13px;font-weight:800;border:none;cursor:pointer";
    b.onclick=sigOuvrir; liste.parentNode.insertBefore(b,liste.previousElementSibling);
  }
  b.textContent="Messages signalés ("+sigListe.length+")";
}
function sigOuvrir(){
  var s=gmSheet("Messages signalés"), b=s.body;
  sigListe.forEach(function(x){
    var c=gmCard(); c.style.padding="12px";
    var h=document.createElement("div"); h.style.cssText="font-size:12px;font-weight:800;color:var(--mut)"; h.setAttribute("data-notr",""); h.textContent=(x.auteur||"")+" · "+(x.canal||""); c.appendChild(h);
    var t=document.createElement("div"); t.style.cssText="font-size:13.5px;color:var(--txt);margin:6px 0;white-space:pre-line;overflow-wrap:anywhere"; t.setAttribute("data-notr",""); t.textContent=x.texte; c.appendChild(t);
    var p=document.createElement("div"); p.style.cssText="font-size:12px;color:var(--txt2)";
    var pl=document.createElement("span"); pl.textContent="Signalé par"; p.appendChild(pl);
    var pv=document.createElement("span"); pv.setAttribute("data-notr",""); pv.textContent=" "+(x.parNom||"")+(x.motif?" : "+x.motif:""); p.appendChild(pv); c.appendChild(p);
    var r=gmRow(c); r.style.marginTop="8px";
    function classer(){ return window.fbDeleteDoc(window.fbDoc(window.fbDb,"signalements",x.id)).then(function(){ c.remove(); }).catch(function(){ askAlert("Suppression impossible."); }); }
    // Messages privés : le dirigeant n'a pas accès à la discussion, il ne peut pas y supprimer.
    if(!x.prive) r.appendChild(gmBtn("Supprimer le message","danger",function(){
      askConfirm("Supprimer ce message pour tout le monde ?",{danger:true,confirmText:"Supprimer"}).then(function(ok){
        if(!ok) return;
        window.fbUpdateDoc(window.fbDoc(window.fbDb,"channels",x.convId,"messages",x.msgId),{deleted:true,deletedByAdmin:true,deletedBy:myChatPseudo(),deletedAt:window.fbServerTimestamp(),text:"",mediaUrl:"",fileName:""})
          .then(classer).catch(function(){ askAlert("Suppression impossible."); });
      });
    }));
    r.appendChild(gmBtn("Classer","soft",classer));
    b.appendChild(c);
  });
}
