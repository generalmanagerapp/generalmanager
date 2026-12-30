// Règlements affichés aux joueurs pour les stops des 3x3 Series : « le match en 30 secondes », règlement 3x3 Series
// (barème du club, prolongation au panier en or) et résumé du règlement officiel FIBA 3x3 (édition du 01/01/2026).
// Chargé par l'appli ET par tournoi/index.html. Texte en français (3x3 Series : club d'origine seulement).
var REGLES_3X3_LIEN="https://fiba3x3.com/docs/FIBA-3x3-Basketball-Rules-Short.pdf";
var SERIE_REGL_PHRASE="Je m'engage à respecter le règlement 3x3 Series et le règlement officiel 3x3 FIBA (ci-dessus).";
// Texte du règlement publié : celui du club, sinon la phrase d'engagement d'un stop (la case à cocher reste exigée côté serveur).
function serieReglementPublie(texte, serie){ return texte||(serie?SERIE_REGL_PHRASE:""); }
function regles3x3Esc(t){ return String(t==null?"":t).replace(/[&<>"']/g,function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
var REGLES_3X3_FIBA=[
  ["Le match",["Un demi-terrain, un seul panier. 3 joueurs sur le terrain et 1 remplaçant.","Pile ou face : le gagnant choisit de prendre le ballon au début ou en cas de prolongation.","10 minutes, ou victoire immédiate à 21 points.","À égalité, prolongation : la première équipe qui marque 2 points gagne.","1 point dans l'arc et par lancer franc, 2 points derrière l'arc."]],
  ["Le jeu",["12 secondes pour tirer.","Après un panier encaissé, on reprend sous le panier et on ressort le ballon derrière l'arc.","Après un rebond défensif ou une interception, le ballon doit aussi ressortir derrière l'arc. Après un rebond offensif, on peut tirer directement.","Après une faute, une violation ou une sortie : check-ball derrière l'arc.","Ballon tenu : il revient à la défense.","Dribbler dos ou de côté au panier, dans l'arc : 3 secondes au maximum."]],
  ["Les fautes",["Faute sur un tir manqué : 1 lancer franc dans l'arc, 2 derrière. Panier marqué : il compte, plus 1 lancer franc.","7e, 8e et 9e fautes d'équipe : 2 lancers francs.","À partir de la 10e : 2 lancers francs et la possession.","Faute technique : 1 lancer franc. Antisportive : 2 lancers francs, elle compte pour 2 fautes d'équipe ; à la 2e, le joueur est exclu.","Pas d'exclusion pour le nombre de fautes personnelles."]],
  ["Remplacements et temps mort",["Remplacement quand le ballon est mort : le remplaçant entre derrière la ligne de fond face au panier, après contact avec le joueur qui sort.","1 temps mort de 30 secondes par équipe."]]
];
var REGLES_3X3_RAPIDE=[["3 × 3","un panier, 1 remplaçant"],["10 min","ou le premier à 21 points"],["1 · 2","points : dans l'arc, derrière l'arc"],["12 s","pour tirer"],["Derrière l'arc","on y ressort le ballon après un rebond défensif, une interception ou un panier encaissé"],["Panier en or","à égalité, le premier qui marque gagne"]];
function regles3x3Liste(l){ return '<ul style="margin:4px 0 8px;padding-left:18px">'+l.map(function(x){ return '<li style="margin-bottom:4px">'+regles3x3Esc(x)+'</li>'; }).join("")+'</ul>'; }
// serie = résumé public trn_pages.serie (seriePublique, js/17f).
function serie3x3ReglesHtml(serie){
  if(!serie) return "";
  var b=serie.bareme||{}, n=function(k){ return parseInt(b[k],10)||0; }, part=n("part");
  var places=[["1re place",part+n("p1")],["2e place",part+n("p2")],["3e place",part+n("p3")],["4e place",part+n("p4")],["Participation (hors des 4 premiers)",part],["Stop manqué",n("manque")]];
  var entree=parseInt(serie.entree,10)||0, cv=b.cv==null?2:n("cv"), cf=b.cf==null?1:n("cf");
  var concoursTxt=(cv||cf)?"Chaque équipe choisit un joueur pour le concours à 3 points et un joueur pour le 1 contre 1. Vainqueur : +"+cv+" points à son équipe. Finaliste : +"+cf+" point"+(cf>1?"s":"")+". Concours à 3 points : chaque panier vaut 3 points, le plus de points en 1 minute gagne. 1 contre 1 : le premier à "+(parseInt(serie.duelBut,10)||3)+" points gagne.":"";
  // Durée réglée par l'organisateur (serieDureeTxt, js/17f) ; 10 min par défaut.
  var duree=/^\d{1,2}( à \d{1,2})?$/.test(serie.duree||"")?serie.duree:"10";
  var retard=["Présentez-vous à l'accueil 30 minutes avant votre premier match.","À l'heure du match, il faut 3 joueurs prêts à jouer. Sinon, le match est perdu par forfait.","Le planning n'attend pas les retards : un match n'est ni décalé ni rejoué."];
  var bloc=function(titre, corps){ return '<details style="margin:0 0 8px;border:1px solid var(--bdr);border-radius:12px;padding:10px 14px"><summary style="font-weight:800;cursor:pointer">'+titre+'</summary><div style="font-size:13px;line-height:1.5;margin-top:8px">'+corps+'</div></details>'; };
  var rapide='<div style="font-weight:900;font-size:15px;margin:0 0 8px">Le match en 30 secondes</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-bottom:10px">'+
    REGLES_3X3_RAPIDE.map(function(t){ return t[0]==="10 min"?[duree+" min",t[1]]:t; }).map(function(t){ return '<div style="border:1px solid var(--bdr);border-radius:12px;padding:10px;text-align:center"><div style="font-size:19px;font-weight:900;line-height:1.15">'+regles3x3Esc(t[0])+'</div><div style="font-size:11.5px;line-height:1.35;color:var(--mut);margin-top:3px">'+regles3x3Esc(t[1])+'</div></div>'; }).join("")+'</div>'+
    (concoursTxt?'<div style="border:2px solid #E8670A;border-radius:12px;padding:10px 12px;margin-bottom:10px;font-size:13px;line-height:1.5"><div style="font-size:15px;font-weight:900">Les 2 concours</div>'+regles3x3Esc(concoursTxt)+'</div>':'')+
    '<div style="border:2px solid #C62828;border-radius:12px;padding:10px 12px;margin-bottom:10px;font-size:13px;line-height:1.5"><div style="font-size:15px;font-weight:900">Soyez à l\'heure</div>'+regles3x3Liste(retard)+'</div>';
  var fin=parseInt(serie.finale,10)||0;
  var series='<b>Les stops</b>'+regles3x3Liste(["Chaque tournoi est un stop. Les points se cumulent d'un stop à l'autre.","Un classement filles et un classement garçons.","Chaque équipe inscrit 7 joueurs, définitifs pour toute la saison : aucun remplacement. À chaque stop, 3 ou 4 d'entre eux jouent.",
      entree?"Une nouvelle équipe peut entrer jusqu'au stop "+entree+", sans point ni pénalité pour les stops déjà joués.":"Une équipe peut arriver en cours de route, sans point ni pénalité pour les stops déjà joués."].concat(fin?["La finale : le dernier stop est réservé aux "+fin+" premiers de chaque classement."]:[]))+
    '<b>Les points d\'un stop</b><table style="width:100%;border-collapse:collapse;margin:4px 0 8px">'+places.map(function(p){ return '<tr><td style="padding:3px 0;border-bottom:1px solid var(--bdr)">'+p[0]+'</td><td style="padding:3px 0;border-bottom:1px solid var(--bdr);text-align:right;font-weight:900">'+p[1]+'</td></tr>'; }).join("")+'</table>'+
    '<div style="margin-bottom:8px">Exemple : 1re place, puis un stop manqué, puis 3e place = <b>'+(part+n("p1")+n("manque")+part+n("p3"))+' points</b>.</div>'+
    (concoursTxt?'<b>Concours à 3 points et 1 contre 1</b><div style="margin-bottom:8px">'+regles3x3Esc(concoursTxt)+'</div>':'')+
    '<b>Durée d\'un match</b><div style="margin-bottom:8px">'+duree+' minutes, chrono qui tourne sans s\'arrêter, ou victoire immédiate à 21 points.</div>'+
    '<b>Prolongation</b><div>Panier en or : à égalité à la fin du temps, la première équipe qui marque (panier ou lancer franc) gagne.</div>'+
    '<div style="margin-top:8px">La durée, le chrono et la prolongation des 3x3 Series passent avant le règlement officiel.</div>'+
    (serie.recompense?'<div style="margin-top:8px"><b>À gagner</b> : '+regles3x3Esc(serie.recompense)+'</div>':'');
  var fiba=REGLES_3X3_FIBA.map(function(s){ return '<b>'+regles3x3Esc(s[0])+'</b>'+regles3x3Liste(s[1]); }).join("")+
    '<div style="font-size:12px;color:var(--mut)">Résumé. Le texte officiel fait foi : <a href="'+REGLES_3X3_LIEN+'" target="_blank" rel="noopener" style="color:inherit">règlement FIBA 3x3 (PDF, en anglais)</a>.</div>';
  return '<div data-notr style="margin:0 0 12px">'+rapide+bloc("Règlement 3x3 Series",series)+bloc("Règlement officiel 3x3 (FIBA)",fiba)+'</div>';
}
