/* ===== 15i-compta-sections.js — Équipe pro : sections et structures de la comptabilité =====
   Réglage du dirigeant : clubs/{id}.equipePro = {mode, equipes:[id d'équipe], societe:"nom"}
     mode "aucune"  : rien ne change (comptabilité unique, comme avant).
     mode "section" : une seule association, chaque ligne a une section : "pro", "club" (reste du club) ou "commun".
                      La section se déduit toute seule (licence d'un joueur d'une équipe pro, billet ou inscription
                      d'un événement de l'équipe pro, buvette d'un jour de match pro) ; le dirigeant peut la forcer
                      sur une ligne (l.section). Le classement suit le réglage : changer d'équipe pro reclasse.
     mode "societe" : l'équipe pro est dans une société à part (SASP, SAOS, EUSRL) : deux comptabilités.
                      "pro" = la société, le reste = l'association. La section est figée sur chaque ligne
                      (comptaFigerSections), les pièces de la société ont leur propre numérotation (préfixe S),
                      les reçus fiscaux (CERFA) restent réservés à l'association.
   Toutes les données restent dans la même collection « comptabilite » : les écritures automatiques
   (licences, buvette, billetterie, notes de frais...) ne changent pas. Seules les VUES filtrent
   (comptaDansVue) : liste, totaux, budget, bilan AG, comptes annuels, FEC, bilan PDF, exports, bilan de saison.
   Question posée au dirigeant une fois (carte sur l'accueil, js/03d) et réglable dans Paramètres › Mon club. */

var EQPRO_SECTIONS={pro:"Pro",club:"Reste du club",commun:"Commun"};

function equipeProCfg(){
  var c=(window.CURRENT_CLUB&&window.CURRENT_CLUB.equipePro)||null;
  if(!c||typeof c!=="object") return {mode:"aucune",equipes:[],societe:"",ffbb:[]};
  return {mode:(c.mode==="section"||c.mode==="societe")?c.mode:"aucune", equipes:Array.isArray(c.equipes)?c.equipes.map(String):[], societe:String(c.societe||""),
    ffbb:Array.isArray(c.ffbb)?c.ffbb.filter(function(x){ return x&&x.nom; }).map(function(x){ return {nom:String(x.nom),niveau:String(x.niveau||"")}; }):[]};
}
function equipeProMode(){ return equipeProCfg().mode; }
function equipeProActif(){ return equipeProMode()!=="aucune"; }
function equipeProNomSociete(){ return equipeProCfg().societe||"Société pro"; }
// Libellé d'une section selon le mode (en mode société : Association / nom de la société).
function eqproLibSection(s){
  if(equipeProMode()==="societe") return s==="pro"?equipeProNomSociete():"Association";
  return EQPRO_SECTIONS[s]||EQPRO_SECTIONS.club;
}

