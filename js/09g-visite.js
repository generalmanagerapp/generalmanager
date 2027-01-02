/* ===== 09g-visite.js — Visite guidée des écrans (dirigeant, coach) =====
   Au premier passage sur un écran, une visite montre ses vrais éléments un par un : l'élément est
   éclairé (le reste de l'écran assombri) et une bulle centrée dessus, avec sa flèche, l'explique.
   « Passer » arrête, le « ? » de l'en-tête (#hdr-aide-btn) la relance quand on veut.
   Contenu : VISITES (dirigeant), VISITES_COACH… réunies dans VISITES_ROLES (clé = id de l'écran sans « scr- »). Une étape dont l'élément n'est pas affiché
   est sautée. Sélecteurs sans texte (la langue change les libellés) : id, onclick, data-grp.
   Mémoire par appareil : localStorage gm_visites (écrans déjà vus). Jamais pendant Jarvis (__gmRobot) ;
   attend qu'aucune fenêtre (« À faire aujourd'hui », Nouveautés…) ne soit ouverte.
   Placement de la bulle : visitePlacer() (calcul pur, testé dans tests/metier/visite.test.js). */

var VISITES={
  portal:[
    {sel:"#home-hero-portal", t:"Le prochain rendez-vous", d:"En haut de l'accueil : le prochain match, entraînement ou événement du club, avec l'heure et le lieu."},
    {sel:"#gs-toutes", g:1, t:"Toutes les rubriques", d:"Déplie la liste complète des outils du club. Touchez une étoile pour épingler une rubrique au menu."},
    {sel:".dk-head-act", t:"Créer en un clic", d:"Ajoutez un événement ou une fiche d'inscription sans passer par le menu."},
    {sel:"#gm-premiers-pas > .pp-card:last-child, #dk-pp > .pp-card:last-child", t:"Les premiers pas", d:"Les étapes pour lancer votre club. Chacune se coche toute seule quand c'est fait."},
    {sel:"#dashboard-dirigeant", t:"Le tableau de bord", d:"Licences en attente, paiements à relancer, prochains matchs : ce qui demande votre attention."},
    {sel:".dk-kpis", t:"Les chiffres clés", d:"Licenciés, paiements en attente, semaine, résultat : touchez un chiffre pour voir le détail."},
    {sel:".dk-col-a .dk-card", t:"À faire", d:"Ce qui attend une action de votre part, avec le bouton pour s'en occuper."},
    {sel:"#gm-plus-fab", g:1, t:"Le bouton +", d:"Le raccourci pour créer vite : une licence, une convocation, une dépense…"},
    {sel:"#hdr-search-btn", g:1, t:"La recherche", d:"Retrouvez un licencié, une équipe ou un événement en tapant quelques lettres."},
    {sel:"#bni-admin", g:1, t:"L'Espace Admin", d:"Tous les outils de gestion du club : licences, équipes, planning, comptabilité…"}
  ],
  admin:[
    {sel:"#adminCards", t:"Vos modules", d:"Chaque carte ouvre un outil de gestion. Touchez-en une pour commencer."},
    {sel:"#admin-edit-toggle", t:"Organiser", d:"Rangez les cartes dans l'ordre qui vous arrange et masquez celles dont vous ne vous servez pas."},
    {sel:"#season-banner", t:"Les alertes", d:"Ce qui demande une action apparaît ici : stock bas, saison à préparer…"}
  ],
  licences:[
    {sel:"button[onclick='showNewLicence()']", t:"Nouvelle fiche", d:"Créez la fiche d'un licencié à la main, ou envoyez un lien pour que la famille la remplisse."},
    {sel:"button[onclick='impOuvrir()']", t:"Importer", d:"Récupérez tous vos licenciés d'un coup depuis un fichier Excel ou l'extraction FBI."},
    {sel:"#pap-btn", t:"Les fiches papier", d:"Rentrez les fiches papier signées : scan, lecture automatique, vérification, puis votre validation."},
    {sel:"#lic-counter-box", t:"Validées et en attente", d:"Le point par catégorie : combien de licences sont validées et combien attendent encore."},
    {sel:"#lic-impayes-toggle", t:"Les impayés", d:"Les licences pas encore réglées, à relancer par SMS ou e-mail. La validation n'attend jamais le paiement."},
    {sel:"#licenceList", t:"Les fiches", d:"Touchez une fiche pour la compléter, la valider ou contacter la famille."}
  ],
  inscriptions:[
    {sel:"button[onclick='showAddPlayer()']", t:"Ajouter un joueur", d:"Créez la fiche d'un joueur : identité, contacts et équipe."},
    {sel:"#insc-search", t:"Rechercher", d:"Retrouvez un joueur en tapant son nom."},
    {sel:"#playerList", t:"Les fiches joueurs", d:"Touchez une fiche pour la modifier."}
  ],
  equipes:[
    {sel:"button[onclick='showAddTeam()']", t:"Créer une équipe", d:"Une équipe par catégorie : nom, catégorie, coachs et créneaux."},
    {sel:"#teamList", t:"Vos équipes", d:"Touchez une équipe pour voir ses joueurs, son staff et les numéros de maillot."}
  ],
  planning:[
    {sel:"button[onclick='showAddCreneau()']", t:"Les créneaux", d:"Les entraînements qui reviennent chaque semaine : jour, heure, salle et équipe."},
    {sel:"button[onclick='showAddEvent()']", t:"Un événement", d:"Un match, un tournoi, un stage, une soirée ou une assemblée générale. Les familles le voient tout de suite."},
    {sel:"#plan-view-toggle", t:"Liste ou calendrier", d:"Passez de la liste à la vue du mois entier."},
    {sel:"#plan-reglages", t:"Réglages du planning", d:"Pas d'entraînement pendant les vacances, heure de rendez-vous avant les matchs, salle fermée, vue à l'ouverture."},
    {sel:"#planningList .plan-type-chips", t:"Trier par type", d:"N'affichez que les matchs, les entraînements ou les tournois."}
  ],
  calendrier:[
    {sel:"#caltab-semaine", par:1, t:"Trois vues", d:"Les rendez-vous de la semaine, les matchs, et le classement des championnats."},
    {sel:"#cal-vue-mois", par:1, t:"Liste ou mois", d:"Affichez la semaine en liste ou tout le mois d'un coup d'œil."},
    {sel:"#cal-indispo-btn button", t:"Indisponibilité", d:"Signalez vos absences. Les jours concernés sont marqués d'une barre grise dans le calendrier."},
    {sel:"#cal-week-content", t:"Le détail", d:"Chaque rendez-vous avec l'itinéraire, la météo, la convocation et les présences."}
  ],
  analyse:[
    {sel:"#analyse-contenu .gm3-seg", t:"Trois vues", d:"Les dépenses, les recettes, ou le résultat : ce qui reste une fois tout payé."},
    {sel:"#analyse-contenu .gm3-graphe", t:"Mois par mois", d:"Touchez un mois : les catégories et les mouvements suivent. Touchez-le encore pour revenir à tout l'exercice."}
  ],
  comptabilite:[
    {sel:"button[onclick='showAddComptaLine()']", t:"Ajouter une ligne", d:"Une recette ou une dépense : date, montant, catégorie et moyen de paiement."},
    {sel:"button[onclick='factOuvrir()']", t:"Les factures", d:"Faites une facture et suivez qui a payé : le paiement s'ajoute à la comptabilité."},
    {sel:"button[onclick='comptaTicketNouveau()']", t:"Photo d'un ticket", d:"Prenez le ticket de caisse en photo : la dépense se remplit toute seule."},
    {sel:"#compta-filters", t:"Les filtres", d:"Choisissez l'exercice, la période, la catégorie ou le compte."},
    {sel:"#compta-totals", t:"Les totaux", d:"Recettes, dépenses et solde selon vos filtres, avec les graphiques, le budget et le bilan d'AG."}
  ],
  bureau:[
    {sel:"#bureau-taches", t:"Les tâches", d:"Les vôtres et celles de tout le bureau. Touchez le rond quand une tâche est faite."},
    {sel:"#bureau-content :is(.bur-reunion,.gm3-hero)", t:"La prochaine réunion", d:"Fixez la date, et chacun répond Je viens."}
  ],
  inventaire:[
    {sel:"#inv-tab-buvette", par:1, t:"Buvette ou matériel", d:"Deux stocks séparés : ce qui se vend à la buvette et le matériel du club."},
    {sel:"button[onclick='showAddInvItem()']", t:"Ajouter un article", d:"Le nom, la quantité en stock et le seuil d'alerte."},
    {sel:"#inv-list", t:"Entrées et sorties", d:"Achat ajoute du stock, Vente en retire. Une alerte s'affiche quand il en reste peu."},
    {sel:"#inv-btn-buvette-access", t:"Accès caisse", d:"Ouvrez la caisse de la buvette aux bénévoles, sans qu'ils aient besoin d'un compte."}
  ],
  sponsors:[
    {sel:"button[onclick='showAddSponsor()']", t:"Ajouter un partenaire", d:"Un prospect ou un sponsor : contact, montant et contreparties."},
    {sel:"#sp-tab-tous", par:1, t:"Suivre les statuts", d:"Prospects, actifs, expirés : voyez où en est chaque partenaire."}
  ],
  documents:[
    {sel:"button[onclick='showAddDoc()']", t:"Ajouter un document", d:"Règlement, autorisation, formulaire : déposez un fichier pour le partager avec les familles."},
    {sel:"#doccat-all", par:1, t:"Les catégories", d:"Filtrez les documents par type."},
    {sel:"#docList", t:"Vos documents", d:"Touchez un document pour l'ouvrir ou le retirer."}
  ],
  communaute:[
    {sel:"#dm-list", t:"Discussions privées", d:"Écrivez à une seule personne avec le bouton Nouvelle."},
    {sel:"#channel-list", t:"Les canaux", d:"Un canal par équipe, plus Général et Événements. Les familles y reçoivent vos messages."},
    {sel:"button[onclick='openCommSettings()']", t:"Réglages", d:"Votre pseudo, les notifications et la taille du texte des discussions."}
  ],
  "admin-comm":[
    {sel:"button[onclick='showAddChannel()']", t:"Créer un canal", d:"Un canal pour une équipe ou un groupe, avec les membres de votre choix."},
    {sel:"#admcomm-list", t:"Gérer les canaux", d:"Touchez un canal pour changer son nom, ses membres ou qui peut écrire."}
  ],
  parametres:[
    {sel:"[data-grp='compte'] > button", t:"Mon compte", d:"Vos informations, votre mot de passe et vos notifications."},
    {sel:"[data-grp='club'] > button", t:"Mon club", d:"Le logo, les couleurs, les réseaux sociaux et les QR codes du club."},
    {sel:"[data-grp='argent'] > button", t:"Inscriptions et licences", d:"Le dossier d'inscription, les tarifs et les aides comme le Pass'Sport."},
    {sel:"[data-grp='abonnement'] > button", t:"Abonnement", d:"Votre formule General Manager : vous pouvez la geler ou la résilier vous-même."}
  ],
  papiers:[
    {sel:".pap-tab[data-tab='scan']", t:"1 · Scanner", d:"Photographiez les fiches papier, ou déposez les fichiers scannés : la fiche est lue toute seule."},
    {sel:".pap-tab[data-tab='verif']", t:"2 · Vérifier", d:"Comparez avec le scan. Les cases en jaune sont à confirmer, la charte signée toujours."},
    {sel:".pap-tab[data-tab='valid']", t:"3 · Valider", d:"Vous relisez les papiers vérifiés : la licence est créée, avec le scan joint comme preuve."},
    {sel:".pap-tab[data-tab='suivi']", t:"Le suivi", d:"Où en est la reprise : papiers à lire, à vérifier, à valider, et qui a fait quoi."}
  ],
  "pole-competition":[
    {sel:"#comp-btn-import", t:"Importer depuis FBI", d:"Un fichier par équipe et par phase : calendrier, scores et classement arrivent seuls."},
    {sel:"#comp-btn-poules", t:"Poules du club (FFBB)", d:"Entrez le nom du club à la FFBB : les poules et phases trouvées sont à confirmer, puis suivies toutes seules."},
    {sel:"#comp-prochains", t:"Prochains matchs", d:"Tous les matchs à venir du club. Le bandeau défile seul : touchez-le pour le parcourir."},
    {sel:"#comp-resultats", t:"Derniers résultats", d:"Les derniers scores. Touchez un match pour ouvrir sa fiche."},
    {sel:"#comp-equipes .comp-eq", t:"Vos équipes", d:"Phase, classement et prochain match. Touchez une équipe pour voir le classement."},
    {sel:"#comp-btn-amical", t:"Match amical", d:"Un amical s'ajoute au planning et aux prochains matchs, hors classement."}
  ],
  "pole-3x3":[
    {sel:"#f3-onglets", t:"Le 3x3 en onglets", d:"L'agenda des tournois, vos équipes de saison et les podiums."},
    {sel:"[data-f3='organiser']", t:"J'organise", d:"Créez votre tournoi 3x3 : catégories, terrains, règlement, prix et lien d'inscription."},
    {sel:"[data-f3='participer']", t:"Je participe", d:"Un tournoi d'un autre organisateur : collez son lien Play FIBA ou remplissez à la main."},
    {sel:"#f3-liste .f3-carte", t:"Vos tournois", d:"Ouvrez le tournoi, engagez une équipe et convoquez 4 joueurs. Les familles répondent depuis leur accueil."}
  ],
  "pole-entrainement":[
    {sel:"#ent-btn-creneau", t:"Les créneaux", d:"Ajoutez les entraînements qui reviennent chaque semaine : jour, heure, salle et équipe."},
    {sel:"#ent-barre .ent-vue", t:"Quand", d:"Cette semaine, à venir ou passés : choisissez ce que vous voulez voir."},
    {sel:"#ent-equipe", t:"Par équipe", d:"Affichez les séances d'une seule équipe."},
    {sel:"#ent-liste", t:"Les séances", d:"Faites l'appel, modifiez l'horaire ou annulez une séance : l'équipe est prévenue dans son canal."}
  ],
  "pole-evenement":[
    {sel:"button[onclick='showAddEvent()']", t:"Nouvel événement", d:"Un loto, une soirée, un stage : avec inscriptions, billets et bénévoles si besoin."},
    {sel:"button[onclick=\"showAddEvent('tournoi')\"]", t:"Un tournoi", d:"Équipes, poules, planning des matchs et une page publique pour suivre les résultats."},
    {sel:"#real-events-list", t:"Vos événements", d:"Touchez un événement pour le modifier ou gérer les présences."}
  ]
};

