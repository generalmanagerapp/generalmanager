/* ===== functions/index.js — Cloud Functions (notifications push) =====
   Un seul déclencheur pour l'instant : un nouveau message dans un canal
   Communauté notifie tous les abonnés push du club, sauf son auteur.
   Se déclenche automatiquement à l'écriture Firestore — rien côté client
   n'a besoin d'appeler cette fonction (voir js/22-push.js et sendMsg dans
   js/16-communaute.js). */

const { appareilsDe, portentJeton, signature, appareilsPerdus, passagere } = require("./appareils");
const { trnDoublon, trnPlace, telNet } = require("./trn-doublon");
const { onDocumentCreated, onDocumentUpdated, onDocumentDeleted, onDocumentWritten } = require("firebase-functions/v2/firestore");
const { onRequest } = require("firebase-functions/v2/https");
const { setGlobalOptions } = require("firebase-functions/v2");
const admin = require("firebase-admin");
const { getFirestore, FieldValue, FieldPath, Timestamp } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { getMessaging } = require("firebase-admin/messaging");
const crypto = require("crypto");

admin.initializeApp();
const db = getFirestore();

// Région proche de la majorité des utilisateurs visés (club basé en France).
const { presenceDe, santeDe } = require("./evt-presences");
const { joursDuStage, saisonDe, ficheDe } = require("./bilan-stage");
setGlobalOptions({ region: "europe-west1", maxInstances: 10 });

// ── Plusieurs clubs pour un même compte ───────────────────────────────────
// users/{uid} = le club actif (comme avant, toutes les règles s'appuient dessus).
// Pour chaque autre club de la personne, une copie de sa fiche : users/{uid}__{clubId}
// (copie:true), écrite par le serveur seul. Le club la voit dans ses listes comme
// n'importe quel compte, son dirigeant peut y changer les accès ; elle redevient la
// fiche active quand la personne revient sur ce club (fonction clubCompte).
// users/{uid}/clubs/{clubId} = la liste « Mes clubs » (nom, rôles), lue par la personne seule.
function estCopie(id) { return String(id).indexOf("__") > 0; }
function uidDeId(id) { id = String(id); const i = id.indexOf("__"); return i > 0 ? id.slice(0, i) : id; }
function uidDe(doc) { return uidDeId(doc.id); }

// ── Image de droite des notifications : le logo du club ─────────────────
// Le logo est enregistré dans la fiche du club (image intégrée). Une notification a besoin d'une adresse web :
// cette fonction publique renvoie le logo du club (même logo que sur les pages publiques d'inscription).
// Sans logo, 404 : le téléphone affiche alors sa lettre par défaut.
const URL_LOGO_CLUB = "https://europe-west1-asmb-app.cloudfunctions.net/logoClub";
const URL_LOGO_GM = "https://generalmanagerapp.fr/icon-192.png";
function webpushClub(clubId, plus) {
  const w = Object.assign({ fcmOptions: { link: "./" } }, plus || {});
  // Google demande une adresse complète (https) pour le lien ouvert au toucher.
  if (w.fcmOptions.link) w.fcmOptions = { link: new URL(w.fcmOptions.link, "https://generalmanagerapp.fr/").href };
  w.notification = { icon: clubId ? URL_LOGO_CLUB + "?c=" + encodeURIComponent(clubId) : URL_LOGO_GM };
  return w;
}
// ── Langue des notifications ──────────────────────────────────────────────
// Chaque appareil enregistre sa langue avec son abonnement (push_subscriptions/{uid}.langue,
// js/22-push.js). Seuls les textes fixes sont traduits : ce que les gens écrivent (messages,
// noms, postes, titres d'événements) reste tel quel. Langue absente ou inconnue : français.
// Les alertes Plateforme (super admin) restent en français.
const NOTIF_LANGUES = ["en", "ar", "es", "it", "de"];
const NOTIF_TXT = {
  "Page du club à mettre à jour": ["Club page needs an update", "صفحة النادي تحتاج إلى تحديث", "Actualice la página del club", "Aggiornare la pagina del club", "Vereinsseite aktualisieren"],
  "Elle n'a pas changé depuis plus d'un mois.": ["It hasn't changed for over a month.", "لم تتغير منذ أكثر من شهر.", "No ha cambiado desde hace más de un mes.", "Non cambia da più di un mese.", "Sie wurde seit über einem Monat nicht geändert."],
  "Votre facture est prête": ["Your invoice is ready", "فاتورتك جاهزة", "Su factura está lista", "La sua fattura è pronta", "Ihre Rechnung ist fertig"],
  "Un bénévole ne peut pas venir": ["A volunteer can't come", "متطوع لا يستطيع الحضور", "Un voluntario no puede venir", "Un volontario non può venire", "Eine Helferin / ein Helfer kann nicht kommen"],
  "Votre enfant est bénévole": ["Your child volunteered", "ابنك تطوّع", "Su hijo se ha apuntado como voluntario", "Suo figlio si è offerto come volontario", "Ihr Kind hat sich als Helfer eingetragen"],
  "Un parent refuse une inscription": ["A parent declined a sign-up", "ولي أمر رفض تسجيلاً", "Un padre rechaza una inscripción", "Un genitore rifiuta un'iscrizione", "Ein Elternteil lehnt eine Anmeldung ab"],
  "Nouvelle tâche du bureau": ["New committee task", "مهمة جديدة للمكتب", "Nueva tarea de la directiva", "Nuovo compito del direttivo", "Neue Aufgabe vom Vorstand"],
  "C'est demain": ["It's tomorrow", "الموعد غدًا", "Es mañana", "È domani", "Morgen ist es so weit"],
  "Rappel bénévole": ["Volunteer reminder", "تذكير للمتطوع", "Recordatorio de voluntario", "Promemoria volontario", "Helfer-Erinnerung"],
  "Nouveau message": ["New message", "رسالة جديدة", "Nuevo mensaje", "Nuovo messaggio", "Neue Nachricht"],
  "Prochain match": ["Next match", "المباراة القادمة", "Próximo partido", "Prossima partita", "Nächstes Spiel"],
  "Match avancé": ["Match moved earlier", "تم تقديم المباراة", "Partido adelantado", "Partita anticipata", "Spiel vorverlegt"],
  "Match retardé": ["Match delayed", "تم تأخير المباراة", "Partido retrasado", "Partita rinviata", "Spiel verschoben"],
  "nouvelle heure": ["new time", "الوقت الجديد", "nueva hora", "nuovo orario", "neue Zeit"],
  "au lieu de": ["instead of", "بدلاً من", "en lugar de", "invece di", "statt"],
  "Terrain": ["Court", "الملعب", "Pista", "Campo", "Feld"],
  "Souci à la table de marque": ["Problem at the scorer's table", "مشكلة عند طاولة التسجيل", "Problema en la mesa de anotación", "Problema al tavolo di segnapunti", "Problem am Kampfgericht"],
  "problème de score": ["score problem", "مشكلة في النتيجة", "problema con el marcador", "problema con il punteggio", "Problem mit dem Spielstand"],
  "problème de chrono": ["clock problem", "مشكلة في المؤقّت", "problema con el cronómetro", "problema con il cronometro", "Problem mit der Uhr"],
  "souci avec une équipe": ["issue with a team", "مشكلة مع فريق", "problema con un equipo", "problema con una squadra", "Problem mit einer Mannschaft"],
  "besoin d'aide au terrain": ["help needed at the court", "نحتاج مساعدة في الملعب", "se necesita ayuda en la pista", "serve aiuto al campo", "Hilfe am Feld nötig"],
  "contre": ["vs", "ضد", "contra", "contro", "gegen"],
  "Joyeux anniversaire !": ["Happy birthday!", "عيد ميلاد سعيد!", "¡Feliz cumpleaños!", "Buon compleanno!", "Alles Gute zum Geburtstag!"],
  "Tu as 18 ans : ton compte passe en adulte. Ouvre l'appli, une surprise t'attend.": ["You're 18: your account is now an adult account. Open the app, a surprise is waiting for you.", "أصبح عمرك 18 سنة: حسابك صار حساب بالغ. افتح التطبيق، مفاجأة بانتظارك.", "Tienes 18 años: tu cuenta pasa a adulta. Abre la app, te espera una sorpresa.", "Hai 18 anni: il tuo account diventa da adulto. Apri l'app, ti aspetta una sorpresa.", "Du bist 18: dein Konto ist jetzt ein Erwachsenenkonto. Öffne die App, eine Überraschung wartet auf dich."],
  "Joueur passé majeur": ["Player now an adult", "لاعب أصبح بالغًا", "Jugador ya mayor de edad", "Giocatore diventato maggiorenne", "Spieler jetzt volljährig"],
  "a 18 ans : son compte a maintenant les droits d'un adulte.": ["is 18: their account now has adult rights.", "بلغ 18 سنة: حسابه صار له صلاحيات البالغ.", "tiene 18 años: su cuenta tiene ahora los derechos de un adulto.", "ha 18 anni: il suo account ha ora i diritti di un adulto.", "ist 18: das Konto hat jetzt die Rechte eines Erwachsenen."],
  "Communauté": ["Community", "المجتمع", "Comunidad", "Community", "Community"],
  "Message privé": ["Private message", "رسالة خاصة", "Mensaje privado", "Messaggio privato", "Private Nachricht"],
  "message privé": ["private message", "رسالة خاصة", "mensaje privado", "messaggio privato", "private Nachricht"],
  "📄 a partagé un document": ["📄 shared a document", "📄 شارك مستندًا", "📄 ha compartido un documento", "📄 ha condiviso un documento", "📄 hat ein Dokument geteilt"],
  "📷 a partagé une photo": ["📷 shared a photo", "📷 شارك صورة", "📷 ha compartido una foto", "📷 ha condiviso una foto", "📷 hat ein Foto geteilt"],
  "🎤 Message vocal": ["🎤 Voice message", "🎤 رسالة صوتية", "🎤 Mensaje de voz", "🎤 Messaggio vocale", "🎤 Sprachnachricht"],
  "Championnat": ["Championship", "البطولة", "Campeonato", "Campionato", "Meisterschaft"],
  "Classement": ["Standings", "الترتيب", "Clasificación", "Classifica", "Tabelle"],
  "Votre rôle a changé": ["Your role has changed", "تغيّر دورك", "Tu función ha cambiado", "Il tuo ruolo è cambiato", "Ihre Rolle hat sich geändert"],
  "Vous êtes bénévole": ["You are volunteering", "أنت متطوع", "Eres voluntario", "Sei volontario", "Sie sind als Helfer eingeteilt"],
  "bénévole": ["volunteer", "متطوع", "voluntario", "volontario", "Helfer"],
  "événement du club": ["club event", "فعالية النادي", "evento del club", "evento del club", "Vereinsveranstaltung"],
  "Convocation à envoyer": ["Squad to announce", "قائمة اللاعبين لم تُرسل", "Convocatoria por enviar", "Convocazione da inviare", "Aufstellung noch zu senden"],
  "Test de notification": ["Notification test", "اختبار الإشعارات", "Prueba de notificación", "Test di notifica", "Benachrichtigungstest"],
  "Si tu vois ceci, les messages du club t'arriveront.": ["If you can see this, club messages will reach you.", "إذا رأيت هذا، فستصلك رسائل النادي.", "Si ves esto, te llegarán los mensajes del club.", "Se vedi questo, i messaggi del club ti arriveranno.", "Wenn du das siehst, erreichen dich die Nachrichten des Vereins."],
  // rôles, profils du bureau, modules (mêmes mots que l'appli, i18n/<langue>.json)
  "Dirigeant": ["Director", "مسيّر", "Directivo", "Dirigente", "Vorstand"],
  "Coach": ["Coach", "مدرب", "Entrenador", "Allenatore", "Trainer"],
  "Parent": ["Parent", "وليّ أمر", "Padre/Madre", "Genitore", "Elternteil"],
  "Joueur": ["Player", "لاعب", "Jugador", "Giocatore", "Spieler"],
  "Bureau": ["Board", "المكتب", "Junta", "Direttivo", "Vorstand"],
  "Trésorier": ["Treasurer", "أمين المال", "Tesorero/a", "Tesoriere", "Kassenwart"],
  "Secrétaire": ["Secretary", "الكاتب العام", "Secretario/a", "Segretario/a", "Schriftführer/in"],
  "Membre du bureau": ["Board member", "عضو المكتب", "Miembro de la junta", "Membro del direttivo", "Vorstandsmitglied"],
  "Accès & invitations": ["Access & invitations", "الوصول والدعوات", "Accesos e invitaciones", "Accessi e inviti", "Zugänge & Einladungen"],
  "Paramètres": ["Settings", "الإعدادات", "Ajustes", "Impostazioni", "Einstellungen"],
  "Licences": ["Licences", "الرخص", "Licencias", "Tessere", "Lizenzen"],
  "Inscriptions": ["Registrations", "التسجيلات", "Inscripciones", "Iscrizioni", "Anmeldungen"],
  "Équipes": ["Teams", "الفرق", "Equipos", "Squadre", "Mannschaften"],
  "Planning": ["Schedule", "البرنامج", "Planificación", "Programma", "Plan"],
  "Documents": ["Documents", "المستندات", "Documentos", "Documenti", "Dokumente"],
  "Accès coach": ["Coach access", "وصول المدرب", "Acceso entrenador", "Accesso allenatore", "Trainerzugang"],
  "Avis & suggestions": ["Feedback & suggestions", "الآراء والاقتراحات", "Opiniones y sugerencias", "Opinioni e suggerimenti", "Feedback & Vorschläge"],
  "Fiches reçues": ["Forms received", "الاستمارات المستلمة", "Fichas recibidas", "Schede ricevute", "Erhaltene Formulare"],
  "Comptabilité": ["Accounting", "المحاسبة", "Contabilidad", "Contabilità", "Buchhaltung"],
  "Sponsors & Partenaires": ["Sponsors & Partners", "الرعاة والشركاء", "Patrocinadores y socios", "Sponsor e partner", "Sponsoren & Partner"],
  "Notes de frais": ["Expense claims", "المصاريف", "Notas de gastos", "Note spese", "Spesenabrechnungen"],
  "Inventaire": ["Inventory", "الجرد", "Inventario", "Inventario", "Inventar"],
  "Nouvelle phase trouvée": ["New phase found", "تم العثور على مرحلة جديدة", "Nueva fase encontrada", "Nuova fase trovata", "Neue Phase gefunden"],
  "à confirmer dans Compétition": ["to confirm in Competition", "بانتظار التأكيد في المنافسة", "por confirmar en Competición", "da confermare in Competizione", "in Wettbewerb bestätigen"],
  "Message signalé": ["Message reported", "تم الإبلاغ عن رسالة", "Mensaje denunciado", "Messaggio segnalato", "Nachricht gemeldet"],
  "Ouvrez Communauté pour le voir.": ["Open Community to see it.", "افتح المجتمع لرؤيتها.", "Abra Comunidad para verlo.", "Apri Comunità per vederlo.", "Öffnen Sie Community, um sie zu sehen."],
  "Parrainage : 1 mois offert": ["Referral: 1 free month", "الإحالة: شهر مجاني", "Padrinazgo: 1 mes gratis", "Presentazione: 1 mese gratis", "Empfehlung: 1 Gratismonat"],
  "vient de s'abonner : vous gagnez 1 mois offert sur votre abonnement.": ["has just subscribed: you earn 1 free month on your subscription.", "اشترك للتو: تربح شهراً مجانياً في اشتراكك.", "acaba de suscribirse: ganas 1 mes gratis en tu suscripción.", "si è appena abbonato: guadagni 1 mese gratis sul tuo abbonamento.", "hat gerade abonniert: du bekommst 1 Gratismonat auf dein Abo."]
};
const notifLangue = (l) => (NOTIF_LANGUES.includes(l) ? l : "fr");
function tn(lang, fr) {
  const t = NOTIF_TXT[fr], i = NOTIF_LANGUES.indexOf(lang);
  return (t && i >= 0 && t[i]) || fr;
}
const NOTIF_ET = { fr: "et", en: "and", ar: "و", es: "y", it: "e", de: "und" };
function listeLangue(a, lang) {
  if (a.length <= 1) return a[0] || "";
  if (lang === "ar") return a.slice(0, -1).join("، ") + " و" + a[a.length - 1];   // « و » collé au mot suivant
  return a.slice(0, -1).join(", ") + " " + (NOTIF_ET[lang] || "et") + " " + a[a.length - 1];
}
// Rang au classement : 1er/2e (fr), 1st/2nd (en), 1.º (es), 1° (it), 1. (de), 1 (ar).
function rangLangue(n, lang) {
  if (lang === "en") { const d = n % 10, c = n % 100; return n + ((c >= 11 && c <= 13) ? "th" : d === 1 ? "st" : d === 2 ? "nd" : d === 3 ? "rd" : "th"); }
  if (lang === "es") return n + ".º";
  if (lang === "it") return n + "°";
  if (lang === "de") return n + ".";
  if (lang === "ar") return String(n);
  return n + (n === 1 ? "er" : "e");
}
const jetonMort = (c) => c === "messaging/registration-token-not-registered" || c === "messaging/invalid-registration-token";
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
// Tous les appareils d'une fiche d'abonnement (téléphone, ordinateur…), prêts à recevoir.
function entreesDe(snap) {
  const d = snap && snap.exists ? snap.data() || {} : null;
  return d ? appareilsDe(d).map((a) => Object.assign(a, { ref: snap.ref, copie: !!d.copieDe })) : [];
}
// Envoi avec nouvel essai si Google a un raté passager (3 essais). Chaque échec est écrit dans les journaux : avant, une
// notification perdue ne laissait aucune trace. Renvoie une réponse par message.
async function envoyerSur(messages, quoi) {
  const rep = new Array(messages.length).fill(null);
  let reste = messages.map((m, i) => i);
  for (let essai = 0; essai < 3 && reste.length; essai++) {
    if (essai) await attendre(essai * 1500);
    let r;
    try { r = (await getMessaging().sendEach(reste.map((i) => messages[i]))).responses; }
    catch (e) { r = reste.map(() => ({ success: false, error: { code: (e && e.code) || "app/network-error", message: e && e.message } })); }
    reste.forEach((i, k) => { rep[i] = r[k]; });
    reste = reste.filter((i) => !rep[i].success && passagere(rep[i].error && rep[i].error.code));
  }
  const ko = rep.filter((x) => !x.success), codes = {};
  ko.forEach((x) => { const c = (x.error && x.error.code) || "?"; codes[c] = (codes[c] || 0) + 1; });
  (ko.some((x) => !jetonMort(x.error && x.error.code)) ? console.error : console.log)("notif", quoi || "", rep.length - ko.length + "/" + rep.length + " envoyées", ko.length ? JSON.stringify(codes) : "");
  return rep;
}
// Jeton mort : seul CET appareil est retiré, les autres continuent. L'appli le voit à l'ouverture suivante et reprend une
// adresse neuve (js/22-push.js). Un abonnement recopié est aussi corrigé dans le club d'où il vient.
async function oublierJeton(ref, token, copie) {
  let origine = "";
  await db.runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) return;
    const d = s.data(), p = portentJeton(d, token), maj = [];
    origine = typeof d.copieDe === "string" ? d.copieDe : "";
    p.ids.forEach((id) => maj.push(new FieldPath("appareils", id), FieldValue.delete()));
    if (p.ancien) maj.push("token", FieldValue.delete());
    if (maj.length) t.update(ref, ...maj);
  }).catch((e) => console.error("oublierJeton", e && e.message));
  if (origine && !copie) await oublierJeton(db.collection("clubs").doc(origine).collection("push_subscriptions").doc(ref.id), token, true);
}
// Envoi à plusieurs appareils, un envoi par langue (500 jetons max par envoi).
// entrees : [{token, ref, langue}] ; fabrique(langue) → {title, body}.
// Les appareils dont le jeton est mort (appli désinstallée...) sont retirés.
async function envoyerParLangue(clubId, entrees, fabrique, data, plus) {
  // Personne qui a plusieurs clubs et regarde un autre de ses clubs (abonnement recopié,
  // copieDe) : le nom du club devant le titre, le lien ouvre ce club, compteur « Mes clubs ».
  const nomClub = entrees.some((e) => e.copie) ? await nomDuClub(clubId) : "";
  const groupes = {};
  entrees.forEach((e) => { const k = notifLangue(e.langue) + (e.copie ? "|c" : ""); (groupes[k] = groupes[k] || []).push(e); });
  const morts = [];
  for (const k of Object.keys(groupes)) {
    const copie = k.endsWith("|c"), l = k.split("|")[0], g = groupes[k];
    const notification = Object.assign({}, fabrique(l));
    if (copie) notification.title = nomClub + " · " + (notification.title || "");
    // Notification d'une conversation (data.conv) : le lien ouvre directement ce canal ou ce message privé.
    const convQ = data && data.conv ? "conv=" + encodeURIComponent(data.conv) : "";
    const lien = copie ? "./?club=" + encodeURIComponent(clubId) + (convQ ? "&" + convQ : "") : (convQ ? "./?" + convQ : "");
    const d = lien ? Object.assign({}, data || {}, { url: lien }) : data;
    const w = webpushClub(clubId, Object.assign({}, plus || {}, lien ? { fcmOptions: { link: lien } } : {}));
    for (let i = 0; i < g.length; i += 500) {
      const lot = g.slice(i, i + 500);
      const r = await envoyerSur(lot.map((e) => ({ token: e.token, notification, data: d, webpush: w })), clubId);
      r.forEach((x, j) => { if (!x.success && jetonMort(x.error && x.error.code)) morts.push(lot[j]); });
      if (copie) await compterNonLus(clubId, [...new Set(lot.map((e) => e.ref.id))]);
    }
  }
  for (const m of morts) await oublierJeton(m.ref, m.token);
}
async function nomDuClub(clubId) {
  try { const c = await db.collection("clubs").doc(clubId).get(); return String((c.exists && c.get("name")) || "Club").slice(0, 40); } catch (e) { return "Club"; }
}
// Point rouge de « Mes clubs » : un de plus sur la ligne de ce club (remis à zéro par clubCompte).
async function compterNonLus(clubId, uids) {
  await Promise.all(uids.map((uid) => db.collection("users").doc(uid).collection("clubs").doc(clubId)
    .update({ nonLus: FieldValue.increment(1) }).catch(() => {})));
}

exports.logoClub = onRequest({ cors: false, memory: "256MiB" }, async (req, res) => {
  try {
    const id = String(req.query.c || "");
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) { res.status(404).end(); return; }
    const snap = await db.collection("clubs").doc(id).get();
    const logo = snap.exists && snap.data() && snap.data().logo;
    const m = typeof logo === "string" && /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+\/=]+)$/.exec(logo);
    if (!m) { res.status(404).end(); return; }
    res.set("Content-Type", "image/" + m[1]);
    res.set("Cache-Control", "public, max-age=86400");
    res.status(200).send(Buffer.from(m[2], "base64"));
  } catch (e) { res.status(404).end(); }
});

// Icône et nom de l'appli installée = ceux du club. Le téléphone (Android surtout) télécharge l'icône
// depuis une vraie adresse : une image « data: » fabriquée par la page n'est pas reprise à l'installation
// (d'où l'icône General Manager chez un coach d'un club). ?c=<club>&m=1 = manifeste, ?c=<club>&s=192|512 = icône.
// Ne sort que le logo et le nom du club, déjà publics (page d'inscription, notifications).
const SITE_PUBLIC = "https://generalmanagerapp.fr";
function imageDeClub(d) {
  const lire = (v) => (typeof v === "string" && /^data:image\/(png|jpeg|webp|gif);base64,([A-Za-z0-9+\/=]+)$/.exec(v)) || null;
  const m = lire(d && d.icone);
  if (m) return { type: m[1], buf: Buffer.from(m[2], "base64"), recadree: true };
  const l = lire(d && d.logo);
  return l ? { type: l[1], buf: Buffer.from(l[2], "base64"), recadree: false } : null;
}
exports.iconeClub = onRequest({ cors: true, memory: "256MiB" }, async (req, res) => {
  try {
    const id = String(req.query.c || "");
    if (!/^[A-Za-z0-9_-]{1,80}$/.test(id)) { res.status(404).end(); return; }
    const snap = await db.collection("clubs").doc(id).get();
    const d = snap.exists && snap.data();
    if (!d || d.type === "independant") { res.status(404).end(); return; }
    const img = imageDeClub(d);
    if (!img) { res.status(404).end(); return; }
    if (req.query.m) {
      const nom = String(d.name || "General Manager").trim().slice(0, 45) || "General Manager";
      const base = "https://europe-west1-asmb-app.cloudfunctions.net/iconeClub?c=" + encodeURIComponent(id) + "&v=" + (Number(req.query.v) || 0);
      const icons = img.recadree
        ? [{ src: base + "&s=192", sizes: "192x192", type: "image/" + img.type, purpose: "any" }, { src: base + "&s=512", sizes: "512x512", type: "image/" + img.type, purpose: "any" }]
        : [{ src: base + "&s=256", sizes: "256x256", type: "image/" + img.type, purpose: "any" }];
      res.set("Content-Type", "application/manifest+json");
      res.set("Cache-Control", "public, max-age=300");
      res.status(200).send(JSON.stringify({
        name: nom, short_name: nom.slice(0, 12), description: "Gestion de club sportif",
        start_url: SITE_PUBLIC + "/index.html", scope: SITE_PUBLIC + "/", display: "fullscreen",
        background_color: "#f1f4f9", theme_color: /^#[0-9a-fA-F]{6}$/.test(d.couleur || "") ? d.couleur : "#1A2E5A",
        orientation: "portrait", icons
      }));
      return;
    }
    res.set("Content-Type", "image/" + img.type);
    res.set("Cache-Control", "public, max-age=86400");
    res.status(200).send(img.buf);
  } catch (e) { res.status(404).end(); }
});

// Extérieurs d'un événement (sans compte) qui ont activé les notifications sur la page /fil :
// ils reçoivent chaque message du fil jusqu'à la fin de l'événement, avec leur propre lien.
// L'auteur extérieur d'un message : empreinte de son code. Le code lui-même ouvre le fil et le billet, or les messages
// sont lus par tous les participants.
const filQui = (code) => crypto.createHash("sha256").update("gm-fil-qui|" + String(code)).digest("hex").slice(0, 16);
async function notifierExternes(clubId, channelId, ch, msg, fabrique) {
  const eventId = String(ch.eventId || channelId.replace(/^evt_/, ""));
  const pid = clubId + "__" + eventId;
  const col = db.collection("clubs").doc(clubId).collection("fil_acces");
  const r = await col.where("pid", "==", pid).get();
  const cibles = [];
  r.forEach((d) => {
    const x = d.data() || {};
    if (!x.token || filQui(x.code || d.id) === msg.extCode) return;
    cibles.push({ ref: d.ref, token: x.token, code: x.code || d.id, ben: !!x.ben, langue: x.langue });
  });
  if (!cibles.length) return;
  const messages = cibles.map((c) => {
    const f = fabrique(notifLangue(c.langue));
    const lien = "https://generalmanagerapp.fr/fil/?e=" + encodeURIComponent(pid) + (c.ben ? "&p=" : "&c=") + encodeURIComponent(c.code);
    const w = webpushClub(clubId, { headers: { Urgency: "high" }, fcmOptions: { link: lien } });
    return { token: c.token, notification: { title: String(ch.name || f.title).slice(0, 80), body: ((msg.pseudo ? msg.pseudo + " : " : "") + f.body).slice(0, 160) }, data: { url: lien }, webpush: w };
  });
  const rep = await envoyerSur(messages, "fil " + clubId);
  const morts = [];
  rep.forEach((x, i) => { if (!x.success && jetonMort(x.error && x.error.code)) morts.push(cibles[i].ref); });
  await Promise.all(morts.map((ref) => ref.update({ token: FieldValue.delete() }).catch(() => {})));
}

const { canalOuvert, canalNotifie, canalTels } = require("./canaux");
const { joueursPourEmail } = require("./rattacher");
async function canalPourTous(clubId, id) {
  const c = db.collection("clubs").doc(clubId), s = await c.collection("channels").doc(id).get();
  const ch = s.exists ? s.data() : {};
  return canalOuvert(id, ch, !ch.teamId && (await c.collection("teams").doc(id).get()).exists);
}
// Canal réservé : `tels` (numéros autorisés, sans espaces) suit `members` ; c'est lui que lisent les règles. Un canal qui
// devient réservé ou du staff perd aussi l'aperçu de son dernier message.
async function canalRanger(ref, clubId, ch) {
  if (!ch || ch.evt) return false;
  // Une liste de membres sans aucun numéro valable reste fermée (tels vide), elle ne s'ouvre pas à tout le club.
  const maj = {}, tels = canalTels(ch.members), reserve = Array.isArray(ch.members) && ch.members.length > 0, av = Array.isArray(ch.tels) ? ch.tels : null;
  if (reserve ? JSON.stringify(av) !== JSON.stringify(tels) : av) maj.tels = reserve ? tels : FieldValue.delete();
  if ((ch.lastMsg !== undefined || ch.lastPseudo !== undefined) && !(await canalPourTous(clubId, ref.id))) { maj.lastMsg = FieldValue.delete(); maj.lastPseudo = FieldValue.delete(); }
  if (!Object.keys(maj).length) return false;
  await ref.update(maj);
  return true;
}
exports.onCanalModifie = onDocumentWritten("clubs/{clubId}/channels/{channelId}", async (event) => {
  const apres = event.data && event.data.after;
  if (!apres || !apres.exists) return;
  await canalRanger(apres.ref, event.params.clubId, apres.data()).catch((e) => console.error("onCanalModifie", e && e.message));
});
exports.onChannelMessage = onDocumentCreated(
  "clubs/{clubId}/channels/{channelId}/messages/{messageId}",
  async (event) => {
    const msg = event.data && event.data.data();
    if (!msg || msg.deleted) return;

    const { clubId, channelId } = event.params;
    const authorUid = msg.senderUid || null;
    const texte = String(msg.text || "").slice(0, 120);
    if (msg.type !== "media" && !texte) return;
    // Le canal « remonte » en tête de liste, avec l'aperçu du dernier message (comme WhatsApp).
    // Écrit ici (compte serveur) car une famille n'a pas le droit de modifier la fiche d'un canal.
    const pourDirigeants = msg.pour === "dirigeants"; // message du club que seuls les dirigeants et la secrétaire voient
    try {
      const apercu = !pourDirigeants && await canalPourTous(clubId, channelId);
      await db.collection("clubs").doc(clubId).collection("channels").doc(channelId).set(pourDirigeants ? { lastTs: FieldValue.serverTimestamp() } : {
        lastTs: FieldValue.serverTimestamp(),
        // La fiche du canal est lue par tout le club : pas d'aperçu pour un canal réservé, du staff ou d'un événement.
        lastMsg: apercu ? (msg.type === "media" ? (msg.mediaType === "pdf" ? "📄 Document" : "📷 Photo") : texte.replace(/\s+/g, " ").slice(0, 80)) : FieldValue.delete(),
        lastPseudo: apercu ? String(msg.pseudo || "").slice(0, 40) : FieldValue.delete()
      }, { merge: true });
    } catch (e) { /* l'aperçu est un confort : on ne bloque pas les notifications */ }
    // Titre : « Prénom (Nom du groupe) » ; le nom du canal est écrit par le club, jamais traduit.
    let nomCanal = "";
    const fabrique = (l) => ({
      title: msg.pseudo ? `${msg.pseudo} (${nomCanal || tn(l, "Communauté")})` : tn(l, "Nouveau message"),
      body: (msg.type === "media")
        ? tn(l, msg.mediaType === "pdf" ? "📄 a partagé un document" : "📷 a partagé une photo")
        : texte
    });

    // Destinataires : seulement les personnes qui voient ce canal.
    //  - canal réservé (liste de membres par téléphone) : ces membres + les dirigeants ;
    //  - canal d'équipe : tout le monde sauf les coachs d'une autre équipe ;
    //  - canal ouvert : tout le club.
    const clubRef = db.collection("clubs").doc(clubId);
    const subsCol = clubRef.collection("push_subscriptions");
    const chSnap = await clubRef.collection("channels").doc(channelId).get();
    const ch = (chSnap.exists && chSnap.data()) || {};
    nomCanal = String(ch.name || "").trim().slice(0, 40);
    const membres = Array.isArray(ch.members) ? ch.members : [];
    // Fil d'événement : jamais « tout le club » ; une fois l'événement fini, seuls les dirigeants sont prévenus.
    const evtFini = !!ch.evt && !!ch.fin && new Date().toISOString().slice(0, 10) > ch.fin;
    if (ch.evt && !evtFini) { try { await notifierExternes(clubId, channelId, ch, msg, fabrique); } catch (e) { console.error("notifierExternes", e); } }
    let docs = [];
    if (membres.length || ch.evt) {
      const tels = evtFini ? [] : [...new Set(membres.map((m) => String(typeof m === "string" ? m : (m && m.phone) || "").replace(/\s+/g, "")).filter(Boolean))];
      const uids = new Set();
      for (let i = 0; i < tels.length; i += 30) {
        const r = await db.collection("users").where("clubId", "==", clubId).where("phone", "in", tels.slice(i, i + 30)).get();
        r.forEach((d) => uids.add(uidDe(d)));
      }
      const dirs = await db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", "dirigeant").get();
      dirs.forEach((d) => uids.add(uidDe(d)));
      if (!uids.size) return;
      docs = await db.getAll(...[...uids].map((u) => subsCol.doc(u)));
    } else {
      const subsSnap = await subsCol.get();
      docs = subsSnap.docs;
      // Une notification ne part qu'aux personnes qui voient le canal : canal du staff (ex. Coachs) = jamais les familles,
      // canal d'équipe = pas les familles dont on sait que l'enfant est dans une autre équipe, bénévole = ses canaux.
      const eqId = String(ch.teamId || channelId), eq = await clubRef.collection("teams").doc(eqId).get();
      const pourTous = await canalPourTous(clubId, channelId), membresEq = ((eq.exists && eq.get("members")) || []).map(String);
      const comptes = {}; (await db.collection("users").where("clubId", "==", clubId).get()).forEach((d) => { comptes[uidDe(d)] = d.data() || {}; });
      docs = docs.filter((d) => canalNotifie(comptes[d.id], channelId, pourTous, ch.clubWide === true ? [] : membresEq));
      if (ch.teamId && !ch.clubWide) {
        const coachs = await db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", "coach").get();
        const exclus = new Set();
        coachs.forEach((d) => {
          const u = d.data() || {};
          if (!(u.roles || []).includes("dirigeant") && !(u.linkedTeamIds || []).includes(ch.teamId)) exclus.add(uidDe(d));
        });
        docs = docs.filter((d) => !exclus.has(d.id));
      }
    }

    if (pourDirigeants) {
      const dirs = await db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", "dirigeant").get();
      const secr = await db.collection("users").where("clubId", "==", clubId).where("titre", "==", "secretaire").get();
      const ids = new Set(dirs.docs.concat(secr.docs.filter((d) => (d.get("roles") || []).some((r) => r === "bureau" || r === "coach"))).map(uidDe));
      docs = docs.filter((d) => ids.has(uidDe(d)));
    }

    const entrees = [];
    docs.forEach((doc) => {
      if (!doc.exists) return;
      if (authorUid && doc.id === authorUid) return;
      // Canal mis en sourdine sur un appareil (🔕) : pas de notification de ce canal sur cet appareil.
      entrees.push(...entreesDe(doc).filter((a) => !a.muets.includes(channelId)));
    });
    if (!entrees.length) return;
    // Un envoi par langue ; les tokens morts (app désinstallée, cache vidé...) sont nettoyés.
    await envoyerParLangue(clubId, entrees, fabrique, { url: "./", conv: channelId }, { headers: { Urgency: "high" } });
  }
);

