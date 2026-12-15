/* ===== 12d-planning-reglages.js — Réglages du planning du club (bouton « Réglages » du Planning) =====
   Réglages du club (dirigeant, clubs/{id}.planReglages) :
   1. Pause pendant les vacances : pas d'entraînement pendant les vacances scolaires (zone A/B/C, données
      de js/14q-tirage-table.js) ni les jours fériés. Appliqué aux créneaux créés ensuite (saveCreneau) ;
      un bouton annule ceux déjà créés.
   2. Rendez-vous avant le match : minutes avant le coup d'envoi à domicile / à l'extérieur, et par
      catégorie d'équipe. Lu par rdvTimeFor (js/14-evenements.js) → convocation, rappels, covoiturage.
   3. Salle fermée sur une période : les événements de la salle sur ces dates sont annulés d'un coup et
      chaque équipe concernée est prévenue dans son canal ; les créneaux créés ensuite sautent ces dates.
   Réglage de l'appareil (chaque personne, localStorage gm_plan_defaut) :
   4. Vue par défaut : liste ou calendrier à l'ouverture, et masquer les événements passés.
   Rien n'est envoyé par e-mail. */

function planReg(){
  var r=(window.CURRENT_CLUB&&window.CURRENT_CLUB.planReglages)||{}, rdv=r.rdv||{};
  var n=function(v,d){ v=parseInt(v,10); return isNaN(v)?d:Math.max(0,Math.min(180,v)); };
  var cats={}; Object.keys(rdv.cats||{}).forEach(function(k){ var v=parseInt(rdv.cats[k],10); if(!isNaN(v)) cats[k]=Math.max(0,Math.min(180,v)); });
  return {
    vacances:!!r.vacances, zone:/^[ABC]$/.test(r.zone||"")?r.zone:((typeof tirPrefs==="function"&&tirPrefs().zone)||"A"),
    rdv:{dom:n(rdv.dom,null), ext:n(rdv.ext,null), cats:cats},
    fermetures:(r.fermetures||[]).filter(function(f){ return f&&f.lieu&&f.du&&f.au; }).slice(0,40)
  };
}
function planRegSauver(maj){
  var r=Object.assign({},(window.CURRENT_CLUB&&window.CURRENT_CLUB.planReglages)||{},maj);
  if(window.CURRENT_CLUB) window.CURRENT_CLUB.planReglages=r;
  if(window.GM_DEMO||!window.fbUpdateDoc||!window.CURRENT_CLUB_ID) return Promise.resolve();
  return window.fbUpdateDoc(window.fbDoc(window.fbDb,"clubs",window.CURRENT_CLUB_ID),{planReglages:r});
}

// ── Jours fériés (France métropolitaine) ───────────────────────────────
function planPaques(y){
  var a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),
      h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),
      mo=Math.floor((h+l-7*m+114)/31),j=((h+l-7*m+114)%31)+1;
  return new Date(Date.UTC(y,mo-1,j));
}
function planFeries(y){
  var p=planPaques(y), iso=function(d){ return d.toISOString().slice(0,10); }, plus=function(n){ return iso(new Date(p.getTime()+n*86400000)); };
  var o={}; o[y+"-01-01"]="Jour de l'an"; o[plus(1)]="Lundi de Pâques"; o[y+"-05-01"]="1er mai"; o[y+"-05-08"]="8 mai";
  o[plus(39)]="Ascension"; o[plus(50)]="Lundi de Pentecôte"; o[y+"-07-14"]="14 juillet"; o[y+"-08-15"]="15 août";
  o[y+"-11-01"]="Toussaint"; o[y+"-11-11"]="11 novembre"; o[y+"-12-25"]="Noël";
  return o;
}
// Raison pour laquelle il n'y a pas d'entraînement ce jour-là (vacances / férié), ou "".
function planJourOff(iso, reg){
  reg=reg||planReg(); if(!reg.vacances) return "";
  var f=planFeries(parseInt(String(iso).slice(0,4),10))[iso]; if(f) return "Férié ("+f+")";
  var v=(typeof tirVacances==="function")?tirVacances(iso,reg.zone):"";
  return v?"Vacances ("+v+")":"";
}
function planMemeLieu(a,b){ var n=function(s){ return String(s||"").toLowerCase().replace(/\s+/g," ").trim(); }; return !!n(a)&&n(a)===n(b); }
// Fermeture de salle qui couvre cet événement (lieu + date), ou null.
function planFermetureDe(iso, lieu, reg){
  reg=reg||planReg();
  return reg.fermetures.filter(function(f){ return iso>=f.du&&iso<=f.au&&planMemeLieu(lieu,f.lieu); })[0]||null;
}
// Une date de créneau à sauter : vacances / férié (entraînements seulement) ou salle fermée.
function planSauterCreneau(iso, type, lieu){
  var reg=planReg();
  if(type==="entrainement"){ var o=planJourOff(iso,reg); if(o) return o; }
  var f=planFermetureDe(iso,lieu,reg); return f?("Salle fermée"+(f.motif?" ("+f.motif+")":"")):"";
}

