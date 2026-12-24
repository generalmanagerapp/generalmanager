/* ===== 17c-crm.js — Suivi des partenaires (relation client) =====
   Étapes, liste « À relancer » qui revient chaque année, journal des contacts, historique par saison et
   messages pré-remplis (jamais envoyés tout seuls). Tout vit dans la fiche sponsor (s.journal, s.saisons). */

var SP_ETAPES_EN_COURS=["prospect","contacte","interesse"];
var SP_CONTACT_TYPES={appel:"Appel",visite:"Visite",message:"Message",mail:"E-mail",autre:"Autre"};

function crmIso(d){ var p=function(n){ return (n<10?"0":"")+n; }; return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate()); }
function crmPlus(jour,jours,mois){
  var d=new Date(jour+"T12:00:00");
  if(mois) d.setMonth(d.getMonth()+mois);
  d.setDate(d.getDate()+(jours||0));
  return crmIso(d);
}
function crmDate(j){ return String(j||"").split("-").reverse().join("/"); }
function crmDernierContact(s){ return (s.journal||[]).reduce(function(m,c){ return c.d>m?c.d:m; },""); }

// Pourquoi relancer ce partenaire aujourd'hui ; "" s'il n'y a rien à faire.
function crmARelancer(s,jour){
  if(s.relance&&s.relance<=jour) return "relance";
  if((s.statut==="actif"||s.statut==="expire")&&s.dateFin&&s.dateFin<=crmPlus(jour,30)){
    var vu=crmDernierContact(s);
    if(!vu||vu<crmPlus(s.dateFin,-30)) return "fin";
  }
  return "";
}

// Historique par saison : la convention signée est gardée même après un renouvellement.
function crmSaisons(s){
  var l=(s.saisons||[]).slice();
  if(s.statut==="actif"){
    var saison=computeNaturalSeason(s.dateDebut?new Date(s.dateDebut+"T12:00:00"):new Date());
    var x={saison:saison,montant:s.montant||null,contreparties:s.contreparties||""};
    var i=l.findIndex(function(y){ return y.saison===saison; });
    if(i>=0) l[i]=x; else l.push(x);
  }
  return l.sort(function(a,b){ return a.saison<b.saison?1:-1; }).slice(0,30);
}
function crmRecu(paiements,saison){
  return paiements.reduce(function(t,p){
    return p.date&&computeNaturalSeason(new Date(p.date+"T12:00:00"))===saison?t+(Number(p.montant)||0):t;
  },0);
}
// À l'enregistrement de la fiche : on garde la saison précédente, puis la nouvelle ; un refus revient dans un an.
function crmPreparer(avant,data){
  var jour=crmIso(new Date());
  if(avant) data.saisons=crmSaisons(avant);
  data.saisons=crmSaisons(data);
  if(data.statut==="refuse"&&!data.relance) data.relance=crmPlus(jour,0,12);
  if(data.statut==="actif"&&(!avant||avant.statut!=="actif")&&data.relance&&data.relance<=jour) data.relance="";
  return data;
}

function crmMessage(s){
  var club=clubLabel("club"), nom=s.contactNom?" "+s.contactNom:"";
  if(s.statut==="actif"||s.statut==="expire")
    return "Bonjour"+nom+",\n\nMerci pour votre soutien à "+club+". Souhaitez-vous renouveler votre partenariat avec nous pour la saison à venir ?\n\nBien cordialement";
  return "Bonjour"+nom+",\n\nJe vous contacte de la part de "+club+" au sujet d'un partenariat. Auriez-vous un moment pour en parler ?\n\nBien cordialement";
}

function crmModifier(id,fn){
  var l=getSponsors(), s=l.find(function(x){ return x.id===id; });
  if(!s) return null;
  fn(s); saveSponsors(l); buildSponsors();
  return s;
}

