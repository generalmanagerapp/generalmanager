/* ===== 09h-installer.js — Guide d'installation de l'appli, expliqué comme à un enfant =====
   Un écran par geste, en très gros, avec le dessin du bouton à toucher (iPhone, Android, ordinateur).
   Android / ordinateur avec Chrome : si le navigateur le permet (beforeinstallprompt, js/14-evenements.js),
   un seul gros bouton « Installer » suffit. Ouvert par l'encart « Installer l'application » (accueil famille),
   l'aide, ou gmGuideInstall() de n'importe où. */

function gmPlateforme(){
  var ua=navigator.userAgent||"";
  if(/iPad|iPhone|iPod/.test(ua)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1)) return "ios";
  if(/Android/i.test(ua)) return "android";
  return "ordi";
}
// Ouvert dans l'appli WhatsApp, Facebook, Instagram… (navigateur intégré) : il faut passer par le vrai navigateur.
function gmNavIntegre(){ return /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|; wv\)/i.test(navigator.userAgent||""); }

// Dessins des boutons (traits simples, gros, couleur de l'appli).
var GM_INST_SVG={
  partage:'<svg viewBox="0 0 64 64" width="96" height="96" fill="none" stroke="#0a84ff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><path d="M22 26h-6v30h32V26h-6"/><path d="M32 40V6"/><path d="M22 16l10-10 10 10"/></svg>',
  points:'<svg viewBox="0 0 64 64" width="96" height="96"><circle cx="32" cy="32" r="28" fill="none" stroke="#0a84ff" stroke-width="4"/><circle cx="20" cy="32" r="4" fill="#0a84ff"/><circle cx="32" cy="32" r="4" fill="#0a84ff"/><circle cx="44" cy="32" r="4" fill="#0a84ff"/></svg>',
  ecran:'<svg viewBox="0 0 64 64" width="96" height="96" fill="none" stroke="#111" stroke-width="4" stroke-linecap="round"><rect x="8" y="8" width="48" height="48" rx="10"/><path d="M32 20v24M20 32h24"/></svg>',
  ajouter:'<svg viewBox="0 0 160 64" width="200" height="80"><rect x="2" y="8" width="156" height="48" rx="24" fill="#0a84ff"/><text x="80" y="41" font-family="system-ui,-apple-system,sans-serif" font-size="24" font-weight="700" fill="#fff" text-anchor="middle">Ajouter</text></svg>',
  safari:'<svg viewBox="0 0 64 64" width="96" height="96"><circle cx="32" cy="32" r="28" fill="#0a84ff"/><circle cx="32" cy="32" r="22" fill="#fff"/><path d="M42 22L35 35 22 42l7-13z" fill="#ff3b30"/><path d="M22 42l7-13 6 6z" fill="#8e8e93"/></svg>',
  menuAndroid:'<svg viewBox="0 0 64 64" width="96" height="96"><circle cx="32" cy="32" r="28" fill="none" stroke="#1a73e8" stroke-width="4"/><circle cx="32" cy="18" r="4.5" fill="#1a73e8"/><circle cx="32" cy="32" r="4.5" fill="#1a73e8"/><circle cx="32" cy="46" r="4.5" fill="#1a73e8"/></svg>',
  installer:'<svg viewBox="0 0 64 64" width="96" height="96" fill="none" stroke="#1a73e8" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"><rect x="16" y="6" width="32" height="52" rx="6"/><path d="M32 18v20M24 30l8 8 8-8"/><path d="M26 50h12"/></svg>',
  boutonInstaller:'<svg viewBox="0 0 170 64" width="210" height="80"><rect x="2" y="8" width="166" height="48" rx="24" fill="#1a73e8"/><text x="85" y="41" font-family="system-ui,sans-serif" font-size="24" font-weight="700" fill="#fff" text-anchor="middle">Installer</text></svg>',
  fini:'<svg viewBox="0 0 64 64" width="96" height="96"><circle cx="32" cy="32" r="28" fill="#1aa260"/><path d="M19 33l9 9 17-19" fill="none" stroke="#fff" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg>'
};

function gmGuideEtapes(){
  var p=gmPlateforme(), nom=(typeof clubLabel==="function"?clubLabel():"")||"l'appli", e=[];
  if(p==="ios"){
    if(gmNavIntegre()) e.push({svg:"safari",titre:"Ouvre ce lien dans Safari",txt:"Safari, c'est la boussole bleue. Si tu es dans WhatsApp : touche les 3 petits points ⋯ ou la boussole en bas, puis « Ouvrir dans Safari »."});
    e.push({svg:"partage",titre:"Touche le bouton Partager",txt:"C'est le carré avec une flèche vers le haut, tout en bas de l'écran.",aide:"Tu ne le vois pas ? Touche d'abord les 3 petits points ⋯ en bas à droite, puis « Partager »."});
    e.push({svg:"ecran",titre:"Touche « Sur l'écran d'accueil »",txt:"Fais glisser le menu vers le haut avec ton doigt pour le trouver. Il a ce dessin : un carré avec un +."});
    e.push({svg:"ajouter",titre:"Touche « Ajouter »",txt:"Le bouton est en haut à droite (ou en bas, sur les nouveaux iPhone)."});
  } else if(p==="android"){
    if(gmNavIntegre()) e.push({svg:"menuAndroid",titre:"Ouvre ce lien dans Chrome",txt:"Si tu es dans WhatsApp ou Facebook : touche les 3 petits points ⋮ en haut à droite, puis « Ouvrir dans Chrome »."});
    e.push({svg:"menuAndroid",titre:"Touche les 3 petits points",txt:"Ils sont tout en haut à droite de l'écran : ⋮"});
    e.push({svg:"installer",titre:"Touche « Installer l'application »",txt:"Ou « Ajouter à l'écran d'accueil », selon le téléphone."});
    e.push({svg:"boutonInstaller",titre:"Touche « Installer »",txt:"Le téléphone te demande une dernière fois : réponds Installer."});
  } else {
    e.push({svg:"installer",titre:"Clique sur l'icône d'installation",txt:"Dans Chrome ou Edge : la petite icône d'écran avec une flèche, tout à droite de la barre d'adresse. Sinon : menu ⋮ puis « Installer "+nom+" »."});
    e.push({svg:"boutonInstaller",titre:"Clique sur « Installer »",txt:"L'appli s'ouvre dans sa propre fenêtre."});
  }
  e.push({svg:"fini",titre:"C'est fini !",txt:"Ferme le navigateur. L'appli est sur ton écran d'accueil avec le logo du club : ouvre-la toujours depuis là.",fin:true});
  return e;
}

