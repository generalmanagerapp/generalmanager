/* ASMB Basket — Service Worker
   Objectif : permettre le lancement hors-ligne SANS jamais bloquer sur une vieille version.
   Stratégie :
     - index.html + version.json : network-first (on prend le réseau si dispo, sinon le cache).
       Comme ça une nouvelle version est toujours récupérée quand il y a du réseau.
     - le reste (manifest, cdn) : cache-first (rapide, et suffisant hors-ligne).
   Le cache est versionné : à chaque nouvelle version poussée, on change CACHE_NAME
   (via le paramètre ?v= transmis à l'enregistrement), ce qui purge l'ancien cache. */

const VERSION = new URL(self.location).searchParams.get('v') || 'base';
const CACHE_NAME = 'asmb-' + VERSION;

// ═══ NOTIFICATIONS PUSH (Firebase Cloud Messaging) ═══════════════════════
// Ce service worker (déjà enregistré pour le mode hors-ligne) sert aussi à
// recevoir les push : on y importe le SDK compat FCM, qui s'abonne lui-même
// à l'événement 'push' et affiche la notif via onBackgroundMessage. Pas besoin
// d'un fichier firebase-messaging-sw.js séparé ni d'un listener 'push' manuel.
importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/12.19.0/firebase-messaging-compat.js');
firebase.initializeApp({
  apiKey: "AIzaSyAv5azCx_NU0kgRflnFBetaqqWN7ahi8TQ",
  authDomain: "asmb-app.firebaseapp.com",
  projectId: "asmb-app",
  storageBucket: "asmb-app.firebasestorage.app",
  messagingSenderId: "786817375628",
  appId: "1:786817375628:web:3db013af1adab9e8ab8aa9"
});
try{
  const messaging = firebase.messaging();
  messaging.onBackgroundMessage(function(payload){
    // Nos envois contiennent déjà un bloc « notification » : Firebase l'affiche tout seul.
    // En l'affichant aussi ici, la personne recevait chaque notification en double.
    if (payload && payload.notification) return;
    var n = (payload && payload.notification) || {};
    self.registration.showNotification(n.title || 'Nouveau message', {
      body: n.body || '',
      icon: './icon-192.png',
      badge: './badge-96.png',
      data: { url: (payload.data && payload.data.url) || './' }
    });
  });
}catch(e){ /* FCM non supporté sur ce navigateur : le reste du SW fonctionne quand même */ }