// ── Classement automatique d'une ligne ─────────────────────────────────
var EQPRO_IDX=null, EQPRO_IDX_T=0;
function eqproNorm(s){ return String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim(); }
// Une équipe (créée ou d'un événement) porte-t-elle le nom d'une équipe pro déclarée ? « LDLC ASVEL » = « ASVEL ».
function eqproNomPro(nom,liste){
  var a=" "+eqproNorm(nom)+" "; if(a.trim()==="") return false;
  return (liste||[]).some(function(f){ var b=" "+eqproNorm(f.nom)+" "; return b.trim()!==""&&(a.indexOf(b)>=0||b.indexOf(a)>=0); });
}
function eqproIndex(){
  if(EQPRO_IDX&&Date.now()-EQPRO_IDX_T<3000) return EQPRO_IDX;
  var cfg=equipeProCfg(), teams=(typeof getTeams==="function")?getTeams():[];
  var pro=teams.filter(function(t){ return cfg.equipes.indexOf(String(t.id))>=0||eqproNomPro(t.name,cfg.ffbb); });
  var noms={}, membres={};
  cfg.ffbb.forEach(function(f){ noms[eqproNorm(f.nom)]=1; });
  pro.forEach(function(t){ noms[eqproNorm(t.name)]=1; (t.members||[]).forEach(function(m){ membres[String(m)]=1; }); });
  // Joueurs des équipes pro, retrouvés par leur nom (une licence ne porte pas l'identifiant du joueur).
  var nomsJoueurs={};
  ((typeof getPlayers==="function")?getPlayers():[]).forEach(function(p){ if(membres[String(p.id)]) nomsJoueurs[eqproNorm((p.prenom||"")+" "+(p.nom||""))]=1; });
  var licPro={};
  ((typeof getLicences==="function")?getLicences():[]).forEach(function(l){ var f=l.fiche||{}; if(nomsJoueurs[eqproNorm((f.prenom||"")+" "+(f.nom||""))]) licPro[String(l.code)]=1; });
  var evtPro={}, joursPro={};
  ((typeof getEvents==="function")?getEvents():[]).forEach(function(e){
    var eq=eqproNorm(e.equipe);
    if(eq&&(noms[eq]||eqproNomPro(e.equipe,cfg.ffbb))){ evtPro[String(e.id)]=1; if(e.type==="match"&&e.date&&!e.cancelled) joursPro[e.date]=1; }
  });
  EQPRO_IDX={licPro:licPro,evtPro:evtPro,joursPro:joursPro};
  EQPRO_IDX_T=Date.now();
  return EQPRO_IDX;
}
function eqproReinit(){ EQPRO_IDX=null; }
function comptaSectionAuto(l){
  if(!l||!equipeProActif()) return "club";
  var x=eqproIndex(), ref=String(l.reference||""), m;
  if(l.licCode&&x.licPro[String(l.licCode)]) return "pro";
  m=ref.match(/^Licence (?:offerte )?([^\s·]+)/);
  if(m&&x.licPro[m[1]]) return "pro";
  if(l.eventId&&x.evtPro[String(l.eventId)]) return "pro";
  m=ref.match(/^Tournoi équipe (.+)-[^-]+$/);
  if(m&&x.evtPro[m[1]]) return "pro";
  // Buvette d'un jour de match de l'équipe pro.
  if((l.compte==="Caisse buvette"||/^Buvette/i.test(ref)||l.viaCode)&&l.date&&x.joursPro[l.date]) return "pro";
  return "club";
}
// Section d'une ligne : celle choisie à la main (ou figée en mode société), sinon la section déduite.
function comptaSectionDe(l){
  if(!l||!equipeProActif()) return "club";
  var s=l.section;
  if(equipeProMode()==="societe") return s==="pro"?"pro":(s?"club":comptaSectionAuto(l));
  return (s==="pro"||s==="club"||s==="commun")?s:comptaSectionAuto(l);
}
// Mode société : chaque ligne reçoit sa structure une fois pour toutes (deux entités juridiques, une ligne ne glisse
// pas de l'une à l'autre si on change d'équipe pro). Rend le nombre de lignes modifiées.
function comptaFigerSections(lines){
  if(equipeProMode()!=="societe"||!lines) return 0;
  var n=0;
  lines.forEach(function(l){ if(l&&l.section!=="pro"&&l.section!=="club"){ l.section=comptaSectionAuto(l); n++; } });
  return n;
}

