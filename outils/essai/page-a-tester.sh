# Copie de l'appli en mode démo, publiable en page privée (sans base, sans compteur, sans service worker)
set -e; S=$(cd "$(dirname "$0")/../.." && pwd); D=/home/claude/w/essai; rm -rf $D; mkdir -p $D
cd $S; cp -r js css i18n fonts img icon-192.png icon-512.png apple-touch-icon-180.png badge-96.png favicon.ico version.json changelog.json index.html $D/
rm -f $D/js/README.md $D/i18n/LISEZMOI.md $D/i18n/_manquants.json $D/i18n/perimetre.json $D/i18n/vocab-asmb.json.bak $D/js/sw-register.js
echo "window.__gmRobot=1;" > $D/js/firebase-init.js
python3 - <<'E'
import re
p='/home/claude/w/essai/index.html'; s=open(p,encoding='utf8').read()
a=s.index('<script>\n/* Anti-encadrement'); b=s.index('</script>',a)+9
s=s[:a]+'<script>try{sessionStorage.setItem("gm_demo","1")}catch(e){}</script>'+s[b:]
s=re.sub(r'<script data-goatcounter.*?</script>\n','',s); s=s.replace('<script src="js/sw-register.js"></script>\n','').replace('<link rel="manifest" href="manifest.json">\n','')
s=s.replace('<title>General Manager</title>','<title>General Manager : version à tester</title>\n<meta name="claude:search" content="Version de démonstration de l\'appli General Manager, à tester avant mise en ligne. On y essaie l\'accueil du dirigeant et les autres écrans avec des données fictives.">')
s=s.replace('</body>','''<script>
// Parent : deux enfants, pour voir un bouton par enfant.
(function(){ var n=0, t=setInterval(function(){ if(++n>60) clearInterval(t);
  if(!window.GM_DEMO||!window.ASMB_USER||!getPlayers().length) return; clearInterval(t);
  if(ASMB_USER.roles[0]==="parent"){ ASMB_USER.linkedPlayerIds=["demo-u13-j0","demo-u11-j0"]; if(document.querySelector("#scr-parent-home.on")) buildParentHome(); }
},250); })();
// Jour de match (coach, joueur, parent) : match fictif aujourd'hui, à la phase choisie dans la page de comparaison, quelle que soit l'heure.
(function(){ var ph=String(window.name).split("|")[4]||"non", n=0, fini=gmRdvFini, t;
  if(ph!=="non"){ gmRdvFini=function(e,d){ return e&&e.id==="essai-jm"?ph==="apres":fini(e,d); }; coachPhase=function(e){ return matchIssue(e)?"termine":ph; }; if(ph==="avant") coachDans=function(){ return "2 h 15"; }; }
  t=setInterval(function(){ if(++n>60) clearInterval(t);
  if(!window.GM_DEMO||!window.ASMB_USER||!getEvents().length||!getTeams().length) return; clearInterval(t);
  if(["coach","joueur","parent"].indexOf(ASMB_USER.roles[0])<0) return;
  var e=getEvents().filter(function(x){ return x.id!=="essai-jm"; }), eq=getTeams().find(function(x){ return x.id==="demo-u13"; });
  if(ph!=="non") e.push({id:"essai-jm",type:"match",titre:eq.name+" vs Basket Imaginaire",date:gmAuj(),heure:"15h00",lieu:"Gymnase Démo, 12 rue du Stade",equipe:eq.name,convocations:eq.members.slice(0,8),presences:{},demo:true,_p:eq.members.slice(0,6)});
  var jm=e.find(function(x){ return x.id==="essai-jm"; }); if(jm){ if(ph!=="avant") jm._p.forEach(function(id,i){ jm.presences[id]=i===5?"absent":i===4?"retard":"present"; }); delete jm._p; }
  localStorage.setItem("asmb_events",JSON.stringify(e)); if(document.querySelector("#scr-joueur.on")) navToJoueur("home"); if(document.querySelector("#scr-parent-home.on")) buildParentHome(); if(document.querySelector("#scr-coach-equipe.on")) buildCoachEquipe();
},250); })();
// Cas à tester : plusieurs rendez-vous aujourd'hui, essais, chèque, proposition d'un coach.
(function(){ var n=0, t=setInterval(function(){ if(++n>60) clearInterval(t);
  if(!window.GM_DEMO||!window.ASMB_USER||ASMB_USER.roles[0]!=="dirigeant"||typeof buildPortal!=="function"||!getEvents().length) return; clearInterval(t);
  var E=getEvents().filter(function(e){ return String(e.id).indexOf("essai-")!==0; }), j=gmAuj();
  E.push({id:"essai-0",type:"stage",titre:"Stage de Noël",date:j,dateFin:gmAuj(1),heure:"9h00 - 16h00",lieu:"Gymnase Démo",inscr:{actif:true},responsableUid:ASMB_USER.uid,responsableNom:"Alex Démo"},{id:"essai-1",type:"entrainement",titre:"Entraînement U11",date:j,heure:"9h00 - 10h30",lieu:"Gymnase Démo"},{id:"essai-2",type:"entrainement",titre:"Entraînement U15",date:j,heure:"10h30 - 12h00",lieu:"Gymnase Démo"},{id:"essai-3",type:"entrainement",titre:"Entraînement proposé par un coach",date:gmAuj(2),heure:"18h00",lieu:"Salle Démo 2",statut:"attente"});
  localStorage.setItem("asmb_events",JSON.stringify(E));
  var L=getLicences(), l=L.find(function(x){ return x.statut==="validee"; }); if(l&&!(l.cheques||[]).length){ l.cheques=[{id:"essai-c",montant:120,encaissement:j,statut:"attente",numero:"0001234",banque:"Banque Démo",emetteur:"Famille Démo"}]; localStorage.setItem("asmb_licences",JSON.stringify(L)); }
  ESSAIS_NOUVEAUX=2; buildPortal();
},250); })();
</script>
</body>''')
open(p,'w',encoding='utf8').write(s)
E
python3 - <<'E'
import re,os,shutil
D='/home/claude/w/essai/'; p=D+'index.html'; s=open(p,encoding='utf8').read(); n=[0]
def sc(m):
    f=m.group(1).split('?')[0]; n[0]+=1
    return '<script data-f="'+f+'">\n'+re.sub(r'</(script)',r'<\\/\1',open(D+f,encoding='utf8').read(),flags=re.I).replace('<!--','<\\!--')+'\n</script>'
