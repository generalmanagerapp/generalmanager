/* ===== 06n-rappel-cotisation.js — Rappel des cotisations impayées par notification ===== */
// Un seul geste pour toutes les familles qui n'ont pas payé. Le club écrit clubs/{id}/rappels, la fonction
// onRappelClub envoie les notifications et répond sur la même fiche (envoyés, familles sans notification).

function rcotPeut(){
  var u=window.ASMB_USER;
  return !!u&&((u.roles||[]).indexOf("dirigeant")>=0||(typeof hasModulePermission==="function"&&hasModulePermission("licences")));
}
// Licences avec un reste à payer. pid : fiche joueur liée (sans elle, pas de compte famille à prévenir).
function rcotImpayes(){
  return getLicences().filter(function(l){ var s=licenceStatutPaiement(l); return (s==="impaye"||s==="partiel")&&licenceMontantDu(l)>0; }).map(function(l){
    var f=l.fiche||{};
    return {code:l.code, pid:playerIdDeLicence(l), prenom:String(f.prenom||"").slice(0,30), nom:((f.prenom||"")+" "+(f.nom||"")).trim(),
      reste:Math.round(licenceMontantDu(l)*100)/100, dernier:licenceDerniereRelance(l), peut:licencePeutRelancer(l)};
  }).sort(function(a,b){ return a.nom.localeCompare(b.nom); });
}
function rcotOuvrir(){
  var l=rcotImpayes(), s=gmSheet("Rappel de cotisation"), b=s.body;
  var aide=document.createElement("div"); aide.style.cssText="font-size:12px;color:var(--mut);line-height:1.5;margin-bottom:10px";
  aide.textContent="Chaque famille cochée reçoit une notification avec le montant restant. Le paiement se suit ensuite sur la licence.";
  b.appendChild(aide);
  var cases=[];
  l.forEach(function(x){
    var lab=document.createElement("label"); lab.style.cssText="display:flex;gap:10px;align-items:center;padding:8px 2px;border-bottom:1px solid var(--bdr);cursor:pointer";
    var c=document.createElement("input"); c.type="checkbox"; c.style.cssText="width:18px;height:18px;flex:0 0 auto";
    var possible=!!x.pid&&x.peut; c.checked=possible; c.disabled=!possible;
    var t=document.createElement("div"); t.style.cssText="flex:1;min-width:0";
    var n=document.createElement("div"); n.style.cssText="font-size:13px;font-weight:800;color:var(--txt)"; n.setAttribute("data-notr",""); n.textContent=x.nom; t.appendChild(n);
    var d=document.createElement("div"); d.style.cssText="font-size:11.5px;color:var(--mut)";
    d.textContent=!x.pid?"Licence à valider d'abord":x.dernier?(x.peut?"Dernier rappel : ":"Déjà rappelé le ")+x.dernier.date.split("-").reverse().join("/"):"Jamais rappelé";
    t.appendChild(d);
    var m=document.createElement("b"); m.style.cssText="font-size:13px;color:var(--txt)"; m.textContent=x.reste.toFixed(2)+" €";
    lab.appendChild(c); lab.appendChild(t); lab.appendChild(m); b.appendChild(lab);
    cases.push([c,x]);
  });
  if(!l.length){ aide.textContent="Aucun impayé : rien à rappeler."; return; }
  var tc=document.createElement("div"); tc.className="form-label"; tc.style.margin="12px 0 6px"; tc.textContent="Comment payer (facultatif)"; b.appendChild(tc);
  var com=document.createElement("input"); com.className="form-input"; com.maxLength=120; com.value=localStorage.getItem("gm_rappel_comment")||""; com.placeholder="Ex. : espèces ou chèque à l'entraînement"; b.appendChild(com);
  var etat=document.createElement("div"); etat.style.cssText="font-size:12.5px;color:var(--txt);line-height:1.5;margin-top:10px";
  var r=gmRow(b);
  r.appendChild(gmBtn("Envoyer le rappel","primary",function(btn){
    var choisis=cases.filter(function(p){ return p[0].checked; }).map(function(p){ return p[1]; }).slice(0,200);
    if(!choisis.length){ askAlert("Cochez au moins une famille."); return; }
    if(window.GM_DEMO){ showToast("Mode démo : rien n'est envoyé."); return; }
    if(!window.fbAddDoc||!window.fbDb){ askAlert("Connexion en cours, réessayez."); return; }
    btn.disabled=true; etat.textContent="Envoi…";
    localStorage.setItem("gm_rappel_comment",com.value.trim());
    window.fbAddDoc(window.fbCollection(window.fbDb,"rappels"),{
      type:"cotisation", items:choisis.map(function(x){ return {playerId:x.pid,prenom:x.prenom,reste:x.reste}; }),
      comment:com.value.trim().slice(0,120), par:(window.ASMB_USER||{}).uid||"", at:window.fbServerTimestamp()
    }).then(function(ref){
      var lics=getLicences(), codes=choisis.map(function(x){ return x.code; }), jour=new Date().toISOString().slice(0,10);
      lics.forEach(function(x){ if(codes.indexOf(x.code)>=0){ x.relances=(x.relances||[]).concat([{date:jour,canal:"appli"}]); } });
      saveLicences(lics); buildLicences();
      etat.textContent="Demande enregistrée, envoi en cours…";
      var stop=window.fbOnSnapshot(ref,function(sn){
        var d=sn.data(); if(!d||d.envoyes==null) return;
        etat.textContent=d.envoyes+" compte(s) prévenu(s)."+((d.sans||[]).length?" Sans notification (relancez par SMS depuis la licence) : "+d.sans.join(", "):"");
        stop();
      },function(){});
    }).catch(function(e){ btn.disabled=false; etat.textContent=""; askAlert("Erreur : "+((e&&e.code)||e)); });
  }));
  b.appendChild(etat);
}
// Bouton de l'écran Licences.
function rcotBouton(box){
  if(!rcotPeut()) return;
  var n=rcotImpayes().length; if(!n) return;
  var x=document.createElement("button"); x.type="button";
  x.style.cssText="display:block;width:calc(100% - 24px);margin:0 12px 10px;padding:11px;border-radius:var(--rx);background:#E8670A;color:#fff;font-size:12px;font-weight:800;border:none;cursor:pointer";
  x.textContent="Envoyer un rappel aux impayés ("+n+")"; x.onclick=rcotOuvrir; box.appendChild(x);
}