// ── Vue de la comptabilité ──────────────────────────────────────────────
// mode section : "tout" | "pro" | "club" | "commun" ; mode société : "club" (association) | "pro" (société).
function eqproVueCle(){ return "gm_compta_vue_"+(window.CURRENT_CLUB_ID||""); }
function comptaVue(){
  var mode=equipeProMode(); if(mode==="aucune") return "tout";
  var v=""; try{ v=sessionStorage.getItem(eqproVueCle())||""; }catch(e){}
  if(mode==="societe") return v==="pro"?"pro":"club";
  return (v==="pro"||v==="club"||v==="commun")?v:"tout";
}
function comptaChoisirVue(v){
  try{ sessionStorage.setItem(eqproVueCle(),v); }catch(e){}
  if(typeof buildComptabilite==="function") buildComptabilite();
}
function comptaDansVue(l){
  var v=comptaVue(); if(v==="tout") return true;
  var s=comptaSectionDe(l);
  if(equipeProMode()==="societe") return v==="pro"?s==="pro":s!=="pro";
  return s===v;
}
function comptaVueLignes(lines){ return equipeProActif()?(lines||[]).filter(comptaDansVue):(lines||[]); }
// Documents légaux (bilan, FEC) : coupés seulement entre deux structures (mode société), jamais par section analytique.
function comptaVueLegale(lines){ return equipeProMode()==="societe"?(lines||[]).filter(comptaDansVue):(lines||[]); }
// En-tête des PDF de compta : nom de la structure affichée (société pro ou club), + la section en mode section.
function comptaTitreStructure(){
  var base=(typeof clubTitle==="function"?clubTitle():"")||"Association";
  var v=comptaVue(); if(v==="tout") return base;
  if(equipeProMode()==="societe") return v==="pro"?equipeProNomSociete():base;
  return base+" - section "+eqproLibSection(v);
}
// Nom de la vue pour les titres de PDF et d'export (vide hors équipe pro ou vue « tout »).
function comptaVueTitre(){
  var v=comptaVue(); if(v==="tout") return "";
  return eqproLibSection(v);
}

// Barre en haut de la comptabilité : boutons de vue + total par section (mode section).
function comptaVueBarre(fEl, toutes){
  var mode=equipeProMode(); if(mode==="aucune"||!fEl) return;
  var v=comptaVue(), box=document.createElement("div");
  box.style.cssText="flex:1 1 100%;display:flex;flex-wrap:wrap;gap:6px;align-items:center";
  var choix=mode==="societe"?[["club","Association"],["pro",equipeProNomSociete()]]:[["tout","Tout"],["pro","Pro"],["club","Reste du club"],["commun","Commun"]];
  choix.forEach(function(c){
    var b=document.createElement("button"); b.type="button"; b.textContent=c[1];
    if(c[0]==="pro"&&mode==="societe") b.setAttribute("data-notr","");
    var on=v===c[0];
    b.style.cssText="padding:7px 13px;border-radius:999px;font-size:12px;font-weight:700;cursor:pointer;border:1.5px solid "+(on?"var(--dkg)":"var(--bdr)")+";background:"+(on?"var(--dkg)":"var(--card)")+";color:"+(on?"#fff":"var(--txt)");
    b.addEventListener("click",function(){ comptaChoisirVue(c[0]); });
    box.appendChild(b);
  });
  fEl.insertBefore(box,fEl.firstChild);
  if(mode!=="section") return;
  // Totaux (résultat) par section, sur la période filtrée.
  var tot={pro:0,club:0,commun:0};
  (toutes||[]).forEach(function(l){ if(l.virement) return; tot[comptaSectionDe(l)]+=(l.type==="depense"?-1:1)*(Number(l.montant)||0); });
  var t=document.createElement("div");
  t.style.cssText="flex:1 1 100%;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px";
  t.innerHTML=["pro","club","commun"].map(function(s){
    return '<div style="background:var(--card);border:1px solid var(--bdr);border-radius:var(--rs);padding:7px 9px"><div style="font-size:9.5px;color:var(--mut);font-weight:700;text-transform:uppercase">'+authEsc(EQPRO_SECTIONS[s])+'</div>'+
      '<div style="font-size:13px;font-weight:800;color:'+(tot[s]<0?"var(--red)":"var(--txt)")+'">'+tot[s].toFixed(2).replace(".",",")+' €</div></div>';
  }).join("");
  fEl.insertBefore(t,box.nextSibling);
}
// Pastille de section dans la liste.
function comptaSectionBadge(l){
  if(!equipeProActif()) return "";
  var s=comptaSectionDe(l), c=s==="pro"?"var(--grn)":(s==="commun"?"#B9770E":"var(--mut)");
  return '<span style="display:inline-block;font-size:10px;font-weight:800;padding:2px 8px;border-radius:9px;border:1px solid '+c+';color:'+c+'"'+(s==="pro"&&equipeProMode()==="societe"?' data-notr':'')+'>'+authEsc(eqproLibSection(s))+'</span>';
}