// Discussion privée : seule l'autre personne de la discussion est notifiée.
// ── Fil d'un événement pour une personne SANS compte (billet d'inscription) ──
// Page : generalmanagerapp.fr/fil/?e=<clubId>__<eventId>&c=<code du billet>. Le code du billet est la clé.
// Tout passe par cette fonction (compte serveur) : le visiteur ne touche jamais Firestore.
//  - arrivée = première ouverture du lien (fil_acces/{code}.depuis) ; il lit de son arrivée à la fin de l'événement ;
//  - il écrit jusqu'à la fin de l'événement (23 h 59, heure de Paris), puis lecture seule ;
//  - sa réponse n'est jamais plus longue que FIL_MAX_TEXTE, et pas plus d'un message toutes les 1,5 s.
const FIL_MAX_TEXTE = 500;
function parisFinDeJour(jour) {
  const base = Date.parse(String(jour || "") + "T23:59:59.999Z");
  if (isNaN(base)) return 0;
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Paris", timeZoneName: "shortOffset" }).formatToParts(new Date(base));
  const z = (parts.find((x) => x.type === "timeZoneName") || {}).value || "GMT+1";
  const m = /GMT([+-])(\d+)(?::(\d+))?/.exec(z);
  const dec = m ? (m[1] === "-" ? -1 : 1) * (parseInt(m[2], 10) * 60 + parseInt(m[3] || "0", 10)) : 60;
  return base - dec * 60000;
}
// Seuils anti-devinette de filEvenement (codes faux par heure).
const FIL_ESSAIS_FENETRE = 60 * 60 * 1000;
const FIL_ESSAIS_MAX_IP = 20;
const FIL_ESSAIS_MAX_EVT = 200;
exports.filEvenement = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const pid = String(b.pid || "");
  const code = String(b.code || "").toUpperCase().trim();
  const ben = b.ben === true; // bénévole sans compte : le code est celui de son pass (ben_pass/{CODE})
  const i = pid.indexOf("__");
  const clubId = i > 0 ? pid.slice(0, i) : "", eventId = i > 0 ? pid.slice(i + 2) : "";
  if (!/^[A-Za-z0-9_-]{2,60}$/.test(clubId) || !/^[A-Za-z0-9_-]{1,40}$/.test(eventId) || !(ben ? /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/ : /^[A-Z]{3}-\d{5}(-[A-HJ-NP-Z2-9]{4})?$/).test(code)) {
    res.status(400).json({ erreur: "lien" }); return;
  }
  // Anti-devinette : un code faux compte comme un échec, par appareil (IP hachée,
  // jamais stockée en clair) et par événement. Au-delà du seuil sur l'heure, on refuse
  // sans même regarder le code. Les personnes déjà entrées dans le fil (fil_acces)
  // ne sont jamais bloquées par le seuil de l'événement.
  // Dernière adresse de X-Forwarded-For = celle ajoutée par Google (la première peut être inventée par le client).
  const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((x) => x.trim()).filter(Boolean);
  const ipBrute = xff.length ? xff[xff.length - 1] : String(req.ip || "");
  const ipRef = db.collection("fil_essais").doc("ip_" + crypto.createHash("sha256").update("gm-fil|" + ipBrute).digest("hex").slice(0, 32));
  const evtEssaisRef = db.collection("fil_essais").doc("evt_" + crypto.createHash("sha256").update(pid).digest("hex").slice(0, 32));
  try {
    const clubRef = db.collection("clubs").doc(clubId);
    const canalRef = clubRef.collection("channels").doc("evt_" + eventId);
    const accRef = clubRef.collection("fil_acces").doc(ben ? code + "~" + eventId : code);
    const [bSnap, pSnap, cSnap, aSnap, ipSnap, evSnap] = await Promise.all([
      ben ? db.collection("ben_pass").doc(code).get() : clubRef.collection("evt_inscrits").doc(code).get(),
      db.collection("evt_pages").doc(pid).get(),
      canalRef.get(),
      accRef.get(),
      ipRef.get(),
      evtEssaisRef.get()
    ]);
    const maintenant = Date.now();
    const essais = (sn) => { const d = sn.exists ? sn.data() : null; return d && maintenant - (d.depuis || 0) < FIL_ESSAIS_FENETRE ? (d.n || 0) : 0; };
    const dejaEntre = aSnap.exists && aSnap.data() && aSnap.data().depuis;
    if (essais(ipSnap) >= FIL_ESSAIS_MAX_IP) { res.status(429).json({ erreur: "trop" }); return; }
    const echec = async () => {
      await Promise.all([[ipRef, ipSnap], [evtEssaisRef, evSnap]].map(([ref, sn]) => {
        const n = essais(sn);
        return ref.set(n === 0
          ? { n: 1, depuis: maintenant, expire: new Date(maintenant + 2 * FIL_ESSAIS_FENETRE) }
          : { n: FieldValue.increment(1) }, { merge: true }).catch(() => {});
      }));
    };
    // Trop de codes faux sur cet événement : refusé, et l'essai compte aussi pour l'adresse.
    if (!dejaEntre && essais(evSnap) >= FIL_ESSAIS_MAX_EVT) { await echec(); res.status(429).json({ erreur: "trop" }); return; }
    const bil = bSnap.exists ? bSnap.data() : null;
    const page = pSnap.exists ? pSnap.data() : null;
    const canal = cSnap.exists ? cSnap.data() : null;
    if (ben) {
      // Le pass doit être celui de ce club, actif, avec une mission sur cet événement.
      const missions = bil && Array.isArray(bil.missions) ? bil.missions : [];
      if (!bil || bil.clubId !== clubId || bil.actif === false || !missions.some((m) => m && String(m.eid) === eventId)) { await echec(); res.status(403).json({ erreur: "billet" }); return; }
      if (!canal || !canal.evt || canal.deleted) { res.status(404).json({ erreur: "pas_de_fil" }); return; }
    } else {
      if (!bil || String(bil.eventId) !== eventId || bil.statut === "annule") { await echec(); res.status(403).json({ erreur: "billet" }); return; }
      if (!page || !canal || !canal.evt || canal.deleted) { res.status(404).json({ erreur: "pas_de_fil" }); return; }
    }

    const now = Date.now();
    const finMs = parisFinDeJour(ben ? canal.fin : (page.dateFin || page.date));
    const prenom = ben ? String(bil.nom || "").trim().split(/\s+/)[0] : String(bil.prenom || "").trim();
    const nom = ben ? String(bil.nom || "").trim().split(/\s+/).slice(1).join(" ") : String(bil.nom || "").trim();
    const pseudo = (prenom + (nom ? " " + nom.charAt(0).toUpperCase() + "." : "")).trim() || "Invité";
    let acc = aSnap.exists ? aSnap.data() : null;
    if (!acc || !acc.depuis) {
      acc = { depuis: now, pseudo, pid, creeLe: now };
      if (ben) { acc.ben = true; acc.code = code; }
      await accRef.set(acc, { merge: true });
    }
    const fini = !!finMs && now > finMs;

    // Notifications d'un extérieur : son appareil enregistre/retire son jeton (stocké côté serveur seulement).
    if (b.action === "notifs" || b.action === "notifs_off") {
      if (b.action === "notifs_off") { await accRef.update({ token: FieldValue.delete() }).catch(() => {}); res.json({ ok: true }); return; }
      const token = String(b.token || "");
      if (token.length < 20 || token.length > 4096 || /\s/.test(token)) { res.status(400).json({ erreur: "jeton" }); return; }
      await accRef.set({ token, langue: notifLangue(b.langue), notifLe: now }, { merge: true });
      res.json({ ok: true });
      return;
    }

    if (b.action === "ecrire") {
      if (fini) { res.status(403).json({ erreur: "fini" }); return; }
      const texte = String(b.text || "").replace(/\r/g, "").trim().slice(0, FIL_MAX_TEXTE);
      if (!texte) { res.status(400).json({ erreur: "vide" }); return; }
      if (acc.dernier && now - acc.dernier < 1500) { res.status(429).json({ erreur: "trop_vite" }); return; }
      // 30 messages par heure et par personne sans compte (chacun déclenche des notifications), comptés avant l'envoi.
      const place = await db.runTransaction(async (tx) => {
        const s = await tx.get(accRef), d = s.exists ? s.data() : {}, h = now - (d.hDepuis || 0) < 3600000 ? { n: d.hN || 0, t: d.hDepuis } : { n: 0, t: now };
        if (h.n >= 30) return false;
        tx.set(accRef, { hN: h.n + 1, hDepuis: h.t }, { merge: true }); return true;
      });
      if (!place) { res.status(429).json({ erreur: "trop_vite" }); return; }
      await canalRef.collection("messages").add({
        text: texte, pseudo, senderUid: null, ext: true, extCode: filQui(code),
        ts: FieldValue.serverTimestamp()
      });
      await accRef.set({ dernier: now }, { merge: true });
      res.json({ ok: true });
      return;
    }

    // Lecture : de son arrivée à la fin de l'événement (jamais au-delà), par morceaux si « apres » est donné.
    const apres = Number(b.apres) > 0 ? Number(b.apres) + 1 : 0;
    const de = Math.max(acc.depuis, apres), a = finMs ? Math.min(now, finMs) : now;
    const T = Timestamp;
    const msgs = [];
    if (de <= a) {
      const r = await canalRef.collection("messages").where("ts", ">=", T.fromMillis(de)).where("ts", "<=", T.fromMillis(a)).orderBy("ts").limit(200).get();
      r.forEach((d) => {
        const m = d.data();
        if (!m || m.deleted) return;
        const ts = m.ts && m.ts.toMillis ? m.ts.toMillis() : 0;
        msgs.push({
          id: d.id, pseudo: String(m.pseudo || ""), text: m.type === "media" ? "" : String(m.text || ""),
          media: m.type === "media" ? String(m.mediaUrl || "") : "", ts, mine: m.extCode === filQui(code) || m.extCode === code
        });
      });
    }
    res.json({ ok: true, notifs: !!acc.token, titre: String(ben ? canal.name : page.titre || ""), club: String(ben ? bil.clubName : page.nom || ""), fin: ben ? canal.fin || "" : page.dateFin || page.date || "", fini, moi: pseudo, messages: msgs });
  } catch (e) {
    console.error("filEvenement", e);
    res.status(500).json({ erreur: "serveur" });
  }
});

// ── Bilan d'un stage pour la famille (page /bilan, sans compte) ──
// La clé est le code du billet ET l'année de naissance de l'enfant (les bénévoles voient les codes, pas l'année).
// La fonction ne rend que la fiche de cet enfant, pour les seuls jours publiés par le club.
const BILAN_ESSAIS_CODE = 5;
// ── Envoi des fiches d'évaluation d'un stage dans l'appli ──
// Le dirigeant ou le responsable du stage appuie ; le serveur trouve le compte parent d'après le numéro de
// l'inscription (le responsable ne voit ni numéros ni codes) et écrit le message au nom de celui qui envoie.
// evt_fiches : envoyé / ouvert (lu par le dirigeant et le responsable, écrit ici seulement).
// fiches_jetons : le lien privé de chaque fiche (aucune règle = fermé à tous les appareils).
const fiches = require("./fiches");
exports.envoyerFiches = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB", timeoutSeconds: 120 }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  let uid;
  try { uid = (await getAuth().verifyIdToken(String(req.get("Authorization") || "").replace(/^Bearer\s+/i, ""))).uid; }
  catch (e) { res.status(401).json({ erreur: "connexion" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const clubId = String(b.clubId || ""), eventId = String(b.eventId || "");
  if (!/^[A-Za-z0-9_-]{2,60}$/.test(clubId) || !/^[A-Za-z0-9_-]{1,40}$/.test(eventId)) { res.status(400).json({ erreur: "donnees" }); return; }
  try {
    const club = db.collection("clubs").doc(clubId);
    const [uSnap, evSnap, pubSnap] = await Promise.all([db.collection("users").doc(uid).get(),
      club.collection("events").doc(eventId).get(), club.collection("evaluations").doc(eventId + "__publie").get()]);
    // Compte d'un second club : users/{uid}__{clubId}.
    let u = uSnap.data() || {};
    if (u.clubId !== clubId) u = (await db.collection("users").doc(uid + "__" + clubId).get()).data() || u;
    const ev = evSnap.data();
    if (!ev || !fiches.peutEnvoyer(u, clubId, uid, ev)) { res.status(403).json({ erreur: "compte" }); return; }
    if (!(((pubSnap.data() || {}).scores || {}).jours || []).length) { res.status(409).json({ erreur: "publier" }); return; }
    const [inscrits, suivis, parents] = await Promise.all([
      club.collection("evt_inscrits").where("eventId", "==", eventId).get(),
      club.collection("evt_fiches").where("eventId", "==", eventId).get(),
      db.collection("users").where("clubId", "==", clubId).get(),
    ]);
    const deja = {}; suivis.forEach((d) => { deja[d.id] = d.data(); });
    const parTel = fiches.parentsParTel(parents.docs.map((d) => Object.assign({ uid: d.id }, d.data())));
    const moi = (String(u.prenom || "") + " " + String(u.nom || "")).trim() || "Le club";
    const bilanR = { envoyes: 0, absents: 0, deja: 0 };
    for (const doc of inscrits.docs) {
      const x = doc.data();
      if (x.statut === "annule") continue;
      const cle = fiches.cle(doc.id, x), suiviId = eventId + "__" + cle;
      if (deja[suiviId] && deja[suiviId].envoyeLe) { bilanR.deja++; continue; }
      const parent = parTel[String(x.tel || "")];
      if (!parent || parent.uid === uid) {
        bilanR.absents++;
        await club.collection("evt_fiches").doc(suiviId).set({ eventId, cle, surAppli: false }, { merge: true });
        continue;
      }
      const jeton = crypto.randomBytes(18).toString("base64url");
      const enfant = String(x.prenom || "").slice(0, 40), url = "https://generalmanagerapp.fr/bilan/?k=" + jeton;
      const texte = fiches.message(enfant, String(ev.titre || ""), url);
      const dmId = [uid, parent.uid].sort().join("__"), dm = club.collection("dms").doc(dmId);
      const lot = db.batch();
      lot.set(db.collection("fiches_jetons").doc(jeton), { clubId, eventId, code: doc.id, suiviId, le: Date.now() });
      if (!(await dm.get()).exists) {
        lot.set(dm, { memberUids: [uid, parent.uid], members: [{ uid, label: moi }, { uid: parent.uid, label: parent.label }],
          createdBy: uid, createdAt: FieldValue.serverTimestamp(), lastMsg: "", lastTs: FieldValue.serverTimestamp(), lastSender: "" });
      }
      lot.set(dm.collection("messages").doc(), { text: texte, pseudo: moi, senderUid: uid, ts: FieldValue.serverTimestamp() });
      lot.set(dm, { lastMsg: texte.slice(0, 80), lastTs: FieldValue.serverTimestamp(), lastSender: moi }, { merge: true });
      lot.set(club.collection("evt_fiches").doc(suiviId), { eventId, cle, surAppli: true, envoyeLe: Date.now(), par: uid }, { merge: true });
      lot.set(db.collection("mes_fiches").doc(parent.uid), { items: { [clubId + "__" + suiviId]: { clubId, titre: String(ev.titre || ""), enfant, url, le: Date.now() } } }, { merge: true });
      await lot.commit();
      bilanR.envoyes++;
    }
    res.json(Object.assign({ ok: true }, bilanR));
  } catch (e) {
    console.error("envoyerFiches:", e && e.message);
    res.status(500).json({ erreur: "serveur" });
  }
});

// Attestations de stage : la secrétaire n'ouvre pas les inscriptions, le serveur ne lui donne que le nécessaire,
// et dépose dans la messagerie du parent le PDF qu'elle a signé.
exports.attestationStage = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  let uid;
  try { uid = (await getAuth().verifyIdToken(String(req.get("Authorization") || "").replace(/^Bearer\s+/i, ""))).uid; }
  catch (e) { res.status(401).json({ erreur: "connexion" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const clubId = String(b.clubId || ""), eventId = String(b.eventId || "");
  if (!/^[A-Za-z0-9_-]{2,60}$/.test(clubId) || !/^[A-Za-z0-9_-]{1,40}$/.test(eventId)) { res.status(400).json({ erreur: "donnees" }); return; }
  try {
    const club = db.collection("clubs").doc(clubId);
    let u = (await db.collection("users").doc(uid).get()).data() || {};
    if (u.clubId !== clubId) u = (await db.collection("users").doc(uid + "__" + clubId).get()).data() || u;
    if (!fiches.peutAttester(u, clubId)) { res.status(403).json({ erreur: "compte" }); return; }
    const ev = (await club.collection("events").doc(eventId).get()).data();
    if (!ev || (ev.type !== "stage" && ev.type !== "camp")) { res.status(404).json({ erreur: "donnees" }); return; }
    if (b.action === "enfants") {
      const sn = await club.collection("evt_inscrits").where("eventId", "==", eventId).get();
      const enfants = sn.docs.filter((d) => d.data().statut !== "annule").map((d) => fiches.enfantAttestation(d.id, d.data(), ev))
        .sort((a, z) => (a.nom + a.prenom).localeCompare(z.nom + z.prenom, "fr"));
      res.json({ ok: true, enfants }); return;
    }
    if (b.action !== "envoyer") { res.status(400).json({ erreur: "donnees" }); return; }
    const pdf = String(b.pdf || ""), code = String(b.code || "");
    if (!/^data:application\/pdf;(filename=[^;,]{0,80};)?base64,[A-Za-z0-9+/=]+$/.test(pdf) || pdf.length > 700000 || !/^[A-Z0-9-]{6,20}$/.test(code)) { res.status(400).json({ erreur: "donnees" }); return; }
    const x = (await club.collection("evt_inscrits").doc(code).get()).data();
    if (!x || String(x.eventId) !== eventId) { res.status(404).json({ erreur: "donnees" }); return; }
    const comptes = await db.collection("users").where("clubId", "==", clubId).get();
    const parent = fiches.parentsParTel(comptes.docs.map((d) => Object.assign({ uid: d.id }, d.data())))[String(x.tel || "")];
    if (!parent || parent.uid === uid) { res.json({ ok: true, surAppli: false }); return; }
    const moi = (String(u.prenom || "") + " " + String(u.nom || "")).trim() || "Le club";
    const nomFichier = "attestation-" + String(x.prenom || "").normalize("NFD").replace(/[^A-Za-z0-9]+/g, "") + ".pdf";
    const dm = club.collection("dms").doc([uid, parent.uid].sort().join("__")), lot = db.batch();
    if (!(await dm.get()).exists) {
      lot.set(dm, { memberUids: [uid, parent.uid], members: [{ uid, label: moi }, { uid: parent.uid, label: parent.label }],
        createdBy: uid, createdAt: FieldValue.serverTimestamp(), lastMsg: "", lastTs: FieldValue.serverTimestamp(), lastSender: "" });
    }
    lot.set(dm.collection("messages").doc(), { type: "media", mediaType: "pdf", mediaUrl: pdf, fileName: nomFichier, pseudo: moi, senderUid: uid, ts: FieldValue.serverTimestamp() });
    lot.set(dm, { lastMsg: "📄 " + nomFichier, lastTs: FieldValue.serverTimestamp(), lastSender: moi }, { merge: true });
    await lot.commit();
    res.json({ ok: true, surAppli: true });
  } catch (e) {
    console.error("attestationStage:", e && e.message);
    res.status(500).json({ erreur: "serveur" });
  }
});

// Absents du jour d'un stage : un message à leurs parents, une fois par enfant et par jour.
exports.prevenirAbsents = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB", timeoutSeconds: 120 }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  let uid;
  try { uid = (await getAuth().verifyIdToken(String(req.get("Authorization") || "").replace(/^Bearer\s+/i, ""))).uid; }
  catch (e) { res.status(401).json({ erreur: "connexion" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const clubId = String(b.clubId || ""), eventId = String(b.eventId || "");
  if (!/^[A-Za-z0-9_-]{2,60}$/.test(clubId) || !/^[A-Za-z0-9_-]{1,40}$/.test(eventId)) { res.status(400).json({ erreur: "donnees" }); return; }
  try {
    const club = db.collection("clubs").doc(clubId);
    let u = (await db.collection("users").doc(uid).get()).data() || {};
    if (u.clubId !== clubId) u = (await db.collection("users").doc(uid + "__" + clubId).get()).data() || u;
    const ev = (await club.collection("events").doc(eventId).get()).data();
    if (!fiches.peutPrevenir(u, clubId, uid, ev)) { res.status(403).json({ erreur: "compte" }); return; }
    const jour = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date());
    const [inscrits, comptes] = await Promise.all([club.collection("evt_inscrits").where("eventId", "==", eventId).get(),
      db.collection("users").where("clubId", "==", clubId).get()]);
    const parTel = fiches.parentsParTel(comptes.docs.map((d) => Object.assign({ uid: d.id }, d.data())));
    const moi = (String(u.prenom || "") + " " + String(u.nom || "")).trim() || "Le club";
    let envoyes = 0, deja = 0;
    const sansAppli = [];
    for (const doc of inscrits.docs) {
      const x = doc.data();
      if (!fiches.absentLe(x, ev, jour)) continue;
      const trace = club.collection("evt_fiches").doc(eventId + "__abs__" + jour + "__" + doc.id);
      if ((await trace.get()).exists) { deja++; continue; }
      const parent = parTel[String(x.tel || "")];
      if (!parent || parent.uid === uid) { sansAppli.push((String(x.prenom || "") + " " + String(x.nom || "")).trim()); continue; }
      const texte = fiches.messageAbsent(String(x.prenom || ""), String(ev.titre || ""));
      const dm = club.collection("dms").doc([uid, parent.uid].sort().join("__")), lot = db.batch();
      if (!(await dm.get()).exists) {
        lot.set(dm, { memberUids: [uid, parent.uid], members: [{ uid, label: moi }, { uid: parent.uid, label: parent.label }],
          createdBy: uid, createdAt: FieldValue.serverTimestamp(), lastMsg: "", lastTs: FieldValue.serverTimestamp(), lastSender: "" });
      }
      lot.set(dm.collection("messages").doc(), { text: texte, pseudo: moi, senderUid: uid, ts: FieldValue.serverTimestamp() });
      lot.set(dm, { lastMsg: texte.slice(0, 80), lastTs: FieldValue.serverTimestamp(), lastSender: moi }, { merge: true });
      lot.set(trace, { eventId, absent: jour, le: Date.now() });
      await lot.commit();
      envoyes++;
    }
    res.json({ ok: true, envoyes, deja, sansAppli });
  } catch (e) {
    console.error("prevenirAbsents:", e && e.message);
    res.status(500).json({ erreur: "serveur" });
  }
});

exports.bilanStage = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  let pid = String(b.pid || ""), code = String(b.code || "").toUpperCase().trim();
  const annee = String(b.annee || "").trim(), jeton = String(b.k || "");
  let lien = null;
  if (jeton) {
    // Lien privé reçu dans l'appli : le jeton remplace le code et l'année de naissance.
    if (!/^[A-Za-z0-9_-]{24}$/.test(jeton)) { res.status(400).json({ erreur: "lien" }); return; }
    const l = await db.collection("fiches_jetons").doc(jeton).get().catch(() => null);
    if (!l || !l.exists) { res.status(404).json({ erreur: "ferme" }); return; }
    lien = l.data(); pid = lien.clubId + "__" + lien.eventId; code = lien.code;
  }
  const i = pid.indexOf("__");
  const clubId = i > 0 ? pid.slice(0, i) : "", eventId = i > 0 ? pid.slice(i + 2) : "";
  if (!/^[A-Za-z0-9_-]{2,60}$/.test(clubId) || !/^[A-Za-z0-9_-]{1,40}$/.test(eventId)) { res.status(400).json({ erreur: "lien" }); return; }
  if (!lien && (!/^[A-Z]{3}-\d{5}(-[A-HJ-NP-Z2-9]{4})?$/.test(code) || !/^(19|20)\d\d$/.test(annee))) { res.status(400).json({ erreur: "saisie" }); return; }
  const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((x) => x.trim()).filter(Boolean);
  const hache = (t) => crypto.createHash("sha256").update("gm-bilan|" + t).digest("hex").slice(0, 32);
  const ipRef = db.collection("fil_essais").doc("bil_ip_" + hache(xff.length ? xff[xff.length - 1] : String(req.ip || "")));
  const codeRef = db.collection("fil_essais").doc("bil_code_" + hache(pid + "|" + code));
  try {
    const clubRef = db.collection("clubs").doc(clubId);
    const [club, bSnap, evSnap, saison, ipSnap, cdSnap] = await Promise.all([
      clubRef.get(), clubRef.collection("evt_inscrits").doc(code).get(), clubRef.collection("events").doc(eventId).get(),
      clubRef.collection("app_data").doc("season").get(), ipRef.get(), codeRef.get(),
    ]);
    const maintenant = Date.now();
    const essais = (sn) => { const d = sn.exists ? sn.data() : null; return d && maintenant - (d.depuis || 0) < FIL_ESSAIS_FENETRE ? (d.n || 0) : 0; };
    if (essais(ipSnap) >= FIL_ESSAIS_MAX_IP || essais(cdSnap) >= BILAN_ESSAIS_CODE) { res.status(429).json({ erreur: "trop" }); return; }
    const bil = bSnap.exists ? bSnap.data() : null;
    if (!bil || String(bil.eventId) !== eventId || bil.statut === "annule" || (!lien && String(bil.naissance || "").slice(0, 4) !== annee)) {
      await Promise.all([[ipRef, ipSnap], [codeRef, cdSnap]].map(([ref, sn]) => ref.set(essais(sn) === 0
        ? { n: 1, depuis: maintenant, expire: new Date(maintenant + 2 * FIL_ESSAIS_FENETRE) }
        : { n: FieldValue.increment(1) }, { merge: true }).catch(() => {})));
      res.status(403).json({ erreur: "code" }); return;
    }
    const ev = evSnap.exists ? evSnap.data() : null;
    const aujourdhui = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date());
    // Nouvelle saison démarrée : les bilans des saisons passées sont fermés.
    const enCours = saison.exists ? String(saison.data().value || "") : "";
    if (!ev || ev.type !== "stage" || !ev.date || (enCours && saisonDe(ev.date) < enCours)) { res.status(404).json({ erreur: "ferme" }); return; }
    const cles = [bil.playerId ? String(bil.playerId) : "", "i_" + code].filter(Boolean);
    const col = clubRef.collection("evaluations");
    const ids = [eventId, eventId + "__publie", eventId + "__mots", eventId + "__style"].concat(joursDuStage(ev.date, ev.dateFin).map((j) => eventId + "__" + j));
    const snaps = await db.getAll(...ids.map((id) => col.doc(id)));
    const evals = {};
    snaps.forEach((d) => { if (d.exists) evals[d.id] = d.data().scores || {}; });
    const fiche = ficheDe({ eventId, date: ev.date, dateFin: ev.dateFin, evals, cles, aujourdhui });
    // Preuve d'ouverture : la première fois que la fiche (avec au moins une journée publiée) est affichée.
    if (fiche.jours.length) {
      const suivi = clubRef.collection("evt_fiches").doc(eventId + "__" + fiches.cle(code, bil));
      const sn = await suivi.get();
      if (!(sn.exists && sn.data().ouvertLe)) await suivi.set({ eventId, cle: fiches.cle(code, bil), ouvertLe: maintenant }, { merge: true }).catch(() => {});
    }
    res.json(Object.assign({
      club: String((club.exists && club.data().name) || ""), titre: String(ev.titre || ""),
      enfant: (String(bil.prenom || "") + " " + String(bil.nom || "").charAt(0).toUpperCase() + ".").trim(),
    }, fiche));
  } catch (e) {
    console.error("bilanStage", e);
    res.status(500).json({ erreur: "serveur" });
  }
});

exports.onDmMessage = onDocumentCreated(
  "clubs/{clubId}/dms/{dmId}/messages/{messageId}",
  async (event) => {
    const msg = event.data && event.data.data();
    if (!msg || msg.deleted) return;
    const { clubId, dmId } = event.params;
    const dmSnap = await db.collection("clubs").doc(clubId).collection("dms").doc(dmId).get();
    const uids = (dmSnap.exists && dmSnap.data().memberUids) || [];
    const dest = uids.filter((u) => u !== msg.senderUid);
    if (!dest.length) return;
    const texte = String(msg.text || "").slice(0, 120);
    if (msg.type !== "media" && !texte) return;
    const fabrique = (l) => ({
      title: msg.pseudo ? `${msg.pseudo} (${tn(l, "message privé")})` : tn(l, "Message privé"),
      body: (msg.type === "media")
        ? tn(l, msg.mediaType === "audio" ? "🎤 Message vocal" : msg.mediaType === "pdf" ? "📄 a partagé un document" : "📷 a partagé une photo")
        : texte
    });
    const subsCol = db.collection("clubs").doc(clubId).collection("push_subscriptions");
    const docs = await Promise.all(dest.map((u) => subsCol.doc(u).get()));
    const entrees = docs.flatMap(entreesDe);
    if (!entrees.length) return;
    await envoyerParLangue(clubId, entrees, fabrique, { url: "./", conv: dmId }, { headers: { Urgency: "high" } });
  }
);

// Nouvelle demande d'essai déposée depuis le site : notifie le super admin (compte
// General Manager, club d'origine) sur son téléphone. Rien d'autre n'est envoyé.
const SUPER_ADMIN_UID = "7f2br1aTiJVWHTEbqVePbMLD0uc2";
const CLUB_ORIGINE = "asmb";
exports.onDemandeEssai = onDocumentCreated("demandes_essai/{id}", async (event) => {
  const d = event.data && event.data.data();
  if (!d) return;
  const quoi = [d.club, d.nom].filter(Boolean).join(" · ").slice(0, 100);
  // Même chemin que les alertes bug (qui arrivent) ; le résultat est noté sur la demande.
  const r = await alertePublique("Nouvelle demande d'essai", quoi || "Un club vient de remplir le formulaire");
  try { await event.data.ref.update({ notif: { ok: !!r.ok, erreur: r.erreur || "", at: Date.now() } }); }
  catch (e) { console.error("onDemandeEssai: écriture du résultat", e); }
});

// Un dirigeant valide son compte avec le lien d'invitation : alerte Plateforme.
exports.onInviteDirigeantUtilisee = onDocumentUpdated("club_invites/{code}", async (event) => {
  const avant = event.data && event.data.before.data();
  const apres = event.data && event.data.after.data();
  if (!avant || !apres || avant.usedBy || !apres.usedBy || apres.role !== "dirigeant") return;
  await alerteSuperAdmin("Compte dirigeant validé", String(apres.clubName || "Un club") + " : le dirigeant vient de créer son compte");
});

// Test d'alerte demandé depuis la Plateforme (bouton « Tester ») : envoie une vraie notif
// à l'appareil enregistré et écrit le résultat sur le document, pour le diagnostic.
exports.onPlateformePing = onDocumentCreated("plateforme_ping/{id}", async (event) => {
  const ref = event.data && event.data.ref;
  if (!ref) return;
  // « Sauvegarder maintenant » (Plateforme › Sauvegardes).
  if (event.data.data().type === "sauvegarde") {
    const r = await sauvegardeLancer("manuel");
    await ref.update({ ok: r.statut === "en_cours", erreur: r.erreur || "" });
    return;
  }
  // « Test FFBB » (Plateforme) : lit les jetons puis une recherche Meilisearch, depuis les serveurs Google, et garde le détail à copier.
  if (event.data.data().type === "ffbb_test") {
    const etapes = [];
    let ok = true;
    try {
      const tk = await ffbbTokens();
      etapes.push(tk.cache ? "jetons : refusés par la FFBB, derniers jetons connus utilisés (du " + new Date(tk.cache).toISOString() + ")" : "jetons : OK");
      try {
        const j = await ffbbJson(FFBB_MS, { method: "POST", headers: { "content-type": "application/json", authorization: "Bearer " + tk.ms, "user-agent": FFBB_UA },
          body: JSON.stringify({ queries: [{ indexUid: "ffbbserver_rencontres", q: "", limit: 1 }] }) });
        const n = (j && j.results && j.results[0] && j.results[0].hits || []).length;
        etapes.push("recherche rencontres : OK (" + n + " résultat)");
      } catch (e) { ok = false; etapes.push("recherche rencontres : ÉCHEC " + String(e.message).slice(0, 400)); }
    } catch (e) { ok = false; etapes.push("jetons : ÉCHEC " + String(e.message).slice(0, 700)); }
    const rapport = "Test FFBB du " + new Date().toISOString() + "\n" + etapes.join("\n");
    await db.collection("plateforme_config").doc("ffbb_test").set({ ok, rapport, maj: Date.now() });
    await ref.update({ ok, erreur: ok ? "" : "échec", rapport });
    return;
  }
  // « Recalculer les chiffres » (Plateforme) : mêmes comptages que la nuit.
  if (event.data.data().type === "comptage") {
    try { const n = await comptageClubs(); await ref.update({ ok: true, erreur: "", clubs: n }); }
    catch (e) { console.error("comptage", e); await ref.update({ ok: false, erreur: String((e && e.message) || e).slice(0, 200) }); }
    return;
  }
  const r = await alerteSuperAdmin("Test d'alerte", "Si tu vois ceci, les alertes Plateforme fonctionnent.");
  await ref.update({ ok: r.ok, erreur: r.erreur || "" });
});

