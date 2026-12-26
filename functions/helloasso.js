// Paiement en ligne HelloAsso (API Checkout), avec la clé API de chaque club.
// La clé ne sort jamais du serveur ; un paiement n'est retenu qu'après relecture chez HelloAsso
// (jamais sur la foi de l'adresse de retour). Sans dépendance : testé dans tests/metier/helloasso.test.js.
"use strict";

const BASES = { reel: "https://api.helloasso.com", test: "https://api.helloasso-sandbox.com" };
const base = (cle) => (cle && cle.test === true ? BASES.test : BASES.reel);

// Saisie du dirigeant : refuse tout ce qui n'a pas la forme attendue (le nom sert dans une adresse).
function cleNette(x) {
  const o = x && typeof x === "object" ? x : {};
  const txt = (v) => String(v == null ? "" : v).trim();
  // Le dirigeant peut coller l'adresse de sa page HelloAsso au lieu du seul nom court.
  let slug = txt(o.slug).toLowerCase();
  const m = slug.match(/helloasso(?:-sandbox)?\.com\/associations\/([a-z0-9-]+)/);
  if (m) slug = m[1];
  const id = txt(o.id), secret = txt(o.secret);
  if (!/^[a-z0-9-]{1,100}$/.test(slug) || !/^[\x21-\x7e]{8,200}$/.test(id) || !/^[\x21-\x7e]{8,200}$/.test(secret)) return null;
  return { slug, id, secret, test: o.test === true };
}

async function jeton(cle, f) {
  const r = await f(base(cle) + "/oauth2/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: cle.id, client_secret: cle.secret }).toString(),
  });
  const j = r.ok ? await r.json() : null;
  if (!j || !j.access_token) throw new Error("helloasso_cle");
  return j.access_token;
}

const adresse = (cle) => base(cle) + "/v5/organizations/" + encodeURIComponent(cle.slug) + "/checkout-intents";

// Crée la page de paiement. o = { montant (centimes), nom, retour, abandon, meta, email }.
async function creer(cle, o, f) {
  const t = await jeton(cle, f);
  const corps = {
    totalAmount: o.montant, initialAmount: o.montant, itemName: String(o.nom).slice(0, 250),
    backUrl: o.abandon, errorUrl: o.abandon, returnUrl: o.retour, containsDonation: false, metadata: o.meta,
  };
  if (o.email) corps.payer = { email: o.email };
  const r = await f(adresse(cle), { method: "POST", headers: { Authorization: "Bearer " + t, "Content-Type": "application/json" }, body: JSON.stringify(corps) });
  const j = r.ok ? await r.json() : null;
  if (!j || !j.id || !/^https:\/\/([a-z0-9-]+\.)*helloasso(-sandbox)?\.com\//i.test(String(j.redirectUrl || ""))) throw new Error("helloasso_paiement");
  return { id: String(j.id), url: String(j.redirectUrl) };
}

// Payé : la commande rattachée porte des paiements « Authorized » couvrant le montant, pour CETTE inscription.
function commandePayee(intent, montant, inscId) {
  const o = intent && intent.order;
  if (!o || !intent.metadata || String(intent.metadata.insc || "") !== String(inscId)) return false;
  const total = (Array.isArray(o.payments) ? o.payments : []).reduce((s, p) => s + (p && p.state === "Authorized" ? Number(p.amount) || 0 : 0), 0);
  return montant > 0 && total >= montant;
}

// Relit chaque page de paiement ouverte pour cette inscription. Rend le numéro de commande, ou "".
// Lève une erreur si HelloAsso ne répond pas : on ne conclut alors jamais « pas payé ».
async function verifier(cle, intents, montant, inscId, f) {
  if (!intents || !intents.length) return "";
  const t = await jeton(cle, f);
  let panne = false;
  for (const id of intents) {
    const r = await f(adresse(cle) + "/" + encodeURIComponent(id), { headers: { Authorization: "Bearer " + t } });
    if (!r.ok) { if (r.status !== 404) panne = true; continue; }
    const j = await r.json();
    if (commandePayee(j, montant, inscId)) return String(j.order.id || id);
  }
  if (panne) throw new Error("helloasso_injoignable");
  return "";
}

module.exports = { cleNette, creer, verifier, commandePayee, jeton };