// ── Qui, quand ───────────────────────────────────────────────────────
// Visites par profil (le profil actif, asmb_profile). Les écrans communs réutilisent celles du dirigeant.
var VISITES_COACH={
  "coach-equipe":[
    {sel:"#home-hero-coach", t:"Votre équipe", d:"Votre équipe et son prochain rendez-vous. Vos réglages sont en haut de l'écran."},
    {sel:"#coach-convoc-zone", t:"La convocation", d:"Le prochain match : qui vient, qui est absent, qui n'a pas répondu. Vous pouvez la modifier ici."},
    {sel:".coach-rdv", t:"Le prochain rendez-vous", d:"Combien viennent, et qui n'a pas répondu. Pointez, convoquez ou écrivez à l'équipe sans chercher."},
    {sel:"#coach-eq-bascule", t:"Vos joueurs", d:"Dépliez la liste, puis touchez un joueur : maillot, licence et historique de ses présences."},
    {sel:"#scr-coach-equipe>.sec", t:"Vos joueurs", d:"Numéro de maillot, licence et historique des présences de chaque joueur."},
    {sel:"#gm-plus-fab", g:1, t:"Le bouton +", d:"Le raccourci pour aller vite : une convocation, une séance, un message à l'équipe…"},
    {sel:"#bni-c-formation", g:1, t:"Formation", d:"Des séances et des exercices prêts à l'emploi pour chaque catégorie."},
    {sel:"#bni-c-communaute", g:1, t:"Communauté", d:"Les discussions avec les familles de votre équipe et avec le club."}
  ],
  elite:[
    {sel:"#eliteCards", t:"Les programmes", d:"Pour chaque catégorie, des cycles de séances prêtes à l'emploi. Touchez une catégorie pour les voir."}
  ],
  "pole-competition":[
    {sel:"#comp-prochains", t:"Prochains matchs", d:"Tous les matchs à venir du club. Le bandeau défile seul : touchez-le pour le parcourir."},
    {sel:"#comp-resultats", t:"Derniers résultats", d:"Les derniers scores. Touchez un match pour ouvrir sa fiche."},
    {sel:"#comp-equipes .comp-eq", t:"Vos équipes", d:"Phase, classement et prochain match. Touchez une équipe pour voir le classement."},
    {sel:"#comp-btn-amical", t:"Match amical", d:"Un amical s'ajoute au planning et aux prochains matchs, hors classement."}
  ],
  "pole-evenement":[
    {sel:"button[onclick='showAddEvent()']", t:"Nouvel événement", d:"Un loto, une soirée, un stage : avec inscriptions, billets et bénévoles si besoin."},
    {sel:"#real-events-list", t:"Vos rendez-vous", d:"Séances et événements de votre équipe. Les matchs sont dans Compétition."}
  ],
  communaute:VISITES.communaute
};
var VISITES_PARENT={
  "parent-home":[
    {sel:"#home-hero-parent", t:"L'équipe de votre enfant", d:"Le prochain rendez-vous en grand. Vos réglages sont en haut de l'écran."},
    {sel:"#parent-team-chips", t:"Un bouton par enfant", d:"Chaque enfant a son affichage. Une pastille orange : une réponse est attendue pour lui."},
    {sel:"#parent-next-event", t:"Le prochain événement", d:"Date, heure et lieu. Répondez « présent » ou « absent » pour prévenir le coach."},
    {sel:"button[onclick='exportSeasonIcs()']", t:"Dans votre agenda", d:"Ajoutez toute la saison à votre agenda téléphone en un geste."},
    {sel:"#parent-lm-bascule", t:"Les derniers matchs", d:"Les scores des dernières rencontres de l'équipe."},
    {sel:"#parent-stats", t:"Bilan de présence", d:"L'assiduité de votre enfant : présences et séances."},
    {sel:"#bni-eq", g:1, t:"Équipe", d:"Les joueurs et le staff de l'équipe."},
    {sel:"#bni-p-communaute", g:1, t:"Communauté", d:"Les messages du club et de l'équipe : covoiturage, informations, photos."}
  ],
  "parent-equipe":[
    {sel:"#parent-eq-members", t:"Les membres de l'équipe", d:"Les joueurs et le staff. Touchez un nom pour voir sa fiche."}
  ],
  "parent-stats":[
    {sel:"#parent-stats-content > :first-child", t:"Les présences", d:"Le taux d'assiduité, les présences et les absences de votre enfant sur la saison."}
  ],
  "parent-events":[
    {sel:"#parent-events-list .event-card", t:"Les rendez-vous", d:"Entraînements et matchs à venir. Touchez-en un pour voir le détail et répondre."}
  ],
  communaute:VISITES.communaute
};
var VISITES_JOUEUR={
  joueur:[
    {sel:"#joueur-content > div:first-child", t:"Ton espace", d:"Ton nom et ton équipe. Ici, tu vois ce qui t'attend aujourd'hui."},
    {sel:"button[onclick^='repRepondre']", par:1, t:"Présent ou absent", d:"Réponds avant l'entraînement ou le match : ton coach le voit tout de suite."},
    {sel:"#bni-j-communaute", g:1, t:"Communauté", d:"Les discussions de ton équipe et du club."},
    {sel:"#bni-j-params", g:1, t:"Paramètres", d:"Ta langue, la taille du texte et ta déconnexion."}
  ],
  communaute:VISITES.communaute
};
var VISITES_ROLES={dirigeant:VISITES, coach:VISITES_COACH, parent:VISITES_PARENT, joueur:VISITES_JOUEUR};
function visiteRole(){
  var r=(window.ASMB_USER&&window.ASMB_USER.roles)||[];
  var p=localStorage.getItem("asmb_profile")||(r.indexOf("dirigeant")>=0?"dirigeant":(r.indexOf("coach")>=0?"coach":""));
  return (VISITES_ROLES[p]&&r.indexOf(p)>=0)?p:"";
}
function visitesDuRole(){ return VISITES_ROLES[visiteRole()]||{}; }
function visiteAutorise(){
  if(!visiteRole()) return false;
  return !(window.CURRENT_CLUB&&window.CURRENT_CLUB.type==="independant");
}
// Clé de mémoire : l'écran seul pour le dirigeant (comme avant), « profil:écran » pour les autres.
function visiteCleVue(id){ var r=visiteRole(); return r==="dirigeant"?id:r+":"+id; }
function visiteVues(){ try{ return JSON.parse(localStorage.getItem("gm_visites")||"{}")||{}; }catch(e){ return {}; } }
function visiteDejaVue(id){ return !!visiteVues()[visiteCleVue(id)]; }
function visiteMarquer(id){ var v=visiteVues(); v[visiteCleVue(id)]=1; try{ localStorage.setItem("gm_visites",JSON.stringify(v)); }catch(e){} }
// Une fenêtre couvre l'écran (feuille, dialogue, « À faire aujourd'hui ») : on attend qu'elle se ferme.
function visiteBloquee(){
  var W=innerWidth, H=innerHeight;
  return [].slice.call(document.body.children).some(function(n){
    if(n.id==="gm-visite"||n.tagName==="SCRIPT") return false;
    var s=getComputedStyle(n); if(s.position!=="fixed"||s.display==="none"||s.visibility==="hidden") return false;
    var r=n.getBoundingClientRect(); return r.width>=W*0.8&&r.height>=H*0.55;
  });
}

