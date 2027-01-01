
/* General Manager © 2026 (generalmanagerapp). Tous droits réservés. Code source protégé : toute copie, modification ou republication est interdite sans autorisation écrite (voir LICENSE et les CGU). */
/* ===== 19f-accueil-benevole.js — Accueil du bénévole : sa prochaine mission d'abord =====
   Mission : heure d'arrivée et de fin, lieu, responsable sur place (à appeler), réponse. Caisse et scanner seulement avec
   la mission qui va avec. Moderne : benevHaut() dans l'en-tête (gm3Tetes) ; Classique : des cartes. Pas de mode ordinateur.
   Contact du responsable : ben_contacts/{eventId} {nom, tel, uids}, lisible seulement par les bénévoles placés (et le staff). */
var BENEV_CONTACTS={};

// Horaires d'une mission : les siens, sinon ceux de l'événement (« 15h00 - 16h45 »).
function benHoraires(e,m){
  var p=String((e&&e.heure)||"").split(/\s*[-–]\s*/);
  return m&&m.heure?{debut:m.heure,fin:m.fin||""}:{debut:p[0]||"",fin:(m&&m.fin)||p[1]||""};
}
// Pour trier : « 9h00 » avant « 13h30 ».
function benCleHeure(x){ return benHeureIn(benHoraires(x.e,x.m).debut); }
function benPlage(e,m){ var h=benHoraires(e,m); return h.debut+(h.fin?" - "+h.fin:""); }
// Une mission dont la personne a dit qu'elle ne vient plus : la place compte comme libre.
function benPresents(l){ return (l||[]).filter(function(m){ return m&&!m.absent; }); }
// Caisse, scanner : la mission qui ouvre l'outil.
var BENEV_OUTILS={caisse:{re:/buvette|caisse|\bbar\b|vente/i,nom:"Caisse buvette",poste:"Buvette"},scan:{re:/accueil|entr[ée]e|billet|scan|contr[ôo]le/i,nom:"Scanner les billets",poste:"Accueil"}};
function benevOutilOk(k,missions){ return (missions||[]).some(function(x){ return !benevAbsent(x)&&BENEV_OUTILS[k].re.test(x.m.poste||""); }); }
function benevAbsent(x){ var r=BENEV_REPONSES[benevCle(x)]; return r?r==="absent":!!x.m.absent; }
function benevOutil(k){
  var o=BENEV_OUTILS[k];
  if(!benevOutilOk(k,benevMesMissions())){
    askAlert(k==="caisse"?"La caisse s'ouvre quand le club vous place à la buvette. Vous n'avez pas cette mission pour l'instant.":"Le scanner s'ouvre quand le club vous place à l'accueil ou à l'entrée. Vous n'avez pas cette mission pour l'instant.",{title:o.nom});
    return;
  }
  if(k==="caisse"){ location.href=location.origin+"/buvette/"; return; }
  benevOutilCode("Code de l'entrée","Code donné par le club",function(c){ return location.origin+"/?entree="+c; });
}
function benevContactsCharger(fini){
  var uid=(window.ASMB_USER&&window.ASMB_USER.uid)||""; if(!uid||!window.fbGetDocs||!window.fbDb) return;
  window.fbGetDocs(window.fbQuery(window.fbCollection(window.fbDb,"ben_contacts"),window.fbWhere("uids","array-contains",uid))).then(function(s){
    BENEV_CONTACTS={}; s.forEach(function(d){ BENEV_CONTACTS[d.id]=d.data()||{}; }); if(fini) fini();
  }).catch(function(){});
}
function benevAppeler(eid){ var c=BENEV_CONTACTS[eid], t=String((c&&c.tel)||"").replace(/[^0-9+]/g,""); if(t) window.location.href="tel:"+t; }
function benevItineraire(eid){ var e=getEvents().find(function(x){ return x.id===eid; }); if(e) window.open(matchItineraire(e),"_blank","noopener"); }
function benevNePlus(eid,mid){
  askConfirm("Prévenir le club que vous ne pouvez plus venir ? Votre place redevient libre.",{title:"Je ne peux plus venir",confirmText:"Prévenir le club"}).then(function(ok){ if(ok) benevRepondre(eid,mid,"absent"); });
}
function benevJour(x){ var t=x.j===0?"Aujourd'hui":x.j===1?"Demain":benJourTxt({date:x.jr}); return t.charAt(0).toUpperCase()+t.slice(1); }
function benevBoutons(x){
  var a="('"+gmJs(x.e.id)+"','"+gmJs(x.m.id)+"'", rep=BENEV_REPONSES[benevCle(x)];
  if(benevAbsent(x)) return '<div class="bev-etat non">Le club est prévenu : vous ne venez pas.</div><div class="bev-rep"><button type="button" onclick="benevRepondre'+a+',\'present\')">Finalement, je viens</button></div>';
  if(rep==="present") return '<div class="bev-etat oui">Vous venez, merci !</div><div class="bev-rep"><button type="button" onclick="benevNePlus'+a+')">Je ne peux plus venir</button></div>';
  return '<div class="bev-rep"><button type="button" class="oui" onclick="benevRepondre'+a+',\'present\')">Je viens</button><button type="button" class="non" onclick="benevRepondre'+a+',\'absent\')">Je ne peux pas</button></div>';
}
function benevCarte(x,i){
  var h=benHoraires(x.e,x.m), c=BENEV_CONTACTS[x.e.id], titre=x.e.titre||eventTypeLabel(x.e.type);
  return '<div class="bev-carte'+(i===0?' bev-1':'')+(x.j===0&&x.e.type==="match"?' bev-match':'')+'"><div class="bev-tete"><small>'+authEsc(benevJour(x))+'</small><b>'+authEsc(x.m.poste)+'</b><span data-notr>'+authEsc(titre)+'</span></div>'+
    '<div class="bev-h"><div><small>Arrivée</small><b data-notr>'+authEsc(h.debut||"?")+'</b></div>'+(h.fin?'<div><small>Fin</small><b data-notr>'+authEsc(h.fin)+'</b></div>':'')+'</div>'+
    (x.e.lieu?'<div class="bev-l"><div><small>Lieu</small><b data-notr>'+authEsc(x.e.lieu)+'</b></div>'+(matchAdresse(x.e)?'<button type="button" onclick="benevItineraire(\''+gmJs(x.e.id)+'\')">Itinéraire</button>':'')+'</div>':'')+
    (c&&(c.nom||c.tel)?'<div class="bev-l"><div><small>Responsable sur place</small><b data-notr>'+authEsc(c.nom||c.tel)+'</b></div>'+(c.tel?'<button type="button" onclick="benevAppeler(\''+gmJs(x.e.id)+'\')">Appeler</button>':'')+'</div>':'')+
    benevBoutons(x)+'</div>';
}
// Ordre : celles où il vient d'abord.
function benevMissionsTriees(){ var l=benevMesMissions(); return l.filter(function(x){ return !benevAbsent(x); }).concat(l.filter(benevAbsent)); }
function benevSec(t){ return '<div class="sec" style="padding:14px 16px 6px">'+t+'</div>'; }
function benevHomeBuild(){
  var el=document.getElementById("benevole-home-body"); if(!el) return;
  var u=window.ASMB_USER||{}, club=(window.CURRENT_CLUB&&window.CURRENT_CLUB.name)||"", ms=benevMissionsTriees();
  var h='<div style="padding:18px 16px 4px"><div style="font-size:12px;font-weight:700;color:var(--txt2)"><span>Espace bénévole</span>'+(club?' · <span data-notr>'+authEsc(club)+'</span>':'')+'</div>'+
    '<div style="font-size:22px;font-weight:900;color:var(--txt);margin-top:4px"><span>Bonjour</span>'+(u.prenom?' <span data-notr>'+authEsc(u.prenom)+'</span>':'')+'</div></div>';
  h+='<div class="bev-sec'+(ms.length===1?' bev-seule':'')+'">'+benevSec("Mes missions")+'</div>';
  h+=ms.length?ms.map(benevCarte).join(""):'<div class="bev-carte bev-vide">Aucune mission pour l\'instant. Quand le club vous placera sur un match ou un événement, elle apparaîtra ici.</div>';
  var pris=ms.filter(function(x){ return !benevAbsent(x); }).map(function(x){ return x.e.id; }), ap=benevAppelsOuverts().filter(function(e){ return pris.indexOf(e.id)<0&&benevAppelPlaces(e).some(function(p){ return p.reste; }); });
  if(ap.length){
    h+=benevSec("Le club cherche des bénévoles");
    ap.slice(0,6).forEach(function(e){
      var n=benevAppelPlaces(e).reduce(function(a,x){ return a+x.reste; },0), j=benJourTxt(e);
      h+='<div class="bev-carte"><div class="bev-tete"><small data-notr>'+authEsc(j.charAt(0).toUpperCase()+j.slice(1)+(e.heure?" · "+e.heure:""))+'</small><b data-notr>'+authEsc(e.titre||eventTypeLabel(e.type))+'</b><span><span data-notr>'+n+'</span> <span>'+(n>1?"places libres":"place libre")+'</span></span></div>'+
        '<div class="bev-rep"><button type="button" class="fort" onclick="benevAppelOuvrir(\''+gmJs(e.id)+'\')">Je m\'inscris</button></div></div>';
    });
  }
  h+='<div class="ben-outils">'+benevSec("Outils")+'<div class="bev-outils">'+[["caisse","tasse"],["scan","billet"]].map(function(k){
    return '<button type="button" onclick="benevOutil(\''+k[0]+'\')"'+(benevOutilOk(k[0],ms)?'':' class="ferme"')+'>'+gm3Svg(k[1])+'<span>'+BENEV_OUTILS[k[0]].nom+'</span></button>'; }).join("")+'</div></div>';
  var dom=benevMatchsDomicile();
  if(dom.length) h+='<details class="bev-dom"><summary><span>Matchs à domicile</span><b data-notr>'+dom.length+'</b>'+(typeof coachChevron==="function"?coachChevron():'<i aria-hidden="true">›</i>')+'</summary>'+dom.map(function(e){
    var j=benJourTxt(e), t=e.titre||"Match", eq=e.equipe&&!gmEquipeEst(t,e.equipe)?e.equipe+" · ":"";
    return '<div><b data-notr>'+authEsc(eq+t)+'</b><small data-notr>'+authEsc(j.charAt(0).toUpperCase()+j.slice(1)+(e.heure?" · "+e.heure:""))+'</small></div>'; }).join("")+'</details>';
  h+='<div style="margin:16px 16px 24px"><button type="button" id="push-toggle-btn" style="width:100%;min-height:48px;border-radius:var(--rs);border:1px solid var(--bdr);background:var(--card);color:var(--txt);font:inherit;font-weight:800;cursor:pointer">🔔 Activer les notifications</button>'+
    '<div style="font-size:12px;color:var(--txt2);margin-top:6px;line-height:1.45">Pour être prévenu dès que le club vous place sur une mission.</div></div>';
  var ouvert=!!el.querySelector(".bev-dom[open]"); el.innerHTML=h; if(ouvert&&el.querySelector(".bev-dom")) el.querySelector(".bev-dom").open=true;
  if(typeof gm3Tetes==="function") gm3Tetes();
  if(typeof refreshPushButton==="function") refreshPushButton();
  if(typeof pclubSuivre==="function") pclubSuivre();
}
// Moderne : la prochaine mission en grand, sans carte.
function benevHaut(msg){
  var x=benevMissionsTriees()[0], u=window.ASMB_USER||{}, gestes=[];
  if(x&&benevAbsent(x)) x=null;
  var outils=[{id:"buv",ic:"tasse",label:"Caisse buvette",go:function(){ benevOutil("caisse"); }},{id:"bil",ic:"billet",label:"Scanner les billets",go:function(){ benevOutil("scan"); }},msg];
  document.getElementById("benevole-home-body").classList.toggle("bev-haut",!!x);
  if(!x) return [gm3Hero("Espace bénévole",u.prenom||clubTitle(),"<span>Aucune mission à venir</span>"),gm3Gestes(outils)];
  var t=benHoraires(x.e,x.m), c=BENEV_CONTACTS[x.e.id];
  var h=gm3Hero("<span>"+authEsc(benevJour(x))+"</span>",t.debut||"?","<span>Arrivée</span> · <span>"+authEsc(x.m.poste)+"</span><br><b data-notr>"+authEsc(x.e.titre||eventTypeLabel(x.e.type))+"</b>");
  h.classList.add("jm3"); if(x.j===0&&x.e.type==="match") h.classList.add("jm3-auj");
  function bloc(cl,html){ var d=document.createElement("div"); d.className=cl; if(cl!=="bev3-rep") d.classList.add("jm3-infos"); d.innerHTML=html; return d; }
  var infos=[]; if(t.fin) infos.push(["Fin",t.fin]); if(x.e.lieu) infos.push(["Lieu",x.e.lieu]);
  var l=[h,bloc("bev3-rep",benevBoutons(x))];
  if(infos.length) l.push(bloc("bev3-infos",infos.map(function(i){ return '<div><small>'+i[0]+'</small><b data-notr>'+authEsc(i[1])+'</b></div>'; }).join("")));
  if(c&&(c.nom||c.tel)) l.push(bloc("bev3-resp",'<div><small>Responsable sur place</small><b data-notr>'+authEsc(c.nom||c.tel)+'</b></div>'));
  if(c&&c.tel) gestes.push({id:"tel",ic:"tel",label:"Appeler",go:function(){ benevAppeler(x.e.id); }});
  if(matchAdresse(x.e)) gestes.push({id:"iti",ic:"drapeau",label:"Itinéraire",go:function(){ benevItineraire(x.e.id); }});
  l.push(gm3Gestes(gestes.concat(outils).slice(0,5)));
  return l;
}