// Bloc « Suivi » de la fiche (seulement sur un partenaire déjà enregistré).
function crmRemplir(id){
  var box=document.getElementById("sp-crm"); if(!box) return;
  var s=id&&getSponsors().find(function(x){ return x.id===id; });
  box.innerHTML=""; box.style.display=s?"block":"none";
  if(!s) return;
  var titre=function(t){ var d=document.createElement("div"); d.className="form-label"; d.style.margin="10px 0 6px"; d.textContent=t; box.appendChild(d); };
  var rangee=function(){ var d=document.createElement("div"); d.style.cssText="display:flex;gap:8px;flex-wrap:wrap"; box.appendChild(d); return d; };
  titre("Contacter");
  var r=rangee();
  if(s.contactTel){
    r.appendChild(gmBtn("WhatsApp","soft",function(){ gmWhatsApp(crmMessage(s),s.contactTel); }));
    r.appendChild(gmBtn("SMS","soft",function(){ window.location.href="sms:"+String(s.contactTel).replace(/[^\d+]/g,"")+"?&body="+encodeURIComponent(crmMessage(s)); }));
    r.appendChild(gmBtn("Appeler","soft",function(){ window.location.href="tel:"+String(s.contactTel).replace(/[^\d+]/g,""); }));
  }
  if(s.contactEmail) r.appendChild(gmBtn("E-mail","soft",function(){ window.location.href="mailto:"+encodeURIComponent(s.contactEmail).replace(/%40/g,"@")+"?subject="+encodeURIComponent("Partenariat "+clubLabel("club"))+"&body="+encodeURIComponent(crmMessage(s)); }));
  r.appendChild(gmBtn("+ Noter un contact","primary",function(){ crmNoter(id); }));

  if((s.journal||[]).length){
    titre("Journal des contacts");
    s.journal.slice().sort(function(a,b){ return a.d<b.d?1:-1; }).slice(0,10).forEach(function(c){
      var d=document.createElement("div"); d.style.cssText="padding:6px 0;border-bottom:1px solid var(--bdr);font-size:12px;color:var(--txt);overflow-wrap:anywhere";
      d.innerHTML='<b>'+authEsc(crmDate(c.d))+'</b> · <span>'+authEsc(SP_CONTACT_TYPES[c.type]||"")+'</span>'+(c.note?'<div data-notr style="color:var(--mut);white-space:pre-wrap">'+authEsc(c.note)+'</div>':'');
      box.appendChild(d);
    });
  }
  var saisons=crmSaisons(s);
  if(saisons.length){
    titre("Saison par saison");
    var paiements=sponsorPaiements(s.nom), compta=typeof hasModulePermission!=="function"||hasModulePermission("comptabilite");
    saisons.forEach(function(x){
      var recu=crmRecu(paiements,x.saison), du=Number(x.montant)||0, d=document.createElement("div");
      d.style.cssText="display:flex;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px solid var(--bdr);font-size:12px;color:var(--txt)";
      var etat=!compta?"":(du&&recu>=du?"Payé":(recu?"Payé en partie":"Pas encore payé"));
      d.innerHTML='<b>'+authEsc(x.saison)+'</b><span>'+(du?du.toFixed(0)+" €":"—")+'</span><span style="font-weight:700;color:'+(etat==="Payé"?"var(--grn)":"#E8670A")+'">'+authEsc(etat)+'</span>';
      box.appendChild(d);
    });
  }
}

function crmNoter(id){
  var s=getSponsors().find(function(x){ return x.id===id; }); if(!s) return;
  var f=gmSheet("Noter un contact"), jour=crmIso(new Date());
  var style="width:100%;box-sizing:border-box;padding:11px 12px;border-radius:12px;border:1.5px solid var(--bdr);background:var(--card);color:var(--txt);font:inherit;font-size:14px;margin-bottom:10px";
  var choix={"7":"Dans 1 semaine","14":"Dans 2 semaines","m1":"Dans 1 mois","m3":"Dans 3 mois","m12":"Dans 1 an","":"Pas de relance"};
  var defaut=SP_ETAPES_EN_COURS.indexOf(s.statut)>=0?"14":"m12";
  f.body.innerHTML='<select class="crm-type" style="'+style+'">'+Object.keys(SP_CONTACT_TYPES).map(function(k){ return '<option value="'+k+'">'+SP_CONTACT_TYPES[k]+'</option>'; }).join("")+'</select>'+
    '<textarea class="crm-note" rows="3" maxlength="500" placeholder="Compte rendu" style="'+style+'"></textarea>'+
    '<div class="form-label">Prochaine relance</div><select class="crm-suite" style="'+style+'">'+
    ["7","14","m1","m3","m12",""].map(function(k){ return '<option value="'+k+'"'+(k===defaut?" selected":"")+'>'+choix[k]+'</option>'; }).join("")+'</select>';
  var ok=gmBtn("Enregistrer","primary",function(){
    var v=f.body.querySelector(".crm-suite").value;
    var suite=!v?"":(v.charAt(0)==="m"?crmPlus(jour,0,+v.slice(1)):crmPlus(jour,+v));
    crmModifier(id,function(x){
      x.journal=(x.journal||[]).concat({d:jour,type:f.body.querySelector(".crm-type").value,note:f.body.querySelector(".crm-note").value.trim().slice(0,500)}).slice(-100);
      x.relance=suite;
      if(x.statut==="prospect") x.statut="contacte";
    });
    var a=getSponsors().find(function(x){ return x.id===id; });
    // La fiche reste ouverte : ses champs suivent, sinon « Enregistrer » remettrait les anciennes valeurs.
    if(a){ document.getElementById("sp-relance").value=a.relance||""; document.getElementById("sp-statut").value=a.statut; }
    f.modal.remove(); crmRemplir(id);
  });
  ok.style.width="100%"; f.body.appendChild(ok);
}
