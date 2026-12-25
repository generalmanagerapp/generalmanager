// Indisponibilités des coachs (js/12c-indispos.js) : quels jours une indisponibilité couvre, et quelles séances elle touche.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

function app(indispos, teams, roles = ["dirigeant"]) {
  return charger(["js/12c-indispos.js"], {
    authEsc: (x) => x, getTeams: () => teams, getIndispos: () => indispos,
    window: { ASMB_USER: { uid: "u1", roles }, CURRENT_CLUB_ID: "A" },
    eqproNorm: (s) => String(s || "").toLowerCase().trim(),
    getCurrentSeason: () => "2026-2027",
  });
}
const ind = (o = {}) => ({ id: "i1", uid: "c1", nom: "Sam B.", debut: "2026-12-10", fin: "2026-12-12", jours: [], eq: ["t1"], ...o });

describe("Indisponibilités : jours couverts", () => {
  it("période : du début à la fin inclus", () => {
    const c = app([], []);
    assert.equal(c.indispCouvre(ind(), "2026-12-09"), false);
    assert.equal(c.indispCouvre(ind(), "2026-12-10"), true);
    assert.equal(c.indispCouvre(ind(), "2026-12-12"), true);
    assert.equal(c.indispCouvre(ind(), "2026-12-13"), false);
  });
  it("chaque semaine : seulement les jours choisis (0 = lundi) dans la période", () => {
    const c = app([], []);
    const mardis = ind({ debut: "2026-12-01", fin: "2027-06-30", jours: [1] });
    assert.equal(c.indispCouvre(mardis, "2026-12-08"), true);   // mardi
    assert.equal(c.indispCouvre(mardis, "2026-12-09"), false);  // mercredi
    assert.equal(c.indispCouvre(mardis, "2027-07-06"), false);  // après la fin
  });
  it("libellés lisibles", () => {
    const c = app([], []);
    assert.match(c.indispLibelle(ind({ debut: "2026-12-10", fin: "2026-12-10" })), /^Le /);
    assert.match(c.indispLibelle(ind({ jours: [1, 3] })), /Chaque mar\., jeu\./);
  });
});

describe("Indisponibilités : séances touchées", () => {
  const teams = [{ id: "t1", name: "U13 Féminin" }, { id: "t2", name: "U15" }];
  it("signale le coach de l'équipe du rendez-vous, pas celui d'une autre équipe", () => {
    const liste = [ind(), ind({ id: "i2", uid: "c2", nom: "Léa D.", eq: ["t2"] })];
    const c = app(liste, teams);
    const ev = { id: "e1", date: "2026-12-11", equipe: "U13 Féminin" };
    assert.equal(c.indispAbsentsEvenement(ev, liste, teams).map((x) => x.nom).join(","), "Sam B.");
  });
  it("rien si le jour n'est pas couvert, si l'événement est annulé ou l'équipe inconnue", () => {
    const liste = [ind()];
    const c = app(liste, teams);
    assert.equal(c.indispAbsentsEvenement({ date: "2026-12-20", equipe: "U13 Féminin" }, liste, teams).length, 0);
    assert.equal(c.indispAbsentsEvenement({ date: "2026-12-11", equipe: "U13 Féminin", cancelled: true }, liste, teams).length, 0);
    assert.equal(c.indispAbsentsEvenement({ date: "2026-12-11", equipe: "Autre" }, liste, teams).length, 0);
  });
  it("un parent ne voit aucun badge", () => {
    const c = app([ind()], teams, ["parent"]);
    assert.equal(c.indispBadge({ date: "2026-12-11", equipe: "U13 Féminin" }), "");
  });
});

describe("Indisponibilités : noms globaux", () => {
  it("aucun nom global de js/12c-indispos.js n'existe déjà dans un autre fichier (un doublon écrasait indEcouter en 1.43.0)", async () => {
    const { readFileSync, readdirSync } = await import("node:fs");
    const racine = new URL("../../js/", import.meta.url);
    const src = readFileSync(new URL("12c-indispos.js", racine), "utf8");
    const noms = [...src.matchAll(/^(?:function|var) ([A-Za-z_$][\w$]*)/gm)].map((m) => m[1]);
    for (const m of src.matchAll(/^var [^;\n]*?,\s*([A-Za-z_$][\w$]*)\s*=/gm)) noms.push(m[1]);
    const autres = readdirSync(racine).filter((f) => f.endsWith(".js") && f !== "12c-indispos.js");
    for (const f of autres) {
      const t = readFileSync(new URL(f, racine), "utf8");
      for (const n of noms) assert.ok(!new RegExp("^(?:function|var|let|const) " + n.replace(/\$/g, "\\$") + "\\b", "m").test(t), n + " est aussi défini dans " + f);
    }
  });
});

describe("Indisponibilités : créneaux horaires et calendrier", () => {
  const teams = [{ id: "t1", name: "U13 Féminin" }];
  const soir = ind({ debut: "2026-12-11", fin: "2026-12-11", creneaux: [{ de: "18:00", a: "20:00" }] });
  it("libellé avec horaires", () => {
    const c = app([soir], teams);
    assert.match(c.indispLibelle(soir), /18h–20h/);
    assert.equal(c.indispCreneauxTxt(ind()), "");
  });
  it("un créneau ne touche que les séances qui chevauchent", () => {
    const c = app([soir], teams);
    const e = (heure) => ({ date: "2026-12-11", equipe: "U13 Féminin", heure });
    assert.equal(c.indispAbsentsEvenement(e("19:00"), [soir], teams).length, 1);
    assert.equal(c.indispAbsentsEvenement(e("14:00"), [soir], teams).length, 0);
    assert.equal(c.indispAbsentsEvenement(e("20:30"), [soir], teams).length, 0);
    assert.equal(c.indispAbsentsEvenement(e(""), [soir], teams).length, 1);
    assert.equal(c.indispAbsentsEvenement(e("19h30"), [soir], teams).length, 1);
    assert.equal(c.indispAbsentsEvenement(e("14h"), [soir], teams).length, 0);
  });
  it("calendrier : staff voit l'absent du jour, sans motif ; un parent ne voit rien", () => {
    const l = app([soir], teams).indispJourListe;
    const staff = app([soir], teams);
    assert.equal(staff.indispJourListe("2026-12-11",[soir]).map((x) => x.nom + "|" + x.equipes + "|" + x.horaires).join(";"), "Sam B.|U13 Féminin|18h–20h");
    assert.equal(staff.indispJourListe("2026-12-12",[soir]).length, 0);
    assert.equal(app([soir], teams, ["parent"]).indispJourListe("2026-12-11",[soir]).length, 0);
    assert.equal(app([soir], teams, ["parent"]).indispBoutonCalendrier(), "");
    assert.match(staff.indispBoutonCalendrier(), /Indisponibilité/);
    assert.equal(typeof l, "function");
  });
});

describe("Indisponibilités : vue parent", () => {
  it("un dirigeant passé en vue parent ne les voit pas", () => {
    const c = app([ind()], [{ id: "t1", name: "U13" }]);
    assert.equal(c.indispJourListe("2026-12-10", [ind()]).length, 1);
    c.localStorage.setItem("asmb_profile", "parent");
    assert.equal(c.indispJourListe("2026-12-10", [ind()]).length, 0);
  });
});
