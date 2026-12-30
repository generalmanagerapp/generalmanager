/* ===== 17g-pole-3x3.js — Pôle 3x3 (2.0.0) : Agenda, Série, Équipes, Résultats =====
 * Le 3x3 vit ici, à part du tournoi classique. Un tournoi 3x3 du club est un événement type "tournoi" avec
 * e.f3 = {role:"organise", serie, stop} : équipes, planning, jour J et page publique sont ceux de js/14e (réglages 3x3 par
 * défaut : trnF3Cats). Un tournoi extérieur est un événement type "autre" avec e.f3 = {role:"participe", lien, prix, place}.
 * e.f3.equipes = [{id (equipes3x3), convoq:[ids joueurs]}] ; e.convocations = tous les convoqués : les familles répondent
 * Présent / Absent sur leur accueil (js/14s, js/14t). e.f3.podium = résultat gardé pour l'onglet Résultats.
 * Séries et équipes de saison : js/17f. Les entraînements 3x3 restent dans le pôle Entraînements. */
var F3_ETAT={tab:"agenda",serie:""};
var F3_FIBA="https://play.fiba3x3.com/events", F3_LIRE_URL="https://europe-west1-asmb-app.cloudfunctions.net/lireTournoi3x3";

function f3Staff(){ return typeof isStaffUser!=="function"||isStaffUser(); }
function f3Titre(t){ t=String(t||"").trim()||"Tournoi 3x3"; return /3\s*[x×]\s*3/i.test(t)?t:"3x3 · "+t; }
function f3Evenements(){ return getVisibleEvents().filter(function(e){ return e.f3; }); }
// Les tournois 3x3 sont dans leur pôle ; ils ne restent dans Événements que si ce pôle n'est pas ouvert au club.
function f3Range(e){ return !!(e&&e.f3)&&typeof isPoleActive==="function"&&isPoleActive("3x3"); }
function f3Id(p){ return p+Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
function f3DateTxt(d){ return d?new Date(d+"T12:00:00").toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"}):"Date à fixer"; }
function f3Maj(id,fn){ var l=getEvents(), e=l.filter(function(x){ return x.id===id; })[0]; if(!e) return null; fn(e); saveEvents(l); return e; }
function f3Rafraichir(){ if(typeof buildPlanning==="function") try{ buildPlanning(); }catch(e){} if(typeof buildRealEventsList==="function") buildRealEventsList(); f3Rendre(); }
function f3RafraichirSiVisible(){ var s=document.getElementById("scr-pole-3x3"); if(s&&s.classList.contains("on")) f3Rendre(); }
function f3Verrou(){ return typeof limiteLectureSeule==="function"&&limiteLectureSeule("events","Le 3x3"); }

// ── Création ──────────────────────────────────────────────────────────
// Événement de tournoi 3x3 organisé par le club. o = {titre, date, heure, lieu, adresse, niveaux, genres, terrains, f3ter, frais,
// info, limite, inscription, ids, reglement, serie, stop}. Pur (aucune écriture) : testé dans tests/metier/pole-3x3.test.js.
function f3Tournoi(o){
  var niv=(o.niveaux||[]).filter(function(x,i,a){ return x&&a.indexOf(x)===i; }), cats=trnCatsEtendre(niv,o.genres||""), h=String(o.heure||"").trim();
  return {id:o.id||Date.now().toString(),titre:f3Titre(o.titre),type:"tournoi",date:o.date||"",dateFin:"",heure:h,lieu:o.lieu||"",adresse:o.adresse||"",geo:null,equipe:"",
    participantsClub:[],participantsExternes:[],presences:{},equipesIds:[],canalId:null,canalAutoTeamIds:[],
    f3:{role:"organise",serie:o.serie||"",stop:o.stop||""},
    trn:{equipes:[],terrains:Math.max(1,Math.min(12,parseInt(o.terrains,10)||2)),battement:3,f3ter:["separe","junior","senior"].indexOf(o.f3ter)>=0?o.f3ter:"",
      reglement:String(o.reglement||"").trim().slice(0,4000),
      inscr:{ouvert:!!o.inscription&&cats.length>0,cats:cats,niveaux:o.genres?niv:[],genres:o.genres||"",frais:Math.max(0,Math.min(1000,Math.round((Number(o.frais)||0)*100)/100)),info:String(o.info||"").trim().slice(0,300),lien:trnLienPaie(o.lien),enLigne:!!o.enLigne,limite:/^\d{4}-\d{2}-\d{2}$/.test(o.limite||"")?o.limite:"",max:{},annees:false,image:false,ids:!!o.ids,verrouJours:0}}};
}
// Un règlement pour tous, ou un par groupe : un seul texte publié, avec un titre par groupe.
function f3Reglement(mode,commun,junior,senior){
  if(mode!=="deux") return String(commun||"").trim();
  return [["JUNIORS",junior],["SENIORS",senior]].filter(function(x){ return String(x[1]||"").trim(); }).map(function(x){ return x[0]+"\n"+String(x[1]).trim().slice(0,1950); }).join("\n\n");
}
function f3Ajouter(ev){
  var u=window.ASMB_USER||{}, dir=(u.roles||[]).indexOf("dirigeant")>=0||(typeof isSuperAdmin==="function"&&isSuperAdmin());
  ev.statut=dir?"validee":"attente"; ev.creePar=u.uid||""; ev.creeParRole=dir?"dirigeant":"coach";
  var l=getEvents(); l.push(ev); saveEvents(l);
  if(dir&&ev.f3.role==="organise"&&typeof evtCanalSynchro==="function") evtCanalSynchro(ev);
  if(!dir) askAlert("Tournoi soumis au dirigeant pour validation. Il apparaîtra une fois approuvé.");
  return dir;
}
// Champs de formulaire (fenêtre) : même présentation partout.
function f3Champ(host,lab,type,val,attrs,options){
  var g=document.createElement("div"); g.className="form-group"; var l=document.createElement("label"); l.className="form-label"; l.textContent=lab;
  var i=document.createElement(type==="select"?"select":type==="textarea"?"textarea":"input"); i.className="form-input"; if(type!=="select"&&type!=="textarea") i.type=type;
  if(options) options.forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; if(o[2]) op.setAttribute("data-notr",""); i.appendChild(op); });
  Object.keys(attrs||{}).forEach(function(k){ i.setAttribute(k,attrs[k]); }); i.value=val==null?"":val; if(type==="textarea") i.style.minHeight="110px";
  l.htmlFor=i.id=f3Id("f3c"); g.appendChild(l); g.appendChild(i); host.appendChild(g); i.bloc=g; return i;
}
function f3Coche(host,txt,val){
  var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;color:var(--txt);margin:4px 0 10px;cursor:pointer;line-height:1.4";
  var x=document.createElement("input"); x.type="checkbox"; x.checked=!!val; x.style.cssText="width:20px;height:20px;flex:0 0 20px;accent-color:var(--dkg)"; l.appendChild(x); l.appendChild(document.createTextNode(txt)); host.appendChild(l); return x;
}
function f3Aide(host,txt){ var d=document.createElement("div"); d.style.cssText="font-size:12px;color:var(--txt2);line-height:1.45;margin:-4px 0 12px"; d.textContent=txt; host.appendChild(d); return d; }
function f3Puces(host,lab,liste,choisis){
  var g=document.createElement("div"); g.className="form-group"; var l=document.createElement("div"); l.className="form-label"; l.textContent=lab; var z=document.createElement("div"); z.style.cssText="display:flex;flex-wrap:wrap;gap:8px"; g.appendChild(l); g.appendChild(z); host.appendChild(g);
  var sel=(choisis||[]).slice();
  liste.forEach(function(x){ var b=document.createElement("button"); b.type="button"; b.className="cat-filter"+(sel.indexOf(x)>=0?" on":""); b.textContent=x; b.setAttribute("aria-pressed",sel.indexOf(x)>=0);
    b.addEventListener("click",function(){ var i=sel.indexOf(x); if(i>=0) sel.splice(i,1); else sel.push(x); b.classList.toggle("on",i<0); b.setAttribute("aria-pressed",i<0); if(z.change) z.change(); }); z.appendChild(b); });
  return {lire:function(){ return liste.filter(function(x){ return sel.indexOf(x)>=0; }); },surChange:function(f){ z.change=f; }};
}

