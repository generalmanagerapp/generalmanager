// Signer un fichier ajouté (js/15j-documents-signer.js) : la signature doit rester dans la page et tomber au bon endroit du PDF.
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { charger } from "./contexte.js";

const c = charger(["js/15j-documents-signer.js"]);
const J = (x) => JSON.parse(JSON.stringify(x));
const page = { l: 600, h: 800 };
describe("Signer un document", () => {
  it("seuls les PDF et les images affichables peuvent être signés", () => {
    assert.equal(c.docsSignable({ type: "pdf" }), true);
    assert.equal(c.docsSignable({ type: "image", mime: "image/png" }), true);
    assert.equal(c.docsSignable({ type: "image", mime: "image/heic" }), false);
    assert.equal(c.docsSignable({ type: "image", mime: "image/svg+xml" }), false);
    assert.equal(c.docsSignable({ type: "word" }), false);
  });
  it("un élément poussé hors de la page y revient", () => {
    const p = c.sigPoseBornee({ x: 5, y: -3, w: 0.3 }, 3, page);
    assert.equal(p.x, 0.7); assert.equal(p.y, 0); assert.equal(p.h, 0.075);
    assert.ok(c.sigPoseBornee({ x: 0, y: 0, w: 4 }, 0.2, page).h <= 0.9);
  });
  it("PDF : on part du coin bas gauche affiché, avec la rotation de la page", () => {
    const vue = { width: 600, height: 800, rotation: -270, convertToPdfPoint: (x, y) => [x, 800 - y] };
    assert.deepEqual(J(c.sigPdfCadre(vue, { x: 0.5, y: 0.75, w: 0.25, h: 0.125 })), { x: 300, y: 100, width: 150, height: 100, angle: 90 });
  });
  it("paraphe en bas à droite, dans la page", () => {
    const p = c.sigPoseParaphe(2, page);
    assert.ok(p.x > 0.9 && p.y > 0.95 && p.x + p.w < 1 && p.y + p.h < 1);
  });
  it("deux signataires : les paraphes se suivent sans se chevaucher", () => {
    const rang = c.sigRangParaphe(c.sigMotsCles("", 1).join(" "));
    assert.equal(rang, 1);
    const premier = c.sigPoseParaphe(3, page, 0), second = c.sigPoseParaphe(3, page, rang);
    assert.ok(second.x + second.w < premier.x && second.y === premier.y);
    assert.equal(c.sigRangParaphe(undefined), 0);
    assert.deepEqual(J(c.sigMotsCles("ag 2026 gm-paraphes-1", 2)), ["ag", "2026", "gm-paraphes-2"]);
  });
  it("nom de la copie", () => {
    assert.equal(c.docsNomSigne("Statuts ASMB.pdf"), "Statuts ASMB signé.pdf");
    assert.equal(c.docsNomSigne("photo.JPEG"), "photo signé.pdf");
    assert.equal(c.docsNomSigne("Statuts ASMB signé.pdf"), "Statuts ASMB signé.pdf");
  });
});