var VISITE_ECRAN="", VISITE_MINUTEUR=null, VISITE=null;
// Appelé par showScr (js/03-nav-portal.js) à chaque changement d'écran.
function visiteEcran(id){
  VISITE_ECRAN=id;
  var b=document.getElementById("hdr-aide-btn");
  var ok=visiteAutorise()&&!!visitesDuRole()[id];
  if(b) b.style.display=ok?"flex":"none";
  clearTimeout(VISITE_MINUTEUR);
  if(VISITE&&VISITE.id!==id) visiteFermer();
  if(!ok||window.__gmRobot||visiteDejaVue(id)) return;
  // Ordinateur : la visite s'ouvre seule une fois en tout ; ensuite par le bouton « ? ».
  if(document.documentElement.classList.contains("gm-desk")&&Object.keys(visiteVues()).length) return;
  // Après la fenêtre « À faire aujourd'hui » (RJ_DELAI, js/09e) ; puis l'écran doit rester libre 2 vérifications de suite.
  var d=Math.max(1300,((typeof RJ_DELAI==="number")?RJ_DELAI:0)+700);
  VISITE_MINUTEUR=setTimeout(function(){ visiteAuto(id,0,0); },d);
}
function visiteAuto(id,n,calme){
  if(VISITE_ECRAN!==id||VISITE||visiteDejaVue(id)) return;
  if(visiteBloquee()) calme=0; else calme++;
  if(calme<2){ if(n<60) VISITE_MINUTEUR=setTimeout(function(){ visiteAuto(id,n+1,calme); },1200); return; }
  visiteLancer(id,true);
}