// Une personne modifie son prénom, son nom ou son e-mail : message privé au(x)
// dirigeant(s) du club (la première saisie du nom, elle, ne prévient personne).
exports.onCompteModifie = onDocumentUpdated("users/{uid}", async (event) => {
  const avant = event.data && event.data.before.data();
  const apres = event.data && event.data.after.data();
  if (!avant || !apres || !apres.clubId) return;
  // Copie d'un compte dans un autre club, ou changement de club : rien à prévenir.
  if (estCopie(event.params.uid) || avant.clubId !== apres.clubId) return;
  const roles = apres.roles || [];
  const uid = event.params.uid;
  const nomDe = (u) => `${u.prenom || ""} ${u.nom || ""}`.trim();
  const ancienNom = nomDe(avant), nouveauNom = nomDe(apres);
  // Le nom affiché dans les discussions privées existantes suit le compte
  // (y compris la toute première saisie du nom).
  if (nouveauNom && ancienNom !== nouveauNom) {
    const dms = await db.collection("clubs").doc(apres.clubId).collection("dms").where("memberUids", "array-contains", uid).get();
    for (const dm of dms.docs) {
      const membres = (dm.data().members || []).map((m) => (m.uid === uid ? { uid, label: nouveauNom } : m));
      await dm.ref.update({ members: membres });
    }
  }
  // Pas de message au dirigeant pour un dirigeant, un joueur ou un client.
  if (roles.includes("dirigeant") || roles.includes("joueur") || roles.includes("client")) return;
  const nomChange = ancienNom !== nouveauNom && !!ancienNom;
  const mailChange = !!avant.email && !!apres.email && avant.email !== apres.email;
  if (!nomChange && !mailChange) return;
  const lignes = [];
  if (nomChange) lignes.push(`Nom : ${ancienNom} → ${nouveauNom}`);
  if (mailChange) lignes.push(`E-mail : ${avant.email} → ${apres.email}`);
  const texte = `J'ai modifié mon compte.\n${lignes.join("\n")}`;
  const dirs = await db.collection("users").where("clubId", "==", apres.clubId).where("roles", "array-contains", "dirigeant").get();
  const clubRef = db.collection("clubs").doc(apres.clubId);
  const label = nouveauNom || apres.email || "Compte";
  for (const d of dirs.docs) {
    if (d.id === uid) continue;
    const dmId = [uid, d.id].sort().join("__");
    const dmRef = clubRef.collection("dms").doc(dmId);
    const now = FieldValue.serverTimestamp();
    await dmRef.set({
      memberUids: [uid, d.id],
      members: [{ uid, label }, { uid: d.id, label: nomDe(d.data()) || d.data().email || "Dirigeant" }],
      createdBy: uid, lastMsg: texte.slice(0, 80), lastTs: now, lastSender: uid
    }, { merge: true });
    await dmRef.collection("messages").add({ senderUid: uid, pseudo: label, text: texte, ts: now });
  }
});

// Chaque nuit : une discussion privée n'est effacée pour de bon que si TOUS ses
// participants l'ont « supprimée » (masquée) et que son dernier message a plus de
// 12 mois. Tant qu'un participant la garde, rien n'est supprimé.
const { peutEncoreEcrire } = require("./programmes");
const { onSchedule } = require("firebase-functions/v2/scheduler");
// ── Tournoi : « ton match dans 10 min » ───────────────────────────────────────
// Toutes les 5 minutes, pour les appareils qui suivent une équipe (trn_rappels, écrit par trnPublic) :
// match pas commencé qui démarre dans 1 à 12 minutes → une notification, une seule fois par match.
// Horaires lus dans trn_matchs (à jour après « Décaler », équipes des phases finales connues par leur
// nom), sinon dans trn_pages (matchs de poule). Heure de Paris. Les abonnements d'avant aujourd'hui sont effacés.
function parisMaintenant() {
  const f = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const o = {}; f.formatToParts(new Date()).forEach((x) => { o[x.type] = x.value; });
  return { jour: o.year + "-" + o.month + "-" + o.day, min: parseInt(o.hour, 10) * 60 + parseInt(o.minute, 10) };
}
function hMin(h) { const m = String(h || "").match(/^(\d{1,2}):(\d{2})$/); return m ? parseInt(m[1], 10) * 60 + parseInt(m[2], 10) : null; }
// Retard automatique : lit l'état réel des matchs (trn_matchs) et repousse la suite si besoin (functions/trn-retard.js).
// Seul le serveur écrit ce décalage : un téléphone verrouillé ou hors ligne ne peut ni le bloquer ni le fausser.
// Transaction sur l'événement : deux calculs au même moment donnent un seul décalage.
const { trnRetardCalc } = require("./trn-retard");
async function trnRetardAppliquer(clubId, eventId) {
  if (!clubId || !eventId || String(clubId).includes("/") || String(eventId).includes("/")) return 0;
  const evRef = db.collection("clubs").doc(String(clubId)).collection("events").doc(String(eventId));
  const pageRef = db.collection("trn_pages").doc(clubId + "__" + eventId);
  const qCodes = db.collection("trn_matchs").where("clubId", "==", String(clubId)).where("eventId", "==", String(eventId)).limit(600);
  return db.runTransaction(async (tx) => {
    const ev = await tx.get(evRef); if (!ev.exists) return 0;
    const t = ev.get("trn"), now = parisMaintenant();
    if (!t || t.retardAuto === false || String(ev.get("date") || "").slice(0, 10) !== now.jour) return 0;
    const cs = await tx.get(qCodes), page = await tx.get(pageRef);
    const codes = cs.docs.map((d) => d.data()), r = trnRetardCalc(t, codes, now.min, Date.now());
    if (!r) return 0;
    const parId = {}; r.matchs.forEach((m) => { parId[m.id] = m; });
    tx.update(evRef, { "trn.matchs": r.matchs, "trn.concours": r.concours, "trn.retard": { le: Date.now(), min: r.max, nb: r.nb } });
    cs.docs.forEach((d) => { const x = d.data(), m = parId[x.matchId]; if (m && x.statut === "prevu" && x.debut !== m.debut) tx.update(d.ref, { debut: m.debut }); });
    if (page.exists) {
      const p = page.data(), kk = {}; r.concours.forEach((k) => { kk[k.id] = k; });
      tx.update(pageRef, {
        matchs: (p.matchs || []).map((m) => (parId[m.id] ? Object.assign({}, m, { debut: parId[m.id].debut, fin: parId[m.id].fin }) : m)),
        concours: (p.concours || []).map((k) => { const n = kk[k.id], d = n && hMin(n.debut); return d == null || !n ? k : Object.assign({}, k, { debut: n.debut, fin: ("0" + Math.floor((d + (Number(n.duree) || 20)) / 60)).slice(-2) + ":" + ("0" + ((d + (Number(n.duree) || 20)) % 60)).slice(-2) }); }),
        majLe: Date.now()
      });
    }
    return r.max;
  });
}
/* ===== Page publique du club : mise à jour seule (functions/page-club.js) =====
   Un changement de planning ou d'équipe marque la page « à refaire » (une lecture) ; elle est refaite
   dans les 5 minutes (avec trnRappelsMatch) et toutes les pages ouvertes chaque nuit (avec erreursPurge). */
const pageClub = require("./page-club");
async function pclubMarquer(clubId) {
  const ref = db.collection("club_pages").doc(clubId), s = await ref.get();
  if (s.exists && s.get("actif") === true && !s.get("aRefaire")) await ref.update({ aRefaire: true });
}
exports.pclubEvenement = onDocumentWritten("clubs/{clubId}/events/{eventId}", (e) => pclubMarquer(e.params.clubId));
exports.pclubEquipe = onDocumentWritten("clubs/{clubId}/teams/{teamId}", (e) => pclubMarquer(e.params.clubId));
async function pclubRefaire(champ) {
  const pages = await db.collection("club_pages").where(champ, "==", true).limit(100).get();
  for (const p of pages.docs) {
    try {
      // La marque est retirée avant la lecture : un changement pendant le calcul sera repris au passage suivant.
      if (p.get("aRefaire")) await p.ref.update({ aRefaire: FieldValue.delete() });
      if (p.get("actif") !== true) continue;
      const club = db.collection("clubs").doc(p.id);
      const [ev, eq] = await Promise.all([club.collection("events").get(), club.collection("teams").get()]);
      const neuf = pageClub.miseAJour(p.data(), ev.docs.map((d) => d.data()), eq.docs.map((d) => d.data()), parisMaintenant().jour, p.id);
      if (neuf) await p.ref.update(Object.assign(neuf, { majLe: Date.now() }));
    } catch (err) { console.error("pclub", p.id, err && err.message); }
  }
}

exports.trnRappelsMatch = onSchedule({ schedule: "every 5 minutes", timeZone: "Europe/Paris", memory: "256MiB" }, async () => {
  const now = parisMaintenant();
  try { await pclubRefaire("aRefaire"); } catch (e) { console.error("pclubRefaire", e && e.message); }
  const vieux = await db.collection("trn_rappels").where("date", "<", now.jour).limit(300).get();
  await Promise.all(vieux.docs.map((d) => d.ref.delete().catch(() => {})));
  // Tournois du jour : la suite se décale si un match déborde (avant les rappels, qui lisent la nouvelle heure).
  const duJour = await db.collection("trn_pages").where("date", "==", now.jour).limit(50).get();
  for (const d of duJour.docs) {
    try { await trnRetardAppliquer(String(d.get("clubId") || ""), String(d.get("eventId") || "")); } catch (e) { console.error("trnRetard", d.id, e && e.message); }
  }
  const subs = await db.collection("trn_rappels").where("date", "==", now.jour).limit(2000).get();
  if (subs.empty) return;
  const parPid = {};
  subs.forEach((d) => { const x = d.data(); (parPid[x.pid] = parPid[x.pid] || []).push({ ref: d.ref, x }); });
  for (const pid of Object.keys(parPid)) {
    try {
      const ps = await db.collection("trn_pages").doc(pid).get(); if (!ps.exists) continue;
      const p = ps.data(), noms = {}; (p.equipes || []).forEach((q) => { if (q && q.id) noms[q.id] = String(q.nom || ""); });
      const codes = await db.collection("trn_matchs").where("clubId", "==", String(p.clubId)).where("eventId", "==", String(p.eventId)).limit(600).get();
      const parMatch = {}; codes.forEach((d) => { const m = d.data(); if (m && m.matchId) parMatch[m.matchId] = m; });
      const matchs = (p.matchs || []).map((m) => {
        const c = parMatch[m.id] || {};
        return { id: m.id, debut: c.debut || m.debut, terrain: c.terrain || m.terrain, statut: c.statut || "prevu", a: m.a ? noms[m.a] : (c.nomA || ""), b: m.b ? noms[m.b] : (c.nomB || ""), cat: m.cat };
      });
      const messages = [], cibles = [];
      for (const s of parPid[pid]) {
        const nom = noms[s.x.equipeId]; if (!nom) continue;
        const env = s.x.envoyes || {};
        matchs.forEach((m) => {
          if (m.statut !== "prevu" || env[m.id] || (m.a !== nom && m.b !== nom)) return;
          const d = hMin(m.debut); if (d == null) return;
          const dans = d - now.min; if (dans < 1 || dans > 12) return;
          const adv = m.a === nom ? m.b : m.a, L = s.x.langue || "fr";
          const lien = "https://generalmanagerapp.fr/tournoi/?t=" + encodeURIComponent(pid) + "&eq=" + encodeURIComponent(s.x.equipeId);
          messages.push({ token: s.x.token, notification: { title: (tn(L, "Prochain match") + " · " + dans + " min").slice(0, 80), body: (nom + " " + tn(L, "contre") + " " + (adv || "?") + " · " + tn(L, "Terrain") + " " + m.terrain + " · " + m.debut).slice(0, 160) }, data: { url: lien }, webpush: webpushClub(String(p.clubId || ""), { headers: { Urgency: "high" }, fcmOptions: { link: lien } }) });
          cibles.push({ ref: s.ref, matchId: m.id });
          env[m.id] = true;
        });
      }
      if (!messages.length) continue;
      for (let i = 0; i < messages.length; i += 400) {
        const lot = messages.slice(i, i + 400), cib = cibles.slice(i, i + 400);
        const rep = await envoyerSur(lot, "tournoi " + pid);
        await Promise.all(rep.map((x, k) => {
          if (!x.success && jetonMort(x.error && x.error.code)) return cib[k].ref.delete().catch(() => {});
          return cib[k].ref.update(new FieldPath("envoyes", String(cib[k].matchId)), true).catch(() => {});
        }));
      }
    } catch (e) { console.error("trnRappelsMatch", pid, e); }
  }
});

// ── Tournoi : « match avancé / retardé » ──────────────────────────────────────
// À chaque écriture du staff sur trn_pages : si l'heure d'un match pas encore joué a bougé d'au moins 5 minutes,
// les appareils qui suivent une des deux équipes (trn_rappels) reçoivent la nouvelle heure. Aucune donnée du public.
const { trnDecalages, trnDecalagePourEquipe } = require("./trn-decalage");
exports.trnMatchDecale = onDocumentUpdated("trn_pages/{pid}", async (event) => {
  const avant = event.data.before.data(), apres = event.data.after.data(), pid = event.params.pid;
  const dec = trnDecalages(avant, apres, 5);
  if (!dec.length) return;
  const subs = await db.collection("trn_rappels").where("pid", "==", pid).limit(1000).get();
  if (subs.empty) return;
  const noms = {}; (apres.equipes || []).forEach((q) => { if (q && q.id) noms[q.id] = String(q.nom || ""); });
  const parMatch = {}; (apres.matchs || []).forEach((m) => { if (m && m.id) parMatch[m.id] = m; });
  const resolus = apres.resolus || {};
  const messages = [], cibles = [];
  subs.forEach((d) => {
    const x = d.data(), nom = noms[x.equipeId], dd = nom && trnDecalagePourEquipe(dec, x.equipeId);
    if (!dd) return;
    const m = parMatch[dd.matchId] || {}, r = resolus[dd.matchId] || {};
    const advId = (m.a || r.a) === x.equipeId ? (m.b || r.b) : (m.a || r.a), adv = advId ? noms[advId] : "";
    const L = notifLangue(x.langue), lien = "https://generalmanagerapp.fr/tournoi/?t=" + encodeURIComponent(pid) + "&eq=" + encodeURIComponent(x.equipeId);
    messages.push({ token: x.token, notification: { title: (tn(L, dd.delta < 0 ? "Match avancé" : "Match retardé") + " · " + dd.vers).slice(0, 80),
      body: (nom + " " + tn(L, "contre") + " " + (adv || "?") + " · " + tn(L, "nouvelle heure") + " " + dd.vers + " (" + tn(L, "au lieu de") + " " + dd.de + ")" + (dd.terrain ? " · " + tn(L, "Terrain") + " " + dd.terrain : "")).slice(0, 160) },
      data: { url: lien }, webpush: webpushClub(String(apres.clubId || ""), { headers: { Urgency: "high" }, fcmOptions: { link: lien } }) });
    cibles.push(d.ref);
  });
  for (let i = 0; i < messages.length; i += 400) {
    const lot = messages.slice(i, i + 400), cib = cibles.slice(i, i + 400);
    const rep = await envoyerSur(lot, "tournoi " + pid);
    await Promise.all(rep.map((r, k) => (!r.success && jetonMort(r.error && r.error.code)) ? cib[k].delete().catch(() => {}) : null));
  }
});

exports.purgeDiscussionsMasquees = onSchedule("every day 03:30", async () => {
  const limite = Timestamp.fromMillis(Date.now() - 365 * 24 * 3600 * 1000);
  const clubs = await db.collection("clubs").get();
  for (const club of clubs.docs) {
    const vieux = await club.ref.collection("dms").where("lastTs", "<", limite).get();
    for (const dm of vieux.docs) {
      const uids = dm.data().memberUids || [];
      const reads = await Promise.all(uids.map((u) => dm.ref.collection("reads").doc(u).get()));
      if (!uids.length || !reads.every((r) => r.exists && r.data().masque === true)) continue;
      await db.recursiveDelete(dm.ref);
    }
  }
});

// Test des notifications du club (bouton de Communauté › réglages) : envoie une
// vraie notification à l'abonnement de la personne et note le résultat.
exports.onClubPushPing = onDocumentCreated("clubs/{clubId}/push_ping/{id}", async (event) => {
  const ref = event.data && event.data.ref;
  const d = event.data && event.data.data();
  if (!ref || !d || !d.uid) return;
  const sub = await db.collection("clubs").doc(event.params.clubId).collection("push_subscriptions").doc(d.uid).get();
  // Le test vise l'appareil qui le demande ; `test` revient jusqu'à lui et prouve la réception.
  const tous = entreesDe(sub), l = d.appareil ? tous.filter((a) => a.id === d.appareil) : tous;
  if (!l.length) { await ref.update({ ok: false, erreur: "aucun abonnement pour cet appareil dans ce club (active les notifications dans les réglages)" }); return; }
  const rep = await envoyerSur(l.map((a) => { const g = notifLangue(a.langue); return {
    token: a.token, notification: { title: tn(g, "Test de notification"), body: tn(g, "Si tu vois ceci, les messages du club t'arriveront.") },
    data: { url: "./", test: event.params.id }, webpush: webpushClub(event.params.clubId, { headers: { Urgency: "high" } }) }; }), "test " + event.params.clubId);
  for (let k = 0; k < rep.length; k++) if (!rep[k].success && jetonMort(rep[k].error && rep[k].error.code)) await oublierJeton(l[k].ref, l[k].token);
  const ok = rep.some((x) => x.success);
  await ref.update({ ok, erreur: ok ? "" : String((rep[0].error && (rep[0].error.code || rep[0].error.message)) || "erreur").slice(0, 200) });
});

/* ===== Synchro FFBB (classement + résultats de la poule) =====
   API NON officielle de la FFBB (celle de l'appli mobile) : jetons publics lus
   dans api.ffbb.app/items/configuration, poule dans items/ffbbserver_poules/{id},
   recherche dans Meilisearch. Elle peut changer sans prévenir : en cas d'échec
   on garde les données déjà en base et on le dit, on ne casse rien. */
// Adresses connues de l'API (la première qui répond est utilisée).
const FFBB_APIS = ["https://api.ffbb.app/", "https://bo.ffbb.com/", "https://bo.ffbb.app/"];
const FFBB_MS = "https://meilisearch-prod.ffbb.app/multi-search";
const FFBB_UA = "okhttp/4.12.0";

async function ffbbJson(url, opt) {
  const r = await fetch(url, Object.assign({ headers: {} }, opt));
  if (!r.ok) {
    // Début de la réponse : permet de distinguer un champ refusé (Directus) d'un blocage réseau (CDN).
    let corps = "";
    try { corps = (await r.text()).replace(/\s+/g, " ").slice(0, 1600); } catch (e) { /* ignoré */ }
    throw new Error("FFBB " + r.status + (corps ? " : " + corps : ""));
  }
  return r.json();
}
// Chemin relatif (« items/... ») essayé sur chaque adresse de FFBB_APIS.
async function ffbbApi(chemin, opt) {
  // Essaie chaque adresse, d'abord avec l'identité de l'appli mobile, puis comme un navigateur.
  const navigateur = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36",
    accept: "application/json, text/plain, */*", "accept-language": "fr-FR,fr;q=0.9", origin: "https://competitions.ffbb.com", referer: "https://competitions.ffbb.com/" };
  const essais = [opt || {}, Object.assign({}, opt || {}, { headers: Object.assign({}, (opt && opt.headers) || {}, navigateur) })];
  const erreurs = [];
  for (const o of essais) {
    for (const base of FFBB_APIS) {
      try { return await ffbbJson(base + chemin, o); } catch (e) {
        erreurs.push(base.replace(/^https:\/\//, "").replace(/\/$/, "") + " " + String(e.message).slice(0, 60));
      }
    }
  }
  throw new Error(chemin.split("?")[0] + " -> " + erreurs.join(" | "));
}
// Jetons publics de l'API : lus chez la FFBB, puis gardés (plateforme_config/ffbb_jetons). Quand la FFBB refuse la lecture
// (403 selon l'adresse du serveur Google), on réutilise les derniers jetons connus : la recherche (Meilisearch) répond encore.
async function ffbbTokens() {
  const ref = db.collection("plateforme_config").doc("ffbb_jetons");
  try {
    const j = await ffbbApi("items/configuration", { headers: { "user-agent": FFBB_UA } });
    const d = (j && j.data) || j || {};
    if (!d.key_dh || !d.key_ms) throw new Error("jetons FFBB introuvables");
    try { await ref.set({ dh: d.key_dh, ms: d.key_ms, maj: Date.now() }); } catch (e) { /* le cache est facultatif */ }
    return { dh: d.key_dh, ms: d.key_ms };
  } catch (e) {
    let c = null;
    try { const sn = await ref.get(); c = sn.exists ? sn.data() : null; } catch (e2) { /* ignoré */ }
    if (c && c.dh && c.ms) return { dh: c.dh, ms: c.ms, cache: c.maj || 0 };
    throw e;
  }
}
// « ASSOCIATION SPORTIVE MAGIQUE BASKET (6) » → {nom, num}
function ffbbEquipe(s) {
  const t = String(s == null ? "" : s).trim(), m = t.match(/^(.*?)\s*\((\d+)\)\s*$/);
  return m ? { nom: m[1].trim(), num: parseInt(m[2], 10) } : { nom: t, num: null };
}
function ffbbHeure(v) {
  const m = String(v == null ? "" : v).trim().match(/^(\d{1,2})\s*[:hH]?\s*(\d{2})/);
  return m ? ("0" + m[1]).slice(-2) + ":" + m[2] : "";
}
// Recherche d'une poule à partir de numéros de match (ceux de l'export FBI).
async function ffbbTrouverPoule(numeros) {
  const tk = await ffbbTokens();
  const votes = {};
  for (const n of numeros.slice(0, 4)) {
    const j = await ffbbJson(FFBB_MS, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + tk.ms, "user-agent": FFBB_UA },
      body: JSON.stringify({ queries: [{ indexUid: "ffbbserver_rencontres", q: String(n), limit: 20 }] })
    });
    const hits = (j && j.results && j.results[0] && j.results[0].hits) || [];
    hits.forEach((h) => {
      if (String(h.numero) !== String(n)) return;
      const id = h.idPoule && (h.idPoule.id || h.idPoule);
      if (id) votes[id] = (votes[id] || 0) + 1;
    });
  }
  return Object.keys(votes).sort((a, b) => votes[b] - votes[a]).map((id) => ({ id, votes: votes[id] }));
}
// Équipes d'un club à la FFBB d'après son nom (écran « Équipe professionnelle ») : {equipes:[pro], autres:[...]}.
// Recherche dans les rencontres (même index que la synchro) : on garde les équipes dont le nom contient les mots du club,
// et on reconnaît le niveau pro (Betclic Élite, Pro B, Ligue Féminine, NM1…) d'après le nom de la poule / compétition.
async function ffbbEquipesPro(nomClub) {
  const tk = await ffbbTokens();
  const bruit = ["basket", "basketball", "club", "association", "sportive", "section", "union", "saint", "sainte"];
  const mots = ffbbNomNorm(nomClub).split(" ").filter((w) => w.length >= 3 && bruit.indexOf(w) < 0);
  if (!mots.length) throw new Error("nom du club trop court pour la recherche");
  const j = await ffbbJson(FFBB_MS, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + tk.ms, "user-agent": FFBB_UA },
    body: JSON.stringify({ queries: [{ indexUid: "ffbbserver_rencontres", q: mots.join(" "), limit: 300 }] })
  });
  const hits = (j && j.results && j.results[0] && j.results[0].hits) || [];
  const pro = /betclic|\belite\b|\bpro ?[ab]\b|ligue f|\blf ?[12]\b|\bnm ?1\b|nationale masculine 1|liga/i;
  const groupes = {};
  hits.forEach((h) => {
    const comp = [h.idPoule, h.competitionId, h.competition, h.nomCompetition, h.idCompetition];
    const txt = JSON.stringify(comp);
    let niveau = "";
    const n = (o) => (o && typeof o === "object" ? (o.nom || o.libelle || "") : (typeof o === "string" ? o : ""));
    niveau = n(h.idPoule) || n(h.competitionId) || n(h.competition) || n(h.nomCompetition) || "";
    [h.nomEquipe1, h.nomEquipe2].forEach((brut) => {
      const e = ffbbEquipe(brut), nn = ffbbNomNorm(e.nom);
      if (!nn || !mots.every((w) => nn.indexOf(w) >= 0)) return;
      const g = (groupes[nn] = groupes[nn] || { nom: e.nom, niveau: "", pro: false });
      if (pro.test(txt)) { g.pro = true; if (niveau) g.niveau = String(niveau).slice(0, 60); }
      else if (!g.niveau && niveau) g.niveau = String(niveau).slice(0, 60);
    });
  });
  const liste = Object.keys(groupes).map((k) => groupes[k]);
  const fmt = (g) => ({ nom: String(g.nom).slice(0, 80), niveau: g.niveau });
  return { equipes: liste.filter((g) => g.pro).slice(0, 8).map(fmt), autres: liste.filter((g) => !g.pro).slice(0, 8).map(fmt) };
}
// Lit la poule : {nom, rencontres:[...], classement:[...]} au format de l'appli.
// Deux appels, comme le fait le client open source de l'API : la poule (avec son classement)
// puis ses rencontres. Demander des champs de rencontres imbriqués dans la poule est refusé (403).
async function ffbbLirePoule(pouleId, numeros) {
  try { return await ffbbLirePouleDirectus(pouleId); } catch (e) {
    // Directus (api.ffbb.app) refuse parfois les serveurs Google : on lit alors via la recherche (Meilisearch), qui répond.
    try { return await ffbbLirePouleMeili(pouleId, numeros); } catch (e2) { throw new Error("recherche : " + String(e2.message).slice(0, 520) + " || directus : " + String(e.message).slice(0, 90)); }
  }
}
// Deux noms d'équipe désignent la même équipe : sans accents ni ponctuation, « ST » = « SAINT »,
// et le suffixe « - 1 » / « (1) » (numéro d'équipe du club) est facultatif d'un côté comme de l'autre.
function ffbbNomNorm(t) {
  return String(t == null ? "" : t).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\(\s*\d+\s*\)\s*$/, " ").replace(/\s+-\s*\d+\s*$/, " ").replace(/[^a-z0-9]+/g, " ").trim()
    .replace(/\bst\b/g, "saint").replace(/\bste\b/g, "sainte");
}
function ffbbMemeEquipe(a, b) {
  const x = ffbbNomNorm(a), y = ffbbNomNorm(b);
  return !!x && !!y && (x === y || x.startsWith(y + " ") || y.startsWith(x + " "));
}
// Même résultat via Meilisearch : classement recalculé (2 pts victoire, 1 défaite ; pénalités et forfaits non connus).
async function ffbbLirePouleMeili(pouleId, numeros) {
  const tk = await ffbbTokens();
  const lire = (requete) => ffbbJson(FFBB_MS, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + tk.ms, "user-agent": FFBB_UA },
    body: JSON.stringify({ queries: [Object.assign({ indexUid: "ffbbserver_rencontres" }, requete)] })
  }).then((j) => (j && j.results && j.results[0] && j.results[0].hits) || []);
  let idPoule = String(pouleId);
  const dePoule = (h) => String((h.idPoule && (h.idPoule.id || h.idPoule)) || "") === idPoule;
  let hits = [];
  const erreurs = [];
  // 1) filtre direct (refusé si l'index n'a pas cet attribut filtrable) ; 2) recherche du numéro de poule, puis tri ici.
  let candidats = ["idPoule.id"];
  let attrsFiltrables = [];
  const essaiFiltre = async (champ) => {
    for (const val of ['"' + idPoule + '"', idPoule]) {
      try { const h = await lire({ q: "", filter: champ + " = " + val, limit: 1000 }); if (h.length) return h; }
      catch (e) {
        const m = String(e.message);
        const i = m.indexOf("Available");
        erreurs.push("filtre " + champ + ": " + (i >= 0 ? m.slice(i, i + 220) : m.slice(0, 150)));
        // Le message de Meilisearch donne la liste des attributs filtrables : on retient ceux qui parlent de poule.
        const noms = (m.slice(i >= 0 ? i : 0).match(/`([^`]+)`/g) || []).map((x) => x.replace(/`/g, ""));
        if (noms.length > attrsFiltrables.length) attrsFiltrables = noms;
        noms.filter((n) => /poule/i.test(n) && candidats.indexOf(n) < 0).forEach((n) => candidats.push(n));
        break;
      }
    }
    return [];
  };
  for (let k = 0; k < candidats.length && k < 6 && !hits.length; k++) hits = await essaiFiltre(candidats[k]);
  // 2) Aucun filtre « poule » possible : on part d'un match connu de l'équipe (recherche par numéro), on lit sa compétition
  // par un des attributs filtrables, puis on ne garde ici que les matchs de la poule.
  // (Les numéros de match de l'export FBI ne sont pas uniques : on retrouve le match par les deux équipes.)
  if (!hits.length && attrsFiltrables.length && (numeros || []).length) {
    try {
      let modele = null, diag = "";
      for (const r of numeros.slice(0, 8)) {
        // Plusieurs recherches (les deux équipes, puis chacune) : l'index peut écrire un nom autrement que l'export FBI.
        let h = [];
        for (const qq of [r.e1 + " " + r.e2, r.e1, r.e2]) {
          const part = await lire({ q: qq, limit: 100 });
          h = h.concat(part);
          if (!diag) diag = r.e1 + " / " + r.e2 + ": " + part.length + " résultats" + (part[0] ? ", 1er=" + part[0].nomEquipe1 + " vs " + part[0].nomEquipe2 + " idPoule=" + String(JSON.stringify(part[0].idPoule)).slice(0, 50) : "");
          if (part.some((x) => x.idPoule && ffbbMemeEquipe(x.nomEquipe1, r.e1) && ffbbMemeEquipe(x.nomEquipe2, r.e2) || x.idPoule && ffbbMemeEquipe(x.nomEquipe1, r.e2) && ffbbMemeEquipe(x.nomEquipe2, r.e1))) break;
        }
        // L'identifiant de poule de l'export FBI peut différer de celui de l'index : on se fie au match des deux équipes.
        const ok = h.filter((x) => x.idPoule && ((ffbbMemeEquipe(x.nomEquipe1, r.e1) && ffbbMemeEquipe(x.nomEquipe2, r.e2)) || (ffbbMemeEquipe(x.nomEquipe1, r.e2) && ffbbMemeEquipe(x.nomEquipe2, r.e1))));
        ok.sort((x, y) => String(y.date_rencontre || "").localeCompare(String(x.date_rencontre || "")));
        // On préfère les matchs où le numéro d'équipe (« - 1 ») est identique des deux côtés.
        const brut = (t) => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        const stricts = ok.filter((x) => (brut(x.nomEquipe1) === brut(r.e1) && brut(x.nomEquipe2) === brut(r.e2)) || (brut(x.nomEquipe1) === brut(r.e2) && brut(x.nomEquipe2) === brut(r.e1)));
        const choix = stricts.length ? stricts : ok;
        modele = choix.filter(dePoule)[0] || choix[0] || null;
        if (modele) { const np = String(modele.idPoule.id || modele.idPoule); if (np !== idPoule) { erreurs.push("poule corrigée " + idPoule + " → " + np); idPoule = np; } break; }
      }
      if (!modele) erreurs.push("aucun match connu trouvé (" + diag + ")");
      else {
        const valeur = (o, chemin) => chemin.split(".").reduce((a, k) => (a && a[k] !== undefined ? a[k] : undefined), o);
        const ordre = attrsFiltrables.filter((a) => /^competitionId\./.test(a)).concat(attrsFiltrables.filter((a) => !/^competitionId\./.test(a) && a !== "_geo" && !/^commune\./.test(a)));
        for (const a of ordre.slice(0, 14)) {
          const v = valeur(modele, a);
          if (v === undefined || v === null || typeof v === "object") continue;
          let h;
          try { h = await lire({ q: "", filter: a + " = " + JSON.stringify(String(v)), limit: 1000 }); } catch (e) { erreurs.push(a + ": " + String(e.message).slice(0, 80)); continue; }
          const mien = h.filter(dePoule);
          if (mien.length >= 2) { hits = mien; break; }
        }
        if (!hits.length) erreurs.push("compétition: aucun attribut utilisable (" + ordre.slice(0, 14).join(",") + ")");
      }
    } catch (e) { erreurs.push("compétition: " + String(e.message).slice(0, 150)); }
  }
  if (!hits.length) {
    try { const h = await lire({ q: idPoule, limit: 1000 }); hits = h.filter(dePoule);
      if (!hits.length) erreurs.push("recherche: " + h.length + " résultats, exemple idPoule=" + String(JSON.stringify(h[0] && h[0].idPoule)).slice(0, 80)); }
    catch (e) { erreurs.push("recherche: " + String(e.message).slice(0, 150)); }
  }
  if (!hits.length) throw new Error("aucune rencontre" + (erreurs.length ? " (" + erreurs.join(" ; ") + ")" : ""));
  hits.sort((x, y) => String(x.date_rencontre || "").localeCompare(String(y.date_rencontre || "")));
  const num = (v) => (v === null || v === undefined || v === "" || isNaN(Number(v)) ? null : Number(v));
  const rencontres = hits.map((r) => {
    const a = ffbbEquipe(r.nomEquipe1), b = ffbbEquipe(r.nomEquipe2);
    const s1 = num(r.resultatEquipe1), s2 = num(r.resultatEquipe2);
    const joue = r.joue === true || (s1 !== null && s2 !== null && s1 + s2 > 0);
    return { num: String(r.numero), e1: a.nom, n1: a.num, e2: b.nom, n2: b.num,
      date: String(r.date_rencontre || "").slice(0, 10), heure: ffbbHeure(r.horaire),
      s1: joue ? s1 : null, s2: joue ? s2 : null, f1: false, f2: false };
  });
  const eq = {};
  const get = (nom, n) => (eq[nom] = eq[nom] || { nom, num: n, pts: 0, j: 0, g: 0, p: 0, f: 0, pp: 0, pc: 0, diff: 0 });
  rencontres.forEach((r) => {
    const A = get(r.e1, r.n1), B = get(r.e2, r.n2);
    if (r.s1 === null || r.s2 === null) return;
    A.j++; B.j++; A.pp += r.s1; A.pc += r.s2; B.pp += r.s2; B.pc += r.s1;
    if (r.s1 > r.s2) { A.g++; A.pts += 2; B.p++; B.pts += 1; } else if (r.s2 > r.s1) { B.g++; B.pts += 2; A.p++; A.pts += 1; }
  });
  const classement = Object.keys(eq).map((k) => { const e = eq[k]; e.diff = e.pp - e.pc; return e; })
    .sort((x, y) => y.pts - x.pts || y.diff - x.diff).map((e, i) => Object.assign({ rang: i + 1 }, e));
  const p = hits[0].idPoule;
  return { nom: (p && p.nom) || "", rencontres, classement };
}
async function ffbbLirePouleDirectus(pouleId) {
  const tk = await ffbbTokens();
  const h = { authorization: "Bearer " + tk.dh, "user-agent": FFBB_UA };
  const q = new URLSearchParams();
  ["id", "nom", "classements.id", "classements.position", "classements.points", "classements.matchJoues", "classements.gagnes",
    "classements.perdus", "classements.nombreForfaits", "classements.paniersMarques", "classements.paniersEncaisses",
    "classements.difference", "classements.horsClassement", "classements.organisme_nom"].forEach((f) => q.append("fields[]", f));
  q.set("deep[classements][_limit]", "1000");
  const j = await ffbbApi("items/ffbbserver_poules/" + encodeURIComponent(pouleId) + "?" + q.toString(), { headers: h });
  const d = (j && j.data) || j;
  if (!d) throw new Error("poule introuvable");
  const qr = new URLSearchParams();
  ["numero", "nomEquipe1", "nomEquipe2", "resultatEquipe1", "resultatEquipe2", "joue", "date_rencontre", "horaire",
    "forfaitEquipe1", "forfaitEquipe2"].forEach((f) => qr.append("fields[]", f));
  qr.set("filter", JSON.stringify({ idPoule: { _eq: String(pouleId) } }));
  qr.set("limit", "1000");
  qr.set("sort[]", "date_rencontre");
  const jr = await ffbbApi("items/ffbbserver_rencontres?" + qr.toString(), { headers: h });
  const lignes = (jr && jr.data) || [];
  if (!Array.isArray(lignes) || !lignes.length) throw new Error("aucune rencontre pour cette poule");
  const rencontres = lignes.map((r) => {
    const a = ffbbEquipe(r.nomEquipe1), b = ffbbEquipe(r.nomEquipe2);
    const joue = r.joue === true || (r.resultatEquipe1 != null && r.resultatEquipe2 != null && (r.resultatEquipe1 + r.resultatEquipe2) > 0);
    return {
      num: String(r.numero), e1: a.nom, n1: a.num, e2: b.nom, n2: b.num,
      date: String(r.date_rencontre || "").slice(0, 10), heure: ffbbHeure(r.horaire),
      s1: joue ? r.resultatEquipe1 : null, s2: joue ? r.resultatEquipe2 : null,
      f1: !!r.forfaitEquipe1, f2: !!r.forfaitEquipe2
    };
  });
  const classement = (d.classements || []).filter((c) => !c.horsClassement).map((c) => {
    const e = ffbbEquipe(c.organisme_nom);
    return { rang: c.position, nom: e.nom, num: e.num, pts: c.points, j: c.matchJoues, g: c.gagnes, p: c.perdus,
      f: c.nombreForfaits || 0, pp: c.paniersMarques, pc: c.paniersEncaisses, diff: c.difference };
  }).sort((x, y) => (x.rang || 99) - (y.rang || 99));
  return { nom: d.nom || "", rencontres, classement };
}
// Applique la poule FFBB à un championnat : met à jour scores/dates des rencontres connues
// (par numéro), garde les autres. Renvoie {champ, changements:[texte]}.
function ffbbAppliquer(champ, poule) {
  const anc = champ.rencontres || [];
  const parNum = {};
  poule.rencontres.forEach((r) => { parNum[r.num] = r; });
  const vus = {};
  const out = anc.map((m) => {
    const n = parNum[String(m.num)];
    if (!n) return m;
    vus[String(m.num)] = 1;
    return Object.assign({}, m, {
      date: n.date || m.date, heure: n.heure || m.heure,
      s1: n.s1, s2: n.s2, f1: n.f1, f2: n.f2
    });
  });
  poule.rencontres.forEach((n) => {
    if (vus[n.num]) return;
    out.push(Object.assign({ key: champ.division + "|" + n.num, division: champ.division, salle: "", emarque: "" }, n));
  });
  const nous = champ.nous || {};
  const rangDe = (cl) => { const t = (cl || []).find((x) => x.nom === nous.nom && (nous.num == null || x.num === nous.num)); return t ? t.rang : null; };
  const changements = [];
  const r0 = rangDe(champ.classementFfbb), r1 = rangDe(poule.classement);
  let rang = null;   // pour la notification, rédigée dans la langue de chaque appareil
  if (r1 && r0 && r1 !== r0) { changements.push(`Classement : ${r0}${r0 === 1 ? "er" : "e"} → ${r1}${r1 === 1 ? "er" : "e"} (${champ.division})`); rang = { avant: r0, apres: r1, division: champ.division }; }
  else if (r1 && !r0 && champ.ffbb && champ.ffbb.maj) { changements.push(`Classement : ${r1}${r1 === 1 ? "er" : "e"} (${champ.division})`); rang = { avant: null, apres: r1, division: champ.division }; }
  const joues = (arr) => (arr || []).filter((m) => m.s1 != null && m.s2 != null).length;
  if (joues(out) > joues(anc)) changements.push(`Nouveaux résultats dans la poule (${champ.division})`);
  return {
    champ: Object.assign({}, champ, { rencontres: out, classementFfbb: poule.classement, pouleNom: poule.nom, maj: Date.now() }),
    changements, rang
  };
}
// Notification à tout le club ; fabrique(langue) → {title, body}.
async function ffbbPush(clubId, fabrique) {
  const subs = await db.collection("clubs").doc(clubId).collection("push_subscriptions").get();
  const entrees = subs.docs.flatMap(entreesDe);
  if (!entrees.length) return;
  await envoyerParLangue(clubId, entrees, fabrique, { url: "./" });
}
// « Classement : 3e → 2e (U15 M Régionale) » dans la langue de l'appareil.
function texteRang(x, l) {
  const r = (n) => rangLangue(n, l);
  return `${tn(l, "Classement")}${l === "fr" ? " :" : ":"} ${x.avant ? r(x.avant) + " → " : ""}${r(x.apres)} (${x.division})`;
}
// Matchs de NOTRE équipe dont la date/heure a changé ou dont le score vient d'arriver.
function ffbbDiffNous(anc, nouv, nous) {
  if (!nous || !nous.nom) return [];
  const estNous = (m) => {
    const a = m.e1 === nous.nom && (nous.num == null || m.n1 === nous.num);
    const b = m.e2 === nous.nom && (nous.num == null || m.n2 === nous.num);
    return a ? 1 : (b ? 2 : 0);
  };
  const avant = {};
  (anc || []).forEach((m) => { avant[String(m.num)] = m; });
  const out = [];
  (nouv || []).forEach((m) => {
    const cote = estNous(m); if (!cote) return;
    const a = avant[String(m.num)]; if (!a) return;
    const dom = cote === 1, adv = dom ? m.e2 : m.e1;
    if (m.date && a.date && (m.date !== a.date || (m.heure || "") !== (a.heure || ""))) {
      out.push({ type: "deplace", num: String(m.num), adv, dom, date: m.date, heure: m.heure || "" });
    }
    const joueAvant = a.s1 != null && a.s2 != null, joue = m.s1 != null && m.s2 != null;
    if ((joue && !joueAvant) || (!a.f1 && !a.f2 && (m.f1 || m.f2))) {
      const nousS = dom ? m.s1 : m.s2, euxS = dom ? m.s2 : m.s1;
      const forfaitNous = dom ? m.f1 : m.f2, forfaitEux = dom ? m.f2 : m.f1;
      out.push({ type: "resultat", num: String(m.num), adv, dom, nous: nousS, eux: euxS, forfaitNous: !!forfaitNous, forfaitEux: !!forfaitEux });
    }
  });
  return out;
}
const dateFr = (d) => String(d || "").split("-").reverse().join("/");
function texteResultat(x) {
  if (x.forfaitNous && !x.forfaitEux) return `Défaite par forfait contre ${x.adv}`;
  if (x.forfaitEux && !x.forfaitNous) return `Victoire par forfait contre ${x.adv}`;
  if (x.nous == null || x.eux == null) return `Match contre ${x.adv} : forfait`;
  const quoi = x.nous > x.eux ? "Victoire" : (x.nous < x.eux ? "Défaite" : "Match nul");
  return `${quoi} ${x.nous}-${x.eux} ${x.dom ? "contre" : "à"} ${x.adv}`;
}
// Message dans le canal de l'équipe → la Function onChannelMessage notifie les familles.
async function ffbbAlertesEquipe(clubId, champ, diffs) {
  if (!diffs.length || !champ.equipe) return;
  const clubRef = db.collection("clubs").doc(clubId);
  const teams = await clubRef.collection("teams").where("name", "==", champ.equipe).limit(1).get();
  if (teams.empty) return;
  const canal = clubRef.collection("channels").doc(teams.docs[0].id);
  if (!(await canal.get()).exists) return;    // canal supprimé volontairement : on ne le recrée pas
  const club = (await clubRef.get()).data() || {};
  for (const x of diffs) {
    const evSnap = await clubRef.collection("events").doc("champ-" + champ.id + "-" + x.num).get();
    const ev = evSnap.exists ? evSnap.data() : null;
    let texte = "";
    if (x.type === "deplace") {
      // Date/heure retouchées dans GM : le planning ne suit pas la FFBB, on ne prévient pas.
      if (ev && ev.fbi && ((ev.date || "") !== (ev.fbi.date || "") || (ev.heure || "") !== (ev.fbi.heure || ""))) continue;
      texte = `Match déplacé (FFBB)\n${champ.equipe} ${x.dom ? "contre" : "à"} ${x.adv} : nouveau rendez-vous le ${dateFr(x.date)}${x.heure ? " à " + x.heure : ""}`;
    } else {
      if (ev && ev.score && ev.score.asmb === x.nous && ev.score.adv === x.eux) continue;   // déjà saisi dans GM
      texte = `Résultat\n${champ.equipe} : ${texteResultat(x)}`;
    }
    await canal.collection("messages").add({
      text: texte, pseudo: club.name || "Club", ts: FieldValue.serverTimestamp(), likeUsers: [], heartUsers: []
    });
  }
}
async function ffbbSyncChamp(clubId, ref, champ, notifier) {
  const poule = await ffbbLirePoule(champ.ffbb.pouleId, (champ.rencontres || []).filter((r) => r && r.e1 && r.e2).slice(0, 40).map((r) => ({ e1: r.e1, e2: r.e2, date: r.date || "" })));
  const r = ffbbAppliquer(champ, poule);
  r.champ.ffbb = Object.assign({}, champ.ffbb, { maj: Date.now(), erreur: "" });
  await ref.set(JSON.parse(JSON.stringify(r.champ)));
  if (notifier) {
    try { await ffbbAlertesEquipe(clubId, r.champ, ffbbDiffNous(champ.rencontres, r.champ.rencontres, champ.nous)); } catch (e) { /* l'alerte ne bloque jamais la synchro */ }
    // Seul le classement est notifié : les résultats partent déjà dans le canal de l'équipe.
    if (r.rang) { const x = r.rang; await ffbbPush(clubId, (l) => ({ title: tn(l, "Championnat"), body: texteRang(x, l) })); }
  }
  return r.changements;
}

