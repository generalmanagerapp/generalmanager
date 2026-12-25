// Message du club réservé (js/16b-messagerie.js) : dirigeants et secrétaire seulement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const src = readFileSync(new URL("../../js/16b-messagerie.js", import.meta.url), "utf8");
const bloc = src.slice(src.indexOf("var MSG_PARENT_SANS_NUMERO"), src.indexOf("function chatMsgTime"));
const voit = (user, msg) => new Function("window", bloc + "return msgPourMoi;")({ ASMB_USER: user })(msg);

test("« parent sans numéro » : dirigeants et secrétaire seulement, anciens messages compris", () => {
  for (const msg of [{ pour: "dirigeants" }, { text: "Un parent a rejoint l'application sans renseigner son numéro de téléphone. Il n'a pas encore accès à la communauté." }]) {
    assert.equal(voit({ roles: ["dirigeant"] }, msg), true);
    assert.equal(voit({ roles: ["bureau"], titre: "secretaire" }, msg), true);
    assert.equal(voit({ roles: ["bureau"], titre: "tresorier" }, msg), false);
    assert.equal(voit({ roles: ["coach"] }, msg), false);
    assert.equal(voit({ roles: ["parent"], titre: "secretaire" }, msg), false);
  }
  assert.equal(voit({ roles: ["parent"] }, { text: "Bonjour" }), true);
});