// « J'organise » (stop = {serie, id} si le tournoi est un stop de la série).
function f3Organiser(stop){
  if(f3Verrou()) return;
  var se=stop&&serieDe(stop.serie), st=se&&se.stops.filter(function(x){ return x.id===stop.id; })[0];
  // Stop daté : son événement est déjà dans le calendrier (créé avec la série), on le complète.
  var ex=st&&st.eventId?getEvents().filter(function(x){ return x.id===st.eventId; })[0]:null;
  var s=gmSheet(ex?"Préparer le tournoi":"J'organise un tournoi 3x3"), b=s.body;
  var titre=f3Champ(b,"Nom du tournoi *","text",ex?ex.titre:se?se.nom+" · "+st.nom:"",{maxlength:80});
  var date=f3Champ(b,"Date *","date",ex?ex.date:st?st.date||"":""), heure=f3Champ(b,"Heure de début","time",(ex&&/^\d\d:\d\d$/.test(ex.heure||""))?ex.heure:"10:00"), lieu=f3Champ(b,"Lieu","text",ex?ex.lieu:"",{maxlength:80}), adr=f3Champ(b,"Adresse","text",ex?ex.adresse:"",{maxlength:140});
  var niv=f3Puces(b,"Catégories *",["U13","U15","U18","U21","Senior"],se&&se.niveau?[se.niveau]:[]);
  var gen=f3Champ(b,"Filles ou garçons *","select",(ex&&ex.trn&&ex.trn.inscr&&ex.trn.inscr.genres)||"",{},[["","Choisir…"],["F","Filles"],["M","Garçons"],["fm","Filles et garçons, séparés"],["fmx","Filles, garçons et mixte"],["x","Mixte seulement"]]);
  var ter=f3Champ(b,"Nombre de terrains","number",2,{min:1,max:12});
  var mode=f3Champ(b,"Juniors et seniors : partage des terrains","select","",{},[["","Mêlés sur tous les terrains"],["separe","Chacun ses terrains"],["junior","L'un après l'autre : juniors d'abord"],["senior","L'un après l'autre : seniors d'abord"]]);
  var regM=f3Champ(b,"Règlement","select","un",{},[["non","Pas de règlement"],["un","Le même pour tous"],["deux","Un pour les juniors, un pour les seniors"]]);
  var r1=f3Champ(b,"Règlement (modifiable)","textarea",typeof EVT_REGLEMENT_3X3!=="undefined"?EVT_REGLEMENT_3X3:"",{maxlength:4000});
  var rj=f3Champ(b,"Règlement des juniors","textarea",r1.value.slice(0,1950),{maxlength:1950}), rs=f3Champ(b,"Règlement des seniors","textarea",r1.value.slice(0,1950),{maxlength:1950});
  var ins=f3Coche(b,"Les équipes s'inscrivent par un lien",true);
  // Stop d'un 3x3 Series : prix et lien de base de la Series, modifiables pour ce tournoi.
  var deja=ex&&!(ex.f3||{}).auto&&ex.trn&&ex.trn.inscr, prix0=deja?deja.frais||"":se?serieFrais(se)||"":"";
  var frais=f3Champ(b,"Prix par équipe (€, vide = gratuit)","number",prix0,{min:0,max:1000,step:"0.5"}), info=f3Champ(b,"Comment payer (affiché aux équipes)","text",deja?deja.info||"":"",{maxlength:300}), lienP=f3Champ(b,"Lien HelloAsso (facultatif)","url",deja?deja.lien||"":se?se.lienPaie||"":"",{maxlength:300,placeholder:"https://www.helloasso.com/…"}), lim=f3Champ(b,"Date limite d'inscription (vide = pas de limite)","date","");
  var enl=f3Coche(b,"Paiement en ligne obligatoire à l'inscription (HelloAsso)",!!(deja&&deja.enLigne));
  var ids=f3Coche(b,"Demander le numéro de licence FFBB ou le profil FIBA de chaque joueur",true);
  f3Aide(b,"Ces numéros ne sont visibles que du staff du club, jamais sur la page publique.");
  function deux(){ var l=niv.lire(); return l.some(function(c){ return trnF3Groupe(c)==="senior"; })&&l.some(function(c){ return trnF3Groupe(c)==="junior"; }); }
  function maj(){
    var d=deux(); mode.bloc.style.display=d?"":"none"; regM.options[2].hidden=!d; if(!d&&regM.value==="deux") regM.value="un";
    r1.bloc.style.display=regM.value==="un"?"":"none"; rj.bloc.style.display=rs.bloc.style.display=regM.value==="deux"?"":"none";
    [frais.bloc,info.bloc,lienP.bloc,lim.bloc,enl.parentNode,ids.parentNode,ids.parentNode.nextSibling].forEach(function(x){ x.style.display=ins.checked?"":"none"; });
  }
  niv.surChange(maj); regM.addEventListener("change",maj); ins.addEventListener("change",maj); maj();
  gmRow(b).appendChild(gmBtn(ex?"Enregistrer":"Créer le tournoi","primary",function(btn){
    if(!String(titre.value).trim()||!date.value) return askAlert("Nom et date obligatoires.");
    if(!niv.lire().length) return askAlert("Choisissez au moins une catégorie.");
    if(!gen.value) return askAlert("Précisez : filles, garçons ou mixte.");
    if(lim.value&&lim.value>date.value) return askAlert("La date limite d'inscription doit être avant le tournoi.");
    if(String(lienP.value).trim()&&!trnLienPaie(lienP.value)) return askAlert("Le lien de paiement doit commencer par https://www.helloasso.com/");
    btn.disabled=true;
    var ev=f3Tournoi({titre:titre.value,date:date.value,heure:heure.value,lieu:lieu.value.trim(),adresse:adr.value.trim(),niveaux:niv.lire(),genres:gen.value,terrains:ter.value,f3ter:deux()?mode.value:"",
      frais:frais.value,info:info.value,lien:lienP.value,enLigne:enl.checked,limite:lim.value,inscription:ins.checked,ids:ids.checked,reglement:regM.value==="non"?"":f3Reglement(regM.value,r1.value,rj.value,rs.value),serie:se?se.id:"",stop:st?st.id:""});
    var dir=true;
    if(ex){
      f3Maj(ex.id,function(x){ ["titre","date","heure","lieu","adresse"].forEach(function(k){ x[k]=ev[k]; }); x.trn=Object.assign({},x.trn||{},ev.trn,{equipes:(x.trn&&x.trn.equipes)||[]}); x.f3=Object.assign({},x.f3,{auto:false}); });
      ev=getEvents().filter(function(x){ return x.id===ex.id; })[0]; dir=ev.statut!=="attente";
    }
    if(se){ var s2=serieDe(se.id); s2.stops.forEach(function(x){ if(x.id===st.id){ x.eventId=ev.id; x.date=date.value; } }); serieSauver(s2); }
    if(!ex) dir=f3Ajouter(ev); s.modal.remove(); f3Rafraichir();
    if(!dir) return;
    showToast(ex?"Tournoi 3x3 prêt":"Tournoi 3x3 créé");
    if(ev.trn.inscr.ouvert&&!window.GM_DEMO) trnPublier(ev.id).then(function(){ trnLienInscription(ev.id,f3Rafraichir); }).catch(function(){ askAlert("Tournoi créé. Le lien d'inscription n'a pas pu être publié : ouvrez le tournoi, puis « Lien et QR code »."); });
    else trnOuvrir(ev.id);
  }));
}
// « Je participe » : tournoi d'un autre organisateur, saisi à la main ou rempli depuis un lien Play FIBA.
function f3Participer(id){
  if(f3Verrou()) return;
  var e=id&&getEvents().filter(function(x){ return x.id===id; })[0], f=(e&&e.f3)||{}, s=gmSheet(e?"Modifier le tournoi":"Je participe à un tournoi 3x3"), b=s.body;
  var lien=f3Champ(b,"Lien du tournoi (facultatif)","url",f.lien||"",{maxlength:300,placeholder:"https://play.fiba3x3.com/events/…"});
  var rl=gmRow(b); rl.style.margin="-4px 0 12px";
  rl.appendChild(gmBtn("Remplir depuis le lien","soft",function(btn){
    if(!/fiba3x3\.(com|basketball)\/.*events\//i.test(lien.value)) return askAlert("Collez l'adresse d'un tournoi Play FIBA 3x3 (page du tournoi, pas la liste). Pour un autre site, remplissez à la main.");
    btn.disabled=true;
    f3LireLien(lien.value).then(function(t){
      if(t.titre) titre.value=t.titre; if(t.date) date.value=t.date; if(t.lieu) lieu.value=t.lieu; if(t.adresse) adr.value=t.adresse; if(t.prix!=null) prix.value=t.prix;
      showToast("Tournoi trouvé : vérifiez les informations");
    }).catch(function(err){ askAlert(err&&err.code==="quota"?"Trop de lectures aujourd'hui : remplissez à la main.":"Ce lien n'a pas pu être lu. Remplissez à la main."); }).then(function(){ btn.disabled=false; });
  }));
  rl.appendChild(gmBtn("Chercher un tournoi","ghost",f3Chercher));
  var titre=f3Champ(b,"Nom du tournoi *","text",e?e.titre:"",{maxlength:80}), date=f3Champ(b,"Date *","date",e?e.date:""), heure=f3Champ(b,"Heure","time",e?String(e.heure||"").replace("h",":").slice(0,5):""), lieu=f3Champ(b,"Ville ou lieu","text",e?e.lieu:"",{maxlength:80}), adr=f3Champ(b,"Adresse","text",e?e.adresse:"",{maxlength:140}), prix=f3Champ(b,"Prix par équipe (€)","number",f.prix!=null?f.prix:"",{min:0,max:5000,step:"0.5"});
  gmRow(b).appendChild(gmBtn(e?"Enregistrer":"Ajouter à l'agenda","primary",function(){
    if(!String(titre.value).trim()||!date.value) return askAlert("Nom et date obligatoires.");
    var u=/^https?:\/\//i.test(lien.value.trim())?lien.value.trim().slice(0,300):"", p=prix.value===""?null:Math.max(0,Math.min(5000,Number(prix.value)||0));
    if(e){ f3Maj(e.id,function(x){ x.titre=f3Titre(titre.value); x.date=date.value; x.heure=heure.value; x.lieu=lieu.value.trim(); x.adresse=adr.value.trim(); x.f3=Object.assign({},x.f3,{lien:u,prix:p}); }); s.modal.remove(); f3Rafraichir(); return; }
    var ev={id:Date.now().toString(),titre:f3Titre(titre.value),type:"autre",date:date.value,dateFin:"",heure:heure.value,lieu:lieu.value.trim(),adresse:adr.value.trim(),geo:null,equipe:"",participantsClub:[],participantsExternes:[],presences:{},equipesIds:[],canalId:null,canalAutoTeamIds:[],f3:{role:"participe",lien:u,prix:p}};
    var dir=f3Ajouter(ev); s.modal.remove(); f3Rafraichir(); if(dir&&getEquipes3().length) f3Convoquer(ev.id);
  }));
}
function f3LireLien(u){
  if(window.GM_DEMO) return Promise.resolve({titre:"Open 3x3 Exemple (Démo)",date:"",lieu:"Démoville",adresse:"",prix:40});
  var cu=window.fbAuth&&window.fbAuth.currentUser; if(!cu) return Promise.reject({code:"connexion"});
  return cu.getIdToken().then(function(j){ return fetch(F3_LIRE_URL,{method:"POST",headers:{"Content-Type":"application/json","Authorization":"Bearer "+j},body:JSON.stringify({url:String(u).trim()})}); })
    .then(function(r){ return r.json().catch(function(){ return {}; }).then(function(d){ if(!r.ok||!d.ok) throw {code:d.erreur||"page"}; return d.tournoi; }); });
}
// Recherche : annuaire Play FIBA (toute la France), ou recherche web préparée avec la ville.
function f3Chercher(){
  var s=gmSheet("Chercher un tournoi 3x3"), b=s.body;
  f3Aide(b,"Les tournois 3x3 homologués sont sur Play FIBA. Trouvez le vôtre, copiez l'adresse de sa page, puis collez-la dans « Je participe » : le nom, la date et le lieu se remplissent.").style.marginTop="0";
  gmRow(b).appendChild(gmBtn("Ouvrir Play FIBA 3x3","primary",function(){ window.open(F3_FIBA,"_blank","noopener"); }));
  var v=f3Champ(b,"Ou chercher sur le web : ville, département ou région","text","",{maxlength:60}); v.bloc.style.marginTop="16px";
  gmRow(b).appendChild(gmBtn("Chercher","soft",function(){ window.open("https://www.google.com/search?q="+encodeURIComponent("tournoi basket 3x3 "+String(v.value).trim()+" "+getCurrentSeason().split("-").pop()+" inscription équipe"),"_blank","noopener"); }));
}

// ── Équipes de saison (4 à 7 joueurs) et convocation (4 au plus) ──────
function f3Joueurs(){ return getPlayers().filter(function(p){ return p&&p.id; }).slice().sort(function(a,b){ return String(a.nom||"").localeCompare(String(b.nom||"")); }); }
function f3NomJoueur(id){ return typeof repNom==="function"?repNom(id):"Joueur"; }
function f3Choix(host,joueurs,choisis,max,surChange){
  var sel=(choisis||[]).map(String), z=document.createElement("div"); z.style.cssText="max-height:46vh;overflow-y:auto;border:1px solid var(--bdr);border-radius:12px"; z.style.maxHeight="calc(46*var(--vh,1vh))"; host.appendChild(z);
  function peindre(filtre){
    z.innerHTML=""; var f=serieNomCle(filtre);
    joueurs.filter(function(p){ return !f||serieNomCle((p.prenom||"")+(p.nom||"")+(p.prenom||"")).indexOf(f)>=0; }).slice(0,80).forEach(function(p){
      var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;padding:11px 12px;border-bottom:1px solid var(--bdr);cursor:pointer;font-size:13.5px;font-weight:700;color:var(--txt)";
      var i=document.createElement("input"); i.type="checkbox"; i.checked=sel.indexOf(String(p.id))>=0; i.style.cssText="width:20px;height:20px;accent-color:var(--dkg)";
      i.addEventListener("change",function(){ var k=sel.indexOf(String(p.id)); if(i.checked){ if(sel.length>=max){ i.checked=false; showToast(max+" joueurs au maximum"); return; } sel.push(String(p.id)); } else if(k>=0) sel.splice(k,1); if(surChange) surChange(sel.length); });
      var n=document.createElement("span"); n.setAttribute("data-notr",""); n.style.flex="1"; n.textContent=((p.prenom||"")+" "+(p.nom||"")).trim(); var c=document.createElement("span"); c.style.cssText="font-size:11.5px;color:var(--mut)"; c.textContent=p.info||p.cat||"";
      l.appendChild(i); l.appendChild(n); l.appendChild(c); z.appendChild(l);
    });
    if(!z.children.length){ var v=document.createElement("div"); v.style.cssText="padding:14px;font-size:12.5px;color:var(--mut)"; v.textContent="Aucun joueur trouvé."; z.appendChild(v); }
  }
  peindre(""); return {lire:function(){ return sel.slice(); },filtrer:peindre};
}
function f3EquipeEditer(id){
  if(f3Verrou()) return;
  var q=getEquipes3().filter(function(x){ return x.id===id; })[0], s=gmSheet(q?"Modifier l'équipe":"Nouvelle équipe 3x3"), b=s.body;
  var nom=f3Champ(b,"Nom de l'équipe *","text",q?q.nom:"",{maxlength:40}), niv=f3Champ(b,"Niveau","select",q?q.niveau||"":"",{},[["","Non précisé"],["U13","U13"],["U15","U15"],["U18","U18"],["U21","U21"],["Senior","Senior"]]);
  var gen=f3Champ(b,"Filles ou garçons *","select",q?q.genre||"":"",{},[["","Choisir…"],["F","Filles"],["M","Garçons"]]);
  var t=document.createElement("div"); t.className="form-label"; b.appendChild(t); function maj(n){ t.textContent="Joueurs de la saison : "+n+" sur "+F3_ROSTER_MAX+" ("+F3_ROSTER_MIN+" au moins)"; } maj(q?q.joueurs.length:0);
  var ch=document.createElement("input"); ch.type="search"; ch.className="form-input"; ch.placeholder="Rechercher un joueur"; ch.setAttribute("aria-label","Rechercher un joueur"); ch.style.marginBottom="8px"; b.appendChild(ch);
  var c=f3Choix(b,f3Joueurs(),q?q.joueurs:[],F3_ROSTER_MAX,maj); ch.addEventListener("input",function(){ c.filtrer(ch.value); });
  var r=gmRow(b);
  r.appendChild(gmBtn("Enregistrer","primary",function(){
    var n=String(nom.value).trim(), js=c.lire(); if(!n) return askAlert("Donnez un nom à l'équipe.");
    if(!gen.value) return askAlert("Précisez : filles ou garçons.");
    if(js.length<F3_ROSTER_MIN) return askAlert("Il faut au moins "+F3_ROSTER_MIN+" joueurs dans l'effectif de la saison.");
    if(getEquipes3().some(function(x){ return x.id!==id&&serieNomCle(x.nom)===serieNomCle(n)&&(!x.genre||x.genre===gen.value); })) return askAlert("Une équipe porte déjà ce nom.");
    var l=getEquipes3().filter(function(x){ return x.id!==id; }); l.push({id:q?q.id:f3Id("eq"),nom:n,niveau:niv.value,genre:gen.value,joueurs:js,saison:getCurrentSeason()}); saveEquipes3(l); s.modal.remove(); f3Rendre();
  }));
  if(q) r.appendChild(gmBtn("Supprimer","danger",function(){ askConfirm("Supprimer l'équipe « "+q.nom+" » ? Ses joueurs et ses résultats passés restent.",{danger:true,confirmText:"Supprimer"}).then(function(ok){ if(!ok) return; saveEquipes3(getEquipes3().filter(function(x){ return x.id!==q.id; })); s.modal.remove(); f3Rendre(); }); }));
}
// Convocation : pour chaque équipe engagée, 4 joueurs au plus parmi son effectif. L'équipe entre aussi dans le tournoi du club.
function f3Convoquer(eid){
  if(f3Verrou()) return;
  var e=getEvents().filter(function(x){ return x.id===eid; })[0]; if(!e) return;
  var eqs=getEquipes3(); if(!eqs.length) return askAlert("Créez d'abord une équipe 3x3 (onglet Équipes) : l'effectif de la saison, 4 à 7 joueurs.");
  var s=gmSheet("Équipes engagées"), b=s.body, deja={}; (e.f3.equipes||[]).forEach(function(x){ deja[x.id]=x.convoq||[]; });
  f3Aide(b,"Cochez l'équipe, puis les 4 joueurs convoqués. Les familles répondent Présent ou Absent depuis leur accueil.").style.marginTop="0";
  var l=eqs.map(function(q){
    var card=gmCard(); b.appendChild(card); var on=f3Coche(card,q.nom,!!deja[q.id]), z=document.createElement("div"); card.appendChild(z);
    var roster=(q.joueurs||[]).map(function(id){ var r=typeof repDe==="function"&&repStatut(repDe(eid,id)); return {id:id,prenom:f3NomJoueur(id),nom:"",info:r==="present"?"✓ présent":r==="absent"?"absent":""}; });
    var c=f3Choix(z,roster,(deja[q.id]||[]).filter(function(i){ return (q.joueurs||[]).map(String).indexOf(String(i))>=0; }),F3_CONVOQUES);
    function maj(){ z.style.display=on.checked?"":"none"; } on.addEventListener("change",maj); maj(); return {q:q,on:on,c:c};
  });
  var cats=e.f3.role==="organise"?((e.trn&&e.trn.inscr&&e.trn.inscr.cats)||[]):[];
  gmRow(b).appendChild(gmBtn("Enregistrer la convocation","primary",function(){
    var eng=l.filter(function(x){ return x.on.checked; }).map(function(x){ return {id:x.q.id,convoq:x.c.lire()}; });
    var vide=eng.filter(function(x){ return x.convoq.length<3; })[0]; if(vide) return askAlert("Il faut au moins 3 joueurs convoqués par équipe (4 au maximum).");
    var doubles={}, d=""; eng.forEach(function(x){ x.convoq.forEach(function(p){ if(doubles[p]) d=p; doubles[p]=1; }); }); if(d) return askAlert(f3NomJoueur(d)+" est convoqué dans deux équipes.");
    f3Maj(eid,function(x){
      x.f3=Object.assign({},x.f3,{equipes:eng}); x.convocations=[].concat.apply([],eng.map(function(z){ return z.convoq; }));
      if(x.f3.role==="organise") x.trn=Object.assign({},x.trn||{},{equipes:f3EquipesTournoi((x.trn&&x.trn.equipes)||[],eng,eqs,getPlayers(),cats,typeof clubLabel==="function"?clubLabel(""):""),modifLe:Date.now()});
    });
    if(e.f3.role==="organise"&&e.trn&&e.trn.publieLe) trnPublier(eid).catch(function(){});
    s.modal.remove(); showToast("Convocation enregistrée"); f3Rafraichir();
  }));
}
// Équipes du club posées dans leur propre tournoi (f3eq = lien vers equipes3x3) ; les autres équipes ne bougent pas. Pure, testée.
function f3EquipesTournoi(equipes,eng,eqs,players,cats,club){
  var out=equipes.filter(function(q){ return !q.f3eq||eng.some(function(x){ return x.id===q.f3eq; }); });
  eng.forEach(function(x){
    var q=eqs.filter(function(z){ return z.id===x.id; })[0]; if(!q) return;
    var js=x.convoq.map(function(id){ var p=players.filter(function(z){ return String(z.id)===String(id); })[0]||{}; return {n:String(p.maillot||"").replace(/[^0-9]/g,"").slice(0,3),p:String(p.prenom||"").trim().slice(0,20)}; }).filter(function(j){ return j.p||j.n; });
    var bons=cats.filter(function(k){ return !q.genre||!trnGenreCat(k)||trnGenreCat(k)===q.genre; }), memes=bons.filter(function(k){ return q.niveau&&trnCatBase(k)===q.niveau; });
    var cat=memes.filter(function(k){ return trnGenreCat(k)===(q.genre||""); })[0]||memes[0]||(q.niveau?trnCatAvecGenre(q.niveau,q.genre):bons[0]||trnCatAvecGenre("Senior",q.genre)), i=out.findIndex(function(z){ return z.f3eq===x.id; });
    if(i>=0) out[i]=Object.assign({},out[i],{nom:q.nom,joueurs:js,joueursLe:Date.now()});
    else out.push({id:"q"+x.id,f3eq:x.id,nom:q.nom,club:club,cat:cat,source:"club",joueurs:js,joueursLe:Date.now()});
  });
  return out;
}

// Les tournois des stops reprennent le bon numéro quand l'ordre change.
function f3TitresStops(se){
  var l=getEvents(), ch=false; (se.stops||[]).forEach(function(x){ if(!/^Stop \d+$/.test(x.nom)) return; l.forEach(function(e){ if(e.id!==x.eventId||!e.f3) return; var t=String(e.titre||"").replace(/ · Stop \d+$/," · "+x.nom); if(t!==e.titre){ e.titre=t; ch=true; } }); });
  if(ch) saveEvents(l);
}
// ── Série ─────────────────────────────────────────────────────────────
// Chaque stop daté à venir a son événement (donc sa place dans le calendrier) ; il se prépare ensuite (« Préparer le tournoi »).
function f3StopsCalendrier(se){
  var ev=getEvents(), auj=gmJourIso(), n=0, lies=0, ajout=[];
  se.stops.forEach(function(x,i){
    if(!x.date||x.date<auj||(se.resultats||{})[x.id]||ev.some(function(e){ return e.id===x.eventId; })) return;
    // Le stop a déjà son tournoi mais le lien est perdu : on le retrouve au lieu d'en créer un autre.
    var deja=ev.filter(function(e){ return e.f3&&e.f3.serie===se.id&&e.f3.stop===x.id; }).pop(); if(deja){ x.eventId=deja.id; lies++; return; }
    var e=f3Tournoi({id:String(Date.now()+i),titre:se.nom+" · "+x.nom,date:x.date,niveaux:se.niveau?[se.niveau]:[],serie:se.id,stop:x.id}); e.f3.auto=true; x.eventId=e.id; ajout.push(e); n++;
  });
  if(n||lies) serieSauver(se);
  if(n){ ajout.forEach(function(e,i){ var u=window.ASMB_USER||{}, dir=(u.roles||[]).indexOf("dirigeant")>=0||(typeof isSuperAdmin==="function"&&isSuperAdmin()); e.statut=dir?"validee":"attente"; e.creePar=u.uid||""; e.creeParRole=dir?"dirigeant":"coach"; if(dir&&typeof evtCanalSynchro==="function") evtCanalSynchro(e); }); saveEvents(getEvents().concat(ajout)); }
  return n;
}
function f3SerieEditer(id){
  if(!serieDispo()) return;
  if(f3Verrou()) return;
  var a=serieDe(id), s=gmSheet(a?"Modifier 3x3 Series":"Nouveau 3x3 Series"), b=s.body, bar=serieBareme(a&&a.bareme);
  var nom=f3Champ(b,"Nom *","text",a?a.nom:"3x3 Series",{maxlength:60}), niv=f3Champ(b,"Niveau (facultatif)","select",a?a.niveau||"":"",{},[["","Non précisé"],["U13","U13"],["U15","U15"],["U18","U18 (junior)"],["U21","U21 (junior)"],["Senior","Senior"]]);
  gmSection(b,"Barème","Les points de la place s'ajoutent au point de participation.");
  var g=document.createElement("div"); g.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(96px,1fr));gap:8px"; b.appendChild(g);
  var ch={}; [["part","Participation"],["p1","1er"],["p2","2e"],["p3","3e"],["p4","4e"],["manque","Stop manqué"],["cv","Vainqueur concours"],["cf","Finaliste concours"]].forEach(function(k){ ch[k[0]]=f3Champ(g,k[1],"number",bar[k[0]],{min:0,max:100}); });
  var rec=f3Champ(b,"Récompense du premier (facultatif)","text",a?a.recompense||"":"",{maxlength:140});
  gmSection(b,"Inscription et finale");
  var prixS=f3Champ(b,"Prix de base par équipe (€, vide = gratuit)","number",serieFrais(a)||"",{min:0,max:1000,step:"0.5"}), lienS=f3Champ(b,"Lien HelloAsso (facultatif)","url",a?a.lienPaie||"":"",{maxlength:300,placeholder:"https://www.helloasso.com/…"});
  var finS=f3Coche(b,"Le dernier stop est la finale : les 8 premiers de chaque classement",!a||a.finale!==0);
  var passS=f3Coche(b,"Un seul paiement pour tous les stops restants",!!(a&&a.pass));
  f3Aide(b,"Le prix dépend du stop où l'équipe arrive. Une équipe déjà acceptée ne repaie pas. Les inscriptions d'un stop ouvrent le lendemain du précédent.");
  function prixBase(){ prixS.bloc.style.display=passS.checked?"none":""; }
  passS.addEventListener("change",function(){ prixBase(); peindre(); }); prixBase(); finS.addEventListener("change",function(){ peindre(); });
  gmSection(b,"Stops","Un stop = un tournoi. La date est facultative ; dès qu'elle est fixée, le stop se met dans le calendrier du club.");
  var z=document.createElement("div"); b.appendChild(z); var ev=getEvents();
  var stops=a?a.stops.map(function(x){ return Object.assign({},x,{date:serieStopDate(x,ev)}); }):[1,2,3].map(function(n){ return {id:f3Id("st"+n),nom:"Stop "+n,date:"",eventId:""}; });
  function peindre(){
    z.innerHTML="";
    stops.forEach(function(x,i){
      var r=document.createElement("div"); r.style.cssText="display:flex;gap:6px;align-items:center;margin-bottom:8px";
      var n=document.createElement("input"); n.className="form-input"; n.maxLength=40; n.value=x.nom; n.setAttribute("aria-label","Nom du stop"); n.style.cssText="flex:1;min-width:0"; n.addEventListener("input",function(){ x.nom=n.value; });
      var d=document.createElement("input"); d.type="date"; d.className="form-input"; d.value=x.date||""; d.setAttribute("aria-label","Date du stop"); d.style.cssText="flex:0 0 146px"; d.addEventListener("change",function(){ x.date=d.value; if(d!==document.activeElement) reclasser(); });
      var k=document.createElement("button"); k.type="button"; k.textContent="✕"; k.setAttribute("aria-label","Retirer ce stop"); k.style.cssText="border:none;background:none;color:var(--red);font-size:15px;cursor:pointer;padding:8px";
      k.addEventListener("click",function(){ if(a&&(a.resultats||{})[x.id]) return askAlert("Ce stop a déjà des résultats : il ne peut pas être retiré."); if(stops.length<2) return askAlert("Il faut au moins un stop."); stops.splice(i,1); peindre(); });
      r.appendChild(n); r.appendChild(d); r.appendChild(k); z.appendChild(r);
      if(!passS.checked) return;
      var l=document.createElement("div"); l.style.cssText="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:-2px 0 14px;font-size:12px;font-weight:700;color:var(--txt2)";
      if(finS.checked&&stops.length>1&&i===stops.length-1){ l.textContent="Finale : gratuite"; z.appendChild(l); return; }
      var lp=document.createElement("span"); lp.textContent="Prix en arrivant ici (€)";
      var px=document.createElement("input"); px.type="number"; px.min=0; px.max=1000; px.step="0.5"; px.className="form-input"; px.style.cssText="width:86px"; px.setAttribute("aria-label","Prix en arrivant ici (€)"); px.value=serieStopPrix(x,i); px.addEventListener("input",function(){ x.prix=px.value; });
      var sj=document.createElement("select"); sj.className="form-select"; sj.style.cssText="width:auto"; sj.setAttribute("aria-label","Joueurs par équipe");
      [[7,"7 joueurs"],[4,"4 joueurs"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; sj.appendChild(op); }); sj.value=serieStopJoueurs(x,i); sj.addEventListener("change",function(){ x.joueurs=Number(sj.value); });
      l.appendChild(lp); l.appendChild(px); l.appendChild(sj); z.appendChild(l);
    });
    var aj=gmBtn("+ Ajouter un stop","soft",function(){ if(stops.length>=20) return; stops.push({id:f3Id("st"),nom:"Stop "+(stops.length+1),date:"",eventId:""}); peindre(); }); z.appendChild(aj);
    var v=ent?ent.value:entree0; if(ent){ ent.innerHTML='<option value="0"></option>'; ent.options[0].textContent="Tous les stops"; stops.forEach(function(x,i){ var o=document.createElement("option"); o.value=x.id; o.setAttribute("data-notr",""); o.textContent=x.nom||"Stop "+(i+1); ent.appendChild(o); }); ent.value=v; if(!ent.value) ent.value="0"; }
  }
  var entree0=(a&&a.entreeMax&&a.stops[a.entreeMax-1])?a.stops[a.entreeMax-1].id:"0", premier=a&&a.stops[0]?a.stops[0].id:"";
  // Le classement attend qu'on ait quitté la liste : repeindre pendant la saisie d'une date ferait perdre le champ.
  function reclasser(){ var l=serieTrier(stops.map(function(x){ return Object.assign({},x,{eventId:""}); }),[]).map(function(t){ var x=stops.filter(function(y){ return y.id===t.id; })[0]; return Object.assign(x,{nom:t.nom}); }); var change=l.some(function(x,i){ return x!==stops[i]; }); stops=l; if(change) peindre(); }
  z.addEventListener("focusout",function(ev){ if(!ev.relatedTarget||!z.contains(ev.relatedTarget)) setTimeout(function(){ if(document.body.contains(z)&&!z.contains(document.activeElement)) reclasser(); },120); });
  var ent=null; var boite=document.createElement("div"); boite.style.marginTop="14px"; b.appendChild(boite);
  ent=f3Champ(boite,"Nouvelles équipes acceptées jusqu'à","select","",{},[["0","Tous les stops"]]); peindre(); ent.value=entree0; if(!ent.value) ent.value="0"; reclasser();
  f3Aide(boite,"Une équipe qui arrive en cours de route n'a pas de points pour les stops déjà passés.");
  gmRow(b).appendChild(gmBtn("Enregistrer","primary",function(){
    var n=String(nom.value).trim(); if(!n) return askAlert("Donnez un nom."); if(stops.some(function(x){ return !String(x.nom).trim(); })) return askAlert("Donnez un nom à chaque stop.");
    var v={}; Object.keys(ch).forEach(function(k){ v[k]=ch[k].value; });
    if(String(lienS.value).trim()&&!trnLienPaie(lienS.value)) return askAlert("Le lien de paiement doit commencer par https://www.helloasso.com/");
    // Dates : celles des tournois déjà créés bougent aussi dans le planning.
    var bouge=[]; stops.forEach(function(x){ var e=x.eventId&&ev.filter(function(z){ return z.id===x.eventId; })[0]; if(e&&x.date&&e.date!==x.date) bouge.push({id:e.id,date:x.date}); });
    var frais=a?serieDe(a.id)||a:null;
    var so=serieSauver(serieOrdonner(Object.assign(frais&&frais.affiche?{affiche:frais.affiche}:{},{id:a?a.id:f3Id("se"),nom:n,niveau:niv.value,saison:a?a.saison||getCurrentSeason():getCurrentSeason(),bareme:serieBareme(v),recompense:String(rec.value).trim().slice(0,140),frais:serieFrais({frais:String(prixS.value).trim()===""?0:prixS.value}),lienPaie:trnLienPaie(lienS.value),finale:finS.checked?SERIE_FINALE:0,pass:passS.checked,entreeMax:0,stops:stops.map(function(x){ return Object.assign({id:x.id,nom:String(x.nom).trim().slice(0,40),date:x.date||"",eventId:x.eventId||""},x.cats?{cats:x.cats}:{},x.cat?{cat:x.cat}:{},passS.checked?{prix:serieStopPrix(x,stops.indexOf(x)),joueurs:serieStopJoueurs(x,stops.indexOf(x))}:{}); }),equipes:frais?frais.equipes||[]:[],resultats:frais?frais.resultats||{}:{}}),[],{premier:premier||(stops[0]&&stops[0].id),entree:ent.value}));
    bouge.forEach(function(x){ f3Maj(x.id,function(e){ e.date=x.date; }); });
    f3TitresStops(so);
    f3StopsCalendrier(so);
    F3_ETAT.serie=so.id; s.modal.remove(); showToast("3x3 Series enregistré"); f3Rafraichir(); serieRepublier(so);
  }));
  if(a) gmRow(b).appendChild(gmBtn("Supprimer 3x3 Series","danger",function(){ askConfirm("Supprimer « "+a.nom+" » et son classement ? Les tournois déjà créés restent dans l'agenda.",{danger:true,confirmText:"Supprimer"}).then(function(ok){ if(!ok) return;
    saveSeries3(getSeries3().filter(function(x){ return x.id!==a.id; })); var l=getEvents(), ch2=false; l.forEach(function(e){ if(e.f3&&e.f3.serie===a.id){ e.f3=Object.assign({},e.f3,{serie:"",stop:""}); ch2=true; } }); if(ch2) saveEvents(l); s.modal.remove(); f3Rafraichir(); }); }));
}
// Équipes inscrites à la série.
function f3SerieEquipes(id){
  if(f3Verrou()) return;
  var se=serieDe(id); if(!se) return; var s=gmSheet("Équipes 3x3 Series"), b=s.body, liste=document.createElement("div");
  var prochain=function(x){ var p=(x.stops||[]).filter(function(st){ return !(x.resultats||{})[st.id]; })[0]; return p||x.stops[x.stops.length-1]; };
  function ajouter(nom,club,genre){
    var x=serieDe(id), st=prochain(x); nom=String(nom||"").trim().slice(0,40); if(!nom) return askAlert("Donnez un nom à l'équipe.");
    if(genre!=="F"&&genre!=="M") return askAlert("Précisez : filles ou garçons.");
    if((x.equipes||[]).some(function(q){ return serieNomCle(q.nom)===serieNomCle(nom)&&(!serieGenre(q)||serieGenre(q)===genre); })) return askAlert("Cette équipe est déjà inscrite.");
    if(!serieEntreeOuverte(x,st.id)) return askAlert("Les nouvelles équipes ne sont plus acceptées à ce stade (réglable dans « Modifier 3x3 Series »).");
    x.equipes=(x.equipes||[]).concat([{id:f3Id("sq"),nom:nom,club:String(club||"").trim().slice(0,50),genre:genre,entree:st.id}]); serieSauver(x); serieRepublier(x); peindre(); f3Rendre();
  }
  function peindre(){
    var x=serieDe(id); liste.innerHTML=""; if(!x.equipes.length){ f3Aide(liste,"Aucune équipe pour l'instant. Les équipes d'un tournoi pourront aussi entrer dans 3x3 Series quand vous validerez ses résultats.").style.marginTop="0"; }
    x.equipes.forEach(function(q){
      var r=document.createElement("div"); r.style.cssText="display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:9px 0;border-bottom:1px solid var(--bdr)"; var i=Math.max(0,serieRangStop(x,q.entree));
      r.innerHTML='<div style="flex:1 1 100%;min-width:0"><div data-notr style="font-size:13.5px;font-weight:800;color:var(--txt)">'+authEsc(q.nom)+'</div><div style="font-size:11.5px;color:var(--mut)" data-notr>'+authEsc([q.club,i>0?"→ "+x.stops[i].nom:""].filter(Boolean).join(" · "))+'</div></div>';
      var sg=f3GenreSelect(serieGenre(q)); sg.setAttribute("aria-label","Filles ou garçons"); r.appendChild(sg);
      sg.addEventListener("change",function(){ var y=serieDe(id); y.equipes.forEach(function(z){ if(z.id===q.id) z.genre=sg.value; }); serieSauver(y); serieRepublier(y); f3Rendre(); });
      r.appendChild(gmBtn("Renommer","soft",function(){ askPrompt("Nom de l'équipe",{value:q.nom,defaultValue:q.nom,confirmText:"Enregistrer"}).then(function(n){ n=String(n||"").trim().slice(0,40); if(!n) return; var y=serieDe(id); y.equipes.forEach(function(z){ if(z.id===q.id) z.nom=n; }); serieSauver(y); serieRepublier(y); peindre(); f3Rendre(); }); }));
      r.appendChild(gmBtn("Retirer","danger",function(){ askConfirm("Retirer « "+q.nom+" » de 3x3 Series ? Ses points sont effacés du classement.",{danger:true,confirmText:"Retirer"}).then(function(ok){ if(!ok) return; var y=serieDe(id); y.equipes=y.equipes.filter(function(z){ return z.id!==q.id; }); Object.keys(y.resultats||{}).forEach(function(k){ delete y.resultats[k].rangs[q.id]; }); serieSauver(y); serieRepublier(y); peindre(); f3Rendre(); }); }));
      liste.appendChild(r);
    });
  }
  b.appendChild(liste); peindre();
  gmSection(b,"Ajouter une équipe"); var n=f3Champ(b,"Nom de l'équipe","text","",{maxlength:40}), c=f3Champ(b,"Club","text","",{maxlength:50}), ge=f3Champ(b,"Filles ou garçons *","select","",{},[["","Choisir…"],["F","Filles"],["M","Garçons"]]), r=gmRow(b);
  r.appendChild(gmBtn("Ajouter","primary",function(){ ajouter(n.value,c.value,ge.value); n.value=""; }));
  getEquipes3().filter(function(q){ return !se.equipes.some(function(z){ return serieNomCle(z.nom)===serieNomCle(q.nom); }); }).slice(0,8).forEach(function(q){ r.appendChild(gmBtn("+ "+q.nom,"soft",function(){ ajouter(q.nom,typeof clubLabel==="function"?clubLabel(""):"",q.genre||ge.value); })); });
}
// Résultats d'un tournoi du club : podium calculé comme le Bilan (js/14yc). → {podium:{cat:[{rang,id}]}, absentes, equipes, fini:{cat}}
function f3Resultats(eid){
  var e=getEvents().filter(function(x){ return x.id===eid; })[0]; if(!e) return Promise.resolve(null);
  return trnListerCodes(eid).catch(function(){ return []; }).then(function(codes){
    var c=trnCfg(e), r0={}; codes.forEach(function(x){ r0[x.matchId]={sa:x.sa||0,sb:x.sb||0,statut:x.statut,forfait:x.forfait||""}; });
    var poules=(e.trn&&e.trn.poules)||{}, abs=trnAbsentes(e), av=TRN_REGLE; TRN_REGLE=c.points||null;
    try{
      var ap=trnAppliquerAbsentes(c.matchs,poules,r0,abs), eq=function(m,k){ return (ap.resolus[m.id]&&ap.resolus[m.id][k])||m[k]||null; }, o={equipes:c.equipes,absentes:abs,podium:{},fini:{},matchs:c.matchs,cote:eq,feuilles:{}};
      codes.forEach(function(x){ if(x.stats&&x.statut==="termine") o.feuilles[x.matchId]=x.stats; });
      trnCatsDe(c.equipes).forEach(function(cat){
        var ms=c.matchs.filter(function(m){ return m.cat===cat; }), p=trnPodium(c.matchs,ap.res,cat,eq), po=poules[cat]||[];
        // Sans phase finale et une seule poule : le classement de la poule donne les places.
        if(!p.length&&po.length===1&&ms.length&&!ms.some(function(m){ return m.phase==="finale"; })&&trnCatTerminee(c.matchs,ap.res,cat)) p=trnClassement(po[0].equipes,ms,ap.res,c.points).map(function(x){ return {rang:x.rang,id:x.id}; });
        // Finale sans petite finale, une seule poule : la 3e place est celle de la poule (seulement si elle ne jouait pas la finale).
        o.podium[cat]=p; o.fini[cat]=trnCatTerminee(c.matchs,ap.res,cat);
      });
      return o;
    } finally { TRN_REGLE=av; }
  });
}
function f3GenreSelect(val){
  var x=document.createElement("select"); x.className="form-input"; x.style.cssText="flex:0 0 112px";
  [["","F ou M ?"],["F","Filles"],["M","Garçons"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; x.appendChild(op); }); x.value=val||""; return x;
}
function f3ValiderStop(serieId,stopId){
  if(f3Verrou()) return;
  var se=serieDe(serieId), st=se&&se.stops.filter(function(x){ return x.id===stopId; })[0]; if(!st) return;
  var s=gmSheet("Résultats · "+st.nom), b=s.body, deja=(se.resultats||{})[stopId];
  var z=document.createElement("div"); z.style.cssText="font-size:13px;color:var(--mut)"; z.textContent="Chargement des résultats…"; b.appendChild(z);
  (st.eventId?f3Resultats(st.eventId):Promise.resolve(null)).then(function(r){
    if(!document.body.contains(s.modal)) return; z.remove();
    var equipes=(r&&r.equipes)||[], groupes=serieCatsDuStop(se,equipes,st.cats||(st.cat?{F:st.cat,M:st.cat,x:st.cat}:null)), host=document.createElement("div");
    f3Aide(b,"Vérifiez les places avant d'enregistrer. Le classement 3x3 Series et la page publique se mettent à jour.").style.marginTop="0";
    groupes.forEach(function(g){
      if(g.cats.length<2) return;
      var sel=f3Champ(b,g.g==="F"?"Catégorie qui compte pour les filles":g.g==="M"?"Catégorie qui compte pour les garçons":"Catégorie qui compte pour 3x3 Series","select",g.cat,{},g.cats.map(function(k){ return [k,k,1]; }));
      sel.addEventListener("change",function(){ g.cat=sel.value; peindre(true); });
    });
    b.appendChild(host); var lignes=[], nouv=[];
    function choix(v){ var x=document.createElement("select"); x.className="form-input"; x.style.cssText="flex:0 0 128px"; [["1","1re place"],["2","2e place"],["3","3e place"],["4","4e place"],["0","Présente"],["x","Absente"]].forEach(function(o){ var op=document.createElement("option"); op.value=o[0]; op.textContent=o[1]; x.appendChild(op); }); x.value=v==null?"x":v>=1&&v<=4?String(v):"0"; return x; }
    function ligne(){ var d=document.createElement("div"); d.style.cssText="display:flex;align-items:center;flex-wrap:wrap;justify-content:flex-end;gap:8px;margin-bottom:8px"; host.appendChild(d); return d; }
    function peindre(neuf){
      host.innerHTML=""; lignes=[]; nouv=[];
      var cats=groupes.map(function(g){ return g.cat; }), podium=[].concat.apply([],cats.map(function(k){ return (r&&r.podium[k])||[]; }));
      var p=serieProposer(se,stopId,equipes,podium,(r&&r.absentes)||[],cats);
      if(r&&!deja&&cats.some(function(k){ return !r.fini[k]; })) f3Aide(host,"Attention : cette catégorie n'a pas terminé tous ses matchs.").style.color="#b45309";
      SERIE_GENRES.forEach(function(g){
        var l=p.lignes.filter(function(x){ return x.genre===g[0]; }); if(!l.length) return;
        // Titre = la catégorie quand il n'y en a qu'une (« U18 F »), sinon Filles / Garçons.
        var ks=l.map(function(x){ return x.cat; }).filter(function(k,i,a){ return k&&a.indexOf(k)===i; });
        gmSection(host,ks.length===1?ks[0]:g[1]);
        l.forEach(function(l){
          var d=ligne(), n=document.createElement("div"); n.setAttribute("data-notr",""); n.style.cssText="flex:1;min-width:120px;font-size:13.5px;font-weight:800;color:var(--txt)"; n.textContent=l.nom; d.appendChild(n);
          var q=se.equipes.filter(function(x){ return x.id===l.id; })[0], sg=serieGenre(q)?null:f3GenreSelect(l.genre); if(sg) d.appendChild(sg);
          var pl=l.place; if(deja&&!neuf) pl=Object.prototype.hasOwnProperty.call(deja.rangs,l.id)?deja.rangs[l.id]:null;
          // Pas de tournoi suivi dans l'appli : tout le monde est présent par défaut.
          else if(!equipes.length) pl=0;
          var x=choix(pl); d.appendChild(x); lignes.push({id:l.id,nom:l.nom,x:x,sg:sg,genre:serieGenre(q)});
        });
      });
      if(!p.lignes.length&&!p.nouvelles.length) f3Aide(host,"Aucune équipe inscrite : ajoutez-les d'abord (« Équipes »).");
      if(p.nouvelles.length){
        gmSection(host,"Équipes du tournoi pas encore dans 3x3 Series",serieEntreeOuverte(se,stopId)?"Cochées, elles entrent dans 3x3 Series à partir de ce stop.":"Les nouvelles équipes ne sont plus acceptées à ce stop.");
        // Une séparation par catégorie (U18 F, U18 M, U21 F, U21 M).
        var avant=null; if(serieEntreeOuverte(se,stopId)) p.nouvelles.slice().sort(function(a,b){ return a.cat.localeCompare(b.cat,"fr",{numeric:true}); }).forEach(function(l){
          if(l.cat&&l.cat!==avant){ avant=l.cat; var h=document.createElement("div"); h.setAttribute("data-notr",""); h.style.cssText="margin:14px 0 8px;padding-top:10px;border-top:2px solid var(--bdr);font-size:13px;font-weight:900;color:var(--dkg)"; h.textContent=l.cat; host.appendChild(h); }
          var d=ligne(), w=document.createElement("div"); w.style.cssText="flex:1;min-width:120px"; d.appendChild(w); var k=f3Coche(w,l.nom+(l.genre?" ("+(l.genre==="F"?"F":"M")+")":""),!deja), sg=l.genre?null:f3GenreSelect(""); if(sg) d.appendChild(sg); var x=choix(l.place); d.appendChild(x); nouv.push({l:l,k:k,x:x,sg:sg}); });
      }
    }
    peindre(false);
    // Les deux concours se jouent dans le tournoi : mêmes cartes que le tournoi classique, les points suivent tout seuls.
    var zc=document.createElement("div"); b.appendChild(zc);
    var evStop=function(){ return st.eventId&&getEvents().filter(function(x){ return x.id===st.eventId; })[0]; };
    function peindreConcours(){
      var e=evStop(), pts=serieBareme(se.bareme); zc.innerHTML="";
      if(!e){ gmSection(zc,"Concours","Créez le tournoi du stop pour gérer les concours."); return; }
      trnConcoursBloc(zc,st.eventId,peindreConcours);
      var lus=serieConcoursTournoi(e), lignes2=[];
      SERIE_CONCOURS.forEach(function(c){ Object.keys(lus[c[0]]||{}).forEach(function(g){ var x=lus[c[0]][g]; lignes2.push(c[1]+(g?" "+(g==="F"?"filles":"garçons"):"")+" : "+x.v+" +"+pts.cv+(x.f?", "+x.f+" +"+pts.cf:"")); }); });
      if(lus.egalite) lignes2.push("Concours à 3 points : égalité, faites le barrage de 30 secondes.");
      if(lignes2.length){ var d=document.createElement("div"); d.setAttribute("data-notr",""); d.style.cssText="margin:8px 0 12px;padding:10px 12px;border-radius:12px;border:2px solid #E8670A;font-size:13px;font-weight:700;color:var(--txt);line-height:1.6;white-space:pre-line"; d.textContent="Points ajoutés au classement :\n"+lignes2.join("\n"); zc.appendChild(d); }
    }
    peindreConcours();
    gmRow(b).appendChild(gmBtn("Enregistrer les résultats","primary",function(){
      var y=serieDe(serieId), rangs={}, places={F:[],M:[]}, genres={}, manque="", neuves=[];
      function note(id,v,g){ if(v==="x") return; rangs[id]=Number(v); places[g].push(Number(v)); }
      lignes.forEach(function(l){ var g=l.sg?l.sg.value:l.genre; if(g) genres[l.id]=g; if(l.x.value!=="x"&&!g) manque=l.nom; if(g) note(l.id,l.x.value,g); });
      nouv.forEach(function(n){ if(!n.k.checked) return; var g=n.sg?n.sg.value:n.l.genre; if(!g){ manque=n.l.nom; return; }
        if((y.equipes||[]).concat(neuves).some(function(q){ return serieNomCle(q.nom)===serieNomCle(n.l.nom)&&(genres[q.id]||serieGenre(q)||g)===g; })) return;
        var q={id:f3Id("sq")+neuves.length,nom:n.l.nom,club:n.l.club,genre:g,entree:stopId}; neuves.push(q); note(q.id,n.x.value,g); });
      if(manque) return askAlert("Précisez fille ou garçon pour « "+manque+" ».");
      var db=serieDoublons(places.F).concat(serieDoublons(places.M)); if(db.length) return askAlert("Deux équipes ont la même place ("+db.join(", ")+") : corrigez avant d'enregistrer.");
      if(!places.F.length&&!places.M.length) return askAlert("Aucune équipe présente : rien à enregistrer.");
      y.equipes=(y.equipes||[]).map(function(q){ return genres[q.id]?Object.assign({},q,{genre:genres[q.id]}):q; }).concat(neuves);
      // Points de concours : lus dans le tournoi ; sans concours saisi là-bas, ceux déjà enregistrés restent.
      var lus=serieConcoursTournoi(evStop()), concours={}, aLu=!!(lus.tir||lus.duel);
      SERIE_CONCOURS.forEach(function(c){ Object.keys(lus[c[0]]||{}).forEach(function(g){
        var x={}; ["v","f"].forEach(function(r){ var k=serieNomCle(lus[c[0]][g][r]); if(!k) return;
          var q=y.equipes.filter(function(z){ return serieNomCle(z.nom)===k&&(!g||serieGenre(z)===g)&&Object.prototype.hasOwnProperty.call(rangs,z.id); })[0]; if(q) x[r]=q.id; });
        if(x.v||x.f){ concours[c[0]]=concours[c[0]]||{}; concours[c[0]][g||"x"]=x; }
      }); });
      if(!aLu&&deja&&deja.concours) concours=deja.concours;
      y.resultats=Object.assign({},y.resultats||{}); y.resultats[stopId]={le:Date.now(),rangs:rangs,concours:concours};
      // Points des joueurs (à l'essai) : sans feuille lisible, ceux déjà enregistrés restent.
      var marq=serieDispo()&&r?serieMarqueursStop(y,rangs,r):[]; if(!marq.length&&deja&&deja.marq) marq=deja.marq; if(marq.length) y.resultats[stopId].marq=marq;
      var cats={}; groupes.forEach(function(g){ if(g.cat) cats[g.g||"x"]=g.cat; }); y.stops.forEach(function(x){ if(x.id===stopId&&Object.keys(cats).length){ x.cats=cats; delete x.cat; } });
      serieSauver(y); if(r&&st.eventId) f3GarderPodium(st.eventId,r); s.modal.remove(); showToast("Classement 3x3 Series à jour"); f3Rendre(); serieRepublier(y);
    }));
    if(deja) gmRow(b).appendChild(gmBtn("Effacer les résultats de ce stop","danger",function(){ askConfirm("Effacer les résultats de « "+st.nom+" » ? Le classement est recalculé sans ce stop.",{danger:true,confirmText:"Effacer"}).then(function(ok){ if(!ok) return; var y=serieDe(serieId); y.resultats=Object.assign({},y.resultats); delete y.resultats[stopId]; serieSauver(y); s.modal.remove(); f3Rendre(); serieRepublier(y); }); }));
  });
}
function f3GarderPodium(eid,r){
  var l=Object.keys(r.podium).filter(function(k){ return r.fini[k]&&r.podium[k].length; }).map(function(k){ return {cat:k,l:r.podium[k].slice(0,4).map(function(x){ var q=r.equipes.filter(function(z){ return z.id===x.id; })[0]; return {rang:x.rang,nom:q?q.nom:"?"}; })}; });
  if(!l.length) return false; var e=getEvents().filter(function(x){ return x.id===eid; })[0]; if(!e||!e.f3||JSON.stringify((e.f3||{}).podium||[])===JSON.stringify(l)) return false;
  f3Maj(eid,function(x){ x.f3=Object.assign({},x.f3,{podium:l}); }); return true;
}
function f3Place(eid){
  var e=getEvents().filter(function(x){ return x.id===eid; })[0]; if(!e) return;
  askPrompt("Notre résultat",{placeholder:"Ex : 2e sur 12",value:(e.f3&&e.f3.place)||"",defaultValue:(e.f3&&e.f3.place)||"",confirmText:"Enregistrer"}).then(function(v){ if(v===null||v===undefined) return; f3Maj(eid,function(x){ x.f3=Object.assign({},x.f3,{place:String(v).trim().slice(0,60)}); }); f3Rendre(); });
}