// ── Découverte des poules du club (1.67.0) ──
// Cherche à la FFBB les matchs du club d'après son nom (plusieurs noms possibles : l'ancien nom peut rester sur le site),
// repère les poules pas encore liées et les range dans clubs/{id}/ffbb_decouvertes pour validation par le dirigeant ou la secrétaire.
const FFBB_BRUIT = ["basket", "basketball", "club", "association", "sportive", "section", "union", "saint", "sainte"];
function ffbbNomsClub(brut) {
  return String(brut || "").split(/[;\n/]+/).map((x) => x.trim()).filter(Boolean).slice(0, 4);
}
function ffbbMotsClub(nom) {
  return ffbbNomNorm(nom).split(" ").filter((w) => w.length >= 3 && FFBB_BRUIT.indexOf(w) < 0);
}
function ffbbPhaseDe(txt) {
  const t = String(txt || "").toLowerCase();
  if (/phases? finales?/.test(t)) return "Phases finales";
  const m = t.match(/phase\s*([123])/);
  return m ? "Phase " + m[1] : "";
}
// Retourne {nouvelles:[docs], total} ; ne lève pas pour une recherche vide.
async function ffbbDecouvrirClub(clubId, opt) {
  const clubRef = db.collection("clubs").doc(clubId);
  const club = (await clubRef.get()).data() || {};
  let nomBrut = opt && opt.nom != null ? String(opt.nom).slice(0, 200) : (club.ffbbNom || club.name || "");
  if (opt && opt.nom != null) await clubRef.set({ ffbbNom: nomBrut.trim() }, { merge: true });
  const noms = ffbbNomsClub(nomBrut);
  const jeux = noms.map(ffbbMotsClub).filter((m) => m.length);
  if (!jeux.length) throw new Error("nom du club trop court pour la recherche");
  const tk = await ffbbTokens();
  const liees = {};
  (await clubRef.collection("championnats").get()).forEach((d) => { const f = (d.data() || {}).ffbb; if (f && f.pouleId) liees[String(f.pouleId)] = 1; });
  const limite = new Date(Date.now() - 30 * 86400000).toISOString().slice(0, 10);
  const groupes = {};
  for (const mots of jeux) {
    for (let page = 0; page < 3; page++) {
      const j = await ffbbJson(FFBB_MS, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + tk.ms, "user-agent": FFBB_UA },
        body: JSON.stringify({ queries: [{ indexUid: "ffbbserver_rencontres", q: mots.join(" "), limit: 1000, offset: page * 1000 }] })
      });
      const hits = (j && j.results && j.results[0] && j.results[0].hits) || [];
      hits.forEach((h) => {
        const pid = String((h.idPoule && (h.idPoule.id || h.idPoule)) || "");
        if (!pid || typeof h.idPoule !== "object") return;
        const date = String(h.date_rencontre || "").slice(0, 10);
        [[h.nomEquipe1, h.nomEquipe2], [h.nomEquipe2, h.nomEquipe1]].forEach(([moi, adv]) => {
          const e = ffbbEquipe(moi), nn = ffbbNomNorm(e.nom);
          if (!nn || !mots.every((w) => nn.indexOf(w) >= 0)) return;
          const k = pid + "__" + (e.num == null ? 0 : e.num);
          const g = (groupes[k] = groupes[k] || { pid, nom: e.nom, num: e.num, nb: 0, debut: "", fin: "", adv: [], pouleNom: h.idPoule.nom || "", comp: "" });
          g.nb++;
          if (date && (!g.debut || date < g.debut)) g.debut = date;
          if (date && (!g.fin || date > g.fin)) g.fin = date;
          const a = ffbbEquipe(adv).nom;
          if (a && g.adv.length < 3 && g.adv.indexOf(a) < 0) g.adv.push(a);
          const c = h.competitionId;
          if (c && typeof c === "object" && !g.comp) g.comp = String(c.nom || c.libelle || "");
        });
      });
      if (hits.length < 1000) break;
    }
  }
  const nouvelles = [];
  let total = 0;
  for (const k of Object.keys(groupes)) {
    const g = groupes[k];
    if (liees[g.pid] || !g.fin || g.fin < limite) continue;   // déjà liée, ou saison passée
    total++;
    const ref = clubRef.collection("ffbb_decouvertes").doc(k.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, 120));
    if ((await ref.get()).exists) continue;
    const d = {
      pouleId: g.pid, pouleNom: String(g.pouleNom).slice(0, 160), comp: String(g.comp).slice(0, 160),
      nom: String(g.nom).slice(0, 120), num: g.num == null ? null : g.num, nb: g.nb, debut: g.debut, fin: g.fin,
      adv: g.adv, phase: ffbbPhaseDe(g.pouleNom + " " + g.comp), etat: "nouveau", at: Date.now()
    };
    await ref.set(d);
    nouvelles.push(d);
  }
  return { nouvelles, total, nom: nomBrut };
}
// Une notification par nuit et par club (pas une par poule) aux dirigeants.
async function ffbbNotifierDecouvertes(clubId, nouvelles) {
  if (!nouvelles.length) return;
  const dirs = await db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", "dirigeant").get();
  const lib = (d) => [d.nom, d.phase].filter(Boolean).join(" · ");
  const items = nouvelles.slice(0, 3).map(lib);
  for (const d of dirs.docs) {
    await notifierCompte(clubId, uidDe(d), (l) => ({
      titre: tn(l, "Nouvelle phase trouvée"),
      corps: listeLangue(items, l) + (nouvelles.length > 3 ? " …" : "") + " : " + tn(l, "à confirmer dans Compétition")
    }));
  }
}
// Chaque nuit, après la synchro des poules liées : clubs qui ont un nom FFBB ou au moins un championnat lié.
exports.ffbbDecouverteNuit = onSchedule({ schedule: "every day 05:45", timeoutSeconds: 540 }, async () => {
  if (FFBB_EN_VEILLE) return;
  const clubs = await db.collection("clubs").get();
  for (const club of clubs.docs) {
    if (["suspended", "deleted", "purging"].includes(club.get("status"))) continue;
    try {
      let actif = !!club.get("ffbbNom");
      if (!actif) { const c = await club.ref.collection("championnats").get(); actif = c.docs.some((x) => ((x.data() || {}).ffbb || {}).pouleId); }
      if (!actif) continue;
      const r = await ffbbDecouvrirClub(club.id, null);
      await ffbbNotifierDecouvertes(club.id, r.nouvelles);
    } catch (e) { console.error("ffbbDecouverteNuit " + club.id + ":", e && e.message); }
  }
});

// Demande du dirigeant/coach (écran Championnats) : action "trouver" (cherche la poule
// d'après des numéros de match) ou "actualiser" (relit la poule d'un championnat).
exports.onFfbbDemande = onDocumentCreated("clubs/{clubId}/ffbb_demandes/{id}", async (event) => {
  const ref = event.data && event.data.ref;
  const d = event.data && event.data.data();
  if (!ref || !d) return;
  const clubId = event.params.clubId;
  try {
    if (d.action === "trouver") {
      const poules = await ffbbTrouverPoule((d.numeros || []).map(String));
      await ref.update({ ok: true, poules });
    } else if (d.action === "decouvrir") {
      const r = await ffbbDecouvrirClub(clubId, { nom: d.nom == null ? null : String(d.nom) });
      await ref.update({ ok: true, nouvelles: r.nouvelles.length, total: r.total, nom: r.nom });
    } else if (d.action === "lire_nom") {
      const c = (await db.collection("clubs").doc(clubId).get()).data() || {};
      await ref.update({ ok: true, nom: c.ffbbNom || c.name || "" });
    } else if (d.action === "equipes_pro") {
      const r = await ffbbEquipesPro(String(d.nom || "").slice(0, 120));
      await ref.update({ ok: true, equipes: r.equipes, autres: r.autres });
    } else if (d.action === "actualiser") {
      const cref = db.collection("clubs").doc(clubId).collection("championnats").doc(String(d.champId));
      const snap = await cref.get();
      const champ = snap.exists && snap.data();
      if (!champ) throw new Error("championnat introuvable");
      if (d.pouleId) champ.ffbb = Object.assign({}, champ.ffbb, { pouleId: String(d.pouleId) });
      if (!champ.ffbb || !champ.ffbb.pouleId) throw new Error("championnat pas encore lié à la FFBB");
      const ch = await ffbbSyncChamp(clubId, cref, champ, true);
      await ref.update({ ok: true, changements: ch });
    } else {
      await ref.update({ ok: false, erreur: "action inconnue" });
    }
  } catch (e) {
    await ref.update({ ok: false, erreur: String((e && e.message) || e).slice(0, 600) });
  }
});

// Chaque nuit : relit les poules liées (sauf les clubs suspendus / hors saison, on ne filtre pas ici).
// Réactivée le 06/12/2026 (test FFBB de la Plateforme : jetons et recherche OK depuis les serveurs Google).
// En veille du 03/11 au 06/12/2026 après des refus 403. Mettre true pour la remettre en veille.
const FFBB_EN_VEILLE = false;
exports.ffbbSyncNuit = onSchedule({ schedule: "every day 05:15", timeoutSeconds: 540 }, async () => {
  if (FFBB_EN_VEILLE) {
    await db.collection("plateforme_config").doc("ffbb_etat").set({ echecs: 0, erreur: "", veille: true, maj: Date.now() });
    return;
  }
  const clubs = await db.collection("clubs").get();
  let tentes = 0, echecs = 0, derniere = "";
  const erreursDetail = [];
  for (const club of clubs.docs) {
    const champs = await club.ref.collection("championnats").get();
    for (const c of champs.docs) {
      const champ = c.data();
      if (!champ.ffbb || !champ.ffbb.pouleId) continue;
      tentes++;
      try { await ffbbSyncChamp(club.id, c.ref, champ, true); }
      catch (e) {
        echecs++; derniere = String((e && e.message) || e).slice(0, 600);
        erreursDetail.push("- club " + club.id + " · poule " + champ.ffbb.pouleId + " : " + derniere.slice(0, 300));
        await c.ref.update({ "ffbb.erreur": derniere });
      }
    }
  }
  if (!tentes) return;
  // Alerte Plateforme dès la PREMIÈRE nuit où tout échoue (le super admin veut être prévenu tout de suite) :
  // notification push + rapport complet à copier depuis la Plateforme et à coller dans le chat pour réparer.
  const etatRef = db.collection("plateforme_config").doc("ffbb_etat");
  const etat = (await etatRef.get()).data() || {};
  const toutKo = echecs === tentes;
  const n = toutKo ? (etat.echecs || 0) + 1 : 0;
  const rapport = toutKo ? [
    "Rapport synchro FFBB du " + new Date().toISOString(),
    "Poules tentées : " + tentes + " · en échec : " + echecs + " · nuits d'affilée : " + n,
    "Fonction : ffbbSyncNuit → ffbbSyncChamp → ffbbLirePoule (Directus puis Meilisearch)",
    "Dernière erreur : " + derniere,
    "Détail par poule :", ...erreursDetail.slice(0, 8)
  ].join("\n") : "";
  await etatRef.set({ echecs: n, erreur: toutKo ? derniere : "", rapport, partiel: (!toutKo && echecs) ? echecs + "/" + tentes : "", maj: Date.now() });
  if (n === 1) await alerteSuperAdmin("Synchro FFBB cassée", echecs + " poule(s) sans réponse cette nuit. Rapport à copier dans la Plateforme.");
});

/* ===== Notifications « on vous a donné un rôle / un accès / un poste » ===== */
const NOTIF_ROLES = { dirigeant: "Dirigeant", coach: "Coach", parent: "Parent", joueur: "Joueur", bureau: "Bureau", benevole: "Bénévole" };
const NOTIF_TITRES = { tresorier: "Trésorier", secretaire: "Secrétaire", bureau: "Membre du bureau" };
const NOTIF_MODULES = {
  invitations: "Accès & invitations", parametres: "Paramètres", communaute: "Communauté", licences: "Licences",
  inscriptions: "Inscriptions", equipes: "Équipes", planning: "Planning", documents: "Documents", acces: "Accès coach",
  avis: "Avis & suggestions", fiches: "Fiches reçues", comptabilite: "Comptabilité", sponsors: "Sponsors & Partenaires",
  notesfrais: "Notes de frais", inventaire: "Inventaire"
};
// Envoie une notification à un compte du club (rien si pas d'abonnement push).
// fabrique(langue) → {titre, corps} ; langue de l'appareil, sinon celle du compte (langueCompte).
async function notifierCompte(clubId, uid, fabrique, langueCompte) {
  const entrees = entreesDe(await db.collection("clubs").doc(clubId).collection("push_subscriptions").doc(uid).get());
  if (!entrees.length) return;
  entrees.forEach((a) => { a.langue = a.langue || langueCompte; });
  await envoyerParLangue(clubId, entrees, (l) => { const x = fabrique(l); return { title: x.titre, body: x.corps }; }, { url: "./" }, { headers: { Urgency: "high" } });
}
// Phrases de la notification « Votre rôle a changé », par langue.
const NOTIF_ROLE_TPL = {
  fr: { role: "rôle", profil: "profil", attribue: (l) => `Le club vous a attribué le ${l}.`, acces: (l) => `Nouvel accès : ${l}.` },
  en: { role: "role", profil: "profile", attribue: (l) => `The club has given you: ${l}.`, acces: (l) => `New access: ${l}.` },
  ar: { role: "دور", profil: "صفة", attribue: (l) => `منحك النادي: ${l}.`, acces: (l) => `وصول جديد: ${l}.` },
  es: { role: "función", profil: "perfil", attribue: (l) => `El club te ha asignado: ${l}.`, acces: (l) => `Nuevo acceso: ${l}.` },
  it: { role: "ruolo", profil: "profilo", attribue: (l) => `Il club ti ha assegnato: ${l}.`, acces: (l) => `Nuovo accesso: ${l}.` },
  de: { role: "Rolle", profil: "Profil", attribue: (l) => `Der Verein hat Ihnen zugewiesen: ${l}.`, acces: (l) => `Neuer Zugang: ${l}.` }
};
// Phrase de la notification « Vous êtes bénévole » (poste, jour JJ/MM, heure, événement).
const NOTIF_BENEVOLE_TPL = {
  fr: (p, j, h, t) => `Poste « ${p} »${j ? " le " + j : ""}${h ? " à " + h : ""} : ${t}.`,
  en: (p, j, h, t) => `Post “${p}”${j ? " on " + j : ""}${h ? " at " + h : ""}: ${t}.`,
  ar: (p, j, h, t) => `منصب «${p}»${j ? " يوم " + j : ""}${h ? " على الساعة " + h : ""}: ${t}.`,
  es: (p, j, h, t) => `Puesto «${p}»${j ? " el " + j : ""}${h ? " a las " + h : ""}: ${t}.`,
  it: (p, j, h, t) => `Postazione «${p}»${j ? " il " + j : ""}${h ? " alle " + h : ""}: ${t}.`,
  de: (p, j, h, t) => `Posten „${p}“${j ? " am " + j : ""}${h ? " um " + h : ""}: ${t}.`
};

// Fiche publique envoyée en dehors des dates d'inscription du club : gardée, mais signalée au club.
// (La règle d'écriture est au bord de sa limite : le contrôle se fait ici.)
const { essaiDestinataires, essaiTexte } = require("./essais");
// Tâche du bureau donnée à quelqu'un (js/11d) : il est prévenu, pas celui qui se la donne.
const NOTIF_TACHE_TPL = {
  fr: (t, j) => `${t}${j ? " · pour le " + j : ""}`, en: (t, j) => `${t}${j ? " · due " + j : ""}`, ar: (t, j) => `${t}${j ? " · قبل " + j : ""}`,
  es: (t, j) => `${t}${j ? " · para el " + j : ""}`, it: (t, j) => `${t}${j ? " · entro il " + j : ""}`, de: (t, j) => `${t}${j ? " · bis " + j : ""}`
};
exports.onBureauTache = onDocumentWritten("clubs/{clubId}/bureau_taches/{id}", async (event) => {
  const avant = event.data && event.data.before.data(), t = event.data && event.data.after.data();
  if (!t || t.fait || !t.pour || t.pour === (avant && avant.pour) || t.pour === (t.dernier || t.par)) return;
  const jour = /^\d{4}-\d{2}-\d{2}$/.test(String(t.echeance || "")) ? t.echeance.split("-").reverse().join("/") : "";
  await notifierCompte(event.params.clubId, String(t.pour), (l) => ({ titre: tn(l, "Nouvelle tâche du bureau"), corps: (NOTIF_TACHE_TPL[l] || NOTIF_TACHE_TPL.fr)(String(t.titre || "").slice(0, 100), jour) }));
});

// Accueil de la secrétaire (js/11d) : le nombre de licences en attente, sans lui ouvrir les fiches (santé, mineurs).
async function chiffresBureau(clubRef) {
  const l = (await clubRef.collection("licences").select("statut", "saison").get()).docs.map((d) => d.data()), saison = saisonParis();
  await clubRef.collection("bureau_chiffres").doc("accueil").set({
    actives: l.filter((x) => x.statut === "validee" && (x.saison || saison) === saison).length,
    attente: l.filter((x) => x.statut && x.statut !== "validee").length, maj: Date.now()
  });
}
exports.onLicenceChiffres = onDocumentWritten("clubs/{clubId}/licences/{id}", async (event) => {
  const cle = (s) => s.exists ? (s.get("statut") || "") + "|" + (s.get("saison") || "") : null;
  if (cle(event.data.before) !== cle(event.data.after)) await chiffresBureau(db.collection("clubs").doc(event.params.clubId));
});
exports.onInscriptionHorsDelai = onDocumentCreated("clubs/{clubId}/inscription_submissions/{id}", async (event) => {
  if (!event.data) return;
  const club = await db.collection("clubs").doc(event.params.clubId).get();
  const d = (club.exists && club.get("dossier") && club.get("dossier").dates) || {};
  const t = Date.now();
  if ((d.duMs && t < d.duMs) || (d.auMs && t > d.auMs)) await event.data.ref.update({ horsDelai: true }).catch(() => {});
});