self.addEventListener('notificationclick', function (event) {
  event.notification.close();
  var d = event.notification.data || {};
  var fcm = (d.FCM_MSG && d.FCM_MSG.data) || {};
  var conv = d.conv || fcm.conv || '';
  var url = d.url || fcm.url || './';
  // Notification d'une conversation : on emmène directement dedans (canal ou message privé).
  if (conv && url.indexOf('conv=') < 0) url += (url.indexOf('?') < 0 ? '?' : '&') + 'conv=' + encodeURIComponent(conv);
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
      for (var i = 0; i < list.length; i++) {
        if ('focus' in list[i]) {
          if (conv) { try { list[i].postMessage({ type: 'gm-open', conv: conv }); } catch (e) {} }
          return list[i].focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(url);
    })
  );
});

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  './version.json',
  './css/style.css',
  './css/bulle.css',
  './css/gm3.css',
  './css/bureau-nuit.css',
  './favicon.ico',
  './icon-192.png',
  './badge-96.png',
  './icon-512.png',
  './apple-touch-icon-180.png',
  './js/sw-register.js',
  './js/00b-erreurs.js',
  './js/03d-premiers-pas.js',
  './js/06i-activation.js',
  './js/06j-adherent.js',
  './js/08c-couleur-roue.js',
  './js/08d-corbeille.js',
  './js/08e-signature.js',
  './js/12b-planning-alertes.js',
  './js/12c-indispos.js',
  './js/12d-planning-reglages.js',
  './js/14n-eval-stage.js',
  './js/14na-bilan-stage.js',
  './js/09h-liste.js',
  './js/14o-responsable-evt.js',
  './js/14p-championnats.js',
  './js/14q-tirage-table.js',
  './js/14r-dossier-evt.js',
  './js/14s-reponses.js',
  './js/14t-convocation.js',
  './js/14j-stats-calcul.js',
  './js/14k-stats-saisie.js',
  './js/14l-stats-fiche.js',
  './js/14m-stats-ecrans.js',
  './js/15e-documents-club.js',
  './js/15f-projets.js',
  './js/17-sponsors.js',
  './js/17b-factures.js',
  './js/17c-crm.js',
  './js/17j-page-club.js',
  './js/17c-convention.js',
  './js/20c-pf-compta.js',
  './js/25-demo.js',
  './js/00-i18n.js',
  './i18n/en.json',
  './i18n/ar.json',
  './i18n/es.json',
  './i18n/it.json',
  './i18n/de.json',
  './i18n/vocab-asmb.json',
  './js/firebase-init.js',
  './js/01-config.js',
  './js/02-formation-cycles.js',
  './js/02b-formation-u15.js',
  './js/02c-formation-u17m.js',
  './js/02d-formation-u18f.js',
  './js/02e-formation-u21m.js',
  './js/03-nav-portal.js',
  './js/03b-bureau.js',
  './js/03c-icones.js',
  './js/03d-accueil-ordre.js',
  './js/03e-style3.js',
  './js/03f-rubriques.js',
  './js/03g-bureau-nuit.js',
  './js/03c-bureau-accueil.js',
  './js/04-formation-ui.js',
  './js/05-animations.js',
  './js/05b-anim-bibliotheque.js',
  './js/05c-anim-generateur.js',
  './js/06-licences.js',
  './js/06b-reinscription.js',
  './js/06c-essais.js',
  './js/06d-cheques.js',
  './js/06e-aides.js',
  './js/06m-factures-adhesion.js',
  './js/06n-facture-modele.js',
  './js/06n-rappel-cotisation.js',
  './js/06o-familles.js',
  './js/06f-import.js',
  './js/06g-photos.js',
  './js/06h-roles.js',
  './js/06i-trombi-pdf.js',
  './js/06j-dossier.js',
  './js/06k-papiers.js',
  './js/06l-carte.js',
  './js/07-presences.js',
  './js/08-parametres.js',
  './js/08b-abonnement.js',
  './js/09-ui-modales.js',
  './js/09b-saisie-dates.js',
  './js/09c-bouton-plus.js',
  './js/09d-recherche.js',
  './js/09e-rappels-jour.js',
  './js/09f-anniversaire.js',
  './js/09g-visite.js',
  './js/09h-installer.js',
  './js/10-annuaire-galerie.js',
  './js/11-admin.js',
  './js/11d-bureau.js',
  './js/11e-secretariat.js',
  './js/12-equipes-planning.js',
  './js/13-firestore-sync.js',
  './js/14-evenements.js',
  './js/14b-billetterie.js',
  './js/14b-jours.js',
  './js/14ba-ajout-licencies.js',
  './js/14c-entree.js',
  './js/14d-affiche.js',
  './js/14d2-affiche-famille.js',
  './js/14u-affiche-match.js',
  './js/14y-affiche-libre.js',
  './js/14z-ag.js',
  './js/14z-ag-diapo.js',
  './js/14z-ag-pv-modele.js',
  './js/14z-ag-pv.js',
  './js/14v-composition.js',
  './js/14w-plaquette.js',
  './js/14x-plateau.js',
  './js/14xb-plateau-groupes.js',
  './js/14v-benevole-espace.js',
  './js/14e-tournoi.js',
  './js/14f-tournoi-jourj.js',
  './js/14yg-tournoi-club.js',
  './js/14fa-inscription-equipe.js',
  './js/14g-benevoles.js',
  './js/14h-tournoi-plan.js',
  './js/14i-tournoi-joueurs.js',
  './js/14yb-tournoi-sponsors.js',
  './js/14yc-tournoi-fin.js',
  './js/14yd-tournoi-finales.js',
  './js/14ye-tournoi-prevision.js',
  './js/14yf-tournoi-scenario.js',
  './js/14yf-tournoi-prives.js',
  './js/15-compta-inventaire.js',
  './js/15b-compta-plan.js',
  './js/15c-compta-ticket.js',
  './js/15d-compta-bilan.js',
  './js/15h-compta-virements.js',
  './js/15i-compta-sections.js',
  './js/15j-documents-signer.js',
  './js/16-communaute.js',
  './js/16b-messagerie.js',
  './js/16c-programmes.js',
  './js/16d-signalements.js',
  './js/17-poles.js',
  './js/17b-poles-joueurs.js',
  './js/17c-poles-fiche.js',
  './js/17d-poles-club.js',
  './js/17e-entrainements.js',
  './js/17f-serie-3x3.js',
  './js/17g-pole-3x3.js',
  './js/17h-regles-3x3.js',
  './js/17i-serie-page.js',
  './js/18-auth.js',
  './js/18c-mes-clubs.js',
  './js/18d-securite.js',
  './js/18e-majeur.js',
  './js/18f-reglages-compte.js',
  './js/18g-clair-sombre.js',
  './js/19-profils.js',
  './js/19b-accueil-coach.js',
  './js/19c-accueil-parent.js',
  './js/19d-accueil-joueur.js',
  './js/19e-jour-match-coach.js',
  './js/19g-pointer-score.js',
  './js/19f-accueil-benevole.js',
  './js/20-parent-tabs.js',
  './js/20a-raccourcis.js',
  './js/20b-plateforme.js',
  './js/21-main.js',
  './js/22-push.js',
  './js/23-export.js',
  './js/23b-bilan-saison.js',
  './js/24-independant.js',
  './js/24b-independant-argent.js',
  './js/24c-independant-abonnement.js',
  './js/24d-independant-recus.js',
  './js/24e-independant-stats.js',
  './legal/mentions-legales.html',
  './legal/confidentialite.html',
  './legal/cgu.html',
  './legal/cgv.html',
  './legal/contrat-sous-traitance.html',
  './legal/contrat-sous-traitance-independant.html'
];