// ── Trouver les éléments ─────────────────────────────────────────────
function visiteVisible(el){
  if(!el) return false;
  var r=el.getBoundingClientRect(); if(r.width<4||r.height<4) return false;
  var s=getComputedStyle(el); if(s.visibility==="hidden"||parseFloat(s.opacity)===0) return false;
  return el.offsetParent!==null||s.position==="fixed";
}
function visiteElement(id,e){
  var zone=e.g?document:document.getElementById("scr-"+id); if(!zone) return null;
  var l=zone.querySelectorAll(e.sel);
  for(var i=0;i<l.length;i++){ var el=e.par?l[i].parentElement:l[i]; if(visiteVisible(el)) return el; }
  return null;
}

// ── Placement de la bulle (calcul pur) ───────────────────────────────
// c = zone éclairée {x,y,w,h}, b = taille de la bulle {w,h}, v = écran {w,h}, haut = hauteur réservée en haut (en-tête).
// Rend {x,y,cote:"bas"|"haut"|"", fl} : la bulle sous la zone si elle tient, sinon au-dessus, sinon du côté le plus grand ;
// centrée sur la zone, jamais hors de l'écran ; fl = position de la flèche dans la bulle (pointe sur le centre de la zone).
function visitePlacer(c,b,v,haut){
  var M=12, G=14, H0=Math.max(M,haut||0);
  var bas=v.h-M-(c.y+c.h), dessus=c.y-H0, cote;
  if(bas>=b.h+G) cote="bas"; else if(dessus>=b.h+G) cote="haut"; else cote=bas>=dessus?"bas":"haut";
  var y=cote==="bas"?c.y+c.h+G:c.y-G-b.h;
  y=Math.max(H0,Math.min(y,v.h-M-b.h));
  var x=c.x+c.w/2-b.w/2; x=Math.max(M,Math.min(x,v.w-M-b.w));
  var fl=Math.max(22,Math.min(c.x+c.w/2-x,b.w-22));
  var recouvre=y<c.y+c.h&&y+b.h>c.y;
  return {x:Math.round(x),y:Math.round(y),cote:recouvre?"":cote,fl:Math.round(fl)};
}
// Bas de l'en-tête et haut de la barre du bas (px d'écran) : la zone éclairée et le défilement les évitent.
function visiteBords(){
  var z=(typeof gmZoom==="function")?gmZoom():1, h=0, b=innerHeight/z;
  var hd=document.querySelector(".hdr"); if(hd&&hd.offsetParent!==null){ var r=hd.getBoundingClientRect(); if(r.height&&r.top<=1) h=r.bottom/z; }
  var nv=document.getElementById("bnav-main"); if(nv&&nv.offsetParent!==null){ var q=nv.getBoundingClientRect(); if(q.height&&q.top/z>b*0.6) b=q.top/z; }
  return {haut:h,bas:b};
}
// Zone éclairée. Un élément trop haut pour laisser la place à la bulle n'est jamais coupé au milieu d'une ligne :
// on éclaire ses premiers enfants entiers (en-tête + premières lignes d'une carte, premières fiches d'une liste),
// ou on descend dans son premier enfant s'il est seul trop grand. lim = hauteur disponible (px d'écran).
function visiteRect(el,lim,z){
  var r=el.getBoundingClientRect(), top=r.top/z, bot=r.bottom/z, g=r.left/z, d=r.right/z, n=0, rad=el, partiel=false;
  while(bot-top>lim&&n<5){
    var kids=[].filter.call(el.children,function(k){ return k.getBoundingClientRect().height>2&&visiteVisible(k); });
    if(!kids.length) break;
    var fin=top;
    for(var i=0;i<kids.length;i++){ var q=kids[i].getBoundingClientRect(); if(q.bottom/z-top<=lim) fin=q.bottom/z; else break; }
    if(fin>top+24){ bot=fin; partiel=true; break; } // coupé pile sous une ligne entière
    el=kids[0]; r=el.getBoundingClientRect(); top=r.top/z; bot=r.bottom/z; g=r.left/z; d=r.right/z; rad=el; n++;
  }
  return {top:top,bot:bot,g:g,d:d,partiel:partiel,coupe:bot-top>lim+1,rayon:parseFloat(getComputedStyle(rad).borderTopLeftRadius)||0};
}
function visiteZone(el,glob,hb){
  var z=(typeof gmZoom==="function")?gmZoom():1, bd=glob?{haut:0,bas:innerHeight/z}:visiteBords();
  var vw=innerWidth/z, vh=innerHeight/z, P=6;
  var lim=Math.max(60,(bd.bas-bd.haut)-(hb||180)-50);
  var R=visiteRect(el,lim,z);
  var top=Math.max(R.top,bd.haut+2,4), bot=Math.min(R.bot,bd.bas-2,vh-4), x=Math.max(R.g,4), x2=Math.min(R.d,vw-4);
  var gx=Math.max(x-P,3), dx=Math.min(x2+P,vw-3);
  return {x:gx,y:top-P,w:dx-gx,h:bot-top+(R.partiel&&bot===R.bot?P:2*P),vw:vw,vh:vh,rayon:R.rayon?R.rayon+P:12,coupe:R.coupe};
}