// ── Côté dirigeant / coach : le responsable que les bénévoles peuvent appeler, et les horaires d'une mission ──
function benUids(e){ var o={}; benListe(e).forEach(function(m){ if(m.uid) o[m.uid]=1; }); return Object.keys(o).slice(0,200); }
function benHeureIn(t){ var m=/(\d{1,2})\s*[h:]\s*(\d{0,2})/i.exec(String(t||"")); return m?("0"+m[1]).slice(-2)+":"+("0"+(m[2]||"0")).slice(-2):""; }
function benHeureOut(t){ return t?String(t).replace(/^0(\d)/,"$1").replace(":","h"):""; }
function benChampHeure(titre,val){
  var w=document.createElement("div"); w.className="form-group"; w.innerHTML='<label class="form-label">'+titre+'</label>';
  var i=document.createElement("input"); i.type="time"; i.className="form-input"; i.value=benHeureIn(val); i.setAttribute("aria-label",titre); w.appendChild(i); return {w:w,i:i};
}
function benHorairesModifier(eid,mid,fait){
  var e=getEvents().find(function(x){ return x.id===eid; }), m=e&&benListe(e).find(function(x){ return x.id===mid; }); if(!m) return;
  var s=gmSheet("Horaires · "+m.poste), h=benHoraires(e,m), a=benChampHeure("Arrivée",h.debut), f=benChampHeure("Fin",h.fin);
  s.body.appendChild(a.w); s.body.appendChild(f.w);
  s.body.appendChild(gmBtn("Enregistrer","primary",function(){
    var ev=getEvents().find(function(x){ return x.id===eid; }); if(!ev) return;
    benSauver(eid,benListe(ev).map(function(x){ return x.id===mid?Object.assign({},x,{heure:benHeureOut(a.i.value),fin:benHeureOut(f.i.value)}):x; })); s.modal.remove(); if(fait) fait();
  }));
}
function benContactZone(e,box){
  if(!window.fbGetDoc||!window.fbDb||!benEstStaff()) return;
  var ref=window.fbDoc(window.fbDb,"ben_contacts",String(e.id));
  function peindre(c){
    box.className="bev-l"; box.classList.add("bev-staff"); box.innerHTML='<div><small>Responsable sur place</small><b'+(c?' data-notr':'')+'>'+(c?authEsc([c.nom,c.tel].filter(Boolean).join(" · ")):"Personne")+'</b></div>';
    box.appendChild(gmBtn(c?"Modifier":"Ajouter","soft",function(){ formulaire(c||{}); }));
  }
  function formulaire(c){
    var s=gmSheet("Responsable sur place"), p=document.createElement("div"); p.style.cssText="font-size:13px;color:var(--txt2);line-height:1.45;margin-bottom:12px";
    p.textContent="Seuls les bénévoles placés sur cet événement voient ce nom et ce numéro."; s.body.appendChild(p);
    function champ(t,type,v){ var w=document.createElement("div"); w.className="form-group"; w.innerHTML='<label class="form-label">'+t+'</label>'; var i=document.createElement("input"); i.type=type; i.className="form-input"; i.maxLength=type==="tel"?20:60; i.value=v||""; i.setAttribute("aria-label",t); w.appendChild(i); s.body.appendChild(w); return i; }
    var n=champ("Nom","text",c.nom), t=champ("Téléphone","tel",c.tel);
    // Le responsable de l'événement est proposé d'office.
    var uid=typeof respUids==="function"&&respUids(e)[0];
    if(uid&&!c.nom) benChargerComptes().then(function(l){ var r=l.find(function(x){ return x.uid===uid; }); if(r){ if(!n.value) n.value=r.nom; if(!t.value) t.value=r.phone||""; } });
    s.body.appendChild(gmBtn("Enregistrer","primary",function(){
      var d={nom:n.value.trim().slice(0,60),tel:t.value.replace(/[^0-9+]/g,"").slice(0,20)};
      if(d.tel&&!/^\+?[0-9]{9,15}$/.test(d.tel)) return askAlert("Numéro de téléphone invalide.");
      if(!d.nom&&!d.tel){ window.fbDeleteDoc(ref).then(function(){ s.modal.remove(); peindre(null); }).catch(bureauErreur); return; }
      d.uids=benUids(getEvents().find(function(x){ return x.id===e.id; })||e);
      window.fbSetDoc(ref,d).then(function(){ s.modal.remove(); peindre(d); showToast("Enregistré"); }).catch(bureauErreur);
    }));
  }
  window.fbGetDoc(ref).then(function(d){ peindre(d.exists()?d.data():null); }).catch(function(){});
}