s=re.sub(r'<script(?: defer)?(?: type="module")? src="(js/[^"]+)"[^>]*></script>',sc,s)
s=re.sub(r'<link rel="stylesheet" href="(css/[^"]+)">',lambda m:'<style>\n'+open(D+m.group(1).split('?')[0],encoding='utf8').read()+'\n</style>',s)
open(p,'w',encoding='utf8').write(s); print('scripts',n[0], 'restants', re.findall(r'src="js/[^"]+"',s)[:5])
for d in('js','css','fonts'): shutil.rmtree(D+d)
for f in('i18n/_sources.json','img/og.jpg'): 
    if os.path.exists(D+f): os.remove(D+f)
E
# index.html = la page qui compare (Moderne / Classique, ordinateur / téléphone) ; app.html = l'appli, réglée par le nom du cadre « gm|moderne|clair|coach ».
mv $D/index.html $D/app.html; cp $S/outils/essai/comparer.html $D/index.html
python3 - <<'E'
p='/home/claude/w/essai/app.html'; s=open(p,encoding='utf8').read(); a='<script>try{sessionStorage.setItem("gm_demo","1")}catch(e){}</script>'
assert s.count(a)==1
s=s.replace(a,'''<script>
try{sessionStorage.setItem("gm_demo","1");sessionStorage.setItem("gm_demo_serie","1")}catch(e){}
(function(){ var n=String(window.name).split("|"); if(n[0]!=="gm") return; try{sessionStorage.setItem("gm_demo_profil",n[3]||"dirigeant")}catch(e){} var mod=n[1]==="moderne", lire=Storage.prototype.getItem;
  var F={gm_style_tel:mod?null:"classique",gm_desk_theme:mod?"nuit":null,asmb_theme:n[2]==="sombre"?"dark":"light",gm_theme_auto:"non"};
  Storage.prototype.getItem=function(k){ return this===localStorage&&Object.prototype.hasOwnProperty.call(F,k)?F[k]:lire.call(this,k); };
  var ecrire=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){ if(this===localStorage&&k in F) F[k]=String(v); return ecrire.call(this,k,v); };
})();
</script>'''); open(p,'w',encoding='utf8').write(s)
E