// Séance d'essai demandée sur la page publique du club, puis confirmée par le club : le coach de l'équipe est prévenu
// (le dirigeant si aucun coach n'est rattaché à l'équipe). 10 envois par heure et par club : le formulaire est public.
exports.onEssaiDemande = onDocumentWritten("clubs/{clubId}/essais/{id}", async (event) => {
  const avant = event.data && event.data.before.data(), e = event.data && event.data.after.data();
  if (!e || !e.equipeId) return;
  const neuve = !avant && e.statut === "nouvelle";
  const cle = (x) => (x && x.statut === "planifie" && x.seance ? x.seance.date + "|" + (x.seance.heure || "") : "");
  const confirme = !!avant && !!cle(e) && cle(e) !== cle(avant);
  if (!neuve && !confirme) return;
  const clubId = event.params.clubId, club = db.collection("clubs").doc(clubId);
  const eq = await club.collection("teams").doc(String(e.equipeId).replace(/\//g, "_")).get();
  if (!eq.exists) return; // équipe inventée dans le formulaire
  if (neuve) {
    const ref = db.collection("presence_essais").doc("essai_" + clubId), t = Date.now();
    const n = await db.runTransaction(async (tx) => {
      const s = await tx.get(ref), d = s.exists && t - (s.get("depuis") || 0) < 3600000 ? s.data() : { n: 0, depuis: t };
      tx.set(ref, { n: (d.n || 0) + 1, depuis: d.depuis, expire: new Date(t + 7200000) }); return (d.n || 0) + 1;
    });
    if (n > 10) return;
  }
  const deRole = (r) => db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", r).get();
  const comptes = (await Promise.all([deRole("coach"), deRole("dirigeant")])).flatMap((sn) => sn.docs)
    .map((d) => ({ uid: uidDe(d), roles: d.get("roles"), linkedTeamIds: d.get("linkedTeamIds") }));
  for (const uid of essaiDestinataires(comptes, eq.id)) await notifierCompte(clubId, uid, (l) => essaiTexte(l, e, eq.get("name"), confirme));
});

// Le club a validé le paiement : la famille est prévenue que la facture est prête.
const NOTIF_FACTURE_TPL = {
  fr: (p, s) => `La facture ${s} de ${p} est disponible sur votre espace.`,
  en: (p, s) => `${p}'s ${s} invoice is available in your space.`,
  ar: (p, s) => `فاتورة ${p} لموسم ${s} متوفرة في فضائك.`,
  es: (p, s) => `La factura ${s} de ${p} está disponible en su espacio.`,
  it: (p, s) => `La fattura ${s} di ${p} è disponibile nel suo spazio.`,
  de: (p, s) => `Die Rechnung ${s} für ${p} steht in Ihrem Bereich bereit.`
};
exports.onFactureAdhesion = onDocumentWritten("clubs/{clubId}/factures_lic/{id}", async (event) => {
  const avant = event.data && event.data.before.data();
  const apres = event.data && event.data.after.data();
  if (!apres || !apres.payee || apres.silencieux || (avant && avant.payee)) return;
  const clubId = event.params.clubId, pid = String(apres.playerId || "");
  if (!pid) return;
  const users = db.collection("users").where("clubId", "==", clubId);
  const comptes = new Map();
  (await users.where("linkedPlayerIds", "array-contains", pid).get()).docs.forEach((d) => comptes.set(uidDe(d), d));
  const tels = (await db.collection("clubs").doc(clubId).collection("rattachements").where("playerIds", "array-contains", pid).get()).docs;
  for (const t of tels) (await users.where("phone", "==", t.id).get()).docs.forEach((d) => comptes.set(uidDe(d), d));
  for (const [uid, d] of comptes) {
    await notifierCompte(clubId, uid, (l) => ({
      titre: tn(l, "Votre facture est prête"),
      corps: (NOTIF_FACTURE_TPL[l] || NOTIF_FACTURE_TPL.fr)(String(apres.prenom || ""), String(apres.saison || ""))
    }), d.data().langue);
  }
});

// Le dirigeant change le rôle, le profil du bureau ou les accès d'une personne du club.
// (Un compte qui vient d'être créé ou rattaché au club n'a pas d'« avant » : pas de notification.)
exports.onRoleAttribue = onDocumentUpdated("users/{uid}", async (event) => {
  const avant = event.data && event.data.before.data();
  const apres = event.data && event.data.after.data();
  if (!avant || !apres || !avant.clubId || avant.clubId !== apres.clubId) return;
  const rolesAvant = avant.roles || [], rolesApres = apres.roles || [];
  const nouveauxRoles = rolesApres.filter((r) => !rolesAvant.includes(r) && NOTIF_ROLES[r]).map((r) => NOTIF_ROLES[r]);
  const titre = (apres.titre && apres.titre !== avant.titre && NOTIF_TITRES[apres.titre]) ? NOTIF_TITRES[apres.titre] : "";
  const pAvant = avant.permissions || {}, pApres = apres.permissions || {};
  const modules = Object.keys(pApres).filter((k) => pApres[k] === true && pAvant[k] !== true && NOTIF_MODULES[k]).map((k) => NOTIF_MODULES[k]);
  if (!nouveauxRoles.length && !titre && !modules.length) return;
  const fabrique = (l) => {
    const t = NOTIF_ROLE_TPL[l] || NOTIF_ROLE_TPL.fr;
    const lignes = [];
    if (nouveauxRoles.length) lignes.push(t.role + " " + listeLangue(nouveauxRoles.map((r) => tn(l, r)), l));
    if (titre) lignes.push(t.profil + " " + tn(l, titre));
    let corps = "";
    if (lignes.length) corps += t.attribue(listeLangue(lignes, l)) + " ";
    if (modules.length) corps += t.acces(listeLangue(modules.map((m) => tn(l, m)), l));
    return { titre: tn(l, "Votre rôle a changé"), corps: corps.trim() };
  };
  // Copie (la personne regarde un autre de ses clubs) : on prévient quand même son appareil.
  await notifierCompte(apres.clubId, uidDeId(event.params.uid), fabrique, apres.langue);
});

// Un bénévole avec compte est placé sur un poste d'un événement.
exports.onBenevolePlace = onDocumentUpdated("clubs/{clubId}/events/{eventId}", async (event) => {
  const avant = event.data && event.data.before.data();
  const apres = event.data && event.data.after.data();
  if (!avant || !apres || apres.cancelled) return;
  const dejaIds = new Set((avant.benevoles || []).map((m) => m.id));
  const nouveaux = (apres.benevoles || []).filter((m) => m.uid && !m.auto && !dejaIds.has(m.id));
  for (const m of nouveaux) {
    const jour = String(m.jour || apres.date || "");
    const jourFr = jour ? jour.split("-").reverse().join("/") : "";
    await notifierCompte(event.params.clubId, m.uid, (l) => ({
      titre: tn(l, "Vous êtes bénévole"),
      corps: (NOTIF_BENEVOLE_TPL[l] || NOTIF_BENEVOLE_TPL.fr)(m.poste || tn(l, "bénévole"), jourFr, m.heure || "", apres.titre || tn(l, "événement du club"))
    }));
  }
});

// Le numéro du responsable sur place (ben_contacts) n'est lisible que par les bénévoles placés : la liste suit l'événement.
exports.benContactsSuivre = onDocumentWritten("clubs/{clubId}/events/{eventId}", async (event) => {
  const uids = (s) => [...new Set((((s && s.data()) || {}).benevoles || []).map((m) => m && m.uid).filter(Boolean).map(String))].sort().slice(0, 200);
  const avant = uids(event.data && event.data.before), apres = uids(event.data && event.data.after);
  const efface = !(event.data && event.data.after && event.data.after.exists);
  if (!efface && avant.join() === apres.join()) return;
  const ref = db.collection("clubs").doc(event.params.clubId).collection("ben_contacts").doc(event.params.eventId);
  if (!(await ref.get()).exists) return;
  if (efface) await ref.delete(); else await ref.update({ uids: apres });
});

// Un bénévole avec compte répond « Je ne peux pas » : le dirigeant est prévenu (et peut tirer un remplaçant dans « Bénévoles »).
const NOTIF_BEN_ABSENT_TPL = {
  fr: (n, p, j, t) => `${n} ne peut pas assurer « ${p} »${j ? " le " + j : ""} : ${t}.`,
  en: (n, p, j, t) => `${n} can't take “${p}”${j ? " on " + j : ""}: ${t}.`
};
const NOTIF_BEN_VEILLE_TPL = {
  fr: (p, h, t) => `Demain : « ${p} »${h ? " à " + h : ""} : ${t}. Merci d'avance !`,
  en: (p, h, t) => `Tomorrow: “${p}”${h ? " at " + h : ""}: ${t}. Thank you!`
};
exports.onBenevoleAbsent = onDocumentWritten("clubs/{clubId}/checkins/{id}", async (event) => {
  const apres = event.data && event.data.after && event.data.after.data();
  const avant = event.data && event.data.before && event.data.before.data();
  if (!apres || apres.source !== "benevole" || (avant && avant.status === apres.status)) return;
  const clubId = event.params.clubId;
  const evRef = db.collection("clubs").doc(clubId).collection("events").doc(String(apres.eventId));
  // La mission garde la trace « absent » : la place redevient libre, et se reprend s'il change d'avis.
  let e = null, m = null;
  await db.runTransaction(async (tx) => {
    const ev = await tx.get(evRef);
    e = ev.exists ? ev.data() : null; m = null;
    if (!e) return;
    const liste = Array.isArray(e.benevoles) ? e.benevoles : [];
    m = liste.find((x) => x.id === apres.missionId && x.uid && String(x.uid) === String(apres.benUid || "")) || null; // la réponse d'une autre personne ne compte pas
    const absent = apres.status === "absent";
    if (!m || !!m.absent === absent) return;
    tx.update(evRef, { benevoles: liste.map((x) => { if (x.id !== m.id) return x; const y = Object.assign({}, x); if (absent) y.absent = true; else delete y.absent; return y; }) });
  });
  if (!m || apres.status !== "absent") return;
  const jour = String(m.jour || e.date || "");
  const jourFr = jour ? jour.split("-").reverse().join("/") : "";
  const dirs = await db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", "dirigeant").get();
  // Les dirigeants et les responsables de l'événement.
  const resp = e.responsableUid ? [e.responsableUid].concat(Array.isArray(e.responsables) && e.responsables[0] === e.responsableUid ? e.responsables : []) : [];
  for (const uid of new Set(dirs.docs.map((d) => uidDe(d)).concat(resp.map(String)))) {
    await notifierCompte(clubId, uid, (l) => ({
      titre: tn(l, "Un bénévole ne peut pas venir"),
      corps: (NOTIF_BEN_ABSENT_TPL[l] || NOTIF_BEN_ABSENT_TPL.fr)(m.nom || tn(l, "bénévole"), m.poste || tn(l, "bénévole"), jourFr, e.titre || tn(l, "événement du club"))
    }));
  }
});

// Chaque soir : rappel push aux bénévoles avec compte placés sur une mission le lendemain.
exports.rappelBenevolesVeille = onSchedule({ schedule: "every day 18:00", timeZone: "Europe/Paris", timeoutSeconds: 300 }, async () => {
  const demain = new Date(Date.now() + 86400000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const clubs = await db.collection("clubs").get();
  for (const club of clubs.docs) {
    if (["suspended", "deleted", "purging"].includes(club.get("status"))) continue;
    const evs = await club.ref.collection("events").where("date", "==", demain).get();
    for (const ev of evs.docs) {
      const e = ev.data();
      if (e.cancelled) continue;
      for (const m of (e.benevoles || [])) {
        if (!m.uid || m.absent || (m.jour && m.jour !== demain)) continue;
        await notifierCompte(club.id, m.uid, (l) => ({
          titre: tn(l, "Rappel bénévole"),
          corps: (NOTIF_BEN_VEILLE_TPL[l] || NOTIF_BEN_VEILLE_TPL.fr)(m.poste || tn(l, "bénévole"), m.heure || e.heure || "", e.titre || tn(l, "événement du club"))
        }));
      }
    }
  }
});

// La veille d'un stage ou d'un camp (18 h) : notification aux parents des inscrits qui ont l'appli.
exports.rappelStageVeille = onSchedule({ schedule: "every day 18:00", timeZone: "Europe/Paris", timeoutSeconds: 300 }, async () => {
  const demain = new Date(Date.now() + 86400000).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const clubs = await db.collection("clubs").where("status", "==", "active").get();
  for (const club of clubs.docs) {
    const evs = await club.ref.collection("events").where("date", "==", demain).get();
    const stages = evs.docs.filter((d) => ["stage", "camp"].includes(d.get("type")) && !d.get("cancelled"));
    if (!stages.length) continue;
    const comptes = await db.collection("users").where("clubId", "==", club.id).get();
    const parTel = fiches.parentsParTel(comptes.docs.map((d) => Object.assign({ uid: d.id }, d.data())));
    for (const ev of stages) {
      const e = ev.data();
      const ins = await club.ref.collection("evt_inscrits").where("eventId", "==", ev.id).get();
      const uids = new Set(ins.docs.filter((d) => d.get("statut") !== "annule").map((d) => (parTel[String(d.get("tel") || "")] || {}).uid).filter(Boolean));
      for (const uid of uids) {
        await notifierCompte(club.id, uid, (l) => ({ titre: tn(l, "C'est demain"), corps: [String(e.titre || ""), e.heure, e.lieu].filter(Boolean).join(" · ") }))
          .catch((err) => console.error("rappelStageVeille", err && err.message));
      }
    }
  }
});

// ── Dossiers des participants aux événements : fiche santé effacée 10 jours après ──
// purgeLe (AAAA-MM-JJ) est posé à l'inscription depuis la page publique (fin de l'événement + 10 jours).
// On efface la fiche santé seulement ; le reste du dossier (documents acceptés, signature) est gardé.
exports.dossiersPurge = onSchedule({ schedule: "every day 04:40", timeZone: "Europe/Paris", timeoutSeconds: 300 }, async () => {
  const auj = new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" }); // AAAA-MM-JJ
  const clubs = await db.collection("clubs").get();
  let n = 0;
  for (const club of clubs.docs) {
    const q = await club.ref.collection("evt_dossiers").where("purgeLe", "<=", auj).get();
    let batch = db.batch(), k = 0;
    for (const d of q.docs) {
      if (!d.get("sante")) continue;
      batch.update(d.ref, { sante: FieldValue.delete(), santePurgee: true });
      k++; n++;
      if (k >= 400) { await batch.commit(); batch = db.batch(); k = 0; }
    }
    if (k) await batch.commit();
  }
  console.log("dossiersPurge : fiches santé effacées", n);
});

/* ===== Sauvegarde automatique de toute la base (chaque nuit, gardée 30 jours) =====
   Export géré de Firestore vers le bucket SAUV_BUCKET (créé au premier passage, même
   région que la base, effacement automatique après 30 jours). L'état est écrit dans
   plateforme_config/sauvegarde (affiché dans la Plateforme) ; chaque nuit on vérifie
   que l'export de la veille s'est bien terminé, sinon alerte au super admin.
   Restauration : gcloud firestore import gs://SAUV_BUCKET/<dossier> (voir SAUVEGARDE.md). */
const SAUV_BUCKET = "asmb-app-sauvegardes";
// Alertes venues du public (bug, demande d'essai) : 15 par heure au plus, pour ne pas noyer les vraies (sauvegarde, sécurité).
async function alertePublique(titre, corps) {
  const ref = db.collection("presence_essais").doc("alertes_publiques"), t = Date.now();
  const n = await db.runTransaction(async (tx) => {
    const s = await tx.get(ref), d = s.exists && t - (s.get("depuis") || 0) < 3600000 ? s.data() : { n: 0, depuis: t };
    tx.set(ref, { n: (d.n || 0) + 1, depuis: d.depuis, expire: new Date(t + 7200000) }); return (d.n || 0) + 1;
  }).catch(() => 1);
  if (n > 15) return { ok: false, erreur: "plafond" };
  return alerteSuperAdmin(titre, n === 15 ? "Beaucoup d'alertes : les suivantes sont en pause une heure." : corps);
}
async function alerteSuperAdmin(titre, corps) {
  // Sans appareil côté Plateforme : ceux du même compte dans le club d'origine.
  let l = entreesDe(await db.collection("plateforme_push").doc(SUPER_ADMIN_UID).get());
  if (!l.length) l = entreesDe(await db.collection("clubs").doc(CLUB_ORIGINE).collection("push_subscriptions").doc(SUPER_ADMIN_UID).get());
  if (!l.length) { console.error("alerteSuperAdmin: aucun appareil enregistré"); return { ok: false, erreur: "aucun appareil enregistré" }; }
  const rep = await envoyerSur(l.map((a) => ({ token: a.token, notification: { title: titre, body: corps }, data: { url: "./" }, webpush: webpushClub(null, { headers: { Urgency: "high" } }) })), "plateforme");
  for (let k = 0; k < rep.length; k++) if (!rep[k].success && jetonMort(rep[k].error && rep[k].error.code)) await oublierJeton(l[k].ref, l[k].token);
  if (rep.some((x) => x.success)) return { ok: true };
  return { ok: false, erreur: String((rep[0].error && (rep[0].error.code || rep[0].error.message)) || "erreur").slice(0, 120) };
}
async function sauvegardeLancer(origine) {
  const { v1 } = require("@google-cloud/firestore");
  const { Storage } = require("@google-cloud/storage");
  const projet = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || "asmb-app";
  const etatRef = db.collection("plateforme_config").doc("sauvegarde");
  const etat = (await etatRef.get()).data() || {};
  const client = new v1.FirestoreAdminClient();
  const base = client.databasePath(projet, "(default)");
  const maj = { origine: origine, maj: Date.now() };
  // 1. Bilan de l'export précédent.
  if (etat.operation && etat.statut === "en_cours") {
    try {
      const [op] = await client.operationsClient.getOperation({ name: etat.operation });
      if (op.done) {
        if (op.error && op.error.code) { maj.statut_prec = "echec"; maj.erreur_prec = String(op.error.message || op.error.code).slice(0, 300); }
        else { maj.statut_prec = "ok"; maj.derniere_ok = etat.lance || Date.now(); maj.dossier_ok = etat.dossier || ""; }
      } else maj.statut_prec = "en_cours";
    } catch (e) { maj.statut_prec = "inconnu"; }
  }
  try {
    // 2. Bucket (créé une seule fois, dans la région de la base).
    const storage = new Storage();
    const bucket = storage.bucket(SAUV_BUCKET);
    const [existe] = await bucket.exists();
    if (!existe) {
      let lieu = "EUROPE-WEST1";
      try { const [d] = await client.getDatabase({ name: base }); if (d && d.locationId) lieu = String(d.locationId).toUpperCase(); } catch (e) { /* région par défaut */ }
      await storage.createBucket(SAUV_BUCKET, {
        location: lieu, storageClass: "STANDARD",
        iamConfiguration: { uniformBucketLevelAccess: { enabled: true } },
        lifecycle: { rule: [{ action: { type: "Delete" }, condition: { age: 30 } }] }
      });
    }
    // 3. Export de toute la base (toutes les collections et sous-collections).
    const d = new Date(), p = (n) => String(n).padStart(2, "0");
    const dossier = d.getUTCFullYear() + "-" + p(d.getUTCMonth() + 1) + "-" + p(d.getUTCDate()) + "_" + p(d.getUTCHours()) + p(d.getUTCMinutes());
    const [op] = await client.exportDocuments({ name: base, outputUriPrefix: "gs://" + SAUV_BUCKET + "/" + dossier, collectionIds: [] });
    Object.assign(maj, { statut: "en_cours", operation: op.name, dossier: dossier, lance: Date.now(), erreur: "", echecs: maj.statut_prec === "echec" ? (etat.echecs || 0) + 1 : 0 });
  } catch (e) {
    Object.assign(maj, { statut: "echec", erreur: String((e && e.message) || e).slice(0, 300), echecs: (etat.echecs || 0) + 1 });
  }
  await etatRef.set(maj, { merge: true });
  if (maj.statut === "echec" || maj.statut_prec === "echec") {
    await alerteSuperAdmin("Sauvegarde en échec", (maj.erreur || maj.erreur_prec || "erreur inconnue").slice(0, 150));
  }
  return maj;
}
exports.sauvegardeNuit = onSchedule({ schedule: "every day 02:30", timeZone: "Europe/Paris", timeoutSeconds: 120 }, async () => {
  await sauvegardeLancer("nuit");
});

/* ===== Alerte des bugs (js/00b-erreurs.js) =====
   Chaque erreur déposée dans erreurs_app est regroupée par signature (message + fichier + ligne)
   dans erreurs_sig/{sig} : nombre, première/dernière fois, version, clubs touchés. Alerte push
   au super admin pour un bug nouveau, puis au plus une fois par 24 h pour le même bug. */
exports.onErreurApp = onDocumentCreated("erreurs_app/{id}", async (event) => {
  const e = event.data && event.data.data();
  if (!e || !e.msg) return;
  const sig = crypto.createHash("sha1").update(String(e.msg) + "|" + String(e.src || "") + "|" + String(e.ligne || 0)).digest("hex").slice(0, 24);
  const ref = db.collection("erreurs_sig").doc(sig);
  const now = Date.now();
  let alerter = false, n = 1;
  await db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const d = snap.exists ? snap.data() : null;
    n = (d && d.n || 0) + 1;
    alerter = !d || !d.alerte || now - d.alerte > 24 * 3600 * 1000;
    const clubs = (d && d.clubs) || [];
    if (e.club && clubs.indexOf(e.club) < 0 && clubs.length < 20) clubs.push(e.club);
    tx.set(ref, {
      msg: e.msg, src: e.src || "", ligne: e.ligne || 0, pile: e.pile || "", page: e.page || "",
      v: e.v || "", ua: e.ua || "", role: e.role || "", clubs: clubs, n: n,
      premier: (d && d.premier) || now, dernier: now, alerte: alerter ? now : (d && d.alerte) || 0
    });
  });
  if (alerter) await alertePublique(n > 1 ? "Bug encore vu (" + n + " fois)" : "Nouveau bug dans l'appli", String(e.msg).slice(0, 140));
});
// Ménage : erreurs de plus de 30 jours (les regroupements aussi s'ils n'ont pas été revus).
exports.erreursPurge = onSchedule({ schedule: "every day 03:50", timeZone: "Europe/Paris", timeoutSeconds: 120 }, async () => {
  const limite = Date.now() - 30 * 24 * 3600 * 1000;
  const vieux = await db.collection("erreurs_app").where("at", "<", new Date(limite)).limit(400).get();
  const sigs = await db.collection("erreurs_sig").where("dernier", "<", limite).limit(100).get();
  const b = db.batch();
  vieux.docs.concat(sigs.docs).forEach((d) => b.delete(d.ref));
  if (!vieux.empty || !sigs.empty) await b.commit();
  await pclubRefaire("actif");
});

// Page du club sans changement depuis un mois : rappel aux dirigeants (le matin, pas la nuit).
exports.pclubRelance = onSchedule({ schedule: "every day 10:00", timeZone: "Europe/Paris", timeoutSeconds: 120 }, async () => {
  const pages = await db.collection("club_pages").where("actif", "==", true).limit(300).get();
  for (const p of pages.docs) {
    try {
      if (!pageClub.aRelancer(p.data(), Date.now())) continue;
      const club = db.collection("clubs").doc(p.id);
      const dirs = await db.collection("users").where("clubId", "==", p.id).where("roles", "array-contains", "dirigeant").get();
      const entrees = [];
      for (const u of dirs.docs) {
        const sub = await club.collection("push_subscriptions").doc(uidDe(u)).get();
        entrees.push(...entreesDe(sub));
      }
      if (!entrees.length) continue;
      await envoyerParLangue(p.id, entrees, (l) => ({ title: tn(l, "Page du club à mettre à jour"), body: tn(l, "Elle n'a pas changé depuis plus d'un mois.") }), { url: "./" });
      await p.ref.update({ relanceLe: Date.now() });
    } catch (err) { console.error("pclubRelance", p.id, err && err.message); }
  }
});

/* ===== Rappel du coach : match de la semaine sans convocation =====
   Lundi et mercredi matin : pour chaque équipe qui a un match dans les 7 jours sans joueurs convoqués,
   les coachs de l'équipe (users.linkedTeamIds) reçoivent une notification. Un seul message par coach. */
exports.rappelConvocation = onSchedule({ schedule: "every monday,wednesday 08:30", timeZone: "Europe/Paris", timeoutSeconds: 300 }, async () => {
  const fmt = (d) => d.toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
  const auj = fmt(new Date()), fin = fmt(new Date(Date.now() + 7 * 86400000));
  const clubs = await db.collection("clubs").where("status", "==", "active").get();
  let envoyes = 0;
  for (const club of clubs.docs) {
    try {
      const clubId = club.id, ref = club.ref;
      const evs = await ref.collection("events").where("date", ">=", auj).where("date", "<=", fin).get();
      const sans = evs.docs.map((d) => d.data()).filter((e) => e.type === "match" && !e.cancelled && !(e.convocations || []).length && e.equipe);
      if (!sans.length) continue;
      const teams = (await ref.collection("teams").get()).docs.map((d) => ({ id: d.id, name: String(d.get("name") || "") })).filter((t) => t.name);
      const parCoach = {}; // uid → [match]
      const coachs = await db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", "coach").get();
      for (const m of sans) {
        const eq = String(m.equipe).toUpperCase();
        const t = teams.find((x) => eq.indexOf(x.name.toUpperCase()) >= 0);
        if (!t) continue;
        coachs.forEach((c) => { if (((c.data() || {}).linkedTeamIds || []).includes(t.id)) (parCoach[uidDe(c)] = parCoach[uidDe(c)] || []).push({ equipe: t.name, date: m.date }); });
      }
      const subsCol = ref.collection("push_subscriptions");
      for (const uid of Object.keys(parCoach)) {
        const sub = await subsCol.doc(uid).get();
        const app = entreesDe(sub);
        if (!app.length) continue;
        const l = parCoach[uid].sort((a, b) => (a.date < b.date ? -1 : 1));
        await envoyerParLangue(clubId, app, (lang) => {
          const loc = { en: "en-GB", ar: "ar", es: "es-ES", it: "it-IT", de: "de-DE" }[lang] || "fr-FR";
          const jour = (x) => new Date(x.date + "T12:00:00Z").toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
          return { title: tn(lang, "Convocation à envoyer"), body: l.map((x) => x.equipe + " · " + jour(x)).join("\n") };
        }, { url: "./" });
        envoyes++;
      }
    } catch (e) { console.error("rappelConvocation", club.id, e); }
  }
  console.log("rappelConvocation : coachs prévenus", envoyes);
});

/* ===== Chiffres de chaque club (Plateforme) =====
   Chaque nuit (et sur demande), le serveur compte pour chaque club : licences de la saison et de la
   saison passée, équipes, comptes, dernière activité. Seuls des nombres sont écrits sur clubs/{id}.stats
   (aucun nom) : le super admin les lit sans code d'accès support. Un club gratuit qui atteint 55
   licences (puis 60) déclenche une alerte push au super admin, une fois par palier et par saison. */
const GRATUIT_ALERTE = 55, GRATUIT_LIMITE = 60;
function saisonParis(d) {
  const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", year: "numeric", month: "numeric" }).formatToParts(d || new Date());
  const y = +p.find((x) => x.type === "year").value, m = +p.find((x) => x.type === "month").value;
  return m >= 7 ? y + "-" + (y + 1) : (y - 1) + "-" + y;      // même règle que computeNaturalSeason (js/01-config.js)
}
async function comptageClub(clubRef, saison, prec) {
  const lic = await clubRef.collection("licences").select("saison", "role").get();
  let n = 0, np = 0;
  lic.forEach((d) => {
    const l = d.data() || {};
    if (l.role && l.role !== "joueur") return;
    const s = l.saison || saison;
    if (s === saison) n++; else if (s === prec) np++;
  });
  const eq = await clubRef.collection("teams").count().get();
  const us = await db.collection("users").where("clubId", "==", clubRef.id).select("roles").get();
  let parents = 0;
  us.forEach((d) => { if (((d.data() || {}).roles || []).includes("parent")) parents++; });
  // Dernière activité : dernier renouvellement de session des comptes du club (Firebase Auth).
  let derniere = 0;
  const uids = us.docs.map((d) => ({ uid: uidDe(d) }));
  for (let i = 0; i < uids.length; i += 100) {
    try {
      const r = await getAuth().getUsers(uids.slice(i, i + 100));
      r.users.forEach((u) => {
        const t = Date.parse((u.metadata && (u.metadata.lastRefreshTime || u.metadata.lastSignInTime)) || "");
        if (t > derniere) derniere = t;
      });
    } catch (e) { /* comptes introuvables : on garde ce qu'on a */ }
  }
  return { saison, licences: n, licencesPassee: np, equipes: eq.data().count, comptes: us.size, parents, activiteMs: derniere || null };
}
async function comptageClubs() {
  const saison = saisonParis(), prec = saisonParis(new Date(Date.now() - 365 * 86400000));
  const clubs = await db.collection("clubs").get();
  let fait = 0;
  for (const c of clubs.docs) {
    const club = c.data() || {};
    if (club.type === "independant" || club.status === "deleted" || club.status === "purging") continue;
    try {
      const st = await comptageClub(c.ref, saison, prec);
      st.maj = Date.now();
      const maj = { stats: st };
      if (club.plan === "gratuit") {
        const palier = st.licences >= GRATUIT_LIMITE ? 60 : st.licences >= GRATUIT_ALERTE ? 55 : 0;
        const deja = club.statsAlerte && club.statsAlerte.saison === saison ? club.statsAlerte.palier : 0;
        if (palier > deja) {
          await alerteSuperAdmin(palier === 60 ? "Club gratuit à la limite" : "Club gratuit proche de la limite",
            (club.name || c.id) + " : " + st.licences + "/" + GRATUIT_LIMITE + " licences");
          maj.statsAlerte = { saison, palier };
        }
      }
      // Limite du pack atteinte (300 en Standard, 60 en offre gratuite) : les règles refusent les nouvelles licences de joueur
      // de la saison (l'appli le fait déjà ; ceci ferme l'écriture directe). Levé dès que le compte redescend ou passe en Premium.
      const max = club.plan === "standard" ? 300 : club.plan === "gratuit" ? GRATUIT_LIMITE : 0, plein = max && st.licences >= max ? saison : "";
      if ((club.licencesPlein || "") !== plein) {
        maj.licencesPlein = plein || FieldValue.delete();
        if (plein && club.plan === "standard") await alerteSuperAdmin("Club Standard à la limite", (club.name || c.id) + " : " + st.licences + "/300 licences");
      }
      await c.ref.set(maj, { merge: true });
      await chiffresBureau(c.ref);
      fait++;
    } catch (e) { console.error("comptageClub", c.id, e); }
  }
  return fait;
}
// ── Passage à 18 ans ──────────────────────────────────────────────────────
// Chaque nuit, un compte joueur encore mineur (compte enfant) dont le joueur lié a 18 ans passe en
// « majeur » : droits d'un adulte dans la Communauté (règles Firestore enfantSeul()). L'appli lui fait
// une fête à la prochaine ouverture (majeurFete, js/18e-majeur.js) ; lui et les dirigeants sont prévenus.
// Jamais de retour automatique en mineur (le dirigeant garde la main dans Accès coach).
function aDixHuitAns(naissance, jour) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(naissance || ""));
  if (!m) return false;
  return (Number(m[1]) + 18) + "-" + m[2] + "-" + m[3] <= jour; // né un 29 février : passe le 1er mars
}
async function passerMajeurs() {
  const jour = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
  const joueurs = await db.collection("users").where("roles", "array-contains", "joueur").get();
  let n = 0;
  for (const d of joueurs.docs) {
    const u = d.data() || {};
    if (u.majeur === true || u.copie || !u.clubId) continue;
    const roles = u.roles || [];
    if (roles.some((r) => r === "dirigeant" || r === "coach" || r === "parent" || r === "bureau")) continue;
    const pid = (u.linkedPlayerIds || [])[0];
    if (!pid) continue;
    try {
      const p = await db.collection("clubs").doc(u.clubId).collection("players").doc(String(pid)).get();
      const j = p.exists ? (p.data() || {}) : {};
      if (!aDixHuitAns(j.naissance, jour)) continue;
      await d.ref.update({ majeur: true, majeurLe: jour, majeurFete: true });
      n++;
      await notifierCompte(u.clubId, d.id, (l) => ({ titre: tn(l, "Joyeux anniversaire !"), corps: tn(l, "Tu as 18 ans : ton compte passe en adulte. Ouvre l'appli, une surprise t'attend.") }), u.langue);
      const nom = [j.prenom, j.nom].filter(Boolean).join(" ").slice(0, 60) || "Un joueur";
      const dirs = await db.collection("users").where("clubId", "==", u.clubId).where("roles", "array-contains", "dirigeant").get();
      for (const dd of dirs.docs) {
        await notifierCompte(u.clubId, dd.id, (l) => ({ titre: tn(l, "Joueur passé majeur"), corps: nom + " " + tn(l, "a 18 ans : son compte a maintenant les droits d'un adulte.") }), (dd.data() || {}).langue);
      }
    } catch (e) { console.error("passerMajeurs", d.id, e); }
  }
  return n;
}
// Corbeille des clubs (js/08d-corbeille.js) : ce qui a été supprimé il y a plus de 30 jours est effacé pour de bon.
exports.corbeillePurge = onSchedule({ schedule: "every day 04:55", timeZone: "Europe/Paris", timeoutSeconds: 300 }, async () => {
  const limite = Date.now() - 30 * 86400000;
  let n = 0;
  const clubs = await db.collection("clubs").get();
  for (const c of clubs.docs) {
    try {
      const vieux = await c.ref.collection("corbeille").where("supprimeLe", "<", limite).limit(400).get();
      if (vieux.empty) continue;
      // La carte d'un joueur (js/06l-carte.js) s'efface avec lui.
      for (const d of vieux.docs.filter((x) => x.get("coll") === "players")) {
        await Promise.all([c.ref.collection("cartes").doc(String(d.get("docId"))).delete(), c.ref.collection("cartes_ffbb").doc(String(d.get("docId"))).delete()]);
      }
      const b = db.batch(); vieux.docs.forEach((d) => b.delete(d.ref)); await b.commit(); n += vieux.size;
    } catch (e) { console.error("corbeillePurge", c.id, e); }
  }
  console.log("corbeillePurge : éléments effacés", n);
});
exports.majeursNuit = onSchedule({ schedule: "every day 03:40", timeZone: "Europe/Paris", timeoutSeconds: 300 }, async () => {
  console.log("majeursNuit : comptes passés majeurs", await passerMajeurs());
});
exports.comptageClubsNuit = onSchedule({ schedule: "every day 03:20", timeZone: "Europe/Paris", timeoutSeconds: 540, memory: "512MiB" }, async () => {
  console.log("comptageClubsNuit : clubs comptés", await comptageClubs());
});


// ── Plusieurs clubs : changer de club, rejoindre un autre club ────────────
// Appelé par l'appli (js/18c-mes-clubs.js) avec le jeton de connexion de la personne.
// Champs propres à un club (copiés / restaurés au changement) et champs du compte.
const CHAMPS_CLUB = ["roles", "linkedPlayerIds", "linkedTeamIds", "permissions", "titre", "phone", "inviteCode", "dpaAcceptedAt", "remplacePar", "badge", "canaux", "majeur", "majeurLe", "majeurFete"];
const CHAMPS_COMPTE = ["email", "prenom", "nom", "langue", "identifiant"];
const STATUTS_FERMES = ["suspended", "deleted", "purging"];
function copieDeFiche(u, uid, clubId) {
  const c = { clubId, copie: true, copieDe: uid, copieLe: FieldValue.serverTimestamp() };
  CHAMPS_COMPTE.concat(CHAMPS_CLUB).forEach((k) => { if (u[k] !== undefined) c[k] = u[k]; });
  return c;
}
function ligneMesClubs(club, roles) {
  return { nom: String((club && club.name) || "Club").slice(0, 80), roles: Array.isArray(roles) ? roles : [], maj: FieldValue.serverTimestamp() };
}
class ErreurClub extends Error { constructor(code) { super(code); this.code = code; } }

exports.clubCompte = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  let uid, jetonLu;
  try {
    const jeton = String(req.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    jetonLu = await getAuth().verifyIdToken(jeton);
    uid = jetonLu.uid;
  } catch (e) { res.status(401).json({ erreur: "connexion" }); return; }
  const corps = req.body || {};
  const uRef = db.collection("users").doc(uid);
  try {
    if (corps.action === "changer") {
      const cible = String(corps.clubId || "");
      // Identifiant de club simple (lettres, chiffres, - et _) : jamais un chemin (« a/b/c »).
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(cible) || estCopie(cible)) throw new ErreurClub("club");
      await db.runTransaction(async (t) => {
        const uSnap = await t.get(uRef);
        if (!uSnap.exists) throw new ErreurClub("compte");
        const u = uSnap.data(), actuel = u.clubId;
        if (!actuel) throw new ErreurClub("compte");
        if (actuel === cible) return;
        const mRef = db.collection("users").doc(uid + "__" + cible);
        const [mSnap, cActuel, cCible] = await Promise.all([t.get(mRef), t.get(db.collection("clubs").doc(actuel)), t.get(db.collection("clubs").doc(cible))]);
        if (!mSnap.exists) throw new ErreurClub("pas-membre");
        if (!cCible.exists || STATUTS_FERMES.includes(cCible.get("status")) || cCible.get("type") === "independant") throw new ErreurClub("club-ferme");
        const subA = db.collection("clubs").doc(actuel).collection("push_subscriptions").doc(uid);
        const subC = db.collection("clubs").doc(cible).collection("push_subscriptions").doc(uid);
        const [sA, sC] = await Promise.all([t.get(subA), t.get(subC)]);
        const m = mSnap.data();
        const maj = { clubId: cible };
        CHAMPS_CLUB.forEach((k) => { maj[k] = m[k] !== undefined ? m[k] : FieldValue.delete(); });
        t.set(db.collection("users").doc(uid + "__" + actuel), copieDeFiche(u, uid, actuel));
        t.update(uRef, maj);
        t.delete(mRef);
        t.set(uRef.collection("clubs").doc(actuel), ligneMesClubs(cActuel.exists ? cActuel.data() : null, u.roles), { merge: true });
        t.set(uRef.collection("clubs").doc(cible), Object.assign(ligneMesClubs(cCible.data(), m.roles), { nonLus: 0 }), { merge: true });
        // Notifications : l'ancien club devient une copie (nom du club devant le titre), le nouveau redevient normal.
        if (sA.exists) t.update(subA, { copieDe: cible });
        if (sC.exists) t.update(subC, { copieDe: FieldValue.delete() });
      });
      res.json({ ok: true });
      return;
    }
    if (corps.action === "rejoindre") {
      const code = String(corps.code || "");
      if (!/^[A-Za-z0-9_-]{1,80}$/.test(code)) throw new ErreurClub("invitation");
      const iRef = db.collection("club_invites").doc(code);
      await db.runTransaction(async (t) => {
        const [uSnap, iSnap] = await Promise.all([t.get(uRef), t.get(iRef)]);
        if (!uSnap.exists || !uSnap.get("clubId")) throw new ErreurClub("compte");
        if (!iSnap.exists) throw new ErreurClub("invitation");
        const u = uSnap.data(), inv = iSnap.data(), actuel = u.clubId, cible = inv.clubId;
        const exp = inv.expiresAt && inv.expiresAt.toMillis ? inv.expiresAt.toMillis() : 0;
        if (inv.usedBy || exp <= Date.now() || !cible || !inv.role) throw new ErreurClub("invitation");
        if (cible === actuel) throw new ErreurClub("meme-club");
        if ((u.roles || []).includes("client") || inv.role === "client") throw new ErreurClub("independant");
        const mRef = db.collection("users").doc(uid + "__" + cible);
        const subA = db.collection("clubs").doc(actuel).collection("push_subscriptions").doc(uid);
        const [mSnap, cActuel, cCible, sA] = await Promise.all([t.get(mRef), t.get(db.collection("clubs").doc(actuel)), t.get(db.collection("clubs").doc(cible)), t.get(subA)]);
        if (mSnap.exists) throw new ErreurClub("deja-membre");
        if (!cCible.exists || STATUTS_FERMES.includes(cCible.get("status"))) throw new ErreurClub("club-ferme");
        if (cCible.get("type") === "independant" || (cActuel.exists && cActuel.get("type") === "independant")) throw new ErreurClub("independant");
        const joueurs = (inv.playerIds || []).map(String).concat(inv.playerId != null ? [String(inv.playerId)] : []);
        const maj = {
          clubId: cible, roles: [inv.role], permissions: inv.grantedPermissions || {}, titre: null,
          linkedPlayerIds: [...new Set(joueurs)], linkedTeamIds: [], phone: String(inv.tel || ""), inviteCode: code,
          dpaAcceptedAt: inv.role === "dirigeant" ? FieldValue.serverTimestamp() : null,
          remplacePar: FieldValue.delete(), badge: FieldValue.delete(),
          // Droits donnés par un club : ceux de l'invitation, jamais ceux de l'ancien club.
          canaux: inv.role === "benevole" && Array.isArray(inv.canauxIds) ? inv.canauxIds.map(String).slice(0, 50) : FieldValue.delete(),
          majeur: inv.majeur === true ? true : FieldValue.delete(), majeurLe: FieldValue.delete(), majeurFete: FieldValue.delete()
        };
        t.set(db.collection("users").doc(uid + "__" + actuel), copieDeFiche(u, uid, actuel));
        t.update(uRef, maj);
        t.update(iRef, { usedBy: uid, usedAt: FieldValue.serverTimestamp() });
        t.set(uRef.collection("clubs").doc(actuel), ligneMesClubs(cActuel.exists ? cActuel.data() : null, u.roles), { merge: true });
        t.set(uRef.collection("clubs").doc(cible), Object.assign(ligneMesClubs(cCible.data(), [inv.role]), { nonLus: 0 }), { merge: true });
        if (sA.exists) t.update(subA, { copieDe: cible });
      });
      res.json({ ok: true });
      return;
    }
    if (corps.action === "rattacher") {
      // Parent sans enfant sur son compte : l'e-mail CONFIRMÉ du compte est cherché sur les fiches validées de son club.
      if (jetonLu.email_verified !== true || !jetonLu.email) throw new ErreurClub("email");
      const uSnap = await uRef.get();
      const u = uSnap.exists ? uSnap.data() : null;
      if (!u || !u.clubId || (u.roles || []).includes("client")) throw new ErreurClub("compte");
      const cRef = db.collection("clubs").doc(u.clubId), cSnap = await cRef.get();
      if (!cSnap.exists || STATUTS_FERMES.includes(cSnap.get("status"))) throw new ErreurClub("club-ferme");
      const champs = ["prenom", "nom", "naissance", "respEmail", "resp2Email", "emailLic"];
      const [lics, joueurs] = await Promise.all([
        cRef.collection("licences").select("statut", "role", ...champs.map((k) => "fiche." + k), ...champs.map((k) => "ficheValidee." + k)).get(),
        cRef.collection("players").select("prenom", "nom", "naissance").get()]);
      const enfants = joueursPourEmail(lics.docs.map((d) => d.data()), joueurs.docs.map((d) => Object.assign({}, d.data(), { id: d.id })), jetonLu.email);
      if (enfants.length) await uRef.update({ linkedPlayerIds: FieldValue.arrayUnion(...enfants.map((p) => p.id)) });
      res.json({ ok: true, enfants });
      return;
    }
    res.status(400).json({ erreur: "action" });
  } catch (e) {
    if (e instanceof ErreurClub) { res.status(400).json({ erreur: e.code }); return; }
    console.error("clubCompte", e);
    res.status(500).json({ erreur: "serveur" });
  }
});

