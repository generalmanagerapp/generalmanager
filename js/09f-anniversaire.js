// ═══ ANNIVERSAIRES ═════════════════════════════════════════════════════
// Le jour de son anniversaire :
//  - un petit gâteau à côté du nom du joueur dans les listes d'équipe vues par le staff (annivGateau) ;
//  - un écran plein de confettis à la première ouverture de la journée pour le joueur, ou pour le
//    parent (« Joyeux anniversaire » + prénom + âge), fermé par « Merci » (annivVerifier, appelé par
//    rjVerifier, js/09e). Une fois par jour et par enfant. Rien n'est envoyé à personne.
// Dates : fiche joueur (staff) ou window.MES_FICHES (enfants rattachés au compte, js/13).

function annivParse(naissance){
  var m=/^(\d{4})-(\d{2})-(\d{2})/.exec(String(naissance||""));
  return m?{a:+m[1],m:+m[2],j:+m[3]}:null;
}
// Âge si c'est son anniversaire aujourd'hui, sinon 0 (le 29 février est fêté le 28 les années non bissextiles).
function annivAge(naissance){
  var n=annivParse(naissance); if(!n) return 0;
  var d=new Date(), an=d.getFullYear(), j=n.j;
  if(n.m===2&&n.j===29&&!((an%4===0&&an%100!==0)||an%400===0)) j=28;
  if(d.getMonth()+1!==n.m||d.getDate()!==j) return 0;
  var age=an-n.a;
  return (age>0&&age<120)?age:0;
}
// Gâteau à mettre à côté du nom (staff seulement : les fiches du trombinoscope n'ont pas de date).
function annivGateau(p){
  if(!p||!p.naissance||!annivAge(p.naissance)) return "";
  return ' <span title="Anniversaire" style="margin-left:4px">🎂</span>';
}

function annivJour(){ var d=new Date(); return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"); }
function annivCle(pid){ return "gm_anniv_"+(window.CURRENT_CLUB_ID||"club")+"_"+pid+"_"+annivJour(); }

function annivFiches(){
  var f=window.MES_FICHES||{}, ids=((window.ASMB_USER&&window.ASMB_USER.linkedPlayerIds)||[]).map(String), out=[];
  ids.forEach(function(id){
    var x=f[id]; if(!x||!x.naissance) return;
    var age=annivAge(x.naissance); if(!age) return;
    var vu=false; try{ vu=!!localStorage.getItem(annivCle(id)); }catch(e){ vu=true; }
    if(!vu) out.push({id:id,prenom:x.prenom||"",age:age});
  });
  return out;
}

function annivVerifier(id){
  if(id!=="parent-home"&&id!=="joueur") return;
  if(window.SUPPORT_MODE||document.getElementById("anniv-ecran")) return;
  clearTimeout(window.__annivT);
  window.__annivT=setTimeout(function(){
    if(document.getElementById("anniv-ecran")) return;
    var l=annivFiches(); if(l.length) annivMontrer(l);
  },2800); // laisse la fiche du compte arriver
}

function annivMontrer(liste){
  var e=liste[0]; if(!e) return;
  try{ localStorage.setItem(annivCle(e.id),"1"); }catch(x){}
  var calme=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var o=document.createElement("div");
  o.id="anniv-ecran"; o.setAttribute("role","dialog"); o.setAttribute("aria-modal","true");
  o.style.cssText="position:fixed;inset:0;z-index:9500;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#fff;padding:24px;overflow:hidden;background:var(--club-fond,var(--dkg,#1A2E5A));transition:opacity .45s,transform .45s";
  o.innerHTML=
    '<style>@keyframes anvFall{to{transform:translateY(110vh) rotate(620deg);opacity:.25}}@keyframes anvPop{from{transform:scale(0) rotate(-20deg)}to{transform:none}}@keyframes anvUp{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}</style>'
   +'<div style="width:112px;height:112px;border-radius:50%;background:rgba(255,255,255,.2);display:flex;align-items:center;justify-content:center;font-size:62px;margin-bottom:18px;position:relative;z-index:2;'+(calme?'':'animation:anvPop .8s cubic-bezier(.3,1.6,.5,1) both')+'">🎂</div>'
   +'<div style="font-size:26px;font-weight:800;position:relative;z-index:2;animation:anvUp .6s .35s both">Joyeux anniversaire</div>'
   +'<div data-notr style="font-size:26px;font-weight:800;margin-top:2px;position:relative;z-index:2;animation:anvUp .6s .45s both">'+authEsc(e.prenom)+'</div>'
   +'<div style="font-size:16px;opacity:.92;margin-top:8px;position:relative;z-index:2;animation:anvUp .6s .55s both"><span data-notr>'+authEsc(String(e.age))+'</span> <span>ans aujourd\'hui</span></div>'
   +'<div style="margin-top:16px;background:#FAC775;color:#412402;font-size:13px;font-weight:700;padding:6px 14px;border-radius:20px;position:relative;z-index:2;animation:anvUp .6s .7s both">Toute l\'équipe du club te souhaite une belle journée</div>'
   +'<button id="anniv-ok" style="margin-top:26px;position:relative;z-index:2;background:#fff;color:#1A2E5A;border:none;font-weight:800;padding:12px 30px;border-radius:24px;font-size:15px;cursor:pointer;animation:anvUp .6s .85s both">Merci</button>';
  if(!calme){
    var cols=["#FAC775","#F4C0D1","#9FE1CB","#B5D4F4","#ffffff"];
    for(var i=0;i<80;i++){
      var d=document.createElement("div");
      d.style.cssText="position:absolute;top:-18px;left:"+Math.round(Math.random()*100)+"%;width:9px;height:14px;border-radius:2px;background:"+cols[i%cols.length]
        +";animation:anvFall "+(2.4+Math.random()*2.6).toFixed(1)+"s linear "+(Math.random()*1.8).toFixed(1)+"s forwards;z-index:1";
      o.appendChild(d);
    }
  }
  document.body.appendChild(o);
  document.getElementById("anniv-ok").onclick=function(){
    o.style.opacity="0"; o.style.transform="scale(1.05)";
    setTimeout(function(){ o.remove(); if(liste.length>1) annivMontrer(liste.slice(1)); },480);
  };
}