// Champ « Section » du formulaire d'une ligne (créé à la première ouverture).
function comptaSectionChamp(existing){
  var anc=document.getElementById("cl-compte"); if(!anc) return;
  var row=document.getElementById("cl-section-row");
  if(!equipeProActif()){ if(row) row.style.display="none"; return; }
  if(!row){
    row=document.createElement("div"); row.id="cl-section-row"; row.style.cssText="margin-bottom:10px";
    row.innerHTML='<label class="form-label" id="cl-section-lab" style="display:block;font-size:11px;font-weight:700;color:var(--mut);margin-bottom:4px"></label><select id="cl-section" class="form-input" style="width:100%"></select>';
    var bloc=anc.closest("div")||anc; bloc.parentNode.insertBefore(row,bloc.nextSibling);
  }
  row.style.display="";
  var soc=equipeProMode()==="societe";
  document.getElementById("cl-section-lab").textContent=soc?"Structure":"Section";
  var sel=document.getElementById("cl-section");
  var opts=soc?[["club","Association"],["pro",equipeProNomSociete()]]:[["pro","Pro"],["club","Reste du club"],["commun","Commun"]];
  sel.innerHTML=opts.map(function(o){ return '<option value="'+o[0]+'">'+authEsc(o[1])+'</option>'; }).join("");
  var v=existing?comptaSectionDe(existing):comptaVue();
  if(v==="tout") v="club";
  sel.value=v;
}
function comptaSectionLue(){
  var sel=document.getElementById("cl-section");
  return (equipeProActif()&&sel&&sel.value)?sel.value:null;
}