// Une fiche est supprimée (le dirigeant retire l'accès, purge d'un club...) :
// - une copie : la personne quitte seulement ce club ;
// - la fiche active : si la personne a d'autres clubs, l'un d'eux devient son club actif,
//   pour qu'elle ne perde pas tous ses clubs d'un coup.
exports.onCompteSupprime = onDocumentDeleted("users/{id}", async (event) => {
  const id = event.params.id, avant = event.data && event.data.data();
  const uid = uidDeId(id);
  if (estCopie(id)) {
    const clubId = id.slice(uid.length + 2);
    // Copie effacée parce que ce club redevient le club actif (changement de club) : on garde la ligne.
    const actif = await db.collection("users").doc(uid).get();
    if (actif.exists && actif.get("clubId") === clubId) return;
    await db.collection("users").doc(uid).collection("clubs").doc(clubId).delete().catch(() => {});
    // Plus membre de ce club : plus de notifications de ce club.
    const sub = db.collection("clubs").doc(clubId).collection("push_subscriptions").doc(uid);
    const sSnap = await sub.get().catch(() => null);
    if (sSnap && sSnap.exists && sSnap.get("copieDe")) await sub.delete().catch(() => {});
    return;
  }
  const mesClubs = db.collection("users").doc(uid).collection("clubs");
  if (avant && avant.clubId) await mesClubs.doc(avant.clubId).delete().catch(() => {});
  const copies = await db.collection("users").where("copieDe", "==", uid).get();
  const suivante = copies.docs.find((d) => d.id.indexOf(uid + "__") === 0);
  if (!suivante) { await db.collection("lus").doc(uid).delete().catch(() => {}); return; } // plus aucun club : ses dates de lecture partent aussi
  // Le compte de connexion doit encore exister (sinon : suppression complète voulue).
  try { await getAuth().getUser(uid); } catch (e) { return; }
  const c = Object.assign({}, suivante.data());
  delete c.copie; delete c.copieDe; delete c.copieLe;
  const uRef = db.collection("users").doc(uid);
  await db.runTransaction(async (t) => {
    const deja = await t.get(uRef);
    if (deja.exists) return;
    t.set(uRef, c);
    t.delete(suivante.ref);
  });
});

// Notifications de tous les clubs : l'appareil s'abonne dans son club actif (js/22-push.js) ;
// on recopie l'abonnement dans ses autres clubs (copieDe = club d'où vient la copie), pour
// qu'il reçoive aussi leurs messages. Désabonnement = les copies partent aussi.
exports.onAbonnementPush = onDocumentWritten("clubs/{clubId}/push_subscriptions/{uid}", async (event) => {
  const { clubId, uid } = event.params;
  if (estCopie(uid)) return;
  const avant = event.data.before.exists ? event.data.before.data() : null;
  const apres = event.data.after.exists ? event.data.after.data() : null;
  if (apres && apres.copieDe) return;
  if (!apres && (!avant || avant.copieDe)) return;
  const perdus = appareilsPerdus(avant, apres);
  if (perdus) { await event.data.after.ref.set({ appareils: perdus }, { merge: true }); return; } // relance cette fonction avec la fiche complète
  if (apres && avant && signature(avant) === signature(apres)) return;
  const autres = (await db.collection("users").doc(uid).collection("clubs").get()).docs.map((d) => d.id).filter((id) => id !== clubId);
  for (const autre of autres) {
    const ref = db.collection("clubs").doc(autre).collection("push_subscriptions").doc(uid);
    try {
      if (!apres) {
        const x = await ref.get();
        if (x.exists && x.get("copieDe")) await ref.delete();
      } else {
        // Seulement si la personne est encore membre de ce club (copie de sa fiche présente).
        const membre = await db.collection("users").doc(uid + "__" + autre).get();
        if (!membre.exists) continue;
        const c = { uid, langue: apres.langue || "fr", copieDe: clubId, updatedAt: FieldValue.serverTimestamp() };
        if (apres.token) c.token = apres.token;
        if (apres.appareils) c.appareils = apres.appareils;
        await ref.set(c);
      }
    } catch (e) { console.error("onAbonnementPush", autre, e); }
  }
});


// ── Appel à bénévoles : auto-inscription (ben_inscriptions) ─────────────────────────────────────
const NOTIF_ENFANT_BEN_TPL = {
  fr: (n, p, j, t) => `${n} s'est inscrit comme bénévole : « ${p} »${j ? " le " + j : ""} (${t}).`,
  en: (n, p, j, t) => `${n} signed up as a volunteer: “${p}”${j ? " on " + j : ""} (${t}).`,
  ar: (n, p, j, t) => `${n} سجّل كمتطوع: «${p}»${j ? " يوم " + j : ""} (${t}).`,
  es: (n, p, j, t) => `${n} se ha apuntado como voluntario: «${p}»${j ? " el " + j : ""} (${t}).`,
  it: (n, p, j, t) => `${n} si è offerto come volontario: «${p}»${j ? " il " + j : ""} (${t}).`,
  de: (n, p, j, t) => `${n} hat sich als Helfer eingetragen: „${p}“${j ? " am " + j : ""} (${t}).`
};
exports.onInscriptionBenevole = onDocumentCreated("clubs/{clubId}/ben_inscriptions/{id}", async (event) => {
  const ins = event.data && event.data.data();
  if (!ins) return;
  const clubId = event.params.clubId;
  const club = db.collection("clubs").doc(clubId);
  const evRef = club.collection("events").doc(String(ins.eventId));
  const uid = String(ins.uid);
  const user = await db.collection("users").doc(uid).get();
  const u = user.exists ? user.data() : null;
  if (!u || u.clubId !== clubId) { await event.data.ref.delete().catch(() => {}); return; }
  const enfant = (u.roles || []).includes("joueur") && !(u.roles || []).includes("parent");
  const pid = enfant && (u.linkedPlayerIds || [])[0] ? String(u.linkedPlayerIds[0]) : "";
  let place = null;
  const statut = await db.runTransaction(async (tx) => {
    const ev = await tx.get(evRef);
    if (!ev.exists) return "refus";
    const e = ev.data();
    const n = Number(e.appel && e.appel.postes && e.appel.postes[ins.poste]) || 0;
    if (!e.appel || e.appel.ouvert === false || e.cancelled || n <= 0) return "refus";
    const liste = (Array.isArray(e.benevoles) ? e.benevoles : []).filter((m) => !(m.absent && m.uid === uid && m.poste === ins.poste)); // il revient
    if (liste.some((m) => m.uid === uid && m.poste === ins.poste)) return "ok";
    const pris = liste.filter((m) => m.poste === ins.poste && !m.absent && (m.nom || m.uid)).length;
    if (pris >= n) return "complet";
    place = { id: "a" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), poste: String(ins.poste), heure: String(e.heure || "").split(/\s*[-–]\s*/)[0].slice(0, 12), nom: String(ins.nom || "").slice(0, 60), uid, auto: true };
    if (pid) place.pid = pid;
    tx.update(evRef, { benevoles: liste.concat([place]) });
    return "ok";
  });
  await event.data.ref.update({ statut }).catch(() => {});
  if (statut !== "ok" || !place || !pid) return;
  // Enfant : ses parents sont prévenus (le pop-up s'affiche à leur prochaine ouverture).
  const ev = (await evRef.get()).data() || {};
  const jour = String(ev.date || "");
  const jourFr = jour ? jour.split("-").reverse().join("/") : "";
  const parents = await db.collection("users").where("clubId", "==", clubId).where("linkedPlayerIds", "array-contains", pid).get();
  for (const d of parents.docs) {
    if (!(d.data().roles || []).includes("parent")) continue;
    await notifierCompte(clubId, uidDe(d), (l) => ({
      titre: tn(l, "Votre enfant est bénévole"),
      corps: (NOTIF_ENFANT_BEN_TPL[l] || NOTIF_ENFANT_BEN_TPL.fr)(place.nom, place.poste, jourFr, ev.titre || tn(l, "événement du club"))
    }));
  }
});

// Désinscription : la mission automatique disparaît (sauf si la personne s'est réinscrite entre-temps).
exports.onDesinscriptionBenevole = onDocumentDeleted("clubs/{clubId}/ben_inscriptions/{id}", async (event) => {
  const ins = event.data && event.data.data();
  if (!ins) return;
  const club = db.collection("clubs").doc(event.params.clubId);
  const encore = await club.collection("ben_inscriptions").doc(event.params.id).get();
  if (encore.exists) return;
  const evRef = club.collection("events").doc(String(ins.eventId));
  await db.runTransaction(async (tx) => {
    const ev = await tx.get(evRef);
    if (!ev.exists) return;
    const liste = Array.isArray(ev.data().benevoles) ? ev.data().benevoles : [];
    const reste = liste.filter((m) => !(m.auto && m.uid === ins.uid && m.poste === ins.poste));
    if (reste.length !== liste.length) tx.update(evRef, { benevoles: reste });
  });
});

// Un parent refuse la participation de son enfant comme bénévole : la mission disparaît, les dirigeants sont prévenus.
const NOTIF_REFUS_PARENT_TPL = {
  fr: (n, p, t) => `Le parent de ${n} refuse sa participation (« ${p} », ${t}). La place est de nouveau libre.`,
  en: (n, p, t) => `${n}'s parent declined (“${p}”, ${t}). The spot is free again.`,
  ar: (n, p, t) => `ولي أمر ${n} رفض المشاركة («${p}»، ${t}). المكان متاح من جديد.`,
  es: (n, p, t) => `El padre/madre de ${n} rechaza su participación («${p}», ${t}). La plaza vuelve a estar libre.`,
  it: (n, p, t) => `Il genitore di ${n} rifiuta la partecipazione («${p}», ${t}). Il posto è di nuovo libero.`,
  de: (n, p, t) => `Das Elternteil von ${n} lehnt die Teilnahme ab („${p}“, ${t}). Der Platz ist wieder frei.`
};
exports.onRefusParentBenevole = onDocumentWritten("clubs/{clubId}/checkins/{id}", async (event) => {
  const apres = event.data && event.data.after && event.data.after.data();
  const avant = event.data && event.data.before && event.data.before.data();
  if (!apres || avant || apres.source !== "parent_refus") return;
  const clubId = event.params.clubId;
  const club = db.collection("clubs").doc(clubId);
  const pu = await db.collection("users").doc(String(apres.benUid)).get();
  const p = pu.exists ? pu.data() : null;
  if (!p || p.clubId !== clubId || !(p.roles || []).includes("parent")) return;
  const evRef = club.collection("events").doc(String(apres.eventId));
  let retire = null, titre = "";
  await db.runTransaction(async (tx) => {
    const ev = await tx.get(evRef);
    if (!ev.exists) return;
    const e = ev.data();
    titre = e.titre || "";
    const liste = Array.isArray(e.benevoles) ? e.benevoles : [];
    const m = liste.find((x) => x.id === apres.missionId && x.auto && x.pid && (p.linkedPlayerIds || []).map(String).includes(String(x.pid)));
    if (!m) return;
    retire = m;
    tx.update(evRef, { benevoles: liste.filter((x) => x.id !== m.id) });
  });
  if (!retire) return;
  await club.collection("ben_inscriptions").get().then((s) => Promise.all(s.docs.filter((d) => d.get("uid") === retire.uid && d.get("eventId") === String(apres.eventId) && d.get("poste") === retire.poste).map((d) => d.ref.delete()))).catch(() => {});
  const dirs = await db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", "dirigeant").get();
  for (const d of dirs.docs) {
    await notifierCompte(clubId, uidDe(d), (l) => ({
      titre: tn(l, "Un parent refuse une inscription"),
      corps: (NOTIF_REFUS_PARENT_TPL[l] || NOTIF_REFUS_PARENT_TPL.fr)(retire.nom || tn(l, "bénévole"), retire.poste, titre || tn(l, "événement du club"))
    }));
  }
});

// ── Double authentification (js/18d-securite.js) ─────────────────────────────────────────────
// action "codes"    (connecté, double auth active) : 8 codes de secours, seules leurs empreintes sont gardées
//                    dans mfa_secours/{uid} (collection fermée aux clients).
// action "oublier"  (connecté) : efface les codes après une désactivation.
// action "secours"  (sans connexion) : e-mail + mot de passe + un code de secours → retire la double authentification.
//                    Mot de passe vérifié auprès de Firebase Auth ; 5 essais par heure et par compte.
// action "debloquer" (super admin) : retire la double authentification d'un compte par son e-mail.
const SECU_ALPHA = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const SECU_CLE_WEB = "AIzaSyAv5azCx_NU0kgRflnFBetaqqWN7ahi8TQ"; // clé web publique (js/firebase-init.js)
function secuEmpreinte(uid, code) {
  return require("crypto").createHash("sha256").update(uid + ":" + String(code).toUpperCase().replace(/[^A-Z0-9]/g, "")).digest("hex");
}
function secuCode() {
  const b = require("crypto").randomBytes(8);
  let s = "";
  for (let i = 0; i < 8; i++) s += SECU_ALPHA[b[i] % SECU_ALPHA.length];
  return s.slice(0, 4) + "-" + s.slice(4);
}
async function secuRetirer(uid) {
  const u = await getAuth().getUser(uid);
  const avait = !!(u.multiFactor && u.multiFactor.enrolledFactors && u.multiFactor.enrolledFactors.length);
  if (avait) await getAuth().updateUser(uid, { multiFactor: { enrolledFactors: null } });
  await db.collection("mfa_secours").doc(uid).delete().catch(() => {});
  return avait;
}
exports.securite = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  const corps = req.body || {};
  const action = String(corps.action || "");
  try {
    if (action === "secours") {
      const email = String(corps.email || "").trim().toLowerCase().slice(0, 200);
      const code = String(corps.code || "");
      if (!email || !corps.password || code.length < 8) { res.status(400).json({ erreur: "code" }); return; }
      let user;
      try { user = await getAuth().getUserByEmail(email); } catch (e) { res.status(401).json({ erreur: "connexion" }); return; }
      const ref = db.collection("mfa_secours").doc(user.uid);
      const maintenant = Date.now();
      const snap = await ref.get();
      const d = snap.exists ? snap.data() : {};
      const essais = (d.essais || []).filter((t) => t > maintenant - 3600000);
      if (essais.length >= 5) {
        // Alerte sécurité (une par heure et par compte) : quelqu'un insiste avec des codes de secours.
        if (!(d.alerteAt > maintenant - 3600000)) {
          await ref.set({ alerteAt: maintenant }, { merge: true });
          await alerteSuperAdmin("Sécurité : essais répétés", email + " : 5 essais de code de secours en 1 h (bloqué pour l'heure)").catch(() => {});
        }
        res.status(429).json({ erreur: "trop" }); return;
      }
      await ref.set({ essais: essais.concat([maintenant]) }, { merge: true });
      // Le mot de passe doit être le bon : Firebase répond « double authentification requise » (mfaPendingCredential).
      const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=" + SECU_CLE_WEB, {
        method: "POST", headers: { "Content-Type": "application/json", Referer: "https://generalmanagerapp.fr/" },
        body: JSON.stringify({ email, password: String(corps.password), returnSecureToken: true })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !(j.mfaPendingCredential || j.idToken)) { res.status(401).json({ erreur: "connexion" }); return; }
      const h = secuEmpreinte(user.uid, code);
      const codes = d.codes || [];
      if (!codes.includes(h)) { res.status(401).json({ erreur: "code" }); return; }
      await secuRetirer(user.uid);
      // Alerte sécurité : la double authentification d'un compte vient d'être retirée avec un code de secours.
      await alerteSuperAdmin("Sécurité : double authentification retirée", email + " a utilisé un code de secours").catch(() => {});
      res.json({ ok: true });
      return;
    }
    let uid;
    try {
      const jeton = String(req.get("Authorization") || "").replace(/^Bearer\s+/i, "");
      uid = (await getAuth().verifyIdToken(jeton)).uid;
    } catch (e) { res.status(401).json({ erreur: "connexion" }); return; }
    if (action === "codes") {
      const u = await getAuth().getUser(uid);
      if (!(u.multiFactor && u.multiFactor.enrolledFactors && u.multiFactor.enrolledFactors.length)) { res.status(400).json({ erreur: "inactive" }); return; }
      const codes = Array.from({ length: 8 }, secuCode);
      await db.collection("mfa_secours").doc(uid).set({ codes: codes.map((c) => secuEmpreinte(uid, c)), cree: FieldValue.serverTimestamp(), essais: [] });
      res.json({ ok: true, codes });
      return;
    }
    if (action === "oublier") {
      const u = await getAuth().getUser(uid);
      if (!(u.multiFactor && u.multiFactor.enrolledFactors && u.multiFactor.enrolledFactors.length)) await db.collection("mfa_secours").doc(uid).delete().catch(() => {});
      res.json({ ok: true });
      return;
    }
    if (action === "debloquer") {
      if (uid !== SUPER_ADMIN_UID) { res.status(403).json({ erreur: "interdit" }); return; }
      let cible;
      try { cible = await getAuth().getUserByEmail(String(corps.email || "").trim().toLowerCase()); } catch (e) { res.status(404).json({ erreur: "compte" }); return; }
      const avait = await secuRetirer(cible.uid);
      res.json({ ok: true, avait });
      return;
    }
    res.status(400).json({ erreur: "action" });
  } catch (e) {
    console.error("securite", e);
    res.status(500).json({ erreur: "serveur" });
  }
});

// ── Lecture d'une photo de ticket de caisse (compta, notes de frais) ─────
// Le client envoie la photo réduite (JPEG en base64) et la liste de ses catégories de dépenses ;
// le serveur pose la question à un modèle gratuit d'OpenRouter (clé dans Secret Manager,
// jamais côté client) et renvoie le texte brut, vérifié ensuite par l'appli (comptaTicketAnalyser).
// Réservé aux comptes connectés d'un club ; 40 lectures par jour et par compte (ia_quota/{uid}, serveur seul).
const { defineSecret } = require("firebase-functions/params");
const OPENROUTER_KEY = defineSecret("OPENROUTER_KEY");
const TICKET_MODELES = [
  "nvidia/nemotron-3.5-super-vl:free",
  "google/gemma-4-31b-it:free",
  "google/gemma-4-26b-a4b-it:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free",
];
const TICKET_QUOTA_JOUR = 40;
function ticketPrompt(cats) {
  return "Photo d'un ticket de caisse ou d'une facture française, payée par un club de sport. " +
    "Réponds UNIQUEMENT avec un objet JSON brut, sans markdown ni explication :\n" +
    '{"date":"AAAA-MM-JJ","montant":12.34,"fournisseur":"nom du magasin ou de la société","description":"achat en 2 à 5 mots","categorie":"une valeur de la liste","moyen":"CB ou Espèces ou Chèque ou Virement ou null"}\n' +
    "montant = TOTAL TTC payé (pas le sous-total, pas la TVA, pas le rendu monnaie). " +
    (cats.length ? "categorie parmi : " + cats.join(" | ") + ". " : "") +
    "Utilise null si une information est illisible.";
}
// Fiche d'adhésion papier (reprise des papiers du club, js/06k-papiers.js) : même mécanique,
// question adaptée, quota à part (ia_quota/{uid}_fiche) pour ne pas manger celui des tickets.
const FICHE_QUOTA_JOUR = 40;
function fichePrompt() {
  return "Photo d'une fiche d'adhésion papier d'un club de basket français, remplie à la main. " +
    "Réponds UNIQUEMENT avec un objet JSON brut, sans markdown ni explication :\n" +
    '{"nom":"","prenom":"","naissance":"AAAA-MM-JJ","genre":"M ou F","adresse":"rue, code postal, ville","telephone":"","email":"",' +
    '"respNom":"responsable légal 1","respTel":"","respEmail":"","resp2Nom":"responsable légal 2","resp2Tel":"",' +
    '"charte":true,"doute":["noms des champs mal lus"]}\n' +
    "nom et prenom = ceux de l'adhérent (le joueur ou la joueuse), pas du parent. " +
    "charte = true si la case de la charte est cochée ou si une signature est présente, false si vide, null si on ne voit pas. " +
    "doute = liste des champs dont l'écriture est difficile à lire. Utilise null si une information est absente ou illisible.";
}
// Lecture d'une image par un modèle gratuit d'OpenRouter. Quota par compte (ia_quota/{uid}{suffixe}).
// La limite du jour d'OpenRouter (compte entier, 50 lectures gratuites) renvoie aussi 429 « quota_ia ».
async function iaLireImage(req, res, o) {
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  let uid;
  try {
    const jeton = String(req.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    uid = (await getAuth().verifyIdToken(jeton)).uid;
  } catch (e) { res.status(401).json({ erreur: "connexion" }); return; }
  const corps = req.body || {};
  const image = String(corps.image || "");
  if (!/^[A-Za-z0-9+/=]+$/.test(image) || image.length < 1000 || image.length > 2000000) { res.status(400).json({ erreur: "image" }); return; }
  try {
    const u = await db.collection("users").doc(uid).get();
    if (!u.exists || !(u.get("roles") || []).some((r) => ["dirigeant", "coach", "bureau"].includes(r))) { res.status(403).json({ erreur: "compte" }); return; }
    // Quota du jour (heure de Paris), compté avant l'appel.
    const jour = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
    const qRef = db.collection("ia_quota").doc(uid + o.suffixe), gRef = db.collection("ia_quota").doc("_plateforme"), clubIA = String(u.get("clubId") || "-");
    const ok = await db.runTransaction(async (t) => {
      const q = await t.get(qRef), d = q.exists ? q.data() : {};
      const n = d.jour === jour ? (d.n || 0) : 0;
      if (n >= o.quota) return false;
      // La limite gratuite (50 par jour) est commune à tous les clubs : un club n'en prend jamais plus de 25.
      const gq = await t.get(gRef), g = gq.exists && gq.get("jour") === jour ? gq.data() : { n: 0 }, nc = (g.clubs || {})[clubIA] || 0;
      if (nc >= 25) return false;
      t.set(gRef, { jour, n: (g.n || 0) + 1, clubs: Object.assign({}, g.clubs || {}, { [clubIA]: nc + 1 }) });
      t.set(qRef, { jour, n: n + 1, maj: FieldValue.serverTimestamp() });
      return true;
    });
    if (!ok) { res.status(429).json({ erreur: "quota", quota: o.quota }); return; }
  } catch (e) { console.error(o.nom + " quota", e); res.status(500).json({ erreur: "serveur" }); return; }
  const messages = [{ role: "user", content: [
    { type: "text", text: o.prompt(corps) },
    { type: "image_url", image_url: { url: "data:image/jpeg;base64," + image } },
  ] }];
  const debut = Date.now();
  let derniere = "aucun modèle";
  const statuts = []; // un code par essai (429, 404, T = trop long, V = réponse vide), affiché en petit sur l'appli
  // « openrouter/free » (le service choisit un modèle gratuit) : jamais pour les fiches d'adhésion (données d'enfants).
  const modeles = o.routeurLibre ? TICKET_MODELES.concat("openrouter/free") : TICKET_MODELES;
  for (const modele of modeles) {
    if (Date.now() - debut > 80000) break;
    const ctrl = new AbortController();
    const minuteur = setTimeout(() => ctrl.abort(), 35000);
    try {
      const appeler = (sansRaisonnement) => fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST", signal: ctrl.signal,
        headers: {
          "Authorization": "Bearer " + OPENROUTER_KEY.value(), "Content-Type": "application/json",
          "HTTP-Referer": "https://generalmanagerapp.fr", "X-Title": "General Manager",
        },
        body: JSON.stringify(Object.assign({ model: modele, messages, temperature: 0, max_tokens: o.maxTokens || 1200 },
          sansRaisonnement ? { reasoning: { enabled: false } } : {})),
      });
      let r = await appeler(true);
      if (r.status === 400) r = await appeler(false); // certains modèles refusent qu'on coupe le raisonnement
      const j = await r.json().catch(() => ({}));
      const texte = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (r.ok && typeof texte === "string" && (o.brut ? texte.trim().length >= 10 : texte.indexOf("{") >= 0)) {
        res.json({ ok: true, texte: texte.slice(0, o.tronque || 4000), modele });
        return;
      }
      const msg = String((j && j.error && j.error.message) || texte || "");
      // Limite du jour d'OpenRouter : inutile d'essayer les autres modèles (même compte).
      if (r.status === 429 && /per.?day|free-models-per-day/i.test(msg)) {
        console.warn(o.nom + " limite du jour OpenRouter");
        res.status(429).json({ erreur: "quota_ia" });
        return;
      }
      derniere = modele + " " + r.status + " " + msg.slice(0, 80);
      statuts.push(r.ok ? "V" : String(r.status));
    } catch (e) {
      derniere = modele + " " + (e && e.name === "AbortError" ? "trop long" : String(e && e.message || e).slice(0, 80));
      statuts.push(e && e.name === "AbortError" ? "T" : "R");
    } finally { clearTimeout(minuteur); }
  }
  console.warn(o.nom + " échec", derniere);
  res.status(502).json({ erreur: "ia", detail: derniere.slice(0, 160), code: statuts.join("/").slice(0, 40) });
}
function modeleFacturePrompt() {
  return "Image d'une facture. Décris UNIQUEMENT sa présentation, jamais son contenu : aucun nom, adresse, montant, numéro ou IBAN. " +
    "Réponds UNIQUEMENT avec un objet JSON brut, sans markdown ni explication :\n" +
    '{"couleur":"#rrggbb","logo":"gauche ou centre ou droite","tableau":"plein ou clair ou lignes","titre":"FACTURE","mention":""}\n' +
    "couleur = couleur principale des titres et bandeaux. tableau = en-tête du tableau sur fond plein, fond clair, ou simples lignes. " +
    "titre = le grand titre du document, sans numéro. mention = mention légale générale de bas de page (TVA, pénalités de retard), sinon vide.";
}
const IA_CORS = ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"];
exports.lireTicket = onRequest({ cors: IA_CORS, memory: "256MiB", timeoutSeconds: 120, secrets: [OPENROUTER_KEY] }, (req, res) =>
  // « modele » : la facture type d'un club (js/08-parametres.js), seul le style est relevé. Quota à part, 5 par jour.
  (req.body || {}).type === "modele"
    ? iaLireImage(req, res, { nom: "lireModeleFacture", suffixe: "_factm", quota: 5, prompt: modeleFacturePrompt, maxTokens: 600 })
    : iaLireImage(req, res, {
    nom: "lireTicket", suffixe: "", quota: TICKET_QUOTA_JOUR, routeurLibre: true,
    prompt: (corps) => ticketPrompt((Array.isArray(corps.categories) ? corps.categories : []).slice(0, 40)
      .map((c) => String(c || "").replace(/[\r\n|]/g, " ").trim().slice(0, 60)).filter(Boolean)),
  }));
// Photo d'un règlement (tournoi, stage…) : l'IA recopie le texte, le dirigeant le relit (js/14b-billetterie.js).
// Quota à part (ia_quota/{uid}_regl), même limite du jour OpenRouter que les tickets et les fiches.
const REGLEMENT_QUOTA_JOUR = 20;
function reglementPrompt() {
  return "Photo d'une page de règlement (sport, tournoi ou stage), en français. " +
    "Recopie fidèlement TOUT le texte visible, dans l'ordre de lecture, avec sa numérotation et ses paragraphes. " +
    "Réponds UNIQUEMENT avec le texte recopié : pas de commentaire, pas de titre ajouté, pas de markdown. " +
    "Ne résume pas, n'invente rien : remplace un mot illisible par [illisible].";
}
exports.lireReglement = onRequest({ cors: IA_CORS, memory: "256MiB", timeoutSeconds: 120, secrets: [OPENROUTER_KEY] }, (req, res) =>
  iaLireImage(req, res, { nom: "lireReglement", suffixe: "_regl", quota: REGLEMENT_QUOTA_JOUR, prompt: reglementPrompt, brut: true, maxTokens: 3500, tronque: 8000 }));
exports.lireFiche = onRequest({ cors: IA_CORS, memory: "256MiB", timeoutSeconds: 120, secrets: [OPENROUTER_KEY] }, (req, res) =>
  iaLireImage(req, res, { nom: "lireFiche", suffixe: "_fiche", quota: FICHE_QUOTA_JOUR, prompt: fichePrompt }));

// Lien Play FIBA 3x3 collé par le staff (pôle 3x3 › « Je participe ») : la fonction lit la page publique du tournoi et
// renvoie nom, date, lieu, adresse et prix. Une seule famille d'adresses possible (functions/fiba-tournoi.js), redirections
// suivies à la main et re-vérifiées, 10 s et 1,5 Mo au plus, 40 lectures par jour et par compte.
const { fibaAdresse, fibaLire } = require("./fiba-tournoi");
exports.lireTournoi3x3 = onRequest({ cors: IA_CORS, memory: "256MiB", timeoutSeconds: 30 }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  let uid;
  try { uid = (await getAuth().verifyIdToken(String(req.get("Authorization") || "").replace(/^Bearer\s+/i, ""))).uid; }
  catch (e) { res.status(401).json({ erreur: "connexion" }); return; }
  let url = fibaAdresse((req.body || {}).url);
  if (!url) { res.status(400).json({ erreur: "lien" }); return; }
  try {
    const u = await db.collection("users").doc(uid).get();
    if (!u.exists) { res.status(403).json({ erreur: "compte" }); return; }
    const jour = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" }), qRef = db.collection("ia_quota").doc(uid + "_f3");
    const ok = await db.runTransaction(async (t) => {
      const q = await t.get(qRef), d = q.exists ? q.data() : {}, n = d.jour === jour ? (d.n || 0) : 0;
      if (n >= 40) return false;
      t.set(qRef, { jour, n: n + 1, maj: FieldValue.serverTimestamp() }); return true;
    });
    if (!ok) { res.status(429).json({ erreur: "quota" }); return; }
    const ctrl = new AbortController(), min = setTimeout(() => ctrl.abort(), 10000);
    try {
      let r = null;
      for (let i = 0; i < 4; i++) {
        r = await fetch(url, { redirect: "manual", signal: ctrl.signal, headers: { "Accept": "text/html", "Accept-Language": "en", "User-Agent": "GeneralManager/2.0 (+https://generalmanagerapp.fr)" } });
        if (r.status < 300 || r.status >= 400) break;
        url = fibaAdresse(new URL(r.headers.get("location") || "", url).href);
        if (!url) { res.status(502).json({ erreur: "page" }); return; }
      }
      if (!r || !r.ok || !r.body) { res.status(502).json({ erreur: "page" }); return; }
      const morceaux = []; let taille = 0;
      for await (const m of r.body) { taille += m.length; if (taille > 1500000) break; morceaux.push(Buffer.from(m)); }
      const t = fibaLire(Buffer.concat(morceaux).toString("utf8"));
      if (!t.titre && !t.date) { res.status(502).json({ erreur: "vide" }); return; }
      res.json({ ok: true, tournoi: Object.assign(t, { lien: url }) });
    } finally { clearTimeout(min); }
  } catch (e) { console.error("lireTournoi3x3", e && e.message); res.status(502).json({ erreur: "page" }); }
});

/* ===== Liste de présence du Tournoi de l'amitié (page generalmanagerapp.fr/tournoi-amitie/) =====
   Un lien à part (envoyé dans les groupes WhatsApp, sans compte) mais relié à l'appli : chaque fiche
   (nom, prénom, naissance, fille/garçon) devient une inscription du tournoi dans GM
   (clubs/{club}/evt_inscrits, comme « Inscription des joueurs »), visible par le staff et répartie
   dans les équipes par le dirigeant (trnRepartir). Il faut que « Inscription des joueurs » soit ouverte
   sur le tournoi (evt_pages actif). La catégorie (U9/U11) est calculée ici ; une même fiche envoyée
   deux fois (nom + prénom + naissance) met à jour l'inscription. Envois limités par appareil
   (IP hachée, presence_essais). La page ne lit ni n'écrit jamais Firestore. */
const PRESENCE_LISTES = {
  "tournoi-amitie": { clubId: "asmb", eventId: "1795873461330", cats: { U9: [2018, 2019], U11: [2016, 2017] } }
};
const PRESENCE_FENETRE = 60 * 60 * 1000, PRESENCE_INSCR_IP = 40, PRESENCE_MAX_INSCRITS = 400;
const presenceNorm = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
function presenceCat(cfg, naissance) {
  const a = parseInt(String(naissance).slice(0, 4), 10);
  return Object.keys(cfg.cats).find((k) => cfg.cats[k].includes(a)) || "";
}
function presenceCode() {
  const L = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = ""; for (let i = 0; i < 4; i++) s += L[crypto.randomInt(0, L.length)];
  return "TRN-" + String(crypto.randomInt(10000, 100000)) + "-" + s;
}
exports.presenceListe = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const liste = String(b.liste || ""), action = String(b.action || "");
  const cfg = Object.prototype.hasOwnProperty.call(PRESENCE_LISTES, liste) ? PRESENCE_LISTES[liste] : null;
  if (!cfg) { res.status(404).json({ erreur: "liste" }); return; }
  try {
    const pageRef = db.collection("evt_pages").doc(cfg.clubId + "__" + cfg.eventId);
    const pSnap = await pageRef.get();
    const page = pSnap.exists ? pSnap.data() : null;
    const auj = new Date().toISOString().slice(0, 10);
    const ouvert = !!(page && page.actif === true && (!page.limite || page.limite >= auj) && (page.dateFin || page.date || auj) >= auj);
    if (action === "info") { res.json({ ok: true, ouvert }); return; }
    if (action !== "inscrire") { res.status(400).json({ erreur: "action" }); return; }
    if (!ouvert) { res.status(403).json({ erreur: "ferme" }); return; }
    if (String(b.hp || "")) { res.json({ ok: true }); return; } // robot : champ caché rempli
    const nom = String(b.nom || "").trim().replace(/\s+/g, " ").slice(0, 60).toUpperCase();
    const prenom = String(b.prenom || "").trim().replace(/\s+/g, " ").slice(0, 40);
    const naissance = String(b.naissance || "");
    const genre = b.genre === "F" || b.genre === "M" ? b.genre : "";
    if (!nom || !prenom || !/^\d{4}-\d{2}-\d{2}$/.test(naissance) || !genre) { res.status(400).json({ erreur: "champs" }); return; }
    const cat = presenceCat(cfg, naissance);
    if (!cat) { res.status(400).json({ erreur: "age" }); return; }
    const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((x) => x.trim()).filter(Boolean);
    const ipBrute = xff.length ? xff[xff.length - 1] : String(req.ip || "");
    const ipRef = db.collection("presence_essais").doc("inscr_" + crypto.createHash("sha256").update("gm-presence-inscr|" + ipBrute).digest("hex").slice(0, 32));
    const maintenant = Date.now();
    const ipSnap = await ipRef.get();
    const ipD = ipSnap.exists ? ipSnap.data() : null;
    const nIp = ipD && maintenant - (ipD.depuis || 0) < PRESENCE_FENETRE ? (ipD.n || 0) : 0;
    if (nIp >= PRESENCE_INSCR_IP) { res.status(429).json({ erreur: "trop" }); return; }
    const inscrits = db.collection("clubs").doc(cfg.clubId).collection("evt_inscrits");
    const memes = await inscrits.where("eventId", "==", cfg.eventId).get();
    const cle = presenceNorm(nom) + "|" + presenceNorm(prenom) + "|" + naissance;
    let deja = null, actifs = 0;
    memes.forEach((d) => { const x = d.data(); if (x.statut !== "annule") actifs++; if (x.statut !== "annule" && presenceNorm(x.nom) + "|" + presenceNorm(x.prenom) + "|" + x.naissance === cle) deja = d.ref; });
    if (deja) {
      await deja.set({ nom, prenom, naissance, genre, cat }, { merge: true });
    } else {
      if (actifs >= PRESENCE_MAX_INSCRITS) { res.status(403).json({ erreur: "complet" }); return; }
      const t = (page.tarifs || [])[0] || {};
      const fiche = { eventId: cfg.eventId, prenom, nom, naissance, genre, cat, tel: "", clubOrigine: "", tarifIdx: 0, tarifNom: String(t.nom || "Joueur du club").slice(0, 40),
        montant: 0, mode: "gratuit", statut: "inscrit", paye: false, present: false, source: "presence", at: FieldValue.serverTimestamp() };
      let code = presenceCode();
      for (let k = 0; k < 4 && (await inscrits.doc(code).get()).exists; k++) code = presenceCode();
      const batch = db.batch();
      batch.set(inscrits.doc(code), fiche);
      batch.update(pageRef, { nb: FieldValue.increment(1) }); // jamais le code sur cette page : tout le monde la lit
      await batch.commit();
    }
    await ipRef.set(nIp === 0 ? { n: 1, depuis: maintenant, expire: new Date(maintenant + 2 * PRESENCE_FENETRE) } : { n: FieldValue.increment(1) }, { merge: true }).catch(() => {});
    res.json({ ok: true, cat, deja: !!deja });
  } catch (e) {
    console.error("presenceListe:", e && e.message);
    res.status(500).json({ erreur: "serveur" });
  }
});