function gmGuideInstall(){
  if(typeof isStandalonePwa==="function"&&isStandalonePwa()) return askAlert("L'appli est déjà installée sur cet appareil.");
  var etapes=gmGuideEtapes(), i=0;
  var o=document.createElement("div"); o.id="gm-guide-install";
  o.style.cssText="position:fixed;inset:0;z-index:600;background:#fff;color:#111;display:flex;flex-direction:column;font-family:system-ui,-apple-system,sans-serif";
  document.body.appendChild(o);
  function fermer(){ o.remove(); }
  function peindre(){
    var x=etapes[i], dir=(typeof deferredPwaPrompt!=="undefined"&&deferredPwaPrompt&&gmPlateforme()!=="ios");
    o.innerHTML='<div style="display:flex;align-items:center;justify-content:space-between;padding:calc(env(safe-area-inset-top) + 14px) 18px 6px">'+
        '<div style="font-size:15px;font-weight:800;color:#666">Installer l\'appli · étape '+(i+1)+' sur '+etapes.length+'</div>'+
        '<button class="gi-x" aria-label="Fermer" style="width:44px;height:44px;border-radius:50%;border:none;background:#eee;font-size:20px;cursor:pointer">✕</button></div>'+
      '<div style="display:flex;gap:6px;padding:0 18px">'+etapes.map(function(_,k){ return '<div style="flex:1;height:6px;border-radius:3px;background:'+(k<=i?"var(--dkg,#1b5c28)":"#e5e5e5")+'"></div>'; }).join("")+'</div>'+
      '<div style="flex:1;overflow:auto;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:20px 24px">'+
        '<div style="width:64px;height:64px;border-radius:50%;background:var(--dkg,#1b5c28);color:#fff;font-size:34px;font-weight:900;display:flex;align-items:center;justify-content:center;margin-bottom:18px">'+(x.fin?"✓":(i+1))+'</div>'+
        '<div style="padding:18px;border-radius:24px;background:#f2f2f7;margin-bottom:22px">'+GM_INST_SVG[x.svg]+'</div>'+
        '<div style="font-size:28px;font-weight:900;line-height:1.2;max-width:420px">'+authEsc(x.titre)+'</div>'+
        '<div style="font-size:19px;line-height:1.45;color:#333;margin-top:12px;max-width:420px">'+authEsc(x.txt)+'</div>'+
        (x.aide?'<div style="font-size:16px;line-height:1.45;color:#666;margin-top:14px;max-width:420px;padding:12px 14px;border-radius:14px;background:#fff7e6">💡 '+authEsc(x.aide)+'</div>':'')+
      '</div>'+
      '<div style="padding:12px 18px calc(env(safe-area-inset-bottom) + 18px);display:flex;flex-direction:column;gap:10px">'+
        (dir&&i===0?'<button class="gi-direct" style="padding:20px;border-radius:18px;border:none;background:var(--dkg,#1b5c28);color:#fff;font-size:21px;font-weight:900;cursor:pointer">📲 Installer maintenant</button>':'')+
        '<div style="display:flex;gap:10px">'+
          (i>0?'<button class="gi-prec" style="flex:1;padding:18px;border-radius:18px;border:none;background:#eee;color:#111;font-size:18px;font-weight:800;cursor:pointer">← Retour</button>':'')+
          '<button class="gi-suiv" style="flex:2;padding:18px;border-radius:18px;border:none;background:'+(dir&&i===0?"#eee":"var(--dkg,#1b5c28)")+';color:'+(dir&&i===0?"#111":"#fff")+';font-size:19px;font-weight:900;cursor:pointer">'+(x.fin?"J'ai compris":"C'est fait, étape suivante →")+'</button>'+
        '</div></div>';
    o.querySelector(".gi-x").addEventListener("click",fermer);
    var p=o.querySelector(".gi-prec"); if(p) p.addEventListener("click",function(){ i--; peindre(); });
    o.querySelector(".gi-suiv").addEventListener("click",function(){ if(x.fin) return fermer(); i++; peindre(); });
    var d=o.querySelector(".gi-direct"); if(d) d.addEventListener("click",function(){
      deferredPwaPrompt.prompt();
      deferredPwaPrompt.userChoice.then(function(r){ deferredPwaPrompt=null; if(r&&r.outcome==="accepted"){ i=etapes.length-1; peindre(); if(typeof dismissPwaHint==="function") dismissPwaHint(); } }).catch(function(){});
    });
  }
  peindre();
}