// ── Réglage du dirigeant ────────────────────────────────────────────────
function equipeProSauver(cfg){
  var c=window.CURRENT_CLUB||{};
  var data={mode:cfg.mode, equipes:(cfg.equipes||[]).map(String).slice(0,10), societe:String(cfg.societe||"").slice(0,80),
    ffbb:(cfg.ffbb||[]).slice(0,10).map(function(f){ return {nom:String(f.nom).slice(0,80),niveau:String(f.niveau||"").slice(0,60)}; }), maj:Date.now()};
  if(!window.fbUpdateDoc||!window.CURRENT_CLUB_ID){ c.equipePro=data; return Promise.resolve(); }
  return window.fbUpdateDoc(window.fbDoc(window.fbDb,"clubs",window.CURRENT_CLUB_ID),{equipePro:data}).then(function(){
    if(window.CURRENT_CLUB) window.CURRENT_CLUB.equipePro=data;
    eqproReinit();
    if(typeof ppAfficher==="function") ppAfficher();
    equipeProPeindreParams();
  });
}
function equipeProOuvrirReglage(preset){
  var cfg=equipeProCfg();
  var s=gmSheet("Équipe professionnelle"), b=s.body;
  var etat={mode:preset||(cfg.mode==="aucune"&&!(window.CURRENT_CLUB||{}).equipePro?"":cfg.mode), equipes:cfg.equipes.slice(), societe:cfg.societe, ffbb:cfg.ffbb.slice(), sug:null, sugEtat:"", libre:""};
  function dessiner(){
    b.innerHTML="";
    var q1=document.createElement("div");
    q1.innerHTML='<div style="font-size:14px;font-weight:800;margin-bottom:8px">Avez-vous une équipe professionnelle ?</div>';
    var r1=document.createElement("div"); r1.style.cssText="display:flex;gap:8px;margin-bottom:14px";
    [["non","Non",etat.mode==="aucune"],["oui","Oui",etat.mode==="section"||etat.mode==="societe"]].forEach(function(o){
      var bt=document.createElement("button"); bt.type="button"; bt.textContent=o[1];
      bt.style.cssText="flex:1;padding:12px;border-radius:var(--rx);font-weight:800;font-size:13px;cursor:pointer;border:1.5px solid "+(o[2]?"var(--dkg)":"var(--bdr)")+";background:"+(o[2]?"var(--dkg)":"var(--card)")+";color:"+(o[2]?"#fff":"var(--txt)");
      bt.addEventListener("click",function(){ etat.mode=o[0]==="non"?"aucune":(etat.mode==="societe"?"societe":"section"); dessiner(); });
      r1.appendChild(bt);
    });
    q1.appendChild(r1); b.appendChild(q1);
    if(etat.mode==="section"||etat.mode==="societe"){
      var q2=document.createElement("div");
      q2.innerHTML='<div style="font-size:14px;font-weight:800;margin-bottom:8px">Est-elle dans la même association que vos autres équipes ?</div>';
      [["section","Oui, la même association","Une seule comptabilité, rangée en sections : Pro, Reste du club, Commun."],
       ["societe","Non, une société à part","SASP, SAOS ou EUSRL : deux comptabilités séparées, chacune son bilan et ses exports."]].forEach(function(o){
        var on=etat.mode===o[0], c=document.createElement("button"); c.type="button";
        c.style.cssText="display:block;width:100%;text-align:left;margin-bottom:8px;padding:12px;border-radius:var(--rs);cursor:pointer;background:var(--card);color:var(--txt);border:1.5px solid "+(on?"var(--dkg)":"var(--bdr)");
        c.innerHTML='<div style="font-size:13px;font-weight:800">'+(on?"✓ ":"")+authEsc(o[1])+'</div><div style="font-size:11.5px;color:var(--mut);margin-top:3px;line-height:1.4">'+authEsc(o[2])+'</div>';
        c.addEventListener("click",function(){ etat.mode=o[0]; dessiner(); });
        q2.appendChild(c);
      });
      b.appendChild(q2);
      if(etat.mode==="societe"){
        var lab=document.createElement("div"); lab.style.cssText="font-size:12px;font-weight:700;color:var(--mut);margin:6px 0 4px"; lab.textContent="Nom de la société";
        var inp=document.createElement("input"); inp.className="form-input"; inp.style.width="100%"; inp.maxLength=80; inp.placeholder="SASP ..."; inp.value=etat.societe;
        inp.addEventListener("input",function(){ etat.societe=inp.value; });
        b.appendChild(lab); b.appendChild(inp);
      }
      var q3=document.createElement("div"); q3.style.marginTop="14px";
      q3.innerHTML='<div style="font-size:14px;font-weight:800;margin-bottom:4px">Quelles équipes sont professionnelles ?</div><div style="font-size:11.5px;color:var(--mut);margin-bottom:8px">Leurs licences, billets, inscriptions et la buvette de leurs jours de match se rangent tout seuls côté pro.</div>';
      var teams=(typeof getTeams==="function")?getTeams():[];
      teams.forEach(function(t){
        var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;padding:9px 4px;border-top:1px solid var(--bdr);font-size:13px;cursor:pointer";
        var ck=document.createElement("input"); ck.type="checkbox"; ck.style.cssText="width:20px;height:20px"; ck.checked=etat.equipes.indexOf(String(t.id))>=0;
        ck.addEventListener("change",function(){ var i=etat.equipes.indexOf(String(t.id)); if(ck.checked&&i<0) etat.equipes.push(String(t.id)); if(!ck.checked&&i>=0) etat.equipes.splice(i,1); });
        var sp=document.createElement("span"); sp.setAttribute("data-notr",""); sp.textContent=t.name||"";
        l.appendChild(ck); l.appendChild(sp); q3.appendChild(l);
      });
      // Équipes pro trouvées à la FFBB d'après le nom du club, ou tapées à la main (elles n'ont pas besoin d'exister dans l'appli).
      var nomClub=String((window.CURRENT_CLUB||{}).name||"").trim();
      var ligneFfbb=function(f){
        var l=document.createElement("label"); l.style.cssText="display:flex;align-items:center;gap:10px;padding:9px 4px;border-top:1px solid var(--bdr);font-size:13px;cursor:pointer";
        var ck=document.createElement("input"); ck.type="checkbox"; ck.style.cssText="width:20px;height:20px";
        ck.checked=etat.ffbb.some(function(x){ return x.nom===f.nom; });
        ck.addEventListener("change",function(){
          etat.ffbb=etat.ffbb.filter(function(x){ return x.nom!==f.nom; });
          if(ck.checked) etat.ffbb.push({nom:f.nom,niveau:f.niveau||""});
        });
        var sp=document.createElement("span"); sp.setAttribute("data-notr",""); sp.textContent=f.nom+(f.niveau?" · "+f.niveau:"");
        l.appendChild(ck); l.appendChild(sp); return l;
      };
      var vus={};
      // Déjà choisies (gardées même si la recherche ne les retrouve plus).
      etat.ffbb.forEach(function(f){ vus[f.nom]=1; q3.appendChild(ligneFfbb(f)); });
      if(etat.sug){
        (etat.sug.equipes.length?etat.sug.equipes:etat.sug.autres).forEach(function(f){ if(vus[f.nom]) return; vus[f.nom]=1; q3.appendChild(ligneFfbb(f)); });
      }
      var info=document.createElement("div"); info.style.cssText="font-size:12px;color:var(--mut);margin:6px 0";
      if(etat.sugEtat==="charge") info.textContent="Recherche de l'équipe pro de votre club à la FFBB…";
      else if(etat.sugEtat==="erreur") info.textContent="La FFBB ne répond pas pour l'instant. Tapez le nom de l'équipe ci-dessous.";
      else if(etat.sugEtat==="vide") info.textContent="Aucune équipe pro trouvée à la FFBB pour votre club. Tapez son nom ci-dessous si vous en avez une.";
      else if(etat.sugEtat==="autres") info.textContent="Pas d'équipe de niveau pro reconnue : voici les équipes trouvées pour votre club.";
      else if(!teams.length&&!etat.ffbb.length) info.textContent="Aucune équipe créée pour l'instant.";
      if(info.textContent) q3.appendChild(info);
      var rl=document.createElement("div"); rl.style.cssText="display:flex;gap:8px;margin-top:6px";
      var inl=document.createElement("input"); inl.className="form-input"; inl.style.flex="1"; inl.maxLength=80; inl.placeholder="Nom de l'équipe pro"; inl.value=etat.libre;
      inl.addEventListener("input",function(){ etat.libre=inl.value; });
      var ajoute=gmBtn("Ajouter","secondary",function(){
        var t=String(etat.libre||"").trim();
        if(!t){ askAlert("Entrez un nom."); return; }
        if(!etat.ffbb.some(function(x){ return x.nom===t; })&&etat.ffbb.length<10) etat.ffbb.push({nom:t,niveau:""});
        etat.libre=""; dessiner();
      });
      rl.appendChild(inl); rl.appendChild(ajoute); q3.appendChild(rl);
      if(nomClub&&etat.sugEtat===""&&typeof champDemande==="function"){
        etat.sugEtat="charge";
        champDemande({action:"equipes_pro",nom:nomClub}).then(function(r){
          etat.sug={equipes:r.equipes||[],autres:r.autres||[]};
          etat.sugEtat=etat.sug.equipes.length?"ok":(etat.sug.autres.length?"autres":"vide");
          if(document.body.contains(b)) dessiner();
        }).catch(function(){ etat.sugEtat="erreur"; if(document.body.contains(b)) dessiner(); });
      }
      var q4=document.createElement("div"); q4.style.cssText="margin-top:10px;font-size:11.5px;color:var(--mut);line-height:1.45";
      q4.textContent="Matchs et classement de l'équipe pro : dans Compétition, liez son championnat à la FFBB en choisissant cette équipe. Ils arrivent alors tout seuls chaque nuit dans le planning.";
      b.appendChild(q3); b.appendChild(q4);
    }
    var ok=gmBtn("Enregistrer","primary",function(){
      if(!etat.mode){ askAlert("Répondez d'abord à la première question."); return; }
      var avant=equipeProMode();
      var suite=function(){
        equipeProSauver({mode:etat.mode,equipes:etat.mode==="aucune"?[]:etat.equipes,ffbb:etat.mode==="aucune"?[]:etat.ffbb,societe:etat.mode==="societe"?etat.societe.trim():""})
          .then(function(){ s.modal.remove(); showToast("Réglage enregistré"); if(typeof buildComptabilite==="function"&&document.querySelector("#scr-comptabilite.on")) buildComptabilite(); })
          .catch(function(e){ askAlert("Enregistrement impossible ("+((e&&e.code)||"réseau")+")."); });
      };
      if(etat.mode==="societe"&&avant!=="societe") askConfirm("Deux comptabilités séparées : chaque ligne existante sera rangée une fois pour toutes dans l'association ou la société (vous pourrez corriger ligne par ligne), et les pièces de la société auront leur propre numérotation. Continuer ?").then(function(o){ if(o) suite(); });
      else suite();
    });
    ok.style.cssText+=";width:100%;margin-top:16px";
    b.appendChild(ok);
  }
  dessiner();
}
// Paramètres › Mon club › Équipe professionnelle
function equipeProPeindreParams(){
  var el=document.getElementById("eqpro-resume"); if(!el) return;
  var c=(window.CURRENT_CLUB||{}).equipePro, cfg=equipeProCfg();
  if(!c){ el.textContent="Pas encore renseigné."; return; }
  if(cfg.mode==="aucune"){ el.textContent="Pas d'équipe professionnelle."; return; }
  var teams=(typeof getTeams==="function")?getTeams():[];
  var noms=teams.filter(function(t){ return cfg.equipes.indexOf(String(t.id))>=0; }).map(function(t){ return t.name; }).concat(cfg.ffbb.map(function(f){ return f.nom; }));
  el.textContent=(cfg.mode==="societe"?"Société à part ("+equipeProNomSociete()+") : deux comptabilités":"Même association : comptabilité en sections")+" · "+(noms.length?noms.join(", "):"aucune équipe cochée");
}