self.addEventListener('install', function (event) {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then(function (cache) {
      // addAll échoue si une ressource manque ; on précache une par une pour être tolérant.
      // cache:'reload' contourne le cache HTTP du navigateur : sans ça, une nouvelle version
      // peut se precacher avec les anciens fichiers encore valides cote HTTP.
      return Promise.all(PRECACHE.map(function (url) {
        return cache.add(new Request(url, { cache: 'reload' }))
          .catch(function () { return cache.add(url).catch(function () { /* ressource absente */ }); });
      }));
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (names) {
      return Promise.all(
        names.filter(function (n) { return n !== CACHE_NAME; })
             .map(function (n) { return caches.delete(n); })
      );
    }).then(function () { return self.clients.claim(); })
  );
});

function isHtmlOrVersion(url) {
  // Le code de l'appli (JS, CSS, traductions) est aussi pris sur le réseau en priorité :
  // sinon l'appli installée mélange d'anciens fichiers (cache) avec la nouvelle page → écran vide.
  if (url.origin === self.location.origin && /\.(js|css|json)$/.test(url.pathname) && !/manifest\.json$/.test(url.pathname)) return true;
  return url.pathname.endsWith('/') ||
         url.pathname.endsWith('/index.html') ||
         url.pathname.endsWith('index.html') ||
         url.pathname.endsWith('version.json');
}