// ── Rendez-vous avant le match ─────────────────────────────────────────
// Catégorie de l'équipe d'un événement (« U11 » pour « U11M-1 »), d'après les équipes du club.
function planCatEvent(e){
  var t=String((e&&e.equipe)||"").toUpperCase();
  var team=(typeof getTeams==="function"?getTeams():[]).filter(function(x){ return x.name&&t.indexOf(String(x.name).toUpperCase())>=0; })[0];
  var c=(team&&(team.cat||team.categorie))||"";
  if(!c){ var m=t.match(/\bU\s?(\d{1,2})/); if(m) c="U"+m[1]; }
  return String(c).trim();
}
// Minutes avant le match réglées par le club (null = pas de réglage : on garde celui de l'appareil).
function planRdvMinutes(e){
  var reg=planReg(), c=planCatEvent(e);
  if(c&&reg.rdv.cats[c]!=null) return reg.rdv.cats[c];
  var dom=/domicile/i.test((e&&e.lieu)||"");
  var v=dom?reg.rdv.dom:reg.rdv.ext;
  return v==null?null:v;
}
function planCatsClub(){
  var vus={}, out=[];
  (typeof getTeams==="function"?getTeams():[]).forEach(function(t){ var c=String(t.cat||t.categorie||"").trim(); if(!c){ var m=String(t.name||"").toUpperCase().match(/\bU\s?(\d{1,2})/); if(m) c="U"+m[1]; } if(c&&!vus[c]){ vus[c]=1; out.push(c); } });
  return out.sort(function(a,b){ return (parseInt(a.replace(/\D/g,""),10)||99)-(parseInt(b.replace(/\D/g,""),10)||99)||a.localeCompare(b); });
}

// ── Vue par défaut (appareil) ──────────────────────────────────────────
function planDefaut(){ try{ var d=JSON.parse(localStorage.getItem("gm_plan_defaut")||"null")||{}; return {vue:d.vue==="calendrier"?"calendrier":"liste",passes:d.passes===false?false:true}; }catch(e){ return {vue:"liste",passes:true}; } }
function planDefautSauver(d){ try{ localStorage.setItem("gm_plan_defaut",JSON.stringify(d)); }catch(e){} }
// Événements passés masqués (réglage) : on garde ceux d'aujourd'hui et ceux qui durent encore.
function planMasquerPasses(events){
  if(planDefaut().passes) return events;
  var a=(typeof planAujourdhui==="function")?planAujourdhui():new Date().toISOString().slice(0,10);
  return events.filter(function(e){ return (e.dateFin||e.date)>=a||e.id===window.__planVoir; });
}
var PLAN_VUE_APPLIQUEE=false;
// À la première ouverture du planning : la vue choisie (liste / calendrier).
function planAppliquerVueDefaut(){
  if(PLAN_VUE_APPLIQUEE) return; PLAN_VUE_APPLIQUEE=true;
  if(planDefaut().vue==="calendrier"&&typeof planViewMode!=="undefined"&&planViewMode==="list"&&typeof togglePlanningView==="function") togglePlanningView();
}

