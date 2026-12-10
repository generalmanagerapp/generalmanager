/* ===== 18e-majeur.js — La fête des 18 ans ===== */
// La fonction de nuit majeursNuit (functions/index.js) passe en « majeur » le compte joueur dont le
// joueur lié a 18 ans, avec users/{uid}.majeurFete:true. À la prochaine ouverture de l'appli : un
// cadeau à ouvrir, des confettis, et ce qui change (droits d'un adulte). « Merci » efface majeurFete.
function gmFeteMajeur(){
  if(document.getElementById("gm-fete18")) return;
  var u=window.ASMB_USER||{};
  var prenom=String(u.prenom||"").trim();
  var calme=window.matchMedia&&window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var o=document.createElement("div"); o.id="gm-fete18"; o.className="gm-fete18";
  o.innerHTML=
    '<canvas class="f18-confettis" aria-hidden="true"></canvas>'+
    '<div class="f18-carte">'+
      '<div class="f18-cadeau" id="f18-cadeau" role="button" tabindex="0" aria-label="Ouvrir le cadeau">'+
        '<div class="f18-couvercle"><i></i></div><div class="f18-boite"><i></i></div>'+
        '<div class="f18-chiffre">18</div>'+
      '</div>'+
      '<div class="f18-avant"><div class="f18-titre">Un cadeau pour toi</div><div class="f18-p">Touche le paquet pour l\'ouvrir.</div></div>'+
      '<div class="f18-apres">'+
        '<div class="f18-titre">Joyeux anniversaire'+(prenom?', <span data-notr>'+authEsc(prenom)+'</span>':'')+' !</div>'+
        '<div class="f18-p">Tu as 18 ans : ton compte devient un compte d\'adulte.</div>'+
        '<ul class="f18-liste">'+
          '<li>Tu écris dans tous les canaux du club, plus seulement celui de ton équipe.</li>'+
          '<li>Tu peux discuter en privé avec les adultes du club.</li>'+
          '<li>Ton compte est à toi : si quelqu\'un d\'autre connaît ton mot de passe, change-le avec « Mot de passe oublié » à la connexion.</li>'+
        '</ul>'+
        '<button type="button" class="f18-btn" id="f18-ok">Merci !</button>'+
      '</div>'+
    '</div>';
  document.body.appendChild(o);
  var cadeau=document.getElementById("f18-cadeau"), ouvert=false;
  function ouvrir(){
    if(ouvert) return; ouvert=true;
    o.classList.add("ouvert");
    if(!calme) gmConfettis(o.querySelector(".f18-confettis"));
    try{ if(navigator.vibrate) navigator.vibrate([40,60,40]); }catch(e){}
  }
  cadeau.addEventListener("click",ouvrir);
  cadeau.addEventListener("keydown",function(e){ if(e.key==="Enter"||e.key===" "){ e.preventDefault(); ouvrir(); } });
  document.getElementById("f18-ok").addEventListener("click",function(){
    o.classList.add("fin"); setTimeout(function(){ o.remove(); },300);
    if(window.ASMB_USER) window.ASMB_USER.majeurFete=false;
    if(!window.GM_DEMO&&window.fbUpdateDoc&&window.fbDb&&u.uid){
      window.fbUpdateDoc(window.fbDoc(window.fbDb,"users",u.uid),{majeurFete:false}).catch(function(){});
    }
  });
}
// Confettis (couleurs du club + doré), 3 secondes.
function gmConfettis(cv){
  if(!cv||!cv.getContext) return;
  var dpr=Math.min(2,window.devicePixelRatio||1), W=window.innerWidth, H=window.innerHeight;
  cv.width=W*dpr; cv.height=H*dpr; cv.style.width=W+"px"; cv.style.height=H+"px";
  var g=cv.getContext("2d"); g.scale(dpr,dpr);
  var club=window.CURRENT_CLUB||{}, cols=[club.couleur||"#1A2E5A",club.couleur2||"#E8670A","#F5C542","#ffffff","#22C55E"];
  var P=[]; for(var i=0;i<160;i++){
    var a=-Math.PI/2+(Math.random()-0.5)*1.6, v=7+Math.random()*9;
    P.push({x:W/2,y:H*0.42,vx:Math.cos(a)*v,vy:Math.sin(a)*v,r:4+Math.random()*5,c:cols[i%cols.length],t:Math.random()*6,vt:(Math.random()-0.5)*0.4});
  }
  var debut=performance.now();
  (function anim(now){
    var dt=Math.min(32,now-(anim.p||now))/16; anim.p=now;
    g.clearRect(0,0,W,H);
    P.forEach(function(p){
      p.vy+=0.25*dt; p.vx*=0.99; p.x+=p.vx*dt; p.y+=p.vy*dt; p.t+=p.vt*dt;
      g.save(); g.translate(p.x,p.y); g.rotate(p.t); g.fillStyle=p.c; g.fillRect(-p.r/2,-p.r/4,p.r,p.r/2); g.restore();
    });
    if(now-debut<3200&&document.body.contains(cv)) requestAnimationFrame(anim); else g.clearRect(0,0,W,H);
  })(debut);
}