// Réseau qui traîne : au lieu d'un écran blanc sans fin, on sert la copie de l'appareil. Quand c'est la page
// qui traîne, ses fichiers viennent aussi de la copie (20 s) pour ne pas mélanger deux versions.
const DELAI_PAGE = 3500, DELAI_FICHIER = 6000;
let lentJusqua = 0;

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;

  var url = new URL(req.url);

  // On ne gère que le même origine ; le reste (Firebase, gstatic, cdn) passe au réseau direct.
  var sameOrigin = url.origin === self.location.origin;

  // Ne jamais mettre en cache Firebase / Firestore (données live)
  if (/firestore|googleapis|firebaseio|gstatic/.test(url.hostname)) {
    return; // laisse le navigateur gérer
  }

  if (sameOrigin && isHtmlOrVersion(url)) {
    // network-first : évite de rester bloqué sur une vieille version
    var page = req.mode === 'navigate';
    var chemin = url.pathname;
    var appli = page && (/^\/$/.test(chemin) || /^\/([^\/]+\/)?index\.html$/.test(chemin) && !/^\/(tournoi|buvette|benevole|formation|fil|bilan)\//.test(chemin));
    var copieLocale = function () {
      return page ? (appli ? caches.match('./index.html') : caches.match(req)) : caches.match(req);
    };
    var servieDuCache = false;
    var reseau = fetch(req).then(function (res) {
        // Un fichier de l'appli qui revient en HTML (page d'erreur) : on le traite comme un échec.
        if (req.mode !== 'navigate' && /\.(js|css)$/.test(url.pathname) && /text\/html/i.test(res.headers.get('content-type') || '')) throw new Error('html');
        if (res && res.ok && !servieDuCache) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    // version.json n'a pas de copie utile : il attend le réseau.
    var avecDelai = /version\.json$/.test(chemin) ? reseau : new Promise(function (ok, ko) {
      var fini = false;
      var attente = !page && Date.now() < lentJusqua ? 0 : (page ? DELAI_PAGE : DELAI_FICHIER);
      var minuteur = setTimeout(function () {
        copieLocale().then(function (hit) {
          if (!hit || fini) return; // rien en copie : on continue d'attendre le réseau
          fini = true; servieDuCache = true;
          if (page) lentJusqua = Date.now() + 20000;
          ok(hit);
        });
      }, attente);
      reseau.then(function (res) { if (fini) return; fini = true; clearTimeout(minuteur); ok(res); },
        function (e) { if (fini) return; fini = true; clearTimeout(minuteur); ko(e); });
    });
    event.respondWith(
      avecDelai.catch(function () {
        return caches.match(req).then(function (hit) {
          if (hit) return hit;
          // Un fichier de l'appli (script, style, traduction) : une seconde tentative réseau,
          // puis un vrai échec. Jamais la page d'accueil à sa place (sinon « Unexpected token '<' »).
          if (req.mode !== 'navigate' && /\.(js|css|json)$/.test(url.pathname)) {
            return new Promise(function (ok) { setTimeout(ok, 800); })
              .then(function () { return fetch(new Request(req, { cache: 'reload' })); })
              .catch(function () { return Response.error(); });
          }
          // Repli sur l'appli du club SEULEMENT pour l'appli elle-même. Les autres pages du site
          // (formation, tournoi, buvette, bénévole, fil...) ne doivent jamais afficher
          // l'écran de connexion du club quand le réseau coupe un instant.
          var racine = url.pathname === '/' || /\/index\.html$/.test(url.pathname) && url.pathname.split('/').length <= 2;
          if (req.mode === 'navigate' && !racine) {
            return new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Connexion perdue</title><body style="font-family:system-ui;text-align:center;padding:48px 20px;color:#0f1c36"><h2>Connexion perdue</h2><p>Reviens en ligne puis rafraîchis la page.</p><p><button onclick="location.reload()" style="font-size:16px;padding:12px 22px;border:0;border-radius:10px;background:#0f1c36;color:#fff">Réessayer</button></p>', { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } });
          }
          return caches.match('./index.html');
        });
      })
    );
    return;
  }

  // cache-first pour le reste des ressources same-origin + cdn statiques
  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      // Un script/style/JSON qui revient en HTML (page d'erreur, déploiement en cours) ne doit jamais
      // être gardé ni servi comme tel : on retente une fois depuis le réseau, sans le cache HTTP.
      var attendu = sameOrigin && /\.(js|css|json)$/.test(url.pathname);
      var mauvais = function (r) { return attendu && r && /text\/html/i.test(r.headers.get('content-type') || ''); };
      return fetch(req).then(function (res) {
        if (mauvais(res)) return fetch(new Request(req, { cache: 'reload' }));
        return res;
      }).then(function (res) {
        if (res && res.status === 200 && !mauvais(res) && (sameOrigin || url.protocol === 'https:')) {
          var copy = res.clone();
          caches.open(CACHE_NAME).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () { return hit; });
    })
  );
});