// ── Écran ─────────────────────────────────────────────────────────────
function f3Rendre(){
  var el=document.getElementById("3x3-content"); if(!el) return;
  if(F3_ETAT.tab==="serie"&&!serieDispo()) F3_ETAT.tab="agenda";
  var staff=f3Staff(), evs=f3Evenements(), auj=gmJourIso(), avenir=evs.filter(function(e){ return e.date>=auj; }), n=document.getElementById("3x3-count");
  if(n) n.textContent=avenir.length?avenir.length+" tournoi"+(avenir.length>1?"s":"")+" à venir":"Aucun tournoi à venir";
  var tabs=[["agenda","Agenda"],["serie","3x3 Series"],["equipes","Équipes"],["resultats","Résultats"]].filter(function(t){ return t[0]!=="serie"||serieDispo(); });
  var h='<div id="f3-onglets" role="tablist" style="padding:12px 12px 8px;display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--bdr)">'+tabs.map(function(t){ var on=F3_ETAT.tab===t[0]; return '<button type="button" role="tab" aria-selected="'+on+'" class="cat-filter'+(on?" on":"")+'" data-f3="onglet" data-v="'+t[0]+'">'+t[1]+'</button>'; }).join("")+'</div><div id="f3-corps" style="padding:12px 12px 90px">'+
    (F3_ETAT.tab==="serie"?f3HtmlSerie(staff):F3_ETAT.tab==="equipes"?f3HtmlEquipes(staff):F3_ETAT.tab==="resultats"?f3HtmlResultats(staff,evs,auj):f3HtmlAgenda(staff,avenir))+'</div>';
  el.innerHTML=h; el.onclick=f3Clic;
  if(F3_ETAT.tab==="resultats"&&staff) f3CompleterPodiums(evs,auj);
}
function f3Btn(act,id,txt,doux,plus){ return '<button type="button" class="comp-btn'+(doux?" comp-btn-doux":"")+'" data-f3="'+authEsc(act)+'" data-id="'+authEsc(id||"")+'"'+(plus?' data-v="'+authEsc(plus)+'"':'')+'>'+authEsc(txt)+'</button>'; }
function f3Pastille(e){ var o=e.f3.role==="organise"; return '<span style="font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:20px;background:'+(o?"#E8670A":"#0E7490")+';color:#fff">'+(f3Staff()?(o?"J'organise":"Je participe"):(o?"Organisé par le club":"Le club participe"))+'</span>'; }
function f3Carte(h){ return '<div class="f3-carte" style="background:var(--card);border:1px solid var(--bdr);border-radius:16px;padding:14px;margin-bottom:10px;box-shadow:0 2px 10px var(--shadow)">'+h+'</div>'; }
function f3DateBloc(d){ if(!d) return '<div style="flex:0 0 52px;height:56px;border-radius:12px;border:1.5px dashed var(--bdr);display:flex;align-items:center;justify-content:center;font-size:20px;color:var(--mut)">?</div>'; var x=new Date(d+"T12:00:00"); return '<div style="flex:0 0 52px;text-align:center;border-radius:12px;background:color-mix(in srgb, #E8670A 12%, var(--card));padding:7px 2px"><div style="font-size:22px;line-height:1;font-weight:900;color:var(--txt)">'+x.getDate()+'</div><div style="font-size:10.5px;font-weight:800;text-transform:uppercase;color:#b85407;margin-top:3px">'+authEsc(x.toLocaleDateString("fr-FR",{month:"short"}))+'</div></div>'; }
function f3HtmlAgenda(staff,avenir){
  var h=staff?'<div id="f3-actions" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">'+f3Btn("organiser","","+ J'organise")+f3Btn("participer","","+ Je participe",1)+f3Btn("chercher","","🔍 Chercher un tournoi",1)+'</div>':"";
  var ev=getEvents(), sans=[]; getSeries3().forEach(function(s){ if(s.saison&&s.saison!==getCurrentSeason()) return; (s.stops||[]).forEach(function(x){ if(!ev.some(function(e){ return e.id===x.eventId; })&&!(s.resultats||{})[x.id]) sans.push({s:s,x:x,d:x.date||""}); }); });
  var l=avenir.map(function(e){ return {d:e.date,e:e}; }).concat(sans.filter(function(x){ return !x.d||x.d>=gmJourIso(); })).sort(function(a,b){ return (a.d||"9999").localeCompare(b.d||"9999"); });
  if(!l.length) return h+gmVide({icone:"agenda",titre:"Aucun tournoi 3x3 prévu",texte:"Les tournois que le club organise et ceux auxquels il participe apparaissent ici, et dans le planning.",bouton:staff?{label:"Organiser un tournoi",action:"f3Organiser()"}:null});
  h+='<div id="f3-liste">'+l.map(function(o){
    if(o.x) return f3Carte('<div style="display:flex;gap:12px;align-items:center">'+f3DateBloc(o.d)+'<div style="flex:1;min-width:0"><div style="font-size:15px;font-weight:900;color:var(--txt)" data-notr>'+authEsc(o.s.nom+" · "+o.x.nom)+'</div><div style="font-size:12px;color:var(--mut);margin-top:2px">'+(o.d?authEsc(f3DateTxt(o.d)):"Date à fixer")+'</div></div></div>'+(staff?'<div style="display:flex;gap:8px;margin-top:12px">'+f3Btn("creerstop",o.s.id,"Créer le tournoi",0,o.x.id)+'</div>':''));
    var e=o.e, f=e.f3, se=f.serie&&serieDe(f.serie), nb=((e.trn&&e.trn.equipes)||[]).length, inf=[f3DateTxt(e.date)+(e.heure?" · "+e.heure:""),e.lieu].filter(Boolean).join(" · ");
    return f3Carte('<div style="display:flex;gap:12px;align-items:flex-start">'+f3DateBloc(e.date)+'<div style="flex:1;min-width:0"><div>'+f3Pastille(e)+'</div><div style="font-size:15.5px;font-weight:900;color:var(--txt);margin-top:5px;overflow-wrap:anywhere" data-notr>'+authEsc(e.titre)+'</div><div style="font-size:12px;color:var(--mut);margin-top:2px" data-noic>'+authEsc(inf)+'</div>'+
      (se?'<div style="font-size:12px;font-weight:700;color:#b85407;margin-top:3px" data-notr>🏆 '+authEsc(se.nom)+'</div>':'')+
      (f.role==="organise"?'<div style="font-size:12px;color:var(--txt2);margin-top:3px"><b>'+nb+'</b> '+(nb>1?"équipes":"équipe")+'</div>':f.prix!=null?'<div style="font-size:12px;color:var(--txt2);margin-top:3px"><b>'+authEsc(String(f.prix).replace(".",","))+' €</b> par équipe</div>':'')+
      ((f.equipes||[]).length&&typeof repBadge==="function"?repBadge(e):'')+'</div></div>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'+(staff?(f.role==="organise"?(f.auto&&se?f3Btn("creerstop",f.serie,"Préparer le tournoi",0,f.stop):f3Btn("ouvrir",e.id,"Ouvrir le tournoi")):"")+f3Btn("convoquer",e.id,(f.equipes||[]).length?"Équipes et convocation":"Engager une équipe",f.role==="organise")+f3Btn("modifier",e.id,"Modifier",1):"")+
      (f.lien&&/^https?:/i.test(f.lien)?'<a class="comp-btn comp-btn-doux" style="text-decoration:none" target="_blank" rel="noopener" href="'+authEsc(gmUrl(f.lien))+'">Page du tournoi</a>':'')+(staff?'<button type="button" class="comp-btn comp-btn-lien" data-f3="supprimer" data-id="'+authEsc(e.id)+'">Supprimer</button>':'')+'</div>');
  }).join("")+'</div>';
  return h;
}
function f3HtmlSerie(staff){
  var all=getSeries3().slice().sort(function(a,b){ return String(b.saison||"").localeCompare(String(a.saison||""))||String(a.nom).localeCompare(String(b.nom)); });
  if(!all.length) return gmVide({icone:"equipe",titre:"Pas encore de 3x3 Series",texte:"3x3 Series relie plusieurs tournois 3x3 : chaque stop rapporte des points, et le premier du classement gagne la récompense.",bouton:staff?{label:"Créer 3x3 Series",action:"f3SerieEditer('')"}:null});
  var s=all.filter(function(x){ return x.id===F3_ETAT.serie; })[0]||all[0], ev=getEvents(), cls=serieClassements(s), R=s.resultats||{}, h="";
  if(all.length>1) h+='<div style="display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;margin-bottom:12px">'+all.map(function(x){ return '<button type="button" class="cat-filter'+(x.id===s.id?" on":"")+'" data-f3="serie" data-id="'+authEsc(x.id)+'" data-notr>'+authEsc(x.nom+(x.niveau?" "+x.niveau:"")+(x.saison&&x.saison!==getCurrentSeason()?" ("+x.saison+")":""))+'</button>'; }).join("")+'</div>';
  h+='<div id="f3-serie-tete" style="border-radius:18px;padding:18px 16px;margin-bottom:12px;background:linear-gradient(135deg,#1b1410,#7a2f05 60%,#E8670A);color:#fff"><div style="font-size:11px;font-weight:800;letter-spacing:1.2px;text-transform:uppercase;opacity:.85" data-notr>'+authEsc([s.niveau,s.saison].filter(Boolean).join(" · "))+'</div><div style="font-size:26px;line-height:1.1;font-weight:900;margin-top:3px;overflow-wrap:anywhere" data-notr>'+authEsc(s.nom)+'</div>'+
    (s.recompense?'<div style="font-size:13px;margin-top:8px">🎁 <span>Pour le premier :</span> <b data-notr>'+authEsc(s.recompense)+'</b></div>':'')+
    '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px">'+serieBaremeTxt(s.bareme).map(function(x){ return '<span style="font-size:11.5px;font-weight:700;padding:4px 10px;border-radius:20px;background:rgba(255,255,255,.18)"><span>'+authEsc(x[0])+'</span> <b>'+x[1]+'</b></span>'; }).join("")+'</div></div>';
  if(staff) h+='<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px">'+f3Btn("affiche",s.id,"Affiche")+f3Btn("pageserie",s.id,"Page en ligne",1)+f3Btn("equserie",s.id,"Équipes ("+(s.equipes||[]).length+")",1)+f3Btn("editserie",s.id,"Modifier 3x3 Series",1)+f3Btn("editserie","","+ Nouveau 3x3 Series",1)+'</div>';
  h+='<div class="comp-sec" style="margin:14px 0 8px">Classement général</div>';
  h+=cls.length?'<div id="f3-classement">'+cls.map(function(c){ return '<div style="font-size:14px;font-weight:900;color:var(--txt);margin:10px 0 6px"><span>'+c.titre+'</span></div>'+'<div style="overflow-x:auto;background:var(--card);border:1px solid var(--bdr);border-radius:16px"><table style="width:100%;border-collapse:collapse;font-size:13px;color:var(--txt);font-variant-numeric:tabular-nums"><thead><tr style="font-size:10.5px;text-transform:uppercase;letter-spacing:.5px;color:var(--mut)"><th style="padding:10px 6px 8px 12px;text-align:left">#</th><th style="padding:10px 6px 8px;text-align:left">Équipe</th>'+s.stops.map(function(x,i){ return '<th style="padding:10px 6px 8px" title="'+authEsc(x.nom)+'">S'+(i+1)+'</th>'; }).join("")+'<th style="padding:10px 12px 8px 6px;text-align:right">Pts</th></tr></thead><tbody>'+
    c.l.map(function(x){ var m={1:"#D9A21B",2:"#8A91A6",3:"#A0613A"}[x.rang]; return '<tr data-f3="fiche" data-id="'+authEsc(s.id)+'" data-v="'+authEsc(x.id)+'" style="cursor:pointer;border-top:1px solid var(--bdr)"><td style="padding:10px 6px 10px 12px"><span style="display:inline-flex;width:24px;height:24px;border-radius:50%;align-items:center;justify-content:center;font-weight:900;font-size:12px;'+(m&&x.total?'background:'+m+';color:#fff':'color:var(--mut)')+'">'+x.rang+'</span></td><td style="padding:10px 6px;font-weight:800" data-notr>'+authEsc(x.nom)+'</td>'+x.detail.map(function(d){ return '<td style="padding:10px 6px;text-align:center;color:'+(d.etat==="joue"?"var(--txt)":"var(--mut)")+'">'+(d.etat==="joue"?d.pts:d.etat==="manque"?(d.pts||'<span title="Absente">abs</span>'):d.etat==="avant"?"-":"")+'</td>'; }).join("")+'<td style="padding:10px 12px 10px 6px;text-align:right;font-size:17px;font-weight:900">'+x.total+'</td></tr>'; }).join("")+'</tbody></table></div>'; }).join("")+'</div>':'<div class="comp-vide" style="margin:0">Aucune équipe inscrite.</div>';
  cls.forEach(function(c){ var m=serieMarqueurs(s,c.g); if(m.length) h+='<div class="comp-sec" style="margin:14px 0 8px"><span>Meilleurs marqueurs</span> · <span>'+c.titre+'</span></div>'+serieMarqueursHtml(m); });
  // La relance ne porte que sur le prochain stop à jouer.
  var proch=s.stops.filter(function(x){ var d=serieStopDate(x,ev); return !R[x.id]&&(!d||d>=gmJourIso()); })[0];
  h+='<div class="comp-sec" style="margin:18px 0 8px">Stops</div>'+s.stops.map(function(x){
    var e=ev.filter(function(z){ return z.id===x.eventId; })[0], d=serieStopDate(x,ev), fait=!!R[x.id], passe=d&&d<=gmJourIso();
    var g=fait?cls.map(function(c){ var w=c.l.filter(function(q){ return q.detail.some(function(z){ return z.stop===x.id&&z.place===1; }); })[0]; return w?w.nom+(c.g?" ("+c.g+")":""):""; }).filter(Boolean).join(" · "):"";
    return f3Carte('<div style="display:flex;gap:12px;align-items:center">'+f3DateBloc(d)+'<div style="flex:1;min-width:0"><div style="font-size:15px;font-weight:900;color:var(--txt)" data-notr>'+authEsc(x.nom)+(x.id===serieFinaleId(s)?' 🏆':'')+'</div><div style="font-size:12px;color:var(--mut);margin-top:2px"><span>'+(d?authEsc(f3DateTxt(d)):"Date à fixer")+'</span>'+(x.id===serieFinaleId(s)?' · <b>Finale à '+serieFinaleNb(s)+'</b>':'')+(e&&e.lieu?' · <span data-notr>'+authEsc(e.lieu)+'</span>':'')+'</div>'+(g?'<div style="font-size:12.5px;font-weight:800;color:#b85407;margin-top:3px" data-notr>🏆 '+authEsc(g)+'</div>':'')+'</div></div>'+
      (staff?'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'+(e?(e.f3&&e.f3.auto?f3Btn("creerstop",s.id,"Préparer le tournoi",0,x.id):f3Btn("ouvrir",e.id,"Ouvrir le tournoi",fait||passe)):(fait?"":f3Btn("creerstop",s.id,"Créer le tournoi",0,x.id)))+(e&&x===proch&&Object.keys(R).length?f3Btn("relancer",s.id,"Relancer les équipes",1,x.id):"")+(e&&!(e.f3&&e.f3.auto)&&!fait&&(!d||d>=gmJourIso())?f3Btn("lien",e.id,"Lien d'inscription"):"")+(fait||passe||(e&&!(e.f3&&e.f3.auto))?f3Btn("valider",s.id,fait?"Corriger les résultats":"Valider les résultats",fait||!passe,x.id):"")+(fait?f3Btn("imageserie",s.id,"Image à partager",0,x.id):"")+'</div>':''));
  }).join("");
  return h;
}
function f3HtmlEquipes(staff){
  var l=getEquipes3().slice().sort(function(a,b){ return String(a.nom).localeCompare(String(b.nom)); });
  var h=staff?'<div style="display:flex;gap:8px;margin-bottom:14px">'+f3Btn("equipe","","+ Équipe 3x3")+'</div>':"";
  h+=l.length?l.map(function(q){ return f3Carte('<div style="display:flex;align-items:center;gap:10px"><div style="flex:1;min-width:0"><div style="font-size:16px;font-weight:900;color:var(--txt)" data-notr>'+authEsc(q.nom)+'</div><div style="font-size:12px;color:var(--mut)">'+(q.genre?'<span>'+(q.genre==="F"?"Filles":"Garçons")+'</span> · ':'')+(q.niveau?'<b data-notr>'+authEsc(q.niveau)+'</b> · ':'')+(q.joueurs||[]).length+' joueurs</div></div>'+(staff?f3Btn("equipe",q.id,"Modifier",1):"")+'</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:10px" data-notr>'+(q.joueurs||[]).map(function(id){ return '<span style="font-size:12.5px;font-weight:700;padding:6px 11px;border-radius:20px;background:var(--bdr);color:var(--txt2)">'+authEsc(f3NomJoueur(id))+'</span>'; }).join("")+'</div>'); }).join("")
    :gmVide({icone:"equipe",titre:"Aucune équipe 3x3",texte:"Une équipe garde 4 à 7 joueurs pour la saison. À chaque tournoi, vous en convoquez 4.",bouton:staff?{label:"Créer une équipe",action:"f3EquipeEditer('')"}:null});
  var old=typeof getPoleData==="function"?getPoleData("3x3").filter(function(x){ return x.type==="equipe"; }):[];
  if(old.length&&staff) h+='<div class="comp-sec" style="margin:18px 0 8px">Anciennes équipes notées à la main</div>'+old.map(function(x){ return '<div style="font-size:13px;color:var(--txt2);padding:6px 0" data-notr>'+authEsc(x.nom||"")+'</div>'; }).join("");
  return h;
}
function f3HtmlResultats(staff,evs,auj){
  var l=evs.filter(function(e){ return e.date<auj||((e.f3.podium||[]).length)||e.f3.place; }).sort(function(a,b){ return b.date.localeCompare(a.date); }).slice(0,60);
  if(!l.length) return gmVide({icone:"loupe",titre:"Pas encore de résultats",texte:"Les podiums des tournois 3x3 terminés apparaissent ici."});
  return l.map(function(e){
    var f=e.f3, p=f.podium||[];
    return f3Carte('<div style="display:flex;gap:12px;align-items:flex-start">'+f3DateBloc(e.date)+'<div style="flex:1;min-width:0"><div>'+f3Pastille(e)+'</div><div style="font-size:15px;font-weight:900;color:var(--txt);margin-top:5px;overflow-wrap:anywhere" data-notr>'+authEsc(e.titre)+'</div>'+
      (f.role==="organise"?(p.length?p.map(function(k){ return '<div style="margin-top:8px"><div style="font-size:11px;font-weight:800;color:var(--mut);text-transform:uppercase" data-notr>'+authEsc(k.cat)+'</div>'+k.l.slice(0,4).map(function(x){ return '<div style="font-size:'+(x.rang===1?15:13)+'px;font-weight:'+(x.rang===1?900:700)+';color:var(--txt);margin-top:2px" data-notr>'+({1:"🥇",2:"🥈",3:"🥉"}[x.rang]||x.rang+".")+' '+authEsc(x.nom)+'</div>'; }).join("")+'</div>'; }).join(""):'<div style="font-size:12.5px;color:var(--mut);margin-top:4px">Podium pas encore connu.</div>')
        :'<div style="font-size:14px;font-weight:800;color:var(--txt);margin-top:4px">'+(f.place?'<span data-notr>'+authEsc(f.place)+'</span>':'<span style="color:var(--mut);font-weight:600;font-size:12.5px">Résultat à noter</span>')+'</div>')+'</div></div>'+
      (staff?'<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">'+(f.role==="organise"?f3Btn("ouvrir",e.id,"Ouvrir le tournoi",1)+(f.serie&&serieDe(f.serie)?f3Btn("valider",f.serie,"Points 3x3 Series",1,f.stop):""):f3Btn("place",e.id,f.place?"Modifier le résultat":"Noter notre résultat",1))+'</div>':''));
  }).join("");
}
// Le staff complète les podiums des tournois du club (visibles ensuite par tous). Une seule fois par ouverture et par tournoi.
var F3_VUS={};
function f3CompleterPodiums(evs,auj){
  if(typeof trnListerCodes!=="function"||(typeof isLimite==="function"&&isLimite())) return;
  var l=evs.filter(function(e){ return e.f3.role==="organise"&&e.date<=auj&&!(e.f3.podium||[]).length&&((e.trn&&e.trn.matchs)||[]).length&&!F3_VUS[e.id]; }).slice(0,5); if(!l.length) return;
  l.forEach(function(e){ F3_VUS[e.id]=1; });
  Promise.all(l.map(function(e){ return f3Resultats(e.id).then(function(r){ return !!r&&f3GarderPodium(e.id,r); }).catch(function(){ return false; }); })).then(function(x){ if(x.some(Boolean)) f3RafraichirSiVisible(); });
}
function f3Clic(ev){
  var b=ev.target.closest("[data-f3]"); if(!b) return; var id=b.dataset.id||"", v=b.dataset.v||"";
  switch(b.dataset.f3){
    case "onglet": F3_ETAT.tab=v; f3Rendre(); break;
    case "serie": F3_ETAT.serie=id; f3Rendre(); break;
    case "organiser": f3Organiser(); break;
    case "participer": f3Participer(); break;
    case "chercher": f3Chercher(); break;
    case "creerstop": f3Organiser({serie:id,id:v}); break;
    case "ouvrir": trnOuvrir(id); break;
    case "lien": if(!f3Verrou()) trnLienInscription(id); break;
    case "convoquer": f3Convoquer(id); break;
    case "modifier": var e=getEvents().filter(function(x){ return x.id===id; })[0]; if(e&&e.f3&&e.f3.role==="participe") f3Participer(id); else editEventDateTime(id); break;
    case "supprimer": deleteEvent(id); break;
    case "affiche": if(!f3Verrou()) evtAffiche("serie:"+id); break;
    case "equserie": f3SerieEquipes(id); break;
    case "pageserie": if(!f3Verrou()) seriePagePartager(); break;
    case "imageserie": serieImage(id,v); break;
    case "fiche": serieFicheClub(id,v); break;
    case "relancer": if(!f3Verrou()) serieRelancer(id,v); break;
    case "editserie": f3SerieEditer(id); break;
    case "valider": f3ValiderStop(id,v); break;
    case "equipe": f3EquipeEditer(id); break;
    case "place": f3Place(id); break;
  }
}