// Carte unique sur l'accueil du dirigeant tant que la question n'a pas de réponse (js/03d).
function ppEquipeProHtml(){
  var c=window.CURRENT_CLUB||{};
  if(c.equipePro||c.type==="independant") return "";
  var roles=(window.ASMB_USER&&window.ASMB_USER.roles)||[];
  if(roles.indexOf("dirigeant")<0||localStorage.getItem("asmb_profile")==="coach") return "";
  if(typeof isLimite==="function"&&isLimite()) return "";
  return '<div class="pp-card"><div class="pp-t"><b>Équipe professionnelle</b></div>'+
    '<div class="pp-sub">Avez-vous une équipe professionnelle ? La comptabilité peut séparer ses recettes de celles du reste du club.</div>'+
    '<div style="display:flex;gap:8px;margin-top:10px"><button class="pp-go pp-clair" style="flex:1" onclick="equipeProRepondreNon()">Non</button>'+
    '<button class="pp-go" style="flex:1" onclick="equipeProOuvrirReglage(\'section\')">Oui</button></div></div>';
}
function equipeProRepondreNon(){
  equipeProSauver({mode:"aucune",equipes:[],societe:""}).catch(function(e){ askAlert("Enregistrement impossible ("+((e&&e.code)||"réseau")+")."); });
}