/* ===== Page publique d'un tournoi, en secours (?trn=…) =====
   Firestore exige un jeton App Check (reCAPTCHA). Sur certains iPhone (Safari), ce jeton n'arrive
   jamais : la page du tournoi restait sur « Chargement… » et l'inscription d'équipe échouait.
   L'appli passe alors par cette fonction : lecture de trn_pages (déjà publique) et des scores
   trn_live, et inscription d'une équipe avec les mêmes contrôles que les règles (trn_inscriptions
   + trn_equipes). Envois limités par appareil (IP hachée, presence_essais « trn_ »). */
const TRN_ALPHA_SRV = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
// Année de naissance d'un joueur pour la catégorie de l'équipe (même échelle que EVT_CAT_NIV, js/14b) :
// plus jeune d'une catégorie permis, plus âgé jamais. Vrai si ça va (ou si la catégorie n'est pas reconnue).
const TRN_NIV_SRV = { U7: 1, U9: 2, U11: 3, U13: 4, U15: 5, U17: 6, U18: 6, U21: 7 };
function trnNivCatSrv(cat) {
  const c = String(cat || ""), m = c.match(/U\s?(\d{1,2})/i);
  if (m) return TRN_NIV_SRV["U" + m[1]] != null ? TRN_NIV_SRV["U" + m[1]] : null;
  if (/micro/i.test(c)) return 0;
  if (/baby|mini/i.test(c)) return 1;
  if (/senior/i.test(c)) return 7;
  return null;
}
function trnNivAnneeSrv(a) {
  const n = new Date(), debut = n.getMonth() >= 8 ? n.getFullYear() : n.getFullYear() - 1, age = debut - a;
  return age <= 3 ? 0 : age <= 6 ? 1 : age <= 8 ? 2 : age <= 10 ? 3 : age <= 12 ? 4 : age <= 14 ? 5 : age <= 17 ? 6 : 7;
}
function trnAnneesOkSrv(joueurs, cat) {
  const y = new Date().getFullYear(), nc = trnNivCatSrv(cat);
  return joueurs.filter((j) => j.p).every((j) => {
    const a = parseInt(j.a || "", 10);
    if (!(a >= y - 100 && a <= y - 2)) return false;
    if (nc == null) return true;
    const na = trnNivAnneeSrv(a);
    return na <= nc && nc - na <= 1;
  });
}
// Licence FFBB ou profil FIBA (tournoi 3x3, trn_pages.ids) : mêmes contrôles que js/14i (trnIdsVerif).
function trnIdsOkSrv(joueurs) {
  return joueurs.filter((j) => j.p).every((j) => (j.l ? /^(?=.*[0-9])[A-Z0-9]{6,12}$/.test(j.l) : String(j.f || "").length >= 3));
}
function trnJoueurSrv(j, str, annee, ids) {
  const o = { n: str(j && j.n, 3).replace(/[^0-9]/g, ""), p: str(j && j.p, 20) };
  const a = String((j && j.a) || "").replace(/[^0-9]/g, "").slice(0, 4);
  if (annee && a) o.a = a;
  if (ids) {
    const l = String((j && j.l) || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 12), f = String((j && j.f) || "").replace(/[<>"'\s]+/g, " ").trim().slice(0, 100);
    if (l) o.l = l; if (f) o.f = f;
  }
  return o;
}
const { EFFECTIF, effectifAjouter, effectifPlein, effectifComplet, effectifDe, passConnu, effectifCle, effectifChange } = require("./trn-effectif");
// Joueurs envoyés, nettoyés. Stop 3x3 Series (effectif) : 7 joueurs avec leur nom ; sinon 4 en 3x3, 15 au plus.
function trnJoueursLire(l, titre, page, str) {
  const eff = effectifDe(page) > 0, max = eff ? EFFECTIF : /3\s*[x×]\s*3/i.test(titre) ? 4 : 15;
  const bruts = (Array.isArray(l) ? l : []).slice(0, max), propres = bruts.map((j) => trnJoueurSrv(j, str, page.annees === true, page.ids === true));
  return (eff ? effectifAjouter(propres, bruts) : propres).filter((j) => j.n || j.p);
}
function trnPrixSrv(page, cat) { const v = (page.prixCat || {})[cat], n = typeof v === "number" ? v : Number(page.fraisEquipe); return n > 0 ? n : 0; }
function trnJoueursMinSrv(cat, titre) {
  if (/3\s*[x×]\s*3/i.test(String(titre || "") + " " + String(cat || ""))) return 3;
  const m = String(cat || "").match(/U\s?(\d{1,2})/i);
  if (m) return parseInt(m[1], 10) <= 11 ? 4 : 5;
  return /baby|micro|mini/i.test(String(cat || "")) ? 4 : 5;
}
/* ── Table de marque d'un tournoi (sans compte) ─────────────────────────
   Code du match (trn_matchs/{CODE}) + PIN de la table (trn_pins/{clubId__eventId}, 4 chiffres,
   donné de vive voix par le responsable, lisible du staff seul). Les règles n'autorisent plus
   la table à écrire directement : tout passe ici, PIN vérifié à chaque appel.
   Actions : ouvrir (renvoie le match), maj (score, points/fautes, chrono : match en cours),
   clore (match terminé). Anti-devinette : 8 échecs (code ou PIN faux) par appareil sur 15 min. */
const MARQUE_ESSAIS_MAX = 10, MARQUE_ESSAIS_FENETRE = 5 * 60 * 1000; // par adresse IP : tout un gymnase partage la même, donc court
function marqueStats(st) {
  const o = { a: {}, b: {} };
  if (!st || typeof st !== "object") return o;
  ["a", "b"].forEach((c) => {
    const x = st[c]; if (!x || typeof x !== "object") return;
    Object.keys(x).slice(0, 20).forEach((n) => {
      const k = String(n).slice(0, 3), v = x[n] || {};
      o[c][k] = { p: Math.max(0, Math.min(250, parseInt(v.p, 10) || 0)), f: Math.max(0, Math.min(10, parseInt(v.f, 10) || 0)) };
    });
  });
  return o;
}
function marqueChrono(c) {
  if (!c || typeof c !== "object") return null;
  const t = Math.max(0, Math.min(7200, Math.round(Number(c.total) || 0))), nb = Math.max(1, Math.min(4, parseInt(c.nb, 10) || 1));
  return { total: t, reste: Math.max(0, Math.min(t, Math.round(Number(c.reste != null ? c.reste : t)))), depuis: c.depuis ? Math.min(Date.now(), Math.max(Date.now() - 14400000, Math.round(Number(c.depuis)) || 0)) : null,
    per: Math.max(1, Math.min(nb, parseInt(c.per, 10) || 1)), nb, pause: !!c.pause };
}
exports.trnMarque = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const action = String(b.action || ""), code = String(b.code || "").toUpperCase(), pin = String(b.pin || "");
  if (!["ouvrir", "maj", "clore", "souci"].includes(action) || !/^[A-HJ-NP-Z2-9]{6}$/.test(code)) { res.status(400).json({ erreur: "requete" }); return; }
  const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((x) => x.trim()).filter(Boolean);
  const ipBrute = xff.length ? xff[xff.length - 1] : String(req.ip || "");
  const ipRef = db.collection("trn_pin_essais").doc("ip_" + crypto.createHash("sha256").update("gm-marque|" + ipBrute).digest("hex").slice(0, 32));
  try {
    const maintenant = Date.now();
    const ipSnap = await ipRef.get(), ipD = ipSnap.exists ? ipSnap.data() : null;
    const n = ipD && maintenant - (ipD.depuis || 0) < MARQUE_ESSAIS_FENETRE ? (ipD.n || 0) : 0;
    if (n >= MARQUE_ESSAIS_MAX) { res.status(429).json({ erreur: "trop" }); return; }
    const echec = (statut, erreur) => ipRef.set(n === 0 ? { n: 1, depuis: maintenant, expire: new Date(maintenant + 2 * MARQUE_ESSAIS_FENETRE) } : { n: FieldValue.increment(1) }, { merge: true })
      .catch(() => {}).then(() => res.status(statut).json({ erreur }));
    const mRef = db.collection("trn_matchs").doc(code), mSnap = await mRef.get();
    if (!mSnap.exists) { await echec(404, "code"); return; }
    const m = mSnap.data();
    // PIN de la table : facultatif (désactivé par défaut), le staff l'exige depuis « Jour J » (trn_pins.actif).
    const pSnap = await db.collection("trn_pins").doc(String(m.clubId) + "__" + String(m.eventId)).get();
    const pinExige = pSnap.exists && pSnap.data().actif === true && !!pSnap.data().pin;
    if (pinExige) {
      if (pin === "") { res.status(403).json({ erreur: "pin" }); return; } // simple demande de PIN, pas un échec compté
      if (!/^\d{4}$/.test(pin) || pin !== String(pSnap.data().pin)) { await echec(403, "pin"); return; }
    }
    const { chrono, stats, ...info } = m;
    if (action === "ouvrir") { res.json({ ok: true, match: Object.assign(info, { stats: stats ? marqueStats(stats) : null, chrono: marqueChrono(chrono) }) }); return; }
    // « J'ai un souci » : prévient le responsable du tournoi et les dirigeants avec le numéro du terrain.
    // Motif choisi dans une liste fixe (aucun texte libre venant du public), au plus 1 alerte par match toutes les
    // 45 s et 20 par heure et par tournoi (pas d'inondation de notifications).
    if (action === "souci") {
      const MOTIFS = { score: "problème de score", chrono: "problème de chrono", equipe: "souci avec une équipe", autre: "besoin d'aide au terrain" };
      const motif = Object.prototype.hasOwnProperty.call(MOTIFS, String(b.motif)) ? String(b.motif) : "autre";
      if (maintenant - (Number(m.souciLe) || 0) < 45000) { res.status(429).json({ erreur: "attendre" }); return; }
      const cleEv = String(m.clubId) + "__" + String(m.eventId);
      const limRef = db.collection("trn_pin_essais").doc("souci_" + crypto.createHash("sha256").update(cleEv).digest("hex").slice(0, 32));
      const limSnap = await limRef.get(), limD = limSnap.exists ? limSnap.data() : null;
      const nEv = limD && maintenant - (limD.depuis || 0) < 3600000 ? (limD.n || 0) : 0;
      if (nEv >= 20) { res.status(429).json({ erreur: "attendre" }); return; }
      await limRef.set(nEv === 0 ? { n: 1, depuis: maintenant, expire: new Date(maintenant + 7200000) } : { n: FieldValue.increment(1) }, { merge: true });
      await mRef.update({ souciLe: maintenant });
      const clubId = String(m.clubId), uids = new Set();
      try {
        const ev = await db.collection("clubs").doc(clubId).collection("events").doc(String(m.eventId)).get();
        const r = ev.exists ? String(ev.get("responsableUid") || "") : "";
        if (r) {
          // Plusieurs responsables (liste périmée si le premier ne correspond plus).
          const l = ev.get("responsables");
          (Array.isArray(l) && l[0] === r ? l.slice(0, 10) : [r]).forEach((u) => uids.add(String(u)));
        }
      } catch (e) { /* responsable facultatif */ }
      const dirs = await db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", "dirigeant").get();
      dirs.docs.forEach((d) => uids.add(uidDe(d)));
      const ter = String(m.terrain == null ? "" : m.terrain).slice(0, 4), cat = String(m.cat || "").slice(0, 20), duel = String(m.nomA || "").slice(0, 40) + " – " + String(m.nomB || "").slice(0, 40);
      for (const uid of uids) {
        await notifierCompte(clubId, uid, (l) => ({
          titre: tn(l, "Souci à la table de marque"),
          corps: tn(l, "Terrain") + " " + ter + (cat ? " · " + cat : "") + " · " + duel + " : " + tn(l, MOTIFS[motif])
        })).catch(() => {});
      }
      res.json({ ok: true, prevenus: uids.size }); return;
    }
    if (m.statut === "termine") { res.status(409).json({ erreur: "clos" }); return; }
    const sa = parseInt(b.sa, 10), sb = parseInt(b.sb, 10);
    if (!(sa >= 0 && sa <= 250 && sb >= 0 && sb <= 250)) { res.status(400).json({ erreur: "score" }); return; }
    const st = marqueStats(b.stats), ch = marqueChrono(b.chrono);
    const liveId = String(m.clubId) + "__" + String(m.eventId) + "__" + String(m.matchId).replace(/\//g, "_");
    const live = { clubId: String(m.clubId), eventId: String(m.eventId), matchId: String(m.matchId), sa, sb, le: maintenant, stats: st }; // jamais le code du match : trn_live est public
    if (action === "maj") {
      const maj = { sa, sb, stats: st, statut: "encours", majLe: maintenant };
      if (ch) maj.chrono = ch;
      await mRef.update(maj);
      const { stats: _s, ...enCours } = live; // score en cours sans les stats, comme avant
      await db.collection("trn_live").doc(liveId).set(Object.assign(enCours, { statut: "encours" }, ch ? { chrono: ch } : {}));
      res.json({ ok: true }); return;
    }
    // Match nul permis en poule (le classement le compte) ; en phase finale il faut un vainqueur.
    if (sa === sb && !(m.phase === "poule" || /^Poule/.test(String(m.label || "")))) { res.status(400).json({ erreur: "egalite" }); return; }
    await mRef.update({ sa, sb, stats: st, statut: "termine", clotureLe: maintenant, majLe: maintenant });
    await db.collection("trn_live").doc(liveId).set(live);
    // Match fini en retard : la suite se décale tout de suite (sans jamais faire échouer la clôture).
    await trnRetardAppliquer(String(m.clubId), String(m.eventId)).catch((e) => console.error("trnRetard", e && e.message));
    res.json({ ok: true });
  } catch (e) {
    console.error("trnMarque", e);
    res.status(500).json({ erreur: "serveur" });
  }
});

/* Lien court : generalmanagerapp.fr/t/CODE → adresse relative de l'appli (liens_courts/{CODE}, créé par le staff).
   Seules les adresses relatives de l'appli sont renvoyées (pas de redirection vers un autre site). */
exports.lienCourt = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB", invoker: "public" }, async (req, res) => {
  res.set("Cache-Control", "public, max-age=300");
  const c = String((req.query && req.query.c) || "").toUpperCase();
  if (!/^[A-HJ-NP-Z2-9]{6}$/.test(c)) { res.status(400).json({ erreur: "code" }); return; }
  try {
    const s = await db.collection("liens_courts").doc(c).get();
    const u = s.exists ? String(s.data().u || "") : "";
    if (!/^\/(tournoi\/)?\?[A-Za-z0-9_=&%.-]+$/.test(u)) { res.status(404).json({ erreur: "absent" }); return; }
    res.json({ u });
  } catch (e) { console.error("lienCourt", e); res.status(500).json({ erreur: "serveur" }); }
});

// Compteur par adresse (hachée, jamais gardée en clair) et par heure : { trop, compter() }.
async function essaisIp(req, nom, max) {
  const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((x) => x.trim()).filter(Boolean);
  const ip = xff.length ? xff[xff.length - 1] : String(req.ip || ""), t = Date.now();
  const ref = db.collection("presence_essais").doc(nom + "_" + crypto.createHash("sha256").update("gm-" + nom + "|" + ip).digest("hex").slice(0, 32));
  const sn = await ref.get(), d = sn.exists ? sn.data() : null, n = d && t - (d.depuis || 0) < 3600000 ? (d.n || 0) : 0;
  return { trop: n >= max, compter: () => ref.set(n === 0 ? { n: 1, depuis: t, expire: new Date(t + 7200000) } : { n: FieldValue.increment(1) }, { merge: true }).catch(() => {}) };
}
// ── HelloAsso : clé API de chaque club (collection fermée à tous les clients) ──
const helloasso = require("./helloasso");
const HA_DELAI = 60 * 60 * 1000; // place gardée le temps de payer (la page HelloAsso vit 15 minutes)
async function haCle(clubId) { const s = await db.collection("helloasso_cles").doc(String(clubId)).get(); return s.exists ? s.data() : null; }
async function haPayer(ref, x) {
  const cle = await haCle(x.clubId);
  if (!cle || (x.ha || []).length >= 5) throw new Error("helloasso_indisponible");
  const retour = "https://generalmanagerapp.fr/?trn=" + encodeURIComponent(x.clubId + "__" + x.eventId) + "&inscrire=1";
  const p = await helloasso.creer(cle, { montant: x.montant, nom: "Inscription " + x.nom + " (" + x.cat + ")",
    retour: retour + "&paie=" + ref.id, abandon: retour, meta: { insc: ref.id }, email: x.email }, fetch);
  await ref.update({ ha: FieldValue.arrayUnion(p.id), paieJusqua: Date.now() + HA_DELAI });
  return p.url;
}
async function haSuivre(ref, x) {
  const cle = await haCle(x.clubId);
  if (!cle) return "attente";
  const commande = await helloasso.verifier(cle, x.ha || [], x.montant, ref.id, fetch);
  if (!commande) return "attente";
  await ref.update({ paie: "paye", payeLe: Date.now(), commande });
  return "paye";
}
// Paiements en attente : confirme ceux payés (retour fermé trop tôt), retire les demandes jamais payées.
exports.helloassoSuivi = onSchedule({ schedule: "every 10 minutes", timeZone: "Europe/Paris", memory: "256MiB", maxInstances: 1 }, async () => {
  const s = await db.collection("trn_inscriptions").where("paie", "==", "attente").limit(200).get();
  for (const d of s.docs) {
    const x = d.data();
    try {
      if (await haSuivre(d.ref, x) === "paye") continue;
      if (Date.now() < (x.paieJusqua || 0)) continue;
      await d.ref.delete();
      if (x.code) await db.collection("trn_equipes").doc(x.code).delete().catch(() => {});
    } catch (e) { console.error("helloassoSuivi", d.id, e && e.message); } // HelloAsso injoignable : on garde
  }
});
// ── HelloAsso pour les événements à inscription (stage, camp, soirée) ──
// La page publique inscrit d'abord (règles Firestore, prix contrôlé), puis demande ici la page de paiement avec
// le code du billet. « Payé » n'est posé qu'après relecture chez HelloAsso, avec l'écriture en compta.
const evtPaie = require("./evt-paiement");
async function evtPaieSuivre(suiviRef, x) {
  const cle = await haCle(x.clubId);
  if (!cle) return "attente";
  const commande = await helloasso.verifier(cle, x.ha || [], x.montant, suiviRef.id, fetch);
  if (!commande) return "attente";
  const club = db.collection("clubs").doc(x.clubId), ref = club.collection("evt_inscrits").doc(x.code);
  await db.runTransaction(async (tx) => {
    const s = await tx.get(ref), ev = await tx.get(club.collection("events").doc(x.eventId));
    if (s.exists) {
      const b = s.data();
      tx.update(ref, { paye: true, regle: x.montant / 100, payeLe: Date.now(), commande });
      tx.set(club.collection("comptabilite").doc("ha_" + x.code), evtPaie.ecriture(x.code, b, x.montant / 100, ev.exists ? ev.data() : {}, x.eventId, Date.now()));
    }
    tx.update(suiviRef, { attente: false, payeLe: Date.now(), commande });
  });
  return "paye";
}
exports.evtPaiement = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  const d = evtPaie.demande(req.body);
  if (!d) { res.status(400).json({ erreur: "donnees" }); return; }
  try {
    const suivi = await essaisIp(req, "evt_paie", 40);
    if (suivi.trop) { res.status(429).json({ erreur: "trop" }); return; }
    await suivi.compter();
    const club = db.collection("clubs").doc(d.clubId), s = await club.collection("evt_inscrits").doc(d.code).get();
    const b = s.exists ? s.data() : null;
    if (!b || String(b.eventId) !== d.eventId) { res.status(404).json({ erreur: "absent" }); return; }
    const suiviRef = db.collection("helloasso_evt").doc(d.clubId + "__" + d.code);
    const deja = (await suiviRef.get()).data();
    if (b.paye === true) { res.json({ ok: true, etat: "paye" }); return; }
    if (d.action === "verifier") {
      const etat = deja ? await evtPaieSuivre(suiviRef, deja).catch(() => "attente") : "attente";
      res.json({ ok: true, etat }); return;
    }
    const montant = evtPaie.centimes(b), cle = await haCle(d.clubId);
    if (!cle || !montant || (deja && (deja.ha || []).length >= 5)) { res.status(409).json({ erreur: "indisponible" }); return; }
    const retour = "https://generalmanagerapp.fr/?evt=" + encodeURIComponent(d.clubId + "__" + d.eventId);
    const p = await helloasso.creer(cle, { montant, nom: "Inscription " + String(b.prenom || "") + " " + String(b.nom || ""),
      retour: retour + "&paie=" + d.code, abandon: retour, meta: { insc: suiviRef.id }, email: String(b.email || "") }, fetch);
    await suiviRef.set({ clubId: d.clubId, eventId: d.eventId, code: d.code, montant, ha: FieldValue.arrayUnion(p.id), attente: true, le: Date.now() }, { merge: true });
    res.json({ ok: true, url: p.url });
  } catch (e) {
    console.error("evtPaiement:", e && e.message);
    res.status(502).json({ erreur: "paiement" });
  }
});
// Retour fermé trop tôt : on relit les paiements en attente (abandonnés au bout de 24 h ; l'inscription reste).
exports.evtPaieSuivi = onSchedule({ schedule: "every 10 minutes", timeZone: "Europe/Paris", memory: "256MiB", maxInstances: 1 }, async () => {
  const s = await db.collection("helloasso_evt").where("attente", "==", true).limit(200).get();
  for (const doc of s.docs) {
    const x = doc.data();
    try {
      if (await evtPaieSuivre(doc.ref, x) === "paye") continue;
      if (Date.now() - (x.le || 0) > 24 * 3600000) await doc.ref.update({ attente: false });
    } catch (e) { console.error("evtPaieSuivi", doc.id, e && e.message); }
  }
});
// Réglage de la clé par le dirigeant. La clé secrète s'écrit, elle ne se relit jamais.
exports.helloassoCle = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  let uid;
  try { uid = (await getAuth().verifyIdToken(String(req.get("Authorization") || "").replace(/^Bearer\s+/i, ""))).uid; }
  catch (e) { res.status(401).json({ erreur: "connexion" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {}, action = String(b.action || "");
  try {
    const u = (await db.collection("users").doc(uid).get()).data() || {};
    if (!u.clubId || u.clubId !== String(b.clubId || "") || !(u.roles || []).includes("dirigeant")) { res.status(403).json({ erreur: "compte" }); return; }
    const ref = db.collection("helloasso_cles").doc(u.clubId);
    if (action === "enregistrer") {
      const cle = helloasso.cleNette(b);
      if (!cle) { res.status(400).json({ erreur: "champs" }); return; }
      try { await helloasso.jeton(cle, fetch); } catch (e) { res.status(400).json({ erreur: "cle" }); return; }
      await ref.set(Object.assign(cle, { le: Date.now(), par: uid }));
    } else if (action === "retirer") {
      await ref.delete();
    } else if (action !== "etat") { res.status(400).json({ erreur: "action" }); return; }
    const c = await haCle(u.clubId);
    res.json({ ok: true, actif: !!c, slug: c ? c.slug : "", test: !!(c && c.test) });
  } catch (e) {
    console.error("helloassoCle:", e && e.message);
    res.status(500).json({ erreur: "serveur" });
  }
});

exports.trnPublic = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const action = String(b.action || "");
  try {
    if (action === "page") {
      const pid = String(b.pid || "");
      if (!/^[A-Za-z0-9_-]{3,140}$/.test(pid)) { res.status(400).json({ erreur: "pid" }); return; }
      const s = await db.collection("trn_pages").doc(pid).get();
      if (!s.exists) { res.status(404).json({ erreur: "absent" }); return; }
      const p = s.data();
      const live = [];
      if (p.clubId && p.eventId) {
        const ls = await db.collection("trn_live").where("clubId", "==", String(p.clubId)).where("eventId", "==", String(p.eventId)).limit(400).get();
        ls.forEach((d) => { const x = d.data(); const o = { matchId: x.matchId, sa: x.sa, sb: x.sb, forfait: x.forfait || "", le: x.le || 0, statut: x.statut || "" }; if (x.chrono) o.chrono = x.chrono; if (x.stats && typeof x.stats === "object") o.stats = x.stats; live.push(o); });
      }
      res.json({ ok: true, page: p, live }); return;
    }
    // Tournois du club ouverts aux inscriptions : pour changer de tournoi depuis la page d'inscription.
    if (action === "ouverts") {
      const c = String(b.clubId || "");
      if (!/^[A-Za-z0-9_-]{1,60}$/.test(c)) { res.status(400).json({ erreur: "club" }); return; }
      const s = await db.collection("trn_pages").where("clubId", "==", c).where("inscrOuvertes", "==", true).limit(60).get();
      const auj = new Date().toISOString().slice(0, 10), l = [];
      s.forEach((x) => {
        const p = x.data();
        if ((p.inscrFinMs && Date.now() >= p.inscrFinMs) || (p.inscrDebutMs && Date.now() < p.inscrDebutMs) || !(p.catsInscr || []).length || (p.date && String(p.dateFin || p.date) < auj)) return;
        l.push({ pid: x.id, titre: String(p.titre || ""), date: String(p.date || ""), serie: !!p.serie });
      });
      l.sort((a, z) => a.date.localeCompare(z.date));
      res.json({ ok: true, l: l.slice(0, 20) }); return;
    }
    if (action === "inscrire") {
      const d = (b.d && typeof b.d === "object") ? b.d : {};
      const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
      const f = { clubId: str(d.clubId, 60), eventId: str(d.eventId, 60), nom: str(d.nom, 40), club: str(d.club, 50), cat: str(d.cat, 20),
        contact: str(d.contact, 60), tel: str(d.tel, 20), email: str(d.email, 100), at: Date.now() };
      if (!f.clubId || !f.eventId || !f.nom || !f.club || !f.cat || f.contact.length < 3 || !/^[0-9 +.]{8,20}$/.test(f.tel) || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) { res.status(400).json({ erreur: "champs" }); return; }
      const pageRef = db.collection("trn_pages").doc(f.clubId + "__" + f.eventId);
      const ps = await pageRef.get();
      const p = ps.exists ? ps.data() : null;
      if (!p || p.inscrOuvertes !== true || !(p.catsInscr || []).includes(f.cat) || (p.inscrFinMs && Date.now() >= p.inscrFinMs) || (p.inscrDebutMs && Date.now() < p.inscrDebutMs)) { res.status(403).json({ erreur: "ferme" }); return; }
      if (String(p.reglement || "") && d.reglementOk !== true) { res.status(400).json({ erreur: "reglement" }); return; }
      if (String(p.reglement || "")) f.reglementOk = true;
      if (p.image === true) f.imageOk = d.imageOk === true;
      let joueurs = null, code = "";
      const titre3 = String(p.titre || "") + (p.f3 === true ? " 3x3" : "");
      if ((p.ids === true || effectifDe(p)) && !Array.isArray(d.joueurs)) { res.status(400).json({ erreur: "ids" }); return; }
      if (Array.isArray(d.joueurs)) {
        joueurs = trnJoueursLire(d.joueurs, titre3 + " " + f.cat, p, str);
        if (effectifDe(p)) { if (!effectifPlein(joueurs, effectifDe(p)) && !(p.passSerie === true && effectifPlein(joueurs))) { res.status(400).json({ erreur: "effectif" }); return; } f.imageOk = joueurs.every((j) => j.im); }
        if (!effectifDe(p) && joueurs.filter((j) => j.p).length < trnJoueursMinSrv(f.cat, titre3)) { res.status(400).json({ erreur: "joueurs" }); return; }
        if (p.annees === true && !trnAnneesOkSrv(joueurs, f.cat)) { res.status(400).json({ erreur: "annee" }); return; }
        if (p.ids === true && !trnIdsOkSrv(joueurs)) { res.status(400).json({ erreur: "ids" }); return; }
        f.joueurs = joueurs;
        code = /^[A-HJ-NP-Z2-9]{6}$/.test(String(d.code || "")) ? String(d.code) : "";
        if (!code) for (let i = 0; i < 6; i++) code += TRN_ALPHA_SRV[crypto.randomInt(0, TRN_ALPHA_SRV.length)];
        f.code = code;
      }
      const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((x) => x.trim()).filter(Boolean);
      const ipBrute = xff.length ? xff[xff.length - 1] : String(req.ip || "");
      const ipRef = db.collection("presence_essais").doc("trn_" + crypto.createHash("sha256").update("gm-trn-inscr|" + ipBrute).digest("hex").slice(0, 32));
      const maintenant = Date.now(), ipSnap = await ipRef.get(), ipD = ipSnap.exists ? ipSnap.data() : null;
      const nIp = ipD && maintenant - (ipD.depuis || 0) < 3600000 ? (ipD.n || 0) : 0;
      if (nIp >= 20) { res.status(429).json({ erreur: "trop" }); return; }
      const compterIp = () => ipRef.set(nIp === 0 ? { n: 1, depuis: maintenant, expire: new Date(maintenant + 7200000) } : { n: FieldValue.increment(1) }, { merge: true }).catch(() => {});
      const maxC = Number((p.maxCat || {})[f.cat]) || 0;
      const ref = db.collection("trn_inscriptions").doc();
      // Transaction sur un verrou par tournoi (trn_places, serveur seul) : deux envois à la même seconde
      // passent l'un après l'autre, la dernière place ne peut être prise qu'une fois.
      const verrouRef = db.collection("trn_places").doc(f.clubId + "__" + f.eventId);
      // Dans la même transaction : doublon (demandes en attente + équipes acceptées), places, code d'équipe libre.
      const sort = await db.runTransaction(async (tx) => {
        await tx.get(verrouRef);
        const pg = (await tx.get(pageRef)).data() || {};
        const attSnap = await tx.get(db.collection("trn_inscriptions").where("clubId", "==", f.clubId).where("eventId", "==", f.eventId));
        const attente = [];
        attSnap.forEach((x) => attente.push(Object.assign({ id: x.id }, x.data())));
        // Équipes acceptées : la fiche de l'événement garde le téléphone et les prénoms (pas la page publique).
        const ev = (await tx.get(db.collection("clubs").doc(f.clubId).collection("events").doc(f.eventId))).data() || {};
        // Leurs téléphones sont à part (trn_prives) : remis ici pour refuser deux inscriptions du même responsable.
        const priv = ((await tx.get(db.collection("clubs").doc(f.clubId).collection("trn_prives").doc(f.eventId))).data() || {}).q || {};
        const acceptees = [].concat(((ev.trn && ev.trn.equipes) || []).map((q) => (q && priv[q.id] ? Object.assign({}, priv[q.id], q) : q)), pg.equipes || []);
        const d2 = trnDoublon(f, attente, acceptees, !!pg.serie);
        if (d2.deja) return { deja: d2.deja, attente: attente.some((x) => x.id === d2.deja.id && x.attente === true) };
        if (d2.motif) return { erreur: d2.motif === "nom" ? "doublon" : "doublon_" + d2.motif };
        // 3x3 Series : l'effectif accepté à un stop précédent ne change plus.
        const cleSerie = effectifDe(pg) && pg.serieId ? effectifCle(pg.serieId, f.nom, f.cat) : "";
        let dejaPaye = false;
        if (cleSerie) {
          const connus = await tx.get(db.collection("trn_equipes").where("clubId", "==", f.clubId).where("cleSerie", "==", cleSerie));
          const fiches = connus.docs.map((x) => x.data());
          if (effectifChange(joueurs, fiches)) return { erreur: "effectif_fige" };
          dejaPaye = pg.passSerie === true && passConnu(fiches, telNet(f.tel), f.eventId);
        }
        // Seule une équipe déjà connue peut garder un autre effectif que celui demandé à ce stop.
        if (effectifDe(pg) && !dejaPaye && !effectifPlein(joueurs, effectifDe(pg))) return { erreur: "effectif" };
        // Stop d'un 3x3 Series avec liste d'attente : une catégorie complète n'est pas refusée.
        const place = trnPlace(f.cat, pg.equipes, attente, maxC, pg.liste === true && !!pg.serie);
        if (place.complet) return { erreur: "complet" };
        delete f.attente; // la transaction peut être rejouée
        if (place.attente) f.attente = true;
        // Paiement en ligne (réglage du tournoi + clé du club) : pas pour la liste d'attente, rien à payer encore.
        delete f.paie; delete f.paieJusqua; delete f.montant;
        const montant = dejaPaye ? 0 : Math.round(trnPrixSrv(pg, f.cat) * 100);
        const paie = pg.paiementEnLigne === true && montant >= 100 && montant <= 100000 && !place.attente;
        if (paie) {
          if (!(await tx.get(db.collection("helloasso_cles").doc(f.clubId))).exists) return { erreur: "paiement" };
          Object.assign(f, { paie: "attente", montant, paieJusqua: maintenant + HA_DELAI });
        }
        // Un code déjà pris (envoyé par le client) n'écrase jamais la liste d'une autre équipe.
        while (code && (await tx.get(db.collection("trn_equipes").doc(code))).exists) {
          code = "";
          for (let i = 0; i < 6; i++) code += TRN_ALPHA_SRV[crypto.randomInt(0, TRN_ALPHA_SRV.length)];
          f.code = code;
        }
        tx.set(verrouRef, { le: maintenant }, { merge: true });
        tx.set(ref, f);
        if (code) tx.set(db.collection("trn_equipes").doc(code), { clubId: f.clubId, eventId: f.eventId, inscId: ref.id, nom: f.nom, cat: f.cat, joueurs, majLe: maintenant, ...(cleSerie ? { cleSerie } : {}), ...(cleSerie && pg.passSerie === true ? { pass: true, tel: telNet(f.tel) } : {}) });
        return { rang: place.attente || 0, paie, passe: dejaPaye };
      });
      // Même équipe, même responsable, paiement jamais terminé : on rouvre simplement une page de paiement.
      const dj = sort.deja;
      if (dj && dj.paie === "attente" && dj.tel === f.tel && String(dj.email || "").toLowerCase() === f.email.toLowerCase()) {
        await compterIp();
        const url = await haPayer(db.collection("trn_inscriptions").doc(dj.id), dj).catch(() => "");
        if (!url) { res.status(502).json({ erreur: "paiement" }); return; }
        res.json({ ok: true, id: dj.id, code: !!code && dj.code === String(d.code || "") ? dj.code : "", payer: url }); return;
      }
      // Équipe déjà là : son code n'est rendu qu'à l'appareil qui le connaît déjà (renvoi du même formulaire), pas à
      // quelqu'un qui aurait seulement le nom de l'équipe et le téléphone.
      if (sort.deja) { const sien = !!code && sort.deja.code === String(d.code || ""); res.json({ ok: true, id: "", code: sien ? sort.deja.code : "", deja: true, attente: sort.attente ? 1 : 0 }); return; }
      await compterIp(); // chaque essai compte, refusé ou non
      if (sort.erreur) { res.status(409).json({ erreur: sort.erreur }); return; }
      // Paiement en ligne obligatoire : la place est gardée le temps de payer. Si HelloAsso refuse de créer
      // la page de paiement, rien n'est enregistré.
      let payer = "";
      if (sort.paie) {
        try { payer = await haPayer(ref, f); } catch (e) {
          console.error("helloasso creer:", e && e.message);
          await ref.delete().catch(() => {});
          if (code) await db.collection("trn_equipes").doc(code).delete().catch(() => {});
          res.status(502).json({ erreur: "paiement" }); return;
        }
      }
      res.json({ ok: true, id: ref.id, code, attente: sort.rang, payer, passe: !!sort.passe }); return;
    }
    // Retour de HelloAsso : l'état est relu chez HelloAsso, jamais cru d'après l'adresse.
    if (action === "paiement") {
      const id = String(b.id || "");
      if (!/^[A-Za-z0-9]{10,40}$/.test(id)) { res.status(400).json({ erreur: "donnees" }); return; }
      const suivi = await essaisIp(req, "trn_paie", 60);
      if (suivi.trop) { res.status(429).json({ erreur: "trop" }); return; }
      await suivi.compter();
      const ref = db.collection("trn_inscriptions").doc(id), s = await ref.get();
      // Demande absente : déjà acceptée par le club, ou jamais payée et retirée.
      if (!s.exists) { res.json({ ok: true, etat: "absent" }); return; }
      const x = s.data();
      const etat = x.paie === "attente" ? await haSuivre(ref, x).catch(() => "attente") : (x.paie || "");
      res.json({ ok: true, etat, nom: String(x.nom || ""), cat: String(x.cat || "") }); return;
    }
    // Places restantes par catégorie limitée (équipes acceptées + demandes en attente), pour le formulaire.
    // Rappel « ton match dans 10 min » : l'appareil suit une équipe du tournoi. Le jeton (FCM) n'est
    // écrit que par le serveur dans trn_rappels (jamais lisible ni modifiable par un client).
    if (action === "rappel" || action === "rappel_off") {
      const pid = String(b.pid || ""), token = String(b.token || "");
      if (!/^[A-Za-z0-9_-]{3,140}$/.test(pid) || token.length < 20 || token.length > 4096) { res.status(400).json({ erreur: "donnees" }); return; }
      const ref = db.collection("trn_rappels").doc(crypto.createHash("sha256").update(pid + "|" + token).digest("hex").slice(0, 40));
      const suivis = await essaisIp(req, "trn_rappel", 60);
      if (suivis.trop) { res.status(429).json({ erreur: "trop" }); return; }
      if (action === "rappel") await suivis.compter();
      if (action === "rappel_off") { await ref.delete().catch(() => {}); res.json({ ok: true }); return; }
      const ps = await db.collection("trn_pages").doc(pid).get();
      if (!ps.exists) { res.status(404).json({ erreur: "absent" }); return; }
      const p = ps.data(), eq = String(b.eq || "");
      if (!(p.equipes || []).some((q) => q && q.id === eq)) { res.status(400).json({ erreur: "equipe" }); return; }
      const langue = NOTIF_LANGUES.includes(String(b.langue || "")) ? String(b.langue) : "fr";
      await ref.set({ pid, clubId: String(p.clubId || ""), eventId: String(p.eventId || ""), date: String(p.date || "").slice(0, 10), equipeId: eq, token, langue, envoyes: {}, le: Date.now() });
      res.json({ ok: true }); return;
    }
    if (action === "places") {
      const pid = String(b.pid || "");
      if (!/^[A-Za-z0-9_-]{1,140}$/.test(pid)) { res.status(400).json({ erreur: "pid" }); return; }
      const ps = await db.collection("trn_pages").doc(pid).get();
      if (!ps.exists) { res.status(404).json({ erreur: "absent" }); return; }
      const p = ps.data(), max = p.maxCat || {}, restes = {};
      const att = await db.collection("trn_inscriptions").where("clubId", "==", p.clubId).where("eventId", "==", p.eventId).get();
      Object.keys(max).forEach((c) => {
        let nb = (p.equipes || []).filter((q) => q && q.cat === c).length;
        let enListe = 0;
        att.forEach((x) => { if (x.data().cat === c) { nb++; if (x.data().attente === true) enListe++; } });
        restes[c] = enListe ? 0 : Math.max(0, (Number(max[c]) || 0) - nb);
      });
      res.json({ ok: true, restes }); return;
    }
    // Arrivée de l'équipe : le coach confirme sur place (code « Mon équipe »). Seule cette fonction pose
    // presente/presenteLe (les règles refusent au public toute autre écriture sur trn_equipes). Possible seulement si le
    // club a activé la confirmation (trn_pages.arriveeOn), dans les 4 h qui précèdent l'heure limite, jamais après.
    if (action === "arrivee") {
      const code = String(b.code || "");
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) { res.status(400).json({ erreur: "code" }); return; }
      const faux = await essaisIp(req, "trn_code", 30);
      if (faux.trop) { res.status(429).json({ erreur: "trop" }); return; }
      const ref = db.collection("trn_equipes").doc(code), s = await ref.get();
      if (!s.exists) { await faux.compter(); res.status(404).json({ erreur: "absent" }); return; }
      const e = s.data();
      if (e.presente) { res.json({ ok: true, deja: true }); return; }
      const ps = await db.collection("trn_pages").doc(e.clubId + "__" + e.eventId).get();
      const pg = ps.exists ? ps.data() : {};
      const limite = Number(pg.arriveeLimiteMs) || 0, now = Date.now();
      if (pg.arriveeOn !== true || !limite) { res.status(403).json({ erreur: "inactif" }); return; }
      if (now > limite) { res.status(403).json({ erreur: "tard" }); return; }
      if (now < limite - 4 * 3600 * 1000) { res.status(403).json({ erreur: "tot" }); return; }
      await ref.update({ presente: true, presenteLe: now });
      res.json({ ok: true }); return;
    }
    // « Mon équipe » (code à 6 caractères) : lire et modifier ses joueurs tant que le tournoi n'a pas commencé.
    if (action === "equipe" || action === "equipe_maj") {
      const code = String(b.code || "");
      if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) { res.status(400).json({ erreur: "code" }); return; }
      const faux = await essaisIp(req, "trn_code", 30);
      if (faux.trop) { res.status(429).json({ erreur: "trop" }); return; }
      const ref = db.collection("trn_equipes").doc(code), s = await ref.get();
      if (!s.exists) { await faux.compter(); res.status(404).json({ erreur: "absent" }); return; }
      const e = s.data();
      let pg = {};
      try { const ps = await db.collection("trn_pages").doc(e.clubId + "__" + e.eventId).get(); if (ps.exists) pg = ps.data(); } catch (x) { /* page facultative */ }
      const titre = String(pg.titre || "") + (pg.f3 === true ? " 3x3" : ""), annees = pg.annees === true, ids = pg.ids === true, verrouMs = Number(pg.verrouMs) || 0;
      if (action === "equipe") { res.json({ ok: true, equipe: { clubId: e.clubId, eventId: e.eventId, equipeId: e.equipeId || "", nom: e.nom, cat: e.cat, joueurs: e.joueurs || [], verrou: !!e.verrou, titre, annees, ids, verrouMs, effectif: effectifDe(pg), pageLue: true, presente: !!e.presente, arriveeOn: pg.arriveeOn === true, arriveeLimiteMs: Number(pg.arriveeLimiteMs) || 0 } }); return; }
      if (e.verrou || (verrouMs && Date.now() >= verrouMs)) { res.status(403).json({ erreur: "verrou" }); return; }
      const str = (v, n) => String(v == null ? "" : v).trim().slice(0, n);
      const eff = effectifDe(pg) > 0, taille = effectifPlein(e.joueurs, 4) ? 4 : effectifDe(pg);
      // 7 joueurs définitifs : une fois l'effectif complet, seul le club organisateur peut encore le corriger.
      if (eff && effectifComplet(e.joueurs)) { res.status(403).json({ erreur: "effectif_fige" }); return; }
      const joueurs = trnJoueursLire(b.joueurs, titre + " " + e.cat, pg, str);
      if (eff && !effectifPlein(joueurs, taille)) { res.status(400).json({ erreur: "effectif" }); return; }
      if (joueurs.filter((j) => j.p).length < trnJoueursMinSrv(e.cat, titre)) { res.status(400).json({ erreur: "joueurs" }); return; }
      if (annees && !trnAnneesOkSrv(joueurs, e.cat)) { res.status(400).json({ erreur: "annee" }); return; }
      if (ids && !trnIdsOkSrv(joueurs)) { res.status(400).json({ erreur: "ids" }); return; }
      const cleSerie = eff && pg.serieId ? effectifCle(pg.serieId, e.nom, e.cat) : "";
      if (cleSerie) {
        const connus = await db.collection("trn_equipes").where("clubId", "==", e.clubId).where("cleSerie", "==", cleSerie).get();
        if (effectifChange(joueurs, connus.docs.map((x) => x.data()))) { res.status(409).json({ erreur: "effectif_fige" }); return; }
      }
      await ref.update({ joueurs, majLe: Date.now(), ...(cleSerie ? { cleSerie } : {}) });
      res.json({ ok: true }); return;
    }
    res.status(400).json({ erreur: "action" });
  } catch (e) {
    console.error("trnPublic:", e && e.message);
    res.status(500).json({ erreur: "serveur" });
  }
});