// ── Annuler des événements et prévenir les équipes ─────────────────────
function planAnnuler(liste, motif, prevenir){
  if(!liste.length) return;
  var ids={}; liste.forEach(function(e){ ids[e.id]=1; });
  var events=getEvents();
  events.forEach(function(e){ if(ids[e.id]){ e.cancelled=true; e.annuleMotif=String(motif||"").slice(0,80); } });
  saveEvents(events);
  if(typeof buildPlanning==="function") buildPlanning();
  if(!prevenir||!window.fbReady||window.GM_DEMO||typeof findChannelForTeamText!=="function") return;
  var parCanal={};
  liste.forEach(function(e){ var ch=findChannelForTeamText(e.equipe); (parCanal[ch]=parCanal[ch]||[]).push(e); });
  Object.keys(parCanal).forEach(function(ch){
    var l=parCanal[ch].sort(function(a,b){ return a.date>b.date?1:-1; });
    var lignes=l.slice(0,12).map(function(e){ return "• "+(typeof plJourCourt==="function"?plJourCourt(e.date):e.date)+(e.heure?" "+e.heure:"")+" : "+e.titre; });
    if(l.length>12) lignes.push("… et "+(l.length-12)+" autre"+(l.length-12>1?"s":""));
    window.fbAddDoc(window.fbCollection(window.fbDb,"channels",ch,"messages"),{
      text:"Annulé : "+motif+"\n"+lignes.join("\n"), pseudo:clubPseudo(""), ts:window.fbServerTimestamp(), likeUsers:[], heartUsers:[]
    }).catch(function(){});
  });
}