// ── Affichage ────────────────────────────────────────────────────────
function visiteLancer(id,auto){
  id=id||VISITE_ECRAN;
  var liste=visitesDuRole()[id]; if(!liste) return;
  var etapes=liste.filter(function(e){ return !!visiteElement(id,e); });
  if(!etapes.length){ if(!auto&&typeof showToast==="function") showToast("Rien à montrer sur cet écran pour l'instant"); return; }
  visiteFermer();
  visiteMarquer(id);
  var ov=document.createElement("div"); ov.id="gm-visite"; ov.setAttribute("role","dialog"); ov.setAttribute("aria-modal","true"); ov.setAttribute("aria-labelledby","gv-tit");
  ov.innerHTML='<div class="gv-spot"></div><div class="gv-bulle"><div class="gv-fleche"></div>'+
    '<div class="gv-tete"><div class="gv-pts"></div><button type="button" class="gv-passer">Passer</button></div>'+
    '<div class="gv-tit" id="gv-tit"></div><div class="gv-txt"></div>'+
    '<div class="gv-btns"><button type="button" class="gv-prec">Précédent</button><button type="button" class="gv-suiv">Suivant</button></div></div>';
  document.body.appendChild(ov);
  VISITE={id:id,etapes:etapes,i:0,ov:ov};
  ov.querySelector(".gv-passer").onclick=visiteFermer;
  ov.querySelector(".gv-prec").onclick=function(){ visiteAller(VISITE.i-1); };
  ov.querySelector(".gv-suiv").onclick=function(){ if(VISITE.i>=VISITE.etapes.length-1) visiteFermer(); else visiteAller(VISITE.i+1); };
  addEventListener("resize",visiteReplacer); addEventListener("keydown",visiteClavier,true);
  visiteAller(0);
}
function visiteClavier(ev){
  if(!VISITE) return;
  if(ev.key==="Escape"){ ev.preventDefault(); visiteFermer(); }
  else if(ev.key==="ArrowRight"){ ev.preventDefault(); VISITE.ov.querySelector(".gv-suiv").click(); }
  else if(ev.key==="ArrowLeft"&&VISITE.i>0){ ev.preventDefault(); visiteAller(VISITE.i-1); }
}
function visiteAller(i){
  var V=VISITE; if(!V||i<0||i>=V.etapes.length) return;
  V.i=i;
  var e=V.etapes[i], el=visiteElement(V.id,e), ov=V.ov, n=V.etapes.length;
  ov.querySelector(".gv-tit").textContent=e.t;
  ov.querySelector(".gv-txt").textContent=e.d;
  ov.querySelector(".gv-pts").innerHTML=V.etapes.map(function(_,k){ return '<span class="'+(k===i?"on":"")+'"></span>'; }).join("");
  ov.querySelector(".gv-prec").style.display=i?"":"none";
  ov.querySelector(".gv-suiv").textContent=i===n-1?"Terminé":"Suivant";
  ov.classList.add("gv-bouge");
  if(el&&!e.g){
    var r=el.getBoundingClientRect(), z=(typeof gmZoom==="function")?gmZoom():1, bd=visiteBords();
    el.style.scrollMarginTop=(bd.haut+14)+"px"; el.style.scrollMarginBottom=(innerHeight/z-bd.bas+14)+"px";
    el.scrollIntoView({block:(r.height/z>(bd.bas-bd.haut)*0.5)?"start":"center",inline:"nearest"});
    el.style.scrollMarginTop=""; el.style.scrollMarginBottom="";
  }
  // On place après le défilement (deux images), puis une seconde fois quand tout est posé.
  requestAnimationFrame(function(){ requestAnimationFrame(function(){ visiteReplacer(); ov.classList.remove("gv-bouge"); setTimeout(visiteReplacer,260); setTimeout(visiteReplacer,900); }); }); // 900 : téléphone lent, page encore en mouvement
  setTimeout(function(){ var s=ov.querySelector(".gv-suiv"); if(s&&VISITE===V) try{ s.focus({preventScroll:true}); }catch(x){} },60);
}
function visiteReplacer(){
  var V=VISITE; if(!V) return;
  var e=V.etapes[V.i], el=visiteElement(V.id,e);
  if(!el) return;
  var bu0=V.ov.querySelector(".gv-bulle"), z0=(typeof gmZoom==="function")?gmZoom():1;
  bu0.style.width=Math.min(330,innerWidth/z0-24)+"px";
  var c=visiteZone(el,e.g,bu0.offsetHeight), sp=V.ov.querySelector(".gv-spot"), bu=V.ov.querySelector(".gv-bulle"), fl=V.ov.querySelector(".gv-fleche");
  sp.style.left=c.x+"px"; sp.style.top=c.y+"px"; sp.style.width=c.w+"px"; sp.style.height=c.h+"px";
  sp.style.borderRadius=Math.min(c.rayon,c.h/2,22)+"px";
  V.coupe=c.coupe;
  var w=Math.min(330,c.vw-24); bu.style.width=w+"px";
  var haut=visiteBords().haut+8;
  if(c.y<haut) haut=0; // l'élément est lui-même dans l'en-tête
  var p=visitePlacer(c,{w:w,h:bu.offsetHeight},{w:c.vw,h:c.vh},haut);
  bu.style.left=p.x+"px"; bu.style.top=p.y+"px";
  fl.className="gv-fleche"+(p.cote?" gv-"+p.cote:""); fl.style.left=(p.fl-8)+"px";
}
function visiteFermer(){
  if(!VISITE) return;
  removeEventListener("resize",visiteReplacer); removeEventListener("keydown",visiteClavier,true);
  var ov=VISITE.ov; VISITE=null;
  ov.classList.add("gv-fin"); setTimeout(function(){ if(ov.parentNode) ov.parentNode.removeChild(ov); },180);
}
// Pour Jarvis : la bulle est-elle dans l'écran, à côté de la zone éclairée (sans la couvrir), flèche dessus ?
function visiteVerifier(){
  var V=VISITE; if(!V) return "aucune visite ouverte";
  var z=(typeof gmZoom==="function")?gmZoom():1, vw=innerWidth/z, vh=innerHeight/z;
  var b=V.ov.querySelector(".gv-bulle").getBoundingClientRect(), s=V.ov.querySelector(".gv-spot").getBoundingClientRect();
  var B={l:b.left/z,t:b.top/z,r:b.right/z,b:b.bottom/z}, S={l:s.left/z,t:s.top/z,r:s.right/z,b:s.bottom/z};
  var e=V.etapes[V.i], qui="étape "+(V.i+1)+" « "+e.t+" »";
  if(B.l<2||B.t<2||B.r>vw-2||B.b>vh-2) return qui+" : bulle hors de l'écran";
  if(V.coupe) return qui+" : l'élément montré est coupé au milieu";
  var cote=V.ov.querySelector(".gv-fleche").className;
  if(/gv-(bas|haut)/.test(cote)){
    if(B.t<S.b-1&&B.b>S.t+1) return qui+" : la bulle cache l'élément montré";
    var cx=(S.l+S.r)/2, f=V.ov.querySelector(".gv-fleche").getBoundingClientRect(), fx=(f.left+f.right)/2/z;
    if(Math.abs(fx-Math.max(B.l+22,Math.min(cx,B.r-22)))>3) return qui+" : la flèche ne pointe pas sur l'élément";
  }
  return "";
}