/* ===== Jours d'une inscription à un stage, changés par la famille =====
   Sans compte : le code du billet (avec ses 4 lettres) est la clé. Une seule modification par billet, même après la clôture
   des inscriptions, jusqu'à la fin du stage. Le club, lui, change les jours comme il veut (js/14b-jours.js).
   Actions : etat (jours, montant, déjà modifié ?), modifier. Codes faux comptés par appareil (fil_essais). */
const { changerJours } = require("./evt-jours");
exports.evtJours = onRequest({ cors: ["https://generalmanagerapp.fr", "https://www.generalmanagerapp.fr"], memory: "256MiB" }, async (req, res) => {
  res.set("Cache-Control", "no-store");
  if (req.method !== "POST") { res.status(405).json({ erreur: "methode" }); return; }
  const b = (req.body && typeof req.body === "object") ? req.body : {};
  const pid = String(b.pid || ""), code = String(b.code || "").toUpperCase(), action = String(b.action || "");
  const i = pid.indexOf("__"), clubId = i > 0 ? pid.slice(0, i) : "", eventId = i > 0 ? pid.slice(i + 2) : "";
  if (!["etat", "modifier"].includes(action) || !/^[A-Za-z0-9_-]{2,60}$/.test(clubId) || !/^[A-Za-z0-9_-]{1,40}$/.test(eventId)
    || !/^(STG|TRN|SOI|EVT)-[0-9]{5}-[A-HJ-NP-Z2-9]{4}$/.test(code)) { res.status(400).json({ erreur: "lien" }); return; }
  const xff = String(req.headers["x-forwarded-for"] || "").split(",").map((x) => x.trim()).filter(Boolean);
  const ipBrute = xff.length ? xff[xff.length - 1] : String(req.ip || "");
  const ipRef = db.collection("fil_essais").doc("jours_" + crypto.createHash("sha256").update("gm-jours|" + ipBrute).digest("hex").slice(0, 32));
  try {
    const maintenant = Date.now(), ipS = await ipRef.get(), ipD = ipS.exists ? ipS.data() : null;
    const n = ipD && maintenant - (ipD.depuis || 0) < FIL_ESSAIS_FENETRE ? (ipD.n || 0) : 0;
    if (n >= FIL_ESSAIS_MAX_IP) { res.status(429).json({ erreur: "trop" }); return; }
    const pageRef = db.collection("evt_pages").doc(pid), bRef = db.collection("clubs").doc(clubId).collection("evt_inscrits").doc(code);
    const vue = (x) => ({ ok: true, jours: x.jours || [], montant: Number(x.montant) || 0, tarifIdx: Number(x.tarifIdx) || 0, modifie: !!x.joursModifLe, annule: x.statut === "annule" });
    const r = await db.runTransaction(async (t) => {
      const [bs, ps, cs] = await Promise.all([t.get(bRef), t.get(pageRef), t.get(db.collection("clubs").doc(clubId))]);
      if (!bs.exists || !ps.exists || String(bs.get("eventId")) !== eventId) return { erreur: "billet", faux: true };
      if (!cs.exists || STATUTS_FERMES.includes(cs.get("status"))) return { erreur: "ferme" };
      if (action === "etat") return vue(bs.data());
      const auj = new Date().toLocaleDateString("fr-CA", { timeZone: "Europe/Paris" });
      const c = changerJours({ insc: bs.data(), page: ps.data(), jours: Array.isArray(b.jours) ? b.jours.map(String) : null, auj });
      if (c.erreur) return c;
      t.update(bRef, Object.assign({}, c.insc, { joursModifLe: maintenant }));
      t.update(pageRef, { nbJ: c.nbJ });
      return Object.assign(vue(Object.assign({}, bs.data(), c.insc)), { modifie: true });
    });
    if (r.faux) await ipRef.set(n === 0 ? { n: 1, depuis: maintenant, expire: new Date(maintenant + 2 * FIL_ESSAIS_FENETRE) } : { n: FieldValue.increment(1) }, { merge: true }).catch(() => {});
    if (r.erreur) { res.status(r.erreur === "billet" ? 403 : 409).json({ erreur: r.erreur, jour: r.jour || "" }); return; }
    // Liste des bénévoles à l'entrée (figée dans leur code) : mise à jour aussi.
    if (action === "modifier") {
      const es = await db.collection("evt_entrees").where("clubId", "==", clubId).where("eventId", "==", eventId).get().catch(() => null);
      if (es) for (const d of es.docs) await d.ref.update({ liste: (d.get("liste") || []).map((x) => (x.c === code ? Object.assign({}, x, { j: r.jours, m: r.montant }) : x)) }).catch(() => {});
    }
    res.json(r);
  } catch (e) {
    console.error("evtJours", e && e.message);
    res.status(500).json({ erreur: "serveur" });
  }
});

/* ===== Parrainage entre clubs =====
   Un club donne son code (parrain_codes/{CODE}) ; le nouveau club le tape dans la demande d'essai :
   45 jours d'essai au lieu de 30, et la Plateforme pose clubs/{filleul}.parrainePar = club parrain.
   Ici, sur toute écriture d'une fiche club :
   - lien posé : le filleul apparaît chez le parrain (clubs/{parrain}.filleuls.{id}, état « essai ») ;
   - lien retiré (annulé dans la Plateforme) : il disparaît, tant que le mois n'a pas été donné ;
   - premier passage du filleul en Standard ou Premium : 1 mois offert au parrain (aboEcheance
     repoussée d'un mois ; s'il n'a pas encore d'échéance, le mois attend dans parrainMoisAttente
     et part dès qu'il en a une), filleul marqué parrainRecompense, super admin prévenu.
   Jamais écrit par les clubs eux-mêmes (liste blanche du dirigeant dans les règles). */
const parrPayant = (p) => p === "standard" || p === "premium";
function parrAjouterMois(ts, n) {
  const d = ts && typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  const r = new Date(d.getTime()); r.setMonth(r.getMonth() + n);
  return Timestamp.fromDate(r);
}
// Copie « noms et présences » de chaque billet, pour les coachs (js/14o) : la fiche complète
// (contacts, argent) n'est lisible que du dirigeant.
exports.onPresenceEvt = onDocumentWritten("clubs/{clubId}/evt_inscrits/{code}", async (event) => {
  const apres = event.data && event.data.after;
  const d = presenceDe(apres && apres.exists ? apres.data() : null);
  const ref = db.collection("clubs").doc(event.params.clubId).collection("evt_presences").doc(event.params.code);
  if (d) await ref.set(d);
  else await ref.delete();
});
// Allergies et urgence, à part, pour le responsable de l'événement (le dossier reste au dirigeant).
exports.onSanteEvt = onDocumentWritten("clubs/{clubId}/evt_dossiers/{code}", async (event) => {
  const apres = event.data && event.data.after;
  const d = santeDe(apres && apres.exists ? apres.data() : null);
  const ref = db.collection("clubs").doc(event.params.clubId).collection("evt_sante").doc(event.params.code);
  if (d) await ref.set(d);
  else await ref.delete();
});
// Billets et dossiers créés avant ces copies : le serveur les complète une fois, sans attendre qu'un dirigeant
// ouvre l'appli (sinon le coach ne voit personne : ni entrées, ni évaluations).
exports.presencesRattrapage = onSchedule({ schedule: "every 5 minutes", timeZone: "Europe/Paris", memory: "256MiB", maxInstances: 1, timeoutSeconds: 540 }, async () => {
  const fait = db.collection("maintenance").doc("presences_v1");
  if ((await fait.get()).exists) return;
  let n = 0;
  for (const club of await db.collection("clubs").listDocuments()) {
    for (const [source, copie, de] of [["evt_inscrits", "evt_presences", presenceDe], ["evt_dossiers", "evt_sante", santeDe]]) {
      for (const doc of (await club.collection(source).get()).docs) {
        const d = de(doc.data());
        if (d) { await club.collection(copie).doc(doc.id).set(d); n++; }
      }
    }
  }
  await fait.set({ le: new Date(), copies: n });
  console.log("presencesRattrapage", n);
});

exports.onClubParrainage = onDocumentWritten("clubs/{clubId}", async (event) => {
  const id = event.params.clubId;
  const av = event.data.before.exists ? event.data.before.data() : null;
  const ap = event.data.after.exists ? event.data.after.data() : null;
  if (!ap) return;
  const maintenant = Date.now();
  try {
    // Mois en attente chez un parrain qui a maintenant une échéance payante.
    if (ap.aboEcheance && parrPayant(ap.plan) && (ap.parrainMoisAttente || 0) > 0) {
      await db.collection("clubs").doc(id).update({ aboEcheance: parrAjouterMois(ap.aboEcheance, ap.parrainMoisAttente), parrainMoisAttente: 0 });
    }
    const pAv = av && av.parrainePar ? String(av.parrainePar) : "", pAp = ap.parrainePar ? String(ap.parrainePar) : "";
    if (pAv && pAv !== pAp && !(av && av.parrainRecompense)) {
      await db.collection("clubs").doc(pAv).update({ ["filleuls." + id]: FieldValue.delete() }).catch(() => {});
    }
    if (!pAp || pAp === id) return;
    if (pAp !== pAv) {
      await db.collection("clubs").doc(pAp).update({ ["filleuls." + id]: { nom: String(ap.name || "").slice(0, 80), depuis: maintenant, etat: "essai" } }).catch(() => {});
    }
    if (parrPayant(ap.plan) && !parrPayant(av && av.plan) && !ap.parrainRecompense) {
      const parRef = db.collection("clubs").doc(pAp), filRef = db.collection("clubs").doc(id);
      const nomParrain = await db.runTransaction(async (t) => {
        const [ps, fs] = await Promise.all([t.get(parRef), t.get(filRef)]);
        if (!ps.exists || !fs.exists || fs.data().parrainRecompense) return null;
        const p = ps.data(), maj = { parrainMois: FieldValue.increment(1), ["filleuls." + id]: { nom: String(ap.name || "").slice(0, 80), depuis: (p.filleuls && p.filleuls[id] && p.filleuls[id].depuis) || maintenant, etat: "abonne", abonneLe: maintenant } };
        if (p.aboEcheance && parrPayant(p.plan)) maj.aboEcheance = parrAjouterMois(p.aboEcheance, 1);
        else maj.parrainMoisAttente = FieldValue.increment(1);
        t.update(parRef, maj);
        t.update(filRef, { parrainRecompense: true, parrainRecompenseLe: maintenant });
        return String(p.name || pAp);
      });
      if (nomParrain) {
        await alerteSuperAdmin("Parrainage : 1 mois offert", nomParrain + " gagne 1 mois : " + String(ap.name || id) + " vient de s'abonner.").catch(() => {});
        // Les dirigeants du club parrain sont prévenus aussi (dans leur langue).
        const nomFilleul = String(ap.name || "").slice(0, 60);
        const dirs = await db.collection("users").where("clubId", "==", pAp).where("roles", "array-contains", "dirigeant").get().catch(() => null);
        if (dirs) for (const dd of dirs.docs) {
          await notifierCompte(pAp, dd.id, (l) => ({ titre: tn(l, "Parrainage : 1 mois offert"), corps: nomFilleul + " " + tn(l, "vient de s'abonner : vous gagnez 1 mois offert sur votre abonnement.") }), (dd.data() || {}).langue).catch(() => {});
        }
      }
    }
  } catch (e) {
    console.error("onClubParrainage:", id, e && e.message);
  }
});

// Canaux d'avant cette règle, et rattrapage d'un déclencheur manqué.
exports.canauxNuit = onSchedule({ schedule: "every day 04:15", timeZone: "Europe/Paris", timeoutSeconds: 300 }, async () => {
  const clubs = await db.collection("clubs").get();
  for (const c of clubs.docs) {
    const l = await c.ref.collection("channels").get();
    for (const d of l.docs) await canalRanger(d.ref, c.id, d.data()).catch(() => {});
    // Code de la caisse resté dans le stock (lisible sans connexion) et code du dernier billet resté sur une page
    // publique : effacés (avant la 2.18.1, ils y étaient écrits).
    const inv = await c.ref.collection("inventaire").where("categorie", "==", "buvette").get();
    for (const d of inv.docs) if (d.get("viaCode") !== undefined) await d.ref.update({ viaCode: FieldValue.delete() }).catch(() => {});
    const pages = await db.collection("evt_pages").where("clubId", "==", c.id).get();
    for (const d of pages.docs) if (d.get("dernier") !== undefined) await d.ref.update({ dernier: FieldValue.delete() }).catch(() => {});
    for (const d of l.docs) {
      if (!d.id.startsWith("evt_")) continue;
      const ms = await d.ref.collection("messages").where("ext", "==", true).get();
      for (const m of ms.docs) if (/-/.test(String(m.get("extCode") || ""))) await m.ref.update({ extCode: filQui(m.get("extCode")) }).catch(() => {});
    }
    // Motifs d'absence restés dans les réponses (lues par tout le club) : mis à part.
    const ch = await c.ref.collection("checkins").get();
    for (const d of ch.docs) {
      const m = d.get("motif"); if (m === undefined) continue;
      if (m && d.get("playerId") != null && d.get("eventId") != null) await c.ref.collection("absences_motifs").doc(String(d.get("eventId")) + "_" + String(d.get("playerId"))).set({ eventId: String(d.get("eventId")), playerId: String(d.get("playerId")), motif: String(m).slice(0, 200), ts: d.get("ts") || FieldValue.serverTimestamp() }).catch(() => {});
      await d.ref.update({ motif: FieldValue.delete() }).catch(() => {});
    }
    // Numéro de l'auteur resté dans les messages (lus par les familles) : effacé, le compte (senderUid) suffit.
    for (const d of l.docs) {
      const ms = await d.ref.collection("messages").where("senderPhone", ">", "").limit(400).get();
      for (const m of ms.docs) await m.ref.update({ senderPhone: FieldValue.delete() }).catch(() => {});
    }
    // Noms restés dans les réservations d'un indépendant (tous ses clients les lisent pour compter les places).
    if (c.get("type") === "independant") {
      const rs = await c.ref.collection("indep_resas").where("nom", ">", "").limit(400).get();
      for (const d of rs.docs) await d.ref.update({ nom: FieldValue.delete() }).catch(() => {});
    }
    // Listes d'entrée des bénévoles : effacées 30 jours après leur expiration.
    const en = await db.collection("evt_entrees").where("clubId", "==", c.id).get();
    for (const d of en.docs) { const x = d.get("expiresAt"); if (x && x.toMillis && Date.now() - x.toMillis() > 30 * 86400000) await d.ref.delete().catch(() => {}); }
    // Contacts d'équipes d'un tournoi supprimé depuis longtemps : effacés 30 jours après leur dernière modification.
    const pr = await c.ref.collection("trn_prives").get();
    for (const d of pr.docs) if (Date.now() - d.updateTime.toMillis() > 30 * 86400000 && !(await c.ref.collection("events").doc(d.id).get()).exists) await d.ref.delete().catch(() => {});
  }
});

// Club supprimé (Plateforme, après double confirmation) : rien ne reste, même dans une collection que la purge de l'appli
// ne connaît pas (papiers scannés, signatures, corbeille, assemblées générales…).
const COLLECTIONS_DE_CLUB = ["club_invites", "support_grants", "inscription_codes", "buvette_codes", "evt_pages", "evt_entrees", "trn_pages", "trn_matchs", "trn_inscriptions",
  "trn_live", "trn_equipes", "trn_rappels", "plateau_pages", "plateau_inscriptions", "indep_liens", "ben_pass", "ag_pages", "ag_codes", "ag_presences", "ag_votes", "trn_pins", "liens_courts", "parrain_codes"];
exports.onClubSupprime = onDocumentDeleted({ document: "clubs/{clubId}", timeoutSeconds: 540, memory: "512MiB" }, async (event) => {
  const id = event.params.clubId;
  if (!id || id === CLUB_ORIGINE || (await db.collection("clubs").doc(id).get()).exists) return;
  await db.recursiveDelete(db.collection("clubs").doc(id));
  for (const col of COLLECTIONS_DE_CLUB) {
    for (let k = 0; k < 50; k++) {
      const s = await db.collection(col).where("clubId", "==", id).limit(300).get();
      if (s.empty) break;
      const b = db.batch(); s.docs.forEach((d) => b.delete(d.ref)); await b.commit();
    }
  }
  await db.collection("helloasso_cles").doc(id).delete().catch(() => {});
  console.log("onClubSupprime", id);
});

// ── Messages programmés ──────────────────────────────────────────
// Une fiche par message à envoyer dans la collection `messages_programmes` (fermée aux appareils), pour ne
// parcourir que ce qui est dû. À l'heure dite : droits revérifiés, message créé, programmation effacée.
async function programmeIndex(event, coll) {
  const { clubId, convId, id } = event.params;
  const ref = db.collection("messages_programmes").doc([clubId, coll, convId, id].join("__"));
  const d = event.data && event.data.after && event.data.after.exists ? event.data.after.data() : null;
  if (!d || d.refus || !d.envoiAt) return ref.delete();
  return ref.set({ clubId, coll, convId, id, envoiAt: d.envoiAt });
}
exports.onProgrammeCanal = onDocumentWritten("clubs/{clubId}/channels/{convId}/programmes/{id}", (e) => programmeIndex(e, "channels"));
exports.onProgrammeDm = onDocumentWritten("clubs/{clubId}/dms/{convId}/programmes/{id}", (e) => programmeIndex(e, "dms"));

async function programmeEnvoyer({ clubId, coll, convId, id }) {
  const club = db.collection("clubs").doc(clubId), convRef = club.collection(coll).doc(convId);
  const progRef = convRef.collection("programmes").doc(id);
  const texte = await db.runTransaction(async (tx) => {
    const p = await tx.get(progRef);
    if (!p.exists || p.get("refus") || p.get("envoiAt").toMillis() > Date.now()) return null;
    const d = p.data(), uid = String(d.senderUid || "");
    let u = await tx.get(db.collection("users").doc(uid));
    if (!u.exists || u.get("clubId") !== clubId) u = await tx.get(db.collection("users").doc(uid + "__" + clubId));
    const conv = await tx.get(convRef), fiche = await tx.get(club);
    let equipe = null;
    if (coll === "channels" && conv.exists) equipe = await tx.get(club.collection("teams").doc(String(conv.get("teamId") || convId)));
    const ok = peutEncoreEcrire({ coll, convId, uid, compte: u.exists && u.get("clubId") === clubId ? u.data() : null,
      club: fiche.data() || {}, conv: conv.exists ? conv.data() : null, equipe: equipe && equipe.exists ? equipe.data() : null,
      equipeExiste: !!(equipe && equipe.exists && equipe.id === convId), maintenant: Date.now() });
    if (!ok) { tx.update(progRef, { refus: true }); return null; }
    const msg = { text: d.text, pseudo: d.pseudo || "", senderUid: uid, badge: d.badge || null,
      ts: FieldValue.serverTimestamp(), likeUsers: [], heartUsers: [] };
    if (d.replyTo) msg.replyTo = d.replyTo;
    tx.create(convRef.collection("messages").doc("prog_" + id), msg);
    tx.delete(progRef);
    return d.text;
  });
  if (texte && coll === "dms") await convRef.set({ lastMsg: String(texte).slice(0, 80), lastTs: FieldValue.serverTimestamp() }, { merge: true });
}

exports.messagesProgrammes = onSchedule({ schedule: "every 1 minutes", timeZone: "Europe/Paris", memory: "256MiB", maxInstances: 1 }, async () => {
  const dus = await db.collection("messages_programmes").where("envoiAt", "<=", new Date()).limit(100).get();
  for (const d of dus.docs) {
    try {
      await programmeEnvoyer(d.data());
      // Fiche restée sans message derrière (conversation effacée…) : rangée. Une nouvelle heure l'aura réécrite.
      const reste = await d.ref.get();
      if (reste.exists && reste.get("envoiAt").toMillis() <= Date.now()) await d.ref.delete();
    } catch (e) { console.error("messagesProgrammes", d.id, e && e.message); }
  }
});

// Le club rappelle les cotisations impayées : chaque famille concernée reçoit une notification.
// Le résultat (envoyés, familles sans notification) est écrit sur la demande pour le club.
const { rappelTexte } = require("./rappels");
exports.onRappelClub = onDocumentCreated("clubs/{clubId}/rappels/{id}", async (event) => {
  const r = event.data && event.data.data();
  if (!r || r.type !== "cotisation" || !Array.isArray(r.items)) return;
  const clubId = event.params.clubId, club = db.collection("clubs").doc(clubId);
  const users = db.collection("users").where("clubId", "==", clubId);
  const familles = new Map(), sans = [];
  for (const it of r.items.slice(0, 200)) {
    const pid = String((it && it.playerId) || ""); if (!pid) continue;
    const comptes = new Map();
    (await users.where("linkedPlayerIds", "array-contains", pid).get()).docs.forEach((d) => comptes.set(uidDe(d), d));
    const tels = (await club.collection("rattachements").where("playerIds", "array-contains", pid).get()).docs;
    for (const t of tels) (await users.where("phone", "==", t.id).get()).docs.forEach((d) => comptes.set(uidDe(d), d));
    let joignable = false;
    for (const [uid, d] of comptes) {
      const sub = await club.collection("push_subscriptions").doc(uid).get();
      if (!entreesDe(sub).length) continue;
      joignable = true;
      const f = familles.get(uid) || { lignes: [], langue: d.data().langue };
      f.lignes.push(it); familles.set(uid, f);
    }
    if (!joignable) sans.push(String(it.prenom || "").slice(0, 30));
  }
  for (const [uid, f] of familles) await notifierCompte(clubId, uid, (l) => rappelTexte(l, f.lignes, r.comment), f.langue);
  await event.data.ref.update({ envoyes: familles.size, sans }).catch(() => {});
});

// Signalement d'un message : le serveur recopie le texte et l'auteur depuis le vrai message (jamais depuis
// l'envoi du membre), jette le signalement si la personne n'a pas pu voir le message, et prévient le dirigeant.
exports.onSignalement = onDocumentCreated("clubs/{clubId}/signalements/{id}", async (event) => {
  const s = event.data && event.data.data();
  if (!s) return;
  const clubId = event.params.clubId, club = db.collection("clubs").doc(clubId);
  const id = (v) => String(v || "").replace(/\//g, "_") || "_";
  const conv = club.collection(s.prive ? "dms" : "channels").doc(id(s.convId));
  const [c, m, par] = await Promise.all([conv.get(), conv.collection("messages").doc(id(s.msgId)).get(), db.collection("users").doc(s.par).get()]);
  if (!m.exists || (s.prive && !((c.get("memberUids") || []).includes(s.par)))) return event.data.ref.delete();
  const texte = String(m.get("text") || m.get("question") || m.get("fileName") || "[média]").slice(0, 500);
  const u = par.exists ? par.data() : {};
  let auteur = String(m.get("pseudo") || "");
  if (m.get("senderUid")) {
    const a = await db.collection("users").doc(m.get("senderUid")).get();
    const nom = a.exists ? [a.get("prenom"), a.get("nom")].filter(Boolean).join(" ") : "";
    if (nom && nom !== auteur) auteur = auteur ? auteur + " (" + nom + ")" : nom;
  }
  await event.data.ref.update({
    texte, auteur: auteur.slice(0, 80), canal: s.prive ? "Message privé" : String(c.get("name") || "").slice(0, 60),
    parNom: String([u.prenom, u.nom].filter(Boolean).join(" ") || u.pseudo || u.email || "").slice(0, 80)
  });
  const dirs = await db.collection("users").where("clubId", "==", clubId).where("roles", "array-contains", "dirigeant").get();
  for (const d of dirs.docs) await notifierCompte(clubId, uidDe(d), (l) => ({ titre: tn(l, "Message signalé"), corps: tn(l, "Ouvrez Communauté pour le voir.") }), d.get("langue"));
});