// ── Écran des réglages ─────────────────────────────────────────────────
function planReglagesOuvrir(){
  var roles=(window.ASMB_USER&&window.ASMB_USER.roles)||[], dir=roles.indexOf("dirigeant")>=0||!!window.GM_DEMO;
  var s=gmSheet("Réglages du planning"), b=s.body, reg=planReg(), def=planDefaut();
  if(typeof tirVacancesCharger==="function"&&typeof tirSaisonDe==="function"){ var auj=new Date().toISOString().slice(0,10); tirVacancesCharger(tirSaisonDe(auj),reg.zone); }
  function titre(t,sous){ var d=document.createElement("div"); d.style.cssText="margin:16px 0 6px"; d.innerHTML='<div style="font-size:13px;font-weight:900;color:var(--txt)">'+authEsc(t)+'</div>'+(sous?'<div style="font-size:11.5px;color:var(--mut);margin-top:2px;line-height:1.45">'+authEsc(sous)+'</div>':''); b.appendChild(d); }
  function coche(txt,val,parent){ var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;font-size:13px;font-weight:700;color:var(--txt);margin:6px 0;cursor:pointer"; var x=document.createElement("input"); x.type="checkbox"; x.checked=!!val; x.style.cssText="width:18px;height:18px;accent-color:var(--dkg);flex-shrink:0"; l.appendChild(x); l.appendChild(document.createTextNode(txt)); (parent||b).appendChild(l); return x; }
  function nombre(val,ph){ var i=document.createElement("input"); i.type="number"; i.className="form-input"; i.min="0"; i.max="180"; i.value=val==null?"":val; i.placeholder=ph||""; return i; }
  function champ(lab,el,parent){ var g=document.createElement("div"); g.className="form-group"; g.style.margin="0"; var l=document.createElement("label"); l.className="form-label"; l.textContent=lab; g.appendChild(l); g.appendChild(el); (parent||b).appendChild(g); return g; }
  function grille(){ var g=document.createElement("div"); g.style.cssText="display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:8px"; b.appendChild(g); return g; }

  // 4. Vue par défaut (tout le monde)
  titre("Vue à l'ouverture","Sur cet appareil.");
  var gv=document.createElement("div"); gv.style.cssText="display:flex;gap:6px"; b.appendChild(gv);
  var vue=def.vue;
  function peindreVue(){ gv.innerHTML=""; [["liste","Liste"],["calendrier","Calendrier"]].forEach(function(o){ var on=vue===o[0], x=document.createElement("button"); x.type="button"; x.textContent=o[1]; x.style.cssText="flex:1;padding:9px;border-radius:20px;font-size:12.5px;font-weight:800;cursor:pointer;border:1.5px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)"); x.addEventListener("click",function(){ vue=o[0]; peindreVue(); }); gv.appendChild(x); }); }
  peindreVue();
  var cbPasses=coche("Masquer les événements passés",!def.passes);

  var cbV, selZ, rdvDom, rdvExt, rdvCats={};
  if(dir){
    // 1. Vacances
    titre("Vacances et jours fériés","Pour tout le club.");
    cbV=coche("Pas d'entraînement pendant les vacances scolaires et les jours fériés",reg.vacances);
    selZ=document.createElement("select"); selZ.className="form-input";
    ["A","B","C"].forEach(function(z){ var o=document.createElement("option"); o.value=z; o.textContent="Zone "+z+(z==="A"?" (Lyon, Saint-Étienne…)":""); selZ.appendChild(o); });
    selZ.value=reg.zone; champ("Zone des vacances scolaires",selZ);
    var bApp=gmBtn("Annuler les entraînements déjà prévus pendant les vacances","soft",function(){
      var r2=Object.assign({},planReg(),{vacances:true,zone:selZ.value}), a=new Date().toISOString().slice(0,10);
      var l=getEvents().filter(function(e){ return e.type==="entrainement"&&!e.cancelled&&e.date>=a&&planJourOff(e.date,r2); });
      if(!l.length) return askAlert("Aucun entraînement prévu pendant les vacances ou un jour férié.");
      askConfirm(l.length+" entraînement"+(l.length>1?"s seront annulés":" sera annulé")+" (vacances et jours fériés). Ils restent visibles, barrés « annulé ».",{title:"Annuler ces entraînements ?",confirmText:"Annuler",danger:true}).then(function(ok){
        if(!ok) return; planAnnuler(l,"pas d'entraînement pendant les vacances / jour férié",false); showToast(l.length+" entraînement"+(l.length>1?"s annulés":" annulé"));
      });
    });
    bApp.style.marginTop="8px"; b.appendChild(bApp);

    // 2. Rendez-vous avant le match
    titre("Rendez-vous avant le match","Minutes avant le coup d'envoi, affichées sur la convocation et les rappels. Vide = pas de réglage du club.");
    var g2=grille(); rdvDom=nombre(reg.rdv.dom,"45"); rdvExt=nombre(reg.rdv.ext,"60");
    champ("À domicile",rdvDom,g2); champ("À l'extérieur",rdvExt,g2);
    var cats=planCatsClub();
    if(cats.length){
      var st=document.createElement("div"); st.style.cssText="font-size:11.5px;color:var(--mut);margin:10px 0 4px"; st.textContent="Par catégorie (remplace le réglage domicile / extérieur) :"; b.appendChild(st);
      var g3=grille(); cats.forEach(function(c){ rdvCats[c]=nombre(reg.rdv.cats[c],""); champ(c,rdvCats[c],g3); });
    }

    // 3. Salle fermée
    titre("Salle fermée","Travaux, élections… Les événements de la salle sur ces dates sont annulés et chaque équipe est prévenue dans son canal.");
    var lf=document.createElement("div"); b.appendChild(lf);
    function peindreFerm(){
      lf.innerHTML="";
      planReg().fermetures.forEach(function(f,i){
        var r=document.createElement("div"); r.style.cssText="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--bdr)";
        r.innerHTML='<div style="flex:1;min-width:0"><div style="font-size:13px;font-weight:800;color:var(--txt)" data-notr>'+authEsc(f.lieu)+'</div><div style="font-size:11.5px;color:var(--mut)">'+authEsc((typeof plJourCourt==="function"?plJourCourt(f.du):f.du)+" → "+(typeof plJourCourt==="function"?plJourCourt(f.au):f.au))+(f.motif?' · <span data-notr>'+authEsc(f.motif)+'</span>':'')+'</div></div>';
        var x=gmBtn("Retirer","ghost",function(){ var l=planReg().fermetures.slice(); l.splice(i,1); planRegSauver({fermetures:l}).then(peindreFerm).catch(function(){ askAlert("Enregistrement impossible (connexion ?)."); }); });
        x.style.flex="0 0 auto"; r.appendChild(x); lf.appendChild(r);
      });
    }
    peindreFerm();
    var lieux={}; getEvents().forEach(function(e){ var l=String(e.lieu||"").trim(); if(l&&!/^ext/i.test(l)) lieux[l]=(lieux[l]||0)+1; });
    var selL=document.createElement("input"); selL.className="form-input"; selL.setAttribute("list","plan-lieux"); selL.maxLength=80; selL.placeholder="Nom de la salle";
    var dl=document.createElement("datalist"); dl.id="plan-lieux"; Object.keys(lieux).sort(function(a,b){ return lieux[b]-lieux[a]; }).slice(0,30).forEach(function(l){ var o=document.createElement("option"); o.value=l; dl.appendChild(o); });
    b.appendChild(dl); champ("Salle",selL);
    var g4=grille(), du=document.createElement("input"), au=document.createElement("input"), mo=document.createElement("input");
    du.type="date"; au.type="date"; du.className=au.className=mo.className="form-input"; mo.maxLength=60; mo.placeholder="Travaux";
    champ("Du",du,g4); champ("Au",au,g4); champ("Motif (facultatif)",mo);
    var bF=gmBtn("Fermer la salle sur ces dates","soft",function(){
      var lieu=String(selL.value||"").trim().slice(0,80);
      if(!lieu||!du.value||!au.value) return askAlert("Indiquez la salle et les dates.");
      if(au.value<du.value) return askAlert("La date de fin doit être après la date de début.");
      var f={lieu:lieu,du:du.value,au:au.value,motif:String(mo.value||"").trim().slice(0,60)};
      var l=getEvents().filter(function(e){ return !e.cancelled&&e.date>=f.du&&e.date<=f.au&&planMemeLieu(e.lieu,f.lieu); });
      var nbM=l.filter(function(e){ return e.type==="match"; }).length;
      askConfirm((l.length?l.length+" événement"+(l.length>1?"s":"")+" dans cette salle sur ces dates"+(nbM?" (dont "+nbM+" match"+(nbM>1?"s":"")+" : pensez à prévenir l'adversaire et le comité)":"")+" "+(l.length>1?"seront annulés":"sera annulé")+" et les équipes prévenues dans leur canal.":"Aucun événement prévu dans cette salle sur ces dates.")+" Les créneaux créés ensuite sauteront ces dates.",{title:"Fermer « "+lieu+" » ?",confirmText:"Fermer la salle",danger:!!l.length}).then(function(ok){
        if(!ok) return;
        planRegSauver({fermetures:planReg().fermetures.concat([f])}).then(function(){
          planAnnuler(l,"salle « "+lieu+" » fermée"+(f.motif?" ("+f.motif+")":""),true);
          selL.value=""; du.value=""; au.value=""; mo.value=""; peindreFerm();
          showToast(l.length?l.length+" événement"+(l.length>1?"s annulés":" annulé"):"Fermeture enregistrée");
        }).catch(function(){ askAlert("Enregistrement impossible (connexion ?)."); });
      });
    });
    bF.style.marginTop="8px"; b.appendChild(bF);
  }

  var row=gmRow(b); row.style.marginTop="18px";
  row.appendChild(gmBtn("Enregistrer","primary",function(){
    planDefautSauver({vue:vue,passes:!cbPasses.checked});
    if(typeof planViewMode!=="undefined"&&((vue==="calendrier")!==(planViewMode==="calendar"))&&typeof togglePlanningView==="function") togglePlanningView();
    var fin=function(){ s.modal.remove(); if(typeof buildPlanning==="function") buildPlanning(); showToast("Réglages du planning enregistrés"); };
    if(!dir) return fin();
    var v=function(i){ var t=String(i.value).trim(); return t===""?null:Math.max(0,Math.min(180,parseInt(t,10)||0)); };
    var cs={}; Object.keys(rdvCats).forEach(function(c){ var x=v(rdvCats[c]); if(x!=null) cs[c]=x; });
    planRegSauver({vacances:cbV.checked,zone:selZ.value,rdv:{dom:v(rdvDom),ext:v(rdvExt),cats:cs}}).then(fin).catch(function(){ askAlert("Enregistrement impossible (connexion ?)."); });
  }));
}
