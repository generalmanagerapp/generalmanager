// Rappel de cotisation envoyé par le club : texte de la notification (calcul pur, testé dans tests/metier/rappel-cotisation.test.js).
const net = (t, n) => String(t || "").replace(/[<>\n\r]/g, " ").trim().slice(0, n);
const euros = (v) => (Math.round((Number(v) || 0) * 100) / 100).toFixed(2).replace(".00", "").replace(".", ",") + " €";
const TPL = {
  fr: { t: "Cotisation à régler", c: (p, m) => `${p} : il reste ${m} à régler.` },
  en: { t: "Membership fee due", c: (p, m) => `${p}: ${m} still to pay.` },
  ar: { t: "اشتراك مستحق", c: (p, m) => `${p}: يتبقى ${m} للدفع.` },
  es: { t: "Cuota pendiente", c: (p, m) => `${p}: quedan ${m} por pagar.` },
  it: { t: "Quota da pagare", c: (p, m) => `${p}: restano ${m} da pagare.` },
  de: { t: "Beitrag offen", c: (p, m) => `${p}: noch ${m} zu zahlen.` }
};
// lignes : [{prenom, reste}] d'une même famille ; comment : « comment payer » écrit par le club (jamais traduit).
function rappelTexte(lang, lignes, comment) {
  const t = TPL[lang] || TPL.fr;
  const corps = lignes.map((x) => t.c(net(x.prenom, 30), euros(x.reste))).join(" ");
  const c = net(comment, 120);
  return { titre: t.t, corps: c ? corps + " " + c : corps };
}
module.exports = { rappelTexte };
